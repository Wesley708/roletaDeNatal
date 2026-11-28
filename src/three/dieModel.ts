import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { DieMaterialSet } from './materials';
import { ProceduralTextureSet } from './textures';

export type DieFaceValue = 1 | 2 | 3 | 4 | 5 | 6;

interface FaceDefinition {
  value: DieFaceValue;
  normal: THREE.Vector3;
  uAxis: THREE.Vector3;
  vAxis: THREE.Vector3;
  /** Quaternion that rotates this face's normal onto +Y (0, 1, 0) */
  topQuaternion: THREE.Quaternion;
}

const UP = new THREE.Vector3(0, 1, 0);

function makeFaceDef(
  value: DieFaceValue,
  nx: number,
  ny: number,
  nz: number,
  ux: number,
  uy: number,
  uz: number,
  vx: number,
  vy: number,
  vz: number
): FaceDefinition {
  const normal = new THREE.Vector3(nx, ny, nz).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(normal, UP);
  return {
    value,
    normal,
    uAxis: new THREE.Vector3(ux, uy, uz).normalize(),
    vAxis: new THREE.Vector3(vx, vy, vz).normalize(),
    topQuaternion: q,
  };
}

// Standard opposing-faces-sum-to-7 layout:
// 1 (+Y) <-> 6 (-Y), 2 (+Z) <-> 5 (-Z), 3 (+X) <-> 4 (-X)
export const DIE_FACES: FaceDefinition[] = [
  makeFaceDef(1, 0, 1, 0, 1, 0, 0, 0, 0, -1),
  makeFaceDef(6, 0, -1, 0, 1, 0, 0, 0, 0, 1),
  makeFaceDef(2, 0, 0, 1, 1, 0, 0, 0, 1, 0),
  makeFaceDef(5, 0, 0, -1, -1, 0, 0, 0, 1, 0),
  makeFaceDef(3, 1, 0, 0, 0, 0, -1, 0, 1, 0),
  makeFaceDef(4, -1, 0, 0, 0, 0, 1, 0, 1, 0),
];

const PIP_LAYOUT: Record<DieFaceValue, Array<[number, number]>> = {
  1: [[0, 0]],
  2: [
    [-0.46, 0.46],
    [0.46, -0.46],
  ],
  3: [
    [-0.46, 0.46],
    [0, 0],
    [0.46, -0.46],
  ],
  4: [
    [-0.46, 0.46],
    [0.46, 0.46],
    [-0.46, -0.46],
    [0.46, -0.46],
  ],
  5: [
    [-0.46, 0.46],
    [0.46, 0.46],
    [0, 0],
    [-0.46, -0.46],
    [0.46, -0.46],
  ],
  6: [
    [-0.46, 0.5],
    [0.46, 0.5],
    [-0.46, 0],
    [0.46, 0],
    [-0.46, -0.5],
    [0.46, -0.5],
  ],
};

export interface FaceExplosionPart {
  group: THREE.Group;
  normal: THREE.Vector3;
}

export interface DieRig {
  /** Root container placed at tray center, handles bounce height Y and X/Z slide */
  dieRoot: THREE.Group;
  /** Exportable die geometry group (body + core + bezels + 21 pips) */
  dieAssembly: THREE.Group;
  /** Grounded studio tray with felt pad and machined aluminum bezel */
  trayGroup: THREE.Group;
  /** Soft radial contact shadow mesh positioned on the felt surface */
  contactShadow: THREE.Mesh;
  /** Per-face sub-groups animated outward during exploded view */
  faceParts: FaceExplosionPart[];
  /** Internal brass counterweight core */
  coreGroup: THREE.Group;
  /** Set exploded separation amount [0..1] */
  setExplodeAmount: (amount: number) => void;
  /** Dispose all geometries */
  dispose: () => void;
}

