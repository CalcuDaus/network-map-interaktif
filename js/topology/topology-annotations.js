/**
 * NetMap — Topology Canvas Annotations, Zones, Callouts, Notes, Background Grid, Title Block & Legend
 * Visual Paradigm-inspired customizable diagram layer strictly isolated to Mode Topologi.
 */

import { generateId } from '../utils/helpers.js';

export const TOPOLOGY_LABEL_V_POSITIONS = Object.freeze([
  'top-outside',
  'top-border',
  'top',
  'middle',
  'bottom',
  'bottom-border',
  'bottom-outside'
]);

export const TOPOLOGY_SWATCH_COLORS = Object.freeze([
  '#2563eb',
  '#0891b2',
  '#16a34a',
  '#ca8a04',
  '#ea580c',
  '#dc2626',
  '#7c3aed',
  '#db2777',
  '#475569',
  '#0f172a'
]);

export const ANNOTATION_PRESETS = Object.freeze({
  text: {
    label: 'Label Teks',
    kind: 'text',
    shapeVariant: 'plain',
    width: 170,
    height: 36,
    fillColor: '#2563eb',
    fillOpacity: 0,
    strokeColor: '#2563eb',
    strokeWidth: 0,
    strokeDash: [],
    textColor: '',
    fontSize: 14,
    fontWeight: '700',
    fontStyle: 'normal',
    textAlign: 'left',
    text: 'Label Jaringan',
    subtext: ''
  },
  'zone-vlan': {
    label: 'Zona VLAN',
    kind: 'zone',
    shapeVariant: 'header-box',
    width: 310,
    height: 205,
    fillColor: '#2563eb',
    fillOpacity: 0.08,
    strokeColor: '#2563eb',
    strokeWidth: 1.8,
    strokeDash: [6, 4],
    textColor: '',
    fontSize: 13,
    fontWeight: '700',
    fontStyle: 'normal',
    textAlign: 'left',
    text: 'VLAN 10 — Lab PPLG',
    subtext: '192.168.10.0/24'
  },
  'zone-building': {
    label: 'Area Gedung',
    kind: 'zone',
    shapeVariant: 'rounded',
    width: 340,
    height: 220,
    fillColor: '#16a34a',
    fillOpacity: 0.08,
    strokeColor: '#16a34a',
    strokeWidth: 2,
    strokeDash: [],
    textColor: '',
    fontSize: 13,
    fontWeight: '700',
    fontStyle: 'normal',
    textAlign: 'left',
    text: 'Gedung Utama',
    subtext: 'Lantai 1'
  },
  'zone-dmz': {
    label: 'Zona DMZ / Server',
    kind: 'zone',
    shapeVariant: 'dashed',
    width: 290,
    height: 195,
    fillColor: '#ea580c',
    fillOpacity: 0.09,
    strokeColor: '#ea580c',
    strokeWidth: 2,
    strokeDash: [8, 5],
    textColor: '',
    fontSize: 13,
    fontWeight: '700',
    fontStyle: 'normal',
    textAlign: 'left',
    text: 'Zona DMZ / Server',
    subtext: '10.10.0.0/24'
  },
  'zone-cloud': {
    label: 'Area Cloud / ISP',
    kind: 'zone',
    shapeVariant: 'cloud',
    width: 270,
    height: 170,
    fillColor: '#0891b2',
    fillOpacity: 0.11,
    strokeColor: '#0891b2',
    strokeWidth: 1.8,
    strokeDash: [],
    textColor: '',
    fontSize: 13,
    fontWeight: '700',
    fontStyle: 'normal',
    textAlign: 'center',
    text: 'Internet / ISP Cloud',
    subtext: 'WAN Public'
  },
  note: {
    label: 'Sticky Note',
    kind: 'note',
    shapeVariant: 'note',
    width: 196,
    height: 114,
    fillColor: '#fef08a',
    fillOpacity: 0.95,
    strokeColor: '#ca8a04',
    strokeWidth: 1.5,
    strokeDash: [],
    textColor: '#422006',
    fontSize: 12,
    fontWeight: '600',
    fontStyle: 'normal',
    textAlign: 'left',
    text: 'Catatan Topologi\n- Cek IP Gateway\n- Uji Ping antar VLAN',
    subtext: ''
  },
  callout: {
    label: 'Callout Berpanah',
    kind: 'callout',
    shapeVariant: 'pill',
    width: 186,
    height: 54,
    fillColor: '#7c3aed',
    fillOpacity: 0.14,
    strokeColor: '#7c3aed',
    strokeWidth: 1.7,
    strokeDash: [],
    textColor: '',
    fontSize: 12,
    fontWeight: '700',
    fontStyle: 'normal',
    textAlign: 'center',
    text: 'Gateway Utama',
    subtext: '192.168.1.1/24'
  },
  'shape-rect': {
    label: 'Kotak Bentuk',
    kind: 'shape',
    shapeVariant: 'rounded',
    width: 164,
    height: 76,
    fillColor: '#475569',
    fillOpacity: 0.12,
    strokeColor: '#475569',
    strokeWidth: 1.6,
    strokeDash: [],
    textColor: '',
    fontSize: 12,
    fontWeight: '700',
    fontStyle: 'normal',
    textAlign: 'center',
    text: 'Blok Sistem',
    subtext: ''
  },
  'shape-ellipse': {
    label: 'Elips / Badge',
    kind: 'shape',
    shapeVariant: 'ellipse',
    width: 158,
    height: 76,
    fillColor: '#0891b2',
    fillOpacity: 0.12,
    strokeColor: '#0891b2',
    strokeWidth: 1.6,
    strokeDash: [],
    textColor: '',
    fontSize: 12,
    fontWeight: '700',
    fontStyle: 'normal',
    textAlign: 'center',
    text: 'Segment LAN',
    subtext: ''
  }
});

/**
 * Convert a hex color string to rgba(...) safely.
 * @param {string} hex
 * @param {number} alpha
 * @returns {string}
 */
export function hexToRgba(hex, alpha = 1) {
  const safeAlpha = Math.max(0, Math.min(1, Number.isFinite(Number(alpha)) ? Number(alpha) : 1));
  if (!hex || typeof hex !== 'string') return `rgba(37, 99, 235, ${safeAlpha})`;
  const cleaned = hex.trim().replace(/^#/, '');
  let r = 37;
  let g = 99;
  let b = 235;
  if (cleaned.length === 3) {
    r = parseInt(cleaned[0] + cleaned[0], 16);
    g = parseInt(cleaned[1] + cleaned[1], 16);
    b = parseInt(cleaned[2] + cleaned[2], 16);
  } else if (cleaned.length === 6) {
    r = parseInt(cleaned.slice(0, 2), 16);
    g = parseInt(cleaned.slice(2, 4), 16);
    b = parseInt(cleaned.slice(4, 6), 16);
  } else {
    return hex;
  }
  if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) {
    return `rgba(37, 99, 235, ${safeAlpha})`;
  }
  return `rgba(${r}, ${g}, ${b}, ${safeAlpha})`;
}

