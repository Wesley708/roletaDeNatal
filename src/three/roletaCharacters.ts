import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export interface SharedSceneMaterials {
  walnut: THREE.MeshStandardMaterial;
  bark: THREE.MeshStandardMaterial;
  stumpTop: THREE.MeshStandardMaterial;
  brass: THREE.MeshPhysicalMaterial;
  snow: THREE.MeshStandardMaterial;
  candyStripe: THREE.MeshPhysicalMaterial;
  pineGreen: THREE.MeshStandardMaterial;
  elfGreen: THREE.MeshStandardMaterial;
  festiveRed: THREE.MeshPhysicalMaterial;
  skin: THREE.MeshStandardMaterial;
  darkCoal: THREE.MeshStandardMaterial;
  furWhite: THREE.MeshStandardMaterial;
  reindeerBrown: THREE.MeshStandardMaterial;
  reindeerCream: THREE.MeshStandardMaterial;
  antlerBone: THREE.MeshStandardMaterial;
  ribbonGreen: THREE.MeshStandardMaterial;
  carrotOrange: THREE.MeshStandardMaterial;
  goldStar: THREE.MeshPhysicalMaterial;
  ornamentGlows: THREE.MeshStandardMaterial[];
  lampGlass: THREE.MeshStandardMaterial;
  castIron: THREE.MeshStandardMaterial;
}

export type ElfRole = 'spinner' | 'stump' | 'ground' | 'drum' | 'cabin' | 'fire';

export interface ReindeerLegRig {
  upper: THREE.Group;
  lower: THREE.Group;
}

export interface AnimatedActor {
  group: THREE.Group;
  baseY: number;
  baseRotY?: number;
  phase: number;
  kind: 'elf' | 'reindeer' | 'snowman' | 'fox' | 'bunny' | 'owl';
  elfRole?: ElfRole;
  torsoGroup?: THREE.Group;
  headGroup?: THREE.Group;
  leftArm?: THREE.Group;
  rightArm?: THREE.Group;
  cheerWeight?: number;
  extraBounce?: number;
  // Articulated reindeer rig & autonomous wandering state
  bodyGroup?: THREE.Group;
  neckGroup?: THREE.Group;
  tailGroup?: THREE.Group;
  leftEar?: THREE.Group;
  rightEar?: THREE.Group;
  legs?: {
    fl: ReindeerLegRig;
    fr: ReindeerLegRig;
    bl: ReindeerLegRig;
    br: ReindeerLegRig;
  };
  wanderWaypoints?: Array<[number, number]>;
  wanderIndex?: number;
  wanderState?: 'idle' | 'walk';
  wanderTimer?: number;
  walkSpeed?: number;
  gaitPhase?: number;
  idleMode?: 'look' | 'graze' | 'shake';
  // Articulated wildlife rigs (fox, bunny, owl)
  leftWing?: THREE.Group;
  rightWing?: THREE.Group;
  noseGroup?: THREE.Group;
  frontPaws?: THREE.Group;
}

function createFacetedTreeStarGeometry(
  outerR = 0.25,
  innerR = 0.088,
  depth = 0.088
): THREE.BufferGeometry {
  // Upright 3D faceted Bethlehem-style star (point 0 straight UP at +PI/2)
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const ang = (i / 10) * Math.PI * 2 + Math.PI / 2;
    pts.push([Math.cos(ang) * r, Math.sin(ang) * r]);
  }

  const pos: number[] = [];
  const uv: number[] = [];
  const pushTri = (
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    cx: number,
    cy: number,
    cz: number
  ) => {
    pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    uv.push(0.5, 0.5, 0.5, 0.5, 0.5, 0.5);
  };

  for (let i = 0; i < 10; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % 10];
    // Front (+Z) diamond facets
    pushTri(0, 0, depth, x0, y0, 0, x1, y1, 0);
    // Back (-Z) diamond facets
    pushTri(0, 0, -depth, x1, y1, 0, x0, y0, 0);
  }

  const starMeshGeo = new THREE.BufferGeometry();
  starMeshGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  starMeshGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  starMeshGeo.computeVertexNormals();
  starMeshGeo.translate(0, 5.47, 0);

  // Turned brass finial collar seating the star cleanly onto the tree peak
  const finialProfile = [
    new THREE.Vector2(0.0, 5.14),
    new THREE.Vector2(0.068, 5.16),
    new THREE.Vector2(0.036, 5.23),
    new THREE.Vector2(0.056, 5.29),
    new THREE.Vector2(0.024, 5.36),
    new THREE.Vector2(0.0, 5.4),
  ];
  const finialGeo = new THREE.LatheGeometry(finialProfile, 20);

  return toMergedNonIndexed([starMeshGeo, finialGeo]);
}

