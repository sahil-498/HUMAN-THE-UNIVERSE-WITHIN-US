import { type Lesson, type LessonStep, type Specimen, type StudySystem, type Source, review, textbook } from './schema';

export const sources = {
  skinAnatomy: { label: 'NCBI Bookshelf · Anatomy, Skin (Integument)', url: 'https://www.ncbi.nlm.nih.gov/books/NBK441980/' },
  lymphFlow: { label: 'NCI SEER · Components of the Lymphatic System', url: 'https://training.seer.cancer.gov/anatomy/lymphatic/components/' },
  spleen: { label: 'NCI SEER · Spleen', url: 'https://training.seer.cancer.gov/anatomy/lymphatic/components/spleen.html' },
  thymus: { label: 'NCI SEER · Thymus', url: 'https://training.seer.cancer.gov/anatomy/lymphatic/components/thymus.html' },
  immuneResponse: { label: 'MedlinePlus · Immune response', url: 'https://medlineplus.gov/ency/article/000821.htm' },
  skin: textbook('5-1-layers-of-the-skin', 'Layers of the skin'),
  lymph: textbook('21-1-anatomy-of-the-lymphatic-and-immune-systems', 'The lymphatic and immune systems'),
  testis: textbook('27-1-anatomy-and-physiology-of-the-testicular-reproductive-system', 'The testicular reproductive system'),
  synapse: textbook('12-5-communication-between-neurons', 'Communication between neurons'),
  bones: textbook('8-4-bones-of-the-lower-limb', 'Bones of the lower limb'),
  muscle: textbook('10-3-muscle-fiber-contraction-and-relaxation', 'Muscle fiber contraction and relaxation'),
  arm: textbook('11-5-muscles-of-the-pectoral-girdle-and-upper-limbs', 'Muscles of the pectoral girdle and upper limbs'),
  heart: textbook('19-3-cardiac-cycle', 'Cardiac cycle'),
  circulation: textbook('20-5-circulatory-pathways', 'Circulatory pathways'),
  breathing: textbook('22-3-the-process-of-breathing', 'The process of breathing'),
  exchange: textbook('22-4-gas-exchange', 'Gas exchange'),
  brain: textbook('13-2-the-central-nervous-system', 'The central nervous system'),
  signal: textbook('12-4-the-action-potential', 'The action potential'),
  digestion: textbook('23-5-the-small-and-large-intestines', 'The small and large intestines'),
  kidney: textbook('25-3-gross-anatomy-of-the-kidney', 'Gross anatomy of the kidney'),
  nephron: textbook('25-4-microscopic-anatomy-of-the-kidney', 'Microscopic anatomy of the kidney'),
  thyroid: textbook('17-4-the-thyroid-gland', 'The thyroid gland'),
  pancreas: textbook('17-9-the-endocrine-pancreas', 'The endocrine pancreas'),
  reproduction: textbook('27-2-anatomy-and-physiology-of-the-ovarian-reproductive-system', 'The ovarian reproductive system'),
  senses: textbook('14-1-sensory-perception', 'Sensory perception'),
  nucleus: textbook('3-3-the-nucleus-and-dna-replication', 'The nucleus and DNA replication'),
  cells: textbook('3-2-the-cytoplasm-and-cellular-organelles', 'The cytoplasm and cellular organelles'),
  dna: { label: 'RCSB PDB · 1BNA, experimental B-DNA duplex', url: 'https://www.rcsb.org/structure/1BNA' },
} as const;

export const body = (reference: 'male' | 'female', ...bundles: string[]) =>
  ({ kind: 'body', reference, bundles } as const satisfies Specimen);
export const organ = (bundle: string) => ({ kind: 'organ', bundle } as const satisfies Specimen);
export const live = (module: Extract<Specimen, { kind: 'physiology' }>['module']) =>
  ({ kind: 'physiology', module } as const satisfies Specimen);
const micro = (scene: Extract<Specimen, { kind: 'micro' }>['scene']) =>
  ({ kind: 'micro', scene } as const satisfies Specimen);

export const skeleton = body('male', 'atlas-skeletal');
export const kidneys = body('male', 'atlas-urinary');
export const opticNerves = body('female', 'atlas-nervous-female');
export const heart = organ('hra-heart-male');
export const ear = organ('spl-ear-middle-inner-right');
export const pelvis = organ('hra-pelvis-reproductive-female');
export const brain = body('male', 'atlas-nervous');
const skinSurface = body('male', 'atlas-integumentary');
const lymphaticOrgans = body('male', 'atlas-lymphatic-immune');

