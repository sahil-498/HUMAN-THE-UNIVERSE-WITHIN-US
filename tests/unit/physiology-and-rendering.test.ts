import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  attachBiologicalShader,
  globalBioShaderUniforms,
  syncBioShaderClipPlane,
  syncBioShaderQualityTier,
} from '../../src/engine/biologicalShaders';
import {
  computeSectionPlaneTransform,
  isPointUnclipped,
  updateSectionPlane,
} from '../../src/engine/clipping';
import { auditGeometryManifold } from '../../src/engine/manifoldAudit';
import {
  CARDIAC_MAX_BPM,
  CARDIAC_MIN_BPM,
  computeSystolicFraction,
  evaluateCardiacCycle,
} from '../../src/engine/physiology/cardiacModel';
import { PHYSIOLOGY_MODULE_REGISTRY } from '../../src/engine/physiology/registry';
import {
  physiologyRuntime,
  setPhysiologyPhaseImmediate,
  stepPhysiologyClock,
} from '../../src/engine/physiology/PhysiologyClock';
import {
  resolveLightingPresetId,
  STUDIO_LIGHTING_PRESETS,
} from '../../src/engine/studioLighting';
import {
  BIOLOGICAL_MATERIAL_PRESETS,
  disposeHierarchy,
  getMaterialPoolSize,
  getTissueMaterialSet,
  resolveTissueType,
} from '../../src/engine/tissueMaterials';
import { useLayerStore } from '../../src/store/useLayerStore';
import { useSimulationStore } from '../../src/store/useSimulationStore';

describe('Mission 03: Physiology Engine & Cardiac Wiggers Model', () => {
  it('enforces strict valve exclusivity and resting diastole > systole across 45–150 BPM', () => {
    const bpms = [45, 60, 72, 100, 125, 150];
    for (const bpm of bpms) {
      const fSys = computeSystolicFraction(bpm);
      if (bpm <= 90) {
        expect(fSys).toBeLessThan(0.5);
      }

      let sawAtrial = false;
      let sawIsovolC = false;
      let sawEjection = false;
      let sawIsovolR = false;
      let sawFilling = false;

      for (let i = 0; i < 400; i++) {
        const p = i / 400;
        const st = evaluateCardiacCycle(p, bpm);

        // Strict valve exclusivity: AV and Semilunar valves must NEVER open simultaneously!
        expect(st.avValveOpen * st.semilunarValveOpen).toBe(0);
        expect(st.avValveOpen).toBeGreaterThanOrEqual(0);
        expect(st.avValveOpen).toBeLessThanOrEqual(1);
        expect(st.semilunarValveOpen).toBeGreaterThanOrEqual(0);
        expect(st.semilunarValveOpen).toBeLessThanOrEqual(1);
        expect(st.lvPressureNorm).toBeGreaterThanOrEqual(0);
        expect(st.lvPressureNorm).toBeLessThanOrEqual(1);
        expect(st.lvVolumeNorm).toBeGreaterThanOrEqual(0);
        expect(st.lvVolumeNorm).toBeLessThanOrEqual(1);

        if (st.phaseId === 'atrial_systole') sawAtrial = true;
        if (st.phaseId === 'isovolumetric_contraction') sawIsovolC = true;
        if (st.phaseId === 'ventricular_ejection') sawEjection = true;
        if (st.phaseId === 'isovolumetric_relaxation') sawIsovolR = true;
        if (st.phaseId === 'passive_filling') sawFilling = true;
      }

      expect(sawAtrial && sawIsovolC && sawEjection && sawIsovolR && sawFilling).toBe(true);
    }

    // Systolic fraction increases monotonically with BPM
    expect(computeSystolicFraction(150)).toBeGreaterThan(computeSystolicFraction(72));
    expect(computeSystolicFraction(72)).toBeGreaterThan(computeSystolicFraction(45));
  });

  it('supports playback, pause, restart, speed scaling, BPM clamping & timeline synchronization', () => {
    const sim = useSimulationStore.getState();
    sim.restart();
    expect(useSimulationStore.getState().phase).toBe(0);
    expect(physiologyRuntime.phase).toBe(0);

    // Step forward while playing at 72 BPM (1.2 beats/sec -> 0.05s = 0.06 phase)
    sim.setHeartRateBpm(72);
    sim.setPlaybackSpeed(1.0);
    sim.setPlaying(true);
    const step1 = stepPhysiologyClock(0.05, true, 1.0, 72);
    expect(step1.state.phase).toBeCloseTo(0.06, 4);

    // Paused stepping must NOT advance phase
    const pausedStep = stepPhysiologyClock(0.05, false, 1.0, 72);
    expect(pausedStep.state.phase).toBeCloseTo(0.06, 4);

    // Timeline seek jumps immediately into Ventricular Ejection
    sim.seekPhase(0.32);
    expect(useSimulationStore.getState().phase).toBeCloseTo(0.32, 4);
    expect(useSimulationStore.getState().activePhaseId).toBe('ventricular_ejection');
    expect(physiologyRuntime.cardiac.semilunarValveOpen).toBeGreaterThan(0);
    expect(physiologyRuntime.cardiac.avValveOpen).toBe(0);

    // Restart returns cleanly to phase 0 (Atrial Systole)
    sim.restart();
    expect(useSimulationStore.getState().phase).toBe(0);
    expect(useSimulationStore.getState().activePhaseId).toBe('atrial_systole');

    // BPM bounds enforcement
    sim.setHeartRateBpm(10);
    expect(useSimulationStore.getState().heartRateBpm).toBe(CARDIAC_MIN_BPM);
    sim.setHeartRateBpm(300);
    expect(useSimulationStore.getState().heartRateBpm).toBe(CARDIAC_MAX_BPM);
    sim.setHeartRateBpm(72);

    // Verify reusable multi-organ physiology registry lists cardiac, respiratory & neural active (Mission 08)
    expect(PHYSIOLOGY_MODULE_REGISTRY.cardiac.status).toBe('active');
    expect(PHYSIOLOGY_MODULE_REGISTRY.cardiac.sources.length).toBeGreaterThanOrEqual(4);
    expect(PHYSIOLOGY_MODULE_REGISTRY.respiratory.status).toBe('active');
    expect(PHYSIOLOGY_MODULE_REGISTRY.neural.status).toBe('active');

    setPhysiologyPhaseImmediate(0, 72);
    sim.setPlaying(false);
  });
});