/**
 * Determine whether an annotation belongs to the background/container layer
 * rendered and hit-tested behind devices & cables.
 * - `zone` and `shape` containers always sit behind devices (unless explicitly given zIndex >= 100)
 *   so devices placed inside rooms/boxes can always be selected and dragged freely.
 * - `text`, `note`, and `callout` default to foreground above devices, and move behind devices
 *   when sent to back (`zIndex < 0`).
 * @param {Object} anno
 */
export function isBackLayerAnnotation(anno) {
  if (!anno) return false;
  const z = Number(anno.zIndex);
  if (anno.kind === 'zone' || anno.kind === 'shape') {
    return !Number.isFinite(z) || z < 100;
  }
  return Number.isFinite(z) && z < 0;
}

/**
 * Create a fully normalized topology annotation object from a preset name or kind.
 * @param {string} [presetKey='text']
 * @param {Object} [overrides={}]
 * @returns {Object}
 */
export function createTopologyAnnotation(presetKey = 'text', overrides = {}) {
  const preset = ANNOTATION_PRESETS[presetKey] || ANNOTATION_PRESETS.text;
  const width = Math.max(48, Number(overrides.width) || preset.width);
  const height = Math.max(26, Number(overrides.height) || preset.height);
  const x = Number.isFinite(Number(overrides.x))
    ? Math.round(Number(overrides.x))
    : Math.round(-width * 0.5);
  const y = Number.isFinite(Number(overrides.y))
    ? Math.round(Number(overrides.y))
    : Math.round(-height * 0.5);

  const kind = overrides.kind || preset.kind;
  const defaultVAlign = kind === 'zone' || kind === 'note' ? 'top' : 'middle';
  const textVAlign = TOPOLOGY_LABEL_V_POSITIONS.includes(overrides.textVAlign)
    ? overrides.textVAlign
    : (TOPOLOGY_LABEL_V_POSITIONS.includes(preset.textVAlign) ? preset.textVAlign : defaultVAlign);
  const labelOffsetX = Math.max(-240, Math.min(240, Math.round(Number(overrides.labelOffsetX) || 0)));
  const labelOffsetY = Math.max(-240, Math.min(240, Math.round(Number(overrides.labelOffsetY) || 0)));
  let pointerTarget = overrides.pointerTarget ?? null;
  if (kind === 'callout' && !pointerTarget) {
    pointerTarget = {
      x: Math.round(x + width * 0.5),
      y: Math.round(y + height + 54)
    };
  }

  return {
    id: overrides.id || generateId('topo-anno'),
    kind,
    presetKey,
    x,
    y,
    width,
    height,
    rotation: Number(overrides.rotation) || 0,
    zIndex: Number.isFinite(Number(overrides.zIndex))
      ? Number(overrides.zIndex)
      : ((kind === 'zone' || kind === 'shape') ? 0 : 10),
    locked: Boolean(overrides.locked),
    text: typeof overrides.text === 'string' ? overrides.text : preset.text,
    subtext: typeof overrides.subtext === 'string' ? overrides.subtext : (preset.subtext || ''),
    shapeVariant: overrides.shapeVariant || preset.shapeVariant,
    fillColor: overrides.fillColor ?? preset.fillColor,
    fillOpacity: Number.isFinite(Number(overrides.fillOpacity)) ? Number(overrides.fillOpacity) : preset.fillOpacity,
    strokeColor: overrides.strokeColor ?? preset.strokeColor,
    strokeWidth: Number.isFinite(Number(overrides.strokeWidth)) ? Number(overrides.strokeWidth) : preset.strokeWidth,
    strokeDash: Array.isArray(overrides.strokeDash) ? [...overrides.strokeDash] : [...preset.strokeDash],
    textColor: typeof overrides.textColor === 'string' ? overrides.textColor : preset.textColor,
    fontSize: Math.max(9, Math.min(36, Number(overrides.fontSize) || preset.fontSize)),
    fontWeight: overrides.fontWeight || preset.fontWeight,
    fontStyle: overrides.fontStyle || preset.fontStyle || 'normal',
    textAlign: overrides.textAlign || preset.textAlign || 'left',
    textVAlign,
    labelOffsetX,
    labelOffsetY,
    pointerTarget
  };
}

/**
 * Compute bounding box metrics for an annotation.
 * @param {Object} anno
 */
export function getAnnotationBounds(anno) {
  const x = Number(anno?.x) || 0;
  const y = Number(anno?.y) || 0;
  const width = Math.max(40, Number(anno?.width) || 140);
  const height = Math.max(24, Number(anno?.height) || 36);
  return {
    x,
    y,
    width,
    height,
    cx: x + width * 0.5,
    cy: y + height * 0.5,
    right: x + width,
    bottom: y + height
  };
}

/**
 * Resolve world coordinates of a callout's pointer tip (supports gluing to a device node).
 * @param {Object} anno
 * @param {Map<string, {x:number, y:number}>} [devPosMap]
 * @returns {{x: number, y: number, gluedDeviceId: string|null}|null}
 */
export function resolveCalloutPointerWorld(anno, devPosMap = null) {
  if (!anno || anno.kind !== 'callout' || !anno.pointerTarget) return null;
  const pt = anno.pointerTarget;
  if (pt.deviceId && devPosMap?.has?.(pt.deviceId)) {
    const devPos = devPosMap.get(pt.deviceId);
    const b = getAnnotationBounds(anno);
    const dx = devPos.x - b.cx;
    const dy = devPos.y - b.cy;
    const dist = Math.hypot(dx, dy) || 1;
    const stopRadius = 34;
    return {
      x: devPos.x - (dx / dist) * Math.min(stopRadius, dist * 0.45),
      y: devPos.y - (dy / dist) * Math.min(stopRadius, dist * 0.45),
      gluedDeviceId: pt.deviceId
    };
  }
  if (Number.isFinite(Number(pt.x)) && Number.isFinite(Number(pt.y))) {
    return { x: Number(pt.x), y: Number(pt.y), gluedDeviceId: null };
  }
  return null;
}

/**
 * Compute the 8 resize handle positions (+ optional callout pointer handle) in world space.
 * @param {Object} anno
 * @param {Map<string, {x:number, y:number}>} [devPosMap]
 */
