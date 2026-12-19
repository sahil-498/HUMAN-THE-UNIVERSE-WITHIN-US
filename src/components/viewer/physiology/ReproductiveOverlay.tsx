import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { activeWorldSectionPlane } from '../../../engine/pickableRegistry';
import { physiologyRuntime } from '../../../engine/physiology/PhysiologyClock';
import { useLayerStore } from '../../../store/useLayerStore';
import { useSimulationStore } from '../../../store/useSimulationStore';

/**
 * Verified Non-Pregnant Female Pelvic & Reproductive Landmarks measured from
 * `hra-pelvis-reproductive-female.glb` (HuBMAP HRA v1.10, meters):
 * - Left Ovary: `[0.054, -0.0735, 0.0386]`
 * - Left Uterine Tube Infundibulum -> Ampulla -> Isthmus -> Uterine Fundus -> Body
 * - Strictly isolated from `hra-placenta-female` (pregnancy context).
 */
const LEFT_OVARY_POS = new THREE.Vector3(0.054, -0.0735, 0.0386);
const UTERUS_BODY_POS = new THREE.Vector3(-0.0026, -0.097, 0.038);

const OOCYTE_PATH: [number, number, number][] = [
  [0.054, -0.0735, 0.0386], // Left ovary
  [0.05, -0.0552, 0.0351], // Fimbria / infundibulum
  [0.0459, -0.0703, 0.0423], // Ampulla of left uterine tube
  [0.0271, -0.0913, 0.0459], // Isthmus
  [-0.0027, -0.0922, 0.0471], // Uterine fundus
  [-0.0026, -0.0993, 0.0343], // Uterine cavity
];

const _pos = new THREE.Vector3();

