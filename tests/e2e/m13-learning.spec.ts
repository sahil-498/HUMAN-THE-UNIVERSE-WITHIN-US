import { expect, test } from '@playwright/test';

for (const [system, answers] of [
  ['skeletal', ['Left femur', 'Right patella', 'Left fibula']],
  ['reproductive', ['Left ovary', 'Uterine cervix']],
  ['sensory', ['Right stapes', 'Right optic nerve', 'Right incus']],
] as const) {
  test('keyboard identification in ' + system, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/?view=atlas');
    await page.waitForFunction(() => window.__HUMAN_STATUS__?.ready);
    await page.getByTestId('nav-learning').click();
    await page.getByRole('combobox', { name: 'System', exact: true }).selectOption(system);
    await page.getByRole('button', { name: 'Start practice' }).click();
    for (const [index, name] of answers.entries()) {
      if (index) await page.getByRole('button', { name: 'Next question' }).click();
      const answer = page.getByRole('radio', { name, exact: true });
      await expect(answer).toBeEnabled();
      await page.waitForFunction(() => window.__HUMAN_STATUS__?.ready &&
        (window.__HUMAN_PERF__?.mountedPickableMeshes ?? 0) > 0);
      await answer.press('Space');
      await expect(answer).toBeChecked();
      if (process.env.HUMAN_EVIDENCE && index === answers.length - 1) {
        await page.screenshot({ path: process.env.HUMAN_EVIDENCE + '/identify-' + system + '.jpg' });
      }
      await page.getByRole('button', { name: 'Submit answer' }).press('Enter');
      await expect(page.getByRole('status').filter({ hasText: /^Correct/ })).toBeVisible();
    }
  });
}

test('search pages through results, dismisses on Tab and opens a corrected side', async ({ page }) => {
  await page.goto('/?view=atlas');
  await page.waitForFunction(() => window.__HUMAN_STATUS__?.ready);
  const input = page.getByTestId('anatomy-search-input');
  await input.fill('nerve');
  await input.press('PageDown');
  await expect(input).toHaveAttribute('aria-activedescendant', 'header-option-5');
  await input.press('PageUp');
  await expect(input).toHaveAttribute('aria-activedescendant', 'header-option-0');
  await input.press('Tab');
  await expect(input).toHaveAttribute('aria-expanded', 'false');
  await input.fill('left cardinal ligament');
  await page.getByTestId('search-result-HRA_VH_F_left_cardinal_ligament_of_uterus').click();
  await page.waitForFunction(() => window.__HUMAN_STATUS__?.selectedStructureId ===
    'HRA_VH_F_left_cardinal_ligament_of_uterus');
});
