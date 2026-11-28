import * as THREE from 'three';
import { WheelSlice } from '../types/roleta';

export function createWheelFaceTexture(
  slices: WheelSlice[],
  maxAnisotropy: number
): THREE.CanvasTexture {
  const size = 2048;
  const cx = size / 2;
  const cy = size / 2;
  const radius = size * 0.49;

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);

  const count = Math.max(1, slices.length);
  const arc = (Math.PI * 2) / count;
  // Start slice 0 at top (-PI/2) so slice angle math aligns cleanly with 12 o'clock pointer
  const startOffset = -Math.PI / 2;

  for (let i = 0; i < count; i++) {
    const slice = slices[i];
    const a0 = startOffset + i * arc;
    const a1 = a0 + arc;
    const mid = (a0 + a1) / 2;

    // Wedge fill with satin radial depth gradient
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, radius, a0, a1);
    ctx.closePath();

    const grad = ctx.createRadialGradient(cx, cy, radius * 0.18, cx, cy, radius);
    grad.addColorStop(0, shadeHex(slice.color, -8));
    grad.addColorStop(0.42, shadeHex(slice.color, 10));
    grad.addColorStop(0.82, slice.color);
    grad.addColorStop(1, shadeHex(slice.color, -24));
    ctx.fillStyle = grad;
    ctx.fill();

    // Subtle inner filigree highlight arc inside each wedge
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.905, a0 + arc * 0.1, a1 - arc * 0.1);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(255, 244, 196, 0.34)';
    ctx.stroke();

    // Crisp gold divider stroke
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, radius, a0, a1);
    ctx.closePath();
    ctx.lineWidth = 6.5;
    ctx.strokeStyle = '#dfb84a';
    ctx.stroke();
    ctx.restore();

    // Radial label text along the slice centerline
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(mid);

    const isRightHalf = Math.cos(mid) >= 0;
    const textAngleFlip = isRightHalf ? 0 : Math.PI;
    ctx.rotate(textAngleFlip);

    const maxTextWidth = radius * 0.62;
    let fontSize = count <= 6 ? 64 : count <= 9 ? 54 : 44;
    ctx.font = `900 ${fontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;

    let display = slice.label;
    while (ctx.measureText(display).width > maxTextWidth && fontSize > 30) {
      fontSize -= 2;
      ctx.font = `900 ${fontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
    }
    if (ctx.measureText(display).width > maxTextWidth) {
      while (display.length > 5 && ctx.measureText(display + '…').width > maxTextWidth) {
        display = display.slice(0, -1);
      }
      display = display.trimEnd() + '…';
    }

    const rEdge = radius * 0.86;
    const textX = isRightHalf ? rEdge : -rEdge;
    const textWidth = ctx.measureText(display).width;

    // Draw high-contrast solid dark backing pill for absolute legibility on any color
    ctx.save();
    ctx.textAlign = isRightHalf ? 'right' : 'left';
    ctx.textBaseline = 'middle';
    const pillPaddingX = 22;
    const pillPaddingY = 14;
    const pillX = isRightHalf ? textX - textWidth - pillPaddingX : textX - pillPaddingX;
    const pillW = textWidth + pillPaddingX * 2;
    const pillH = fontSize + pillPaddingY * 2;

    ctx.fillStyle = 'rgba(12, 18, 28, 0.82)';
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.roundRect(pillX, -pillH / 2, pillW, pillH, 12);
    ctx.fill();
    ctx.stroke();

    // Crisp text with thick dark outline & gold highlight
    ctx.fillStyle = '#fffdf0';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.95)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 3;
    ctx.fillText(display, textX, 0);

    ctx.strokeStyle = '#451a03';
    ctx.lineWidth = 2.5;
    ctx.shadowColor = 'transparent';
    ctx.strokeText(display, textX, 0);
    ctx.restore();
    ctx.restore();
  }

  // Outer double gold pinstripes + delicate gold diamond ticks at slice boundaries
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.968, 0, Math.PI * 2);
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#e7c55a';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.938, 0, Math.PI * 2);
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = 'rgba(243, 214, 120, 0.82)';
  ctx.stroke();

  // Inner hub collar ring around center medallion
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.252, 0, Math.PI * 2);
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#e5c158';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.272, 0, Math.PI * 2);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = 'rgba(245, 224, 150, 0.65)';
  ctx.stroke();

  // Gold diamond studs along outer border track at slice midpoints & dividers
  for (let i = 0; i < count; i++) {
    const aMid = startOffset + (i + 0.5) * arc;
    const dx = cx + Math.cos(aMid) * (radius * 0.953);
    const dy = cy + Math.sin(aMid) * (radius * 0.953);
    ctx.save();
    ctx.translate(dx, dy);
    ctx.rotate(aMid + Math.PI / 4);
    ctx.fillStyle = '#fff3c4';
    ctx.fillRect(-5, -5, 10, 10);
    ctx.restore();
  }
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

