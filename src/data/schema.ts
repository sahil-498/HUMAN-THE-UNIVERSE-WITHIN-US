import { z } from './validation';

/**
 * All 17 biological & anatomical domains tracked across HUMAN — The Universe Within.
 */
export const ANATOMICAL_SYSTEM_IDS = [
  'skeletal',
  'muscular',
  'nervous',
  'cardiovascular',
  'respiratory',
  'digestive',
  'urinary',
  'endocrine',
  'lymphatic',
  'immune',
  'integumentary',
  'reproductive',
  'sensory',
  'tissues',
  'cells',
  'organelles',
  'molecular',
] as const;

export const AnatomicalSystemIdSchema = z.enum(ANATOMICAL_SYSTEM_IDS);
export type AnatomicalSystemId = z.infer<typeof AnatomicalSystemIdSchema>;

export const ANATOMICAL_REGIONS = [
  'Head & Neck',
  'Thorax',
  'Abdomen',
  'Pelvis & Perineum',
  'Upper Limb',
  'Lower Limb',
  'Back & Vertebral Column',
  'Systemic',
  'Cellular & Organellar',
  'Molecular & Atomic',
] as const;

export const AnatomicalRegionSchema = z.enum(ANATOMICAL_REGIONS);
export type AnatomicalRegion = z.infer<typeof AnatomicalRegionSchema>;

export const ScientificReferenceSchema = z.object({
  source: z.string().min(1),
  identifier: z.string().optional(),
  title: z.string().optional(),
  url: z.string().regex(/^(?:https:\/\/[^\s]+|http:\/\/purl\.(?:org|obolibrary\.org)\/[^\s]+|UBERON:\d+)$/)
    .transform(value => value.replace(/^UBERON:(\d+)$/, 'https://purl.obolibrary.org/obo/UBERON_$1')),
});
export type ScientificReference = z.infer<typeof ScientificReferenceSchema>;

export const AssetProvenanceClassificationSchema = z.enum([
  'female-reference',
  'male-reference',
  'shared-reference',
  'adapted-geometry',
  'composite-reference',
  'educational-illustration',
]);
export type AssetProvenanceClassification = z.infer<typeof AssetProvenanceClassificationSchema>;

export const ReproductiveContextSchema = z.enum([
  'non-pregnant',
  'pregnancy-reference',
  'not-applicable',
]);
export type ReproductiveContext = z.infer<typeof ReproductiveContextSchema>;

export const RelationshipCategorySchema = z.enum([
  'part-of',
  'contains',
  'adjacent-to',
  'articulates-with',
  'supplied-by',
  'drained-by',
  'innervated-by',
  'attaches-to',
  'connected-to',
  'composed-of',
  'bilateral-counterpart',
]);
export type RelationshipCategory = z.infer<typeof RelationshipCategorySchema>;

export const TypedAnatomicalRelationSchema = z.object({
  targetId: z.string().min(1),
  category: RelationshipCategorySchema,
  certainty: z.enum(['verified', 'contextual']),
  note: z.string().optional(),
});
export type TypedAnatomicalRelation = z.infer<typeof TypedAnatomicalRelationSchema>;

export const AssetProvenanceSchema = z.object({
  dataset: z.string().min(1),
  sourceUrl: z.string().regex(/^https:\/\/[^\s]+$/),
  version: z.string().min(1),
  license: z.string().min(1),
  attribution: z.string().min(1),
  modifications: z.string().min(1),
  originalMeshIds: z.array(z.string()),
  classification: AssetProvenanceClassificationSchema.optional(),
});
export type AssetProvenance = z.infer<typeof AssetProvenanceSchema>;

export const MeshBindingSchema = z.object({
  bundleId: z.string().min(1),
  nodeName: z.string().min(1),
  sex: z.enum(['male', 'female', 'both', 'molecular']),
  boundsMin: z.tuple([z.number(), z.number(), z.number()]).optional(),
  boundsMax: z.tuple([z.number(), z.number(), z.number()]).optional(),
  triangleCount: z.number().int().nonnegative().optional(),
});
export type MeshBinding = z.infer<typeof MeshBindingSchema>;

