import * as THREE from 'three';

export interface AuroraSkyRig {
  group: THREE.Group;
  update: (elapsedSeconds: number) => void;
  dispose: () => void;
}

interface CurtainSpec {
  controlPoints: Array<[number, number]>;
  baseY: number;
  baseWaveAmp: number;
  height: number;
  archBoost: number;
  speed: number;
  phase: number;
  intensity: number;
  rayScale: number;
  paletteShift: number;
  segsU: number;
  segsV: number;
}

/**
 * Builds a smooth undulating 3D ribbon mesh along a horizontal CatmullRom spline,
 * rising into the polar night sky with uv.x along ribbon length and uv.y from base to crown.
 */
function buildAuroraCurtainGeometry(spec: CurtainSpec): THREE.BufferGeometry {
  const {
    controlPoints,
    baseY,
    baseWaveAmp,
    height,
    archBoost,
    segsU,
    segsV,
  } = spec;

  const splinePts = controlPoints.map(([x, z]) => new THREE.Vector3(x, 0, z));
  const curve = new THREE.CatmullRomCurve3(splinePts, false, 'catmullrom', 0.5);

  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];

  const stride = segsU + 1;
  for (let iv = 0; iv <= segsV; iv++) {
    const v = iv / segsV;
    for (let iu = 0; iu <= segsU; iu++) {
      const u = iu / segsU;
      const p = curve.getPointAt(u);
      const tangent = curve.getTangentAt(u);
      // Normal in XZ plane to tilt the upper curtain slightly forward/inward for depth
      const nx = -tangent.z;
      const nz = tangent.x;

      const yStart =
        baseY +
        Math.sin(u * Math.PI * 2.5 + spec.phase) * baseWaveAmp +
        Math.sin(u * Math.PI) * 0.4;
      const localHeight = height + Math.sin(u * Math.PI) * archBoost;

      // Subtle graceful inward curve toward zenith
      const tilt = v * v * 1.65;
      const px = p.x + nx * tilt;
      const py = yStart + v * localHeight;
      const pz = p.z + nz * tilt;

      pos.push(px, py, pz);
      uv.push(u, v);
    }
  }

  for (let iv = 0; iv < segsV; iv++) {
    for (let iu = 0; iu < segsU; iu++) {
      const a = iv * stride + iu;
      const b = iv * stride + (iu + 1);
      const c = (iv + 1) * stride + (iu + 1);
      const d = (iv + 1) * stride + iu;
      idx.push(a, b, d);
      idx.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

const SKY_DOME_VERT = /* glsl */ `
  varying vec3 vLocalDir;

  void main() {
    vLocalDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_DOME_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uHorizonColor;

  varying vec3 vLocalDir;

  float hash31(vec3 p) {
    p = fract(p * vec3(443.8975, 397.2973, 491.1871));
    p += dot(p, p.yxz + 19.19);
    return fract((p.x + p.y) * p.z);
  }

  vec3 hash33(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.xxy + p.yxx) * p.zyx);
  }

  // Pure circular crystalline diamond star: Airy disk profile with smooth radial windowing (no square artifacts)
  float starAiry(vec3 dir, float scale, float threshold, float sizeMult) {
    vec3 p = dir * scale;
    vec3 id = floor(p);
    vec3 f = fract(p) - 0.5;

    vec3 rnd = hash33(id);
    if (rnd.x < threshold) return 0.0;

    vec3 offset = (rnd - 0.5) * 0.45;
    float d = length(f - offset);
    
    float radius = 0.46 * sizeMult;
    if (d > radius) return 0.0;
    float window = smoothstep(radius, radius * 0.15, d);

    // Astronomical scintillation (multi-frequency twinkling)
    float twSpeed = 1.2 + rnd.y * 3.0;
    float twinkle = 0.55 + 0.45 * sin(uTime * twSpeed + rnd.z * 37.1) + 0.15 * sin(uTime * (twSpeed * 2.2) + rnd.x * 19.3);
    twinkle = clamp(twinkle, 0.1, 1.5);

    // Smooth Gaussian Airy disc
    float core = exp(-pow(d / (0.024 * sizeMult), 2.0));
    float halo = exp(-pow(d / (0.085 * sizeMult), 2.0));
    float outerGlow = exp(-pow(d / (0.17 * sizeMult), 2.0));

    return (core * 2.8 + halo * 0.82 + outerGlow * 0.22) * twinkle * window;
  }

  void main() {
    vec3 dir = normalize(vLocalDir);
    float elev = clamp(dir.y, 0.0, 1.0);

    // Deep velvet Arctic night sky for crisp high-contrast stars
    vec3 midSky = vec3(0.0038, 0.016, 0.032);
    vec3 zenithSky = vec3(0.0008, 0.0032, 0.011);

    vec3 skyCol = mix(uHorizonColor, midSky, smoothstep(0.0, 0.22, elev));
    skyCol = mix(skyCol, zenithSky, smoothstep(0.16, 0.82, elev));

    // Subtle northern airglow horizon
    float northGlow = smoothstep(-0.35, 0.85, -dir.z) * exp(-pow((elev - 0.14) * 5.5, 2.0));
    skyCol += vec3(0.004, 0.028, 0.024) * northGlow;

    // Delicate stardust ribbon (Milky Way) across the upper sky
    float bandAxis = abs(dir.x * 0.55 + dir.y * 0.62 - dir.z * 0.56);
    float milkyBand = exp(-pow(bandAxis * 3.6, 2.0)) * smoothstep(0.08, 0.45, elev);
    skyCol += vec3(0.009, 0.015, 0.028) * milkyBand;

    // Four-tier crystalline diamond starfield: dust, pinpoint, prominent, and luminous beacons
    float starFade = smoothstep(0.015, 0.12, elev);
    float sDust   = starAiry(dir + vec3(6.4, 2.2, 8.1), 175.0, 0.82, 0.62);
    float sSmall  = starAiry(dir, 110.0, 0.86, 0.82);
    float sField  = starAiry(dir + vec3(3.1, 1.7, 5.4), 54.0, 0.895, 1.15);
    float sBeacon = starAiry(dir + vec3(9.2, 4.1, 2.7), 24.0, 0.935, 1.55);

    // Astronomical star spectral color palette
    float rndBeacon = hash31(floor(dir * 24.0));
    vec3 beaconCol = rndBeacon < 0.35 ? vec3(0.82, 0.93, 1.0) : // Diamond blue-white (B/A class)
                     rndBeacon < 0.70 ? vec3(1.0, 0.97, 0.92) : // Pure white / solar (F/G class)
                     rndBeacon < 0.88 ? vec3(1.0, 0.88, 0.68) : // Warm golden amber (K class)
                                        vec3(1.0, 0.75, 0.62);   // Rose / ruby orange (M class)

    float rndField = hash31(floor(dir * 54.0));
    vec3 fieldCol = rndField < 0.45 ? vec3(0.85, 0.94, 1.0) :
                    rndField < 0.80 ? vec3(1.0, 0.98, 0.94) :
                                      vec3(1.0, 0.90, 0.74);

    skyCol += starFade * (
      vec3(0.65, 0.78, 0.95) * sDust * 0.55 +
      vec3(0.80, 0.90, 1.0) * sSmall * 0.95 +
      fieldCol * sField * 1.55 +
      beaconCol * sBeacon * 2.45
    );

    gl_FragColor = vec4(skyCol, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const AURORA_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uSpeed;
  uniform float uPhase;

  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    vec3 pos = position;

    float t = uTime * uSpeed + uPhase;
    float sway = smoothstep(0.0, 0.32, uv.y) * sin(uv.x * 3.14159265);
    float waveA = sin(uv.x * 12.0 - t * 1.05) * 1.35;
    float waveB = cos(uv.x * 23.0 + t * 0.78) * 0.62;
    float waveC = sin(uv.x * 38.0 - t * 1.35 + uv.y * 2.2) * 0.28;

    pos.z += (waveA + waveB) * sway;
    pos.x += (waveB - waveC) * 0.68 * sway;
    pos.y += sin(uv.x * 10.0 + t * 0.62) * 0.45 * uv.y;

    vec4 worldPos = modelMatrix * vec4(pos, 1.0);
    vWorldPos = worldPos.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const AURORA_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uSpeed;
  uniform float uPhase;
  uniform float uIntensity;
  uniform float uRayScale;
  uniform float uPaletteShift;

  varying vec2 vUv;
  varying vec3 vWorldPos;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise2D(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);

    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));

    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float val = 0.0;
    float amp = 0.5;
    for (int i = 0; i < 4; i++) {
      val += amp * noise2D(p);
      p = p * 2.03 + vec2(17.1, 31.7);
      amp *= 0.5;
    }
    return val;
  }

  void main() {
    float u = vUv.x;
    float v = vUv.y;
    float t = uTime * uSpeed + uPhase;

    // Gentle fade at ribbon ends so curtains never terminate abruptly
    float endMask = smoothstep(0.0, 0.12, u) * (1.0 - smoothstep(0.88, 1.0, u));

    // Organic curtain folds & sharp vertical magnetic ray striations
    float foldWarp = fbm(vec2(u * 4.8 + t * 0.09, v * 0.85 - t * 0.05));
    float fold = 0.5 + 0.5 * sin(u * 21.0 + foldWarp * 5.8 - t * 0.46);
    fold = pow(fold, 1.25);

    // Fine vertical ionized pillars dancing swiftly along the curtain
    float rayNoise1 = fbm(vec2(u * uRayScale + foldWarp * 0.85 - t * 0.14, v * 0.85 - t * 0.18));
    float rayNoise2 = noise2D(vec2(u * (uRayScale * 2.4) + t * 0.22, v * 1.4 - t * 0.26));
    float pillars = smoothstep(0.18, 0.78, rayNoise1 * 0.68 + rayNoise2 * 0.42);

    // Bright traveling shimmer pulse
    float shimmer = 0.72 + 0.28 * sin(u * 15.0 - t * 1.1 + rayNoise1 * 4.2);

    // Vertical luminance envelope: sheer, soft, ethereal ribbon
    float lowerEdge = smoothstep(0.0, 0.09 + 0.04 * foldWarp, v);
    float rayReach = mix(0.52, 0.92, pillars * 0.72 + fold * 0.28);
    float upperFade = pow(clamp(1.0 - v / rayReach, 0.0, 1.0), 1.8);

    // Translucent ribbon fringe that lets background stars shine through clearly
    float bottomFringe = exp(-pow((v - 0.12) * 9.0, 2.0));

    float density = endMask * lowerEdge * upperFade * (0.3 + 0.7 * pillars) * (0.45 + 0.55 * fold) * shimmer;
    density += endMask * lowerEdge * bottomFringe * (0.2 + 0.8 * fold) * (0.45 + 0.55 * pillars);

    // Balanced soft ethereal polar palette: soft emerald -> soft turquoise -> delicate lilac
    vec3 colEmerald = vec3(0.03, 0.78, 0.32);
    vec3 colCyan    = vec3(0.03, 0.62, 0.82);
    vec3 colViolet  = vec3(0.35, 0.1, 0.82);
    vec3 colMagenta = vec3(0.78, 0.06, 0.36);

    float cyanMix = clamp(0.3 + 0.46 * sin(u * 7.8 + t * 0.28 + uPaletteShift) + v * 0.38, 0.0, 1.0);
    vec3 coreCol = mix(colEmerald, colCyan, cyanMix * 0.66);
    vec3 auroraCol = mix(coreCol, colViolet, smoothstep(0.28, 0.86, v));

    float magentaMask = exp(-pow((v - 0.08) * 14.0, 2.0)) * smoothstep(0.35, 0.84, fold * pillars + 0.28);
    auroraCol = mix(auroraCol, colMagenta, clamp(magentaMask * 0.5, 0.0, 0.55));

    auroraCol *= (0.75 + bottomFringe * 0.35);

    float alpha = clamp(density * uIntensity, 0.0, 0.38);

    gl_FragColor = vec4(auroraCol, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createAuroraSky(skyColorHex = 0x06151c): AuroraSkyRig {
  const group = new THREE.Group();
  group.name = 'Aurora_Boreal_Ceu';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  // 1. Seamless Night Sky Dome + Multi-Scale Twinkling Starfield
  const skyGeo = new THREE.SphereGeometry(78, 48, 32);
  geometries.push(skyGeo);

  const skyMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uHorizonColor: { value: new THREE.Color(skyColorHex) },
    },
    vertexShader: SKY_DOME_VERT,
    fragmentShader: SKY_DOME_FRAG,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  materials.push(skyMat);

  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.renderOrder = -10;
  skyMesh.frustumCulled = false;
  group.add(skyMesh);

  // 2. Soft Ethereal Aurora Borealis Curtains (graceful sheer background accent)
  const curtainSpecs: CurtainSpec[] = [
    // Hero S-Curve Curtain sweeping behind the Roleta & pine treeline
    {
      controlPoints: [
        [-30, -8],
        [-20, -21],
        [-10, -17],
        [-2, -25],
        [7, -18],
        [17, -25],
        [27, -15],
        [34, -4],
      ],
      baseY: 5.6,
      baseWaveAmp: 0.65,
      height: 6.2,
      archBoost: 1.4,
      speed: 0.52,
      phase: 0.4,
      intensity: 0.34,
      rayScale: 26.0,
      paletteShift: 0.0,
      segsU: 200,
      segsV: 40,
    },
    // Second High-Altitude Boreal Veil behind the hero curtain
    {
      controlPoints: [
        [-36, -15],
        [-24, -31],
        [-11, -27],
        [1, -34],
        [13, -27],
        [25, -31],
        [36, -14],
      ],
      baseY: 7.5,
      baseWaveAmp: 0.85,
      height: 7.2,
      archBoost: 1.6,
      speed: 0.42,
      phase: 2.3,
      intensity: 0.24,
      rayScale: 19.0,
      paletteShift: 1.9,
      segsU: 180,
      segsV: 36,
    },
    // Sweeping Side & Panoramic Polar Ribbon
    {
      controlPoints: [
        [-30, 15],
        [-31, -2],
        [-23, -19],
        [-5, -29],
        [17, -28],
        [31, -9],
        [30, 13],
      ],
      baseY: 6.3,
      baseWaveAmp: 0.75,
      height: 6.5,
      archBoost: 1.4,
      speed: 0.45,
      phase: 4.1,
      intensity: 0.18,
      rayScale: 30.0,
      paletteShift: 3.4,
      segsU: 180,
      segsV: 32,
    },
    // Sheer High Zenith Corona Wisp
    {
      controlPoints: [
        [-22, 6],
        [-16, -12],
        [-4, -20],
        [9, -18],
        [20, -8],
        [22, 10],
      ],
      baseY: 11.5,
      baseWaveAmp: 0.55,
      height: 5.2,
      archBoost: 1.2,
      speed: 0.36,
      phase: 5.2,
      intensity: 0.12,
      rayScale: 22.0,
      paletteShift: 4.8,
      segsU: 150,
      segsV: 28,
    },
  ];

  const curtainMats: THREE.ShaderMaterial[] = [];

  curtainSpecs.forEach((spec, idx) => {
    const geo = buildAuroraCurtainGeometry(spec);
    geometries.push(geo);

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uSpeed: { value: spec.speed },
        uPhase: { value: spec.phase },
        uIntensity: { value: spec.intensity },
        uRayScale: { value: spec.rayScale },
        uPaletteShift: { value: spec.paletteShift },
      },
      vertexShader: AURORA_VERT,
      fragmentShader: AURORA_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    materials.push(mat);
    curtainMats.push(mat);

    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = `Aurora_Cortina_${idx + 1}`;
    mesh.renderOrder = -5 + idx;
    mesh.frustumCulled = false;
    group.add(mesh);
  });

  // 3. Dynamic Shooting Stars (Estrelas Cadentes)
  interface ShootingStarSlot {
    root: THREE.Group;
    headMat: THREE.MeshBasicMaterial;
    glowMat: THREE.MeshBasicMaterial;
    trailMat: THREE.MeshBasicMaterial;
    trailMesh: THREE.Mesh;
    active: boolean;
    progress: number;
    duration: number;
    speed: number;
    timer: number;
    startPos: THREE.Vector3;
    direction: THREE.Vector3;
    trailLen: number;
  }

  const shootingStars: ShootingStarSlot[] = [];
  const starCount = 4;
  const initialDelays = [0.6, 2.4, 4.2, 5.8];

  const trailConeGeo = new THREE.ConeGeometry(0.24, 16.0, 10);
  trailConeGeo.translate(0, -8.0, 0);
  trailConeGeo.rotateX(-Math.PI / 2);
  geometries.push(trailConeGeo);

  const headGeo = new THREE.SphereGeometry(0.25, 12, 10);
  geometries.push(headGeo);

  const glowGeo = new THREE.SphereGeometry(0.58, 12, 10);
  geometries.push(glowGeo);

  for (let s = 0; s < starCount; s++) {
    const starRoot = new THREE.Group();
    starRoot.visible = false;
    group.add(starRoot);

    const headMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    materials.push(headMat);

    const glowColor = s % 2 === 0 ? 0xa8e8ff : 0xfffae2;
    const glowMat = new THREE.MeshBasicMaterial({
      color: glowColor,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    materials.push(glowMat);

    const trailColor = s % 2 === 0 ? 0xd0f4ff : 0xfff6d8;
    const trailMat = new THREE.MeshBasicMaterial({
      color: trailColor,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    materials.push(trailMat);

    const headMesh = new THREE.Mesh(headGeo, headMat);
    starRoot.add(headMesh);

    const glowMesh = new THREE.Mesh(glowGeo, glowMat);
    starRoot.add(glowMesh);

    const trailMesh = new THREE.Mesh(trailConeGeo, trailMat);
    starRoot.add(trailMesh);

    shootingStars.push({
      root: starRoot,
      headMat,
      glowMat,
      trailMat,
      trailMesh,
      active: false,
      progress: 0,
      duration: 0.8,
      speed: 52,
      timer: initialDelays[s],
      startPos: new THREE.Vector3(),
      direction: new THREE.Vector3(),
      trailLen: 18,
    });
  }

  let prevElapsed = 0;

  return {
    group,
    update: (elapsedSeconds: number) => {
      const dt = Math.min(0.1, Math.max(0.001, elapsedSeconds - prevElapsed));
      prevElapsed = elapsedSeconds;

      skyMat.uniforms.uTime.value = elapsedSeconds;
      for (let i = 0; i < curtainMats.length; i++) {
        curtainMats[i].uniforms.uTime.value = elapsedSeconds;
      }

      // Update shooting stars with smooth randomized streaks
      for (let i = 0; i < shootingStars.length; i++) {
        const star = shootingStars[i];
        if (!star.active) {
          star.timer -= dt;
          if (star.timer <= 0) {
            star.active = true;
            star.root.visible = true;
            star.progress = 0;
            star.duration = 0.65 + Math.random() * 0.45;
            star.speed = 46.0 + Math.random() * 26.0;
            star.trailLen = 14.0 + Math.random() * 12.0;

            const az = Math.random() * Math.PI * 2;
            const el = 0.52 + Math.random() * 0.38;
            const r = 66.0 + Math.random() * 6.0;
            star.startPos.set(
              Math.cos(az) * Math.cos(el) * r,
              Math.sin(el) * r,
              Math.sin(az) * Math.cos(el) * r
            );

            const downVec = new THREE.Vector3(0, -1, 0);
            const sideVec = new THREE.Vector3(-star.startPos.z, 0, star.startPos.x).normalize();
            const inward = star.startPos.clone().negate().normalize();
            star.direction
              .copy(sideVec)
              .multiplyScalar((Math.random() > 0.5 ? 1 : -1) * (0.65 + Math.random() * 0.35))
              .addScaledVector(downVec, 0.42 + Math.random() * 0.3)
              .addScaledVector(inward, 0.12)
              .normalize();
          }
        } else {
          star.progress += dt / star.duration;
          if (star.progress >= 1.0) {
            star.active = false;
            star.root.visible = false;
            star.timer = 2.0 + Math.random() * 4.0;
            star.headMat.opacity = 0;
            star.glowMat.opacity = 0;
            star.trailMat.opacity = 0;
          } else {
            const dist = star.progress * star.speed * star.duration;
            const curPos = star.startPos.clone().addScaledVector(star.direction, dist);
            star.root.position.copy(curPos);
            star.root.lookAt(curPos.clone().add(star.direction));

            const fadeIn = THREE.MathUtils.smoothstep(star.progress, 0.0, 0.12);
            const fadeOut = Math.pow(1.0 - star.progress, 1.4);
            const alpha = fadeIn * fadeOut;

            star.headMat.opacity = alpha * 1.45;
            star.glowMat.opacity = alpha * 0.85;
            star.trailMat.opacity = alpha * 1.1;
            star.trailMesh.scale.set(1.0, 1.0, THREE.MathUtils.lerp(0.35, star.trailLen / 14.0, fadeIn));
          }
        }
      }
    },
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
