/**
 * NetMap — Topology Canvas Smart Connectors (Straight + Parallel Auto-Spread, Orthogonal 90 deg, Curved Bezier)
 * Provides accurate geometry computation, hit-testing, arrowheads, custom midpoint labels, and bend handles.
 */

/**
 * Group cables sharing the same unordered device pair so parallel links fan out cleanly
 * instead of overlapping on top of one another.
 * @param {Array<Object>} cables
 * @returns {Map<string, { index: number, total: number, offset: number }>}
 */
export function computeParallelCableOffsets(cables = []) {
  const pairGroups = new Map();
  (Array.isArray(cables) ? cables : []).forEach((c) => {
    if (!c || !c.id || !c.source || !c.destination) return;
    const a = String(c.source);
    const b = String(c.destination);
    const key = a < b ? `${a}__${b}` : `${b}__${a}`;
    if (!pairGroups.has(key)) pairGroups.set(key, []);
    pairGroups.get(key).push({ id: c.id, reversed: a > b });
  });

  const result = new Map();
  const spacing = 18;
  pairGroups.forEach((entries) => {
    const total = entries.length;
    entries.forEach((entry, index) => {
      const centered = index - (total - 1) * 0.5;
      const sign = entry.reversed ? -1 : 1;
      result.set(entry.id, {
        index,
        total,
        offset: total > 1 ? centered * spacing * sign : 0
      });
    });
  });
  return result;
}

/**
 * Resolve line dash array from explicit topology dash style or cable category default.
 * @param {string|undefined} dashStyle
 * @param {Array<number>} [fallbackDash=[]]
 * @returns {Array<number>}
 */
export function resolveCableDash(dashStyle, fallbackDash = []) {
  if (dashStyle === 'solid') return [];
  if (dashStyle === 'dashed') return [8, 5];
  if (dashStyle === 'dotted') return [2.5, 4.5];
  if (dashStyle === 'dash-dot') return [10, 4, 2.5, 4];
  return Array.isArray(fallbackDash) ? fallbackDash : [];
}

function evalQuadBezier(p0, cp, p2, t) {
  const mt = 1 - t;
  return {
    x: mt * mt * p0.x + 2 * mt * t * cp.x + t * t * p2.x,
    y: mt * mt * p0.y + 2 * mt * t * cp.y + t * t * p2.y
  };
}

function evalQuadBezierTangent(p0, cp, p2, t) {
  return {
    x: 2 * (1 - t) * (cp.x - p0.x) + 2 * t * (p2.x - cp.x),
    y: 2 * (1 - t) * (cp.y - p0.y) + 2 * t * (p2.y - cp.y)
  };
}

function samplePolylinePointAtDist(points, distTarget) {
  if (!Array.isArray(points) || points.length === 0) return { x: 0, y: 0, angle: 0 };
  if (points.length === 1) return { x: points[0].x, y: points[0].y, angle: 0 };
  let acc = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const segLen = Math.hypot(b.x - a.x, b.y - a.y);
    if (segLen < 1e-4) continue;
    if (acc + segLen >= distTarget || i === points.length - 2) {
      const ratio = Math.max(0, Math.min(1, (distTarget - acc) / segLen));
      return {
        x: a.x + (b.x - a.x) * ratio,
        y: a.y + (b.y - a.y) * ratio,
        angle: Math.atan2(b.y - a.y, b.x - a.x)
      };
    }
    acc += segLen;
  }
  const last = points[points.length - 1];
  const prev = points[points.length - 2];
  return { x: last.x, y: last.y, angle: Math.atan2(last.y - prev.y, last.x - prev.x) };
}

function polylineLength(points) {
  let total = 0;
  for (let i = 0; i < points.length - 1; i++) {
    total += Math.hypot(points[i + 1].x - points[i].x, points[i + 1].y - points[i].y);
  }
  return total;
}

/**
 * Compute full geometry of a topology connector for 'straight', 'orthogonal', or 'curved'.
 * @param {Object} cable
 * @param {{x:number, y:number}} p1
 * @param {{x:number, y:number}} p2
 * @param {{ defaultRouting?: 'straight'|'orthogonal'|'curved', parallelOffset?: number }} [opts]
 */
