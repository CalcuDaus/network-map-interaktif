/**
 * NetMap — Topology Canvas High-Res PNG & Vector SVG Exporter
 * Exports the entire logical topology (background grid, zones, custom connectors, devices,
 * labels, callouts, notes, title block, and legend) cleanly cropped to content bounds.
 */

import { DEVICE_CATEGORIES } from '../devices/device-library.js';
import { getCableDefByCategory } from '../connections/cable-library.js';
import {
  getAnnotationBounds,
  hexToRgba,
  resolveCalloutPointerWorld,
  sortAnnotationsByOrder
} from './topology-annotations.js';
import {
  computeConnectorGeometry,
  computeParallelCableOffsets,
  resolveCableDash
} from './topology-connectors.js';

function escXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Compute world-space content bounding box enclosing all devices and annotations.
 * @param {Array<Object>} devices
 * @param {Array<Object>} annotations
 * @param {(dev:Object)=>{x:number, y:number}} getDevicePosFn
 * @param {number} [padding=84]
 */
export function computeTopologyContentBounds(devices = [], annotations = [], getDevicePosFn = null, padding = 84) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  const include = (x0, y0, x1, y1) => {
    if (x0 < minX) minX = x0;
    if (y0 < minY) minY = y0;
    if (x1 > maxX) maxX = x1;
    if (y1 > maxY) maxY = y1;
  };

  (Array.isArray(devices) ? devices : []).forEach((dev) => {
    if (!dev || dev.layerVisible === false) return;
    const p = typeof getDevicePosFn === 'function' ? getDevicePosFn(dev) : (dev.logicalPosition || { x: 0, y: 0 });
    const scale = Math.max(0.75, Math.min(1.5, Number(dev.topologyStyle?.scale) || 1));
    const padX = Math.max(68, 56 * scale);
    const padY = Math.max(68, 62 * scale);
    include(p.x - padX, p.y - padY, p.x + padX, p.y + padY + 18);
  });

  (Array.isArray(annotations) ? annotations : []).forEach((anno) => {
    if (!anno) return;
    const b = getAnnotationBounds(anno);
    include(b.x, b.y, b.right, b.bottom);
    if (anno.kind === 'callout' && anno.pointerTarget && Number.isFinite(Number(anno.pointerTarget.x))) {
      include(anno.pointerTarget.x - 10, anno.pointerTarget.y - 10, anno.pointerTarget.x + 10, anno.pointerTarget.y + 10);
    }
  });

  if (!Number.isFinite(minX)) {
    return { minX: -400, minY: -260, maxX: 400, maxY: 260, width: 800, height: 520 };
  }

  minX = Math.floor(minX - padding);
  minY = Math.floor(minY - padding);
  maxX = Math.ceil(maxX + padding);
  maxY = Math.ceil(maxY + padding);
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: Math.max(480, maxX - minX),
    height: Math.max(340, maxY - minY)
  };
}

function buildCloudSvgPath(x, y, w, h) {
  return [
    `M ${(x + w * 0.24).toFixed(1)} ${(y + h * 0.84).toFixed(1)}`,
    `C ${(x + w * 0.04).toFixed(1)} ${(y + h * 0.84).toFixed(1)}, ${(x + w * 0.02).toFixed(1)} ${(y + h * 0.50).toFixed(1)}, ${(x + w * 0.16).toFixed(1)} ${(y + h * 0.44).toFixed(1)}`,
    `C ${(x + w * 0.14).toFixed(1)} ${(y + h * 0.16).toFixed(1)}, ${(x + w * 0.40).toFixed(1)} ${(y + h * 0.06).toFixed(1)}, ${(x + w * 0.54).toFixed(1)} ${(y + h * 0.20).toFixed(1)}`,
    `C ${(x + w * 0.66).toFixed(1)} ${(y + h * 0.04).toFixed(1)}, ${(x + w * 0.90).toFixed(1)} ${(y + h * 0.18).toFixed(1)}, ${(x + w * 0.86).toFixed(1)} ${(y + h * 0.42).toFixed(1)}`,
    `C ${(x + w * 1.00).toFixed(1)} ${(y + h * 0.48).toFixed(1)}, ${(x + w * 0.98).toFixed(1)} ${(y + h * 0.84).toFixed(1)}, ${(x + w * 0.78).toFixed(1)} ${(y + h * 0.84).toFixed(1)}`,
    'Z'
  ].join(' ');
}

