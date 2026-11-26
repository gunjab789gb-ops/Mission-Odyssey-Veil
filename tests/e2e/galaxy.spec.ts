import { expect, test, type Page } from '@playwright/test';

// Milestone 5: arrival galaxy, destination markers, naming, approach.
// Plus regression checks for the small-phone story card.

const shot = (page: Page, name: string) => page.screenshot({ path: `test-artifacts/shots/${name}.png` });
const state = (page: Page) => page.evaluate(() => (window as any).__odyssey as { stage: string; reveal: number; approach: number; system: string | null });

test.use({ launchOptions: { args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=d3d11'] } });

async function reachGalaxy(page: Page) {
  await page.goto('/');
  await page.waitForTimeout(800);
  await page.evaluate(() => scrollTo({ top: innerHeight * 2.2, behavior: 'instant' }));
  await page.getByRole('button', { name: 'Explore Story' }).click();
  await page.getByRole('button', { name: 'Continue without a name' }).click();
  await page.waitForTimeout(300);
  await page.evaluate(() => scrollTo({ top: innerHeight * 9, behavior: 'instant' }));
  await expect.poll(async () => (await state(page)).reveal, { timeout: 8000 }).toBeGreaterThan(0.98);
  await expect(page.getByText('Choose a destination')).toBeVisible();
}

test('galaxy reveal, hover/focus cards, naming and approach (desktop)', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await page.waitForTimeout(800);
  await page.evaluate(() => scrollTo({ top: innerHeight * 2.2, behavior: 'instant' }));
  await page.getByRole('button', { name: 'Explore Story' }).click();
  await page.getByRole('button', { name: 'Continue without a name' }).click();

  // Withheld → progressive reveal: capture mid-reveal and settled.
  await page.evaluate(() => scrollTo({ top: innerHeight * (2.2 + 5.6 * ((0.865 - 0.3) / 0.7)), behavior: 'instant' }));
  await page.waitForTimeout(900);
  await shot(page, 'g01-reveal-coarse');
  await page.evaluate(() => scrollTo({ top: innerHeight * 9, behavior: 'instant' }));
  await expect.poll(async () => (await state(page)).reveal, { timeout: 8000 }).toBeGreaterThan(0.98);
  await page.waitForTimeout(1500);
  await shot(page, 'g02-galaxy');

  const markers = page.locator('.marker');
  await expect(markers).toHaveCount(3);

  // Hover: connector + card with temporary name and placeholder distance.
  const first = markers.nth(0);
  await first.hover();
  const card = page.locator('#dest-card');
  await expect(card).toBeVisible();
  await expect(card).toContainText('Vela Mere');
  await expect(card).toContainText('Temporary name');
  await expect(card).toContainText(/Distance: \d+(\.\d+)? light-years/);
  await expect(page.locator('#connector')).toHaveClass(/is-visible/);
  await page.waitForTimeout(700);
  await shot(page, 'g03-hover-card');

  // Keyboard: focus shows the card; Enter opens the naming dialog.
  await page.mouse.move(5, 5);
  await markers.nth(1).focus();
  await expect(card).toContainText('Iris');
  await expect(markers.nth(1)).toHaveAccessibleName(/Iris \(temporary name\)\. Distance: 11\.6 light-years/);
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Name the system' });
  await expect(dialog).toBeVisible();
  await expect(page.getByLabel('Solar system name')).toBeFocused();
  await page.waitForTimeout(600);
  await shot(page, 'g04-naming');

  // Escape cancels back to the marker; then choose again and name it.
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(markers.nth(1)).toBeFocused();
  await page.keyboard.press('Enter');
  await page.getByLabel('Solar system name').fill('Halcyon');
  await page.getByRole('button', { name: 'Begin approach' }).click();
  await expect(page.getByText('Approaching Halcyon')).toBeVisible();
  expect((await state(page)).stage).toBe('approach');
  await page.waitForTimeout(2300);
  await shot(page, 'g05-approach-mid');
  await expect(page.getByText('Entering Halcyon')).toBeVisible({ timeout: 8000 });
  await page.waitForTimeout(400);
  await shot(page, 'g06-approach-end');

  // Back to the galaxy restores the markers.
  await page.getByRole('button', { name: 'Choose another destination' }).click();
  await expect(markers.nth(1)).toBeVisible();
  expect(errors).toEqual([]);
});

test('touch: tap reveals card, Chart opens naming (small phone)', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await reachGalaxy(page);
  await page.waitForTimeout(1000);
  const marker = page.locator('.marker:visible').first();
  await marker.tap();
  const card = page.locator('#dest-card');
  await expect(card).toBeVisible();
  await expect(page.getByRole('dialog')).toBeHidden(); // first tap only reveals
  await expect(card).toBeInViewport({ ratio: 1 });
  await page.waitForTimeout(600);
  await shot(page, 'g07-mobile-card');
  await page.getByRole('button', { name: 'Chart this system' }).tap();
  await expect(page.getByRole('dialog', { name: 'Name the system' })).toBeVisible();
  await page.getByRole('button', { name: 'Begin approach' }).tap();
  await expect(page.getByText('Approaching the uncharted system')).toBeVisible();
  await page.waitForTimeout(1800);
  await shot(page, 'g08-mobile-approach');
  await context.close();
});

for (const size of [{ width: 360, height: 640 }, { width: 390, height: 844 }]) {
  test(`story card actions stay visible on ${size.width}×${size.height}`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: size, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    await page.goto('/');
    await page.waitForTimeout(800);
    await page.evaluate(() => scrollTo({ top: innerHeight * 2.2, behavior: 'instant' }));
    await page.getByRole('button', { name: 'Explore Story' }).tap();
    await page.waitForTimeout(900);
    for (const name of ['Volunteer', 'Continue without a name']) {
      await expect(page.getByRole('button', { name })).toBeInViewport({ ratio: 1 });
    }
    await expect(page.locator('#story')).toBeInViewport({ ratio: 1 });
    await shot(page, `s-story-${size.width}x${size.height}`);
    await context.close();
  });
}
