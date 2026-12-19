import { expect, test } from '@playwright/test';

test('holds Female Atlas through a cold Denver load and returns in the same canvas', async ({ page }) => {
  await page.goto('/?view=atlas&mode=full-body-female');
  await page.waitForFunction(() => window.__HUMAN_STATUS__?.ready);
  const canvas = await page.locator('canvas').elementHandle();
  let finish!: () => void;
  const pending = new Promise<void>((resolve) => { finish = resolve; });
  await page.route('**/du-lower-limb-female.glb', async (route) => {
    await pending;
    await route.continue();
  });
  const viewport = page.locator('#anatomy-viewport');
  try {
    await page.getByTestId('denver-studio').click();
    await expect(viewport).toHaveAttribute('data-holding-specimen', 'true');
    await expect.poll(() => page.evaluate(() =>
      window.__HUMAN_VIEW__?.('bundle-atlas-skeletal-female').objectVisible)).toBe(true);
  } finally {
    finish();
  }
  await page.waitForFunction(() => window.__HUMAN_STATUS__?.ready &&
    window.__HUMAN_STATUS__.loadedBundles.includes('du-lower-limb-female') &&
    window.__HUMAN_PERF__?.mountedPickableMeshes === 128);
  await expect(viewport).toHaveAttribute('data-holding-specimen', 'false');
  await page.getByTestId('denver-return').click();
  await page.waitForFunction(() => window.__HUMAN_STATUS__?.ready &&
    window.__HUMAN_STATUS__.activeMode === 'full-body-female');
  expect(await canvas?.evaluate((el) => el.isConnected)).toBe(true);
});

test('restores WebGL and exposes the searchable directory without WebGL', async ({ page, context }) => {
  await page.goto('/?view=atlas');
  await page.waitForFunction(() => window.__HUMAN_STATUS__?.ready);
  const canvas = page.locator('canvas');
  await canvas.evaluate((element: HTMLCanvasElement) => {
    const ext = element.getContext('webgl2')!.getExtension('WEBGL_lose_context');
    if (!ext) throw Error('WEBGL_lose_context unavailable');
    element.addEventListener('webglcontextlost', () => {
      setTimeout(() => ext.restoreContext(), 800);
    }, { once: true });
    ext.loseContext();
  });
  await expect(page.getByRole('alert').filter({ hasText: /WebGL graphics context/ })).toBeVisible();
  await page.waitForFunction(() => window.__HUMAN_STATUS__?.ready &&
    !window.__HUMAN_STATUS__.contextLost && (window.__HUMAN_PERF__?.calls ?? 0) > 0);
  expect(await canvas.evaluate((el: HTMLCanvasElement) => el.getContext('webgl2')!.getError())).toBe(0);

  const fallback = await context.newPage();
  await fallback.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      value(this: HTMLCanvasElement, type: string, ...args: unknown[]) {
        if (type.startsWith('webgl')) return null;
        return Reflect.apply(getContext, this, [type, ...args]);
      },
    });
  });
  await fallback.goto('/?view=atlas');
  await expect(fallback.getByRole('heading', { name: '3D Graphics Acceleration Unavailable' })).toBeVisible();
  await fallback.getByRole('searchbox', { name: 'Search anatomical directory' }).fill('left femur');
  await fallback.getByRole('button', { name: /left femur/i }).first().click();
  await expect(fallback.getByRole('heading', { name: 'Left femur', exact: true })).toBeVisible();
  await expect(fallback.locator('canvas')).toHaveCount(0);
});

test('holds the cinematic macro subject until a cold microscopic module commits', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.waitForFunction(() => window.__HUMAN_STATUS__?.ready);
  let finish!: () => void;
  const pending = new Promise<void>((resolve) => { finish = resolve; });
  await page.route('**/MicroscopicStage-*.js', async (route) => {
    await pending;
    await route.continue();
  });
  const viewport = page.locator('#anatomy-viewport');
  try {
    await page.getByTestId('journey-chapter-btn-into-the-bloodstream').click();
    await expect(viewport).toHaveAttribute('data-holding-specimen', 'true');
    await expect.poll(() => page.evaluate(() => window.__HUMAN_PERF__?.calls ?? 0)).toBeGreaterThan(0);
    await expect.poll(() => page.evaluate(() => window.__HUMAN_STATUS__?.ready)).toBe(false);
  } finally {
    finish();
  }
  await page.waitForFunction(() => window.__HUMAN_STATUS__?.ready &&
    window.__HUMAN_NARRATIVE__?.activeChapterId === 'into-the-bloodstream' &&
    window.__HUMAN_MICRO__?.activeMicroScene === 'bloodstream' &&
    (window.__HUMAN_PERF__?.calls ?? 0) > 0);
  await expect(viewport).toHaveAttribute('data-holding-specimen', 'false');
});

test('completes the three new lessons using their selected atlas references and knowledge checks', async ({ page }) => {
  await page.goto('/?view=atlas');
  await page.waitForFunction(() => window.__HUMAN_STATUS__?.ready);
  await page.getByTestId('nav-learning').click();

  for (const entry of [
    { id: 'integumentary', steps: 2, structure: 'FMA10462', answer: 'Stratum corneum' },
    { id: 'lymphatic', steps: 2, structure: 'FMA7196', answer: 'Systemic veins' },
    { id: 'immune', steps: 3, structure: 'FMA71195', answer: 'Thymus' },
  ]) {
    await page.getByTestId('lesson-' + entry.id).click();
    for (let i = 1; i < entry.steps; ++i) {
      await page.getByRole('button', { name: 'Next stop' }).click();
      if (i === 1) {
        await page.waitForFunction((id) => window.__HUMAN_STATUS__?.ready &&
          window.__HUMAN_STATUS__.selectedStructureId === id, entry.structure);
      }
    }
    await page.getByRole('button', { name: 'Check understanding' }).click();
    await page.getByRole('radio', { name: entry.answer, exact: true }).check();
    await page.getByRole('button', { name: 'Submit answer' }).click();
    await page.getByRole('button', { name: 'View results' }).click();
    await expect(page.getByText('Lesson complete.', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Lessons', exact: true }).click();
  }
});