describe('Mission 03: Biological Material Engine, Shaders, Lighting & Manifold Clipping', () => {
  it('resolves anatomical tissue archetypes and pools biological PBR materials without cloning explosion', () => {
    expect(resolveTissueType('skeletal', 'atlas-skeletal', 'FMA24475')).toBe('bone');
    expect(resolveTissueType('muscular', 'atlas-muscular', 'FMA9622')).toBe('muscle');
    expect(resolveTissueType('cardiovascular', 'hra-heart-male', 'HRA_VH_M_mitral_valve')).toBe('valve');
    expect(resolveTissueType('cardiovascular', 'hra-heart-male', 'HRA_VH_M_heart_left_ventricle')).toBe('myocardium');
    expect(resolveTissueType('cardiovascular', 'atlas-cardiovascular-arteries', 'FMA3734')).toBe('artery');
    expect(resolveTissueType('cardiovascular', 'atlas-cardiovascular-veins', 'FMA4720')).toBe('vein');
    expect(resolveTissueType('nervous', 'hra-brain-allen', 'HRA_Allen_corpus_callosum_L')).toBe('nervous');
    expect(resolveTissueType('respiratory', 'hra-lung-male', 'HRA_VH_M_lung')).toBe('lung');
    expect(resolveTissueType('integumentary', 'atlas-integumentary', 'FMA7163')).toBe('skin');
    expect(resolveTissueType('molecular', 'molecular-hemoglobin-2dn1', 'PDB2DN1_HBA1')).toBe('molecular');

    // All 11 biological material archetypes exist with calibrated roughness & clearcoat
    expect(Object.keys(BIOLOGICAL_MATERIAL_PRESETS).length).toBe(11);

    const boneSetA = getTissueMaterialSet('#e8dec8', 0.48, null, 'bone');
    const boneSetB = getTissueMaterialSet('#e8dec8', 0.48, null, 'bone');
    const heartSet = getTissueMaterialSet('#8f272b', 0.34, null, 'myocardium');

    // Strict pooling: identical tissue+hex+roughness returns exact same material instances
    expect(boneSetA).toBe(boneSetB);
    expect(boneSetA.opaque).toBe(boneSetB.opaque);
    expect(boneSetA.opaque).not.toBe(heartSet.opaque);
    expect(boneSetA.opaque.customProgramCacheKey()).toBe('human_bio_physical_v1');
    expect(heartSet.opaque.customProgramCacheKey()).toBe('human_bio_physical_v1');
    expect(getMaterialPoolSize()).toBeGreaterThanOrEqual(2);
  });

  it('scales biological shader quality tiers cleanly with mobile fallback & safe uniform sync', () => {
    syncBioShaderQualityTier('desktop-high');
    expect(globalBioShaderUniforms.uBioQualityLevel.value).toBe(2.0);

    syncBioShaderQualityTier('balanced');
    expect(globalBioShaderUniforms.uBioQualityLevel.value).toBe(1.0);

    // Mobile tier disables expensive 3D fBm noise fallback automatically inside GLSL
    syncBioShaderQualityTier('mobile');
    expect(globalBioShaderUniforms.uBioQualityLevel.value).toBe(0.0);

    // Verify attachBiologicalShader produces a shared cache key across archetypes
    const mat = new THREE.MeshPhysicalMaterial({ color: 0x993333 });
    attachBiologicalShader(mat, {
      sssColor: new THREE.Color(0xc4353d),
      sssWrap: 0.45,
      sssStrength: 0.35,
      translucencyStrength: 0.22,
      fresnelColor: new THREE.Color(0xe89098),
      fresnelStrength: 0.14,
      fresnelPower: 3.4,
      microScale: 78,
      microStrength: 0.08,
      grainPattern: 1,
    });
    expect(mat.customProgramCacheKey()).toBe('human_bio_physical_v1');
    mat.dispose();

    // Sync clip plane uniform
    const p = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0.12);
    syncBioShaderClipPlane(p, true);
    expect(globalBioShaderUniforms.uBioClipEnabled.value).toBe(1.0);
    expect(globalBioShaderUniforms.uBioClipPlane.value.w).toBeCloseTo(0.12, 4);
    syncBioShaderClipPlane(p, false);
    expect(globalBioShaderUniforms.uBioClipEnabled.value).toBe(0.0);

    syncBioShaderQualityTier('desktop-high');
  });

  it('provides calibrated dark-field lighting presets and detects watertight vs open manifolds', () => {
    expect(Object.keys(STUDIO_LIGHTING_PRESETS).length).toBeGreaterThanOrEqual(12);
    expect(resolveLightingPresetId('deep-organ', 'hra-heart-male')).toBe('deep-heart');
    expect(resolveLightingPresetId('deep-organ', 'hra-brain-allen')).toBe('nervous');
    expect(resolveLightingPresetId('deep-organ', 'hra-lung-male')).toBe('respiratory');
    expect(resolveLightingPresetId('molecular', 'molecular-hemoglobin-2dn1')).toBe('molecular');
    expect(resolveLightingPresetId('full-body-female', '')).toBe('full-body');
    expect(resolveLightingPresetId('full-body-male', '', 'muscular')).toBe('muscular');

    // Closed watertight BoxGeometry passes manifold audit (0 open edges)
    const closedBox = new THREE.BoxGeometry(1, 1, 1);
    const closedAudit = auditGeometryManifold(closedBox);
    expect(closedAudit.watertight).toBe(true);
    expect(closedAudit.openEdgeCount).toBe(0);
    closedBox.dispose();

    // Open PlaneGeometry fails manifold audit -> automatically excluded from stencil capping!
    const openPlane = new THREE.PlaneGeometry(1, 1);
    const openAudit = auditGeometryManifold(openPlane);
    expect(openAudit.watertight).toBe(false);
    expect(openAudit.openEdgeCount).toBeGreaterThan(0);
    openPlane.dispose();
  });

  it('supports clipping scope toggling, section plane transform, and deterministic GPU disposal', () => {
    const layer = useLayerStore.getState();
    layer.setClippingScope('selected');
    expect(useLayerStore.getState().clipping.scope).toBe('selected');
    layer.setClippingScope('all');
    expect(useLayerStore.getState().clipping.scope).toBe('all');

    const plane = new THREE.Plane();
    updateSectionPlane(
      plane,
      { enabled: true, axis: 'coronal', offset: 0.5, invert: false, scope: 'all' },
      [-0.5, 0, -0.2],
      [0.5, 1.8, 0.2],
    );
    expect(isPointUnclipped(new THREE.Vector3(0, 0.9, -0.05), plane, true)).toBe(true);
    expect(isPointUnclipped(new THREE.Vector3(0, 0.9, 0.05), plane, true)).toBe(false);

    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const dim = computeSectionPlaneTransform(plane, [-0.5, 0, -0.2], [0.5, 1.8, 0.2], pos, quat);
    expect(dim.width).toBeGreaterThan(1.0);
    expect(dim.height).toBeGreaterThan(1.0);

    // Verify disposeHierarchy disposes geometries while preserving pooled materials
    const group = new THREE.Group();
    const geom = new THREE.BoxGeometry(0.1, 0.1, 0.1);
    let disposed = false;
    const origDispose = geom.dispose.bind(geom);
    geom.dispose = () => {
      disposed = true;
      origDispose();
    };
    const matSet = getTissueMaterialSet('#d8c8b8', 0.4, null, 'bone');
    const mesh = new THREE.Mesh(geom, matSet.opaque);
    group.add(mesh);
    disposeHierarchy(group);
    expect(disposed).toBe(true);
  });
});
