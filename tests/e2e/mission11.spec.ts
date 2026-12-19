import { expect, test } from '@playwright/test';

test('portrait chapter controls fit, retain history and use one canvas under reduced motion', async ({ page }) => {
  test.setTimeout(90000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({width:360,height:844});
  await page.goto('/');
  await page.waitForFunction(() => window.__HUMAN_STATUS__?.ready);
  const rail = page.getByTestId('journey-chapter-rail');
  const canvas = await page.locator('canvas').elementHandle();
  for (const width of [360,390,430,768]) {
    await page.setViewportSize({width,height:844});
    await expect(rail).toBeVisible();
    await expect.poll(() => rail.locator('button').evaluateAll(buttons =>
      buttons.every(button => {
        const bounds = button.getBoundingClientRect();
        return bounds.x >= 0 && bounds.right <= innerWidth && bounds.height >= 32;
      }))).toBe(true);
  }
  const select = async (id: string) => {
    await page.getByTestId('journey-chapter-btn-' + id).click();
    await page.waitForFunction(name => window.__HUMAN_NARRATIVE__?.activeChapterId === name, id);
  };
  await select('oxygen-carrier');
  await select('code-within');
  await page.goBack();
  await page.waitForFunction(() => window.__HUMAN_NARRATIVE__?.activeChapterId === 'oxygen-carrier');
  await page.goForward();
  await page.waitForFunction(() => window.__HUMAN_NARRATIVE__?.activeChapterId === 'code-within');
  await expect(page.getByTestId('narrative-loading-pill')).toBeHidden({timeout:20000});
  await expect(page.locator('canvas')).toHaveCount(1);
  expect(await canvas?.evaluate(el => el.isConnected)).toBe(true);
  await page.setViewportSize({width:360,height:844});
  await page.goto('/?view=atlas');
  await page.waitForFunction(() => window.__HUMAN_STATUS__?.ready);
  await page.getByTestId('mobile-nav-learning').click();
  await expect(page.getByTestId('lesson-skeleton')).toBeVisible();
});
