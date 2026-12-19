import { expect, test } from '@playwright/test';

test.describe('Mission 07: Female Reference Anatomy, Deep Organ Studios & Comparison', () => {
  test('loads full-body female atlas across systems, switches Male/Female cleanly, and opens new studios', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    // 1. Load Female Full-Body Atlas directly
    await page.goto('/?view=atlas&mode=full-body-female', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__HUMAN_STATUS__?.ready === true, null, {
      timeout: 30_000,
    });

    const femaleStatus = await page.evaluate(() => window.__HUMAN_STATUS__);
    expect(femaleStatus?.activeMode).toBe('full-body-female');
    // Must load multiple female organ systems, NOT just skeleton!
    expect((femaleStatus?.loadedBundles?.length ?? 0)).toBeGreaterThanOrEqual(8);

    // 2. Verify Mode Button shows "Female Atlas" and Male/Female switch preserves clean GPU state
    await expect(page.getByTestId('mode-btn-full-body-female')).toContainText('Female Atlas');
    await page.getByTestId('mode-btn-full-body-male').click();
    await page.waitForFunction(
      () => window.__HUMAN_STATUS__?.activeMode === 'full-body-male' && window.__HUMAN_STATUS__?.ready === true,
      null,
      { timeout: 30_000 },
    );

    // 3. Open Female Pelvic & Reproductive Studio + inspect typed relationships & nested breadcrumb
    await page.goto(
      '/?view=atlas&mode=deep-organ&organ=hra-pelvis-reproductive-female&focus=HRA_VH_F_body_of_uterus',
      { waitUntil: 'domcontentloaded' },
    );
    await page.waitForFunction(() => window.__HUMAN_STATUS__?.ready === true, null, {
      timeout: 30_000,
    });
    await expect(page.getByTestId('inspector-common-name')).toContainText(/uterus/i);
    await expect(page.getByTestId('inspector-hierarchy-breadcrumb')).toBeVisible();
    await expect(page.getByTestId('inspector-provenance-badge')).toContainText('Female Reference');

    await page.getByTestId('inspector-tab-relations').click();
    await expect(page.getByTestId('typed-relations-list')).toBeVisible();

    // 4. Open Female Breast & Mammary Studio
    await page.goto(
      '/?view=atlas&mode=deep-organ&organ=hra-mammary-female&focus=HRA_VH_F_mammary_lobes_L',
      { waitUntil: 'domcontentloaded' },
    );
    await page.waitForFunction(() => window.__HUMAN_STATUS__?.ready === true, null, {
      timeout: 30_000,
    });
    await expect(page.getByTestId('inspector-common-name')).toContainText(/mammary/i);

    // 5. Open Male Pelvic & Prostate Studio
    await page.goto(
      '/?view=atlas&mode=deep-organ&organ=hra-prostate-pelvis-male&focus=HRA_VH_M_base_of_prostate',
      { waitUntil: 'domcontentloaded' },
    );
    await page.waitForFunction(() => window.__HUMAN_STATUS__?.ready === true, null, {
      timeout: 30_000,
    });
    await expect(page.getByTestId('inspector-common-name')).toContainText(/prostate/i);

    // 6. Open Separate Pregnancy-Context Placenta Studio and verify explicit context badge
    await page.goto(
      '/?view=atlas&mode=deep-organ&organ=hra-placenta-female&focus=HRA_VH_F_placenta_vessels',
      { waitUntil: 'domcontentloaded' },
    );
    await page.waitForFunction(() => window.__HUMAN_STATUS__?.ready === true, null, {
      timeout: 30_000,
    });
    await expect(page.getByTestId('inspector-reproductive-context-badge')).toContainText(
      'Pregnancy Reference Context Only',
    );

    // 7. Open Male / Female Comparison Modal
    await page.getByTestId('open-comparison-modal-btn').click();
    await expect(page.getByTestId('anatomical-comparison-panel')).toBeVisible();
    await page.getByTestId('close-modal-btn').click();

    // 8. Open Coverage Matrix Modal and verify machine-readable summary grid
    await page.getByTestId('open-coverage-modal-btn').click();
    await expect(page.getByTestId('coverage-summary-grid')).toBeVisible();
    await page.getByTestId('close-modal-btn').click();

    // 9. Verify Cinematic Hero Female Reference switch
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__HUMAN_STATUS__?.ready === true, null, {
      timeout: 30_000,
    });
    await page.getByTestId('hero-sex-female').click();
    await page.waitForFunction(
      () =>
        window.__HUMAN_STATUS__?.activeMode === 'full-body-female' &&
        window.__HUMAN_STATUS__?.ready === true,
      null,
      { timeout: 30_000 },
    );

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
