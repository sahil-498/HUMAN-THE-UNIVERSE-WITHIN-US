import { expect, test } from '@playwright/test';

test.describe('Mission 7B: Bilateral Eyes/Kidneys, Ear & Dental Studios, Nested Inspector, Coverage Dashboard & Mobile', () => {
  test('verifies bilateral left/right eyes, SPL 15-part ear studio, dental studio, nested hierarchy, search, and coverage dashboard', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    // 1. Load Male Right Eye Studio directly & verify bilateral selector + nested breadcrumb
    await page.goto(
      '/?view=atlas&mode=deep-organ&organ=hra-eye-right-male&focus=HRA_VH_M_retina_R',
      { waitUntil: 'domcontentloaded' },
    );
    await page.waitForFunction(() => window.__HUMAN_STATUS__?.ready === true, null, {
      timeout: 30_000,
    });
    await expect(page.getByTestId('inspector-common-name')).toContainText(/right retina/i);
    await expect(page.getByTestId('inspector-hierarchy-breadcrumb')).toContainText('Right eye');
    await expect(page.getByTestId('inspector-bilateral-counterpart-btn')).toBeVisible();

    // Verify Deep Organ selector exposes BOTH Left & Right Eye studios for Male & Female
    const organSelect = page.getByTestId('deep-organ-select');
    await expect(organSelect).toBeVisible();
    const optionValues = await organSelect.locator('option').evaluateAll((els) =>
      els.map((e) => (e as HTMLOptionElement).value),
    );
    expect(optionValues).toContain('hra-eye-left-male');
    expect(optionValues).toContain('hra-eye-right-male');
    expect(optionValues).toContain('hra-eye-left-female');
    expect(optionValues).toContain('hra-eye-right-female');
    expect(optionValues).toContain('hra-kidney-left-male');
    expect(optionValues).toContain('hra-kidney-right-male');
    expect(optionValues).toContain('spl-ear-middle-inner-right');
    expect(optionValues).toContain('bp3d-dental-arch-male');

    // Click Bilateral Counterpart button to jump from Right Retina -> Left Retina cleanly
    await page.getByTestId('inspector-bilateral-counterpart-btn').click();
    await expect(page.getByTestId('inspector-common-name')).toContainText(/left retina/i);

    // 2. Search "eye" and verify both left and right eye hits appear with availability badges
    const searchInput = page.getByTestId('anatomy-search-input');
    await searchInput.fill('eye');
    const results = page.getByTestId('anatomy-search-results');
    await expect(results).toBeVisible();
    const resultsText = await results.innerText();
    expect(resultsText.toLowerCase()).toContain('left');
    expect(resultsText.toLowerCase()).toContain('right');
    await searchInput.fill('');

    // 3. Open SPL 15-Part Middle & Inner Ear Studio & inspect nested Stapes -> Parent Ear navigation
    await page.goto(
      '/?view=atlas&mode=deep-organ&organ=spl-ear-middle-inner-right&focus=SPL_EAR_STAPES_R',
      { waitUntil: 'domcontentloaded' },
    );
    await page.waitForFunction(() => window.__HUMAN_STATUS__?.ready === true, null, {
      timeout: 30_000,
    });
    await expect(page.getByTestId('inspector-common-name')).toContainText(/right stapes/i);
    await expect(page.getByTestId('inspector-provenance-badge')).toContainText('Shared Reference');
    await expect(page.getByTestId('breadcrumb-parent-SPL_EAR_MIDDLE_INNER_R')).toBeVisible();
    await page.getByTestId('breadcrumb-parent-SPL_EAR_MIDDLE_INNER_R').click();
    await expect(page.getByTestId('inspector-common-name')).toContainText(/middle & inner ear/i);

    // 4. Open Dental & Oral Arch Studio & verify FDI tooth searchability
    await page.goto(
      '/?view=atlas&mode=deep-organ&organ=bp3d-dental-arch-male&focus=FMA55698',
      { waitUntil: 'domcontentloaded' },
    );
    await page.waitForFunction(() => window.__HUMAN_STATUS__?.ready === true, null, {
      timeout: 30_000,
    });
    await expect(page.getByTestId('inspector-common-name')).toContainText(/right upper first secondary molar/i);

    // 5. Open Anatomical Coverage Dashboard & exercise reference/system filters
    await page.getByTestId('open-coverage-modal-btn').click();
    await expect(page.getByTestId('coverage-methodology-note')).toBeVisible();
    await expect(page.getByTestId('coverage-summary-grid')).toContainText('3,018');
    await expect(page.getByTestId('coverage-dashboard-filters')).toBeVisible();
    await page.getByTestId('coverage-ref-filter-female').click();
    await expect(page.getByTestId('coverage-domain-sensory')).toBeVisible();
    await page.getByTestId('coverage-system-select').selectOption('sensory');
    await expect(page.getByTestId('coverage-domain-sensory')).toBeVisible();
    await page.getByTestId('close-modal-btn').click();

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('verifies mobile search palette and structure inspector at 390x844 viewport', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/?view=atlas&mode=full-body-female', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__HUMAN_STATUS__?.ready === true, null, {
      timeout: 30_000,
    });

    await page.getByTestId('mobile-search-trigger-btn').click();
    const palette = page.getByTestId('search-palette-dialog');
    await expect(palette).toBeVisible();
    await palette.locator('input[type="search"]').fill('right eye');
    await expect(palette).toContainText(/right eye/i);
    const search = palette.getByRole('combobox');
    await search.press('ArrowDown');
    await expect(search).toHaveAttribute('aria-activedescendant', 'palette-option-1');
    await expect(palette.getByRole('option').nth(1)).toHaveAttribute('aria-selected', 'true');
    await search.press('Escape');
    await expect(page.getByTestId('mobile-search-trigger-btn')).toBeFocused();
    await page.getByTestId('mobile-search-trigger-btn').click();
    await search.fill('right eye');
    await palette.getByRole('option').first().click();

    await expect(page.getByTestId('inspector-common-name')).toBeVisible();
    expect(consoleErrors).toEqual([]);
  });
});
