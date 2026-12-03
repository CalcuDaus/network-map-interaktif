/**
 * SmartSchool NetMap — Organic 3D Flowering Hedge & Shrub Generator (4-Tier Quality Adaptive)
 * Creates lush, non-boxy botanical hedges and flowering bushes with:
 * - Sculpted multi-lobed organic foliage mounds (zero boxy cubes) + baked vertex AO
 * - Protruding feathery outer leaf-tuft sprigs breaking up silhouette edges
 * - Dark garden soil/mulch bed with fallen leaves + woody base stems
 * - Multi-petal flower blossom clusters (Soka / Melati / Bougainvillea / Pucuk Muda)
 * - Automatic 4-Tier Texture & Material Scaling:
 *   * lite (Hemat):     64x64 leaf albedo, MeshLambertMaterial, low-poly mounds, no shadows
 *   * standard (Standar): 128x128 leaf albedo, MeshStandardMaterial + vertex AO + leaf tufts
 *   * high (Tinggi):    256x256 veined leaf albedo + 256x256 bumpMap + mulch texture + dense tufts
 *   * ultra (Ultra):    512x512 micro-veined leaf albedo + 512x512 Sobel normalMap + 256x256 roughnessMap + dense tufts
 */

import * as THREE from 'three';

let _activeFoliageQuality = 'standard';
const _foliageTexCache = new Map();
const _moundGeoCache = new Map();
const _tuftGeoCache = new Map();
let _flowerClusterGeo = null;
let _stemCylinderGeo = null;

export function setFoliageQualityMode(mode = 'standard') {
  const valid = mode === 'lite' || mode === 'standard' || mode === 'high' || mode === 'ultra';
  _activeFoliageQuality = valid ? mode : 'standard';
  return _activeFoliageQuality;
}

export function getFoliageQualityMode() {
  return _activeFoliageQuality;
}

export function isHedge3DStyle(roadOrStyle) {
  if (!roadOrStyle) return false;
  const style = typeof roadOrStyle === 'string' ? roadOrStyle : String(roadOrStyle.style || '');
  return style === 'garden-hedge-flowers' || style === 'garden-hedge-green' || /hedge|semak/i.test(style);
}

function createSeededRand(seed = 42197) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function hashStringSeed(str = '') {
  let h = 2166136261 >>> 0;
  const s = String(str);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h || 1337;
}

function parseHexToHsl(hex = '#3a6b24') {
  const c = new THREE.Color(hex || '#3a6b24');
  const hsl = { h: 0.28, s: 0.52, l: 0.30 };
  c.getHSL(hsl);
  return hsl;
}

