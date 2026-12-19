import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = fileURLToPath(new URL('..', import.meta.url));
const output = join(root, 'dist-pages');
const inventoryPath = join(root, 'tmp/cp14/assets.json');
const wrangler = 'wrangler@4.176.0';
const maxFiles = 20_000;
const maxBytes = 25 * 2 ** 20;
const origin = process.env.HUMAN_SITE_ORIGIN;
const publicFiles = [
  'brand/favicon.svg', 'brand/primary.svg', 'brand/symbol.svg', 'brand/social.png',
  'data/asset-manifest.json', 'data/anatomy-database.json', 'data/anatomy-coverage.json',
  'data/molecules/1bna.json', 'data/molecules/2dn1.json', 'data/molecules/8h9e.json',
  'assets/tissue/hpa-cardiac-myocardium-tnni3.jpg', 'assets/tissue/hpa-cardiac-myocardium-longitudinal.jpg',
  'assets/nocturne-room-256.rgba16f.gz', 'assets/models/organs/spl-ear-middle-inner-right.LICENSE.txt',
];
const generated = ['index.html', '404.html', '_headers', 'robots.txt', 'sitemap.xml', 'third-party-notices.txt', 'data/anatomy-audit.json'];
const source = (path) => readFileSync(join(root, path));
const write = (path, content) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
};
const manifest = JSON.parse(source('public/data/asset-manifest.json'));
const modelFiles = manifest.bundles.map(({ url }) => {
  if (!/^\/assets\/models\/(?:[\w-]+\/)+[\w-]+\.glb$/.test(url)) throw new Error('Unexpected model path in asset manifest');
  return url.slice(1);
});
const allowlist = new Set([...publicFiles, ...modelFiles, ...generated]);

