/**
 * NetMap — Interactive Cisco Packet Tracer Logical Topology Canvas
 * Menangani visualisasi topologi interaktif ala Cisco Packet Tracer + Visual Paradigm Customizer (`viewMode === 'topology'`):
 * - Koordinat logis terpisah (`device.logicalPosition`) sehingga tidak merusak letak fisik 2D/3D gedung
 * - Auto-Connect ("Petir"), Kabel Manual + Port Picker, Lampu Link, RF Wi-Fi/4G/5G, dan Simple PDU Realtime
 * - Anotasi Bebas (Label Teks, Sticky Note, Callout Berpanah, Bentuk) & Smart Zone/VLAN Container
 * - Konektor Kustom (Lurus + Auto-Spread Paralel, Siku 90 deg, Lengkung Bezier, Panah, Label Tengah)
 * - Kustomisasi Node, Format Painter, Marquee Multi-Select, Smart Alignment Guides, Align/Distribute
 * - Grid Kanvas (Titik/Garis/Blueprint/Polos), Title Block, Legenda Otomatis, & Ekspor PNG/SVG
 */

import { eventBus } from '../core/event-bus.js';
import { stateManager, DEFAULT_TOPOLOGY_CANVAS_CONFIG } from '../core/state-manager.js';
import { themeManager } from '../core/theme-manager.js';
import { DEVICE_CATEGORIES } from '../devices/device-library.js';
import { getDeviceIconImage, getDefaultIconForType } from '../devices/device-icon-factory.js';
import { getCableDefByCategory, evaluateUtpWiringCompatibility } from '../connections/cable-library.js';
import { escapeHtml, uiIcon } from '../utils/helpers.js';
import {
  ANNOTATION_PRESETS,
  TOPOLOGY_LABEL_V_POSITIONS,
  TOPOLOGY_SWATCH_COLORS,
  applyAnnotationResize,
  computeAnnotationTextLayout,
  createTopologyAnnotation,
  findItemsInsideZone,
  getAnnotationBounds,
  getAnnotationFullBounds,
  hitTestAnnotationHandle,
  hitTestAnnotations,
  renderTopologyAnnotationsLayer,
  renderTopologyCanvasBackground,
  renderTopologyLegend,
  renderTopologyTitleBlock,
  resolveAnnotationCanvasBg
} from './topology-annotations.js';
import {
  computeConnectorGeometry,
  computeParallelCableOffsets,
  drawTopologyConnector,
  hitTestCableCurveHandle,
  hitTestTopologyCables,
  resolveCableDash
} from './topology-connectors.js';
import {
  alignSelectedItems,
  computeAutoLayoutPositions,
  computeSmartAlignmentGuides,
  distributeSelectedItems,
  drawSmartGuides,
  snapValueToGrid
} from './topology-layout-guides.js';
import { exportTopologyPng, exportTopologySvg } from './topology-exporter.js';

export const TOPOLOGY_CURSORS = {
  select: 'default',
  selectHover: 'grab',
  selectGrabbing: 'grabbing',
  addDevice: 'copy',
  placeElement: 'crosshair',
  marquee: 'crosshair',
  formatPainter: 'cell',
  autoConnect: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='28' height='28' viewBox='0 0 28 28'%3E%3Cpath d='M5 1v8M1 5h8' stroke='%23ffffff' stroke-width='3' stroke-linecap='round'/%3E%3Cpath d='M5 1v8M1 5h8' stroke='%231e293b' stroke-width='1.5' stroke-linecap='round'/%3E%3Cpath d='M18 4l-7 11h5l-2 9 8-12h-5z' fill='%23f59e0b' stroke='%23ffffff' stroke-width='2.6' stroke-linejoin='round'/%3E%3Cpath d='M18 4l-7 11h5l-2 9 8-12h-5z' fill='%23f59e0b' stroke='%231e293b' stroke-width='1.1' stroke-linejoin='round'/%3E%3C/svg%3E") 5 5, crosshair`,
  autoConnectTarget: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='28' height='28' viewBox='0 0 28 28'%3E%3Ccircle cx='5' cy='5' r='3.6' fill='%2322c55e' stroke='%23ffffff' stroke-width='1.8'/%3E%3Cpath d='M18 4l-7 11h5l-2 9 8-12h-5z' fill='%23f59e0b' stroke='%23ffffff' stroke-width='2.6' stroke-linejoin='round'/%3E%3Cpath d='M18 4l-7 11h5l-2 9 8-12h-5z' fill='%23f59e0b' stroke='%231e293b' stroke-width='1.1' stroke-linejoin='round'/%3E%3C/svg%3E") 5 5, pointer`,
  manualCable: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='28' height='28' viewBox='0 0 28 28'%3E%3Cpath d='M5 1v8M1 5h8' stroke='%23ffffff' stroke-width='3' stroke-linecap='round'/%3E%3Cpath d='M5 1v8M1 5h8' stroke='%231e293b' stroke-width='1.5' stroke-linecap='round'/%3E%3Cpath d='M11 8h10v7l-2 2v4h-6v-4l-2-2z' fill='%232563eb' stroke='%23ffffff' stroke-width='2.4' stroke-linejoin='round'/%3E%3Cpath d='M11 8h10v7l-2 2v4h-6v-4l-2-2z' fill='%232563eb' stroke='%230f172a' stroke-width='1' stroke-linejoin='round'/%3E%3Cpath d='M13 8v4M16 8v4M19 8v4M16 21v5' stroke='%23facc15' stroke-width='1.5' stroke-linecap='round'/%3E%3C/svg%3E") 5 5, crosshair`,
  manualCableTarget: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='28' height='28' viewBox='0 0 28 28'%3E%3Ccircle cx='5' cy='5' r='3.6' fill='%2316a34a' stroke='%23ffffff' stroke-width='1.8'/%3E%3Cpath d='M11 8h10v7l-2 2v4h-6v-4l-2-2z' fill='%232563eb' stroke='%23ffffff' stroke-width='2.4' stroke-linejoin='round'/%3E%3Cpath d='M11 8h10v7l-2 2v4h-6v-4l-2-2z' fill='%232563eb' stroke='%230f172a' stroke-width='1' stroke-linejoin='round'/%3E%3Cpath d='M13 8v4M16 8v4M19 8v4M16 21v5' stroke='%23facc15' stroke-width='1.5' stroke-linecap='round'/%3E%3C/svg%3E") 5 5, pointer`,
  simplePdu: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='28' height='28' viewBox='0 0 28 28'%3E%3Ccircle cx='5' cy='5' r='3' fill='%2316a34a' stroke='%23ffffff' stroke-width='1.8'/%3E%3Crect x='7' y='9' width='18' height='13' rx='2.5' fill='%23fef08a' stroke='%23ffffff' stroke-width='2.6'/%3E%3Crect x='7' y='9' width='18' height='13' rx='2.5' fill='%23fef08a' stroke='%2316a34a' stroke-width='1.4'/%3E%3Cpath d='M8.5 11l7.5 6 7.5-6' fill='none' stroke='%2316a34a' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") 5 5, pointer`,
  simplePduSend: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='28' height='28' viewBox='0 0 28 28'%3E%3Ccircle cx='5' cy='5' r='3.6' fill='%230284c7' stroke='%23ffffff' stroke-width='1.8'/%3E%3Crect x='7' y='9' width='18' height='13' rx='2.5' fill='%2322c55e' stroke='%23ffffff' stroke-width='2.6'/%3E%3Crect x='7' y='9' width='18' height='13' rx='2.5' fill='%2322c55e' stroke='%2314532d' stroke-width='1.2'/%3E%3Cpath d='M8.5 11l7.5 6 7.5-6' fill='none' stroke='%23ffffff' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") 5 5, pointer`
};

/**
 * Resolve the active mouse cursor CSS value for Mode Topologi.
 */
export function resolveTopologyCursor({
  activeTool = 'select',
  appMode = 'select',
  dragKind = null,
  hoverNode = false,
  hasPendingSource = false,
  customCursor = ''
} = {}) {
  if (customCursor) return customCursor;
  if (appMode === 'add-device') {
    return TOPOLOGY_CURSORS.addDevice;
  }
  if (activeTool === 'place-element') {
    return TOPOLOGY_CURSORS.placeElement;
  }
  if (activeTool === 'marquee') {
    return TOPOLOGY_CURSORS.marquee;
  }
  if (activeTool === 'format-painter') {
    return TOPOLOGY_CURSORS.formatPainter;
  }
  if (activeTool === 'auto-connect') {
    return hoverNode ? TOPOLOGY_CURSORS.autoConnectTarget : TOPOLOGY_CURSORS.autoConnect;
  }
  if (activeTool === 'manual-cable') {
    return hoverNode ? TOPOLOGY_CURSORS.manualCableTarget : TOPOLOGY_CURSORS.manualCable;
  }
  if (activeTool === 'simple-pdu') {
    return hasPendingSource ? TOPOLOGY_CURSORS.simplePduSend : TOPOLOGY_CURSORS.simplePdu;
  }
  if (dragKind === 'node' || dragKind === 'pan' || dragKind === 'annotation' || dragKind === 'group') {
    return TOPOLOGY_CURSORS.selectGrabbing;
  }
  if (hoverNode) {
    return TOPOLOGY_CURSORS.selectHover;
  }
  return TOPOLOGY_CURSORS.select;
}

/**
 * Collect all port names already occupied by active connections on a given device.
 */
export function getOccupiedPortsForDevice(deviceId, cables = []) {
  const occupied = new Set();
  (Array.isArray(cables) ? cables : []).forEach((c) => {
    if (!c) return;
    if (c.source === deviceId && c.details?.portSource) {
      occupied.add(c.details.portSource);
    }
    if (c.destination === deviceId && c.details?.portDestination) {
      occupied.add(c.details.portDestination);
    }
  });
  return occupied;
}

/**
 * Automatically pick compatible cable category and first free ports between two devices.
 */
export function resolveAutoConnectPorts(sourceDev, destDev, cables = [], simulator = null) {
  if (!sourceDev || !destDev) {
    return { ok: false, reason: 'Perangkat sumber atau tujuan tidak ditemukan.' };
  }
  if (sourceDev.id === destDev.id) {
    return { ok: false, reason: 'Tidak dapat menyambungkan perangkat ke dirinya sendiri.' };
  }

  const getPorts = (d) => {
    const raw = simulator?.getDevicePortList?.(d) || d.ports || [];
    return raw.length > 0 ? raw : [{ name: 'eth0', type: 'rj45', speed: '1G' }];
  };

  const srcUsed = getOccupiedPortsForDevice(sourceDev.id, cables);
  const dstUsed = getOccupiedPortsForDevice(destDev.id, cables);
  const srcFree = getPorts(sourceDev).filter((p) => !srcUsed.has(p.name));
  const dstFree = getPorts(destDev).filter((p) => !dstUsed.has(p.name));

  const isCellular = (p) => String(p?.type || '').toLowerCase() === 'cellular' || /^cell/i.test(p?.name || '');
  const isWireless = (p) => String(p?.type || '').toLowerCase() === 'wireless' || /^wlan/i.test(p?.name || '');
  const isFiber = (p) => ['sfp', 'sfp+', 'fiber', 'qsfp'].includes(String(p?.type || '').toLowerCase()) || /sfp|pon/i.test(p?.name || '');
  const isCopper = (p) => !isWireless(p) && !isFiber(p) && !isCellular(p);

  const isSmartphoneDev = (d) => String(d?.type || '').toLowerCase() === 'smartphone' || d?.slotId === 'pt-smartphone';
  const srcIsPhone = isSmartphoneDev(sourceDev);
  const dstIsPhone = isSmartphoneDev(destDev);

  const srcCell = srcFree.find(isCellular);
  const dstCell = dstFree.find(isCellular);
  if (srcCell && dstCell) {
    const phoneDev = srcIsPhone ? sourceDev : (dstIsPhone ? destDev : null);
    const prefer4g = phoneDev?.network?.cellularMode === '4g'
      || (/4g/i.test(srcCell.name) && !/5g/i.test(srcCell.name))
      || (/4g/i.test(dstCell.name) && !/5g/i.test(dstCell.name));
    return {
      ok: true,
      type: 'cellular',
      cableCategory: prefer4g ? 'cellular-4g' : 'cellular-5g',
      portSource: srcCell.name,
      portDestination: dstCell.name
    };
  }

  const srcWifi = srcFree.find(isWireless);
  const dstWifi = dstFree.find(isWireless);
  const srcOnlyRadio = getPorts(sourceDev).every((p) => isWireless(p) || isCellular(p));
  const dstOnlyRadio = getPorts(destDev).every((p) => isWireless(p) || isCellular(p));
  if ((srcOnlyRadio || dstOnlyRadio) && srcWifi && dstWifi) {
    return {
      ok: true,
      type: 'wireless',
      cableCategory: 'wireless-link',
      portSource: srcWifi.name,
      portDestination: dstWifi.name
    };
  }

  if (srcIsPhone || dstIsPhone) {
    return {
      ok: false,
      reason: 'Smartphone tidak memiliki port kabel LAN/Fiber — sambungkan ke Access Point/Router (Wi-Fi) atau ke Tower BTS (4G/5G).'
    };
  }

  const srcCop = srcFree.find(isCopper);
  const dstCop = dstFree.find(isCopper);
  if (srcCop && dstCop) {
    return {
      ok: true,
      type: 'ethernet',
      cableCategory: 'cat6',
      portSource: srcCop.name,
      portDestination: dstCop.name
    };
  }

  const srcFib = srcFree.find(isFiber);
  const dstFib = dstFree.find(isFiber);
  if (srcFib && dstFib) {
    return {
      ok: true,
      type: 'fiber',
      cableCategory: 'fiber-sm',
      portSource: srcFib.name,
      portDestination: dstFib.name
    };
  }

  if (srcWifi && dstWifi) {
    return {
      ok: true,
      type: 'wireless',
      cableCategory: 'wireless-link',
      portSource: srcWifi.name,
      portDestination: dstWifi.name
    };
  }

  return {
    ok: false,
    reason: `Tidak ada pasangan port kosong yang kompatibel antara "${sourceDev.name}" dan "${destDev.name}".`
  };
}

/**
 * Compute Cisco Packet Tracer-style link status light states ('up' | 'down' | 'warn') for both ends of a cable.
 */
export function computeLinkLightStates(cable, sourceDev, destDev, simulator = null) {
  const palette = {
    up: '#22c55e',
    warn: '#f59e0b',
    down: '#ef4444'
  };

  if (!cable || !sourceDev || !destDev) {
    return { srcState: 'down', dstState: 'down', srcColor: palette.down, dstColor: palette.down, reason: 'Perangkat tidak ditemukan' };
  }

  if (cable.status === 'damaged' || cable.status === 'inactive') {
    return { srcState: 'down', dstState: 'down', srcColor: palette.down, dstColor: palette.down, reason: 'Kabel terputus / non-aktif' };
  }

  const wiringCheck = evaluateUtpWiringCompatibility(cable, sourceDev, destDev);
  if (!wiringCheck.ok) {
    return {
      srcState: 'down',
      dstState: 'down',
      srcColor: palette.down,
      dstColor: palette.down,
      wiringMismatch: true,
      expectedWiring: wiringCheck.expected,
      reason: wiringCheck.reason
    };
  }

  const srcPort = cable.details?.portSource || '';
  const dstPort = cable.details?.portDestination || '';
  const srcIf = simulator?.getEffectiveInterfaceConfig?.(sourceDev, srcPort);
  const dstIf = simulator?.getEffectiveInterfaceConfig?.(destDev, dstPort);

  if (sourceDev.status === 'offline' || destDev.status === 'offline' || srcIf?.status === 'down' || dstIf?.status === 'down') {
    return { srcState: 'down', dstState: 'down', srcColor: palette.down, dstColor: palette.down, reason: 'Power OFF atau port Shutdown' };
  }

  if (cable.status === 'maintenance') {
    return { srcState: 'warn', dstState: 'warn', srcColor: palette.warn, dstColor: palette.warn, reason: 'Dalam pemeliharaan' };
  }

  if (srcIf?.mode === 'access' && dstIf?.mode === 'access' && Number(srcIf.vlan || 1) !== Number(dstIf.vlan || 1)) {
    return {
      srcState: 'warn',
      dstState: 'warn',
      srcColor: palette.warn,
      dstColor: palette.warn,
      reason: `VLAN Access Mismatch (${srcIf.vlan} vs ${dstIf.vlan})`
    };
  }

  return { srcState: 'up', dstState: 'up', srcColor: palette.up, dstColor: palette.up, reason: 'Link Up (Connected)' };
}

export class PacketTracerTopologyEngine {
  constructor({
    container,
    deviceManager,
    cableManager,
    simulator,
    ptDeviceWindow = null,
    devicePalette = null,
    getJobsheetEngine = null
  } = {}) {
    this.container = container;
    this.deviceManager = deviceManager;
    this.cableManager = cableManager;
    this.simulator = simulator;
    this.ptDeviceWindow = ptDeviceWindow;
    this.devicePalette = devicePalette;
    this.getJobsheetEngine = getJobsheetEngine;

    this.isActive = false;
    this.activeTool = 'select'; // 'select' | 'marquee' | 'auto-connect' | 'manual-cable' | 'simple-pdu' | 'place-element' | 'format-painter'
    this.pendingElementPreset = null;
    this.formatPainterSource = null; // { kind: 'annotation'|'device'|'cable', style: Object }
    this.selectedManualCategory = 'cat6';
    this.showPortLabels = true;

    this.pan = { x: 0, y: 0 };
    this.zoom = 1.0;
    this.pendingCableSource = null;
    this.pendingPduSourceId = null;
    this.pointerWorld = null;
    this.dragState = null;
    this.activeSmartGuides = [];
    this.marqueeRect = null;
    this.placePreviewRect = null;
    this.activePacketAnim = null;
    this._animFrameId = null;
    this._portPopupState = null;
    this._touchPinchState = null;
    this._suppressPointerUntil = 0;
    this._activePopover = null; // 'elements' | 'canvas' | null
    this._inlineEditState = null; // { targetType: 'annotation'|'cable', id: string }

    this.canvas = null;
    this.ctx = null;
    this.dockEl = null;
    this.popoverEl = null;
    this.hintEl = null;
    this.portPopupEl = null;
    this.quickStyleBarEl = null;
    this.nodeQuickBarEl = null;
    this.pduBarEl = null;
    this.inlineEditorEl = null;
    this.resizeObserver = null;

    if (typeof document !== 'undefined' && this.container) {
      this._buildUI();
      this._bindCanvasEvents();
      this._bindAppEvents();
    }
  }

  getCanvasConfig() {
    return stateManager.getTopologyCanvasConfig?.() || { ...DEFAULT_TOPOLOGY_CANVAS_CONFIG };
  }

  getAnnotations() {
    return stateManager.getTopologyAnnotations?.() || [];
  }

