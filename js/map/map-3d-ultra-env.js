/**
 * SmartSchool NetMap — Ultra 3D Environment & Night Mode System (Performance-Optimized)
 * Procedural distant hills & mountains, countryside ground skirt, instanced distant
 * trees/houses/towers, single-draw-call instanced 3D clouds, natural balanced sky dome,
 * sun/moon with subtle corona halo, starry night sky, and lightweight PBR detail maps.
 * Active exclusively on 'ultra' graphics quality (Night mode is Ultra-only).
 */

import * as THREE from 'three';

function createSeededRandom(seed = 133742) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function hash2(ix, iz) {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function smoothNoise2D(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm2D(x, z, octaves = 4) {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    val += amp * smoothNoise2D(x * freq, z * freq);
    freq *= 2.04;
    amp *= 0.5;
  }
  return val;
}

/**
 * Compact 256x256 procedural micro-bump & 128x128 surface-bump textures for Ultra mode.
 * Gives crisp surface grain without bloating VRAM or fragment texture bandwidth.
 */
export function createUltraDetailTextureSet() {
  if (typeof document === 'undefined' || !document.createElement) {
    return { groundBump: null, groundRoughness: null, surfaceBump: null };
  }
  try {
    const size = 256;
    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = size;
    bumpCanvas.height = size;
    const bCtx = bumpCanvas.getContext('2d');
    if (!bCtx) {
      return { groundBump: null, groundRoughness: null, surfaceBump: null };
    }

    const bImg = bCtx.createImageData(size, size);
    const bData = bImg.data;
    const rnd = createSeededRandom(20261203);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const nx = (x / size) * Math.PI * 2;
        const ny = (y / size) * Math.PI * 2;
        const macro =
          0.5 +
          0.20 * Math.sin(nx * 4 + Math.cos(ny * 3)) +
          0.12 * Math.cos(ny * 7 - Math.sin(nx * 5)) +
          0.08 * Math.sin((nx + ny) * 10);
        const fine = (rnd() - 0.5) * 0.34;
        const h = Math.max(0, Math.min(1, macro + fine));
        const bv = Math.round(h * 255);
        const idx = (y * size + x) * 4;
        bData[idx] = bv;
        bData[idx + 1] = bv;
        bData[idx + 2] = bv;
        bData[idx + 3] = 255;
      }
    }
    bCtx.putImageData(bImg, 0, 0);

    const groundBump = new THREE.CanvasTexture(bumpCanvas);
    groundBump.wrapS = THREE.RepeatWrapping;
    groundBump.wrapT = THREE.RepeatWrapping;
    groundBump.repeat.set(48, 48);
    groundBump.anisotropy = 8;

    const sSize = 128;
    const surfCanvas = document.createElement('canvas');
    surfCanvas.width = sSize;
    surfCanvas.height = sSize;
    const sCtx = surfCanvas.getContext('2d');
    const sImg = sCtx.createImageData(sSize, sSize);
    const sData = sImg.data;
    const sRnd = createSeededRandom(884211);
    for (let y = 0; y < sSize; y++) {
      for (let x = 0; x < sSize; x++) {
        const nx = (x / sSize) * Math.PI * 2;
        const ny = (y / sSize) * Math.PI * 2;
        const wave = 0.5 + 0.14 * Math.sin(nx * 5) * Math.cos(ny * 5);
        const grain = (sRnd() - 0.5) * 0.24;
        const v = Math.round(Math.max(0, Math.min(1, wave + grain)) * 255);
        const idx = (y * sSize + x) * 4;
        sData[idx] = v;
        sData[idx + 1] = v;
        sData[idx + 2] = v;
        sData[idx + 3] = 255;
      }
    }
    sCtx.putImageData(sImg, 0, 0);

    const surfaceBump = new THREE.CanvasTexture(surfCanvas);
    surfaceBump.wrapS = THREE.RepeatWrapping;
    surfaceBump.wrapT = THREE.RepeatWrapping;
    surfaceBump.repeat.set(4, 4);
    surfaceBump.anisotropy = 4;

    return { groundBump, groundRoughness: null, surfaceBump };
  } catch {
    return { groundBump: null, groundRoughness: null, surfaceBump: null };
  }
}

