import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { createProceduralTextures } from './textures';
import { createDieMaterialSet, FinishId } from './materials';
import { buildDieRig, DIE_FACES, DieFaceValue } from './dieModel';
import { studioAudio } from './audio';

export type CameraPresetId = 'iso' | 'top' | 'side';

export interface DieViewportHandle {
  rollDie: () => void;
  setCameraPreset: (preset: CameraPresetId) => void;
  exportGlb: () => Promise<void>;
  exportPng: () => void;
}

interface DieViewportProps {
  finish: FinishId;
  explodeAmount: number;
  isRolling: boolean;
  onRollStart: () => void;
  onRollComplete: (face: DieFaceValue) => void;
}

const CAMERA_PRESETS: Record<CameraPresetId, { pos: [number, number, number]; target: [number, number, number] }> = {
  iso: { pos: [4.2, 3.6, 4.6], target: [0, 1.02, 0] },
  top: { pos: [0.01, 6.4, 0.4], target: [0, 1.02, 0] },
  side: { pos: [5.6, 1.65, 0.0], target: [0, 1.02, 0] },
};

// Pre-allocated math helpers outside render loop (zero per-frame GC)
const _targetCamPos = new THREE.Vector3();
const _targetCamLook = new THREE.Vector3();
const _startQuat = new THREE.Quaternion();
const _targetQuat = new THREE.Quaternion();
const _yawQuat = new THREE.Quaternion();
const _spinQuat = new THREE.Quaternion();
const _upAxis = new THREE.Vector3(0, 1, 0);
const _spinAxis = new THREE.Vector3(1, 0.65, 0.35).normalize();
const _raycaster = new THREE.Raycaster();
const _pointer = new THREE.Vector2();

