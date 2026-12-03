/**
 * NetMap — Auto-Graded Jobsheet Practical Lab Engine (Phase 9C & 9D)
 * Orchestrates sandbox setup per SMKN 1 Beringin target room, troubleshooting fault injection,
 * fast real-time task evaluation (0-100 score), custom teacher jobsheet storage, and verification checksums.
 */

import { eventBus } from '../core/event-bus.js';
import { stateManager } from '../core/state-manager.js';
import { generateId } from '../utils/helpers.js';
import { sha256Hex } from '../storage/auth-manager.js';
import { DeviceSchema } from '../devices/device-schema.js';
import { CableSchema } from '../connections/cable-schema.js';
import { evaluateCableNeatness } from '../connections/cable-routing-engine.js';
import { evaluateUtpWiringCompatibility } from '../connections/cable-library.js';
import {
  isDecorationRoom,
  isPointInsideRoomOBB,
  buildBuildingDocumentationSummary
} from '../map/room-spatial-index.js';
import { BUILTIN_JOBSHEETS, validateCustomJobsheet } from './jobsheet-catalog.js';
import { BASIC_SYLLABUS_LEVELS, BASIC_SYLLABUS_LABS } from './basic-syllabus-catalog.js';

const CUSTOM_JOBSHEETS_KEY = 'netmap_custom_jobsheets_v1';
const BASIC_PROGRESS_KEY = 'netmap_basic_syllabus_progress_v1';
const BASIC_FREEMODE_KEY = 'netmap_basic_syllabus_freemode_v1';

function parseIpOctets(ipStr) {
  const clean = String(ipStr || '').trim().split('/')[0];
  const parts = clean.split('.').map((n) => parseInt(n, 10));
  if (parts.length !== 4 || parts.some((p) => !Number.isFinite(p) || p < 0 || p > 255)) return null;
  return parts;
}

function ipInCidr(ipStr, cidrStr) {
  const ip = parseIpOctets(ipStr);
  if (!ip) return false;
  const [netRaw, pfxRaw] = String(cidrStr || '').split('/');
  const net = parseIpOctets(netRaw);
  const pfx = parseInt(pfxRaw || '24', 10);
  if (!net || !Number.isFinite(pfx) || pfx < 0 || pfx > 32) return false;
  const mask = pfx === 0 ? 0 : ((0xffffffff << (32 - pfx)) >>> 0);
  const ipInt = (((ip[0] << 24) | (ip[1] << 16) | (ip[2] << 8) | ip[3]) >>> 0);
  const netInt = (((net[0] << 24) | (net[1] << 16) | (net[2] << 8) | net[3]) >>> 0);
  return ((ipInt & mask) >>> 0) === ((netInt & mask) >>> 0);
}

function matchesDeviceRole(device, roleToken) {
  const token = String(roleToken || '').toLowerCase();
  const type = String(device?.type || '').toLowerCase();
  const cat = String(device?.category || '').toLowerCase();
  if (token === 'router') return type.includes('router');
  if (token === 'switch') return type.includes('switch');
  if (token === 'ap' || token === 'access-point') return type.includes('access-point') || type === 'ap';
  if (token === 'pc' || token === 'end') return cat === 'enddevice' || type === 'pc' || type === 'laptop' || type === 'server';
  if (token === 'core') return cat === 'core' || type.includes('router') || type.includes('core-switch');
  if (token === 'any') return true;
  return type === token || cat === token;
}

export class JobsheetEngine {
  /**
   * @param {Object} options
   * @param {import('../devices/device-manager.js').DeviceManager} options.deviceManager
   * @param {import('../connections/cable-manager.js').CableManager} options.cableManager
   * @param {import('../storage/project-storage.js').ProjectStorage} [options.projectStorage]
   * @param {() => import('../map/map-3d-engine.js').Map3DEngine} [options.getMap3DEngine]
   */
  constructor({
    deviceManager,
    cableManager,
    projectStorage = null,
    getMap3DEngine = null,
    getSimulator = null,
    getPacketTracerCanvas = null
  }) {
    this.deviceManager = deviceManager;
    this.cableManager = cableManager;
    this.projectStorage = projectStorage;
    this.getMap3DEngine = getMap3DEngine;
    this.getSimulator = getSimulator;
    this.getPacketTracerCanvas = getPacketTracerCanvas;

    this.customJobsheets = this._loadCustomJobsheets();
    this.basicProgress = this._loadBasicProgress();
    this.basicFreeMode = this._loadBasicFreeMode();
    this.activeJobsheet = null;
    this.targetRoomId = null;
    this.startedAt = null;
    this.starterKeyToId = new Map();
    this.pingHistory = [];
    this.webHistory = [];
    this.dhcpLeasedDeviceIds = new Set();
    this.injectedBugMeta = null;
    this.lastEvaluation = null;
    this._isEvaluating = false;

    this.bindEvents();
  }

