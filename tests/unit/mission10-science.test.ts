import { describe, expect, it } from 'vitest';
import { evaluateCardiacCycle } from '../../src/engine/physiology/cardiacModel';
import { evaluateCirculationCycle } from '../../src/engine/physiology/circulationModel';
import { evaluateDigestiveCycle } from '../../src/engine/physiology/digestiveModel';
import { evaluateEndocrineCycle, solveEndocrineOde } from '../../src/engine/physiology/endocrineModel';
import { evaluateMuscularCycle } from '../../src/engine/physiology/muscularModel';
import { evaluateNeuralCycle, solveHodgkinHuxley } from '../../src/engine/physiology/neuralModel';
import { evaluateRenalCycle } from '../../src/engine/physiology/renalModel';
import { evaluateReproductiveCycle } from '../../src/engine/physiology/reproductiveModel';
import { evaluateRespiratoryCycle, solveRespiratoryCycleOde } from '../../src/engine/physiology/respiratoryModel';
import { PHYSIOLOGY_MODULE_REGISTRY as registry } from '../../src/engine/physiology/registry';

describe('Mission 10 scientific regressions', () => {
  it('keeps custom models distinct from published implementations', () => {
    expect(JSON.stringify(registry.endocrine)).not.toContain('BIOMD0000000341');
    for (const model of [registry.endocrine, registry.respiratory]) {
      expect(model.reviewStatus).toBe('literature-grounded-educational');
    }
    expect(evaluateEndocrineCycle(17 / 240).phaseId).toBe('postprandial_rise');
  });
  it('keys cached trajectories on exact parameters, independent of prior evaluations', () => {
    solveEndocrineOde(1, 1);
    solveRespiratoryCycleOde(14, 1);
    solveHodgkinHuxley(18);
    expect(solveEndocrineOde(1.005, 1).bolusScale).toBe(1.005);
    expect(solveRespiratoryCycleOde(14, 1.005).depthScale).toBe(1.005);
    expect(solveHodgkinHuxley(18.025).stimulusUa).toBe(18.025);
  });
  it('uses the solved spike and avoids false spikes or propagation at rest', () => {
    expect(evaluateNeuralCycle(0.15, 0).phaseId).toBe('resting_potential');
    expect(evaluateNeuralCycle(0.15, 2).phaseId).toBe('subthreshold');
    for (const stimulus of [0, 2]) {
      expect(evaluateNeuralCycle(0.8, stimulus).axonWavePosition).toBe(0);
      expect(evaluateNeuralCycle(0.8, stimulus).synapticRelease).toBe(0);
    }
    for (const stimulus of [10, 18, 35]) {
      const solution = solveHodgkinHuxley(stimulus);
      const peak = evaluateNeuralCycle(solution.peakPhase, stimulus);
      expect(peak.phaseId).toBe('action_potential_peak');
      expect(peak.membranePotentialMv).toBeCloseTo(solution.peakMv, 6);
    }
  });
  it('keeps all nine systems finite at control limits, across wrap and reverse scrub', () => {
    for (const rate of [8, 28]) for (const scale of [0.5, 1.6]) {
      expect(solveRespiratoryCycleOde(rate, scale).traj.converged).toBe(true);
      for (let i = -1; i <= 201; i++) {
        const p = i / 200;
        const bpm = rate === 8 ? 45 : 150;
        const states = [
          evaluateCardiacCycle(p, bpm), evaluateCirculationCycle(p, bpm),
          evaluateRespiratoryCycle(p, rate, scale), evaluateNeuralCycle(p, rate === 8 ? 0 : 35),
          evaluateMuscularCycle(p, scale === 0.5 ? 0.3 : 1), evaluateDigestiveCycle(p),
          evaluateRenalCycle(p), evaluateReproductiveCycle(p),
          evaluateEndocrineCycle(p, rate === 8 ? 0.4 : 1.6, scale === 0.5 ? 0.4 : 1.6),
        ];
        for (const state of states) {
          if (Object.values(state).some(v => typeof v === 'number' && !Number.isFinite(v))) {
            throw new Error('Non-finite value in ' + state.phaseId);
          }
        }
      }
    }
  });
});
