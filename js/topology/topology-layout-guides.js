/**
 * NetMap — Topology Canvas Precision Layout Utilities
 * Snap-to-Grid, Dynamic Smart Alignment Guides, Align/Distribute, and Auto-Layout presets.
 */

/**
 * Snap a scalar coordinate to the nearest grid step when enabled.
 * @param {number} value
 * @param {number} [gridSize=24]
 * @param {boolean} [enabled=true]
 * @returns {number}
 */
export function snapValueToGrid(value, gridSize = 24, enabled = true) {
  if (!enabled) return Math.round(value);
  const step = Math.max(4, Number(gridSize) || 24);
  return Math.round(value / step) * step;
}

/**
 * Snap a 2D point to the grid.
 */
export function snapPointToGrid(pt, gridSize = 24, enabled = true) {
  return {
    x: snapValueToGrid(pt.x, gridSize, enabled),
    y: snapValueToGrid(pt.y, gridSize, enabled)
  };
}

/**
 * Compute dynamic smart alignment guides (edges & centers) between a moving bounding box
 * and all static items on the topology canvas.
 * @param {{ x:number, y:number, width:number, height:number }} movingRect
 * @param {Array<{ x:number, y:number, width:number, height:number }>} staticRects
 * @param {number} [threshold=6]
 * @returns {{ dx: number, dy: number, guides: Array<{ axis:'x'|'y', pos:number, start:number, end:number }> }}
 */
export function computeSmartAlignmentGuides(movingRect, staticRects = [], threshold = 6) {
  if (!movingRect || !Array.isArray(staticRects) || staticRects.length === 0) {
    return { dx: 0, dy: 0, guides: [] };
  }

  const mLeft = movingRect.x;
  const mRight = movingRect.x + movingRect.width;
  const mCx = movingRect.x + movingRect.width * 0.5;
  const mTop = movingRect.y;
  const mBottom = movingRect.y + movingRect.height;
  const mCy = movingRect.y + movingRect.height * 0.5;

  const mXs = [mLeft, mCx, mRight];
  const mYs = [mTop, mCy, mBottom];

  let bestDx = null;
  let bestAbsDx = threshold + 0.001;
  let bestXGuide = null;

  let bestDy = null;
  let bestAbsDy = threshold + 0.001;
  let bestYGuide = null;

  for (let i = 0; i < staticRects.length; i++) {
    const r = staticRects[i];
    if (!r) continue;
    const sLeft = r.x;
    const sRight = r.x + r.width;
    const sCx = r.x + r.width * 0.5;
    const sTop = r.y;
    const sBottom = r.y + r.height;
    const sCy = r.y + r.height * 0.5;

    const sXs = [sLeft, sCx, sRight];
    const sYs = [sTop, sCy, sBottom];

    for (const mx of mXs) {
      for (const sx of sXs) {
        const delta = sx - mx;
        const absD = Math.abs(delta);
        if (absD < bestAbsDx) {
          bestAbsDx = absD;
          bestDx = delta;
          bestXGuide = {
            axis: 'x',
            pos: sx,
            start: Math.min(mTop, sTop) - 24,
            end: Math.max(mBottom, sBottom) + 24
          };
        }
      }
    }

    for (const my of mYs) {
      for (const sy of sYs) {
        const delta = sy - my;
        const absD = Math.abs(delta);
        if (absD < bestAbsDy) {
          bestAbsDy = absD;
          bestDy = delta;
          bestYGuide = {
            axis: 'y',
            pos: sy,
            start: Math.min(mLeft, sLeft) - 24,
            end: Math.max(mRight, sRight) + 24
          };
        }
      }
    }
  }

  const guides = [];
  if (bestXGuide) guides.push(bestXGuide);
  if (bestYGuide) guides.push(bestYGuide);

  return {
    dx: bestDx ?? 0,
    dy: bestDy ?? 0,
    guides
  };
}