  _buildUI() {
    this.container.innerHTML = '';

    this.canvas = document.createElement('canvas');
    this.canvas.className = 'topology-canvas-el';
    this.container.appendChild(this.canvas);
    this.ctx = this.canvas.getContext?.('2d') || null;

    // 1. Top Compact Packet Tracer + Visual Paradigm Tool Dock
    this.dockEl = document.createElement('div');
    this.dockEl.className = 'pt-topo-dock';
    this.dockEl.innerHTML = `
      <div class="pt-topo-tool-group">
        <button type="button" class="pt-topo-btn active" data-pt-tool="select" title="Pilih &amp; Geser (S) • Shift+Drag untuk Marquee">
          ${uiIcon('mouse-pointer', 13)} <span>Select</span>
        </button>
        <button type="button" class="pt-topo-btn" data-pt-tool="marquee" title="Seleksi Kotak Multi-Objek (M)">
          ${uiIcon('box-select', 13)}
        </button>
        <button type="button" class="pt-topo-btn" data-pt-tool="auto-connect" title="Auto-Connect Petir (A) — Sambungkan port kompatibel otomatis">
          ${uiIcon('zap', 13)} <span>Auto</span>
        </button>
        <button type="button" class="pt-topo-btn" data-pt-tool="manual-cable" title="Kabel Manual + Pilih Port (C)">
          ${uiIcon('cable', 13)} <span>Kabel</span>
        </button>
        <select id="pt-topo-cable-cat" class="pt-topo-select" title="Media &amp; Tipe Kabel Manual">
          <option value="utp-straight">UTP Straight-Through</option>
          <option value="utp-cross">UTP Crossover</option>
          <option value="cat6" selected>UTP Cat6 (Auto)</option>
          <option value="cat5e">UTP Cat5e (Auto)</option>
          <option value="fiber-sm">Fiber SM</option>
          <option value="fiber-mm">Fiber MM</option>
          <option value="wireless-link">Wireless Wi-Fi</option>
          <option value="cellular-5g">5G NR (Tower BTS)</option>
          <option value="cellular-4g">4G LTE (Tower BTS)</option>
        </select>
        <button type="button" class="pt-topo-btn" data-pt-tool="simple-pdu" title="Kirim Simple PDU / Ping (P)">
          ${uiIcon('mail', 13)} <span>PDU</span>
        </button>
      </div>
      <div class="pt-topo-divider"></div>
      <div class="pt-topo-tool-group">
        <button type="button" id="pt-topo-btn-elements" class="pt-topo-btn" title="Tambah Label Teks, Zona VLAN/Gedung, Sticky Note, Callout, atau Bentuk (T / Z / N)">
          ${uiIcon('plus', 13)} <span>Elemen</span> ${uiIcon('chevron-down', 11)}
        </button>
        <button type="button" id="pt-topo-btn-canvas" class="pt-topo-btn" title="Pengaturan Grid, Routing Kabel, Info Node, Legenda, Auto-Rapikan &amp; Ekspor PNG/SVG">
          ${uiIcon('sliders', 13)} <span>Kanvas</span> ${uiIcon('chevron-down', 11)}
        </button>
        <button type="button" id="pt-topo-btn-painter" class="pt-topo-btn" title="Format Painter — Salin gaya dari objek terpilih lalu klik objek lain">
          ${uiIcon('paintbrush', 13)}
        </button>
      </div>
      <div class="pt-topo-divider"></div>
      <div class="pt-topo-tool-group">
        <button type="button" id="pt-topo-btn-labels" class="pt-topo-btn active" title="Tampilkan / Sembunyikan Label Port">
          ${uiIcon('tag', 13)} <span>Port</span>
        </button>
        <button type="button" id="pt-topo-btn-fit" class="pt-topo-btn" title="Sesuaikan Semua Elemen ke Layar (0)">
          ${uiIcon('maximize', 13)} <span>Fit</span>
        </button>
      </div>
    `;
    this.container.appendChild(this.dockEl);
    this._bindHorizontalWheelScroll(this.dockEl);

    // 1b. Shared Floating Popover for "+ Elemen" and "Kanvas"
    this.popoverEl = document.createElement('div');
    this.popoverEl.className = 'pt-topo-popover hidden';
    this.container.appendChild(this.popoverEl);

    // 2. Hint Pill
    this.hintEl = document.createElement('div');
    this.hintEl.className = 'pt-topo-hint-pill hidden';
    this.container.appendChild(this.hintEl);

    // 3. Floating Port Picker Popup
    this.portPopupEl = document.createElement('div');
    this.portPopupEl.className = 'pt-port-popup hidden';
    this.container.appendChild(this.portPopupEl);

    // 4. Contextual Floating Quick Style Bar (for Annotations, Cables, & Multi-Select Align)
    this.quickStyleBarEl = document.createElement('div');
    this.quickStyleBarEl.className = 'pt-quick-style-bar hidden';
    this.container.appendChild(this.quickStyleBarEl);

    // 5. Selected Node Quick Action Bar (bottom)
    this.nodeQuickBarEl = document.createElement('div');
    this.nodeQuickBarEl.className = 'pt-node-quickbar hidden';
    this.container.appendChild(this.nodeQuickBarEl);

    // 6. Bottom Realtime PDU Status Bar
    this.pduBarEl = document.createElement('div');
    this.pduBarEl.className = 'pt-pdu-bar hidden';
    this.container.appendChild(this.pduBarEl);

    // 7. Inline Canvas Text Editor Overlay
    this.inlineEditorEl = document.createElement('textarea');
    this.inlineEditorEl.className = 'pt-inline-editor hidden';
    this.inlineEditorEl.rows = 1;
    this.container.appendChild(this.inlineEditorEl);
    this._bindInlineEditorEvents();

    // Bind dock buttons
    this.dockEl.querySelectorAll('[data-pt-tool]')?.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.closePopover();
        this.setTool(btn.getAttribute('data-pt-tool') || 'select');
      });
    });

    this.dockEl.querySelector('#pt-topo-cable-cat')?.addEventListener('change', (ev) => {
      this.selectedManualCategory = ev.target.value || 'cat6';
      this.setTool('manual-cable');
    });

    this.dockEl.querySelector('#pt-topo-btn-elements')?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this._togglePopover('elements', ev.currentTarget);
    });

    this.dockEl.querySelector('#pt-topo-btn-canvas')?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this._togglePopover('canvas', ev.currentTarget);
    });

    this.dockEl.querySelector('#pt-topo-btn-painter')?.addEventListener('click', () => {
      this.closePopover();
      this.activateFormatPainter();
    });

    this.dockEl.querySelector('#pt-topo-btn-labels')?.addEventListener('click', (ev) => {
      this.showPortLabels = !this.showPortLabels;
      ev.currentTarget.classList.toggle('active', this.showPortLabels);
      this.requestRender();
    });

    this.dockEl.querySelector('#pt-topo-btn-fit')?.addEventListener('click', () => {
      this.closePopover();
      this.fitToScreen();
    });

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        if (this.isActive) this._resizeCanvas();
      });
      this.resizeObserver.observe(this.container);
    }

    this.syncCanvasCursor(false);
  }

  _togglePopover(kind, anchorBtn) {
    if (this._activePopover === kind) {
      this.closePopover();
      return;
    }
    this._activePopover = kind;
    this._renderPopoverContent(kind);
    this.popoverEl.classList.remove('hidden');

    const contRect = this.container.getBoundingClientRect();
    const btnRect = anchorBtn?.getBoundingClientRect?.();
    const popW = this.popoverEl.offsetWidth || 290;
    let left = btnRect ? (btnRect.left - contRect.left) : 16;
    left = Math.max(10, Math.min((contRect.width || 800) - popW - 10, left));
    this.popoverEl.style.left = `${Math.round(left)}px`;
    this.popoverEl.style.top = '58px';

    this.dockEl?.querySelector('#pt-topo-btn-elements')?.classList.toggle('active', kind === 'elements');
    this.dockEl?.querySelector('#pt-topo-btn-canvas')?.classList.toggle('active', kind === 'canvas');
  }

  closePopover() {
    this._activePopover = null;
    this.popoverEl?.classList?.add('hidden');
    this.dockEl?.querySelector('#pt-topo-btn-elements')?.classList.remove('active');
    this.dockEl?.querySelector('#pt-topo-btn-canvas')?.classList.remove('active');
  }

  _renderPopoverContent(kind) {
    if (!this.popoverEl) return;
    if (kind === 'elements') {
      const items = [
        { key: 'text', icon: 'type', title: 'Label Teks Bebas', desc: 'Judul subnet, IP gateway, info (T)' },
        { key: 'zone-vlan', icon: 'layers', title: 'Zona VLAN / Subnet', desc: 'Smart container bergaris putus (Z)' },
        { key: 'zone-building', icon: 'building', title: 'Area Gedung / Ruangan', desc: 'Kelompokkan perangkat per gedung' },
        { key: 'zone-dmz', icon: 'shield', title: 'Zona DMZ / Server', desc: 'Frame oranye keamanan server' },
        { key: 'zone-cloud', icon: 'cloud', title: 'Area Cloud / ISP', desc: 'Siluet awan untuk jaringan WAN' },
        { key: 'note', icon: 'sticky-note', title: 'Sticky Note', desc: 'Catatan tempel topologi (N)' },
        { key: 'callout', icon: 'message-square', title: 'Callout Berpanah', desc: 'Label dengan panah menempel ke node' },
        { key: 'shape-rect', icon: 'square', title: 'Kotak Bentuk', desc: 'Blok sistem atau keterangan' },
        { key: 'shape-ellipse', icon: 'circle', title: 'Elips / Badge', desc: 'Penanda segmen melingkar' }
      ];
      this.popoverEl.innerHTML = `
        <div class="pt-popover-header">
          <span>Tambah Elemen Diagram</span>
          <span class="pt-popover-sub">Klik/Drag di kanvas</span>
        </div>
        <div class="pt-popover-grid">
          ${items.map((it) => `
            <button type="button" class="pt-popover-item" data-place-preset="${it.key}">
              <span class="pt-popover-icon">${uiIcon(it.icon, 15)}</span>
              <span class="pt-popover-text">
                <strong>${it.title}</strong>
                <small>${it.desc}</small>
              </span>
            </button>
          `).join('')}
        </div>
      `;
      this.popoverEl.querySelectorAll('[data-place-preset]')?.forEach((btn) => {
        btn.addEventListener('click', () => {
          const presetKey = btn.getAttribute('data-place-preset');
          this.closePopover();
          this.startPlaceElement(presetKey);
        });
      });
      return;
    }

    if (kind === 'canvas') {
      const cfg = this.getCanvasConfig();
      const nf = cfg.nodeDisplayFields || {};
      const gridBtn = (val, lbl) => `<button type="button" class="pt-pop-chip ${cfg.gridStyle === val ? 'active' : ''}" data-cfg-grid="${val}">${lbl}</button>`;
      const sizeBtn = (val) => `<button type="button" class="pt-pop-chip ${Number(cfg.gridSize) === val ? 'active' : ''}" data-cfg-gridsize="${val}">${val}px</button>`;
      const routeBtn = (val, lbl) => `<button type="button" class="pt-pop-chip ${cfg.defaultRouting === val ? 'active' : ''}" data-cfg-routing="${val}">${lbl}</button>`;
      const fieldChip = (key, lbl) => `<button type="button" class="pt-pop-chip ${nf[key] ? 'active' : ''}" data-cfg-field="${key}">${lbl}</button>`;

      this.popoverEl.innerHTML = `
        <div class="pt-popover-header">
          <span>Kustomisasi Kanvas &amp; Ekspor</span>
        </div>
        <div class="pt-popover-body">
          <div class="pt-pop-section">
            <div class="pt-pop-label">Pola Grid Kanvas</div>
            <div class="pt-pop-chips">
              ${gridBtn('dots', 'Titik')}
              ${gridBtn('lines', 'Garis')}
              ${gridBtn('blueprint', 'Blueprint')}
              ${gridBtn('none', 'Polos')}
            </div>
          </div>

          <div class="pt-pop-section">
            <div class="pt-pop-label">Ukuran Snap &amp; Presisi</div>
            <div class="pt-pop-chips">
              ${sizeBtn(12)}${sizeBtn(16)}${sizeBtn(24)}${sizeBtn(32)}
              <button type="button" class="pt-pop-chip ${cfg.snapToGrid ? 'active' : ''}" data-cfg-toggle="snapToGrid">${uiIcon('grid', 11)} Snap</button>
              <button type="button" class="pt-pop-chip ${cfg.smartGuides ? 'active' : ''}" data-cfg-toggle="smartGuides">${uiIcon('magnet', 11)} Guides</button>
            </div>
          </div>

          <div class="pt-pop-section">
            <div class="pt-pop-label">Gaya Jalur Kabel Default</div>
            <div class="pt-pop-chips">
              ${routeBtn('straight', 'Lurus')}
              ${routeBtn('orthogonal', 'Siku 90 deg')}
              ${routeBtn('curved', 'Lengkung')}
            </div>
          </div>

          <div class="pt-pop-section">
            <div class="pt-pop-label">Informasi Node Ditampilkan</div>
            <div class="pt-pop-chips">
              ${fieldChip('ip', 'IP')}
              ${fieldChip('subnet', 'Subnet')}
              ${fieldChip('vlan', 'VLAN')}
              ${fieldChip('gateway', 'Gateway')}
              ${fieldChip('mac', 'MAC')}
              ${fieldChip('model', 'Model')}
            </div>
          </div>

          <div class="pt-pop-section">
            <div class="pt-pop-label">Overlay &amp; Warna Latar</div>
            <div class="pt-pop-chips">
              <button type="button" class="pt-pop-chip ${cfg.showTitleBlock ? 'active' : ''}" data-cfg-toggle="showTitleBlock">${uiIcon('file-text', 11)} Title Block</button>
              <button type="button" class="pt-pop-chip ${cfg.showLegend ? 'active' : ''}" data-cfg-toggle="showLegend">${uiIcon('info', 11)} Legenda</button>
              <label class="pt-pop-color-wrap" title="Warna Latar Kustom">
                <input type="color" id="pt-cfg-bg-color" value="${cfg.backgroundColor || '#e3edf0'}" />
                <span>Latar</span>
              </label>
              ${cfg.backgroundColor ? `<button type="button" class="pt-pop-chip" id="pt-cfg-bg-reset">Ikut Tema</button>` : ''}
            </div>
            ${cfg.showTitleBlock ? `
              <div class="pt-pop-title-inputs">
                <input type="text" id="pt-cfg-title-text" placeholder="Judul Diagram Topologi" value="${escapeHtml(cfg.titleText || '')}" />
                <input type="text" id="pt-cfg-subtitle-text" placeholder="Subjudul / Tanggal / Nama Kelas" value="${escapeHtml(cfg.subtitleText || '')}" />
              </div>
            ` : ''}
          </div>

          <div class="pt-pop-section">
            <div class="pt-pop-label">Auto-Rapikan Tata Letak</div>
            <div class="pt-pop-chips">
              <button type="button" class="pt-pop-chip" data-auto-layout="hierarchy-tb">${uiIcon('sparkles', 11)} Hierarki Atas-Bawah</button>
              <button type="button" class="pt-pop-chip" data-auto-layout="hierarchy-lr">${uiIcon('arrow-right', 11)} Kiri-Kanan</button>
              <button type="button" class="pt-pop-chip" data-auto-layout="grid">${uiIcon('layout-grid', 11)} Grid Rapi</button>
            </div>
          </div>

          <div class="pt-pop-section">
            <div class="pt-pop-label">Ekspor Langsung Diagram</div>
            <div class="pt-pop-chips">
              <button type="button" class="pt-pop-chip pt-pop-primary" data-topo-export="png-2x">${uiIcon('image', 12)} PNG 2x</button>
              <button type="button" class="pt-pop-chip" data-topo-export="png-3x">${uiIcon('image', 12)} PNG 3x</button>
              <button type="button" class="pt-pop-chip pt-pop-primary" data-topo-export="svg">${uiIcon('file-code', 12)} Vector SVG</button>
            </div>
          </div>
        </div>
      `;

      this.popoverEl.querySelectorAll('[data-cfg-grid]')?.forEach((btn) => {
        btn.addEventListener('click', () => {
          stateManager.updateTopologyCanvasConfig?.({ gridStyle: btn.getAttribute('data-cfg-grid') });
          this._renderPopoverContent('canvas');
        });
      });
      this.popoverEl.querySelectorAll('[data-cfg-gridsize]')?.forEach((btn) => {
        btn.addEventListener('click', () => {
          stateManager.updateTopologyCanvasConfig?.({ gridSize: Number(btn.getAttribute('data-cfg-gridsize')) || 24 });
          this._renderPopoverContent('canvas');
        });
      });
      this.popoverEl.querySelectorAll('[data-cfg-routing]')?.forEach((btn) => {
        btn.addEventListener('click', () => {
          stateManager.updateTopologyCanvasConfig?.({ defaultRouting: btn.getAttribute('data-cfg-routing') });
          this._renderPopoverContent('canvas');
        });
      });
      this.popoverEl.querySelectorAll('[data-cfg-toggle]')?.forEach((btn) => {
        btn.addEventListener('click', () => {
          const key = btn.getAttribute('data-cfg-toggle');
          const cur = this.getCanvasConfig();
          stateManager.updateTopologyCanvasConfig?.({ [key]: !cur[key] });
          this._renderPopoverContent('canvas');
        });
      });
      this.popoverEl.querySelectorAll('[data-cfg-field]')?.forEach((btn) => {
        btn.addEventListener('click', () => {
          const key = btn.getAttribute('data-cfg-field');
          const cur = this.getCanvasConfig();
          stateManager.updateTopologyCanvasConfig?.({
            nodeDisplayFields: { ...(cur.nodeDisplayFields || {}), [key]: !cur.nodeDisplayFields?.[key] }
          });
          this._renderPopoverContent('canvas');
        });
      });
      this.popoverEl.querySelector('#pt-cfg-bg-color')?.addEventListener('input', (ev) => {
        stateManager.updateTopologyCanvasConfig?.({ backgroundColor: ev.target.value });
      });
      this.popoverEl.querySelector('#pt-cfg-bg-reset')?.addEventListener('click', () => {
        stateManager.updateTopologyCanvasConfig?.({ backgroundColor: '' });
        this._renderPopoverContent('canvas');
      });
      this.popoverEl.querySelector('#pt-cfg-title-text')?.addEventListener('input', (ev) => {
        stateManager.updateTopologyCanvasConfig?.({ titleText: ev.target.value });
      });
      this.popoverEl.querySelector('#pt-cfg-subtitle-text')?.addEventListener('input', (ev) => {
        stateManager.updateTopologyCanvasConfig?.({ subtitleText: ev.target.value });
      });
      this.popoverEl.querySelectorAll('[data-auto-layout]')?.forEach((btn) => {
        btn.addEventListener('click', () => {
          this.autoArrangeLogicalLayout(btn.getAttribute('data-auto-layout') || 'hierarchy-tb');
          this.closePopover();
        });
      });
      this.popoverEl.querySelectorAll('[data-topo-export]')?.forEach((btn) => {
        btn.addEventListener('click', () => {
          const mode = btn.getAttribute('data-topo-export');
          this.closePopover();
          this.exportDiagram(mode);
        });
      });
    }
  }

  exportDiagram(mode = 'png-2x') {
    const rawName = (stateManager.getState?.()?.project?.name || 'topologi-jaringan')
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'topologi-jaringan';
    const isDark = typeof document !== 'undefined' && document.documentElement?.getAttribute?.('data-theme') === 'dark';
    const themeTokens = themeManager.getCurrentTokens(isDark ? 'dark' : 'light');

    if (mode === 'svg') {
      exportTopologySvg({ engine: this, filename: `${rawName}.svg`, isDark, themeTokens });
      this.updateHint('Diagram topologi berhasil diekspor ke Vector SVG.');
    } else {
      const scale = mode === 'png-3x' ? 3 : 2;
      exportTopologyPng({ engine: this, scale, filename: `${rawName}-${scale}x.png` });
      this.updateHint(`Diagram topologi berhasil diekspor ke PNG Resolusi Tinggi (${scale}x).`);
    }
    setTimeout(() => {
      if (this.activeTool === 'select') this.updateHint('');
    }, 2600);
  }

  startPlaceElement(presetKey = 'text') {
    this.pendingElementPreset = ANNOTATION_PRESETS[presetKey] ? presetKey : 'text';
    const preset = ANNOTATION_PRESETS[this.pendingElementPreset];
    this.setTool('place-element');
    this.updateHint(`Klik atau drag di kanvas untuk menempatkan "${preset.label}" — Esc untuk batal.`);
  }

  activateFormatPainter() {
    if (this.activeTool === 'format-painter') {
      this.formatPainterSource = null;
      this.setTool('select');
      return;
    }
    const selAnnos = stateManager.getSelectedTopologyAnnotationIds?.() || [];
    if (selAnnos.length === 1) {
      const a = stateManager.getTopologyAnnotationById?.(selAnnos[0]);
      if (a) {
        this.formatPainterSource = {
          kind: 'annotation',
          style: {
            shapeVariant: a.shapeVariant,
            fillColor: a.fillColor,
            fillOpacity: a.fillOpacity,
            strokeColor: a.strokeColor,
            strokeWidth: a.strokeWidth,
            strokeDash: Array.isArray(a.strokeDash) ? [...a.strokeDash] : [],
            textColor: a.textColor,
            fontSize: a.fontSize,
            fontWeight: a.fontWeight,
            fontStyle: a.fontStyle,
            textAlign: a.textAlign,
            textVAlign: a.textVAlign,
            labelOffsetX: a.labelOffsetX || 0,
            labelOffsetY: a.labelOffsetY || 0
          }
        };
        this.setTool('format-painter');
        this.updateHint('Format Painter aktif (Anotasi): Klik label/zona lain untuk menyalin gayanya.');
        return;
      }
    }
    if (this.deviceManager?.selectedDeviceId) {
      const d = this.deviceManager.getDeviceById(this.deviceManager.selectedDeviceId);
      if (d) {
        this.formatPainterSource = {
          kind: 'device',
          style: JSON.parse(JSON.stringify(d.topologyStyle || {}))
        };
        this.setTool('format-painter');
        this.updateHint(`Format Painter aktif (${d.name}): Klik perangkat lain untuk menyalin gaya visualnya.`);
        return;
      }
    }
    if (this.cableManager?.selectedCableId) {
      const c = this.cableManager.getConnectionById(this.cableManager.selectedCableId);
      if (c) {
        const s = { ...(c.topologyStyle || {}) };
        delete s.label;
        this.formatPainterSource = { kind: 'cable', style: s };
        this.setTool('format-painter');
        this.updateHint('Format Painter aktif (Kabel): Klik kabel lain untuk menyalin gaya garisnya.');
        return;
      }
    }
    this.updateHint('Pilih dulu 1 Label, Zona, Perangkat, atau Kabel sebelum memakai Format Painter.');
    setTimeout(() => {
      if (this.activeTool === 'select') this.updateHint('');
    }, 2400);
  }

  _applyFormatPainterAt(world, devPosMap) {
    const src = this.formatPainterSource;
    if (!src) {
      this.setTool('select');
      return;
    }
    const annotations = this.getAnnotations();
    if (src.kind === 'annotation') {
      const hitAnno = hitTestAnnotations(annotations, world.x, world.y, { layer: 'foreground' })
        || hitTestAnnotations(annotations, world.x, world.y, { layer: 'zones' });
      if (hitAnno) {
        stateManager.updateTopologyAnnotation?.(hitAnno.id, { ...src.style });
        this.updateHint('Gaya anotasi berhasil disalin!');
        this.requestRender();
      }
    } else if (src.kind === 'device') {
      const hitDev = this.getNodeAtWorldPos(world.x, world.y);
      if (hitDev) {
        this.deviceManager?.updateDevice?.(hitDev.id, { topologyStyle: JSON.parse(JSON.stringify(src.style)) });
        this.updateHint(`Gaya node berhasil disalin ke "${hitDev.name}".`);
        this.requestRender();
      }
    } else if (src.kind === 'cable') {
      const hitCab = hitTestTopologyCables(this.cableManager?.getAllConnections?.() || [], devPosMap, world.x, world.y, {
        defaultRouting: this.getCanvasConfig().defaultRouting
      });
      if (hitCab?.cable) {
        this.cableManager?.updateConnection?.(hitCab.cable.id, { topologyStyle: { ...src.style } });
        this.updateHint('Gaya garis kabel berhasil disalin!');
        this.requestRender();
      }
    }
    this.formatPainterSource = null;
    this.setTool('select');
  }

  _bindInlineEditorEvents() {
    if (!this.inlineEditorEl) return;
    this.inlineEditorEl.addEventListener('keydown', (ev) => {
      ev.stopPropagation();
      if (ev.key === 'Escape') {
        ev.preventDefault();
        this.closeInlineEditor(false);
        return;
      }
      const isNote = this._inlineEditState?.kind === 'note';
      if (ev.key === 'Enter' && ((!isNote && !ev.shiftKey) || (isNote && (ev.ctrlKey || ev.metaKey)))) {
        ev.preventDefault();
        this.closeInlineEditor(true);
      }
    });
    this.inlineEditorEl.addEventListener('blur', () => {
      if (this._inlineEditState) {
        this.closeInlineEditor(true);
      }
    });
  }

  openInlineEditor(targetType, id) {
    if (!this.inlineEditorEl) return;
    this.closePopover();
    if (targetType === 'annotation') {
      const anno = stateManager.getTopologyAnnotationById?.(id);
      if (!anno || anno.locked) return;
      const layout = computeAnnotationTextLayout(anno, this.ctx);
      const ed = layout.editorRect;
      const tl = this.worldToScreen(ed.x, ed.y);
      const br = this.worldToScreen(ed.x + ed.width, ed.y + ed.height);
      const cw = this.container?.clientWidth || 800;
      const sw = Math.max(130, Math.min(cw - 24, br.x - tl.x));
      const sh = Math.max(32, br.y - tl.y);

      this._inlineEditState = { targetType: 'annotation', id, kind: anno.kind };
      this.inlineEditorEl.value = anno.text || '';
      this.inlineEditorEl.style.left = `${Math.max(8, Math.min(cw - sw - 8, Math.round(tl.x)))}px`;
      this.inlineEditorEl.style.top = `${Math.max(58, Math.round(tl.y))}px`;
      this.inlineEditorEl.style.width = `${Math.round(sw)}px`;
      this.inlineEditorEl.style.minHeight = `${Math.round(sh)}px`;
      this.inlineEditorEl.style.fontSize = `${Math.max(11, Math.round((anno.fontSize || 13) * this.zoom))}px`;
      this.inlineEditorEl.style.textAlign = layout.align || 'left';
      this.inlineEditorEl.classList.remove('hidden');
      this.requestRender();
      setTimeout(() => {
        this.inlineEditorEl?.focus?.();
        this.inlineEditorEl?.select?.();
      }, 10);
    } else if (targetType === 'cable') {
      const cable = this.cableManager?.getConnectionById?.(id);
      if (!cable) return;
      const devPosMap = this._buildDevPosMap();
      const p1 = devPosMap.get(cable.source);
      const p2 = devPosMap.get(cable.destination);
      if (!p1 || !p2) return;
      const offsets = computeParallelCableOffsets(this.cableManager?.getAllConnections?.() || []);
      const geom = computeConnectorGeometry(cable, p1, p2, {
        defaultRouting: this.getCanvasConfig().defaultRouting,
        parallelOffset: offsets.get(cable.id)?.offset || 0
      });
      const scr = this.worldToScreen(geom.midPoint.x, geom.midPoint.y);

      this._inlineEditState = { targetType: 'cable', id, kind: 'cable' };
      this.inlineEditorEl.value = cable.topologyStyle?.label || '';
      this.inlineEditorEl.placeholder = 'Misal: Trunk VLAN 10,20 • 10G';
      this.inlineEditorEl.style.left = `${Math.max(10, Math.round(scr.x - 95))}px`;
      this.inlineEditorEl.style.top = `${Math.max(58, Math.round(scr.y - 16))}px`;
      this.inlineEditorEl.style.width = '190px';
      this.inlineEditorEl.style.minHeight = '32px';
      this.inlineEditorEl.style.fontSize = '12px';
      this.inlineEditorEl.style.textAlign = 'center';
      this.inlineEditorEl.classList.remove('hidden');
      setTimeout(() => {
        this.inlineEditorEl?.focus?.();
        this.inlineEditorEl?.select?.();
      }, 10);
    }
  }

  closeInlineEditor(commit = true) {
    if (!this._inlineEditState || !this.inlineEditorEl) return;
    const state = this._inlineEditState;
    const val = this.inlineEditorEl.value;
    this._inlineEditState = null;
    this.inlineEditorEl.classList.add('hidden');
    this.inlineEditorEl.placeholder = '';

    if (commit) {
      if (state.targetType === 'annotation') {
        stateManager.updateTopologyAnnotation?.(state.id, { text: val });
      } else if (state.targetType === 'cable') {
        this.cableManager?.updateConnection?.(state.id, {
          topologyStyle: { label: val.trim() }
        });
      }
    }
    this.requestRender();
    this._syncQuickStyleBar();
  }

  _buildDevPosMap() {
    const devices = this.deviceManager?.getAllDevices?.() || [];
    const map = new Map();
    devices.forEach((d) => map.set(d.id, this.getDeviceCanvasPos(d)));
    return map;
  }

  _getDeviceRect(dev, pos = null) {
    const p = pos || this.getDeviceCanvasPos(dev);
    const scale = Math.max(0.75, Math.min(1.5, Number(dev?.topologyStyle?.scale) || 1));
    const half = 29 * scale;
    return {
      id: dev.id,
      kind: 'device',
      x: p.x - half,
      y: p.y - half,
      width: half * 2,
      height: half * 2,
      cx: p.x,
      cy: p.y
    };
  }

  _collectStaticAlignmentRects(excludeDeviceIds = new Set(), excludeAnnoIds = new Set()) {
    const rects = [];
    (this.deviceManager?.getAllDevices?.() || []).forEach((dev) => {
      if (!dev || dev.layerVisible === false || excludeDeviceIds.has(dev.id)) return;
      rects.push(this._getDeviceRect(dev));
    });
    this.getAnnotations().forEach((anno) => {
      if (!anno || excludeAnnoIds.has(anno.id)) return;
      rects.push(getAnnotationBounds(anno));
    });
    return rects;
  }

  _bindCanvasEvents() {
    if (!this.canvas) return;

    this.canvas.addEventListener('pointerdown', (ev) => {
      if (!this.isActive) return;
      if (ev.isPrimary === false || this._touchPinchState || Date.now() < this._suppressPointerUntil) return;
      this.closePortPopup();
      this.closePopover();
      if (this._inlineEditState) this.closeInlineEditor(true);

      const pt = this._getLocalPointer(ev);
      const world = this.screenToWorld(pt.x, pt.y);
      this.pointerWorld = world;
      const devPosMap = this._buildDevPosMap();

      // Mode add-device (click-to-place from left DevicePalette)
      if (stateManager.getMode?.() === 'add-device') {
        this._placePaletteDeviceAtWorld(world);
        return;
      }

      // Format Painter click
      if (this.activeTool === 'format-painter') {
        this._applyFormatPainterAt(world, devPosMap);
        return;
      }

      // Place new diagram element (Label / Zone / Note / Callout / Shape)
      if (this.activeTool === 'place-element' && this.pendingElementPreset) {
        const cfg = this.getCanvasConfig();
        const sx = snapValueToGrid(world.x, cfg.gridSize, cfg.snapToGrid && !ev.altKey);
        const sy = snapValueToGrid(world.y, cfg.gridSize, cfg.snapToGrid && !ev.altKey);
        this.dragState = {
          kind: 'place-element',
          presetKey: this.pendingElementPreset,
          startWorld: { x: sx, y: sy },
          curWorld: { x: sx, y: sy },
          moved: false
        };
        this.placePreviewRect = { x: sx, y: sy, width: 1, height: 1 };
        this.requestRender();
        return;
      }

      const hitDev = this.getNodeAtWorldPos(world.x, world.y);

      if (this.activeTool === 'auto-connect') {
        if (!hitDev) {
          this.pendingCableSource = null;
          this.updateHint('');
          this.requestRender();
          return;
        }
        if (!this.pendingCableSource) {
          this.pendingCableSource = { deviceId: hitDev.id, portName: '' };
          this.updateHint(`Auto-Connect: "${hitDev.name}" dipilih — klik perangkat tujuan.`);
          this.requestRender();
        } else {
          const srcDev = this.deviceManager?.getDeviceById?.(this.pendingCableSource.deviceId);
          this.pendingCableSource = null;
          this.updateHint('');
          if (srcDev && srcDev.id !== hitDev.id) {
            const resolved = resolveAutoConnectPorts(
              srcDev,
              hitDev,
              this.cableManager?.getAllConnections?.() || [],
              this.simulator
            );
            if (resolved.ok) {
              this._createTopologyCable(srcDev, hitDev, resolved);
            } else {
              this.updateHint(resolved.reason);
            }
          }
          this.requestRender();
        }
        this.syncCanvasCursor(Boolean(hitDev));
        return;
      }

      if (this.activeTool === 'manual-cable') {
        if (!hitDev) {
          this.pendingCableSource = null;
          this.updateHint('');
          this.syncCanvasCursor(false);
          this.requestRender();
          return;
        }
        this._openPortPickerPopup(hitDev, pt.x, pt.y, (portObj) => {
          if (!this.pendingCableSource) {
            this.pendingCableSource = { deviceId: hitDev.id, portName: portObj.name };
            this.updateHint(`Port ${hitDev.name} [${portObj.name}] dipilih — klik perangkat tujuan.`);
            this.syncCanvasCursor(true);
            this.requestRender();
          } else {
            const srcDev = this.deviceManager?.getDeviceById?.(this.pendingCableSource.deviceId);
            const srcPort = this.pendingCableSource.portName;
            this.pendingCableSource = null;
            this.updateHint('');
            if (srcDev && srcDev.id !== hitDev.id) {
              let cat = this.selectedManualCategory || 'cat6';
              const srcIsPhone = String(srcDev.type || '').toLowerCase() === 'smartphone' || srcDev.slotId === 'pt-smartphone';
              const dstIsPhone = String(hitDev.type || '').toLowerCase() === 'smartphone' || hitDev.slotId === 'pt-smartphone';
              const srcPorts = this.simulator?.getDevicePortList?.(srcDev) || srcDev.ports || [];
              const srcPortObj = srcPorts.find((p) => p.name === srcPort) || {};
              const isCellPort = (p) => String(p?.type || '').toLowerCase() === 'cellular' || /^cell/i.test(p?.name || '');
              const isWifiPort = (p) => String(p?.type || '').toLowerCase() === 'wireless' || /^wlan/i.test(p?.name || '');

              if (srcIsPhone || dstIsPhone) {
                if (isCellPort(srcPortObj) && isCellPort(portObj)) {
                  if (cat !== 'cellular-4g' && cat !== 'cellular-5g') {
                    const phoneDev = srcIsPhone ? srcDev : hitDev;
                    cat = phoneDev?.network?.cellularMode === '4g' ? 'cellular-4g' : 'cellular-5g';
                  }
                } else if (isWifiPort(srcPortObj) && isWifiPort(portObj)) {
                  cat = 'wireless-link';
                } else {
                  this.updateHint('Smartphone tidak mendukung kabel LAN/Fiber — pilih port Wi-Fi (wlan) atau Seluler 4G/5G (Tower BTS).');
                  this.syncCanvasCursor(true);
                  this.requestRender();
                  return;
                }
              }

              const catDef = getCableDefByCategory(cat);
              this._createTopologyCable(srcDev, hitDev, {
                type: catDef.type || 'ethernet',
                cableCategory: cat,
                portSource: srcPort,
                portDestination: portObj.name
              });
            }
            this.syncCanvasCursor(true);
            this.requestRender();
          }
        });
        return;
      }

      if (this.activeTool === 'simple-pdu') {
        if (!hitDev) {
          this.pendingPduSourceId = null;
          this.updateHint('');
          this.syncCanvasCursor(false);
          return;
        }
        if (!this.pendingPduSourceId) {
          this.pendingPduSourceId = hitDev.id;
          this.updateHint(`Simple PDU: "${hitDev.name}" (Sumber) — klik perangkat tujuan untuk Ping.`);
          this.syncCanvasCursor(true);
          this.requestRender();
        } else {
          const srcId = this.pendingPduSourceId;
          this.pendingPduSourceId = null;
          this.updateHint('');
          this.runSimplePdu(srcId, hitDev.id);
          this.syncCanvasCursor(true);
        }
        return;
      }

      // Marquee mode always starts box-selection
      if (this.activeTool === 'marquee') {
        this.dragState = {
          kind: 'marquee',
          startWorld: { ...world },
          additive: ev.shiftKey
        };
        this.marqueeRect = { x: world.x, y: world.y, width: 0, height: 0 };
        this.requestRender();
        return;
      }

      // ---- Default 'select' tool hit-testing priority ----
      const annotations = this.getAnnotations();
      const selAnnoIds = stateManager.getSelectedTopologyAnnotationIds?.() || [];

      // 1. Resize / Callout Pointer Handle of single selected annotation
      if (selAnnoIds.length === 1) {
        const primaryAnno = stateManager.getTopologyAnnotationById?.(selAnnoIds[0]);
        const handle = hitTestAnnotationHandle(primaryAnno, world.x, world.y, this.zoom, devPosMap);
        if (handle) {
          if (handle.id === 'pointer') {
            this.dragState = {
              kind: 'callout-pointer',
              annoId: primaryAnno.id,
              startWorld: { ...world }
            };
          } else {
            this.dragState = {
              kind: 'resize',
              annoId: primaryAnno.id,
              handleId: handle.id,
              startWorld: { ...world },
              origBounds: getAnnotationBounds(primaryAnno)
            };
          }
          this.syncCanvasCursor(false, handle.cursor);
          this.requestRender();
          return;
        }
      }

      // 2. Curved cable bend handle of selected cable
      if (this.cableManager?.selectedCableId) {
        const selCab = this.cableManager.getConnectionById(this.cableManager.selectedCableId);
        if (selCab) {
          const p1 = devPosMap.get(selCab.source);
          const p2 = devPosMap.get(selCab.destination);
          if (p1 && p2) {
            const offsets = computeParallelCableOffsets(this.cableManager.getAllConnections() || []);
            const geom = computeConnectorGeometry(selCab, p1, p2, {
              defaultRouting: this.getCanvasConfig().defaultRouting,
              parallelOffset: offsets.get(selCab.id)?.offset || 0
            });
            if (hitTestCableCurveHandle(selCab, geom, world.x, world.y, this.zoom)) {
              this.dragState = {
                kind: 'cable-curve',
                cableId: selCab.id,
                p1,
                p2
              };
              this.syncCanvasCursor(false, 'grabbing');
              return;
            }
          }
        }
      }

      // 3. Foreground annotations (unlocked text, note, callout above devices).
      // Devices always take priority over shapes, zones, sent-to-back elements, and locked elements!
      const hitFgAnno = hitTestAnnotations(annotations, world.x, world.y, {
        layer: 'foreground',
        skipLocked: Boolean(hitDev)
      });
      if (hitFgAnno) {
        this._beginAnnotationSelectionAndDrag(hitFgAnno, world, ev);
        return;
      }

      // 4. Device nodes
      if (hitDev) {
        if (!ev.shiftKey && !this.deviceManager?.isDeviceSelected?.(hitDev.id)) {
          stateManager.deselectTopologyAnnotations?.();
        }
        this.cableManager?.deselectConnection?.();
        this.deviceManager?.selectDevice?.(hitDev.id, {
          additive: ev.shiftKey,
          preserveMultiOnDrag: !ev.shiftKey
        });
        this._beginGroupOrNodeDrag(hitDev, world, ev);
        return;
      }

      // 5. Cables (clickable on topology canvas!)
      const cables = this.cableManager?.getAllConnections?.() || [];
      const hitCab = hitTestTopologyCables(cables, devPosMap, world.x, world.y, {
        defaultRouting: this.getCanvasConfig().defaultRouting,
        tolerance: Math.max(8, 10 / Math.max(0.4, this.zoom))
      });
      if (hitCab?.cable) {
        this.deviceManager?.deselectDevice?.();
        stateManager.deselectTopologyAnnotations?.();
        this.cableManager?.selectConnection?.(hitCab.cable.id);
        this._syncNodeQuickBar(null);
        this._syncQuickStyleBar();
        this.syncCanvasCursor(false, 'pointer');
        this.requestRender();
        return;
      }

      // 6. Zone containers (below devices/cables)
      const hitZone = hitTestAnnotations(annotations, world.x, world.y, { layer: 'zones' });
      if (hitZone) {
        this._beginAnnotationSelectionAndDrag(hitZone, world, ev);
        return;
      }

      // 7. Empty canvas: Shift+Drag starts Marquee, normal drag pans
      if (ev.shiftKey) {
        this.dragState = {
          kind: 'marquee',
          startWorld: { ...world },
          additive: true
        };
        this.marqueeRect = { x: world.x, y: world.y, width: 0, height: 0 };
        this.requestRender();
        return;
      }

      this.deviceManager?.deselectDevice?.();
      this.cableManager?.deselectConnection?.();
      stateManager.deselectTopologyAnnotations?.();
      this._syncNodeQuickBar(null);
      this._syncQuickStyleBar();
      this.dragState = {
        kind: 'pan',
        startClient: { x: ev.clientX, y: ev.clientY },
        origPan: { ...this.pan },
        startedAt: Date.now()
      };
      this.syncCanvasCursor(false);
      this.requestRender();
    });

    this.canvas.addEventListener('pointermove', (ev) => {
      if (!this.isActive) return;
      if (this._touchPinchState || Date.now() < this._suppressPointerUntil) return;
      if (this.dragState && ev.isPrimary === false) return;
      const pt = this._getLocalPointer(ev);
      const world = this.screenToWorld(pt.x, pt.y);
      this.pointerWorld = world;
      const cfg = this.getCanvasConfig();

      if (this.dragState?.kind === 'place-element') {
        const sx = snapValueToGrid(world.x, cfg.gridSize, cfg.snapToGrid && !ev.altKey);
        const sy = snapValueToGrid(world.y, cfg.gridSize, cfg.snapToGrid && !ev.altKey);
        this.dragState.curWorld = { x: sx, y: sy };
        const dx = sx - this.dragState.startWorld.x;
        const dy = sy - this.dragState.startWorld.y;
        if (Math.hypot(dx, dy) > 10) this.dragState.moved = true;
        this.placePreviewRect = {
          x: Math.min(this.dragState.startWorld.x, sx),
          y: Math.min(this.dragState.startWorld.y, sy),
          width: Math.abs(dx),
          height: Math.abs(dy)
        };
        this.requestRender();
        return;
      }

      if (this.dragState?.kind === 'marquee') {
        const x0 = Math.min(this.dragState.startWorld.x, world.x);
        const y0 = Math.min(this.dragState.startWorld.y, world.y);
        this.marqueeRect = {
          x: x0,
          y: y0,
          width: Math.abs(world.x - this.dragState.startWorld.x),
          height: Math.abs(world.y - this.dragState.startWorld.y)
        };
        this.requestRender();
        return;
      }

      if (this.dragState?.kind === 'resize') {
        const dx = world.x - this.dragState.startWorld.x;
        const dy = world.y - this.dragState.startWorld.y;
        const resized = applyAnnotationResize(this.dragState.origBounds, this.dragState.handleId, dx, dy, {
          snapFn: (v) => snapValueToGrid(v, cfg.gridSize, cfg.snapToGrid && !ev.altKey)
        });
        stateManager.updateTopologyAnnotation?.(this.dragState.annoId, resized);
        this.requestRender();
        this._positionQuickStyleBar();
        return;
      }

      if (this.dragState?.kind === 'callout-pointer') {
        const hitDev = this.getNodeAtWorldPos(world.x, world.y);
        const pointerTarget = hitDev
          ? { deviceId: hitDev.id, x: Math.round(world.x), y: Math.round(world.y) }
          : { x: Math.round(world.x), y: Math.round(world.y) };
        stateManager.updateTopologyAnnotation?.(this.dragState.annoId, { pointerTarget });
        this.updateHint(hitDev ? `Panah menempel ke "${hitDev.name}"` : 'Geser ujung panah ke perangkat untuk menempel (glue).');
        this.requestRender();
        return;
      }

      if (this.dragState?.kind === 'cable-curve') {
        const { p1, p2, cableId } = this.dragState;
        const dx = p2.x - p1.x;
        const dy = p2.y - p1.y;
        const dist = Math.hypot(dx, dy) || 1;
        const nx = -dy / dist;
        const ny = dx / dist;
        const mx = (p1.x + p2.x) * 0.5;
        const my = (p1.y + p2.y) * 0.5;
        // Because midpoint of Q(p1, cp, p2) is 0.5*mid + 0.5*cp, control offset is 2x signed normal distance
        const proj = ((world.x - mx) * nx + (world.y - my) * ny) * 2;
        const clamped = Math.max(-260, Math.min(260, Math.round(proj)));
        this.cableManager?.updateConnection?.(cableId, {
          topologyStyle: { routing: 'curved', curveOffset: clamped }
        });
        this.requestRender();
        return;
      }

      if (this.dragState?.kind === 'group') {
        this._handleGroupDragMove(world, ev);
        return;
      }

      if (this.dragState?.kind === 'pan') {
        this.pan.x = this.dragState.origPan.x + (ev.clientX - this.dragState.startClient.x);
        this.pan.y = this.dragState.origPan.y + (ev.clientY - this.dragState.startClient.y);
        this.syncCanvasCursor(false);
        this.requestRender();
        this._positionQuickStyleBar();
        return;
      }

      // Hover cursor feedback
      if (this.activeTool === 'select') {
        const devPosMap = this._buildDevPosMap();
        const selAnnos = stateManager.getSelectedTopologyAnnotationIds?.() || [];
        if (selAnnos.length === 1) {
          const h = hitTestAnnotationHandle(stateManager.getTopologyAnnotationById?.(selAnnos[0]), world.x, world.y, this.zoom, devPosMap);
          if (h) {
            this.syncCanvasCursor(false, h.cursor);
            return;
          }
        }
        const hoverDev = this.getNodeAtWorldPos(world.x, world.y);
        if (hoverDev) {
          this.syncCanvasCursor(true);
          return;
        }
        const hoverAnno = hitTestAnnotations(this.getAnnotations(), world.x, world.y, { layer: 'all' });
        if (hoverAnno) {
          this.syncCanvasCursor(false, hoverAnno.locked ? 'not-allowed' : 'grab');
          return;
        }
        const hoverCab = hitTestTopologyCables(this.cableManager?.getAllConnections?.() || [], devPosMap, world.x, world.y, {
          defaultRouting: cfg.defaultRouting
        });
        if (hoverCab) {
          this.syncCanvasCursor(false, 'pointer');
          return;
        }
        this.syncCanvasCursor(false);
      } else {
        const hoverDev = this.getNodeAtWorldPos(world.x, world.y);
        this.syncCanvasCursor(Boolean(hoverDev));
        if (this.pendingCableSource) {
          this.requestRender();
        }
      }
    });

    const endDrag = () => {
      const ds = this.dragState;
      this.dragState = null;
      this.activeSmartGuides = [];

      if (ds?.kind === 'place-element') {
        const preset = ANNOTATION_PRESETS[ds.presetKey] || ANNOTATION_PRESETS.text;
        const pr = this.placePreviewRect;
        let anno;
        if (ds.moved && pr && pr.width >= 36 && pr.height >= 24) {
          anno = createTopologyAnnotation(ds.presetKey, {
            x: pr.x,
            y: pr.y,
            width: Math.max(60, pr.width),
            height: Math.max(30, pr.height)
          });
        } else {
          anno = createTopologyAnnotation(ds.presetKey, {
            x: Math.round(ds.startWorld.x - preset.width * 0.5),
            y: Math.round(ds.startWorld.y - preset.height * 0.5)
          });
        }
        this.placePreviewRect = null;
        this.pendingElementPreset = null;
        this.deviceManager?.deselectDevice?.();
        this.cableManager?.deselectConnection?.();
        const added = stateManager.addTopologyAnnotation?.(anno, { select: true });
        this.setTool('select');
        this._syncQuickStyleBar();
        this.requestRender();
        if (added && (added.kind === 'text' || added.kind === 'callout')) {
          this.openInlineEditor('annotation', added.id);
        }
        return;
      }

      if (ds?.kind === 'marquee' && this.marqueeRect) {
        this._finalizeMarqueeSelection(this.marqueeRect, ds.additive);
        this.marqueeRect = null;
        if (this.activeTool === 'marquee') {
          this.setTool('select');
        }
        this._syncQuickStyleBar();
        this.requestRender();
        return;
      }

      if (ds?.kind === 'callout-pointer' || ds?.kind === 'group') {
        if (this.activeTool === 'select') this.updateHint('');
      }

      this.syncCanvasCursor(false);
      this._syncQuickStyleBar();
      this.requestRender();
    };
    this.canvas.addEventListener('pointerup', endDrag);
    this.canvas.addEventListener('pointercancel', endDrag);
    this.canvas.addEventListener('pointerleave', () => {
      if (!this.dragState) {
        this.syncCanvasCursor(false);
      }
    });

    this.canvas.addEventListener('dblclick', (ev) => {
      if (!this.isActive || this.activeTool !== 'select') return;
      const pt = this._getLocalPointer(ev);
      const world = this.screenToWorld(pt.x, pt.y);
      const annotations = this.getAnnotations();

      // Foreground annotation inline edit (never intercepts devices sitting underneath)
      const hitDev = this.getNodeAtWorldPos(world.x, world.y);
      const hitFg = hitTestAnnotations(annotations, world.x, world.y, {
        layer: 'foreground',
        skipLocked: true
      });
      if (hitFg && !hitFg.locked && !hitDev) {
        this.openInlineEditor('annotation', hitFg.id);
        return;
      }

      // Device double-click opens Terminal/Config directly in Right Sidebar (or modal fallback)
      if (hitDev) {
        this.openDevicePanelInSidebar(hitDev.id);
        return;
      }

      // Cable double-click opens inline midpoint label editor
      const hitCab = hitTestTopologyCables(this.cableManager?.getAllConnections?.() || [], this._buildDevPosMap(), world.x, world.y, {
        defaultRouting: this.getCanvasConfig().defaultRouting
      });
      if (hitCab?.cable) {
        this.cableManager?.selectConnection?.(hitCab.cable.id);
        this.openInlineEditor('cable', hitCab.cable.id);
        return;
      }

      // Zone double-click edits zone title inline
      const hitZone = hitTestAnnotations(annotations, world.x, world.y, { layer: 'zones' });
      if (hitZone && !hitZone.locked) {
        this.openInlineEditor('annotation', hitZone.id);
      }
    });

    this.canvas.addEventListener('wheel', (ev) => {
      if (!this.isActive) return;
      ev.preventDefault();
      const pt = this._getLocalPointer(ev);
      const factor = ev.deltaY < 0 ? 1.12 : 0.89;
      this.zoomAtScreenPoint(factor, pt.x, pt.y);
    }, { passive: false });

    // Two-finger touch pinch-to-zoom + simultaneous two-finger pan
    const getCanvasTouchMetrics = (t1, t2) => {
      const rect = this.canvas?.getBoundingClientRect?.() || { left: 0, top: 0 };
      const dx = t2.clientX - t1.clientX;
      const dy = t2.clientY - t1.clientY;
      return {
        dist: Math.max(1, Math.hypot(dx, dy)),
        cx: (t1.clientX + t2.clientX) * 0.5 - rect.left,
        cy: (t1.clientY + t2.clientY) * 0.5 - rect.top
      };
    };

    this.canvas.addEventListener('touchstart', (ev) => {
      if (!this.isActive) return;
      if (ev.touches && ev.touches.length >= 2) {
        ev.preventDefault();
        if (this.dragState?.kind === 'group' && (!this.dragState.startedAt || (Date.now() - this.dragState.startedAt) < 250)) {
          // Restore micro-drag before pinch
          const devMoves = [];
          this.dragState.origDevices?.forEach((origPos, id) => {
            devMoves.push({ id, logicalPosition: origPos });
          });
          if (devMoves.length > 0) this.deviceManager?.moveDeviceLogicalGroup?.(devMoves);
        }
        this.dragState = null;
        this.activeSmartGuides = [];
        this.closePortPopup();
        this.closePopover();
        const { dist, cx, cy } = getCanvasTouchMetrics(ev.touches[0], ev.touches[1]);
        this._touchPinchState = { lastDist: dist, lastCx: cx, lastCy: cy };
        this._suppressPointerUntil = Date.now() + 260;
        this.syncCanvasCursor(false);
      }
    }, { passive: false });

    this.canvas.addEventListener('touchmove', (ev) => {
      if (!this.isActive) return;
      if (!this._touchPinchState || !ev.touches || ev.touches.length < 2) return;
      ev.preventDefault();
      this.dragState = null;
      const { dist, cx, cy } = getCanvasTouchMetrics(ev.touches[0], ev.touches[1]);
      const factor = dist / Math.max(1, this._touchPinchState.lastDist);
      this._applyTouchPinchStep(factor, this._touchPinchState.lastCx, this._touchPinchState.lastCy, cx, cy);
      this._touchPinchState.lastDist = dist;
      this._touchPinchState.lastCx = cx;
      this._touchPinchState.lastCy = cy;
    }, { passive: false });

    const endTouchPinch = (ev) => {
      if (!this._touchPinchState) return;
      if (ev.touches && ev.touches.length >= 2) return;
      this._touchPinchState = null;
      this.dragState = null;
      this._suppressPointerUntil = Date.now() + 220;
      this.syncCanvasCursor(false);
    };
    this.canvas.addEventListener('touchend', endTouchPinch, { passive: true });
    this.canvas.addEventListener('touchcancel', endTouchPinch, { passive: true });

    // HTML5 Drag & Drop directly from Left DevicePalette onto Topology Canvas
    this.container.addEventListener('dragover', (ev) => {
      if (!this.isActive) return;
      ev.preventDefault();
      ev.dataTransfer.dropEffect = 'copy';
    });

    this.container.addEventListener('drop', (ev) => {
      if (!this.isActive) return;
      ev.preventDefault();
      ev.stopPropagation();
      const raw = ev.dataTransfer.getData('application/json') || ev.dataTransfer.getData('text/plain');
      if (!raw) return;
      try {
        const tmpl = JSON.parse(raw);
        const pt = this._getLocalPointer(ev);
        const world = this.screenToWorld(pt.x, pt.y);
        this._spawnDeviceFromTemplate(tmpl, world);
      } catch (err) {
        console.warn('[PacketTracerTopology] Drop failed:', err);
      }
    });
  }

  _beginAnnotationSelectionAndDrag(anno, world, ev) {
    const currentlySelected = stateManager.getSelectedTopologyAnnotationIds?.() || [];
    const alreadyInSel = currentlySelected.includes(anno.id);
    if (!ev.shiftKey && !alreadyInSel) {
      this.deviceManager?.deselectDevice?.();
    }
    this.cableManager?.deselectConnection?.();
    if (!alreadyInSel || ev.shiftKey) {
      stateManager.selectTopologyAnnotation?.(anno.id, { additive: ev.shiftKey });
    }
    this._syncNodeQuickBar(null);
    this._syncQuickStyleBar();

    if (anno.locked) {
      this.updateHint(`"${anno.text || 'Elemen'}" dikunci — buka kunci di Quick Bar atau Panel Kanan untuk menggeser.`);
      this.requestRender();
      return;
    }

    const selAnnoIds = new Set(stateManager.getSelectedTopologyAnnotationIds?.() || [anno.id]);
    const selDevIds = new Set(this.deviceManager?.getSelectedDeviceIds?.() || []);

    // Smart Container: when dragging a single Zone without holding Alt, include contained devices & annotations!
    let smartContainerActive = false;
    if (anno.kind === 'zone' && !ev.altKey && selAnnoIds.size === 1 && selDevIds.size === 0) {
      const inside = findItemsInsideZone(
        anno,
        this.deviceManager?.getAllDevices?.() || [],
        this.getAnnotations(),
        (d) => this.getDeviceCanvasPos(d)
      );
      inside.deviceIds.forEach((id) => selDevIds.add(id));
      inside.annotationIds.forEach((id) => selAnnoIds.add(id));
      if (inside.deviceIds.length > 0 || inside.annotationIds.length > 0) {
        smartContainerActive = true;
        this.updateHint(`Smart Container: memindahkan zona + ${inside.deviceIds.length} perangkat & ${inside.annotationIds.length} label (tahan Alt untuk geser bingkai saja).`);
      }
    }

    const origDevices = new Map();
    selDevIds.forEach((id) => {
      const d = this.deviceManager?.getDeviceById?.(id);
      if (d) origDevices.set(id, { ...this.getDeviceCanvasPos(d) });
    });

    const origAnnotations = new Map();
    selAnnoIds.forEach((id) => {
      const a = stateManager.getTopologyAnnotationById?.(id);
      if (a && !a.locked) {
        origAnnotations.set(id, {
          x: Number(a.x) || 0,
          y: Number(a.y) || 0,
          pointerTarget: a.pointerTarget ? { ...a.pointerTarget } : null
        });
      }
    });

    this.dragState = {
      kind: 'group',
      anchorType: 'annotation',
      anchorId: anno.id,
      anchorOrigRect: getAnnotationBounds(anno),
      startWorld: { ...world },
      origDevices,
      origAnnotations,
      smartContainerActive,
      startedAt: Date.now()
    };
    this.syncCanvasCursor(false);
    this.requestRender();
  }

  _beginGroupOrNodeDrag(hitDev, world, ev) {
    const selDevIds = new Set(this.deviceManager?.getSelectedDeviceIds?.() || [hitDev.id]);
    const selAnnoIds = new Set(stateManager.getSelectedTopologyAnnotationIds?.() || []);

    const origDevices = new Map();
    selDevIds.forEach((id) => {
      const d = this.deviceManager?.getDeviceById?.(id);
      if (d) origDevices.set(id, { ...this.getDeviceCanvasPos(d) });
    });

    const origAnnotations = new Map();
    selAnnoIds.forEach((id) => {
      const a = stateManager.getTopologyAnnotationById?.(id);
      if (a && !a.locked) {
        origAnnotations.set(id, {
          x: Number(a.x) || 0,
          y: Number(a.y) || 0,
          pointerTarget: a.pointerTarget ? { ...a.pointerTarget } : null
        });
      }
    });

    this.dragState = {
      kind: 'group',
      anchorType: 'device',
      anchorId: hitDev.id,
      anchorOrigRect: this._getDeviceRect(hitDev),
      startWorld: { ...world },
      origDevices,
      origAnnotations,
      startedAt: Date.now()
    };
    this._syncNodeQuickBar(selDevIds.size === 1 && selAnnoIds.size === 0 ? hitDev : null);
    this._syncQuickStyleBar();
    this.syncCanvasCursor(true);
    this.requestRender();
  }

  _handleGroupDragMove(world, ev) {
    const ds = this.dragState;
    const cfg = this.getCanvasConfig();
    let dx = world.x - ds.startWorld.x;
    let dy = world.y - ds.startWorld.y;

    const disableSnap = Boolean(ev.altKey);
    const movingRect = {
      x: ds.anchorOrigRect.x + dx,
      y: ds.anchorOrigRect.y + dy,
      width: ds.anchorOrigRect.width,
      height: ds.anchorOrigRect.height
    };

    // 1. Dynamic Smart Alignment Guides (checked before grid snap so alignment feels magnetic!)
    let guides = [];
    let snappedByGuideX = false;
    let snappedByGuideY = false;
    if (cfg.smartGuides && !disableSnap) {
      const staticRects = this._collectStaticAlignmentRects(
        new Set(ds.origDevices.keys()),
        new Set(ds.origAnnotations.keys())
      );
      const guideRes = computeSmartAlignmentGuides(movingRect, staticRects, Math.max(5, 7 / Math.max(0.4, this.zoom)));
      if (guideRes.guides.some((g) => g.axis === 'x')) {
        dx += guideRes.dx;
        snappedByGuideX = true;
      }
      if (guideRes.guides.some((g) => g.axis === 'y')) {
        dy += guideRes.dy;
        snappedByGuideY = true;
      }
      guides = guideRes.guides;
    }

    // 2. Snap-to-Grid on any axis not already locked to a Smart Alignment Guide
    if (cfg.snapToGrid && !disableSnap) {
      if (!snappedByGuideX) {
        const targetCx = ds.anchorOrigRect.x + ds.anchorOrigRect.width * 0.5 + dx;
        dx += snapValueToGrid(targetCx, cfg.gridSize, true) - targetCx;
      }
      if (!snappedByGuideY) {
        const targetCy = ds.anchorOrigRect.y + ds.anchorOrigRect.height * 0.5 + dy;
        dy += snapValueToGrid(targetCy, cfg.gridSize, true) - targetCy;
      }
    }

    this.activeSmartGuides = guides;

    // Apply moves to devices
    if (ds.origDevices.size === 1) {
      const [[devId, origPos]] = ds.origDevices.entries();
      this.deviceManager?.updateDeviceLogicalPosition?.(devId, {
        x: Math.round(origPos.x + dx),
        y: Math.round(origPos.y + dy)
      });
    } else if (ds.origDevices.size > 1) {
      const devMoves = [];
      ds.origDevices.forEach((origPos, id) => {
        devMoves.push({
          id,
          logicalPosition: { x: Math.round(origPos.x + dx), y: Math.round(origPos.y + dy) }
        });
      });
      this.deviceManager?.moveDeviceLogicalGroup?.(devMoves);
    }

    // Apply moves to annotations (including free callout pointer target)
    if (ds.origAnnotations.size > 0) {
      const annoMoves = [];
      ds.origAnnotations.forEach((orig, id) => {
        const updates = {
          x: Math.round(orig.x + dx),
          y: Math.round(orig.y + dy)
        };
        if (orig.pointerTarget && !orig.pointerTarget.deviceId && Number.isFinite(Number(orig.pointerTarget.x))) {
          updates.pointerTarget = {
            x: Math.round(orig.pointerTarget.x + dx),
            y: Math.round(orig.pointerTarget.y + dy)
          };
        }
        annoMoves.push({ id, updates });
      });
      stateManager.updateTopologyAnnotationsBatch?.(annoMoves);
    }

    this._positionQuickStyleBar();
    this.requestRender();
  }

  _finalizeMarqueeSelection(rect, additive = false) {
    if (!rect || (rect.width < 6 && rect.height < 6)) return;
    const x0 = rect.x;
    const y0 = rect.y;
    const x1 = rect.x + rect.width;
    const y1 = rect.y + rect.height;

    const matchedDevIds = [];
    (this.deviceManager?.getAllDevices?.() || []).forEach((dev) => {
      if (!dev || dev.layerVisible === false) return;
      const p = this.getDeviceCanvasPos(dev);
      if (p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1) {
        matchedDevIds.push(dev.id);
      }
    });

    const matchedAnnoIds = [];
    this.getAnnotations().forEach((anno) => {
      const b = getAnnotationBounds(anno);
      const intersects = !(b.right < x0 || b.x > x1 || b.bottom < y0 || b.y > y1);
      if (intersects) matchedAnnoIds.push(anno.id);
    });

    this.cableManager?.deselectConnection?.();
    if (matchedDevIds.length > 0) {
      this.deviceManager?.selectMultipleDevices?.(matchedDevIds, { additive });
    } else if (!additive) {
      this.deviceManager?.deselectDevice?.();
    }

    if (matchedAnnoIds.length > 0) {
      const next = additive
        ? Array.from(new Set([...(stateManager.getSelectedTopologyAnnotationIds?.() || []), ...matchedAnnoIds]))
        : matchedAnnoIds;
      stateManager.setSelectedTopologyAnnotationIds?.(next);
    } else if (!additive) {
      stateManager.deselectTopologyAnnotations?.();
    }
  }

  _bindAppEvents() {
    const refresh = () => {
      if (this.isActive) {
        this.requestRender();
        const selIds = this.deviceManager?.getSelectedDeviceIds?.() || [];
        const selAnnos = stateManager.getSelectedTopologyAnnotationIds?.() || [];
        const singleDev = selIds.length === 1 && selAnnos.length === 0
          ? this.deviceManager.getDeviceById(selIds[0])
          : null;
        this._syncNodeQuickBar(singleDev);
        this._syncQuickStyleBar();
      }
    };
    eventBus.on('device:added', refresh);
    eventBus.on('device:updated', refresh);
    eventBus.on('device:deleted', refresh);
    eventBus.on('device:logical-moved', refresh);
    eventBus.on('device:selection-changed', refresh);
    eventBus.on('connection:added', refresh);
    eventBus.on('connection:updated', refresh);
    eventBus.on('connection:deleted', refresh);
    eventBus.on('connection:selected', refresh);
    eventBus.on('connection:deselected', refresh);
    eventBus.on('topology:diagram-changed', refresh);
    eventBus.on('topology:annotation-selection-changed', refresh);
    eventBus.on('device:selected', (dev) => {
      if (this.isActive) {
        const selIds = this.deviceManager?.getSelectedDeviceIds?.() || [];
        const selAnnos = stateManager.getSelectedTopologyAnnotationIds?.() || [];
        this._syncNodeQuickBar(selIds.length <= 1 && selAnnos.length === 0 ? dev : null);
        this._syncQuickStyleBar();
        this.requestRender();
      }
    });
    eventBus.on('topology:pdu-dispatched', ({ result }) => {
      if (this.isActive && result) {
        this._startPduAnimation(result);
        this._showPduSummaryBar(result);
      }
    });
    eventBus.on('mode:changed', () => {
      if (this.isActive) {
        this.syncCanvasCursor(false);
      }
    });
    eventBus.on('theme:changed', () => {
      if (this.isActive) {
        this.requestRender();
      }
    });
    eventBus.on('pt-device-window:state-changed', (st) => {
      if (!this.isActive) return;
      const openInSidebar = Boolean(st?.isOpen && st?.mountMode === 'sidebar');
      if (!openInSidebar) {
        this._setSidebarDevicePanelVisible(false);
      }
      this._syncNodeQuickBar(this._getSingleSelectedDevice());
    });
    eventBus.on('sidebar-right:tab-changed', ({ tab, closeDevicePanel } = {}) => {
      if (!this.isActive) return;
      if (tab === 'layers') {
        const toolsEl = typeof document !== 'undefined' ? document.getElementById('topo-sidebar-device-tools') : null;
        if (toolsEl) {
          toolsEl.classList.add('hidden');
          toolsEl.style.display = 'none';
        }
        return;
      }
      if (tab === 'properties') {
        if (closeDevicePanel && this.ptDeviceWindow?.isOpenInSidebar?.()) {
          this.closeDevicePanelInSidebar();
        } else if (this.ptDeviceWindow?.isOpenInSidebar?.()) {
          this._setSidebarDevicePanelVisible(true);
        }
        this._syncNodeQuickBar(this._getSingleSelectedDevice());
      }
    });
    eventBus.on('workspace:changed', ({ workspaceMode } = {}) => {
      if (workspaceMode === 'build') {
        this.closeDevicePanelInSidebar();
        this._syncNodeQuickBar(null);
      } else if (this.isActive) {
        this._syncNodeQuickBar(this._getSingleSelectedDevice());
      }
    });
  }

  /**
   * Align or distribute currently selected topology devices & annotations.
   * @param {'left'|'center-x'|'right'|'top'|'center-y'|'bottom'|'dist-x'|'dist-y'} action
   */
  applySelectionLayoutAction(action) {
    const selDevIds = this.deviceManager?.getSelectedDeviceIds?.() || [];
    const selAnnoIds = stateManager.getSelectedTopologyAnnotationIds?.() || [];
    const items = [];

    selDevIds.forEach((id) => {
      const d = this.deviceManager?.getDeviceById?.(id);
      if (d) items.push(this._getDeviceRect(d));
    });
    selAnnoIds.forEach((id) => {
      const a = stateManager.getTopologyAnnotationById?.(id);
      if (a && !a.locked) {
        const b = getAnnotationBounds(a);
        items.push({ id: a.id, kind: 'annotation', x: b.x, y: b.y, width: b.width, height: b.height });
      }
    });

    const results = (action === 'dist-x' || action === 'dist-y')
      ? distributeSelectedItems(items, action === 'dist-x' ? 'x' : 'y')
      : alignSelectedItems(items, action);

    if (results.length === 0) return false;

    const devMoves = [];
    const annoMoves = [];
    results.forEach((r) => {
      if (r.kind === 'device') {
        devMoves.push({ id: r.id, logicalPosition: { x: r.cx, y: r.cy } });
      } else {
        annoMoves.push({ id: r.id, updates: { x: r.x, y: r.y } });
      }
    });
    if (devMoves.length > 0) this.deviceManager?.moveDeviceLogicalGroup?.(devMoves);
    if (annoMoves.length > 0) stateManager.updateTopologyAnnotationsBatch?.(annoMoves);
    this.requestRender();
    this._positionQuickStyleBar();
    return true;
  }

  /**
   * Nudge selected logical devices & annotations by pixel delta (Arrow keys in Topology Mode).
   */
  nudgeTopologySelection(dx, dy) {
    const selDevIds = this.deviceManager?.getSelectedDeviceIds?.() || [];
    const selAnnoIds = stateManager.getSelectedTopologyAnnotationIds?.() || [];
    if (selDevIds.length === 0 && selAnnoIds.length === 0) return false;

    if (selDevIds.length > 0) {
      const moves = [];
      selDevIds.forEach((id) => {
        const d = this.deviceManager?.getDeviceById?.(id);
        if (!d) return;
        const p = this.getDeviceCanvasPos(d);
        moves.push({ id, logicalPosition: { x: Math.round(p.x + dx), y: Math.round(p.y + dy) } });
      });
      if (moves.length > 0) this.deviceManager?.moveDeviceLogicalGroup?.(moves);
    }

    if (selAnnoIds.length > 0) {
      const annoMoves = [];
      selAnnoIds.forEach((id) => {
        const a = stateManager.getTopologyAnnotationById?.(id);
        if (!a || a.locked) return;
        const updates = { x: Math.round((Number(a.x) || 0) + dx), y: Math.round((Number(a.y) || 0) + dy) };
        if (a.pointerTarget && !a.pointerTarget.deviceId && Number.isFinite(Number(a.pointerTarget.x))) {
          updates.pointerTarget = {
            x: Math.round(Number(a.pointerTarget.x) + dx),
            y: Math.round(Number(a.pointerTarget.y) + dy)
          };
        }
        annoMoves.push({ id, updates });
      });
      if (annoMoves.length > 0) stateManager.updateTopologyAnnotationsBatch?.(annoMoves);
    }

    this.requestRender();
    this._positionQuickStyleBar();
    return true;
  }

  _syncQuickStyleBar() {
    if (!this.quickStyleBarEl) return;
    if (!this.isActive) {
      this.quickStyleBarEl.classList.add('hidden');
      return;
    }

    const selDevIds = this.deviceManager?.getSelectedDeviceIds?.() || [];
    const selAnnoIds = stateManager.getSelectedTopologyAnnotationIds?.() || [];
    const selCableId = this.cableManager?.selectedCableId || null;
    const totalCount = selDevIds.length + selAnnoIds.length;

    // Case A: Multi-Selection (2+ items) -> Align & Distribute Bar
    if (totalCount >= 2) {
      this.quickStyleBarEl.classList.remove('hidden');
      this.quickStyleBarEl.innerHTML = `
        <span class="pt-qsb-badge">${totalCount} dipilih</span>
        <button type="button" class="pt-qsb-btn" data-align="left" title="Rata Kiri">${uiIcon('align-left', 13)}</button>
        <button type="button" class="pt-qsb-btn" data-align="center-x" title="Rata Tengah Horizontal">${uiIcon('align-center', 13)}</button>
        <button type="button" class="pt-qsb-btn" data-align="right" title="Rata Kanan">${uiIcon('align-right', 13)}</button>
        <span class="pt-qsb-sep"></span>
        <button type="button" class="pt-qsb-btn" data-align="top" title="Rata Atas">Atas</button>
        <button type="button" class="pt-qsb-btn" data-align="center-y" title="Rata Tengah Vertikal">Tengah</button>
        <button type="button" class="pt-qsb-btn" data-align="bottom" title="Rata Bawah">Bawah</button>
        ${totalCount >= 3 ? `
          <span class="pt-qsb-sep"></span>
          <button type="button" class="pt-qsb-btn" data-align="dist-x" title="Sebar Jarak Merata Horizontal">Sebar H</button>
          <button type="button" class="pt-qsb-btn" data-align="dist-y" title="Sebar Jarak Merata Vertikal">Sebar V</button>
        ` : ''}
      `;
      this.quickStyleBarEl.querySelectorAll('[data-align]')?.forEach((btn) => {
        btn.addEventListener('click', () => {
          this.applySelectionLayoutAction(btn.getAttribute('data-align'));
        });
      });
      this._positionQuickStyleBar();
      return;
    }

    // Case B: Single Annotation Selected
    if (selAnnoIds.length === 1 && selDevIds.length === 0) {
      const anno = stateManager.getTopologyAnnotationById?.(selAnnoIds[0]);
      if (!anno) {
        this.quickStyleBarEl.classList.add('hidden');
        return;
      }
      const swatches = TOPOLOGY_SWATCH_COLORS.slice(0, 6).map((hex) => `
        <button type="button" class="pt-qsb-swatch ${anno.strokeColor === hex ? 'active' : ''}" data-anno-color="${hex}" style="background:${hex};" title="Warna ${hex}"></button>
      `).join('');

      this.quickStyleBarEl.classList.remove('hidden');
      this.quickStyleBarEl.innerHTML = `
        <div class="pt-qsb-swatches">${swatches}</div>
        <span class="pt-qsb-sep"></span>
        <button type="button" class="pt-qsb-btn" data-anno-act="edit" title="Edit Teks (Double-Click)">${uiIcon('pencil', 12)} <span>Edit</span></button>
        <button type="button" class="pt-qsb-btn" data-anno-act="font-dec" title="Perkecil Font">A-</button>
        <button type="button" class="pt-qsb-btn" data-anno-act="font-inc" title="Perbesar Font">A+</button>
        <button type="button" class="pt-qsb-btn ${anno.fontWeight === '700' ? 'active' : ''}" data-anno-act="bold" title="Tebal (Bold)">${uiIcon('bold', 12)}</button>
        <button type="button" class="pt-qsb-btn" data-anno-act="vpos" title="Ubah Letak Label (Atas / Border / Luar / Tengah / Bawah)">Letak</button>
        ${anno.kind === 'zone' ? `<button type="button" class="pt-qsb-btn" data-anno-act="variant" title="Ganti Gaya Zona (Header / Rounded / Dashed / Cloud)">Gaya</button>` : ''}
        <span class="pt-qsb-sep"></span>
        <button type="button" class="pt-qsb-btn" data-anno-act="front" title="Bawa ke Depan">${uiIcon('bring-to-front', 12)}</button>
        <button type="button" class="pt-qsb-btn" data-anno-act="back" title="Kirim ke Belakang">${uiIcon('send-to-back', 12)}</button>
        <button type="button" class="pt-qsb-btn" data-anno-act="duplicate" title="Duplikat">${uiIcon('copy', 12)}</button>
        <button type="button" class="pt-qsb-btn ${anno.locked ? 'active' : ''}" data-anno-act="lock" title="${anno.locked ? 'Buka Kunci' : 'Kunci Posisi'}">${uiIcon(anno.locked ? 'lock' : 'unlock', 12)}</button>
        <button type="button" class="pt-qsb-btn pt-qsb-danger" data-anno-act="delete" title="Hapus Elemen (Del)">${uiIcon('trash-2', 12)}</button>
      `;

      this.quickStyleBarEl.querySelectorAll('[data-anno-color]')?.forEach((btn) => {
        btn.addEventListener('click', () => {
          const hex = btn.getAttribute('data-anno-color');
          const patch = anno.kind === 'text'
            ? { textColor: hex, strokeColor: hex, fillColor: hex }
            : (anno.kind === 'note'
                ? { fillColor: hex, strokeColor: hex, textColor: '#ffffff' }
                : { fillColor: hex, strokeColor: hex });
          stateManager.updateTopologyAnnotation?.(anno.id, patch);
        });
      });

      this.quickStyleBarEl.querySelectorAll('[data-anno-act]')?.forEach((btn) => {
        btn.addEventListener('click', () => {
          const act = btn.getAttribute('data-anno-act');
          const cur = stateManager.getTopologyAnnotationById?.(anno.id);
          if (!cur) return;
          if (act === 'edit') {
            this.openInlineEditor('annotation', cur.id);
          } else if (act === 'font-dec') {
            stateManager.updateTopologyAnnotation?.(cur.id, { fontSize: Math.max(9, (cur.fontSize || 13) - 2) });
          } else if (act === 'font-inc') {
            stateManager.updateTopologyAnnotation?.(cur.id, { fontSize: Math.min(36, (cur.fontSize || 13) + 2) });
          } else if (act === 'bold') {
            stateManager.updateTopologyAnnotation?.(cur.id, { fontWeight: cur.fontWeight === '700' ? '400' : '700' });
          } else if (act === 'vpos') {
            const cycleOrder = ['middle', 'top', 'top-border', 'top-outside', 'bottom', 'bottom-border', 'bottom-outside'];
            const labels = {
              middle: 'Tengah Kotak',
              top: 'Dalam Atas (Dekat Border)',
              'top-border': 'Di Atas Garis Border',
              'top-outside': 'Luar Atas Kotak',
              bottom: 'Dalam Bawah',
              'bottom-border': 'Di Bawah Garis Border',
              'bottom-outside': 'Luar Bawah Kotak'
            };
            const curV = TOPOLOGY_LABEL_V_POSITIONS.includes(cur.textVAlign)
              ? cur.textVAlign
              : (cur.kind === 'zone' || cur.kind === 'note' ? 'top' : 'middle');
            const nextV = cycleOrder[(cycleOrder.indexOf(curV) + 1) % cycleOrder.length];
            stateManager.updateTopologyAnnotation?.(cur.id, { textVAlign: nextV });
            this.updateHint(`Letak label: ${labels[nextV] || nextV}`);
          } else if (act === 'variant') {
            const variants = ['header-box', 'rounded', 'dashed', 'cloud', 'pill'];
            const nextV = variants[(variants.indexOf(cur.shapeVariant) + 1) % variants.length];
            stateManager.updateTopologyAnnotation?.(cur.id, {
              shapeVariant: nextV,
              strokeDash: nextV === 'dashed' ? [8, 5] : (nextV === 'header-box' ? [6, 4] : [])
            });
          } else if (act === 'front') {
            stateManager.reorderTopologyAnnotation?.(cur.id, 'front');
          } else if (act === 'back') {
            stateManager.reorderTopologyAnnotation?.(cur.id, 'back');
          } else if (act === 'duplicate') {
            const clone = createTopologyAnnotation(cur.presetKey || cur.kind, {
              ...cur,
              id: undefined,
              x: (Number(cur.x) || 0) + 28,
              y: (Number(cur.y) || 0) + 28,
              locked: false
            });
            stateManager.addTopologyAnnotation?.(clone, { select: true });
          } else if (act === 'lock') {
            stateManager.updateTopologyAnnotation?.(cur.id, { locked: !cur.locked });
          } else if (act === 'delete') {
            stateManager.deleteTopologyAnnotation?.(cur.id);
          }
        });
      });
      this._positionQuickStyleBar();
      return;
    }

    // Case C: Single Cable Selected
    if (selCableId && totalCount === 0) {
      const cable = this.cableManager?.getConnectionById?.(selCableId);
      if (!cable) {
        this.quickStyleBarEl.classList.add('hidden');
        return;
      }
      const st = cable.topologyStyle || {};
      const activeRouting = st.routing && st.routing !== 'auto' ? st.routing : this.getCanvasConfig().defaultRouting;
      const swatches = TOPOLOGY_SWATCH_COLORS.slice(0, 5).map((hex) => `
        <button type="button" class="pt-qsb-swatch ${st.color === hex ? 'active' : ''}" data-cab-color="${hex}" style="background:${hex};" title="Warna Kabel ${hex}"></button>
      `).join('');

      this.quickStyleBarEl.classList.remove('hidden');
      this.quickStyleBarEl.innerHTML = `
        <div class="pt-qsb-swatches">${swatches}</div>
        <span class="pt-qsb-sep"></span>
        <button type="button" class="pt-qsb-btn ${activeRouting === 'straight' ? 'active' : ''}" data-cab-route="straight" title="Jalur Lurus">Lurus</button>
        <button type="button" class="pt-qsb-btn ${activeRouting === 'orthogonal' ? 'active' : ''}" data-cab-route="orthogonal" title="Jalur Siku 90 deg">Siku</button>
        <button type="button" class="pt-qsb-btn ${activeRouting === 'curved' ? 'active' : ''}" data-cab-route="curved" title="Jalur Lengkung Bezier">Lengkung</button>
        <span class="pt-qsb-sep"></span>
        <button type="button" class="pt-qsb-btn" data-cab-act="dash" title="Ganti Pola Garis (Solid / Putus / Titik)">Pola</button>
        <button type="button" class="pt-qsb-btn" data-cab-act="arrow" title="Ganti Panah Ujung">Panah</button>
        <button type="button" class="pt-qsb-btn" data-cab-act="label" title="Edit Label Tengah Kabel (Double-Click)">${uiIcon('tag', 12)} <span>Label</span></button>
      `;

      this.quickStyleBarEl.querySelectorAll('[data-cab-color]')?.forEach((btn) => {
        btn.addEventListener('click', () => {
          this.cableManager?.updateConnection?.(cable.id, {
            topologyStyle: { color: btn.getAttribute('data-cab-color') }
          });
        });
      });
      this.quickStyleBarEl.querySelectorAll('[data-cab-route]')?.forEach((btn) => {
        btn.addEventListener('click', () => {
          this.cableManager?.updateConnection?.(cable.id, {
            topologyStyle: { routing: btn.getAttribute('data-cab-route') }
          });
        });
      });
      this.quickStyleBarEl.querySelectorAll('[data-cab-act]')?.forEach((btn) => {
        btn.addEventListener('click', () => {
          const act = btn.getAttribute('data-cab-act');
          const latest = this.cableManager?.getConnectionById?.(cable.id);
          if (!latest) return;
          const curSt = latest.topologyStyle || {};
          if (act === 'dash') {
            const modes = ['solid', 'dashed', 'dotted', 'dash-dot'];
            const next = modes[(modes.indexOf(curSt.dashStyle || 'solid') + 1) % modes.length];
            this.cableManager?.updateConnection?.(latest.id, { topologyStyle: { dashStyle: next } });
          } else if (act === 'arrow') {
            const hasEnd = curSt.endArrow === 'arrow';
            const hasStart = curSt.startArrow === 'arrow';
            const nextPatch = !hasEnd && !hasStart
              ? { startArrow: 'none', endArrow: 'arrow' }
              : (hasEnd && !hasStart
                  ? { startArrow: 'arrow', endArrow: 'arrow' }
                  : { startArrow: 'none', endArrow: 'none' });
            this.cableManager?.updateConnection?.(latest.id, { topologyStyle: nextPatch });
          } else if (act === 'label') {
            this.openInlineEditor('cable', latest.id);
          }
        });
      });
      this._positionQuickStyleBar();
      return;
    }

    this.quickStyleBarEl.classList.add('hidden');
  }

  _positionQuickStyleBar() {
    if (!this.quickStyleBarEl || this.quickStyleBarEl.classList.contains('hidden')) return;
    const cw = this.container?.clientWidth || 800;
    const ch = this.container?.clientHeight || 600;
    const barW = this.quickStyleBarEl.offsetWidth || 320;
    const barH = this.quickStyleBarEl.offsetHeight || 36;

    let anchorX = cw * 0.5;
    let anchorY = 66;

    const selAnnoIds = stateManager.getSelectedTopologyAnnotationIds?.() || [];
    const selDevIds = this.deviceManager?.getSelectedDeviceIds?.() || [];
    const selCableId = this.cableManager?.selectedCableId || null;

    if (selAnnoIds.length === 1 && selDevIds.length === 0) {
      const a = stateManager.getTopologyAnnotationById?.(selAnnoIds[0]);
      if (a) {
        const b = getAnnotationBounds(a);
        const topCenter = this.worldToScreen(b.cx, b.y);
        anchorX = topCenter.x;
        anchorY = topCenter.y - barH - 12;
      }
    } else if (selCableId && selAnnoIds.length === 0 && selDevIds.length === 0) {
      const c = this.cableManager?.getConnectionById?.(selCableId);
      if (c) {
        const devPosMap = this._buildDevPosMap();
        const p1 = devPosMap.get(c.source);
        const p2 = devPosMap.get(c.destination);
        if (p1 && p2) {
          const mid = this.worldToScreen((p1.x + p2.x) * 0.5, (p1.y + p2.y) * 0.5);
          anchorX = mid.x;
          anchorY = mid.y - barH - 16;
        }
      }
    }

    const left = Math.max(10, Math.min(cw - barW - 10, Math.round(anchorX - barW * 0.5)));
    const top = Math.max(60, Math.min(ch - barH - 16, Math.round(anchorY)));
    this.quickStyleBarEl.style.left = `${left}px`;
    this.quickStyleBarEl.style.top = `${top}px`;
  }

  _placePaletteDeviceAtWorld(world) {
    const tmpl = this.devicePalette?.activeCustomTemplateToPlace;
    const type = this.devicePalette?.activeTypeToPlace || 'pc';
    const payload = tmpl ? { ...tmpl } : { type };
    this._spawnDeviceFromTemplate(payload, world);
    if (!this.devicePalette?.multiPlaceMode) {
      stateManager.setMode?.('select');
    }
  }

  _spawnDeviceFromTemplate(tmpl, world) {
    if (!this.deviceManager) return null;
    const cfg = this.getCanvasConfig();
    const devices = this.deviceManager.getAllDevices?.() || [];
    const idx = devices.length;
    const clean = {
      ...tmpl,
      logicalPosition: {
        x: snapValueToGrid(world.x, cfg.gridSize, cfg.snapToGrid),
        y: snapValueToGrid(world.y, cfg.gridSize, cfg.snapToGrid)
      },
      position: {
        x: Math.max(0.08, Math.min(0.92, 0.25 + ((idx % 5) * 0.12))),
        y: Math.max(0.08, Math.min(0.92, 0.25 + (Math.floor(idx / 5) * 0.12)))
      }
    };
    delete clean.templateId;
    delete clean.isCustom;
    delete clean.id;

    const added = this.deviceManager.addDevice(clean);
    if (added) {
      stateManager.deselectTopologyAnnotations?.();
      this.deviceManager.selectDevice?.(added.id);
      this._syncNodeQuickBar(added);
      this.requestRender();
    }
    return added;
  }

  _createTopologyCable(srcDev, dstDev, { type, cableCategory, portSource, portDestination }) {
    if (!this.cableManager) return null;
    const resolvedCat = cableCategory || 'cat6';
    const utpWiring = resolvedCat === 'utp-straight'
      ? 'straight'
      : (resolvedCat === 'utp-cross' ? 'cross' : 'auto');
    const cable = this.cableManager.addConnection({
      name: `${srcDev.name} (${portSource || '-'}) <-> ${dstDev.name} (${portDestination || '-'})`,
      source: srcDev.id,
      destination: dstDev.id,
      type: type || 'ethernet',
      cableCategory: resolvedCat,
      status: 'active',
      details: {
        portSource: portSource || '',
        portDestination: portDestination || '',
        utpWiring
      }
    });
    const wiringCheck = evaluateUtpWiringCompatibility(cable, srcDev, dstDev);
    if (!wiringCheck.ok) {
      this.updateHint(wiringCheck.reason);
    }
    this.requestRender();
    return cable;
  }

  _openPortPickerPopup(dev, screenX, screenY, onPicked) {
    if (!this.portPopupEl) return;
    const ports = this.simulator?.getDevicePortList?.(dev) || dev.ports || [{ name: 'eth0', type: 'rj45', speed: '1G' }];
    const cables = this.cableManager?.getAllConnections?.() || [];
    const occupied = getOccupiedPortsForDevice(dev.id, cables);

    const rowsHtml = ports.map((p) => {
      const used = occupied.has(p.name);
      return `
        <button type="button" class="pt-port-popup-item" data-pick-port="${escapeHtml(p.name)}" ${used ? 'disabled' : ''}>
          <span>${escapeHtml(p.name)}</span>
          <span style="font-size:9.5px;color:${used ? '#ef4444' : 'var(--accent-blue)'};">${escapeHtml(p.type || 'rj45')} &bull; ${used ? 'Terpakai' : 'Kosong'}</span>
        </button>
      `;
    }).join('');

    this.portPopupEl.innerHTML = `
      <div class="pt-port-popup-header">
        <span>Pilih Port: ${escapeHtml(dev.name)}</span>
        <button type="button" id="pt-port-popup-close" style="background:transparent;border:none;color:#fff;cursor:pointer;font-size:14px;line-height:1;">&times;</button>
      </div>
      <div class="pt-port-popup-list">${rowsHtml}</div>
    `;

    const cw = this.container.clientWidth || 800;
    const ch = this.container.clientHeight || 600;
    this.portPopupEl.style.left = `${Math.max(8, Math.min(cw - 246, Math.round(screenX + 12)))}px`;
    this.portPopupEl.style.top = `${Math.max(8, Math.min(ch - 268, Math.round(screenY - 16)))}px`;
    this.portPopupEl.classList.remove('hidden');

    this.portPopupEl.querySelector('#pt-port-popup-close')?.addEventListener('click', () => {
      this.closePortPopup();
    });

    this.portPopupEl.querySelectorAll('[data-pick-port]')?.forEach((btn) => {
      btn.addEventListener('click', () => {
        const portName = btn.getAttribute('data-pick-port');
        const portObj = ports.find((p) => p.name === portName) || { name: portName };
        this.closePortPopup();
        onPicked?.(portObj);
      });
    });
  }

  closePortPopup() {
    this.portPopupEl?.classList?.add('hidden');
  }

  _getSingleSelectedDevice() {
    const selIds = this.deviceManager?.getSelectedDeviceIds?.() || [];
    const selAnnos = stateManager.getSelectedTopologyAnnotationIds?.() || [];
    if (selIds.length === 1 && selAnnos.length === 0) {
      return this.deviceManager?.getDeviceById?.(selIds[0]) || null;
    }
    return null;
  }

  _isRightSidebarLayersTabActive() {
    if (typeof document === 'undefined') return false;
    return Boolean(document.getElementById('tab-btn-layers')?.classList?.contains('active'));
  }

  _setSidebarDevicePanelVisible(visible) {
    if (typeof document === 'undefined') return;
    const isVisible = Boolean(visible);
    const propsEl = document.getElementById('properties-panel-container');
    const panelEl = document.getElementById('pt-sidebar-device-panel');
    const sidebarRight = document.querySelector('.sidebar-right');
    const layersActive = this._isRightSidebarLayersTabActive();

    if (panelEl) {
      panelEl.classList.toggle('hidden', !isVisible);
      panelEl.style.display = isVisible && !layersActive ? 'flex' : 'none';
    }
    if (propsEl) {
      if (layersActive) {
        propsEl.style.display = 'none';
      } else {
        propsEl.style.display = isVisible ? 'none' : 'block';
      }
    }
    if (sidebarRight) {
      sidebarRight.classList.toggle('is-pt-device-active', isVisible && !layersActive);
    }
  }

  openDevicePanelInSidebar(deviceId, preferredTab = null) {
    if (stateManager.getWorkspaceMode?.() === 'build') return false;
    const dev = this.deviceManager?.getDeviceById?.(deviceId);
    if (!dev || !this.ptDeviceWindow) return false;

    const panelEl = typeof document !== 'undefined'
      ? document.getElementById('pt-sidebar-device-panel')
      : null;

    if (!panelEl || typeof this.ptDeviceWindow.showInSidebar !== 'function') {
      return Boolean(this.ptDeviceWindow.show?.(dev.id, preferredTab));
    }

    if (typeof document !== 'undefined' && document.body.classList.contains('is-mobile-touch')) {
      stateManager.toggleSidebar('left', false);
    }
    if (!stateManager.getState().ui.rightSidebarOpen) {
      stateManager.toggleSidebar('right', true);
    }

    const opened = this.ptDeviceWindow.showInSidebar(dev.id, preferredTab, panelEl, {
      onClose: () => {
        this._setSidebarDevicePanelVisible(false);
        this._syncNodeQuickBar(this._getSingleSelectedDevice());
      }
    });

    if (opened) {
      this._setSidebarDevicePanelVisible(true);
      eventBus.emit('sidebar-right:switch-tab', { tab: 'properties', preserveDevicePanel: true });
      this._syncNodeQuickBar(dev);
    }
    return Boolean(opened);
  }

  closeDevicePanelInSidebar() {
    if (this.ptDeviceWindow?.isOpenInSidebar?.()) {
      this.ptDeviceWindow.hideSidebar();
    }
    this._setSidebarDevicePanelVisible(false);
    this._syncNodeQuickBar(this._getSingleSelectedDevice());
  }

  _bindHorizontalWheelScroll(el) {
    if (!el || el._netmapHWheelBound || typeof el.addEventListener !== 'function') return;
    el._netmapHWheelBound = true;
    el.addEventListener('wheel', (ev) => {
      if (el.scrollWidth <= el.clientWidth) return;
      const delta = Math.abs(ev.deltaX) > Math.abs(ev.deltaY) ? ev.deltaX : ev.deltaY;
      if (!delta) return;
      ev.preventDefault();
      el.scrollLeft += delta;
    }, { passive: false });
  }

  _scrollActiveSidebarToolIntoView(toolsEl, prevScrollLeft = 0) {
    if (!toolsEl) return;
    if (Number.isFinite(prevScrollLeft) && prevScrollLeft > 0) {
      toolsEl.scrollLeft = prevScrollLeft;
    }
    const activeBtn = toolsEl.querySelector?.('.topo-sb-tool-btn.active');
    if (activeBtn && typeof activeBtn.scrollIntoView === 'function') {
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => {
          activeBtn.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
        });
      } else {
        activeBtn.scrollIntoView({ inline: 'nearest', block: 'nearest' });
      }
    }
  }

  _syncNodeQuickBar(dev) {
    // Always keep the legacy center-bottom floating pill hidden so it never blocks devices on mobile/desktop
    if (this.nodeQuickBarEl) {
      this.nodeQuickBarEl.classList.add('hidden');
      this.nodeQuickBarEl.innerHTML = '';
    }

    const toolsEl = typeof document !== 'undefined'
      ? document.getElementById('topo-sidebar-device-tools')
      : null;
    if (!toolsEl) return;
    this._bindHorizontalWheelScroll(toolsEl);

    const inBuild = stateManager.getWorkspaceMode?.() === 'build';
    if (!dev || !this.isActive || inBuild) {
      toolsEl.classList.add('hidden');
      toolsEl.style.display = 'none';
      toolsEl.innerHTML = '';
      if (this.ptDeviceWindow?.isOpenInSidebar?.()) {
        this.ptDeviceWindow.hideSidebar({ silent: true });
        this._setSidebarDevicePanelVisible(false);
      }
      return;
    }

    if (this._isRightSidebarLayersTabActive()) {
      toolsEl.classList.add('hidden');
      toolsEl.style.display = 'none';
      return;
    }

    // If embedded device view is open and user clicked a different device, follow the new selection seamlessly
    if (this.ptDeviceWindow?.isOpenInSidebar?.() && this.ptDeviceWindow.activeDeviceId !== dev.id) {
      const keepTab = this.ptDeviceWindow.activeTab === 'phone' ? null : this.ptDeviceWindow.activeTab;
      const panelEl = document.getElementById('pt-sidebar-device-panel');
      this.ptDeviceWindow.showInSidebar(dev.id, keepTab, panelEl, {
        onClose: () => {
          this._setSidebarDevicePanelVisible(false);
          this._syncNodeQuickBar(this._getSingleSelectedDevice());
        }
      });
      this._setSidebarDevicePanelVisible(true);
    }

    const prevScrollLeft = Number(toolsEl.scrollLeft) || 0;
    toolsEl.classList.remove('hidden');
    toolsEl.style.display = 'flex';

    const ptState = this.ptDeviceWindow?.getActiveViewState?.() || {};
    const isEmbeddedForDev = Boolean(
      ptState.isOpen &&
      ptState.mountMode === 'sidebar' &&
      ptState.deviceId === dev.id
    );
    const activeTab = isEmbeddedForDev ? ptState.activeTab : null;
    const activePhoneScreen = isEmbeddedForDev ? (ptState.phoneScreen || 'home') : null;

    const devType = String(dev.type || '').toLowerCase();
    if (devType === 'smartphone' || dev.slotId === 'pt-smartphone') {
      const isOnline = dev.status !== 'offline';
      toolsEl.innerHTML = `
        <button type="button" class="topo-sb-tool-btn ${!isEmbeddedForDev ? 'active' : ''}" data-pt-sidebar-props="1" title="Kembali ke Properti Perangkat">
          ${uiIcon('sliders', 12)} <span>Properti</span>
        </button>
        <button type="button" class="topo-sb-tool-btn ${activePhoneScreen === 'home' ? 'active' : ''}" data-pt-phone-screen="home">
          ${uiIcon('smartphone', 12)} <span>Layar HP</span>
        </button>
        <button type="button" class="topo-sb-tool-btn ${activePhoneScreen === 'settings' ? 'active' : ''}" data-pt-phone-screen="settings">
          ${uiIcon('wifi', 12)} <span>Setelan IP</span>
        </button>
        <button type="button" class="topo-sb-tool-btn ${activePhoneScreen === 'browser' ? 'active' : ''}" data-pt-phone-screen="browser">
          ${uiIcon('globe', 12)} <span>Browser</span>
        </button>
        <button type="button" class="topo-sb-tool-btn ${isOnline ? 'is-power-on' : 'is-power-off'}" data-pt-phone-power="toggle" title="${isOnline ? 'Matikan Daya Smartphone' : 'Nyalakan Daya Smartphone'}">
          ${uiIcon('power', 12)} <span>${isOnline ? 'ON' : 'OFF'}</span>
        </button>
      `;

      toolsEl.querySelector('[data-pt-sidebar-props]')?.addEventListener('click', () => {
        this.closeDevicePanelInSidebar();
      });
      toolsEl.querySelectorAll('[data-pt-phone-screen]')?.forEach((btn) => {
        btn.addEventListener('click', () => {
          this.openDevicePanelInSidebar(dev.id, btn.getAttribute('data-pt-phone-screen'));
        });
      });
      toolsEl.querySelector('[data-pt-phone-power]')?.addEventListener('click', () => {
        const latest = this.deviceManager?.getDeviceById?.(dev.id) || dev;
        const nextStatus = latest.status === 'offline' ? 'online' : 'offline';
        this.deviceManager?.updateDevice?.(dev.id, { status: nextStatus });
        this._syncNodeQuickBar(this.deviceManager?.getDeviceById?.(dev.id) || { ...latest, status: nextStatus });
        this.requestRender();
      });
      this._scrollActiveSidebarToolIntoView(toolsEl, prevScrollLeft);
      return;
    }

    const hasServices = ['server', 'isp', 'cloud'].includes(devType) || dev.slotId === 'pt-server';
    const hasDesktop = ['pc', 'computer', 'workstation', 'laptop', 'server', 'nvr'].includes(devType);

    toolsEl.innerHTML = `
      <button type="button" class="topo-sb-tool-btn ${!isEmbeddedForDev ? 'active' : ''}" data-pt-sidebar-props="1" title="Kembali ke Properti Perangkat">
        ${uiIcon('sliders', 12)} <span>Properti</span>
      </button>
      <button type="button" class="topo-sb-tool-btn ${activeTab === 'cli' ? 'active' : ''}" data-pt-quick-tab="cli">
        ${uiIcon('terminal', 12)} <span>Terminal</span>
      </button>
      <button type="button" class="topo-sb-tool-btn ${activeTab === 'config' ? 'active' : ''}" data-pt-quick-tab="config">
        ${uiIcon('settings', 12)} <span>Config</span>
      </button>
      ${hasServices ? `
        <button type="button" class="topo-sb-tool-btn ${activeTab === 'services' ? 'active' : ''}" data-pt-quick-tab="services">
          ${uiIcon('server', 12)} <span>Services</span>
        </button>
      ` : ''}
      <button type="button" class="topo-sb-tool-btn ${activeTab === 'physical' ? 'active' : ''}" data-pt-quick-tab="physical">
        ${uiIcon('cpu', 12)} <span>Physical</span>
      </button>
      ${hasDesktop ? `
        <button type="button" class="topo-sb-tool-btn ${activeTab === 'desktop' ? 'active' : ''}" data-pt-quick-tab="desktop">
          ${uiIcon('monitor', 12)} <span>Desktop</span>
        </button>
      ` : ''}
    `;

    toolsEl.querySelector('[data-pt-sidebar-props]')?.addEventListener('click', () => {
      this.closeDevicePanelInSidebar();
    });
    toolsEl.querySelectorAll('[data-pt-quick-tab]')?.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.openDevicePanelInSidebar(dev.id, btn.getAttribute('data-pt-quick-tab'));
      });
    });
    this._scrollActiveSidebarToolIntoView(toolsEl, prevScrollLeft);
  }

  setTool(tool) {
    const allowed = ['select', 'marquee', 'auto-connect', 'manual-cable', 'simple-pdu', 'place-element', 'format-painter'];
    this.activeTool = allowed.includes(tool) ? tool : 'select';
    this.pendingCableSource = null;
    this.pendingPduSourceId = null;
    if (this.activeTool !== 'place-element') this.pendingElementPreset = null;
    if (this.activeTool !== 'format-painter') this.formatPainterSource = null;
    this.closePortPopup();

    this.dockEl?.querySelectorAll('[data-pt-tool]')?.forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-pt-tool') === this.activeTool);
    });
    this.dockEl?.querySelector('#pt-topo-btn-painter')?.classList.toggle('active', this.activeTool === 'format-painter');

    if (this.activeTool === 'auto-connect') {
      this.updateHint('Auto-Connect (Petir): Klik perangkat sumber, lalu klik perangkat tujuan.');
    } else if (this.activeTool === 'manual-cable') {
      this.updateHint('Kabel Manual: Klik perangkat sumber untuk memilih port, lalu pilih port tujuan.');
    } else if (this.activeTool === 'simple-pdu') {
      this.updateHint('Simple PDU (Ping): Klik perangkat sumber, lalu klik perangkat tujuan.');
    } else if (this.activeTool === 'marquee') {
      this.updateHint('Seleksi Kotak (Marquee): Drag area untuk memilih banyak perangkat & label sekaligus.');
    } else if (this.activeTool === 'select') {
      this.updateHint('');
    }
    this.syncCanvasCursor(false);
    this.requestRender();
  }

  syncCanvasCursor(hoverNode = false, customCursor = '') {
    const cursor = resolveTopologyCursor({
      activeTool: this.activeTool,
      appMode: stateManager.getMode?.() || 'select',
      dragKind: this.dragState?.kind || null,
      hoverNode: Boolean(hoverNode),
      hasPendingSource: Boolean(this.pendingCableSource || this.pendingPduSourceId),
      customCursor
    });
    this.container?.setAttribute?.('data-topo-tool', this.activeTool);
    if (this.canvas?.style) {
      this.canvas.style.cursor = cursor;
    }
    return cursor;
  }

  updateHint(text = '') {
    if (!this.hintEl) return;
    if (!text) {
      this.hintEl.classList.add('hidden');
      this.hintEl.textContent = '';
    } else {
      this.hintEl.textContent = text;
      this.hintEl.classList.remove('hidden');
    }
  }

  runSimplePdu(srcId, dstId) {
    if (!this.simulator || !srcId || !dstId) return null;
    const res = this.simulator.simulatePing(srcId, dstId);
    if (res) {
      this.getJobsheetEngine?.()?.recordPingResult?.(res);
      eventBus.emit('topology:pdu-dispatched', { sourceId: srcId, result: res });
    }
    return res;
  }

  _startPduAnimation(pingResult) {
    const hops = Array.isArray(pingResult?.hops) ? pingResult.hops : [];
    if (hops.length < 1) return;
    this.activePacketAnim = {
      hops,
      success: Boolean(pingResult.success),
      startedAt: typeof performance !== 'undefined' ? performance.now() : Date.now(),
      durationMs: Math.max(700, (hops.length - 1) * 520)
    };
    this._tickAnimation();
  }

  _tickAnimation() {
    if (this._animFrameId || typeof requestAnimationFrame !== 'function') return;
    const step = () => {
      this._animFrameId = null;
      this.render();
      if (this.activePacketAnim && this.isActive) {
        const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
        if (now - this.activePacketAnim.startedAt < this.activePacketAnim.durationMs + 500) {
          this._animFrameId = requestAnimationFrame(step);
        } else {
          this.activePacketAnim = null;
          this.render();
        }
      }
    };
    this._animFrameId = requestAnimationFrame(step);
  }

  _showPduSummaryBar(res) {
    if (!this.pduBarEl || !res) return;
    const srcDev = this.deviceManager?.getDeviceById?.(res.sourceId);
    const dstDev = this.deviceManager?.getDeviceById?.(res.targetId);
    this.pduBarEl.classList.remove('hidden');
    this.pduBarEl.innerHTML = `
      <div style="display:flex;align-items:center;gap:8px;min-width:0;">
        <span class="pt-pdu-status-badge ${res.success ? 'is-ok' : 'is-fail'}">${res.success ? 'Successful' : 'Failed'}</span>
        <span style="font-weight:700;white-space:nowrap;">${escapeHtml(srcDev?.name || res.sourceId)} &rarr; ${escapeHtml(dstDev?.name || res.targetId)}</span>
        <span style="color:var(--text-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(res.success ? res.summary : res.reason)}</span>
      </div>
      <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
        <span style="font-size:10.5px;color:var(--text-muted);font-family:var(--font-mono);">${res.success ? `${res.latencyMs}ms | TTL=${res.ttl}` : 'Drop L1-L3'}</span>
        <button type="button" id="pt-pdu-close-bar" class="btn btn-icon btn-sm" title="Tutup status">&times;</button>
      </div>
    `;
    this.pduBarEl.querySelector('#pt-pdu-close-bar')?.addEventListener('click', () => {
      this.pduBarEl.classList.add('hidden');
    });
  }

  getDeviceCanvasPos(dev) {
    if (dev?.logicalPosition && Number.isFinite(Number(dev.logicalPosition.x)) && Number.isFinite(Number(dev.logicalPosition.y))) {
      return { x: Number(dev.logicalPosition.x), y: Number(dev.logicalPosition.y) };
    }
    const nx = Number(dev?.position?.x ?? 0.5);
    const ny = Number(dev?.position?.y ?? 0.5);
    return {
      x: Math.round((nx - 0.5) * 900),
      y: Math.round((ny - 0.5) * 600)
    };
  }

  autoArrangeLogicalLayout(mode = 'hierarchy-tb') {
    const devices = this.deviceManager?.getAllDevices?.() || [];
    if (devices.length === 0) return [];
    const moves = computeAutoLayoutPositions(devices, mode);
    const res = this.deviceManager?.moveDeviceLogicalGroup?.(moves) || [];
    this.fitToScreen();
    return res;
  }

  screenToWorld(sx, sy) {
    const w = this.canvas?.clientWidth || this.container?.clientWidth || 800;
    const h = this.canvas?.clientHeight || this.container?.clientHeight || 600;
    return {
      x: (sx - w * 0.5 - this.pan.x) / this.zoom,
      y: (sy - h * 0.5 - this.pan.y) / this.zoom
    };
  }

  worldToScreen(wx, wy) {
    const w = this.canvas?.clientWidth || this.container?.clientWidth || 800;
    const h = this.canvas?.clientHeight || this.container?.clientHeight || 600;
    return {
      x: wx * this.zoom + w * 0.5 + this.pan.x,
      y: wy * this.zoom + h * 0.5 + this.pan.y
    };
  }

  _emitViewportChanged() {
    eventBus.emit('viewport:changed', {
      scale: this.zoom,
      x: this.pan.x,
      y: this.pan.y,
      source: 'topology'
    });
  }

  _applyTouchPinchStep(factor, prevCx, prevCy, nextCx, nextCy) {
    const safeFactor = Number.isFinite(factor) && factor > 0 ? factor : 1;
    const before = this.screenToWorld(prevCx, prevCy);
    this.zoom = Math.max(0.25, Math.min(3.0, this.zoom * safeFactor));
    const w = this.canvas?.clientWidth || this.container?.clientWidth || 800;
    const h = this.canvas?.clientHeight || this.container?.clientHeight || 600;
    this.pan.x = nextCx - w * 0.5 - before.x * this.zoom;
    this.pan.y = nextCy - h * 0.5 - before.y * this.zoom;
    this._emitViewportChanged();
    this._positionQuickStyleBar();
    this.requestRender();
  }

  zoomAtScreenPoint(factor, sx, sy) {
    const safeFactor = Number.isFinite(factor) && factor > 0 ? factor : 1;
    const before = this.screenToWorld(sx, sy);
    this.zoom = Math.max(0.25, Math.min(3.0, this.zoom * safeFactor));
    const w = this.canvas?.clientWidth || this.container?.clientWidth || 800;
    const h = this.canvas?.clientHeight || this.container?.clientHeight || 600;
    this.pan.x = sx - w * 0.5 - before.x * this.zoom;
    this.pan.y = sy - h * 0.5 - before.y * this.zoom;
    this._emitViewportChanged();
    this._positionQuickStyleBar();
    this.requestRender();
  }

  zoomIn(factor = 1.2) {
    const w = this.canvas?.clientWidth || this.container?.clientWidth || 800;
    const h = this.canvas?.clientHeight || this.container?.clientHeight || 600;
    this.zoomAtScreenPoint(factor, w * 0.5, h * 0.5);
  }

  zoomOut(factor = 1 / 1.2) {
    const w = this.canvas?.clientWidth || this.container?.clientWidth || 800;
    const h = this.canvas?.clientHeight || this.container?.clientHeight || 600;
    this.zoomAtScreenPoint(factor, w * 0.5, h * 0.5);
  }

  resetView() {
    const devices = this.deviceManager?.getAllDevices?.() || [];
    const annotations = this.getAnnotations();
    this.zoom = 1.0;
    if (devices.length === 0 && annotations.length === 0) {
      this.pan = { x: 0, y: 0 };
    } else {
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      devices.forEach((d) => {
        const p = this.getDeviceCanvasPos(d);
        minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
        minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
      });
      annotations.forEach((a) => {
        const b = getAnnotationFullBounds(a);
        minX = Math.min(minX, b.x); maxX = Math.max(maxX, b.right);
        minY = Math.min(minY, b.y); maxY = Math.max(maxY, b.bottom);
      });
      this.pan.x = -((minX + maxX) * 0.5) * this.zoom;
      this.pan.y = -((minY + maxY) * 0.5) * this.zoom;
    }
    this._emitViewportChanged();
    this._positionQuickStyleBar();
    this.requestRender();
  }

  fitToScreen() {
    const devices = this.deviceManager?.getAllDevices?.() || [];
    const annotations = this.getAnnotations();
    if (devices.length === 0 && annotations.length === 0) {
      this.pan = { x: 0, y: 0 };
      this.zoom = 1.0;
      this._emitViewportChanged();
      this.requestRender();
      return;
    }
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    devices.forEach((d) => {
      const p = this.getDeviceCanvasPos(d);
      minX = Math.min(minX, p.x - 45); maxX = Math.max(maxX, p.x + 45);
      minY = Math.min(minY, p.y - 45); maxY = Math.max(maxY, p.y + 55);
    });
    annotations.forEach((a) => {
      const b = getAnnotationFullBounds(a);
      minX = Math.min(minX, b.x); maxX = Math.max(maxX, b.right);
      minY = Math.min(minY, b.y); maxY = Math.max(maxY, b.bottom);
    });
    const cw = Math.max(320, this.container?.clientWidth || 800);
    const ch = Math.max(240, this.container?.clientHeight || 600);
    const spanW = Math.max(220, (maxX - minX) + 120);
    const spanH = Math.max(200, (maxY - minY) + 120);
    this.zoom = Math.max(0.35, Math.min(1.4, Math.min((cw - 80) / spanW, (ch - 140) / spanH)));
    const cx = (minX + maxX) * 0.5;
    const cy = (minY + maxY) * 0.5;
    this.pan.x = -cx * this.zoom;
    this.pan.y = -cy * this.zoom;
    this._emitViewportChanged();
    this._positionQuickStyleBar();
    this.requestRender();
  }

  getNodeAtWorldPos(wx, wy) {
    const devices = this.deviceManager?.getAllDevices?.() || [];
    for (let i = devices.length - 1; i >= 0; i--) {
      const dev = devices[i];
      if (dev.layerVisible === false) continue;
      const p = this.getDeviceCanvasPos(dev);
      const scale = Math.max(0.75, Math.min(1.5, Number(dev.topologyStyle?.scale) || 1));
      const hitHalf = 35 * scale;
      if (Math.abs(wx - p.x) <= hitHalf && Math.abs(wy - p.y) <= hitHalf) {
        return dev;
      }
    }
    return null;
  }

  _getLocalPointer(ev) {
    const rect = this.canvas?.getBoundingClientRect?.() || { left: 0, top: 0 };
    return {
      x: ev.clientX - rect.left,
      y: ev.clientY - rect.top
    };
  }

  _resizeCanvas() {
    if (!this.canvas || !this.container) return;
    const w = this.container.clientWidth || 800;
    const h = this.container.clientHeight || 600;
    const dpr = Math.min(typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1, 2);
    this.canvas.width = Math.max(1, Math.round(w * dpr));
    this.canvas.height = Math.max(1, Math.round(h * dpr));
    this.requestRender();
  }

  activate() {
    this.isActive = true;
    this._resizeCanvas();
    this.fitToScreen();
    this.syncCanvasCursor(false);
    const selId = this.deviceManager?.selectedDeviceId;
    this._syncNodeQuickBar(selId ? this.deviceManager.getDeviceById(selId) : null);
    this._syncQuickStyleBar();
    this.requestRender();
  }

  deactivate() {
    this.isActive = false;
    this.dragState = null;
    this.activeSmartGuides = [];
    this.marqueeRect = null;
    this.placePreviewRect = null;
    this._touchPinchState = null;
    this._suppressPointerUntil = 0;
    this.pendingCableSource = null;
    this.pendingPduSourceId = null;
    this.closePortPopup();
    this.closePopover();
    this.closeInlineEditor(false);
    this.nodeQuickBarEl?.classList?.add('hidden');
    this.quickStyleBarEl?.classList?.add('hidden');
    if (this.ptDeviceWindow?.isOpenInSidebar?.()) {
      this.ptDeviceWindow.hideSidebar({ silent: true });
    }
    this._setSidebarDevicePanelVisible(false);
    const toolsEl = typeof document !== 'undefined' ? document.getElementById('topo-sidebar-device-tools') : null;
    if (toolsEl) {
      toolsEl.classList.add('hidden');
      toolsEl.style.display = 'none';
      toolsEl.innerHTML = '';
    }
    if (this._animFrameId) {
      cancelAnimationFrame(this._animFrameId);
      this._animFrameId = null;
    }
  }

  requestRender() {
    if (!this.isActive) return;
    this.render();
  }

  render() {
    const ctx = this.ctx;
    const canvas = this.canvas;
    if (!ctx || !canvas) return;
    const w = canvas.clientWidth || 800;
    const h = canvas.clientHeight || 600;
    const dpr = canvas.width / Math.max(1, w);
    this.renderSceneToContext(ctx, {
      width: w,
      height: h,
      dpr,
      pan: this.pan,
      zoom: this.zoom,
      exportMode: false
    });
  }

  /**
   * Shared scene renderer used by both the live interactive canvas and high-res PNG exporter.
   */
  renderSceneToContext(ctx, { width, height, dpr = 1, pan = { x: 0, y: 0 }, zoom = 1, exportMode = false } = {}) {
    const isDark = typeof document !== 'undefined' && document.documentElement?.getAttribute?.('data-theme') === 'dark';
    const themeTokens = themeManager.getCurrentTokens(isDark ? 'dark' : 'light');
    const canvasConfig = this.getCanvasConfig();
    const isBlueprint = canvasConfig.gridStyle === 'blueprint';
    const canvasBgColor = resolveAnnotationCanvasBg(canvasConfig, isDark, themeTokens);

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    // 0. World-space customizable background & grid
    renderTopologyCanvasBackground(ctx, width, height, pan, zoom, canvasConfig, isDark, themeTokens);

    ctx.save();
    ctx.translate(width * 0.5 + pan.x, height * 0.5 + pan.y);
    ctx.scale(zoom, zoom);

    const devices = this.deviceManager?.getAllDevices?.() || [];
    const cables = this.cableManager?.getAllConnections?.() || [];
    const annotations = this.getAnnotations();
    const selAnnoIds = exportMode ? [] : (stateManager.getSelectedTopologyAnnotationIds?.() || []);
    const editingId = exportMode ? null : (this._inlineEditState?.targetType === 'annotation' ? this._inlineEditState.id : null);
    const devPosMap = new Map();
    devices.forEach((d) => devPosMap.set(d.id, this.getDeviceCanvasPos(d)));

    // 1. Background Zone Containers (VLAN / Gedung / DMZ / Cloud)
    renderTopologyAnnotationsLayer(ctx, annotations, {
      layer: 'zones',
      selectedIds: selAnnoIds,
      devPosMap,
      zoom,
      isDark,
      isBlueprint,
      themeTokens,
      canvasBgColor,
      editingId
    });

    // 2. Smart Connectors & Cisco Link Status Lights
    const parallelOffsets = computeParallelCableOffsets(cables);
    cables.forEach((cable) => {
      const src = this.deviceManager?.getDeviceById?.(cable.source);
      const dst = this.deviceManager?.getDeviceById?.(cable.destination);
      if (!src || !dst) return;
      const p1 = devPosMap.get(src.id);
      const p2 = devPosMap.get(dst.id);
      if (!p1 || !p2) return;

      const catDef = getCableDefByCategory(cable.cableCategory);
      const lightInfo = computeLinkLightStates(cable, src, dst, this.simulator);
      const isCellular = catDef.type === 'cellular' || cable.cableCategory === 'cellular-5g' || cable.cableCategory === 'cellular-4g';
      const isWireless = catDef.type === 'wireless' || isCellular;
      const isDown = lightInfo.srcState === 'down';
      const tStyle = cable.topologyStyle || {};
      const linkColor = isDown ? '#dc2626' : (tStyle.color || cable.customColor || catDef.color || '#2563eb');
      const isSelectedCable = !exportMode && cable.id === this.cableManager?.selectedCableId;
      const par = parallelOffsets.get(cable.id)?.offset || 0;
      const geom = computeConnectorGeometry(cable, p1, p2, {
        defaultRouting: canvasConfig.defaultRouting || 'straight',
        parallelOffset: par
      });

      if (isWireless) {
        this._drawCiscoWirelessWaveLink(ctx, p1, p2, {
          color: linkColor,
          isCellular,
          isDown,
          isSelected: isSelectedCable,
          badgeText: tStyle.label || (isCellular
            ? (cable.cableCategory === 'cellular-4g' ? '4G LTE' : '5G NR')
            : 'Wi-Fi')
        });
      } else {
        drawTopologyConnector(ctx, geom, {
          color: linkColor,
          lineWidth: Math.max(1, Math.min(8, Number(tStyle.lineWidth) || 2.5)),
          dash: resolveCableDash(tStyle.dashStyle, catDef.dash),
          isSelected: isSelectedCable,
          startArrow: tStyle.startArrow || 'none',
          endArrow: tStyle.endArrow || 'none',
          customLabel: tStyle.label || '',
          zoom,
          isDark
        });
        if (lightInfo.wiringMismatch && this.showPortLabels) {
          this._drawMiniPill(ctx, geom.midPoint.x, geom.midPoint.y - 16, lightInfo.expectedWiring === 'cross' ? 'Butuh Cross!' : 'Butuh Straight!');
        }
      }

      // Link Lights & Port Labels anchored along actual routed geometry
      this._drawLinkLight(ctx, geom.lightStart.x, geom.lightStart.y, lightInfo.srcColor);
      this._drawLinkLight(ctx, geom.lightEnd.x, geom.lightEnd.y, lightInfo.dstColor);

      if (this.showPortLabels) {
        if (cable.details?.portSource) {
          this._drawMiniPill(ctx, geom.portStartPos.x, geom.portStartPos.y, cable.details.portSource);
        }
        if (cable.details?.portDestination) {
          this._drawMiniPill(ctx, geom.portEndPos.x, geom.portEndPos.y, cable.details.portDestination);
        }
      }
    });

    // 3. Rubber-band preview while drawing cable
    if (!exportMode && this.pendingCableSource && this.pointerWorld) {
      const pSrc = devPosMap.get(this.pendingCableSource.deviceId);
      if (pSrc) {
        ctx.save();
        ctx.beginPath();
        ctx.setLineDash([5, 5]);
        ctx.moveTo(pSrc.x, pSrc.y);
        ctx.lineTo(this.pointerWorld.x, this.pointerWorld.y);
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = '#16a34a';
        ctx.stroke();
        ctx.restore();
      }
    }

    // 4. Device Nodes (honoring per-node topologyStyle & global display fields)
    const globalFields = canvasConfig.nodeDisplayFields || DEFAULT_TOPOLOGY_CANVAS_CONFIG.nodeDisplayFields;
    const defaultNodeText = isBlueprint ? '#e0f2fe' : (themeTokens.textPrimary || (isDark ? '#e3edf0' : '#0b1620'));
    const defaultSubText = isBlueprint ? '#7dd3fc' : (isDark ? (themeTokens.accentSecondary || '#9ab7c1') : (themeTokens.accentPrimary || '#2a5367'));

    devices.forEach((dev) => {
      if (dev.layerVisible === false) return;
      const pos = devPosMap.get(dev.id);
      const isSelected = !exportMode && (this.deviceManager?.isDeviceSelected?.(dev.id) || this.deviceManager?.selectedDeviceId === dev.id);
      const catKey = dev.category === 'end-device' ? 'endDevice' : dev.category;
      const cat = DEVICE_CATEGORIES[catKey] || DEVICE_CATEGORIES.core;
      const ns = dev.topologyStyle || {};
      const scale = Math.max(0.75, Math.min(1.5, Number(ns.scale) || 1));
      const shape = ns.shape || 'card'; // 'card' | 'circle' | 'frameless'
      const accent = ns.borderColor || (dev.status === 'offline' ? '#ef4444' : (cat?.color || themeTokens.accentPrimary || '#2a5367'));
      const cardFill = ns.bgColor || (isDark ? 'rgba(227, 237, 240, 0.92)' : 'rgba(245, 249, 250, 0.96)');
      const half = 29 * scale;

      ctx.save();
      ctx.translate(pos.x, pos.y);

      if (isSelected) {
        ctx.beginPath();
        if (shape === 'circle') {
          ctx.arc(0, 0, half + 7, 0, Math.PI * 2);
        } else {
          ctx.roundRect(-(half + 7), -(half + 6), (half + 7) * 2, (half + 6) * 2, 15 * scale);
        }
        ctx.fillStyle = 'rgba(42, 83, 103, 0.18)';
        ctx.strokeStyle = themeTokens.accentPrimary || '#2563eb';
        ctx.lineWidth = 2.4;
        ctx.fill();
        ctx.stroke();
      }

      if (shape !== 'frameless') {
        ctx.save();
        ctx.shadowColor = isDark || isBlueprint ? 'rgba(0, 0, 0, 0.45)' : 'rgba(15, 23, 42, 0.12)';
        ctx.shadowBlur = 10;
        ctx.shadowOffsetY = 3;
        ctx.beginPath();
        if (shape === 'circle') {
          ctx.arc(0, 0, half, 0, Math.PI * 2);
        } else {
          ctx.roundRect(-half, -half, half * 2, half * 2, 13 * scale);
        }
        ctx.fillStyle = cardFill;
        ctx.fill();
        ctx.restore();

        ctx.beginPath();
        if (shape === 'circle') {
          ctx.arc(0, 0, half, 0, Math.PI * 2);
        } else {
          ctx.roundRect(-half, -half, half * 2, half * 2, 13 * scale);
        }
        ctx.strokeStyle = accent;
        ctx.lineWidth = isSelected ? 2.4 : 1.9;
        ctx.stroke();
      }

      // Isometric Icon / Vector Icon raster cache
      const iconKey = dev.customIcon || getDefaultIconForType(dev.type);
      getDeviceIconImage(iconKey, accent, (img) => {
        if (img && this.isActive && this.ctx) {
          if (!img._topoRepainted) {
            img._topoRepainted = true;
            requestAnimationFrame(() => this.render());
          }
        }
      });

      this._drawCachedNodeIcon(ctx, iconKey, accent, 50 * scale);

      // Power indicator dot
      const dotPos = half - 6;
      ctx.beginPath();
      ctx.arc(dotPos, -dotPos, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = dev.status === 'offline' ? '#ef4444' : '#22c55e';
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();

      // Build multi-line detail fields from global + per-node overrides
      const fields = { ...globalFields, ...(ns.showFields || {}) };
      const subLines = [];
      if (this.showPortLabels) {
        if (fields.ip && dev.network?.ip) {
          const subnetPart = fields.subnet && dev.network?.subnet ? ` / ${dev.network.subnet}` : '';
          const vlanPart = fields.vlan && Number(dev.network?.vlan) > 1 ? ` [V${dev.network.vlan}]` : '';
          subLines.push(`${dev.network.ip}${subnetPart}${vlanPart}`);
        } else if (fields.vlan && Number(dev.network?.vlan) > 1) {
          subLines.push(`VLAN ${dev.network.vlan}`);
        }
        if (fields.gateway && dev.network?.gateway) subLines.push(`GW: ${dev.network.gateway}`);
        if (fields.mac && dev.network?.mac) subLines.push(dev.network.mac);
        if (fields.model && dev.model) subLines.push(dev.model);
      }

      const labelPos = ns.labelPosition || 'bottom'; // 'bottom' | 'top' | 'right'
      const textAlign = labelPos === 'right' ? 'left' : 'center';
      const lx = labelPos === 'right' ? half + 10 : 0;
      const baseLy = labelPos === 'top'
        ? -(half + 12 + subLines.length * 12.5 + (ns.customTag ? 16 : 0))
        : (labelPos === 'right' ? -((subLines.length * 12.5) * 0.5) : half + 14);

      ctx.font = '700 11px Poppins, sans-serif';
      ctx.textAlign = textAlign;
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = defaultNodeText;
      ctx.fillText(dev.name || 'Device', lx, baseLy);

      subLines.forEach((line, idx) => {
        ctx.font = '600 9.5px ui-monospace, monospace';
        ctx.fillStyle = defaultSubText;
        ctx.fillText(line, lx, baseLy + 13 * (idx + 1));
      });

      // Optional Custom Tag Pill
      if (ns.customTag) {
        const tagY = baseLy + 13 * subLines.length + 11;
        this._drawMiniPill(ctx, labelPos === 'right' ? lx + 30 : 0, tagY, String(ns.customTag));
      }

      ctx.restore();
    });

    // 5. Foreground Annotations (Labels, Sticky Notes, Callouts, Shapes)
    renderTopologyAnnotationsLayer(ctx, annotations, {
      layer: 'foreground',
      selectedIds: selAnnoIds,
      devPosMap,
      zoom,
      isDark,
      isBlueprint,
      themeTokens,
      canvasBgColor,
      editingId
    });

    // 6. Placement Preview Box, Marquee Box & Smart Alignment Guides
    if (!exportMode) {
      if (this.placePreviewRect && this.placePreviewRect.width > 4) {
        ctx.save();
        ctx.strokeStyle = themeTokens.accentPrimary || '#2563eb';
        ctx.fillStyle = 'rgba(37, 99, 235, 0.12)';
        ctx.lineWidth = Math.max(1.2, 1.5 / zoom);
        ctx.setLineDash([6 / zoom, 4 / zoom]);
        ctx.fillRect(this.placePreviewRect.x, this.placePreviewRect.y, this.placePreviewRect.width, this.placePreviewRect.height);
        ctx.strokeRect(this.placePreviewRect.x, this.placePreviewRect.y, this.placePreviewRect.width, this.placePreviewRect.height);
        ctx.restore();
      }
      if (this.marqueeRect && (this.marqueeRect.width > 2 || this.marqueeRect.height > 2)) {
        ctx.save();
        ctx.strokeStyle = '#2563eb';
        ctx.fillStyle = 'rgba(37, 99, 235, 0.14)';
        ctx.lineWidth = Math.max(1, 1.4 / zoom);
        ctx.setLineDash([5 / zoom, 3 / zoom]);
        ctx.fillRect(this.marqueeRect.x, this.marqueeRect.y, this.marqueeRect.width, this.marqueeRect.height);
        ctx.strokeRect(this.marqueeRect.x, this.marqueeRect.y, this.marqueeRect.width, this.marqueeRect.height);
        ctx.restore();
      }
      if (this.activeSmartGuides.length > 0) {
        drawSmartGuides(ctx, this.activeSmartGuides, zoom);
      }
      if (this.activePacketAnim) {
        this._drawActivePduEnvelope(ctx, devPosMap);
      }
    }

    ctx.restore(); // exit world transform

    // 7. Screen-space Title Block & Automatic Legend
    renderTopologyTitleBlock(ctx, canvasConfig, width, height, isDark, themeTokens);
    renderTopologyLegend(ctx, cables, canvasConfig, width, height, isDark, themeTokens);

    ctx.restore();
  }

  _drawCachedNodeIcon(ctx, iconKey, color, size = 50) {
    let drawn = false;
    const half = size * 0.5;
    getDeviceIconImage(iconKey, color, (img) => {
      if (img && img.complete && img.naturalWidth > 0) {
        const prevSmooth = ctx.imageSmoothingEnabled;
        const prevQual = ctx.imageSmoothingQuality;
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, -half, -half, size, size);
        ctx.imageSmoothingEnabled = prevSmooth;
        if (prevQual) ctx.imageSmoothingQuality = prevQual;
        drawn = true;
      }
    });
    if (!drawn) {
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(8, size * 0.18), 0, Math.PI * 2);
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  _drawCiscoWirelessWaveLink(ctx, p1, p2, { color = '#06b6d4', isCellular = false, isDown = false, isSelected = false, badgeText = 'Wi-Fi' } = {}) {
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) return;
    const ux = dx / dist;
    const uy = dy / dist;
    const nx = -uy;
    const ny = ux;
    const angle = Math.atan2(dy, dx);

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = color;
    ctx.lineWidth = isSelected ? 3.4 : 2.2;

    const padStart = Math.min(34, dist * 0.18);
    const padEnd = Math.min(34, dist * 0.18);
    const span = Math.max(0, dist - padStart - padEnd);
    if (span > 8) {
      const amp = isCellular ? 6.2 : 5.2;
      const wavelength = isCellular ? 15 : 17;
      const steps = Math.max(16, Math.round(span / 2.5));
      if (isDown) {
        ctx.setLineDash([6, 6]);
      } else {
        ctx.setLineDash([wavelength * 1.55, wavelength * 0.55]);
      }
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const along = padStart + t * span;
        const env = Math.sin(Math.min(1, t * 6) * (Math.PI / 2)) * Math.sin(Math.min(1, (1 - t) * 6) * (Math.PI / 2));
        const wave = Math.sin((along / wavelength) * Math.PI * 2) * amp * env;
        const wx = p1.x + ux * along + nx * wave;
        const wy = p1.y + uy * along + ny * wave;
        if (i === 0) ctx.moveTo(wx, wy);
        else ctx.lineTo(wx, wy);
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (!isDown && dist > 68) {
      ctx.globalAlpha = 0.72;
      ctx.lineWidth = 1.6;
      for (const r of [14, 21]) {
        ctx.beginPath();
        ctx.arc(p1.x + ux * 26, p1.y + uy * 26, r, angle - 0.52, angle + 0.52);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(p2.x - ux * 26, p2.y - uy * 26, r, angle + Math.PI - 0.52, angle + Math.PI + 0.52);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    const mx = (p1.x + p2.x) * 0.5;
    const my = (p1.y + p2.y) * 0.5 - 12;
    const label = isDown ? `${badgeText} OFF` : badgeText;
    ctx.font = '700 9px ui-monospace, monospace';
    const textW = ctx.measureText(label).width;
    const barAreaW = isDown ? 0 : 14;
    const pillW = textW + barAreaW + 14;
    const pillH = 16;

    ctx.fillStyle = isDown ? 'rgba(127, 29, 29, 0.92)' : 'rgba(15, 23, 42, 0.9)';
    ctx.beginPath();
    ctx.roundRect(mx - pillW / 2, my - pillH / 2, pillW, pillH, 6);
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = color;
    ctx.stroke();

    if (!isDown) {
      const bx0 = mx - pillW / 2 + 6;
      const by0 = my + 4.5;
      ctx.fillStyle = color;
      [3.5, 6, 8.5].forEach((bh, idx) => {
        ctx.fillRect(bx0 + idx * 3.6, by0 - bh, 2.3, bh);
      });
    }

    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, mx - pillW / 2 + 6 + barAreaW, my + 0.5);
    ctx.restore();
  }

  _drawLinkLight(ctx, x, y, color) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.restore();
  }

  _drawMiniPill(ctx, x, y, text) {
    ctx.save();
    ctx.font = '600 9px ui-monospace, monospace';
    const w = Math.max(24, ctx.measureText(text).width + 8);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.beginPath();
    ctx.roundRect(x - w * 0.5, y - 7, w, 14, 4);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  _drawActivePduEnvelope(ctx, devPosMap) {
    const anim = this.activePacketAnim;
    const hops = anim.hops;
    if (hops.length === 0) return;

    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const t = Math.max(0, Math.min(1, (now - anim.startedAt) / anim.durationMs));
    let px = 0;
    let py = 0;

    if (hops.length === 1) {
      const p = devPosMap.get(hops[0]) || { x: 0, y: 0 };
      px = p.x;
      py = p.y - 26;
    } else {
      const segFloat = t * (hops.length - 1);
      const segIdx = Math.min(hops.length - 2, Math.floor(segFloat));
      const localT = segFloat - segIdx;
      const pA = devPosMap.get(hops[segIdx]) || { x: 0, y: 0 };
      const pB = devPosMap.get(hops[segIdx + 1]) || { x: 0, y: 0 };
      px = pA.x + (pB.x - pA.x) * localT;
      py = pA.y + (pB.y - pA.y) * localT;
    }

    ctx.save();
    ctx.translate(px, py);
    ctx.beginPath();
    ctx.roundRect(-13, -9, 26, 18, 4);
    ctx.fillStyle = anim.success ? '#22c55e' : '#ef4444';
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-12, -8);
    ctx.lineTo(0, 2);
    ctx.lineTo(12, -8);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }
}