function createTaperedCurveGeometry(
  curve: THREE.Curve<THREE.Vector3>,
  tubularSegments: number,
  radialSegments: number,
  radiusFn: (t: number) => number,
  capEnds = true
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    const p = curve.getPointAt(t);
    const r = Math.max(0.002, radiusFn(t));
    const N = frames.normals[i];
    const B = frames.binormals[i];

    for (let j = 0; j <= radialSegments; j++) {
      const v = (j / radialSegments) * Math.PI * 2;
      const sin = Math.sin(v);
      const cos = -Math.cos(v);

      const vx = p.x + r * (cos * N.x + sin * B.x);
      const vy = p.y + r * (cos * N.y + sin * B.y);
      const vz = p.z + r * (cos * N.z + sin * B.z);
      positions.push(vx, vy, vz);
      uvs.push(j / radialSegments, t);
    }
  }

  const stride = radialSegments + 1;
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  if (capEnds) {
    const startP = curve.getPointAt(0);
    const startCenterIdx = positions.length / 3;
    positions.push(startP.x, startP.y, startP.z);
    uvs.push(0.5, 0);
    for (let j = 0; j < radialSegments; j++) {
      indices.push(startCenterIdx, j + 1, j);
    }

    const endP = curve.getPointAt(1);
    const endCenterIdx = positions.length / 3;
    positions.push(endP.x, endP.y, endP.z);
    uvs.push(0.5, 1);
    const lastRing = tubularSegments * stride;
    for (let j = 0; j < radialSegments; j++) {
      indices.push(endCenterIdx, lastRing + j, lastRing + j + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createBeltBuckleGeometry(): THREE.ExtrudeGeometry {
  const outer = new THREE.Shape();
  const w = 0.072;
  const h = 0.056;
  const r = 0.014;
  outer.moveTo(-w + r, -h);
  outer.lineTo(w - r, -h);
  outer.quadraticCurveTo(w, -h, w, -h + r);
  outer.lineTo(w, h - r);
  outer.quadraticCurveTo(w, h, w - r, h);
  outer.lineTo(-w + r, h);
  outer.quadraticCurveTo(-w, h, -w, h - r);
  outer.lineTo(-w, -h + r);
  outer.quadraticCurveTo(-w, -h, -w + r, -h);

  const hole = new THREE.Path();
  const iw = 0.044;
  const ih = 0.032;
  hole.moveTo(-iw, -ih);
  hole.lineTo(-iw, ih);
  hole.lineTo(iw, ih);
  hole.lineTo(iw, -ih);
  hole.closePath();
  outer.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(outer, {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 3,
  });
  geo.center();
  return geo;
}

export function createElf(
  mats: SharedSceneMaterials,
  opts: { withBeard?: boolean; hatGreen?: boolean; wavePose?: boolean } = {}
): {
  group: THREE.Group;
  torsoGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
} {
  const group = new THREE.Group();
  const hatMat = opts.hatGreen ? mats.elfGreen : mats.festiveRed;

  // 1. Sculpted Tapered Legs & Curled-Toe Elf Boots (grounded flush at y = 0)
  const bootCuffProfile = [
    new THREE.Vector2(0.068, 0.0),
    new THREE.Vector2(0.095, 0.025),
    new THREE.Vector2(0.088, 0.075),
    new THREE.Vector2(0.066, 0.09),
  ];
  const bootCuffGeo = new THREE.LatheGeometry(bootCuffProfile, 28);

  for (const side of [-1, 1]) {
    const legAnchor = new THREE.Group();
    legAnchor.position.set(side * 0.135, 0, 0);
    legAnchor.rotation.y = side * 0.14;
    group.add(legAnchor);

    // Tapered stocking leg
    const legCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.48, 0),
      new THREE.Vector3(0, 0.31, 0.018),
      new THREE.Vector3(0, 0.13, 0),
    ]);
    const legMesh = new THREE.Mesh(
      createTaperedCurveGeometry(legCurve, 20, 24, (t) => THREE.MathUtils.lerp(0.084, 0.056, t)),
      mats.furWhite
    );
    legMesh.castShadow = true;
    legAnchor.add(legMesh);

    // Leather boot sole pad grounded at y = 0
    const sole = new THREE.Mesh(new THREE.CapsuleGeometry(0.074, 0.14, 12, 24), mats.walnut);
    sole.rotation.x = Math.PI / 2;
    sole.scale.set(1.0, 1.0, 0.52);
    sole.position.set(0, 0.038, 0.04);
    sole.castShadow = true;
    legAnchor.add(sole);

    // Seamless sculpted moccasin boot upper + S-curved upturned curled toe
    const bootCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.12, -0.01),
      new THREE.Vector3(0, 0.082, 0.02),
      new THREE.Vector3(0, 0.08, 0.12),
      new THREE.Vector3(0, 0.14, 0.23),
      new THREE.Vector3(0, 0.24, 0.2),
    ]);
    const bootMesh = new THREE.Mesh(
      createTaperedCurveGeometry(bootCurve, 32, 22, (t) => {
        if (t < 0.35) return THREE.MathUtils.lerp(0.072, 0.082, t / 0.35);
        return THREE.MathUtils.lerp(0.082, 0.02, (t - 0.35) / 0.65);
      }),
      mats.elfGreen
    );
    bootMesh.castShadow = true;
    legAnchor.add(bootMesh);

    // Folded boot collar cuff
    const cuff = new THREE.Mesh(bootCuffGeo, mats.elfGreen);
    cuff.position.set(0, 0.12, 0);
    legAnchor.add(cuff);

    // Gleaming brass jingle bell at toe tip
    const toeBell = new THREE.Mesh(new THREE.SphereGeometry(0.042, 20, 16), mats.brass);
    toeBell.position.set(0, 0.245, 0.192);
    legAnchor.add(toeBell);
  }

  // 2. Waist-pivoted Upper Torso Group (allows expressive bends, leans, and cheers while boots stay grounded)
  const torsoOffsetY = 0.44;
  const torsoGroup = new THREE.Group();
  torsoGroup.position.y = torsoOffsetY;
  group.add(torsoGroup);

  const coatPoints = [
    new THREE.Vector2(0.0, 0.4),
    new THREE.Vector2(0.355, 0.4),
    new THREE.Vector2(0.35, 0.48),
    new THREE.Vector2(0.305, 0.58),
    new THREE.Vector2(0.255, 0.67),
    new THREE.Vector2(0.285, 0.8),
    new THREE.Vector2(0.26, 0.94),
    new THREE.Vector2(0.15, 1.03),
    new THREE.Vector2(0.0, 1.04),
  ];
  const tunic = new THREE.Mesh(new THREE.LatheGeometry(coatPoints, 48), mats.elfGreen);
  tunic.scale.set(1.06, 1.0, 0.88);
  tunic.position.y = -torsoOffsetY;
  tunic.castShadow = true;
  tunic.receiveShadow = true;
  torsoGroup.add(tunic);

  // Fluffy rounded fur coat hem
  const furHem = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.052, 20, 48), mats.furWhite);
  furHem.rotation.x = Math.PI / 2;
  furHem.scale.set(1.06, 0.88, 1.0);
  furHem.position.y = 0.42 - torsoOffsetY;
  torsoGroup.add(furHem);

  // Front coat buttons down the chest
  for (const [by, bz] of [
    [0.77, 0.258],
    [0.86, 0.255],
    [0.95, 0.236],
  ]) {
    const btn = new THREE.Mesh(new THREE.SphereGeometry(0.026, 16, 12), mats.brass);
    btn.scale.set(1.0, 1.0, 0.65);
    btn.position.set(0, by - torsoOffsetY, bz);
    torsoGroup.add(btn);
  }

  // Tailored walnut leather belt + beveled gold buckle
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.268, 0.278, 0.088, 44), mats.walnut);
  belt.scale.set(1.06, 1.0, 0.88);
  belt.position.y = 0.67 - torsoOffsetY;
  torsoGroup.add(belt);

  const buckle = new THREE.Mesh(createBeltBuckleGeometry(), mats.brass);
  buckle.position.set(0, 0.67 - torsoOffsetY, 0.246);
  torsoGroup.add(buckle);

  // Layered Scalloped Festive Jester Collar with tiny brass bells
  const petalProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.052, 0.05),
    new THREE.Vector2(0.042, 0.13),
    new THREE.Vector2(0.016, 0.2),
    new THREE.Vector2(0.0, 0.22),
  ];
  const petalGeo = new THREE.LatheGeometry(petalProfile, 20);
  const petalCount = 8;
  for (let i = 0; i < petalCount; i++) {
    const ang = (i / petalCount) * Math.PI * 2 + Math.PI / 8;
    const petal = new THREE.Mesh(petalGeo, mats.festiveRed);
    petal.scale.set(1.1, 1.0, 0.42);
    petal.position.set(Math.sin(ang) * 0.18, 1.02 - torsoOffsetY, Math.cos(ang) * 0.155);
    petal.rotation.order = 'YXZ';
    petal.rotation.y = ang;
    petal.rotation.x = 2.28;
    torsoGroup.add(petal);

    const tipBell = new THREE.Mesh(new THREE.SphereGeometry(0.026, 14, 12), mats.brass);
    tipBell.position.set(Math.sin(ang) * 0.345, 0.88 - torsoOffsetY, Math.cos(ang) * 0.318);
    torsoGroup.add(tipBell);
  }

  const neckFur = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.045, 18, 36), mats.furWhite);
  neckFur.rotation.x = Math.PI / 2;
  neckFur.scale.set(1.05, 0.9, 1.0);
  neckFur.position.y = 1.04 - torsoOffsetY;
  torsoGroup.add(neckFur);

  // 3. Curved Tapered Arms & Sculpted Mittens with Thumbs
  const buildArm = (side: -1 | 1): THREE.Group => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.26, 0.94 - torsoOffsetY, 0.01);

    const sleeveCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.02, 0),
      new THREE.Vector3(side * 0.02, -0.14, 0.03),
      new THREE.Vector3(side * 0.01, -0.27, 0.085),
    ]);
    const sleeve = new THREE.Mesh(
      createTaperedCurveGeometry(sleeveCurve, 24, 24, (t) =>
        THREE.MathUtils.lerp(0.08, 0.068, t) + Math.pow(t, 3) * 0.012
      ),
      mats.elfGreen
    );
    sleeve.castShadow = true;
    armPivot.add(sleeve);

    const wristCuff = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.028, 16, 32), mats.furWhite);
    wristCuff.rotation.x = Math.PI / 2 - 0.35;
    wristCuff.position.set(side * 0.01, -0.275, 0.085);
    armPivot.add(wristCuff);

    const mittenGroup = new THREE.Group();
    mittenGroup.position.set(side * 0.01, -0.335, 0.115);
    mittenGroup.rotation.x = -0.35;
    armPivot.add(mittenGroup);

    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.074, 24, 18), mats.festiveRed);
    palm.scale.set(0.9, 1.18, 0.8);
    palm.castShadow = true;
    mittenGroup.add(palm);

    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.045, 8, 14), mats.festiveRed);
    thumb.position.set(-side * 0.058, 0.02, 0.035);
    thumb.rotation.z = side * 0.65;
    thumb.rotation.x = 0.4;
    mittenGroup.add(thumb);

    return armPivot;
  };

  const leftArm = buildArm(-1);
  leftArm.rotation.z = -0.36;
  leftArm.rotation.x = -0.18;
  torsoGroup.add(leftArm);

  const rightArm = buildArm(1);
  if (opts.wavePose) {
    rightArm.rotation.z = 2.15;
    rightArm.rotation.x = -0.18;
  } else {
    rightArm.rotation.z = 0.36;
    rightArm.rotation.x = -0.22;
  }
  torsoGroup.add(rightArm);

  // 4. Expressive Sculpted Head, Cheeks, Swept Ears & Sparkle Eyes
  const headGroup = new THREE.Group();
  headGroup.position.y = 1.24 - torsoOffsetY;
  torsoGroup.add(headGroup);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.245, 44, 34), mats.skin);
  head.scale.set(0.98, 0.96, 0.95);
  head.castShadow = true;
  headGroup.add(head);

  // Soft rounded jaw / lower cheeks
  const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.18, 30, 24), mats.skin);
  jaw.scale.set(1.12, 0.78, 0.92);
  jaw.position.set(0, -0.06, 0.03);
  headGroup.add(jaw);

  for (const side of [-1, 1]) {
    // Curved, swept-back pointed elf ear
    const earCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.215, 0.01, -0.01),
      new THREE.Vector3(side * 0.3, 0.04, -0.04),
      new THREE.Vector3(side * 0.38, 0.105, -0.08),
    ]);
    const ear = new THREE.Mesh(
      createTaperedCurveGeometry(earCurve, 18, 18, (t) => THREE.MathUtils.lerp(0.056, 0.008, t)),
      mats.skin
    );
    ear.scale.set(1.0, 1.05, 0.62);
    headGroup.add(ear);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.033, 20, 16), mats.darkCoal);
    eye.position.set(side * 0.088, 0.042, 0.218);
    headGroup.add(eye);

    const sparkle = new THREE.Mesh(new THREE.SphereGeometry(0.01, 12, 10), mats.furWhite);
    sparkle.position.set(side * 0.097, 0.053, 0.245);
    headGroup.add(sparkle);

    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.048, 8, 14), mats.furWhite);
    brow.rotation.z = Math.PI / 2 - side * 0.2;
    brow.position.set(side * 0.088, 0.104, 0.215);
    headGroup.add(brow);

    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.048, 18, 14), mats.festiveRed);
    cheek.scale.set(1.15, 0.65, 0.32);
    cheek.position.set(side * 0.145, -0.035, 0.198);
    headGroup.add(cheek);
  }

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.048, 22, 16), mats.festiveRed);
  nose.scale.set(1.12, 0.92, 0.98);
  nose.position.set(0, -0.005, 0.248);
  headGroup.add(nose);

  if (!opts.withBeard) {
    const smile = new THREE.Mesh(
      new THREE.TorusGeometry(0.062, 0.012, 12, 24, Math.PI * 0.72),
      mats.darkCoal
    );
    smile.position.set(0, -0.065, 0.218);
    smile.rotation.z = Math.PI * 1.14;
    headGroup.add(smile);
  }

  // Contoured beard + mustache + sideburns when requested
  if (opts.withBeard) {
    const beardGroup = new THREE.Group();
    beardGroup.position.set(0, -0.04, 0.02);
    headGroup.add(beardGroup);

    const beardProfile = [
      new THREE.Vector2(0.0, -0.33),
      new THREE.Vector2(0.04, -0.3),
      new THREE.Vector2(0.11, -0.22),
      new THREE.Vector2(0.17, -0.12),
      new THREE.Vector2(0.19, -0.02),
      new THREE.Vector2(0.0, 0.0),
    ];
    const mainBeard = new THREE.Mesh(new THREE.LatheGeometry(beardProfile, 36), mats.furWhite);
    mainBeard.position.set(0, -0.03, 0.105);
    mainBeard.scale.set(1.05, 1.0, 0.68);
    mainBeard.rotation.x = -0.18;
    mainBeard.castShadow = true;
    beardGroup.add(mainBeard);

    for (const side of [-1, 1]) {
      const sideburn = new THREE.Mesh(new THREE.SphereGeometry(0.082, 22, 18), mats.furWhite);
      sideburn.scale.set(0.85, 1.25, 0.75);
      sideburn.position.set(side * 0.165, -0.04, 0.115);
      beardGroup.add(sideburn);

      const stacheCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -0.015, 0.228),
        new THREE.Vector3(side * 0.065, -0.02, 0.228),
        new THREE.Vector3(side * 0.125, -0.005, 0.192),
      ]);
      beardGroup.add(
        new THREE.Mesh(new THREE.TubeGeometry(stacheCurve, 18, 0.028, 14, false), mats.furWhite)
      );
    }

    const chinPuff = new THREE.Mesh(new THREE.SphereGeometry(0.118, 24, 18), mats.furWhite);
    chinPuff.scale.set(1.05, 1.15, 0.72);
    chinPuff.position.set(0, -0.14, 0.165);
    beardGroup.add(chinPuff);
  }

  // 5. Seamless Slouchy Elf Hat + Fur Brim + Holly Berry Accent
  const hatBrim = new THREE.Mesh(new THREE.TorusGeometry(0.238, 0.064, 24, 48), mats.furWhite);
  hatBrim.rotation.x = Math.PI / 2;
  hatBrim.position.y = 0.15;
  headGroup.add(hatBrim);

  const hatCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.16, 0),
    new THREE.Vector3(0.03, 0.41, -0.04),
    new THREE.Vector3(0.1, 0.62, -0.15),
    new THREE.Vector3(0.18, 0.67, -0.3),
  ]);
  const hatMesh = new THREE.Mesh(
    createTaperedCurveGeometry(hatCurve, 40, 36, (t) =>
      THREE.MathUtils.lerp(0.235, 0.018, Math.pow(t, 0.85))
    ),
    hatMat
  );
  hatMesh.castShadow = true;
  headGroup.add(hatMesh);

  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.072, 24, 18), mats.furWhite);
  pom.position.copy(hatCurve.getPoint(1));
  headGroup.add(pom);

  // Festive holly leaves + berries tucked on the hat brim
  const hollyGroup = new THREE.Group();
  hollyGroup.position.set(0.21, 0.165, 0.175);
  hollyGroup.rotation.y = 0.75;
  headGroup.add(hollyGroup);

  for (const angle of [-0.45, 0.45]) {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.038, 14, 12), mats.ribbonGreen);
    leaf.scale.set(0.55, 1.35, 0.22);
    leaf.rotation.z = angle;
    leaf.position.set(Math.sin(angle) * 0.025, 0.02, 0);
    hollyGroup.add(leaf);
  }
  for (const [bx, by, bz] of [
    [-0.014, 0, 0.022],
    [0.014, 0, 0.022],
    [0, 0.018, 0.025],
  ]) {
    const berry = new THREE.Mesh(new THREE.SphereGeometry(0.016, 12, 10), mats.festiveRed);
    berry.position.set(bx, by, bz);
    hollyGroup.add(berry);
  }

  return { group, torsoGroup, headGroup, leftArm, rightArm };
}

export interface ReindeerOptions {
  isRudolph?: boolean;
  antlerVariant?: 'majestic' | 'graceful' | 'spry';
  harnessColor?: 'crimson' | 'emerald' | 'gold';
  coatTone?: 'chestnut' | 'caribou' | 'tawny';
  hasSaddleBlanket?: boolean;
}