function siteOrigin() {
  const value = origin ?? 'https://human.test';
  if (!/^https:\/\/(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(value)) {
    throw new Error('HUMAN_SITE_ORIGIN must be an HTTPS origin with a lowercase DNS hostname and no trailing slash.');
  }
  return value;
}

function stage() {
  const canonical = siteOrigin();
  for (const path of [...publicFiles, ...modelFiles]) {
    const target = join(output, path);
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(join(root, 'public', path), target);
  }
  for (const path of ['404.html', '_headers']) {
    copyFileSync(join(root, 'deployment/pages', path), join(output, path));
  }

  const { generatedAt, inventory, classification, defects, bilateral, perSystem } = JSON.parse(source('public/data/anatomy-audit.json'));
  const { completePairs, oneSidedKeys, trulyOneSidedKeys, naturallyAsymmetric, candidateMissingCounterparts } = bilateral;
  write(join(output, 'data/anatomy-audit.json'), JSON.stringify({
    generatedAt, inventory, classification, defects,
    bilateral: { completePairs, oneSidedKeys, trulyOneSidedKeys, naturallyAsymmetric, candidateMissingCounterparts },
    perSystem,
  }));

  const notice = source('docs/THIRD_PARTY_NOTICES.txt').toString('utf8').replace(/\r\n/g, '\n')
    .replace('HUMAN CP-12 browser software and font notices', 'HUMAN browser software and font notices')
    .replace(/Prepared for local review\.[^\n]*/, 'Anatomy and media attributions are available in the HUMAN Licenses panel and asset manifest.');
  write(join(output, 'third-party-notices.txt'), notice);

  const html = readFileSync(join(output, 'index.html'), 'utf8')
    .replace('content="/brand/social.png"', `content="${canonical}/brand/social.png"`)
    .replace('</head>', [
      `  <link rel="canonical" href="${canonical}/">`,
      `  <meta property="og:url" content="${canonical}/">`,
      ...(origin ? [] : ['  <meta name="robots" content="noindex">']),
      '</head>',
    ].join('\n'));
  write(join(output, 'index.html'), html);
  write(join(output, 'robots.txt'), origin
    ? `User-agent: *\nAllow: /\nSitemap: ${canonical}/sitemap.xml\n`
    : 'User-agent: *\nDisallow: /\n');
  write(join(output, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${canonical}/</loc></url></urlset>\n`);
}

function inspect() {
  function list(dir, prefix = '') {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const path = prefix + entry.name;
      if (entry.isDirectory()) return list(join(dir, entry.name), `${path}/`);
      if (!entry.isFile()) throw new Error(`Non-regular file: ${path}`);
      return [path];
    });
  }

  const paths = list(output).sort();
  if (paths.length > maxFiles) throw new Error('Cloudflare Pages file count exceeded.');
  for (const required of allowlist) {
    if (!paths.includes(required)) throw new Error(`Missing deploy asset: ${required}`);
  }
  const files = paths.map((path) => {
    if (!allowlist.has(path) && !/^assets\/[\w.-]+-[\w-]{8}\.(?:js|css|woff2)$/.test(path)) {
      throw new Error(`Unexpected deploy file: ${path}`);
    }
    const contents = readFileSync(join(output, path));
    if (contents.length > maxBytes) throw new Error(`File exceeds 25 MiB: ${path}`);
    const details = { path, bytes: contents.length, sha256: createHash('sha256').update(contents).digest('hex') };
    if (path.endsWith('.glb')) {
      if (contents.readUInt32LE() !== 0x46546c67 || contents.readUInt32LE(4) !== 2 || contents.readUInt32LE(8) !== contents.length) {
        throw new Error(`Invalid GLB header: ${path}`);
      }
      const gltf = JSON.parse(contents.subarray(20, 20 + contents.readUInt32LE(12)).toString('utf8'));
      if ([...(gltf.buffers ?? []), ...(gltf.images ?? [])].some(({ uri }) => uri && !uri.startsWith('data:'))) {
        throw new Error(`Unstaged external GLB resource: ${path}`);
      }
      details.gltfExtensions = gltf.extensionsUsed ?? [];
      details.embeddedImages = gltf.images?.length ?? 0;
    }
    return details;
  });
  return {
    origin: siteOrigin(), fileCount: files.length, totalBytes: files.reduce((sum, file) => sum + file.bytes, 0),
    largestFile: files.reduce((largest, file) => file.bytes > largest.bytes ? file : largest),
    files,
  };
}

function runWrangler(args) {
  const npm = process.env.npm_execpath;
  if (!npm) throw new Error('Run the Pages commands using npm run.');
  // Run away from the project root so Wrangler cannot discover unrelated Functions or config.
  const result = spawnSync(process.execPath, [npm, 'exec', '--yes', `--package=${wrangler}`, '--', 'wrangler', ...args], {
    cwd: join(root, 'deployment/pages'), stdio: 'inherit', env: { ...process.env, WRANGLER_SEND_METRICS: 'false' },
  });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
}

async function deploy() {
  const inventory = inspect();
  if (JSON.stringify(inventory, null, 2) + '\n' !== readFileSync(inventoryPath, 'utf8')) {
    throw new Error('Build identity or asset bytes changed. Rebuild and verify the Pages artifact.');
  }
  if (process.argv.length === 3) {
    console.log(`Local preflight: ${inventory.fileCount} files, ${inventory.totalBytes} bytes. Upload requires --publish.`);
    return;
  }
  const [, , , flag, name] = process.argv;
  if (flag !== '--publish' || process.argv.length !== 5 || !/^[a-z0-9][a-z0-9-]{0,57}[a-z0-9]$/.test(name ?? '')) {
    throw new Error('Usage: npm run deploy:pages -- --publish <approved-project-name>');
  }
  if (!origin || /\.(?:test|invalid|example|localhost)$/.test(siteOrigin())) {
    throw new Error('Set HUMAN_SITE_ORIGIN to the approved public HTTPS origin and rebuild.');
  }
  const { CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: token } = process.env;
  if (!/^[a-f0-9]{32}$/i.test(account ?? '') || !token) throw new Error('Set the Cloudflare account ID and Pages token in the process environment.');

  const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/pages/projects/${name}`, {
    headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`Unable to verify the Pages project (HTTP ${response.status}).`);
  const { success, result } = await response.json();
  if (!success || result?.name !== name || result.production_branch !== 'main' || result.source?.type) {
    throw new Error('Expected the approved Direct Upload project with main configured as its production branch.');
  }
  if (![result.subdomain, ...(result.domains ?? [])].includes(new URL(origin).hostname)) {
    throw new Error('The canonical hostname must be registered on the approved Pages project.');
  }
  runWrangler(['pages', 'deploy', output, '--project-name', name, '--branch', 'main']);
}

switch (process.argv[2]) {
  case 'build': {
    stage();
    const inventory = inspect();
    write(inventoryPath, JSON.stringify(inventory, null, 2) + '\n');
    console.log(`Pages artifact: ${inventory.fileCount} files, ${inventory.totalBytes} bytes. Largest: ${inventory.largestFile.path} (${inventory.largestFile.bytes} bytes).`);
    break;
  }
  case 'preview':
    inspect();
    runWrangler(['pages', 'dev', output, '--ip', '127.0.0.1', '--port', '8788',
      '--compatibility-date', '2026-12-16', '--persist-to', join(tmpdir(), 'human-pages-preview')]);
    break;
  case 'deploy':
    await deploy();
    break;
  default:
    throw new Error('Expected build, preview, or deploy.');
}
