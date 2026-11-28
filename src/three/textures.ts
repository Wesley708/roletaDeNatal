import * as THREE from 'three';

export interface ProceduralTextureSet {
  brushedRoughness: THREE.CanvasTexture;
  feltAlbedo: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  // 1. Brushed micro-grain roughness map (linear data space)
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 512;
  roughCanvas.height = 512;
  const rCtx = roughCanvas.getContext('2d')!;
  rCtx.fillStyle = '#c8c8c8';
  rCtx.fillRect(0, 0, 512, 512);

  for (let y = 0; y < 512; y++) {
    const streak = 185 + Math.floor(Math.sin(y * 0.37) * 18 + (Math.random() - 0.5) * 38);
    rCtx.fillStyle = `rgb(${streak},${streak},${streak})`;
    rCtx.fillRect(0, y, 512, 1);
  }
  const brushedRoughness = new THREE.CanvasTexture(roughCanvas);
  brushedRoughness.colorSpace = THREE.NoColorSpace;
  brushedRoughness.wrapS = THREE.RepeatWrapping;
  brushedRoughness.wrapT = THREE.RepeatWrapping;
  brushedRoughness.anisotropy = maxAnisotropy;
  brushedRoughness.needsUpdate = true;

  // 2. Woven charcoal baize felt texture + precision ring markings (sRGB color space)
  const feltCanvas = document.createElement('canvas');
  feltCanvas.width = 1024;
  feltCanvas.height = 1024;
  const fCtx = feltCanvas.getContext('2d')!;

  const grad = fCtx.createRadialGradient(512, 512, 60, 512, 512, 512);
  grad.addColorStop(0, '#1c212b');
  grad.addColorStop(0.75, '#141820');
  grad.addColorStop(1, '#0e1117');
  fCtx.fillStyle = grad;
  fCtx.fillRect(0, 0, 1024, 1024);

  // Micro-fiber noise for authentic wool baize feel
  for (let i = 0; i < 18000; i++) {
    const x = Math.random() * 1024;
    const y = Math.random() * 1024;
    const v = 22 + Math.floor(Math.random() * 24);
    fCtx.fillStyle = `rgba(${v + 4}, ${v + 8}, ${v + 16}, 0.28)`;
    fCtx.fillRect(x, y, 2, 1);
  }

  // Subtle precision studio calibration rings on tray surface
  fCtx.strokeStyle = 'rgba(226, 184, 87, 0.14)';
  fCtx.lineWidth = 1.5;
  fCtx.beginPath();
  fCtx.arc(512, 512, 340, 0, Math.PI * 2);
  fCtx.stroke();

  fCtx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
  fCtx.lineWidth = 1;
  fCtx.beginPath();
  fCtx.arc(512, 512, 210, 0, Math.PI * 2);
  fCtx.stroke();

  for (let i = 0; i < 36; i++) {
    const angle = (i / 36) * Math.PI * 2;
    const rInner = i % 3 === 0 ? 326 : 334;
    const rOuter = 340;
    fCtx.strokeStyle = i % 3 === 0 ? 'rgba(226, 184, 87, 0.24)' : 'rgba(255, 255, 255, 0.08)';
    fCtx.beginPath();
    fCtx.moveTo(512 + Math.cos(angle) * rInner, 512 + Math.sin(angle) * rInner);
    fCtx.lineTo(512 + Math.cos(angle) * rOuter, 512 + Math.sin(angle) * rOuter);
    fCtx.stroke();
  }

  const feltAlbedo = new THREE.CanvasTexture(feltCanvas);
  feltAlbedo.colorSpace = THREE.SRGBColorSpace;
  feltAlbedo.anisotropy = maxAnisotropy;
  feltAlbedo.needsUpdate = true;

  // 3. Soft radial contact shadow texture
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 256;
  shadowCanvas.height = 256;
  const sCtx = shadowCanvas.getContext('2d')!;
  const sGrad = sCtx.createRadialGradient(128, 128, 12, 128, 128, 124);
  sGrad.addColorStop(0, 'rgba(0, 0, 0, 0.78)');
  sGrad.addColorStop(0.5, 'rgba(0, 0, 0, 0.36)');
  sGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  sCtx.fillStyle = sGrad;
  sCtx.fillRect(0, 0, 256, 256);

  const contactShadow = new THREE.CanvasTexture(shadowCanvas);
  contactShadow.colorSpace = THREE.SRGBColorSpace;
  contactShadow.needsUpdate = true;

  return {
    brushedRoughness,
    feltAlbedo,
    contactShadow,
    dispose: () => {
      brushedRoughness.dispose();
      feltAlbedo.dispose();
      contactShadow.dispose();
    },
  };
}
