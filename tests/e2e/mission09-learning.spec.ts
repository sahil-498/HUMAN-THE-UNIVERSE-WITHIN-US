import fs from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const evidence = process.env.HUMAN_MISSION09_EVIDENCE;
async function capture(page: Page, name: string) {
  if (!evidence) return;
  await page.screenshot({ path: path.join(evidence, name + '.png'), animations: 'disabled' });
}

async function enterLearn(page: Page, mobile = false) {
  await page.goto('/?view=atlas');
  await page.waitForFunction(() => window.__HUMAN_STATUS__?.ready);
  await page.getByTestId(mobile ? 'mobile-nav-learning' : 'nav-learning').click();
  await expect(page.getByRole('heading', { name: 'Study the human body.' })).toBeVisible();
}

async function sampleRenderer(page: Page) {
  return page.evaluate(async () => {
    for (let frame = 0; frame < 90; frame++) {
      await new Promise<number>((resolve) => requestAnimationFrame(resolve));
    }
    return window.__HUMAN_PERF__;
  });
}

async function selectSystem(page: Page, system: string) {
  await page.getByRole('combobox', { name: 'System', exact: true }).selectOption(system);
}

test('runs guided lesson, real skeletal picking, feedback and persistent revision', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await enterLearn(page);
  await capture(page, 'pass2-learn-desktop');
  const guideStart = Date.now();
  await page.getByTestId('lesson-skeleton').click();
  await expect(page.getByRole('heading', { name: 'Trace the thigh' })).toBeVisible();
  await page.waitForFunction(() => window.__HUMAN_STATUS__?.ready && window.__HUMAN_STATUS__.selectedStructureId === 'FMA24475');
  if (evidence) fs.writeFileSync(path.join(evidence, 'lesson-telemetry.json'),
    JSON.stringify({ lessonOpenMs: Date.now() - guideStart }, null, 2) + '\n');
  await capture(page, 'pass2-guided-skeleton');
  await page.getByRole('button', { name: 'Favorite lesson' }).click();
  await page.getByRole('button', { name: 'Save structure' }).click();
  await page.getByRole('button', { name: 'Next stop' }).click();
  await page.getByRole('button', { name: 'Check understanding' }).click();
  await page.getByRole('radio', { name: 'Tibia', exact: true }).check();
  await page.getByRole('button', { name: 'Submit answer' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Correct' })).toBeVisible();
  await page.getByRole('button', { name: 'View results' }).click();
  await expect(page.getByText('Lesson complete.')).toBeVisible();

  await page.getByRole('button', { name: 'Return to Learn' }).click();
  await selectSystem(page, 'skeletal');
  await page.getByRole('button', { name: 'Start practice' }).click();
  await expect(page.getByText('Select the left femur.')).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Left femur', exact: true })).toBeEnabled();
  await page.waitForFunction(() => window.__HUMAN_STATUS__?.ready && window.__HUMAN_PERF__!.mountedPickableMeshes > 0);
  await capture(page, 'pass2-identification');
  // Anterior view: the specimen's left femoral shaft is on screen-right.
  await page.mouse.move(984, 334);
  await expect(page.getByTestId('hover-tooltip')).toHaveCount(0);
  await page.mouse.click(984, 334);
  await expect(page.getByRole('status').filter({ hasText: /^Correct/ })).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__HUMAN_STATUS__?.selectedStructureId)).toBe('FMA24475');
  await capture(page, 'pass2-correct-answer');

  await page.getByRole('button', { name: 'Next question' }).click();
  await page.getByRole('radio', { name: 'Left patella', exact: true }).check();
  await page.getByRole('button', { name: 'Submit answer' }).click();
  await expect(page.getByRole('status').filter({ hasText: /^Incorrect/ })).toBeVisible();
  await capture(page, 'pass2-incorrect-answer');
  await enterLearn(page);
  await page.getByRole('button', { name: 'Library' }).click();
  await expect(page.getByText('1 question marked for revision or answered incorrectly.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Bones of the lower limb' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Left femur' })).toBeVisible();
  await page.getByLabel('Collection name').fill('Lower limb studies');
  await page.getByRole('button', { name: 'Create collection' }).click();
  await page.getByText('Lower limb studies · 0 saved').click();
  await page.getByRole('checkbox', { name: 'Left femur' }).check();
  await expect(page.getByText('Lower limb studies · 1 saved')).toBeVisible();
  await capture(page, 'pass2-library');
  await page.getByRole('button', { name: 'Review questions' }).click();
  await page.getByRole('radio', { name: 'Right patella', exact: true }).check();
  await page.getByRole('button', { name: 'Submit answer' }).click();
  await page.getByRole('button', { name: 'View results' }).click();
  await page.getByRole('button', { name: 'Library' }).click();
  await expect(page.getByRole('button', { name: 'Review questions' })).toBeDisabled();
  expect(errors).toEqual([]);
});

test('runs dissection, physiology and an exam without mid-exam feedback', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await enterLearn(page);
  await page.getByRole('button', { name: 'Dissection challenge' }).click();
  await expect(page.getByRole('radio', { name: 'Right kidney' })).toBeDisabled();
  await page.getByRole('button', { name: 'Remove superficial layer' }).click();
  await expect(page.getByRole('radio', { name: 'Right kidney' })).toBeEnabled();
  await page.waitForFunction(() => window.__HUMAN_STATUS__?.ready);
  await capture(page, 'pass2-dissection');
  await page.getByRole('button', { name: 'Restore superficial layer' }).click();
  await expect(page.getByRole('radio', { name: 'Right kidney' })).toBeDisabled();
  await page.getByRole('button', { name: 'End session' }).click();

  await page.getByRole('button', { name: 'Physiology challenge' }).click();
  await expect(page.getByRole('button', { name: 'Play simulation' })).toBeVisible();
  await page.getByLabel('Scrub simulation').fill('320');
  await capture(page, 'pass2-physiology');
  await page.getByRole('radio', { name: 'Isovolumetric contraction' }).check();
  await page.getByRole('button', { name: 'Submit answer' }).click();
  await expect(page.getByRole('status').filter({ hasText: /^Correct/ })).toBeVisible();
  await page.getByRole('button', { name: 'End session' }).click();

  await selectSystem(page, 'integumentary');
  await page.getByRole('checkbox', { name: 'Timed exam' }).check();
  await page.getByRole('button', { name: 'Start study exam' }).click();
  await expect(page.getByLabel('Time remaining')).toBeVisible();
  for (const name of ['Stratum corneum', 'Sweat evaporating', 'Epidermis', 'Melanocytes', 'Stratum basale', 'Palms and soles']) {
    await page.getByRole('radio', { name, exact: true }).check();
    await page.getByRole('button', { name: 'Submit answer' }).click();
    await expect(page.locator('.learn-feedback')).toHaveCount(0);
  }
  await expect(page.getByRole('heading', { name: 'Study results' })).toBeVisible();
  await expect(page.locator('.learn-score')).toContainText('6 / 6 correct');
  await capture(page, 'pass2-exam-results');
});

