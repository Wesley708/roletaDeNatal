import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { WheelSlice } from '../types/roleta';
import { createHubButtonTexture, createWheelFaceTexture } from './roletaTextures';
import { SharedSceneMaterials } from './roletaCharacters';

export interface MarqueeBulb {
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  baseColor: THREE.Color;
  index: number;
}

export interface WheelRig {
  root: THREE.Group;
  wheelDiscGroup: THREE.Group;
  clapperPivot: THREE.Group;
  hubMesh: THREE.Mesh;
  marqueeBulbs: MarqueeBulb[];
  updateSlices: (slices: WheelSlice[], maxAnisotropy: number) => void;
  updateMarquee: (elapsed: number, spinning: boolean) => void;
  dispose: () => void;
}

const MARQUEE_COLORS = [0xffdf6b, 0xff4b5c, 0x38d399, 0x60a5fa, 0xfbbf24, 0xf472b6];

export function buildWheelRig(
  slices: WheelSlice[],
  mats: SharedSceneMaterials,
  maxAnisotropy: number
): WheelRig {
  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeos.push(g);
    return g;
  };

  const root = new THREE.Group();
  root.name = 'Roleta_Natalina_Principal';

  const wheelCenterY = 3.52;
  const wheelRadius = 2.65;
  const rimRadius = 2.76;

  // 1. Carved Heavy Walnut Stand, Elevated Clearance Plinth & Architectural Braces
  // Ground base foot plinth
  const standBaseGeo = trackGeo(new RoundedBoxGeometry(4.6, 0.18, 0.96, 4, 0.06));
  const standBase = new THREE.Mesh(standBaseGeo, mats.walnut);
  standBase.position.set(0, 0.09, -0.08);
  standBase.castShadow = true;
  standBase.receiveShadow = true;
  root.add(standBase);

  // Stepped brass perimeter footing strip
  const standBrassTrimGeo = trackGeo(new RoundedBoxGeometry(4.68, 0.035, 1.02, 2, 0.015));
  const standBrassTrim = new THREE.Mesh(standBrassTrimGeo, mats.brass);
  standBrassTrim.position.set(0, 0.02, -0.08);
  root.add(standBrassTrim);

  // Left & Right stepped plinth blocks supporting the stanchion pillars
  const stanchionPlinthGeo = trackGeo(new RoundedBoxGeometry(1.42, 0.13, 0.78, 3, 0.03));
  for (const sx of [-1.55, 1.55]) {
    const stPlinth = new THREE.Mesh(stanchionPlinthGeo, mats.walnut);
    stPlinth.position.set(sx, 0.245, -0.08);
    stPlinth.castShadow = true;
    stPlinth.receiveShadow = true;
    root.add(stPlinth);

    const stTrim = new THREE.Mesh(
      trackGeo(new RoundedBoxGeometry(1.46, 0.025, 0.82, 2, 0.01)),
      mats.brass
    );
    stTrim.position.set(sx, 0.315, -0.08);
    root.add(stTrim);
  }

  // Recessed center cradle bridge under the wheel (leaving 48cm open air beneath bottom bulbs!)
  const centerBridgeGeo = trackGeo(new RoundedBoxGeometry(1.68, 0.06, 0.68, 2, 0.02));
  const centerBridge = new THREE.Mesh(centerBridgeGeo, mats.walnut);
  centerBridge.position.set(0, 0.21, -0.08);
  centerBridge.receiveShadow = true;
  root.add(centerBridge);

  // Front centered ornate brass plaque on pedestal with festive inscription
  const plaqueGeo = trackGeo(new RoundedBoxGeometry(1.38, 0.22, 0.05, 3, 0.02));
  const plaque = new THREE.Mesh(plaqueGeo, mats.brass);
  plaque.position.set(0, 0.11, 0.42);
  root.add(plaque);

  const plaqueInnerGeo = trackGeo(new RoundedBoxGeometry(1.24, 0.15, 0.055, 2, 0.01));
  const plaqueInner = new THREE.Mesh(plaqueInnerGeo, mats.festiveRed);
  plaqueInner.position.set(0, 0.11, 0.425);
  root.add(plaqueInner);

  const plaqueGem = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.06, 18, 14)), mats.brass);
  plaqueGem.scale.set(1.1, 1.1, 0.45);
  plaqueGem.position.set(0, 0.11, 0.455);
  root.add(plaqueGem);

  for (const bx of [-0.56, -0.28, 0.28, 0.56]) {
    const rivet = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.024, 12, 10)), mats.brass);
    rivet.position.set(bx, 0.11, 0.452);
    root.add(rivet);
  }

  // Turned wooden stand finials & brass feet caps on base corners
  const finialProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.22, 0.0),
    new THREE.Vector2(0.2, 0.22),
    new THREE.Vector2(0.13, 0.38),
    new THREE.Vector2(0.18, 0.5),
    new THREE.Vector2(0.07, 0.64),
    new THREE.Vector2(0.0, 0.7),
  ];
  const finialGeo = trackGeo(new THREE.LatheGeometry(finialProfile, 40));
  for (const sx of [-2.32, 2.32]) {
    const post = new THREE.Mesh(finialGeo, mats.walnut);
    post.position.set(sx, 0, -0.08);
    post.castShadow = true;
    root.add(post);

    const collar = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.14, 0.022, 12, 28)), mats.brass);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(sx, 0.38, -0.08);
    root.add(collar);

    const cap = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.09, 20, 16)), mats.brass);
    cap.position.set(sx, 0.7, -0.08);
    root.add(cap);
  }

  // Heavy turned walnut stanchion pillars + sweeping curved forged brass cradle brackets
  const pillarGeo = trackGeo(new THREE.CylinderGeometry(0.13, 0.17, 1.35, 32));
  const pillarCapitalGeo = trackGeo(new THREE.CylinderGeometry(0.19, 0.13, 0.12, 32));
  const collarBracketGeo = trackGeo(new THREE.CylinderGeometry(0.1, 0.1, 0.12, 20));

  for (const sx of [-1.55, 1.55]) {
    const sign = sx > 0 ? 1 : -1;

    // Upright main turned pillar
    const pillar = new THREE.Mesh(pillarGeo, mats.walnut);
    pillar.position.set(sx, 0.98, -0.16);
    pillar.castShadow = true;
    root.add(pillar);

    // Turned brass base collar
    const baseCollar = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.17, 0.03, 14, 32)), mats.brass);
    baseCollar.rotation.x = Math.PI / 2;
    baseCollar.position.set(sx, 0.33, -0.16);
    root.add(baseCollar);

    // Carved brass capital atop pillar
    const capital = new THREE.Mesh(pillarCapitalGeo, mats.brass);
    capital.position.set(sx, 1.68, -0.16);
    capital.castShadow = true;
    root.add(capital);

    // Diagonal angled walnut diagonal brace strut
    const braceGeo = trackGeo(new THREE.CylinderGeometry(0.09, 0.11, 1.15, 24));
    const brace = new THREE.Mesh(braceGeo, mats.walnut);
    brace.position.set(sx + sign * 0.38, 0.92, -0.16);
    brace.rotation.z = -sign * 0.38;
    brace.castShadow = true;
    root.add(brace);

    // Forged brass curved cradle scroll arm reaching up to wheel flank
    const scrollCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx, 1.68, -0.12),
      new THREE.Vector3(sign * 2.05, 2.05, -0.08),
      new THREE.Vector3(sign * 2.55, 2.55, -0.04),
      new THREE.Vector3(sign * 2.68, 3.05, -0.02),
    ]);
    const scrollGeo = trackGeo(new THREE.TubeGeometry(scrollCurve, 28, 0.052, 14, false));
    const scrollArm = new THREE.Mesh(scrollGeo, mats.brass);
    scrollArm.castShadow = true;
    root.add(scrollArm);

    const mountCollar = new THREE.Mesh(collarBracketGeo, mats.brass);
    mountCollar.position.set(sign * 2.68, 3.05, -0.02);
    mountCollar.rotation.z = sign * 0.42;
    root.add(mountCollar);
  }

  // Sculpted organic snow drifts banked luxuriously around the stand base (apron, corners & flanks)
  const snowApronGroup = new THREE.Group();
  snowApronGroup.name = 'Neve_Base_Roleta';
  root.add(snowApronGroup);

  const baseSnowPuffs: Array<[number, number, number, number, number, number]> = [
    // Front undulating apron
    [-2.1, 0.12, 0.46, 0.48, 1.45, 0.85],
    [-1.5, 0.16, 0.52, 0.54, 1.6, 0.95],
    [-0.85, 0.18, 0.56, 0.58, 1.55, 0.9],
    [-0.2, 0.19, 0.58, 0.62, 1.7, 0.98],
    [0.45, 0.18, 0.56, 0.59, 1.6, 0.92],
    [1.1, 0.17, 0.52, 0.55, 1.55, 0.9],
    [1.75, 0.14, 0.48, 0.5, 1.45, 0.88],
    [2.25, 0.11, 0.42, 0.44, 1.35, 0.82],
    // Lateral drifts wrapping around the turned finials
    [-2.45, 0.14, 0.05, 0.48, 1.1, 1.4],
    [-2.4, 0.12, -0.32, 0.44, 1.05, 1.3],
    [2.45, 0.14, 0.05, 0.48, 1.1, 1.4],
    [2.4, 0.12, -0.32, 0.44, 1.05, 1.3],
    // Small snow pillows settled on top of the plinth corners
    [-1.65, 0.34, 0.22, 0.19, 1.2, 0.75],
    [1.65, 0.34, 0.22, 0.19, 1.2, 0.75],
    [-2.32, 0.22, 0.08, 0.18, 1.0, 0.9],
    [2.32, 0.22, 0.08, 0.18, 1.0, 0.9],
  ];

  for (const [bx, by, bz, r, sx, sz] of baseSnowPuffs) {
    const puffGeo = trackGeo(new THREE.SphereGeometry(r, 22, 16));
    const puff = new THREE.Mesh(puffGeo, mats.snow);
    puff.scale.set(sx, 0.44, sz);
    puff.position.set(bx, by, bz);
    puff.receiveShadow = true;
    snowApronGroup.add(puff);
  }

  // Small festive pine sprig nestled in the front snow bank
  const snowSprigGeo = trackGeo(new THREE.SphereGeometry(0.12, 12, 10));
  const snowSprig = new THREE.Mesh(snowSprigGeo, mats.pineGreen);
  snowSprig.scale.set(1.4, 0.6, 0.8);
  snowSprig.position.set(1.35, 0.16, 0.62);
  snowSprig.rotation.y = 0.4;
  snowApronGroup.add(snowSprig);

  const snowBerry = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.045, 10, 8)), mats.festiveRed);
  snowBerry.position.set(1.38, 0.22, 0.65);
  snowApronGroup.add(snowBerry);

  // 2. Slender Carved Walnut Frame + Multi-Tiered Brass Inlay Rings & Star Studs
  // Main sleek walnut torus (reduced from thick 0.25 tube to sleek 0.11 tube!)
  const outerTorusGeo = trackGeo(new THREE.TorusGeometry(rimRadius, 0.115, 36, 144));
  const outerTorus = new THREE.Mesh(outerTorusGeo, mats.walnut);
  outerTorus.position.set(0, wheelCenterY, 0.02);
  outerTorus.castShadow = true;
  outerTorus.receiveShadow = true;
  root.add(outerTorus);

  // Fine inner brass inlay ring right at the edge of the spinning face
  const innerBrassRingGeo = trackGeo(new THREE.TorusGeometry(wheelRadius + 0.018, 0.024, 20, 144));
  const innerBrassRing = new THREE.Mesh(innerBrassRingGeo, mats.brass);
  innerBrassRing.position.set(0, wheelCenterY, 0.135);
  root.add(innerBrassRing);

  // Outer decorative beaded brass boundary trim
  const outerBrassTrimGeo = trackGeo(new THREE.TorusGeometry(rimRadius + 0.095, 0.028, 20, 144));
  const outerBrassTrim = new THREE.Mesh(outerBrassTrimGeo, mats.brass);
  outerBrassTrim.position.set(0, wheelCenterY, 0.065);
  root.add(outerBrassTrim);

  // Middle brass filigree inlay cord
  const midFiligreeRingGeo = trackGeo(new THREE.TorusGeometry(wheelRadius + 0.048, 0.014, 16, 144));
  const midFiligreeRing = new THREE.Mesh(midFiligreeRingGeo, mats.brass);
  midFiligreeRing.position.set(0, wheelCenterY, 0.155);
  root.add(midFiligreeRing);

  // Rear solid walnut housing drum (slenderized to match refined diameter)
  const rearDrumGeo = trackGeo(new THREE.CylinderGeometry(rimRadius + 0.06, rimRadius + 0.06, 0.2, 96));
  const rearDrum = new THREE.Mesh(rearDrumGeo, mats.walnut);
  rearDrum.rotation.x = Math.PI / 2;
  rearDrum.position.set(0, wheelCenterY, -0.12);
  rearDrum.castShadow = true;
  rearDrum.receiveShadow = true;
  root.add(rearDrum);

  const rearBrassCenterGeo = trackGeo(new THREE.CylinderGeometry(0.55, 0.62, 0.08, 40));
  const rearBrassCenter = new THREE.Mesh(rearBrassCenterGeo, mats.brass);
  rearBrassCenter.rotation.x = Math.PI / 2;
  rearBrassCenter.position.set(0, wheelCenterY, -0.24);
  root.add(rearBrassCenter);

  // 3. 32 Glowing Carnival Marquee Bulbs + 32 Alternating Embossed Brass Star Studs
  const marqueeBulbs: MarqueeBulb[] = [];
  const bulbCount = 32;
  const bulbGeo = trackGeo(new THREE.SphereGeometry(0.076, 22, 16));
  const socketGeo = trackGeo(new THREE.CylinderGeometry(0.062, 0.084, 0.075, 20));
  const reflectorDishGeo = trackGeo(new THREE.TorusGeometry(0.08, 0.014, 12, 20));

  // Faceted 8-point brass star stud geometry for alternating decorative rivets
  const starStudGeo = trackGeo(new THREE.OctahedronGeometry(0.038, 0));

  for (let i = 0; i < bulbCount; i++) {
    const ang = (i / bulbCount) * Math.PI * 2;
    const bx = Math.cos(ang) * rimRadius;
    const by = wheelCenterY + Math.sin(ang) * rimRadius;

    // Fluted brass socket
    const socket = new THREE.Mesh(socketGeo, mats.brass);
    socket.rotation.x = Math.PI / 2;
    socket.position.set(bx, by, 0.165);
    root.add(socket);

    // Reflective dish washer behind bulb
    const dish = new THREE.Mesh(reflectorDishGeo, mats.brass);
    dish.position.set(bx, by, 0.185);
    root.add(dish);

    const baseColor = new THREE.Color(MARQUEE_COLORS[i % MARQUEE_COLORS.length]);
    const bulbMat = new THREE.MeshStandardMaterial({
      color: baseColor,
      emissive: baseColor,
      emissiveIntensity: 1.25,
      roughness: 0.18,
      metalness: 0.06,
    });
    disposableMats.push(bulbMat);

    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.position.set(bx, by, 0.235);
    root.add(bulb);

    marqueeBulbs.push({ mesh: bulb, material: bulbMat, baseColor, index: i });

    // Alternating embossed brass star stud situated exactly halfway between bulbs
    const midAng = ((i + 0.5) / bulbCount) * Math.PI * 2;
    const sx = Math.cos(midAng) * (rimRadius + 0.005);
    const sy = wheelCenterY + Math.sin(midAng) * (rimRadius + 0.005);

    const starStud = new THREE.Mesh(starStudGeo, mats.brass);
    starStud.scale.set(1.15, 1.15, 0.65);
    starStud.position.set(sx, sy, 0.155);
    starStud.rotation.z = midAng + Math.PI / 4;
    root.add(starStud);
  }

  // Four Victorian ornate quadrant brass brackets (at 45°, 135°, 225°, 315°) clamping the rim
  const bracketPlateGeo = trackGeo(new RoundedBoxGeometry(0.18, 0.18, 0.06, 2, 0.02));
  const bracketGemGeo = trackGeo(new THREE.SphereGeometry(0.042, 14, 12));
  for (let q = 0; q < 4; q++) {
    const qAng = (q * Math.PI) / 2 + Math.PI / 4;
    const qx = Math.cos(qAng) * (rimRadius + 0.06);
    const qy = wheelCenterY + Math.sin(qAng) * (rimRadius + 0.06);

    const bracket = new THREE.Mesh(bracketPlateGeo, mats.brass);
    bracket.position.set(qx, qy, 0.11);
    bracket.rotation.z = qAng;
    bracket.castShadow = true;
    root.add(bracket);

    const gem = new THREE.Mesh(bracketGemGeo, q % 2 === 0 ? mats.festiveRed : mats.brass);
    gem.scale.set(1, 1, 0.5);
    gem.position.set(qx, qy, 0.145);
    root.add(gem);
  }

  // Festive 12 O'Clock Carved Brass Crown Crest & Evergreen Garland behind Clapper
  const crownGroup = new THREE.Group();
  crownGroup.position.set(0, wheelCenterY + rimRadius, 0.04);
  root.add(crownGroup);

  const crownArchGeo = trackGeo(new THREE.TorusGeometry(0.5, 0.05, 18, 48, Math.PI));
  const crownArch = new THREE.Mesh(crownArchGeo, mats.brass);
  crownArch.position.set(0, 0.06, -0.02);
  crownGroup.add(crownArch);

  const crownBackingGeo = trackGeo(new THREE.CylinderGeometry(0.4, 0.46, 0.12, 32));
  const crownBacking = new THREE.Mesh(crownBackingGeo, mats.walnut);
  crownBacking.rotation.x = Math.PI / 2;
  crownBacking.position.set(0, 0.12, -0.04);
  crownGroup.add(crownBacking);

  const crownFinial = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.12, 0)), mats.brass);
  crownFinial.scale.set(0.95, 1.25, 0.55);
  crownFinial.position.set(0, 0.62, -0.01);
  crownGroup.add(crownFinial);

  // Flank evergreen pine boughs & holly berries crowning the top arch
  const foliageGeo = trackGeo(new THREE.SphereGeometry(0.12, 14, 12));
  const berryGeo = trackGeo(new THREE.SphereGeometry(0.05, 12, 10));
  for (const side of [-1, 1]) {
    for (let k = 0; k < 6; k++) {
      const a = Math.PI / 2 - side * (0.13 + k * 0.08);
      const gx = Math.cos(a) * (rimRadius + 0.12);
      const gy = wheelCenterY + Math.sin(a) * (rimRadius + 0.12);
      const puff = new THREE.Mesh(foliageGeo, mats.pineGreen);
      puff.scale.set(1.2, 0.85, 0.8);
      puff.position.set(gx, gy, 0.06);
      puff.rotation.z = a - Math.PI / 2;
      root.add(puff);

      if (k === 1 || k === 3) {
        const berry = new THREE.Mesh(berryGeo, mats.festiveRed);
        berry.position.set(gx + side * 0.03, gy + 0.035, 0.13);
        root.add(berry);
      }
    }
  }

  // 4. Rotating Wheel Disc + Face Texture + Turned Brass Acorn Pins
  const wheelDiscGroup = new THREE.Group();
  wheelDiscGroup.name = 'Disco_Giratorio';
  wheelDiscGroup.position.set(0, wheelCenterY, 0);
  root.add(wheelDiscGroup);

  const discBackGeo = trackGeo(new THREE.CylinderGeometry(wheelRadius, wheelRadius, 0.16, 128));
  const discBack = new THREE.Mesh(discBackGeo, mats.walnut);
  discBack.rotation.x = Math.PI / 2;
  discBack.castShadow = true;
  discBack.receiveShadow = true;
  wheelDiscGroup.add(discBack);

  let wheelFaceTex = createWheelFaceTexture(slices, maxAnisotropy);
  const faceMat = new THREE.MeshStandardMaterial({
    map: wheelFaceTex,
    roughness: 0.48,
    metalness: 0.04,
    envMapIntensity: 0.42,
  });
  disposableMats.push(faceMat);

  const faceGeo = trackGeo(new THREE.CircleGeometry(wheelRadius - 0.02, 128));
  const faceMesh = new THREE.Mesh(faceGeo, faceMat);
  faceMesh.position.z = 0.088;
  faceMesh.receiveShadow = true;
  wheelDiscGroup.add(faceMesh);

  // Inner brass spoke collar ring on disc
  const spokeCollarGeo = trackGeo(new THREE.TorusGeometry(0.67, 0.022, 16, 72));
  const spokeCollar = new THREE.Mesh(spokeCollarGeo, mats.brass);
  spokeCollar.position.z = 0.1;
  wheelDiscGroup.add(spokeCollar);

  // Container for dynamic slice divider pins (rebuilt when slice count changes)
  const pinsGroup = new THREE.Group();
  wheelDiscGroup.add(pinsGroup);

  const acornProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.056, 0.0),
    new THREE.Vector2(0.058, 0.024),
    new THREE.Vector2(0.042, 0.036),
    new THREE.Vector2(0.05, 0.072),
    new THREE.Vector2(0.032, 0.104),
    new THREE.Vector2(0.0, 0.118),
  ];
  const pinGeo = trackGeo(new THREE.LatheGeometry(acornProfile, 16));
  const spokeGeo = trackGeo(new THREE.CylinderGeometry(0.015, 0.015, wheelRadius - 0.68, 8));

  const rebuildPins = (count: number) => {
    while (pinsGroup.children.length > 0) {
      pinsGroup.remove(pinsGroup.children[0]);
    }
    const n = Math.max(1, count);
    for (let i = 0; i < n; i++) {
      // Slice 0 starts at 12 o'clock (+Y = PI/2 in wheelDiscGroup XY coordinates)
      const ang = Math.PI / 2 - (i / n) * Math.PI * 2;
      const px = Math.cos(ang) * (wheelRadius - 0.14);
      const py = Math.sin(ang) * (wheelRadius - 0.14);

      const pin = new THREE.Mesh(pinGeo, mats.brass);
      pin.rotation.x = Math.PI / 2;
      pin.position.set(px, py, 0.092);
      pin.castShadow = true;
      pinsGroup.add(pin);

      const spoke = new THREE.Mesh(spokeGeo, mats.brass);
      spoke.position.set(
        Math.cos(ang) * ((wheelRadius + 0.54) * 0.5),
        Math.sin(ang) * ((wheelRadius + 0.54) * 0.5),
        0.098
      );
      spoke.rotation.z = ang - Math.PI / 2;
      pinsGroup.add(spoke);
    }
  };
  rebuildPins(slices.length);

  // 5. Perfectly Straight, Upright Center Medallion Hub ("GIRAR")
  // Heavy turned brass outer bezel collar
  const hubOuterBezelGeo = trackGeo(new THREE.CylinderGeometry(0.64, 0.72, 0.14, 64));
  const hubOuterBezel = new THREE.Mesh(hubOuterBezelGeo, mats.brass);
  hubOuterBezel.rotation.x = Math.PI / 2;
  hubOuterBezel.position.set(0, wheelCenterY, 0.18);
  hubOuterBezel.castShadow = true;
  root.add(hubOuterBezel);

  // Turned brass inner bezel step
  const hubInnerStepGeo = trackGeo(new THREE.CylinderGeometry(0.57, 0.62, 0.1, 64));
  const hubInnerStep = new THREE.Mesh(hubInnerStepGeo, mats.brass);
  hubInnerStep.rotation.x = Math.PI / 2;
  hubInnerStep.position.set(0, wheelCenterY, 0.24);
  root.add(hubInnerStep);

  // Ring of 24 polished brass micro-beads framing the center medallion
  const hubBeadGeo = trackGeo(new THREE.SphereGeometry(0.024, 12, 10));
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const bead = new THREE.Mesh(hubBeadGeo, mats.brass);
    bead.position.set(Math.cos(a) * 0.59, wheelCenterY + Math.sin(a) * 0.59, 0.278);
    root.add(bead);
  }

  // Polished brass retaining bezel rim
  const hubRetainingBezelGeo = trackGeo(new THREE.TorusGeometry(0.552, 0.022, 16, 64));
  const hubRetainingBezel = new THREE.Mesh(hubRetainingBezelGeo, mats.brass);
  hubRetainingBezel.position.set(0, wheelCenterY, 0.284);
  root.add(hubRetainingBezel);

  const hubTex = createHubButtonTexture(maxAnisotropy);
  const hubFaceMat = new THREE.MeshPhysicalMaterial({
    map: hubTex,
    roughness: 0.2,
    metalness: 0.08,
    clearcoat: 0.85,
    clearcoatRoughness: 0.1,
  });
  disposableMats.push(hubFaceMat);

  // Using CircleGeometry in XY plane facing +Z directly ensures zero tilt or rotation:
  // "GIRAR" and the gift motif are strictly upright and level!
  const hubFaceGeo = trackGeo(new THREE.CircleGeometry(0.545, 64));
  const hubMesh = new THREE.Mesh(hubFaceGeo, hubFaceMat);
  hubMesh.name = 'Botao_Girar_Centro';
  hubMesh.position.set(0, wheelCenterY, 0.282);
  hubMesh.castShadow = true;
  root.add(hubMesh);

  // 6. Spring-Loaded Top Clapper Pointer (12 o'clock crown)
  const clapperPivot = new THREE.Group();
  clapperPivot.position.set(0, wheelCenterY + rimRadius + 0.03, 0.25);
  root.add(clapperPivot);

  const clapperShape = new THREE.Shape();
  clapperShape.moveTo(0, 0.18);
  clapperShape.bezierCurveTo(0.18, 0.18, 0.14, -0.08, 0, -0.58);
  clapperShape.bezierCurveTo(-0.14, -0.08, -0.18, 0.18, 0, 0.18);

  const clapperGeo = trackGeo(
    new THREE.ExtrudeGeometry(clapperShape, {
      depth: 0.055,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.018,
      bevelSegments: 2,
    })
  );
  clapperGeo.center();
  const clapperBody = new THREE.Mesh(clapperGeo, mats.brass);
  clapperBody.position.set(0, -0.19, 0);
  clapperBody.castShadow = true;
  clapperPivot.add(clapperBody);

  const clapperJewel = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.075, 16, 14)), mats.festiveRed);
  clapperJewel.scale.set(1, 1.38, 0.5);
  clapperJewel.position.set(0, -0.21, 0.045);
  clapperPivot.add(clapperJewel);

  const pivotCap = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.09, 0.09, 0.13, 24)), mats.brass);
  pivotCap.rotation.x = Math.PI / 2;
  pivotCap.position.set(0, 0, 0.02);
  clapperPivot.add(pivotCap);

  const pivotTrim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.105, 0.016, 12, 24)), mats.brass);
  pivotTrim.position.set(0, 0, 0.065);
  clapperPivot.add(pivotTrim);

  const updateSlices = (nextSlices: WheelSlice[], maxAniso: number) => {
    const oldTex = wheelFaceTex;
    wheelFaceTex = createWheelFaceTexture(nextSlices, maxAniso);
    faceMat.map = wheelFaceTex;
    faceMat.needsUpdate = true;
    oldTex.dispose();
    rebuildPins(nextSlices.length);
  };

  const updateMarquee = (elapsed: number, spinning: boolean) => {
    const speed = spinning ? 18.5 : 4.2;
    const wave = elapsed * speed;
    for (let i = 0; i < marqueeBulbs.length; i++) {
      const b = marqueeBulbs[i];
      const phase = Math.sin(wave - i * 0.45);
      const shimmer = 0.35 * Math.sin(elapsed * 8.0 + i * 1.2);
      const active = spinning ? phase > -0.28 : phase > -0.1;
      b.material.emissiveIntensity = (active ? 5.2 : 1.25) + (active ? shimmer * 1.8 : 0);
    }
  };

  return {
    root,
    wheelDiscGroup,
    clapperPivot,
    hubMesh,
    marqueeBulbs,
    updateSlices,
    updateMarquee,
    dispose: () => {
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
      wheelFaceTex.dispose();
      hubTex.dispose();
    },
  };
}
