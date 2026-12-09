/**
 * NetMap — Central State Manager
 * Maintains reactive state for mode, project, layers, viewport, and selection
 */

import { eventBus } from './event-bus.js';

export const DEFAULT_TOPOLOGY_CANVAS_CONFIG = Object.freeze({
  gridStyle: 'dots', // 'dots' | 'lines' | 'blueprint' | 'none'
  gridSize: 24,
  snapToGrid: true,
  smartGuides: true,
  backgroundColor: '',
  defaultRouting: 'straight', // 'straight' | 'orthogonal' | 'curved'
  showLegend: false,
  showTitleBlock: false,
  titleText: 'Topologi Jaringan',
  subtitleText: '',
  nodeDisplayFields: {
    ip: true,
    subnet: false,
    vlan: true,
    gateway: false,
    mac: false,
    model: false
  }
});

export function normalizeTopologyDiagram(raw = null) {
  const baseCanvas = {
    ...DEFAULT_TOPOLOGY_CANVAS_CONFIG,
    nodeDisplayFields: { ...DEFAULT_TOPOLOGY_CANVAS_CONFIG.nodeDisplayFields }
  };
  if (!raw || typeof raw !== 'object') {
    return { canvas: baseCanvas, annotations: [] };
  }
  const srcCanvas = raw.canvas && typeof raw.canvas === 'object' ? raw.canvas : {};
  const validGridStyles = ['dots', 'lines', 'blueprint', 'none'];
  const validRoutings = ['straight', 'orthogonal', 'curved'];
  const canvas = {
    ...baseCanvas,
    ...srcCanvas,
    gridStyle: validGridStyles.includes(srcCanvas.gridStyle) ? srcCanvas.gridStyle : baseCanvas.gridStyle,
    gridSize: Math.max(8, Math.min(64, Number(srcCanvas.gridSize) || baseCanvas.gridSize)),
    snapToGrid: typeof srcCanvas.snapToGrid === 'boolean' ? srcCanvas.snapToGrid : baseCanvas.snapToGrid,
    smartGuides: typeof srcCanvas.smartGuides === 'boolean' ? srcCanvas.smartGuides : baseCanvas.smartGuides,
    backgroundColor: typeof srcCanvas.backgroundColor === 'string' ? srcCanvas.backgroundColor.trim() : '',
    defaultRouting: validRoutings.includes(srcCanvas.defaultRouting) ? srcCanvas.defaultRouting : baseCanvas.defaultRouting,
    showLegend: Boolean(srcCanvas.showLegend),
    showTitleBlock: Boolean(srcCanvas.showTitleBlock),
    titleText: typeof srcCanvas.titleText === 'string' ? srcCanvas.titleText : baseCanvas.titleText,
    subtitleText: typeof srcCanvas.subtitleText === 'string' ? srcCanvas.subtitleText : '',
    nodeDisplayFields: {
      ...baseCanvas.nodeDisplayFields,
      ...(srcCanvas.nodeDisplayFields && typeof srcCanvas.nodeDisplayFields === 'object' ? srcCanvas.nodeDisplayFields : {})
    }
  };
  const annotations = Array.isArray(raw.annotations)
    ? raw.annotations
        .filter((a) => a && typeof a === 'object' && a.id)
        .map((a) => ({ ...a }))
    : [];
  return { canvas, annotations };
}

