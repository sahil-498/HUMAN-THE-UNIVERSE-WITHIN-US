import type { Transition } from 'motion/react';

/**
 * Canonical HUMAN Motion Language
 * Aligned to physical mass, optical precision, and WCAG 2.3.3 vestibular safety.
 * Zero cartoon bounce; exits are faster than entrances.
 */
export const MOTION_EASE = {
  tactile: [0.2, 0, 0, 1] as const,
  instrument: [0.22, 1, 0.36, 1] as const,
  editorial: [0.16, 1, 0.3, 1] as const,
};

export const MOTION_TRANSITION: Record<string, Transition> = {
  instant: { duration: 0.13, ease: MOTION_EASE.tactile },
  fast: { duration: 0.19, ease: MOTION_EASE.tactile },
  panel: { duration: 0.3, ease: MOTION_EASE.instrument },
  panelExit: { duration: 0.16, ease: MOTION_EASE.tactile },
  editorial: { duration: 0.56, ease: MOTION_EASE.editorial },
  sheet: { type: 'spring', stiffness: 390, damping: 38, mass: 1 },
};