export function getAnnotationResizeHandles(anno, devPosMap = null) {
  const b = getAnnotationBounds(anno);
  const handles = [
    { id: 'nw', x: b.x, y: b.y, cursor: 'nwse-resize' },
    { id: 'n', x: b.cx, y: b.y, cursor: 'ns-resize' },
    { id: 'ne', x: b.right, y: b.y, cursor: 'nesw-resize' },
    { id: 'e', x: b.right, y: b.cy, cursor: 'ew-resize' },
    { id: 'se', x: b.right, y: b.bottom, cursor: 'nwse-resize' },
    { id: 's', x: b.cx, y: b.bottom, cursor: 'ns-resize' },
    { id: 'sw', x: b.x, y: b.bottom, cursor: 'nesw-resize' },
    { id: 'w', x: b.x, y: b.cy, cursor: 'ew-resize' }
  ];
  const tip = resolveCalloutPointerWorld(anno, devPosMap);
  if (tip) {
    handles.push({ id: 'pointer', x: tip.x, y: tip.y, cursor: 'crosshair' });
  }
  return handles;
}

/**
 * Hit-test the active annotation's resize or callout pointer handles.
 * @param {Object} anno
 * @param {number} wx
 * @param {number} wy
 * @param {number} [zoom=1]
 * @param {Map<string, {x:number, y:number}>} [devPosMap]
 */
export function hitTestAnnotationHandle(anno, wx, wy, zoom = 1, devPosMap = null) {
  if (!anno || anno.locked) return null;
  const hitR = Math.max(7, 10 / Math.max(0.25, zoom));
  const handles = getAnnotationResizeHandles(anno, devPosMap);
  // Test pointer handle first so callout dragging takes priority
  for (let i = handles.length - 1; i >= 0; i--) {
    const h = handles[i];
    if (Math.hypot(wx - h.x, wy - h.y) <= hitR) {
      return h;
    }
  }
  return null;
}

/**
 * Compute resized bounds when dragging one of the 8 handles.
 * @param {{x:number, y:number, width:number, height:number}} orig
 * @param {string} handleId
 * @param {number} dx
 * @param {number} dy
 * @param {{minW?: number, minH?: number, snapFn?: (v:number)=>number}} [opts]
 */
export function applyAnnotationResize(orig, handleId, dx, dy, { minW = 54, minH = 28, snapFn = null } = {}) {
  const snap = typeof snapFn === 'function' ? snapFn : (v) => Math.round(v);
  let left = orig.x;
  let right = orig.x + orig.width;
  let top = orig.y;
  let bottom = orig.y + orig.height;

  if (handleId.includes('w')) {
    left = Math.min(right - minW, snap(orig.x + dx));
  }
  if (handleId.includes('e')) {
    right = Math.max(left + minW, snap(orig.x + orig.width + dx));
  }
  if (handleId.includes('n')) {
    top = Math.min(bottom - minH, snap(orig.y + dy));
  }
  if (handleId.includes('s')) {
    bottom = Math.max(top + minH, snap(orig.y + orig.height + dy));
  }

  return {
    x: Math.round(left),
    y: Math.round(top),
    width: Math.max(minW, Math.round(right - left)),
    height: Math.max(minH, Math.round(bottom - top))
  };
}

/**
 * Sort annotations deterministically by zIndex then insertion order.
 * @param {Array<Object>} annotations
 */
export function sortAnnotationsByOrder(annotations = []) {
  return (Array.isArray(annotations) ? annotations : [])
    .map((a, idx) => ({ a, idx }))
    .sort((p, q) => {
      const dz = (Number(p.a.zIndex) || 0) - (Number(q.a.zIndex) || 0);
      return dz !== 0 ? dz : p.idx - q.idx;
    })
    .map((entry) => entry.a);
}

export function resolveAnnotationCanvasBg(canvasConfig = {}, isDark = false, themeTokens = {}) {
  const gridStyle = canvasConfig?.gridStyle || 'dots';
  const customBg = String(canvasConfig?.backgroundColor || '').trim();
  if (customBg) return customBg;
  if (gridStyle === 'blueprint') return isDark ? '#0a192f' : '#0f294a';
  return themeTokens.bgPrimary || (isDark ? '#0b1620' : '#e3edf0');
}

function estimateMonospaceOrSansWidth(str, fontSize) {
  return String(str ?? '').length * fontSize * 0.56;
}

function wrapTextWithMeasurer(text, maxWidth, measureFn) {
  const rawLines = String(text ?? '').split('\n');
  const out = [];
  rawLines.forEach((raw) => {
    if (!raw) {
      out.push('');
      return;
    }
    const words = raw.split(/\s+/);
    let line = words[0] || '';
    for (let i = 1; i < words.length; i++) {
      const candidate = `${line} ${words[i]}`;
      if (measureFn(candidate) <= maxWidth) {
        line = candidate;
      } else {
        out.push(line);
        line = words[i];
      }
    }
    out.push(line);
  });
  return out;
}

/**
 * Compute unified text anchor, vertical placement (inner top/middle/bottom, border straddle,
 * or outside top/bottom), custom X/Y offsets, border knockout pill rect, and inline editor rect.
 */