class StateManager {
  constructor() {
    this.state = {
      project: {
        id: 'proj-default',
        name: 'SmartSchool NetMap',
        version: '1.0',
        map: {
          image: 'assets/maps/campus-map.jpg',
          // Bump this whenever the base map image changes so stale saved layouts are re-seeded
          version: 'campus-v2-1024',
          naturalWidth: 1024,
          naturalHeight: 1024,
          isLoaded: false
        },
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        rooms3d: [],
        objects3d: [],
        roads3d: [],
        topologyDiagram: normalizeTopologyDiagram(null)
      },
      // Active primary workspace mode: 'network' (Simulasi Jaringan, default) | 'build' (Edit Bangunan)
      workspaceMode: 'network',
      // Session protection mode: 'master-readonly' | 'master-admin' | 'student-sandbox'
      sessionMode: 'master-readonly',
      // Active guided jobsheet ID when practicing in Sandbox
      activeJobsheetId: null,
      // Active viewport renderer mode: 'topology' (default) | '2d' | '3d'
      viewMode: 'topology',
      // Current interaction mode: 'navigate' | 'select' | 'add-device' | 'draw-cable' | 'edit' | 'delete'
      mode: 'navigate',
      // Selected 3D builder object ID
      selectedObject3dId: null,
      // Selected 3D room ID
      selectedRoom3dId: null,
      // Inspected 3D room ID (for Building Documentation Card, works even when room is locked)
      inspectedRoom3dId: null,
      // Selected 3D road ID
      selectedRoad3dId: null,
      // Selected Topology Canvas annotation IDs (labels, zones, callouts, notes, shapes)
      selectedTopologyAnnotationIds: [],
      // Viewport transform
      viewport: {
        x: 0,
        y: 0,
        scale: 1.0,
        minScale: 0.1,
        maxScale: 6.0
      },
      // Selected entity (device or connection)
      selectedEntity: null,
      // Layer visibility states (PRD Section 2.2 & 3.7)
      layers: {
        background: true,
        buildings: true,
        infrastructure: true,
        devices: true,
        connections: true,
        annotations: true,
        interaction: true
      },
      // Pointer position and normalized coordinate tracking
      pointer: {
        screenX: 0,
        screenY: 0,
        imageX: 0,
        imageY: 0,
        normalizedX: 0,
        normalizedY: 0,
        isInsideMap: false
      },
      // UI panel states
      ui: {
        leftSidebarOpen: true,
        rightSidebarOpen: false
      }
    };
  }

  /**
   * Get current state (shallow copy or specific key)
   */
  getState() {
    return this.state;
  }

  /**
   * Set application interaction mode
   * @param {string} mode 
   */
  setMode(mode) {
    if (this.state.mode === mode) return;
    const prevMode = this.state.mode;
    this.state.mode = mode;
    eventBus.emit('mode:changed', { mode, prevMode });
  }

  getMode() {
    return this.state.mode;
  }

  setViewMode(viewMode) {
    if (this.state.viewMode === viewMode) return;
    const prevViewMode = this.state.viewMode;
    this.state.viewMode = viewMode;
    eventBus.emit('viewmode:changed', { viewMode, prevViewMode });
  }

  getViewMode() {
    return this.state.viewMode;
  }

  /**
   * Switch primary educational workspace mode ('network' = Simulasi Jaringan [default] | 'build' = Edit Bangunan)
   * @param {'build'|'network'} workspaceMode
   * @returns {'build'|'network'}
   */
  setWorkspaceMode(workspaceMode) {
    const normalized = workspaceMode === 'build' ? 'build' : 'network';
    if (this.state.workspaceMode === normalized) return normalized;
    const prevWorkspaceMode = this.state.workspaceMode || 'network';
    this.state.workspaceMode = normalized;
    eventBus.emit('workspace:changed', {
      workspaceMode: normalized,
      prevWorkspaceMode
    });
    return normalized;
  }

  getWorkspaceMode() {
    return this.state.workspaceMode === 'build' ? 'build' : 'network';
  }

  /**
   * Set session protection mode: 'master-readonly' | 'master-admin' | 'student-sandbox'
   * @param {'master-readonly'|'master-admin'|'student-sandbox'} mode
   * @param {Object} [meta={}]
   */
  setSessionMode(mode, meta = {}) {
    const allowed = ['master-readonly', 'master-admin', 'student-sandbox'];
    const normalized = allowed.includes(mode) ? mode : 'master-readonly';
    const prevSessionMode = this.state.sessionMode || 'master-readonly';
    if (prevSessionMode === normalized && Object.keys(meta).length === 0) return normalized;
    this.state.sessionMode = normalized;
    eventBus.emit('session:mode-changed', {
      sessionMode: normalized,
      prevSessionMode,
      ...meta
    });
    return normalized;
  }

  getSessionMode() {
    return this.state.sessionMode || 'master-readonly';
  }

  isMasterReadOnly() {
    return this.getSessionMode() === 'master-readonly';
  }

  isStudentSandbox() {
    return this.getSessionMode() === 'student-sandbox';
  }