function buildSvgArrowhead(x, y, angle, kind, color, lineWidth) {
  if (!kind || kind === 'none') return '';
  if (kind === 'dot') {
    const r = Math.max(4, lineWidth * 1.6);
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="${escXml(color)}"/>`;
  }
  const len = Math.max(9, lineWidth * 3.8);
  const p1x = x - len * Math.cos(angle - 0.44);
  const p1y = y - len * Math.sin(angle - 0.44);
  const p2x = x - len * Math.cos(angle + 0.44);
  const p2y = y - len * Math.sin(angle + 0.44);
  return `<polygon points="${x.toFixed(1)},${y.toFixed(1)} ${p1x.toFixed(1)},${p1y.toFixed(1)} ${p2x.toFixed(1)},${p2y.toFixed(1)}" fill="${escXml(color)}"/>`;
}

function buildSvgAnnotation(anno, devPosMap, { defaultText, mutedText, isDark }) {
  const b = getAnnotationBounds(anno);
  const strokeColor = anno.strokeColor || '#2563eb';
  const fillColor = anno.fillColor || strokeColor;
  const fillOpacity = Number.isFinite(Number(anno.fillOpacity)) ? Number(anno.fillOpacity) : 0.1;
  const strokeWidth = Number.isFinite(Number(anno.strokeWidth)) ? Number(anno.strokeWidth) : 1.6;
  const dashAttr = Array.isArray(anno.strokeDash) && anno.strokeDash.length > 0
    ? ` stroke-dasharray="${anno.strokeDash.join(',')}"`
    : (anno.shapeVariant === 'dashed' ? ' stroke-dasharray="8,5"' : '');
  const textColor = anno.textColor || (anno.kind === 'note' ? '#422006' : (anno.kind === 'zone' ? strokeColor : defaultText));
  const fontSize = Math.max(9, Math.min(36, Number(anno.fontSize) || 13));
  const fontWeight = anno.fontWeight || '700';
  const fontStyle = anno.fontStyle === 'italic' ? ' font-style="italic"' : '';
  const align = anno.textAlign || (anno.kind === 'callout' || anno.kind === 'shape' ? 'center' : 'left');
  const svgAnchor = align === 'center' ? 'middle' : (align === 'right' ? 'end' : 'start');
  const padX = 12;
  const textX = align === 'center' ? b.cx : (align === 'right' ? b.right - padX : b.x + padX);

  const parts = [];
  if (anno.kind === 'callout') {
    const tip = resolveCalloutPointerWorld(anno, devPosMap);
    if (tip) {
      const ang = Math.atan2(tip.y - b.cy, tip.x - b.cx);
      parts.push(`<line x1="${b.cx.toFixed(1)}" y1="${b.cy.toFixed(1)}" x2="${tip.x.toFixed(1)}" y2="${tip.y.toFixed(1)}" stroke="${escXml(strokeColor)}" stroke-width="${Math.max(1.6, strokeWidth)}"/>`);
      parts.push(buildSvgArrowhead(tip.x, tip.y, ang, 'arrow', strokeColor, Math.max(1.6, strokeWidth)));
    }
  }

  const rotAttr = anno.rotation ? ` transform="rotate(${Number(anno.rotation)} ${b.cx.toFixed(1)} ${b.cy.toFixed(1)})"` : '';
  const bodyParts = [];

  if (anno.kind === 'zone' && anno.shapeVariant === 'cloud') {
    bodyParts.push(`<path d="${buildCloudSvgPath(b.x, b.y, b.width, b.height)}" fill="${escXml(hexToRgba(fillColor, fillOpacity))}" stroke="${escXml(strokeColor)}" stroke-width="${strokeWidth}"${dashAttr}/>`);
  } else if (anno.kind === 'note') {
    const fold = 16;
    const pts = `${b.x},${b.y} ${b.right - fold},${b.y} ${b.right},${b.y + fold} ${b.right},${b.bottom} ${b.x},${b.bottom}`;
    bodyParts.push(`<polygon points="${pts}" fill="${escXml(hexToRgba(fillColor, fillOpacity))}" stroke="${escXml(strokeColor)}" stroke-width="${Math.max(1, strokeWidth)}"/>`);
    bodyParts.push(`<polygon points="${b.right - fold},${b.y} ${b.right - fold},${b.y + fold} ${b.right},${b.y + fold}" fill="${escXml(hexToRgba(strokeColor, 0.25))}" stroke="${escXml(strokeColor)}" stroke-width="1"/>`);
  } else if (anno.kind === 'shape' && anno.shapeVariant === 'ellipse') {
    bodyParts.push(`<ellipse cx="${b.cx.toFixed(1)}" cy="${b.cy.toFixed(1)}" rx="${(b.width * 0.5).toFixed(1)}" ry="${(b.height * 0.5).toFixed(1)}" fill="${escXml(hexToRgba(fillColor, fillOpacity))}" stroke="${escXml(strokeColor)}" stroke-width="${strokeWidth}"${dashAttr}/>`);
  } else if (fillOpacity > 0 || strokeWidth > 0) {
    const rx = anno.shapeVariant === 'pill' ? Math.min(24, b.height * 0.45) : (anno.kind === 'zone' ? 14 : 10);
    const baseFill = anno.kind === 'callout'
      ? (isDark ? 'rgba(15,23,42,0.92)' : 'rgba(255,255,255,0.95)')
      : hexToRgba(fillColor, fillOpacity);
    bodyParts.push(`<rect x="${b.x}" y="${b.y}" width="${b.width}" height="${b.height}" rx="${rx}" fill="${escXml(baseFill)}" stroke="${escXml(strokeColor)}" stroke-width="${strokeWidth}"${dashAttr}/>`);
    if (anno.kind === 'callout' && fillOpacity > 0) {
      bodyParts.push(`<rect x="${b.x}" y="${b.y}" width="${b.width}" height="${b.height}" rx="${rx}" fill="${escXml(hexToRgba(fillColor, fillOpacity))}"/>`);
    }
    if (anno.kind === 'zone' && anno.shapeVariant === 'header-box') {
      const headerH = Math.min(32, b.height * 0.36);
      bodyParts.push(`<rect x="${b.x}" y="${b.y}" width="${b.width}" height="${headerH}" rx="${rx}" fill="${escXml(hexToRgba(strokeColor, isDark ? 0.28 : 0.16))}"/>`);
    }
  }

  const lines = String(anno.text || '').split('\n');
  const lineH = Math.round(fontSize * 1.32);
  let startY = anno.kind === 'zone'
    ? (anno.shapeVariant === 'cloud' ? b.y + b.height * 0.26 + fontSize : b.y + 8 + fontSize)
    : (anno.kind === 'note' ? b.y + 12 + fontSize : b.cy - ((lines.length - 1) * lineH) * 0.5 + fontSize * 0.35);

  lines.forEach((line, idx) => {
    bodyParts.push(`<text x="${textX.toFixed(1)}" y="${(startY + idx * lineH).toFixed(1)}" text-anchor="${svgAnchor}" font-family="Poppins, Segoe UI, sans-serif" font-size="${fontSize}" font-weight="${escXml(fontWeight)}"${fontStyle} fill="${escXml(textColor)}">${escXml(line)}</text>`);
  });

  if (anno.subtext) {
    const subY = anno.kind === 'zone' && anno.shapeVariant === 'header-box'
      ? b.y + 50
      : startY + lines.length * lineH + 2;
    bodyParts.push(`<text x="${textX.toFixed(1)}" y="${subY.toFixed(1)}" text-anchor="${svgAnchor}" font-family="Consolas, monospace" font-size="${Math.max(9.5, fontSize - 2.5)}" font-weight="600" fill="${escXml(mutedText)}">${escXml(anno.subtext)}</text>`);
  }

  parts.push(`<g${rotAttr}>${bodyParts.join('')}</g>`);
  return parts.join('\n');
}

/**
 * Build a complete standalone Vector SVG string for the current Topology Diagram.
 */
export function buildTopologySvgString({
  devices = [],
  cables = [],
  annotations = [],
  canvasConfig = {},
  getDevicePosFn = null,
  isDark = false,
  themeTokens = {},
  showPortLabels = true
} = {}) {
  const bounds = computeTopologyContentBounds(devices, annotations, getDevicePosFn, 88);
  const gridStyle = canvasConfig?.gridStyle || 'dots';
  const gridSize = Math.max(8, Math.min(64, Number(canvasConfig?.gridSize) || 24));
  const isBlueprint = gridStyle === 'blueprint';
  const bgColor = String(canvasConfig?.backgroundColor || '').trim()
    || (isBlueprint ? (isDark ? '#0a192f' : '#0f294a') : (themeTokens.bgPrimary || (isDark ? '#0b1620' : '#e3edf0')));
  const defaultText = isBlueprint ? '#e0f2fe' : (themeTokens.textPrimary || (isDark ? '#e3edf0' : '#0b1620'));
  const mutedText = isBlueprint ? 'rgba(186,230,253,0.85)' : (isDark ? '#94a3b8' : '#475569');

  const devPosMap = new Map();
  const devById = new Map();
  devices.forEach((d) => {
    if (!d) return;
    devById.set(d.id, d);
    devPosMap.set(d.id, typeof getDevicePosFn === 'function' ? getDevicePosFn(d) : (d.logicalPosition || { x: 0, y: 0 }));
  });

  // Grid SVG pattern
  let defs = '';
  let gridRect = '';
  if (gridStyle === 'dots') {
    const dotCol = isDark ? 'rgba(154,183,193,0.24)' : 'rgba(42,83,103,0.22)';
    defs = `<pattern id="topo-grid" width="${gridSize}" height="${gridSize}" patternUnits="userSpaceOnUse"><circle cx="${gridSize / 2}" cy="${gridSize / 2}" r="1.2" fill="${dotCol}"/></pattern>`;
    gridRect = `<rect x="${bounds.minX}" y="${bounds.minY}" width="${bounds.width}" height="${bounds.height}" fill="url(#topo-grid)"/>`;
  } else if (gridStyle === 'lines' || gridStyle === 'blueprint') {
    const lineCol = isBlueprint ? 'rgba(125,211,252,0.18)' : (isDark ? 'rgba(148,163,184,0.14)' : 'rgba(42,83,103,0.14)');
    defs = `<pattern id="topo-grid" width="${gridSize}" height="${gridSize}" patternUnits="userSpaceOnUse"><path d="M ${gridSize} 0 L 0 0 0 ${gridSize}" fill="none" stroke="${lineCol}" stroke-width="1"/></pattern>`;
    gridRect = `<rect x="${bounds.minX}" y="${bounds.minY}" width="${bounds.width}" height="${bounds.height}" fill="url(#topo-grid)"/>`;
  }

  const orderedAnnos = sortAnnotationsByOrder(annotations);
  const zoneSvg = orderedAnnos
    .filter((a) => a.kind === 'zone')
    .map((a) => buildSvgAnnotation(a, devPosMap, { defaultText, mutedText, isDark }))
    .join('\n');

  // Cables
  const offsets = computeParallelCableOffsets(cables);
  const cableSvg = cables.map((cable) => {
    const p1 = devPosMap.get(cable.source);
    const p2 = devPosMap.get(cable.destination);
    if (!p1 || !p2) return '';
    const catDef = getCableDefByCategory(cable.cableCategory);
    const style = cable.topologyStyle || {};
    const color = style.color || cable.customColor || catDef.color || '#2563eb';
    const width = Math.max(1, Math.min(8, Number(style.lineWidth) || 2.5));
    const dash = resolveCableDash(style.dashStyle, catDef.dash);
    const par = offsets.get(cable.id)?.offset || 0;
    const geom = computeConnectorGeometry(cable, p1, p2, {
      defaultRouting: canvasConfig?.defaultRouting || 'straight',
      parallelOffset: par
    });

    const dashAttr = dash.length > 0 ? ` stroke-dasharray="${dash.join(',')}"` : '';
    let pathEl = '';
    if (geom.routing === 'curved' && geom.controlPoint) {
      pathEl = `<path d="M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} Q ${geom.controlPoint.x.toFixed(1)} ${geom.controlPoint.y.toFixed(1)} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}" fill="none" stroke="${escXml(color)}" stroke-width="${width}" stroke-linecap="round"${dashAttr}/>`;
    } else {
      const ptsStr = geom.points.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' ');
      pathEl = `<polyline points="${ptsStr}" fill="none" stroke="${escXml(color)}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"${dashAttr}/>`;
    }

    const extras = [];
    if (style.startArrow && style.startArrow !== 'none') {
      extras.push(buildSvgArrowhead(geom.startAnchor.x, geom.startAnchor.y, geom.startAngle + Math.PI, style.startArrow, color, width));
    }
    if (style.endArrow && style.endArrow !== 'none') {
      extras.push(buildSvgArrowhead(geom.endAnchor.x, geom.endAnchor.y, geom.endAngle, style.endArrow, color, width));
    }
    const statusCol = cable.status === 'damaged' || cable.status === 'inactive' ? '#ef4444' : '#22c55e';
    extras.push(`<circle cx="${geom.lightStart.x.toFixed(1)}" cy="${geom.lightStart.y.toFixed(1)}" r="4.5" fill="${statusCol}" stroke="#ffffff" stroke-width="1.3"/>`);
    extras.push(`<circle cx="${geom.lightEnd.x.toFixed(1)}" cy="${geom.lightEnd.y.toFixed(1)}" r="4.5" fill="${statusCol}" stroke="#ffffff" stroke-width="1.3"/>`);

    if (showPortLabels && cable.details?.portSource) {
      extras.push(`<rect x="${(geom.portStartPos.x - 22).toFixed(1)}" y="${(geom.portStartPos.y - 7).toFixed(1)}" width="44" height="14" rx="4" fill="rgba(15,23,42,0.82)"/><text x="${geom.portStartPos.x.toFixed(1)}" y="${(geom.portStartPos.y + 3).toFixed(1)}" text-anchor="middle" font-family="Consolas, monospace" font-size="8.5" fill="#f8fafc">${escXml(cable.details.portSource)}</text>`);
    }
    if (showPortLabels && cable.details?.portDestination) {
      extras.push(`<rect x="${(geom.portEndPos.x - 22).toFixed(1)}" y="${(geom.portEndPos.y - 7).toFixed(1)}" width="44" height="14" rx="4" fill="rgba(15,23,42,0.82)"/><text x="${geom.portEndPos.x.toFixed(1)}" y="${(geom.portEndPos.y + 3).toFixed(1)}" text-anchor="middle" font-family="Consolas, monospace" font-size="8.5" fill="#f8fafc">${escXml(cable.details.portDestination)}</text>`);
    }
    if (style.label) {
      const lw = Math.max(46, String(style.label).length * 6.4 + 16);
      extras.push(`<rect x="${(geom.midPoint.x - lw * 0.5).toFixed(1)}" y="${(geom.midPoint.y - 10).toFixed(1)}" width="${lw.toFixed(1)}" height="20" rx="6" fill="${isDark ? '#0f172a' : '#ffffff'}" stroke="${escXml(color)}" stroke-width="1.3"/><text x="${geom.midPoint.x.toFixed(1)}" y="${(geom.midPoint.y + 3.5).toFixed(1)}" text-anchor="middle" font-family="Poppins, sans-serif" font-size="10" font-weight="700" fill="${isDark ? '#f1f5f9' : '#0f172a'}">${escXml(style.label)}</text>`);
    }
    return `<g>${pathEl}${extras.join('')}</g>`;
  }).join('\n');

  // Devices
  const globalFields = canvasConfig?.nodeDisplayFields || { ip: true, vlan: true };
  const deviceSvg = devices.filter((d) => d && d.layerVisible !== false).map((dev) => {
    const pos = devPosMap.get(dev.id);
    const ns = dev.topologyStyle || {};
    const scale = Math.max(0.75, Math.min(1.5, Number(ns.scale) || 1));
    const shape = ns.shape || 'card';
    const catKey = dev.category === 'end-device' ? 'endDevice' : dev.category;
    const cat = DEVICE_CATEGORIES[catKey] || DEVICE_CATEGORIES.core;
    const accent = ns.borderColor || (dev.status === 'offline' ? '#ef4444' : (cat?.color || '#2a5367'));
    const cardBg = ns.bgColor || (isDark ? 'rgba(227,237,240,0.92)' : 'rgba(245,249,250,0.97)');
    const half = 29 * scale;
    const shortType = String(dev.type || 'DEV').slice(0, 6).toUpperCase();

    let nodeShape = '';
    if (shape === 'circle') {
      nodeShape = `<circle cx="${pos.x}" cy="${pos.y}" r="${half.toFixed(1)}" fill="${escXml(cardBg)}" stroke="${escXml(accent)}" stroke-width="2"/>`;
    } else if (shape === 'frameless') {
      nodeShape = `<circle cx="${pos.x}" cy="${pos.y}" r="${(half * 0.72).toFixed(1)}" fill="${escXml(hexToRgba(accent, 0.18))}" stroke="${escXml(accent)}" stroke-width="1.5"/>`;
    } else {
      nodeShape = `<rect x="${(pos.x - half).toFixed(1)}" y="${(pos.y - half).toFixed(1)}" width="${(half * 2).toFixed(1)}" height="${(half * 2).toFixed(1)}" rx="${(13 * scale).toFixed(1)}" fill="${escXml(cardBg)}" stroke="${escXml(accent)}" stroke-width="2"/>`;
    }

    const fields = { ...globalFields, ...(ns.showFields || {}) };
    const subLines = [];
    if (fields.ip && dev.network?.ip) {
      const cidr = fields.subnet && dev.network?.subnet ? ` / ${dev.network.subnet}` : '';
      const vlan = fields.vlan && Number(dev.network?.vlan) > 1 ? ` [V${dev.network.vlan}]` : '';
      subLines.push(`${dev.network.ip}${cidr}${vlan}`);
    } else if (fields.vlan && Number(dev.network?.vlan) > 1) {
      subLines.push(`VLAN ${dev.network.vlan}`);
    }
    if (fields.gateway && dev.network?.gateway) subLines.push(`GW ${dev.network.gateway}`);
    if (fields.mac && dev.network?.mac) subLines.push(dev.network.mac);
    if (fields.model && dev.model) subLines.push(dev.model);
    if (ns.customTag) subLines.push(String(ns.customTag));

    const labelPos = ns.labelPosition || 'bottom';
    const lx = labelPos === 'right' ? pos.x + half + 10 : pos.x;
    const lAnchor = labelPos === 'right' ? 'start' : 'middle';
    const baseLy = labelPos === 'top'
      ? pos.y - half - 10 - subLines.length * 13
      : (labelPos === 'right' ? pos.y - 2 : pos.y + half + 14);

    const subTextSvg = subLines.map((ln, idx) => (
      `<text x="${lx.toFixed(1)}" y="${(baseLy + 13 * (idx + 1)).toFixed(1)}" text-anchor="${lAnchor}" font-family="Consolas, monospace" font-size="9.5" font-weight="600" fill="${escXml(isBlueprint ? '#7dd3fc' : (isDark ? '#9ab7c1' : '#2a5367'))}">${escXml(ln)}</text>`
    )).join('');

    const dotCol = dev.status === 'offline' ? '#ef4444' : '#22c55e';
    return `<g>${nodeShape}<text x="${pos.x}" y="${pos.y + 4}" text-anchor="middle" font-family="Poppins, sans-serif" font-size="${(10.5 * scale).toFixed(1)}" font-weight="700" fill="${escXml(accent)}">${escXml(shortType)}</text><circle cx="${(pos.x + half - 6).toFixed(1)}" cy="${(pos.y - half + 6).toFixed(1)}" r="4.5" fill="${dotCol}" stroke="#ffffff" stroke-width="1.3"/><text x="${lx.toFixed(1)}" y="${baseLy.toFixed(1)}" text-anchor="${lAnchor}" font-family="Poppins, sans-serif" font-size="11" font-weight="700" fill="${escXml(defaultText)}">${escXml(dev.name || 'Device')}</text>${subTextSvg}</g>`;
  }).join('\n');

  const fgSvg = orderedAnnos
    .filter((a) => a.kind !== 'zone')
    .map((a) => buildSvgAnnotation(a, devPosMap, { defaultText, mutedText, isDark }))
    .join('\n');

  // Optional Title Block inside exported bounds
  let titleBlockSvg = '';
  if (canvasConfig?.showTitleBlock) {
    const tx = bounds.minX + 18;
    const ty = bounds.minY + 18;
    const title = canvasConfig.titleText || 'Topologi Jaringan';
    const sub = canvasConfig.subtitleText || '';
    const tw = Math.max(190, Math.max(title.length * 8.4, sub.length * 6.5) + 32);
    const th = sub ? 52 : 36;
    titleBlockSvg = `<g><rect x="${tx}" y="${ty}" width="${tw}" height="${th}" rx="10" fill="${isDark || isBlueprint ? 'rgba(15,27,38,0.9)' : 'rgba(255,255,255,0.94)'}" stroke="${escXml(themeTokens.accentPrimary || '#2563eb')}" stroke-width="1.2"/><rect x="${tx + 4}" y="${ty + 6}" width="4" height="${th - 12}" rx="2" fill="${escXml(themeTokens.accentPrimary || '#2563eb')}"/><text x="${tx + 16}" y="${ty + 21}" font-family="Poppins, sans-serif" font-size="13.5" font-weight="700" fill="${escXml(defaultText)}">${escXml(title)}</text>${sub ? `<text x="${tx + 16}" y="${ty + 40}" font-family="Poppins, sans-serif" font-size="10.5" fill="${escXml(mutedText)}">${escXml(sub)}</text>` : ''}</g>`;
  }

  // Optional Legend inside exported bounds
  let legendSvg = '';
  if (canvasConfig?.showLegend) {
    const lx = bounds.maxX - 196;
    const ly = bounds.maxY - 98;
    legendSvg = `<g><rect x="${lx}" y="${ly}" width="178" height="80" rx="10" fill="${isDark || isBlueprint ? 'rgba(15,27,38,0.9)' : 'rgba(255,255,255,0.94)'}" stroke="${escXml(mutedText)}" stroke-width="1"/><text x="${lx + 12}" y="${ly + 18}" font-family="Poppins, sans-serif" font-size="10" font-weight="700" fill="${escXml(defaultText)}">LEGENDA STATUS</text><circle cx="${lx + 18}" cy="${ly + 34}" r="4" fill="#22c55e"/><text x="${lx + 30}" y="${ly + 38}" font-family="Poppins, sans-serif" font-size="10" fill="${escXml(defaultText)}">Link Up / Online</text><circle cx="${lx + 18}" cy="${ly + 51}" r="4" fill="#f59e0b"/><text x="${lx + 30}" y="${ly + 55}" font-family="Poppins, sans-serif" font-size="10" fill="${escXml(defaultText)}">Warning / VLAN</text><circle cx="${lx + 18}" cy="${ly + 68}" r="4" fill="#ef4444"/><text x="${lx + 30}" y="${ly + 72}" font-family="Poppins, sans-serif" font-size="10" fill="${escXml(defaultText)}">Link Down / Offline</text></g>`;
  }

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${bounds.minX} ${bounds.minY} ${bounds.width} ${bounds.height}" width="${bounds.width}" height="${bounds.height}">`,
    defs ? `<defs>${defs}</defs>` : '',
    `<rect x="${bounds.minX}" y="${bounds.minY}" width="${bounds.width}" height="${bounds.height}" fill="${escXml(bgColor)}"/>`,
    gridRect,
    zoneSvg,
    cableSvg,
    deviceSvg,
    fgSvg,
    titleBlockSvg,
    legendSvg,
    '</svg>'
  ].filter(Boolean).join('\n');
}

