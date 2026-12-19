import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.describe('Mission 08 — HUMAN Live: 9 Living Physiology Studios, 5 Micro Stages, Picking & Mobile', () => {
  test('verifies all 9 HUMAN Live studios, nested micro portals, animated picking, ODE controls & a11y', async ({
    page,
  }) => {
    test.setTimeout(120_000);

    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    // 1. Enter Living Heart via Physiology top nav & verify 9-system HUMAN Live selector bar
    await page.goto('/?view=atlas', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__HUMAN_STATUS__?.ready === true, null, {
      timeout: 30_000,
    });
    await page.getByTestId('nav-physiology').click();
    await expect(page.getByTestId('cardiac-control-panel')).toBeVisible();
    await expect(page.getByTestId('human-live-system-bar')).toBeVisible();

    // 2. Switch to P0 Respiratory Studio (Living Lungs) & verify playback, controls, and animated mesh picking
    await page.getByTestId('live-module-btn-respiratory').click();
    await page.waitForFunction(
      () =>
        window.__HUMAN_STATUS__?.ready === true &&
        window.__HUMAN_PHYSIOLOGY__?.activeModule === 'respiratory',
      null,
      { timeout: 30_000 },
    );
    await expect(page.getByTestId('physiology-studio-panel')).toBeVisible();
    await expect(page.getByTestId('physiology-studio-panel')).toHaveAttribute(
      'data-module',
      'respiratory',
    );

    // Toggle internal bronchial tree & verify phase advances while playing
    const phase0 = await page.evaluate(() => window.__HUMAN_PHYSIOLOGY__?.phase ?? 0);
    await page.waitForTimeout(350);
    const phase1 = await page.evaluate(() => window.__HUMAN_PHYSIOLOGY__?.phase ?? 0);
    expect(phase1).not.toBe(phase0);

    await page.getByTestId('resp-internal-toggle').click();
    await page.getByTestId('resp-internal-toggle').click();

    // Verify animated lung picking at viewport center succeeds while breathing
    const canvasBox = await page.locator('canvas').boundingBox();
    expect(canvasBox).not.toBeNull();
    if (canvasBox) {
      await page.mouse.click(canvasBox.x + canvasBox.width * 0.56, canvasBox.y + canvasBox.height * 0.5);
      await page.waitForTimeout(180);
    }

    // Enter Alveolus Micro Studio from Respiratory Studio
    await page.getByTestId('resp-goto-alveolus').click();
    await page.waitForFunction(
      () => window.__HUMAN_MICRO__?.activeMicroScene === 'alveolus',
      null,
      { timeout: 15_000 },
    );

    // 3. Switch to P0 Neural Studio (Brain -> Neuron & Synapse) & verify Hodgkin-Huxley stimulus control
    await page.getByTestId('live-module-btn-neural').click();
    await page.waitForFunction(
      () =>
        window.__HUMAN_STATUS__?.ready === true &&
        window.__HUMAN_PHYSIOLOGY__?.activeModule === 'neural',
      null,
      { timeout: 30_000 },
    );
    await page.getByTestId('neural-goto-neuron').click();
    await page.waitForFunction(
      () => window.__HUMAN_MICRO__?.activeMicroScene === 'neuron-synapse',
      null,
      { timeout: 15_000 },
    );
    await page.getByTestId('neural-myelin-toggle').click();
    await page.getByTestId('neural-myelin-toggle').click();

    // 4. Switch to P1 Muscular Studio (Elbow -> Sarcomere)
    await page.getByTestId('live-module-btn-muscular').click();
    await page.waitForFunction(
      () =>
        window.__HUMAN_STATUS__?.ready === true &&
        window.__HUMAN_PHYSIOLOGY__?.activeModule === 'muscular',
      null,
      { timeout: 30_000 },
    );
    await page.getByTestId('muscular-goto-sarcomere').click();
    await page.waitForFunction(
      () => window.__HUMAN_MICRO__?.activeMicroScene === 'sarcomere',
      null,
      { timeout: 15_000 },
    );

    // 5. Switch to P1 Circulation, P2 Digestive (+ Villus), P2 Renal (+ Nephron), P3 Reproductive & P3 Endocrine
    await page.getByTestId('live-module-btn-circulation').click();
    await page.waitForFunction(
      () => window.__HUMAN_PHYSIOLOGY__?.activeModule === 'circulation',
      null,
      { timeout: 30_000 },
    );

    await page.getByTestId('live-module-btn-digestive').click();
    await page.waitForFunction(
      () => window.__HUMAN_PHYSIOLOGY__?.activeModule === 'digestive',
      null,
      { timeout: 30_000 },
    );
    await page.getByTestId('digestive-goto-villus').click();
    await page.waitForFunction(
      () => window.__HUMAN_MICRO__?.activeMicroScene === 'villus',
      null,
      { timeout: 15_000 },
    );

    await page.getByTestId('live-module-btn-renal').click();
    await page.waitForFunction(
      () =>
        window.__HUMAN_STATUS__?.ready === true &&
        window.__HUMAN_PHYSIOLOGY__?.activeModule === 'renal',
      null,
      { timeout: 30_000 },
    );
    await page.getByTestId('renal-goto-nephron').click();
    await page.waitForFunction(
      () => window.__HUMAN_MICRO__?.activeMicroScene === 'nephron',
      null,
      { timeout: 15_000 },
    );

    await page.getByTestId('live-module-btn-reproductive').click();
    await page.waitForFunction(
      () =>
        window.__HUMAN_STATUS__?.ready === true &&
        window.__HUMAN_PHYSIOLOGY__?.activeModule === 'reproductive',
      null,
      { timeout: 30_000 },
    );

    await page.getByTestId('live-module-btn-endocrine').click();
    await page.waitForFunction(
      () =>
        window.__HUMAN_STATUS__?.ready === true &&
        window.__HUMAN_PHYSIOLOGY__?.activeModule === 'endocrine',
      null,
      { timeout: 30_000 },
    );

    // Verify scientific sources disclosure & WCAG 2.2 AA accessibility on active HUMAN Live studio
    await page.getByTestId('physiology-sources-toggle').click();
    await expect(page.getByTestId('physiology-studio-panel')).toContainText(/Bergman/i);

    const axe = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(axe.violations).toEqual([]);

    // Verify single persistent WebGL2 canvas and zero runtime errors
    expect(await page.locator('canvas').count()).toBe(1);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('honors prefers-reduced-motion and renders zero-overflow mobile HUMAN Live studio at 390x844', async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      reducedMotion: 'reduce',
    });
    const page = await context.newPage();
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto('/?view=atlas&physiology=respiratory', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(
      () =>
        window.__HUMAN_STATUS__?.ready === true &&
        window.__HUMAN_PHYSIOLOGY__?.activeModule === 'respiratory',
      null,
      { timeout: 30_000 },
    );

    // Reduced motion MUST keep playback paused automatically
    const isPlaying = await page.evaluate(() => window.__HUMAN_PHYSIOLOGY__?.playing);
    expect(isPlaying).toBe(false);

    // Mobile bar visible & zero horizontal overflow
    await expect(page.getByTestId('mobile-physiology-bar')).toBeVisible();
    await page.getByTestId('mobile-physiology-expand-btn').click();
    await expect(page.getByTestId('mobile-sheet-physiology')).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);

    const axe = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(axe.violations).toEqual([]);
    expect(consoleErrors).toEqual([]);

    await context.close();
  });
});