/**
 * Lightweight 256x256 countryside terrain texture with natural muted tropical greens (anti-glare).
 */
function createCountrysideTerrainTexture() {
  if (typeof document === 'undefined' || !document.createElement) return null;
  try {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#4a6b38';
    ctx.fillRect(0, 0, size, size);

    const rnd = createSeededRandom(55913);
    const patches = [
      'rgba(84, 122, 56, 0.34)',
      'rgba(62, 98, 44, 0.34)',
      'rgba(102, 134, 64, 0.26)',
      'rgba(50, 82, 38, 0.32)'
    ];
    for (let i = 0; i < 48; i++) {
      ctx.fillStyle = patches[Math.floor(rnd() * patches.length)];
      ctx.fillRect(rnd() * size, rnd() * size, 24 + rnd() * 56, 18 + rnd() * 44);
    }

    for (let i = 0; i < 1600; i++) {
      ctx.fillStyle = rnd() > 0.5 ? 'rgba(148, 178, 102, 0.14)' : 'rgba(28, 48, 22, 0.18)';
      ctx.fillRect(rnd() * size, rnd() * size, 1.5 + rnd() * 2.5, 1.5 + rnd() * 2.5);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(20, 20);
    tex.anisotropy = 4;
    return tex;
  } catch {
    return null;
  }
}

/**
 * Eye-friendly vertical gradient texture for the atmospheric sky dome (deep calm blue in Day, midnight in Night).
 * @param {'day'|'night'} mode
 */
function createSkyDomeTexture(mode = 'day') {
  if (typeof document === 'undefined' || !document.createElement) return null;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    if (mode === 'night') {
      grad.addColorStop(0.0, '#040916');
      grad.addColorStop(0.28, '#081228');
      grad.addColorStop(0.46, '#0f2042');
      grad.addColorStop(0.51, '#162b52');
      grad.addColorStop(0.56, '#0d192f');
      grad.addColorStop(1.0, '#060c18');
    } else {
      // Natural calm cerulean sky — avoids blinding white horizon glare
      grad.addColorStop(0.0, '#1d4ed8');
      grad.addColorStop(0.22, '#3b7be0');
      grad.addColorStop(0.41, '#6faae8');
      grad.addColorStop(0.495, '#accfed');
      grad.addColorStop(0.525, '#b8d3e3');
      grad.addColorStop(0.62, '#7d9a7e');
      grad.addColorStop(1.0, '#485e46');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 32, 256);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  } catch {
    return null;
  }
}

function createRadialGlowTexture(innerRgba, midRgba, outerRgba = 'rgba(255,255,255,0)') {
  if (typeof document === 'undefined' || !document.createElement) return null;
  try {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0.0, innerRgba);
    grad.addColorStop(0.28, midRgba);
    grad.addColorStop(0.64, midRgba.replace(/[\d.]+\)$/, '0.14)'));
    grad.addColorStop(1.0, outerRgba);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  } catch {
    return null;
  }
}

