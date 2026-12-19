import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const base = new URL(process.argv[2] ?? 'http://127.0.0.1:8788');
const inventory = JSON.parse(readFileSync('tmp/cp14/assets.json', 'utf8'));
const get = (path, options) => fetch(new URL(path, base), { signal: AbortSignal.timeout(30_000), ...options });
const textTypes = /\.(?:js|json|html|svg|css|txt|xml)$/;
const sensitive = {
  localPath: /(?:[a-z]:[\\/]{1,2}(?:Users|Workspaces)[\\/]|\/(?:Users|home)\/[\w.-]+\/|file:\/\/\/)/i,
  privateKey: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  credential: /\b(?:AIza[\w-]{35}|gh[pousr]_[\w]{30,}|github_pat_[\w]{20,}|sk-(?:proj-)?[\w-]{30,}|AKIA[A-Z0-9]{16}|xox[baprs]-[\w-]{20,})\b/,
  sourceMap: /[#@]\s*sourceMappingURL=/,
};
const types = {
  glb: 'model/gltf-binary', wasm: 'application/wasm', json: 'application/json',
  png: 'image/png', jpg: 'image/jpeg', svg: 'image/svg+xml', gz: 'application/gzip',
  html: 'text/html', txt: 'text/plain', css: 'text/css', woff2: 'font/woff2',
};

let checked = 0;
for (const { path, sha256 } of inventory.files) {
  if (path === '_headers') continue;
  const res = await get(path === 'index.html' ? '/' : '/' + path);
  assert.equal(res.status, 200, path);
  const ext = path.split('.').at(-1);
  const type = res.headers.get('content-type')?.split(';')[0];
  if (types[ext]) assert.equal(type, types[ext], path);
  if (ext === 'js') assert.match(type, /^(application|text)\/javascript$/, path);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff', path);
  const body = Buffer.from(await res.arrayBuffer());
  assert.equal(createHash('sha256').update(body).digest('hex'), sha256, path);
  if (path === 'brand/social.png') {
    assert.equal(body.readUInt32BE(16), 1200);
    assert.equal(body.readUInt32BE(20), 630);
  }
  if (textTypes.test(path) || ext === 'glb') {
    const text = ext === 'glb' ? body.subarray(20, 20 + body.readUInt32LE(12)) : body;
    for (const [reason, pattern] of Object.entries(sensitive)) {
      assert(!pattern.test(text.toString('utf8')), `${path}: ${reason} signature`);
    }
  }
  checked++;
}

const shell = await get('/?view=atlas&focus=FMA24475');
assert.equal(shell.status, 200);
const csp = shell.headers.get('content-security-policy');
assert.match(csp, /connect-src 'self';/);
assert.match(csp, /script-src 'self' 'wasm-unsafe-eval';/);
assert.match(csp, /frame-ancestors 'none'/);
assert.equal(shell.headers.get('x-frame-options'), 'DENY');
const html = await shell.text();
assert(html.includes(`rel="canonical" href="${inventory.origin}/"`));
assert(html.includes(`content="${inventory.origin}/brand/social.png"`));
const robots = await (await get('/robots.txt')).text();
const sitemap = await (await get('/sitemap.xml')).text();
assert(sitemap.includes(`<loc>${inventory.origin}/</loc>`));
if (inventory.origin === 'https://human.test') {
  assert(robots.includes('Disallow: /'));
  assert(html.includes('content="noindex"'));
} else {
  assert(robots.includes(`Sitemap: ${inventory.origin}/sitemap.xml`));
}

const code = inventory.files.find(({ path }) => /^assets\/index-.*\.js$/.test(path));
assert(code);
const hashed = await get('/' + code.path, { method: 'HEAD' });
assert.match(hashed.headers.get('cache-control'), /max-age=31536000/);
assert.match(hashed.headers.get('cache-control'), /immutable/);
for (const path of ['/', '/data/asset-manifest.json', '/assets/models/atlas/atlas-skeletal.glb']) {
  const res = await get(path, { method: 'HEAD' });
  assert.match(res.headers.get('cache-control'), /must-revalidate|max-age=0/, path);
  const etag = res.headers.get('etag');
  assert(etag, path);
  assert.equal((await get(path, { headers: { 'If-None-Match': etag } })).status, 304, path);
}

for (const path of ['/unknown-page', '/data/absent.json', '/assets/models/atlas/absent.glb', '/_headers', '/src/main.tsx', '/.env', '/docs/THIRD_PARTY_NOTICES.txt']) {
  const res = await get(path);
  assert.equal(res.status, 404, path);
  assert.match(await res.text(), /Page not found/, path);
}
const encoded = await get('/data/anatomy-database.json', { headers: { 'Accept-Encoding': 'br, gzip' } });
console.log(JSON.stringify({ checked, csp, cacheControl: hashed.headers.get('cache-control'),
  localContentEncoding: encoded.headers.get('content-encoding'), stableEtags: 3, missingPaths: 7 }, null, 2));
