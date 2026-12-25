import * as THREE from 'three';
import type { ProceduralTextures } from './textures';

export const TILE_SIZE = 1.0;

export function squareToWorld(square: string, target = new THREE.Vector3()): THREE.Vector3 {
  const file = square.charCodeAt(0) - 97; // 'a' = 0 .. 'h' = 7
  const rank = parseInt(square[1], 10) - 1; // '1' = 0 .. '8' = 7
  const x = (file - 3.5) * TILE_SIZE;
  const z = (3.5 - rank) * TILE_SIZE; // rank 1 -> +3.5 (white side), rank 8 -> -3.5 (black side)
  return target.set(x, 0, z);
}

export function indexToSquare(fileIdx: number, rankIdx: number): string {
  return String.fromCharCode(97 + fileIdx) + String(rankIdx + 1);
}

export interface ArenaObjects {
  tileMeshes: THREE.Mesh[];
  tileHitMap: Map<THREE.Mesh, string>;
  banners: THREE.Mesh[];
  floatingMotes: THREE.Points;
  skyDome: THREE.Mesh;
  dispose: () => void;
}

export function createChessArena(
  scene: THREE.Scene,
  textures: ProceduralTextures,
  isSoftwareGl: boolean,
): ArenaObjects {
  const disposables: { dispose: () => void }[] = [];
  const arenaGroup = new THREE.Group();
  scene.add(arenaGroup);

  // 1. Sky Dome with warm golden-hour gradient + matched horizon fog
  const skyGeo = new THREE.SphereGeometry(90, 32, 20);
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 16;
  skyCanvas.height = 256;
  const sCtx = skyCanvas.getContext('2d')!;
  const grad = sCtx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#1e3a6e');
  grad.addColorStop(0.38, '#4e79b8');
  grad.addColorStop(0.62, '#a3c4e0');
  grad.addColorStop(0.78, '#f5d4a0');
  grad.addColorStop(1.0, '#d8c5a8');
  sCtx.fillStyle = grad;
  sCtx.fillRect(0, 0, 16, 256);
  const skyTex = new THREE.CanvasTexture(skyCanvas);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  const skyMat = new THREE.MeshBasicMaterial({
    map: skyTex,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  arenaGroup.add(skyDome);
  disposables.push(skyGeo, skyTex, skyMat);

  scene.fog = new THREE.FogExp2(0xd9c8b4, 0.014);

  // 2. 64 Individual Beveled Marble Chessboard Tiles (top surface at y = 0)
  const tileGeo = new THREE.BoxGeometry(0.985, 0.16, 0.985);
  const lightMat = new THREE.MeshStandardMaterial({
    map: textures.lightTile,
    roughness: 0.28,
    metalness: 0.05,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    map: textures.darkTile,
    roughness: 0.3,
    metalness: 0.08,
  });
  disposables.push(tileGeo, lightMat, darkMat);

  const tileMeshes: THREE.Mesh[] = [];
  const tileHitMap = new Map<THREE.Mesh, string>();

  for (let rank = 0; rank < 8; rank++) {
    for (let file = 0; file < 8; file++) {
      const sq = indexToSquare(file, rank);
      const isLight = (file + rank) % 2 === 1;
      const tile = new THREE.Mesh(tileGeo, isLight ? lightMat : darkMat);
      const pos = squareToWorld(sq);
      tile.position.set(pos.x, -0.08, pos.z);
      tile.receiveShadow = true;
      tile.castShadow = false;
      tile.userData.square = sq;
      tile.layers.enable(1); // Raycast layer 1 for fast picking
      arenaGroup.add(tile);
      tileMeshes.push(tile);
      tileHitMap.set(tile, sq);
    }
  }

  // 3. Mahogany Board Frame + Brass Trim + Coordinate Inlay
  const frameGeo = new THREE.BoxGeometry(9.6, 0.34, 9.6);
  const frameMat = new THREE.MeshStandardMaterial({
    map: textures.woodFrame,
    roughness: 0.42,
    metalness: 0.08,
  });
  const frameMesh = new THREE.Mesh(frameGeo, frameMat);
  frameMesh.position.y = -0.21;
  frameMesh.receiveShadow = true;
  frameMesh.castShadow = true;
  arenaGroup.add(frameMesh);
  disposables.push(frameGeo, frameMat);

  const goldTrimMat = new THREE.MeshPhysicalMaterial({
    color: 0xe3b848,
    roughness: 0.22,
    metalness: 0.9,
    clearcoat: 0.6,
  });
  const innerRimGeo = new THREE.BoxGeometry(8.16, 0.04, 8.16);
  const innerRim = new THREE.Mesh(innerRimGeo, goldTrimMat);
  innerRim.position.y = -0.025;
  innerRim.receiveShadow = true;
  arenaGroup.add(innerRim);
  disposables.push(innerRimGeo, goldTrimMat);

  // Coordinate labels plane sitting cleanly on top of the wooden border
  const coordGeo = new THREE.PlaneGeometry(9.5, 9.5);
  const coordMat = new THREE.MeshBasicMaterial({
    map: textures.coordLabelMap,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const coordPlane = new THREE.Mesh(coordGeo, coordMat);
  coordPlane.rotation.x = -Math.PI / 2;
  coordPlane.position.y = -0.036;
  arenaGroup.add(coordPlane);
  disposables.push(coordGeo, coordMat);

  // 4. Carved Stone Pedestal & Courtyard Floor
  const pedestalGeo = new THREE.CylinderGeometry(7.2, 8.2, 0.5, 8);
  const stoneMat = new THREE.MeshStandardMaterial({
    map: textures.stoneCourtyard,
    roughness: 0.85,
    metalness: 0.04,
  });
  const pedestal = new THREE.Mesh(pedestalGeo, stoneMat);
  pedestal.position.y = -0.64;
  pedestal.rotation.y = Math.PI / 8;
  pedestal.receiveShadow = true;
  arenaGroup.add(pedestal);
  disposables.push(pedestalGeo, stoneMat);

  // Extended lush meadow ground plane to horizon
  const meadowGeo = new THREE.CircleGeometry(85, 48);
  const meadowMat = new THREE.MeshStandardMaterial({
    color: 0x4f7d47,
    roughness: 0.92,
    metalness: 0.0,
  });
  const meadow = new THREE.Mesh(meadowGeo, meadowMat);
  meadow.rotation.x = -Math.PI / 2;
  meadow.position.y = -0.92;
  meadow.receiveShadow = true;
  arenaGroup.add(meadow);
  disposables.push(meadowGeo, meadowMat);

  // 5. Four Corner Miniature Castle Watchtowers & Fluttering Banners
  const turretMat = new THREE.MeshStandardMaterial({
    color: 0xc2c8d4,
    roughness: 0.78,
    metalness: 0.05,
  });
  const roofBlueMat = new THREE.MeshStandardMaterial({
    color: 0x2652a3,
    roughness: 0.65,
    metalness: 0.06,
  });
  const roofRedMat = new THREE.MeshStandardMaterial({
    color: 0xa12339,
    roughness: 0.65,
    metalness: 0.06,
  });
  const bannerGeo = new THREE.PlaneGeometry(0.42, 0.95, 4, 8);
  const turretBodyGeo = new THREE.CylinderGeometry(0.62, 0.72, 2.2, 12);
  const turretRoofGeo = new THREE.ConeGeometry(0.78, 1.15, 12);
  const poleGeo = new THREE.CylinderGeometry(0.03, 0.03, 1.3, 8);
  disposables.push(
    turretMat,
    roofBlueMat,
    roofRedMat,
    bannerGeo,
    turretBodyGeo,
    turretRoofGeo,
    poleGeo,
  );

  const banners: THREE.Mesh[] = [];
  const corners: [number, number, boolean][] = [
    [-5.8, 5.8, true],
    [5.8, 5.8, true],
    [-5.8, -5.8, false],
    [5.8, -5.8, false],
  ];

  corners.forEach(([cx, cz, isBlue], idx) => {
    const tGroup = new THREE.Group();
    tGroup.position.set(cx, -0.88, cz);

    const body = new THREE.Mesh(turretBodyGeo, turretMat);
    body.position.y = 1.1;
    body.castShadow = !isSoftwareGl;
    body.receiveShadow = true;

    const roof = new THREE.Mesh(turretRoofGeo, isBlue ? roofBlueMat : roofRedMat);
    roof.position.y = 2.75;
    roof.castShadow = !isSoftwareGl;

    const pole = new THREE.Mesh(poleGeo, goldTrimMat);
    pole.position.y = 3.55;

    const banner = new THREE.Mesh(bannerGeo, isBlue ? roofBlueMat : roofRedMat);
    banner.position.set(0.22, 3.65, 0);
    banner.userData.phase = idx * 1.4;
    banners.push(banner);

    tGroup.add(body, roof, pole, banner);
    arenaGroup.add(tGroup);
  });

  // 6. Stylized Instanced Perimeter Trees & Hills (> 20 items -> InstancedMesh!)
  const treeCount = 44;
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.24, 1.2, 8);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4528, roughness: 0.9 });
  const foliageGeo = new THREE.ConeGeometry(0.95, 2.4, 9);
  const foliageMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });
  disposables.push(trunkGeo, trunkMat, foliageGeo, foliageMat);

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const foliageInst = new THREE.InstancedMesh(foliageGeo, foliageMat, treeCount);
  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();

  for (let i = 0; i < treeCount; i++) {
    const angle = (i / treeCount) * Math.PI * 2 + (i % 3) * 0.08;
    const dist = 14.5 + (i % 5) * 3.8 + Math.sin(i * 2.1) * 1.8;
    const tx = Math.cos(angle) * dist;
    const tz = Math.sin(angle) * dist;
    const sc = 0.85 + ((i * 37) % 10) * 0.04;

    dummy.position.set(tx, -0.35 * sc, tz);
    dummy.rotation.set(0, angle, 0);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(tx, 1.15 * sc - 0.5, tz);
    dummy.updateMatrix();
    foliageInst.setMatrixAt(i, dummy.matrix);

    cTmp.setHSL(0.32 + (i % 4) * 0.015, 0.45, 0.34 + (i % 3) * 0.05);
    foliageInst.setColorAt(i, cTmp);
  }
  trunkInst.instanceMatrix.needsUpdate = true;
  foliageInst.instanceMatrix.needsUpdate = true;
  if (foliageInst.instanceColor) foliageInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  foliageInst.computeBoundingSphere();
  arenaGroup.add(trunkInst, foliageInst);

  // 7. Ambient Floating Magic Dust Motes
  const moteCount = 90;
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (Math.random() - 0.5) * 18;
    motePos[i * 3 + 1] = 0.5 + Math.random() * 5.5;
    motePos[i * 3 + 2] = (Math.random() - 0.5) * 18;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({
    map: textures.sparkleSprite,
    size: 0.16,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    color: 0xffe8a3,
  });
  const floatingMotes = new THREE.Points(moteGeo, moteMat);
  arenaGroup.add(floatingMotes);
  disposables.push(moteGeo, moteMat);

  // 8. Balanced Studio 3-Point + Hemisphere Lighting Rig
  const hemiLight = new THREE.HemisphereLight(0xa8d0ff, 0x7c5a3c, 0.72);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff1d6, 1.85);
  keyLight.position.set(7.5, 13, 8.5);
  keyLight.castShadow = !isSoftwareGl;
  keyLight.shadow.mapSize.width = 2048;
  keyLight.shadow.mapSize.height = 2048;
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 32;
  const d = 6.8;
  keyLight.shadow.camera.left = -d;
  keyLight.shadow.camera.right = d;
  keyLight.shadow.camera.top = d;
  keyLight.shadow.camera.bottom = -d;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.02;
  keyLight.shadow.radius = 3;
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0x9bc4ff, 0.55);
  fillLight.position.set(-9, 6, -6);
  scene.add(fillLight);

  const rimLight = new THREE.DirectionalLight(0xffdfb0, 0.48);
  rimLight.position.set(0, 7, -10);
  scene.add(rimLight);

  return {
    tileMeshes,
    tileHitMap,
    banners,
    floatingMotes,
    skyDome,
    dispose: () => {
      disposables.forEach((item) => item.dispose());
    },
  };
}