/**
 * Draw active smart alignment guide lines on canvas in world coordinates.
 */
export function drawSmartGuides(ctx, guides = [], zoom = 1) {
  if (!Array.isArray(guides) || guides.length === 0) return;
  ctx.save();
  ctx.strokeStyle = '#ec4899';
  ctx.lineWidth = Math.max(1, 1.35 / Math.max(0.25, zoom));
  ctx.setLineDash([5 / Math.max(0.25, zoom), 4 / Math.max(0.25, zoom)]);
  guides.forEach((g) => {
    ctx.beginPath();
    if (g.axis === 'x') {
      ctx.moveTo(g.pos, g.start);
      ctx.lineTo(g.pos, g.end);
    } else {
      ctx.moveTo(g.start, g.pos);
      ctx.lineTo(g.end, g.pos);
    }
    ctx.stroke();
  });
  ctx.setLineDash([]);
  ctx.restore();
}

/**
 * Align 2+ selected items (devices and/or annotations) along a common edge or center line.
 * @param {Array<{ id:string, kind:'device'|'annotation', x:number, y:number, width:number, height:number }>} items
 * @param {'left'|'center-x'|'right'|'top'|'center-y'|'bottom'} mode
 * @returns {Array<{ id:string, kind:'device'|'annotation', x:number, y:number, cx:number, cy:number }>}
 */
export function alignSelectedItems(items = [], mode = 'center-x') {
  if (!Array.isArray(items) || items.length < 2) return [];
  const minX = Math.min(...items.map((it) => it.x));
  const maxX = Math.max(...items.map((it) => it.x + it.width));
  const minY = Math.min(...items.map((it) => it.y));
  const maxY = Math.max(...items.map((it) => it.y + it.height));
  const midX = (minX + maxX) * 0.5;
  const midY = (minY + maxY) * 0.5;

  return items.map((it) => {
    let nx = it.x;
    let ny = it.y;
    if (mode === 'left') nx = minX;
    else if (mode === 'center-x') nx = midX - it.width * 0.5;
    else if (mode === 'right') nx = maxX - it.width;
    else if (mode === 'top') ny = minY;
    else if (mode === 'center-y') ny = midY - it.height * 0.5;
    else if (mode === 'bottom') ny = maxY - it.height;

    const rx = Math.round(nx);
    const ry = Math.round(ny);
    return {
      id: it.id,
      kind: it.kind,
      x: rx,
      y: ry,
      cx: Math.round(rx + it.width * 0.5),
      cy: Math.round(ry + it.height * 0.5)
    };
  });
}

/**
 * Distribute 3+ selected items evenly along horizontal ('x') or vertical ('y') axis.
 * @param {Array<{ id:string, kind:'device'|'annotation', x:number, y:number, width:number, height:number }>} items
 * @param {'x'|'y'} axis
 */
export function distributeSelectedItems(items = [], axis = 'x') {
  if (!Array.isArray(items) || items.length < 3) return [];
  const sorted = [...items].sort((a, b) => {
    const ca = axis === 'x' ? a.x + a.width * 0.5 : a.y + a.height * 0.5;
    const cb = axis === 'x' ? b.x + b.width * 0.5 : b.y + b.height * 0.5;
    return ca - cb;
  });

  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const startCenter = axis === 'x' ? first.x + first.width * 0.5 : first.y + first.height * 0.5;
  const endCenter = axis === 'x' ? last.x + last.width * 0.5 : last.y + last.height * 0.5;
  const step = (endCenter - startCenter) / (sorted.length - 1);

  return sorted.map((it, idx) => {
    const targetCenter = startCenter + step * idx;
    const nx = axis === 'x' ? Math.round(targetCenter - it.width * 0.5) : Math.round(it.x);
    const ny = axis === 'y' ? Math.round(targetCenter - it.height * 0.5) : Math.round(it.y);
    return {
      id: it.id,
      kind: it.kind,
      x: nx,
      y: ny,
      cx: Math.round(nx + it.width * 0.5),
      cy: Math.round(ny + it.height * 0.5)
    };
  });
}

