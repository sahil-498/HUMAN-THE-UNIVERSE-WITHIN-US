import type { CinematicChapter } from './types';

/**
 * Verified full-body core bundle defaults used by Chapter 01.
 */
const CORE_ATLAS_VISIBLE: Record<string, boolean> = {
  'atlas-skeletal': true,
  'atlas-muscular': false,
  'atlas-nervous': true,
  'atlas-cardiovascular-heart': true,
  'atlas-cardiovascular-arteries': false,
  'atlas-cardiovascular-veins': false,
  'atlas-respiratory': true,
  'atlas-digestive': true,
  'atlas-urinary': true,
  'atlas-endocrine': true,
  'atlas-lymphatic-immune': true,
  'atlas-reproductive-male': false,
  'atlas-sensory': true,
  'atlas-integumentary': false,
};

/**
 * Authoritative 8-Chapter Multiscale Cinematic Storyboard for HUMAN — The Universe Within.
 *
 * Spans ten orders of biological magnitude (10^0 m -> 10^-10 m) using scene-local floating-origin
 * coordinate frames while honestly distinguishing spatially registered atlases from independent
 * semantic scale transitions:
 * - Ch 01–02 (`full-body-male`, 1 unit = 1 m): BodyParts3D v4.0 (CC-BY-4.0)
 * - Ch 03 (`hra-brain-male`, 1 unit = 1 m): HuBMAP HRA v1.4 / Allen Human Brain (CC-BY-4.0)
 * - Ch 04 (`hra-heart-male`, 1 unit = 1 m): HuBMAP HRA v1.3 Living Heart + branch to HPA Cardiac Tissue IHC
 * - Ch 05 (`micro: bloodstream -> erythrocyte`, 1 unit = 1 µm): Educational microvascular & Evans-Fung RBC studio
 * - Ch 06 (`molecular: 2dn1`, 1 unit = 1 nm): Experimental 1.25 Å Human Oxyhemoglobin (RCSB PDB 2DN1, CC0-1.0)
 * - Ch 07 (`micro: nucleated-cell`, 1 unit = 1 µm): Educational Nucleated Cell composite + branch to Mitochondrion & ATP Synthase 8H9E
 * - Ch 08 (`molecular: 1bna`, 1 unit = 1 nm): Experimental 1.90 Å Synthetic B-DNA Dodecamer (RCSB PDB 1BNA, CC0-1.0)
 */
