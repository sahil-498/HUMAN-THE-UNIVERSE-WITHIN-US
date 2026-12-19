import { ArrowUpRight, Columns2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { AnatomicalSystemId } from '../../data/schema';
import { navigateToStructure } from '../../engine/navigateToStructure';
import { ANATOMICAL_COMPARISON_TOPICS } from '../../engine/referenceSwitching';
import { useAtlasDataStore } from '../../store/useAtlasDataStore';
import { useLayerStore } from '../../store/useLayerStore';
import { useObservatoryStore } from '../../store/useObservatoryStore';
import type { ActiveModalId } from './HeaderToolbar';
import { formatBytes } from './systemTheme';

type ReferenceFilter = 'all' | 'male' | 'female' | 'shared' | 'info-only';

function coverageStateBadge(
  tier: 'comprehensive-3d' | 'partial-3d-with-deep-organ' | 'foundational-3d' | 'ontology-only-missing-3d',
  mappedCount: number,
  infoOnlyCount: number,
): { label: string; tone: 'bio' | 'neural' | 'warn' } {
  if (tier === 'comprehensive-3d') return { label: 'Available', tone: 'bio' };
  if (tier === 'partial-3d-with-deep-organ' || tier === 'foundational-3d') {
    return { label: 'Partially available', tone: 'bio' };
  }
  if (mappedCount === 0 && infoOnlyCount > 0) return { label: 'Information only', tone: 'neural' };
  return { label: 'Geometry unavailable', tone: 'warn' };
}

export interface ModalsProps {
  onOpenComparison: () => void;
  activeModal: ActiveModalId;
  onClose: () => void;
}

export function Modals({ activeModal, onClose, onOpenComparison }: ModalsProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const coverage = useAtlasDataStore((s) => s.coverage);
  const auditReport = useAtlasDataStore((s) => s.auditReport);
  const manifest = useAtlasDataStore((s) => s.manifest);
  const [sysFilter, setSysFilter] = useState<'all' | AnatomicalSystemId>('all');
  const [refFilter, setRefFilter] = useState<ReferenceFilter>('all');

  const filteredDomains = useMemo(() => {
    if (!coverage) return [];
    return coverage.domains.filter((dom) => {
      if (sysFilter !== 'all' && dom.systemId !== sysFilter) return false;
      if (refFilter === 'male') return (dom.maleStructureCount ?? 0) > 0;
      if (refFilter === 'female') return (dom.femaleStructureCount ?? 0) > 0;
      if (refFilter === 'shared') return (dom.sharedStructureCount ?? 0) > 0;
      if (refFilter === 'info-only') {
        const auditSys = auditReport?.perSystem?.[dom.systemId];
        return dom.mapped3DStructureCount === 0 || (auditSys?.informationOnly ?? 0) > 0;
      }
      return true;
    });
  }, [coverage, auditReport, sysFilter, refFilter]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (activeModal) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [activeModal]);

  return (
    <dialog
      ref={dialogRef}
      data-testid="observatory-modal"
      aria-labelledby="modal-heading"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      className="human-dialog"
    >
      {activeModal && (
        <div className="flex max-h-[85dvh] flex-col">
          <div
            className="flex items-center justify-between border-b px-5 py-4"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <h2
              id="modal-heading"
              className="font-editorial text-xl font-medium"
              style={{ color: 'var(--ink-primary)' }}
            >
              {activeModal === 'coverage' &&
                '17-Domain Anatomical & Biological Coverage Matrix'}
              {activeModal === 'licenses' &&
                'Scientific Sources, Typography & SPDX Licenses'}
              {activeModal === 'shortcuts' &&
                'Keyboard & Accessible 3D Exploration Guide'}
              {activeModal === 'compare' &&
                'Male & Female Reference Anatomy Comparison'}
            </h2>
            <button
              type="button"
              data-testid="close-modal-btn"
              onClick={onClose}
              aria-label="Close modal dialog"
              className="obs-btn touch-target h-8 w-8"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="observatory-scroll flex-1 space-y-4 overflow-y-auto p-5 text-xs">
            {activeModal === 'coverage' && coverage && (
              <>
                <div
                  data-testid="coverage-methodology-note"
                  className="rounded-xl border p-3 leading-relaxed"
                  style={{
                    backgroundColor: 'var(--surface-panel-subtle)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--ink-secondary)',
                  }}
                >
                  <strong style={{ color: 'var(--ink-primary)' }}>How Coverage Is Calculated:</strong>{' '}
                  Counts reflect our defined reference inventory across 17 biological domains (FMA,
                  Terminologia Anatomica TA2, UBERON, HuBMAP HRA ASCT+B, and BodyParts3D). Each
                  unique anatomical concept is counted once (duplicated studio bindings never inflate
                  totals). Information-only records are separated from selectable 3D geometry, and
                  naturally unpaired midline/asymmetric organs are never counted as bilateral gaps.
                </div>

                {coverage.summary && (
                  <div
                    data-testid="coverage-summary-grid"
                    className="grid grid-cols-2 gap-2.5 rounded-xl border p-3.5 sm:grid-cols-4"
                    style={{
                      backgroundColor: 'var(--surface-panel-subtle)',
                      borderColor: 'var(--border-hairline)',
                    }}
                  >
                    {[
                      ['Unique Concepts', coverage.summary.uniqueAnatomicalConcepts.toLocaleString()],
                      ['Selectable 3D', coverage.summary.selectableStructures.toLocaleString()],
                      ['Male Reference', coverage.summary.maleReferenceStructures.toLocaleString()],
                      ['Female Reference', coverage.summary.femaleReferenceStructures.toLocaleString()],
                      ['Shared / Specimen', coverage.summary.sharedReferenceStructures.toLocaleString()],
                      ['Deep Organ Studios', String(coverage.summary.deepOrganStudios)],
                      [
                        'Bilateral Pairs',
                        auditReport
                          ? auditReport.bilateral.completePairs.toLocaleString()
                          : 'Verified',
                      ],
                      [
                        'Info-Only Records',
                        String(
                          coverage.summary.uniqueAnatomicalConcepts -
                            coverage.summary.selectableStructures,
                        ),
                      ],
                      ['Enriched records', coverage.summary.completeEducationalRecords.toLocaleString()],
                      ['Partial Dossiers', coverage.summary.partialEducationalRecords.toLocaleString()],
                      ['Typed Relations', coverage.summary.typedRelationshipCount.toLocaleString()],
                      ['3D Mesh Primitives', coverage.summary.totalMeshPrimitives.toLocaleString()],
                    ].map(([k, v]) => (
                      <div key={k} className="space-y-0.5">
                        <div className="text-[10px]" style={{ color: 'var(--ink-tertiary)' }}>
                          {k}
                        </div>
                        <div className="tabular-telemetry text-sm font-semibold" style={{ color: 'var(--ink-primary)' }}>
                          {v}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Dashboard Filters: Reference Anatomy + Anatomical System */}
                <div
                  data-testid="coverage-dashboard-filters"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  <div className="flex flex-wrap items-center gap-1">
                    {(
                      [
                        ['all', 'All References'],
                        ['male', 'Male Ref'],
                        ['female', 'Female Ref'],
                        ['shared', 'Shared / Specimen'],
                        ['info-only', 'Info-Only / Gaps'],
                      ] as const
                    ).map(([id, label]) => {
                      const active = refFilter === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          data-testid={`coverage-ref-filter-${id}`}
                          aria-pressed={active}
                          onClick={() => setRefFilter(id)}
                          className="rounded-full px-2.5 py-1 text-[10px] font-medium transition-colors"
                          style={{
                            backgroundColor: active
                              ? 'var(--accent-bio-surface)'
                              : 'var(--surface-control)',
                            color: active ? 'var(--accent-bio)' : 'var(--ink-secondary)',
                          }}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>

                  <select
                    aria-label="Filter coverage by anatomical system"
                    data-testid="coverage-system-select"
                    value={sysFilter}
                    onChange={(e) => setSysFilter(e.target.value as 'all' | AnatomicalSystemId)}
                    className="obs-select px-2 py-1 text-[11px]"
                  >
                    <option value="all">All 17 Systems ({coverage.domains.length})</option>
                    {coverage.domains.map((d) => (
                      <option key={d.systemId} value={d.systemId}>
                        {d.displayName} ({d.mapped3DStructureCount})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Status Legend */}
                <div className="flex flex-wrap items-center gap-2 text-[10px]" style={{ color: 'var(--ink-tertiary)' }}>
                  <span>States:</span>
                  <span className="rounded px-1.5 py-0.5 font-medium" style={{ backgroundColor: 'var(--accent-bio-surface)', color: 'var(--accent-bio)' }}>Available</span>
                  <span className="rounded px-1.5 py-0.5 font-medium" style={{ backgroundColor: 'var(--accent-bio-surface)', color: 'var(--ink-primary)' }}>Partially available</span>
                  <span className="rounded px-1.5 py-0.5 font-medium" style={{ backgroundColor: 'var(--accent-neural-surface)', color: 'var(--accent-neural)' }}>Information only</span>
                  <span className="rounded px-1.5 py-0.5 font-medium" style={{ backgroundColor: 'var(--surface-control)', color: 'var(--ink-secondary)' }}>Geometry unavailable / Research pending</span>
                </div>

                <div className="divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
                  {filteredDomains.map((dom) => {
                    const auditSys = auditReport?.perSystem?.[dom.systemId];
                    const infoCount = auditSys?.informationOnly ?? Math.max(0, dom.databaseStructureCount - dom.mapped3DStructureCount);
                    const badge = coverageStateBadge(dom.coverageTier, dom.mapped3DStructureCount, infoCount);
                    return (
                      <div key={dom.systemId} data-testid={`coverage-domain-${dom.systemId}`} className="space-y-2 py-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold" style={{ color: 'var(--ink-primary)' }}>
                              {dom.displayName}
                            </span>
                            <span
                              className="rounded px-2 py-0.5 text-[10px] font-medium"
                              style={{
                                backgroundColor:
                                  badge.tone === 'bio'
                                    ? 'var(--accent-bio-surface)'
                                    : badge.tone === 'neural'
                                      ? 'var(--accent-neural-surface)'
                                      : 'var(--surface-control)',
                                color:
                                  badge.tone === 'bio'
                                    ? 'var(--accent-bio)'
                                    : badge.tone === 'neural'
                                      ? 'var(--accent-neural)'
                                      : 'var(--ink-secondary)',
                              }}
                            >
                              {badge.label}
                            </span>
                            {(dom.deepOrganStudioCount ?? 0) > 0 && (
                              <span
                                className="rounded px-1.5 py-0.5 text-[10px]"
                                style={{
                                  backgroundColor: 'var(--surface-control)',
                                  color: 'var(--ink-secondary)',
                                }}
                              >
                                {dom.deepOrganStudioCount} Studio{dom.deepOrganStudioCount === 1 ? '' : 's'}
                              </span>
                            )}
                          </div>
                          <div className="tabular-telemetry text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                            {dom.mapped3DStructureCount} 3D
                            {infoCount > 0 ? ` · ${infoCount} info` : ''}
                            {typeof dom.femaleStructureCount === 'number' &&
                              typeof dom.maleStructureCount === 'number' &&
                              (dom.femaleStructureCount > 0 || dom.maleStructureCount > 0) && (
                                <span>
                                  {' '}
                                  ({dom.maleStructureCount}M / {dom.femaleStructureCount}F
                                  {(dom.sharedStructureCount ?? 0) > 0 ? ` / ${dom.sharedStructureCount}S` : ''})
                                </span>
                              )}
                            {auditSys && (auditSys.left > 0 || auditSys.right > 0) && (
                              <span> · {auditSys.left}L/{auditSys.right}R</span>
                            )}{' '}
                            · {dom.totalMeshPrimitives} meshes · {formatBytes(dom.compressedBytes)}
                          </div>
                        </div>

                        <div className="grid gap-3 md:grid-cols-2">
                          <div>
                            <div className="text-[10px] font-semibold" style={{ color: 'var(--ink-success)' }}>
                              Verified Coverage &amp; Provenance
                            </div>
                            <ul className="mt-1 list-disc space-y-0.5 pl-4" style={{ color: 'var(--ink-secondary)' }}>
                              {dom.verifiedHighlights.map((h, i) => (
                                <li key={i}>{h}</li>
                              ))}
                            </ul>
                          </div>
                          <div>
                            <div className="text-[10px] font-semibold" style={{ color: 'var(--accent-neural)' }}>
                              Geometry Unavailable / Research Pending
                            </div>
                            <ul className="mt-1 list-disc space-y-0.5 pl-4" style={{ color: 'var(--ink-tertiary)' }}>
                              {dom.missingAssetsAndGaps.map((g, i) => (
                                <li key={i}>{g}</li>
                              ))}
                            </ul>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {activeModal === 'licenses' && manifest && (
              <div className="space-y-5">
                <div
                  className="space-y-2.5 rounded-xl border p-4"
                  style={{
                    backgroundColor: 'var(--surface-panel-subtle)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  <h3 className="text-sm font-semibold" style={{ color: 'var(--ink-primary)' }}>
                    3D Anatomical, Molecular & Typography Provenance
                  </h3>
                  <ul className="space-y-2 leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
                    <li>
                      <strong style={{ color: 'var(--ink-primary)' }}>
                        DBCLS BodyParts3D / Anatomography v4.0 (CC BY 4.0):
                      </strong>{' '}
                      BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International.{' '}
                      <a
                        href="https://dbarchive.biosciencedbc.jp/en/bodyparts3d/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-0.5 underline"
                        style={{ color: 'var(--accent-bio)' }}
                      >
                        NBDC Archive <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                      </a>
                    </li>
                    <li>
                      <strong style={{ color: 'var(--ink-primary)' }}>
                        HuBMAP Human Reference Atlas 3D Reference Library v2.5 / United Female v1.10 (CC BY 4.0):
                      </strong>{' '}
                      Kristen Browne, Heidi Schlehlein, Katy Börner et al. (CNS Indiana University &amp; NIH/NLM Visible Human Project)—including the 956-mesh United Female v1.10 full-body assembly, female pelvic/reproductive/mammary organs, isolated full-term placenta v1.1, male prostate/pelvis v1.2–v1.3, and ASCT+B 3D Crosswalk v1.10.{' '}
                      <a
                        href="https://humanatlas.io/3d-reference-library"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-0.5 underline"
                        style={{ color: 'var(--accent-bio)' }}
                      >
                        humanatlas.io <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                      </a>
                    </li>
                    <li>
                      <strong style={{ color: 'var(--ink-primary)' }}>
                        SPL Inner Ear Atlas — Open Anatomy Project (custom 3D Slicer License, Section B):
                      </strong>{' '}
                      Surgical Planning Laboratory, Brigham &amp; Women’s Hospital / Harvard Medical School &amp; DKFZ (Sönke Bartling, Marianna Jakab, Ron Kikinis; <code>inner-ear-2018-02</code>) — 15 segmented middle and inner ear structures (tympanic membrane, malleus, incus, stapes, tensor tympani, stapedius, bony labyrinth, osseous spiral lamina, round window, CN VII facial &amp; CN VIII cochlear/vestibular nerves, carotid/jugular vessels, temporal bone). Provided as-is without warranty; not for clinical diagnostic use.{' '}
                      <a href="/assets/models/organs/spl-ear-middle-inner-right.LICENSE.txt" className="underline" target="_blank" rel="noopener noreferrer">Read the license and redistribution terms</a>
                    </li>
                    <li>
                      <strong style={{ color: 'var(--ink-primary)' }}>
                        Human Bony Labyrinth Micro-CT Dataset — Zenodo 3355272 (CC BY 4.0):
                      </strong>{' '}
                      Wimmer W, Anschuetz L, Weder S, Wagner F, Delingette H, Caversaccio M (2019,{' '}
                      <a
                        href="https://doi.org/10.5281/zenodo.3355272"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-0.5 underline"
                        style={{ color: 'var(--accent-bio)' }}
                      >
                        doi:10.5281/zenodo.3355272 <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                      </a>
                      ) — independent Left (specimen F02) and Right (specimen F07) micro-CT bony labyrinth surfaces, clearly marked as independent specimens unregistered to either full-body donor.
                    </li>
                    <li>
                      <strong style={{ color: 'var(--ink-primary)' }}>
                        Documented Future Female Musculature Gap — University of Denver Visible Human Female Lower Extremity (CC BY 4.0):
                      </strong>{' '}
                      Andreassen et al. (2023, <em>Scientific Data</em> 10:34) hosts a verified CC BY 4.0 Visible Human Female lower-extremity muscle STL archive on DU Digital Commons, which currently blocks automated HTTP intake (HTTP 403) and is therefore documented with a repeatable local ZIP ingestion script (<code>scripts/ingest-du-vhf-zip.py</code>) rather than bypassed or substituted with warped male musculature.
                    </li>
                    <li>
                      <strong style={{ color: 'var(--ink-primary)' }}>
                        RCSB Protein Data Bank Entries 2DN1, 1BNA &amp; 8H9E / EMDB EMD-34564 (CC0 1.0 Public Domain):
                      </strong>{' '}
                      1.25 Å Human Oxyhemoglobin (Park et al., 2006), 1.90 Å Synthetic B-DNA Dodecamer (Drew et al., 1981), and 2.53 Å Human Mitochondrial ATP Synthase F1 Cryo-EM (Lai et al., 2023).{' '}
                      <a
                        href="https://www.rcsb.org/pages/usage-policy"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-0.5 underline"
                        style={{ color: 'var(--accent-bio)' }}
                      >
                        RCSB PDB Usage Policy <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                      </a>
                    </li>
                    <li>
                      <strong style={{ color: 'var(--ink-primary)' }}>
                        Human Protein Atlas — Normal Human Cardiac Muscle IHC (CC BY 4.0):
                      </strong>{' '}
                      Cardiac Troponin I (TNNI3 / ENSG00000129991, antibodies CAB009349 &amp; HPA046428) normal human myocardium 2D immunohistochemistry micrographs.{' '}
                      <a
                        href="https://www.proteinatlas.org/about/licence"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-0.5 underline"
                        style={{ color: 'var(--accent-bio)' }}
                      >
                        proteinatlas.org <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                      </a>
                    </li>
                    <li>
                      <strong style={{ color: 'var(--ink-primary)' }}>
                        Scientifically Informed Educational 3D Cellular Models (MIT):
                      </strong>{' '}
                      Arteriole bloodstream, Evans–Fung (1972) biconcave erythrocyte, generalized nucleated human cell composite, and cutaway mitochondrion are first-party educational illustrations grounded in EMBL-EBI OLS4 ontologies (UBERON, CL, GO) and clearly distinguished from experimentally measured datasets.
                    </li>
                    <li>
                      <strong style={{ color: 'var(--ink-primary)' }}>
                        Open-Source Self-Hosted Typography (SIL OFL 1.1):
                      </strong>{' '}
                      Bodoni Moda (Indestructible Type), Atkinson Hyperlegible Next (Braille Institute), and Geist Mono (Vercel) via Fontsource variable builds.
                    </li>
                  </ul>
                </div>

                <div>
                  <h3 className="mb-2 text-xs font-semibold" style={{ color: 'var(--ink-secondary)' }}>
                    Compiled Runtime GLB Bundles ({manifest.totalBundles} · {formatBytes(manifest.totalCompressedBytes)})
                  </h3>
                  <div className="divide-y rounded-xl border" style={{ borderColor: 'var(--border-hairline)' }}>
                    {manifest.bundles.map((b) => (
                      <div
                        key={b.bundleId}
                        className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2"
                        style={{ borderColor: 'var(--border-hairline)' }}
                      >
                        <div>
                          <div className="font-medium" style={{ color: 'var(--ink-primary)' }}>
                            {b.label}
                          </div>
                          <div className="text-[11px]" style={{ color: 'var(--ink-tertiary)' }}>
                            {b.bundleId} · {b.compression}
                          {b.bundleId === 'du-lower-limb-female' && (
                            <p className="mt-1">
                              {b.attribution}{' '}
                              <a href={b.sourceUrl} className="underline" target="_blank" rel="noopener noreferrer">Denver archive</a>
                              {' · '}<a href="https://creativecommons.org/licenses/by/4.0/" className="underline" target="_blank" rel="noopener noreferrer">License</a>
                            </p>
                          )}
                          </div>
                        </div>
                        <div className="tabular-telemetry text-right text-[11px]">
                          <span
                            className="mr-2 rounded px-1.5 py-0.5 font-medium"
                            style={{
                              backgroundColor: 'var(--accent-bio-surface)',
                              color: 'var(--accent-bio)',
                            }}
                          >
                            {b.license}
                          </span>
                          <span style={{ color: 'var(--ink-secondary)' }}>{formatBytes(b.byteSize)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeModal === 'compare' && (
              <div className="space-y-4" data-testid="anatomical-comparison-panel">
                <button className="obs-btn-primary px-4 py-2" onClick={onOpenComparison} type="button">
                  Open synchronized comparison
                </button>
                <div
                  className="rounded-xl border p-3.5 leading-relaxed"
                  style={{
                    backgroundColor: 'var(--surface-panel-subtle)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--ink-secondary)',
                  }}
                >
                  <div className="mb-1 flex items-center gap-2 font-semibold" style={{ color: 'var(--ink-primary)' }}>
                    <Columns2 className="h-3.5 w-3.5" aria-hidden="true" style={{ color: 'var(--accent-bio)' }} />
                    <span>Reference Individual vs. Population-Level Variation</span>
                  </div>
                  <p>
                    HUMAN compares verified open-science reference individuals—<strong>BodyParts3D
                    v4.0 / Visible Human Male</strong> and <strong>HuBMAP HRA United Female v1.10 /
                    Visible Human Female (age 59)</strong>. Differences observed between two
                    specific donor models reflect individual stature, age, posture, and imaging
                    modality in addition to population-level biological sex averages.
                  </p>
                </div>

                <div className="space-y-3">
                  {ANATOMICAL_COMPARISON_TOPICS.map((topic) => (
                    <div
                      key={topic.id}
                      className="space-y-2.5 rounded-xl border p-3.5"
                      style={{
                        borderColor: 'var(--border-hairline)',
                        backgroundColor: 'var(--surface-panel-solid)',
                      }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold" style={{ color: 'var(--ink-primary)' }}>
                          {topic.title}
                        </h3>
                        <span
                          className="rounded px-2 py-0.5 text-[10px] uppercase tracking-wider"
                          style={{
                            backgroundColor: 'var(--surface-control)',
                            color: 'var(--ink-tertiary)',
                          }}
                        >
                          {topic.category}
                        </span>
                      </div>
                      <p className="leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
                        <strong style={{ color: 'var(--ink-primary)' }}>Population Anatomy:</strong>{' '}
                        {topic.populationNote}
                      </p>
                      <p className="text-[11px] leading-relaxed" style={{ color: 'var(--ink-tertiary)' }}>
                        <strong style={{ color: 'var(--ink-secondary)' }}>Reference Specimens:</strong>{' '}
                        {topic.referenceIndividualNote}
                      </p>
                      <div className="grid gap-2 pt-1 sm:grid-cols-2">
                        <button
                          type="button"
                          data-testid={`compare-male-${topic.id}`}
                          onClick={() => {
                            useObservatoryStore.getState().enterExplorer();
                            if (topic.maleTarget.structureId) {
                              useLayerStore.getState().setActiveMode(topic.maleTarget.mode);
                              navigateToStructure(topic.maleTarget.structureId, { focusCamera: true });
                            } else {
                              useLayerStore
                                .getState()
                                .setActiveMode(topic.maleTarget.mode, topic.maleTarget.bundleId);
                            }
                            onClose();
                          }}
                          className="obs-btn justify-between px-3 py-2 text-left text-[11px]"
                        >
                          <span>{topic.maleTarget.label}</span>
                          <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          data-testid={`compare-female-${topic.id}`}
                          onClick={() => {
                            useObservatoryStore.getState().enterExplorer();
                            if (topic.femaleTarget.structureId) {
                              useLayerStore.getState().setActiveMode(topic.femaleTarget.mode);
                              navigateToStructure(topic.femaleTarget.structureId, { focusCamera: true });
                            } else {
                              useLayerStore
                                .getState()
                                .setActiveMode(topic.femaleTarget.mode, topic.femaleTarget.bundleId);
                            }
                            onClose();
                          }}
                          className="obs-btn justify-between px-3 py-2 text-left text-[11px]"
                          style={{
                            borderColor: 'var(--accent-bio-border)',
                            backgroundColor: 'var(--accent-bio-surface)',
                            color: 'var(--accent-bio)',
                          }}
                        >
                          <span>{topic.femaleTarget.label}</span>
                          <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeModal === 'shortcuts' && (
              <div className="grid gap-2.5 sm:grid-cols-2">
                {[
                  ['Ctrl / Cmd + K or /', 'Focus Global Intelligent Anatomy Search'],
                  ['Left Drag', 'Orbit 3D camera around focal target'],
                  ['Right Drag / Shift + Drag', 'Pan camera focal plane'],
                  ['Wheel / Pinch', 'Zoom camera smoothly along optical ray'],
                  ['Click Structure', 'Select anatomical mesh & open Inspector'],
                  ['Double-Click Structure', 'Frame camera tightly onto selected structure'],
                  ['F', 'Toggle Anatomical Focus Mode'],
                  ['I', 'Isolate / unisolate currently selected structure'],
                  ['H', 'Peel / hide currently selected structure'],
                  ['Ctrl / Cmd + Z', 'Undo last dissection hide step'],
                  ['X', 'Toggle translucent X-Ray specimen mode'],
                  ['R', 'Reset camera to canonical anterior pose'],
                  ['Escape', 'Close dialogs, popovers, Focus Mode, or clear selection'],
                ].map(([keys, desc]) => (
                  <div
                    key={keys}
                    className="flex items-start justify-between gap-3 rounded-lg border p-3"
                    style={{
                      backgroundColor: 'var(--surface-panel-subtle)',
                      borderColor: 'var(--border-hairline)',
                    }}
                  >
                    <span style={{ color: 'var(--ink-secondary)' }}>{desc}</span>
                    <kbd
                      className="tabular-telemetry shrink-0 rounded border px-2 py-0.5 text-[11px] font-medium"
                      style={{
                        borderColor: 'var(--border-strong)',
                        color: 'var(--ink-primary)',
                      }}
                    >
                      {keys}
                    </kbd>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}