export function createReindeer(
  mats: SharedSceneMaterials,
  options: ReindeerOptions = {}
): {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  neckGroup: THREE.Group;
  headGroup: THREE.Group;
  tailGroup: THREE.Group;
  leftEar: THREE.Group;
  rightEar: THREE.Group;
  legs: {
    fl: ReindeerLegRig;
    fr: ReindeerLegRig;
    bl: ReindeerLegRig;
    br: ReindeerLegRig;
  };
} {
  const {
    isRudolph = false,
    antlerVariant = 'majestic',
    harnessColor = 'crimson',
    coatTone = 'chestnut',
    hasSaddleBlanket = true,
  } = options;

  const group = new THREE.Group();
  group.name = isRudolph ? 'Rena_Rodolfo' : 'Rena_Natalina';

  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  // Distinct coat & velvet materials based on reindeer role & personality
  const coatColorHex =
    coatTone === 'caribou' ? 0x543728 : coatTone === 'tawny' ? 0x764b32 : 0x643f29;
  const coatMat = mats.reindeerBrown.clone();
  coatMat.color.setHex(coatColorHex);

  const darkMuzzleMat = mats.reindeerBrown.clone();
  darkMuzzleMat.color.setHex(0x322016);
  darkMuzzleMat.roughness = 0.58;

  const harnessMat =
    harnessColor === 'emerald'
      ? mats.elfGreen
      : harnessColor === 'gold'
        ? mats.goldStar
        : mats.festiveRed;

  const blanketColorHex =
    harnessColor === 'emerald' ? 0x145a32 : harnessColor === 'gold' ? 0x854d0e : 0x9f1239;
  const blanketMat = new THREE.MeshStandardMaterial({
    color: blanketColorHex,
    roughness: 0.38,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });

  // 1. Sculpted Athletic Torso (high withers, deep brisket, dorsal saddle curve & rounded haunches)
  const torsoProfile = [
    new THREE.Vector2(0.0, -0.66),
    new THREE.Vector2(0.2, -0.62),
    new THREE.Vector2(0.36, -0.48),
    new THREE.Vector2(0.42, -0.26),
    new THREE.Vector2(0.36, -0.02),
    new THREE.Vector2(0.43, 0.22),
    new THREE.Vector2(0.39, 0.44),
    new THREE.Vector2(0.25, 0.58),
    new THREE.Vector2(0.0, 0.63),
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoProfile, 48);
  torsoGeo.rotateX(Math.PI / 2);
  const body = new THREE.Mesh(torsoGeo, coatMat);
  body.scale.set(0.74, 1.05, 1.0);
  body.position.set(0, 1.08, 0);
  body.castShadow = true;
  body.receiveShadow = true;
  bodyGroup.add(body);

  // Soft cream underbelly blending smoothly beneath the ribcage
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.31, 32, 24), mats.reindeerCream);
  belly.scale.set(0.7, 0.68, 1.48);
  belly.position.set(0, 0.87, -0.02);
  bodyGroup.add(belly);

  // Anatomical shoulder blades (scapula) & rounded muscular haunches
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.205, 26, 20), coatMat);
    shoulder.scale.set(0.62, 1.05, 0.88);
    shoulder.position.set(side * 0.165, 1.03, 0.36);
    shoulder.castShadow = true;
    bodyGroup.add(shoulder);

    const haunch = new THREE.Mesh(new THREE.SphereGeometry(0.225, 28, 22), coatMat);
    haunch.scale.set(0.68, 1.1, 0.96);
    haunch.position.set(side * 0.165, 1.05, -0.38);
    haunch.castShadow = true;
    bodyGroup.add(haunch);
  }

  // Multi-lobed lush winter chest ruff / bib cascading down the brisket
  const ruffProfile = [
    new THREE.Vector2(0.0, -0.32),
    new THREE.Vector2(0.12, -0.26),
    new THREE.Vector2(0.23, -0.08),
    new THREE.Vector2(0.26, 0.12),
    new THREE.Vector2(0.19, 0.28),
    new THREE.Vector2(0.0, 0.32),
  ];
  const chestRuff = new THREE.Mesh(new THREE.LatheGeometry(ruffProfile, 36), mats.reindeerCream);
  chestRuff.scale.set(0.96, 1.04, 0.76);
  chestRuff.position.set(0, 1.06, 0.49);
  chestRuff.rotation.x = 0.24;
  chestRuff.castShadow = true;
  bodyGroup.add(chestRuff);

  // Extra soft fleece side tufts on lower chest
  for (const side of [-1, 1]) {
    const ruffFlank = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 14), mats.reindeerCream);
    ruffFlank.scale.set(0.55, 1.1, 0.8);
    ruffFlank.position.set(side * 0.14, 0.98, 0.44);
    bodyGroup.add(ruffFlank);
  }

  // 2. Sculpted Hoof & Leg Geometry (anatomical joints grounded at local y = 0)
  const hoofProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.068, 0.0),
    new THREE.Vector2(0.064, 0.048),
    new THREE.Vector2(0.049, 0.1),
    new THREE.Vector2(0.0, 0.1),
  ];
  const hoofGeo = new THREE.LatheGeometry(hoofProfile, 24);
  const kneeCapGeo = new THREE.SphereGeometry(0.054, 16, 12);
  const hockCapGeo = new THREE.SphereGeometry(0.064, 16, 12);
  const dewclawGeo = new THREE.ConeGeometry(0.018, 0.045, 10);
  dewclawGeo.rotateX(Math.PI / 2);

  // Articulated Front Legs (shoulder pivot -> upper leg -> knee pivot -> cannon -> fetlock sock -> cleft hoof)
  const buildFrontLeg = (side: -1 | 1): ReindeerLegRig => {
    const x = side * 0.185;
    const upper = new THREE.Group();
    upper.position.set(x, 1.02, 0.39);
    bodyGroup.add(upper);

    const upperCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, -0.02),
      new THREE.Vector3(-side * 0.007, -0.3, -0.06),
      new THREE.Vector3(-side * 0.011, -0.58, 0.0),
    ]);
    const upperMesh = new THREE.Mesh(
      createTaperedCurveGeometry(upperCurve, 18, 20, (t) =>
        THREE.MathUtils.lerp(0.135, 0.052, Math.pow(t, 0.85))
      ),
      coatMat
    );
    upperMesh.castShadow = true;
    upperMesh.receiveShadow = true;
    upper.add(upperMesh);

    const lower = new THREE.Group();
    lower.position.set(-side * 0.011, -0.58, 0.0);
    upper.add(lower);

    const kneeCap = new THREE.Mesh(kneeCapGeo, coatMat);
    lower.add(kneeCap);

    const lowerCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.01, 0),
      new THREE.Vector3(0, -0.29, 0.01),
      new THREE.Vector3(0, -0.36, 0.03),
    ]);
    const lowerMesh = new THREE.Mesh(
      createTaperedCurveGeometry(lowerCurve, 16, 18, (t) =>
        THREE.MathUtils.lerp(0.05, 0.045, t) + Math.sin(t * Math.PI) * 0.008
      ),
      coatMat
    );
    lowerMesh.castShadow = true;
    lowerMesh.receiveShadow = true;
    lower.add(lowerMesh);

    // Soft white fur coronet sock above hoof
    const sock = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.016, 12, 20), mats.reindeerCream);
    sock.rotation.x = Math.PI / 2;
    sock.position.set(0, -0.37, 0.035);
    lower.add(sock);

    // Cleft dark caribou hoof
    const hoof = new THREE.Mesh(hoofGeo, mats.darkCoal);
    hoof.scale.set(0.94, 1.0, 1.25);
    hoof.position.set(0, -0.44, 0.045);
    hoof.castShadow = true;
    lower.add(hoof);

    // Cleft divider groove in front of hoof
    const cleftGroove = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.09, 0.035), coatMat);
    cleftGroove.position.set(0, -0.41, 0.115);
    lower.add(cleftGroove);

    // Small rear dewclaw
    const dewclaw = new THREE.Mesh(dewclawGeo, mats.darkCoal);
    dewclaw.position.set(0, -0.36, -0.02);
    dewclaw.rotation.x = -0.55;
    lower.add(dewclaw);

    return { upper, lower };
  };

  // Articulated Hind Legs (hip pivot -> thigh -> hock pivot -> cannon -> fetlock sock -> cleft hoof)
  const buildHindLeg = (side: -1 | 1): ReindeerLegRig => {
    const x = side * 0.19;
    const upper = new THREE.Group();
    upper.position.set(x, 1.04, -0.38);
    bodyGroup.add(upper);

    const upperCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0.02),
      new THREE.Vector3(-side * 0.004, -0.3, 0.08),
      new THREE.Vector3(-side * 0.01, -0.56, -0.12),
    ]);
    const upperMesh = new THREE.Mesh(
      createTaperedCurveGeometry(upperCurve, 20, 20, (t) =>
        THREE.MathUtils.lerp(0.162, 0.064, Math.pow(t, 0.85))
      ),
      coatMat
    );
    upperMesh.castShadow = true;
    upperMesh.receiveShadow = true;
    upper.add(upperMesh);

    const lower = new THREE.Group();
    lower.position.set(-side * 0.01, -0.56, -0.12);
    upper.add(lower);

    const hockCap = new THREE.Mesh(hockCapGeo, coatMat);
    lower.add(hockCap);

    const lowerCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.01, 0),
      new THREE.Vector3(0, -0.33, 0.11),
      new THREE.Vector3(0, -0.4, 0.13),
    ]);
    const lowerMesh = new THREE.Mesh(
      createTaperedCurveGeometry(lowerCurve, 16, 18, (t) =>
        THREE.MathUtils.lerp(0.062, 0.045, t) + Math.sin(t * Math.PI) * 0.008
      ),
      coatMat
    );
    lowerMesh.castShadow = true;
    lowerMesh.receiveShadow = true;
    lower.add(lowerMesh);

    // Soft white fur coronet sock above hoof
    const sock = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.016, 12, 20), mats.reindeerCream);
    sock.rotation.x = Math.PI / 2;
    sock.position.set(0, -0.41, 0.135);
    lower.add(sock);

    // Cleft dark caribou hoof
    const hoof = new THREE.Mesh(hoofGeo, mats.darkCoal);
    hoof.scale.set(0.94, 1.0, 1.25);
    hoof.position.set(0, -0.48, 0.145);
    hoof.castShadow = true;
    lower.add(hoof);

    const cleftGroove = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.09, 0.035), coatMat);
    cleftGroove.position.set(0, -0.45, 0.215);
    lower.add(cleftGroove);

    const dewclaw = new THREE.Mesh(dewclawGeo, mats.darkCoal);
    dewclaw.position.set(0, -0.4, 0.075);
    dewclaw.rotation.x = -0.55;
    lower.add(dewclaw);

    return { upper, lower };
  };

  const legs = {
    fl: buildFrontLeg(-1),
    fr: buildFrontLeg(1),
    bl: buildHindLeg(-1),
    br: buildHindLeg(1),
  };

  // 3. Fitted Festive Saddle Blanket (Barda) with Gold Brocade Trim, Under-Belly Cinch & Crupper
  if (hasSaddleBlanket) {
    const blanketCyl = new THREE.CylinderGeometry(
      0.42,
      0.44,
      0.64,
      28,
      1,
      true,
      -Math.PI * 0.38,
      Math.PI * 0.76
    );
    blanketCyl.rotateX(-Math.PI / 2);
    const blanketMesh = new THREE.Mesh(blanketCyl, blanketMat);
    blanketMesh.position.set(0, 1.06, -0.04);
    blanketMesh.castShadow = true;
    bodyGroup.add(blanketMesh);

    // Fine gold cord piping running around both side hems of the blanket
    for (const side of [-1, 1]) {
      const hemCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.38, 1.18, 0.27),
        new THREE.Vector3(side * 0.41, 1.15, 0.0),
        new THREE.Vector3(side * 0.4, 1.17, -0.34),
      ]);
      const hemTrim = new THREE.Mesh(
        new THREE.TubeGeometry(hemCurve, 20, 0.016, 10, false),
        mats.brass
      );
      bodyGroup.add(hemTrim);

      // Gold star rivets on blanket corners
      for (const bz of [0.26, -0.33]) {
        const starRivet = new THREE.Mesh(new THREE.OctahedronGeometry(0.026, 0), mats.brass);
        starRivet.position.set(side * 0.39, 1.18, bz);
        bodyGroup.add(starRivet);
      }
    }

    // Front & rear blanket gold border arches
    const frontArchCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.38, 1.18, 0.27),
      new THREE.Vector3(0, 1.49, 0.28),
      new THREE.Vector3(0.38, 1.18, 0.27),
    ]);
    bodyGroup.add(new THREE.Mesh(new THREE.TubeGeometry(frontArchCurve, 24, 0.016, 10, false), mats.brass));

    const rearArchCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.4, 1.17, -0.34),
      new THREE.Vector3(0, 1.48, -0.35),
      new THREE.Vector3(0.4, 1.17, -0.34),
    ]);
    bodyGroup.add(new THREE.Mesh(new THREE.TubeGeometry(rearArchCurve, 24, 0.016, 10, false), mats.brass));

    // Leather belly cinch strap (girth) securing the saddle blanket firmly
    const cinchCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.39, 1.16, 0.0),
      new THREE.Vector3(-0.35, 0.88, 0.0),
      new THREE.Vector3(0, 0.77, 0.0),
      new THREE.Vector3(0.35, 0.88, 0.0),
      new THREE.Vector3(0.39, 1.16, 0.0),
    ]);
    const cinch = new THREE.Mesh(new THREE.TubeGeometry(cinchCurve, 24, 0.018, 10, false), harnessMat);
    bodyGroup.add(cinch);

    const cinchBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 0.03), mats.brass);
    cinchBuckle.position.set(-0.37, 0.98, 0.0);
    bodyGroup.add(cinchBuckle);
  }

  // 4. Snug Contoured Leather Breastcollar (Peitoral de Arreio) & Hanging Brass Sleigh Bells
  // Contoured curve passing from withers across the chest ruff
  const collarCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(0, 1.44, 0.28),
      new THREE.Vector3(0.24, 1.22, 0.47),
      new THREE.Vector3(0.19, 0.98, 0.61),
      new THREE.Vector3(0, 0.91, 0.66),
      new THREE.Vector3(-0.19, 0.98, 0.61),
      new THREE.Vector3(-0.24, 1.22, 0.47),
    ],
    true
  );
  const collar = new THREE.Mesh(new THREE.TubeGeometry(collarCurve, 48, 0.042, 16, true), harnessMat);
  collar.castShadow = true;
  bodyGroup.add(collar);

  // Center chest ornate brass rosette & holly spray where breast straps join
  const rosetteCenter = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.072, 0.03, 24), mats.brass);
  rosetteCenter.rotation.x = Math.PI / 2;
  rosetteCenter.position.set(0, 0.91, 0.685);
  bodyGroup.add(rosetteCenter);

  const rosetteStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.048, 0), mats.goldStar);
  rosetteStar.position.set(0, 0.91, 0.705);
  bodyGroup.add(rosetteStar);

  // Center festive holly leaves & red berries
  for (const side of [-1, 1]) {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), mats.pineGreen);
    leaf.scale.set(0.65, 1.25, 0.35);
    leaf.position.set(side * 0.045, 0.95, 0.69);
    leaf.rotation.z = side * 0.65;
    bodyGroup.add(leaf);
  }
  const berry = new THREE.Mesh(new THREE.SphereGeometry(0.024, 12, 10), mats.festiveRed);
  berry.position.set(0, 0.945, 0.71);
  bodyGroup.add(berry);

  // Five Artisan Brass Sleigh Bells (Guizos de Trenó) suspended cleanly with eyelets & sound slits
  const bellSpecs: Array<[number, number, number, number]> = [
    [-0.18, 0.96, 0.63, -0.35],
    [-0.08, 0.88, 0.67, -0.15],
    [0.0, 0.83, 0.685, 0.0],
    [0.08, 0.88, 0.67, 0.15],
    [0.18, 0.96, 0.63, 0.35],
  ];

  const bellSphereGeo = new THREE.SphereGeometry(0.052, 20, 16);
  const bellEyeletGeo = new THREE.TorusGeometry(0.016, 0.006, 8, 16);
  const bellBandGeo = new THREE.TorusGeometry(0.052, 0.007, 8, 20);

  for (const [bx, by, bz, rotZ] of bellSpecs) {
    const bellGroup = new THREE.Group();
    bellGroup.position.set(bx, by, bz);
    bellGroup.rotation.z = rotZ;
    bodyGroup.add(bellGroup);

    // Leather mounting tab + brass rivet
    const tab = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.045, 0.016), harnessMat);
    tab.position.set(0, 0.042, 0);
    bellGroup.add(tab);

    const rivet = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 8), mats.brass);
    rivet.position.set(0, 0.046, 0.01);
    bellGroup.add(rivet);

    // Top suspension eyelet
    const eyelet = new THREE.Mesh(bellEyeletGeo, mats.brass);
    eyelet.position.set(0, 0.026, 0);
    bellGroup.add(eyelet);

    // Spherical brass bell body
    const bellBody = new THREE.Mesh(bellSphereGeo, mats.brass);
    bellBody.castShadow = true;
    bellGroup.add(bellBody);

    // Equatorial embossed seam ring
    const bellBand = new THREE.Mesh(bellBandGeo, mats.brass);
    bellGroup.add(bellBand);

    // Sound slit opening on lower half of bell
    const slit = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.012, 0.042), mats.darkCoal);
    slit.position.set(0, -0.028, 0);
    bellGroup.add(slit);
  }

  // 5. Graceful S-Curved Tapered Neck with soft ventral throat ruff
  const neckGroup = new THREE.Group();
  neckGroup.position.set(0, 1.14, 0.42);
  bodyGroup.add(neckGroup);

  const neckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0.34, 0.11),
    new THREE.Vector3(0, 0.64, 0.22),
    new THREE.Vector3(0, 0.78, 0.25),
  ]);
  const neckGeo = createTaperedCurveGeometry(neckCurve, 32, 32, (t) =>
    THREE.MathUtils.lerp(0.25, 0.142, Math.pow(t, 0.85))
  );
  const neck = new THREE.Mesh(neckGeo, coatMat);
  neck.scale.set(0.86, 1.0, 1.04);
  neck.castShadow = true;
  neckGroup.add(neck);

  // Ventral throat ruff contouring the underside of the neck
  const throatCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.08, 0.14),
    new THREE.Vector3(0, 0.34, 0.26),
    new THREE.Vector3(0, 0.62, 0.35),
  ]);
  const throatRuff = new THREE.Mesh(
    createTaperedCurveGeometry(throatCurve, 16, 16, (t) => THREE.MathUtils.lerp(0.12, 0.045, t)),
    mats.reindeerCream
  );
  throatRuff.scale.set(0.72, 1.0, 0.9);
  neckGroup.add(throatRuff);

  // Soft Perky Tail with Fluffy White Underside
  const tailGroup = new THREE.Group();
  tailGroup.position.set(0, 1.25, -0.62);
  tailGroup.rotation.x = -0.88;
  bodyGroup.add(tailGroup);

  const tailProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.095, 0.08),
    new THREE.Vector2(0.078, 0.18),
    new THREE.Vector2(0.0, 0.25),
  ];
  const tailWhite = new THREE.Mesh(new THREE.LatheGeometry(tailProfile, 24), mats.reindeerCream);
  tailWhite.scale.set(0.86, 1.0, 1.1);
  tailGroup.add(tailWhite);

  const tailTop = new THREE.Mesh(new THREE.SphereGeometry(0.082, 16, 12), coatMat);
  tailTop.scale.set(0.75, 1.1, 0.42);
  tailTop.position.set(0, 0.12, 0.04);
  tailGroup.add(tailTop);

  // 6. Expressive Sculpted Noble Head Group (pivoted at top of neck)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.78, 0.26);
  neckGroup.add(headGroup);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.21, 36, 28), coatMat);
  cranium.scale.set(0.88, 0.94, 1.12);
  cranium.position.set(0, 0.02, 0.03);
  cranium.castShadow = true;
  headGroup.add(cranium);

  // Forehead & nasal bridge transition
  const bridge = new THREE.Mesh(new THREE.SphereGeometry(0.145, 28, 22), coatMat);
  bridge.scale.set(0.76, 0.72, 1.35);
  bridge.position.set(0, 0.01, 0.15);
  bridge.rotation.x = 0.24;
  headGroup.add(bridge);

  // Tapered velvety muzzle (broad at cheeks, delicate at nose tip)
  const muzzleProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.135, 0.04),
    new THREE.Vector2(0.115, 0.14),
    new THREE.Vector2(0.082, 0.24),
    new THREE.Vector2(0.056, 0.3),
    new THREE.Vector2(0.0, 0.32),
  ];
  const muzzleGeo = new THREE.LatheGeometry(muzzleProfile, 36);
  muzzleGeo.rotateX(Math.PI / 2 + 0.15);
  const muzzle = new THREE.Mesh(muzzleGeo, darkMuzzleMat);
  muzzle.scale.set(0.92, 0.84, 1.0);
  muzzle.position.set(0, -0.02, 0.12);
  muzzle.castShadow = true;
  headGroup.add(muzzle);

  // Distinctive white/cream caribou muzzle halo ring
  const muzzleHalo = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.024, 14, 32), mats.reindeerCream);
  muzzleHalo.scale.set(0.88, 0.78, 1.0);
  muzzleHalo.position.set(0, -0.038, 0.34);
  muzzleHalo.rotation.x = 0.18;
  headGroup.add(muzzleHalo);

  // Soft cream chin / lower jaw
  const chin = new THREE.Mesh(new THREE.SphereGeometry(0.075, 22, 18), mats.reindeerCream);
  chin.scale.set(0.82, 0.64, 1.42);
  chin.position.set(0, -0.095, 0.28);
  headGroup.add(chin);

  // Nose: Luminous Glowing Ruby Nose (if Rudolph) or Natural Dark Velvet Nose
  if (isRudolph) {
    const rudolphMat = new THREE.MeshPhysicalMaterial({
      color: 0xff1e32,
      emissive: 0xff1828,
      emissiveIntensity: 1.8,
      roughness: 0.15,
      metalness: 0.08,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1,
    });
    const redNose = new THREE.Mesh(new THREE.SphereGeometry(0.07, 28, 22), rudolphMat);
    redNose.scale.set(1.06, 0.92, 0.96);
    redNose.position.set(0, -0.055, 0.44);
    headGroup.add(redNose);

    // Warm soft red glow point light illuminating the snow beneath Rudolph
    const noseLight = new THREE.PointLight(0xff2233, 1.6, 3.4, 1.8);
    noseLight.position.set(0, -0.08, 0.46);
    headGroup.add(noseLight);

    // Forehead golden holiday star crest
    const browStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.038, 0), mats.goldStar);
    browStar.position.set(0, 0.11, 0.17);
    headGroup.add(browStar);
  } else {
    // Handsome natural dark velvet nose tip with delicate nostrils
    const darkNose = new THREE.Mesh(new THREE.SphereGeometry(0.062, 24, 18), mats.darkCoal);
    darkNose.scale.set(1.02, 0.88, 0.94);
    darkNose.position.set(0, -0.055, 0.435);
    headGroup.add(darkNose);

    for (const side of [-1, 1]) {
      const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.015, 10, 8), coatMat);
      nostril.position.set(side * 0.032, -0.058, 0.462);
      headGroup.add(nostril);
    }
  }

  // 7. Fitted Artisan Leather Headstall Bridle (Browband, Noseband, Cheekstraps & Brass Bit Rings)
  const noseBand = new THREE.Mesh(new THREE.TorusGeometry(0.106, 0.015, 14, 36), harnessMat);
  noseBand.scale.set(0.92, 0.88, 1.0);
  noseBand.position.set(0, -0.042, 0.27);
  noseBand.rotation.x = 0.16;
  headGroup.add(noseBand);

  // Crown strap passing right behind the antler burrs
  const crownStrapCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.165, 0.09, 0.02),
    new THREE.Vector3(-0.11, 0.19, -0.06),
    new THREE.Vector3(0, 0.215, -0.07),
    new THREE.Vector3(0.11, 0.19, -0.06),
    new THREE.Vector3(0.165, 0.09, 0.02),
  ]);
  headGroup.add(new THREE.Mesh(new THREE.TubeGeometry(crownStrapCurve, 24, 0.014, 10, false), harnessMat));

  // Browband across the forehead
  const browbandCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.15, 0.08, 0.08),
    new THREE.Vector3(0, 0.095, 0.165),
    new THREE.Vector3(0.15, 0.08, 0.08),
  ]);
  headGroup.add(new THREE.Mesh(new THREE.TubeGeometry(browbandCurve, 18, 0.014, 10, false), harnessMat));

  const browbandStud = new THREE.Mesh(new THREE.OctahedronGeometry(0.028, 0), mats.brass);
  browbandStud.position.set(0, 0.098, 0.17);
  let leftEar!: THREE.Group;
  let rightEar!: THREE.Group;

  // Cheek straps & brass bit rings
  for (const side of [-1, 1]) {
    const cheekStrapCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.095, -0.04, 0.265),
      new THREE.Vector3(side * 0.145, 0.02, 0.15),
      new THREE.Vector3(side * 0.165, 0.09, 0.02),
    ]);
    headGroup.add(new THREE.Mesh(new THREE.TubeGeometry(cheekStrapCurve, 16, 0.013, 10, false), harnessMat));

    const bitRing = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.007, 10, 20), mats.brass);
    bitRing.rotation.y = Math.PI / 2;
    bitRing.position.set(side * 0.102, -0.045, 0.265);
    headGroup.add(bitRing);

    // Large, expressive dark doe-eyes with dual catchlights & soft brow crest
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.038, 20, 16), mats.darkCoal);
    eye.position.set(side * 0.134, 0.058, 0.175);
    headGroup.add(eye);

    const catchlight1 = new THREE.Mesh(new THREE.SphereGeometry(0.012, 12, 10), mats.furWhite);
    catchlight1.position.set(side * 0.146, 0.072, 0.203);
    headGroup.add(catchlight1);

    const catchlight2 = new THREE.Mesh(new THREE.SphereGeometry(0.006, 8, 8), mats.furWhite);
    catchlight2.position.set(side * 0.14, 0.048, 0.205);
    headGroup.add(catchlight2);

    const browArch = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.046, 8, 12), coatMat);
    browArch.rotation.z = Math.PI / 2 - side * 0.22;
    browArch.position.set(side * 0.13, 0.102, 0.17);
    headGroup.add(browArch);

    // Sculpted cupped leaf-shaped ears with rich fur exterior & fleece interior
    const earGroup = new THREE.Group();
    earGroup.position.set(side * 0.175, 0.125, -0.02);
    earGroup.rotation.z = -side * 1.02;
    earGroup.rotation.y = -side * 0.24;
    headGroup.add(earGroup);
    if (side === -1) leftEar = earGroup;
    else rightEar = earGroup;

    const earProfile = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.07, 0.06),
      new THREE.Vector2(0.08, 0.14),
      new THREE.Vector2(0.046, 0.22),
      new THREE.Vector2(0.0, 0.27),
    ];
    const outerEar = new THREE.Mesh(new THREE.LatheGeometry(earProfile, 24), coatMat);
    outerEar.scale.set(0.95, 1.0, 0.45);
    earGroup.add(outerEar);

    const innerEar = new THREE.Mesh(new THREE.LatheGeometry(earProfile, 20), mats.reindeerCream);
    innerEar.scale.set(0.62, 0.78, 0.35);
    innerEar.position.set(0, 0.02, 0.018);
    earGroup.add(innerEar);
  }

  // Delicate festive holly sprig tucked beside the left ear
  const earHollyGroup = new THREE.Group();
  earHollyGroup.position.set(-0.16, 0.16, 0.02);
  earHollyGroup.rotation.set(-0.2, 0.3, -0.4);
  headGroup.add(earHollyGroup);

  for (let k = 0; k < 2; k++) {
    const hLeaf = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), mats.pineGreen);
    hLeaf.scale.set(0.55, 1.25, 0.25);
    hLeaf.rotation.z = k * 1.3 - 0.65;
    earHollyGroup.add(hLeaf);
  }
  const hBerry = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8), mats.festiveRed);
  hBerry.position.set(0, 0, 0.02);
  earHollyGroup.add(hBerry);

  // 8. Majestic Branching Antlers with Organic Curvature & Tines
  for (const side of [-1, 1]) {
    const antlerGroup = new THREE.Group();
    antlerGroup.position.set(side * 0.085, 0.19, -0.01);
    headGroup.add(antlerGroup);

    // Anatomical antler burr ring at skull junction
    const burr = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.014, 12, 24), mats.antlerBone);
    burr.rotation.x = Math.PI / 2;
    antlerGroup.add(burr);

    if (antlerVariant === 'majestic') {
      // Grand sweeping caribou rack (signature brow shovel tine + bez + mid-fork + crown palm)
      const mainBeam = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(side * 0.12, 0.22, -0.1),
        new THREE.Vector3(side * 0.24, 0.48, -0.08),
        new THREE.Vector3(side * 0.25, 0.74, 0.04),
        new THREE.Vector3(side * 0.19, 0.94, 0.18),
      ]);
      antlerGroup.add(
        new THREE.Mesh(
          createTaperedCurveGeometry(mainBeam, 34, 16, (t) => THREE.MathUtils.lerp(0.038, 0.008, t)),
          mats.antlerBone
        )
      );

      // Signature forward brow tine (snow shovel tine reaching over muzzle)
      const browTine = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.055, 0.1, -0.045),
        new THREE.Vector3(side * 0.08, 0.18, 0.12),
        new THREE.Vector3(side * 0.06, 0.3, 0.26),
        new THREE.Vector3(side * 0.03, 0.42, 0.31),
      ]);
      antlerGroup.add(
        new THREE.Mesh(
          createTaperedCurveGeometry(browTine, 24, 14, (t) => THREE.MathUtils.lerp(0.026, 0.007, t)),
          mats.antlerBone
        )
      );

      // Bez tine (second forward-angled tine)
      const bezTine = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.1, 0.24, -0.08),
        new THREE.Vector3(side * 0.16, 0.36, 0.06),
        new THREE.Vector3(side * 0.14, 0.48, 0.15),
      ]);
      antlerGroup.add(
        new THREE.Mesh(
          createTaperedCurveGeometry(bezTine, 18, 12, (t) => THREE.MathUtils.lerp(0.022, 0.006, t)),
          mats.antlerBone
        )
      );

      // Mid-beam upward fork
      const midTine = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.18, 0.36, -0.095),
        new THREE.Vector3(side * 0.31, 0.5, 0.04),
        new THREE.Vector3(side * 0.29, 0.68, 0.16),
      ]);
      antlerGroup.add(
        new THREE.Mesh(
          createTaperedCurveGeometry(midTine, 22, 14, (t) => THREE.MathUtils.lerp(0.024, 0.007, t)),
          mats.antlerBone
        )
      );

      // Upper crown palm tine
      const crownTine = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.24, 0.6, -0.02),
        new THREE.Vector3(side * 0.36, 0.74, -0.1),
        new THREE.Vector3(side * 0.38, 0.88, -0.06),
      ]);
      antlerGroup.add(
        new THREE.Mesh(
          createTaperedCurveGeometry(crownTine, 18, 12, (t) => THREE.MathUtils.lerp(0.02, 0.006, t)),
          mats.antlerBone
        )
      );
    } else {
      // Graceful slender curved rack (refined arcs, lighter profile)
      const mainBeam = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(side * 0.1, 0.2, -0.08),
        new THREE.Vector3(side * 0.19, 0.42, -0.05),
        new THREE.Vector3(side * 0.18, 0.64, 0.06),
        new THREE.Vector3(side * 0.12, 0.8, 0.15),
      ]);
      antlerGroup.add(
        new THREE.Mesh(
          createTaperedCurveGeometry(mainBeam, 30, 14, (t) => THREE.MathUtils.lerp(0.032, 0.007, t)),
          mats.antlerBone
        )
      );

      // Delicate forward brow tine
      const browTine = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.05, 0.1, -0.04),
        new THREE.Vector3(side * 0.07, 0.2, 0.12),
        new THREE.Vector3(side * 0.04, 0.32, 0.2),
      ]);
      antlerGroup.add(
        new THREE.Mesh(
          createTaperedCurveGeometry(browTine, 18, 12, (t) => THREE.MathUtils.lerp(0.022, 0.006, t)),
          mats.antlerBone
        )
      );

      // Elegant upward fork
      const upTine = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.16, 0.38, -0.06),
        new THREE.Vector3(side * 0.26, 0.52, 0.02),
        new THREE.Vector3(side * 0.24, 0.66, 0.1),
      ]);
      antlerGroup.add(
        new THREE.Mesh(
          createTaperedCurveGeometry(upTine, 18, 12, (t) => THREE.MathUtils.lerp(0.02, 0.006, t)),
          mats.antlerBone
        )
      );
    }
  }

  return { group, bodyGroup, neckGroup, headGroup, tailGroup, leftEar, rightEar, legs };
}