export function computeAnnotationTextLayout(anno, ctx = null) {
  const b = getAnnotationBounds(anno);
  const fontSize = Math.max(9, Math.min(36, Number(anno?.fontSize) || 13));
  const subFontSize = Math.max(9.5, fontSize - 2.5);
  const fontWeight = anno?.fontWeight || '700';
  const fontStyle = anno?.fontStyle === 'italic' ? 'italic ' : '';
  const defaultVAlign = anno?.kind === 'zone' || anno?.kind === 'note' ? 'top' : 'middle';
  const vAlign = TOPOLOGY_LABEL_V_POSITIONS.includes(anno?.textVAlign) ? anno.textVAlign : defaultVAlign;
  const align = anno?.textAlign || (anno?.kind === 'callout' || anno?.kind === 'shape' ? 'center' : 'left');
  const offsetX = Math.max(-240, Math.min(240, Math.round(Number(anno?.labelOffsetX) || 0)));
  const offsetY = Math.max(-240, Math.min(240, Math.round(Number(anno?.labelOffsetY) || 0)));

  const cornerRx = anno?.shapeVariant === 'pill' ? Math.min(24, b.height * 0.45) : (anno?.kind === 'zone' ? 14 : 10);
  const needsCornerInset = (anno?.shapeVariant === 'pill' || anno?.shapeVariant === 'ellipse')
    && ['top', 'bottom', 'top-border', 'bottom-border'].includes(vAlign)
    && align !== 'center';
  const padX = needsCornerInset
    ? Math.max(18, Math.min(b.width * 0.25, cornerRx * 0.78))
    : (anno?.shapeVariant === 'cloud' ? Math.max(16, b.width * 0.14) : 12);

  const isOutsideOrBorder = ['top-outside', 'top-border', 'bottom-border', 'bottom-outside'].includes(vAlign);
  const maxTextW = Math.max(36, (isOutsideOrBorder ? Math.max(b.width, 160) : b.width - padX * 2));
  const anchorX = (align === 'center' ? b.cx : (align === 'right' ? b.right - padX : b.x + padX)) + offsetX;

  const measureMain = (str) => {
    if (ctx) {
      ctx.font = `${fontStyle}${fontWeight} ${fontSize}px Poppins, sans-serif`;
      return ctx.measureText(str).width;
    }
    return estimateMonospaceOrSansWidth(str, fontSize);
  };
  const measureSub = (str) => {
    if (ctx) {
      ctx.font = `600 ${subFontSize}px ui-monospace, monospace`;
      return ctx.measureText(str).width;
    }
    return estimateMonospaceOrSansWidth(str, subFontSize);
  };

  const lines = anno?.kind === 'zone'
    ? String(anno?.text || '').split('\n')
    : wrapTextWithMeasurer(anno?.text || '', maxTextW, measureMain);
  const lineH = Math.round(fontSize * 1.32);
  const hasSub = Boolean(String(anno?.subtext || '').trim());
  const subGap = anno?.kind === 'zone' && anno?.shapeVariant === 'header-box' && vAlign === 'top' ? 12 : 3;
  const subH = hasSub ? Math.round(subFontSize * 1.32) : 0;
  const totalBlockH = lines.length * lineH + (hasSub ? subGap + subH : 0);

  let baseStartY;
  if (vAlign === 'top-outside') {
    baseStartY = b.y - totalBlockH - 8;
  } else if (vAlign === 'top-border') {
    baseStartY = b.y - totalBlockH * 0.5;
  } else if (vAlign === 'bottom-outside') {
    baseStartY = b.bottom + 8;
  } else if (vAlign === 'bottom-border') {
    baseStartY = b.bottom - totalBlockH * 0.5;
  } else if (vAlign === 'bottom') {
    const padB = anno?.shapeVariant === 'cloud' ? Math.max(14, b.height * 0.18) : 10;
    baseStartY = Math.max(b.y + 6, b.bottom - totalBlockH - padB);
  } else if (vAlign === 'top') {
    const padT = anno?.kind === 'zone' && anno?.shapeVariant === 'cloud'
      ? b.height * 0.24
      : (anno?.kind === 'note' ? 12 : 9);
    baseStartY = b.y + padT;
  } else {
    // 'middle'
    baseStartY = Math.max(b.y + 6, b.cy - totalBlockH * 0.5);
  }

  const startY = baseStartY + offsetY;
  const subY = (anno?.kind === 'zone' && anno?.shapeVariant === 'header-box' && vAlign === 'top' && !offsetY)
    ? b.y + 38
    : startY + lines.length * lineH + subGap;

  let maxMeasuredW = 28;
  lines.forEach((ln) => { maxMeasuredW = Math.max(maxMeasuredW, measureMain(ln)); });
  if (hasSub) maxMeasuredW = Math.max(maxMeasuredW, measureSub(anno.subtext));
  maxMeasuredW = Math.min(maxMeasuredW, maxTextW);

  const textLeft = align === 'center'
    ? anchorX - maxMeasuredW * 0.5
    : (align === 'right' ? anchorX - maxMeasuredW : anchorX);

  let borderPillRect = null;
  if (vAlign === 'top-border' || vAlign === 'bottom-border') {
    borderPillRect = {
      x: textLeft - 8,
      y: startY - 3,
      width: maxMeasuredW + 16,
      height: Math.max(18, totalBlockH + 6)
    };
  }

  const blockLeft = Math.min(textLeft - 8, b.x + 8);
  const editorW = Math.max(130, Math.min(b.width, maxMeasuredW + 44));
  const editorLeft = align === 'center'
    ? anchorX - editorW * 0.5
    : (align === 'right' ? anchorX - editorW + 8 : anchorX - 8);
  const editorRect = {
    x: editorLeft,
    y: startY - 6,
    width: Math.max(editorW, Math.min(b.width - 16, 180)),
    height: Math.max(32, totalBlockH + 14),
    textRect: { x: textLeft - 8, y: startY - 4, width: maxMeasuredW + 16, height: totalBlockH + 8, blockLeft }
  };

  return {
    bounds: b,
    align,
    vAlign,
    offsetX,
    offsetY,
    fontSize,
    subFontSize,
    fontWeight,
    fontStyle,
    maxTextW,
    anchorX,
    lines,
    lineH,
    subGap,
    hasSub,
    totalBlockH,
    startY,
    subY,
    borderPillRect,
    editorRect
  };
}

/**
 * Full bounding box enclosing the shape box AND any outside/border/offset label or callout pointer.
 */
export function getAnnotationFullBounds(anno, ctx = null) {
  const b = getAnnotationBounds(anno);
  const layout = computeAnnotationTextLayout(anno, ctx);
  const tr = layout.editorRect.textRect;
  let minX = Math.min(b.x, tr.x);
  let maxX = Math.max(b.right, tr.x + tr.width);
  let minY = Math.min(b.y, tr.y);
  let maxY = Math.max(b.bottom, tr.y + tr.height);
  if (anno?.kind === 'callout' && anno?.pointerTarget && Number.isFinite(Number(anno.pointerTarget.x))) {
    minX = Math.min(minX, anno.pointerTarget.x - 10);
    maxX = Math.max(maxX, anno.pointerTarget.x + 10);
    minY = Math.min(minY, anno.pointerTarget.y - 10);
    maxY = Math.max(maxY, anno.pointerTarget.y + 10);
  }
  return {
    x: minX,
    y: minY,
    right: maxX,
    bottom: maxY,
    width: Math.max(b.width, maxX - minX),
    height: Math.max(b.height, maxY - minY)
  };
}

/**
 * Hit-test annotations in reverse visual z-order.
 * @param {Array<Object>} annotations
 * @param {number} wx
 * @param {number} wy
 * @param {{ layer?: 'all'|'zones'|'foreground', padding?: number, skipLocked?: boolean }} [opts]
 * @returns {Object|null}
 */
export function hitTestAnnotations(annotations, wx, wy, { layer = 'all', padding = 4, skipLocked = false } = {}) {
  const ordered = sortAnnotationsByOrder(annotations);
  for (let i = ordered.length - 1; i >= 0; i--) {
    const a = ordered[i];
    if (!a) continue;
    const isBack = isBackLayerAnnotation(a);
    if (layer === 'zones' && !isBack) continue;
    if (layer === 'foreground' && isBack) continue;
    if (skipLocked && a.locked) continue;
    const b = getAnnotationBounds(a);

    // Transform pointer into local unrotated coords if rotated
    let lx = wx;
    let ly = wy;
    if (a.rotation) {
      const rad = -(Number(a.rotation) * Math.PI) / 180;
      const rx = wx - b.cx;
      const ry = wy - b.cy;
      lx = b.cx + rx * Math.cos(rad) - ry * Math.sin(rad);
      ly = b.cy + rx * Math.sin(rad) + ry * Math.cos(rad);
    }

    const inBody = lx >= b.x - padding
      && lx <= b.right + padding
      && ly >= b.y - padding
      && ly <= b.bottom + padding;
    if (inBody) return a;

    // Also allow clicking/double-clicking labels placed on the border, outside, or offset
    const tr = computeAnnotationTextLayout(a).editorRect.textRect;
    const inLabel = String(a.text || a.subtext || '').trim().length > 0
      && lx >= tr.x - padding
      && lx <= tr.x + tr.width + padding
      && ly >= tr.y - padding
      && ly <= tr.y + tr.height + padding;
    if (inLabel) return a;
  }
  return null;
}

