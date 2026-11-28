import * as THREE from 'three';
import { ProceduralTextureSet } from './textures';

export type FinishId = 'ivory' | 'gold' | 'obsidian' | 'ruby';

export interface DieFinishMeta {
  id: FinishId;
  label: string;
  swatchColor: string;
  accentColor: string;
}

export const DIE_FINISHES: DieFinishMeta[] = [
  { id: 'ivory', label: 'Marfim Polido', swatchColor: '#efe9dc', accentColor: '#b91c1c' },
  { id: 'gold', label: 'Ouro Escovado', swatchColor: '#d4a84f', accentColor: '#181a20' },
  { id: 'obsidian', label: 'Obsidiana Fosca', swatchColor: '#1f232c', accentColor: '#e2b857' },
  { id: 'ruby', label: 'Rubi Translúcido', swatchColor: '#9f1239', accentColor: '#f8fafc' },
];

export interface DieMaterialSet {
  body: THREE.MeshPhysicalMaterial;
  faceBezel: THREE.MeshStandardMaterial;
  pipSocket: THREE.MeshStandardMaterial;
  pipInlay: THREE.MeshPhysicalMaterial;
  aceInlay: THREE.MeshPhysicalMaterial;
  coreBrass: THREE.MeshPhysicalMaterial;
  trayAluminum: THREE.MeshStandardMaterial;
  trayFelt: THREE.MeshStandardMaterial;
  applyFinish: (finish: FinishId, isSoftwareGl: boolean) => void;
  setExplodeOpacity: (explode: number, finish: FinishId, isSoftwareGl: boolean) => void;
  dispose: () => void;
}

