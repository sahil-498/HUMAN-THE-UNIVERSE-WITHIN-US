import { z } from '../../data/validation';
import type { MoleculeId } from '../microscopic/biologicalScaleRegistry';

export const MolecularChainSchema = z.object({
  id: z.string(),
  label: z.string(),
  role: z.string(),
  colorHex: z.string(),
  structureId: z.string(),
});

export const BackboneNodeSchema = z.object({
  atomIndex: z.number().int().nonnegative(),
  resName: z.string(),
  resSeq: z.number().int(),
  pos: z.tuple([z.number(), z.number(), z.number()]),
});

export const BasePairSchema = z.object({
  pairIndex: z.number().int().positive(),
  chainA: z.object({
    resName: z.string(),
    resSeq: z.number().int(),
    anchorAtom: z.number().int().nonnegative(),
    backboneAtom: z.number().int().nonnegative(),
  }),
  chainB: z.object({
    resName: z.string(),
    resSeq: z.number().int(),
    anchorAtom: z.number().int().nonnegative(),
    backboneAtom: z.number().int().nonnegative(),
  }),
  pairType: z.string(),
  hBonds: z.number().int(),
});

export const MolecularDatasetSchema = z.object({
  id: z.enum(['2dn1', '1bna', '8h9e']),
  pdbId: z.string(),
  title: z.string(),
  organism: z.string(),
  experimentalMethod: z.string(),
  resolutionAngstrom: z.number().positive(),
  emdbId: z.string().nullable(),
  representationType: z.literal('experimental-structure'),
  citation: z.string(),
  doi: z.string().nullable().optional(),
  sourceUrl: z.string(),
  license: z.literal('CC0-1.0'),
  unitMeters: z.literal(1e-9),
  boundsMin: z.tuple([z.number(), z.number(), z.number()]),
  boundsMax: z.tuple([z.number(), z.number(), z.number()]),
  dimensionsNm: z.tuple([z.number(), z.number(), z.number()]),
  chiralityCheckRadPerStep: z.number().optional(),
  educationalLimitations: z.string(),
  chains: z.array(MolecularChainSchema),
  backbones: z.record(z.string(), z.array(BackboneNodeSchema)),
  atoms: z.object({
    count: z.number().int().positive(),
    positions: z.array(z.number()),
    elements: z.array(z.string()),
    chains: z.array(z.string()),
    resNames: z.array(z.string()),
    resSeqs: z.array(z.number().int()),
    atomNames: z.array(z.string()),
    isHet: z.array(z.number().int()),
  }),
  bonds: z.array(z.number().int().nonnegative()),
  basePairs: z.array(BasePairSchema),
});

export type MolecularDataset = z.infer<typeof MolecularDatasetSchema>;

/** Refined dark-field CPK element palette (CVD-legible on obsidian #050608). */
export const CPK_ELEMENT_HEX: Record<string, number> = {
  C: 0x9aa4b2,
  N: 0x5c8df6,
  O: 0xe64b56,
  P: 0xf59e38,
  S: 0xe8d04a,
  FE: 0xd98236,
  MG: 0x4ade80,
  H: 0xe2e8f0,
};

/** Van der Waals radii in nanometers (Bondi / Mantina et al.). */
export const VDW_RADIUS_NM: Record<string, number> = {
  C: 0.17,
  N: 0.155,
  O: 0.152,
  P: 0.18,
  S: 0.18,
  FE: 0.2,
  MG: 0.173,
  H: 0.12,
};

const datasetCache = new Map<MoleculeId, MolecularDataset>();
let activeAbortController: AbortController | null = null;

/**
 * Race-safe lazy loader for verified experimental RCSB PDB JSON payloads.
 * Cancels stale in-flight fetches whenever the visitor switches molecules rapidly.
 */
export async function loadMolecularDataset(
  id: MoleculeId,
  externalSignal?: AbortSignal,
): Promise<MolecularDataset> {
  externalSignal?.throwIfAborted();
  const cached = datasetCache.get(id);
  if (cached) return cached;

  if (activeAbortController) {
    activeAbortController.abort();
  }
  const controller = new AbortController();
  activeAbortController = controller;

  const onExternalAbort = () => controller.abort();
  externalSignal?.addEventListener('abort', onExternalAbort, { once: true });

  try {
    const res = await fetch(`/data/molecules/${id}.json`, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`Failed to fetch experimental PDB ${id.toUpperCase()} dataset (HTTP ${res.status})`);
    }
    const raw = await res.json();
    controller.signal.throwIfAborted();
    const parsed = MolecularDatasetSchema.parse(raw);
    if (parsed.id !== id) throw new Error('Unexpected molecular dataset identifier');
    datasetCache.set(id, parsed);
    return parsed;
  } finally {
    externalSignal?.removeEventListener('abort', onExternalAbort);
    if (activeAbortController === controller) {
      activeAbortController = null;
    }
  }
}

export function getCachedMolecularDataset(id: MoleculeId): MolecularDataset | undefined {
  return datasetCache.get(id);
}

export function resetMolecularLoaderCacheForTests(): void {
  if (activeAbortController) {
    activeAbortController.abort();
    activeAbortController = null;
  }
  datasetCache.clear();
}
