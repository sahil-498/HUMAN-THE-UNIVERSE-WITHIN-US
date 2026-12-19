import type { AnatomicalStructure } from '../../data/schema';

export const readingLevels = ['school', 'college', 'professional', 'scientific'] as const;
export type ReadingLevel = typeof readingLevels[number];
export const levelKey = 'human.reading-level.v1';

export function validLevel(value: unknown): value is ReadingLevel {
  return readingLevels.some(level => level === value);
}

export function initialLevel(): ReadingLevel {
  try {
    const saved = localStorage.getItem(levelKey);
    if (validLevel(saved)) return saved;
  } catch { /* Storage can be unavailable in private browsing. */ }
  return 'college';
}

type Lesson = Record<ReadingLevel, string> & { source: string };
export const lessonsByStructure = new Map<string, Lesson>();
function teach(ids: string[], source: string, school: string, college: string, professional: string, scientific: string) {
  for (const id of ids) lessonsByStructure.set(id, { source, school, college, professional, scientific });
}

// Match exact anatomical IDs. For example an atrium of a lateral ventricle belongs to the brain.
const leg = 'https://www.ncbi.nlm.nih.gov/books/NBK537024/';
teach(['FMA24474', 'FMA24475'], 'https://www.ncbi.nlm.nih.gov/books/NBK532982/',
  'The femur is your thigh bone. Its round top fits into the hip socket. Its other end helps form the knee. Muscles pull on it as you walk.',
  'The femoral head meets the acetabulum at the hip. Follow the shaft down to the two condyles that meet the tibia at the knee.',
  'Orient the femur with its head pointing medially and the patellar surface facing forward. Trace the neck from the head to the shaft and locate the greater trochanter laterally.',
  'The angled neck offsets the femoral head from the shaft. This geometry matters when studying bending under load. Surface shape alone cannot establish bone density or the internal distribution of stress.');
teach(['FMA24477', 'FMA24478'], leg,
  'The tibia is your shin bone. It carries much of your weight from the knee to the ankle.',
  'The tibia lies medial to the fibula. Its proximal condyles meet the femur, and its distal end meets the talus.',
  'Follow the medial border distally to the medial malleolus. Compare its relation to the talus with that of the lateral malleolus of the fibula.',
  'The tibia transmits load across two major joints. Distinguish the visible bony surfaces from the contact area under load, which also depends on joint position and soft tissue.');
teach(['FMA24480', 'FMA24481'], leg,
  'The fibula is the thinner bone on the outside of your lower leg. Its lower end makes the bump on the outside of your ankle.',
  'The fibula lies lateral to the tibia. Its distal end forms the lateral malleolus and helps stabilize the ankle.',
  'Trace the fibula from its head just below the lateral knee to the lateral malleolus. Check its distal relation to the tibia at the fibular notch.',
  'The distal fibula contributes to the ankle mortise. Bone geometry shows the relative positions of the joint surfaces. It cannot quantify the restraint supplied by ligaments.');
teach(['FMA24486', 'FMA24487'], 'https://www.ncbi.nlm.nih.gov/books/NBK519534/',
  'The patella is your kneecap. It helps the muscles at the front of your thigh straighten your knee.',
  'The patella is a sesamoid bone within the quadriceps tendon. Its position gives the quadriceps leverage during knee extension.',
  'Follow the line of pull from the quadriceps tendon across the patella to the patellar ligament and its attachment at the tibial tuberosity.',
  'The patella changes the moment arm of the knee extensors. Estimating extension torque requires a joint angle and force measurements in addition to bone geometry.');
teach(['FMA7204', 'FMA7205'], 'https://www.niddk.nih.gov/health-information/kidney-disease/kidneys-how-they-work',
  'Your kidneys clean your blood. They keep water and other substances your body needs and send waste and extra water into urine.',
  'Each kidney contains microscopic filtering units called nephrons. A glomerulus filters fluid from blood. A tubule returns needed substances to the circulation.',
  'Distinguish filtration in the glomerulus from tubular reabsorption and secretion. Follow urine from the collecting system into the ureter.',
  'A substance’s urinary excretion rate reflects its filtered load plus tubular secretion minus reabsorption. Organ shape cannot determine the rates of these processes.');
const heart = 'https://www.nhlbi.nih.gov/health/heart/blood-flow';
teach(['HRA_VH_M_heart_left_ventricle', 'HRA_VH_F_left_ventricle'], heart,
  'This chamber squeezes oxygen-rich blood out of the heart and into the main artery, the aorta.',
  'Blood enters the left ventricle through the mitral valve and leaves through the aortic valve to supply the systemic circulation.',
  'Trace left ventricular inflow from the left atrium and outflow toward the aorta. The mitral valve closes before the aortic valve opens during contraction.',
  'Aortic ejection begins when left ventricular pressure exceeds aortic pressure. A static model cannot establish the pressure gradient or ejected volume.');
