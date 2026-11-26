import { expect, test, type Page } from '@playwright/test';

// Sound (docs/sound.md + updated preference: start enabled, visible mute control).
// Headless Chrome allows autoplay regardless of flags, so blockedAutoplay() models the standard
// desktop policy: an AudioContext may only run after a real user activation (the browser's own
// navigator.userActivation state, so synthetic events do not count). Output is muted by
// Playwright (--mute-audio), but the Web Audio graph still runs, so the signal level is measured
// from an analyser node.

test.use({ launchOptions: { args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=d3d11'] } });

function blockedAutoplay() {
  const Real = window.AudioContext;
  const allowed = () => navigator.userActivation.hasBeenActive;
  class Gated extends Real {
    constructor(o?: AudioContextOptions) {
      super(o);
      if (!allowed()) void Real.prototype.suspend.call(this);
    }
    resume() {
      return allowed() ? super.resume() : Promise.reject(new DOMException('Autoplay blocked', 'NotAllowedError'));
    }
  }
  (window as any).AudioContext = Gated;
}
test.beforeEach(async ({ context }) => { await context.addInitScript(blockedAutoplay); });

type Snd = { state: string; context: string; level: number; mix: Record<string, number> };
const snd = (page: Page) => page.evaluate(() => (window as any).__odyssey.sound as Snd);
const shot = (page: Page, name: string) => page.screenshot({ path: `test-artifacts/shots/${name}.png` });
/** Peak RMS over ~1 s. */
async function peak(page: Page) {
  let max = 0;
  for (let i = 0; i < 10; i++) { max = Math.max(max, (await snd(page)).level); await page.waitForTimeout(100); }
  return max;
}
const scrollVh = (page: Page, vh: number) => page.evaluate((v) => scrollTo({ top: innerHeight * v, behavior: 'instant' }), vh);

test('sound waits for the first interaction, follows the story, and mutes', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await page.waitForTimeout(800);

  // Enabled but held by the browser: the note explains when it will start.
  const toggle = page.getByRole('button', { name: 'Mute sound' });
  const note = page.locator('#sound-note');
  await expect(toggle).toBeVisible();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  expect((await snd(page)).state).toBe('waiting');
  await expect(note).toBeVisible();
  await expect(note).toHaveText('Sound is on and will start with your first click, tap or key press.');
  await shot(page, 's01-waiting');

  // Scrolling is not an interaction browsers accept for audio: still waiting.
  for (let i = 0; i < 4; i++) { await page.mouse.wheel(0, 400); await page.waitForTimeout(150); }
  expect((await snd(page)).state).toBe('waiting');
  expect(await peak(page)).toBe(0);

  // First click (Explore Story) starts it, with a brief confirmation.
  await scrollVh(page, 2.2);
  await page.getByRole('button', { name: 'Explore Story' }).click();
  await expect.poll(async () => (await snd(page)).state).toBe('playing');
  await expect(note).toHaveText('Sound on');
  await shot(page, 's02-started');
  await expect(note).toBeHidden({ timeout: 4000 });
  expect((await snd(page)).mix.ship).toBe(1);
  const shipLevel = await peak(page);
  expect(shipLevel).toBeGreaterThan(0.003);

  // Crossing: radio texture while the signal holds, gone once it is lost.
  await page.getByRole('button', { name: 'Continue without a name' }).click();
  await page.waitForTimeout(300);
  await scrollVh(page, 2.75);
  await expect.poll(async () => (await snd(page)).mix.radio, { timeout: 8000 }).toBeGreaterThan(0.5);
  const radioLevel = await peak(page);
  expect(radioLevel).toBeGreaterThan(0.003);
  await scrollVh(page, 5.6);
  await expect.poll(async () => (await snd(page)).mix.radio, { timeout: 8000 }).toBe(0);
  await expect(page.locator('#radio-strength')).toHaveText("NO SIGNAL"); // the loss is shown as text, not only heard

  // Arrival: the galaxy tone.
  await scrollVh(page, 9);
  await page.locator('.marker').first().waitFor({ state: 'visible', timeout: 15000 });
  await expect.poll(async () => (await snd(page)).mix.arrival, { timeout: 8000 }).toBeGreaterThan(0.9);
  expect(await peak(page)).toBeGreaterThan(0.003);

  // Alien world ambience after landing.
  await page.locator('.marker').first().focus();
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Begin approach' }).click();
  await expect.poll(async () => (await page.evaluate(() => (window as any).__odyssey.stage)), { timeout: 15000 }).toBe('system');
  await page.waitForTimeout(1200);
  await scrollVh(page, 14.8);
  await expect.poll(async () => (await snd(page)).mix.world, { timeout: 8000 }).toBe(1);
  const m = (await snd(page)).mix;
  expect(m.ship + m.radio + m.arrival + m.entry).toBe(0);
  expect(await peak(page)).toBeGreaterThan(0.003);

  // Mute (mouse): silent within a second; the control shows its state.
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  expect((await snd(page)).state).toBe('muted');
  await page.waitForTimeout(800);
  expect((await snd(page)).context).toBe('suspended');
  expect(await peak(page)).toBe(0);
  await shot(page, 's03-muted');

  // Unmute (keyboard).
  await toggle.focus();
  await page.keyboard.press('Space');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(async () => (await snd(page)).state).toBe('playing');
  expect(await peak(page)).toBeGreaterThan(0.003);

  // The mute choice is remembered for the session: after a reload no audio is created,
  // and interacting with the story does not start it.
  await toggle.click();
  await page.reload();
  await page.waitForTimeout(800);
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(note).toBeHidden();
  await scrollVh(page, 2.2);
  await page.getByRole('button', { name: 'Explore Story' }).click();
  await page.waitForTimeout(500);
  expect(await snd(page)).toMatchObject({ state: 'muted', context: 'none' });
  await toggle.click();
  await expect.poll(async () => (await snd(page)).state).toBe('playing');
  expect(await peak(page)).toBeGreaterThan(0.003);
  await page.evaluate(() => sessionStorage.clear());
  expect(errors).toEqual([]);
});

test('pressing mute first never starts audio', async ({ page }) => {
  await page.goto('/');
  await page.waitForTimeout(800);
  expect((await snd(page)).state).toBe('waiting');
  await page.getByRole('button', { name: 'Mute sound' }).click();
  await page.waitForTimeout(600);
  const s = await snd(page);
  expect(s.state).toBe('muted');
  expect(s.context).not.toBe('running');
  await expect(page.locator('#sound-note')).toBeHidden();
  await page.evaluate(() => sessionStorage.clear());
});

test('mobile: control and note fit beside the title', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await context.addInitScript(blockedAutoplay);
  const page = await context.newPage();
  await page.goto('/');
  await page.waitForTimeout(800);
  await expect(page.locator('#sound-note')).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: 'Mute sound' })).toBeInViewport({ ratio: 1 });
  await shot(page, 'sm01-waiting');
  await page.evaluate(() => scrollTo({ top: innerHeight * 2.2, behavior: 'instant' }));
  await page.getByRole('button', { name: 'Explore Story' }).tap();
  await expect.poll(async () => (await snd(page)).state).toBe('playing');
  await page.waitForTimeout(3000);
  await shot(page, 'sm02-story');
  await context.close();
});

test('where autoplay is allowed, sound starts without waiting', async ({ playwright }) => {
  const browser = await playwright.chromium.launch({ channel: 'chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage();
  await page.goto('http://localhost:5173/');
  await expect.poll(async () => (await snd(page)).state).toBe('playing');
  expect(await peak(page)).toBeGreaterThan(0.003);
  await expect(page.locator('#sound-note')).toBeHidden();
  await browser.close();
});

test('without Web Audio, the control is hidden and the story still works', async ({ page }) => {
  await page.addInitScript(() => { delete (window as any).AudioContext; delete (window as any).webkitAudioContext; });
  await page.goto('/');
  await page.waitForTimeout(800);
  expect((await snd(page)).state).toBe('unsupported');
  await expect(page.locator('#sound-toggle')).toBeHidden();
  await expect(page.locator('#sound-note')).toBeHidden();
  await scrollVh(page, 2.2);
  await page.getByRole('button', { name: 'Explore Story' }).click();
  await expect(page.locator('#story')).toBeVisible();
});