function classifyDeviceTier(d) {
  const t = String(d?.type || '').toLowerCase();
  if (['isp', 'cloud', 'internet', 'modem'].includes(t)) return 0;
  if (t.includes('router') || t === 'gateway' || t === 'firewall' || (d?.category === 'core' && !t.includes('server'))) return 1;
  if (t.includes('switch') || t.includes('crs') || t.includes('sg') || t.includes('es2') || t === 'odp' || t === 'olt') return 2;
  if (t.includes('ap') || t.includes('access-point') || t.includes('wireless') || t.includes('rap') || t === 'tower') return 3;
  return 4;
}

/**
 * Compute neat auto-layout logical positions across 3 professional diagram styles:
 * - 'hierarchy-tb' (Top-Down 5-tier Cisco Packet Tracer hierarchy)
 * - 'hierarchy-lr' (Left-to-Right WAN -> Core -> Distribution -> Access -> Client flow)
 * - 'grid'         (Clean balanced matrix sorted by network tier)
 * @param {Array<Object>} devices
 * @param {'hierarchy-tb'|'hierarchy-lr'|'grid'} [mode='hierarchy-tb']
 * @returns {Array<{ id:string, logicalPosition:{x:number, y:number} }>}
 */
export function computeAutoLayoutPositions(devices = [], mode = 'hierarchy-tb') {
  if (!Array.isArray(devices) || devices.length === 0) return [];

  if (mode === 'grid') {
    const sorted = [...devices].sort((a, b) => {
      const td = classifyDeviceTier(a) - classifyDeviceTier(b);
      return td !== 0 ? td : String(a.name || '').localeCompare(String(b.name || ''));
    });
    const cols = Math.max(2, Math.ceil(Math.sqrt(sorted.length)));
    const rows = Math.ceil(sorted.length / cols);
    const gapX = 165;
    const gapY = 145;
    const totalW = (cols - 1) * gapX;
    const totalH = (rows - 1) * gapY;
    return sorted.map((dev, idx) => {
      const c = idx % cols;
      const r = Math.floor(idx / cols);
      return {
        id: dev.id,
        logicalPosition: {
          x: Math.round(-totalW * 0.5 + c * gapX),
          y: Math.round(-totalH * 0.5 + r * gapY)
        }
      };
    });
  }

  const tiers = [[], [], [], [], []];
  devices.forEach((d) => tiers[classifyDeviceTier(d)].push(d));
  const activeTiers = tiers.filter((arr) => arr.length > 0);
  const moves = [];

  if (mode === 'hierarchy-lr') {
    const tierGapX = 195;
    const nodeGapY = 135;
    const totalW = Math.max(0, activeTiers.length - 1) * tierGapX;
    activeTiers.forEach((colDevs, cIdx) => {
      const x = Math.round(-totalW * 0.5 + cIdx * tierGapX);
      const colH = Math.max(0, colDevs.length - 1) * nodeGapY;
      colDevs.forEach((dev, rIdx) => {
        const y = Math.round(-colH * 0.5 + rIdx * nodeGapY);
        moves.push({ id: dev.id, logicalPosition: { x, y } });
      });
    });
    return moves;
  }

  // Default: 'hierarchy-tb'
  const tierGapY = 148;
  const nodeGapX = 160;
  const totalH = Math.max(0, activeTiers.length - 1) * tierGapY;
  activeTiers.forEach((rowDevs, rIdx) => {
    const y = Math.round(-totalH * 0.5 + rIdx * tierGapY);
    const rowW = Math.max(0, rowDevs.length - 1) * nodeGapX;
    rowDevs.forEach((dev, cIdx) => {
      const x = Math.round(-rowW * 0.5 + cIdx * nodeGapX);
      moves.push({ id: dev.id, logicalPosition: { x, y } });
    });
  });
  return moves;
}
