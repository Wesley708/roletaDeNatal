import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { WheelSlice } from '../types/roleta';
import { roletaAudio } from './roletaAudio';
import {
  createCandyStripeTexture,
  createMistSpriteTexture,
  createSnowflakeSpriteTexture,
  createStumpTopTexture,
  createWoodTexture,
} from './roletaTextures';
import {
  AnimatedActor,
  createArcticFox,
  createCandyCane,
  createDrum,
  createElf,
  createGiftBox,
  createPineArchetype,
  createPineTreeFromArchetype,
  createReindeer,
  createSnowBunny,
  createSnowman,
  createSnowOwl,
  createStump,
  SharedSceneMaterials,
} from './roletaCharacters';
import {
  createCampfireBrazier,
  createFestiveBench,
  createGiftWagon,
  createNorthPoleSignpost,
  createSantaSleigh,
  createSnowBoulder,
  createSnowFence,
  createStreetLamp,
  createWorkshopCabin,
} from './roletaProps360';
import { buildWheelRig } from './roletaWheel';
import { createAuroraSky } from './roletaAurora';

export type RoletaCameraPreset = 'front' | 'studio' | 'elves';

export interface RoletaViewportHandle {
  spin: () => void;
  setCameraPreset: (preset: RoletaCameraPreset) => void;
  exportGlb: () => Promise<void>;
  exportPng: () => void;
}

interface RoletaViewportProps {
  slices: WheelSlice[];
  onSpinStart: () => void;
  onSpinComplete: (winner: WheelSlice) => void;
}

const CAMERA_PRESETS: Record<
  RoletaCameraPreset,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  front: { pos: [0, 3.42, 10.8], target: [0, 3.18, 0] },
  studio: { pos: [4.3, 4.25, 10.6], target: [0, 3.05, 0] },
  elves: { pos: [-3.9, 2.45, 8.2], target: [-0.8, 2.15, 0.6] },
};

const _targetCamPos = new THREE.Vector3();
const _targetCamLook = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _pointer = new THREE.Vector2();