function detectSoftwareWebGL(): boolean {
  const probeCanvas = document.createElement('canvas');
  const gl = probeCanvas.getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

export const DieViewport = forwardRef<DieViewportHandle, DieViewportProps>(function DieViewport(
  { finish, explodeAmount, onRollStart, onRollComplete },
  ref
) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  const finishRef = useRef<FinishId>(finish);
  const targetExplodeRef = useRef<number>(explodeAmount);
  const onRollStartRef = useRef(onRollStart);
  const onRollCompleteRef = useRef(onRollComplete);

  finishRef.current = finish;
  targetExplodeRef.current = explodeAmount;
  onRollStartRef.current = onRollStart;
  onRollCompleteRef.current = onRollComplete;

  const actionsRef = useRef<{
    rollDie: () => void;
    setCameraPreset: (preset: CameraPresetId) => void;
    exportGlb: () => Promise<void>;
    exportPng: () => void;
    syncFinish: (f: FinishId) => void;
    wakeLoop: () => void;
  } | null>(null);

  useImperativeHandle(ref, () => ({
    rollDie: () => actionsRef.current?.rollDie(),
    setCameraPreset: (preset) => actionsRef.current?.setCameraPreset(preset),
    exportGlb: async () => {
      if (actionsRef.current) await actionsRef.current.exportGlb();
    },
    exportPng: () => actionsRef.current?.exportPng(),
  }));

  useEffect(() => {
    actionsRef.current?.syncFinish(finish);
  }, [finish]);

  useEffect(() => {
    actionsRef.current?.wakeLoop();
  }, [explodeAmount]);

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
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('Contexto WebGL perdido. Recarregue a página para restaurar a visualização 3D.');
    };
    const onContextRestored = () => {
      setWebglError(null);
      requestRender();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    const bgColor = new THREE.Color(0x0c0e12);
    scene.background = bgColor;
    scene.fog = new THREE.FogExp2(0x0c0e12, 0.032);

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 80);
    camera.position.set(...CAMERA_PRESETS.iso.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...CAMERA_PRESETS.iso.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 3.2;
    controls.maxDistance = 11.5;
    controls.minPolarAngle = 0.08;
    controls.maxPolarAngle = Math.PI * 0.485;
    controls.update();

    // Studio Environment Reflection (mandatory on all devices)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // 3-Point Warm/Cool Studio Lighting Rig (<= 3 shadow casters)
    const hemiLight = new THREE.HemisphereLight(0xcbd5e1, 0x1e1b18, 0.65);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.1);
    keyLight.position.set(5.5, 8.5, 4.5);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 22;
    keyLight.shadow.camera.left = -4.2;
    keyLight.shadow.camera.right = 4.2;
    keyLight.shadow.camera.top = 4.2;
    keyLight.shadow.camera.bottom = -4.2;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.95);
    rimLight.position.set(-5.5, 4.5, -5.5);
    scene.add(rimLight);

    if (!isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const softboxTop = new THREE.RectAreaLight(0xfff8eb, 3.2, 5.5, 3.2);
      softboxTop.position.set(0, 6.2, 2.5);
      softboxTop.lookAt(0, 1.0, 0);
      scene.add(softboxTop);

      const softboxSide = new THREE.RectAreaLight(0xdbeafe, 1.8, 3.5, 3.5);
      softboxSide.position.set(-5.2, 2.8, 1.8);
      softboxSide.lookAt(0, 1.0, 0);
      scene.add(softboxSide);
    }

    // Matte studio floor beneath tray
    const floorGeo = new THREE.CircleGeometry(28, 64);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x0e1117,
      roughness: 0.92,
      metalness: 0.05,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = -0.002;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    // Procedural Textures, Materials & Multi-Part Die Rig
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const textures = createProceduralTextures(maxAniso);
    const materials = createDieMaterialSet(textures, finishRef.current, isSoftwareGl);
    const rig = buildDieRig(materials, textures);
    scene.add(rig.trayGroup);
    scene.add(rig.dieRoot);

    // Default presentation tilt (Face 6 slightly angled or Face 1 up)
    rig.dieAssembly.quaternion.copy(DIE_FACES[0].topQuaternion);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Animation & Render Scheduling State
    let frameId = 0;
    let loopRunning = false;
    let renderBusy = false;
    let renderDirty = false;
    let lastTime = performance.now();

    let currentExplode = targetExplodeRef.current;
    let cameraTransitioning = false;

    const rollState = {
      active: false,
      elapsed: 0,
      duration: 1.55,
      posY: 1.02,
      velY: 0,
      posX: 0,
      posZ: 0,
      startX: 0,
      startZ: 0,
      bounces: 0,
      targetFace: 1 as DieFaceValue,
      spinTurns: 4,
    };

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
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

    function requestRender() {
      if (loopRunning) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        renderDirty = false;
        controls.update();
        renderer.render(scene, camera);
        const done = () => {
          renderBusy = false;
          if (renderDirty) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    function updateContactShadow(heightAboveTray: number) {
      const h = Math.max(0, heightAboveTray);
      const scale = 1 + h * 0.28;
      rig.contactShadow.scale.set(scale, scale, 1);
      rig.contactShadow.position.x = rig.dieRoot.position.x;
      rig.contactShadow.position.z = rig.dieRoot.position.z;
      const mat = rig.contactShadow.material as THREE.MeshBasicMaterial;
      mat.opacity = THREE.MathUtils.clamp(0.56 - h * 0.14, 0.12, 0.56);
    }

    function stepSimulation(dt: number): boolean {
      let needsMoreFrames = false;

      // 1. Exploded view smooth exponential damping
      const explodeDiff = Math.abs(targetExplodeRef.current - currentExplode);
      if (explodeDiff > 0.001) {
        currentExplode = THREE.MathUtils.damp(currentExplode, targetExplodeRef.current, 10, dt);
        if (Math.abs(targetExplodeRef.current - currentExplode) <= 0.001) {
          currentExplode = targetExplodeRef.current;
        } else {
          needsMoreFrames = true;
        }
        rig.setExplodeAmount(currentExplode);
        materials.setExplodeOpacity(currentExplode, finishRef.current, isSoftwareGl);
      }

      // 2. Camera preset smooth exponential damping
      if (cameraTransitioning) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetCamPos.x, 7.5, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetCamPos.y, 7.5, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetCamPos.z, 7.5, dt);

        controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetCamLook.x, 7.5, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetCamLook.y, 7.5, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetCamLook.z, 7.5, dt);

        if (
          camera.position.distanceTo(_targetCamPos) < 0.015 &&
          controls.target.distanceTo(_targetCamLook) < 0.015
        ) {
          camera.position.copy(_targetCamPos);
          controls.target.copy(_targetCamLook);
          cameraTransitioning = false;
        } else {
          needsMoreFrames = true;
        }
      }

      // 3. Die roll ballistic + bounce physics
      if (rollState.active) {
        rollState.elapsed += dt;
        const progress = Math.min(1, rollState.elapsed / rollState.duration);

        // Gravity & ground collision at y = 1.02
        rollState.velY -= 26.0 * dt;
        rollState.posY += rollState.velY * dt;

        if (rollState.posY <= 1.02) {
          rollState.posY = 1.02;
          if (Math.abs(rollState.velY) > 1.35 && rollState.bounces < 4) {
            const impactIntensity = Math.min(1, Math.abs(rollState.velY) / 9.0);
            studioAudio.playDieImpact(impactIntensity);
            rollState.velY = -rollState.velY * 0.44;
            rollState.bounces += 1;
          } else {
            rollState.velY = 0;
          }
        }

        // Smooth X/Z glide back to tray center
        const lateralDecay = Math.pow(1 - progress, 2);
        rollState.posX = rollState.startX * lateralDecay;
        rollState.posZ = rollState.startZ * lateralDecay;
        rig.dieRoot.position.set(rollState.posX, rollState.posY, rollState.posZ);

        // Smoothly slerp orientation + decaying tumble spin
        const eased = 1 - Math.pow(1 - progress, 3);
        rig.dieAssembly.quaternion.slerpQuaternions(_startQuat, _targetQuat, eased);

        const remainingSpin = Math.pow(1 - progress, 2.2) * rollState.spinTurns * Math.PI * 2;
        if (remainingSpin > 0.002) {
          _spinQuat.setFromAxisAngle(_spinAxis, remainingSpin);
          rig.dieAssembly.quaternion.premultiply(_spinQuat);
        }

        updateContactShadow(rollState.posY - 1.02);

        if (progress >= 1 && rollState.velY === 0) {
          rollState.active = false;
          rig.dieRoot.position.set(0, 1.02, 0);
          rig.dieAssembly.quaternion.copy(_targetQuat);
          updateContactShadow(0);
          onRollCompleteRef.current(rollState.targetFace);
        } else {
          needsMoreFrames = true;
        }
      }

      return needsMoreFrames;
    }

    function tick() {
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const keepGoing = stepSimulation(dt);
      controls.update();
      renderer.render(scene, camera);

      if (keepGoing) {
        if (isSoftwareGl) afterDraw(tick);
        else frameId = requestAnimationFrame(tick);
      } else {
        loopRunning = false;
      }
    }

    function wakeLoop() {
      if (loopRunning) return;
      loopRunning = true;
      lastTime = performance.now();
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    // OrbitControls interaction handling
    const handleControlsStart = () => {
      cameraTransitioning = false;
    };
    const handleControlsChange = () => {
      if (!loopRunning) requestRender();
    };
    controls.addEventListener('start', handleControlsStart);
    controls.addEventListener('change', handleControlsChange);

    // Click-on-die detection via Raycaster (ignoring orbit drags)
    let pointerDownPos = { x: 0, y: 0 };
    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = (e: PointerEvent) => {
      const dx = e.clientX - pointerDownPos.x;
      const dy = e.clientY - pointerDownPos.y;
      if (dx * dx + dy * dy > 25) return; // Was a drag, not a click

      const rect = renderer.domElement.getBoundingClientRect();
      _pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      _raycaster.setFromCamera(_pointer, camera);

      const hits = _raycaster.intersectObject(rig.dieAssembly, true);
      if (hits.length > 0) {
        actionsRef.current?.rollDie();
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // ResizeObserver for crisp viewport containment
    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w <= 0 || h <= 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
      requestRender();
    });
    resizeObserver.observe(container);

    // Wire imperative actions
    actionsRef.current = {
      rollDie: () => {
        if (rollState.active) return;
        const chosenFace = DIE_FACES[Math.floor(Math.random() * DIE_FACES.length)];
        const randomYaw = Math.random() * Math.PI * 2;
        _yawQuat.setFromAxisAngle(_upAxis, randomYaw);
        _startQuat.copy(rig.dieAssembly.quaternion);
        _targetQuat.copy(_yawQuat).multiply(chosenFace.topQuaternion);

        _spinAxis.set(
          (Math.random() - 0.5) * 2,
          (Math.random() - 0.5) * 1.4,
          (Math.random() - 0.5) * 2
        );
        if (_spinAxis.lengthSq() < 0.1) _spinAxis.set(1, 0.7, 0.3);
        _spinAxis.normalize();

        rollState.active = true;
        rollState.elapsed = 0;
        rollState.duration = 1.45;
        rollState.posY = 1.05;
        rollState.velY = 8.8;
        rollState.startX = (Math.random() - 0.5) * 1.4;
        rollState.startZ = (Math.random() - 0.5) * 1.4;
        rollState.bounces = 0;
        rollState.targetFace = chosenFace.value;
        rollState.spinTurns = 3 + Math.floor(Math.random() * 2);

        studioAudio.playDieImpact(0.55);
        onRollStartRef.current();
        wakeLoop();
      },
      setCameraPreset: (preset) => {
        const p = CAMERA_PRESETS[preset];
        _targetCamPos.set(...p.pos);
        _targetCamLook.set(...p.target);
        cameraTransitioning = true;
        wakeLoop();
      },
      exportGlb: async () => {
        const exporter = new GLTFExporter();
        await new Promise<void>((resolve, reject) => {
          exporter.parse(
            rig.dieAssembly,
            (result) => {
              const blob =
                result instanceof ArrayBuffer
                  ? new Blob([result], { type: 'model/gltf-binary' })
                  : new Blob([JSON.stringify(result, null, 2)], { type: 'model/gltf+json' });
              const url = URL.createObjectURL(blob);
              const link = document.createElement('a');
              link.href = url;
              link.download = result instanceof ArrayBuffer ? 'dado-3d.glb' : 'dado-3d.gltf';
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
        link.download = 'dado-3d-studio.png';
        link.click();
      },
      syncFinish: (f) => {
        materials.applyFinish(f, isSoftwareGl);
        materials.setExplodeOpacity(currentExplode, f, isSoftwareGl);
        requestRender();
      },
      wakeLoop,
    };

    // Initial render
    requestRender();

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', handleControlsStart);
      controls.removeEventListener('change', handleControlsChange);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      rig.dispose();
      materials.dispose();
      textures.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      envTarget.dispose();
      renderer.dispose();

      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      actionsRef.current = null;
    };
  }, []);

  return (
    <div className="relative w-full h-full">
      {/* Dedicated isolated mount container for WebGL canvas */}
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {webglError && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#0c0e12] p-6">
          <div className="max-w-md rounded-xl border border-white/10 bg-[#14171f] p-6 text-center">
            <h2 className="font-display text-lg font-semibold text-slate-100">
              Visualização 3D indisponível
            </h2>
            <p className="mt-2 text-sm text-slate-400">{webglError}</p>
          </div>
        </div>
      )}
    </div>
  );
});
