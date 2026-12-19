import { expect, test } from '@playwright/test';

for (const mobile of [false, true]) {
  test.describe(mobile ? 'Phone tutorial' : 'Desktop tutorial', () => {
    test.use({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
      isMobile: mobile, hasTouch: mobile, reducedMotion: 'reduce',
    });
    test('first visit opens a real specimen and remembers the reading level', async ({ page }) => {
      const button = (name: string) => page.getByRole('button', { name, exact: true });
      const capture = async (name: string) => {
        if (process.env.HUMAN_EVIDENCE) await page.screenshot({
          path: process.env.HUMAN_EVIDENCE + '/guide-' + (mobile ? 'phone' : 'desktop') + '-' + name + '.jpg',
          animations: 'disabled',
        });
      };
      await page.goto('/');
      await page.waitForFunction(() => window.__HUMAN_STATUS__?.ready);
      const guide = page.getByTestId('first-visit-guide');
      await expect(guide).toContainText('1 of 3');
      await capture('welcome');
      await button('Next tip').press('Enter');
      await expect(guide).toContainText('2 of 3');
      await button('Back').click();
      await button('Next tip').click();
      await button('Next tip').click();
      await expect(guide).toContainText('3 of 3');
      await capture('exercise');
      await button('Inspect left femur').click();
      await page.waitForFunction(() => window.__HUMAN_STATUS__?.selectedStructureId === 'FMA24475');
      const select = page.getByTestId('reading-level');
      await expect(select).toHaveValue('college');
      const explanations = new Set<string>();
      for (const level of ['school', 'college', 'professional', 'scientific']) {
        await select.selectOption(level);
        const copy = page.getByTestId('level-explanation');
        await expect(copy).not.toBeEmpty();
        explanations.add(await copy.innerText());
        await select.scrollIntoViewIfNeeded();
        if (level === 'school' || level === 'scientific') await capture(level);
      }
      expect(explanations.size).toBe(4);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.goto('/');
      await expect(guide).toHaveCount(0);
      await button('Replay tutorial').click();
      await button('Skip tutorial').click();
      await expect(button('Replay tutorial')).toBeFocused();
      await page.goto('/?view=atlas&focus=FMA24475');
      await expect(select).toHaveValue('scientific', { timeout: 15000 });
    });
  });
}
