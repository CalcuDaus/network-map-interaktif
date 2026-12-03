/**
 * SmartSchool NetMap — Ultra 3D Environment & Night Mode System
 * Procedural distant hills & mountains, countryside ground skirt, instanced distant
 * trees/houses/towers, atmospheric sky dome, sun/moon with corona halo, drifting 3D clouds,
 * starry night sky, campus warm night lights, and high-resolution PBR detail maps.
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

/**
 * Deterministic 2D smooth value noise for natural hills & terrain textures.
 */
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
 * Generate a 512x512 multi-octave procedural micro-bump & roughness texture pair
 * for crisp close-up detail on the campus ground and architectural surfaces in Ultra mode.
 */
export function createUltraDetailTextureSet() {
  if (typeof document === 'undefined' || !document.createElement) {
    return { groundBump: null, groundRoughness: null, surfaceBump: null };
  }
  try {
    // 1. High-resolution 512x512 campus ground micro-bump + roughness detail
    const size = 512;
    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = size;
    bumpCanvas.height = size;
    const bCtx = bumpCanvas.getContext('2d');

    const roughCanvas = document.createElement('canvas');
    roughCanvas.width = size;
    roughCanvas.height = size;
    const rCtx = roughCanvas.getContext('2d');

    if (!bCtx || !rCtx) {
      return { groundBump: null, groundRoughness: null, surfaceBump: null };
    }

    const bImg = bCtx.createImageData(size, size);
    const rImg = rCtx.createImageData(size, size);
    const bData = bImg.data;
    const rData = rImg.data;
    const rnd = createSeededRandom(20261203);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        // Tileable trig + multi-octave micro grain
        const nx = (x / size) * Math.PI * 2;
        const ny = (y / size) * Math.PI * 2;
        const macro =
          0.5 +
          0.22 * Math.sin(nx * 4 + Math.cos(ny * 3)) +
          0.14 * Math.cos(ny * 7 - Math.sin(nx * 5)) +
          0.10 * Math.sin((nx + ny) * 11);
        const fine = (rnd() - 0.5) * 0.42;
        const speckle = rnd() > 0.965 ? (rnd() - 0.5) * 0.65 : 0;
        const h = Math.max(0, Math.min(1, macro + fine + speckle));

        const bv = Math.round(h * 255);
        // Roughness varies gently between 0.72 and 0.96 so sunlit asphalt/paving gets realistic micro-sheen
        const rv = Math.round((0.72 + (1 - h) * 0.24) * 255);
        const idx = (y * size + x) * 4;
        bData[idx] = bv;
        bData[idx + 1] = bv;
        bData[idx + 2] = bv;
        bData[idx + 3] = 255;

        rData[idx] = rv;
        rData[idx + 1] = rv;
        rData[idx + 2] = rv;
        rData[idx + 3] = 255;
      }
    }
    bCtx.putImageData(bImg, 0, 0);
    rCtx.putImageData(rImg, 0, 0);

    const groundBump = new THREE.CanvasTexture(bumpCanvas);
    groundBump.wrapS = THREE.RepeatWrapping;
    groundBump.wrapT = THREE.RepeatWrapping;
    groundBump.repeat.set(56, 56);
    groundBump.anisotropy = 16;

    const groundRoughness = new THREE.CanvasTexture(roughCanvas);
    groundRoughness.wrapS = THREE.RepeatWrapping;
    groundRoughness.wrapT = THREE.RepeatWrapping;
    groundRoughness.repeat.set(56, 56);
    groundRoughness.anisotropy = 16;

    // 2. Architectural plaster / roof / stone micro-bump (256x256) for buildings & 3D objects without bump/normal maps
    const sSize = 256;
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
        const wave = 0.5 + 0.16 * Math.sin(nx * 6) * Math.cos(ny * 6) + 0.1 * Math.sin((nx * 2 + ny * 3) * 4);
        const grain = (sRnd() - 0.5) * 0.28;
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
    surfaceBump.anisotropy = 16;

    return { groundBump, groundRoughness, surfaceBump };
  } catch {
    return { groundBump: null, groundRoughness: null, surfaceBump: null };
  }
}

