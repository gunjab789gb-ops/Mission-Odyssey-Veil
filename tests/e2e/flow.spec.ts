import { expect, test, type Page } from '@playwright/test';

// Core flow for milestones 1–4: title → Explore Story → volunteer → wormhole crossing.
// Screenshots land in test-artifacts/shots/ for visual review.

const shot = (page: Page, name: string) => page.screenshot({ path: `test-artifacts/shots/${name}.png` });
const state = (page: Page) => page.evaluate(() => (window as any).__odyssey as { stage: string; progress: number; name: string | null });

async function scrollToVh(page: Page, vh: number) {
  await page.evaluate((v) => scrollTo({ top: innerHeight * v, behavior: 'instant' }), vh);
  await page.waitForTimeout(900); // eased progress settles
}

test.use({ launchOptions: { args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=d3d11'] } });

test('title → story → volunteer → crossing (desktop)', async ({ page }) => {
  const logs: string[] = [];
  page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await page.waitForTimeout(1500);

  // 1. Title: no story paragraphs, Explore hidden at the very start.
  await expect(page.getByRole('heading', { level: 1, name: 'NASA Mission: Odyssey Veil' })).toBeVisible();
  // The title lines type in; Explore Story appears when typing finishes (title.spec.ts covers timing).
  await expect(page.getByRole('button', { name: 'Explore Story' })).toBeVisible({ timeout: 12000 });
  await expect(page.locator('#title-year')).toHaveText('Year 2092');
  await expect(page.locator('#title-year')).toBeVisible();
  await expect(page.locator('#story')).toBeHidden();
  await expect(page.getByText(/Twenty years ago/)).toBeHidden();
  await shot(page, '01-title-start');

  await scrollToVh(page, 1.2);
  expect((await state(page)).progress).toBeGreaterThan(0.1);
  await expect(page.getByRole('button', { name: 'Explore Story' })).toBeVisible();
  await expect(page.getByText(/Twenty years ago/)).toBeHidden();
  await shot(page, '02-title-approach');

  // Scrolling past the title end does not unlock more journey before Explore Story.
  await scrollToVh(page, 10);
  expect((await state(page)).progress).toBeLessThanOrEqual(0.3001);

  // 2. Explore Story reveals the card.
  await page.getByRole('button', { name: 'Explore Story' }).click();
  await expect(page.getByRole('heading', { name: 'None came back.' })).toBeVisible();
  await expect(page.getByText(/Twenty years ago/)).toBeVisible();
  await page.waitForTimeout(1200);
  await shot(page, '03-story-card');

  // 3. Volunteer with a name.
  await page.getByLabel('Your name (optional)').fill('Ada');
  await page.getByRole('button', { name: 'Volunteer' }).click();
  await expect(page.getByRole('heading', { name: 'Welcome aboard, Ada.' })).toBeVisible();
  expect((await state(page)).stage).toBe('crossing');
  await page.waitForTimeout(1200);
  await shot(page, '04-welcome');

  // 4. Crossing: signal degrades, then disappears; scene stays.
  await scrollToVh(page, 2.2 + 5.6 * ((0.5 - 0.3) / 0.7));
  await shot(page, '05-crossing-rim');
  await scrollToVh(page, 2.2 + 5.6 * ((0.58 - 0.3) / 0.7));
  await shot(page, '06-crossing-breakup');
  await scrollToVh(page, 2.2 + 5.6 * ((0.72 - 0.3) / 0.7));
  await expect(page.locator('#welcome')).toBeHidden();
  await expect(page.locator('#radio')).toBeHidden();
  await expect(page.locator('#announcer')).toHaveText(/Radio signal lost/);
  await shot(page, '07-tunnel');
  await scrollToVh(page, 9);
  await page.waitForTimeout(2600);
  await expect(page.getByText('Ahead lies a galaxy no one on Earth has ever seen.')).toBeVisible();
  await shot(page, '08-arrival');

  const info = await page.evaluate(() => ({ glass: document.documentElement.dataset.glass, lens: document.documentElement.dataset.lens }));
  console.log('render modes', JSON.stringify(info));
  console.log(logs.filter((l) => !l.includes('[vite]')).join('\n'));
  expect(logs.filter((l) => l.startsWith('[pageerror]'))).toEqual([]);
});

test('skip name, keyboard only, mobile, reduced motion', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto('/');
  await page.waitForTimeout(1200);
  await shot(page, 'm01-title');
  // Keyboard: Space scrolls the page through the title approach.
  for (let i = 0; i < 6; i++) await page.keyboard.press('PageDown');
  await page.waitForTimeout(500);
  const explore = page.getByRole('button', { name: 'Explore Story' });
  await expect(explore).toBeVisible();
  await explore.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'None came back.' })).toBeFocused();
  await page.waitForTimeout(500);
  await shot(page, 'm02-story');
  await page.getByRole('button', { name: 'Continue without a name' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Welcome aboard, explorer.' })).toBeVisible();
  await page.waitForTimeout(500);
  await shot(page, 'm03-welcome');
  await scrollToVh(page, 2.2 + 5.6 * ((0.55 - 0.3) / 0.7));
  await shot(page, 'm04-crossing');
  await context.close();
});

test('fallback without WebGL or WebGPU still tells the story', async ({ playwright }) => {
  const browser = await playwright.chromium.launch({ channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  // Simulate a device with neither WebGPU nor WebGL.
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'gpu', { get: () => undefined, configurable: true });
    delete (Navigator.prototype as any).gpu;
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      if (/webgl|webgpu/.test(type)) return null;
      return (original as any).call(this, type, ...rest);
    } as typeof original;
  });
  await page.goto('http://localhost:5173/');
  await page.waitForTimeout(2500);
  await scrollToVh(page, 1.5);
  await page.getByRole('button', { name: 'Explore Story' }).click();
  await expect(page.getByText(/Twenty years ago/)).toBeVisible();
  const info = await page.evaluate(() => ({ glass: document.documentElement.dataset.glass, lens: document.documentElement.dataset.lens }));
  expect(info.glass).toBe('css');
  expect(info.lens).toBe('software');
  await page.waitForTimeout(800);
  await shot(page, 'f01-fallback-story');
  await browser.close();
});