/**
 * Extensible 22-field Anatomical Structure Record supporting macro organs,
 * internal organ sub-structures, histological tissues, cells, organelles,
 * and experimental macromolecular subunits. Optional clinical fields are
 * populated strictly where anatomically applicable and scientifically verified.
 */
export const AnatomicalStructureSchema = z.object({
  id: z.string().min(1),
  ontologyId: z.string().min(1),
  commonName: z.string().min(1),
  scientificName: z.string().optional(),
  synonyms: z.array(z.string()),
  system: AnatomicalSystemIdSchema,
  secondarySystems: z.array(AnatomicalSystemIdSchema).optional(),
  region: AnatomicalRegionSchema,
  laterality: z.enum(['left', 'right', 'midline', 'bilateral', 'not-applicable']),
  scaleCategory: z.enum(['macro', 'organ-internal', 'tissue', 'cellular', 'organelle', 'molecular']),
  parentIds: z.array(z.string()),
  childIds: z.array(z.string()),
  relatedIds: z.array(z.string()),
  typedRelations: z.array(TypedAnatomicalRelationSchema).optional(),
  meshIds: z.array(MeshBindingSchema),
  deepOrganBundleId: z.string().optional(),
  /** Every Deep Organ Studio bundle that contains geometry for this concept (e.g. male + female studios). */
  studioBundleIds: z.array(z.string()).optional(),
  referenceContext: AssetProvenanceClassificationSchema.optional(),
  reproductiveContext: ReproductiveContextSchema.optional(),
  anatomicalLocation: z.string().optional(),
  functionSummary: z.string().optional(),
  secondaryFunctions: z.array(z.string()).optional(),
  structuralDescription: z.string().optional(),
  bloodSupply: z.string().optional(),
  venousDrainage: z.string().optional(),
  innervation: z.string().optional(),
  lymphaticDrainage: z.string().optional(),
  muscleOrigin: z.string().optional(),
  muscleInsertion: z.string().optional(),
  muscleAction: z.string().optional(),
  tissueComposition: z.string().optional(),
  associatedCells: z.array(z.string()).optional(),
  physiologicalRole: z.string().optional(),
  developmentalContext: z.string().optional(),
  anatomicalVariation: z.string().optional(),
  clinicalRelevance: z.string().optional(),
  scientificReferences: z.array(ScientificReferenceSchema).min(1),
  provenance: AssetProvenanceSchema.optional(),
  reviewStatus: z.enum(['curated-enriched', 'ontology-verified', 'mesh-mapped']),
});
export type AnatomicalStructure = z.infer<typeof AnatomicalStructureSchema>;

export const AssetBundleEntrySchema = z.object({
  bundleId: z.string().min(1),
  label: z.string().min(1),
  mode: z.enum(['full-body-male', 'full-body-female', 'deep-organ', 'molecular']),
  system: AnatomicalSystemIdSchema,
  sex: z.enum(['male', 'female', 'both', 'molecular']),
  provenanceClassification: AssetProvenanceClassificationSchema.optional(),
  reproductiveContext: ReproductiveContextSchema.optional(),
  url: z.string().regex(/^\/assets\/models\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.glb$/),
  byteSize: z.number().int().positive(),
  meshCount: z.number().int().positive(),
  triangleCount: z.number().int().positive(),
  vertexCount: z.number().int().positive(),
  defaultVisible: z.boolean(),
  compression: z.string().min(1),
  coordinateFrame: z.string().min(1),
  unitMeters: z.number().positive(),
  boundsMin: z.tuple([z.number(), z.number(), z.number()]),
  boundsMax: z.tuple([z.number(), z.number(), z.number()]),
  defaultColorHex: z.string().min(4),
  license: z.string().min(1),
  attribution: z.string().min(1),
  sourceUrl: z.string().regex(/^https:\/\/[^\s]+$/),
});
export type AssetBundleEntry = z.infer<typeof AssetBundleEntrySchema>;