teach(['HRA_VH_M_heart_right_ventricle', 'HRA_VH_F_right_ventricle'], heart,
  'This chamber pumps blood to the lungs to pick up oxygen.',
  'The right ventricle receives blood through the tricuspid valve and sends it through the pulmonary valve toward the lungs.',
  'Trace the outflow tract into the pulmonary trunk. Pulmonary arteries carry oxygen-poor blood away from the heart. Pulmonary veins return oxygen-rich blood to the left atrium.',
  'The right ventricle ejects when its pressure exceeds pulmonary arterial pressure. The pressure difference and the flow rate require measurements beyond static anatomy.');
const vision = 'https://www.nei.nih.gov/learn-about-eye-health/healthy-vision/how-eyes-work';
teach(['HRA_VH_F_retina_L','HRA_VH_F_retina_R','HRA_VH_M_retina_L','HRA_VH_M_retina_R'], vision,
  'The retina is a thin layer at the back of your eye. It senses light and starts the signals your brain uses to see.',
  'The lens focuses light on the retina. Photoreceptors convert light into electrical signals that retinal cells process.',
  'Distinguish the retina, where photoreceptors respond to light, from the optic nerve, which carries the resulting signals toward the brain.',
  'Phototransduction converts light into a change in photoreceptor electrical activity. An organ-scale retinal surface cannot resolve the responses of individual cells.');
teach(['HRA_VH_F_left_optic_nerve','HRA_VH_F_right_optic_nerve'], vision,
  'The optic nerve carries messages from the back of your eye to your brain. Your brain uses them to form an image.',
  'The optic nerve carries signals from the retina toward the brain. Trace its course from the back of the eye.',
  'Distinguish the retinal origin of visual signals from their transmission along the optic nerve. Check the side from the patient’s perspective.',
  'Retinal output travels in the axons of the optic nerve. A surface model represents the bundle and cannot resolve the activity of individual axons.');
teach(['HRA_VH_F_left_ovary','HRA_VH_F_right_ovary'], 'https://training.seer.cancer.gov/anatomy/reproductive/female/ovaries.html',
  'Egg cells develop inside the ovaries. Ovaries also make hormones that help guide the menstrual cycle.',
  'Oocytes develop within ovarian follicles. At ovulation, a mature follicle releases an oocyte.',
  'Distinguish follicular development from formation of the corpus luteum after ovulation. These phases have different patterns of hormone production.',
  'Follicle-stimulating hormone supports follicular growth and granulosa cell proliferation. A single ovarian surface cannot establish cycle phase or hormone concentrations.');
teach(['HRA_VH_F_left_cardinal_ligament_of_uterus','HRA_VH_F_right_cardinal_ligament_of_uterus'], 'https://pubmed.ncbi.nlm.nih.gov/32491316/',
  'This band of tissue helps hold the lower part of the uterus in place.',
  'The cardinal ligament extends toward the side of the pelvis from the cervix and upper vagina, helping support both.',
  'Trace the lateral support of the cervix toward the pelvic wall. Compare it with the posterior support provided by the uterosacral ligaments.',
  'The modeled boundary represents a region of connective tissue within the pelvic support system. Geometry alone cannot determine how adjacent tissues share load.');
teach(['FMA74050','FMA74051','SPL_EAR_INCUS_R'], 'https://www.nidcd.nih.gov/health/otosclerosis',
  'The incus is a tiny bone inside your ear. It passes sound vibrations between two other bones.',
  'The incus is the middle ossicle in the chain that transmits vibrations from the eardrum toward the inner ear.',
  'Identify the incus between the malleus and stapes. Follow vibration from the tympanic membrane through these three ossicles in order.',
  'The incus links two moving joints in the ossicular chain. Their static positions cannot establish how efficiently vibrations travel at a given frequency.');
teach(['HRA_VH_F_cervix'], 'https://training.seer.cancer.gov/cervical-uterine/cervix/intro/',
  'The cervix is the narrow lower part of the uterus. A small passage runs through it to the vagina.',
  'The cervical canal connects the uterine cavity with the vagina. The cervix lies below the body of the uterus.',
  'Trace the canal from the internal opening toward the uterine cavity to the external opening into the vagina.',
  'Distinguish the volume of the cervix from its canal. A surface representation cannot characterize cell populations lining the canal.');

export function levelExplanation(record: AnatomicalStructure, level: ReadingLevel): string {
  const lesson = lessonsByStructure.get(record.id);
  if (lesson) return lesson[level];
  const area = record.region;
  switch (level) {
    case 'school':
      return record.functionSummary || `Start with the body region listed here (${area}). A simple explanation of this structure’s job is still missing.`;
    case 'college':
      return record.structuralDescription || record.anatomicalLocation || `Study region: ${area}. A detailed description is still missing.`;
    case 'professional':
      return record.muscleAction || record.physiologicalRole || record.functionSummary ||
        'The atlas does not yet document the functional role of this structure. Check the available relations and sources.';
    case 'scientific':
      return record.tissueComposition || record.anatomicalVariation ||
        `Use ${record.ontologyId} to trace the source identity. ${record.meshIds.length ? 'A surface model does not establish tissue composition or physiological activity.' : 'This record has no directly mapped atlas surface.'}`;
  }
}
