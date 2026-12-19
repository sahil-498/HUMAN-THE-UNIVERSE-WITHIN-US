import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium, firefox, webkit } from '@playwright/test';

const base = 'http://127.0.0.1:' + (process.argv[2] ?? '4183') + '/';
const dir = (process.env.HUMAN_EVIDENCE || 'docs/screenshots/mission12') + '/';
const { bundles } = JSON.parse(readFileSync('public/data/asset-manifest.json', 'utf8'));
const results = [];
const suite = process.argv[3] ?? 'catalog';
const filter = process.argv[4];
const configurations = suite === 'compatibility'
  ? (filter === 'firefox' ? [{ name: 'firefox', engine: firefox }] : [
    { name: 'edge', engine: chromium, channel: 'msedge' }, { name: 'webkit', engine: webkit },
  ])
  : [{ name: 'desktop', engine: chromium, channel: 'chrome' }, { name: 'mobile-reduced', engine: chromium, channel: 'chrome' }];
const physiologyIds = ['cardiac','respiratory','neural','muscular','circulation','digestive','renal','reproductive','endocrine'];

for (const config of configurations) {
  if (filter && config.name !== filter) continue;
  const mobile = config.name === 'mobile-reduced';
  const errors = [];
  const checks = [];
  const result = { browser: config.name, version: null, errors, checks, warnings: [] };
  results.push(result);
  let browser;
  try {
    browser = await config.engine.launch({ channel: config.channel });
    result.version = browser.version();
    const page = await browser.newPage({
      viewport: { width: mobile ? 390 : 1440, height: mobile ? 844 : 900 },
      isMobile: mobile, hasTouch: mobile, reducedMotion: mobile ? 'reduce' : 'no-preference',
      recordVideo: suite === 'journey' ? { dir: 'tmp/mission12-video', size: { width: 960, height: 600 } } : undefined,
    });
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (event) => {
      if (suite === 'failure' && /status of 503/.test(event.text())) return;
      if (event.type() === 'warning' && event.text() === 'THREE.WebGLRenderer: WEBGL_multi_draw extension not supported.') {
        result.warnings.push(event.text());
        return;
      }
      if (event.type() === 'error' || /THREE.WebGL|Content.Security.Policy/i.test(event.text())) errors.push(event.text());
    });
    page.on('response', (res) => {
      if (suite === 'failure' && res.status() === 503 && res.url().endsWith('/atlas-skeletal.glb')) return;
      if (res.status() >= 400) errors.push(res.status() + ' ' + res.url());
    });

    async function check(name, predicate, capture = false) {
      if (predicate) await page.waitForFunction(predicate, name, { timeout: 15000 });
      await page.waitForFunction(() => window.__HUMAN_STATUS__?.ready, null, { timeout: 15000 });
      const earlyDraws = await page.evaluate(async () => {
        for (let i = 0; i < 12; i++) await new Promise(requestAnimationFrame);
        return window.__HUMAN_PERF__.calls;
      });
      const settleStart = performance.now();
      await page.waitForFunction(() => window.__HUMAN_STATUS__?.ready &&
        window.__HUMAN_PERF__?.calls > 0 && window.__HUMAN_PERF__?.triangles > 0, null, { timeout: 15000 });
      const sample = await page.evaluate(async () => {
        const canvas = document.querySelector('canvas');
        const gl = canvas.getContext('webgl2');
        return { draws: window.__HUMAN_PERF__.calls, triangles: window.__HUMAN_PERF__.triangles,
          canvas: document.querySelectorAll('canvas').length, overflow: document.documentElement.scrollWidth - innerWidth,
          glError: gl.getError(), glRenderer: gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER) };
      });
      checks.push({ name, earlyDraws, settleWaitMs: Math.round(performance.now() - settleStart), ...sample });
      console.log(config.name, name, sample.draws, sample.triangles);
      assert(sample.draws > 0 && sample.triangles > 0);
      assert.equal(sample.canvas, 1);
      assert(sample.overflow <= 0);
      assert.equal(sample.glError, 0);
      if (capture) await page.screenshot({ path: dir + config.name + '-' + name + '.jpg', quality: 86 });
    }

    if (suite === 'failure') {
      await page.route('**/atlas-skeletal.glb', (route) => route.fulfill({ status: 503 }), { times: 1 });
      await page.goto(base + '?view=atlas');
      const banner = page.getByTestId('error-banner');
      await banner.waitFor();
      await page.screenshot({ path: dir + config.name + '-failed-glb.jpg', quality: 86 });
      await banner.getByRole('button', { name: 'Retry' }).click();
      await check('retry', () => window.__HUMAN_STATUS__?.loadedBundles.includes('atlas-skeletal'), true);
      await banner.waitFor({ state: 'hidden' });
      continue;
    }

    await page.goto(base + '?view=atlas');
    const fallback = page.getByRole('heading', { name: '3D Graphics Acceleration Unavailable' });
    await Promise.race([
      fallback.waitFor({ timeout: 18000 }),
      page.waitForFunction(() => window.__HUMAN_STATUS__?.ready, null, { timeout: 18000 }),
    ]);
    if (await fallback.isVisible()) {
      await page.getByRole('searchbox').fill('spleen');
      await page.getByRole('button', { name: /^Spleen/i }).first().waitFor();
      checks.push({ name: 'directory-fallback' });
      await page.screenshot({ path: dir + config.name + '-fallback.jpg', quality: 86 });
      continue;
    }

    await check('atlas', null, true);
    const id = (value) => page.getByTestId(value);
    if (mobile) {
      await id('compact-mode-select').selectOption('full-body-female');
      await check('female', () => window.__HUMAN_STATUS__?.activeMode === 'full-body-female', true);
      await id('compact-mode-select').selectOption('deep::du-lower-limb-female');
      await check('denver', () => window.__HUMAN_STATUS__?.loadedBundles.includes('du-lower-limb-female'), true);
      await id('compact-mode-select').selectOption('full-body-female');
      await check('female-return', () => window.__HUMAN_STATUS__?.activeMode === 'full-body-female');
    } else {
      await id('mode-btn-full-body-female').click();
      await check('female', () => window.__HUMAN_STATUS__?.activeMode === 'full-body-female', true);
      await id('denver-studio').click();
      await check('denver', () => window.__HUMAN_STATUS__?.loadedBundles.includes('du-lower-limb-female'), true);
      await id('denver-return').click();
      await check('female-return', () => window.__HUMAN_STATUS__?.activeMode === 'full-body-female');
    }
    if (suite === 'compatibility') continue;
    if (suite === 'studios') {
      if (!mobile) await id('mode-btn-deep-organ').click();
      for (const { bundleId } of bundles.filter((b) => b.mode === 'deep-organ')) {
        if (mobile) await id('compact-mode-select').selectOption('deep::' + bundleId);
        else await id('deep-organ-select').selectOption(bundleId);
        await check(bundleId, (target) => window.__HUMAN_STATUS__?.activeMode === 'deep-organ' &&
          window.__HUMAN_STATUS__.loadedBundles.includes(target));
      }
      continue;
    }

    await page.goto(base);
    const tabs = id('journey-chapter-rail').locator('[data-testid^="journey-chapter-btn-"]');
    await tabs.first().waitFor();
    const chapterTabs = await tabs.evaluateAll((buttons) => buttons.map((button) =>
      button.getAttribute('data-testid')?.replace('journey-chapter-btn-', '')));
    assert.equal(chapterTabs.length, 8);
    for (const chapter of chapterTabs) {
      await id('journey-chapter-btn-' + chapter).click();
      await check(chapter, (value) => window.__HUMAN_NARRATIVE__?.activeChapterId === value &&
        Boolean(window.__HUMAN_STATUS__?.ready), !mobile || ['oxygen-carrier', 'code-within'].includes(chapter));
    }
    if (suite === 'journey') {
      await page.close();
      await page.video()?.saveAs(dir + 'journey-' + config.name + '.webm');
      continue;
    }
    if (mobile) continue;

    for (const bundle of bundles.filter((item) => item.mode === 'deep-organ')) {
      await page.goto(base + '?view=atlas&mode=deep-organ&organ=' + bundle.bundleId);
      await check(bundle.bundleId, (id) => window.__HUMAN_STATUS__?.loadedBundles.includes(id));
    }
    for (const module of physiologyIds) {
      await page.goto(base + '?view=atlas&physiology=' + module);
      await check(module, (id) => window.__HUMAN_PHYSIOLOGY__?.activeModule === id, module === 'respiratory');
    }
    for (const lesson of ['integumentary', 'lymphatic', 'immune']) {
      await page.goto(base + '?view=atlas');
      await id('nav-learning').click();
      await id('lesson-' + lesson).click();
      await check(lesson, null, true);
    }
  } catch (error) {
    errors.push(String(error));
    console.error(config.name, error);
  } finally {
    await browser?.close();
    writeFileSync(dir + [suite, filter].filter(Boolean).join('-') + '.json', JSON.stringify(results, null, 2) + '\n');
  }
}
if (results.some((result) => result.errors.length)) process.exitCode = 1;
