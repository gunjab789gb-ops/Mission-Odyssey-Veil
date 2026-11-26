import { expect, test, type Page } from '@playwright/test';

// Milestone 6: solar system, planet approach, atmospheric entry, descent, landing.

const shot = (page: Page, name: string) => page.screenshot({ path: `test-artifacts/shots/${name}.png` });
const state = (page: Page) => page.evaluate(() => (window as any).__odyssey as { stage: string; reveal: number; world: number; worldPhase: string });

test.use({ launchOptions: { args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=d3d11'] } });

async function reachSystem(page: Page, name: string | null) {
  await page.goto('/');
  await page.waitForTimeout(800);
  await page.evaluate(() => scrollTo({ top: innerHeight * 2.2, behavior: 'instant' }));
  await page.getByRole('button', { name: 'Explore Story' }).click();
  await page.getByRole('button', { name: 'Continue without a name' }).click();
  await page.waitForTimeout(300);
  await page.evaluate(() => scrollTo({ top: innerHeight * 9, behavior: 'instant' }));
  await expect.poll(async () => (await state(page)).reveal, { timeout: 8000 }).toBeGreaterThan(0.98);
  await page.waitForTimeout(400);
  await page.locator('.marker').nth(0).focus();
  await page.keyboard.press('Enter');
  if (name) await page.getByLabel('Solar system name').fill(name);
  await page.getByRole('button', { name: 'Begin approach' }).click();
  await expect.poll(async () => (await state(page)).stage, { timeout: 15000 }).toBe('system');
  await page.waitForTimeout(1500);
}

async function toWorld(page: Page, wp: number, settle = 1800) {
  await page.evaluate((w) => scrollTo({ top: innerHeight * (7.8 + 7 * w), behavior: 'instant' }), wp);
  await page.waitForTimeout(settle);
}

test('system → planet → entry → descent → landing (desktop)', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.setViewportSize({ width: 1440, height: 900 });
  await reachSystem(page, 'Halcyon');

  // System overview with placeholder data.
  const card = page.locator('#system-card');
  await expect(card).toBeVisible();
  await expect(card).toContainText('Halcyon');
  await expect(card).toContainText('Vela Mere (temporary name)');
  await expect(card).toContainText(/Distance from arrival point: \d+(\.\d+)? light-years/);
  await expect(card).toContainText('details TBD (placeholder)');
  await expect(page.locator('#planet-label')).toContainText('Planet name TBD (placeholder)');
  await expect(page.getByText(/Drag, swipe or use ← → to look around/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.dataset.world)).toBe('webgl');
  await shot(page, 'w01-system');

  // Look around: keys, buttons and drag all rotate the view.
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await page.getByRole('button', { name: 'Look left' }).click();
  await page.mouse.move(900, 500);
  await page.mouse.down();
  await page.mouse.move(700, 480, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(1200);
  await shot(page, 'w02-system-looked');

  await toWorld(page, 0.3);
  await shot(page, 'w03-near-planet');
  await toWorld(page, 0.55);
  await shot(page, 'w04-skimming');
  await toWorld(page, 0.62, 1400);
  await shot(page, 'w05-entry');
  await toWorld(page, 0.74);
  await shot(page, 'w06-descent-clouds');
  await toWorld(page, 0.88);
  await shot(page, 'w07-descent-low');
  await toWorld(page, 1, 2600);
  await expect.poll(async () => (await state(page)).worldPhase, { timeout: 6000 }).toBe('landed');
  await expect(page.locator('#landing').getByText(/The ship settles beside a copper-colored lake/)).toBeVisible();
  // Robot exploration only begins after the landing (milestone 7): nothing is visible yet.
  await expect(page.getByRole('button', { name: 'View mission record' })).toBeHidden();
  await expect(page.locator('#robots')).toBeHidden();
  await page.waitForTimeout(1500);
  await shot(page, 'w08-landed');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(1200);
  await shot(page, 'w09-landed-look');

  // Back up to the system start: "Choose another destination" returns to the galaxy.
  await toWorld(page, 0, 2400);
  await page.getByRole('button', { name: 'Choose another destination' }).click();
  await expect.poll(async () => (await state(page)).stage).toBe('crossing');
  await expect(page.locator('.marker').nth(0)).toBeVisible({ timeout: 6000 });
  expect(errors).toEqual([]);
});

test('mobile + reduced motion: system and landing', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await reachSystem(page, null);
  await expect(page.locator('#system-card')).toContainText('Uncharted system');
  await expect(page.locator('#system-card')).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: 'Look right' })).toBeInViewport();
  await shot(page, 'wm01-system');
  await toWorld(page, 0.8);
  await shot(page, 'wm02-descent');
  await toWorld(page, 1);
  await expect(page.locator('#landing').getByText(/The ship settles beside a copper-colored lake/)).toBeInViewport();
  await page.waitForTimeout(800);
  await shot(page, 'wm03-landed');
  await context.close();
});

test('no WebGL: simplified world still tells the landing', async ({ playwright }) => {
  const browser = await playwright.chromium.launch({ channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.addInitScript(() => {
    delete (Navigator.prototype as any).gpu;
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      if (/webgl|webgpu/.test(type)) return null;
      return (original as any).call(this, type, ...rest);
    } as typeof original;
  });
  await page.goto('http://localhost:5173/');
  await page.waitForTimeout(1500);
  await page.evaluate(() => scrollTo({ top: innerHeight * 2.2, behavior: 'instant' }));
  await page.getByRole('button', { name: 'Explore Story' }).click();
  await page.getByRole('button', { name: 'Continue without a name' }).click();
  await page.waitForTimeout(300);
  await page.evaluate(() => scrollTo({ top: innerHeight * 9, behavior: 'instant' }));
  await page.locator('.marker').first().waitFor({ state: 'visible', timeout: 15000 });
  await page.locator('.marker').first().focus();
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Begin approach' }).click();
  await expect.poll(() => page.evaluate(() => (window as any).__odyssey.stage), { timeout: 15000 }).toBe('system');
  expect(await page.evaluate(() => document.documentElement.dataset.world)).toBe('fallback');
  await expect(page.locator('#system-card')).toContainText('(placeholder)');
  await toWorld(page, 1);
  await expect(page.locator('#landing').getByText(/The ship settles beside a copper-colored lake/)).toBeVisible();
  await shot(page, 'wf01-fallback-landed');
  await browser.close();
});