function detectSoftwareWebGL(): boolean {
  const probe = document.createElement('canvas');
  const gl = probe.getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

/** Smooth continuous snow ground height function with natural winter micro-contours */
function groundHeightAt(x: number, z: number): number {
  const dist = Math.hypot(x, z);
  // Base pedestal footprint stays completely planar and grounded
  if (Math.abs(x) < 2.5 && z > -0.75 && z < 0.55) {
    return 0;
  }
  if (dist <= 4.2) {
    const microDrift =
      (Math.sin(x * 0.72) * Math.cos(z * 0.68) * 0.024 +
        Math.cos((x - z) * 0.85) * 0.016) *
      Math.min(1, Math.max(0, (dist - 1.8) / 2.4));
    return Math.max(0, microDrift);
  }
  const t = Math.min(1, (dist - 4.2) / 9.5);
  const hill =
    (Math.sin(x * 0.24) * Math.cos(z * 0.22) * 0.55 +
      Math.sin((x + z) * 0.14) * 0.35) *
    t;
  return Math.max(-0.02, hill);
}

export const RoletaViewport = forwardRef<RoletaViewportHandle, RoletaViewportProps>(
  function RoletaViewport({ slices, onSpinStart, onSpinComplete }, ref) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const [webglError, setWebglError] = useState<string | null>(null);

    const slicesRef = useRef<WheelSlice[]>(slices);
    const onSpinStartRef = useRef(onSpinStart);
    const onSpinCompleteRef = useRef(onSpinComplete);

    slicesRef.current = slices;
    onSpinStartRef.current = onSpinStart;
    onSpinCompleteRef.current = onSpinComplete;

    const actionsRef = useRef<{
      spin: () => void;
      setCameraPreset: (preset: RoletaCameraPreset) => void;
      exportGlb: () => Promise<void>;
      exportPng: () => void;
      syncSlices: (next: WheelSlice[]) => void;
    } | null>(null);

    useImperativeHandle(ref, () => ({
      spin: () => actionsRef.current?.spin(),
      setCameraPreset: (preset) => actionsRef.current?.setCameraPreset(preset),
      exportGlb: async () => {
        if (actionsRef.current) await actionsRef.current.exportGlb();
      },
      exportPng: () => actionsRef.current?.exportPng(),
    }));

    useEffect(() => {
      actionsRef.current?.syncSlices(slices);
    }, [slices]);

    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const isSoftwareGl = detectSoftwareWebGL();
      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: !isSoftwareGl,
          powerPreference: 'high-performance',
        });
      } catch {
        setWebglError('Não foi possível inicializar o contexto WebGL2 neste navegador.');
        return;
      }

      const width = container.clientWidth || window.innerWidth;
      const height = container.clientHeight || window.innerHeight;

      renderer.setSize(width, height);
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      // Lowered exposure for deep winter night contrast and richer colors (no glare washout)
      renderer.toneMappingExposure = 0.78;
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      container.appendChild(renderer.domElement);

      const onContextLost = (e: Event) => {
        e.preventDefault();
        setWebglError('Contexto WebGL perdido. Recarregue a página para restaurar a cena 3D.');
      };
      const onContextRestored = () => {
        setWebglError(null);
      };
      renderer.domElement.addEventListener('webglcontextlost', onContextLost);
      renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

      // Deep midnight aurora sky & background-limiting winter horizon fog
      const scene = new THREE.Scene();
      const skyColor = new THREE.Color(0x071923);
      scene.background = skyColor;
      scene.fog = new THREE.Fog(0x071923, 14.0, 34.5);

      const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 160);
      camera.position.set(...CAMERA_PRESETS.front.pos);

      const auroraSky = createAuroraSky(0x071923);
      scene.add(auroraSky.group);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.target.set(...CAMERA_PRESETS.front.target);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.06;
      controls.enablePan = false;
      controls.minDistance = 5.2;
      controls.maxDistance = 17.0;
      controls.minPolarAngle = 0.15;
      controls.maxPolarAngle = Math.PI * 0.482;
      // Unlocked 360-degree horizontal look so user can inspect all sides & rear village!
      controls.update();

      // Calibrated Studio Environment Reflection (reduced intensity to prevent matte snow/fabric washout)
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
      scene.environment = envTarget.texture;
      scene.environmentIntensity = 0.42;
      roomEnv.dispose();
      pmremGenerator.dispose();

      // Cozy Moonlight + Warm Key + Cool Rim Lighting Rig
      const hemi = new THREE.HemisphereLight(0x4f7fa6, 0x0b1118, 0.42);
      scene.add(hemi);

      const keyLight = new THREE.DirectionalLight(0xffdcb0, 1.38);
      keyLight.position.set(7.5, 11.5, 8.5);
      keyLight.castShadow = !isSoftwareGl;
      keyLight.shadow.mapSize.width = 2048;
      keyLight.shadow.mapSize.height = 2048;
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 36;
      keyLight.shadow.camera.left = -11;
      keyLight.shadow.camera.right = 11;
      keyLight.shadow.camera.top = 11;
      keyLight.shadow.camera.bottom = -6;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.62);
      rimLight.position.set(-8, 6.5, -9);
      scene.add(rimLight);

      // Procedural Textures & Deeper Saturated PBR Materials
      const maxAniso = renderer.capabilities.getMaxAnisotropy();
      const walnutTex = createWoodTexture('#24120a', '#120703', maxAniso);
      const barkTex = createWoodTexture('#2e1c12', '#170d07', maxAniso);
      const stumpTopTex = createStumpTopTexture(maxAniso);
      const candyTex = createCandyStripeTexture(maxAniso);
      const snowFlakeTex = createSnowflakeSpriteTexture();
      const mistTex = createMistSpriteTexture();

      const sharedMats: SharedSceneMaterials = {
        walnut: new THREE.MeshStandardMaterial({
          map: walnutTex,
          roughness: 0.54,
          metalness: 0.06,
        }),
        bark: new THREE.MeshStandardMaterial({
          map: barkTex,
          roughness: 0.88,
          metalness: 0.02,
        }),
        stumpTop: new THREE.MeshStandardMaterial({
          map: stumpTopTex,
          roughness: 0.78,
          metalness: 0.02,
        }),
        brass: new THREE.MeshPhysicalMaterial({
          color: 0xc9962e,
          roughness: 0.22,
          metalness: 0.94,
          clearcoat: 0.3,
          envMapIntensity: 1.35,
        }),
        snow: new THREE.MeshStandardMaterial({
          color: 0xc4d4e3,
          roughness: 0.92,
          metalness: 0.01,
          envMapIntensity: 0.25,
        }),
        candyStripe: new THREE.MeshPhysicalMaterial({
          map: candyTex,
          roughness: 0.26,
          metalness: 0.03,
          clearcoat: 0.75,
          clearcoatRoughness: 0.14,
        }),
        pineGreen: new THREE.MeshStandardMaterial({
          color: 0x1a422b,
          roughness: 0.84,
          metalness: 0.02,
        }),
        elfGreen: new THREE.MeshStandardMaterial({
          color: 0x116332,
          roughness: 0.68,
          metalness: 0.03,
        }),
        festiveRed: new THREE.MeshPhysicalMaterial({
          color: 0xa8161e,
          roughness: 0.42,
          metalness: 0.04,
          clearcoat: 0.25,
        }),
        skin: new THREE.MeshStandardMaterial({
          color: 0xe3af8d,
          roughness: 0.64,
          metalness: 0.01,
        }),
        darkCoal: new THREE.MeshStandardMaterial({
          color: 0x14161b,
          roughness: 0.52,
          metalness: 0.1,
        }),
        furWhite: new THREE.MeshStandardMaterial({
          color: 0xd8dee6,
          roughness: 0.94,
          metalness: 0.0,
          envMapIntensity: 0.22,
        }),
        reindeerBrown: new THREE.MeshStandardMaterial({
          color: 0x6b3a1d,
          roughness: 0.72,
          metalness: 0.03,
        }),
        reindeerCream: new THREE.MeshStandardMaterial({
          color: 0xd9c4a6,
          roughness: 0.86,
          metalness: 0.0,
          envMapIntensity: 0.25,
        }),
        antlerBone: new THREE.MeshStandardMaterial({
          color: 0xe3d6c1,
          roughness: 0.48,
          metalness: 0.04,
        }),
        ribbonGreen: new THREE.MeshStandardMaterial({
          color: 0x14823d,
          roughness: 0.46,
          metalness: 0.12,
        }),
        carrotOrange: new THREE.MeshStandardMaterial({
          color: 0xd95d16,
          roughness: 0.58,
          metalness: 0.02,
        }),
        goldStar: new THREE.MeshPhysicalMaterial({
          color: 0xf5be28,
          emissive: 0xd97706,
          emissiveIntensity: 0.75,
          roughness: 0.2,
          metalness: 0.92,
        }),
        ornamentGlows: [
          new THREE.MeshStandardMaterial({
            color: 0xef4444,
            emissive: 0xdc2626,
            emissiveIntensity: 1.95,
            roughness: 0.22,
          }),
          new THREE.MeshStandardMaterial({
            color: 0xfbbf24,
            emissive: 0xf59e0b,
            emissiveIntensity: 2.05,
            roughness: 0.22,
          }),
          new THREE.MeshStandardMaterial({
            color: 0x38bdf8,
            emissive: 0x0ea5e9,
            emissiveIntensity: 1.9,
            roughness: 0.22,
          }),
        ],
        lampGlass: new THREE.MeshStandardMaterial({
          color: 0xffe4a0,
          emissive: 0xffad3b,
          emissiveIntensity: 2.25,
          roughness: 0.2,
        }),
        castIron: new THREE.MeshStandardMaterial({
          color: 0x1e242c,
          roughness: 0.56,
          metalness: 0.72,
        }),
      };

      // Extended High-Poly 360-degree Snow Clearing Terrain (96x96 smooth rolling hills)
      const groundGeo = new THREE.PlaneGeometry(92, 92, 96, 96);
      groundGeo.rotateX(-Math.PI / 2);
      const posAttr = groundGeo.attributes.position;
      for (let i = 0; i < posAttr.count; i++) {
        const vx = posAttr.getX(i);
        const vz = posAttr.getZ(i);
        posAttr.setY(i, groundHeightAt(vx, vz));
      }
      groundGeo.computeVertexNormals();
      const groundMesh = new THREE.Mesh(groundGeo, sharedMats.snow);
      groundMesh.receiveShadow = true;
      scene.add(groundMesh);

      const dioramaGroup = new THREE.Group();
      dioramaGroup.name = 'Cena_Roleta_Natalina';
      scene.add(dioramaGroup);

      // Hero Wheel Rig
      const wheelRig = buildWheelRig(slicesRef.current, sharedMats, maxAniso);
      dioramaGroup.add(wheelRig.root);

      const animatedActors: AnimatedActor[] = [];
      const elfSpinTargets: THREE.Object3D[] = [];
      const elfGroupToActor = new Map<THREE.Object3D, AnimatedActor>();
      const reindeerActors: AnimatedActor[] = [];
      const reindeerGroupToActor = new Map<THREE.Object3D, AnimatedActor>();
      const extraTextures: THREE.CanvasTexture[] = [];

      const registerElf = (
        elf: ReturnType<typeof createElf>,
        baseY: number,
        baseRotY: number,
        phase: number,
        elfRole: AnimatedActor['elfRole']
      ) => {
        const actor: AnimatedActor = {
          group: elf.group,
          torsoGroup: elf.torsoGroup,
          headGroup: elf.headGroup,
          leftArm: elf.leftArm,
          rightArm: elf.rightArm,
          baseY,
          baseRotY,
          phase,
          kind: 'elf',
          elfRole,
          cheerWeight: 0,
          extraBounce: 0,
        };
        animatedActors.push(actor);
        elfSpinTargets.push(elf.group);
        elfGroupToActor.set(elf.group, actor);
        return actor;
      };

      // --- Organic Asymmetric Character & Foreground Placement ---
      // 1. Left Stump + Bearded Elf + Gift Stack
      const stumpX = -4.35;
      const stumpZ = 2.05;
      const stumpY = groundHeightAt(stumpX, stumpZ);
      const stump = createStump(sharedMats);
      stump.position.set(stumpX, stumpY, stumpZ);
      stump.rotation.y = 0.4;
      dioramaGroup.add(stump);

      const elfLeft = createElf(sharedMats, { withBeard: true, hatGreen: true });
      elfLeft.group.position.set(stumpX, stumpY + 0.68, stumpZ);
      elfLeft.group.rotation.y = 0.48;
      dioramaGroup.add(elfLeft.group);
      registerElf(elfLeft, stumpY + 0.68, 0.48, 0.2, 'stump');

      const gift1 = createGiftBox(sharedMats, 0xb91c1c, 0xd4af37, 0.5);
      gift1.position.set(-3.55, groundHeightAt(-3.55, 2.75), 2.75);
      gift1.rotation.y = 0.38;
      dioramaGroup.add(gift1);

      const gift2 = createGiftBox(sharedMats, 0x0e6b35, 0xd9262e, 0.36);
      gift2.position.set(-4.1, groundHeightAt(-4.1, 3.05), 3.05);
      gift2.rotation.y = -0.35;
      dioramaGroup.add(gift2);

      // 2. Center-Left Cheerful Elf standing organically near wheel
      const elfCenterLeft = createElf(sharedMats, { withBeard: false, hatGreen: false });
      elfCenterLeft.group.position.set(-2.05, groundHeightAt(-2.05, 1.95), 1.95);
      elfCenterLeft.group.rotation.y = 0.28;
      dioramaGroup.add(elfCenterLeft.group);
      registerElf(elfCenterLeft, groundHeightAt(-2.05, 1.95), 0.28, 1.4, 'ground');

      // 3. Right Drum + Waving Elf + Gift Pile
      const drumX = 2.65;
      const drumZ = 2.25;
      const drumY = groundHeightAt(drumX, drumZ);
      const drum = createDrum(sharedMats);
      drum.position.set(drumX, drumY, drumZ);
      dioramaGroup.add(drum);

      const elfDrum = createElf(sharedMats, { withBeard: false, hatGreen: false });
      elfDrum.group.position.set(drumX, drumY + 0.62, drumZ);
      elfDrum.group.rotation.y = -0.34;
      dioramaGroup.add(elfDrum.group);
      registerElf(elfDrum, drumY + 0.62, -0.34, 2.5, 'drum');

      const gift3 = createGiftBox(sharedMats, 0x1d4ed8, 0xd4af37, 0.45);
      gift3.position.set(3.48, groundHeightAt(3.48, 2.55), 2.55);
      gift3.rotation.y = -0.45;
      dioramaGroup.add(gift3);

      const gift4 = createGiftBox(sharedMats, 0xb91c1c, 0x16a34a, 0.34);
      gift4.position.set(3.1, groundHeightAt(3.1, 2.9), 2.9);
      gift4.rotation.y = 0.35;
      dioramaGroup.add(gift4);

      // 4. Wheel-Operator Elf peeking cleanly behind the left flank of the wheel (off the ladder!)
      const behindWheelX = -3.35;
      const behindWheelZ = -1.32;
      const behindWheelY = groundHeightAt(behindWheelX, behindWheelZ);
      const elfBehindWheel = createElf(sharedMats, { withBeard: false, hatGreen: false });
      elfBehindWheel.group.position.set(behindWheelX, behindWheelY, behindWheelZ);
      elfBehindWheel.group.rotation.y = 0.42;
      dioramaGroup.add(elfBehindWheel.group);
      registerElf(elfBehindWheel, behindWheelY, 0.42, 3.3, 'spinner');

      // 5. Snowman (Right-side foreground)
      const snowX = 4.45;
      const snowZ = 1.85;
      const snowman = createSnowman(sharedMats);
      snowman.position.set(snowX, groundHeightAt(snowX, snowZ), snowZ);
      snowman.rotation.y = -0.52;
      dioramaGroup.add(snowman);
      animatedActors.push({
        group: snowman,
        baseY: groundHeightAt(snowX, snowZ),
        phase: 0.8,
        kind: 'snowman',
      });

      // 6. Candy Canes firmly planted into compacted snow collars at natural angles
      const canePositions: Array<[number, number, number, number, number]> = [
        [-3.05, 2.35, 0.24, 0.06, 0.11],
        [2.05, 2.75, -0.32, 0.05, -0.12],
        [5.45, 0.65, -0.78, -0.07, -0.1],
        [-5.2, -0.65, 0.85, 0.08, 0.09],
      ];
      for (const [cx, cz, ry, rx, rz] of canePositions) {
        const cane = createCandyCane(sharedMats);
        cane.position.set(cx, groundHeightAt(cx, cz) - 0.02, cz);
        cane.rotation.set(rx, ry, rz);
        dioramaGroup.add(cane);
      }

      // 7. Flanking & Rear Reindeer (4 articulated reindeer that wander & graze organically)
      const registerReindeer = (
        deer: ReturnType<typeof createReindeer>,
        startPos: [number, number],
        rotY: number,
        phase: number,
        waypoints: Array<[number, number]>,
        initialState: 'idle' | 'walk',
        initialTimer: number,
        idleMode: 'look' | 'graze' | 'shake'
      ) => {
        const y = groundHeightAt(startPos[0], startPos[1]);
        deer.group.position.set(startPos[0], y, startPos[1]);
        deer.group.rotation.y = rotY;
        dioramaGroup.add(deer.group);

        const actor: AnimatedActor = {
          group: deer.group,
          bodyGroup: deer.bodyGroup,
          neckGroup: deer.neckGroup,
          headGroup: deer.headGroup,
          tailGroup: deer.tailGroup,
          leftEar: deer.leftEar,
          rightEar: deer.rightEar,
          legs: deer.legs,
          baseY: y,
          baseRotY: rotY,
          phase,
          kind: 'reindeer',
          wanderWaypoints: waypoints,
          wanderIndex: initialState === 'walk' ? 1 % waypoints.length : 0,
          wanderState: initialState,
          wanderTimer: initialTimer,
          walkSpeed: initialState === 'walk' ? 0.85 : 0,
          gaitPhase: phase,
          idleMode,
          extraBounce: 0,
        };
        animatedActors.push(actor);
        reindeerActors.push(actor);
        reindeerGroupToActor.set(deer.group, actor);
      };

      registerReindeer(
        createReindeer(sharedMats, {
          isRudolph: true,
          antlerVariant: 'majestic',
          harnessColor: 'crimson',
          coatTone: 'chestnut',
          hasSaddleBlanket: true,
        }),
        [-4.75, -0.95],
        1.05,
        0.6,
        [
          [-4.75, -0.95],
          [-4.05, 0.45],
          [-5.1, 0.55],
          [-4.65, -2.15],
          [-4.05, -2.55],
        ],
        'walk',
        4.8,
        'look'
      );

      registerReindeer(
        createReindeer(sharedMats, {
          isRudolph: false,
          antlerVariant: 'graceful',
          harnessColor: 'emerald',
          coatTone: 'caribou',
          hasSaddleBlanket: true,
        }),
        [4.65, -0.75],
        -1.12,
        2.1,
        [
          [4.65, -0.75],
          [3.85, 0.35],
          [4.45, 0.75],
          [4.95, -1.95],
          [3.65, -1.95],
        ],
        'idle',
        3.6,
        'graze'
      );

      registerReindeer(
        createReindeer(sharedMats, {
          isRudolph: false,
          antlerVariant: 'majestic',
          harnessColor: 'gold',
          coatTone: 'tawny',
          hasSaddleBlanket: true,
        }),
        [2.35, -4.4],
        -2.45,
        3.1,
        [
          [2.35, -4.4],
          [0.35, -3.55],
          [-1.55, -3.85],
          [-0.35, -5.45],
          [2.15, -5.55],
        ],
        'walk',
        5.5,
        'look'
      );

      registerReindeer(
        createReindeer(sharedMats, {
          isRudolph: false,
          antlerVariant: 'graceful',
          harnessColor: 'crimson',
          coatTone: 'chestnut',
          hasSaddleBlanket: true,
        }),
        [-3.85, -3.95],
        1.95,
        1.8,
        [
          [-3.85, -3.95],
          [-2.35, -2.65],
          [-2.65, -4.45],
          [-3.85, -2.35],
        ],
        'idle',
        2.4,
        'shake'
      );

      // --- 360-Degree North Pole Village Clearing Scenery ---
      // Street Lamps casting cozy warm golden pools around left, right, and rear paths
      const lampSpecs: Array<[number, number, boolean]> = [
        [-6.35, 1.35, !isSoftwareGl],
        [6.45, 0.95, !isSoftwareGl],
        [-2.55, -4.75, false],
        [4.8, -4.7, false],
      ];
      for (const [lx, lz, hasLight] of lampSpecs) {
        const lamp = createStreetLamp(sharedMats, hasLight);
        lamp.position.set(lx, groundHeightAt(lx, lz), lz);
        dioramaGroup.add(lamp);
      }

      // Grand Storybook Timber & Stone Workshop Cabin in the rear-left clearing
      const cabinX = -6.0;
      const cabinZ = -7.9;
      const cabinY = groundHeightAt(cabinX, cabinZ);
      const cabin = createWorkshopCabin(sharedMats, !isSoftwareGl, mistTex);
      cabin.group.position.set(cabinX, cabinY - 0.04, cabinZ);
      cabin.group.rotation.y = 0.5;
      dioramaGroup.add(cabin.group);

      // Companion Snowman + Elf welcoming near the Workshop Cabin porch steps
      const cabinSnowman = createSnowman(sharedMats);
      cabinSnowman.scale.setScalar(0.8);
      cabinSnowman.position.set(-2.8, groundHeightAt(-2.8, -5.8), -5.8);
      cabinSnowman.rotation.y = 0.36;
      dioramaGroup.add(cabinSnowman);
      animatedActors.push({
        group: cabinSnowman,
        baseY: groundHeightAt(-2.8, -5.8),
        phase: 2.2,
        kind: 'snowman',
      });

      const elfCabin = createElf(sharedMats, { withBeard: false, hatGreen: true });
      elfCabin.group.position.set(-4.05, groundHeightAt(-4.05, -4.45), -4.45);
      elfCabin.group.rotation.y = 0.52;
      dioramaGroup.add(elfCabin.group);
      registerElf(elfCabin, groundHeightAt(-4.05, -4.45), 0.52, 0.9, 'cabin');

      // Campfire Brazier & Log Stools in the right-rear clearing with an Elf tending it
      const fireX = 5.45;
      const fireZ = -4.85;
      const fireY = groundHeightAt(fireX, fireZ);
      const brazier = createCampfireBrazier(sharedMats, !isSoftwareGl);
      brazier.position.set(fireX, fireY, fireZ);
      dioramaGroup.add(brazier);

      const elfFire = createElf(sharedMats, { withBeard: true, hatGreen: false });
      elfFire.group.position.set(6.55, groundHeightAt(6.55, -5.45), -5.45);
      elfFire.group.rotation.y = -2.15;
      dioramaGroup.add(elfFire.group);
      registerElf(elfFire, groundHeightAt(6.55, -5.45), -2.15, 1.7, 'fire');

      // Rustic Gift Wagon overflowing with presents on the right flank
      const wagonX = 6.1;
      const wagonZ = 2.65;
      const wagonY = groundHeightAt(wagonX, wagonZ);
      const wagon = createGiftWagon(sharedMats);
      wagon.position.set(wagonX, wagonY, wagonZ);
      wagon.rotation.y = -0.78;
      dioramaGroup.add(wagon);

      const wagonGift1 = createGiftBox(sharedMats, 0x0e6b35, 0xd4af37, 0.42);
      wagonGift1.position.set(wagonX - 0.14, wagonY + 0.39, wagonZ - 0.12);
      wagonGift1.rotation.y = 0.25;
      dioramaGroup.add(wagonGift1);

      const wagonGift2 = createGiftBox(sharedMats, 0x1d4ed8, 0xd4af37, 0.36);
      wagonGift2.position.set(wagonX + 0.16, wagonY + 0.39, wagonZ + 0.14);
      wagonGift2.rotation.y = -0.4;
      dioramaGroup.add(wagonGift2);

      // Snow-Dusted Village Benches near the street lamps
      for (const [bx, bz, ry] of [
        [-6.8, 2.35, 0.95],
        [6.85, -1.55, -1.15],
      ] as Array<[number, number, number]>) {
        const bench = createFestiveBench(sharedMats);
        bench.position.set(bx, groundHeightAt(bx, bz), bz);
        bench.rotation.y = ry;
        dioramaGroup.add(bench);
      }

      // North Pole Signpost on left flank
      const sign = createNorthPoleSignpost(sharedMats, maxAniso);
      sign.group.position.set(-5.75, groundHeightAt(-5.75, 0.15), 0.15);
      sign.group.rotation.y = 0.55;
      dioramaGroup.add(sign.group);
      extraTextures.push(...sign.textures);

      // Santa's Sleigh parked on the left/rear clearing, loaded with gift boxes
      const sleighX = -5.4;
      const sleighZ = -3.35;
      const sleighY = groundHeightAt(sleighX, sleighZ);
      const sleigh = createSantaSleigh(sharedMats);
      sleigh.position.set(sleighX, sleighY, sleighZ);
      sleigh.rotation.y = 0.72;
      dioramaGroup.add(sleigh);

      const sleighGift1 = createGiftBox(sharedMats, 0x0e6b35, 0xd4af37, 0.44);
      sleighGift1.position.set(sleighX - 0.1, sleighY + 0.43, sleighZ - 0.1);
      sleighGift1.rotation.y = 0.4;
      dioramaGroup.add(sleighGift1);

      const sleighGift2 = createGiftBox(sharedMats, 0x1d4ed8, 0xef4444, 0.36);
      sleighGift2.position.set(sleighX + 0.22, sleighY + 0.43, sleighZ + 0.12);
      sleighGift2.rotation.y = 1.1;
      dioramaGroup.add(sleighGift2);

      // Rustic Snow-Topped Fences curving along the side & rear perimeter
      const fenceSpecs: Array<[number, number, number]> = [
        [-7.6, 3.6, 1.15],
        [-8.4, 1.2, 1.45],
        [7.7, 3.3, -1.1],
        [8.3, 0.8, -1.5],
        [-1.2, -7.2, 0.08],
        [1.5, -7.1, -0.12],
      ];
      for (const [fx, fz, ry] of fenceSpecs) {
        const fence = createSnowFence(sharedMats);
        fence.position.set(fx, groundHeightAt(fx, fz), fz);
        fence.rotation.y = ry;
        dioramaGroup.add(fence);
      }

      // Snow-capped boulders scattered organically around flanks
      const boulderSpecs: Array<[number, number, number]> = [
        [-6.9, 2.7, 0.72],
        [6.8, 2.9, 0.65],
        [6.2, -2.5, 0.8],
        [-9.25, -4.45, 0.88],
        [0.4, 6.2, 0.58],
        [-3.8, 5.9, 0.68],
      ];
      for (const [bx, bz, rad] of boulderSpecs) {
        const boulder = createSnowBoulder(sharedMats, rad);
        boulder.position.set(bx, groundHeightAt(bx, bz) - 0.05, bz);
        boulder.rotation.y = bx * 0.7;
        dioramaGroup.add(boulder);
      }

      // --- Adorable Winter Wildlife (Arctic Foxes, Snow Bunnies, Perched Snow Owls) ---
      const foxSpecs: Array<[number, number, number, number]> = [
        [-5.1, 3.25, 0.65, 0.3],
        [3.85, -3.75, -2.1, 1.7],
        [-1.4, -5.85, 0.45, 2.9],
      ];
      for (const [fx, fz, ry, phase] of foxSpecs) {
        const fox = createArcticFox(sharedMats);
        const fy = groundHeightAt(fx, fz);
        fox.group.position.set(fx, fy, fz);
        fox.group.rotation.y = ry;
        dioramaGroup.add(fox.group);
        animatedActors.push({
          group: fox.group,
          bodyGroup: fox.bodyGroup,
          headGroup: fox.headGroup,
          tailGroup: fox.tailGroup,
          leftEar: fox.leftEar,
          rightEar: fox.rightEar,
          baseY: fy,
          phase,
          kind: 'fox',
        });
      }

      const bunnySpecs: Array<[number, number, number, number]> = [
        [-2.85, 3.15, 0.42, 0.4],
        [1.45, 2.95, -0.5, 1.5],
        [4.25, -4.3, -1.9, 2.3],
        [-6.1, -1.8, 1.2, 3.2],
      ];
      for (const [bx, bz, ry, phase] of bunnySpecs) {
        const bunny = createSnowBunny(sharedMats);
        const by = groundHeightAt(bx, bz);
        bunny.group.position.set(bx, by, bz);
        bunny.group.rotation.y = ry;
        dioramaGroup.add(bunny.group);
        animatedActors.push({
          group: bunny.group,
          bodyGroup: bunny.bodyGroup,
          headGroup: bunny.headGroup,
          tailGroup: bunny.tailGroup,
          leftEar: bunny.leftEar,
          rightEar: bunny.rightEar,
          noseGroup: bunny.noseGroup,
          frontPaws: bunny.frontPaws,
          baseY: by,
          phase,
          kind: 'bunny',
        });
      }

      const owlPerches: Array<[number, number, number, number, number]> = [
        [-5.75, groundHeightAt(-5.75, 0.15) + 2.55, 0.15, 0.5, 0.2],
        [7.7, groundHeightAt(7.7, 3.3) + 0.96, 3.3, -0.8, 1.6],
        [cabinX, cabinY - 0.04 + cabin.ridgeY, cabinZ, 0.5, 2.8],
      ];
      for (const [ox, oy, oz, ry, phase] of owlPerches) {
        const owl = createSnowOwl(sharedMats);
        owl.group.position.set(ox, oy, oz);
        owl.group.rotation.y = ry;
        dioramaGroup.add(owl.group);
        animatedActors.push({
          group: owl.group,
          bodyGroup: owl.bodyGroup,
          headGroup: owl.headGroup,
          leftWing: owl.leftWing,
          rightWing: owl.rightWing,
          tailGroup: owl.tailGroup,
          baseY: oy,
          phase,
          kind: 'owl',
        });
      }

      // --- Lush Multi-Branch Sculpted Pine Forest (72 slots across 3 misty woodland rings) ---
      const pineArchetypes = [
        createPineArchetype(11),
        createPineArchetype(29),
        createPineArchetype(47),
      ];

      const ringSpecs: Array<{
        count: number;
        angOffset: number;
        minCorridor: number;
        baseR: number;
        rStep: number;
        rJitter: number;
        baseScale: number;
        castShadow: boolean;
      }> = [
        // Inner framing ring around the village clearing (wider spacing)
        {
          count: 20,
          angOffset: 0,
          minCorridor: 0.44,
          baseR: 9.2,
          rStep: 2.0,
          rJitter: 1.15,
          baseScale: 0.86,
          castShadow: !isSoftwareGl,
        },
        // Mid snowy woods spanning a broader woodland perimeter
        {
          count: 20,
          angOffset: 0.16,
          minCorridor: 0.3,
          baseR: 14.6,
          rStep: 2.35,
          rJitter: 1.35,
          baseScale: 1.0,
          castShadow: !isSoftwareGl,
        },
        // Outer deep misty forest extending out into the winter fog
        {
          count: 20,
          angOffset: 0.31,
          minCorridor: 0.18,
          baseR: 21.2,
          rStep: 2.7,
          rJitter: 1.5,
          baseScale: 1.15,
          castShadow: false,
        },
      ];

      const treeObjects: THREE.Group[] = [];
      let treeGlobalIdx = 0;
      for (let ringIdx = 0; ringIdx < ringSpecs.length; ringIdx++) {
        const ring = ringSpecs[ringIdx];
        for (let idx = 0; idx < ring.count; idx++) {
          const i = treeGlobalIdx++;
          const angJitter = Math.sin(idx * 3.7 + ringIdx * 2.1) * 0.085;
          const baseAng = (idx / ring.count) * Math.PI * 2 + ring.angOffset + angJitter;

          // Keep the front camera corridor (+Z, angle ~ PI/2) open so the wheel is never occluded
          const distFromCameraAxis = Math.abs(
            Math.atan2(Math.sin(baseAng - Math.PI / 2), Math.cos(baseAng - Math.PI / 2))
          );
          if (distFromCameraAxis < ring.minCorridor) continue;

          const baseRadius =
            ring.baseR + (idx % 3) * ring.rStep + Math.sin(idx * 2.3 + ringIdx) * ring.rJitter;
          const tx = Math.cos(baseAng) * baseRadius;
          const tz = Math.sin(baseAng) * baseRadius;

          // Skip overlap right over the enlarged workshop cabin & porch
          if (Math.hypot(tx - cabinX, tz - cabinZ) < 5.0) continue;

          const scale = ring.baseScale + ((i * 37) % 10) * 0.044;
          const decoration: 'full' | 'fairy' | 'none' =
            ringIdx === 0
              ? i % 3 === 2
                ? 'fairy'
                : 'full'
              : ringIdx === 1
                ? i % 2 === 0
                  ? 'full'
                  : 'fairy'
                : i % 2 === 0
                  ? 'fairy'
                  : 'none';

          const archetype = pineArchetypes[i % pineArchetypes.length];
          const tree = createPineTreeFromArchetype(
            archetype,
            sharedMats,
            scale,
            decoration,
            ring.castShadow
          );
          tree.position.set(tx, groundHeightAt(tx, tz) - 0.05, tz);
          tree.rotation.y = i * 1.37;
          tree.rotation.z = Math.sin(i * 1.9) * 0.022;
          dioramaGroup.add(tree);
          treeObjects.push(tree);
        }
      }

      // Low-lying Drifting Winter Mist Ring limiting distant horizon visibility atmospherically
      const mistCount = isSoftwareGl ? 24 : 46;
      const mistPositions = new Float32Array(mistCount * 3);
      for (let i = 0; i < mistCount; i++) {
        const ang = (i / mistCount) * Math.PI * 2 + (i % 3) * 0.12;
        const rad = 16.5 + (i % 5) * 2.8;
        mistPositions[i * 3] = Math.cos(ang) * rad;
        mistPositions[i * 3 + 1] = 0.8 + (i % 4) * 0.55;
        mistPositions[i * 3 + 2] = Math.sin(ang) * rad;
      }
      const mistGeo = new THREE.BufferGeometry();
      mistGeo.setAttribute('position', new THREE.BufferAttribute(mistPositions, 3));
      const mistPointsMat = new THREE.PointsMaterial({
        map: mistTex,
        size: 7.8,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
        color: 0x4b7790,
      });
      const mistPoints = new THREE.Points(mistGeo, mistPointsMat);
      scene.add(mistPoints);

      // Soft Falling Snow Particles
      const snowCount = isSoftwareGl ? 220 : 440;
      const snowPositions = new Float32Array(snowCount * 3);
      const snowSpeeds = new Float32Array(snowCount);
      for (let i = 0; i < snowCount; i++) {
        snowPositions[i * 3] = (Math.random() - 0.5) * 32;
        snowPositions[i * 3 + 1] = Math.random() * 13;
        snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 32;
        snowSpeeds[i] = 0.75 + Math.random() * 0.95;
      }
      const snowGeo = new THREE.BufferGeometry();
      snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3));
      const snowPointsMat = new THREE.PointsMaterial({
        map: snowFlakeTex,
        size: 0.2,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        color: 0xdbeafe,
      });
      const snowPoints = new THREE.Points(snowGeo, snowPointsMat);
      scene.add(snowPoints);

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      // Spin Physics + Elf Crank Windup + Clapper Spring + Camera Damping State
      let wheelAngle = 0;
      let wheelVel = 0;
      let spinPhase: 'idle' | 'windup' | 'spinning' = 'idle';
      let spinWindupTime = 0;
      let spinFollowThrough = 0;
      let celebrateTimer = 0;
      let lastSectorIndex = 0;

      let clapperAngle = 0;
      let clapperVel = 0;
      let cameraTransitioning = false;

      let frameId = 0;
      let disposed = false;
      let lastTime = performance.now();
      let totalElapsed = 0;

      const getCurrentSliceIndex = (rotZ: number, count: number): number => {
        const n = Math.max(1, count);
        const arc = (Math.PI * 2) / n;
        const cw = ((rotZ % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        return Math.floor(cw / arc) % n;
      };

      const handleControlsStart = () => {
        cameraTransitioning = false;
      };
      controls.addEventListener('start', handleControlsStart);

      // Click directly on the 3D GIRAR hub OR any Elf to spin the wheel; click a Reindeer to make it trot/react
      const interactiveTargets: THREE.Object3D[] = [
        wheelRig.hubMesh,
        ...elfSpinTargets,
        ...reindeerActors.map((r) => r.group),
      ];
      let pointerDown = { x: 0, y: 0 };
      let lastHoverCheck = 0;
      let isPointerDown = false;

      const findActorInMap = (
        obj: THREE.Object3D,
        map: Map<THREE.Object3D, AnimatedActor>
      ): AnimatedActor | null => {
        let cur: THREE.Object3D | null = obj;
        while (cur) {
          const found = map.get(cur);
          if (found) return found;
          cur = cur.parent;
        }
        return null;
      };

      const onPointerDown = (e: PointerEvent) => {
        isPointerDown = true;
        pointerDown = { x: e.clientX, y: e.clientY };
      };
      const onPointerMove = (e: PointerEvent) => {
        if (isPointerDown) return;
        const now = performance.now();
        if (now - lastHoverCheck < 65) return;
        lastHoverCheck = now;

        const rect = renderer.domElement.getBoundingClientRect();
        _pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        _pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        _raycaster.setFromCamera(_pointer, camera);

        const hits = _raycaster.intersectObjects(interactiveTargets, true);
        renderer.domElement.style.cursor = hits.length > 0 ? 'pointer' : '';
      };
      const onPointerUp = (e: PointerEvent) => {
        isPointerDown = false;
        const dx = e.clientX - pointerDown.x;
        const dy = e.clientY - pointerDown.y;
        if (dx * dx + dy * dy > 25) return;

        const rect = renderer.domElement.getBoundingClientRect();
        _pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        _pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        _raycaster.setFromCamera(_pointer, camera);

        const hits = _raycaster.intersectObjects(interactiveTargets, true);
        if (hits.length > 0) {
          const hitObj = hits[0].object;
          const hitDeer = findActorInMap(hitObj, reindeerGroupToActor);
          if (hitDeer) {
            // Clicking a reindeer makes it perk up & trot to its next scenic spot
            if (hitDeer.wanderWaypoints && hitDeer.wanderWaypoints.length > 1) {
              hitDeer.wanderState = 'walk';
              hitDeer.wanderIndex = ((hitDeer.wanderIndex ?? 0) + 1) % hitDeer.wanderWaypoints.length;
              hitDeer.wanderTimer = 4.5;
              hitDeer.extraBounce = 1.0;
            }
            return;
          }

          const hitElf = findActorInMap(hitObj, elfGroupToActor);
          if (hitElf) {
            hitElf.extraBounce = 1.0;
          }
          actionsRef.current?.spin();
        }
      };
      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      renderer.domElement.addEventListener('pointermove', onPointerMove);
      renderer.domElement.addEventListener('pointerup', onPointerUp);

      const resizeObserver = new ResizeObserver(() => {
        if (!container) return;
        const w = container.clientWidth;
        const h = container.clientHeight;
        if (w <= 0 || h <= 0) return;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
      });
      resizeObserver.observe(container);

      function afterDraw(cb: () => void) {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      }

      const WINDUP_DURATION = 0.24;

      function tick() {
        if (disposed) return;

        const now = performance.now();
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;
        totalElapsed += dt;

        // 1. Elf-cranked windup -> wheel spin integration & peg-clapper spring collision
        if (spinPhase === 'windup') {
          spinWindupTime += dt;
          const p = Math.min(1, spinWindupTime / WINDUP_DURATION);
          // Subtle anticipatory rock-back on the rim before the elf heaves it upward
          const rockBack = Math.sin(p * Math.PI) * 0.055;
          wheelRig.wheelDiscGroup.rotation.z = wheelAngle - rockBack;

          if (spinWindupTime >= WINDUP_DURATION) {
            spinPhase = 'spinning';
            spinFollowThrough = 0.42;
            wheelVel = 15.5 + Math.random() * 6.5;
            lastSectorIndex = getCurrentSliceIndex(wheelAngle, slicesRef.current.length);
            roletaAudio.playPegTick(0.65);
          }
        } else if (spinPhase === 'spinning') {
          wheelAngle += wheelVel * dt;
          wheelVel *= Math.exp(-0.92 * dt);
          wheelRig.wheelDiscGroup.rotation.z = wheelAngle;

          const sector = getCurrentSliceIndex(wheelAngle, slicesRef.current.length);
          if (sector !== lastSectorIndex) {
            lastSectorIndex = sector;
            clapperVel = -Math.min(18, 6 + wheelVel * 0.9);
            roletaAudio.playPegTick(Math.min(1, wheelVel / 14));
          }

          if (wheelVel < 0.08) {
            wheelVel = 0;
            spinPhase = 'idle';
            celebrateTimer = 3.2;
            const winIdx = getCurrentSliceIndex(wheelAngle, slicesRef.current.length);
            const winner = slicesRef.current[winIdx];
            roletaAudio.playWinChime();
            if (winner) onSpinCompleteRef.current(winner);
          }
        }

        if (spinFollowThrough > 0) {
          spinFollowThrough = Math.max(0, spinFollowThrough - dt);
        }
        if (celebrateTimer > 0) {
          celebrateTimer = Math.max(0, celebrateTimer - dt);
        }

        const springForce = -260 * clapperAngle - 18 * clapperVel;
        clapperVel += springForce * dt;
        clapperAngle = THREE.MathUtils.clamp(clapperAngle + clapperVel * dt, -0.62, 0.35);
        wheelRig.clapperPivot.rotation.z = clapperAngle;

        // 2. Aurora borealis sky flow & marquee bulbs twinkle / chase
        auroraSky.update(totalElapsed);
        wheelRig.updateMarquee(totalElapsed, spinPhase === 'spinning');

        // Christmas tree twinkling blink lights & bauble pulse
        for (let t = 0; t < treeObjects.length; t++) {
          const tr = treeObjects[t];
          const data = tr.userData as {
            fairyLightsMesh?: THREE.Mesh;
            starMesh?: THREE.Mesh;
            baubleMeshes?: THREE.Mesh[];
            treePhase?: number;
          };
          const p = totalElapsed * 4.2 + (data.treePhase ?? 0);
          const blink = 2.8 + 1.9 * Math.sin(p * 2.8 + t * 0.7);
          if (data.fairyLightsMesh) {
            (data.fairyLightsMesh.material as THREE.MeshStandardMaterial).emissiveIntensity = blink;
          }
          if (data.starMesh) {
            (data.starMesh.material as THREE.MeshStandardMaterial).emissiveIntensity = 3.2 + 1.4 * Math.sin(totalElapsed * 5.0 + t);
          }
          if (data.baubleMeshes) {
            for (let b = 0; b < data.baubleMeshes.length; b++) {
              const bMat = data.baubleMeshes[b].material as THREE.MeshStandardMaterial;
              bMat.emissiveIntensity = 2.4 + 1.2 * Math.sin(p * 2.0 + b);
            }
          }
        }

        // 3. Expressive character animations (rich idle, elf wheel-crank, active spin cheering & win celebration)
        const isCheering = spinPhase === 'spinning' || celebrateTimer > 0;
        const isCelebrating = celebrateTimer > 0;
        const isSuspense = spinPhase === 'spinning' && wheelVel < 4.8;

        for (let i = 0; i < animatedActors.length; i++) {
          const actor = animatedActors[i];
          const t = totalElapsed * 2.1 + actor.phase;

          if (actor.kind === 'elf') {
            const baseRotY = actor.baseRotY ?? actor.group.rotation.y;
            const targetCheer = isCheering ? 1 : 0;
            actor.cheerWeight = THREE.MathUtils.damp(actor.cheerWeight ?? 0, targetCheer, 7.5, dt);
            const cw = actor.cheerWeight;

            if ((actor.extraBounce ?? 0) > 0) {
              actor.extraBounce = Math.max(0, (actor.extraBounce ?? 0) - dt * 2.4);
            }
            const pokeHop = Math.sin((actor.extraBounce ?? 0) * Math.PI) * 0.14;

            // --- A. Rich Organic Idle Animation (weight shift, breathing, curiosity, periodic friendly wave) ---
            const breath = Math.sin(totalElapsed * 1.85 + actor.phase);
            const sway = Math.sin(totalElapsed * 0.95 + actor.phase);
            const glance = Math.sin(totalElapsed * 0.58 + actor.phase * 1.3);

            const idleY = actor.baseY + pokeHop;
            const idleBodyRotY = baseRotY + sway * 0.08;
            const idleTorsoY = 0.44 + breath * 0.012;
            const idleTorsoRotX = 0.03 + breath * 0.024;
            const idleTorsoRotZ = sway * 0.055;
            const idleHeadRotY = glance * 0.24;
            const idleHeadRotZ = Math.sin(totalElapsed * 0.72 + actor.phase * 0.8) * 0.08;
            const idleHeadRotX = Math.sin(totalElapsed * 1.1 + actor.phase) * 0.045;

            // Periodic friendly wave envelope (waves naturally for ~2.5s then relaxes arms)
            const waveSignal = Math.sin(totalElapsed * 0.42 + actor.phase * 1.9);
            const waveEnv = THREE.MathUtils.smoothstep(waveSignal, 0.38, 0.76);

            const idleLeftArmZ = -0.34 - sway * 0.08;
            const idleLeftArmX = -0.16 + Math.cos(totalElapsed * 0.95 + actor.phase) * 0.07;
            const idleRightArmZ = THREE.MathUtils.lerp(
              0.34 + sway * 0.08,
              2.12 + Math.sin(totalElapsed * 6.2 + actor.phase) * 0.28,
              waveEnv
            );
            const idleRightArmX = THREE.MathUtils.lerp(
              -0.18 - Math.cos(totalElapsed * 0.95 + actor.phase) * 0.07,
              -0.24,
              waveEnv
            );

            // --- B. Active Cheering & Victory Celebration Animation ---
            const cheerRate = isCelebrating ? 7.6 : isSuspense ? 8.4 : 6.4;
            const ct = totalElapsed * cheerRate + actor.phase * 1.7;
            const hopSine = Math.abs(Math.sin(ct * 0.5));
            const cheerJumpAmp = isCelebrating ? 0.22 : isSuspense ? 0.11 : 0.15;
            const cheerY = actor.baseY + Math.pow(hopSine, 1.35) * cheerJumpAmp + pokeHop;

            // Turn subtly toward the spinning wheel while cheering
            const wheelFocusRotY =
              actor.elfRole === 'cabin'
                ? 0.78
                : actor.elfRole === 'fire'
                  ? -2.35
                  : actor.elfRole === 'drum'
                    ? -0.58
                    : actor.elfRole === 'stump'
                      ? 0.68
                      : actor.elfRole === 'ground'
                        ? 0.45
                        : 0.58;
            const cheerBodyRotY = wheelFocusRotY + Math.sin(ct * 0.5) * (isCelebrating ? 0.22 : 0.1);
            const cheerTorsoY = 0.44 + Math.cos(ct) * 0.018;
            const cheerTorsoRotX = isSuspense
              ? 0.14 + Math.sin(ct * 1.1) * 0.05
              : -0.06 + Math.sin(ct) * 0.12;
            const cheerTorsoRotZ = Math.sin(ct * 0.5) * 0.11;
            const cheerHeadRotY = Math.sin(ct * 0.45) * 0.14;
            const cheerHeadRotZ = Math.sin(ct * 0.6) * 0.13;
            const cheerHeadRotX = -0.14 + Math.sin(ct) * 0.1;

            const altWave = i % 2 === 0 ? 0.25 : Math.PI;
            const cheerLeftArmZ = -2.26 - Math.sin(ct) * 0.34;
            const cheerLeftArmX = -0.34 + Math.cos(ct) * 0.18;
            const cheerRightArmZ = 2.26 + Math.sin(ct + altWave) * 0.34;
            const cheerRightArmX = -0.34 + Math.cos(ct + altWave) * 0.18;

            // Blend Idle <-> Cheering smoothly
            let finalY = THREE.MathUtils.lerp(idleY, cheerY, cw);
            let finalBodyRotY = THREE.MathUtils.lerp(idleBodyRotY, cheerBodyRotY, cw);
            let finalTorsoY = THREE.MathUtils.lerp(idleTorsoY, cheerTorsoY, cw);
            let finalTorsoRotX = THREE.MathUtils.lerp(idleTorsoRotX, cheerTorsoRotX, cw);
            let finalTorsoRotZ = THREE.MathUtils.lerp(idleTorsoRotZ, cheerTorsoRotZ, cw);
            let finalHeadRotY = THREE.MathUtils.lerp(idleHeadRotY, cheerHeadRotY, cw);
            let finalHeadRotZ = THREE.MathUtils.lerp(idleHeadRotZ, cheerHeadRotZ, cw);
            let finalHeadRotX = THREE.MathUtils.lerp(idleHeadRotX, cheerHeadRotX, cw);
            let finalLeftArmZ = THREE.MathUtils.lerp(idleLeftArmZ, cheerLeftArmZ, cw);
            let finalLeftArmX = THREE.MathUtils.lerp(idleLeftArmX, cheerLeftArmX, cw);
            let finalRightArmZ = THREE.MathUtils.lerp(idleRightArmZ, cheerRightArmZ, cw);
            let finalRightArmX = THREE.MathUtils.lerp(idleRightArmX, cheerRightArmX, cw);

            // --- C. Spinner Elf Physical Wheel-Crank Windup & Follow-Through (behind left flank) ---
            if (actor.elfRole === 'spinner' && (spinPhase === 'windup' || spinFollowThrough > 0)) {
              const crankWeight =
                spinPhase === 'windup'
                  ? THREE.MathUtils.smoothstep(spinWindupTime / WINDUP_DURATION, 0, 0.35)
                  : THREE.MathUtils.smoothstep(spinFollowThrough / 0.42, 0, 1);

              let targetBodyY = finalY;
              let targetRotY = 0.78;
              let targetTorsoY = 0.44;
              let targetTorsoX = 0.25;
              let targetTorsoZ = -0.14;
              let targetLArmZ = -0.78;
              let targetLArmX = -0.95;
              let targetRArmZ = 1.05;
              let targetRArmX = -1.05;

              if (spinPhase === 'windup') {
                const p = Math.min(1, spinWindupTime / WINDUP_DURATION);
                if (p < 0.55) {
                  // Reach toward the wheel's left flank to give it a spin
                  const g = p / 0.55;
                  targetTorsoY = 0.44 - 0.045 * g;
                  targetTorsoX = 0.32 * g;
                  targetTorsoZ = -0.16 * g;
                  targetLArmZ = THREE.MathUtils.lerp(-0.34, -0.82, g);
                  targetLArmX = THREE.MathUtils.lerp(-0.18, -1.05, g);
                  targetRArmZ = THREE.MathUtils.lerp(0.38, 1.12, g);
                  targetRArmX = THREE.MathUtils.lerp(-0.2, -1.12, g);
                } else {
                  // Heave upward excitedly as the wheel launches!
                  const h = (p - 0.55) / 0.45;
                  targetBodyY = actor.baseY + Math.sin(h * Math.PI * 0.5) * 0.14;
                  targetTorsoY = THREE.MathUtils.lerp(0.395, 0.465, h);
                  targetTorsoX = THREE.MathUtils.lerp(0.32, -0.16, h);
                  targetTorsoZ = THREE.MathUtils.lerp(-0.16, 0.12, h);
                  targetLArmZ = THREE.MathUtils.lerp(-0.82, -2.38, h);
                  targetLArmX = THREE.MathUtils.lerp(-1.05, -0.35, h);
                  targetRArmZ = THREE.MathUtils.lerp(1.12, 2.42, h);
                  targetRArmX = THREE.MathUtils.lerp(-1.12, -0.35, h);
                }
              } else {
                // Follow-through triumphant heave transitioning straight into cheering
                const ft = spinFollowThrough / 0.42;
                targetRotY = THREE.MathUtils.lerp(0.58, 0.78, ft);
                targetBodyY = actor.baseY + ft * 0.12;
                targetTorsoY = 0.44 + ft * 0.02;
                targetTorsoX = -0.15 * ft;
                targetTorsoZ = 0.1 * ft;
                targetLArmZ = -2.38;
                targetLArmX = -0.35;
                targetRArmZ = 2.42;
                targetRArmX = -0.35;
              }

              finalY = THREE.MathUtils.lerp(finalY, targetBodyY, crankWeight);
              finalBodyRotY = THREE.MathUtils.lerp(finalBodyRotY, targetRotY, crankWeight);
              finalTorsoY = THREE.MathUtils.lerp(finalTorsoY, targetTorsoY, crankWeight);
              finalTorsoRotX = THREE.MathUtils.lerp(finalTorsoRotX, targetTorsoX, crankWeight);
              finalTorsoRotZ = THREE.MathUtils.lerp(finalTorsoRotZ, targetTorsoZ, crankWeight);
              finalLeftArmZ = THREE.MathUtils.lerp(finalLeftArmZ, targetLArmZ, crankWeight);
              finalLeftArmX = THREE.MathUtils.lerp(finalLeftArmX, targetLArmX, crankWeight);
              finalRightArmZ = THREE.MathUtils.lerp(finalRightArmZ, targetRArmZ, crankWeight);
              finalRightArmX = THREE.MathUtils.lerp(finalRightArmX, targetRArmX, crankWeight);
            }

            actor.group.position.y = finalY;
            actor.group.rotation.y = THREE.MathUtils.damp(actor.group.rotation.y, finalBodyRotY, 14, dt);

            if (actor.torsoGroup) {
              actor.torsoGroup.position.y = THREE.MathUtils.damp(
                actor.torsoGroup.position.y,
                finalTorsoY,
                16,
                dt
              );
              actor.torsoGroup.rotation.x = THREE.MathUtils.damp(
                actor.torsoGroup.rotation.x,
                finalTorsoRotX,
                16,
                dt
              );
              actor.torsoGroup.rotation.z = THREE.MathUtils.damp(
                actor.torsoGroup.rotation.z,
                finalTorsoRotZ,
                16,
                dt
              );
            }
            if (actor.headGroup) {
              actor.headGroup.rotation.y = THREE.MathUtils.damp(
                actor.headGroup.rotation.y,
                finalHeadRotY,
                14,
                dt
              );
              actor.headGroup.rotation.z = THREE.MathUtils.damp(
                actor.headGroup.rotation.z,
                finalHeadRotZ,
                14,
                dt
              );
              actor.headGroup.rotation.x = THREE.MathUtils.damp(
                actor.headGroup.rotation.x,
                finalHeadRotX,
                14,
                dt
              );
            }
            if (actor.leftArm) {
              actor.leftArm.rotation.z = THREE.MathUtils.damp(
                actor.leftArm.rotation.z,
                finalLeftArmZ,
                18,
                dt
              );
              actor.leftArm.rotation.x = THREE.MathUtils.damp(
                actor.leftArm.rotation.x,
                finalLeftArmX,
                18,
                dt
              );
            }
            if (actor.rightArm) {
              actor.rightArm.rotation.z = THREE.MathUtils.damp(
                actor.rightArm.rotation.z,
                finalRightArmZ,
                18,
                dt
              );
              actor.rightArm.rotation.x = THREE.MathUtils.damp(
                actor.rightArm.rotation.x,
                finalRightArmX,
                18,
                dt
              );
            }
          } else if (actor.kind === 'reindeer') {
            const waypoints = actor.wanderWaypoints;
            let curSpeed = actor.walkSpeed ?? 0;

            if (waypoints && waypoints.length > 1) {
              actor.wanderTimer = (actor.wanderTimer ?? 0) - dt;
              const targetIdx = actor.wanderIndex ?? 0;
              const [tx, tz] = waypoints[targetIdx];
              const dx = tx - actor.group.position.x;
              const dz = tz - actor.group.position.z;
              const dist = Math.hypot(dx, dz);

              if (actor.wanderState === 'walk') {
                // Check distance to other reindeer for soft peer avoidance
                let blockedByPeer = false;
                const fwdX = Math.sin(actor.group.rotation.y);
                const fwdZ = Math.cos(actor.group.rotation.y);
                for (let j = 0; j < reindeerActors.length; j++) {
                  const other = reindeerActors[j];
                  if (other === actor) continue;
                  const ox = other.group.position.x - actor.group.position.x;
                  const oz = other.group.position.z - actor.group.position.z;
                  const od = Math.hypot(ox, oz);
                  if (od < 1.75 && ox * fwdX + oz * fwdZ > 0.2) {
                    blockedByPeer = true;
                    break;
                  }
                }

                if (dist < 0.28 || (actor.wanderTimer ?? 0) <= 0) {
                  // Arrived or stroll complete -> transition smoothly into an expressive idle pose
                  actor.wanderState = 'idle';
                  actor.wanderTimer = 3.6 + ((actor.phase * 1.7) % 2.4);
                  const modes: Array<'look' | 'graze' | 'shake'> = ['look', 'graze', 'shake'];
                  actor.idleMode = modes[Math.floor((totalElapsed + actor.phase) * 1.3) % modes.length];
                } else {
                  const desiredYaw = Math.atan2(dx, dz);
                  let yawDiff = desiredYaw - actor.group.rotation.y;
                  while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
                  while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
                  actor.group.rotation.y += yawDiff * (1 - Math.exp(-3.4 * dt));

                  const targetSpeed = blockedByPeer
                    ? 0
                    : (actor.extraBounce ?? 0) > 0.1
                      ? 1.25
                      : 0.92;
                  curSpeed = THREE.MathUtils.damp(curSpeed, targetSpeed, 4.5, dt);

                  const step = Math.min(dist, curSpeed * dt);
                  const nx = actor.group.position.x + Math.sin(actor.group.rotation.y) * step;
                  const nz = actor.group.position.z + Math.cos(actor.group.rotation.y) * step;
                  const gy = groundHeightAt(nx, nz);
                  actor.group.position.set(nx, gy, nz);
                  actor.baseY = gy;
                }
              } else {
                curSpeed = THREE.MathUtils.damp(curSpeed, 0, 5.5, dt);
                if ((actor.wanderTimer ?? 0) <= 0) {
                  actor.wanderState = 'walk';
                  actor.wanderIndex = (targetIdx + 1) % waypoints.length;
                  actor.wanderTimer = 5.5 + ((actor.phase * 1.3) % 2.5);
                }
              }
            }

            if ((actor.extraBounce ?? 0) > 0) {
              actor.extraBounce = Math.max(0, (actor.extraBounce ?? 0) - dt * 1.4);
            }

            actor.walkSpeed = curSpeed;
            const moveBlend = Math.min(1, curSpeed / 0.82);
            actor.gaitPhase = (actor.gaitPhase ?? actor.phase) + curSpeed * 4.6 * dt;
            const gp = actor.gaitPhase;

            // Terrain slope pitch alignment
            const fwdX = Math.sin(actor.group.rotation.y);
            const fwdZ = Math.cos(actor.group.rotation.y);
            const hAhead = groundHeightAt(
              actor.group.position.x + fwdX * 0.45,
              actor.group.position.z + fwdZ * 0.45
            );
            const hBack = groundHeightAt(
              actor.group.position.x - fwdX * 0.45,
              actor.group.position.z - fwdZ * 0.45
            );
            const slopePitch = THREE.MathUtils.clamp(-Math.atan2(hAhead - hBack, 0.9), -0.22, 0.22);

            // 4-Beat Quadruped Stride (FL/BR and FR/BL diagonal coupling + knee/hock flexion)
            const flP = gp;
            const brP = gp + 0.45;
            const frP = gp + Math.PI;
            const blP = gp + Math.PI + 0.45;

            const evalFrontHip = (p: number) => -Math.cos(p) * 0.36;
            const evalFrontKnee = (p: number) => Math.max(0, Math.sin(p)) * 0.62;
            const evalHindHip = (p: number) => -Math.cos(p) * 0.34;
            const evalHindHock = (p: number) => Math.max(0, Math.sin(p)) * 0.42;

            // Expressive Idle Poses (look around, snow grazing, antler shake, ear flicks, tail wags)
            const idleClock = totalElapsed * 1.2 + actor.phase;
            const earFlick = Math.pow(Math.max(0, Math.sin(totalElapsed * 1.55 + actor.phase * 2.1)), 14);
            const grazeWave =
              actor.idleMode === 'graze' && !isCheering
                ? THREE.MathUtils.smoothstep(Math.sin(idleClock * 0.65), -0.1, 0.75)
                : 0;
            const shakeEnv =
              actor.idleMode === 'shake'
                ? Math.pow(Math.max(0, Math.sin(totalElapsed * 0.8 + actor.phase)), 6)
                : 0;

            const idleNeckX = isCheering
              ? -0.08 + Math.sin(totalElapsed * 4.5 + actor.phase) * 0.06
              : grazeWave * 0.68 + Math.sin(idleClock * 0.9) * 0.04;
            const idleHeadX = isCheering
              ? -0.12 + Math.sin(totalElapsed * 5.0 + actor.phase) * 0.09
              : grazeWave * 0.22 +
                Math.sin(totalElapsed * 4.6 + actor.phase) * 0.055 * grazeWave +
                Math.sin(idleClock * 1.1) * 0.05;
            const idleHeadY = isCheering
              ? Math.sin(totalElapsed * 2.2 + actor.phase) * 0.16
              : Math.sin(idleClock * 0.52) * 0.32 + Math.sin(idleClock * 2.1) * 0.12 * grazeWave;
            const idleHeadZ =
              Math.sin(idleClock * 0.42 + 1.0) * 0.08 +
              Math.sin(totalElapsed * 13.0 + actor.phase) * 0.18 * shakeEnv;

            // Blend Walking Gait & Idle Poses cleanly
            const targetBodyY =
              Math.abs(Math.sin(gp * 2)) * 0.028 * moveBlend +
              Math.sin(idleClock * 1.3) * 0.008 * (1 - moveBlend);
            const targetBodyZ = Math.sin(gp) * 0.032 * moveBlend;
            const targetBodyX = slopePitch;

            const targetNeckX = THREE.MathUtils.lerp(
              idleNeckX,
              0.08 + Math.sin(gp * 2 - 0.5) * 0.085,
              moveBlend
            );
            const targetHeadX = THREE.MathUtils.lerp(
              idleHeadX,
              -0.06 - Math.sin(gp * 2 - 0.5) * 0.055,
              moveBlend
            );
            const targetHeadY = THREE.MathUtils.lerp(idleHeadY, Math.sin(gp) * 0.06, moveBlend);
            const targetHeadZ = THREE.MathUtils.lerp(idleHeadZ, Math.cos(gp) * 0.035, moveBlend);

            if (actor.legs) {
              const grazeFrontStance = grazeWave * (1 - moveBlend);
              const flHip = THREE.MathUtils.lerp(0.03 - grazeFrontStance * 0.1, evalFrontHip(flP), moveBlend);
              const frHip = THREE.MathUtils.lerp(-0.03 + grazeFrontStance * 0.1, evalFrontHip(frP), moveBlend);
              const blHip = THREE.MathUtils.lerp(-0.02, evalHindHip(blP), moveBlend);
              const brHip = THREE.MathUtils.lerp(0.02, evalHindHip(brP), moveBlend);

              actor.legs.fl.upper.rotation.x = THREE.MathUtils.damp(actor.legs.fl.upper.rotation.x, flHip, 12, dt);
              actor.legs.fr.upper.rotation.x = THREE.MathUtils.damp(actor.legs.fr.upper.rotation.x, frHip, 12, dt);
              actor.legs.bl.upper.rotation.x = THREE.MathUtils.damp(actor.legs.bl.upper.rotation.x, blHip, 12, dt);
              actor.legs.br.upper.rotation.x = THREE.MathUtils.damp(actor.legs.br.upper.rotation.x, brHip, 12, dt);

              actor.legs.fl.lower.rotation.x = THREE.MathUtils.damp(
                actor.legs.fl.lower.rotation.x,
                evalFrontKnee(flP) * moveBlend,
                14,
                dt
              );
              actor.legs.fr.lower.rotation.x = THREE.MathUtils.damp(
                actor.legs.fr.lower.rotation.x,
                evalFrontKnee(frP) * moveBlend,
                14,
                dt
              );
              actor.legs.bl.lower.rotation.x = THREE.MathUtils.damp(
                actor.legs.bl.lower.rotation.x,
                evalHindHock(blP) * moveBlend,
                14,
                dt
              );
              actor.legs.br.lower.rotation.x = THREE.MathUtils.damp(
                actor.legs.br.lower.rotation.x,
                evalHindHock(brP) * moveBlend,
                14,
                dt
              );
            }

            if (actor.bodyGroup) {
              actor.bodyGroup.position.y = THREE.MathUtils.damp(actor.bodyGroup.position.y, targetBodyY, 10, dt);
              actor.bodyGroup.rotation.x = THREE.MathUtils.damp(actor.bodyGroup.rotation.x, targetBodyX, 8, dt);
              actor.bodyGroup.rotation.z = THREE.MathUtils.damp(actor.bodyGroup.rotation.z, targetBodyZ, 10, dt);
            }
            if (actor.neckGroup) {
              actor.neckGroup.rotation.x = THREE.MathUtils.damp(actor.neckGroup.rotation.x, targetNeckX, 7, dt);
            }
            if (actor.headGroup) {
              actor.headGroup.rotation.x = THREE.MathUtils.damp(actor.headGroup.rotation.x, targetHeadX, 8, dt);
              actor.headGroup.rotation.y = THREE.MathUtils.damp(actor.headGroup.rotation.y, targetHeadY, 6, dt);
              actor.headGroup.rotation.z = THREE.MathUtils.damp(actor.headGroup.rotation.z, targetHeadZ, 8, dt);
            }
            if (actor.tailGroup) {
              const tailWag =
                Math.sin(totalElapsed * 7.5 + actor.phase) * (0.14 * moveBlend + (isCheering ? 0.25 : 0.06)) +
                Math.sin(totalElapsed * 14 + actor.phase) * 0.25 * earFlick;
              actor.tailGroup.rotation.z = tailWag;
            }
            if (actor.leftEar && actor.rightEar) {
              const earBase = isCheering ? -0.18 : 0;
              actor.leftEar.rotation.z = 1.02 + earBase + earFlick * 0.28 + Math.sin(totalElapsed * 12) * 0.2 * shakeEnv;
              actor.rightEar.rotation.z = -1.02 - earBase - earFlick * 0.22 - Math.sin(totalElapsed * 12) * 0.2 * shakeEnv;
            }
          } else if (actor.kind === 'snowman') {
            actor.group.rotation.z = Math.sin(t * 0.5) * 0.03;
          } else if (actor.kind === 'fox') {
            const foxClock = totalElapsed * 1.5 + actor.phase * 2.3;
            const cheerSpd = isCheering ? 2.4 : 1.0;
            const tFox = foxClock * cheerSpd;

            // Breathing / sitting height
            if (actor.bodyGroup) {
              const breathe = Math.sin(tFox * 1.6);
              const spineArch = Math.sin(tFox * 0.8) * 0.03;
              actor.bodyGroup.scale.y = 1.0 + breathe * 0.024 + (isCheering ? 0.04 : 0);
              actor.bodyGroup.scale.x = 1.0 - breathe * 0.012;
              actor.bodyGroup.rotation.x = spineArch;
            }

            // Articulated crescent brush tail swish
            if (actor.tailGroup) {
              const tailWagSpeed = isCheering ? 12.0 : 2.4;
              const tailWagAmp = isCheering ? 0.42 : 0.22;
              const tailSwish = Math.sin(totalElapsed * tailWagSpeed + actor.phase) * tailWagAmp;
              const tailLift = Math.cos(totalElapsed * (tailWagSpeed * 0.5) + actor.phase) * 0.08;
              actor.tailGroup.rotation.y = THREE.MathUtils.damp(actor.tailGroup.rotation.y, tailSwish, 12, dt);
              actor.tailGroup.rotation.z = THREE.MathUtils.damp(actor.tailGroup.rotation.z, tailLift, 10, dt);
            }

            // Head curiosity & intelligent scanning
            if (actor.headGroup) {
              const targetYaw = isCheering
                ? Math.sin(totalElapsed * 3.5 + actor.phase) * 0.18
                : Math.sin(tFox * 0.45) * 0.32 + Math.sin(tFox * 1.1) * 0.12;
              const targetPitch = isCheering
                ? -0.16 + Math.sin(totalElapsed * 7.0 + actor.phase) * 0.06
                : -0.04 + Math.sin(tFox * 1.8) * 0.07;
              const targetRoll = Math.sin(tFox * 0.6 + 1.2) * 0.12;

              actor.headGroup.rotation.y = THREE.MathUtils.damp(actor.headGroup.rotation.y, targetYaw, 10, dt);
              actor.headGroup.rotation.x = THREE.MathUtils.damp(actor.headGroup.rotation.x, targetPitch, 12, dt);
              actor.headGroup.rotation.z = THREE.MathUtils.damp(actor.headGroup.rotation.z, targetRoll, 10, dt);
            }

            // Independent ear twitches and perking
            if (actor.leftEar && actor.rightEar) {
              const flickL = Math.pow(Math.max(0, Math.sin(totalElapsed * 2.1 + actor.phase * 3.7)), 16);
              const flickR = Math.pow(Math.max(0, Math.sin(totalElapsed * 1.8 + actor.phase * 2.3)), 16);
              const earAlert = isCheering ? 0.14 : 0;

              actor.leftEar.rotation.z = 0.26 - earAlert + flickL * 0.22 + Math.sin(tFox * 1.2) * 0.05;
              actor.rightEar.rotation.z = -0.26 + earAlert - flickR * 0.22 - Math.sin(tFox * 1.4) * 0.05;
              actor.leftEar.rotation.x = 0.1 - earAlert * 0.5 + flickL * 0.15;
              actor.rightEar.rotation.x = 0.1 - earAlert * 0.5 + flickR * 0.15;
            }
          } else if (actor.kind === 'bunny') {
            const bPhase = actor.phase * 3.1;
            const cycleTime = (totalElapsed * 0.7 + bPhase) % 8.0;

            // Rapid continuous nose twitch & cheek sniffing
            if (actor.noseGroup) {
              const twitch = Math.sin(totalElapsed * 26.0 + bPhase);
              actor.noseGroup.position.y = -0.016 + twitch * 0.005;
              actor.noseGroup.scale.x = 1.0 + twitch * 0.04;
              actor.noseGroup.scale.y = 1.0 - twitch * 0.04;
            }

            // Tail quick wiggles
            if (actor.tailGroup) {
              const tailWiggle = Math.sin(totalElapsed * 18.0 + bPhase) * Math.pow(Math.max(0, Math.sin(totalElapsed * 1.3 + bPhase)), 10) * 0.24;
              actor.tailGroup.rotation.z = tailWiggle;
            }

            // Natural behavior states:
            // 0.0..3.2: Alert sniffing / grooming
            // 3.2..5.6: 3 crisp hops
            // 5.6..8.0: Standing on hind legs (periscope pose) looking at the wheel
            let targetHopY = 0;
            let targetBodyRotX = 0;
            let targetBodyScaleY = 1.0;
            let targetPawRotX = 0.35;
            let targetHeadRotX = 0;
            let targetHeadRotY = 0;

            if (isCheering) {
              // Excited celebration jumps while roleta spins
              const cheerHopT = (totalElapsed * 4.2 + bPhase) % 1.0;
              const hopSine = Math.sin(cheerHopT * Math.PI);
              targetHopY = hopSine * 0.16;
              targetBodyScaleY = hopSine > 0.1 ? 1.08 : 0.92;
              targetBodyRotX = -0.28;
              targetPawRotX = -0.45 + Math.sin(totalElapsed * 12.0) * 0.28;
              targetHeadRotX = -0.15;
            } else if (cycleTime < 3.2) {
              // Ground sniffing and gentle weight shifting
              const sniffT = cycleTime;
              targetHeadRotX = Math.sin(sniffT * 4.5) * 0.08;
              targetHeadRotY = Math.sin(sniffT * 1.2) * 0.18;
              targetBodyScaleY = 1.0 + Math.sin(sniffT * 3.0) * 0.02;
              targetPawRotX = 0.35 + Math.sin(sniffT * 6.0) * 0.06;
            } else if (cycleTime < 5.6) {
              // Discrete series of cute hops
              const hopT = ((cycleTime - 3.2) * 2.5) % 1.0;
              const hopArc = Math.sin(hopT * Math.PI);
              targetHopY = hopArc * 0.11;
              targetBodyScaleY = hopArc > 0.05 ? 1.1 : 0.88;
              targetBodyRotX = hopArc * 0.18 - 0.05;
              targetPawRotX = 0.35 - hopArc * 0.4;
              targetHeadRotX = -hopArc * 0.15;
            } else {
              // Periscope alert standing pose
              targetBodyRotX = -0.38;
              targetHopY = 0.035;
              targetBodyScaleY = 1.06;
              targetPawRotX = -0.55;
              targetHeadRotX = -0.18 + Math.sin(cycleTime * 2.4) * 0.05;
              targetHeadRotY = Math.sin(cycleTime * 1.4) * 0.28;
            }

            actor.group.position.y = THREE.MathUtils.damp(actor.group.position.y, actor.baseY + targetHopY, 16, dt);
            if (actor.bodyGroup) {
              actor.bodyGroup.rotation.x = THREE.MathUtils.damp(actor.bodyGroup.rotation.x, targetBodyRotX, 12, dt);
              actor.bodyGroup.scale.y = THREE.MathUtils.damp(actor.bodyGroup.scale.y, targetBodyScaleY, 14, dt);
            }
            if (actor.frontPaws) {
              actor.frontPaws.rotation.x = THREE.MathUtils.damp(actor.frontPaws.rotation.x, targetPawRotX, 14, dt);
            }
            if (actor.headGroup) {
              actor.headGroup.rotation.x = THREE.MathUtils.damp(actor.headGroup.rotation.x, targetHeadRotX, 12, dt);
              actor.headGroup.rotation.y = THREE.MathUtils.damp(actor.headGroup.rotation.y, targetHeadRotY, 10, dt);
            }

            // Tall ears independent twitch & swivel
            if (actor.leftEar && actor.rightEar) {
              const earFlickL = Math.pow(Math.max(0, Math.sin(totalElapsed * 2.3 + bPhase)), 18);
              const earFlickR = Math.pow(Math.max(0, Math.sin(totalElapsed * 1.9 + bPhase * 1.7)), 18);
              const earAlert = (isCheering || cycleTime >= 5.6) ? 0.22 : 0;

              actor.leftEar.rotation.z = 0.18 - earAlert * 0.5 + earFlickL * 0.25;
              actor.rightEar.rotation.z = -0.32 + earAlert * 0.5 - earFlickR * 0.25;
              actor.leftEar.rotation.y = Math.sin(totalElapsed * 1.4 + bPhase) * 0.18;
              actor.rightEar.rotation.y = Math.cos(totalElapsed * 1.6 + bPhase) * 0.18;
            }
          } else if (actor.kind === 'owl') {
            const oPhase = actor.phase * 2.7;
            const owlTime = totalElapsed * 0.6 + oPhase;

            // Staccato saccadic head turns: discrete gaze targets with rapid snap transitions
            const stepIndex = Math.floor(owlTime);
            const stepFrac = owlTime - stepIndex;
            // 7 distinctive head directions: center, look right, look left, extreme right, center, etc.
            const gazeAngles = [0, 0.55, -0.68, 1.05, -0.25, 0.42, 0];
            const fromAngle = gazeAngles[stepIndex % gazeAngles.length];
            const toAngle = gazeAngles[(stepIndex + 1) % gazeAngles.length];

            // Snap transition in first 22% of window, then freeze and stare
            const snapT = THREE.MathUtils.smoothstep(stepFrac, 0.0, 0.22);
            const saccadicYaw = THREE.MathUtils.lerp(fromAngle, toAngle, snapT);

            // Depth-judging curious head bob
            const bobCycle = Math.sin(totalElapsed * 1.6 + oPhase);
            const headBobY = 0.46 + (Math.abs(bobCycle) > 0.7 ? Math.sin(totalElapsed * 4.2) * 0.018 : 0);
            const headTiltZ = Math.sin(totalElapsed * 1.1 + oPhase) * 0.12;
            const headPitchX = -0.06 + Math.sin(totalElapsed * 2.2 + oPhase) * 0.05;

            if (actor.headGroup) {
              const targetYaw = isCheering ? Math.sin(totalElapsed * 4.5) * 0.22 : saccadicYaw;
              const targetPitch = isCheering ? -0.14 : headPitchX;
              actor.headGroup.rotation.y = THREE.MathUtils.damp(actor.headGroup.rotation.y, targetYaw, 14, dt);
              actor.headGroup.rotation.x = THREE.MathUtils.damp(actor.headGroup.rotation.x, targetPitch, 12, dt);
              actor.headGroup.rotation.z = THREE.MathUtils.damp(actor.headGroup.rotation.z, headTiltZ, 10, dt);
              actor.headGroup.position.y = THREE.MathUtils.damp(actor.headGroup.position.y, headBobY, 12, dt);
            }

            // Feather mantle breathing
            if (actor.bodyGroup) {
              const breathe = Math.sin(totalElapsed * 1.5 + oPhase);
              actor.bodyGroup.scale.y = 1.0 + breathe * 0.018;
              actor.bodyGroup.scale.x = 1.0 - breathe * 0.01;
            }

            // Wing ruffle / flutter cycle: periodic feather stretch every ~6s, or active flutter during cheer
            if (actor.leftWing && actor.rightWing) {
              const ruffleSignal = Math.sin(totalElapsed * 0.52 + oPhase);
              const ruffleEnv = THREE.MathUtils.smoothstep(ruffleSignal, 0.65, 0.95);
              const ruffleFlutter = Math.sin(totalElapsed * 14.0) * 0.16 * ruffleEnv;

              const cheerFlutter = isCheering ? 0.32 + Math.sin(totalElapsed * 11.0 + oPhase) * 0.16 : 0;
              const targetWingL = 0.12 + ruffleFlutter + cheerFlutter;
              const targetWingR = -0.12 - ruffleFlutter - cheerFlutter;

              actor.leftWing.rotation.z = THREE.MathUtils.damp(actor.leftWing.rotation.z, targetWingL, 12, dt);
              actor.rightWing.rotation.z = THREE.MathUtils.damp(actor.rightWing.rotation.z, targetWingR, 12, dt);
            }

            // Tail dip balancing
            if (actor.tailGroup) {
              actor.tailGroup.rotation.x = 0.28 + Math.sin(totalElapsed * 1.5 + oPhase) * 0.05;
            }
          }
        }

        // 4. Falling snow particles, cabin chimney smoke & slow drifting perimeter winter mist
        cabin.updateSmoke(totalElapsed);
        mistPoints.rotation.y = totalElapsed * 0.014;
        const snowAttr = snowGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < snowCount; i++) {
          let sy = snowAttr.getY(i) - snowSpeeds[i] * dt;
          const sx = snowAttr.getX(i) + Math.sin(totalElapsed * 0.9 + i) * 0.14 * dt;
          if (sy < 0) sy = 13;
          snowAttr.setXY(i, sx, sy);
        }
        snowAttr.needsUpdate = true;

        // 5. Smooth camera preset transitions
        if (cameraTransitioning) {
          camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetCamPos.x, 7, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetCamPos.y, 7, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetCamPos.z, 7, dt);

          controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetCamLook.x, 7, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetCamLook.y, 7, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetCamLook.z, 7, dt);

          if (
            camera.position.distanceTo(_targetCamPos) < 0.02 &&
            controls.target.distanceTo(_targetCamLook) < 0.02
          ) {
            camera.position.copy(_targetCamPos);
            controls.target.copy(_targetCamLook);
            cameraTransitioning = false;
          }
        }

        controls.update();
        renderer.render(scene, camera);

        if (isSoftwareGl) afterDraw(tick);
        else frameId = requestAnimationFrame(tick);
      }

      actionsRef.current = {
        spin: () => {
          if (spinPhase !== 'idle' || slicesRef.current.length === 0) return;
          spinPhase = 'windup';
          spinWindupTime = 0;
          celebrateTimer = 0;
          roletaAudio.playUiClick();
          onSpinStartRef.current();
        },
        setCameraPreset: (preset) => {
          const p = CAMERA_PRESETS[preset];
          _targetCamPos.set(...p.pos);
          _targetCamLook.set(...p.target);
          cameraTransitioning = true;
        },
        exportGlb: async () => {
          const exporter = new GLTFExporter();
          await new Promise<void>((resolve, reject) => {
            exporter.parse(
              dioramaGroup,
              (result) => {
                const blob =
                  result instanceof ArrayBuffer
                    ? new Blob([result], { type: 'model/gltf-binary' })
                    : new Blob([JSON.stringify(result, null, 2)], { type: 'model/gltf+json' });
                const url = URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = url;
                link.download =
                  result instanceof ArrayBuffer ? 'roleta-natalina.glb' : 'roleta-natalina.gltf';
                link.click();
                URL.revokeObjectURL(url);
                resolve();
              },
              (err) => reject(err),
              { binary: true }
            );
          });
        },
        exportPng: () => {
          renderer.render(scene, camera);
          const dataUrl = renderer.domElement.toDataURL('image/png');
          const link = document.createElement('a');
          link.href = dataUrl;
          link.download = 'roleta-natalina.png';
          link.click();
        },
        syncSlices: (next) => {
          wheelRig.updateSlices(next, maxAniso);
          lastSectorIndex = getCurrentSliceIndex(wheelAngle, next.length);
        },
      };

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);

      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        resizeObserver.disconnect();
        controls.removeEventListener('start', handleControlsStart);
        controls.dispose();
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('pointermove', onPointerMove);
        renderer.domElement.removeEventListener('pointerup', onPointerUp);
        renderer.domElement.style.cursor = '';
        renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
        renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

        auroraSky.dispose();
        cabin.dispose();
        wheelRig.dispose();
        pineArchetypes.forEach((a) => a.dispose());
        groundGeo.dispose();
        mistGeo.dispose();
        mistPointsMat.dispose();
        snowGeo.dispose();
        snowPointsMat.dispose();
        walnutTex.dispose();
        barkTex.dispose();
        stumpTopTex.dispose();
        candyTex.dispose();
        snowFlakeTex.dispose();
        mistTex.dispose();
        extraTextures.forEach((t) => t.dispose());
        Object.values(sharedMats).forEach((m) => {
          if (Array.isArray(m)) m.forEach((sub) => sub.dispose());
          else m.dispose();
        });
        envTarget.dispose();
        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
        actionsRef.current = null;
      };
    }, []);

    return (
      <div className="relative h-full w-full">
        <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />
        {webglError && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#06151c] p-6">
            <div className="max-w-md rounded-xl border border-white/15 bg-[#121e24] p-6 text-center">
              <h2 className="font-display text-lg font-semibold text-white">
                Cena 3D indisponível
              </h2>
              <p className="mt-2 text-sm text-slate-300">{webglError}</p>
            </div>
          </div>
        )}
      </div>
    );
  }
);