test('switches paired references in one canvas and preserves corresponding selection and layers', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await enterLearn(page);
  await page.getByRole('button', { name: 'Compare' }).click();
  await page.getByLabel('Linked landmark').selectOption('FMA24475');
  await page.getByLabel('Show urinary context').check();
  await page.waitForFunction(() => window.__HUMAN_STATUS__?.ready &&
    window.__HUMAN_STATUS__.loadedBundles.includes('atlas-urinary'));
  await capture(page, 'pass2-comparison-male');
  const canvas = await page.locator('canvas').elementHandle();
  const start = Date.now();
  await page.getByRole('button', { name: 'Female reference', exact: true }).click();
  await page.waitForFunction(() => window.__HUMAN_STATUS__?.ready &&
    window.__HUMAN_STATUS__.activeMode === 'full-body-female' &&
    window.__HUMAN_STATUS__.loadedBundles.includes('atlas-urinary-female'));
  const fullBodySwitchMs = Date.now() - start;
  await expect(page.getByLabel('Linked landmark')).toHaveValue('FMA24475');
  expect(await page.evaluate((initial) => document.querySelector('canvas') === initial, canvas)).toBe(true);
  const female = await sampleRenderer(page);
  await capture(page, 'pass2-comparison-female');

  await page.getByLabel('Comparison topic').selectOption('1');
  await page.getByLabel('Linked landmark').selectOption('HRA_VH_M_kidney_capsule_L');
  await page.waitForFunction(() => window.__HUMAN_STATUS__?.ready &&
    window.__HUMAN_STATUS__.loadedBundles.includes('hra-kidney-left-male'));
  await capture(page, 'pass2-comparison-left-kidney');
  const kidneyStart = Date.now();
  await page.getByRole('button', { name: 'Right kidney', exact: true }).click();
  await page.waitForFunction(() => window.__HUMAN_STATUS__?.ready &&
    window.__HUMAN_STATUS__.loadedBundles.includes('hra-kidney-right-male'));
  await expect(page.getByLabel('Linked landmark')).toHaveValue('HRA_VH_M_kidney_capsule_R');
  const kidneySwitchMs = Date.now() - kidneyStart;
  const kidney = await sampleRenderer(page);
  expect(kidney!.mountedPickableMeshes).toBeLessThan(female!.mountedPickableMeshes);
  expect(kidney!.geometries).toBeLessThanOrEqual(female!.geometries + 3);
  await capture(page, 'pass2-comparison-bilateral');
  if (evidence) fs.writeFileSync(path.join(evidence, 'comparison-telemetry.json'),
    JSON.stringify({ fullBodySwitchMs, kidneySwitchMs, female, kidney }, null, 2) + '\n');
});

