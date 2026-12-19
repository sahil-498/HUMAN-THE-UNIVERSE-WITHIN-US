import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BIOLOGICAL_SCALES,
  BIOLOGICAL_SCALE_BY_ID,
  BIOLOGICAL_SCALE_REGISTRY,
  BiologicalScaleEntrySchema,
  resolveUnifiedStructure,
} from '../../src/engine/microscopic/biologicalScaleRegistry';
import {
  createCristaeRibbonGeometry,
  createEvansFungErythrocyteGeometry,
  evaluateEvansFungHalfThickness,
  MICRO_SCENE_ENVELOPES,
  MOLECULAR_SCENE_ENVELOPES,
} from '../../src/engine/microscopic/microGeometry';
import {
  loadMolecularDataset,
  MolecularDatasetSchema,
  resetMolecularLoaderCacheForTests,
} from '../../src/engine/molecular/molecularLoader';
import { computeScaleBar } from '../../src/engine/scaleBar';
import { useMicroStore } from '../../src/store/useMicroStore';

const ROOT = process.cwd();

describe('Mission 05: Multiscale Biological Registry & Scientific Integrity', () => {
  it('validates all Biological Scale Registry entries via Zod and spans all 8 biological scale levels', () => {
    expect(BIOLOGICAL_SCALE_REGISTRY.length).toBeGreaterThanOrEqual(24);
    const seenScales = new Set<string>();
    const seenIds = new Set<string>();

    for (const entry of BIOLOGICAL_SCALE_REGISTRY) {
      const parsed = BiologicalScaleEntrySchema.parse(entry);
      expect(seenIds.has(parsed.id)).toBe(false);
      seenIds.add(parsed.id);
      seenScales.add(parsed.scale);
      expect(parsed.educationalLimitations.length).toBeGreaterThan(20);
    }

    for (const scale of BIOLOGICAL_SCALES) {
      expect(seenScales.has(scale)).toBe(true);
    }
  });

  it('strictly enforces mature human erythrocyte biological invariants (ZERO nucleus, mitochondria, or nuclear DNA)', () => {
    const rbc = BIOLOGICAL_SCALE_BY_ID.get('CL_0000232');
    expect(rbc).toBeDefined();
    expect(rbc!.ontologyId).toBe('CL:0000232');
    expect(rbc!.representationType).toBe('educational-illustration');
    expect(rbc!.childIds).not.toContain('GO_0005634'); // Cell Nucleus
    expect(rbc!.childIds).not.toContain('GO_0005635'); // Nuclear Envelope
    expect(rbc!.childIds).not.toContain('GO_0005730'); // Nucleolus
    expect(rbc!.childIds).not.toContain('GO_0005739'); // Mitochondrion
    expect(rbc!.childIds).not.toContain('PDB_1BNA_COMPLEX'); // Nuclear DNA
    expect(rbc!.childIds).toContain('PDB_2DN1_COMPLEX'); // Oxyhemoglobin link
    expect(rbc!.educationalLimitations).toMatch(/anucleate/i);

    // Evans & Fung (1972) empirical human erythrocyte geometry invariants (R = 3.91 µm => 7.82 µm diameter)
    const centerThickness = evaluateEvansFungHalfThickness(0, 3.91) * 2;
    const rimThickness = evaluateEvansFungHalfThickness(3.91 * 0.72, 3.91) * 2;
    expect(centerThickness).toBeGreaterThan(0.75);
    expect(centerThickness).toBeLessThan(0.9);
    expect(rimThickness).toBeGreaterThan(2.35);
    expect(rimThickness).toBeLessThan(2.75);
    expect(rimThickness).toBeGreaterThan(centerThickness * 2.5);

    const rbcGeo = createEvansFungErythrocyteGeometry(3.91, 32, 20, false);
    const rbcCut = createEvansFungErythrocyteGeometry(3.91, 32, 20, true);
    expect(rbcGeo.attributes.position?.count ?? 0).toBeGreaterThan(500);
    expect(rbcCut.attributes.position?.count ?? 0).toBeGreaterThan(500);
    rbcGeo.dispose();
    rbcCut.dispose();
  });

  it('connects nucleated cell organelles, mitochondrion cristae, cardiac tissue 2D IHC, and semantic scale transitions honestly', () => {
    const cell = BIOLOGICAL_SCALE_BY_ID.get('MICRO_NUCLEATED_CELL');
    expect(cell).toBeDefined();
    expect(cell!.representationType).toBe('educational-composite');
    expect(cell!.childIds.length).toBe(11);
    expect(cell!.childIds).toContain('GO_0005634'); // Nucleus
    expect(cell!.childIds).toContain('GO_0005739'); // Mitochondrion

    const nucleus = BIOLOGICAL_SCALE_BY_ID.get('GO_0005634');
    expect(nucleus?.childIds).toContain('PDB_1BNA_COMPLEX');
    expect(nucleus?.spatialRegistration).toBe('semantic-scale-transition');

    const mito = BIOLOGICAL_SCALE_BY_ID.get('GO_0005739');
    expect(mito?.childIds).toEqual(
      expect.arrayContaining([
        'GO_0005741',
        'GO_0005758',
        'GO_0005743',
        'GO_0030061',
        'GO_0005759',
        'PDB_8H9E_COMPLEX',
      ]),
    );

    const cristaeGeo = createCristaeRibbonGeometry();
    expect(cristaeGeo.attributes.position?.count ?? 0).toBeGreaterThan(100);
    cristaeGeo.dispose();

    const tissue = BIOLOGICAL_SCALE_BY_ID.get('UBERON_0001133');
    expect(tissue).toBeDefined();
    expect(tissue!.representationType).toBe('experimental-2d-microscopy');
    expect(tissue!.license).toBe('CC-BY-4.0');
    expect(tissue!.educationalLimitations).toMatch(/2D immunohistochemistry/i);

    const resolved = resolveUnifiedStructure('GO_0005739', new Map());
    expect(resolved.structure?.commonName).toBe('Mitochondrion');
    expect(resolved.scaleEntry?.ontologyId).toBe('GO:0005739');
  });
});