export function computeConnectorGeometry(cable, p1, p2, { defaultRouting = 'straight', parallelOffset = 0 } = {}) {
  const style = cable?.topologyStyle || {};
  const rawRouting = style.routing && style.routing !== 'auto' ? style.routing : defaultRouting;
  const routing = ['straight', 'orthogonal', 'curved'].includes(rawRouting) ? rawRouting : 'straight';

  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const dist = Math.hypot(dx, dy) || 1;
  const ux = dx / dist;
  const uy = dy / dist;
  const nx = -uy;
  const ny = ux;

  let points = [p1, p2];
  let controlPoint = null;
  let samplePoints = [p1, p2];
  let curveHandlePos = null;

  if (routing === 'curved') {
    const bend = Number.isFinite(Number(style.curveOffset))
      ? Number(style.curveOffset)
      : (parallelOffset !== 0 ? parallelOffset * 2.2 : 36);
    const mx = (p1.x + p2.x) * 0.5;
    const my = (p1.y + p2.y) * 0.5;
    controlPoint = { x: mx + nx * bend, y: my + ny * bend };
    const steps = 22;
    samplePoints = [];
    for (let i = 0; i <= steps; i++) {
      samplePoints.push(evalQuadBezier(p1, controlPoint, p2, i / steps));
    }
    curveHandlePos = evalQuadBezier(p1, controlPoint, p2, 0.5);
  } else if (routing === 'orthogonal') {
    const elbowShift = Number.isFinite(Number(style.elbowOffset)) ? Number(style.elbowOffset) : parallelOffset;
    if (Math.abs(dx) >= Math.abs(dy)) {
      const midX = (p1.x + p2.x) * 0.5 + elbowShift;
      const yOffset = Math.max(-16, Math.min(16, parallelOffset * 0.45));
      points = [
        { x: p1.x, y: p1.y + yOffset },
        { x: midX, y: p1.y + yOffset },
        { x: midX, y: p2.y + yOffset },
        { x: p2.x, y: p2.y + yOffset }
      ];
    } else {
      const midY = (p1.y + p2.y) * 0.5 + elbowShift;
      const xOffset = Math.max(-16, Math.min(16, parallelOffset * 0.45));
      points = [
        { x: p1.x + xOffset, y: p1.y },
        { x: p1.x + xOffset, y: midY },
        { x: p2.x + xOffset, y: midY },
        { x: p2.x + xOffset, y: p2.y }
      ];
    }
    samplePoints = points;
  } else {
    // Straight (with crisp perpendicular shift if multiple parallel cables share endpoints)
    const shift = Math.max(-22, Math.min(22, parallelOffset * 0.72));
    const a = { x: p1.x + nx * shift, y: p1.y + ny * shift };
    const b = { x: p2.x + nx * shift, y: p2.y + ny * shift };
    points = [a, b];
    samplePoints = points;
  }

  const totalLen = Math.max(1, polylineLength(samplePoints));
  const lightOffset = Math.min(totalLen * 0.32, 46);
  const portOffset = Math.min(totalLen * 0.40, lightOffset + 16);
  const arrowInset = Math.min(totalLen * 0.34, 34);

  const lightStart = samplePolylinePointAtDist(samplePoints, lightOffset);
  const lightEnd = samplePolylinePointAtDist(samplePoints, Math.max(0, totalLen - lightOffset));
  const portStartPos = samplePolylinePointAtDist(samplePoints, portOffset);
  const portEndPos = samplePolylinePointAtDist(samplePoints, Math.max(0, totalLen - portOffset));
  const startAnchor = samplePolylinePointAtDist(samplePoints, arrowInset);
  const endAnchor = samplePolylinePointAtDist(samplePoints, Math.max(0, totalLen - arrowInset));

  let midPoint;
  if (routing === 'curved' && controlPoint) {
    midPoint = evalQuadBezier(p1, controlPoint, p2, 0.5);
  } else {
    midPoint = samplePolylinePointAtDist(samplePoints, totalLen * 0.5);
  }

  const startTangent = routing === 'curved' && controlPoint
    ? evalQuadBezierTangent(p1, controlPoint, p2, 0.12)
    : { x: Math.cos(startAnchor.angle), y: Math.sin(startAnchor.angle) };
  const endTangent = routing === 'curved' && controlPoint
    ? evalQuadBezierTangent(p1, controlPoint, p2, 0.88)
    : { x: Math.cos(endAnchor.angle), y: Math.sin(endAnchor.angle) };

  return {
    routing,
    points,
    controlPoint,
    samplePoints,
    totalLen,
    midPoint: { x: midPoint.x, y: midPoint.y },
    lightStart,
    lightEnd,
    portStartPos,
    portEndPos,
    startAnchor,
    endAnchor,
    startAngle: Math.atan2(startTangent.y, startTangent.x),
    endAngle: Math.atan2(endTangent.y, endTangent.x),
    curveHandlePos
  };
}

function pointToSegmentDistance(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 1e-6) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / lenSq));
  return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
}

function pointToPolylineDistance(px, py, pts) {
  let minD = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const d = pointToSegmentDistance(px, py, pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y);
    if (d < minD) minD = d;
  }
  return minD;
}

/**
 * Hit-test all cables in world space across Straight, Orthogonal, and Curved geometries.
 * @param {Array<Object>} cables
 * @param {Map<string, {x:number, y:number}>} devPosMap
 * @param {number} wx
 * @param {number} wy
 * @param {{ defaultRouting?: string, tolerance?: number }} [opts]
 * @returns {{ cable: Object, geometry: Object, distance: number }|null}
 */