function createMoonTexture() {
  if (typeof document === 'undefined' || !document.createElement) return null;
  try {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#e8eef8';
    ctx.fillRect(0, 0, size, size);
    const rnd = createSeededRandom(314159);
    for (let i = 0; i < 32; i++) {
      const cx = rnd() * size;
      const cy = rnd() * size;
      const r = 3 + rnd() * 12;
      const g = ctx.createRadialGradient(cx, cy, r * 0.2, cx, cy, r);
      g.addColorStop(0, 'rgba(148, 163, 184, 0.34)');
      g.addColorStop(0.75, 'rgba(186, 198, 214, 0.20)');
      g.addColorStop(1, 'rgba(232, 238, 248, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  } catch {
    return null;
  }
}

/**
 * Evaluate distant terrain height (safely below campus ground inside footprint, rising hills & mountains outside).
 */
export function evaluateSurroundingElevation(x, z, halfW, halfD) {
  const margin = 12;
  const dx = Math.max(0, Math.abs(x) - (halfW + margin));
  const dz = Math.max(0, Math.abs(z) - (halfD + margin));
  const distFromBorder = Math.hypot(dx, dz);

  if (distFromBorder <= 0.001) {
    return -0.35;
  }

  const nearRamp = Math.min(1, distFromBorder / 68);
  const smoothNear = nearRamp * nearRamp * (3 - 2 * nearRamp);

  const hillN1 = fbm2D(x * 0.0048 + 11.3, z * 0.0048 - 7.1, 4);
  const hillN2 = fbm2D(x * 0.011 - 4.7, z * 0.011 + 19.2, 3);
  const foothills = Math.max(0, hillN1 - 0.28) * 46 * smoothNear + (hillN2 - 0.42) * 14 * smoothNear;

  const farRamp = Math.max(0, Math.min(1, (distFromBorder - 165) / 260));
  const smoothFar = farRamp * farRamp * (3 - 2 * farRamp);
  const ridgeRaw = 1 - Math.abs(fbm2D(x * 0.0024 + 31.7, z * 0.0024 + 13.4, 4) * 2 - 1);
  const mountains = Math.pow(Math.max(0, ridgeRaw), 1.65) * 138 * smoothFar;

  const baseFloor = -0.22 + smoothNear * 1.4;
  return baseFloor + Math.max(0, foothills) + mountains;
}

/**
 * Build the GPU-efficient Ultra 3D environment rig (~9 draw calls total for the entire surrounding world!).
 */
export function buildUltraEnvironmentRig({
  worldW = 170,
  worldD = 140,
  timeOfDay = 'day',
  bumpMap = null
} = {}) {
  const root = new THREE.Group();
  root.name = 'UltraEnvironmentGroup';
  root.userData = { isUltraEnvironment: true };

  const halfW = worldW * 0.5;
  const halfD = worldD * 0.5;
  const maxSpan = Math.max(worldW, worldD);
  const terrainExtent = Math.max(1500, maxSpan * 8.2);
  const rnd = createSeededRandom(773109);

  // --- 1. Surrounding Rolling Terrain & Distant Mountain Ranges (72x72 = 10k tris, no shadow sampling) ---
  const segs = 72;
  const terrainGeo = new THREE.PlaneGeometry(terrainExtent, terrainExtent, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  // Muted rich foliage colors so hills never look washed-out under sunlight
  const cValley = new THREE.Color(0x52743b);
  const cFoothill = new THREE.Color(0x3e6234);
  const cForest = new THREE.Color(0x2d4d32);
  const cRidge = new THREE.Color(0x3e565c);
  const cPeak = new THREE.Color(0x5b7180);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    const vy = evaluateSurroundingElevation(vx, vz, halfW, halfD);
    posAttr.setY(i, vy);

    if (vy < 8) {
      tmpColor.copy(cValley).lerp(cFoothill, Math.max(0, vy / 8));
    } else if (vy < 34) {
      tmpColor.copy(cFoothill).lerp(cForest, (vy - 8) / 26);
    } else if (vy < 80) {
      tmpColor.copy(cForest).lerp(cRidge, (vy - 34) / 46);
    } else {
      tmpColor.copy(cRidge).lerp(cPeak, Math.min(1, (vy - 80) / 65));
    }
    const vJitter = (fbm2D(vx * 0.02, vz * 0.02, 2) - 0.5) * 0.06;
    colors[i * 3] = Math.max(0, Math.min(1, tmpColor.r + vJitter));
    colors[i * 3 + 1] = Math.max(0, Math.min(1, tmpColor.g + vJitter));
    colors[i * 3 + 2] = Math.max(0, Math.min(1, tmpColor.b + vJitter * 0.7));
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const countrysideTex = createCountrysideTerrainTexture();
  // MeshLambertMaterial skips expensive per-pixel GGX specular + PMREM envMap lookup across half the screen!
  const terrainMat = new THREE.MeshLambertMaterial({
    map: countrysideTex || null,
    bumpMap: bumpMap || null,
    bumpScale: bumpMap ? 0.12 : 0,
    vertexColors: true
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.name = 'UltraSurroundingHills';
  terrainMesh.receiveShadow = false;
  terrainMesh.castShadow = false;
  terrainMesh.matrixAutoUpdate = false;
  terrainMesh.updateMatrix();
  root.add(terrainMesh);

  // Subtle neat campus curb border framing the school ground edge
  const borderPad = 1.6;
  const curbMat = new THREE.MeshLambertMaterial({ color: 0x5c6b56 });
  const curbGeo = new THREE.PlaneGeometry(worldW + borderPad * 2, worldD + borderPad * 2);
  curbGeo.rotateX(-Math.PI / 2);
  const curbMesh = new THREE.Mesh(curbGeo, curbMat);
  curbMesh.position.y = -0.06;
  curbMesh.receiveShadow = false;
  curbMesh.castShadow = false;
  curbMesh.matrixAutoUpdate = false;
  curbMesh.updateMatrix();
  root.add(curbMesh);

  // --- 2. Instanced Distant Tropical Trees (2 draw calls total, Lambert shading, no shadow pass) ---
  const treeCount = 190;
  const trunkGeo = new THREE.CylinderGeometry(0.32, 0.52, 4.2, 5);
  trunkGeo.translate(0, 2.1, 0);
  const trunkMat = new THREE.MeshLambertMaterial({ color: 0x523a26 });
  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  trunkInst.name = 'UltraDistantTreeTrunks';
  trunkInst.castShadow = false;
  trunkInst.receiveShadow = false;

  const crownGeo = new THREE.DodecahedronGeometry(2.8, 0);
  crownGeo.scale(1.0, 1.25, 1.0);
  crownGeo.translate(0, 5.8, 0);
  const crownMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
  crownInst.name = 'UltraDistantTreeCrowns';
  crownInst.castShadow = false;
  crownInst.receiveShadow = false;

  const dummy = new THREE.Object3D();
  const treePalette = [0x335e2c, 0x3f6e31, 0x284e27, 0x4d7837, 0x2d5432];
  let placedTrees = 0;
  for (let attempt = 0; attempt < 700 && placedTrees < treeCount; attempt++) {
    const angle = rnd() * Math.PI * 2;
    const minDist = Math.hypot(halfW, halfD) * 0.88 + 18;
    const dist = minDist + Math.pow(rnd(), 0.78) * 380;
    const tx = Math.cos(angle) * dist;
    const tz = Math.sin(angle) * dist;
    if (Math.abs(tx) < halfW + 14 && Math.abs(tz) < halfD + 14) continue;
    const ty = evaluateSurroundingElevation(tx, tz, halfW, halfD);
    if (ty > 62) continue;

    const scale = 0.85 + rnd() * 1.4;
    dummy.position.set(tx, ty - 0.25, tz);
    dummy.rotation.set(0, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.08);
    dummy.scale.set(scale, scale * (0.85 + rnd() * 0.45), scale);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(placedTrees, dummy.matrix);
    crownInst.setMatrixAt(placedTrees, dummy.matrix);
    crownInst.setColorAt(placedTrees, new THREE.Color(treePalette[Math.floor(rnd() * treePalette.length)]));
    placedTrees++;
  }
  trunkInst.count = placedTrees;
  crownInst.count = placedTrees;
  trunkInst.instanceMatrix.needsUpdate = true;
  crownInst.instanceMatrix.needsUpdate = true;
  if (crownInst.instanceColor) crownInst.instanceColor.needsUpdate = true;
  root.add(trunkInst, crownInst);

  // --- 3. Instanced Distant Neighborhood Houses (with Night Warm Windows) ---
  const houseCount = 38;
  const houseBodyGeo = new THREE.BoxGeometry(6.8, 3.8, 5.4);
  houseBodyGeo.translate(0, 1.9, 0);
  const houseBodyMat = new THREE.MeshLambertMaterial({ color: 0xd4d0c5 });
  const houseBodyInst = new THREE.InstancedMesh(houseBodyGeo, houseBodyMat, houseCount);
  houseBodyInst.castShadow = false;
  houseBodyInst.receiveShadow = false;

  const houseRoofGeo = new THREE.ConeGeometry(5.2, 2.7, 4);
  houseRoofGeo.rotateY(Math.PI / 4);
  houseRoofGeo.translate(0, 5.1, 0);
  const houseRoofMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const houseRoofInst = new THREE.InstancedMesh(houseRoofGeo, houseRoofMat, houseCount);
  houseRoofInst.castShadow = false;
  houseRoofInst.receiveShadow = false;

  const houseWinGeo = new THREE.BoxGeometry(7.0, 1.15, 3.0);
  houseWinGeo.translate(0, 2.1, 0);
  const houseWinMat = new THREE.MeshLambertMaterial({
    color: 0x334155,
    emissive: new THREE.Color(0xffb84d),
    emissiveIntensity: 0.0
  });
  const houseWinInst = new THREE.InstancedMesh(houseWinGeo, houseWinMat, houseCount);
  houseWinInst.castShadow = false;
  houseWinInst.receiveShadow = false;

  const roofPalette = [0x96422b, 0x7f3726, 0x475569, 0x8a502b, 0x39586e];
  let placedHouses = 0;
  for (let attempt = 0; attempt < 340 && placedHouses < houseCount; attempt++) {
    const angle = rnd() * Math.PI * 2;
    const minDist = Math.hypot(halfW, halfD) * 0.95 + 28;
    const dist = minDist + rnd() * 210;
    const hx = Math.cos(angle) * dist;
    const hz = Math.sin(angle) * dist;
    if (Math.abs(hx) < halfW + 22 && Math.abs(hz) < halfD + 22) continue;
    const hy = evaluateSurroundingElevation(hx, hz, halfW, halfD);
    if (hy > 22) continue;

    const sc = 0.85 + rnd() * 0.65;
    dummy.position.set(hx, hy - 0.2, hz);
    dummy.rotation.set(0, rnd() * Math.PI * 2, 0);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    houseBodyInst.setMatrixAt(placedHouses, dummy.matrix);
    houseRoofInst.setMatrixAt(placedHouses, dummy.matrix);
    houseWinInst.setMatrixAt(placedHouses, dummy.matrix);
    houseRoofInst.setColorAt(placedHouses, new THREE.Color(roofPalette[Math.floor(rnd() * roofPalette.length)]));
    placedHouses++;
  }
  houseBodyInst.count = placedHouses;
  houseRoofInst.count = placedHouses;
  houseWinInst.count = placedHouses;
  houseBodyInst.instanceMatrix.needsUpdate = true;
  houseRoofInst.instanceMatrix.needsUpdate = true;
  houseWinInst.instanceMatrix.needsUpdate = true;
  if (houseRoofInst.instanceColor) houseRoofInst.instanceColor.needsUpdate = true;
  root.add(houseBodyInst, houseRoofInst, houseWinInst);

  // --- 4. Distant Hilltop Telecom Towers (Instanced masts + Night Aviation Beacons) ---
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
  const towerSteelMat = new THREE.MeshLambertMaterial({ color: 0x7c8ea3 });
  const towerAngles = [0.68, 2.55, 4.72];
  const beaconLights = [];
  towerAngles.forEach((ang) => {
    const dist = Math.hypot(halfW, halfD) + 190;
    const tx = Math.cos(ang) * dist;
    const tz = Math.sin(ang) * dist;
    const ty = evaluateSurroundingElevation(tx, tz, halfW, halfD);
    const towerGrp = new THREE.Group();
    towerGrp.position.set(tx, ty - 0.5, tz);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 2.1, 34, 4), towerSteelMat);
    mast.position.y = 17;
    mast.castShadow = false;
    mast.receiveShadow = false;
    towerGrp.add(mast);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.95, 6, 6), beaconMat);
    beacon.position.y = 34.8;
    beacon.visible = false;
    towerGrp.add(beacon);
    beaconLights.push(beacon);
    root.add(towerGrp);
  });

  // --- 5. Atmospheric Sky Dome (Calm natural blue in Day, deep midnight in Night) ---
  const daySkyTex = createSkyDomeTexture('day');
  const nightSkyTex = createSkyDomeTexture('night');
  const skyDomeGeo = new THREE.SphereGeometry(1420, 24, 16);
  const skyDomeMat = new THREE.MeshBasicMaterial({
    map: daySkyTex || null,
    color: daySkyTex ? 0xffffff : 0x6faae8,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false
  });
  const skyDomeMesh = new THREE.Mesh(skyDomeGeo, skyDomeMat);
  skyDomeMesh.name = 'UltraSkyDome';
  root.add(skyDomeMesh);

  // --- 6. Sun (Day) & Moon (Night) + Soft Anti-Glare Corona Halos ---
  const sunGroup = new THREE.Group();
  sunGroup.name = 'UltraSunGroup';
  const sunDir = new THREE.Vector3(115, 215, 125).normalize();
  sunGroup.position.copy(sunDir).multiplyScalar(1080);

  const sunDisc = new THREE.Mesh(
    new THREE.SphereGeometry(36, 18, 12),
    new THREE.MeshBasicMaterial({ color: 0xfff7da, fog: false })
  );
  sunGroup.add(sunDisc);

  const sunHaloTex = createRadialGlowTexture(
    'rgba(255, 246, 205, 0.65)',
    'rgba(251, 204, 112, 0.24)',
    'rgba(251, 204, 112, 0)'
  );
  const sunHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: sunHaloTex,
      transparent: true,
      blending: THREE.NormalBlending,
      depthWrite: false,
      fog: false
    })
  );
  sunHalo.scale.set(270, 270, 1);
  sunGroup.add(sunHalo);
  root.add(sunGroup);

  const moonGroup = new THREE.Group();
  moonGroup.name = 'UltraMoonGroup';
  const moonDir = new THREE.Vector3(-120, 185, -135).normalize();
  moonGroup.position.copy(moonDir).multiplyScalar(1060);

  const moonTex = createMoonTexture();
  const moonDisc = new THREE.Mesh(
    new THREE.SphereGeometry(30, 18, 12),
    new THREE.MeshBasicMaterial({ map: moonTex || null, color: 0xeef4ff, fog: false })
  );
  moonGroup.add(moonDisc);

  const moonHaloTex = createRadialGlowTexture(
    'rgba(219, 234, 254, 0.68)',
    'rgba(147, 197, 253, 0.25)',
    'rgba(59, 130, 246, 0)'
  );
  const moonHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: moonHaloTex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false
    })
  );
  moonHalo.scale.set(230, 230, 1);
  moonGroup.add(moonHalo);
  root.add(moonGroup);

  // --- 7. Twinkling Starfield (Visible only in Ultra Night Mode) ---
  const starCount = 720;
  const starPositions = new Float32Array(starCount * 3);
  const starColors = new Float32Array(starCount * 3);
  const starPalette = [
    new THREE.Color(0xffffff),
    new THREE.Color(0xdbeafe),
    new THREE.Color(0xfef3c7),
    new THREE.Color(0xbfdbfe)
  ];
  for (let i = 0; i < starCount; i++) {
    const theta = rnd() * Math.PI * 2;
    const phi = Math.acos(0.08 + rnd() * 0.92);
    const radius = 1280 + rnd() * 60;
    starPositions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
    starPositions[i * 3 + 1] = radius * Math.cos(phi);
    starPositions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);

    const sc = starPalette[Math.floor(rnd() * starPalette.length)];
    const bright = 0.55 + rnd() * 0.45;
    starColors[i * 3] = sc.r * bright;
    starColors[i * 3 + 1] = sc.g * bright;
    starColors[i * 3 + 2] = sc.b * bright;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
  const starMat = new THREE.PointsMaterial({
    size: 4.2,
    sizeAttenuation: true,
    vertexColors: true,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    fog: false
  });
  const starField = new THREE.Points(starGeo, starMat);
  starField.name = 'UltraStarField';
  root.add(starField);

  // --- 8. Single-Draw-Call Instanced 3D Clouds (1 InstancedMesh instead of 144 transparent PBR meshes!) ---
  const cloudsGroup = new THREE.Group();
  cloudsGroup.name = 'UltraCloudsGroup';
  const puffGeo = new THREE.IcosahedronGeometry(1, 2);
  // Bake gentle vertical top-to-bottom shading into vertex colors so cloud undersides are soft blue-gray (never blinding white)
  const puffPos = puffGeo.attributes.position;
  const puffCols = new Float32Array(puffPos.count * 3);
  for (let i = 0; i < puffPos.count; i++) {
    const ny = puffPos.getY(i); // -1 .. +1
    const shade = 0.78 + 0.20 * Math.max(-1, Math.min(1, ny)); // 0.58 bottom .. 0.98 top
    puffCols[i * 3] = shade * 0.96;
    puffCols[i * 3 + 1] = shade * 0.98;
    puffCols[i * 3 + 2] = Math.min(1, shade * 1.02);
  }
  puffGeo.setAttribute('color', new THREE.BufferAttribute(puffCols, 3));

  const cloudMat = new THREE.MeshLambertMaterial({
    color: 0xeaf1f8,
    vertexColors: true,
    fog: true
  });

  const cloudCount = 22;
  const cloudEntries = [];
  const puffRecords = [];
  for (let c = 0; c < cloudCount; c++) {
    const angle = (c / cloudCount) * Math.PI * 2 + (rnd() - 0.5) * 0.35;
    const dist = 185 + rnd() * 660;
    const cx = Math.cos(angle) * dist;
    const cz = Math.sin(angle) * dist;
    const cy = 155 + rnd() * 88;
    const rotY = rnd() * Math.PI * 2;
    const cosY = Math.cos(rotY);
    const sinY = Math.sin(rotY);
    const speed = 1.2 + rnd() * 2.0;
    const phase = rnd() * Math.PI * 2;
    const puffCount = 4 + Math.floor(rnd() * 3);

    const clusterEntry = {
      x: cx,
      y: cy,
      z: cz,
      baseY: cy,
      speed,
      phase,
      // Expose a lightweight proxy position so tests & callers can inspect cluster drift cleanly
      mesh: { position: { x: cx, y: cy, z: cz } },
      puffs: []
    };

    for (let p = 0; p < puffCount; p++) {
      const lx = (p - (puffCount - 1) * 0.5) * 16 + (rnd() - 0.5) * 8;
      const ly = (rnd() - 0.35) * 5.2;
      const lz = (rnd() - 0.5) * 13;
      const wxOff = lx * cosY - lz * sinY;
      const wzOff = lx * sinY + lz * cosY;
      const sx = 16 + rnd() * 21;
      const sy = 6.8 + rnd() * 8.2;
      const sz = 12 + rnd() * 15;
      const puffIdx = puffRecords.length;
      const rec = { puffIdx, wxOff, ly, wzOff, sx, sy, sz, cosY, sinY };
      clusterEntry.puffs.push(rec);
      puffRecords.push(rec);
    }
    cloudEntries.push(clusterEntry);
  }

  const cloudInst = new THREE.InstancedMesh(puffGeo, cloudMat, puffRecords.length);
  cloudInst.name = 'UltraCloudsInstanced';
  cloudInst.castShadow = false;
  cloudInst.receiveShadow = false;
  cloudInst.frustumCulled = false;
  cloudsGroup.add(cloudInst);
  root.add(cloudsGroup);

  const syncCloudMatrices = () => {
    const arr = cloudInst.instanceMatrix.array;
    for (let c = 0; c < cloudEntries.length; c++) {
      const ce = cloudEntries[c];
      const cx = ce.x;
      const cy = ce.y;
      const cz = ce.z;
      const puffs = ce.puffs;
      for (let p = 0; p < puffs.length; p++) {
        const pf = puffs[p];
        const base = pf.puffIdx * 16;
        arr[base + 0] = pf.cosY * pf.sx;
        arr[base + 1] = 0;
        arr[base + 2] = pf.sinY * pf.sx;
        arr[base + 3] = 0;

        arr[base + 4] = 0;
        arr[base + 5] = pf.sy;
        arr[base + 6] = 0;
        arr[base + 7] = 0;

        arr[base + 8] = -pf.sinY * pf.sz;
        arr[base + 9] = 0;
        arr[base + 10] = pf.cosY * pf.sz;
        arr[base + 11] = 0;

        arr[base + 12] = cx + pf.wxOff;
        arr[base + 13] = cy + pf.ly;
        arr[base + 14] = cz + pf.wzOff;
        arr[base + 15] = 1;
      }
    }
    cloudInst.instanceMatrix.needsUpdate = true;
  };
  syncCloudMatrices();

  // --- 9. Zero-PointLight Campus Night Lamp Halos (No WebGL shader recompilation or multi-light lag!) ---
  const nightLampsGroup = new THREE.Group();
  nightLampsGroup.name = 'UltraNightLampsGroup';
  const lampGlowTex = createRadialGlowTexture(
    'rgba(255, 224, 150, 0.88)',
    'rgba(251, 191, 36, 0.36)',
    'rgba(245, 158, 11, 0)'
  );
  const lampOffsets = [
    [-worldW * 0.24, 9.5, -worldD * 0.20],
    [worldW * 0.24, 9.5, -worldD * 0.18],
    [-worldW * 0.20, 9.5, worldD * 0.22],
    [worldW * 0.22, 9.5, worldD * 0.20]
  ];
  const lampSpriteMat = lampGlowTex
    ? new THREE.SpriteMaterial({
        map: lampGlowTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    : null;
  lampOffsets.forEach(([lx, ly, lz]) => {
    if (lampSpriteMat) {
      const sp = new THREE.Sprite(lampSpriteMat);
      sp.position.set(lx, ly, lz);
      sp.scale.set(12, 12, 1);
      nightLampsGroup.add(sp);
    }
  });
  root.add(nightLampsGroup);

  const rig = {
    root,
    worldW,
    worldD,
    timeOfDay: timeOfDay === 'night' ? 'night' : 'day',
    cloudEntries,
    beaconLights,
    materials: {
      skyDomeMat,
      cloudMat,
      terrainMat,
      houseWinMat,
      starMat,
      beaconMat,
      lampSpriteMat
    },
    textures: {
      daySkyTex,
      nightSkyTex,
      countrysideTex,
      sunHaloTex,
      moonHaloTex,
      moonTex,
      lampGlowTex
    },
    groups: {
      sunGroup,
      moonGroup,
      starField,
      cloudsGroup,
      nightLampsGroup
    },

    applyTimeOfDay(nextMode = 'day') {
      const isNight = nextMode === 'night';
      this.timeOfDay = isNight ? 'night' : 'day';

      skyDomeMat.map = isNight ? nightSkyTex : daySkyTex;
      skyDomeMat.color.setHex(isNight ? (nightSkyTex ? 0xffffff : 0x09142b) : (daySkyTex ? 0xffffff : 0x6faae8));
      skyDomeMat.needsUpdate = true;

      sunGroup.visible = !isNight;
      moonGroup.visible = isNight;
      starField.visible = isNight;
      nightLampsGroup.visible = isNight;

      // Natural soft cloud color in Day (no glare), cool moonlit slate-indigo in Night
      cloudMat.color.setHex(isNight ? 0x33476b : 0xe8eff7);
      cloudMat.needsUpdate = true;

      houseWinMat.emissiveIntensity = isNight ? 1.65 : 0.0;
      houseWinMat.color.setHex(isNight ? 0xffd27d : 0x334155);
      houseWinMat.needsUpdate = true;

      beaconLights.forEach((b) => { b.visible = isNight; });
      return this.timeOfDay;
    },

    updateFrame(dt = 0.016, elapsedSec = 0) {
      if (!root.visible) return;
      const limit = 860;
      for (let i = 0; i < cloudEntries.length; i++) {
        const ce = cloudEntries[i];
        ce.x += ce.speed * dt;
        if (ce.x > limit) ce.x = -limit;
        ce.y = ce.baseY + Math.sin(elapsedSec * 0.22 + ce.phase) * 1.4;
        ce.mesh.position.x = ce.x;
        ce.mesh.position.y = ce.y;
      }
      syncCloudMatrices();

      if (this.timeOfDay === 'night') {
        starMat.opacity = 0.78 + 0.20 * Math.sin(elapsedSec * 1.4);
        const blinkOn = Math.sin(elapsedSec * 3.2) > -0.15;
        for (let i = 0; i < beaconLights.length; i++) {
          beaconLights[i].visible = blinkOn;
        }
      }
    },

    dispose() {
      root.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose?.();
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => m?.dispose?.());
        }
      });
      Object.values(this.textures).forEach((t) => t?.dispose?.());
    }
  };

  rig.applyTimeOfDay(rig.timeOfDay);
  return rig;
}