test.describe('Mobile learning controls', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });

  test('mobile Learn is keyboard and touch operable at 390 × 844 in reduced motion', async ({ page }) => {
    await enterLearn(page, true);
    await expect(page.getByRole('navigation', { name: 'Learning navigation' })).toBeVisible();
    await capture(page, 'pass2-learn-mobile-reduced');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
    const atlasButton = await page.getByRole('button', { name: 'Atlas', exact: true }).boundingBox();
    expect(atlasButton!.x + atlasButton!.width).toBeLessThanOrEqual(390);
    expect(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(true);
    const accessibility = await new AxeBuilder({ page }).analyze();
    expect(accessibility.violations).toEqual([]);
    await selectSystem(page, 'skeletal');
    await page.getByRole('button', { name: 'Start practice' }).tap();
    await expect(page.getByRole('heading', { name: 'Identify the structure' })).toBeVisible();
    await page.waitForFunction(() => window.__HUMAN_STATUS__?.ready && window.__HUMAN_PERF__!.mountedPickableMeshes > 0);
    await capture(page, 'pass2-identification-mobile-reduced');
    await page.touchscreen.tap(234, 171);
    await expect(page.getByRole('status').filter({ hasText: /^Correct/ })).toBeVisible();
    await page.getByRole('button', { name: 'Next question' }).tap();
    const answer = page.getByRole('radio', { name: 'Right patella', exact: true });
    await answer.focus();
    await page.keyboard.press('Space');
    await expect(answer).toBeChecked();
    await page.getByRole('button', { name: 'Submit answer' }).tap();
    await expect(page.getByRole('status').filter({ hasText: /^Correct/ })).toBeVisible();
    await page.getByRole('button', { name: 'Compare' }).tap();
    await page.getByRole('button', { name: 'Female reference', exact: true }).tap();
    await expect(page.getByRole('button', { name: 'Female reference', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await page.waitForFunction(() => window.__HUMAN_STATUS__?.ready &&
      window.__HUMAN_STATUS__.loadedBundles.includes('atlas-skeletal-female'));
    await expect(page.locator('canvas')).toHaveCount(1);
    await capture(page, 'pass2-comparison-mobile-reduced');
  });
});
