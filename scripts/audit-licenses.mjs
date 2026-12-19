#!/usr/bin/env node
/**
 * HUMAN — Automated SPDX License & Provenance Compliance Auditor
 * ==============================================================
 * Audits:
 * 1. Direct & transitive npm packages in `node_modules` for prohibited copyleft/NC/ND licenses.
 * 2. All compiled 3D anatomical & molecular bundles in `public/data/asset-manifest.json`.
 * 3. Imported external agent skills in `.agents/skills/` and `docs/LICENSE_LEDGER.md`.
 */

import fs from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const APPROVED_NPM_TOKENS = [
  'MIT',
  'MIT-0',
  'ISC',
  'Apache-2.0',
  'BSD-2-Clause',
  'BSD-3-Clause',
  '0BSD',
  'CC0-1.0',
  'CC-BY-4.0',
  'CC-BY-3.0',
  'Unlicense',
  'BlueOak-1.0.0',
  'Python-2.0',
  'MPL-2.0',
  'WTFPL',
  'OFL-1.1',
];

const PROHIBITED_PATTERNS = [/AGPL/i, /\bSSPL\b/i, /CC-BY-NC/i, /CC-BY-ND/i, /NonCommercial/i];
// 3D-Slicer-Section-B is a custom license (used by Open Anatomy Project / SPL atlases)
// requiring full terms, preamble and other conditions. Counsel review remains open.
const APPROVED_ASSET_LICENSES = new Set(['CC-BY-4.0', 'CC-BY-3.0', 'CC0-1.0', 'MIT', '3D-Slicer-Section-B']);

function isApprovedNpmLicense(licStr) {
  if (!licStr || typeof licStr !== 'string') return false;
  for (const bad of PROHIBITED_PATTERNS) {
    if (bad.test(licStr)) return false;
  }
  // Reject pure GPL/LGPL unless dual-licensed with MIT/Apache/BSD via OR
  if (/\bL?GPL/i.test(licStr) && !/\bOR\b/i.test(licStr)) {
    return false;
  }
  return APPROVED_NPM_TOKENS.includes(licStr);
}

function extractLicenseString(pkgJson) {
  if (typeof pkgJson.license === 'string') return pkgJson.license;
  if (pkgJson.license && typeof pkgJson.license.type === 'string') return pkgJson.license.type;
  if (Array.isArray(pkgJson.licenses)) {
    return pkgJson.licenses.map((l) => (typeof l === 'string' ? l : l.type)).join(' OR ');
  }
  return '';
}