function hslToCss(h, s, l, alpha = 1) {
  const col = new THREE.Color().setHSL(
    ((h % 1) + 1) % 1,
    Math.max(0, Math.min(1, s)),
    Math.max(0, Math.min(1, l))
  );
  const r = Math.round(col.r * 255);
  const g = Math.round(col.g * 255);
  const b = Math.round(col.b * 255);
  return alpha >= 0.999 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${alpha})`;
}

/**
 * Generate quality-adaptive procedural botanical leaf textures:
 * - lite:     64x64 albedo only
 * - standard: 128x128 albedo only
 * - high:     256x256 veined albedo + 256x256 bumpMap
 * - ultra:    512x512 detailed veined albedo + 512x512 tangent normalMap + 256x256 roughnessMap
 */
export function getFoliageTextureSet(baseHex = '#3a6b24', qualityMode = _activeFoliageQuality) {
  const q = (qualityMode === 'lite' || qualityMode === 'standard' || qualityMode === 'high' || qualityMode === 'ultra')
    ? qualityMode
    : 'standard';
  const normHex = String(baseHex || '#3a6b24').toLowerCase();
  const cacheKey = `leaf:${q}:${normHex}`;
  if (_foliageTexCache.has(cacheKey)) {
    return _foliageTexCache.get(cacheKey);
  }

  if (typeof document === 'undefined' || !document.createElement) {
    return { map: null, bumpMap: null, normalMap: null, roughnessMap: null, tier: q };
  }

  try {
    const size = q === 'lite' ? 64 : (q === 'standard' ? 128 : (q === 'high' ? 256 : 512));
    const leafCount = q === 'lite' ? 130 : (q === 'standard' ? 420 : (q === 'high' ? 1150 : 2600));
    const drawVeins = q === 'high' || q === 'ultra';

    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return { map: null, bumpMap: null, normalMap: null, roughnessMap: null, tier: q };

    // Optional height canvas for High bumpMap / Ultra Sobel normalMap + roughnessMap
    let hCanvas = null;
    let hCtx = null;
    if (q === 'high' || q === 'ultra') {
      hCanvas = document.createElement('canvas');
      hCanvas.width = size;
      hCanvas.height = size;
      hCtx = hCanvas.getContext('2d');
      if (hCtx) {
        hCtx.fillStyle = 'rgb(28,28,28)';
        hCtx.fillRect(0, 0, size, size);
      }
    }

    const hsl = parseHexToHsl(normHex);
    // Deep dark canopy interior base (creates realistic leaf-gap depth like real hedges!)
    ctx.fillStyle = hslToCss(hsl.h + 0.02, Math.min(1, hsl.s * 0.95), Math.max(0.06, hsl.l * 0.34));
    ctx.fillRect(0, 0, size, size);

    const rnd = createSeededRand(hashStringSeed(normHex) ^ 0x5f3759df);
    const leafScale = size / 128;

    // Layer leaves from deep interior (layer 0) -> mid canopy (layer 1) -> sunlit young shoots (layer 2)
    for (let i = 0; i < leafCount; i++) {
      const layerProgress = i / leafCount;
      const cx = rnd() * size;
      const cy = rnd() * size;
      const angle = rnd() * Math.PI * 2;
      const rx = (2.6 + rnd() * 3.8) * leafScale * (1.05 - layerProgress * 0.24);
      const ry = rx * (0.44 + rnd() * 0.22);

      const hueJitter = (rnd() - 0.5) * 0.045 - layerProgress * 0.018; // Top young shoots shift slightly warmer lime-green
      const sat = Math.max(0.18, Math.min(0.95, hsl.s * (0.86 + layerProgress * 0.24 + (rnd() - 0.5) * 0.14)));
      const light = Math.max(
        0.08,
        Math.min(0.76, hsl.l * (0.48 + layerProgress * 0.92) + (rnd() - 0.45) * 0.07)
      );
      const fillCss = hslToCss(hsl.h + hueJitter, sat, light);
      const rimCss = hslToCss(hsl.h + hueJitter - 0.012, sat, Math.min(0.84, light * 1.18));
      const shadowCss = 'rgba(10, 22, 10, 0.34)';
      const heightVal = Math.round(42 + layerProgress * 195 + (rnd() - 0.5) * 24);

      // Wrap across tile edges for 100% seamless tiling
      const offsetsX = (cx < rx * 2 || cx > size - rx * 2) ? [-size, 0, size] : [0];
      const offsetsY = (cy < rx * 2 || cy > size - rx * 2) ? [-size, 0, size] : [0];

      for (let oxIdx = 0; oxIdx < offsetsX.length; oxIdx++) {
        for (let oyIdx = 0; oyIdx < offsetsY.length; oyIdx++) {
          const px = cx + offsetsX[oxIdx];
          const py = cy + offsetsY[oyIdx];
          if (px < -rx * 2 || px > size + rx * 2 || py < -rx * 2 || py > size + rx * 2) continue;

          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(angle);

          // Soft ambient drop shadow under leaf blade
          ctx.fillStyle = shadowCss;
          ctx.beginPath();
          ctx.ellipse(0.6 * leafScale, 0.8 * leafScale, rx, ry, 0, 0, Math.PI * 2);
          ctx.fill();

          // Pointed botanical ovate leaf blade
          ctx.fillStyle = fillCss;
          ctx.beginPath();
          ctx.moveTo(-rx, 0);
          ctx.quadraticCurveTo(-rx * 0.15, -ry * 1.35, rx, 0);
          ctx.quadraticCurveTo(-rx * 0.15, ry * 1.35, -rx, 0);
          ctx.closePath();
          ctx.fill();

          if (drawVeins) {
            ctx.strokeStyle = rimCss;
            ctx.lineWidth = Math.max(0.6, 0.55 * leafScale);
            ctx.beginPath();
            ctx.moveTo(-rx * 0.78, 0);
            ctx.lineTo(rx * 0.82, 0);
            ctx.stroke();
          }
          ctx.restore();

          if (hCtx) {
            hCtx.save();
            hCtx.translate(px, py);
            hCtx.rotate(angle);
            const hv = Math.max(0, Math.min(255, heightVal));
            hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
            hCtx.beginPath();
            hCtx.moveTo(-rx, 0);
            hCtx.quadraticCurveTo(-rx * 0.15, -ry * 1.3, rx, 0);
            hCtx.quadraticCurveTo(-rx * 0.15, ry * 1.3, -rx, 0);
            hCtx.closePath();
            hCtx.fill();
            hCtx.restore();
          }
        }
      }
    }

    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(2.4, 1.8);
    map.anisotropy = q === 'lite' ? 1 : (q === 'standard' ? 4 : 8);
    if (q === 'lite') {
      map.minFilter = THREE.LinearMipmapNearestFilter;
    } else {
      map.minFilter = THREE.LinearMipmapLinearFilter;
    }

    let bumpMap = null;
    let normalMap = null;
    let roughnessMap = null;

    if (q === 'high' && hCanvas) {
      bumpMap = new THREE.CanvasTexture(hCanvas);
      bumpMap.wrapS = THREE.RepeatWrapping;
      bumpMap.wrapT = THREE.RepeatWrapping;
      bumpMap.repeat.set(2.4, 1.8);
      bumpMap.anisotropy = 8;
    } else if (q === 'ultra' && hCtx && hCanvas) {
      // Compute crisp Sobel tangent-space Normal Map + Leaf Roughness Map for Ultra mode!
      const srcData = hCtx.getImageData(0, 0, size, size).data;
      const nCanvas = document.createElement('canvas');
      nCanvas.width = size;
      nCanvas.height = size;
      const nCtx = nCanvas.getContext('2d');

      const rSize = 256;
      const rCanvas = document.createElement('canvas');
      rCanvas.width = rSize;
      rCanvas.height = rSize;
      const rCtx = rCanvas.getContext('2d');

      if (nCtx) {
        const nImg = nCtx.createImageData(size, size);
        const nd = nImg.data;
        const sampleH = (x, y) => {
          const wx = ((x % size) + size) % size;
          const wy = ((y % size) + size) % size;
          return srcData[(wy * size + wx) * 4] / 255;
        };
        const strength = 2.6;
        for (let y = 0; y < size; y++) {
          for (let x = 0; x < size; x++) {
            const tl = sampleH(x - 1, y - 1);
            const t = sampleH(x, y - 1);
            const tr = sampleH(x + 1, y - 1);
            const l = sampleH(x - 1, y);
            const r = sampleH(x + 1, y);
            const bl = sampleH(x - 1, y + 1);
            const b = sampleH(x, y + 1);
            const br = sampleH(x + 1, y + 1);

            const dx = ((tr + 2 * r + br) - (tl + 2 * l + bl)) * strength;
            const dy = ((bl + 2 * b + br) - (tl + 2 * t + tr)) * strength;
            const nz = 1.0;
            const invLen = 1 / Math.hypot(dx, dy, nz);

            const idx = (y * size + x) * 4;
            nd[idx] = Math.round(((-dx * invLen) * 0.5 + 0.5) * 255);
            nd[idx + 1] = Math.round(((-dy * invLen) * 0.5 + 0.5) * 255);
            nd[idx + 2] = Math.round(((nz * invLen) * 0.5 + 0.5) * 255);
            nd[idx + 3] = 255;
          }
        }
        nCtx.putImageData(nImg, 0, 0);
        normalMap = new THREE.CanvasTexture(nCanvas);
        normalMap.wrapS = THREE.RepeatWrapping;
        normalMap.wrapT = THREE.RepeatWrapping;
        normalMap.repeat.set(2.4, 1.8);
        normalMap.anisotropy = 8;
      }

      if (rCtx) {
        const rImg = rCtx.createImageData(rSize, rSize);
        const rd = rImg.data;
        const step = size / rSize;
        for (let y = 0; y < rSize; y++) {
          for (let x = 0; x < rSize; x++) {
            const sx = Math.min(size - 1, Math.floor(x * step));
            const sy = Math.min(size - 1, Math.floor(y * step));
            const hNorm = srcData[(sy * size + sx) * 4] / 255;
            // Young top leaves have waxy sheen (0.56), deep crevices are matte (0.94)
            const roughVal = Math.round((0.94 - hNorm * 0.38) * 255);
            const idx = (y * rSize + x) * 4;
            rd[idx] = roughVal;
            rd[idx + 1] = roughVal;
            rd[idx + 2] = roughVal;
            rd[idx + 3] = 255;
          }
        }
        rCtx.putImageData(rImg, 0, 0);
        roughnessMap = new THREE.CanvasTexture(rCanvas);
        roughnessMap.wrapS = THREE.RepeatWrapping;
        roughnessMap.wrapT = THREE.RepeatWrapping;
        roughnessMap.repeat.set(2.4, 1.8);
        roughnessMap.anisotropy = 8;
      }
    }

    const result = { map, bumpMap, normalMap, roughnessMap, tier: q };
    _foliageTexCache.set(cacheKey, result);
    return result;
  } catch {
    return { map: null, bumpMap: null, normalMap: null, roughnessMap: null, tier: q };
  }
}

/**
 * Procedural dark garden mulch & fallen dry leaves texture for the hedge base bed.
 */
function getMulchSoilTexture(soilHex = '#3b281c', qualityMode = _activeFoliageQuality) {
  const q = qualityMode || 'standard';
  if (q === 'lite') return null;
  const key = `mulch:${q}:${String(soilHex || '#3b281c').toLowerCase()}`;
  if (_foliageTexCache.has(key)) return _foliageTexCache.get(key);
  if (typeof document === 'undefined' || !document.createElement) return null;

  try {
    const size = q === 'ultra' ? 256 : 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = soilHex || '#3b281c';
    ctx.fillRect(0, 0, size, size);

    const rnd = createSeededRand(99173);
    const soilClods = ['rgba(28,18,12,0.45)', 'rgba(78,52,34,0.38)', 'rgba(46,30,20,0.42)'];
    const dryLeafColors = ['#85582a', '#6e4722', '#9c6b32', '#526328'];
    const count = q === 'ultra' ? 520 : 220;
    for (let i = 0; i < count; i++) {
      ctx.fillStyle = soilClods[Math.floor(rnd() * soilClods.length)];
      ctx.beginPath();
      ctx.arc(rnd() * size, rnd() * size, 1.2 + rnd() * 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
    // Scattered fallen dry leaves like in the school garden photo
    const fallenCount = q === 'ultra' ? 95 : 42;
    for (let i = 0; i < fallenCount; i++) {
      ctx.save();
      ctx.translate(rnd() * size, rnd() * size);
      ctx.rotate(rnd() * Math.PI * 2);
      ctx.fillStyle = dryLeafColors[Math.floor(rnd() * dryLeafColors.length)];
      ctx.beginPath();
      ctx.ellipse(0, 0, 2.8 + rnd() * 3.2, 1.2 + rnd() * 1.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    _foliageTexCache.set(key, tex);
    return tex;
  } catch {
    return null;
  }
}

/**
 * Build a quality-adaptive foliage material (Lambert on Lite, Standard PBR + Normal/Bump on High/Ultra).
 */
export function createFoliageCanopyMaterial(leafHex = '#3a6b24', { qualityMode = _activeFoliageQuality, opacity = 1 } = {}) {
  const q = qualityMode || 'standard';
  const texSet = getFoliageTextureSet(leafHex, q);
  const isTrans = opacity < 0.99;

  if (q === 'lite') {
    const mat = new THREE.MeshLambertMaterial({
      color: texSet.map ? 0xffffff : leafHex,
      map: texSet.map || null,
      vertexColors: true,
      transparent: isTrans,
      opacity
    });
    mat.userData = { isFoliageCanopyMat: true, leafHex, qualityTier: q };
    return mat;
  }

  const mat = new THREE.MeshStandardMaterial({
    color: texSet.map ? 0xffffff : leafHex,
    map: texSet.map || null,
    bumpMap: texSet.bumpMap || null,
    bumpScale: texSet.bumpMap ? 0.068 : 0,
    normalMap: texSet.normalMap || null,
    normalScale: texSet.normalMap ? new THREE.Vector2(0.82, 0.82) : new THREE.Vector2(1, 1),
    roughnessMap: texSet.roughnessMap || null,
    roughness: q === 'ultra' ? 0.84 : (q === 'high' ? 0.80 : 0.86),
    metalness: 0.0,
    vertexColors: true,
    transparent: isTrans,
    opacity
  });
  mat.userData = {
    isFoliageCanopyMat: true,
    leafHex,
    qualityTier: q,
    // Prevent generic architectural plaster micro-bump from overwriting botanical bump/normal maps!
    _preserveFoliageDetail: true
  };
  return mat;
}

/**
 * Sculpted, non-boxy organic foliage mound geometry (unit radius ~0.5 in X/Z, height [0..1] in Y).
 * Features pillowy multi-lobe botanical silhouette, tucked-in base skirt, spherical UVs, and baked vertex AO!
 */
function getSculptedBushMoundGeometry(qualityMode = 'standard') {
  const subdiv = qualityMode === 'lite' ? 1 : (qualityMode === 'standard' ? 2 : 3);
  if (_moundGeoCache.has(subdiv)) return _moundGeoCache.get(subdiv);

  const geo = new THREE.IcosahedronGeometry(0.54, subdiv);
  const pos = geo.attributes.position;
  const count = pos.count;
  const uvs = new Float32Array(count * 2);
  const cols = new Float32Array(count * 3);
  const v = new THREE.Vector3();

  for (let i = 0; i < count; i++) {
    v.fromBufferAttribute(pos, i);
    const len = v.length() || 1;
    const nx = v.x / len;
    const ny = v.y / len; // -1 .. +1
    const nz = v.z / len;

    // Multi-frequency organic botanical lobes (eliminates geometric sphere/box look!)
    const lobe1 = Math.sin(nx * 4.7 + nz * 3.3) * Math.cos(ny * 3.9 - nx * 2.4);
    const lobe2 = Math.sin(nz * 7.8 - ny * 5.2) * Math.cos(nx * 6.9 + nz * 4.1);
    const lobe3 = Math.cos((nx + ny + nz) * 10.5);
    const disp = 1.0 + lobe1 * 0.145 + lobe2 * 0.075 + lobe3 * 0.038;

    // Natural hedge pillow cross-section: tucked-in woody base, plump full middle, soft billowing crown
    const hNorm = Math.max(0, Math.min(1, (ny + 0.88) / 1.88)); // 0 at bottom .. 1 at top
    const sideBulge = ny < -0.15
      ? (0.72 + 0.28 * ((ny + 1) / 0.85))
      : (1.04 - 0.12 * Math.pow(Math.max(0, ny), 1.8));

    const px = nx * 0.52 * disp * sideBulge;
    const pz = nz * 0.52 * disp * sideBulge;
    // Map Y cleanly to [0.02 .. 1.0] with gentle crown undulation
    const crownWave = Math.max(0, ny) * (lobe1 * 0.065 + lobe2 * 0.035);
    const py = Math.max(0.01, Math.pow(hNorm, 0.86) * 0.96 + crownWave);

    pos.setXYZ(i, px, py, pz);

    // Seamless spherical UVs
    const u = (Math.atan2(nz, nx) / (Math.PI * 2)) + 0.5;
    const uvV = hNorm;
    uvs[i * 2] = u * 2.0;
    uvs[i * 2 + 1] = uvV * 1.5;

    // Baked botanical Vertex AO + sunlit fresh lime-green top shoot tint
    const ao = 0.44 + 0.62 * Math.pow(hNorm, 0.78) + lobe2 * 0.06;
    cols[i * 3] = Math.max(0.22, Math.min(1.12, ao * (0.94 + hNorm * 0.12)));
    cols[i * 3 + 1] = Math.max(0.26, Math.min(1.16, ao * (0.98 + hNorm * 0.08)));
    cols[i * 3 + 2] = Math.max(0.18, Math.min(1.02, ao * (0.86 - hNorm * 0.04)));
  }

  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  geo.userData = { sharedPooledGeo: true };
  _moundGeoCache.set(subdiv, geo);
  return geo;
}

/**
 * Feathery outer leaf-tuft sub-cluster geometry (breaks up outer silhouette into realistic leafy sprigs!).
 */
function getFeatheryLeafTuftGeometry(qualityMode = 'standard') {
  const subdiv = qualityMode === 'ultra' || qualityMode === 'high' ? 1 : 0;
  if (_tuftGeoCache.has(subdiv)) return _tuftGeoCache.get(subdiv);

  const geo = new THREE.IcosahedronGeometry(0.16, subdiv);
  const pos = geo.attributes.position;
  const count = pos.count;
  const uvs = new Float32Array(count * 2);
  const cols = new Float32Array(count * 3);
  const v = new THREE.Vector3();

  for (let i = 0; i < count; i++) {
    v.fromBufferAttribute(pos, i);
    const len = v.length() || 1;
    const nx = v.x / len;
    const ny = v.y / len;
    const nz = v.z / len;
    // Star-like 3-leaf sprig pinch
    const sprig = 1.0 + 0.28 * Math.sin(nx * 5.2) * Math.cos(nz * 5.2);
    pos.setXYZ(i, v.x * 1.25 * sprig, v.y * 0.72, v.z * 1.15 * sprig);
    uvs[i * 2] = (nx * 0.5 + 0.5);
    uvs[i * 2 + 1] = (nz * 0.5 + 0.5);
    // Slightly brighter young shoot tint on outer tufts!
    const bright = 0.88 + 0.22 * Math.max(0, ny);
    cols[i * 3] = Math.min(1.15, bright * 1.04);
    cols[i * 3 + 1] = Math.min(1.18, bright * 1.08);
    cols[i * 3 + 2] = Math.min(1.0, bright * 0.82);
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  geo.userData = { sharedPooledGeo: true };
  _tuftGeoCache.set(subdiv, geo);
  return geo;
}

/**
 * Multi-petal botanical flower cluster geometry (5 rounded petals + warm golden center stamen, merged into 1 BufferGeometry).
 */
function getFlowerClusterGeometry() {
  if (_flowerClusterGeo) return _flowerClusterGeo;

  const petalBase = new THREE.OctahedronGeometry(0.036, 1);
  const parts = [];

  // 5 radial petals around a warm stamen core
  for (let p = 0; p < 5; p++) {
    const ang = (p / 5) * Math.PI * 2;
    const g = petalBase.clone();
    g.scale(1.15, 0.45, 0.82);
    g.rotateY(-ang);
    g.translate(Math.cos(ang) * 0.038, 0.008, Math.sin(ang) * 0.038);
    const cnt = g.attributes.position.count;
    const cArr = new Float32Array(cnt * 3);
    for (let i = 0; i < cnt; i++) {
      cArr[i * 3] = 1.0;
      cArr[i * 3 + 1] = 1.0;
      cArr[i * 3 + 2] = 1.0;
    }
    g.setAttribute('color', new THREE.BufferAttribute(cArr, 3));
    parts.push(g);
  }

  // Center golden bud
  const center = petalBase.clone();
  center.scale(0.68, 0.65, 0.68);
  center.translate(0, 0.018, 0);
  const cCnt = center.attributes.position.count;
  const cCols = new Float32Array(cCnt * 3);
  for (let i = 0; i < cCnt; i++) {
    cCols[i * 3] = 1.05;
    cCols[i * 3 + 1] = 0.88;
    cCols[i * 3 + 2] = 0.25;
  }
  center.setAttribute('color', new THREE.BufferAttribute(cCols, 3));
  parts.push(center);

  // Merge non-indexed/indexed parts cleanly
  let totalVerts = 0;
  const expanded = parts.map((g) => (g.index ? g.toNonIndexed() : g));
  expanded.forEach((g) => { totalVerts += g.attributes.position.count; });

  const mergedPos = new Float32Array(totalVerts * 3);
  const mergedNorm = new Float32Array(totalVerts * 3);
  const mergedCol = new Float32Array(totalVerts * 3);
  let offset = 0;
  expanded.forEach((g) => {
    g.computeVertexNormals();
    const pArr = g.attributes.position.array;
    const nArr = g.attributes.normal.array;
    const colArr = g.attributes.color.array;
    mergedPos.set(pArr, offset * 3);
    mergedNorm.set(nArr, offset * 3);
    mergedCol.set(colArr, offset * 3);
    offset += g.attributes.position.count;
    g.dispose();
  });
  petalBase.dispose();

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(mergedPos, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(mergedNorm, 3));
  merged.setAttribute('color', new THREE.BufferAttribute(mergedCol, 3));
  merged.userData = { sharedPooledGeo: true };
  _flowerClusterGeo = merged;
  return merged;
}

function getStemCylinderGeometry() {
  if (_stemCylinderGeo) return _stemCylinderGeo;
  const geo = new THREE.CylinderGeometry(0.022, 0.038, 1.0, 5);
  geo.translate(0, 0.5, 0);
  geo.userData = { sharedPooledGeo: true };
  _stemCylinderGeo = geo;
  return geo;
}

/**
 * Build a smooth rounded-end mulch soil bed ribbon along 3D path samples.
 */
function buildRoundedMulchBedGeometry(samples, halfWidth, height = 0.045) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const n = samples.length;
  if (n < 2) return null;

  for (let i = 0; i < n; i++) {
    const s = samples[i];
    // Taper slightly at the two endpoints so the soil bed has natural rounded ends!
    const endDist = Math.min(s.cumDist, samples[n - 1].cumDist - s.cumDist);
    const taper = Math.min(1, 0.42 + (endDist / Math.max(0.25, halfWidth)) * 0.58);
    const hw = halfWidth * taper;

    const lx = s.pos.x - s.right.x * hw;
    const lz = s.pos.z - s.right.z * hw;
    const rx = s.pos.x + s.right.x * hw;
    const rz = s.pos.z + s.right.z * hw;
    const yEdge = s.pos.y + 0.008;
    const yMid = s.pos.y + height;

    // 3 vertices per cross-section (left edge, raised crown center, right edge)
    positions.push(
      lx, yEdge, lz,
      s.pos.x, yMid, s.pos.z,
      rx, yEdge, rz
    );
    const vCoord = s.cumDist * 0.85;
    uvs.push(0, vCoord, 0.5, vCoord, 1, vCoord);

    if (i < n - 1) {
      const b = i * 3;
      indices.push(
        b, b + 3, b + 4,
        b, b + 4, b + 1,
        b + 1, b + 4, b + 5,
        b + 1, b + 5, b + 2
      );
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Core instanced assembly: given an array of mound descriptors `[{ x, y, z, rx, ry, rz, yaw }]`,
 * builds instanced sculpted mounds + instanced outer feathery leaf tufts + woody stems + flower clusters!
 */
function assembleOrganicHedgeInstances(targetGroup, mounds, {
  leafHex = '#3a6b24',
  flowerHex = '#f43f5e',
  hasFlowers = true,
  qualityMode = _activeFoliageQuality,
  opacity = 1,
  seed = 1337
} = {}) {
  if (!mounds || mounds.length === 0) return;
  const q = (qualityMode === 'lite' || qualityMode === 'standard' || qualityMode === 'high' || qualityMode === 'ultra')
    ? qualityMode
    : 'standard';
  const allowShadows = q !== 'lite' && opacity >= 0.95;
  const rnd = createSeededRand(seed);
  const dummy = new THREE.Object3D();

  // 1. Sculpted Main Foliage Mounds (1 InstancedMesh)
  const moundGeo = getSculptedBushMoundGeometry(q);
  const canopyMat = createFoliageCanopyMaterial(leafHex, { qualityMode: q, opacity });
  const moundInst = new THREE.InstancedMesh(moundGeo, canopyMat, mounds.length);
  moundInst.name = 'HedgeFoliageMounds';
  moundInst.castShadow = allowShadows;
  moundInst.receiveShadow = allowShadows;

  const baseCol = new THREE.Color(0xffffff);
  const varCol = new THREE.Color();

  for (let i = 0; i < mounds.length; i++) {
    const m = mounds[i];
    dummy.position.set(m.x, m.y, m.z);
    dummy.rotation.set((rnd() - 0.5) * 0.08, m.yaw, (rnd() - 0.5) * 0.08);
    dummy.scale.set(m.rx * 2, m.ry, m.rz * 2);
    dummy.updateMatrix();
    moundInst.setMatrixAt(i, dummy.matrix);

    // Subtle organic bush-to-bush tonal variation (just like real garden shrubs!)
    const tint = 0.90 + rnd() * 0.22;
    varCol.copy(baseCol).multiplyScalar(tint);
    moundInst.setColorAt(i, varCol);
  }
  moundInst.instanceMatrix.needsUpdate = true;
  if (moundInst.instanceColor) moundInst.instanceColor.needsUpdate = true;
  targetGroup.add(moundInst);

  // 2. Outer Feathery Leaf-Tuft Sprigs (breaks up smooth edges so it NEVER looks like spheres or boxes!)
  const tuftsPerMound = q === 'lite' ? 0 : (q === 'standard' ? 6 : (q === 'high' ? 11 : 16));
  if (tuftsPerMound > 0) {
    const totalTufts = mounds.length * tuftsPerMound;
    const tuftGeo = getFeatheryLeafTuftGeometry(q);
    const tuftInst = new THREE.InstancedMesh(tuftGeo, canopyMat, totalTufts);
    tuftInst.name = 'HedgeOuterLeafTufts';
    tuftInst.castShadow = false;
    tuftInst.receiveShadow = allowShadows;

    let tIdx = 0;
    for (let i = 0; i < mounds.length; i++) {
      const m = mounds[i];
      for (let t = 0; t < tuftsPerMound; t++) {
        const az = (t / tuftsPerMound) * Math.PI * 2 + (rnd() - 0.5) * 0.65;
        const elevFrac = 0.24 + rnd() * 0.72; // Along flanks & crown
        const radialFactor = Math.sin(elevFrac * Math.PI * 0.88) * 0.88 + 0.14;
        const ox = Math.cos(az) * m.rx * radialFactor * 0.92;
        const oz = Math.sin(az) * m.rz * radialFactor * 0.92;
        const oy = m.y + m.ry * (elevFrac * 0.94);

        const sBase = Math.min(m.rx, m.rz, m.ry) * (0.72 + rnd() * 0.55);
        dummy.position.set(m.x + ox, oy, m.z + oz);
        dummy.rotation.set((rnd() - 0.5) * 0.7, az + rnd() * 0.8, (rnd() - 0.5) * 0.7);
        dummy.scale.set(sBase, sBase * (0.8 + rnd() * 0.4), sBase);
        dummy.updateMatrix();
        tuftInst.setMatrixAt(tIdx, dummy.matrix);

        const shootBright = 0.92 + elevFrac * 0.22 + (rnd() - 0.5) * 0.1;
        varCol.setRGB(shootBright * 1.02, shootBright * 1.06, shootBright * 0.88);
        tuftInst.setColorAt(tIdx, varCol);
        tIdx++;
      }
    }
    tuftInst.count = tIdx;
    tuftInst.instanceMatrix.needsUpdate = true;
    if (tuftInst.instanceColor) tuftInst.instanceColor.needsUpdate = true;
    targetGroup.add(tuftInst);
  }

  // 3. Gnarled Woody Base Stems peeking under the lower canopy (Standard / High / Ultra)
  if (q !== 'lite') {
    const stemsPerMound = q === 'ultra' ? 3 : 2;
    const stemGeo = getStemCylinderGeometry();
    const stemMat = new THREE.MeshLambertMaterial({
      color: 0x4a3525,
      transparent: opacity < 0.99,
      opacity
    });
    const stemInst = new THREE.InstancedMesh(stemGeo, stemMat, mounds.length * stemsPerMound);
    stemInst.name = 'HedgeWoodyStems';
    stemInst.castShadow = false;
    stemInst.receiveShadow = false;
    let sIdx = 0;
    for (let i = 0; i < mounds.length; i++) {
      const m = mounds[i];
      for (let s = 0; s < stemsPerMound; s++) {
        const ang = rnd() * Math.PI * 2;
        const offR = Math.min(m.rx, m.rz) * (0.12 + rnd() * 0.25);
        dummy.position.set(m.x + Math.cos(ang) * offR, m.y + 0.01, m.z + Math.sin(ang) * offR);
        dummy.rotation.set((rnd() - 0.5) * 0.36, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.36);
        dummy.scale.set(1, Math.max(0.18, m.ry * 0.42), 1);
        dummy.updateMatrix();
        stemInst.setMatrixAt(sIdx++, dummy.matrix);
      }
    }
    stemInst.count = sIdx;
    stemInst.instanceMatrix.needsUpdate = true;
    targetGroup.add(stemInst);
  }

  // 4. Delicate 5-Petal Flower Blossom Clusters (1 InstancedMesh)
  if (hasFlowers) {
    const flowersPerMound = q === 'lite' ? 4 : (q === 'standard' ? 7 : (q === 'high' ? 11 : 15));
    const flowerGeo = getFlowerClusterGeometry();
    const flowerMat = q === 'lite'
      ? new THREE.MeshLambertMaterial({
          color: flowerHex || '#f43f5e',
          vertexColors: true,
          transparent: opacity < 0.99,
          opacity
        })
      : new THREE.MeshStandardMaterial({
          color: flowerHex || '#f43f5e',
          roughness: 0.58,
          metalness: 0.0,
          vertexColors: true,
          transparent: opacity < 0.99,
          opacity
        });
    flowerMat.userData = { _preserveFoliageDetail: true };

    const flowerInst = new THREE.InstancedMesh(flowerGeo, flowerMat, mounds.length * flowersPerMound);
    flowerInst.name = 'HedgeFlowerBlossoms';
    flowerInst.castShadow = false;
    flowerInst.receiveShadow = false;

    const fCol = new THREE.Color();
    let fIdx = 0;
    for (let i = 0; i < mounds.length; i++) {
      const m = mounds[i];
      for (let f = 0; f < flowersPerMound; f++) {
        const az = rnd() * Math.PI * 2;
        const elevFrac = 0.38 + rnd() * 0.58; // Sunlit upper & side canopy
        const radial = Math.sin(elevFrac * Math.PI * 0.86) * 0.95 + 0.08;
        const fx = m.x + Math.cos(az) * m.rx * radial * 0.96;
        const fz = m.z + Math.sin(az) * m.rz * radial * 0.96;
        const fy = m.y + m.ry * (elevFrac * 0.97) + 0.015;

        // Orient flower cluster outward along surface normal!
        const outNormal = new THREE.Vector3(
          Math.cos(az) * radial,
          0.55 + elevFrac * 0.65,
          Math.sin(az) * radial
        ).normalize();
        dummy.position.set(fx, fy, fz);
        dummy.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), outNormal);
        dummy.rotateY(rnd() * Math.PI * 2);
        const fScale = (0.78 + rnd() * 0.55) * Math.max(0.75, Math.min(1.45, Math.min(m.rx, m.ry) * 1.6));
        dummy.scale.setScalar(fScale);
        dummy.updateMatrix();
        flowerInst.setMatrixAt(fIdx, dummy.matrix);

        const shade = 0.88 + rnd() * 0.24;
        fCol.setRGB(shade, shade, shade);
        flowerInst.setColorAt(fIdx, fCol);
        fIdx++;
      }
    }
    flowerInst.count = fIdx;
    flowerInst.instanceMatrix.needsUpdate = true;
    if (flowerInst.instanceColor) flowerInst.instanceColor.needsUpdate = true;
    targetGroup.add(flowerInst);
  }
}

/**
 * Populate a customizable Object3D ('flower-hedge') of ANY width × depth × height
 * (supports single round shrub OR stretched straight hedge wall of any length!).
 */
export function populateBoxHedge3DGroup(group, obj, { qualityMode = _activeFoliageQuality } = {}) {
  const q = qualityMode || 'standard';
  const w = Math.max(0.25, Number(obj.widthMeters) || 2.4);
  const d = Math.max(0.25, Number(obj.depthMeters) || 0.85);
  const h = Math.max(0.25, Number(obj.heightMeters) || 0.85);
  const opacity = typeof obj.opacity === 'number' ? Math.max(0.1, Math.min(1, obj.opacity)) : 1;
  const leafHex = obj.color || '#3a6b24';
  const flowerHex = obj.accentColor || '#f43f5e';
  const hasFlowers = obj.hasFlowers !== false && obj.hasArm !== false;
  const seed = hashStringSeed(obj.id || obj.name || 'hedge-box');
  const rnd = createSeededRand(seed);

  // Determine primary axis (X vs Z) so stretching in EITHER direction generates natural overlapping mounds!
  const alongX = w >= d;
  const lengthSpan = alongX ? w : d;
  const thickSpan = alongX ? d : w;

  // 1. Rounded Mulch / Dark Garden Soil Bed underneath
  const samples = [
    {
      pos: new THREE.Vector3(alongX ? -lengthSpan * 0.48 : 0, 0, alongX ? 0 : -lengthSpan * 0.48),
      right: alongX ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0),
      cumDist: 0
    },
    {
      pos: new THREE.Vector3(0, 0, 0),
      right: alongX ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0),
      cumDist: lengthSpan * 0.48
    },
    {
      pos: new THREE.Vector3(alongX ? lengthSpan * 0.48 : 0, 0, alongX ? 0 : lengthSpan * 0.48),
      right: alongX ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0),
      cumDist: lengthSpan * 0.96
    }
  ];
  const mulchGeo = buildRoundedMulchBedGeometry(samples, thickSpan * 0.46, 0.042);
  if (mulchGeo) {
    const mulchTex = getMulchSoilTexture('#3b281c', q);
    if (mulchTex) mulchTex.repeat.set(1, Math.max(1, lengthSpan * 0.8));
    const mulchMat = q === 'lite'
      ? new THREE.MeshLambertMaterial({ color: 0x3b281c })
      : new THREE.MeshStandardMaterial({
          color: mulchTex ? 0xffffff : 0x3b281c,
          map: mulchTex || null,
          roughness: 0.96,
          metalness: 0.0
        });
    mulchMat.userData = { _preserveFoliageDetail: true };
    const mulchMesh = new THREE.Mesh(mulchGeo, mulchMat);
    mulchMesh.name = 'HedgeSoilMulchBed';
    mulchMesh.receiveShadow = q !== 'lite';
    group.add(mulchMesh);
  }

  // 2. Overlapping Organic Foliage Mounds filling the w × d × h volume naturally
  const moundPitch = Math.max(0.32, thickSpan * 0.62);
  const count = Math.max(1, Math.round(lengthSpan / moundPitch));
  const mounds = [];

  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const usableLen = Math.max(0, lengthSpan - thickSpan * 0.72);
    const posAlong = (t - 0.5) * usableLen;
    const latJitter = count > 1 ? (rnd() - 0.5) * thickSpan * 0.12 : 0;
    // Slight natural arch/undulation so the top ridge feels living, not laser-cut flat
    const endSoften = count >= 3 && (i === 0 || i === count - 1) ? 0.90 : 1.0;
    const hVar = h * endSoften * (0.92 + rnd() * 0.14);
    const rMain = (thickSpan * 0.52) * (0.94 + rnd() * 0.14);
    const rAlong = count === 1
      ? (lengthSpan * 0.50)
      : Math.max(rMain * 0.92, (lengthSpan / count) * 0.74);

    mounds.push({
      x: alongX ? posAlong : latJitter,
      y: 0.015,
      z: alongX ? latJitter : posAlong,
      rx: alongX ? rAlong : rMain,
      ry: hVar,
      rz: alongX ? rMain : rAlong,
      yaw: rnd() * Math.PI * 2
    });
  }

  assembleOrganicHedgeInstances(group, mounds, {
    leafHex,
    flowerHex,
    hasFlowers,
    qualityMode: q,
    opacity,
    seed
  });

  group.userData.isFoliageHedge = true;
  group.userData.foliageQualityTier = q;
  return group;
}

/**
 * Create a freeform multi-point 3D Garden Hedge / Flowering Bush Row along any straight or curved path!
 * Supports vertex dragging, '+' node insertion, whole-path move, custom thickness/height, leaf/flower colors,
 * and automatic 4-tier quality scaling.
 */
export function create3DGardenHedgePathGroup(
  road,
  normToWorldFn,
  samplePathFn,
  interpolateSampleFn,
  isSelected = false,
  { isPreview = false, qualityMode = _activeFoliageQuality } = {}
) {
  const group = new THREE.Group();
  const q = qualityMode || 'standard';
  const elev = Math.max(0, Number(road?.elevationMeters) || 0);
  const bushWidth = Math.max(0.32, Math.min(2.6, Number(road?.widthMeters) || 0.80));
  const bushHeight = Math.max(0.30, Math.min(3.2, Number(road?.heightMeters) || 0.85));
  const spacingHint = Math.max(0.30, Math.min(2.4, Number(road?.slabLengthMeters) || 0.56));
  const hasFlowers = typeof road?.hasSlots === 'boolean'
    ? road.hasSlots
    : (String(road?.style || '') !== 'garden-hedge-green');
  const opacity = isPreview ? 0.68 : 1.0;

  const { controlWorldPts, samples, totalLength } = samplePathFn(road, normToWorldFn);
  if (controlWorldPts.length < 2 || samples.length < 2) return group;

  const leafHex = road?.slabColor || '#3a6b24';
  const flowerHex = road?.curbColor || '#f43f5e';
  const soilHex = road?.gravelColor || '#3b281c';
  const seed = hashStringSeed(road?.id || road?.name || 'garden-hedge-path');
  const rnd = createSeededRand(seed);

  // 1. Dark Garden Soil / Mulch Bed Ribbon with Fallen Leaves underneath the hedge row
  const mulchGeo = buildRoundedMulchBedGeometry(samples, bushWidth * 0.46, 0.045);
  if (mulchGeo) {
    const mulchTex = getMulchSoilTexture(soilHex, q);
    if (mulchTex) {
      mulchTex.repeat.set(1, Math.max(1, totalLength * 0.75));
    }
    const mulchMat = q === 'lite'
      ? new THREE.MeshLambertMaterial({
          color: soilHex,
          transparent: isPreview,
          opacity
        })
      : new THREE.MeshStandardMaterial({
          color: mulchTex ? 0xffffff : soilHex,
          map: mulchTex || null,
          roughness: 0.96,
          metalness: 0.0,
          transparent: isPreview,
          opacity
        });
    mulchMat.userData = { _preserveFoliageDetail: true };
    const mulchMesh = new THREE.Mesh(mulchGeo, mulchMat);
    mulchMesh.name = 'HedgeSoilMulchBed';
    mulchMesh.receiveShadow = q !== 'lite' && !isPreview;
    group.add(mulchMesh);
  }

  // 2. Overlapping Organic Foliage Mounds placed smoothly along the entire straight/curved path
  const effectiveStep = Math.max(0.28, Math.min(bushWidth * 0.66, spacingHint));
  const moundCount = Math.max(2, Math.ceil(totalLength / effectiveStep) + 1);
  const mounds = [];

  for (let i = 0; i < moundCount; i++) {
    const t = moundCount <= 1 ? 0 : i / (moundCount - 1);
    const dist = t * totalLength;
    const s = interpolateSampleFn(samples, dist) || samples[0];
    if (!s) continue;

    // Subtle alternating organic offset & size variation so the hedge looks hand-grown like the photo!
    const sideOffset = (rnd() - 0.5) * bushWidth * 0.11;
    const endTaper = moundCount >= 4 && (i === 0 || i === moundCount - 1) ? 0.88 : 1.0;
    const hVar = bushHeight * endTaper * (0.91 + rnd() * 0.16);
    const rCross = (bushWidth * 0.52) * endTaper * (0.93 + rnd() * 0.15);
    const rAlong = Math.max(rCross * 0.92, effectiveStep * 0.78);
    const pathYaw = Math.atan2(s.tangent.x, s.tangent.z);

    mounds.push({
      x: s.pos.x + s.right.x * sideOffset,
      y: elev + 0.015,
      z: s.pos.z + s.right.z * sideOffset,
      rx: rCross,
      ry: hVar,
      rz: rAlong,
      yaw: pathYaw + (rnd() - 0.5) * 0.55
    });
  }

  assembleOrganicHedgeInstances(group, mounds, {
    leafHex,
    flowerHex,
    hasFlowers,
    qualityMode: q,
    opacity,
    seed
  });

  group.traverse((child) => {
    child.userData.roadId = road.id;
  });
  group.userData.roadId = road.id;
  group.userData.isFence3D = true;
  group.userData.isFoliageHedge = true;
  group.userData.foliageQualityTier = q;
  group.userData.fenceStats = {
    pillarCount: 0,
    bayCount: mounds.length,
    totalLength: Number(totalLength.toFixed(2)),
    wallHeight: bushHeight,
    wallThickness: bushWidth,
    hasSlots: hasFlowers
  };

  // 3. Interactive Path Editing Handles when selected (identical UX to Pagar Tembok 3D!)
  if (isSelected && !isPreview) {
    const gizmoY = elev + bushHeight + 0.24;
    const linePts = samples.map((s) => new THREE.Vector3(s.pos.x, elev + bushHeight + 0.10, s.pos.z));
    const lineGeo = new THREE.BufferGeometry().setFromPoints(linePts);
    const lineMat = new THREE.LineBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.95 });
    const selLine = new THREE.Line(lineGeo, lineMat);
    selLine.userData.roadId = road.id;
    group.add(selLine);

    const nodeMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xeab308, emissiveIntensity: 0.65, roughness: 0.2 });
    const midMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.6, roughness: 0.2 });
    const moveMat = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.6, roughness: 0.2 });

    controlWorldPts.forEach((wp, idx) => {
      const nodeMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.22, 14), nodeMat);
      nodeMesh.position.set(wp.x, gizmoY, wp.z);
      nodeMesh.userData = { roadId: road.id, gizmoType: 'road-node', nodeIndex: idx };
      group.add(nodeMesh);

      if (idx < controlWorldPts.length - 1) {
        const nextWp = controlWorldPts[idx + 1];
        const midMesh = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), midMat);
        midMesh.position.set((wp.x + nextWp.x) * 0.5, gizmoY, (wp.z + nextWp.z) * 0.5);
        midMesh.userData = { roadId: road.id, gizmoType: 'road-insert-node', insertAfterIndex: idx };
        group.add(midMesh);
      }
    });

    const centerSample = interpolateSampleFn(samples, totalLength * 0.5) || samples[0];
    if (centerSample) {
      const movePad = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.34, 0.15, 8), moveMat);
      movePad.position.set(centerSample.pos.x, gizmoY + 0.20, centerSample.pos.z);
      movePad.userData = { roadId: road.id, gizmoType: 'road-move' };
      group.add(movePad);
    }
  }

  return group;
}