/**
 * Procedural countryside terrain texture for the outer rolling hills & fields.
 */
function createCountrysideTerrainTexture() {
  if (typeof document === 'undefined' || !document.createElement) return null;
  try {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#5c7f43';
    ctx.fillRect(0, 0, size, size);

    const rnd = createSeededRandom(55913);
    // Subtle terraced rice-field / tropical meadow patchwork
    const patches = [
      'rgba(104, 146, 68, 0.35)',
      'rgba(78, 118, 52, 0.34)',
      'rgba(126, 158, 78, 0.28)',
      'rgba(62, 98, 46, 0.32)',
      'rgba(148, 166, 92, 0.22)'
    ];
    for (let i = 0; i < 64; i++) {
      ctx.fillStyle = patches[Math.floor(rnd() * patches.length)];
      const px = rnd() * size;
      const py = rnd() * size;
      const pw = 36 + rnd() * 96;
      const ph = 24 + rnd() * 72;
      ctx.fillRect(px, py, pw, ph);
    }

    // Organic grass / foliage micro-noise
    for (let i = 0; i < 4200; i++) {
      const gx = rnd() * size;
      const gy = rnd() * size;
      const shade = rnd() > 0.5 ? 'rgba(182, 210, 128, 0.16)' : 'rgba(32, 58, 26, 0.18)';
      ctx.fillStyle = shade;
      ctx.fillRect(gx, gy, 2 + rnd() * 4, 2 + rnd() * 4);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(22, 22);
    tex.anisotropy = 16;
    return tex;
  } catch {
    return null;
  }
}

/**
 * Create a smooth vertical gradient texture for the atmospheric sky dome.
 * @param {'day'|'night'} mode
 */
function createSkyDomeTexture(mode = 'day') {
  if (typeof document === 'undefined' || !document.createElement) return null;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    if (mode === 'night') {
      grad.addColorStop(0.0, '#040916');   // Deep zenith midnight
      grad.addColorStop(0.28, '#081228');  // High indigo night sky
      grad.addColorStop(0.46, '#0f2042');  // Lower night sky
      grad.addColorStop(0.51, '#162b52');  // Subtle moonlit horizon band
      grad.addColorStop(0.56, '#0d192f');  // Below horizon
      grad.addColorStop(1.0, '#060c18');
    } else {
      grad.addColorStop(0.0, '#2563c8');   // Crisp cerulean zenith
      grad.addColorStop(0.22, '#4f96e8');  // Mid-high sky blue
      grad.addColorStop(0.41, '#93c8f8');  // Bright daylight sky
      grad.addColorStop(0.495, '#d9eefc'); // Warm atmospheric horizon haze
      grad.addColorStop(0.525, '#e8f1eb'); // Horizon mist
      grad.addColorStop(0.62, '#9bb59c');  // Ground hemisphere bounce
      grad.addColorStop(1.0, '#5a7256');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 512);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  } catch {
    return null;
  }
}

/**
 * Create a soft radial glow texture for Sun corona, Moon halo, and Night campus lamps.
 */
function createRadialGlowTexture(innerRgba, midRgba, outerRgba = 'rgba(255,255,255,0)') {
  if (typeof document === 'undefined' || !document.createElement) return null;
  try {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0.0, innerRgba);
    grad.addColorStop(0.26, midRgba);
    grad.addColorStop(0.62, midRgba.replace(/[\d.]+\)$/, '0.18)'));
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

/**
 * Procedural cratered Moon surface texture for Ultra Night mode.
 */