export function hitTestTopologyCables(cables, devPosMap, wx, wy, { defaultRouting = 'straight', tolerance = 9 } = {}) {
  const offsets = computeParallelCableOffsets(cables);
  let best = null;
  for (let i = 0; i < cables.length; i++) {
    const cable = cables[i];
    const p1 = devPosMap.get(cable.source);
    const p2 = devPosMap.get(cable.destination);
    if (!p1 || !p2) continue;
    const par = offsets.get(cable.id)?.offset || 0;
    const geom = computeConnectorGeometry(cable, p1, p2, { defaultRouting, parallelOffset: par });
    const dist = pointToPolylineDistance(wx, wy, geom.samplePoints);
    if (dist <= tolerance && (!best || dist < best.distance)) {
      best = { cable, geometry: geom, distance: dist };
    }
  }
  return best;
}

/**
 * Check if pointer hits the draggable curve bend handle of a selected curved cable.
 */
export function hitTestCableCurveHandle(cable, geom, wx, wy, zoom = 1) {
  if (!cable || !geom || geom.routing !== 'curved' || !geom.curveHandlePos) return false;
  const hitR = Math.max(8, 11 / Math.max(0.25, zoom));
  return Math.hypot(wx - geom.curveHandlePos.x, wy - geom.curveHandlePos.y) <= hitR;
}

function drawArrowMarker(ctx, x, y, angle, kind, color, lineWidth) {
  if (!kind || kind === 'none') return;
  ctx.save();
  ctx.fillStyle = color;
  if (kind === 'dot') {
    ctx.beginPath();
    ctx.arc(x, y, Math.max(4, lineWidth * 1.7), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }
  const len = Math.max(9, lineWidth * 3.8);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x - len * Math.cos(angle - 0.44), y - len * Math.sin(angle - 0.44));
  ctx.lineTo(x - len * Math.cos(angle + 0.44), y - len * Math.sin(angle + 0.44));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Render a wired topology connector, optional selection halo, arrowheads, custom midpoint label,
 * and draggable bend handle when selected in curved mode.
 */
export function drawTopologyConnector(ctx, geom, {
  color = '#2563eb',
  lineWidth = 2.5,
  dash = [],
  isSelected = false,
  startArrow = 'none',
  endArrow = 'none',
  customLabel = '',
  zoom = 1,
  isDark = false
} = {}) {
  const tracePath = () => {
    ctx.beginPath();
    if (geom.routing === 'curved' && geom.controlPoint) {
      const p0 = geom.samplePoints[0];
      const pEnd = geom.samplePoints[geom.samplePoints.length - 1];
      ctx.moveTo(p0.x, p0.y);
      ctx.quadraticCurveTo(geom.controlPoint.x, geom.controlPoint.y, pEnd.x, pEnd.y);
    } else {
      geom.points.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
    }
  };

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Soft selection halo behind active cable
  if (isSelected) {
    tracePath();
    ctx.strokeStyle = 'rgba(37, 99, 235, 0.28)';
    ctx.lineWidth = lineWidth + 7;
    ctx.stroke();
  }

  tracePath();
  if (Array.isArray(dash) && dash.length > 0) {
    ctx.setLineDash(dash);
  }
  ctx.lineWidth = isSelected ? Math.max(3.4, lineWidth + 1.1) : lineWidth;
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.setLineDash([]);

  // Arrowheads positioned neatly outside device cards
  if (startArrow && startArrow !== 'none') {
    drawArrowMarker(ctx, geom.startAnchor.x, geom.startAnchor.y, geom.startAngle + Math.PI, startArrow, color, lineWidth);
  }
  if (endArrow && endArrow !== 'none') {
    drawArrowMarker(ctx, geom.endAnchor.x, geom.endAnchor.y, geom.endAngle, endArrow, color, lineWidth);
  }

  // Custom midpoint link label pill (e.g. "Trunk VLAN 10,20 • 10G")
  const labelText = String(customLabel || '').trim();
  if (labelText) {
    ctx.font = '700 10px Poppins, sans-serif';
    const textW = ctx.measureText(labelText).width;
    const pillW = Math.max(32, textW + 14);
    const pillH = 19;
    const mx = geom.midPoint.x;
    const my = geom.midPoint.y;

    ctx.fillStyle = isDark ? 'rgba(15, 23, 42, 0.92)' : 'rgba(255, 255, 255, 0.95)';
    ctx.beginPath();
    ctx.roundRect(mx - pillW * 0.5, my - pillH * 0.5, pillW, pillH, 6);
    ctx.fill();
    ctx.lineWidth = isSelected ? 1.8 : 1.2;
    ctx.strokeStyle = color;
    ctx.stroke();

    ctx.fillStyle = isDark ? '#f1f5f9' : '#0f172a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(labelText, mx, my + 0.5);
  }

  // Curved bend handle when selected
  if (isSelected && geom.routing === 'curved' && geom.curveHandlePos) {
    const r = Math.max(5, 6.2 / Math.max(0.35, zoom));
    ctx.beginPath();
    ctx.arc(geom.curveHandlePos.x, geom.curveHandlePos.y, r, 0, Math.PI * 2);
    ctx.fillStyle = '#f59e0b';
    ctx.fill();
    ctx.lineWidth = Math.max(1.4, 1.8 / zoom);
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
  }

  ctx.restore();
}