export function createSnowman(mats: SharedSceneMaterials): THREE.Group {
  const group = new THREE.Group();

  // 1. Hand-packed Snow Base with cushioned ground contact (flush at y = 0)
  const baseProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.46, 0.0),
    new THREE.Vector2(0.58, 0.14),
    new THREE.Vector2(0.63, 0.38),
    new THREE.Vector2(0.58, 0.64),
    new THREE.Vector2(0.42, 0.86),
    new THREE.Vector2(0.22, 0.96),
    new THREE.Vector2(0.0, 0.98),
  ];
  const b1 = new THREE.Mesh(new THREE.LatheGeometry(baseProfile, 48), mats.snow);
  b1.scale.set(1.04, 1.0, 1.02);
  b1.castShadow = true;
  b1.receiveShadow = true;
  group.add(b1);

  // Middle Plump Belly Snowball
  const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.43, 44, 34), mats.snow);
  b2.scale.set(1.06, 0.92, 1.02);
  b2.position.y = 1.24;
  b2.castShadow = true;
  b2.receiveShadow = true;
  group.add(b2);

  // Irregular faceted coal buttons hugging the belly curve
  for (let i = 0; i < 3; i++) {
    const by = 1.1 + i * 0.14;
    const dy = (by - 1.24) / (0.43 * 0.92);
    const bz = Math.sqrt(Math.max(0.05, 1 - dy * dy)) * (0.43 * 1.02) - 0.008;
    const btn = new THREE.Mesh(new THREE.DodecahedronGeometry(0.038, 1), mats.darkCoal);
    btn.scale.set(1.0, 0.92, 0.72);
    btn.rotation.set(i * 0.9, i * 1.3, i * 0.6);
    btn.position.set(0, by, bz);
    group.add(btn);
  }

  // 2. Tapered Branching Twig Arms & Splayed Twig Fingers
  for (const side of [-1, 1]) {
    const mainTwig = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.38, 1.34, 0.02),
      new THREE.Vector3(side * 0.56, 1.41, 0.07),
      new THREE.Vector3(side * 0.74, 1.56, 0.12),
      new THREE.Vector3(side * 0.9, 1.72, 0.15),
    ]);
    const arm = new THREE.Mesh(
      createTaperedCurveGeometry(mainTwig, 26, 14, (t) => THREE.MathUtils.lerp(0.04, 0.012, t)),
      mats.bark
    );
    arm.castShadow = true;
    group.add(arm);

    const fingerSpecs: Array<[number, number, number]> = [
      [side * 0.82, 1.78, 0.1],
      [side * 0.96, 1.8, 0.18],
      [side * 0.97, 1.66, 0.21],
    ];
    for (const [fx, fy, fz] of fingerSpecs) {
      const fCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.81, 1.63, 0.13),
        new THREE.Vector3(fx, fy, fz),
      ]);
      const finger = new THREE.Mesh(
        createTaperedCurveGeometry(fCurve, 10, 10, (t) => THREE.MathUtils.lerp(0.015, 0.005, t)),
        mats.bark
      );
      finger.castShadow = true;
      group.add(finger);
    }
  }

  // 3. Cozy Double-Wrapped Scarf with Knot & Two Tapered Fringe Tails
  const scarfWrap1 = new THREE.Mesh(new THREE.TorusGeometry(0.295, 0.058, 22, 48), mats.festiveRed);
  scarfWrap1.rotation.x = Math.PI / 2 + 0.06;
  scarfWrap1.position.y = 1.6;
  scarfWrap1.castShadow = true;
  group.add(scarfWrap1);

  const scarfWrap2 = new THREE.Mesh(new THREE.TorusGeometry(0.305, 0.048, 20, 48), mats.festiveRed);
  scarfWrap2.rotation.x = Math.PI / 2 - 0.07;
  scarfWrap2.position.y = 1.54;
  group.add(scarfWrap2);

  const scarfKnot = new THREE.Mesh(new THREE.SphereGeometry(0.075, 22, 18), mats.festiveRed);
  scarfKnot.scale.set(1.15, 0.95, 0.9);
  scarfKnot.position.set(0.19, 1.56, 0.27);
  group.add(scarfKnot);

  const tailLongCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.08, -0.2, 0.14),
    new THREE.Vector3(0.12, -0.42, 0.16),
    new THREE.Vector3(0.16, -0.6, 0.1),
  ]);
  const tailLong = new THREE.Mesh(
    createTaperedCurveGeometry(tailLongCurve, 28, 16, (t) => THREE.MathUtils.lerp(0.048, 0.068, t)),
    mats.festiveRed
  );
  tailLong.position.set(0.2, 1.54, 0.27);
  tailLong.scale.set(1.0, 1.0, 0.58);
  tailLong.castShadow = true;
  group.add(tailLong);

  const tailShortCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.03, -0.17, 0.2),
    new THREE.Vector3(0.06, -0.34, 0.24),
  ]);
  const tailShort = new THREE.Mesh(
    createTaperedCurveGeometry(tailShortCurve, 20, 16, (t) => THREE.MathUtils.lerp(0.044, 0.06, t)),
    mats.festiveRed
  );
  tailShort.position.set(0.16, 1.53, 0.28);
  tailShort.scale.set(1.0, 1.0, 0.58);
  tailShort.castShadow = true;
  group.add(tailShort);

  // Cream fringe tassels at scarf tail ends
  for (const [tx, ty, tz] of [
    [0.36, 0.92, 0.27 + 0.1 * 0.58],
    [0.22, 1.17, 0.28 + 0.24 * 0.58],
  ]) {
    for (let f = -1; f <= 1; f++) {
      const fringe = new THREE.Mesh(new THREE.CapsuleGeometry(0.01, 0.04, 6, 8), mats.reindeerCream);
      fringe.position.set(tx + f * 0.025, ty, tz);
      group.add(fringe);
    }
  }

  // 4. Expressive Snow Head, Ringed Carrot Nose, Sparkle Eyes & Coal Smile
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.84, 0);
  group.add(headGroup);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.295, 44, 34), mats.snow);
  head.scale.set(1.04, 0.96, 1.0);
  head.castShadow = true;
  headGroup.add(head);

  // Sculpted ringed organic carrot nose (perky slight upward tilt)
  const carrotProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.054, 0.03),
    new THREE.Vector2(0.046, 0.08),
    new THREE.Vector2(0.05, 0.11),
    new THREE.Vector2(0.038, 0.17),
    new THREE.Vector2(0.026, 0.23),
    new THREE.Vector2(0.014, 0.275),
    new THREE.Vector2(0.0, 0.29),
  ];
  const carrot = new THREE.Mesh(new THREE.LatheGeometry(carrotProfile, 28), mats.carrotOrange);
  carrot.rotation.x = Math.PI / 2 - 0.1;
  carrot.position.set(0, 0.01, 0.265);
  carrot.castShadow = true;
  headGroup.add(carrot);

  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.DodecahedronGeometry(0.034, 1), mats.darkCoal);
    eye.position.set(side * 0.098, 0.085, 0.258);
    headGroup.add(eye);

    const sparkle = new THREE.Mesh(new THREE.SphereGeometry(0.01, 12, 10), mats.furWhite);
    sparkle.position.set(side * 0.106, 0.097, 0.284);
    headGroup.add(sparkle);

    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.046, 16, 12), mats.festiveRed);
    cheek.scale.set(1.15, 0.65, 0.35);
    cheek.position.set(side * 0.165, -0.015, 0.228);
    headGroup.add(cheek);
  }

  for (let i = -2; i <= 2; i++) {
    const ang = i * 0.22;
    const px = Math.sin(ang) * 0.145;
    const py = -0.068 - Math.cos(ang) * 0.035;
    const pz = Math.sqrt(Math.max(0.01, 0.292 * 0.292 - px * px - py * py));
    const pebble = new THREE.Mesh(new THREE.DodecahedronGeometry(0.02, 1), mats.darkCoal);
    pebble.position.set(px, py, pz);
    headGroup.add(pebble);
  }

  // 5. Jauntily Tilted Pinched Top Hat + Red Band + Brass Buckle + Holly Sprig
  const hatGroup = new THREE.Group();
  hatGroup.position.set(0, 0.23, -0.01);
  hatGroup.rotation.z = -0.09;
  hatGroup.rotation.x = -0.06;
  headGroup.add(hatGroup);

  const hatProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.39, 0.02),
    new THREE.Vector2(0.4, 0.045),
    new THREE.Vector2(0.245, 0.055),
    new THREE.Vector2(0.225, 0.22),
    new THREE.Vector2(0.245, 0.38),
    new THREE.Vector2(0.27, 0.43),
    new THREE.Vector2(0.0, 0.43),
  ];
  const topHat = new THREE.Mesh(new THREE.LatheGeometry(hatProfile, 48), mats.darkCoal);
  topHat.castShadow = true;
  hatGroup.add(topHat);

  const hatRibbon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.236, 0.248, 0.072, 48),
    mats.festiveRed
  );
  hatRibbon.position.y = 0.09;
  hatGroup.add(hatRibbon);

  const hatBuckle = new THREE.Mesh(createBeltBuckleGeometry(), mats.brass);
  hatBuckle.scale.setScalar(0.8);
  hatBuckle.position.set(0, 0.09, 0.245);
  hatGroup.add(hatBuckle);

  // Holly leaves + berries tucked on hat brim
  const hatHolly = new THREE.Group();
  hatHolly.position.set(0.23, 0.07, 0.16);
  hatHolly.rotation.y = 0.65;
  hatGroup.add(hatHolly);

  for (const ang of [-0.45, 0.45]) {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.044, 14, 12), mats.ribbonGreen);
    leaf.scale.set(0.55, 1.35, 0.22);
    leaf.rotation.z = ang;
    leaf.position.set(Math.sin(ang) * 0.028, 0.024, 0);
    hatHolly.add(leaf);
  }
  for (const [hx, hy, hz] of [
    [-0.015, 0.005, 0.024],
    [0.015, 0.005, 0.024],
    [0, 0.024, 0.028],
  ]) {
    const berry = new THREE.Mesh(new THREE.SphereGeometry(0.018, 12, 10), mats.festiveRed);
    berry.position.set(hx, hy, hz);
    hatHolly.add(berry);
  }

  return group;
}