export const CINEMATIC_CHAPTERS: readonly CinematicChapter[] = [
  {
    id: 'architecture-of-life',
    index: 0,
    numberLabel: '01',
    title: 'The Architecture of Life',
    subtitle: 'Full-Body Human Organism',
    description:
      'Every human body is an integrated multi-scale universe: 206 adult bones, 11 cooperating organ systems, and trillions of specialized cells sharing one continuous structural scaffold.',
    startProgress: 0.0,
    endProgress: 0.13,
    scaleLabel: '1.75 m · Macro Organism',
    scaleExponentMeters: 0,
    mode: 'full-body-male',
    optionalBranches: [
      {
        label: 'Respiratory Studio (Living Lungs)',
        description: 'Explore single-compartment ventilation mechanics, diaphragmatic descent, bronchial airflow & Alveolus gas exchange',
        targetMode: 'deep-organ',
        targetPhysiologyModule: 'respiratory',
      },
      {
        label: 'Renal Studio (Kidneys & Nephron)',
        description: 'Explore bilateral renal filtration, urinary drainage & illustrative Nephron studio',
        targetMode: 'deep-organ',
        targetPhysiologyModule: 'renal',
      },
    ],
    requiredBundleIds: [
      'atlas-skeletal',
      'atlas-nervous',
      'atlas-cardiovascular-heart',
      'atlas-respiratory',
      'atlas-digestive',
      'atlas-urinary',
      'atlas-endocrine',
      'atlas-lymphatic-immune',
      'atlas-sensory',
    ],
    preloadBundleIds: ['atlas-muscular', 'atlas-cardiovascular-arteries', 'atlas-cardiovascular-veins'],
    lightingPreset: 'full-body',
    atmosphereId: 'obsidian-museum',
    accentCssVar: 'var(--accent-bio)',
    desktopKeyframes: [
      { t: 0.0, position: [1.48, 1.02, 2.93], target: [0.0, 0.87, 0.0], fov: 34 },
      { t: 0.35, position: [1.05, 1.04, 2.65], target: [0.0, 0.95, 0.0], fov: 34 },
      { t: 0.72, position: [0.46, 1.24, 1.98], target: [0.0, 1.16, 0.01], fov: 33 },
      { t: 1.0, position: [-0.32, 1.28, 1.72], target: [0.0, 1.18, 0.01], fov: 33 },
    ],
    mobileKeyframes: [
      { t: 0.0, position: [1.7, 1.02, 3.94], target: [0.0, 0.88, 0.0], fov: 36 },
      { t: 0.45, position: [0.48, 1.08, 3.25], target: [0.0, 0.96, 0.0], fov: 36 },
      { t: 1.0, position: [-0.28, 1.24, 2.28], target: [0.0, 1.14, 0.0], fov: 35 },
    ],
    reducedMotionPose: {
      desktop: { t: 0.4, position: [1.48, 1.02, 2.93], target: [0.0, 0.88, 0.0], fov: 34 },
      mobile: { t: 0.4, position: [1.7, 1.02, 3.94], target: [0.0, 0.88, 0.0], fov: 36 },
    },
    minClearanceRadius: 0.48,
    interactionEnabled: true,
    featuredStructureId: 'FMA13884',
    featuredStructureLabel: 'Heart — Ventricular Wall',
    subBeats: [
      {
        id: 'arch-hero',
        startT: 0.0,
        endT: 0.38,
        kicker: 'Chapter 01 · 10⁰ m',
        headline: 'The Architecture of Life',
        body: 'Begin at human scale. Beneath the surface lies a precision-balanced framework where skeletal protection, visceral metabolism, and neural control operate in continuous concert.',
        factLabel: 'Selectable structures',
        factValue: '2,975 across references',
        lightingPreset: 'full-body',
        layers: {
          bundleVisibility: { ...CORE_ATLAS_VISIBLE },
          bundleOpacity: { 'atlas-skeletal': 1.0 },
          xrayMode: false,
          clipping: { enabled: false, axis: 'coronal', offset: 0.52 },
        },
      },
      {
        id: 'arch-thorax',
        startT: 0.38,
        endT: 1.0,
        kicker: 'Chapter 01 · Integrated Systems',
        headline: 'Eleven Systems, One Body',
        body: 'Ascend toward the thoracic cage, where the ribs shield the lungs, great vessels, and heart while framing the central axis of circulation and respiration.',
        factLabel: 'Anatomical Coordinate Frame',
        factValue: '+X Patient Left · Metric',
        lightingPreset: 'skeletal',
        layers: {
          bundleVisibility: { ...CORE_ATLAS_VISIBLE },
          bundleOpacity: { 'atlas-skeletal': 1.0 },
          xrayMode: false,
          clipping: { enabled: false, axis: 'coronal', offset: 0.52 },
        },
      },
    ],
    sources: [
      { label: 'BodyParts3D v4.0', detail: 'DBCLS (CC-BY-4.0) · 1,613 FMA-mapped meshes' },
      { label: 'FMA v5.0', detail: 'Foundational Model of Anatomy ontology' },
    ],
  },

  {
    id: 'beneath-the-surface',
    index: 1,
    numberLabel: '02',
    title: 'Beneath the Surface',
    subtitle: 'Layered Anatomical Systems',
    description:
      'Peel progressively through striated skeletal musculature into the high-pressure arterial and venous networks that nourish every tissue from crown to extremity.',
    startProgress: 0.13,
    endProgress: 0.27,
    scaleLabel: '1.75 m → 35 cm · Systems',
    scaleExponentMeters: -1,
    mode: 'full-body-male',
    optionalBranches: [
      {
        label: 'Muscular Contraction (Elbow & Sarcomere)',
        description: 'Explore agonist-antagonist biceps/triceps flexion and Huxley sliding-filament sarcomeres',
        targetMode: 'full-body-male',
        targetPhysiologyModule: 'muscular',
      },
      {
        label: 'Dual-Circuit Circulation',
        description: 'Explore coupled pulmonary and systemic blood pathways linked to Bloodstream & PDB 2DN1',
        targetMode: 'full-body-male',
        targetPhysiologyModule: 'circulation',
      },
    ],
    requiredBundleIds: [
      'atlas-skeletal',
      'atlas-muscular',
      'atlas-nervous',
      'atlas-cardiovascular-heart',
      'atlas-cardiovascular-arteries',
      'atlas-cardiovascular-veins',
      'atlas-respiratory',
    ],
    preloadBundleIds: ['hra-brain-male'],
    lightingPreset: 'muscular',
    atmosphereId: 'architectural-ivory',
    accentCssVar: 'var(--sys-muscular)',
    desktopKeyframes: [
      { t: 0.0, position: [-0.32, 1.28, 1.72], target: [0.0, 1.18, 0.01], fov: 33 },
      { t: 0.36, position: [-0.52, 1.24, 1.88], target: [0.0, 1.14, 0.01], fov: 34 },
      { t: 0.68, position: [0.34, 1.32, 1.46], target: [0.01, 1.28, 0.01], fov: 33 },
      { t: 1.0, position: [0.22, 1.62, 0.78], target: [0.0, 1.61, -0.01], fov: 32 },
    ],
    mobileKeyframes: [
      { t: 0.0, position: [-0.28, 1.24, 2.28], target: [0.0, 1.14, 0.0], fov: 35 },
      { t: 0.4, position: [-0.48, 1.16, 2.58], target: [0.0, 1.04, 0.0], fov: 36 },
      { t: 0.72, position: [0.3, 1.28, 2.02], target: [0.0, 1.2, 0.01], fov: 35 },
      { t: 1.0, position: [0.18, 1.6, 1.06], target: [0.0, 1.58, -0.01], fov: 34 },
    ],
    reducedMotionPose: {
      desktop: { t: 0.55, position: [0.36, 1.3, 1.56], target: [0.0, 1.24, 0.01], fov: 33 },
      mobile: { t: 0.55, position: [0.3, 1.32, 2.02], target: [0.0, 1.24, 0.01], fov: 35 },
    },
    minClearanceRadius: 0.34,
    interactionEnabled: true,
    featuredStructureId: 'FMA24475',
    featuredStructureLabel: 'Left Femur',
    subBeats: [
      {
        id: 'surface-muscle',
        startT: 0.0,
        endT: 0.42,
        kicker: 'Chapter 02 · Muscular System',
        headline: 'Tension, Leverage & Motion',
        body: 'Over 400 individually mapped skeletal muscles wrap the osteological frame, converting chemical energy into posture, balance, and precision mechanical force.',
        factLabel: 'Mapped Muscles',
        factValue: '403 3D structures',
        lightingPreset: 'muscular',
        layers: {
          bundleVisibility: {
            ...CORE_ATLAS_VISIBLE,
            'atlas-muscular': true,
            'atlas-cardiovascular-arteries': false,
            'atlas-cardiovascular-veins': false,
            'atlas-digestive': false,
            'atlas-urinary': false,
            'atlas-endocrine': false,
            'atlas-lymphatic-immune': false,
            'atlas-respiratory': false,
          },
          bundleOpacity: {
            'atlas-skeletal': 1.0,
            'atlas-muscular': 0.94,
          },
          xrayMode: false,
        },
      },
      {
        id: 'surface-vascular',
        startT: 0.42,
        endT: 0.78,
        kicker: 'Chapter 02 · Vascular Network',
        headline: 'Rivers of Oxygen & Return',
        body: 'Peeling away the musculature reveals the branching arterial and venous trees (shaded by educational oxygenation convention) threading cleanly alongside bone and viscera.',
        factLabel: 'Vascular Branches',
        factValue: '641 arteries & veins',
        lightingPreset: 'cardiovascular',
        layers: {
          bundleVisibility: {
            ...CORE_ATLAS_VISIBLE,
            'atlas-muscular': false,
            'atlas-cardiovascular-arteries': true,
            'atlas-cardiovascular-veins': true,
            'atlas-digestive': false,
          },
          bundleOpacity: {
            'atlas-skeletal': 0.35,
            'atlas-cardiovascular-arteries': 1.0,
            'atlas-cardiovascular-veins': 1.0,
          },
          xrayMode: false,
        },
      },
      {
        id: 'surface-cranium',
        startT: 0.78,
        endT: 1.0,
        kicker: 'Chapter 02 → 03 · Cranial Ascent',
        headline: 'From Neck to Skull',
        body: 'Carotid arteries and cranial nerves converge inside the vault of the skull, preparing our scale transition into the dedicated 108-region Deep Brain Studio.',
        factLabel: 'Next Biological Scale',
        factValue: '18 cm · Deep Brain',
        lightingPreset: 'nervous',
        layers: {
          bundleVisibility: {
            ...CORE_ATLAS_VISIBLE,
            'atlas-muscular': false,
            'atlas-cardiovascular-arteries': true,
            'atlas-cardiovascular-veins': false,
            'atlas-digestive': false,
            'atlas-respiratory': false,
          },
          bundleOpacity: {
            'atlas-skeletal': 0.25,
            'atlas-nervous': 1.0,
            'atlas-cardiovascular-arteries': 0.85,
          },
          xrayMode: false,
        },
      },
    ],
    sources: [
      { label: 'BodyParts3D v4.0', detail: '403 muscles, 424 arteries, 217 veins (CC-BY-4.0)' },
    ],
  },

  {
    id: 'electrical-universe',
    index: 2,
    numberLabel: '03',
    title: 'The Electrical Universe',
    subtitle: 'Deep Brain Studio · 108 Parcellated Regions',
    description:
      'Transition into the HuBMAP / Allen Human Brain 3D reference atlas: 283 anatomical sub-meshes mapping cerebral cortex, white-matter commissures, cerebellum, and brainstem.',
    startProgress: 0.27,
    endProgress: 0.4,
    scaleLabel: '18 cm · Deep Brain Studio',
    scaleExponentMeters: -1,
    scaleTransitionNote:
      'Semantic scale transition to the separately centered HuBMAP HRA v1.4 / Allen Human Brain 3D reference specimen.',
    mode: 'deep-organ',
    deepOrganBundleId: 'hra-brain-male',
    optionalBranches: [
      {
        label: 'Neural Conduction (HH-1952 & Synapse)',
        description: 'Explore Hodgkin–Huxley action potentials, myelinated saltatory conduction & chemical synaptic cleft',
        targetMode: 'deep-organ',
        targetPhysiologyModule: 'neural',
      },
    ],
    requiredBundleIds: ['hra-brain-male'],
    preloadBundleIds: ['hra-heart-male'],
    lightingPreset: 'nervous',
    atmosphereId: 'neural-amber',
    accentCssVar: 'var(--accent-neural)',
    desktopKeyframes: [
      { t: 0.0, position: [0.06, 0.05, 0.46], target: [0.0, 0.0, 0.0], fov: 33 },
      { t: 0.36, position: [0.36, 0.08, 0.28], target: [0.0, 0.005, 0.0], fov: 32 },
      { t: 0.7, position: [-0.32, 0.08, 0.32], target: [0.0, 0.0, 0.0], fov: 32 },
      { t: 1.0, position: [-0.42, 0.04, 0.16], target: [0.0, -0.005, 0.0], fov: 33 },
    ],
    mobileKeyframes: [
      { t: 0.0, position: [0.08, 0.06, 0.62], target: [0.0, 0.0, 0.0], fov: 35 },
      { t: 0.36, position: [0.48, 0.1, 0.38], target: [0.0, 0.005, 0.0], fov: 35 },
      { t: 0.7, position: [-0.44, 0.1, 0.44], target: [0.0, 0.0, 0.0], fov: 35 },
      { t: 1.0, position: [-0.56, 0.06, 0.24], target: [0.0, -0.005, 0.0], fov: 35 },
    ],
    reducedMotionPose: {
      desktop: { t: 0.35, position: [0.28, 0.06, 0.34], target: [0.0, 0.0, 0.0], fov: 33 },
      mobile: { t: 0.35, position: [0.32, 0.06, 0.52], target: [0.0, 0.0, 0.0], fov: 35 },
    },
    minClearanceRadius: 0.24,
    interactionEnabled: true,
    featuredStructureId: 'HRA_Allen_corpus_callosum_L',
    featuredStructureLabel: 'Corpus Callosum',
    subBeats: [
      {
        id: 'brain-cortex',
        startT: 0.0,
        endT: 0.52,
        kicker: 'Chapter 03 · Allen Human Brain Atlas',
        headline: 'The Folds of the Cortex',
        body: 'Gyri and sulci pack roughly 86 billion neurons and hundreds of trillions of synaptic connections into a compact cranial volume—each cortical gyrus individually selectable here.',
        factLabel: 'Parcellated Regions',
        factValue: '283 neural meshes',
        lightingPreset: 'nervous',
        layers: {
          xrayMode: false,
          clipping: { enabled: false, axis: 'sagittal', offset: 0.5 },
        },
      },
      {
        id: 'brain-deep',
        startT: 0.52,
        endT: 1.0,
        kicker: 'Chapter 03 · Sagittal Architecture',
        headline: 'Deep Commissures & Brainstem',
        body: 'A midline sagittal section reveals the corpus callosum, thalamus, and brainstem nuclei that coordinate autonomic rhythms—including the pacemaker signals regulating the heart below.',
        factLabel: 'Neural Simulation Status',
        factValue: 'HH-1952 ODE & Synapse Studio Live',
        lightingPreset: 'nervous',
        layers: {
          xrayMode: false,
          clipping: { enabled: true, axis: 'sagittal', offset: 0.5, invert: false },
        },
      },
    ],
    sources: [
      { label: 'HuBMAP HRA v1.4', detail: 'Allen Human Brain 108-region 3D Atlas (CC-BY-4.0)' },
    ],
  },

  {
    id: 'rhythm-of-life',
    index: 3,
    numberLabel: '04',
    title: 'The Rhythm of Life',
    subtitle: 'Living Heart Studio · Wiggers Cardiac Cycle',
    description:
      'Descend into the living four-chamber heart: synchronized atrial and ventricular kinematics, mutually exclusive valve articulation, internal papillary muscles, and directional blood flow.',
    startProgress: 0.4,
    endProgress: 0.54,
    scaleLabel: '12 cm → 8 mm · Living Heart',
    scaleExponentMeters: -2,
    scaleTransitionNote:
      'Semantic scale transition to the HuBMAP HRA v1.3 Living Heart Studio (`hra-heart-male.glb`) with real-time Wiggers cycle physiology.',
    mode: 'deep-organ',
    deepOrganBundleId: 'hra-heart-male',
    optionalBranches: [
      {
        label: 'Cardiac Tissue Histology (HPA IHC)',
        description: 'Inspect real 2D human myocardium microscopy stained for Cardiac Troponin I (TNNI3)',
        targetMode: 'micro',
        targetMicroScene: 'cardiac-tissue',
        selectStructureId: 'UBERON_0001133',
      },
      {
        label: 'Pulmonary & Systemic Circulation',
        description: 'Trace oxygenated and deoxygenated blood across heart, lungs, bloodstream & hemoglobin 2DN1',
        targetMode: 'full-body-male',
        targetPhysiologyModule: 'circulation',
      },
    ],
    requiredBundleIds: ['hra-heart-male'],
    preloadBundleIds: [],
    lightingPreset: 'deep-heart',
    atmosphereId: 'cardiac-crimson',
    accentCssVar: 'var(--accent-cardio)',
    desktopKeyframes: [
      { t: 0.0, position: [0.04, 0.025, 0.34], target: [0.0, 0.0, 0.0], fov: 33 },
      { t: 0.36, position: [-0.14, 0.035, 0.29], target: [0.0, 0.0, 0.0], fov: 32 },
      { t: 0.68, position: [0.09, 0.02, 0.27], target: [0.0, 0.002, 0.0], fov: 32 },
      { t: 1.0, position: [0.02, 0.01, 0.28], target: [0.0, 0.0, 0.0], fov: 33 },
    ],
    mobileKeyframes: [
      { t: 0.0, position: [0.03, 0.02, 0.48], target: [0.0, 0.0, 0.0], fov: 35 },
      { t: 0.5, position: [-0.16, 0.03, 0.42], target: [0.0, 0.0, 0.0], fov: 35 },
      { t: 1.0, position: [0.05, 0.015, 0.42], target: [0.0, 0.0, 0.0], fov: 35 },
    ],
    reducedMotionPose: {
      desktop: { t: 0.45, position: [0.06, 0.025, 0.32], target: [0.0, 0.0, 0.0], fov: 33 },
      mobile: { t: 0.45, position: [0.04, 0.02, 0.46], target: [0.0, 0.0, 0.0], fov: 35 },
    },
    minClearanceRadius: 0.17,
    interactionEnabled: true,
    featuredStructureId: 'HRA_VH_M_mitral_valve',
    featuredStructureLabel: 'Mitral Valve',
    subBeats: [
      {
        id: 'heart-myocardium',
        startT: 0.0,
        endT: 0.36,
        kicker: 'Chapter 04 · Perfused Myocardium',
        headline: 'Inside a Heartbeat',
        body: 'Roughly 100,000 times each day, coordinated atrial and ventricular contractions with counterclockwise apical torsion propel blood through separate pulmonary and systemic circuits.',
        factLabel: 'Resting Cycle Balance',
        factValue: '~65% Diastole · ~35% Systole',
        lightingPreset: 'deep-heart',
        layers: {
          xrayMode: false,
          clipping: { enabled: false, axis: 'coronal', offset: 0.52 },
        },
        cardiac: {
          showBloodFlow: true,
          showInternalView: false,
          showValvesOnly: false,
          showAnatomyLabels: false,
          autoPlay: true,
        },
      },
      {
        id: 'heart-valves-flow',
        startT: 0.36,
        endT: 0.72,
        kicker: 'Chapter 04 · Valves & Directional Flow',
        headline: 'Four One-Way Gates',
        body: 'Ghosting the chamber walls exposes the mitral, tricuspid, aortic, and pulmonary valves alongside illustrative deoxygenated right-heart (blue) and oxygenated left-heart (crimson) pathways.',
        factLabel: 'Valve Exclusivity',
        factValue: 'AV & Semilunar never open together',
        lightingPreset: 'deep-heart',
        layers: {
          xrayMode: false,
          clipping: { enabled: false, axis: 'coronal', offset: 0.52 },
        },
        cardiac: {
          showBloodFlow: true,
          showInternalView: true,
          showValvesOnly: false,
          showAnatomyLabels: true,
          autoPlay: true,
        },
      },
      {
        id: 'heart-section',
        startT: 0.72,
        endT: 1.0,
        kicker: 'Chapter 04 · Living Cross-Section',
        headline: 'Inside the Beating Chambers',
        body: 'A coronal stencil cross-section reveals the thick muscular wall of the left ventricle—where every contraction launches trillions of red blood cells into arterioles and capillaries.',
        factLabel: 'Next Scale Portal',
        factValue: '10⁻² m → 10⁻⁵ m (Bloodstream)',
        lightingPreset: 'deep-heart',
        layers: {
          xrayMode: false,
          clipping: { enabled: true, axis: 'coronal', offset: 0.5, invert: false },
        },
        cardiac: {
          showBloodFlow: true,
          showInternalView: false,
          showValvesOnly: false,
          showAnatomyLabels: false,
          autoPlay: true,
        },
      },
    ],
    sources: [
      { label: 'HuBMAP HRA v1.3', detail: 'Visible Human Male 14-structure Heart (CC-BY-4.0)' },
      { label: 'Guyton & Hall 14e', detail: 'Wiggers cardiac cycle timing & valve exclusivity' },
    ],
  },

  {
    id: 'into-the-bloodstream',
    index: 4,
    numberLabel: '05',
    title: 'Into the Bloodstream',
    subtitle: 'Microvascular Lumen & Red Blood Cell Studio (10⁻⁵ m)',
    description:
      'Enter an illustrative ~24 µm arterial microvessel where flexible biconcave erythrocytes, patrolling neutrophils, and platelets stream through plasma—then isolate a single 7.8 µm erythrocyte.',
    startProgress: 0.54,
    endProgress: 0.66,
    scaleLabel: '24 µm → 7.8 µm · Cellular Flow',
    scaleExponentMeters: -5,
    scaleTransitionNote:
      'Semantic scale transition into a scene-local micron stage (1 unit = 1 µm). Blood-cell geometry and flow are educational illustrations (not CFD).',
    mode: 'micro',
    microSceneId: 'bloodstream',
    requiredBundleIds: [],
    preloadBundleIds: [],
    lightingPreset: 'bloodstream',
    atmosphereId: 'bloodstream-crimson',
    accentCssVar: 'var(--accent-cardio)',
    desktopKeyframes: [
      { t: 0.0, position: [17.0, 5.2, 31.0], target: [-4.5, 0.0, 0.0], fov: 36 },
      { t: 0.44, position: [14.0, 3.6, 25.5], target: [-3.2, 0.0, 0.0], fov: 35 },
      { t: 0.62, position: [4.2, 3.8, 10.6], target: [-1.2, 0.0, 0.0], fov: 34 },
      { t: 1.0, position: [-3.4, 2.8, 9.8], target: [-1.0, 0.0, 0.0], fov: 33 },
    ],
    mobileKeyframes: [
      { t: 0.0, position: [21.0, 6.0, 36.0], target: [0.0, 0.0, 0.0], fov: 38 },
      { t: 0.44, position: [16.5, 4.2, 28.0], target: [0.0, 0.0, 0.0], fov: 37 },
      { t: 0.62, position: [5.4, 4.6, 14.5], target: [0.0, 0.0, 0.0], fov: 36 },
      { t: 1.0, position: [-4.5, 3.6, 13.8], target: [0.0, 0.0, 0.0], fov: 36 },
    ],
    reducedMotionPose: {
      desktop: { t: 0.3, position: [15.5, 4.2, 28.0], target: [-3.8, 0.0, 0.0], fov: 35 },
      mobile: { t: 0.3, position: [18.5, 4.8, 31.5], target: [0.0, 0.0, 0.0], fov: 37 },
    },
    minClearanceRadius: 6.0,
    interactionEnabled: true,
    featuredStructureId: 'CL_0000232',
    featuredStructureLabel: 'Erythrocyte (7.8 µm)',
    subBeats: [
      {
        id: 'micro-bloodstream-lumen',
        startT: 0.0,
        endT: 0.54,
        kicker: 'Chapter 05 · 10⁻⁵ m Arteriole Lumen',
        headline: 'In the Bloodstream',
        body: 'Inside a ~24 µm microvessel, deformable 7.8 µm biconcave red blood cells rush down the centerline while spherical neutrophils (~12 µm) and discoid platelets (~2.5 µm) patrol the endothelial margin.',
        factLabel: 'Representation Type',
        factValue: 'Educational flow (not CFD)',
        lightingPreset: 'bloodstream',
        micro: {
          microScene: 'bloodstream',
          erythrocyteCutaway: false,
        },
      },
      {
        id: 'micro-erythrocyte-studio',
        startT: 0.54,
        endT: 1.0,
        kicker: 'Chapter 05 · Erythrocyte Studio (7.82 µm)',
        headline: 'A Disc That Carries Oxygen',
        body: 'A mature human red blood cell ejects its nucleus and mitochondria during maturation, maximizing interior space for ~270 million hemoglobin molecules inside a flexible Evans–Fung biconcave membrane.',
        factLabel: 'Mature RBC Anatomy',
        factValue: 'Anucleate · Zero Mitochondria',
        lightingPreset: 'bloodstream',
        micro: {
          microScene: 'erythrocyte',
          erythrocyteCutaway: true,
        },
      },
    ],
    sources: [
      { label: 'Evans & Fung (1972)', detail: 'Empirical biconcave human erythrocyte equation (7.82 µm)' },
      { label: 'Cell Ontology', detail: 'CL:0000232 · CL:0000775 · CL:0000233 (EMBL-EBI OLS4)' },
    ],
  },

  {
    id: 'oxygen-carrier',
    index: 5,
    numberLabel: '06',
    title: 'The Oxygen Carrier',
    subtitle: 'Human Oxyhemoglobin · RCSB PDB 2DN1 (1.25 Å)',
    description:
      'Descend three more orders of magnitude inside the erythrocyte cytosol to the experimentally resolved 1.25 Å crystal structure of human oxyhemoglobin—four polypeptide chains cradling four iron-porphyrin heme pockets.',
    startProgress: 0.66,
    endProgress: 0.77,
    scaleLabel: '6.7 nm → 1.25 Å · PDB 2DN1',
    scaleExponentMeters: -9,
    scaleTransitionNote:
      'Semantic scale transition to nanometer coordinates (1 unit = 1 nm) rendering experimentally measured X-ray crystal coordinates from RCSB PDB 2DN1.',
    mode: 'molecular',
    moleculeId: '2dn1',
    requiredBundleIds: [],
    preloadBundleIds: [],
    lightingPreset: 'molecular',
    atmosphereId: 'molecular-violet',
    accentCssVar: 'var(--accent-micro)',
    desktopKeyframes: [
      { t: 0.0, position: [1.6, 1.2, 13.8], target: [0.0, 0.0, 0.0], fov: 34 },
      { t: 0.45, position: [5.8, 1.8, 12.2], target: [0.0, 0.0, 0.0], fov: 33 },
      { t: 1.0, position: [9.8, 2.4, 9.2], target: [0.0, 0.0, 0.0], fov: 33 },
    ],
    mobileKeyframes: [
      { t: 0.0, position: [2.0, 1.5, 18.6], target: [0.0, 0.0, 0.0], fov: 36 },
      { t: 0.45, position: [5.6, 2.4, 17.5], target: [0.0, 0.0, 0.0], fov: 36 },
      { t: 1.0, position: [9.2, 3.0, 15.8], target: [0.0, 0.0, 0.0], fov: 36 },
    ],
    reducedMotionPose: {
      desktop: { t: 0.45, position: [6.8, 1.6, 11.6], target: [0.0, 0.0, 0.0], fov: 34 },
      mobile: { t: 0.45, position: [8.4, 2.0, 16.2], target: [0.0, 0.0, 0.0], fov: 36 },
    },
    minClearanceRadius: 6.2,
    interactionEnabled: true,
    featuredStructureId: 'PDB_2DN1_COMPLEX',
    featuredStructureLabel: 'Oxyhemoglobin (2DN1)',
    subBeats: [
      {
        id: 'micro-hemoglobin-ribbons',
        startT: 0.0,
        endT: 0.55,
        kicker: 'Chapter 06 · 10⁻⁹ m Experimental Structure',
        headline: 'Four Chains, Four Iron Atoms',
        body: 'Two α-globin and two β-globin chains cradle four planar heme b rings. Cooperative R-state conformational shifts allow each tetramer to bind four O2 molecules reversibly.',
        factLabel: 'Experimental Method',
        factValue: '1.25 Å X-Ray Crystallography',
        lightingPreset: 'molecular',
        micro: {
          moleculeId: '2dn1',
          molecularRepresentation: 'ribbon',
        },
      },
      {
        id: 'micro-hemoglobin-atoms',
        startT: 0.55,
        endT: 1.0,
        kicker: 'Chapter 06 · Atomic Coordination',
        headline: 'Hemoglobin at 1.25 Å',
        body: 'Switch seamlessly between Ribbon, Ball-and-Stick, Space-Filling, and Molecular Surface modes to inspect real backbone atoms, ferrous iron centers, and coordinated dioxygen.',
        factLabel: 'Data Provenance',
        factValue: 'RCSB PDB 2DN1 · CC0-1.0',
        lightingPreset: 'molecular',
        micro: {
          moleculeId: '2dn1',
          molecularRepresentation: 'ball-and-stick',
        },
      },
    ],
    sources: [
      { label: 'RCSB PDB: 2DN1', detail: 'Park et al. (2006) Human Oxyhemoglobin · CC0-1.0' },
    ],
  },

  {
    id: 'cellular-universe',
    index: 6,
    numberLabel: '07',
    title: 'The Cellular Universe',
    subtitle: 'Nucleated Human Cell Studio (~20 µm)',
    description:
      'Contrast the anucleate erythrocyte with a generalized nucleated human somatic cell: explore 11 individually selectable organelles from the nuclear envelope and Golgi stack to bioenergetic mitochondria.',
    startProgress: 0.77,
    endProgress: 0.89,
    scaleLabel: '20 µm → 1 µm · Nucleated Cell',
    scaleExponentMeters: -5,
    scaleTransitionNote:
      'Explicitly disclosed source-backed educational composite of a generalized nucleated human cell (1 unit = 1 µm)—not a single hiPSC or cardiomyocyte microscopy volume.',
    mode: 'micro',
    microSceneId: 'nucleated-cell',
    optionalBranches: [
      {
        label: 'Mitochondrion & ATP Synthase (8H9E)',
        description: 'Inspect double-membrane cristae (10⁻⁷ m) and 2.53 Å Human Cryo-EM ATP Synthase F1',
        targetMode: 'micro',
        targetMicroScene: 'mitochondrion',
        selectStructureId: 'GO_0005739',
      },
    ],
    requiredBundleIds: [],
    preloadBundleIds: [],
    lightingPreset: 'cellular',
    atmosphereId: 'cellular-teal',
    accentCssVar: 'var(--accent-bio)',
    desktopKeyframes: [
      { t: 0.0, position: [14.5, 9.2, 26.5], target: [0.0, 0.0, 0.0], fov: 35 },
      { t: 0.5, position: [16.8, 5.4, 21.0], target: [0.0, 0.0, 0.0], fov: 34 },
      { t: 1.0, position: [6.5, 3.8, 16.5], target: [-0.4, 0.2, -0.2], fov: 33 },
    ],
    mobileKeyframes: [
      { t: 0.0, position: [19.0, 12.0, 35.0], target: [0.0, 0.0, 0.0], fov: 37 },
      { t: 0.5, position: [22.0, 7.2, 28.5], target: [0.0, 0.0, 0.0], fov: 37 },
      { t: 1.0, position: [9.2, 5.2, 22.8], target: [-0.4, 0.2, -0.2], fov: 36 },
    ],
    reducedMotionPose: {
      desktop: { t: 0.45, position: [15.2, 6.8, 23.0], target: [0.0, 0.0, 0.0], fov: 34 },
      mobile: { t: 0.45, position: [20.5, 9.2, 31.0], target: [0.0, 0.0, 0.0], fov: 37 },
    },
    minClearanceRadius: 12.0,
    interactionEnabled: true,
    featuredStructureId: 'GO_0005634',
    featuredStructureLabel: 'Cell Nucleus',
    subBeats: [
      {
        id: 'cell-organelles',
        startT: 0.0,
        endT: 0.55,
        kicker: 'Chapter 07 · 10⁻⁵ m Eukaryotic Architecture',
        headline: 'Inside a Nucleated Cell',
        body: 'Unlike mature red blood cells, nucleated somatic cells orchestrate life across specialized compartments: endoplasmic reticulum sheets, Golgi sorting stacks, lysosomes, 80S ribosomes, and ATP-generating mitochondria.',
        factLabel: 'Selectable Organelles',
        factValue: '11 GO-verified compartments',
        lightingPreset: 'cellular',
        micro: {
          microScene: 'nucleated-cell',
          cellCutaway: true,
        },
      },
      {
        id: 'cell-nucleus-portal',
        startT: 0.55,
        endT: 1.0,
        kicker: 'Chapter 07 → 08 · The Nuclear Vault',
        headline: 'Gateway to Genetic Architecture',
        body: 'Within the double-membrane nuclear envelope and its nuclear pores sits the chromatin archive—bridging semantically down to the atomic geometry of the DNA double helix.',
        factLabel: 'Next Scale Portal',
        factValue: '10⁻⁶ m Nucleus → 10⁻¹⁰ m B-DNA',
        lightingPreset: 'cellular',
        micro: {
          microScene: 'nucleated-cell',
          cellCutaway: true,
        },
      },
    ],
    sources: [
      { label: 'EMBL-EBI OLS4 GO', detail: '11 verified Gene Ontology Cellular Component records' },
      { label: 'Alberts et al. 7e', detail: 'Educational composite somatic cell model' },
    ],
  },

  {
    id: 'code-within',
    index: 7,
    numberLabel: '08',
    title: 'The Code Within',
    subtitle: 'B-DNA Double Helix Dodecamer · RCSB PDB 1BNA (1.90 Å)',
    description:
      'Complete the ten-order-of-magnitude voyage at atomic resolution: explore the right-handed Dickerson–Drew synthetic B-DNA dodecamer (d(CGCGAATTCGCG)₂), its sugar-phosphate rails, and twelve Watson–Crick base pairs.',
    startProgress: 0.89,
    endProgress: 1.0,
    scaleLabel: '2.0 nm → 1.90 Å · PDB 1BNA',
    scaleExponentMeters: -10,
    scaleTransitionNote:
      'Scientific disclosure: RCSB PDB 1BNA is an experimentally resolved synthetic 12-base-pair B-DNA dodecamer (~4.25 nm), NOT a complete human chromosome or genome.',
    mode: 'molecular',
    moleculeId: '1bna',
    optionalBranches: [
      {
        label: 'Human ATP Synthase F1 (PDB: 8H9E)',
        description: 'Explore the 2.53 Å Cryo-EM human mitochondrial rotary motor (EMD-34564)',
        targetMode: 'molecular',
        targetMoleculeId: '8h9e',
        selectStructureId: 'PDB_8H9E_COMPLEX',
      },
    ],
    requiredBundleIds: [],
    preloadBundleIds: [],
    lightingPreset: 'molecular',
    atmosphereId: 'molecular-violet',
    accentCssVar: 'var(--accent-micro)',
    desktopKeyframes: [
      { t: 0.0, position: [1.4, 0.6, 8.6], target: [0.0, 0.0, 0.0], fov: 33 },
      { t: 0.5, position: [6.4, 0.9, 5.6], target: [0.0, 0.0, 0.0], fov: 32 },
      { t: 1.0, position: [-4.8, 1.2, 6.8], target: [0.0, 0.0, 0.0], fov: 33 },
    ],
    mobileKeyframes: [
      { t: 0.0, position: [1.8, 0.8, 11.8], target: [0.0, 0.0, 0.0], fov: 36 },
      { t: 0.5, position: [8.8, 1.2, 7.6], target: [0.0, 0.0, 0.0], fov: 36 },
      { t: 1.0, position: [-6.4, 1.6, 9.2], target: [0.0, 0.0, 0.0], fov: 36 },
    ],
    reducedMotionPose: {
      desktop: { t: 0.45, position: [4.6, 0.8, 7.2], target: [0.0, 0.0, 0.0], fov: 33 },
      mobile: { t: 0.45, position: [6.2, 1.0, 10.2], target: [0.0, 0.0, 0.0], fov: 36 },
    },
    minClearanceRadius: 3.4,
    interactionEnabled: true,
    featuredStructureId: 'PDB_1BNA_COMPLEX',
    featuredStructureLabel: 'B-DNA Helix (1BNA)',
    subBeats: [
      {
        id: 'dna-helix-structure',
        startT: 0.0,
        endT: 0.54,
        kicker: 'Chapter 08 · 10⁻¹⁰ m Atomic Resolution',
        headline: 'The Right-Handed Helix',
        body: 'All 486 heavy atoms of the landmark 1981 Dickerson–Drew crystal reveal canonical right-handed B-DNA geometry (~2.0 nm diameter), asymmetric major and minor grooves, and antiparallel sugar-phosphate backbones.',
        factLabel: 'Crystal Specimen',
        factValue: '12 bp Synthetic B-DNA · 1.90 Å',
        lightingPreset: 'molecular',
        micro: {
          moleculeId: '1bna',
          molecularRepresentation: 'ball-and-stick',
        },
      },
      {
        id: 'dna-observatory-open',
        startT: 0.54,
        endT: 1.0,
        kicker: 'Chapter 08 · Ten Orders of Magnitude',
        headline: 'Every Scale Is Open to Explore',
        body: 'From the 1.75-meter skeleton through the beating heart, bloodstream, cardiac histology, living cell, mitochondrion, and atomic macromolecules—enter the Observatory to inspect, slice, and compare any scale freely.',
        factLabel: 'Total Span Explored',
        factValue: '10⁰ m → 10⁻¹⁰ m (10 Orders)',
        lightingPreset: 'molecular',
        micro: {
          moleculeId: '1bna',
          molecularRepresentation: 'ribbon',
        },
      },
    ],
    sources: [
      { label: 'RCSB PDB: 1BNA', detail: 'Drew et al. (1981) Synthetic B-DNA Dodecamer · CC0-1.0' },
    ],
  },
];

