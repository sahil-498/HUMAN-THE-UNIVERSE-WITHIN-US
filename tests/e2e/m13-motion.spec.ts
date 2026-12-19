import { expect, test } from '@playwright/test';

test('preserves bloodstream and its camera until cold oxyhemoglobin mounts', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  let release!: () => void;
  const pending = new Promise<void>((resolve) => { release = resolve; });
  await page.route('**/data/molecules/2dn1.json', async (route) => {
    await pending;
    await route.continue();
  });
  await page.goto('/');
  const viewport = page.locator('#anatomy-viewport');
  try {
    await page.getByTestId('journey-chapter-btn-into-the-bloodstream').click();
    await page.waitForFunction(() => window.__HUMAN_STATUS__?.activeMode === 'micro' &&
      window.__HUMAN_STATUS__.ready && window.__HUMAN_MICRO__?.activeMicroScene === 'bloodstream');
    const eye = await page.evaluate(() => window.__HUMAN_VIEW__!().cameraPosition);
    await page.getByTestId('journey-chapter-btn-oxygen-carrier').click();
    await expect(viewport).toHaveAttribute('data-holding-specimen', 'true');
    const held = await page.evaluate(async () => {
      for (let i = 0; i < 15; i++) {
        await new Promise(requestAnimationFrame);
        if (!window.__HUMAN_VIEW__?.('microscopic-stage').objectVisible ||
            !window.__HUMAN_PERF__?.triangles || window.__HUMAN_STATUS__?.ready) return null;
      }
      return window.__HUMAN_VIEW__!().cameraPosition;
    });
    expect(held).toEqual(eye);
  } finally {
    release();
  }
  await page.waitForFunction(() => window.__HUMAN_MICRO__?.molecularReady &&
    window.__HUMAN_STATUS__?.ready && window.__HUMAN_VIEW__?.('molecular-stage-2dn1').objectVisible === true &&
    window.__HUMAN_VIEW__('microscopic-stage').objectVisible === undefined);
  await expect(viewport).toHaveAttribute('data-holding-specimen', 'false');
  await expect(page.locator('canvas')).toHaveCount(1);
});