export function createDieMaterialSet(
  textures: ProceduralTextureSet,
  initialFinish: FinishId,
  isSoftwareGl: boolean
): DieMaterialSet {
  const body = new THREE.MeshPhysicalMaterial({
    color: 0xf2ede2,
    roughness: 0.2,
    metalness: 0.02,
    clearcoat: 0.9,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.15,
  });

  const faceBezel = new THREE.MeshStandardMaterial({
    color: 0xd9d1c3,
    roughness: 0.52,
    metalness: 0.38,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const pipSocket = new THREE.MeshStandardMaterial({
    color: 0x3b3834,
    roughness: 0.65,
    metalness: 0.55,
  });

  const pipInlay = new THREE.MeshPhysicalMaterial({
    color: 0x181a20,
    roughness: 0.32,
    metalness: 0.1,
    clearcoat: 0.6,
    clearcoatRoughness: 0.18,
  });

  const aceInlay = new THREE.MeshPhysicalMaterial({
    color: 0xb91c1c,
    roughness: 0.24,
    metalness: 0.15,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
  });

  const coreBrass = new THREE.MeshPhysicalMaterial({
    color: 0xd9a94e,
    roughness: 0.26,
    roughnessMap: textures.brushedRoughness,
    metalness: 0.94,
    anisotropy: 0.75,
    clearcoat: 0.25,
    envMapIntensity: 1.25,
  });

  const trayAluminum = new THREE.MeshStandardMaterial({
    color: 0x242833,
    roughness: 0.34,
    roughnessMap: textures.brushedRoughness,
    metalness: 0.86,
    envMapIntensity: 1.1,
  });

  const trayFelt = new THREE.MeshStandardMaterial({
    map: textures.feltAlbedo,
    roughness: 0.92,
    metalness: 0.02,
    envMapIntensity: 0.35,
  });

  const applyFinish = (finish: FinishId, softwareGl: boolean) => {
    // Reset physical transmission defaults before applying specific finish
    body.transmission = 0;
    body.transparent = false;
    body.opacity = 1;
    body.thickness = 0;
    body.ior = 1.5;
    body.attenuationDistance = Infinity;
    body.anisotropy = 0;
    body.roughnessMap = null;

    if (finish === 'ivory') {
      body.color.setHex(0xf2ede2);
      body.roughness = 0.2;
      body.metalness = 0.02;
      body.clearcoat = 0.92;
      body.clearcoatRoughness = 0.08;

      faceBezel.color.setHex(0xd4cbb8);
      faceBezel.roughness = 0.55;
      faceBezel.metalness = 0.28;

      pipSocket.color.setHex(0x8c7f6c);
      pipSocket.roughness = 0.58;
      pipSocket.metalness = 0.45;

      pipInlay.color.setHex(0x16181f);
      pipInlay.roughness = 0.35;
      pipInlay.metalness = 0.12;

      aceInlay.color.setHex(0xb91c1c);
      aceInlay.roughness = 0.24;
      aceInlay.metalness = 0.15;
    } else if (finish === 'gold') {
      body.color.setHex(0xd6aa4f);
      body.roughness = 0.18;
      body.roughnessMap = textures.brushedRoughness;
      body.metalness = 0.95;
      body.anisotropy = 0.82;
      body.clearcoat = 0.22;
      body.clearcoatRoughness = 0.18;

      faceBezel.color.setHex(0x7d612a);
      faceBezel.roughness = 0.52;
      faceBezel.metalness = 0.72;

      pipSocket.color.setHex(0x2d2414);
      pipSocket.roughness = 0.6;
      pipSocket.metalness = 0.5;

      pipInlay.color.setHex(0x13151b);
      pipInlay.roughness = 0.38;
      pipInlay.metalness = 0.25;

      aceInlay.color.setHex(0x111318);
      aceInlay.roughness = 0.28;
      aceInlay.metalness = 0.35;
    } else if (finish === 'obsidian') {
      body.color.setHex(0x1d212a);
      body.roughness = 0.48;
      body.metalness = 0.14;
      body.clearcoat = 0.32;
      body.clearcoatRoughness = 0.28;

      faceBezel.color.setHex(0x363d4d);
      faceBezel.roughness = 0.28;
      faceBezel.metalness = 0.68;

      pipSocket.color.setHex(0x635027);
      pipSocket.roughness = 0.45;
      pipSocket.metalness = 0.78;

      pipInlay.color.setHex(0xe2b857);
      pipInlay.roughness = 0.2;
      pipInlay.metalness = 0.92;

      aceInlay.color.setHex(0xf59e0b);
      aceInlay.roughness = 0.18;
      aceInlay.metalness = 0.94;
    } else if (finish === 'ruby') {
      body.color.setHex(0xbe123c);
      body.roughness = 0.1;
      body.metalness = 0.0;
      body.clearcoat = 1.0;
      body.clearcoatRoughness = 0.05;
      body.ior = 1.56;
      body.thickness = 1.8;
      body.attenuationColor.setHex(0x9f1239);
      body.attenuationDistance = 1.5;

      if (softwareGl) {
        body.transmission = 0;
        body.transparent = true;
        body.opacity = 0.78;
      } else {
        body.transmission = 0.86;
        body.transparent = true;
        body.opacity = 1;
      }

      faceBezel.color.setHex(0xfda4af);
      faceBezel.roughness = 0.35;
      faceBezel.metalness = 0.45;

      pipSocket.color.setHex(0x881337);
      pipSocket.roughness = 0.55;
      pipSocket.metalness = 0.35;

      pipInlay.color.setHex(0xf8fafc);
      pipInlay.roughness = 0.26;
      pipInlay.metalness = 0.22;

      aceInlay.color.setHex(0xfef3c7);
      aceInlay.roughness = 0.2;
      aceInlay.metalness = 0.75;
    }

    body.needsUpdate = true;
    faceBezel.needsUpdate = true;
    pipSocket.needsUpdate = true;
    pipInlay.needsUpdate = true;
    aceInlay.needsUpdate = true;
  };

  const setExplodeOpacity = (explode: number, finish: FinishId, softwareGl: boolean) => {
    const t = THREE.MathUtils.clamp(explode, 0, 1);
    if (finish === 'ruby') {
      const baseOp = softwareGl ? 0.78 : 1;
      body.transparent = true;
      body.opacity = THREE.MathUtils.lerp(baseOp, 0.24, t);
      body.depthWrite = t < 0.05 && !softwareGl;
    } else if (t > 0.01) {
      body.transparent = true;
      body.opacity = THREE.MathUtils.lerp(1, 0.22, t);
      body.depthWrite = false;
    } else {
      body.transparent = false;
      body.opacity = 1;
      body.depthWrite = true;
    }
  };

  applyFinish(initialFinish, isSoftwareGl);

  return {
    body,
    faceBezel,
    pipSocket,
    pipInlay,
    aceInlay,
    coreBrass,
    trayAluminum,
    trayFelt,
    applyFinish,
    setExplodeOpacity,
    dispose: () => {
      body.dispose();
      faceBezel.dispose();
      pipSocket.dispose();
      pipInlay.dispose();
      aceInlay.dispose();
      coreBrass.dispose();
      trayAluminum.dispose();
      trayFelt.dispose();
    },
  };
}