export const CHAPTER_BY_ID: ReadonlyMap<string, CinematicChapter> = new Map(
  CINEMATIC_CHAPTERS.map((ch) => [ch.id, ch]),
);

/**
 * Resolve a chapter by ID or legacy alias (preserving 100% of Mission 02/04 deep links!).
 */
export function resolveChapterByIdOrAlias(rawId: string | null | undefined): CinematicChapter | null {
  if (!rawId) return null;
  const clean = rawId.replace(/^#/, '').trim().toLowerCase();
  const direct = CHAPTER_BY_ID.get(clean);
  if (direct) return direct;

  const aliases: Record<string, string> = {
    prologue: 'architecture-of-life',
    'chapter-1': 'rhythm-of-life',
    'chapter-2': 'beneath-the-surface',
    'chapter-3': 'electrical-universe',
    'chapter-4': 'oxygen-carrier',
    'universe-within': 'oxygen-carrier',
    heart: 'rhythm-of-life',
    brain: 'electrical-universe',
    bloodstream: 'into-the-bloodstream',
    erythrocyte: 'into-the-bloodstream',
    hemoglobin: 'oxygen-carrier',
    molecular: 'oxygen-carrier',
    cell: 'cellular-universe',
    dna: 'code-within',
    systems: 'beneath-the-surface',
  };
  const mapped = aliases[clean];
  return mapped ? CHAPTER_BY_ID.get(mapped) ?? null : null;
}

/**
 * Compute the ideal dwell midpoint progress for jumping cleanly into a chapter.
 */
export function getChapterLandingProgress(chapter: CinematicChapter): number {
  if (chapter.index === 0) return 0.0;
  const span = chapter.endProgress - chapter.startProgress;
  return chapter.startProgress + span * 0.22;
}