  setActiveJobsheetId(jobsheetId) {
    const next = jobsheetId ? String(jobsheetId) : null;
    if (this.state.activeJobsheetId === next) return next;
    const prev = this.state.activeJobsheetId || null;
    this.state.activeJobsheetId = next;
    eventBus.emit('jobsheet:active-changed', { jobsheetId: next, prevJobsheetId: prev });
    return next;
  }

  getActiveJobsheetId() {
    return this.state.activeJobsheetId || null;
  }

  setRooms3d(rooms) {
    this.state.project.rooms3d = Array.isArray(rooms) ? rooms : [];
    if (
      this.state.selectedRoom3dId &&
      !this.state.project.rooms3d.some((r) => r.id === this.state.selectedRoom3dId)
    ) {
      this.state.selectedRoom3dId = null;
      eventBus.emit('room3d:deselected', {});
    }
    if (
      this.state.inspectedRoom3dId &&
      !this.state.project.rooms3d.some((r) => r.id === this.state.inspectedRoom3dId)
    ) {
      const prevInsp = this.state.inspectedRoom3dId;
      this.state.inspectedRoom3dId = null;
      eventBus.emit('room3d:inspect-closed', { id: prevInsp });
    }
    eventBus.emit('room3d:changed', { rooms: this.state.project.rooms3d });
  }

  getRooms3d() {
    return this.state.project.rooms3d || [];
  }

  getRoom3dById(id) {
    return this.getRooms3d().find((r) => r.id === id) || null;
  }

  updateRoom3d(id, updates) {
    const list = [...this.getRooms3d()];
    const idx = list.findIndex((r) => r.id === id);
    if (idx < 0) return null;
    const updated = { ...list[idx], ...updates, id };
    list[idx] = updated;
    this.state.project.rooms3d = list;
    eventBus.emit('room3d:changed', { rooms: list });
    if (this.state.selectedRoom3dId === id) {
      eventBus.emit('room3d:selected', updated);
    }
    if (this.state.inspectedRoom3dId === id) {
      eventBus.emit('room3d:doc-updated', updated);
    }
    return updated;
  }

  updateRoom3dDoc(id, docPatch = {}) {
    const room = this.getRoom3dById(id);
    if (!room) return null;
    const nextDoc = {
      ...(room.doc && typeof room.doc === 'object' ? room.doc : {}),
      ...(docPatch && typeof docPatch === 'object' ? docPatch : {})
    };
    const updated = this.updateRoom3d(id, { doc: nextDoc });
    if (updated) {
      eventBus.emit('room3d:doc-updated', updated);
    }
    return updated;
  }

