import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { BIOLOGICAL_SCALE_BY_ID } from '../../src/engine/microscopic/biologicalScaleRegistry';
import { MICRO_SCENE_ENVELOPES } from '../../src/engine/microscopic/microGeometry';
import { evaluateCirculationCycle } from '../../src/engine/physiology/circulationModel';
import { evaluateDigestiveCycle } from '../../src/engine/physiology/digestiveModel';
import {
  evaluateEndocrineCycle,
  solveEndocrineOde,
} from '../../src/engine/physiology/endocrineModel';
import { evaluateMuscularCycle } from '../../src/engine/physiology/muscularModel';
import {
  evaluateNeuralCycle,
  solveHodgkinHuxley,
} from '../../src/engine/physiology/neuralModel';
import { integrateOdeRK4 } from '../../src/engine/physiology/odeSolver';
import {
  physiologyRuntime,
  setModulePhaseImmediate,
  stepModulePhysiologyClock,
} from '../../src/engine/physiology/PhysiologyClock';
import {
  getHumanLiveModules,
  HUMAN_LIVE_MODULE_ORDER,
  PHYSIOLOGY_MODULE_REGISTRY,
} from '../../src/engine/physiology/registry';
import { evaluateRenalCycle } from '../../src/engine/physiology/renalModel';
import { evaluateReproductiveCycle } from '../../src/engine/physiology/reproductiveModel';
import {
  evaluateRespiratoryCycle,
  RESPIRATORY_MAX_BRPM,
  RESPIRATORY_MIN_BRPM,
  solveRespiratoryCycleOde,
} from '../../src/engine/physiology/respiratoryModel';
import { resolveActivePhysiologyModule } from '../../src/engine/physiology/studioLauncher';
import { useSimulationStore } from '../../src/store/useSimulationStore';