function lesson(id: string, title: string, system: StudySystem, region: string, objective: string,
  minutes: number, references: Source[], knowledgeCheck: string, ...steps: LessonStep[]): Lesson {
  return { id, title, system, region, objective, minutes, sources: references, knowledgeCheck, steps,
    difficulty: minutes >= 7 ? 'Intermediate' : 'Foundations', review, completion: 'all-stops-and-correct-check' };
}

export const lessons = [
  lesson('skeleton', 'Bones of the lower limb', 'skeletal', 'Lower Limb',
    'Distinguish the thigh bone, kneecap and two bones of the leg.', 5, [sources.bones], 'bone-medial',
    { title: 'Trace the thigh', explanation: 'The femur runs from the hip to the knee. Its head meets the acetabulum, while its distal condyles participate in the knee joint.', action: 'Follow the highlighted left femur from the hip socket to the knee.', specimen: skeleton, highlight: 'FMA24475' },
    { title: 'Read the front of the knee', explanation: 'The patella sits within the quadriceps tendon. Its position in front of the knee improves the leverage of the quadriceps.', action: 'Orbit to the side and find the patella ahead of the femur.', specimen: skeleton, highlight: 'FMA24487' }),
  lesson('muscle', 'From sarcomere to movement', 'muscular', 'Upper Limb',
    'Connect elbow flexion with force production in a skeletal muscle fiber.', 7, [sources.muscle, sources.arm], 'muscle-filaments',
    { title: 'Move the elbow', explanation: 'Tendons transmit muscle force to bone. The biceps brachii contributes to elbow flexion and forearm supination.', action: 'Scrub the elbow demonstration to compare its positions.', specimen: live('muscular') },
    { title: 'Look between two Z discs', explanation: 'Actin and myosin slide past one another as cross-bridges cycle. The sarcomere shortens as its Z discs move closer together.', action: 'Orbit the illustrative sarcomere and compare the overlap of the filaments.', specimen: micro('sarcomere') }),
  lesson('cardiovascular', 'Valves and the cardiac cycle', 'cardiovascular', 'Thorax',
    'Connect valve position and pressure differences to one-way blood flow.', 7, [sources.heart, sources.circulation], 'heart-closed',
    { title: 'Between atrium and ventricle', explanation: 'The mitral valve lies at the inlet of the left ventricle. It opens during filling and closes as left ventricular pressure exceeds left atrial pressure.', action: 'Inspect the valve in the male reference heart.', specimen: heart, highlight: 'HRA_VH_M_mitral_valve' },
    { title: 'Follow one beat', explanation: 'Ventricular pressure rises briefly with inlet and outlet valves closed. Ejection starts when ventricular pressure exceeds pressure in the outflow artery.', action: 'Scrub through filling, pressure rise and ejection in the educational model.', specimen: live('cardiac') }),
  lesson('respiratory', 'From ventilation to gas exchange', 'respiratory', 'Thorax',
    'Distinguish movement of air from diffusion of gases.', 7, [sources.breathing, sources.exchange], 'breathing-pressure',
    { title: 'Make room for air', explanation: 'During quiet inspiration, the diaphragm contracts and descends. Lung expansion lowers alveolar pressure below atmospheric pressure, driving inward airflow.', action: 'Play the lung mechanics model and compare inspiration with expiration.', specimen: live('respiratory') },
    { title: 'Cross the respiratory membrane', explanation: 'Gases diffuse down partial-pressure gradients. During normal pulmonary gas exchange, oxygen moves toward the blood and carbon dioxide toward alveolar air.', action: 'Orbit the illustrative alveolus and locate the neighboring capillaries.', specimen: micro('alveolus') }),
  lesson('nervous', 'Coordination and neural signaling', 'nervous', 'Head & Neck',
    'Locate the cerebellum and distinguish axonal conduction from synaptic transmission.', 8, [sources.brain, sources.signal, sources.synapse], 'brain-coordinate',
    { title: 'Compare brain regions', explanation: 'The cerebellum sits behind the brainstem and under the posterior cerebrum. It helps refine the timing and accuracy of movement.', action: 'Find the highlighted cerebellum from the posterior view.', specimen: brain, view: 'posterior', highlight: 'FMA67944' },
    { title: 'Follow a signal between cells', explanation: 'An action potential travels along an axon. At a chemical synapse, released neurotransmitter crosses the synaptic cleft and binds to receptors.', action: 'Rotate the illustrative junction to distinguish the two cellular surfaces.', specimen: micro('neuron-synapse') }),
  lesson('digestive', 'The absorptive intestine', 'digestive', 'Abdomen',
    'Trace the small intestine and explain how villi support absorption.', 6, [sources.digestion], 'gut-journey',
    { title: 'The first segment', explanation: 'The duodenum receives stomach contents, bile and pancreatic secretions. It leads into the jejunum, followed by the ileum.', action: 'Locate the highlighted duodenum among the abdominal organs.', specimen: body('male', 'atlas-digestive'), highlight: 'FMA7206' },
    { title: 'At the mucosal surface', explanation: 'Villi increase the surface available for absorption. A villus contains blood capillaries and a lymphatic lacteal, which receives chylomicrons from enterocytes.', action: 'Compare the blood and lymphatic pathways in the illustrative villus.', specimen: micro('villus') }),
  lesson('urinary', 'Kidney architecture and filtration', 'urinary', 'Abdomen',
    'Locate the kidneys and distinguish filtrate production from urine collection.', 7, [sources.kidney, sources.nephron], 'renal-first',
    { title: 'Two retroperitoneal organs', explanation: 'The kidneys lie against the posterior abdominal wall. The renal pelvis collects urine from the major calyces and continues into the ureter.', action: 'Compare the two kidneys. Anatomical left is the specimen’s left.', specimen: kidneys, view: 'anterior' },
    { title: 'Enter a nephron', explanation: 'Filtrate first enters the capsular space at the renal corpuscle. The tubules then return selected water and solutes to the blood and secrete substances into the tubular fluid.', action: 'Trace the illustrative structure from the renal corpuscle into the tubule.', specimen: micro('nephron') }),
  lesson('endocrine', 'Hormones and negative feedback', 'endocrine', 'Abdomen',
    'Explain how insulin and glucagon help regulate circulating glucose.', 6, [sources.pancreas, sources.thyroid], 'endocrine-low',
    { title: 'One organ, two routes', explanation: 'The exocrine pancreas delivers digestive secretions through ducts. Its endocrine islets release hormones into the bloodstream.', action: 'Find the pancreatic body in the female reference.', specimen: body('female', 'atlas-digestive-female'), highlight: 'HRA_VH_F_body_of_pancreas' },
    { title: 'Follow the response to a meal', explanation: 'Elevated glucose stimulates insulin secretion. Falling glucose reduces that stimulus and favors counter-regulatory responses such as glucagon-driven hepatic glucose release.', action: 'Scrub the glucose and insulin model. The glucagon overlay is conceptual.', specimen: live('endocrine') }),
  lesson('reproductive', 'Ovaries, tubes and the uterine cycle', 'reproductive', 'Pelvis & Perineum',
    'Identify the ovaries and relate ovulation to events in the ovarian cycle.', 7, [sources.reproduction], 'repro-luteal',
    { title: 'Orient the non-pregnant pelvis', explanation: 'The ovaries lie to either side of the uterus. A released oocyte may enter the nearby uterine tube, which opens toward the peritoneal cavity.', action: 'Use the highlighted left ovary to orient the paired organs.', specimen: pelvis, highlight: 'HRA_VH_F_left_ovary' },
    { title: 'After ovulation', explanation: 'Tissue from the ruptured follicle forms the corpus luteum and secretes progesterone. Timing varies among individuals and across cycles.', action: 'Locate the luteal phase in the representative cycle.', specimen: live('reproductive') }),
  lesson('sensory', 'Hearing and the middle ear', 'sensory', 'Head & Neck',
    'Trace vibration through the ossicles and into the inner ear.', 6, [sources.senses], 'sense-ossicles',
    { title: 'From membrane to bone', explanation: 'Vibration of the tympanic membrane moves the malleus. The incus transmits that movement to the stapes.', action: 'Find the malleus in this independent right-ear specimen.', specimen: ear, highlight: 'SPL_EAR_MALLEUS_R' },
    { title: 'The oval window', explanation: 'Movement of the stapes footplate at the oval window creates pressure changes in inner-ear fluid, a step in the pathway to stimulation of cochlear hair cells.', action: 'Compare the stapes with the adjacent ossicles.', specimen: ear, highlight: 'SPL_EAR_STAPES_R' }),
  lesson('cell-molecular', 'The cell and its molecular archive', 'cell-molecular', 'Cellular',
    'Distinguish an illustrative cell model from an experimentally determined structure.', 6, [sources.cells, sources.dna], 'cell-specimen',
    { title: 'Inside a nucleated cell', explanation: 'The nucleus contains most of the cell’s DNA. Mitochondria lie outside the nucleus and carry a small genome of their own.', action: 'Distinguish the nucleus from the mitochondria in the illustrative cell.', specimen: micro('nucleated-cell') },
    { title: 'An experimental double helix', explanation: 'PDB 1BNA records an X-ray structure of a synthetic 12-base-pair B-DNA duplex. It is a separate molecular dataset from the cell illustration.', action: 'Rotate 1BNA to compare the two grooves.', specimen: { kind: 'molecule', molecule: '1bna' } }),
  lesson('integumentary', 'Skin as a living barrier', 'integumentary', 'Systemic',
    'Relate the surface of the skin to its protective and temperature-regulating functions.', 4,
    [sources.skinAnatomy], 'skin-barrier-layer',
    { title: 'The outer boundary', explanation: 'The epidermis sets the boundary between the body and its surroundings. Its outermost cells and the lipids between them slow water loss. The geometry shows the external surface without resolving the epidermal layers.', action: 'Locate the selected region of the anterior chest on the surface model.', specimen: skinSurface, highlight: 'FMA10461' },
    { title: 'Beneath the surface', explanation: 'The dermis lies below the epidermis. Its connective tissue supports vessels and sweat glands. When sweat evaporates from the skin, it carries heat away.', action: 'Rotate to the back and locate the selected skin region. The glands and blood supply are below the visible surface.', specimen: skinSurface, view: 'posterior', highlight: 'FMA10462' }),
  lesson('lymphatic', 'From tissue fluid to lymph', 'lymphatic', 'Systemic',
    'Trace the return of tissue fluid and distinguish the roles of lymph nodes and the spleen.', 5,
    [sources.lymphFlow, sources.spleen], 'lymph-venous-return',
    { title: 'Picking up tissue fluid', explanation: 'Some fluid that filters out of blood capillaries remains between cells. When that fluid enters a lymphatic capillary it is called lymph. Collecting vessels ultimately return it to the venous circulation.', action: 'Trace that route in words. The atlas shows selected organs and omits the collecting network.', specimen: lymphaticOrgans, view: 'anterior' },
    { title: 'Lymph and blood follow different routes', explanation: 'Lymph nodes sample material carried in lymph. The spleen samples blood and also removes aged red cells from circulation.', action: 'Find the selected spleen in the upper left abdomen, then name the fluid it filters.', specimen: lymphaticOrgans, highlight: 'FMA7196' }),
  lesson('immune', 'How immune defenses work together', 'immune', 'Systemic',
    'Distinguish barrier defenses, antigen-specific responses and T-cell maturation.', 5,
    [sources.immuneResponse, sources.thymus], 'immune-thymic-selection',
    { title: 'Defense at the surface', explanation: 'Intact skin is part of innate defense. It limits access to underlying tissue before an antigen-specific response is needed.', action: 'Look at the body surface and locate a defense that works before immune cells encounter an antigen.', specimen: skinSurface },
    { title: 'Where T cells mature', explanation: 'Developing T cells pass through selection in the thymus. The highlighted lobe is part of that organ. The atlas does not resolve cells or their interactions.', action: 'Locate the selected left thymus lobe in the upper chest.', specimen: lymphaticOrgans, highlight: 'FMA71195' },
    { title: 'A targeted response', explanation: 'Some activated B cells differentiate into plasma cells that release antibodies. Memory cells can respond more quickly after a subsequent encounter with the same antigen.', action: 'Explain the distinction between a barrier, an antibody-producing cell and a memory cell. The atlas view remains at organ scale.', specimen: lymphaticOrgans }),
] as const;

export const lessonById = new Map(lessons.map((item) => [item.id, item]));