function createSquircleBezelShape(halfSize: number, cornerRadius: number): THREE.Shape {
  const s = new THREE.Shape();
  const r = cornerRadius;
  const h = halfSize;
  s.moveTo(-h + r, -h);
  s.lineTo(h - r, -h);
  s.quadraticCurveTo(h, -h, h, -h + r);
  s.lineTo(h, h - r);
  s.quadraticCurveTo(h, h, h - r, h);
  s.lineTo(-h + r, h);
  s.quadraticCurveTo(-h, h, -h, h - r);
  s.lineTo(-h, -h + r);
  s.quadraticCurveTo(-h, -h, -h + r, -h);

  const innerH = halfSize - 0.045;
  const innerR = Math.max(0.05, cornerRadius - 0.03);
  const hole = new THREE.Path();
  hole.moveTo(-innerH + innerR, -innerH);
  hole.lineTo(innerH - innerR, -innerH);
  hole.quadraticCurveTo(innerH, -innerH, innerH, -innerH + innerR);
  hole.lineTo(innerH, innerH - innerR);
  hole.quadraticCurveTo(innerH, innerH, innerH - innerR, innerH);
  hole.lineTo(-innerH + innerR, innerH);
  hole.quadraticCurveTo(-innerH, innerH, -innerH, innerH - innerR);
  hole.lineTo(-innerH, -innerH + innerR);
  hole.quadraticCurveTo(-innerH, -innerH, -innerH + innerR, -innerH);
  s.holes.push(hole);

  return s;
}

