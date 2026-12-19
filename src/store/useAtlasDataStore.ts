import MiniSearch from 'minisearch';
import { create } from 'zustand';
import {
  BIOLOGICAL_SCALE_REGISTRY,
  scaleEntryToStructureRecord,
} from '../engine/microscopic/biologicalScaleRegistry';
import {
  AnatomicalCoverageMatrixSchema,
  AnatomyDatabaseFileSchema,
  AssetManifestSchema,
  type AnatomicalCoverageMatrix,
  type AnatomicalStructure,
  type AnatomicalSystemId,
  type AnatomyDatabaseFile,
  type AssetBundleEntry,
  type AssetManifest,
} from '../data/schema';

import {
  structureAvailability,
  type StructureAvailability,
} from '../engine/studioResolver';

export interface AnatomyAuditSnapshot {
  generatedAt: string;
  inventory: {
    concepts: number;
    selectable: number;
    meshPrimitives: number;
    bindings: number;
    bundles: number;
    deepOrganStudios: number;
    typedRelationships: number;
    lateralLeft: number;
    lateralRight: number;
    midline: number;
  };
  classification: Record<string, number>;
  defects: Record<string, number>;
  bilateral: {
    completePairs: number;
    oneSidedKeys: number;
    trulyOneSidedKeys: number;
    naturallyAsymmetric?: number;
    candidateMissingCounterparts?: number;
  };
  perSystem: Record<
    string,
    {
      concepts: number;
      withGeometry: number;
      male: number;
      female: number;
      educational: number;
      related: number;
      informationOnly: number;
      left: number;
      right: number;
    }
  >;
}

export interface SearchHit {
  id: string;
  commonName: string;
  scientificName?: string;
  ontologyId: string;
  system: AnatomicalSystemId;
  region: string;
  laterality?: AnatomicalStructure['laterality'];
  availability?: StructureAvailability;
  referenceContext?: AnatomicalStructure['referenceContext'];
  has3DGeometry: boolean;
  score: number;
}

interface IndexedSearchDoc {
  id: string;
  commonName: string;
  scientificName: string;
  ontologyId: string;
  synonymsText: string;
  parentNamesText: string;
  laterality: AnatomicalStructure['laterality'];
  availability: StructureAvailability;
  referenceContext: string;
  system: AnatomicalSystemId;
  region: string;
  functionText: string;
  has3DGeometry: boolean;
}

export type AnatomyTaxonGroup = AnatomyDatabaseFile['groups'][number];

export interface AtlasDataState {
  status: 'idle' | 'loading' | 'ready' | 'error';
  errorMessage: string | null;
  manifest: AssetManifest | null;
  database: AnatomyDatabaseFile | null;
  coverage: AnatomicalCoverageMatrix | null;
  auditReport: AnatomyAuditSnapshot | null;
  bundleById: Map<string, AssetBundleEntry>;
  structureById: Map<string, AnatomicalStructure>;
  groupById: Map<string, AnatomyTaxonGroup>;
  rootGroupsBySystem: Map<AnatomicalSystemId, AnatomyTaxonGroup[]>;
  /** Maps `${bundleId}::${nodeName}` -> `structureId` for O(1) raycast lookup. */
  nodeKeyToStructureId: Map<string, string>;
  structuresByBundleId: Map<string, AnatomicalStructure[]>;
  loadAllData: () => Promise<void>;
  searchStructures: (query: string, limit?: number) => SearchHit[];
}

export function createAnatomySearchEngine(
  structures: readonly AnatomicalStructure[],
  bundleById: ReadonlyMap<string, AssetBundleEntry> = new Map(),
): MiniSearch<IndexedSearchDoc> {
  const ms = new MiniSearch<IndexedSearchDoc>({
    fields: [
      'commonName',
      'scientificName',
      'ontologyId',
      'synonymsText',
      'parentNamesText',
      'laterality',
      'system',
      'region',
      'functionText',
    ],
    storeFields: [
      'id',
      'commonName',
      'scientificName',
      'ontologyId',
      'system',
      'region',
      'laterality',
      'availability',
      'referenceContext',
      'has3DGeometry',
    ],
    searchOptions: {
      boost: {
        commonName: 4.5,
        scientificName: 3.4,
        ontologyId: 3.5,
        synonymsText: 2.8,
        parentNamesText: 1.9,
        laterality: 1.8,
        functionText: 1.2,
        system: 1.2,
      },
      prefix: true,
      fuzzy: 0.2,
    },
  });

  const nameById = new Map<string, string>();
  for (const s of structures) {
    nameById.set(s.id, s.commonName);
  }

  const microIds = new Set(BIOLOGICAL_SCALE_REGISTRY.map((e) => e.id));
  const macroDocs: IndexedSearchDoc[] = structures
    .filter((s) => !microIds.has(s.id))
    .map((s) => {
      const avail = structureAvailability(s, bundleById);
      const parentNames = s.parentIds
        .map((pid) => nameById.get(pid))
        .filter((n): n is string => Boolean(n))
        .join(' ');
      return {
        id: s.id,
        commonName: s.commonName,
        scientificName: s.scientificName ?? '',
        ontologyId: s.ontologyId,
        synonymsText: s.synonyms.join(' '),
        parentNamesText: parentNames,
        laterality: s.laterality,
        availability: avail,
        referenceContext: s.referenceContext ?? '',
        system: s.system,
        region: s.region,
        functionText: [s.functionSummary, s.physiologicalRole, s.structuralDescription]
          .filter(Boolean)
          .join(' '),
        has3DGeometry: s.meshIds.length > 0 || avail === 'studio',
      };
    });

  const microDocs: IndexedSearchDoc[] = BIOLOGICAL_SCALE_REGISTRY.map((entry) => {
    const rec = scaleEntryToStructureRecord(entry);
    return {
      id: rec.id,
      commonName: rec.commonName,
      scientificName: rec.scientificName ?? '',
      ontologyId: rec.ontologyId,
      synonymsText: rec.synonyms.join(' '),
      parentNamesText: '',
      laterality: rec.laterality,
      availability: entry.targetMode ? 'studio' : 'information-only',
      referenceContext: rec.referenceContext ?? 'educational-illustration',
      system: rec.system,
      region: rec.region,
      functionText: [entry.briefSummary, entry.functionSummary, entry.structuralDescription]
        .filter(Boolean)
        .join(' '),
      has3DGeometry: Boolean(entry.targetMode),
    };
  });

  ms.addAll([...macroDocs, ...microDocs]);
  return ms;
}