function triggerDownload(blob, filename) {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return false;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return true;
}

/**
 * Export the current Topology Canvas directly to a crisp High-Res PNG (2x or 3x).
 */
export function exportTopologyPng({ engine, scale = 2, filename = 'topologi-jaringan.png' } = {}) {
  if (!engine || typeof document === 'undefined') return false;
  const devices = engine.deviceManager?.getAllDevices?.() || [];
  const annotations = engine.getAnnotations?.() || [];
  const bounds = computeTopologyContentBounds(devices, annotations, (d) => engine.getDeviceCanvasPos(d), 88);
  const safeScale = Math.max(1, Math.min(3, Number(scale) || 2));

  const outCanvas = document.createElement('canvas');
  outCanvas.width = Math.round(bounds.width * safeScale);
  outCanvas.height = Math.round(bounds.height * safeScale);
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) return false;

  engine.renderSceneToContext(outCtx, {
    width: bounds.width,
    height: bounds.height,
    dpr: safeScale,
    pan: {
      x: -(bounds.minX + bounds.width * 0.5),
      y: -(bounds.minY + bounds.height * 0.5)
    },
    zoom: 1,
    exportMode: true
  });

  if (typeof outCanvas.toBlob === 'function') {
    outCanvas.toBlob((blob) => {
      if (blob) triggerDownload(blob, filename);
    }, 'image/png');
    return true;
  }
  const dataUrl = outCanvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  return true;
}

/**
 * Export the current Topology Canvas directly to a crisp Vector SVG file.
 */
export function exportTopologySvg({ engine, filename = 'topologi-jaringan.svg', isDark = false, themeTokens = {} } = {}) {
  if (!engine) return '';
  const svgStr = buildTopologySvgString({
    devices: engine.deviceManager?.getAllDevices?.() || [],
    cables: engine.cableManager?.getAllConnections?.() || [],
    annotations: engine.getAnnotations?.() || [],
    canvasConfig: engine.getCanvasConfig?.() || {},
    getDevicePosFn: (d) => engine.getDeviceCanvasPos(d),
    isDark,
    themeTokens,
    showPortLabels: engine.showPortLabels
  });
  if (typeof Blob !== 'undefined' && typeof document !== 'undefined') {
    const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    triggerDownload(blob, filename);
  }
  return svgStr;
}
