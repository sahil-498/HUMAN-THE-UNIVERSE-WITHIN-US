import type { AnatomicalStructure, AssetBundleEntry } from '../data/schema';

type ModeLike = 'full-body-male' | 'full-body-female' | 'deep-organ' | 'molecular' | 'micro' | string;

/** Reference body implied by the active viewer mode (null when the mode is sex-neutral). */
export function referenceSexForMode(mode: ModeLike, activeBundle?: AssetBundleEntry): 'male' | 'female' | null {
  if (mode === 'full-body-female') return 'female';
  if (mode === 'full-body-male') return 'male';
  if (mode === 'deep-organ' && activeBundle && (activeBundle.sex === 'male' || activeBundle.sex === 'female')) return activeBundle.sex;
  return null;
}

/**
 * Resolve the Deep Organ Studio that actually contains geometry for THIS structure
 * (correct side, correct reference body). Returns undefined if no verified studio exists —
 * callers must never fall back to a different side or a different organ.
 */
export function resolveStudioBundleId(
  structure: Pick<AnatomicalStructure, 'meshIds' | 'deepOrganBundleId' | 'studioBundleIds'>,
  sex: 'male' | 'female' | null,
  bundleById: ReadonlyMap<string, AssetBundleEntry>,
): string | undefined {
  const ids: string[] = [];
  for (const m of structure.meshIds) if (bundleById.get(m.bundleId)?.mode === 'deep-organ') ids.push(m.bundleId);
  if (structure.deepOrganBundleId) ids.push(structure.deepOrganBundleId);
  ids.push(...(structure.studioBundleIds ?? []));
  const uniq = [...new Set(ids)].filter((id) => bundleById.get(id)?.mode === 'deep-organ');
  if (!uniq.length) return undefined;
  if (sex) {
    const match = uniq.find((id) => {
      const b = bundleById.get(id)!;
      return b.sex === sex || b.sex === 'both';
    });
    if (match) return match;
  }
  return uniq[0];
}

export type StructureAvailability = 'full-body' | 'studio' | 'information-only';

export function structureAvailability(
  s: Pick<AnatomicalStructure, 'meshIds' | 'studioBundleIds' | 'deepOrganBundleId'>,
  bundleById: ReadonlyMap<string, AssetBundleEntry>,
): StructureAvailability {
  if (s.meshIds.some((m) => bundleById.get(m.bundleId)?.mode !== 'deep-organ')) return 'full-body';
  if (s.meshIds.length) return 'studio';
  if (s.studioBundleIds?.length || s.deepOrganBundleId) return 'studio';
  return 'information-only';
}

export const AVAILABILITY_LABEL: Record<StructureAvailability, string> = {
  'full-body': '3D · full body',
  studio: '3D · organ studio',
  'information-only': 'Information only',
};

export interface AnatomyPathNode {
  id: string | null;
  label: string;
  kind: 'root' | 'reference' | 'system' | 'region' | 'ancestor' | 'self';
}

/**
 * Human → Reference Body → System → Region → ancestor organs … → structure.
 * Ancestors come from the verified parent links only (never inferred from proximity).
 */
export function buildAnatomyPath(
  structure: AnatomicalStructure,
  structureById: ReadonlyMap<string, AnatomicalStructure>,
  systemLabel: string,
  bundleById: ReadonlyMap<string, AssetBundleEntry>,
): AnatomyPathNode[] {
  const sexes = new Set(structure.meshIds.map((m) => m.sex));
  const ref =
    structure.referenceContext === 'shared-reference' || sexes.has('both')
      ? 'Shared / specimen reference'
      : sexes.has('female') && !sexes.has('male')
        ? 'Female reference body'
        : sexes.has('male') && !sexes.has('female')
          ? 'Male reference body'
          : sexes.size
            ? 'Male + female reference'
            : 'Reference anatomy';
  const chain: AnatomyPathNode[] = [];
  const seen = new Set<string>([structure.id]);
  let cur: AnatomicalStructure | undefined = structure;
  while (cur && chain.length < 5) {
    const pid: string | undefined = cur.parentIds.find((p) => structureById.has(p) && !seen.has(p));
    if (!pid) break;
    seen.add(pid);
    cur = structureById.get(pid);
    if (cur) chain.unshift({ id: cur.id, label: cur.commonName, kind: 'ancestor' });
  }
  void bundleById;
  return [
    { id: null, label: 'Human', kind: 'root' },
    { id: null, label: ref, kind: 'reference' },
    { id: null, label: systemLabel, kind: 'system' },
    { id: null, label: structure.region, kind: 'region' },
    ...chain,
    { id: structure.id, label: structure.commonName, kind: 'self' },
  ];
}

/** The verified bilateral counterpart (opposite side, same source) if one exists. */
export function bilateralCounterpartId(structure: AnatomicalStructure): string | undefined {
  return structure.typedRelations?.find((r) => r.category === 'bilateral-counterpart')?.targetId;
}