  addRoom3dMaintenanceLog(id, logEntry = {}) {
    const room = this.getRoom3dById(id);
    if (!room) return null;
    const prevLogs = Array.isArray(room.doc?.maintenanceLogs) ? [...room.doc.maintenanceLogs] : [];
    const entry = {
      id: logEntry.id || `mlog-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      date: String(logEntry.date || new Date().toISOString().slice(0, 10)).trim(),
      technician: String(logEntry.technician || 'Teknisi').trim(),
      category: String(logEntry.category || 'general').trim(),
      status: String(logEntry.status || 'ok').trim(),
      summary: String(logEntry.summary || '').trim()
    };
    if (!entry.summary) return null;
    const nextLogs = [entry, ...prevLogs];
    const updated = this.updateRoom3dDoc(id, { maintenanceLogs: nextLogs });
    return updated ? { room: updated, log: entry } : null;
  }

  deleteRoom3dMaintenanceLog(id, logId) {
    const room = this.getRoom3dById(id);
    if (!room) return false;
    const prevLogs = Array.isArray(room.doc?.maintenanceLogs) ? room.doc.maintenanceLogs : [];
    const nextLogs = prevLogs.filter((l) => l.id !== logId);
    if (nextLogs.length === prevLogs.length) return false;
    this.updateRoom3dDoc(id, { maintenanceLogs: nextLogs });
    return true;
  }

  deleteRoom3d(id) {
    const list = this.getRooms3d();
    const next = list.filter((r) => r.id !== id);
    if (next.length === list.length) return false;
    const wasSelected = this.state.selectedRoom3dId === id;
    const wasInspected = this.state.inspectedRoom3dId === id;
    this.state.project.rooms3d = next;
    if (wasSelected) {
      this.state.selectedRoom3dId = null;
      eventBus.emit('room3d:deselected', { id });
    }
    if (wasInspected) {
      this.state.inspectedRoom3dId = null;
      eventBus.emit('room3d:inspect-closed', { id });
    }
    eventBus.emit('room3d:changed', { rooms: next });
    return true;
  }

  selectRoom3d(id) {
    const room = this.getRoom3dById(id);
    if (!room) return;
    this.state.inspectedRoom3dId = id;
    if (this.state.selectedRoom3dId === id) {
      eventBus.emit('room3d:inspect', room);
      return;
    }
    this.state.selectedRoom3dId = id;
    eventBus.emit('room3d:selected', room);
    eventBus.emit('room3d:inspect', room);
  }

  deselectRoom3d() {
    if (!this.state.selectedRoom3dId) return;
    const prevId = this.state.selectedRoom3dId;
    this.state.selectedRoom3dId = null;
    eventBus.emit('room3d:deselected', { id: prevId });
  }

  getSelectedRoom3dId() {
    return this.state.selectedRoom3dId || null;
  }

  inspectRoom3d(id) {
    const room = this.getRoom3dById(id);
    if (!room) return null;
    this.state.inspectedRoom3dId = id;
    eventBus.emit('room3d:inspect', room);
    return room;
  }

  clearInspectedRoom3d({ silent = false } = {}) {
    if (!this.state.inspectedRoom3dId) return;
    const prevId = this.state.inspectedRoom3dId;
    this.state.inspectedRoom3dId = null;
    if (!silent) {
      eventBus.emit('room3d:inspect-closed', { id: prevId });
    }
  }

  getInspectedRoom3dId() {
    return this.state.inspectedRoom3dId || null;
  }

  getObjects3d() {
    return this.state.project.objects3d || [];
  }

  setObjects3d(objects) {
    this.state.project.objects3d = Array.isArray(objects) ? objects : [];
    if (
      this.state.selectedObject3dId &&
      !this.state.project.objects3d.some((o) => o.id === this.state.selectedObject3dId)
    ) {
      this.state.selectedObject3dId = null;
      eventBus.emit('object3d:deselected', {});
    }
    eventBus.emit('object3d:changed', { objects: this.state.project.objects3d });
  }

  getObject3dById(id) {
    return this.getObjects3d().find((o) => o.id === id) || null;
  }

  addObject3d(objData) {
    if (!objData || !objData.id) return null;
    const list = [...this.getObjects3d(), objData];
    this.state.project.objects3d = list;
    eventBus.emit('object3d:changed', { objects: list });
    this.selectObject3d(objData.id);
    return objData;
  }

  updateObject3d(id, updates) {
    const list = [...this.getObjects3d()];
    const idx = list.findIndex((o) => o.id === id);
    if (idx < 0) return null;
    const updated = { ...list[idx], ...updates, id };
    list[idx] = updated;
    this.state.project.objects3d = list;
    eventBus.emit('object3d:changed', { objects: list });
    if (this.state.selectedObject3dId === id) {
      eventBus.emit('object3d:selected', updated);
    }
    return updated;
  }

  deleteObject3d(id) {
    const list = this.getObjects3d();
    const next = list.filter((o) => o.id !== id);
    if (next.length === list.length) return false;
    const wasSelected = this.state.selectedObject3dId === id;
    this.state.project.objects3d = next;
    if (wasSelected) {
      this.state.selectedObject3dId = null;
      eventBus.emit('object3d:deselected', { id });
    }
    eventBus.emit('object3d:changed', { objects: next });
    return true;
  }

  selectObject3d(id) {
    const obj = this.getObject3dById(id);
    if (!obj) return;
    this.state.selectedObject3dId = id;
    eventBus.emit('object3d:selected', obj);
  }

  deselectObject3d() {
    if (!this.state.selectedObject3dId) return;
    const prevId = this.state.selectedObject3dId;
    this.state.selectedObject3dId = null;
    eventBus.emit('object3d:deselected', { id: prevId });
  }

  getSelectedObject3dId() {
    return this.state.selectedObject3dId || null;
  }

  getRoads3d() {
    return this.state.project.roads3d || [];
  }

  setRoads3d(roads) {
    this.state.project.roads3d = Array.isArray(roads) ? roads : [];
    if (
      this.state.selectedRoad3dId &&
      !this.state.project.roads3d.some((r) => r.id === this.state.selectedRoad3dId)
    ) {
      this.state.selectedRoad3dId = null;
      eventBus.emit('road3d:deselected', {});
    }
    eventBus.emit('road3d:changed', { roads: this.state.project.roads3d });
  }

  getRoad3dById(id) {
    return this.getRoads3d().find((r) => r.id === id) || null;
  }

  addRoad3d(roadData) {
    if (!roadData || !roadData.id) return null;
    const list = [...this.getRoads3d(), roadData];
    this.state.project.roads3d = list;
    eventBus.emit('road3d:changed', { roads: list });
    this.selectRoad3d(roadData.id);
    return roadData;
  }

  updateRoad3d(id, updates) {
    const list = [...this.getRoads3d()];
    const idx = list.findIndex((r) => r.id === id);
    if (idx < 0) return null;
    const updated = { ...list[idx], ...updates, id };
    list[idx] = updated;
    this.state.project.roads3d = list;
    eventBus.emit('road3d:changed', { roads: list });
    if (this.state.selectedRoad3dId === id) {
      eventBus.emit('road3d:selected', updated);
    }
    return updated;
  }

  deleteRoad3d(id) {
    const list = this.getRoads3d();
    const next = list.filter((r) => r.id !== id);
    if (next.length === list.length) return false;
    const wasSelected = this.state.selectedRoad3dId === id;
    this.state.project.roads3d = next;
    if (wasSelected) {
      this.state.selectedRoad3dId = null;
      eventBus.emit('road3d:deselected', { id });
    }
    eventBus.emit('road3d:changed', { roads: next });
    return true;
  }

  selectRoad3d(id) {
    const road = this.getRoad3dById(id);
    if (!road) return;
    this.state.selectedRoad3dId = id;
    eventBus.emit('road3d:selected', road);
  }

  deselectRoad3d() {
    if (!this.state.selectedRoad3dId) return;
    const prevId = this.state.selectedRoad3dId;
    this.state.selectedRoad3dId = null;
    eventBus.emit('road3d:deselected', { id: prevId });
  }

  getSelectedRoad3dId() {
    return this.state.selectedRoad3dId || null;
  }

  // =========================================================================
  // Topology Canvas Diagram State (Annotations, Zones, Labels, Canvas Style)
  // =========================================================================

  getTopologyDiagram() {
    if (!this.state.project.topologyDiagram) {
      this.state.project.topologyDiagram = normalizeTopologyDiagram(null);
    }
    return this.state.project.topologyDiagram;
  }

  setTopologyDiagram(rawDiagram, { silent = false } = {}) {
    this.state.project.topologyDiagram = normalizeTopologyDiagram(rawDiagram);
    const validIds = new Set(this.state.project.topologyDiagram.annotations.map((a) => a.id));
    this.state.selectedTopologyAnnotationIds = (this.state.selectedTopologyAnnotationIds || []).filter((id) => validIds.has(id));
    if (!silent) {
      eventBus.emit('topology:diagram-changed', { diagram: this.state.project.topologyDiagram });
      eventBus.emit('topology:annotation-selection-changed', {
        ids: [...this.state.selectedTopologyAnnotationIds],
        primary: this.getPrimarySelectedTopologyAnnotation()
      });
    }
    return this.state.project.topologyDiagram;
  }

  getTopologyCanvasConfig() {
    return this.getTopologyDiagram().canvas;
  }

  updateTopologyCanvasConfig(patch = {}) {
    if (!patch || typeof patch !== 'object') return this.getTopologyCanvasConfig();
    const cur = this.getTopologyDiagram();
    const mergedCanvas = {
      ...cur.canvas,
      ...patch,
      nodeDisplayFields: patch.nodeDisplayFields
        ? { ...(cur.canvas.nodeDisplayFields || {}), ...patch.nodeDisplayFields }
        : { ...(cur.canvas.nodeDisplayFields || {}) }
    };
    this.state.project.topologyDiagram = normalizeTopologyDiagram({
      canvas: mergedCanvas,
      annotations: cur.annotations
    });
    eventBus.emit('topology:diagram-changed', { diagram: this.state.project.topologyDiagram, kind: 'canvas' });
    return this.state.project.topologyDiagram.canvas;
  }

  getTopologyAnnotations() {
    return this.getTopologyDiagram().annotations;
  }

  getTopologyAnnotationById(id) {
    if (!id) return null;
    return this.getTopologyAnnotations().find((a) => a.id === id) || null;
  }

  setTopologyAnnotations(list = []) {
    const cur = this.getTopologyDiagram();
    const clean = Array.isArray(list) ? list.filter((a) => a && a.id).map((a) => ({ ...a })) : [];
    cur.annotations = clean;
    const validIds = new Set(clean.map((a) => a.id));
    this.state.selectedTopologyAnnotationIds = (this.state.selectedTopologyAnnotationIds || []).filter((id) => validIds.has(id));
    eventBus.emit('topology:diagram-changed', { diagram: cur, kind: 'annotations' });
    return clean;
  }

  addTopologyAnnotation(annoData, { select = true } = {}) {
    if (!annoData || !annoData.id) return null;
    const cur = this.getTopologyDiagram();
    const item = { ...annoData };
    if (!Number.isFinite(Number(item.zIndex))) {
      const sameGroup = cur.annotations.filter((a) => (a.kind === 'zone') === (item.kind === 'zone'));
      const maxZ = sameGroup.reduce((m, a) => Math.max(m, Number(a.zIndex) || 0), item.kind === 'zone' ? -10 : 10);
      item.zIndex = maxZ + 1;
    }
    cur.annotations = [...cur.annotations, item];
    eventBus.emit('topology:diagram-changed', { diagram: cur, kind: 'add', annotation: item });
    if (select) {
      this.selectTopologyAnnotation(item.id, { additive: false });
    }
    return item;
  }

  updateTopologyAnnotation(id, updates = {}) {
    if (!id || !updates || typeof updates !== 'object') return null;
    const cur = this.getTopologyDiagram();
    const idx = cur.annotations.findIndex((a) => a.id === id);
    if (idx < 0) return null;
    const updated = { ...cur.annotations[idx], ...updates, id };
    const next = [...cur.annotations];
    next[idx] = updated;
    cur.annotations = next;
    eventBus.emit('topology:diagram-changed', { diagram: cur, kind: 'update', annotation: updated });
    return updated;
  }

  updateTopologyAnnotationsBatch(updatesList = []) {
    if (!Array.isArray(updatesList) || updatesList.length === 0) return [];
    const cur = this.getTopologyDiagram();
    const map = new Map();
    updatesList.forEach((u) => {
      if (!u || !u.id) return;
      const patch = u.updates && typeof u.updates === 'object' ? u.updates : u;
      map.set(u.id, patch);
    });
    if (map.size === 0) return [];
    const updatedItems = [];
    cur.annotations = cur.annotations.map((a) => {
      const patch = map.get(a.id);
      if (!patch) return a;
      const merged = { ...a, ...patch, id: a.id };
      updatedItems.push(merged);
      return merged;
    });
    eventBus.emit('topology:diagram-changed', { diagram: cur, kind: 'batch', annotations: updatedItems });
    return updatedItems;
  }

  deleteTopologyAnnotations(ids = []) {
    const idSet = new Set(Array.isArray(ids) ? ids : [ids]);
    if (idSet.size === 0) return 0;
    const cur = this.getTopologyDiagram();
    const prevLen = cur.annotations.length;
    cur.annotations = cur.annotations.filter((a) => !idSet.has(a.id));
    const removed = prevLen - cur.annotations.length;
    if (removed > 0) {
      const prevSel = this.state.selectedTopologyAnnotationIds || [];
      this.state.selectedTopologyAnnotationIds = prevSel.filter((id) => !idSet.has(id));
      eventBus.emit('topology:diagram-changed', { diagram: cur, kind: 'delete', deletedIds: Array.from(idSet) });
      eventBus.emit('topology:annotation-selection-changed', {
        ids: [...this.state.selectedTopologyAnnotationIds],
        selectedIds: [...this.state.selectedTopologyAnnotationIds],
        primary: this.getPrimarySelectedTopologyAnnotation()
      });
    }
    return removed;
  }

  deleteTopologyAnnotation(id) {
    return this.deleteTopologyAnnotations([id]) > 0;
  }

  reorderTopologyAnnotation(id, direction = 'front') {
    const cur = this.getTopologyDiagram();
    const target = cur.annotations.find((a) => a.id === id);
    if (!target) return null;

    const isContainerKind = target.kind === 'zone' || target.kind === 'shape';
    const isInBackLayer = (a) => (
      a.kind === 'zone' || a.kind === 'shape'
        ? (!Number.isFinite(Number(a.zIndex)) || Number(a.zIndex) < 100)
        : (Number.isFinite(Number(a.zIndex)) && Number(a.zIndex) < 0)
    );

    if (isContainerKind) {
      // Zones & shapes always reorder within the background container layer (behind devices/cables)
      const backPeers = cur.annotations
        .filter((a) => isInBackLayer(a))
        .sort((a, b) => (Number(a.zIndex) || 0) - (Number(b.zIndex) || 0));
      const curIdx = backPeers.findIndex((a) => a.id === id);
      if (curIdx < 0) return null;
      const nextOrder = [...backPeers];
      if (direction === 'front') {
        nextOrder.splice(curIdx, 1);
        nextOrder.push(target);
      } else if (direction === 'back') {
        nextOrder.splice(curIdx, 1);
        nextOrder.unshift(target);
      } else if (direction === 'forward' && curIdx < backPeers.length - 1) {
        [nextOrder[curIdx], nextOrder[curIdx + 1]] = [nextOrder[curIdx + 1], nextOrder[curIdx]];
      } else if (direction === 'backward' && curIdx > 0) {
        [nextOrder[curIdx - 1], nextOrder[curIdx]] = [nextOrder[curIdx], nextOrder[curIdx - 1]];
      }
      const patches = nextOrder.map((a, idx) => ({ id: a.id, zIndex: -100 + idx }));
      this.updateTopologyAnnotationsBatch(patches);
      return this.getTopologyAnnotationById(id);
    }

    // Foreground elements (text, note, callout): 'back' moves behind devices (zIndex < 0), 'front' brings above devices (zIndex >= 10)
    if (direction === 'back') {
      const backPeers = cur.annotations
        .filter((a) => a.id !== id && isInBackLayer(a))
        .sort((a, b) => (Number(a.zIndex) || 0) - (Number(b.zIndex) || 0));
      const nextOrder = [target, ...backPeers];
      const patches = nextOrder.map((a, idx) => ({ id: a.id, zIndex: -100 + idx }));
      this.updateTopologyAnnotationsBatch(patches);
      return this.getTopologyAnnotationById(id);
    }

    if (direction === 'front') {
      const fgPeers = cur.annotations
        .filter((a) => a.id !== id && !isInBackLayer(a))
        .sort((a, b) => (Number(a.zIndex) || 0) - (Number(b.zIndex) || 0));
      const nextOrder = [...fgPeers, target];
      const patches = nextOrder.map((a, idx) => ({ id: a.id, zIndex: 10 + idx }));
      this.updateTopologyAnnotationsBatch(patches);
      return this.getTopologyAnnotationById(id);
    }

    const sameLayer = isInBackLayer(target);
    const peers = cur.annotations
      .filter((a) => isInBackLayer(a) === sameLayer)
      .sort((a, b) => (Number(a.zIndex) || 0) - (Number(b.zIndex) || 0));
    const curIdx = peers.findIndex((a) => a.id === id);
    if (curIdx < 0) return null;
    const nextOrder = [...peers];
    if (direction === 'forward' && curIdx < peers.length - 1) {
      [nextOrder[curIdx], nextOrder[curIdx + 1]] = [nextOrder[curIdx + 1], nextOrder[curIdx]];
    } else if (direction === 'backward' && curIdx > 0) {
      [nextOrder[curIdx - 1], nextOrder[curIdx]] = [nextOrder[curIdx], nextOrder[curIdx - 1]];
    }
    const baseZ = sameLayer ? -100 : 10;
    const patches = nextOrder.map((a, idx) => ({ id: a.id, zIndex: baseZ + idx }));
    this.updateTopologyAnnotationsBatch(patches);
    return this.getTopologyAnnotationById(id);
  }

  getSelectedTopologyAnnotationIds() {
    return Array.isArray(this.state.selectedTopologyAnnotationIds)
      ? [...this.state.selectedTopologyAnnotationIds]
      : [];
  }

  getPrimarySelectedTopologyAnnotation() {
    const ids = this.state.selectedTopologyAnnotationIds || [];
    if (ids.length === 0) return null;
    return this.getTopologyAnnotationById(ids[ids.length - 1]);
  }

  selectTopologyAnnotation(id, { additive = false } = {}) {
    if (!id || !this.getTopologyAnnotationById(id)) return [];
    const cur = this.state.selectedTopologyAnnotationIds || [];
    let next;
    if (additive) {
      next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
    } else {
      next = [id];
    }
    this.state.selectedTopologyAnnotationIds = next;
    eventBus.emit('topology:annotation-selection-changed', {
      ids: [...next],
      selectedIds: [...next],
      primary: this.getPrimarySelectedTopologyAnnotation()
    });
    return next;
  }

  setSelectedTopologyAnnotationIds(ids = []) {
    const validIds = new Set(this.getTopologyAnnotations().map((a) => a.id));
    const next = Array.from(new Set((Array.isArray(ids) ? ids : []).filter((id) => validIds.has(id))));
    this.state.selectedTopologyAnnotationIds = next;
    eventBus.emit('topology:annotation-selection-changed', {
      ids: [...next],
      selectedIds: [...next],
      primary: this.getPrimarySelectedTopologyAnnotation()
    });
    return next;
  }

  deselectTopologyAnnotations() {
    if (!this.state.selectedTopologyAnnotationIds || this.state.selectedTopologyAnnotationIds.length === 0) return;
    this.state.selectedTopologyAnnotationIds = [];
    eventBus.emit('topology:annotation-selection-changed', { ids: [], selectedIds: [], primary: null });
  }

  /**
   * Update viewport scale and position
   * @param {number} scale 
   * @param {number} x 
   * @param {number} y 
   */
  setViewport(scale, x, y) {
    this.state.viewport.scale = scale;
    this.state.viewport.x = x;
    this.state.viewport.y = y;
    eventBus.emit('viewport:changed', { scale, x, y });
  }

  /**
   * Update pointer tracking coordinates
   * @param {Object} coords 
   */
  setPointerCoordinates(coords) {
    Object.assign(this.state.pointer, coords);
    eventBus.emit('pointer:moved', this.state.pointer);
  }

  /**
   * Toggle visibility of a specific map layer
   * @param {string} layerKey 
   * @param {boolean} [isVisible] 
   */
  toggleLayer(layerKey, isVisible) {
    if (this.state.layers[layerKey] === undefined) return;
    const newVisibility = isVisible !== undefined ? isVisible : !this.state.layers[layerKey];
    this.state.layers[layerKey] = newVisibility;
    eventBus.emit('layer:visibility-changed', { layer: layerKey, visible: newVisibility });
  }

  /**
   * Toggle sidebar collapse state
   * @param {'left'|'right'} side 
   */
  toggleSidebar(side, forceOpen = undefined) {
    const hasForce = typeof forceOpen === 'boolean';
    if (side === 'left') {
      const next = hasForce ? forceOpen : !this.state.ui.leftSidebarOpen;
      if (!hasForce && next === this.state.ui.leftSidebarOpen) return;
      this.state.ui.leftSidebarOpen = next;
      eventBus.emit('ui:sidebar-toggled', { side: 'left', open: this.state.ui.leftSidebarOpen });
    } else if (side === 'right') {
      const next = hasForce ? forceOpen : !this.state.ui.rightSidebarOpen;
      if (!hasForce && next === this.state.ui.rightSidebarOpen) return;
      this.state.ui.rightSidebarOpen = next;
      eventBus.emit('ui:sidebar-toggled', { side: 'right', open: this.state.ui.rightSidebarOpen });
    }
  }

  /**
   * Set map image loaded status and dimensions
   * @param {number} width 
   * @param {number} height 
   */
  setMapLoaded(width, height) {
    this.state.project.map.naturalWidth = width;
    this.state.project.map.naturalHeight = height;
    this.state.project.map.isLoaded = true;
    eventBus.emit('map:loaded', { width, height });
  }
}

export const stateManager = new StateManager();