export function createHubButtonTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const cx = size / 2;
  const cy = size / 2;

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Deep royal ruby enamel with convex 3D dome gloss
  const bg = ctx.createRadialGradient(cx, cy - 42, 24, cx, cy, 252);
  bg.addColorStop(0, '#f87171');
  bg.addColorStop(0.24, '#ef4444');
  bg.addColorStop(0.58, '#b91c1c');
  bg.addColorStop(0.85, '#881337');
  bg.addColorStop(1, '#4c0519');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(cx, cy, 250, 0, Math.PI * 2);
  ctx.fill();

  // Concentric double gold rim & beaded filigree ring
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.arc(cx, cy, 230, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(254, 240, 138, 0.85)';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 212, 0, Math.PI * 2);
  ctx.stroke();

  // 28 fine golden pearls around the outer bezel track
  ctx.fillStyle = '#fef08a';
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * 221, cy + Math.sin(a) * 221, 3.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft upper curved gloss reflection for a polished crystal dome appearance
  const gloss = ctx.createRadialGradient(cx, cy - 85, 12, cx, cy - 70, 160);
  gloss.addColorStop(0, 'rgba(255, 255, 255, 0.42)');
  gloss.addColorStop(0.45, 'rgba(255, 255, 255, 0.15)');
  gloss.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = gloss;
  ctx.beginPath();
  ctx.ellipse(cx, cy - 70, 140, 75, 0, 0, Math.PI * 2);
  ctx.fill();

  // Centered Christmas Golden Star / Present Motif in upper half
  ctx.save();
  ctx.translate(cx, cy - 46);

  // Present box body
  ctx.fillStyle = '#fef3c7';
  ctx.fillRect(-36, -22, 72, 52);
  // Gold lid
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(-40, -32, 80, 14);
  // Festive red ribbon cross
  ctx.fillStyle = '#be123c';
  ctx.fillRect(-6.5, -32, 13, 62);
  ctx.fillRect(-36, -2, 72, 11);
  // Gold bow loops
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 6.5;
  ctx.beginPath();
  ctx.ellipse(-15, -40, 14, 9, -0.28, 0, Math.PI * 2);
  ctx.ellipse(15, -40, 14, 9, 0.28, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Flanking sparkling 8-point stars
  const drawSparkle = (sx: number, sy: number, r: number) => {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.quadraticCurveTo(0, 0, r, 0);
    ctx.quadraticCurveTo(0, 0, 0, r);
    ctx.quadraticCurveTo(0, 0, -r, 0);
    ctx.quadraticCurveTo(0, 0, 0, -r);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  drawSparkle(cx - 96, cy - 44, 15);
  drawSparkle(cx + 96, cy - 44, 15);
  drawSparkle(cx - 142, cy + 62, 8);
  drawSparkle(cx + 142, cy + 62, 8);

  // Horizontal gold divider ribbon under the icon
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(cx - 72, cy + 18);
  ctx.lineTo(cx + 72, cy + 18);
  ctx.stroke();

  // Perfectly horizontal, upright, high-contrast GIRAR typography
  ctx.save();
  ctx.fillStyle = '#fffdf0';
  ctx.font = '900 62px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 4;
  ctx.fillText('GIRAR', cx, cy + 76);

  // Delicate gold inline stroke for luxury look
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 1.5;
  ctx.shadowColor = 'transparent';
  ctx.strokeText('GIRAR', cx, cy + 76);
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

export function createWoodTexture(
  baseHex: string,
  grainHex: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = grainHex;
  for (let i = 0; i < 140; i++) {
    const y = (i / 140) * 512;
    ctx.lineWidth = 1 + Math.random() * 2.5;
    ctx.globalAlpha = 0.14 + Math.random() * 0.22;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(
      170,
      y + (Math.random() - 0.5) * 18,
      340,
      y + (Math.random() - 0.5) * 18,
      512,
      y
    );
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

export function createStumpTopTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#9c6e3e';
  ctx.fillRect(0, 0, 512, 512);

  for (let r = 240; r > 12; r -= 14) {
    ctx.beginPath();
    ctx.arc(256, 256, r + (Math.random() - 0.5) * 5, 0, Math.PI * 2);
    ctx.strokeStyle = r % 28 === 0 ? '#694422' : '#85582e';
    ctx.lineWidth = 3.5;
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

export function createCandyStripeTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Rich glossy peppermint cream-white base
  ctx.fillStyle = '#f5efe6';
  ctx.fillRect(0, 0, size, size);

  // Seamless 1:1 diagonal stripe helper wrapping across all edges cleanly
  const drawDiagonalBand = (offsetPx: number, widthPx: number, color: string) => {
    ctx.fillStyle = color;
    for (let shift = -size; shift <= size; shift += size) {
      const x0 = offsetPx + shift;
      ctx.beginPath();
      ctx.moveTo(x0, 0);
      ctx.lineTo(x0 + widthPx, 0);
      ctx.lineTo(x0 + widthPx + size, size);
      ctx.lineTo(x0 + size, size);
      ctx.closePath();
      ctx.fill();
    }
  };

  // Classic bold peppermint crimson band + crisp delicate mint-green accent pinstripe
  drawDiagonalBand(0, 112, '#c8141e');
  drawDiagonalBand(134, 18, '#15803d');

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  // 1 seamless wrap around circumference (U) x 7 spiral turns along cane length (V)
  texture.repeat.set(1, 7);
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

export function createSignpostTexture(
  label: string,
  maxAnisotropy: number,
  arrow: 'left' | 'right' | 'none' = 'none'
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;

  // Weathered rustic cedar plank base
  const bg = ctx.createLinearGradient(0, 0, 0, 160);
  bg.addColorStop(0, '#532f1a');
  bg.addColorStop(0.5, '#3e2213');
  bg.addColorStop(1, '#2c160b');
  ctx.fillStyle = bg;

  // Draw arrow signboard shape
  ctx.beginPath();
  if (arrow === 'right') {
    ctx.moveTo(14, 14);
    ctx.lineTo(440, 14);
    ctx.lineTo(498, 80);
    ctx.lineTo(440, 146);
    ctx.lineTo(14, 146);
  } else if (arrow === 'left') {
    ctx.moveTo(72, 14);
    ctx.lineTo(498, 14);
    ctx.lineTo(498, 146);
    ctx.lineTo(72, 146);
    ctx.lineTo(14, 80);
  } else {
    ctx.roundRect(14, 14, 484, 132, 10);
  }
  ctx.closePath();
  ctx.fill();

  // Fine realistic wood grain striations
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = 'rgba(25, 12, 5, 0.42)';
  for (let y = 8; y < 155; y += 7) {
    ctx.lineWidth = 1 + Math.random() * 2.2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(
      160,
      y + (Math.random() - 0.5) * 8,
      340,
      y + (Math.random() - 0.5) * 8,
      512,
      y
    );
    ctx.stroke();
  }

  // Inner gold filigree border following the arrow contour
  ctx.strokeStyle = '#eab308';
  ctx.lineWidth = 5;
  ctx.beginPath();
  if (arrow === 'right') {
    ctx.moveTo(22, 22);
    ctx.lineTo(434, 22);
    ctx.lineTo(486, 80);
    ctx.lineTo(434, 138);
    ctx.lineTo(22, 138);
  } else if (arrow === 'left') {
    ctx.moveTo(78, 22);
    ctx.lineTo(490, 22);
    ctx.lineTo(490, 138);
    ctx.lineTo(78, 138);
    ctx.lineTo(26, 80);
  } else {
    ctx.roundRect(22, 22, 468, 116, 8);
  }
  ctx.closePath();
  ctx.stroke();

  // Subtle inner pinstripe
  ctx.strokeStyle = 'rgba(254, 240, 138, 0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  // Crisp, embossed festive typography with drop shadow
  ctx.save();
  const textX = arrow === 'right' ? 240 : arrow === 'left' ? 272 : 256;
  ctx.font = '800 38px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Deep shadow for outdoor wood plaque legibility
  ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = '#fffdf0';
  ctx.fillText(label, textX, 82);

  // Delicate gold inline stroke
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 1.2;
  ctx.shadowColor = 'transparent';
  ctx.strokeText(label, textX, 82);
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

export function createSnowflakeSpriteTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.45, 'rgba(232, 244, 255, 0.72)');
  grad.addColorStop(1, 'rgba(232, 244, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function createMistSpriteTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(182, 214, 232, 0.42)');
  grad.addColorStop(0.45, 'rgba(130, 174, 200, 0.20)');
  grad.addColorStop(1, 'rgba(130, 174, 200, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function createAlpineStoneTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Warm stone mortar base
  ctx.fillStyle = '#3d454f';
  ctx.fillRect(0, 0, size, size);

  const stonePalette = ['#5e6773', '#6b727d', '#545b66', '#756e65', '#646c76'];
  const rows = 8;
  const rowH = size / rows;
  let idx = 0;

  for (let r = 0; r < rows; r++) {
    const cols = 5 + (r % 2);
    const colW = size / cols;
    const xOff = (r % 2) * (colW * 0.48);

    for (let c = -1; c <= cols; c++) {
      idx++;
      const jitterW = ((idx * 17) % 14) - 7;
      const sx = c * colW + xOff + 4;
      const sy = r * rowH + 4;
      const sw = colW - 8 + jitterW * 0.25;
      const sh = rowH - 8;

      ctx.fillStyle = stonePalette[(r * 7 + c * 3 + 20) % stonePalette.length];
      ctx.beginPath();
      ctx.roundRect(sx, sy, Math.max(20, sw), sh, 12);
      ctx.fill();

      // Subtle top stone highlight
      ctx.strokeStyle = 'rgba(220, 232, 244, 0.16)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx + 8, sy + 4);
      ctx.lineTo(sx + Math.max(20, sw) - 8, sy + 4);
      ctx.stroke();
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 1.5);
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

export function createRoofShingleTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#8b141b';
  ctx.fillRect(0, 0, size, size);

  const rows = 10;
  const rowH = size / rows;
  const shinglePalette = ['#a61820', '#96141c', '#b41d26', '#8d131a'];

  for (let r = 0; r < rows; r++) {
    const cols = 8;
    const colW = size / cols;
    const xShift = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + xShift;
      const y = r * rowH;
      ctx.fillStyle = shinglePalette[(r * 5 + c * 3 + 16) % shinglePalette.length];
      ctx.beginPath();
      ctx.roundRect(x + 2, y + 1, colW - 4, rowH + 6, [4, 4, 14, 14]);
      ctx.fill();

      ctx.strokeStyle = 'rgba(35, 4, 8, 0.42)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2.5, 2.5);
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

function shadeHex(hex: string, amount: number): string {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  const r = Math.max(0, Math.min(255, ((num >> 16) & 0xff) + amount));
  const g = Math.max(0, Math.min(255, ((num >> 8) & 0xff) + amount));
  const b = Math.max(0, Math.min(255, (num & 0xff) + amount));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}