export interface PineArchetype {
  trunkGeo: THREE.BufferGeometry;
  foliageGeo: THREE.BufferGeometry;
  snowGeo: THREE.BufferGeometry;
  fairyLightGeo: THREE.BufferGeometry;
  baubleGeos: THREE.BufferGeometry[];
  starGeo: THREE.BufferGeometry;
  dispose: () => void;
}

function toMergedNonIndexed(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const nonIndexed = parts.map((g) => (g.index ? g.toNonIndexed() : g));
  const merged = mergeGeometries(nonIndexed, false);
  parts.forEach((g) => g.dispose());
  nonIndexed.forEach((g) => g.dispose());
  if (!merged) {
    return new THREE.BufferGeometry();
  }
  return merged;
}

function buildFlutedPineTier(opts: {
  yTop: number;
  yBot: number;
  radius: number;
  lobeCount: number;
  phase: number;
  twist: number;
  radialSegs?: number;
}): {
  foliage: THREE.BufferGeometry;
  snow: THREE.BufferGeometry;
  ridgeTips: THREE.Vector3[];
  lightPts: THREE.Vector3[];
} {
  const { yTop, yBot, radius, lobeCount, phase, twist, radialSegs = 56 } = opts;
  const height = yTop - yBot;

  const evalSurface = (theta: number, v: number, extraR = 0, extraY = 0) => {
    const tAng = theta + v * twist;
    const lobe = Math.sin(tAng * lobeCount + phase);
    const subLobe = Math.cos(tAng * lobeCount * 2 + phase * 1.6);
    const flare = Math.pow(v, 0.82);
    // Deeper feathery conifer branch flutes + graceful drooping-then-upturned bough tips
    const undulate = v * (0.21 * lobe + 0.072 * subLobe);
    const r = Math.max(0.02, radius * flare * (1 + undulate) + extraR);
    const dip = v * v * (0.13 * lobe + 0.055) - Math.pow(v, 3.0) * 0.085;
    const y = yTop - v * height - dip + extraY;
    return {
      x: r * Math.sin(theta),
      y,
      z: r * Math.cos(theta),
      lobe,
      r,
    };
  };

  // 1. Closed-volume Fluted Foliage Tier (outer sculpted boughs + rounded tip + tucked underside)
  const vSteps = [0.0, 0.14, 0.28, 0.44, 0.6, 0.75, 0.88, 0.96, 1.0];
  const fPos: number[] = [];
  const fUv: number[] = [];
  const fIdx: number[] = [];
  const rows = vSteps.length + 2;

  for (let i = 0; i < rows; i++) {
    for (let j = 0; j <= radialSegs; j++) {
      const theta = (j / radialSegs) * Math.PI * 2;
      let pt: { x: number; y: number; z: number };
      if (i < vSteps.length) {
        pt = evalSurface(theta, vSteps[i]);
      } else if (i === vSteps.length) {
        pt = evalSurface(theta, 1.0, -radius * 0.055, -0.042);
      } else {
        const underY = yBot + 0.1;
        const innerR = 0.13;
        pt = { x: innerR * Math.sin(theta), y: underY, z: innerR * Math.cos(theta) };
      }
      fPos.push(pt.x, pt.y, pt.z);
      fUv.push(j / radialSegs, i / (rows - 1));
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < rows - 1; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      fIdx.push(a, b, d);
      fIdx.push(b, c, d);
    }
  }

  const foliage = new THREE.BufferGeometry();
  foliage.setAttribute('position', new THREE.Float32BufferAttribute(fPos, 3));
  foliage.setAttribute('uv', new THREE.Float32BufferAttribute(fUv, 2));
  foliage.setIndex(fIdx);
  foliage.computeVertexNormals();

  // 2. Natural Broken Snow Ridges hugging only the upper bough crests (letting rich pine green show!)
  const snowVFracs = [0.0, 0.22, 0.46, 0.72, 0.9, 1.0];
  const sRows = snowVFracs.length + 1;
  const sPos: number[] = [];
  const sUv: number[] = [];
  const sIdx: number[] = [];

  for (let i = 0; i < sRows; i++) {
    for (let j = 0; j <= radialSegs; j++) {
      const theta = (j / radialSegs) * Math.PI * 2;
      const tAng = theta + 0.45 * twist;
      const lobe = Math.sin(tAng * lobeCount + phase);
      const subLobe = Math.cos(tAng * lobeCount * 2 + phase * 1.6);
      const vMax = THREE.MathUtils.clamp(0.42 + 0.22 * lobe + 0.07 * subLobe, 0.14, 0.78);

      let pt: { x: number; y: number; z: number };
      if (i < snowVFracs.length) {
        const frac = snowVFracs[i];
        const v = frac * vMax;
        const pillow = Math.sin(frac * Math.PI) * 0.025 + 0.015;
        pt = evalSurface(theta, v, pillow * 0.6, pillow);
      } else {
        pt = evalSurface(theta, vMax, -0.012, -0.012);
      }
      sPos.push(pt.x, pt.y, pt.z);
      sUv.push(j / radialSegs, i / (sRows - 1));
    }
  }

  for (let i = 0; i < sRows - 1; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      sIdx.push(a, b, d);
      sIdx.push(b, c, d);
    }
  }

  const snow = new THREE.BufferGeometry();
  snow.setAttribute('position', new THREE.Float32BufferAttribute(sPos, 3));
  snow.setAttribute('uv', new THREE.Float32BufferAttribute(sUv, 2));
  snow.setIndex(sIdx);
  snow.computeVertexNormals();

  // 3. Proud outer bough tips (for ornaments) + spiraled mid-outer surface points (for bright fairy lights)
  const ridgeTips: THREE.Vector3[] = [];
  const lightPts: THREE.Vector3[] = [];
  for (let k = 0; k < lobeCount; k++) {
    const theta = (Math.PI / 2 - phase + k * Math.PI * 2) / lobeCount - twist;
    const tip = evalSurface(theta, 0.94, 0.04, 0.015);
    ridgeTips.push(new THREE.Vector3(tip.x, tip.y, tip.z));

    // Stagger fairy lights along a gentle spiral band across the visible outer boughs
    const vLight = 0.54 + ((k % 3) * 0.14 + 0.08);
    const lTheta = theta + (k % 2 === 0 ? 0.11 : -0.11);
    const lPt = evalSurface(lTheta, vLight, 0.042, 0.028);
    lightPts.push(new THREE.Vector3(lPt.x, lPt.y, lPt.z));
  }

  return { foliage, snow, ridgeTips, lightPts };
}