describe('Mission 08 — HUMAN Live: Physiology Engine, Verified ODE Solvers & 9 Living Systems', () => {
  it('verifies RK4 ODE convergence on analytical exponential decay & quantitative physiological models', () => {
    // 1. Analytical convergence check: dy/dt = -y, y(0) = 1 => y(1) = e^-1
    const coarse = integrateOdeRK4([1], 0, 1, 10, (_t, y, dy) => {
      dy[0] = -y[0]!;
    });
    const fine = integrateOdeRK4([1], 0, 1, 40, (_t, y, dy) => {
      dy[0] = -y[0]!;
    });
    const exact = Math.exp(-1);
    const errCoarse = Math.abs(coarse.values[10]! - exact);
    const errFine = Math.abs(fine.values[40]! - exact);
    expect(coarse.converged).toBe(true);
    expect(fine.converged).toBe(true);
    expect(errFine).toBeLessThan(errCoarse / 100); // RK4 4th-order scaling (~256x improvement for 4x step refinement)

    // 2. Hodgkin-Huxley (1952) RK4 convergence & all-or-none spike threshold invariant
    const hhSub = solveHodgkinHuxley(2); // Subthreshold (< 6 uA/cm^2)
    const hhSupra = solveHodgkinHuxley(18, 880);
    const hhFine = solveHodgkinHuxley(18, 1760);
    expect(hhSub.traj.converged).toBe(true);
    expect(hhSub.firedActionPotential).toBe(false);
    expect(hhSupra.traj.converged).toBe(true);
    expect(hhSupra.firedActionPotential).toBe(true);
    expect(hhSupra.peakMv).toBeGreaterThan(25);
    expect(hhSupra.minMv).toBeLessThan(-70); // Hyperpolarization undershoot
    expect(Math.abs(hhSupra.peakMv - hhFine.peakMv)).toBeLessThan(0.25);

    // 3. Bergman Minimal Model (Endocrine) RK4 convergence & physiological response
    const endoBase = solveEndocrineOde(1.0, 1.0, 480);
    const endoFine = solveEndocrineOde(1.0, 1.0, 960);
    expect(endoBase.traj.converged).toBe(true);
    expect(endoFine.traj.converged).toBe(true);
    const gPeakBase = evaluateEndocrineCycle(0.24, 1.0, 1.0).glucoseMgDl;
    const gFast = evaluateEndocrineCycle(0.02, 1.0, 1.0).glucoseMgDl;
    const gRecov = evaluateEndocrineCycle(0.98, 1.0, 1.0).glucoseMgDl;
    expect(gPeakBase).toBeGreaterThan(gFast + 25);
    expect(gRecov).toBeLessThan(gPeakBase);
    expect(Math.abs(endoBase.traj.values[480 * 3]! - endoFine.traj.values[960 * 3]!)).toBeLessThan(0.15);
  });

  it('validates Ben-Tal respiratory ventilation mechanics & inspiration/expiration phase asymmetry', () => {
    const sol = solveRespiratoryCycleOde(14, 1.0);
    expect(sol.traj.converged).toBe(true);

    const seen = new Set<string>();
    let sawPositiveFlow = false;
    let sawNegativeFlow = false;
    let maxExpansion = 0;

    for (let i = 0; i < 200; i++) {
      const st = evaluateRespiratoryCycle(i / 200, 14, 1.0);
      seen.add(st.phaseId);
      if (st.airflowSigned > 0.2) sawPositiveFlow = true;
      if (st.airflowSigned < -0.2) sawNegativeFlow = true;
      if (st.lungExpansion > maxExpansion) maxExpansion = st.lungExpansion;
      expect(st.lungExpansion).toBeGreaterThanOrEqual(0);
      expect(st.lungExpansion).toBeLessThanOrEqual(1);
      // Alveolar pressure perturbation opposes airflow direction (sub-atmospheric during inhalation)
      expect(st.alveolarPressureSigned).toBeCloseTo(-st.airflowSigned, 5);
    }

    expect(seen.size).toBe(4);
    expect(sawPositiveFlow && sawNegativeFlow).toBe(true);
    expect(maxExpansion).toBeGreaterThan(0.95);

    // Rate clamping check
    const sim = useSimulationStore.getState();
    sim.setRespiratoryRateBrpm(2);
    expect(useSimulationStore.getState().respiratoryRateBrpm).toBe(RESPIRATORY_MIN_BRPM);
    sim.setRespiratoryRateBrpm(80);
    expect(useSimulationStore.getState().respiratoryRateBrpm).toBe(RESPIRATORY_MAX_BRPM);
    sim.setRespiratoryRateBrpm(14);
  });

  it('validates neural, muscular, circulation, digestive, renal, reproductive & endocrine phase transitions', () => {
    const neuralPhases = new Set<string>();
    const muscularPhases = new Set<string>();
    const circPhases = new Set<string>();
    const digPhases = new Set<string>();
    const renalPhases = new Set<string>();
    const reproPhases = new Set<string>();
    const endoPhases = new Set<string>();

    for (let i = 0; i < 200; i++) {
      const p = i / 200;
      const n = evaluateNeuralCycle(p, 18);
      neuralPhases.add(n.phaseId);

      const m = evaluateMuscularCycle(p, 0.85);
      muscularPhases.add(m.phaseId);
      expect(m.elbowAngleDeg).toBeGreaterThanOrEqual(8);
      expect(m.elbowAngleDeg).toBeLessThanOrEqual(118);

      const c = evaluateCirculationCycle(p, 72);
      circPhases.add(c.phaseId);

      const d = evaluateDigestiveCycle(p);
      digPhases.add(d.phaseId);

      const r = evaluateRenalCycle(p);
      renalPhases.add(r.phaseId);

      const rep = evaluateReproductiveCycle(p);
      reproPhases.add(rep.phaseId);
      expect(rep.cycleDay).toBeGreaterThanOrEqual(1);
      expect(rep.cycleDay).toBeLessThanOrEqual(28);

      const e = evaluateEndocrineCycle(p, 1.0, 1.0);
      endoPhases.add(e.phaseId);
      expect(Number.isFinite(e.glucoseMgDl)).toBe(true);
      expect(Number.isFinite(e.insulinUuMl)).toBe(true);
    }

    expect(neuralPhases.size).toBe(6);
    expect(muscularPhases.size).toBe(5);
    expect(circPhases.size).toBe(5);
    expect(digPhases.size).toBe(5);
    expect(renalPhases.size).toBe(5);
    expect(reproPhases.size).toBe(4);
    expect(endoPhases.size).toBe(5);

    // Verify LH surge peaks near representative ovulation Day ~14
    const day14 = evaluateReproductiveCycle((14 - 1) / 27);
    const day3 = evaluateReproductiveCycle((3 - 1) / 27);
    expect(day14.lhNorm).toBeGreaterThan(0.8);
    expect(day14.lhNorm).toBeGreaterThan(day3.lhNorm * 4);
  });

  it('maintains strict per-module clock isolation, pauseAllModules, and zero inactive drift', () => {
    const sim = useSimulationStore.getState();
    const params = sim.getStepParams();

    setModulePhaseImmediate('respiratory', 0.1, params);
    setModulePhaseImmediate('neural', 0.25, params);
    setModulePhaseImmediate('endocrine', 0.5, params);

    // Advance ONLY respiratory while neural & endocrine remain untouched
    stepModulePhysiologyClock('respiratory', 0.05, true, 1.0, params);
    expect(physiologyRuntime.phases.respiratory).toBeGreaterThan(0.1);
    expect(physiologyRuntime.phases.neural).toBeCloseTo(0.25, 6);
    expect(physiologyRuntime.phases.endocrine).toBeCloseTo(0.5, 6);

    // Paused stepping never advances phase
    const pausedPhase = physiologyRuntime.phases.respiratory;
    stepModulePhysiologyClock('respiratory', 0.05, false, 1.0, params);
    expect(physiologyRuntime.phases.respiratory).toBeCloseTo(pausedPhase, 6);

    // pauseAllModules halts every module cleanly (reduced-motion & studio switch guarantee)
    sim.setModulePlaying('respiratory', true);
    sim.setModulePlaying('neural', true);
    sim.pauseAllModules();
    for (const id of HUMAN_LIVE_MODULE_ORDER) {
      expect(useSimulationStore.getState().moduleStates[id].playing).toBe(false);
    }
  });

  it('enforces complete source manifests, male/female provenance, pregnancy isolation & zero raw hex in new UI', () => {
    const modules = getHumanLiveModules();
    expect(modules.length).toBe(9);

    for (const mod of modules) {
      expect(mod.status).toBe('active');
      expect(mod.sources.length).toBeGreaterThanOrEqual(2);
      expect(mod.assumptions.length).toBeGreaterThanOrEqual(2);
      expect(mod.limitations.length).toBeGreaterThanOrEqual(2);
      expect(mod.modelIdentifier.length).toBeGreaterThan(4);
      expect(mod.representationBadge.length).toBeGreaterThan(3);
    }

    // Male/Female provenance: Muscular elbow does NOT fabricate female upper-limb musculature
    expect(PHYSIOLOGY_MODULE_REGISTRY.muscular.supportsSexContexts).toEqual(['male']);

    // Pregnancy isolation: Reproductive cycle strictly targets non-pregnant female pelvic anatomy, never placenta
    expect(PHYSIOLOGY_MODULE_REGISTRY.reproductive.supportedBundleIds).not.toContain(
      'hra-placenta-female',
    );
    expect(
      resolveActivePhysiologyModule('deep-organ', 'hra-placenta-female', 'bloodstream', true, 'reproductive'),
    ).toBeNull();

    // New microscopic living studios registered in scale registry & envelopes
    for (const scene of ['alveolus', 'neuron-synapse', 'sarcomere', 'villus', 'nephron'] as const) {
      expect(MICRO_SCENE_ENVELOPES[scene]).toBeDefined();
      expect(MICRO_SCENE_ENVELOPES[scene].unitMeters).toBeGreaterThan(0);
    }
    expect(BIOLOGICAL_SCALE_BY_ID.get('MICRO_ALVEOLUS')?.representationType).toBe(
      'educational-illustration',
    );
    expect(BIOLOGICAL_SCALE_BY_ID.get('MICRO_NEURON')?.representationType).toBe(
      'educational-illustration',
    );
    expect(BIOLOGICAL_SCALE_BY_ID.get('MICRO_SARCOMERE')?.representationType).toBe(
      'educational-illustration',
    );
    expect(BIOLOGICAL_SCALE_BY_ID.get('MICRO_VILLUS')?.representationType).toBe(
      'educational-illustration',
    );
    expect(BIOLOGICAL_SCALE_BY_ID.get('MICRO_NEPHRON')?.representationType).toBe(
      'educational-illustration',
    );

    // Zero raw #hex literals in Mission 08 Nocturne Observatory UI components
    for (const rel of [
      'src/components/ui/HumanLiveSystemBar.tsx',
      'src/components/ui/PhysiologyStudioPanel.tsx',
    ]) {
      const src = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
      expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    }
  });
});