describe('Mission 05: Experimental RCSB PDB Molecular Integrity, Scale Bars & Abort Safety', () => {
  afterEach(() => {
    resetMolecularLoaderCacheForTests();
    vi.restoreAllMocks();
  });

  it('validates compiled experimental PDB 2DN1, 1BNA (right-handed B-DNA), and 8H9E (Homo sapiens ATP synthase) payloads', () => {
    const molDir = path.join(ROOT, 'public', 'data', 'molecules');

    const d2dn1 = MolecularDatasetSchema.parse(
      JSON.parse(fs.readFileSync(path.join(molDir, '2dn1.json'), 'utf8')),
    );
    expect(d2dn1.pdbId).toBe('2DN1');
    expect(d2dn1.license).toBe('CC0-1.0');
    expect(d2dn1.chains.length).toBe(4);
    expect(d2dn1.resolutionAngstrom).toBe(1.25);
    expect(d2dn1.atoms.resNames).toContain('HEM');
    expect(d2dn1.atoms.resNames).toContain('OXY');

    const d1bna = MolecularDatasetSchema.parse(
      JSON.parse(fs.readFileSync(path.join(molDir, '1bna.json'), 'utf8')),
    );
    expect(d1bna.pdbId).toBe('1BNA');
    expect(d1bna.license).toBe('CC0-1.0');
    expect(d1bna.atoms.count).toBe(486);
    expect(d1bna.basePairs.length).toBe(12);
    // Strict mathematical verification of right-handed B-DNA chirality
    expect(d1bna.chiralityCheckRadPerStep).toBeGreaterThan(0.45);
    expect(d1bna.educationalLimitations).toMatch(/synthetic 12-base-pair B-DNA dodecamer/i);
    expect(d1bna.educationalLimitations).toMatch(/NOT a complete human chromosome/i);

    const d8h9e = MolecularDatasetSchema.parse(
      JSON.parse(fs.readFileSync(path.join(molDir, '8h9e.json'), 'utf8')),
    );
    expect(d8h9e.pdbId).toBe('8H9E');
    expect(d8h9e.organism).toBe('Homo sapiens');
    expect(d8h9e.emdbId).toBe('EMD-34564');
    expect(d8h9e.resolutionAngstrom).toBe(2.53);
    expect(d8h9e.chains.length).toBe(9);
    expect(d8h9e.atoms.resNames).toContain('ATP');
    expect(d8h9e.atoms.resNames).toContain('ADP');
    expect(d8h9e.atoms.resNames).toContain('MG');
  });

  it('computes accurate physical scale bars from meters down to angstroms across every micro & molecular envelope', () => {
    const tissueBar = computeScaleBar(14, 34, 900, MICRO_SCENE_ENVELOPES['cardiac-tissue'].unitMeters);
    expect(tissueBar.label).toMatch(/µm|mm/);

    const rbcBar = computeScaleBar(18, 34, 900, MICRO_SCENE_ENVELOPES.erythrocyte.unitMeters);
    expect(rbcBar.label).toMatch(/µm/);

    const rbcCloseBar = computeScaleBar(10, 34, 900, MICRO_SCENE_ENVELOPES.erythrocyte.unitMeters);
    expect(rbcCloseBar.label).toMatch(/nm|µm/);

    const mitoBar = computeScaleBar(14, 34, 900, MICRO_SCENE_ENVELOPES.mitochondrion.unitMeters);
    expect(mitoBar.label).toMatch(/nm|µm/);

    const dnaBar = computeScaleBar(5.5, 34, 900, MOLECULAR_SCENE_ENVELOPES['1bna'].unitMeters);
    expect(dnaBar.label).toMatch(/nm|Å/);

    const atomicCloseBar = computeScaleBar(1.8, 34, 900, MOLECULAR_SCENE_ENVELOPES['1bna'].unitMeters);
    expect(atomicCloseBar.label).toMatch(/Å|nm/);
  });

  it('cancels stale in-flight molecular fetches cleanly via AbortController and updates micro store cleanly', async () => {
    const signals = new Map<string, AbortSignal>();
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string, init?: RequestInit) => {
        if (init?.signal) signals.set(url, init.signal);
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        });
      }),
    );

    const p1 = loadMolecularDataset('2dn1').catch((e) => e);
    expect(signals.get('/data/molecules/2dn1.json')?.aborted).toBe(false);

    // Switching immediately to 1bna must abort the stale 2dn1 request!
    const p2 = loadMolecularDataset('1bna').catch((e) => e);
    expect(signals.get('/data/molecules/2dn1.json')?.aborted).toBe(true);
    expect(signals.get('/data/molecules/1bna.json')?.aborted).toBe(false);

    resetMolecularLoaderCacheForTests();
    await Promise.all([p1, p2]);

    const ms = useMicroStore.getState();
    ms.setActiveMicroScene('nucleated-cell');
    ms.toggleOrganelleVisibility('GO_0005794');
    expect(useMicroStore.getState().hiddenOrganelleIds['GO_0005794']).toBe(true);
    ms.restoreAllOrganelles();
    expect(Object.keys(useMicroStore.getState().hiddenOrganelleIds).length).toBe(0);
  });
});
