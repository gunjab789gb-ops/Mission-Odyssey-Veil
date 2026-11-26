import { expect, test } from '@playwright/test';

// Opening title: Figma layout, typed in like a typewriter.
// Small labels type fast, large values type slowly; the real text is always available to
// assistive technology; any key press or reduced motion skips the typing.

const LINES = ['Year 2092', 'NASA Mission: Odyssey Veil', 'Spaceship', 'ISV Asteria', 'Wormhole', 'The Veil'];

test('lines type in order, labels faster than values; text stays accessible', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await page.waitForSelector('.tw__typed', { state: 'attached' });

  // While typing, the heading's accessible name is already complete and the typed copy is hidden from AT.
  await expect(page.getByRole('heading', { level: 1, name: 'NASA Mission: Odyssey Veil' })).toBeAttached();
  expect(await page.locator('.tw__typed[aria-hidden="true"]').count()).toBe(6);
  await expect(page.locator('#explore')).toBeHidden();

  // Sample the typed text to time each line.
  const finished: number[] = [];
  const started: number[] = [];
  const t0 = Date.now();
  while (finished.length < LINES.length && Date.now() - t0 < 15000) {
    const typed = await page.evaluate(() => [...document.querySelectorAll('.title [data-type]')].map((el) => el.querySelector('.tw__typed')?.textContent ?? el.textContent ?? ''));
    typed.forEach((t, i) => {
      if (t.length > 0 && started[i] === undefined) started[i] = Date.now() - t0;
      if (t === LINES[i] && finished[i] === undefined) finished[i] = Date.now() - t0;
    });
    await page.waitForTimeout(20);
  }
  expect(finished).toHaveLength(6);
  for (let i = 1; i < 6; i++) expect(finished[i]).toBeGreaterThanOrEqual(finished[i - 1]); // in order
  const perChar = (i: number) => (finished[i] - started[i]) / Math.max(1, LINES[i].length - 1);
  const label = (perChar(0) + perChar(2) + perChar(4)) / 3;
  const value = (perChar(1) + perChar(3) + perChar(5)) / 3;
  console.log(`ms per character: labels ${label.toFixed(0)}, values ${value.toFixed(0)}`);
  expect(value).toBeGreaterThan(label * 1.6);

  // Explore Story appears once typing is done; the overlay is then removed.
  await expect(page.getByRole('button', { name: 'Explore Story' })).toBeVisible();
  await expect(page.locator('.tw__typed')).toHaveCount(0, { timeout: 3000 });
  for (const line of LINES) await expect(page.getByText(line, { exact: true })).toBeVisible();
  await expect(page.locator('#cue')).toContainText('scroll');
});

test('a key press skips the typing (keyboard users never wait)', async ({ page }) => {
  await page.goto('/');
  await page.waitForSelector('.tw__typed', { state: 'attached' });
  await page.waitForTimeout(900);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Explore Story' })).toBeVisible();
  await expect(page.locator('.tw__typed')).toHaveCount(0);
});

test('reduced motion shows the title at once', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto('/');
  await page.waitForTimeout(600);
  await expect(page.getByRole('button', { name: 'Explore Story' })).toBeVisible();
  for (const line of LINES) await expect(page.getByText(line, { exact: true })).toBeVisible();
  await context.close();
});
