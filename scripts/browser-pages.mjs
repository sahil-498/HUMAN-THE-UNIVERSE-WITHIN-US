import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const url = process.argv[2] ?? 'http://127.0.0.1:8788';
const output = process.env.HUMAN_EVIDENCE ?? 'tmp/cp14';
mkdirSync(output, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const profiles = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'mobile', width: 390, height: 844 },
];

try {
  for (const { name, width, height } of profiles) {
    const mobile = name === 'mobile';
    const context = await browser.newContext({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile,
      reducedMotion: name === 'desktop' ? 'no-preference' : 'reduce' });
    const page = await context.newPage();
    const errors = [];
    const externalOrigins = new Set();
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error' || /THREE\.WebGL|Content Security Policy/i.test(message.text())) errors.push(message.text());
    });
    page.on('response', (response) => {
      if (response.status() >= 400) errors.push(`${response.status()} ${new URL(response.url()).pathname}`);
    });
    page.on('request', (request) => {
      const origin = new URL(request.url()).origin;
      if (origin !== new URL(url).origin) externalOrigins.add(origin);
    });

    const throttle = { offline: false, latency: 150, downloadThroughput: 200_000, uploadThroughput: 90_000 };
    if (mobile) {
      const cdp = await context.newCDPSession(page);
      await cdp.send('Network.enable');
      await cdp.send('Network.emulateNetworkConditions', throttle);
    }

    await page.goto(new URL('/', url).href, { waitUntil: 'domcontentloaded', timeout: 120_000 });
    await page.waitForFunction(() => window.__HUMAN_STATUS__?.ready && window.__HUMAN_PERF__?.triangles > 0,
      null, { timeout: 120_000 });
    const coldReadyMs = await page.evaluate(() => Math.round(performance.now()));
    await page.getByTestId('first-visit-guide').waitFor();
    await page.screenshot({ path: join(output, `pages-${name}-entrance.jpg`), quality: 88 });
    await page.getByRole('button', { name: 'Skip tutorial' }).click();

    // A fresh navigation from the same profile exercises the HTTP cache and the existing deep link.
    const atlas = new URL('/?view=atlas&focus=FMA24475', url).href;
    await page.goto(atlas, { waitUntil: 'domcontentloaded', timeout: 120_000 });
    await page.waitForFunction(() => window.__HUMAN_STATUS__?.ready &&
      window.__HUMAN_STATUS__.selectedStructureId === 'FMA24475', null, { timeout: 120_000 });
    const metrics = await page.evaluate(async () => {
      for (let i = 0; i < 90; i++) await new Promise(requestAnimationFrame);
      const canvas = document.querySelector('canvas');
      const gl = canvas?.getContext('webgl2');
      const entry = performance.getEntriesByType('resource').find(({ name }) => /\/assets\/index-.*\.js$/.test(name));
      return { perf: window.__HUMAN_PERF__, glError: gl?.getError(), stencil: gl?.getContextAttributes()?.stencil,
        canvasCount: document.querySelectorAll('canvas').length, overflow: document.documentElement.scrollWidth - innerWidth,
        debugInterface: Boolean(window.__app), appFromCache: entry?.transferSize === 0 && entry.decodedBodySize > 0 };
    });
    assert(metrics.appFromCache);
    assert.equal(metrics.debugInterface, false);
    assert.equal(metrics.glError, 0);
    assert.equal(metrics.stencil, true);
    assert.equal(metrics.canvasCount, 1);
    assert(metrics.overflow <= 0);
    assert(metrics.perf?.triangles > 0);
    await page.screenshot({ path: join(output, `pages-${name}-atlas.jpg`), quality: 88 });

    await page.reload({ waitUntil: 'domcontentloaded', timeout: 120_000 });
    await page.waitForFunction(() => window.__HUMAN_STATUS__?.ready &&
      window.__HUMAN_STATUS__.selectedStructureId === 'FMA24475', null, { timeout: 120_000 });
    assert.equal(await page.getByTestId('first-visit-guide').count(), 0);
    assert.deepEqual(Array.from(externalOrigins), []);
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ name, width, height, browser: browser.version(), coldReadyMs,
      throttle: mobile ? throttle : null, ...metrics, errors, externalRequests: externalOrigins.size }));
    await context.close();
  }

  const page = await browser.newPage();
  await page.goto(new URL('/', url).href);
  const decoded = await page.evaluate(async () => {
    const geometryModule = performance.getEntriesByType('resource').find(({ name }) => /\/assets\/vendor-geometry-.*\.js$/.test(name));
    if (!geometryModule) throw new Error('Production geometry bundle not found');
    const exports = Object.values(await import(geometryModule.name));
    const Loader = exports.find((value) => typeof value === 'function' && value.prototype?.setMeshoptDecoder);
    const decoder = exports.find((value) => typeof value?.decodeGltfBuffer === 'function');
    if (!Loader || !decoder) throw new Error('Production GLTFLoader and Meshopt exports not found');
    const loader = new Loader().setMeshoptDecoder(decoder);
    const { bundles } = await (await fetch('/data/asset-manifest.json')).json();
    const completed = [];
    for (const bundle of bundles) {
      const gltf = await loader.loadAsync(bundle.url);
      let meshes = 0;
      gltf.scene.traverse((object) => {
        if (!object.isMesh) return;
        meshes++;
        object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) material.dispose();
      });
      if (meshes !== bundle.meshCount) throw new Error(`Mesh count mismatch in ${bundle.bundleId}: ${meshes}/${bundle.meshCount}`);
      completed.push({ bundleId: bundle.bundleId, meshes });
    }
    return completed;
  });
  assert(decoded.length > 0);
  console.log(JSON.stringify({ meshoptDecoded: decoded }));
} finally {
  await browser.close();
}
