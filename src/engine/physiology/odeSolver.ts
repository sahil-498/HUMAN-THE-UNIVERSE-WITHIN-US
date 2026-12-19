/**
 * Deterministic 4th-Order Runge-Kutta (RK4) Ordinary Differential Equation Solver
 * for quantitative physiological teaching models (Hodgkin-Huxley 1952, Bergman-inspired meal model).
 *
 * Design principles:
 * - Zero external dependencies, deterministic fixed-step integration.
 * - Explicit NaN/Infinity guardrails so numerical blowups never corrupt WebGL state.
 * - Pre-computation friendly: trajectories can be solved once per parameter change
 *   and sampled at O(1) cost during 60–120 FPS render loops with zero GC allocations.
 */

export type OdeDerivativeFn = (t: number, y: readonly number[], dydtOut: number[]) => void;

/**
 * Advances state vector `y` in-place from `t` to `t + dt` using classical 4th-order Runge-Kutta.
 * Reuses caller-provided scratch buffers to avoid allocations in tight integration loops.
 */
export function rk4StepInPlace(
  t: number,
  dt: number,
  y: number[],
  deriv: OdeDerivativeFn,
  k1: number[],
  k2: number[],
  k3: number[],
  k4: number[],
  yTmp: number[],
): boolean {
  const n = y.length;
  const halfDt = dt * 0.5;

  deriv(t, y, k1);
  for (let i = 0; i < n; i++) {
    yTmp[i] = y[i]! + halfDt * k1[i]!;
  }

  deriv(t + halfDt, yTmp, k2);
  for (let i = 0; i < n; i++) {
    yTmp[i] = y[i]! + halfDt * k2[i]!;
  }

  deriv(t + halfDt, yTmp, k3);
  for (let i = 0; i < n; i++) {
    yTmp[i] = y[i]! + dt * k3[i]!;
  }

  deriv(t + dt, yTmp, k4);
  for (let i = 0; i < n; i++) {
    const next = y[i]! + (dt / 6) * (k1[i]! + 2 * k2[i]! + 2 * k3[i]! + k4[i]!);
    if (!Number.isFinite(next)) return false;
    y[i] = next;
  }

  return true;
}

export interface OdeTrajectoryResult {
  times: Float64Array;
  /** Row-major flattened matrix of size `(steps + 1) * dim`. */
  values: Float64Array;
  dim: number;
  steps: number;
  converged: boolean;
}

/**
 * Integrates an ODE system over `[t0, tEnd]` using `steps` fixed RK4 sub-steps.
 */
export function integrateOdeRK4(
  y0: readonly number[],
  t0: number,
  tEnd: number,
  steps: number,
  deriv: OdeDerivativeFn,
): OdeTrajectoryResult {
  const dim = y0.length;
  const safeSteps = Math.max(1, Math.floor(steps));
  const dt = (tEnd - t0) / safeSteps;

  const times = new Float64Array(safeSteps + 1);
  const values = new Float64Array((safeSteps + 1) * dim);

  const y = Array.from(y0);
  const k1 = new Array<number>(dim).fill(0);
  const k2 = new Array<number>(dim).fill(0);
  const k3 = new Array<number>(dim).fill(0);
  const k4 = new Array<number>(dim).fill(0);
  const yTmp = new Array<number>(dim).fill(0);

  times[0] = t0;
  for (let j = 0; j < dim; j++) {
    values[j] = y[j]!;
  }

  let converged = true;
  let t = t0;

  for (let s = 1; s <= safeSteps; s++) {
    const ok = rk4StepInPlace(t, dt, y, deriv, k1, k2, k3, k4, yTmp);
    t = t0 + s * dt;
    times[s] = t;
    if (!ok) {
      converged = false;
      for (let j = 0; j < dim; j++) {
        values[s * dim + j] = values[(s - 1) * dim + j]!;
      }
      break;
    }
    for (let j = 0; j < dim; j++) {
      values[s * dim + j] = y[j]!;
    }
  }

  return { times, values, dim, steps: safeSteps, converged };
}

/**
 * Linearly interpolates a pre-computed RK4 trajectory at normalized progress `u in [0, 1]`.
 */
export function sampleOdeTrajectory(
  traj: OdeTrajectoryResult,
  normalizedProgress: number,
  out: number[],
): void {
  const u = normalizedProgress < 0 ? 0 : normalizedProgress > 1 ? 1 : normalizedProgress;
  const exactIdx = u * traj.steps;
  const i0 = Math.min(traj.steps - 1, Math.floor(exactIdx));
  const i1 = Math.min(traj.steps, i0 + 1);
  const frac = exactIdx - i0;
  const dim = traj.dim;
  const base0 = i0 * dim;
  const base1 = i1 * dim;

  for (let j = 0; j < dim; j++) {
    const v0 = traj.values[base0 + j] ?? 0;
    const v1 = traj.values[base1 + j] ?? v0;
    out[j] = v0 + (v1 - v0) * frac;
  }
}
