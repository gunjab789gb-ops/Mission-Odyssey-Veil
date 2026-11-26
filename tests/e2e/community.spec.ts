import { expect, test, type Page } from '@playwright/test';

// Milestone 7: robot encounter, following it to the clearing, the robot community and records.

const shot = (page: Page, name: string) => page.screenshot({ path: `test-artifacts/shots/${name}.png` });
const state = (page: Page) => page.evaluate(() => (window as any).__odyssey as { stage: string; reveal: number; worldPhase: string; community: number; focused: string | null });

test.use({ launchOptions: { args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=d3d11'] } });

const ACTIVITIES: Record<string, string> = {
  'Robot on the path': 'Picks up a ball with its two crooked fingers and throws it to a friend, snowball-fight style.',
  'Survey robot': 'Ducks behind a tree.',
  'Robot in the clearing': 'Presses seed husks into a ball.',
  'Two sampling rovers': 'Build a figure with a round belly and absurdly long arms.',
  'Maintenance unit': 'Each time the rovers fit the figure’s head, sneaks over and turns it backward.',
  'Shopkeeper': 'Keeps a stall at the workshop and waves at anyone passing by.',
  'Pet builder': 'Building a robot dog, and switching it on to test it.',
  'Robot dog': 'Wags its tail and looks up at its builder each time it is switched on.',
};

async function reachLanding(page: Page) {
  await page.goto('/');
  await page.waitForTimeout(800);
  await page.evaluate(() => scrollTo({ top: innerHeight * 2.2, behavior: 'instant' }));
  await page.getByRole('button', { name: 'Explore Story' }).click();
  await page.getByRole('button', { name: 'Continue without a name' }).click();
  await page.waitForTimeout(300);
  await page.evaluate(() => scrollTo({ top: innerHeight * 9, behavior: 'instant' }));
  await page.locator('.marker').first().waitFor({ state: 'visible', timeout: 15000 });
  await page.locator('.marker').first().focus();
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Begin approach' }).click();
  await expect.poll(async () => (await state(page)).stage, { timeout: 15000 }).toBe('system');
  await page.waitForTimeout(1200);
  await page.evaluate(() => scrollTo({ top: innerHeight * 14.8, behavior: 'instant' }));
  await expect.poll(async () => (await state(page)).worldPhase, { timeout: 8000 }).toBe('landed');
}
async function toCommunity(page: Page, cp: number, settle = 1800) {
  await page.evaluate((c) => scrollTo({ top: innerHeight * (14.8 + 6 * c), behavior: 'instant' }), cp);
  await page.waitForTimeout(settle);
}

test('encounter → follow → clearing → focus → record (desktop)', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.setViewportSize({ width: 1440, height: 900 });
  await reachLanding(page);

  await toCommunity(page, 0.09);
  await expect(page.locator('#beat')).toContainText('Something on the path ahead is trying to pick up a seed with two crooked fingers.');
  await shot(page, 'c01-seed');
  await toCommunity(page, 0.17, 1500);
  await expect(page.locator('#beat')).toContainText('The robot turns.');
  await shot(page, 'c02-turns');
  await toCommunity(page, 0.24, 1500);
  await expect(page.locator('#beat')).toContainText('It drops the seed and runs.');
  await shot(page, 'c03-runs');
  await toCommunity(page, 0.5);
  await expect(page.getByText('Scroll to follow it')).toBeVisible();
  await shot(page, 'c04-follow');
  await toCommunity(page, 0.9);
  await expect(page.locator('#beat')).toContainText('Across the clearing, a survey robot ducks behind a tree.');
  await expect(page.locator('#beat')).toContainText('They have been here all along.');
  await shot(page, 'c05-clearing');
  await toCommunity(page, 1, 2600);

  // Five robot entries from the story, plus the shopkeeper, the pet builder and its robot dog.
  await expect(page.locator('.robot-marker:not(.is-house)')).toHaveCount(8);
  await expect(page.locator('.robot-marker.is-house')).toHaveCount(3);
  for (const [type, activity] of Object.entries(ACTIVITIES)) {
    await expect(page.getByRole('button', { name: `${type}. ${activity}` })).toBeAttached();
  }
  await expect(page.locator('.robot-marker:not(.is-house):visible')).toHaveCount(8);
  await shot(page, 'c06-explore');

  // Hover previews the activity.
  await page.locator('[data-robot="survey-robot"]').hover();
  await expect(page.locator('#robot-chip')).toBeVisible();
  await expect(page.locator('#robot-chip')).toContainText('Ducks behind a tree.');
  await shot(page, 'c07-hover');

  // Keyboard: focus + Enter brings the activity into focus with a caption.
  await page.mouse.move(5, 5);
  await page.locator('[data-robot="husk-robot"]').focus();
  await page.keyboard.press('Enter');
  const card = page.locator('#robot-card');
  await expect(card).toBeVisible();
  await expect(card).toContainText('Robot in the clearing');
  await expect(card).toContainText('Presses seed husks into a ball.');
  await expect(card).toContainText('Thatch');
  // How long it has been missing from Earth, and what it has been working on here.
  await expect(card).toContainText('Missing from Earth');
  await expect(card).toContainText('About 5 years');
  await expect(card).toContainText('Pressing husk bricks for a new shelter.');
  await expect(page.getByRole('heading', { name: 'Robot in the clearing' })).toBeFocused();
  expect((await state(page)).focused).toBe('husk-robot');
  await page.waitForTimeout(2200);
  await shot(page, 'c08-focus-husk');

  // Mission record side panel: every field filled; the activity is from the brief.
  await page.getByRole('button', { name: 'View mission record' }).click();
  const record = page.getByRole('dialog', { name: /Mission record: Thatch/ });
  await expect(record).toBeVisible();
  const field = (name: string) => record.locator('dt', { hasText: name }).locator('xpath=following-sibling::dd[1]');
  await expect(field('Name')).toHaveText('Thatch');
  await expect(field('AI generation')).toHaveText('Odyssey AI, generation 6');
  await expect(field('Launch date')).toHaveText('17 August 2087');
  await expect(field('Last recorded task on Earth')).toHaveText('Built a test shelter from desert sand and clay in under six hours.');
  await expect(record.locator('dd.is-tbd')).toHaveCount(0);
  await expect(record.locator('dd', { hasText: 'Presses seed husks into a ball.' })).toBeVisible();
  await expect(record.getByRole('img', { name: /placeholder model render/ })).toBeVisible();
  await expect(record.locator('dt', { hasText: 'Missing from Earth' }).locator('xpath=following-sibling::dd[1]')).toHaveText('About 5 years');
  await expect(record.locator('dt', { hasText: 'Working on now' }).locator('xpath=following-sibling::dd[1]')).toHaveText('Pressing husk bricks for a new shelter.');
  await expect(record).toContainText('On this planet: Since it went missing, this robot has been building shelters.');
  await page.waitForTimeout(600);
  await shot(page, 'c09-record');
  await page.keyboard.press('Escape');
  await expect(record).toBeHidden();
  await expect(page.getByRole('button', { name: 'View mission record' })).toBeFocused();

  // Back to the clearing returns focus to the marker.
  await page.getByRole('button', { name: 'Back to the clearing' }).click();
  await expect(card).toBeHidden();
  await expect(page.locator('[data-robot="husk-robot"]')).toBeFocused();

  // The rovers and the maintenance unit (the figure's head gets turned backward).
  await page.locator('[data-robot="sampling-rovers"]').click();
  await expect(card).toContainText('Build a figure with a round belly and absurdly long arms.');
  await expect(card).toContainText('Building a figure in the middle of the clearing.');
  await page.waitForTimeout(2500);
  await shot(page, 'c10-focus-rovers');
  await page.getByRole('button', { name: 'Back to the clearing' }).click();
  await page.locator('[data-robot="survey-robot"]').click();
  await page.waitForTimeout(2500);
  await shot(page, 'c11-focus-survey');

  // Husk robot over one press cycle: scoop, press, turn, drop into the crate.
  await page.getByRole('button', { name: 'Back to the clearing' }).click();
  await page.locator('[data-robot="husk-robot"]').click();
  await page.waitForTimeout(2200);
  for (let i = 0; i < 6; i++) { await shot(page, `c12-husk-${i}`); await page.waitForTimeout(1800); }

  // The shopkeeper, the pet builder and the robot dog.
  await page.getByRole('button', { name: 'Back to the clearing' }).click();
  await page.locator('[data-robot="shopkeeper"]').click();
  await expect(card).toContainText('Tally');
  await expect(card).toContainText('About 16 years');
  await page.waitForTimeout(2500);
  await shot(page, 'c13-focus-shopkeeper');
  await page.getByRole('button', { name: 'Back to the clearing' }).click();
  await page.locator('[data-robot="pet-builder"]').click();
  await expect(card).toContainText('Rivet');
  await page.waitForTimeout(2500);
  await shot(page, 'c14-focus-builder');
  await page.getByRole('button', { name: 'Back to the clearing' }).click();
  await page.locator('[data-robot="pet-dog"]').click();
  await expect(card).toContainText('Bolt');
  await expect(card).toContainText('Built by');
  await expect(card).toContainText('Rivet, the pet builder');
  await expect(card).toContainText('On this planet');
  await page.waitForTimeout(2500);
  await shot(page, 'c15-focus-dog');
  await page.waitForTimeout(4000);
  await shot(page, 'c16-focus-dog-on');
  await page.getByRole('button', { name: 'View mission record' }).click();
  const dogRecord = page.getByRole('dialog', { name: /Bolt/ });
  await expect(dogRecord).toBeVisible();
  const dogField = (name: string) => dogRecord.locator('dt', { hasText: name }).locator('xpath=following-sibling::dd[1]');
  await expect(dogField('Built by')).toHaveText('Rivet, the pet builder');
  await expect(dogField('Where it was made')).toHaveText('Built on this planet. It has never been to Earth.');
  await expect(dogRecord.locator('dd.is-tbd')).toHaveCount(0);
  await page.waitForTimeout(600);
  await shot(page, 'c17-dog-record');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Back to the clearing' }).click();

  // The path robot and its friend play catch: pick up, throw, catch, throw back, dodge.
  await page.locator('[data-robot="path-robot"]').click();
  await expect(card).toContainText('throws it to a friend');
  await page.waitForTimeout(2200);
  for (let i = 0; i < 6; i++) { await shot(page, `c18-catch-${i}`); await page.waitForTimeout(1150); }
  await page.getByRole('button', { name: 'Back to the clearing' }).click();

  // Shelters: step inside; speech bubbles pop up over the robots; leave again.
  const bubble = page.locator('#speech-bubble');
  const snd = () => page.evaluate(() => (window as any).__odyssey.sound as { state: string; level: number; mix: { music: number; song: string } });
  const peakLevel = async () => { let p = 0; for (let i = 0; i < 15; i++) { p = Math.max(p, (await snd()).level); await page.waitForTimeout(100); } return p; };
  const enter = async (id: string, title: string, journeyShots = '') => {
    await page.locator(`[data-robot="${id}"]`).click();
    await expect(card).toContainText(title);
    await expect(page.getByRole('button', { name: 'Leave the shelter' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'View mission record' })).toBeHidden();
    // The camera walks across the clearing to the door and through it (about 2.6 s).
    if (journeyShots) {
      for (let i = 0; i < 3; i++) { await page.waitForTimeout(i ? 700 : 500); await shot(page, `${journeyShots}-${i}`); }
      await page.waitForTimeout(1500);
    } else await page.waitForTimeout(3000);
  };
  const leave = async () => {
    await page.getByRole('button', { name: 'Leave the shelter' }).click();
    await page.waitForTimeout(2800);
  };
  await enter('house-chat', 'Two neighbours, talking', 'c19-walk-in');
  await expect(bubble).toBeVisible();
  await expect(page.locator('.robot-marker:visible')).toHaveCount(0); // clearing markers hidden indoors
  await shot(page, 'c19-house-chat-0');
  expect((await snd()).mix).toMatchObject({ music: 1, song: 'lounge' });
  expect(await peakLevel()).toBeGreaterThan(0.02);
  await page.waitForTimeout(1200);
  await shot(page, 'c19-house-chat-1');
  await leave();
  await expect(page.locator('[data-robot="house-chat"]')).toBeFocused();
  expect((await snd()).mix.music).toBe(0);
  await enter('house-play', 'A mother and her child');
  expect((await snd()).mix).toMatchObject({ music: 1, song: 'play' });
  expect(await peakLevel()).toBeGreaterThan(0.02);
  for (let i = 0; i < 4; i++) { await shot(page, `c20-house-play-${i}`); await page.waitForTimeout(2500); }
  await page.keyboard.press('Escape');
  await page.waitForTimeout(2800);
  await enter('house-music', 'Music night');
  await expect(bubble).toBeVisible();
  await shot(page, 'c21-house-music');
  expect((await snd()).mix).toMatchObject({ music: 1, song: 'disco' });
  const peak = await peakLevel();
  console.log('music state', (await snd()).state, 'peak', peak.toFixed(3));
  expect(peak).toBeGreaterThan(0.02);
  await leave();
  expect((await snd()).mix.music).toBe(0);
  await shot(page, 'c22-back-outside');
  expect(errors).toEqual([]);
});

test('mobile touch: tap a robot, open its record', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await reachLanding(page);
  await toCommunity(page, 0.12);
  await expect(page.locator('#beat')).toBeInViewport();
  await shot(page, 'cm01-seed');
  await toCommunity(page, 1, 2600);
  await shot(page, 'cm02-explore');
  const marker = page.locator('.robot-marker:visible').first();
  await marker.tap();
  await expect(page.locator('#robot-card')).toBeInViewport({ ratio: 1 });
  await page.waitForTimeout(1500);
  await shot(page, 'cm03-focus');
  await page.getByRole('button', { name: 'View mission record' }).tap();
  await expect(page.getByRole('dialog', { name: /Mission record/ })).toBeVisible();
  await page.waitForTimeout(600);
  await shot(page, 'cm04-record');
  await context.close();
});

test('no WebGL: robots listed, records still open', async ({ playwright }) => {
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
  await page.evaluate(() => scrollTo({ top: innerHeight * 14.8, behavior: 'instant' }));
  await page.waitForTimeout(800);
  await toCommunity(page, 1, 1200);
  await expect(page.locator('#robots')).toHaveClass(/is-list/);
  await expect(page.getByRole('button', { name: /Maintenance unit/ })).toBeVisible();
  await page.getByRole('button', { name: /Two sampling rovers/ }).click();
  await page.getByRole('button', { name: 'View mission record' }).click();
  const record = page.getByRole('dialog', { name: /Mission record/ });
  await expect(record).toContainText('Portrait TBD (placeholder)');
  await expect(record.locator('dd.is-tbd')).toHaveCount(0);
  await expect(record).toContainText('Pip and Moss');
  await expect(record).toContainText('Odyssey AI, generation 3');
  await expect(record).toContainText('About 13 years');
  await shot(page, 'cf01-fallback-record');
  await browser.close();
});