  _loadCustomJobsheets() {
    try {
      if (typeof localStorage === 'undefined') return [];
      const raw = localStorage.getItem(CUSTOM_JOBSHEETS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  _saveCustomJobsheets() {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem(CUSTOM_JOBSHEETS_KEY, JSON.stringify(this.customJobsheets));
    } catch { /* ignore */ }
  }

  _loadBasicProgress() {
    try {
      if (typeof localStorage === 'undefined') return {};
      const raw = localStorage.getItem(BASIC_PROGRESS_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch { return {}; }
  }

  _saveBasicProgress() {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem(BASIC_PROGRESS_KEY, JSON.stringify(this.basicProgress));
    } catch { /* ignore */ }
  }

  _loadBasicFreeMode() {
    try {
      if (typeof localStorage === 'undefined') return false;
      return localStorage.getItem(BASIC_FREEMODE_KEY) === '1';
    } catch { return false; }
  }

  setBasicFreeMode(enabled) {
    this.basicFreeMode = Boolean(enabled);
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(BASIC_FREEMODE_KEY, this.basicFreeMode ? '1' : '0');
      }
    } catch { /* ignore */ }
    eventBus.emit('jobsheet:catalog-updated');
    return this.basicFreeMode;
  }

  getBasicSyllabusLevels() {
    return BASIC_SYLLABUS_LEVELS;
  }

  getBasicSyllabusLabs() {
    return BASIC_SYLLABUS_LABS;
  }

  getBasicSyllabusProgress() {
    return this.basicProgress || {};
  }

  isBasicLabUnlocked(labId) {
    if (this.basicFreeMode) return true;
    const idx = BASIC_SYLLABUS_LABS.findIndex((l) => l.id === labId);
    if (idx <= 0) return true;
    const prevLab = BASIC_SYLLABUS_LABS[idx - 1];
    return Boolean(this.basicProgress?.[prevLab.id]?.passed);
  }

  getNextBasicLab(currentLabId) {
    const idx = BASIC_SYLLABUS_LABS.findIndex((l) => l.id === currentLabId);
    if (idx < 0 || idx >= BASIC_SYLLABUS_LABS.length - 1) return null;
    return BASIC_SYLLABUS_LABS[idx + 1];
  }

  getSmkJobsheets() {
    return [...BUILTIN_JOBSHEETS, ...this.customJobsheets];
  }

  getAllJobsheets() {
    return [...BUILTIN_JOBSHEETS, ...BASIC_SYLLABUS_LABS, ...this.customJobsheets];
  }

  getJobsheetById(id) {
    return this.getAllJobsheets().find((j) => j.id === id) || null;
  }

  /**
   * Validate and register a Teacher Custom Jobsheet JSON into catalog.
   * @param {Object|string} rawJsonOrObj
   * @returns {{ valid: boolean, errors: string[], jobsheet: Object|null }}
   */
  importCustomJobsheet(rawJsonOrObj) {
    let obj = rawJsonOrObj;
    if (typeof rawJsonOrObj === 'string') {
      try {
        obj = JSON.parse(rawJsonOrObj);
      } catch {
        return { valid: false, errors: ['Teks JSON tidak valid (syntax error).'], jobsheet: null };
      }
    }
    const res = validateCustomJobsheet(obj);
    if (!res.valid || !res.jobsheet) return res;

    const idx = this.customJobsheets.findIndex((j) => j.id === res.jobsheet.id);
    if (idx >= 0) this.customJobsheets[idx] = res.jobsheet;
    else this.customJobsheets.push(res.jobsheet);
    this._saveCustomJobsheets();
    eventBus.emit('jobsheet:catalog-updated', { jobsheets: this.getAllJobsheets() });
    return res;
  }

  deleteCustomJobsheet(id) {
    const before = this.customJobsheets.length;
    this.customJobsheets = this.customJobsheets.filter((j) => j.id !== id);
    if (this.customJobsheets.length !== before) {
      this._saveCustomJobsheets();
      eventBus.emit('jobsheet:catalog-updated', { jobsheets: this.getAllJobsheets() });
      return true;
    }
    return false;
  }

  /**
   * Resolve the best matching SMKN 1 Beringin target building with 3-tier graceful fallback:
   * (1) presetId match -> (2) keyword match on name/URL -> (3) first non-decoration building or null.
   * @param {Object} jobsheet
   * @param {string} [roomMatchOverride='']
   * @returns {Object|null}
   */
  resolveTargetRoom(jobsheet, roomMatchOverride = '') {
    const rooms = (stateManager.getRooms3d?.() || []).filter((r) => !isDecorationRoom(r));
    if (rooms.length === 0) return null;

    const matchKey = String(roomMatchOverride || jobsheet?.targetRoomPreset || '').trim().toLowerCase();
    const keywords = [
      ...(matchKey ? [matchKey] : []),
      ...(Array.isArray(jobsheet?.targetRoomKeywords) ? jobsheet.targetRoomKeywords : [])
    ].filter(Boolean);

    // Tier 1: presetId / URL match
    if (matchKey) {
      const byPreset = rooms.find((r) =>
        String(r.presetId || '').toLowerCase().includes(matchKey)
        || String(r.customModelUrl || '').toLowerCase().includes(matchKey)
      );
      if (byPreset) return byPreset;
    }

    // Tier 2: case-insensitive keyword match on room name or doc.roomCode
    for (const kw of keywords) {
      const byName = rooms.find((r) =>
        String(r.name || '').toLowerCase().includes(kw)
        || String(r.doc?.roomCode || '').toLowerCase().includes(kw)
      );
      if (byName) return byName;
    }

    // Tier 3: graceful fallback to first main building
    return rooms[0];
  }

  _getSpatialOptions() {
    const projectMap = stateManager.getState?.()?.project?.map || {};
    return {
      mapWidthMeters: this.cableManager?.mapWidthMeters || 170,
      naturalWidth: projectMap.naturalWidth || 1024,
      naturalHeight: projectMap.naturalHeight || 1024,
      allRooms: stateManager.getRooms3d?.() || []
    };
  }

  /**
   * Start a guided Jobsheet inside an isolated Student Practice Sandbox.
   * @param {string|Object} jobsheetOrId
   * @returns {{ jobsheet: Object, targetRoom: Object|null, evaluation: Object }|null}
   */
  startJobsheet(jobsheetOrId) {
    const js = typeof jobsheetOrId === 'string'
      ? this.getJobsheetById(jobsheetOrId)
      : jobsheetOrId;
    if (!js) return null;

    const keepDevices = js.setupMode === 'keep-current' || js.setupMode === 'clear-target-room';
    if (this.projectStorage?.forkToPracticeSandbox) {
      this.projectStorage.forkToPracticeSandbox({
        keepDevices,
        sandboxId: js.id,
        label: `Jobsheet ${js.code || js.id}`,
        jobsheetId: js.id
      });
    } else {
      stateManager.setSessionMode?.('student-sandbox', { jobsheetId: js.id });
    }

    const targetRoom = this.resolveTargetRoom(js);
    this.activeJobsheet = js;
    this.targetRoomId = targetRoom?.id || null;
    this.startedAt = Date.now();
    this.starterKeyToId = new Map();
    this.pingHistory = [];
    this.webHistory = [];
    this.dhcpLeasedDeviceIds.clear();
    this.injectedBugMeta = null;

    const anchorX = typeof targetRoom?.x === 'number' ? targetRoom.x : 0.50;
    const anchorY = typeof targetRoom?.y === 'number' ? targetRoom.y : 0.50;

    // Setup arena according to setupMode
    if (js.setupMode === 'clear-target-room' && targetRoom) {
      const opts = this._getSpatialOptions();
      const devs = this.deviceManager?.getAllDevices?.() || [];
      devs.forEach((d) => {
        if (d?.position && isPointInsideRoomOBB(d.position.x, d.position.y, targetRoom, opts)) {
          this.deviceManager.deleteDevice(d.id);
        }
      });
    } else if (js.setupMode === 'topology-canvas') {
      // Clear current sandbox canvas cleanly so lab starts with exact focused topology
      (this.cableManager?.getAllConnections?.() || []).slice().forEach((c) => this.cableManager?.deleteConnection?.(c.id));
      (this.deviceManager?.getAllDevices?.() || []).slice().forEach((d) => this.deviceManager?.deleteDevice?.(d.id));
      this._seedStarterTopology(js, anchorX, anchorY);
      stateManager.setWorkspaceMode?.('network');
      if (stateManager.getViewMode?.() !== 'topology') {
        stateManager.setViewMode?.('topology');
      }
      setTimeout(() => {
        this.getPacketTracerCanvas?.()?.fitToScreen?.();
      }, 60);
    } else if (js.setupMode === 'starter-topology' || js.setupMode === 'inject-troubleshooting-bugs') {
      this._seedStarterTopology(js, anchorX, anchorY);
    }

    if (js.setupMode === 'inject-troubleshooting-bugs') {
      this.injectedBugMeta = this._injectThreeTroubleshootingBugs();
    }

    this.projectStorage?.captureSandboxBaseline?.();
    stateManager.setActiveJobsheetId?.(js.id);

    const evaluation = this.evaluateAll();
    eventBus.emit('jobsheet:started', { jobsheet: js, targetRoom, evaluation });
    return { jobsheet: js, targetRoom, evaluation };
  }

  _seedStarterTopology(js, anchorX, anchorY) {
    const keyToId = new Map();
    const starterDevs = Array.isArray(js.starterDevices) ? js.starterDevices : [];
    const starterCabs = Array.isArray(js.starterCables) ? js.starterCables : [];

    starterDevs.forEach((sd, idx) => {
      const id = generateId(`jsdev-${sd.key || 'd'}`);
      const netInit = {
        ip: sd.ip || sd.network?.ip || '',
        subnet: sd.subnet || sd.network?.subnet || '255.255.255.0',
        vlan: Number(sd.vlan ?? sd.network?.vlan ?? 1),
        gateway: sd.gateway || sd.network?.gateway || '',
        dns: sd.dns || sd.network?.dns || '',
        ...(sd.network || {}),
        ...(sd.interfaces ? { interfaces: structuredClone(sd.interfaces) } : {})
      };
      const devObj = DeviceSchema.create({
        id,
        name: sd.name,
        type: sd.type,
        category: sd.category || 'core',
        slotId: sd.slotId || undefined,
        labKey: sd.key || `d${idx}`,
        ports: Array.isArray(sd.ports) ? structuredClone(sd.ports) : undefined,
        position: {
          x: Math.max(0.05, Math.min(0.95, sd.logicalPos ? (sd.logicalPos.x / 800) : (anchorX + (Number(sd.offsetX) || 0)))),
          y: Math.max(0.05, Math.min(0.95, sd.logicalPos ? (sd.logicalPos.y / 500) : (anchorY + (Number(sd.offsetY) || 0))))
        },
        logicalPosition: sd.logicalPos ? { x: sd.logicalPos.x, y: sd.logicalPos.y } : undefined,
        spatial3d: { elevationMeters: Number(sd.elevation) || 1.0 },
        network: netInit,
        status: 'online'
      });
      devObj.labKey = sd.key || `d${idx}`;
      if (sd.logicalPos) devObj.logicalPosition = { x: sd.logicalPos.x, y: sd.logicalPos.y };
      if (sd.slotId) devObj.slotId = sd.slotId;
      if (Array.isArray(sd.ports)) devObj.ports = structuredClone(sd.ports);
      devObj.network = { ...(devObj.network || {}), ...netInit };
      this.deviceManager?.addDevice?.(devObj);
      keyToId.set(sd.key, id);
    });

    this.starterKeyToId = keyToId;

    starterCabs.forEach((sc) => {
      const srcId = keyToId.get(sc.from);
      const dstId = keyToId.get(sc.to);
      if (!srcId || !dstId) return;
      const cat = sc.cableCategory || 'cat6';
      const wiring = cat === 'utp-straight' ? 'straight' : (cat === 'utp-cross' ? 'cross' : (sc.utpWiring || 'auto'));
      const cabObj = CableSchema.create({
        id: generateId('jscab'),
        name: sc.name || `Link ${sc.from} -> ${sc.to}`,
        source: srcId,
        destination: dstId,
        type: sc.type || 'ethernet',
        cableCategory: cat,
        status: 'active',
        details: {
          portSource: sc.portSource || '',
          portDestination: sc.portDestination || '',
          utpWiring: wiring
        }
      });
      this.cableManager?.addConnection?.(cabObj);
    });
  }

  /**
   * Inject 3 realistic troubleshooting faults for Jobsheet 5 (UKK):
   * 1) Layer 1: mark backbone cable as 'damaged'
   * 2) Layer 2: set first PC to mismatched VLAN 999
   * 3) Layer 3: set second PC to wrong subnet 10.99.99.50 / wrong gateway 10.99.99.1
   */
  _injectThreeTroubleshootingBugs() {
    const cables = this.cableManager?.getAllConnections?.() || [];
    const devices = this.deviceManager?.getAllDevices?.() || [];
    const meta = { bugCableId: null, bugVlanDeviceId: null, bugIpDeviceId: null };

    const backbone = cables.find((c) => c.type === 'fiber') || cables[0] || null;
    if (backbone) {
      this.cableManager.updateConnection(backbone.id, { status: 'damaged' });
      meta.bugCableId = backbone.id;
    }

    const endDevs = devices.filter((d) => d.category === 'endDevice' || d.type === 'pc' || d.type === 'laptop');
    if (endDevs[0]) {
      this.deviceManager.updateDevice(endDevs[0].id, {
        network: { ...(endDevs[0].network || {}), vlan: 999 }
      });
      meta.bugVlanDeviceId = endDevs[0].id;
    }
    if (endDevs[1]) {
      this.deviceManager.updateDevice(endDevs[1].id, {
        network: {
          ...(endDevs[1].network || {}),
          ip: '10.99.99.50',
          gateway: '10.99.99.1'
        }
      });
      meta.bugIpDeviceId = endDevs[1].id;
    }
    return meta;
  }

  restartActiveJobsheet() {
    if (!this.activeJobsheet) return null;
    return this.startJobsheet(this.activeJobsheet);
  }

  stopJobsheet() {
    const prev = this.activeJobsheet;
    this.activeJobsheet = null;
    this.targetRoomId = null;
    this.startedAt = null;
    this.pingHistory = [];
    this.dhcpLeasedDeviceIds.clear();
    this.injectedBugMeta = null;
    this.lastEvaluation = null;
    stateManager.setActiveJobsheetId?.(null);
    eventBus.emit('jobsheet:stopped', { prevJobsheet: prev });
  }

  recordPingResult(res) {
    if (!res || this._isEvaluating) return;
    this.pingHistory.push({
      success: Boolean(res.success),
      sourceId: res.sourceId || '',
      targetId: res.targetId || '',
      sourceIp: res.sourceIp || '',
      targetIp: res.targetIp || '',
      at: Date.now()
    });
    if (this.activeJobsheet) {
      this.evaluateAll();
    }
  }

  recordWebResult(res) {
    if (!res || this._isEvaluating) return;
    this.webHistory.push({
      success: Boolean(res.success),
      host: String(res.host || '').toLowerCase(),
      resolvedIp: res.resolvedIp || '',
      httpStatus: res.httpStatus || 0,
      at: Date.now()
    });
    if (this.activeJobsheet) {
      this.evaluateAll();
    }
  }

  recordDhcpLease(deviceId) {
    if (this._isEvaluating) return;
    if (deviceId) this.dhcpLeasedDeviceIds.add(deviceId);
    if (this.activeJobsheet) {
      this.evaluateAll();
    }
  }

  _resolveLabDevice(key, devices = []) {
    if (!key) return null;
    const mappedId = this.starterKeyToId?.get?.(key);
    if (mappedId) {
      const byId = devices.find((d) => d.id === mappedId) || this.deviceManager?.getDeviceById?.(mappedId);
      if (byId) return byId;
    }
    return devices.find((d) => d.labKey === key || d.id === key || d.name === key) || null;
  }

  /**
   * Evaluate all tasks of the active Jobsheet deterministically in < 5ms.
   * @returns {Object|null}
   */
  evaluateAll() {
    if (!this.activeJobsheet || this._isEvaluating) return this.lastEvaluation;
    this._isEvaluating = true;
    try {
      const js = this.activeJobsheet;
      const devices = this.deviceManager?.getAllDevices?.() || [];
      const connections = this.cableManager?.getAllConnections?.() || [];
      const rooms = stateManager.getRooms3d?.() || [];
      const spatialOpts = this._getSpatialOptions();

      const evaluatedTasks = js.tasks.map((task) => {
        const res = this._evaluateSingleTask(task.evaluator || {}, {
          js,
          devices,
          connections,
          rooms,
          spatialOpts
        });
        return {
          ...task,
          passed: Boolean(res.passed),
          detail: String(res.detail || '')
        };
      });

      const totalWeight = evaluatedTasks.reduce((acc, t) => acc + (Number(t.weight) || 0), 0) || 100;
      const earnedWeight = evaluatedTasks.reduce((acc, t) => acc + (t.passed ? (Number(t.weight) || 0) : 0), 0);
      const score = Math.round((earnedWeight / totalWeight) * 100);
      const passedCount = evaluatedTasks.filter((t) => t.passed).length;
      const elapsedSeconds = this.startedAt ? Math.max(0, Math.round((Date.now() - this.startedAt) / 1000)) : 0;

      // Persist basic syllabus completion progress (unlocks next lab at score >= 75)
      if (js.track === 'basic-syllabus') {
        const prev = this.basicProgress[js.id] || { bestScore: 0, passed: false };
        const nowPassed = prev.passed || score >= 75;
        const nextBest = Math.max(Number(prev.bestScore || 0), score);
        if (nextBest !== prev.bestScore || nowPassed !== prev.passed) {
          this.basicProgress[js.id] = {
            bestScore: nextBest,
            passed: nowPassed,
            completedAt: nowPassed ? (prev.completedAt || new Date().toISOString()) : null
          };
          this._saveBasicProgress();
          eventBus.emit('jobsheet:catalog-updated');
        }
      }

      const summary = {
        jobsheet: js,
        targetRoomId: this.targetRoomId,
        tasks: evaluatedTasks,
        passedCount,
        totalCount: evaluatedTasks.length,
        score,
        isComplete: passedCount === evaluatedTasks.length && evaluatedTasks.length > 0,
        elapsedSeconds
      };
      this.lastEvaluation = summary;
      eventBus.emit('jobsheet:evaluated', summary);
      return summary;
    } finally {
      this._isEvaluating = false;
    }
  }

  _evaluateSingleTask(ev, { js, devices, connections, spatialOpts }) {
    const type = String(ev?.type || '');

    if (type === 'devices-in-room') {
      const targetRoom = (this.targetRoomId && stateManager.getRoom3dById?.(this.targetRoomId))
        || this.resolveTargetRoom(js, ev.roomMatch);
      const candidates = targetRoom
        ? buildBuildingDocumentationSummary(targetRoom, devices, connections, [], spatialOpts).devicesInside
        : devices;
      const reqs = Array.isArray(ev.requires) ? ev.requires : ['router', 'switch'];
      const missing = reqs.filter((role) => !candidates.some((d) => matchesDeviceRole(d, role)));
      return {
        passed: missing.length === 0,
        detail: missing.length === 0
          ? `${candidates.length} perangkat terdeteksi di ${targetRoom?.name || 'area praktik'}`
          : `Kurang: ${missing.join(', ')}`
      };
    }

    if (type === 'neat-cables-count') {
      const minCount = Number(ev.minCount) || 1;
      const minNeat = Number(ev.minNeatness) || 75;
      let neatCount = 0;
      for (const c of connections) {
        if (c.status === 'damaged') continue;
        const rep = evaluateCableNeatness(c, {
          devices,
          mapWidthMeters: spatialOpts.mapWidthMeters
        });
        if ((rep?.score ?? 0) >= minNeat) neatCount += 1;
      }
      return {
        passed: neatCount >= minCount,
        detail: `${neatCount}/${minCount} kabel rapi (skor >= ${minNeat})`
      };
    }

    if (type === 'subnet-configured') {
      const cidr = ev.cidr || '192.168.10.0/24';
      const minHosts = Number(ev.minHosts) || 2;
      const matchedIps = new Set();
      for (const d of devices) {
        if (ipInCidr(d.network?.ip, cidr)) matchedIps.add(d.network.ip);
        Object.values(d.simConfig?.interfaces || {}).forEach((ifc) => {
          if (ipInCidr(ifc?.ip, cidr)) matchedIps.add(String(ifc.ip).split('/')[0]);
        });
      }
      return {
        passed: matchedIps.size >= minHosts,
        detail: `${matchedIps.size}/${minHosts} host aktif di ${cidr}`
      };
    }

    if (type === 'multi-subnet-configured') {
      const cidrs = Array.isArray(ev.cidrs) ? ev.cidrs : [];
      const missing = cidrs.filter((cidr) => !devices.some((d) => {
        if (ipInCidr(d.network?.ip, cidr)) return true;
        return Object.values(d.simConfig?.interfaces || {}).some((ifc) => ipInCidr(ifc?.ip, cidr));
      }));
      return {
        passed: missing.length === 0 && cidrs.length > 0,
        detail: missing.length === 0 ? 'Semua subnet aktif' : `Belum aktif: ${missing.join(', ')}`
      };
    }

    if (type === 'vlans-configured') {
      const reqVlans = Array.isArray(ev.vlans) ? ev.vlans.map(Number) : [10, 20];
      const present = new Set();
      for (const d of devices) {
        if (Number(d.network?.vlan) > 0) present.add(Number(d.network.vlan));
        Object.values(d.network?.interfaces || {}).forEach((ifc) => {
          if (Number(ifc?.vlan) > 0) present.add(Number(ifc.vlan));
          if (Array.isArray(ifc?.allowedVlans)) ifc.allowedVlans.forEach((v) => present.add(Number(v)));
        });
        Object.values(d.simConfig?.interfaces || {}).forEach((ifc) => {
          if (Number(ifc?.accessVlan) > 0) present.add(Number(ifc.accessVlan));
          if (Number(ifc?.nativeVlan) > 0) present.add(Number(ifc.nativeVlan));
          if (Array.isArray(ifc?.trunkVlans)) ifc.trunkVlans.forEach((v) => present.add(Number(v)));
        });
      }
      const missing = reqVlans.filter((v) => !present.has(v));
      return {
        passed: missing.length === 0,
        detail: missing.length === 0 ? `VLAN ${reqVlans.join(', ')} aktif` : `Kurang VLAN: ${missing.join(', ')}`
      };
    }

    if (type === 'trunk-port-configured') {
      const minCount = Number(ev.minCount) || 1;
      const reqVlans = Array.isArray(ev.requiredVlans) ? ev.requiredVlans.map(Number) : [];
      let count = 0;
      for (const d of devices) {
        const allIfs = [...Object.values(d.network?.interfaces || {}), ...Object.values(d.simConfig?.interfaces || {})];
        allIfs.forEach((ifc) => {
          if (String(ifc?.mode || '').toLowerCase() !== 'trunk') return;
          if (reqVlans.length > 0) {
            const allowed = Array.isArray(ifc?.allowedVlans) ? ifc.allowedVlans.map(Number) : (Array.isArray(ifc?.trunkVlans) ? ifc.trunkVlans.map(Number) : []);
            if (!reqVlans.every((v) => allowed.includes(v))) return;
          }
          count += 1;
        });
      }
      return {
        passed: count >= minCount,
        detail: `${count}/${minCount} port mode trunk${reqVlans.length ? ` (VLAN ${reqVlans.join(',')})` : ''}`
      };
    }

    if (type === 'dhcp-server-enabled') {
      const ok = devices.some((d) =>
        Object.values(d.network?.dhcp?.servers || {}).some((s) => Boolean(s?.enabled)) ||
        Object.values(d.simConfig?.dhcpServers || {}).some((s) => Boolean(s?.enabled))
      );
      return { passed: ok, detail: ok ? 'DHCP Server aktif' : 'DHCP Server belum aktif' };
    }

    if (type === 'nat-masquerade-enabled') {
      const scopeDevs = ev.deviceKey ? [this._resolveLabDevice(ev.deviceKey, devices)].filter(Boolean) : devices;
      const ok = scopeDevs.some((d) =>
        Boolean(d.network?.nat?.masquerade) ||
        Object.values(d.network?.interfaces || {}).some((i) => Boolean(i?.natMasquerade)) ||
        Boolean(d.simConfig?.nat?.masquerade)
      );
      return { passed: ok, detail: ok ? 'NAT Masquerade aktif' : 'NAT Masquerade belum aktif' };
    }

    if (type === 'dhcp-client-leased') {
      const leased = this.dhcpLeasedDeviceIds.size > 0
        || devices.some((d) => Boolean(d.simConfig?.dhcpLease?.ip) || ((d.category === 'endDevice' || d.category === 'end-device') && parseIpOctets(d.network?.ip)));
      return { passed: leased, detail: leased ? 'Client memperoleh IP otomatis' : 'Belum ada lease DHCP client' };
    }

    if (type === 'fiber-backbone-ducted') {
      const minNeat = Number(ev.minNeatness) || 75;
      const foLinks = connections.filter((c) => c.type === 'fiber' || String(c.cableCategory || '').startsWith('fiber'));
      const goodFo = foLinks.find((c) => {
        const hasConduit = Boolean(c.details?.conduitType && c.details.conduitType !== 'none');
        const rep = evaluateCableNeatness(c, { devices, mapWidthMeters: spatialOpts.mapWidthMeters });
        return hasConduit && (rep?.score ?? 0) >= minNeat;
      });
      return {
        passed: Boolean(goodFo),
        detail: goodFo ? 'Backbone FO ber-ducting rapi' : 'Belum ada kabel FO dengan ducting/tray & skor >= 75'
      };
    }

    if (type === 'ceiling-ap-mounted') {
      const minZ = Number(ev.minElevation) || 2.5;
      const ap = devices.find((d) =>
        matchesDeviceRole(d, 'access-point') && (Number(d.spatial3d?.elevationMeters) || 0) >= minZ
      );
      return {
        passed: Boolean(ap),
        detail: ap ? `${ap.name} terpasang di Z=${Number(ap.spatial3d.elevationMeters).toFixed(1)}m` : `Pasang AP dengan elevasi Z >= ${minZ}m`
      };
    }

    if (type === 'ssid-configured') {
      const scopeDevs = ev.deviceKey ? [this._resolveLabDevice(ev.deviceKey, devices)].filter(Boolean) : devices;
      const ap = scopeDevs.find((d) => {
        if (!ev.deviceKey && !matchesDeviceRole(d, 'access-point')) return false;
        const ssid = String(d.network?.wireless?.ssid || d.wirelessCoverage?.ssid || d.network?.ssid || '').trim();
        if (!ssid) return false;
        if (ev.requireWpa2) {
          return d.network?.wireless?.security === 'wpa2' && String(d.network?.wireless?.password || '').trim().length >= 4;
        }
        return true;
      });
      const foundSsid = ap ? (ap.network?.wireless?.ssid || ap.wirelessCoverage?.ssid || ap.network?.ssid) : '';
      return {
        passed: Boolean(ap),
        detail: ap
          ? `SSID: ${foundSsid}${ev.requireWpa2 ? ' (WPA2 aktif)' : ''}`
          : (ev.requireWpa2 ? 'Atur SSID & aktifkan keamanan WPA2 + password pada AP' : 'Belum ada SSID WiFi dikonfigurasi pada AP')
      };
    }

    // =========================================================================
    // Basic 5-Level Syllabus Evaluators (Topology-Canvas Mode)
    // =========================================================================
    if (type === 'cable-wiring-correct') {
      const fromDev = ev.fromKey ? this._resolveLabDevice(ev.fromKey, devices) : null;
      const toDev = ev.toKey ? this._resolveLabDevice(ev.toKey, devices) : null;
      if (ev.fromKey && ev.toKey) {
        if (!fromDev || !toDev) return { passed: false, detail: 'Perangkat pasangan belum ditemukan' };
        const link = connections.find((c) => c.status !== 'damaged' && c.status !== 'inactive' && (
          (c.source === fromDev.id && c.destination === toDev.id) ||
          (c.source === toDev.id && c.destination === fromDev.id)
        ));
        if (!link) return { passed: false, detail: `Belum ada kabel antara ${fromDev.name} dan ${toDev.name}` };
        const wCheck = evaluateUtpWiringCompatibility(link, fromDev, toDev, { strictAutoMdix: Boolean(ev.strictExplicit) });
        const expectedOk = !ev.expectedWiring || wCheck.actual === ev.expectedWiring;
        const ok = wCheck.ok && expectedOk;
        return {
          passed: ok,
          detail: ok
            ? `${fromDev.name} <-> ${toDev.name}: ${wCheck.actual === 'cross' ? 'UTP Crossover' : 'UTP Straight-Through'} benar`
            : (wCheck.reason || `Gunakan kabel ${ev.expectedWiring === 'cross' ? 'UTP Crossover' : 'UTP Straight-Through'}`)
        };
      }
      const utpLinks = connections.filter((c) => c.type === 'ethernet' || c.cableCategory?.startsWith('utp-'));
      const bad = utpLinks.find((c) => {
        const a = devices.find((d) => d.id === c.source);
        const b = devices.find((d) => d.id === c.destination);
        return !evaluateUtpWiringCompatibility(c, a, b, { strictAutoMdix: Boolean(ev.strictExplicit) }).ok;
      });
      return {
        passed: utpLinks.length > 0 && !bad,
        detail: utpLinks.length === 0 ? 'Belum ada kabel UTP terpasang' : (!bad ? 'Semua kabel UTP sesuai aturan Straight/Cross' : 'Ada kabel UTP yang salah tipe Straight/Cross')
      };
    }

    if (type === 'static-ip-pair') {
      const keys = Array.isArray(ev.keys) ? ev.keys : [];
      const cidr = ev.cidr || '192.168.1.0/24';
      const ips = new Set();
      let validCount = 0;
      for (const k of keys) {
        const d = this._resolveLabDevice(k, devices);
        const ip = String(d?.network?.ip || '').split('/')[0].trim();
        if (d && ip && ipInCidr(ip, cidr)) {
          validCount += 1;
          ips.add(ip);
        }
      }
      const noDup = ips.size === keys.length;
      const ok = keys.length > 0 && validCount === keys.length && noDup;
      return {
        passed: ok,
        detail: ok
          ? `IP valid & unik pada ${cidr} (${[...ips].join(', ')})`
          : (validCount === keys.length && !noDup ? 'IP ganda terdeteksi — gunakan IP berbeda' : `${validCount}/${keys.length} perangkat sudah ber-IP pada ${cidr}`)
      };
    }

    if (type === 'ping-pair-success') {
      const src = this._resolveLabDevice(ev.fromKey, devices);
      const dst = this._resolveLabDevice(ev.toKey, devices);
      if (!src || !dst) return { passed: false, detail: 'Perangkat sumber/tujuan tidak ditemukan' };
      const sim = this.getSimulator?.();
      if (sim?.simulatePing) {
        const live = sim.simulatePing(src.id, dst.id);
        return {
          passed: Boolean(live?.success),
          detail: live?.success
            ? `Ping ${src.name} -> ${dst.name} berhasil (${live.targetIp})`
            : `Belum terhubung: ${live?.reason || live?.summary || 'Ping gagal'}`
        };
      }
      const hit = this.pingHistory.some((p) => p.success && p.sourceId === src.id && p.targetId === dst.id);
      return { passed: hit, detail: hit ? 'Ping berhasil' : `Jalankan Ping dari ${src.name} ke ${dst.name}` };
    }

    if (type === 'ping-pair-blocked') {
      const src = this._resolveLabDevice(ev.fromKey, devices);
      const dst = this._resolveLabDevice(ev.toKey, devices);
      if (!src || !dst) return { passed: false, detail: 'Perangkat tidak ditemukan' };
      const hasSrcIp = Boolean(parseIpOctets(src.network?.ip));
      const hasDstIp = Boolean(parseIpOctets(dst.network?.ip));
      const hasSrcLink = connections.some((c) => c.status === 'active' && (c.source === src.id || c.destination === src.id));
      const hasDstLink = connections.some((c) => c.status === 'active' && (c.source === dst.id || c.destination === dst.id));
      if (!hasSrcIp || !hasDstIp || !hasSrcLink || !hasDstLink) {
        return { passed: false, detail: 'Pastikan kedua PC tersambung kabel & memiliki IP terlebih dahulu' };
      }
      const sim = this.getSimulator?.();
      const live = sim?.simulatePing?.(src.id, dst.id);
      const blocked = live ? !live.success : false;
      return {
        passed: blocked,
        detail: blocked
          ? `Isolasi VLAN terbukti (${src.name} -> ${dst.name} terblokir)`
          : `${src.name} masih bisa Ping ke ${dst.name} — pisahkan ke VLAN berbeda`
      };
    }

    if (type === 'subinterface-configured') {
      const rtr = ev.deviceKey ? this._resolveLabDevice(ev.deviceKey, devices) : devices.find((d) => matchesDeviceRole(d, 'router'));
      const reqVlans = Array.isArray(ev.vlans) ? ev.vlans.map(Number) : [10, 20];
      if (!rtr) return { passed: false, detail: 'Router tidak ditemukan' };
      const ifMap = rtr.network?.interfaces || {};
      const found = new Set();
      Object.entries(ifMap).forEach(([name, cfg]) => {
        if (!cfg || cfg.status === 'down' || !parseIpOctets(cfg.ip)) return;
        if (cfg.isSubInterface || /\.\d+$/.test(name) || cfg.encapsulation === 'dot1q') {
          found.add(Number(cfg.vlan || 1));
        }
      });
      const missing = reqVlans.filter((v) => !found.has(v));
      return {
        passed: missing.length === 0,
        detail: missing.length === 0
          ? `Sub-interface dot1Q VLAN ${reqVlans.join(', ')} aktif di ${rtr.name}`
          : `Belum ada sub-interface ber-IP untuk VLAN: ${missing.join(', ')}`
      };
    }

    if (type === 'host-gateways-valid') {
      const entries = Array.isArray(ev.entries) ? ev.entries : [];
      let okCount = 0;
      for (const item of entries) {
        const d = this._resolveLabDevice(item.key, devices);
        if (d && String(d.network?.gateway || '').trim() === String(item.gateway || '').trim()) {
          okCount += 1;
        }
      }
      return {
        passed: entries.length > 0 && okCount === entries.length,
        detail: `${okCount}/${entries.length} host memiliki Default Gateway yang benar`
      };
    }

    if (type === 'static-route-present') {
      const rtr = ev.deviceKey ? this._resolveLabDevice(ev.deviceKey, devices) : devices.find((d) => matchesDeviceRole(d, 'router'));
      if (!rtr) return { passed: false, detail: 'Router tidak ditemukan' };
      const routes = Array.isArray(rtr.network?.routes) ? rtr.network.routes : [];
      const hit = routes.find((r) =>
        String(r.dstNetwork || '') === String(ev.dstNetwork || '0.0.0.0') &&
        Number(r.prefix) === Number(ev.prefix ?? 0) &&
        (!ev.gateway || String(r.gateway || '').trim() === String(ev.gateway).trim())
      );
      return {
        passed: Boolean(hit),
        detail: hit
          ? `Route ${ev.dstNetwork}/${ev.prefix} via ${hit.gateway} aktif di ${rtr.name}`
          : `Tambahkan route ${ev.dstNetwork}/${ev.prefix}${ev.gateway ? ` via ${ev.gateway}` : ''} di ${rtr.name}`
      };
    }

    if (type === 'dhcp-all-clients-leased') {
      const keys = Array.isArray(ev.clientKeys) ? ev.clientKeys : [];
      let leased = 0;
      for (const k of keys) {
        const d = this._resolveLabDevice(k, devices);
        if (!d) continue;
        const isDhcp = d.network?.connectionMode === 'dhcp' || Boolean(d.network?.dhcp?.clientEnabled);
        const ipOk = ev.cidr ? ipInCidr(d.network?.ip, ev.cidr) : Boolean(parseIpOctets(d.network?.ip));
        if (isDhcp && ipOk) leased += 1;
      }
      return {
        passed: keys.length > 0 && leased === keys.length,
        detail: `${leased}/${keys.length} klien sudah mendapat IP DHCP`
      };
    }

    if (type === 'http-service-enabled') {
      const srv = ev.deviceKey ? this._resolveLabDevice(ev.deviceKey, devices) : devices.find((d) => String(d.type || '').toLowerCase() === 'server');
      const ok = Boolean(srv && srv.network?.services?.http?.enabled === true);
      return {
        passed: ok,
        detail: ok ? `HTTP Server aktif pada ${srv.name}` : 'Aktifkan HTTP Server di tab Services -> HTTP'
      };
    }

    if (type === 'dns-record-present') {
      const srv = ev.deviceKey ? this._resolveLabDevice(ev.deviceKey, devices) : devices.find((d) => d.network?.services?.dns?.enabled);
      const dns = srv?.network?.services?.dns;
      const targetDom = String(ev.domain || '').toLowerCase();
      const rec = (dns?.enabled && Array.isArray(dns.records))
        ? dns.records.find((r) => String(r.domain || '').toLowerCase() === targetDom && (!ev.ip || String(r.ip || '').trim() === String(ev.ip).trim()))
        : null;
      return {
        passed: Boolean(rec),
        detail: rec
          ? `DNS ON & record ${rec.domain} -> ${rec.ip} terdaftar`
          : `Aktifkan DNS & tambah A Record ${targetDom}${ev.ip ? ` -> ${ev.ip}` : ''}`
      };
    }

    if (type === 'http-browse-success') {
      const src = this._resolveLabDevice(ev.fromKey, devices);
      if (!src) return { passed: false, detail: 'Perangkat browser tidak ditemukan' };
      const urls = Array.isArray(ev.urls) ? ev.urls : (ev.url ? [ev.url] : []);
      const sim = this.getSimulator?.();
      if (!sim?.simulateWebRequest || urls.length === 0) return { passed: false, detail: 'Buka URL di Web Browser' };
      const failed = [];
      for (const u of urls) {
        const res = sim.simulateWebRequest(src.id, u);
        if (!res?.success) failed.push(`${u} (${res?.code || 'gagal'})`);
      }
      return {
        passed: failed.length === 0,
        detail: failed.length === 0
          ? `Browser ${src.name} sukses membuka ${urls.join(' & ')} (200 OK)`
          : `Belum bisa diakses: ${failed.join(', ')}`
      };
    }

    if (type === 'wireless-client-associated') {
      const keys = Array.isArray(ev.clientKeys) ? ev.clientKeys : [];
      const sim = this.getSimulator?.();
      const graph = sim?.buildAdjacencyGraph?.();
      let okCount = 0;
      for (const k of keys) {
        const cli = this._resolveLabDevice(k, devices);
        if (!cli) continue;
        const hasWifiEdge = graph
          ? (graph.get(cli.id) || []).some((e) => e.medium === 'wireless' || e.cableCategory === 'wireless-link')
          : connections.some((c) => (c.source === cli.id || c.destination === cli.id) && (c.type === 'wireless' || c.cableCategory === 'wireless-link'));
        const dhcpOk = !ev.requireDhcp || Boolean(parseIpOctets(cli.network?.ip));
        if (hasWifiEdge && dhcpOk) okCount += 1;
      }
      return {
        passed: keys.length > 0 && okCount === keys.length,
        detail: `${okCount}/${keys.length} klien Wi-Fi terhubung${ev.requireDhcp ? ' & ber-IP DHCP' : ''}`
      };
    }

    if (type === 'no-damaged-cables') {
      const damaged = connections.filter((c) => c.status === 'damaged');
      return {
        passed: connections.length > 0 && damaged.length === 0,
        detail: damaged.length === 0 ? 'Semua kabel aktif normal' : `Masih ada ${damaged.length} kabel berstatus Damaged`
      };
    }

    if (type === 'no-vlan-mismatch') {
      const expVlan = Number(ev.expectedVlan) || 50;
      const badDevs = devices.filter((d) => Number(d.network?.vlan) === 999 || (this.injectedBugMeta?.bugVlanDeviceId === d.id && Number(d.network?.vlan) !== expVlan));
      return {
        passed: badDevs.length === 0,
        detail: badDevs.length === 0 ? `Semua perangkat pada VLAN ${expVlan}` : `${badDevs.length} perangkat masih VLAN mismatch`
      };
    }

    if (type === 'gateway-subnet-valid') {
      const expCidr = ev.expectedCidr || '192.168.50.0/24';
      const expGw = ev.expectedGateway || '192.168.50.1';
      const endDevs = devices.filter((d) => d.category === 'endDevice' || d.type === 'pc');
      const ok = endDevs.length > 0 && endDevs.every((d) =>
        ipInCidr(d.network?.ip, expCidr) && (!expGw || String(d.network?.gateway || '').trim() === expGw || ipInCidr(d.network?.gateway, expCidr))
      );
      return {
        passed: ok,
        detail: ok ? `Semua PC valid pada ${expCidr}` : `Periksa IP & gateway PC (${expCidr})`
      };
    }

    if (type === 'ping-success') {
      const fromCat = ev.fromCategory || 'any';
      const toCat = ev.toCategory || 'any';
      const hit = this.pingHistory.find((p) => {
        if (!p.success) return false;
        const srcDev = this.deviceManager?.getDeviceById?.(p.sourceId);
        const dstDev = this.deviceManager?.getDeviceById?.(p.targetId);
        const okSrc = fromCat === 'any' || (srcDev && matchesDeviceRole(srcDev, fromCat));
        const okDst = toCat === 'any' || (dstDev && matchesDeviceRole(dstDev, toCat)) || (ev.targetIp && p.targetIp === ev.targetIp);
        return okSrc && okDst;
      });
      return {
        passed: Boolean(hit),
        detail: hit ? `Ping sukses (${hit.sourceIp || 'src'} -> ${hit.targetIp || 'dst'})` : 'Belum ada hasil Ping sukses'
      };
    }

    return { passed: false, detail: `Evaluator tidak dikenal: ${type}` };
  }

  /**
   * Generate an official student practical submission report with deterministic anti-tamper checksum.
   * @param {{ studentName: string, studentClass: string, studentNumber?: string }} studentInfo
   * @returns {Object|null}
   */
  generateSubmissionReport({ studentName = '', studentClass = '', studentNumber = '' } = {}) {
    const evaluation = this.evaluateAll();
    if (!evaluation) return null;

    const devices = this.deviceManager?.getAllDevices?.() || [];
    const connections = this.cableManager?.getAllConnections?.() || [];
    const spatialOpts = this._getSpatialOptions();

    const neatScores = connections.map((c) =>
      evaluateCableNeatness(c, { devices, mapWidthMeters: spatialOpts.mapWidthMeters })?.score ?? 100
    );
    const avgNeatness = neatScores.length > 0
      ? Math.round(neatScores.reduce((a, b) => a + b, 0) / neatScores.length)
      : 100;

    const submittedAt = new Date().toISOString();
    const topologySignature = [
      devices.length,
      connections.length,
      devices.map((d) => `${d.type}:${d.network?.ip || ''}:${d.network?.vlan || ''}`).sort().join(','),
      avgNeatness
    ].join('|');

    const checksumRaw = sha256Hex(
      `${String(studentName).trim()}|${String(studentClass).trim()}|${evaluation.jobsheet.id}|${evaluation.score}|${submittedAt}|${topologySignature}`
    ).toUpperCase();
    const checksum = `SMKN1-${checksumRaw.slice(0, 4)}-${checksumRaw.slice(4, 8)}-${checksumRaw.slice(8, 12)}`;

    return {
      schoolName: 'SMK Negeri 1 Beringin',
      studentName: String(studentName || 'Siswa TJKT').trim(),
      studentClass: String(studentClass || '-').trim(),
      studentNumber: String(studentNumber || '-').trim(),
      jobsheetId: evaluation.jobsheet.id,
      jobsheetCode: evaluation.jobsheet.code,
      jobsheetTitle: evaluation.jobsheet.title,
      jobsheetLevel: evaluation.jobsheet.level,
      score: evaluation.score,
      passedCount: evaluation.passedCount,
      totalCount: evaluation.totalCount,
      elapsedSeconds: evaluation.elapsedSeconds,
      tasks: evaluation.tasks,
      deviceCount: devices.length,
      cableCount: connections.length,
      avgNeatness,
      devicesSummary: devices.map((d) => ({
        name: d.name,
        type: d.type,
        ip: d.network?.ip || '-',
        vlan: d.network?.vlan || '-',
        ssid: d.network?.ssid || '-'
      })),
      submittedAt,
      checksum
    };
  }

  bindEvents() {
    const reEval = () => {
      if (this.activeJobsheet) {
        this.evaluateAll();
      }
    };
    eventBus.on('device:added', reEval);
    eventBus.on('device:updated', reEval);
    eventBus.on('device:deleted', reEval);
    eventBus.on('device:moved', reEval);
    eventBus.on('connection:added', reEval);
    eventBus.on('connection:updated', reEval);
    eventBus.on('connection:deleted', reEval);
    eventBus.on('simulator:config-updated', reEval);
    eventBus.on('simulator:wifi-connected', reEval);
    eventBus.on('simulator:dhcp-lease', ({ deviceId } = {}) => {
      this.recordDhcpLease(deviceId);
    });
    eventBus.on('simulator:ping-completed', (res) => {
      this.recordPingResult(res);
    });
  }
}
