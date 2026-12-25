import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export interface ProceduralTextures {
  lightTile: THREE.CanvasTexture;
  darkTile: THREE.CanvasTexture;
  woodFrame: THREE.CanvasTexture;
  stoneCourtyard: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  sparkleSprite: THREE.CanvasTexture;
  coordLabelMap: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextures {
  // 1. Light Cream Marble Tile (512x512)
  const [lCanvas, lCtx] = makeCanvas(512, 512);
  const lGrad = lCtx.createLinearGradient(0, 0, 512, 512);
  lGrad.addColorStop(0, '#f7f1e3');
  lGrad.addColorStop(0.5, '#efe4ce');
  lGrad.addColorStop(1, '#f4ecdb');
  lCtx.fillStyle = lGrad;
  lCtx.fillRect(0, 0, 512, 512);

  // Subtle marble veins
  lCtx.strokeStyle = 'rgba(180, 158, 126, 0.22)';
  lCtx.lineWidth = 2.2;
  for (let i = 0; i < 12; i++) {
    lCtx.beginPath();
    let x = (i * 47) % 512;
    let y = 0;
    lCtx.moveTo(x, y);
    for (let s = 1; s <= 8; s++) {
      x += Math.sin(i + s * 1.4) * 32;
      y = (s / 8) * 512;
      lCtx.lineTo(x, y);
    }
    lCtx.stroke();
  }
  // Soft inner bevel border
  lCtx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
  lCtx.lineWidth = 6;
  lCtx.strokeRect(4, 4, 504, 504);

  const lightTile = new THREE.CanvasTexture(lCanvas);
  lightTile.colorSpace = THREE.SRGBColorSpace;
  lightTile.anisotropy = maxAnisotropy;

  // 2. Dark Royal Lavender-Amethyst Marble Tile (512x512)
  const [dCanvas, dCtx] = makeCanvas(512, 512);
  const dGrad = dCtx.createLinearGradient(0, 0, 512, 512);
  dGrad.addColorStop(0, '#6b5399');
  dGrad.addColorStop(0.5, '#554080');
  dGrad.addColorStop(1, '#614b8c');
  dCtx.fillStyle = dGrad;
  dCtx.fillRect(0, 0, 512, 512);

  dCtx.strokeStyle = 'rgba(222, 204, 255, 0.22)';
  dCtx.lineWidth = 2;
  for (let i = 0; i < 14; i++) {
    dCtx.beginPath();
    let x = (i * 53) % 512;
    let y = 0;
    dCtx.moveTo(x, y);
    for (let s = 1; s <= 8; s++) {
      x += Math.cos(i * 1.2 + s) * 28;
      y = (s / 8) * 512;
      dCtx.lineTo(x, y);
    }
    dCtx.stroke();
  }
  dCtx.strokeStyle = 'rgba(235, 206, 130, 0.24)';
  dCtx.lineWidth = 5;
  dCtx.strokeRect(4, 4, 504, 504);

  const darkTile = new THREE.CanvasTexture(dCanvas);
  darkTile.colorSpace = THREE.SRGBColorSpace;
  darkTile.anisotropy = maxAnisotropy;

  // 3. Royal Lavender-Amethyst Carved Frame Texture (512x512)
  const [wCanvas, wCtx] = makeCanvas(512, 512);
  wCtx.fillStyle = '#5c438a';
  wCtx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 3) {
    const shade = Math.sin(y * 0.08) * 12 + (Math.random() - 0.5) * 8;
    wCtx.fillStyle = `rgb(${94 + shade}, ${69 + shade * 0.75}, ${142 + shade})`;
    wCtx.fillRect(0, y, 512, 3);
  }
  const woodFrame = new THREE.CanvasTexture(wCanvas);
  woodFrame.colorSpace = THREE.SRGBColorSpace;
  woodFrame.wrapS = THREE.RepeatWrapping;
  woodFrame.wrapT = THREE.RepeatWrapping;
  woodFrame.repeat.set(2, 2);
  woodFrame.anisotropy = maxAnisotropy;

  // 4. Courtyard Cobblestone Texture (512x512) with subtle lavender slate tone
  const [sCanvas, sCtx] = makeCanvas(512, 512);
  sCtx.fillStyle = '#6c6285';
  sCtx.fillRect(0, 0, 512, 512);
  const cols = 8;
  const rows = 8;
  const cw = 512 / cols;
  const ch = 512 / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const offset = (r % 2) * (cw * 0.5);
      const bx = ((c * cw + offset) % 512);
      const by = r * ch;
      const v = 104 + ((r * 7 + c * 13) % 22);
      sCtx.fillStyle = `rgb(${v + 8}, ${v}, ${v + 24})`;
      sCtx.beginPath();
      sCtx.roundRect(bx + 3, by + 3, cw - 6, ch - 6, 8);
      sCtx.fill();
      if (bx + cw > 512) {
        sCtx.beginPath();
        sCtx.roundRect(bx - 512 + 3, by + 3, cw - 6, ch - 6, 8);
        sCtx.fill();
      }
    }
  }
  const stoneCourtyard = new THREE.CanvasTexture(sCanvas);
  stoneCourtyard.colorSpace = THREE.SRGBColorSpace;
  stoneCourtyard.wrapS = THREE.RepeatWrapping;
  stoneCourtyard.wrapT = THREE.RepeatWrapping;
  stoneCourtyard.repeat.set(6, 6);
  stoneCourtyard.anisotropy = maxAnisotropy;

  // 5. Soft Radial Contact Shadow (128x128)
  const [cCanvas, cCtx] = makeCanvas(128, 128);
  const cGrad = cCtx.createRadialGradient(64, 64, 6, 64, 64, 62);
  cGrad.addColorStop(0, 'rgba(10, 12, 20, 0.58)');
  cGrad.addColorStop(0.55, 'rgba(10, 12, 20, 0.24)');
  cGrad.addColorStop(1, 'rgba(10, 12, 20, 0)');
  cCtx.fillStyle = cGrad;
  cCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(cCanvas);

  // 6. Sparkle / Star Sprite (128x128)
  const [spCanvas, spCtx] = makeCanvas(128, 128);
  const spGrad = spCtx.createRadialGradient(64, 64, 2, 64, 64, 60);
  spGrad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  spGrad.addColorStop(0.35, 'rgba(255, 240, 175, 0.85)');
  spGrad.addColorStop(1, 'rgba(255, 220, 100, 0)');
  spCtx.fillStyle = spGrad;
  spCtx.fillRect(0, 0, 128, 128);
  const sparkleSprite = new THREE.CanvasTexture(spCanvas);
  sparkleSprite.colorSpace = THREE.SRGBColorSpace;

  // 7. Board Coordinate Strip Texture (1024x1024 transparent overlay around board)
  const [coordCanvas, coordCtx] = makeCanvas(1024, 1024);
  coordCtx.clearRect(0, 0, 1024, 1024);
  coordCtx.fillStyle = '#f3d57a';
  coordCtx.font = 'bold 28px Fredoka, sans-serif';
  coordCtx.textAlign = 'center';
  coordCtx.textBaseline = 'middle';

  const files = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  const ranks = ['8', '7', '6', '5', '4', '3', '2', '1'];
  // Inner playable area spans [92..932] -> 840px, cell = 105px
  const margin = 92;
  const cell = 840 / 8;
  for (let i = 0; i < 8; i++) {
    const cx = margin + cell * (i + 0.5);
    const cy = margin + cell * (i + 0.5);
    coordCtx.fillText(files[i], cx, 1024 - 46);
    coordCtx.fillText(files[i], cx, 46);
    coordCtx.fillText(ranks[i], 46, cy);
    coordCtx.fillText(ranks[i], 1024 - 46, cy);
  }
  const coordLabelMap = new THREE.CanvasTexture(coordCanvas);
  coordLabelMap.colorSpace = THREE.SRGBColorSpace;
  coordLabelMap.anisotropy = maxAnisotropy;

  return {
    lightTile,
    darkTile,
    woodFrame,
    stoneCourtyard,
    contactShadow,
    sparkleSprite,
    coordLabelMap,
    dispose: () => {
      lightTile.dispose();
      darkTile.dispose();
      woodFrame.dispose();
      stoneCourtyard.dispose();
      contactShadow.dispose();
      sparkleSprite.dispose();
      coordLabelMap.dispose();
    },
  };
}