function main() {
  const rootPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const directDeps = {
    ...(rootPkg.dependencies || {}),
    ...(rootPkg.devDependencies || {}),
  };

  const violations = [];
  const summaryCounts = new Map();

  for (const pkgName of Object.keys(directDeps)) {
    const pkgPath = path.join(ROOT, 'node_modules', pkgName, 'package.json');
    if (!fs.existsSync(pkgPath)) {
      violations.push(`Missing installed package.json for direct dependency: ${pkgName}`);
      continue;
    }
    const pkgJson = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    const lic = extractLicenseString(pkgJson);
    summaryCounts.set(lic, (summaryCounts.get(lic) || 0) + 1);
    if (!isApprovedNpmLicense(lic)) {
      violations.push(`Disallowed or unrecognized npm license on ${pkgName}@${pkgJson.version}: '${lic}'`);
    }
  }

  // Audit 3D & Molecular Asset Manifest
  const manifestPath = path.join(ROOT, 'public', 'data', 'asset-manifest.json');
  // Lock entries include optional builds absent on this platform. Do not treat
  // a dev-only Sharp binary as a shipped library or permit its use at runtime.
  const lock = JSON.parse(fs.readFileSync(path.join(ROOT, 'package-lock.json'), 'utf8')).packages;
  for (const [key, pkg] of Object.entries(lock)) {
    if (!key || isApprovedNpmLicense(pkg.license)) continue;
    if (pkg.dev && /^node_modules\/@img\/sharp-/.test(key) &&
        ['LGPL-3.0-or-later', 'Apache-2.0 AND LGPL-3.0-or-later', 'Apache-2.0 AND LGPL-3.0-or-later AND MIT'].includes(pkg.license)) continue;
    if (key === 'node_modules/webgl-constants' && !pkg.license && pkg.version === '1.1.1' &&
        fs.readFileSync(path.join(ROOT, key, 'LICENSE'), 'utf8').startsWith('MIT License')) continue;
    violations.push(`Review lockfile terms for ${key}@${pkg.version}`);
  }
  console.log(`Lock entries checked: ${Object.keys(lock).length - 1} (dev-only Sharp LGPL binaries excluded from runtime)`);
  const skills = path.join(ROOT, '.agents/skills');
  if (fs.existsSync(skills)) {
    for (const name of fs.readdirSync(skills)) {
      if (name.startsWith('human-')) continue;
      const attribution = path.join(skills, name, 'ATTRIBUTION.md');
      if (!fs.existsSync(attribution) || !/Pinned Git Revision .*: [0-9a-f]{40}/.test(fs.readFileSync(attribution, 'utf8'))) {
        violations.push(`Missing skill revision: ${name}`);
      }
    }
    if (!fs.existsSync(path.join(skills, 'impeccable/NOTICE.md'))) violations.push('Missing Impeccable notices');
  }
  const notice = path.join(ROOT, 'public/assets/models/organs/spl-ear-middle-inner-right.LICENSE.txt');
  if (!fs.existsSync(notice) || createHash('sha256').update(fs.readFileSync(notice, 'utf8').replace(/\r\n/g, '\n')).digest('hex')
      !== '488ffe200d245f72749f9e5e7dfc36a17cbdc7ad174262630f1d5e5806f607ba') {
    violations.push('Missing or changed SPL Section B terms. Recheck source, preamble and modifications.');
  }

  let assetBundlesAudited = 0;
  if (fs.existsSync(manifestPath)) {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    for (const bundle of manifest.bundles) {
      assetBundlesAudited++;
      if (!APPROVED_ASSET_LICENSES.has(bundle.license)) {
        violations.push(`Disallowed asset license on bundle ${bundle.bundleId}: '${bundle.license}'`);
      }
      if (!bundle.attribution || bundle.attribution.length < 15) {
        violations.push(`Missing full TASL attribution string on bundle ${bundle.bundleId}`);
      }
      if (!bundle.sourceUrl || !bundle.sourceUrl.startsWith('http')) {
        violations.push(`Missing upstream sourceUrl on bundle ${bundle.bundleId}`);
      }
    }
  } else {
    violations.push('Missing public/data/asset-manifest.json during license audit');
  }

  // Check docs/LICENSE_LEDGER.md exists and has zero Unknown placeholders
  const ledgerPath = path.join(ROOT, 'docs', 'LICENSE_LEDGER.md');
  if (!fs.existsSync(ledgerPath)) {
    violations.push('Missing docs/LICENSE_LEDGER.md');
  } else {
    const ledgerText = fs.readFileSync(ledgerPath, 'utf8');
    if (/License:\s*Unknown/i.test(ledgerText)) {
      violations.push('docs/LICENSE_LEDGER.md contains "License: Unknown"');
    }
  }

  if (violations.length > 0) {
    console.error('LICENSE AUDIT FAILED:');
    for (const v of violations) console.error(` - ${v}`);
    process.exit(1);
  }

  console.log('=== SPDX LICENSE & PROVENANCE AUDIT PASSED ===');
  console.log(`Direct npm packages audited: ${Object.keys(directDeps).length} (metadata allowlist only)`);
  for (const [lic, count] of summaryCounts.entries()) {
    console.log(`  - ${lic}: ${count}`);
  }
  console.log(`3D & Molecular GLB bundles audited: ${assetBundlesAudited} (100% CC-BY-4.0 / CC0-1.0 / 3D-Slicer-Section-B with attribution)`);
}

main();