/**
 * Smart Container detection: find all devices and annotations whose centers lie inside a Zone container.
 * @param {Object} zone
 * @param {Array<Object>} devices
 * @param {Array<Object>} annotations
 * @param {(dev:Object)=>{x:number, y:number}} getDevicePosFn
 * @returns {{ deviceIds: string[], annotationIds: string[] }}
 */
export function findItemsInsideZone(zone, devices = [], annotations = [], getDevicePosFn = null) {
  if (!zone || zone.kind !== 'zone') return { deviceIds: [], annotationIds: [] };
  const zb = getAnnotationBounds(zone);
  const zoneArea = zb.width * zb.height;
  const deviceIds = [];
  const annotationIds = [];

  (Array.isArray(devices) ? devices : []).forEach((dev) => {
    if (!dev || dev.layerVisible === false) return;
    const pos = typeof getDevicePosFn === 'function'
      ? getDevicePosFn(dev)
      : (dev.logicalPosition || { x: 0, y: 0 });
    if (pos.x >= zb.x && pos.x <= zb.right && pos.y >= zb.y && pos.y <= zb.bottom) {
      deviceIds.push(dev.id);
    }
  });

  (Array.isArray(annotations) ? annotations : []).forEach((anno) => {
    if (!anno || anno.id === zone.id || anno.locked) return;
    const ab = getAnnotationBounds(anno);
    if (anno.kind === 'zone') {
      // Only include strictly smaller nested zones fully contained inside this zone
      if (ab.width * ab.height >= zoneArea * 0.95) return;
      if (ab.x >= zb.x && ab.right <= zb.right && ab.y >= zb.y && ab.bottom <= zb.bottom) {
        annotationIds.push(anno.id);
      }
      return;
    }
    if (ab.cx >= zb.x && ab.cx <= zb.right && ab.cy >= zb.y && ab.cy <= zb.bottom) {
      annotationIds.push(anno.id);
    }
  });

  return { deviceIds, annotationIds };
}

/**
 * Draw the customizable background fill & world-space grid (dots / lines / blueprint / none).
 */