function createMoonTexture() {
  if (typeof document === 'undefined' || !document.createElement) return null;
  try {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#e8eef8';
    ctx.fillRect(0, 0, size, size);
    const rnd = createSeededRandom(314159);
    for (let i = 0; i < 42; i++) {
      const cx = rnd() * size;
      const cy = rnd() * size;
      const r = 4 + rnd() * 22;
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
 * Evaluate distant terrain height (0 inside campus footprint, smoothly rising hills & mountains outside).
 */
export function evaluateSurroundingElevation(x, z, halfW, halfD) {
  const margin = 12;
  const dx = Math.max(0, Math.abs(x) - (halfW + margin));
  const dz = Math.max(0, Math.abs(z) - (halfD + margin));
  const distFromBorder = Math.hypot(dx, dz);

  if (distFromBorder <= 0.001) {
    // Slightly below campus plane so there is zero z-fighting under the map
    return -0.35;
  }

  // Smooth fade-in ramp right outside the campus perimeter
  const nearRamp = Math.min(1, distFromBorder / 68);
  const smoothNear = nearRamp * nearRamp * (3 - 2 * nearRamp);

  // Gentle rolling foothills starting ~25-180m outside campus
  const hillN1 = fbm2D(x * 0.0048 + 11.3, z * 0.0048 - 7.1, 4);
  const hillN2 = fbm2D(x * 0.011 - 4.7, z * 0.011 + 19.2, 3);
  const foothills = Math.max(0, hillN1 - 0.28) * 46 * smoothNear + (hillN2 - 0.42) * 14 * smoothNear;

  // Dramatic outer mountain range silhouette beyond ~210m from campus edge
  const farRamp = Math.max(0, Math.min(1, (distFromBorder - 165) / 260));
  const smoothFar = farRamp * farRamp * (3 - 2 * farRamp);
  const ridgeRaw = 1 - Math.abs(fbm2D(x * 0.0024 + 31.7, z * 0.0024 + 13.4, 4) * 2 - 1);
  const mountains = Math.pow(Math.max(0, ridgeRaw), 1.65) * 138 * smoothFar;

  // Keep a gentle valley dip in the immediate skirt so campus feels nestled in a green valley
  const baseFloor = -0.22 + smoothNear * 1.4;
  return baseFloor + Math.max(0, foothills) + mountains;
}

/**
 * Build the procedural Ultra 3D environment group (surrounding terrain, hills, instanced trees/houses/towers,
 * sky dome, sun, moon, starfield, 3D clouds, and warm night campus lights).
 *
 * @param {Object} opts
 * @param {number} opts.worldW
 * @param {number} opts.worldD
 * @param {'day'|'night'} [opts.timeOfDay='day']
 * @param {THREE.Texture|null} [opts.bumpMap=null]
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
  const terrainExtent = Math.max(1550, maxSpan * 8.5);
  const rnd = createSeededRandom(773109);

  // --- 1. Surrounding Rolling Terrain & Distant Mountain Ranges ---
  const segs = 128;
  const terrainGeo = new THREE.PlaneGeometry(terrainExtent, terrainExtent, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  const cValley = new THREE.Color(0x6d934c);
  const cFoothill = new THREE.Color(0x4d7740);
  const cForest = new THREE.Color(0x375d3b);
  const cRidge = new THREE.Color(0x4a666a);
  const cPeak = new THREE.Color(0x6c828f);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    const vy = evaluateSurroundingElevation(vx, vz, halfW, halfD);
    posAttr.setY(i, vy);

    // Natural elevation-based biome tinting
    if (vy < 8) {
      tmpColor.copy(cValley).lerp(cFoothill, Math.max(0, vy / 8));
    } else if (vy < 34) {
      tmpColor.copy(cFoothill).lerp(cForest, (vy - 8) / 26);
    } else if (vy < 80) {
      tmpColor.copy(cForest).lerp(cRidge, (vy - 34) / 46);
    } else {
      tmpColor.copy(cRidge).lerp(cPeak, Math.min(1, (vy - 80) / 65));
    }
    // Slight organic color variation
    const vJitter = (fbm2D(vx * 0.02, vz * 0.02, 2) - 0.5) * 0.07;
    colors[i * 3] = Math.max(0, Math.min(1, tmpColor.r + vJitter));
    colors[i * 3 + 1] = Math.max(0, Math.min(1, tmpColor.g + vJitter));
    colors[i * 3 + 2] = Math.max(0, Math.min(1, tmpColor.b + vJitter * 0.7));
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const countrysideTex = createCountrysideTerrainTexture();
  const terrainMat = new THREE.MeshStandardMaterial({
    map: countrysideTex || null,
    bumpMap: bumpMap || null,
    bumpScale: bumpMap ? 0.14 : 0,
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.02
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.name = 'UltraSurroundingHills';
  terrainMesh.receiveShadow = true;
  terrainMesh.castShadow = false;
  root.add(terrainMesh);

  // Subtle neat campus curb border framing the school ground edge seamlessly into the countryside
  const borderPad = 1.6;
  const curbMat = new THREE.MeshStandardMaterial({
    color: 0x6f7f67,
    roughness: 0.92,
    metalness: 0.0
  });
  const curbGeo = new THREE.PlaneGeometry(worldW + borderPad * 2, worldD + borderPad * 2);
  curbGeo.rotateX(-Math.PI / 2);
  const curbMesh = new THREE.Mesh(curbGeo, curbMat);
  curbMesh.position.y = -0.06;
  curbMesh.receiveShadow = true;
  root.add(curbMesh);

  // --- 2. Instanced Distant Tropical Trees (2 draw calls total for ~260 trees!) ---
  const treeCount = 260;
  const trunkGeo = new THREE.CylinderGeometry(0.32, 0.52, 4.2, 6);
  trunkGeo.translate(0, 2.1, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c422c, roughness: 0.95 });
  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  trunkInst.name = 'UltraDistantTreeTrunks';

  const crownGeo = new THREE.DodecahedronGeometry(2.8, 1);
  crownGeo.scale(1.0, 1.25, 1.0);
  crownGeo.translate(0, 5.8, 0);
  const crownMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, metalness: 0.0 });
  const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
  crownInst.name = 'UltraDistantTreeCrowns';

  const dummy = new THREE.Object3D();
  const treePalette = [0x3d6e35, 0x4b7f3a, 0x2f5a2e, 0x5d8d42, 0x35623a];
  let placedTrees = 0;
  for (let attempt = 0; attempt < 900 && placedTrees < treeCount; attempt++) {
    const angle = rnd() * Math.PI * 2;
    const minDist = Math.hypot(halfW, halfD) * 0.88 + 18;
    const dist = minDist + Math.pow(rnd(), 0.78) * 390;
    const tx = Math.cos(angle) * dist;
    const tz = Math.sin(angle) * dist;
    if (Math.abs(tx) < halfW + 14 && Math.abs(tz) < halfD + 14) continue;
    const ty = evaluateSurroundingElevation(tx, tz, halfW, halfD);
    if (ty > 62) continue; // Stay on valleys & foothills below rocky ridges

    const scale = 0.8 + rnd() * 1.45;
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

  // --- 3. Instanced Distant Neighborhood Houses (with Night Warm Windows!) ---
  const houseCount = 46;
  const houseBodyGeo = new THREE.BoxGeometry(6.8, 3.8, 5.4);
  houseBodyGeo.translate(0, 1.9, 0);
  const houseBodyMat = new THREE.MeshStandardMaterial({ color: 0xe2dfd5, roughness: 0.9 });
  const houseBodyInst = new THREE.InstancedMesh(houseBodyGeo, houseBodyMat, houseCount);

  const houseRoofGeo = new THREE.ConeGeometry(5.2, 2.7, 4);
  houseRoofGeo.rotateY(Math.PI / 4);
  houseRoofGeo.translate(0, 5.1, 0);
  const houseRoofMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82 });
  const houseRoofInst = new THREE.InstancedMesh(houseRoofGeo, houseRoofMat, houseCount);

  const houseWinGeo = new THREE.BoxGeometry(7.0, 1.15, 3.0);
  houseWinGeo.translate(0, 2.1, 0);
  const houseWinMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    emissive: new THREE.Color(0xffb84d),
    emissiveIntensity: 0.0,
    roughness: 0.35
  });
  const houseWinInst = new THREE.InstancedMesh(houseWinGeo, houseWinMat, houseCount);

  const roofPalette = [0xa84c32, 0x8f3f2c, 0x475569, 0x9a5b32, 0x3f627a];
  let placedHouses = 0;
  for (let attempt = 0; attempt < 400 && placedHouses < houseCount; attempt++) {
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

  // --- 4. Distant Hilltop Telecom Towers (with Night Aviation Beacon!) ---
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
  const towerSteelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.55, metalness: 0.55 });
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
    towerGrp.add(mast);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.95, 8, 8), beaconMat);
    beacon.position.y = 34.8;
    beacon.visible = false;
    towerGrp.add(beacon);
    beaconLights.push(beacon);
    root.add(towerGrp);
  });

  // --- 5. Atmospheric Sky Dome (Day & Night textures swapped seamlessly) ---
  const daySkyTex = createSkyDomeTexture('day');
  const nightSkyTex = createSkyDomeTexture('night');
  const skyDomeGeo = new THREE.SphereGeometry(1420, 32, 22);
  const skyDomeMat = new THREE.MeshBasicMaterial({
    map: daySkyTex || null,
    color: daySkyTex ? 0xffffff : 0x7dd3fc,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false
  });
  const skyDomeMesh = new THREE.Mesh(skyDomeGeo, skyDomeMat);
  skyDomeMesh.name = 'UltraSkyDome';
  root.add(skyDomeMesh);

  // --- 6. Sun (Day) & Moon (Night) + Radial Corona Halos ---
  const sunGroup = new THREE.Group();
  sunGroup.name = 'UltraSunGroup';
  const sunDir = new THREE.Vector3(115, 200, 125).normalize();
  sunGroup.position.copy(sunDir).multiplyScalar(1080);

  const sunDisc = new THREE.Mesh(
    new THREE.SphereGeometry(42, 24, 16),
    new THREE.MeshBasicMaterial({ color: 0xfffbeb, fog: false })
  );
  sunGroup.add(sunDisc);

  const sunHaloTex = createRadialGlowTexture(
    'rgba(255, 250, 220, 0.95)',
    'rgba(253, 214, 120, 0.52)',
    'rgba(253, 224, 130, 0)'
  );
  const sunHaloMat = new THREE.SpriteMaterial({
    map: sunHaloTex,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false
  });
  const sunHalo = new THREE.Sprite(sunHaloMat);
  sunHalo.scale.set(360, 360, 1);
  sunGroup.add(sunHalo);
  root.add(sunGroup);

  const moonGroup = new THREE.Group();
  moonGroup.name = 'UltraMoonGroup';
  const moonDir = new THREE.Vector3(-120, 185, -135).normalize();
  moonGroup.position.copy(moonDir).multiplyScalar(1060);

  const moonTex = createMoonTexture();
  const moonDisc = new THREE.Mesh(
    new THREE.SphereGeometry(32, 24, 16),
    new THREE.MeshBasicMaterial({ map: moonTex || null, color: 0xeef4ff, fog: false })
  );
  moonGroup.add(moonDisc);

  const moonHaloTex = createRadialGlowTexture(
    'rgba(219, 234, 254, 0.72)',
    'rgba(147, 197, 253, 0.28)',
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
  moonHalo.scale.set(250, 250, 1);
  moonGroup.add(moonHalo);
  root.add(moonGroup);

  // --- 7. Twinkling Starfield (Visible only in Ultra Night Mode) ---
  const starCount = 920;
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
    const phi = Math.acos(0.08 + rnd() * 0.92); // Upper hemisphere above horizon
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
    size: 4.4,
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

  // --- 8. Volumetric-Style Procedural 3D Clouds (Awan) ---
  const cloudsGroup = new THREE.Group();
  cloudsGroup.name = 'UltraCloudsGroup';
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.96,
    metalness: 0.0,
    transparent: true,
    opacity: 0.92,
    fog: true
  });
  const puffGeo = new THREE.SphereGeometry(1, 12, 10);
  const cloudEntries = [];
  const cloudCount = 24;
  for (let c = 0; c < cloudCount; c++) {
    const cluster = new THREE.Group();
    const angle = (c / cloudCount) * Math.PI * 2 + (rnd() - 0.5) * 0.35;
    const dist = 160 + rnd() * 680;
    const cx = Math.cos(angle) * dist;
    const cz = Math.sin(angle) * dist;
    const cy = 148 + rnd() * 92;
    cluster.position.set(cx, cy, cz);

    const puffCount = 4 + Math.floor(rnd() * 4);
    for (let p = 0; p < puffCount; p++) {
      const puff = new THREE.Mesh(puffGeo, cloudMat);
      const rx = 16 + rnd() * 22;
      const ry = 7 + rnd() * 9;
      const rz = 12 + rnd() * 16;
      puff.scale.set(rx, ry, rz);
      puff.position.set(
        (p - (puffCount - 1) * 0.5) * 16 + (rnd() - 0.5) * 9,
        (rnd() - 0.35) * 5.5,
        (rnd() - 0.5) * 14
      );
      cluster.add(puff);
    }
    cluster.rotation.y = rnd() * Math.PI * 2;
    cloudsGroup.add(cluster);
    cloudEntries.push({
      mesh: cluster,
      speed: 1.4 + rnd() * 2.4,
      baseY: cy,
      phase: rnd() * Math.PI * 2
    });
  }
  root.add(cloudsGroup);

  // --- 9. Warm Campus Night Lamps (Active ONLY in Ultra Night Mode) ---
  const nightLampsGroup = new THREE.Group();
  nightLampsGroup.name = 'UltraNightLampsGroup';
  const lampGlowTex = createRadialGlowTexture(
    'rgba(255, 224, 150, 0.95)',
    'rgba(251, 191, 36, 0.45)',
    'rgba(245, 158, 11, 0)'
  );
  const lampOffsets = [
    [-worldW * 0.24, 14, -worldD * 0.20],
    [worldW * 0.24, 14, -worldD * 0.18],
    [-worldW * 0.20, 14, worldD * 0.22],
    [worldW * 0.22, 14, worldD * 0.20]
  ];
  lampOffsets.forEach(([lx, ly, lz]) => {
    const pt = new THREE.PointLight(0xffcf86, 1.85, Math.max(worldW, worldD) * 0.65, 1.4);
    pt.position.set(lx, ly, lz);
    nightLampsGroup.add(pt);

    if (lampGlowTex) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: lampGlowTex,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      sp.position.set(lx, ly * 0.68, lz);
      sp.scale.set(11, 11, 1);
      nightLampsGroup.add(sp);
    }
  });
  root.add(nightLampsGroup);

  // State controller for switching Day <-> Night cleanly with zero rebuild overhead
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
      beaconMat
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
      skyDomeMat.color.setHex(isNight ? (nightSkyTex ? 0xffffff : 0x09142b) : (daySkyTex ? 0xffffff : 0x8bc5f8));
      skyDomeMat.needsUpdate = true;

      sunGroup.visible = !isNight;
      moonGroup.visible = isNight;
      starField.visible = isNight;
      nightLampsGroup.visible = isNight;

      // Clouds tint softly to moonlit slate-indigo at night
      cloudMat.color.setHex(isNight ? 0x3b4e73 : 0xffffff);
      cloudMat.opacity = isNight ? 0.52 : 0.92;
      cloudMat.needsUpdate = true;

      // Distant village windows glow warm amber at night!
      houseWinMat.emissiveIntensity = isNight ? 1.85 : 0.0;
      houseWinMat.color.setHex(isNight ? 0xffd27d : 0x334155);
      houseWinMat.needsUpdate = true;

      // Hilltop telecom tower aviation beacons glow at night
      beaconLights.forEach((b) => { b.visible = isNight; });

      return this.timeOfDay;
    },

    updateFrame(dt = 0.016, elapsedSec = 0) {
      if (!root.visible) return;
      const limit = 860;
      for (let i = 0; i < cloudEntries.length; i++) {
        const entry = cloudEntries[i];
        entry.mesh.position.x += entry.speed * dt;
        if (entry.mesh.position.x > limit) {
          entry.mesh.position.x = -limit;
        }
        entry.mesh.position.y = entry.baseY + Math.sin(elapsedSec * 0.25 + entry.phase) * 1.6;
      }
      if (this.timeOfDay === 'night') {
        // Gentle star twinkle & hilltop aviation beacon pulse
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