export const AssetManifestSchema = z.object({
  schemaVersion: z.literal('1.0.0'),
  generatedAt: z.string(),
  totalBundles: z.number().int().positive(),
  totalCompressedBytes: z.number().int().positive(),
  totalMeshes: z.number().int().positive(),
  totalTriangles: z.number().int().positive(),
  bundles: z.array(AssetBundleEntrySchema),
});
export type AssetManifest = z.infer<typeof AssetManifestSchema>;

export const DomainCoverageEntrySchema = z.object({
  systemId: AnatomicalSystemIdSchema,
  displayName: z.string().min(1),
  coverageTier: z.enum([
    'comprehensive-3d',
    'partial-3d-with-deep-organ',
    'foundational-3d',
    'ontology-only-missing-3d',
  ]),
  databaseStructureCount: z.number().int().nonnegative(),
  mapped3DStructureCount: z.number().int().nonnegative(),
  totalMeshPrimitives: z.number().int().nonnegative(),
  totalTriangles: z.number().int().nonnegative(),
  compressedBytes: z.number().int().nonnegative(),
  sexRepresentation: z.enum(['male-and-female', 'male-only', 'female-only', 'sex-neutral', 'none']),
  internalOrganDepthAvailable: z.boolean(),
  bundleIds: z.array(z.string()),
  verifiedHighlights: z.array(z.string()),
  missingAssetsAndGaps: z.array(z.string()).min(1),
  primarySources: z.array(z.string()),
  maleStructureCount: z.number().int().nonnegative().optional(),
  femaleStructureCount: z.number().int().nonnegative().optional(),
  sharedStructureCount: z.number().int().nonnegative().optional(),
  deepOrganStudioCount: z.number().int().nonnegative().optional(),
  curatedKnowledgeCount: z.number().int().nonnegative().optional(),
});
export type DomainCoverageEntry = z.infer<typeof DomainCoverageEntrySchema>;

export const AnatomicalCoverageSummarySchema = z.object({
  uniqueAnatomicalConcepts: z.number().int().nonnegative(),
  totalMeshPrimitives: z.number().int().nonnegative(),
  selectableStructures: z.number().int().nonnegative(),
  anatomicalGroups: z.number().int().nonnegative(),
  completeEducationalRecords: z.number().int().nonnegative(),
  partialEducationalRecords: z.number().int().nonnegative(),
  maleReferenceStructures: z.number().int().nonnegative(),
  femaleReferenceStructures: z.number().int().nonnegative(),
  sharedReferenceStructures: z.number().int().nonnegative(),
  adaptedGeometryStructures: z.number().int().nonnegative(),
  deepOrganStudios: z.number().int().nonnegative(),
  typedRelationshipCount: z.number().int().nonnegative(),
});
export type AnatomicalCoverageSummary = z.infer<typeof AnatomicalCoverageSummarySchema>;

export const AnatomicalCoverageMatrixSchema = z.object({
  schemaVersion: z.literal('1.0.0'),
  generatedAt: z.string(),
  totalStructuresInDatabase: z.number().int().positive(),
  totalStructuresWith3DGeometry: z.number().int().positive(),
  summary: AnatomicalCoverageSummarySchema.optional(),
  domains: z.array(DomainCoverageEntrySchema).length(17),
});
export type AnatomicalCoverageMatrix = z.infer<typeof AnatomicalCoverageMatrixSchema>;

export const AnatomyDatabaseFileSchema = z.object({
  schemaVersion: z.literal('1.0.0'),
  generatedAt: z.string(),
  structureCount: z.number().int().positive(),
  groups: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      system: AnatomicalSystemIdSchema,
      parentGroupId: z.string().nullable(),
      childIds: z.array(z.string()),
    }),
  ),
  structures: z.array(AnatomicalStructureSchema),
});
export type AnatomyDatabaseFile = z.infer<typeof AnatomyDatabaseFileSchema>;