let cachedSearch: { database: AnatomyDatabaseFile; engine: MiniSearch<IndexedSearchDoc> } | undefined;

export const useAtlasDataStore = create<AtlasDataState>((set, get) => ({
  status: 'idle',
  errorMessage: null,
  manifest: null,
  database: null,
  coverage: null,
  auditReport: null,
  bundleById: new Map(),
  structureById: new Map(),
  groupById: new Map(),
  rootGroupsBySystem: new Map(),
  nodeKeyToStructureId: new Map(),
  structuresByBundleId: new Map(),

  loadAllData: async () => {
    const current = get().status;
    if (current === 'loading' || current === 'ready') return;
    set({ status: 'loading', errorMessage: null });

    try {
      const [manifestRes, dbRes, covRes, auditRes] = await Promise.all([
        fetch('/data/asset-manifest.json'),
        fetch('/data/anatomy-database.json'),
        fetch('/data/anatomy-coverage.json'),
        fetch('/data/anatomy-audit.json').catch(() => null),
      ]);

      if (!manifestRes.ok || !dbRes.ok || !covRes.ok) {
        throw new Error(
          `Failed to load anatomy intelligence JSON (HTTP ${manifestRes.status}/${dbRes.status}/${covRes.status})`,
        );
      }

      const [rawManifest, rawDb, rawCov, rawAudit] = await Promise.all([
        manifestRes.json(),
        dbRes.json(),
        covRes.json(),
        auditRes && auditRes.ok ? auditRes.json().catch(() => null) : Promise.resolve(null),
      ]);

      const manifest = AssetManifestSchema.parse(rawManifest);
      const database = AnatomyDatabaseFileSchema.parse(rawDb);
      const coverage = AnatomicalCoverageMatrixSchema.parse(rawCov);
      const auditReport = (rawAudit as AnatomyAuditSnapshot | null) ?? null;

      const bundleById = new Map<string, AssetBundleEntry>();
      for (const b of manifest.bundles) {
        bundleById.set(b.bundleId, b);
      }

      const structureById = new Map<string, AnatomicalStructure>();
      const groupById = new Map<string, AnatomyTaxonGroup>();
      const rootGroupsBySystem = new Map<AnatomicalSystemId, AnatomyTaxonGroup[]>();
      const nodeKeyToStructureId = new Map<string, string>();
      const structuresByBundleId = new Map<string, AnatomicalStructure[]>();

      for (const g of database.groups) {
        groupById.set(g.id, g);
        if (g.parentGroupId === null) {
          let sysGroups = rootGroupsBySystem.get(g.system);
          if (!sysGroups) {
            sysGroups = [];
            rootGroupsBySystem.set(g.system, sysGroups);
          }
          sysGroups.push(g);
        }
      }

      for (const s of database.structures) {
        structureById.set(s.id, s);
        for (const m of s.meshIds) {
          nodeKeyToStructureId.set(`${m.bundleId}::${m.nodeName}`, s.id);
          let arr = structuresByBundleId.get(m.bundleId);
          if (!arr) {
            arr = [];
            structuresByBundleId.set(m.bundleId, arr);
          }
          arr.push(s);
        }
      }

      set({
        status: 'ready',
        errorMessage: null,
        manifest,
        database,
        coverage,
        auditReport,
        bundleById,
        structureById,
        groupById,
        rootGroupsBySystem,
        nodeKeyToStructureId,
        structuresByBundleId,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error loading anatomical intelligence layer';
      set({ status: 'error', errorMessage: msg });
    }
  },

  searchStructures: (query: string, limit = 16): SearchHit[] => {
    const trimmed = query.trim();
    const { database, bundleById } = get();
    if (!trimmed || !database) return [];
    if (cachedSearch?.database !== database) {
      cachedSearch = { database, engine: createAnatomySearchEngine(database.structures, bundleById) };
    }

    const results = cachedSearch.engine.search(trimmed);
    return results.slice(0, limit).map((r) => ({
      id: String(r.id),
      commonName: String(r.commonName ?? ''),
      scientificName: r.scientificName ? String(r.scientificName) : undefined,
      ontologyId: String(r.ontologyId ?? ''),
      system: r.system as AnatomicalSystemId,
      region: String(r.region ?? ''),
      laterality: (r.laterality as AnatomicalStructure['laterality']) ?? undefined,
      availability: (r.availability as StructureAvailability) ?? undefined,
      referenceContext: r.referenceContext
        ? (r.referenceContext as AnatomicalStructure['referenceContext'])
        : undefined,
      has3DGeometry: Boolean(r.has3DGeometry),
      score: r.score,
    }));
  },
}));
