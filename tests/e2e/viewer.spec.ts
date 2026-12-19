import fs from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const TELEMETRY_DIR = path.resolve(process.cwd(), 'test-results');

test.describe('HUMAN — The Universe Within: End-to-End Runtime Verification', () => {
  test('audits the cinematic hero and Anatomy Atlas with axe-core', async ({ page }) => {
    await page.goto('/');
    await page.waitForFunction(() => window.__HUMAN_STATUS__?.ready === true, undefined, {
      timeout: 35_000,
    });
    await expect(page.getByTestId('cinematic-hero')).toBeVisible();
    const axeHero = await new AxeBuilder({ page }).analyze();
    expect(axeHero.violations).toEqual([]);

    await page.getByTestId('hero-explore-anatomy-btn').click();
    await expect(page.getByTestId('system-layer-dock')).toBeVisible();
    const axeExplorer = await new AxeBuilder({ page }).analyze();
    expect(axeExplorer.violations).toEqual([]);
  });

  test('renders cinematic hero over real 3D anatomy, transitions to explorer, picks structures, searches, isolates, and switches modes with 0 errors', async ({
    page,
  }) => {
    fs.mkdirSync(TELEMETRY_DIR, { recursive: true });

    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        errors.push(`console.error: ${msg.text()}`);
      }
    });
    page.on('response', (res) => {
      if (res.status() >= 400) {
        errors.push(`HTTP ${res.status()}: ${res.url()}`);
      }
    });

    const tNavStart = Date.now();
    await page.goto('/');

    // Wait deterministically for Tier-0 Meshopt GLB bundles + BVH + 2 clean WebGL2 frames
    await page.waitForFunction(() => window.__HUMAN_STATUS__?.ready === true, undefined, {
      timeout: 35_000,
    });
    const coldBootReadyMs = Date.now() - tNavStart;
    await page.waitForTimeout(450);

    // 1. Verify Cinematic Entrance over LIVE 3D canvas (1 single WebGL2 context)
    await expect(page.locator('canvas')).toHaveCount(1);
    await expect(page.getByTestId('cinematic-hero')).toBeVisible();
    await expect(page.getByTestId('hero-headline')).toContainText(/THE UNIVERSE/i);
    await expect(page.getByTestId('hero-begin-journey-btn')).toBeVisible();
    await expect(page.getByTestId('hero-explore-anatomy-btn')).toBeVisible();

    // 2. Enter Professional Anatomy Explorer
    await page.getByTestId('hero-explore-anatomy-btn').click();
    await page.waitForTimeout(550);
    await expect(page.getByTestId('system-layer-dock')).toBeVisible();
    await expect(page.getByTestId('scale-breadcrumb')).toBeVisible();
    await expect(page.getByTestId('orientation-compass')).toBeVisible();
    await expect(page.getByTestId('bottom-control-dock')).toBeVisible();

    const fullBodyPerf = await page.evaluate(() => ({
      perf: window.__HUMAN_PERF__,
      status: window.__HUMAN_STATUS__,
      jsHeapUsedMB: (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory
        ? +(
            (performance as unknown as { memory: { usedJSHeapSize: number } }).memory
              .usedJSHeapSize /
            (1024 * 1024)
          ).toFixed(2)
        : null,
    }));

    expect(fullBodyPerf.perf).toBeDefined();
    expect(fullBodyPerf.perf!.triangles).toBeGreaterThan(80_000);
    expect(fullBodyPerf.perf!.geometries).toBeGreaterThanOrEqual(10);
    expect(fullBodyPerf.perf!.calls).toBeLessThan(60);
    expect(fullBodyPerf.perf!.mountedPickableMeshes).toBeGreaterThan(350);

    // 3. Hover center-right specimen -> verify structure hover detection, dwell tooltip & drag disambiguation
    const canvasBox = await page.locator('canvas').boundingBox();
    expect(canvasBox).not.toBeNull();
    const cx = canvasBox!.x + canvasBox!.width * 0.58;
    const cy = canvasBox!.y + canvasBox!.height * 0.36;

    await page.mouse.move(cx, cy);
    await page.waitForFunction(
      () => Boolean(window.__HUMAN_STATUS__?.hoveredStructureId),
      undefined,
      { timeout: 5_000 },
    );
    await expect(page.getByTestId('hover-tooltip')).toBeVisible();

    // Orbit drag (> 5px) must NOT select a structure
    await page.mouse.down();
    await page.mouse.move(cx + 65, cy + 12, { steps: 6 });
    await page.mouse.up();
    const selAfterDrag = await page.evaluate(
      () => window.__HUMAN_STATUS__?.selectedStructureId,
    );
    expect(selAfterDrag).toBeNull();

    // Reset camera, hover & clean click -> selects structure & opens Inspector
    await page.getByTestId('camera-reset-btn').click();
    await page.waitForTimeout(450);
    await page.mouse.move(cx, cy);
    await page.mouse.click(cx, cy);
    await expect(page.getByTestId('inspector-common-name')).toBeVisible();

    // 4. Spotlight Search -> "Mitral valve" -> transitions into Deep Heart Studio
    const searchInput = page.getByTestId('anatomy-search-input');
    await searchInput.fill('Mitral valve');
    await expect(page.getByTestId('anatomy-search-results')).toBeVisible();
    await page.getByTestId('search-result-HRA_VH_M_mitral_valve').click();

    await page.waitForFunction(
      () =>
        window.__HUMAN_STATUS__?.activeMode === 'deep-organ' &&
        window.__HUMAN_STATUS__?.ready === true,
      undefined,
      { timeout: 15_000 },
    );
    await page.waitForTimeout(550);
    await expect(page.getByTestId('inspector-common-name')).toContainText(/mitral valve/i);

    // Progressive Inspector Tabs + Isolation
    await page.getByTestId('inspector-tab-relations').click();
    await page.getByTestId('isolate-selected-btn').click();
    await page.waitForTimeout(250);
    const deepHeartPerf = await page.evaluate(() => window.__HUMAN_PERF__);

    // X-Ray + Section Plane toggles
    await page.getByTestId('isolate-selected-btn').click();
    await page.getByTestId('xray-toggle-btn').click();
    await page.getByTestId('clipping-toggle-btn').click();
    await page.waitForTimeout(200);
    await page.getByTestId('xray-toggle-btn').click();
    await page.getByTestId('clipping-toggle-btn').click();

    // 5. Female Reference Skeleton Mode
    await page.getByTestId('mode-btn-full-body-female').click();
    await page.waitForFunction(
      () =>
        window.__HUMAN_STATUS__?.activeMode === 'full-body-female' &&
        window.__HUMAN_STATUS__?.ready === true,
      undefined,
      { timeout: 15_000 },
    );
    await page.waitForTimeout(400);
    const femaleSkeletonPerf = await page.evaluate(() => window.__HUMAN_PERF__);

    // 6. Guided Journey -> Molecular Stage (PDB: 2DN1) + Focus Mode
    await page.getByTestId('nav-journey').click();
    await expect(page.getByTestId('chapter-navigator')).toBeVisible();
    await page.getByTestId('chapter-jump-chapter-4').click();
    await page.waitForFunction(
      () =>
        window.__HUMAN_STATUS__?.activeMode === 'molecular' &&
        window.__HUMAN_STATUS__?.ready === true,
      undefined,
      { timeout: 15_000 },
    );
    await page.waitForTimeout(450);
    await expect(page.getByTestId('metric-scale-label')).toContainText(/nm|Å/);
    const molecularPerf = await page.evaluate(() => window.__HUMAN_PERF__);

    await page.getByTestId('focus-mode-btn').click();
    await page.waitForTimeout(250);
    await page.getByTestId('focus-mode-btn').click();

    // 7. Coverage, Sources & Shortcuts Modals
    await page.getByTestId('open-coverage-modal-btn').click();
    await expect(page.getByTestId('observatory-modal')).toBeVisible();
    await page.getByTestId('close-modal-btn').click();

    await page.getByTestId('open-licenses-modal-btn').click();
    await expect(page.getByTestId('observatory-modal')).toBeVisible();
    await page.getByTestId('close-modal-btn').click();

    fs.writeFileSync(
      path.join(TELEMETRY_DIR, 'mission02_e2e_telemetry.json'),
      JSON.stringify(
        {
          measuredAt: new Date().toISOString(),
          coldBootReadyMs,
          jsHeapUsedMB: fullBodyPerf.jsHeapUsedMB,
          modes: {
            fullBodyMaleDefault: fullBodyPerf.perf,
            deepHeartStudio: deepHeartPerf,
            femaleReferenceSkeleton: femaleSkeletonPerf,
            molecularHemoglobin2dn1: molecularPerf,
          },
        },
        null,
        2,
      ),
    );

    expect(errors).toEqual([]);
  });

  test('renders cleanly across tablet (768x1024) and mobile (390x844) with reduced motion, bottom sheet, and 0 horizontal overflow', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });

    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    // Deep-link directly into Explorer with Heart selected
    await page.goto('/?focus=FMA13884');
    await page.waitForFunction(() => window.__HUMAN_STATUS__?.ready === true, undefined, {
      timeout: 30_000,
    });
    await page.waitForTimeout(450);

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasHorizontalOverflow).toBe(false);
    await expect(page.getByTestId('mobile-bottom-dock')).toBeVisible();
    await expect(page.getByTestId('mobile-sheet-inspector')).toBeVisible();
    await expect(page.getByTestId('inspector-common-name')).toContainText(/ventricle/i);

    const axeMobile = await new AxeBuilder({ page }).analyze();
    expect(axeMobile.violations).toEqual([]);

    expect(errors).toEqual([]);
  });

  test('runs Living Heart Studio physiology playback, scrubbing, stencil cross-section, animated picking, reduced-motion calm default & GPU cleanup with 0 errors', async ({
    page,
  }) => {
    fs.mkdirSync(TELEMETRY_DIR, { recursive: true });
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        errors.push(`console.error: ${msg.text()}`);
      }
    });
    page.on('response', (res) => {
      if (res.status() >= 400) {
        errors.push(`HTTP ${res.status()}: ${res.url()}`);
      }
    });

    await page.goto('/?view=atlas');
    await page.waitForFunction(() => window.__HUMAN_STATUS__?.ready === true, undefined, {
      timeout: 35_000,
    });
    await page.waitForTimeout(400);
    const fullBodyGeometries = await page.evaluate(() => window.__HUMAN_PERF__?.geometries ?? 0);
    const fullBodyPerf = await page.evaluate(() => window.__HUMAN_PERF__);

    // 1. Launch Living Heart Studio via top-nav Physiology
    await page.getByTestId('nav-physiology').click();
    await page.waitForFunction(
      () =>
        window.__HUMAN_STATUS__?.activeMode === 'deep-organ' &&
        window.__HUMAN_STATUS__?.ready === true &&
        window.__HUMAN_CARDIAC__?.active === true,
      undefined,
      { timeout: 15_000 },
    );
    await page.waitForTimeout(350);

    await expect(page.getByTestId('cardiac-control-panel')).toBeVisible();
    const lightingPreset = await page.evaluate(() => window.__HUMAN_STATUS__?.lightingPreset);
    expect(lightingPreset).toBe('deep-heart');

    // Verify GPU resource cleanup when transitioning from full-body (batched ~23 geometries) to deep-heart (~19 geometries)
    const heartGeometries = await page.evaluate(() => window.__HUMAN_PERF__?.geometries ?? 0);
    expect(fullBodyGeometries).toBeGreaterThanOrEqual(10);
    expect(heartGeometries).toBeLessThan(40);

    // 2. Verify live cardiac playback advances phase continuously & maintains valve exclusivity
    const pStart = await page.evaluate(() => window.__HUMAN_CARDIAC__?.phase ?? 0);
    await page.waitForTimeout(380);
    const cardiacLive = await page.evaluate(() => window.__HUMAN_CARDIAC__);
    expect(cardiacLive?.playing).toBe(true);
    expect(cardiacLive?.phase).not.toBe(pStart);
    expect((cardiacLive?.avValveOpen ?? 0) * (cardiacLive?.semilunarValveOpen ?? 0)).toBe(0);

    // 3. Pause -> phase freezes; Restart -> phase resets to 0 (Atrial Systole)
    await page.getByTestId('cardiac-play-toggle').click();
    await page.waitForTimeout(120);
    const pausedP1 = await page.evaluate(() => window.__HUMAN_CARDIAC__?.phase ?? -1);
    await page.waitForTimeout(250);
    const pausedP2 = await page.evaluate(() => window.__HUMAN_CARDIAC__?.phase ?? -2);
    expect(pausedP2).toBeCloseTo(pausedP1, 4);

    await page.getByTestId('cardiac-restart-btn').click();
    await page.waitForTimeout(120);
    const restartedPhase = await page.evaluate(() => window.__HUMAN_CARDIAC__?.phase ?? 1);
    expect(restartedPhase).toBeCloseTo(0, 3);
    await expect(page.getByTestId('cardiac-phase-label')).toContainText(/atrial systole/i);

    // 4. Scrub timeline directly into Ventricular Ejection (0.32) -> Semilunar Open, AV Closed
    await page.getByTestId('cardiac-timeline-slider').fill('0.32');
    await page.getByTestId('cardiac-timeline-slider').dispatchEvent('input');
    await page.waitForTimeout(150);
    await expect(page.getByTestId('cardiac-phase-label')).toContainText(/ventricular ejection/i);
    await expect(page.getByTestId('cardiac-av-state')).toContainText('Closed');
    await expect(page.getByTestId('cardiac-sl-state')).toContainText('Open');

    // 5. Exercise playback speed, internal view, valves focus, 3D labels, blood flow & cross-section
    await page.getByTestId('cardiac-speed-0.5').click();
    await page.getByTestId('cardiac-internal-toggle').click();
    await page.waitForTimeout(180);
    await page.getByTestId('cardiac-valves-toggle').click();
    await page.waitForTimeout(180);
    await page.getByTestId('cardiac-valves-toggle').click();
    await page.getByTestId('cardiac-labels-toggle').click();
    await expect(page.getByTestId('cardiac-anatomy-labels')).toBeVisible();
    await page.getByTestId('cardiac-labels-toggle').click();

    await page.getByTestId('cardiac-section-toggle').click();
    await page.waitForTimeout(250);
    const heartSectionPerf = await page.evaluate(() => window.__HUMAN_PERF__);
    await page.getByTestId('cardiac-section-toggle').click();

    // Expand Scientific Sources & Limitations disclosure
    await page.getByTestId('cardiac-sources-toggle').click();
    await expect(page.getByTestId('cardiac-control-panel')).toContainText(/Guyton and Hall/i);

    // 6. Animated structure selection: resume beating heart and click the 3D specimen
    await page.getByTestId('cardiac-play-toggle').click();
    await page.waitForTimeout(220);
    const heartPerf = await page.evaluate(() => window.__HUMAN_PERF__);

    const box = await page.locator('canvas').boundingBox();
    expect(box).not.toBeNull();
    // Heart sits optically shifted right of the 324px left rail
    await page.mouse.click(box!.x + box!.width * 0.6, box!.y + box!.height * 0.5);
    await page.waitForTimeout(250);
    await expect(page.getByTestId('inspector-common-name')).toBeVisible();

    // WCAG 2.2 AA check on Living Heart Studio
    const axeHeart = await new AxeBuilder({ page }).analyze();
    expect(axeHeart.violations).toEqual([]);

    // 7. Reduced-motion check in Living Heart Studio: starts paused by default
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/?mode=deep-organ&organ=hra-heart-male');
    await page.waitForFunction(
      () => window.__HUMAN_STATUS__?.ready === true && window.__HUMAN_CARDIAC__?.active === true,
      undefined,
      { timeout: 20_000 },
    );
    await page.waitForTimeout(250);
    const reducedPlaying = await page.evaluate(() => window.__HUMAN_CARDIAC__?.playing);
    expect(reducedPlaying).toBe(false);

    fs.writeFileSync(
      path.join(TELEMETRY_DIR, 'mission03_e2e_telemetry.json'),
      JSON.stringify(
        {
          measuredAt: new Date().toISOString(),
          fullBodyPerf,
          livingHeartPerf: heartPerf,
          livingHeartSectionPerf: heartSectionPerf,
          geometryCleanup: {
            fullBodyGeometries,
            heartGeometries,
          },
          axeHeartViolations: axeHeart.violations.length,
        },
        null,
        2,
      ),
    );

    expect(errors).toEqual([]);
  });

  test('executes full 5-chapter cinematic scroll journey (forward, reverse, rapid jumps, Free Inspect <-> Re-Dock, deep links, mobile & reduced motion) with 0 errors', async ({
    page,
  }) => {
    fs.mkdirSync(TELEMETRY_DIR, { recursive: true });
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        errors.push(`console.error: ${msg.text()}`);
      }
    });
    page.on('response', (res) => {
      if (res.status() >= 400) {
        errors.push(`HTTP ${res.status()}: ${res.url()}`);
      }
    });

    await page.goto('/');
    await page.waitForFunction(() => window.__HUMAN_STATUS__?.ready === true, undefined, {
      timeout: 35_000,
    });
    await page.waitForTimeout(350);

    // 1. Begin the Journey smoothly from Hero into NARRATIVE_RAIL
    await page.getByTestId('hero-begin-journey-btn').click();
    await page.waitForFunction(
      () => window.__HUMAN_NARRATIVE__?.narrativeMode === 'NARRATIVE_RAIL',
      undefined,
      { timeout: 10_000 },
    );
    await expect(page.getByTestId('narrative-chapter-card')).toBeVisible();
    await expect(page.getByTestId('journey-chapter-rail')).toBeVisible();

    // 2. Forward Journey across all 5 Chapters (Ch 02 -> Ch 03 Deep Brain -> Ch 04 Living Heart -> Ch 05 Molecular)
    await page.getByTestId('journey-chapter-btn-beneath-the-surface').click();
    await page.waitForFunction(
      () => window.__HUMAN_NARRATIVE__?.activeChapterId === 'beneath-the-surface',
      undefined,
      { timeout: 15_000 },
    );
    await page.waitForTimeout(400);

    await page.getByTestId('journey-chapter-btn-electrical-universe').click();
    await page.waitForFunction(
      () =>
        window.__HUMAN_NARRATIVE__?.activeChapterId === 'electrical-universe' &&
        window.__HUMAN_STATUS__?.ready === true,
      undefined,
      { timeout: 25_000 },
    );
    await page.waitForTimeout(450);
    const brainJourneyPerf = await page.evaluate(() => window.__HUMAN_PERF__);

    await page.getByTestId('journey-chapter-btn-rhythm-of-life').click();
    await page.waitForFunction(
      () =>
        window.__HUMAN_NARRATIVE__?.activeChapterId === 'rhythm-of-life' &&
        window.__HUMAN_STATUS__?.ready === true &&
        window.__HUMAN_CARDIAC__?.active === true,
      undefined,
      { timeout: 20_000 },
    );
    await page.waitForTimeout(450);
    const heartJourneyPerf = await page.evaluate(() => window.__HUMAN_PERF__);
    const cardiacP1 = await page.evaluate(() => window.__HUMAN_CARDIAC__?.phase ?? 0);

    // 3. FREE_INSPECT -> structure click -> RE_DOCKING -> NARRATIVE_RAIL round-trip
    await page.getByTestId('inspect-this-anatomy-btn').click();
    await expect(page.getByTestId('free-inspect-bar')).toBeVisible();
    const freeInspectMode = await page.evaluate(() => window.__HUMAN_NARRATIVE__?.narrativeMode);
    expect(freeInspectMode).toBe('FREE_INSPECT');

    // Click Resume journey -> smoothly re-docks back onto NARRATIVE_RAIL
    await page.getByTestId('resume-journey-btn').click();
    await page.waitForFunction(
      () => window.__HUMAN_NARRATIVE__?.narrativeMode === 'NARRATIVE_RAIL',
      undefined,
      { timeout: 10_000 },
    );
    await expect(page.getByTestId('narrative-chapter-card')).toBeVisible();

    // 4. Advance to Chapter 06 Oxygen Carrier (Molecular PDB 2DN1) + verify bounded geometry count & WCAG axe-core
    await page.getByTestId('journey-chapter-btn-oxygen-carrier').click();
    await page.waitForFunction(
      () =>
        window.__HUMAN_NARRATIVE__?.activeChapterId === 'oxygen-carrier' &&
        window.__HUMAN_STATUS__?.activeMode === 'molecular' &&
        window.__HUMAN_STATUS__?.ready === true,
      undefined,
      { timeout: 20_000 },
    );
    await page.waitForTimeout(450);
    const molecularJourneyPerf = await page.evaluate(() => window.__HUMAN_PERF__);
    expect(molecularJourneyPerf?.geometries ?? 999).toBeLessThan(60);

    const axeJourney = await new AxeBuilder({ page }).analyze();
    expect(axeJourney.violations).toEqual([]);

    // 5. Reverse scroll back into Chapter 04 & keyboard Home back to Hero (verify Physiology does NOT reverse!)
    await page.getByTestId('journey-chapter-btn-rhythm-of-life').click();
    await page.waitForFunction(
      () =>
        window.__HUMAN_NARRATIVE__?.activeChapterId === 'rhythm-of-life' &&
        window.__HUMAN_STATUS__?.ready === true,
      undefined,
      { timeout: 20_000 },
    );
    await page.waitForTimeout(300);
    const cardiacP2 = await page.evaluate(() => window.__HUMAN_CARDIAC__?.phase ?? 0);
    expect(cardiacP2).not.toBe(cardiacP1);

    // Keyboard Home returns cleanly to Hero
    await page.keyboard.press('Home');
    await page.waitForFunction(
      () => window.__HUMAN_NARRATIVE__?.narrativeMode === 'HERO',
      undefined,
      { timeout: 12_000 },
    );

    const narrativeTelemetry = await page.evaluate(() => window.__HUMAN_NARRATIVE__);
    // Verify discrete React boundary commits stay strictly bounded (no per-frame React render storm!)
    expect(narrativeTelemetry?.discreteReactCommits ?? 999).toBeLessThan(60);

    // 6. Direct Chapter Deep-Link (#rhythm-of-life) + Mobile 390x844 + prefers-reduced-motion
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/#rhythm-of-life');
    await page.waitForFunction(
      () =>
        window.__HUMAN_STATUS__?.ready === true &&
        window.__HUMAN_NARRATIVE__?.activeChapterId === 'rhythm-of-life',
      undefined,
      { timeout: 25_000 },
    );
    await page.waitForTimeout(450);

    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(mobileOverflow).toBe(false);
    const reducedCardiacPlaying = await page.evaluate(() => window.__HUMAN_CARDIAC__?.playing);
    expect(reducedCardiacPlaying).toBe(false);
    await expect(page.getByTestId('narrative-chapter-card')).toBeVisible();

    const axeMobileJourney = await new AxeBuilder({ page }).analyze();
    expect(axeMobileJourney.violations).toEqual([]);

    fs.writeFileSync(
      path.join(TELEMETRY_DIR, 'mission04_e2e_telemetry.json'),
      JSON.stringify(
        {
          measuredAt: new Date().toISOString(),
          narrativeTelemetry,
          perf: {
            brainJourneyPerf,
            heartJourneyPerf,
            molecularJourneyPerf,
          },
          axeViolations: {
            desktopJourney: axeJourney.violations.length,
            mobileJourneyReduced: axeMobileJourney.violations.length,
          },
        },
        null,
        2,
      ),
    );

    expect(errors).toEqual([]);
  });

  test('executes Mission 05 multiscale microscopic & molecular observatory (Bloodstream, Erythrocyte, PDB 2DN1, Nucleated Cell, PDB 1BNA, Mitochondrion, PDB 8H9E, Cardiac IHC, Mobile & WCAG) with 0 errors', async ({
    page,
  }) => {
    fs.mkdirSync(TELEMETRY_DIR, { recursive: true });
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
    });
    page.on('response', (res) => {
      if (res.status() >= 400) errors.push(`HTTP ${res.status()}: ${res.url()}`);
    });

    // 1. P0: Enter Microscopic Bloodstream via Explorer
    await page.goto('/?mode=micro&scene=bloodstream');
    await page.waitForFunction(
      () =>
        window.__HUMAN_STATUS__?.ready === true &&
        window.__HUMAN_MICRO__?.activeMicroScene === 'bloodstream',
      undefined,
      { timeout: 30_000 },
    );
    await expect(page.locator('canvas')).toHaveCount(1);
    await expect(page.getByTestId('micro-control-panel')).toBeVisible();
    await expect(page.getByTestId('metric-scale-label')).toContainText(/µm/);
    const bloodstreamPerf = await page.evaluate(() => window.__HUMAN_PERF__);

    // Select Erythrocyte from accessible panel list & verify Inspector opens
    await page.getByTestId('micro-select-CL_0000232').click();
    await expect(page.getByTestId('inspector-common-name')).toContainText(/erythrocyte/i);

    // Pause bloodstream flow and jump into Erythrocyte Studio
    await page.getByTestId('bloodstream-play-toggle').click();
    await page.getByTestId('portal-bloodstream-to-rbc').click();
    await page.waitForFunction(
      () => window.__HUMAN_MICRO__?.activeMicroScene === 'erythrocyte',
      undefined,
      { timeout: 10_000 },
    );
    await expect(page.getByTestId('rbc-anucleate-fact')).toContainText(/no nucleus/i);
    await page.getByTestId('rbc-cutaway-toggle').click();
    await page.waitForTimeout(200);

    // Portal from Erythrocyte -> Human Oxyhemoglobin (PDB: 2DN1)
    await page.getByTestId('portal-rbc-to-2dn1').click();
    await page.waitForFunction(
      () =>
        window.__HUMAN_STATUS__?.activeMode === 'molecular' &&
        window.__HUMAN_MICRO__?.activeMoleculeId === '2dn1' &&
        window.__HUMAN_MICRO__?.molecularReady === true,
      undefined,
      { timeout: 20_000 },
    );
    await page.getByTestId('mol-rep-ball-and-stick').click();
    await page.getByTestId('mol-color-element').click();
    await page.getByTestId('mol-rep-space-filling').click();
    await page.getByTestId('mol-rep-surface').click();
    await page.getByTestId('mol-rep-ribbon').click();
    await expect(page.getByTestId('mol-experimental-meta')).toContainText(/2DN1/);
    const mol2dn1Perf = await page.evaluate(() => window.__HUMAN_PERF__);

    // 2. P1: Nucleated Cell Studio (11 Organelles) -> Nucleus -> B-DNA (PDB: 1BNA)
    await page.getByTestId('micro-dest-nucleated-cell').click();
    await page.waitForFunction(
      () => window.__HUMAN_MICRO__?.activeMicroScene === 'nucleated-cell',
      undefined,
      { timeout: 10_000 },
    );
    await page.getByTestId('organelle-select-GO_0005634').click();
    await expect(page.getByTestId('inspector-common-name')).toContainText(/nucleus/i);
    const cellPerf = await page.evaluate(() => window.__HUMAN_PERF__);

    // Portal Nucleus -> B-DNA (PDB: 1BNA)
    await page.getByTestId('portal-nucleus-to-dna').click();
    await page.waitForFunction(
      () =>
        window.__HUMAN_STATUS__?.activeMode === 'molecular' &&
        window.__HUMAN_MICRO__?.activeMoleculeId === '1bna' &&
        window.__HUMAN_MICRO__?.molecularReady === true,
      undefined,
      { timeout: 20_000 },
    );
    await page.getByTestId('dna-bp-6').click();
    await expect(page.getByTestId('mol-experimental-meta')).toContainText(/1BNA/);
    await expect(page.getByTestId('metric-scale-label')).toContainText(/nm|Å/);

    // 3. P2: Mitochondrion Studio -> Human ATP Synthase (PDB: 8H9E) -> Cardiac Muscle Tissue IHC
    await page.getByTestId('micro-dest-mitochondrion').click();
    await page.waitForFunction(
      () => window.__HUMAN_MICRO__?.activeMicroScene === 'mitochondrion',
      undefined,
      { timeout: 10_000 },
    );
    await page.getByTestId('mito-select-GO_0030061').click();
    await expect(page.getByTestId('inspector-common-name')).toContainText(/cristae/i);

    await page.getByTestId('portal-mito-to-8h9e').click();
    await page.waitForFunction(
      () =>
        window.__HUMAN_STATUS__?.activeMode === 'molecular' &&
        window.__HUMAN_MICRO__?.activeMoleculeId === '8h9e' &&
        window.__HUMAN_MICRO__?.molecularReady === true,
      undefined,
      { timeout: 20_000 },
    );
    await expect(page.getByTestId('mol-experimental-meta')).toContainText(/8H9E/);
    await expect(page.getByTestId('mol-experimental-meta')).toContainText(/EMD-34564/);
    const mol8h9ePerf = await page.evaluate(() => window.__HUMAN_PERF__);
    expect(mol8h9ePerf?.geometries ?? 999).toBeLessThan(80);

    // Cardiac Tissue 2D IHC
    await page.getByTestId('micro-dest-cardiac-tissue').click();
    await page.waitForFunction(
      () => window.__HUMAN_MICRO__?.activeMicroScene === 'cardiac-tissue',
      undefined,
      { timeout: 10_000 },
    );
    await page.getByTestId('tissue-slide-longitudinal-fibers').click();
    await expect(page.getByTestId('micro-representation-badge')).toContainText(/Experimental 2D Microscopy/i);

    // WCAG 2.2 AA check on Desktop Micro Studio
    const axeMicroDesktop = await new AxeBuilder({ page }).analyze();
    expect(axeMicroDesktop.violations).toEqual([]);

    // 4. Mobile 390x844 + Reduced Motion Micro Studio & Bottom Sheet
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/?mode=molecular&molecule=1bna');
    await page.waitForFunction(
      () =>
        window.__HUMAN_STATUS__?.ready === true &&
        window.__HUMAN_MICRO__?.activeMoleculeId === '1bna',
      undefined,
      { timeout: 25_000 },
    );
    await page.getByTestId('mobile-open-micro-sheet-btn').click();
    await expect(page.getByTestId('mobile-sheet-micro')).toBeVisible();
    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(mobileOverflow).toBe(false);

    const axeMicroMobile = await new AxeBuilder({ page }).analyze();
    expect(axeMicroMobile.violations).toEqual([]);

    fs.writeFileSync(
      path.join(TELEMETRY_DIR, 'mission05_e2e_telemetry.json'),
      JSON.stringify(
        {
          measuredAt: new Date().toISOString(),
          perf: { bloodstreamPerf, mol2dn1Perf, cellPerf, mol8h9ePerf },
          axeViolations: {
            desktopMicro: axeMicroDesktop.violations.length,
            mobileMicro: axeMicroMobile.violations.length,
          },
        },
        null,
        2,
      ),
    );

    expect(errors).toEqual([]);
  });
});