export function createPineArchetype(seed = 0): PineArchetype {
  const rand = (n: number) => {
    const x = Math.sin((seed + 1) * 91.7 + n * 17.31) * 43758.5453;
    return x - Math.floor(x);
  };

  const trunkParts: THREE.BufferGeometry[] = [];
  const foliageParts: THREE.BufferGeometry[] = [];
  const snowParts: THREE.BufferGeometry[] = [];
  const fairyLightParts: THREE.BufferGeometry[] = [];
  const baubleGroups: THREE.BufferGeometry[][] = [[], [], []];

  // 1. Sturdy tapered trunk with natural root flare grounded at y = 0
  const trunkProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.36, 0.0),
    new THREE.Vector2(0.28, 0.25),
    new THREE.Vector2(0.22, 1.3),
    new THREE.Vector2(0.14, 3.3),
    new THREE.Vector2(0.05, 4.95),
    new THREE.Vector2(0.0, 5.05),
  ];
  trunkParts.push(new THREE.LatheGeometry(trunkProfile, 20));

  // 2. Six Lush Overlapping Feathered Spruce Tiers
  const widthMul = 0.94 + rand(1) * 0.14;
  const tiers = [
    { yTop: 2.18, yBot: 0.72, radius: 1.76 * widthMul, lobeCount: 12, twist: 0.11 },
    { yTop: 2.88, yBot: 1.54, radius: 1.48 * widthMul, lobeCount: 11, twist: -0.09 },
    { yTop: 3.55, yBot: 2.28, radius: 1.21 * widthMul, lobeCount: 10, twist: 0.1 },
    { yTop: 4.18, yBot: 3.0, radius: 0.94 * widthMul, lobeCount: 9, twist: -0.08 },
    { yTop: 4.74, yBot: 3.68, radius: 0.66 * widthMul, lobeCount: 8, twist: 0.07 },
    { yTop: 5.26, yBot: 4.3, radius: 0.39 * widthMul, lobeCount: 7, twist: -0.06 },
  ];

  tiers.forEach((tier, tIdx) => {
    const phase = rand(10 + tIdx) * Math.PI * 2;
    const { foliage, snow, ridgeTips, lightPts } = buildFlutedPineTier({
      ...tier,
      phase,
      radialSegs: tIdx < 3 ? 56 : 42,
    });
    foliageParts.push(foliage);
    snowParts.push(snow);

    // Warm glowing fairy-light micro-bulbs nestled visibly along the outer spruce boughs
    for (let i = 0; i < lightPts.length; i++) {
      const lp = lightPts[i];
      const fGeo = new THREE.SphereGeometry(0.048, 10, 8);
      fGeo.translate(lp.x, lp.y, lp.z);
      fairyLightParts.push(fGeo);
    }

    // Bright colorful Christmas ornaments hanging proud of alternating branch tips
    if (tIdx < 5) {
      for (let i = 0; i < ridgeTips.length; i++) {
        const a0 = ridgeTips[i];
        if ((i + tIdx) % 2 === 0) {
          const bGeo = new THREE.SphereGeometry(0.068, 12, 10);
          bGeo.translate(a0.x, a0.y - 0.032, a0.z);
          baubleGroups[(i + tIdx) % 3].push(bGeo);
        } else if (tIdx < 4) {
          // Extra warm tip fairy light on non-bauble bough crests
          const tipLight = new THREE.SphereGeometry(0.045, 10, 8);
          tipLight.translate(a0.x, a0.y + 0.008, a0.z);
          fairyLightParts.push(tipLight);
        }
      }
    }
  });

  const starGeo = createFacetedTreeStarGeometry(0.25, 0.088, 0.088);

  const trunkGeo = toMergedNonIndexed(trunkParts);
  const foliageGeo = toMergedNonIndexed(foliageParts);
  const snowGeo = toMergedNonIndexed(snowParts);
  const fairyLightGeo = toMergedNonIndexed(fairyLightParts);
  const baubleGeos = baubleGroups.map((arr) => toMergedNonIndexed(arr));

  return {
    trunkGeo,
    foliageGeo,
    snowGeo,
    fairyLightGeo,
    baubleGeos,
    starGeo,
    dispose: () => {
      trunkGeo.dispose();
      foliageGeo.dispose();
      snowGeo.dispose();
      fairyLightGeo.dispose();
      baubleGeos.forEach((g) => g.dispose());
      starGeo.dispose();
    },
  };
}

export function createPineTreeFromArchetype(
  archetype: PineArchetype,
  mats: SharedSceneMaterials,
  scale = 1,
  decoration: boolean | 'full' | 'fairy' | 'none' = 'full',
  castShadow = true
): THREE.Group {
  const group = new THREE.Group();

  const trunk = new THREE.Mesh(archetype.trunkGeo, mats.bark);
  trunk.castShadow = castShadow;
  trunk.receiveShadow = true;
  group.add(trunk);

  const foliage = new THREE.Mesh(archetype.foliageGeo, mats.pineGreen);
  foliage.castShadow = castShadow;
  foliage.receiveShadow = true;
  group.add(foliage);

  const snow = new THREE.Mesh(archetype.snowGeo, mats.snow);
  snow.receiveShadow = true;
  group.add(snow);

  const mode = decoration === true ? 'full' : decoration === false ? 'none' : decoration;
  let fairyLightsMesh: THREE.Mesh | null = null;
  let starMesh: THREE.Mesh | null = null;
  const baubleMeshes: THREE.Mesh[] = [];

  if (mode !== 'none') {
    const fairyMat = mats.lampGlass.clone();
    fairyLightsMesh = new THREE.Mesh(archetype.fairyLightGeo, fairyMat);
    group.add(fairyLightsMesh);
  }

  if (mode === 'full') {
    archetype.baubleGeos.forEach((geo, idx) => {
      const bMat = mats.ornamentGlows[idx % mats.ornamentGlows.length].clone();
      const baubles = new THREE.Mesh(geo, bMat);
      baubleMeshes.push(baubles);
      group.add(baubles);
    });

    const starMat = mats.goldStar.clone();
    starMesh = new THREE.Mesh(archetype.starGeo, starMat);
    group.add(starMesh);
  }

  group.userData = { fairyLightsMesh, starMesh, baubleMeshes, treePhase: Math.random() * 10.0 };

  group.scale.setScalar(scale);
  return group;
}