export function renderTopologyCanvasBackground(ctx, width, height, pan, zoom, canvasConfig, isDark, themeTokens = {}) {
  const gridStyle = canvasConfig?.gridStyle || 'dots';
  const gridSize = Math.max(8, Math.min(64, Number(canvasConfig?.gridSize) || 24));
  const customBg = String(canvasConfig?.backgroundColor || '').trim();

  let bgColor = customBg;
  if (!bgColor) {
    if (gridStyle === 'blueprint') {
      bgColor = isDark ? '#0a192f' : '#0f294a';
    } else {
      bgColor = themeTokens.bgPrimary || (isDark ? '#0b1620' : '#e3edf0');
    }
  }

  ctx.save();
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, width, height);

  if (gridStyle === 'none') {
    ctx.restore();
    return;
  }

  const worldLeft = (-width * 0.5 - pan.x) / zoom;
  const worldTop = (-height * 0.5 - pan.y) / zoom;
  const worldRight = worldLeft + width / zoom;
  const worldBottom = worldTop + height / zoom;

  // Keep screen grid spacing readable across zoom levels
  let step = gridSize;
  while (step * zoom < 12) step *= 2;

  const startX = Math.floor(worldLeft / step) * step;
  const startY = Math.floor(worldTop / step) * step;

  ctx.translate(width * 0.5 + pan.x, height * 0.5 + pan.y);
  ctx.scale(zoom, zoom);

  if (gridStyle === 'dots') {
    ctx.fillStyle = isDark ? 'rgba(154, 183, 193, 0.24)' : 'rgba(42, 83, 103, 0.22)';
    const dotR = Math.max(0.8, 1.15 / Math.sqrt(zoom));
    for (let x = startX; x <= worldRight; x += step) {
      for (let y = startY; y <= worldBottom; y += step) {
        ctx.beginPath();
        ctx.arc(x, y, dotR, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (gridStyle === 'lines' || gridStyle === 'blueprint') {
    const isBlueprint = gridStyle === 'blueprint';
    const minorColor = isBlueprint
      ? 'rgba(125, 211, 252, 0.14)'
      : (isDark ? 'rgba(148, 163, 184, 0.11)' : 'rgba(42, 83, 103, 0.11)');
    const majorColor = isBlueprint
      ? 'rgba(125, 211, 252, 0.30)'
      : (isDark ? 'rgba(148, 163, 184, 0.22)' : 'rgba(42, 83, 103, 0.22)');
    const majorEvery = step * 5;

    ctx.lineWidth = Math.max(0.6, 1 / zoom);
    ctx.beginPath();
    for (let x = startX; x <= worldRight; x += step) {
      if (Math.round(x) % majorEvery === 0) continue;
      ctx.moveTo(x, worldTop);
      ctx.lineTo(x, worldBottom);
    }
    for (let y = startY; y <= worldBottom; y += step) {
      if (Math.round(y) % majorEvery === 0) continue;
      ctx.moveTo(worldLeft, y);
      ctx.lineTo(worldRight, y);
    }
    ctx.strokeStyle = minorColor;
    ctx.stroke();

    ctx.lineWidth = Math.max(0.9, 1.25 / zoom);
    ctx.beginPath();
    for (let x = startX; x <= worldRight; x += step) {
      if (Math.round(x) % majorEvery !== 0) continue;
      ctx.moveTo(x, worldTop);
      ctx.lineTo(x, worldBottom);
    }
    for (let y = startY; y <= worldBottom; y += step) {
      if (Math.round(y) % majorEvery !== 0) continue;
      ctx.moveTo(worldLeft, y);
      ctx.lineTo(worldRight, y);
    }
    ctx.strokeStyle = majorColor;
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Draw a smooth cloud silhouette inside rectangle (x, y, w, h).
 */
export function traceCloudPath(ctx, x, y, w, h) {
  ctx.beginPath();
  ctx.moveTo(x + w * 0.24, y + h * 0.84);
  ctx.bezierCurveTo(x + w * 0.04, y + h * 0.84, x + w * 0.02, y + h * 0.50, x + w * 0.16, y + h * 0.44);
  ctx.bezierCurveTo(x + w * 0.14, y + h * 0.16, x + w * 0.40, y + h * 0.06, x + w * 0.54, y + h * 0.20);
  ctx.bezierCurveTo(x + w * 0.66, y + h * 0.04, x + w * 0.90, y + h * 0.18, x + w * 0.86, y + h * 0.42);
  ctx.bezierCurveTo(x + w * 1.00, y + h * 0.48, x + w * 0.98, y + h * 0.84, x + w * 0.78, y + h * 0.84);
  ctx.closePath();
}

function drawCalloutArrow(ctx, fromX, fromY, toX, toY, color, width) {
  const angle = Math.atan2(toY - fromY, toX - fromX);
  const headLen = Math.max(8, width * 5.2);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(1.5, width);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(fromX, fromY);
  ctx.lineTo(toX, toY);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(toX, toY);
  ctx.lineTo(toX - headLen * Math.cos(angle - 0.42), toY - headLen * Math.sin(angle - 0.42));
  ctx.lineTo(toX - headLen * Math.cos(angle + 0.42), toY - headLen * Math.sin(angle + 0.42));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function closestBorderPoint(b, tx, ty) {
  const dx = tx - b.cx;
  const dy = ty - b.cy;
  if (Math.abs(dx) < 1e-4 && Math.abs(dy) < 1e-4) return { x: b.cx, y: b.bottom };
  const hw = b.width * 0.5;
  const hh = b.height * 0.5;
  const scale = 1 / Math.max(Math.abs(dx) / hw, Math.abs(dy) / hh);
  return {
    x: b.cx + dx * scale,
    y: b.cy + dy * scale
  };
}

/**
 * Render topology annotations for either the 'zones' background layer or 'foreground' overlay layer.
 */
export function renderTopologyAnnotationsLayer(ctx, annotations, {
  layer = 'zones',
  selectedIds = [],
  devPosMap = null,
  zoom = 1,
  isDark = false,
  isBlueprint = false,
  themeTokens = {},
  canvasBgColor = '',
  editingId = null
} = {}) {
  const selectedSet = new Set(Array.isArray(selectedIds) ? selectedIds : []);
  const ordered = sortAnnotationsByOrder(annotations);
  const resolvedCanvasBg = canvasBgColor
    || (isBlueprint ? (isDark ? '#0a192f' : '#0f294a') : (themeTokens.bgPrimary || (isDark ? '#0b1620' : '#e3edf0')));
  const defaultText = isBlueprint
    ? '#e0f2fe'
    : (themeTokens.textPrimary || (isDark ? '#e3edf0' : '#0b1620'));
  const mutedText = isBlueprint
    ? 'rgba(186, 230, 253, 0.85)'
    : (isDark ? 'rgba(226, 232, 240, 0.78)' : 'rgba(30, 41, 59, 0.72)');

  ordered.forEach((anno) => {
    if (!anno) return;
    const isBack = isBackLayerAnnotation(anno);
    if (layer === 'zones' && !isBack) return;
    if (layer === 'foreground' && isBack) return;

    const b = getAnnotationBounds(anno);
    const isSelected = selectedSet.has(anno.id);
    const strokeColor = anno.strokeColor || '#2563eb';
    const fillColor = anno.fillColor || strokeColor;
    const fillOpacity = Number.isFinite(Number(anno.fillOpacity)) ? Number(anno.fillOpacity) : 0.1;
    const strokeWidth = Number.isFinite(Number(anno.strokeWidth)) ? Number(anno.strokeWidth) : 1.6;
    const strokeDash = Array.isArray(anno.strokeDash) ? anno.strokeDash : [];
    const textColor = anno.textColor || (anno.kind === 'note' ? '#422006' : defaultText);
    const fontSize = Math.max(9, Math.min(36, Number(anno.fontSize) || 13));
    const fontWeight = anno.fontWeight || '700';
    const fontStyle = anno.fontStyle === 'italic' ? 'italic ' : '';

    // Callout arrow tether drawn before the badge body
    if (anno.kind === 'callout') {
      const tip = resolveCalloutPointerWorld(anno, devPosMap);
      if (tip) {
        const anchor = closestBorderPoint(b, tip.x, tip.y);
        drawCalloutArrow(ctx, anchor.x, anchor.y, tip.x, tip.y, strokeColor, Math.max(1.6, strokeWidth));
      }
    }

    ctx.save();
    if (anno.rotation) {
      ctx.translate(b.cx, b.cy);
      ctx.rotate((Number(anno.rotation) * Math.PI) / 180);
      ctx.translate(-b.cx, -b.cy);
    }

    // 1. Body Shape
    if (anno.kind === 'zone') {
      const variant = anno.shapeVariant || 'rounded';
      if (variant === 'cloud') {
        traceCloudPath(ctx, b.x, b.y, b.width, b.height);
        if (fillOpacity > 0) {
          ctx.fillStyle = hexToRgba(fillColor, fillOpacity);
          ctx.fill();
        }
        if (strokeWidth > 0) {
          ctx.setLineDash(strokeDash);
          ctx.lineWidth = strokeWidth;
          ctx.strokeStyle = strokeColor;
          ctx.stroke();
          ctx.setLineDash([]);
        }
      } else {
        const radius = variant === 'pill' ? Math.min(28, b.height * 0.45) : 14;
        ctx.beginPath();
        ctx.roundRect(b.x, b.y, b.width, b.height, radius);
        if (fillOpacity > 0) {
          ctx.fillStyle = hexToRgba(fillColor, fillOpacity);
          ctx.fill();
        }
        if (variant === 'header-box') {
          const headerH = Math.min(32, b.height * 0.36);
          ctx.save();
          ctx.clip();
          ctx.fillStyle = hexToRgba(strokeColor, isDark ? 0.28 : 0.16);
          ctx.fillRect(b.x, b.y, b.width, headerH);
          ctx.beginPath();
          ctx.moveTo(b.x, b.y + headerH);
          ctx.lineTo(b.right, b.y + headerH);
          ctx.strokeStyle = hexToRgba(strokeColor, 0.42);
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.restore();
        }
        if (strokeWidth > 0) {
          ctx.beginPath();
          ctx.roundRect(b.x, b.y, b.width, b.height, radius);
          ctx.setLineDash(variant === 'dashed' && strokeDash.length === 0 ? [8, 5] : strokeDash);
          ctx.lineWidth = strokeWidth;
          ctx.strokeStyle = strokeColor;
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }
    } else if (anno.kind === 'note') {
      const fold = 16;
      ctx.save();
      ctx.shadowColor = isDark ? 'rgba(0,0,0,0.45)' : 'rgba(15,23,42,0.16)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 4;
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(b.right - fold, b.y);
      ctx.lineTo(b.right, b.y + fold);
      ctx.lineTo(b.right, b.bottom);
      ctx.lineTo(b.x, b.bottom);
      ctx.closePath();
      ctx.fillStyle = hexToRgba(fillColor, fillOpacity);
      ctx.fill();
      ctx.restore();

      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(b.right - fold, b.y);
      ctx.lineTo(b.right, b.y + fold);
      ctx.lineTo(b.right, b.bottom);
      ctx.lineTo(b.x, b.bottom);
      ctx.closePath();
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = Math.max(1, strokeWidth);
      ctx.stroke();

      // Corner fold flap
      ctx.beginPath();
      ctx.moveTo(b.right - fold, b.y);
      ctx.lineTo(b.right - fold, b.y + fold);
      ctx.lineTo(b.right, b.y + fold);
      ctx.closePath();
      ctx.fillStyle = hexToRgba(strokeColor, 0.25);
      ctx.fill();
      ctx.stroke();
    } else if (anno.kind === 'shape' && anno.shapeVariant === 'ellipse') {
      ctx.beginPath();
      ctx.ellipse(b.cx, b.cy, b.width * 0.5, b.height * 0.5, 0, 0, Math.PI * 2);
      if (fillOpacity > 0) {
        ctx.fillStyle = hexToRgba(fillColor, fillOpacity);
        ctx.fill();
      }
      if (strokeWidth > 0) {
        ctx.setLineDash(strokeDash);
        ctx.lineWidth = strokeWidth;
        ctx.strokeStyle = strokeColor;
        ctx.stroke();
        ctx.setLineDash([]);
      }
    } else {
      // 'text', 'callout', 'shape' (rounded/pill)
      const radius = anno.shapeVariant === 'pill' ? Math.min(24, b.height * 0.45) : 10;
      if (fillOpacity > 0 || strokeWidth > 0) {
        ctx.beginPath();
        ctx.roundRect(b.x, b.y, b.width, b.height, radius);
        if (fillOpacity > 0) {
          ctx.fillStyle = anno.kind === 'callout'
            ? (isDark ? 'rgba(15, 23, 42, 0.88)' : 'rgba(255, 255, 255, 0.94)')
            : hexToRgba(fillColor, fillOpacity);
          ctx.fill();
          if (anno.kind === 'callout') {
            ctx.fillStyle = hexToRgba(fillColor, fillOpacity);
            ctx.fill();
          }
        }
        if (strokeWidth > 0) {
          ctx.setLineDash(strokeDash);
          ctx.lineWidth = strokeWidth;
          ctx.strokeStyle = strokeColor;
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }
    }

    // 2. Text & Subtext (supports inner top/middle/bottom, border legend pill, outside top/bottom, and fine offsets)
    if (editingId !== anno.id) {
      const layout = computeAnnotationTextLayout(anno, ctx);
      if (layout.borderPillRect && String(anno.text || anno.subtext || '').trim()) {
        ctx.save();
        ctx.fillStyle = resolvedCanvasBg;
        ctx.beginPath();
        ctx.roundRect(
          layout.borderPillRect.x,
          layout.borderPillRect.y,
          layout.borderPillRect.width,
          layout.borderPillRect.height,
          6
        );
        ctx.fill();
        ctx.restore();
      }

      ctx.font = `${layout.fontStyle}${layout.fontWeight} ${layout.fontSize}px Poppins, sans-serif`;
      ctx.fillStyle = anno.kind === 'zone' && !anno.textColor ? strokeColor : textColor;
      ctx.textAlign = layout.align;
      ctx.textBaseline = 'top';

      layout.lines.forEach((line, idx) => {
        ctx.fillText(line, layout.anchorX, layout.startY + idx * layout.lineH, layout.maxTextW);
      });

      if (layout.hasSub) {
        ctx.font = `600 ${layout.subFontSize}px ui-monospace, monospace`;
        ctx.fillStyle = mutedText;
        ctx.fillText(anno.subtext, layout.anchorX, layout.subY, layout.maxTextW);
      }
    }

    // Lock indicator badge in top-right corner when locked
    if (anno.locked) {
      ctx.save();
      ctx.fillStyle = isDark ? 'rgba(15, 23, 42, 0.8)' : 'rgba(255, 255, 255, 0.9)';
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(b.right - 22, b.y + 5, 16, 15, 4);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 1.3;
      ctx.strokeRect(b.right - 17.5, b.y + 11.5, 7, 5.5);
      ctx.beginPath();
      ctx.arc(b.right - 14, b.y + 11.5, 2.5, Math.PI, 0);
      ctx.stroke();
      ctx.restore();
    }

    // 3. Selection Frame & 8 Resize Handles
    if (isSelected) {
      const selColor = themeTokens.accentPrimary || '#2563eb';
      ctx.save();
      ctx.strokeStyle = selColor;
      ctx.lineWidth = Math.max(1.2, 1.6 / zoom);
      ctx.setLineDash([5 / zoom, 4 / zoom]);
      ctx.strokeRect(b.x - 2, b.y - 2, b.width + 4, b.height + 4);
      ctx.setLineDash([]);

      if (!anno.locked && selectedSet.size === 1) {
        const hs = Math.max(5.5, 7 / zoom);
        const handles = getAnnotationResizeHandles(anno, devPosMap);
        handles.forEach((h) => {
          if (h.id === 'pointer') {
            // Distinct diamond handle at callout arrow tip
            ctx.save();
            ctx.translate(h.x, h.y);
            ctx.rotate(Math.PI / 4);
            ctx.fillStyle = '#f59e0b';
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = Math.max(1.2, 1.5 / zoom);
            ctx.fillRect(-hs * 0.65, -hs * 0.65, hs * 1.3, hs * 1.3);
            ctx.strokeRect(-hs * 0.65, -hs * 0.65, hs * 1.3, hs * 1.3);
            ctx.restore();
          } else {
            ctx.fillStyle = '#ffffff';
            ctx.strokeStyle = selColor;
            ctx.lineWidth = Math.max(1.2, 1.5 / zoom);
            ctx.fillRect(h.x - hs * 0.5, h.y - hs * 0.5, hs, hs);
            ctx.strokeRect(h.x - hs * 0.5, h.y - hs * 0.5, hs, hs);
          }
        });
      }
      ctx.restore();
    }

    ctx.restore();
  });
}

/**
 * Render screen-space Title Block (top-left) when enabled.
 */
export function renderTopologyTitleBlock(ctx, canvasConfig, viewportWidth, viewportHeight, isDark, themeTokens = {}) {
  if (!canvasConfig?.showTitleBlock) return;
  const title = String(canvasConfig.titleText || 'Topologi Jaringan').trim() || 'Topologi Jaringan';
  const subtitle = String(canvasConfig.subtitleText || '').trim();
  const isBlueprint = canvasConfig.gridStyle === 'blueprint';

  ctx.save();
  ctx.font = '700 14px Poppins, sans-serif';
  const titleW = ctx.measureText(title).width;
  ctx.font = '500 10.5px Poppins, sans-serif';
  const subW = subtitle ? ctx.measureText(subtitle).width : 0;
  const boxW = Math.min(Math.max(170, Math.max(titleW, subW) + 28), Math.max(180, viewportWidth - 32));
  const boxH = subtitle ? 52 : 36;
  const x = 14;
  const y = 62;

  ctx.fillStyle = isBlueprint
    ? 'rgba(15, 41, 74, 0.88)'
    : (isDark ? 'rgba(15, 27, 38, 0.88)' : 'rgba(255, 255, 255, 0.90)');
  ctx.strokeStyle = isBlueprint
    ? 'rgba(125, 211, 252, 0.5)'
    : (themeTokens.borderColor || (isDark ? 'rgba(154,183,193,0.35)' : 'rgba(42,83,103,0.28)'));
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(x, y, boxW, boxH, 10);
  ctx.fill();
  ctx.stroke();

  // Accent bar
  ctx.fillStyle = isBlueprint ? '#38bdf8' : (themeTokens.accentPrimary || '#2563eb');
  ctx.beginPath();
  ctx.roundRect(x + 4, y + 6, 4, boxH - 12, 2);
  ctx.fill();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = '700 13.5px Poppins, sans-serif';
  ctx.fillStyle = isBlueprint ? '#f0f9ff' : (themeTokens.textPrimary || (isDark ? '#e3edf0' : '#0b1620'));
  ctx.fillText(title, x + 15, y + 8, boxW - 24);

  if (subtitle) {
    ctx.font = '500 10.5px Poppins, sans-serif';
    ctx.fillStyle = isBlueprint ? 'rgba(186, 230, 253, 0.85)' : (isDark ? '#94a3b8' : '#475569');
    ctx.fillText(subtitle, x + 15, y + 29, boxW - 24);
  }
  ctx.restore();
}

/**
 * Render screen-space automatic Legend card (bottom-right) showing active cable types & link status dots.
 */
export function renderTopologyLegend(ctx, cables = [], canvasConfig, viewportWidth, viewportHeight, isDark, themeTokens = {}) {
  if (!canvasConfig?.showLegend) return;
  const isBlueprint = canvasConfig.gridStyle === 'blueprint';

  const mediaMap = new Map();
  (Array.isArray(cables) ? cables : []).forEach((c) => {
    const cat = c.cableCategory || c.type || 'cat6';
    if (mediaMap.has(cat)) return;
    const labelMap = {
      'utp-straight': { label: 'UTP Straight', color: '#2563eb', dash: [] },
      'utp-cross': { label: 'UTP Crossover', color: '#0891b2', dash: [6, 3] },
      cat6: { label: 'UTP Cat6', color: '#2563eb', dash: [] },
      cat5e: { label: 'UTP Cat5e', color: '#3b82f6', dash: [] },
      'fiber-sm': { label: 'Fiber Single-Mode', color: '#f59e0b', dash: [] },
      'fiber-mm': { label: 'Fiber Multi-Mode', color: '#f97316', dash: [6, 3] },
      'wireless-link': { label: 'Wireless Wi-Fi', color: '#06b6d4', dash: [4, 4] },
      'cellular-5g': { label: '5G NR / BTS', color: '#8b5cf6', dash: [4, 4] },
      'cellular-4g': { label: '4G LTE / BTS', color: '#a855f7', dash: [4, 4] }
    };
    const info = labelMap[cat] || { label: String(cat).toUpperCase(), color: c.customColor || '#2563eb', dash: [] };
    mediaMap.set(cat, {
      label: info.label,
      color: c.topologyStyle?.color || c.customColor || info.color,
      dash: info.dash
    });
  });

  const mediaItems = Array.from(mediaMap.values()).slice(0, 6);
  const statusItems = [
    { label: 'Link Up', color: '#22c55e' },
    { label: 'Warning / VLAN', color: '#f59e0b' },
    { label: 'Link Down / Off', color: '#ef4444' }
  ];

  const boxW = 186;
  const rowH = 17;
  const boxH = 30 + (mediaItems.length > 0 ? mediaItems.length * rowH + 10 : 0) + statusItems.length * rowH + 10;
  const x = Math.max(12, viewportWidth - boxW - 14);
  const y = Math.max(66, viewportHeight - boxH - 16);

  ctx.save();
  ctx.fillStyle = isBlueprint
    ? 'rgba(15, 41, 74, 0.90)'
    : (isDark ? 'rgba(15, 27, 38, 0.90)' : 'rgba(255, 255, 255, 0.92)');
  ctx.strokeStyle = isBlueprint
    ? 'rgba(125, 211, 252, 0.45)'
    : (themeTokens.borderColor || (isDark ? 'rgba(154,183,193,0.35)' : 'rgba(42,83,103,0.28)'));
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(x, y, boxW, boxH, 10);
  ctx.fill();
  ctx.stroke();

  const textCol = isBlueprint ? '#f0f9ff' : (themeTokens.textPrimary || (isDark ? '#e3edf0' : '#0b1620'));
  let curY = y + 12;
  ctx.font = '700 10.5px Poppins, sans-serif';
  ctx.fillStyle = textCol;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('LEGENDA TOPOLOGI', x + 12, curY);
  curY += 16;

  ctx.font = '500 10px Poppins, sans-serif';
  mediaItems.forEach((item) => {
    ctx.save();
    ctx.beginPath();
    if (item.dash.length > 0) ctx.setLineDash(item.dash);
    ctx.moveTo(x + 12, curY);
    ctx.lineTo(x + 34, curY);
    ctx.strokeStyle = item.color;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = textCol;
    ctx.fillText(item.label, x + 42, curY);
    curY += rowH;
  });

  if (mediaItems.length > 0) {
    ctx.beginPath();
    ctx.moveTo(x + 10, curY - 4);
    ctx.lineTo(x + boxW - 10, curY - 4);
    ctx.strokeStyle = isDark || isBlueprint ? 'rgba(148,163,184,0.24)' : 'rgba(15,23,42,0.12)';
    ctx.lineWidth = 1;
    ctx.stroke();
    curY += 6;
  }

  statusItems.forEach((st) => {
    ctx.beginPath();
    ctx.arc(x + 22, curY, 4.2, 0, Math.PI * 2);
    ctx.fillStyle = st.color;
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.fillStyle = textCol;
    ctx.fillText(st.label, x + 42, curY);
    curY += rowH;
  });

  ctx.restore();
}
