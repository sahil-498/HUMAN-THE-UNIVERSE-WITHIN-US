import { useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { useMicroStore } from '../../../store/useMicroStore';
import { useNarrativeStore } from '../../../store/useNarrativeStore';
import { useObservatoryStore } from '../../../store/useObservatoryStore';
import { useSelectionStore } from '../../../store/useSelectionStore';

interface HistologyAnnotationPin {
  id: string;
  label: string;
  position: [number, number, number];
  colorHex: number;
}

const HISTOLOGY_PINS_TRANSVERSE: readonly HistologyAnnotationPin[] = [
  { id: 'MICRO_TISSUE_FASCICLE', label: 'Cardiomyocyte Fascicles (TNNI3+)', position: [-1.1, 1.35, 0.16], colorHex: 0x5eead4 },
  { id: 'MICRO_TISSUE_INTERSTITIUM', label: 'Endomysial Interstitium & Capillaries', position: [1.45, -0.65, 0.16], colorHex: 0xeab86a },
  { id: 'MICRO_TISSUE_SARCOMERE', label: 'Troponin I Sarcomeric Cytoplasm', position: [-0.85, -1.65, 0.16], colorHex: 0xa78bfa },
];

const HISTOLOGY_PINS_LONGITUDINAL: readonly HistologyAnnotationPin[] = [
  { id: 'MICRO_TISSUE_FASCICLE', label: 'Longitudinal Cardiac Muscle Fibers', position: [-0.4, 0.65, 0.16], colorHex: 0x5eead4 },
  { id: 'MICRO_TISSUE_INTERSTITIUM', label: 'Perimysial Connective Tissue & Vessels', position: [-0.55, 2.55, 0.16], colorHex: 0xeab86a },
  { id: 'MICRO_TISSUE_SARCOMERE', label: 'TNNI3+ Striated Sarcomeres', position: [1.35, 0.45, 0.16], colorHex: 0xa78bfa },
];

function selectTissueFeature(structureId: string, label: string): void {
  const ui = useObservatoryStore.getState();
  if (ui.experienceView === 'hero') {
    useNarrativeStore.getState().enterFreeInspect();
  }
  useSelectionStore.getState().selectStructure(structureId, label);
  if (ui.viewportWidth < 1024) {
    ui.setMobileSheet('inspector', 'half');
  } else if (!ui.focusMode) {
    ui.setRightInspectorOpen(true);
  }
}

/**
 * P2 — Source-Backed Cardiac Muscle Tissue Stage (`1 unit = 100 µm`, 10 units = 1.0 mm TMA core):
 * Displays real experimental 2D immunohistochemistry (IHC) microscopy of normal adult human
 * heart muscle stained for Cardiac Troponin I (TNNI3) from the Human Protein Atlas (CC-BY-4.0):
 * - Transverse TMA Core: CAB009349 (Patient 2521, Male 45y)
 * - Longitudinal Fibers: HPA046428 (Patient 3731, Male 37y)
 *
 * Presented honestly on a calibrated optical glass microscopy slide plane — NEVER fabricated
 * into an artificial 3D volumetric extrusion.
 */
export function CardiacTissueScene() {
  const { gl } = useThree();
  const variant = useMicroStore((s) => s.tissueSlideVariant);
  const showAnnotations = useMicroStore((s) => s.tissueShowAnnotations);
  const selectedId = useSelectionStore((s) => s.selectedStructureId);

  const [texture, setTexture] = useState<THREE.Texture | null>(null);

  const imageUrl =
    variant === 'transverse-core'
      ? '/assets/tissue/hpa-cardiac-myocardium-tnni3.jpg'
      : '/assets/tissue/hpa-cardiac-myocardium-longitudinal.jpg';

  useEffect(() => {
    let cancelled = false;
    const loader = new THREE.TextureLoader();
    let loadedTex: THREE.Texture | null = null;

    loader.load(
      imageUrl,
      (tex) => {
        if (cancelled) {
          tex.dispose();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
        tex.needsUpdate = true;
        loadedTex = tex;
        setTexture(tex);
      },
      undefined,
      () => {
        if (!cancelled) setTexture(null);
      },
    );

    return () => {
      cancelled = true;
      if (loadedTex) {
        loadedTex.dispose();
      }
    };
  }, [imageUrl, gl]);

  const resources = useMemo(() => {
    // 10 × 10 units where 1 unit = 100 µm => exact 1.0 mm (1,000 µm) HPA tissue microarray core width
    const slidePlaneGeo = new THREE.PlaneGeometry(10.0, 10.0);
    const glassBezelGeo = new THREE.BoxGeometry(10.7, 10.7, 0.16);
    const pinRingGeo = new THREE.RingGeometry(0.18, 0.28, 24);
    const pinCoreGeo = new THREE.CircleGeometry(0.11, 16);

    const glassBezelMat = new THREE.MeshPhysicalMaterial({
      color: 0x161c24,
      roughness: 0.24,
      metalness: 0.28,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
    });

    return {
      slidePlaneGeo,
      glassBezelGeo,
      pinRingGeo,
      pinCoreGeo,
      glassBezelMat,
    };
  }, []);

  useEffect(() => {
    return () => {
      resources.slidePlaneGeo.dispose();
      resources.glassBezelGeo.dispose();
      resources.pinRingGeo.dispose();
      resources.pinCoreGeo.dispose();
      resources.glassBezelMat.dispose();
    };
  }, [resources]);

  const pins =
    variant === 'transverse-core' ? HISTOLOGY_PINS_TRANSVERSE : HISTOLOGY_PINS_LONGITUDINAL;

  const hoverHandlers = (id: string) => ({
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      gl.domElement.style.cursor = 'pointer';
      useSelectionStore.getState().setHoveredStructure(id);
    },
    onPointerOut: () => {
      gl.domElement.style.cursor = 'grab';
      useSelectionStore.getState().setHoveredStructure(null);
    },
  });

  return (
    <group name="micro-scene-cardiac-tissue">
      {/* Calibrated Dark-Field Optical Slide Mount */}
      <mesh
        geometry={resources.glassBezelGeo}
        material={resources.glassBezelMat}
        position={[0, 0, -0.09]}
      />

      {/* Experimental 2D Immunohistochemistry Microscopy Plane (HPA CC-BY-4.0) */}
      <mesh
        geometry={resources.slidePlaneGeo}
        position={[0, 0, 0.01]}
        onClick={(e) => {
          e.stopPropagation();
          selectTissueFeature('UBERON_0001133', 'Cardiac Muscle Tissue (Myocardium)');
        }}
        {...hoverHandlers('UBERON_0001133')}
      >
        <meshStandardMaterial
          key={texture ? imageUrl : 'loading'}
          map={texture}
          emissive={texture ? 0xffffff : 0x000000}
          emissiveMap={texture}
          emissiveIntensity={texture ? 0.32 : 0}
          color={texture ? 0xffffff : 0x2a2d36}
          roughness={0.62}
          metalness={0.0}
        />
      </mesh>

      {/* Selectable Histological Region Markers */}
      {showAnnotations &&
        pins.map((pin) => {
          const isSelected = selectedId === pin.id;
          return (
            <group key={pin.id} position={pin.position}>
              <mesh
                geometry={resources.pinRingGeo}
                scale={isSelected ? 1.35 : 1.0}
                onClick={(e) => {
                  e.stopPropagation();
                  selectTissueFeature(pin.id, pin.label);
                }}
                {...hoverHandlers(pin.id)}
              >
                <meshBasicMaterial color={pin.colorHex} side={THREE.DoubleSide} />
              </mesh>
              <mesh
                geometry={resources.pinCoreGeo}
                position={[0, 0, 0.01]}
                onClick={(e) => {
                  e.stopPropagation();
                  selectTissueFeature(pin.id, pin.label);
                }}
                {...hoverHandlers(pin.id)}
              >
                <meshBasicMaterial color={0x050608} side={THREE.DoubleSide} />
              </mesh>
            </group>
          );
        })}
    </group>
  );
}