export function createArcticFox(mats: SharedSceneMaterials): {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  tailGroup: THREE.Group;
  leftEar: THREE.Group;
  rightEar: THREE.Group;
} {
  const group = new THREE.Group();
  group.name = 'Raposa_Artica';

  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  // Anatomical curved sitting torso
  const hips = new THREE.Mesh(new THREE.SphereGeometry(0.185, 24, 18), mats.furWhite);
  hips.scale.set(0.92, 1.05, 1.18);
  hips.position.set(0, 0.16, -0.04);
  hips.castShadow = true;
  bodyGroup.add(hips);

  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.165, 24, 18), mats.furWhite);
  chest.scale.set(0.88, 1.18, 0.96);
  chest.position.set(0, 0.36, 0.05);
  chest.rotation.x = -0.12;
  chest.castShadow = true;
  bodyGroup.add(chest);

  // Fluffy winter chest bib in soft cream
  const bib = new THREE.Mesh(new THREE.SphereGeometry(0.15, 22, 16), mats.reindeerCream);
  bib.scale.set(0.92, 1.2, 0.75);
  bib.position.set(0, 0.38, 0.14);
  bodyGroup.add(bib);

  // Rounded sitting haunches & tucked hind paws
  for (const side of [-1, 1]) {
    const haunch = new THREE.Mesh(new THREE.SphereGeometry(0.12, 20, 16), mats.furWhite);
    haunch.scale.set(0.68, 1.05, 1.24);
    haunch.position.set(side * 0.138, 0.14, -0.05);
    haunch.rotation.z = side * 0.12;
    haunch.castShadow = true;
    bodyGroup.add(haunch);

    const hindPaw = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.08, 8, 12), mats.furWhite);
    hindPaw.rotation.x = Math.PI / 2;
    hindPaw.position.set(side * 0.135, 0.032, 0.07);
    bodyGroup.add(hindPaw);

    // Front forelegs & dainty paws
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.026, 0.32, 12), mats.furWhite);
    leg.position.set(side * 0.076, 0.16, 0.14);
    leg.rotation.x = 0.08;
    leg.castShadow = true;
    bodyGroup.add(leg);

    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.036, 14, 10), mats.furWhite);
    paw.scale.set(0.92, 0.62, 1.3);
    paw.position.set(side * 0.076, 0.026, 0.18);
    bodyGroup.add(paw);
  }

  // Articulated bushy tail: curved crescent sweeping gracefully
  const tailGroup = new THREE.Group();
  tailGroup.position.set(0, 0.12, -0.16);
  bodyGroup.add(tailGroup);

  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.12, 0.04, -0.1),
    new THREE.Vector3(0.24, 0.07, -0.06),
    new THREE.Vector3(0.28, 0.08, 0.1),
    new THREE.Vector3(0.22, 0.09, 0.22),
  ]);
  const tailGeo = createTaperedCurveGeometry(tailCurve, 32, 18, (t) => {
    return 0.04 + Math.sin(t * Math.PI) * 0.085;
  });
  const tailMesh = new THREE.Mesh(tailGeo, mats.furWhite);
  tailMesh.castShadow = true;
  tailGroup.add(tailMesh);

  // Snowy tip puff on tail
  const tailTip = new THREE.Mesh(new THREE.SphereGeometry(0.052, 14, 12), mats.snow);
  tailTip.scale.set(0.9, 0.9, 1.2);
  tailTip.position.set(0.22, 0.09, 0.22);
  tailGroup.add(tailTip);

  // Festive winter scarf wrapped around the neck with fluttering tails
  const scarfRing = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.032, 14, 32), mats.festiveRed);
  scarfRing.rotation.x = Math.PI / 2 + 0.12;
  scarfRing.position.set(0, 0.5, 0.07);
  bodyGroup.add(scarfRing);

  const scarfTrim = new THREE.Mesh(new THREE.TorusGeometry(0.138, 0.008, 10, 32), mats.goldStar);
  scarfTrim.rotation.x = Math.PI / 2 + 0.12;
  scarfTrim.position.set(0, 0.5, 0.07);
  bodyGroup.add(scarfTrim);

  for (const [tx, tz, rz, len] of [
    [-0.06, 0.16, -0.22, 0.16],
    [-0.02, 0.18, -0.08, 0.12],
  ]) {
    const tailStrip = new THREE.Mesh(new THREE.BoxGeometry(0.042, len, 0.018), mats.festiveRed);
    tailStrip.position.set(tx, 0.44 - len * 0.4, tz);
    tailStrip.rotation.z = rz;
    tailStrip.rotation.x = -0.15;
    bodyGroup.add(tailStrip);
  }

  // Articulated Head & Expressive Face
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.6, 0.09);
  bodyGroup.add(headGroup);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.145, 26, 20), mats.furWhite);
  cranium.scale.set(1.08, 0.92, 1.02);
  cranium.castShadow = true;
  headGroup.add(cranium);

  // Iconic Arctic Fox Fluffy Cheek Ruffs
  for (const side of [-1, 1]) {
    const cheekFluff = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), mats.furWhite);
    cheekFluff.scale.set(1.35, 0.8, 0.85);
    cheekFluff.position.set(side * 0.115, -0.02, 0.03);
    cheekFluff.rotation.z = side * 0.22;
    headGroup.add(cheekFluff);
  }

  // Delicate tapered fox snout
  const snoutProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.078, 0.04),
    new THREE.Vector2(0.05, 0.11),
    new THREE.Vector2(0.022, 0.17),
    new THREE.Vector2(0.0, 0.185),
  ];
  const snoutGeo = new THREE.LatheGeometry(snoutProfile, 24);
  snoutGeo.rotateX(Math.PI / 2 + 0.1);
  const snout = new THREE.Mesh(snoutGeo, mats.furWhite);
  snout.scale.set(0.92, 0.82, 1.0);
  snout.position.set(0, -0.022, 0.085);
  headGroup.add(snout);

  // Shiny coal nose
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.022, 14, 12), mats.darkCoal);
  nose.position.set(0, -0.038, 0.265);
  headGroup.add(nose);

  // Big expressive almond-shaped eyes
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.024, 14, 12), mats.darkCoal);
    eye.scale.set(0.85, 1.15, 0.9);
    eye.position.set(side * 0.072, 0.032, 0.125);
    eye.rotation.z = -side * 0.18;
    headGroup.add(eye);

    const sparkleA = new THREE.Mesh(new THREE.SphereGeometry(0.0075, 8, 8), mats.furWhite);
    sparkleA.position.set(side * 0.078, 0.04, 0.145);
    headGroup.add(sparkleA);

    const sparkleB = new THREE.Mesh(new THREE.SphereGeometry(0.004, 6, 6), mats.furWhite);
    sparkleB.position.set(side * 0.068, 0.024, 0.144);
    headGroup.add(sparkleB);
  }

  // Articulated Ears
  const leftEar = new THREE.Group();
  leftEar.position.set(-0.092, 0.11, -0.01);
  leftEar.rotation.z = 0.26;
  leftEar.rotation.x = 0.1;
  headGroup.add(leftEar);

  const rightEar = new THREE.Group();
  rightEar.position.set(0.092, 0.11, -0.01);
  rightEar.rotation.z = -0.26;
  rightEar.rotation.x = 0.1;
  headGroup.add(rightEar);

  for (const [earGroup, side] of [[leftEar, -1], [rightEar, 1]] as const) {
    const outerEar = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.15, 16), mats.furWhite);
    outerEar.scale.set(1.0, 1.0, 0.52);
    outerEar.position.y = 0.065;
    earGroup.add(outerEar);

    // Dark charcoal ear tip characteristic of foxes
    const darkTip = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.05, 12), mats.darkCoal);
    darkTip.scale.set(1.0, 1.0, 0.5);
    darkTip.position.y = 0.115;
    earGroup.add(darkTip);

    // Soft warm cream inner ear tuft
    const innerEar = new THREE.Mesh(new THREE.ConeGeometry(0.034, 0.1, 14), mats.reindeerCream);
    innerEar.scale.set(0.9, 1.0, 0.38);
    innerEar.position.set(0, 0.052, 0.014);
    earGroup.add(innerEar);
  }

  return { group, bodyGroup, headGroup, tailGroup, leftEar, rightEar };
}

export function createSnowBunny(mats: SharedSceneMaterials): {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  tailGroup: THREE.Group;
  leftEar: THREE.Group;
  rightEar: THREE.Group;
  noseGroup: THREE.Group;
  frontPaws: THREE.Group;
} {
  const group = new THREE.Group();
  group.name = 'Coelho_Da_Neve';

  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  // Plump pear-shaped body with round potbelly and cute hunched back
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.175, 26, 20), mats.furWhite);
  body.scale.set(0.94, 0.96, 1.22);
  body.position.set(0, 0.165, -0.02);
  body.castShadow = true;
  bodyGroup.add(body);

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.135, 20, 16), mats.reindeerCream);
  belly.scale.set(0.86, 1.05, 0.52);
  belly.position.set(0, 0.165, 0.1);
  bodyGroup.add(belly);

  // Strong thumper hind haunches & long snowy hare feet
  for (const side of [-1, 1]) {
    const haunch = new THREE.Mesh(new THREE.SphereGeometry(0.105, 20, 16), mats.furWhite);
    haunch.scale.set(0.72, 1.05, 1.25);
    haunch.position.set(side * 0.12, 0.125, -0.06);
    haunch.castShadow = true;
    bodyGroup.add(haunch);

    const hindFoot = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.11, 8, 14), mats.furWhite);
    hindFoot.rotation.x = Math.PI / 2;
    hindFoot.position.set(side * 0.12, 0.034, 0.03);
    hindFoot.castShadow = true;
    bodyGroup.add(hindFoot);

    for (let t = -1; t <= 1; t++) {
      const toePad = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), mats.reindeerCream);
      toePad.position.set(side * 0.12 + t * 0.014, 0.022, 0.095);
      bodyGroup.add(toePad);
    }
  }

  // Dainty front paws (can lift during grooming / standing periscope pose)
  const frontPaws = new THREE.Group();
  frontPaws.position.set(0, 0.14, 0.11);
  bodyGroup.add(frontPaws);

  for (const side of [-1, 1]) {
    const paw = new THREE.Mesh(new THREE.CapsuleGeometry(0.025, 0.07, 8, 12), mats.furWhite);
    paw.position.set(side * 0.058, -0.04, 0.04);
    paw.rotation.x = 0.35;
    paw.castShadow = true;
    frontPaws.add(paw);
  }

  // Fluffy round pom-pom cotton tail cluster
  const tailGroup = new THREE.Group();
  tailGroup.position.set(0, 0.16, -0.21);
  bodyGroup.add(tailGroup);

  const mainTail = new THREE.Mesh(new THREE.SphereGeometry(0.068, 18, 14), mats.snow);
  mainTail.castShadow = true;
  tailGroup.add(mainTail);

  for (let p = 0; p < 4; p++) {
    const ang = (p / 4) * Math.PI * 2;
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), mats.snow);
    puff.position.set(Math.cos(ang) * 0.035, Math.sin(ang) * 0.035, -0.02);
    tailGroup.add(puff);
  }

  // Head & Chubby Face
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.33, 0.11);
  bodyGroup.add(headGroup);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.122, 24, 20), mats.furWhite);
  head.scale.set(1.06, 0.94, 1.02);
  head.castShadow = true;
  headGroup.add(head);

  // Chubby cheek puffs
  for (const side of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.062, 16, 12), mats.furWhite);
    cheek.scale.set(1.12, 0.9, 0.85);
    cheek.position.set(side * 0.072, -0.03, 0.06);
    headGroup.add(cheek);
  }

  // Twitching nose & mouth group
  const noseGroup = new THREE.Group();
  noseGroup.position.set(0, -0.016, 0.122);
  headGroup.add(noseGroup);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.02, 12, 10), mats.reindeerCream);
  nose.scale.set(1.1, 0.8, 0.9);
  noseGroup.add(nose);

  const philtrum = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.022, 0.01), mats.darkCoal);
  philtrum.position.set(0, -0.016, 0.01);
  noseGroup.add(philtrum);

  // Big shiny rabbit eyes
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 14, 12), mats.darkCoal);
    eye.position.set(side * 0.058, 0.024, 0.096);
    headGroup.add(eye);

    const eyeGlintA = new THREE.Mesh(new THREE.SphereGeometry(0.007, 8, 8), mats.furWhite);
    eyeGlintA.position.set(side * 0.064, 0.03, 0.114);
    headGroup.add(eyeGlintA);

    const eyeGlintB = new THREE.Mesh(new THREE.SphereGeometry(0.0035, 6, 6), mats.furWhite);
    eyeGlintB.position.set(side * 0.055, 0.018, 0.113);
    headGroup.add(eyeGlintB);
  }

  // Articulated Tall Spoon Ears
  const leftEar = new THREE.Group();
  leftEar.position.set(-0.048, 0.095, -0.015);
  leftEar.rotation.z = 0.18;
  leftEar.rotation.x = -0.08;
  headGroup.add(leftEar);

  const rightEar = new THREE.Group();
  rightEar.position.set(0.048, 0.095, -0.015);
  rightEar.rotation.z = -0.32;
  rightEar.rotation.x = 0.14;
  headGroup.add(rightEar);

  for (const [earGroup, side] of [[leftEar, -1], [rightEar, 1]] as const) {
    const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.16, 10, 16), mats.furWhite);
    ear.scale.set(0.95, 1.0, 0.46);
    ear.position.y = 0.09;
    earGroup.add(ear);

    const innerEar = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.12, 8, 12), mats.reindeerCream);
    innerEar.scale.set(0.85, 1.0, 0.38);
    innerEar.position.set(0, 0.082, 0.012);
    earGroup.add(innerEar);
  }

  // Cute little holiday holly leaf & red berry behind one ear
  const hollyLeaf = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.05, 8), mats.pineGreen);
  hollyLeaf.rotation.z = -0.65;
  hollyLeaf.position.set(-0.08, 0.1, -0.02);
  headGroup.add(hollyLeaf);

  const berry = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), mats.festiveRed);
  berry.position.set(-0.075, 0.09, -0.01);
  headGroup.add(berry);

  return { group, bodyGroup, headGroup, tailGroup, leftEar, rightEar, noseGroup, frontPaws };
}