export function buildDieRig(
  materials: DieMaterialSet,
  textures: ProceduralTextureSet
): DieRig {
  const disposableGeometries: THREE.BufferGeometry[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeometries.push(g);
    return g;
  };

  // 1. Grounded Studio Dice Tray (y = 0 bottom-center pivot)
  const trayGroup = new THREE.Group();
  trayGroup.name = 'StudioTray';

  const rimPoints = [
    new THREE.Vector2(3.15, 0.0),
    new THREE.Vector2(3.65, 0.0),
    new THREE.Vector2(3.72, 0.08),
    new THREE.Vector2(3.7, 0.24),
    new THREE.Vector2(3.52, 0.3),
    new THREE.Vector2(3.38, 0.28),
    new THREE.Vector2(3.26, 0.04),
    new THREE.Vector2(3.15, 0.02),
  ];
  const rimGeo = trackGeo(new THREE.LatheGeometry(rimPoints, 72));
  rimGeo.computeTangents();
  const rimMesh = new THREE.Mesh(rimGeo, materials.trayAluminum);
  rimMesh.castShadow = true;
  rimMesh.receiveShadow = true;
  trayGroup.add(rimMesh);

  // Recessed felt pad sitting cleanly at y = 0.02
  const feltGeo = trackGeo(new THREE.CylinderGeometry(3.28, 3.28, 0.02, 72));
  const feltMesh = new THREE.Mesh(feltGeo, materials.trayFelt);
  feltMesh.position.y = 0.01; // top surface sits at y = 0.02
  feltMesh.receiveShadow = true;
  trayGroup.add(feltMesh);

  // Soft radial contact shadow plane directly above felt (y = 0.024)
  const contactShadowGeo = trackGeo(new THREE.PlaneGeometry(3.6, 3.6));
  const contactShadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    depthWrite: false,
    opacity: 0.56,
  });
  const contactShadow = new THREE.Mesh(contactShadowGeo, contactShadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.024;
  trayGroup.add(contactShadow);

  // 2. Multi-Part Die Assembly
  const dieRoot = new THREE.Group();
  dieRoot.name = 'DieRoot';
  dieRoot.position.set(0, 1.02, 0); // Bottom of die rests flush at y = 0.02

  const dieAssembly = new THREE.Group();
  dieAssembly.name = 'Dado_3D_Montagem';
  dieRoot.add(dieAssembly);

  // Part A: Primary beveled rounded-cube body
  const bodyGeo = trackGeo(new RoundedBoxGeometry(2, 2, 2, 6, 0.24));
  bodyGeo.computeTangents();
  const bodyMesh = new THREE.Mesh(bodyGeo, materials.body);
  bodyMesh.name = 'Corpo_Dado';
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  dieAssembly.add(bodyMesh);

  // Part B: Internal machined brass counterweight core (3-part Lathe + collar + pin)
  const coreGroup = new THREE.Group();
  coreGroup.name = 'Nucleo_Contrapeso';

  const coreProfile = [
    new THREE.Vector2(0.0, -0.52),
    new THREE.Vector2(0.28, -0.52),
    new THREE.Vector2(0.42, -0.34),
    new THREE.Vector2(0.42, -0.14),
    new THREE.Vector2(0.5, -0.1),
    new THREE.Vector2(0.5, 0.1),
    new THREE.Vector2(0.42, 0.14),
    new THREE.Vector2(0.42, 0.34),
    new THREE.Vector2(0.28, 0.52),
    new THREE.Vector2(0.0, 0.52),
  ];
  const coreGeo = trackGeo(new THREE.LatheGeometry(coreProfile, 40));
  coreGeo.computeTangents();
  const coreMesh = new THREE.Mesh(coreGeo, materials.coreBrass);
  coreMesh.castShadow = true;
  coreGroup.add(coreMesh);

  const collarGeo = trackGeo(new THREE.TorusGeometry(0.52, 0.035, 16, 48));
  const collarMesh = new THREE.Mesh(collarGeo, materials.faceBezel);
  collarMesh.rotation.x = Math.PI / 2;
  coreGroup.add(collarMesh);

  const axisPinGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 1.32, 24));
  const axisPinMesh = new THREE.Mesh(axisPinGeo, materials.pipSocket);
  coreGroup.add(axisPinMesh);

  dieAssembly.add(coreGroup);

  // Shared geometries for face bezels and 21 pips
  const bezelShape = createSquircleBezelShape(0.76, 0.14);
  const bezelGeo = trackGeo(
    new THREE.ExtrudeGeometry(bezelShape, {
      depth: 0.012,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 2,
    })
  );
  bezelGeo.center();

  const stdSocketGeo = trackGeo(new THREE.TorusGeometry(0.145, 0.022, 12, 28));
  const aceSocketGeo = trackGeo(new THREE.TorusGeometry(0.225, 0.028, 14, 36));
  const stdPipGeo = trackGeo(new THREE.SphereGeometry(0.138, 24, 16));
  const acePipGeo = trackGeo(new THREE.SphereGeometry(0.212, 28, 20));

  const faceParts: FaceExplosionPart[] = [];
  const zAxis = new THREE.Vector3(0, 0, 1);

  for (const face of DIE_FACES) {
    const faceGroup = new THREE.Group();
    faceGroup.name = `Face_${face.value}`;

    // Orient faceGroup so its local +Z points along face.normal
    const faceMatrix = new THREE.Matrix4().makeBasis(face.uAxis, face.vAxis, face.normal);
    const faceQuat = new THREE.Quaternion().setFromRotationMatrix(faceMatrix);
    faceGroup.quaternion.copy(faceQuat);

    // Beveled face bezel frame sitting flush at surface (local z = 1.002)
    const bezelMesh = new THREE.Mesh(bezelGeo, materials.faceBezel);
    bezelMesh.position.z = 1.002;
    bezelMesh.castShadow = false;
    bezelMesh.receiveShadow = true;
    faceGroup.add(bezelMesh);

    const isAce = face.value === 1;
    const socketGeo = isAce ? aceSocketGeo : stdSocketGeo;
    const pipGeo = isAce ? acePipGeo : stdPipGeo;
    const pipMat = isAce ? materials.aceInlay : materials.pipInlay;

    for (const [u, v] of PIP_LAYOUT[face.value]) {
      // Machined socket ring
      const socket = new THREE.Mesh(socketGeo, materials.pipSocket);
      socket.position.set(u, v, 0.998);
      faceGroup.add(socket);

      // Domed/inlaid pip sphere flattened slightly along normal (local z)
      const pip = new THREE.Mesh(pipGeo, pipMat);
      pip.position.set(u, v, 0.988);
      pip.scale.set(1, 1, 0.34);
      pip.castShadow = true;
      faceGroup.add(pip);
    }

    // Keep reference to zAxis unused warning clean
    void zAxis;

    dieAssembly.add(faceGroup);
    faceParts.push({
      group: faceGroup,
      normal: face.normal.clone(),
    });
  }

  const setExplodeAmount = (amount: number) => {
    const offset = THREE.MathUtils.clamp(amount, 0, 1) * 0.92;
    for (const part of faceParts) {
      part.group.position.copy(part.normal).multiplyScalar(offset);
    }
    const coreScale = 1 + THREE.MathUtils.clamp(amount, 0, 1) * 0.12;
    coreGroup.scale.setScalar(coreScale);
  };

  return {
    dieRoot,
    dieAssembly,
    trayGroup,
    contactShadow,
    faceParts,
    coreGroup,
    setExplodeAmount,
    dispose: () => {
      disposableGeometries.forEach((g) => g.dispose());
      contactShadowMat.dispose();
    },
  };
}