export function ReproductiveOverlay() {
  const activeDeepOrganBundleId = useLayerStore((s) => s.activeDeepOrganBundleId);
  const clippingEnabled = useLayerStore((s) => s.clipping.enabled);
  const showReproHormoneOverlay = useSimulationStore((s) => s.showReproHormoneOverlay);

  const follicleRef = useRef<THREE.Mesh>(null);
  const corpusLuteumRef = useRef<THREE.Mesh>(null);
  const oocyteRef = useRef<THREE.Mesh>(null);
  const endometriumRef = useRef<THREE.Mesh>(null);

  const isFullPelvis = activeDeepOrganBundleId === 'hra-pelvis-reproductive-female';

  const resources = useMemo(() => {
    const oocyteCurve = new THREE.CatmullRomCurve3(
      OOCYTE_PATH.map((p) => new THREE.Vector3(p[0], p[1], p[2])),
      false,
      'centripetal',
      0.5,
    );
    const tubeGeo = new THREE.TubeGeometry(oocyteCurve, 44, 0.0014, 6, false);
    const tubeMat = new THREE.MeshBasicMaterial({
      color: 0xf472b6,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });

    const follicleGeo = new THREE.SphereGeometry(0.0075, 16, 12);
    const follicleMat = new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.75,
      roughness: 0.22,
      transparent: true,
      opacity: 0.85,
    });

    const corpusGeo = new THREE.SphereGeometry(0.0085, 16, 12);
    const corpusMat = new THREE.MeshPhysicalMaterial({
      color: 0xfacc15,
      emissive: 0xca8a04,
      emissiveIntensity: 0.75,
      roughness: 0.3,
      transparent: true,
      opacity: 0.85,
    });

    const oocyteGeo = new THREE.SphereGeometry(0.0038, 12, 10);
    const oocyteMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.2,
      roughness: 0.2,
    });

    // Illustrative endometrial vascular halo centered inside uterine body
    const endoGeo = new THREE.SphereGeometry(0.015, 20, 14);
    endoGeo.scale(1.0, 1.3, 0.75);
    const endoMat = new THREE.MeshPhysicalMaterial({
      color: 0xf43f5e,
      emissive: 0xbe123c,
      emissiveIntensity: 0.65,
      roughness: 0.35,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });

    return {
      oocyteCurve,
      tubeGeo,
      tubeMat,
      follicleGeo,
      follicleMat,
      corpusGeo,
      corpusMat,
      oocyteGeo,
      oocyteMat,
      endoGeo,
      endoMat,
    };
  }, []);

  useEffect(() => {
    const planes = clippingEnabled ? [activeWorldSectionPlane] : null;
    resources.tubeMat.clippingPlanes = planes;
    resources.follicleMat.clippingPlanes = planes;
    resources.corpusMat.clippingPlanes = planes;
    resources.oocyteMat.clippingPlanes = planes;
    resources.endoMat.clippingPlanes = planes;
  }, [clippingEnabled, resources]);

  useEffect(() => {
    return () => {
      resources.tubeGeo.dispose();
      resources.tubeMat.dispose();
      resources.follicleGeo.dispose();
      resources.follicleMat.dispose();
      resources.corpusGeo.dispose();
      resources.corpusMat.dispose();
      resources.oocyteGeo.dispose();
      resources.oocyteMat.dispose();
      resources.endoGeo.dispose();
      resources.endoMat.dispose();
    };
  }, [resources]);

  useFrame(() => {
    if (!showReproHormoneOverlay) return;
    const rep = physiologyRuntime.reproductive;

    // 1. Follicular growth (Days 1 -> 14) on Left Ovary
    if (follicleRef.current) {
      const fScale = Math.max(0.01, rep.follicleSizeNorm);
      follicleRef.current.visible = rep.follicleSizeNorm > 0.08 && isFullPelvis;
      follicleRef.current.scale.setScalar(fScale);
    }

    // 2. Corpus Luteum prominence (Days 15 -> 27) on Left Ovary
    if (corpusLuteumRef.current) {
      const cScale = Math.max(0.01, rep.corpusLuteumNorm);
      corpusLuteumRef.current.visible = rep.corpusLuteumNorm > 0.08 && isFullPelvis;
      corpusLuteumRef.current.scale.setScalar(cScale);
    }

    // 3. Representative oocyte transit from ovary through uterine tube after ovulation (Days 14 -> 19)
    if (oocyteRef.current) {
      const showOocyte = isFullPelvis && rep.cycleDay >= 13.5 && rep.cycleDay <= 20.0;
      oocyteRef.current.visible = showOocyte;
      if (showOocyte) {
        const u = Math.max(0, Math.min(1, (rep.cycleDay - 13.5) / 6.5));
        resources.oocyteCurve.getPoint(u, _pos);
        oocyteRef.current.position.copy(_pos);
        oocyteRef.current.scale.setScalar(0.9 + 0.5 * rep.ovulationPulse);
      }
    }

    // 4. Endometrial thickening & menstrual shedding halo
    if (endometriumRef.current) {
      const thick = 0.55 + 0.85 * rep.endometriumThicknessNorm;
      endometriumRef.current.scale.set(thick, thick, thick);
      resources.endoMat.opacity = 0.25 + 0.45 * rep.endometriumThicknessNorm;
    }
  });

  if (!showReproHormoneOverlay) return null;

  return (
    <group name="reproductive-cycle-overlay">
      {isFullPelvis && (
        <>
          <mesh geometry={resources.tubeGeo} material={resources.tubeMat} renderOrder={3} />
          <mesh
            ref={follicleRef}
            geometry={resources.follicleGeo}
            material={resources.follicleMat}
            position={[LEFT_OVARY_POS.x + 0.008, LEFT_OVARY_POS.y + 0.006, LEFT_OVARY_POS.z + 0.006]}
            renderOrder={4}
          />
          <mesh
            ref={corpusLuteumRef}
            geometry={resources.corpusGeo}
            material={resources.corpusMat}
            position={[LEFT_OVARY_POS.x + 0.008, LEFT_OVARY_POS.y + 0.006, LEFT_OVARY_POS.z + 0.006]}
            visible={false}
            renderOrder={4}
          />
          <mesh
            ref={oocyteRef}
            geometry={resources.oocyteGeo}
            material={resources.oocyteMat}
            visible={false}
            renderOrder={5}
          />
        </>
      )}
      <mesh
        ref={endometriumRef}
        geometry={resources.endoGeo}
        material={resources.endoMat}
        position={isFullPelvis ? [UTERUS_BODY_POS.x, UTERUS_BODY_POS.y, UTERUS_BODY_POS.z] : [0, 0, 0]}
        renderOrder={4}
      />
    </group>
  );
}