export function createSnowOwl(mats: SharedSceneMaterials): {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftWing: THREE.Group;
  rightWing: THREE.Group;
  tailGroup: THREE.Group;
} {
  const group = new THREE.Group();
  group.name = 'Coruja_Da_Neve';

  // Rustic snow-capped bark wood branch/perch base
  const perch = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.44, 16), mats.bark);
  perch.rotation.z = Math.PI / 2;
  perch.position.set(0, -0.04, 0);
  perch.castShadow = true;
  group.add(perch);

  const perchSnow = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.045, 0.14), mats.snow);
  perchSnow.position.set(0, 0.045, 0);
  group.add(perchSnow);

  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  // Plump, rotund, regal snowy owl body
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.185, 26, 22), mats.furWhite);
  body.scale.set(0.96, 1.25, 0.94);
  body.position.set(0, 0.26, -0.01);
  body.castShadow = true;
  bodyGroup.add(body);

  // Soft layered chest bib in cream
  const breast = new THREE.Mesh(new THREE.SphereGeometry(0.145, 22, 16), mats.reindeerCream);
  breast.scale.set(0.88, 1.15, 0.58);
  breast.position.set(0, 0.24, 0.09);
  bodyGroup.add(breast);

  // Fluffy feather trousers covering legs down to feet
  for (const side of [-1, 1]) {
    const trouser = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.038, 0.14, 14), mats.furWhite);
    trouser.position.set(side * 0.065, 0.09, 0.02);
    trouser.castShadow = true;
    bodyGroup.add(trouser);

    // Powerful curved talons firmly clasping around the perch
    for (let c = -1; c <= 1; c++) {
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.05, 10), mats.carrotOrange);
      claw.rotation.x = Math.PI / 2 + 0.35;
      claw.position.set(side * 0.065 + c * 0.022, 0.032, 0.06);
      bodyGroup.add(claw);

      const clawTip = new THREE.Mesh(new THREE.ConeGeometry(0.007, 0.02, 8), mats.darkCoal);
      clawTip.rotation.x = Math.PI / 2 + 0.55;
      clawTip.position.set(side * 0.065 + c * 0.022, 0.016, 0.08);
      bodyGroup.add(clawTip);
    }
    // Rear gripping talon
    const backClaw = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.04, 8), mats.darkCoal);
    backClaw.rotation.x = -Math.PI / 2 - 0.2;
    backClaw.position.set(side * 0.065, 0.024, -0.06);
    bodyGroup.add(backClaw);
  }

  // Fan-shaped tail feathers peeking downward behind
  const tailGroup = new THREE.Group();
  tailGroup.position.set(0, 0.12, -0.12);
  bodyGroup.add(tailGroup);

  for (let f = -2; f <= 2; f++) {
    const feather = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.18, 0.012), mats.furWhite);
    feather.position.set(f * 0.024, -0.07, -Math.abs(f) * 0.01);
    feather.rotation.z = -f * 0.06;
    feather.rotation.x = 0.35;
    feather.castShadow = true;
    tailGroup.add(feather);
  }

  // Articulated Layered Flight Wings (mounted at shoulder pivots)
  const leftWing = new THREE.Group();
  leftWing.position.set(-0.16, 0.33, 0.0);
  leftWing.rotation.z = 0.12;
  bodyGroup.add(leftWing);

  const rightWing = new THREE.Group();
  rightWing.position.set(0.16, 0.33, 0.0);
  rightWing.rotation.z = -0.12;
  bodyGroup.add(rightWing);

  for (const [wingGroup, side] of [[leftWing, -1], [rightWing, 1]] as const) {
    const shoulderCovert = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 14), mats.furWhite);
    shoulderCovert.scale.set(0.38, 1.15, 0.85);
    shoulderCovert.position.set(0, -0.04, 0);
    shoulderCovert.castShadow = true;
    wingGroup.add(shoulderCovert);

    // Primary flight feather tier tapering down past the body
    for (let p = 0; p < 4; p++) {
      const flightFeather = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.26 - p * 0.03, 0.012), mats.furWhite);
      flightFeather.position.set(side * 0.012, -0.12 - p * 0.025, (p - 1.5) * 0.028);
      flightFeather.rotation.x = -0.25;
      flightFeather.rotation.z = side * (0.08 + p * 0.04);
      flightFeather.castShadow = true;
      wingGroup.add(flightFeather);
    }
  }

  // Articulated Head & Iconic Facial Disc
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.46, 0.02);
  bodyGroup.add(headGroup);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 26, 22), mats.furWhite);
  head.scale.set(1.1, 0.94, 1.0);
  head.castShadow = true;
  headGroup.add(head);

  // Twin Concave Heart/Disc Facial Veil Plates
  for (const side of [-1, 1]) {
    const discOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.018, 24), mats.reindeerCream);
    discOuter.rotation.x = Math.PI / 2;
    discOuter.position.set(side * 0.052, 0.012, 0.108);
    headGroup.add(discOuter);

    const discRim = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.012, 10, 24), mats.furWhite);
    discRim.position.set(side * 0.052, 0.012, 0.118);
    headGroup.add(discRim);

    // Feathered brow ridge overhang for that wise gaze
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.07, 8, 12), mats.furWhite);
    brow.rotation.z = -side * 0.24;
    brow.position.set(side * 0.052, 0.065, 0.12);
    headGroup.add(brow);

    // Mesmerizing glowing amber eye with deep pupil and double glassy sparkles
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.032, 16, 14), mats.goldStar);
    iris.position.set(side * 0.052, 0.014, 0.122);
    headGroup.add(iris);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.02, 14, 12), mats.darkCoal);
    pupil.position.set(side * 0.052, 0.014, 0.138);
    headGroup.add(pupil);

    const glintA = new THREE.Mesh(new THREE.SphereGeometry(0.007, 8, 8), mats.furWhite);
    glintA.position.set(side * 0.058, 0.022, 0.152);
    headGroup.add(glintA);

    const glintB = new THREE.Mesh(new THREE.SphereGeometry(0.0035, 6, 6), mats.furWhite);
    glintB.position.set(side * 0.046, 0.008, 0.151);
    headGroup.add(glintB);

    // Feathered horn ear crest tufts
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.08, 12), mats.furWhite);
    tuft.position.set(side * 0.088, 0.11, 0.01);
    tuft.rotation.z = -side * 0.42;
    headGroup.add(tuft);
  }

  // Downward-hooked sharp beak nestled in center
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.062, 14), mats.darkCoal);
  beak.rotation.x = Math.PI / 2 + 0.48;
  beak.position.set(0, -0.018, 0.145);
  headGroup.add(beak);

  return { group, bodyGroup, headGroup, leftWing, rightWing, tailGroup };
}

export function createCandyCane(mats: SharedSceneMaterials): THREE.Group {
  const group = new THREE.Group();

  // 1. Sculpted J-Hook Candy Cane (buried shaft from y = -0.22 up into a true semicircular hook)
  const hookRadius = 0.225;
  const hookCenterX = hookRadius;
  const hookBaseY = 1.08;
  const curvePts: THREE.Vector3[] = [
    new THREE.Vector3(0, -0.22, 0),
    new THREE.Vector3(0, 0.25, 0),
    new THREE.Vector3(0, 0.72, 0),
    new THREE.Vector3(0, hookBaseY, 0),
  ];
  for (let i = 1; i <= 12; i++) {
    const ang = Math.PI - (i / 12) * Math.PI;
    curvePts.push(
      new THREE.Vector3(
        hookCenterX + Math.cos(ang) * hookRadius,
        hookBaseY + Math.sin(ang) * hookRadius,
        0
      )
    );
  }
  curvePts.push(new THREE.Vector3(hookRadius * 2, hookBaseY - 0.14, 0));

  const curve = new THREE.CatmullRomCurve3(curvePts, false, 'centripetal', 0.5);
  const caneRadius = 0.088;
  const caneGeo = createTaperedCurveGeometry(
    curve,
    96,
    28,
    (t) => {
      // Smooth rounded peppermint tip dome at the hook end
      if (t > 0.962) {
        const u = (t - 0.962) / 0.038;
        return caneRadius * Math.cos(Math.min(1, u) * Math.PI * 0.48);
      }
      return caneRadius;
    },
    true
  );
  const cane = new THREE.Mesh(caneGeo, mats.candyStripe);
  cane.castShadow = true;
  cane.receiveShadow = true;
  group.add(cane);

  // 2. Compacted snowbank collar hugging the cane entry point so it looks firmly jammed in snow
  const snowCollar = new THREE.Mesh(
    new THREE.TorusGeometry(0.115, 0.055, 12, 22),
    mats.snow
  );
  snowCollar.rotation.x = Math.PI / 2;
  snowCollar.scale.set(1.1, 1.0, 0.65);
  snowCollar.position.y = 0.035;
  snowCollar.receiveShadow = true;
  group.add(snowCollar);

  for (let m = 0; m < 5; m++) {
    const ang = (m / 5) * Math.PI * 2 + 0.35;
    const dist = 0.12 + (m % 2) * 0.04;
    const clump = new THREE.Mesh(new THREE.DodecahedronGeometry(0.085, 1), mats.snow);
    clump.scale.set(1.35, 0.52, 1.15);
    clump.position.set(Math.cos(ang) * dist, 0.028, Math.sin(ang) * dist);
    clump.rotation.y = ang;
    clump.receiveShadow = true;
    group.add(clump);
  }

  // 3. Sculpted Satin Ribbon Bow + Tails + Holly Sprig wrapped snugly at y = 0.88
  const ribbonCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.093, 0.093, 0.068, 22),
    mats.ribbonGreen
  );
  ribbonCollar.position.y = 0.88;
  group.add(ribbonCollar);

  const bowGroup = new THREE.Group();
  bowGroup.position.set(0, 0.88, 0.09);
  group.add(bowGroup);

  for (const side of [-1, 1]) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.024, 12, 24), mats.ribbonGreen);
    loop.scale.set(1.28, 0.82, 0.65);
    loop.position.set(side * 0.095, 0.025, 0);
    loop.rotation.z = side * 0.28;
    loop.rotation.y = -side * 0.25;
    bowGroup.add(loop);

    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.22, 0.014), mats.ribbonGreen);
    tail.position.set(side * 0.062, -0.11, 0.01);
    tail.rotation.z = side * 0.32;
    tail.rotation.x = -0.14;
    bowGroup.add(tail);
  }

  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.04, 16, 12), mats.ribbonGreen);
  knot.scale.set(1.0, 0.9, 0.85);
  bowGroup.add(knot);

  // Tiny festive red holly berries nestled in the ribbon knot
  for (const [bx, by, bz] of [
    [-0.018, 0.018, 0.036],
    [0.018, 0.015, 0.036],
    [0.0, -0.012, 0.038],
  ]) {
    const berry = new THREE.Mesh(new THREE.SphereGeometry(0.017, 10, 8), mats.festiveRed);
    berry.position.set(bx, by, bz);
    bowGroup.add(berry);
  }

  return group;
}

export function createGiftBox(
  mats: SharedSceneMaterials,
  boxColor: number,
  ribbonColor: number,
  size = 0.48
): THREE.Group {
  const group = new THREE.Group();
  const boxMat = new THREE.MeshStandardMaterial({
    color: boxColor,
    roughness: 0.42,
    metalness: 0.06,
  });
  const ribMat = new THREE.MeshStandardMaterial({
    color: ribbonColor,
    roughness: 0.24,
    metalness: 0.72,
  });

  const body = new THREE.Mesh(new THREE.BoxGeometry(size, size * 0.88, size), boxMat);
  body.position.y = (size * 0.88) / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const lid = new THREE.Mesh(new THREE.BoxGeometry(size * 1.07, size * 0.18, size * 1.07), boxMat);
  lid.position.y = size * 0.88;
  lid.castShadow = true;
  group.add(lid);

  const rib1 = new THREE.Mesh(
    new THREE.BoxGeometry(size * 1.09, size * 0.99, size * 0.17),
    ribMat
  );
  rib1.position.y = (size * 0.96) / 2;
  group.add(rib1);

  const rib2 = new THREE.Mesh(
    new THREE.BoxGeometry(size * 0.17, size * 0.99, size * 1.09),
    ribMat
  );
  rib2.position.y = (size * 0.96) / 2;
  group.add(rib2);

  const bow = new THREE.Mesh(new THREE.TorusKnotGeometry(size * 0.14, size * 0.032, 64, 16), ribMat);
  bow.position.y = size * 1.02;
  bow.rotation.x = Math.PI / 2;
  group.add(bow);

  void mats;
  return group;
}

export function createStump(mats: SharedSceneMaterials): THREE.Group {
  const group = new THREE.Group();

  const stumpPoints = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(1.02, 0.0),
    new THREE.Vector2(0.84, 0.22),
    new THREE.Vector2(0.75, 0.48),
    new THREE.Vector2(0.78, 0.68),
    new THREE.Vector2(0.0, 0.68),
  ];
  const stumpBody = new THREE.Mesh(new THREE.LatheGeometry(stumpPoints, 48), mats.bark);
  stumpBody.castShadow = true;
  stumpBody.receiveShadow = true;
  group.add(stumpBody);

  const topDisc = new THREE.Mesh(new THREE.CircleGeometry(0.77, 48), mats.stumpTop);
  topDisc.rotation.x = -Math.PI / 2;
  topDisc.position.y = 0.682;
  topDisc.receiveShadow = true;
  group.add(topDisc);

  const snowPatch = new THREE.Mesh(new THREE.SphereGeometry(0.28, 24, 18), mats.snow);
  snowPatch.scale.set(1.4, 0.42, 1.1);
  snowPatch.position.set(-0.44, 0.64, 0.34);
  group.add(snowPatch);
  return group;
}

export function createDrum(mats: SharedSceneMaterials): THREE.Group {
  const group = new THREE.Group();

  const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.62, 48), mats.walnut);
  shell.position.y = 0.31;
  shell.castShadow = true;
  shell.receiveShadow = true;
  group.add(shell);

  for (const ry of [0.06, 0.59]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.04, 20, 56), mats.brass);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = ry;
    group.add(rim);
  }

  for (let i = 0; i < 10; i++) {
    const ang = (i / 10) * Math.PI * 2;
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.54, 14), mats.brass);
    rod.position.set(Math.cos(ang) * 0.7, 0.32, Math.sin(ang) * 0.7);
    group.add(rod);
  }

  return group;
}

export function createLadder(mats: SharedSceneMaterials): THREE.Group {
  const group = new THREE.Group();
  const railGeo = new THREE.CylinderGeometry(0.055, 0.06, 4.1, 20);

  for (const side of [-0.36, 0.36]) {
    const rail = new THREE.Mesh(railGeo, mats.walnut);
    rail.position.set(side, 2.05, 0);
    rail.castShadow = true;
    group.add(rail);
  }

  const rungGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.74, 20);
  for (let i = 0; i < 7; i++) {
    const rung = new THREE.Mesh(rungGeo, mats.walnut);
    rung.rotation.z = Math.PI / 2;
    rung.position.y = 0.45 + i * 0.54;
    rung.castShadow = true;
    group.add(rung);
  }

  return group;
}
