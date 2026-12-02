/**
 * NetMap — Dual-Workspace Controller
 * Memisahkan Edit Bangunan 3D ('build') dan Simulasi Jaringan ('network')
 * sehingga toolbar, sidebar, raycast lock, dan HUD edukasi tidak saling tumpang tindih.
 */

import { eventBus } from './event-bus.js';
import { stateManager } from './state-manager.js';
import { generateId } from '../utils/helpers.js';

export class WorkspaceController {
  /**
   * @param {Object} options
   * @param {import('../map/map-3d-engine.js').Map3DEngine} [options.map3DEngine]
   * @param {import('../ui/build-studio-palette.js').BuildStudioPalette} [options.buildStudioPalette]
   * @param {import('../ui/packet-tracer-panel.js').PacketTracerPanel} [options.packetTracerPanel]
   * @param {import('../devices/device-manager.js').DeviceManager} [options.deviceManager]
   */
  constructor({
    map3DEngine = null,
    buildStudioPalette = null,
    packetTracerPanel = null,
    ptDeviceWindow = null,
    packetTracerCanvas = null,
    deviceManager = null,
    cableManager = null
  } = {}) {
    this.map3DEngine = map3DEngine;
    this.buildStudioPalette = buildStudioPalette;
    this.packetTracerPanel = packetTracerPanel;
    this.ptDeviceWindow = ptDeviceWindow;
    this.packetTracerCanvas = packetTracerCanvas;
    this.deviceManager = deviceManager;
    this.cableManager = cableManager;
    this._applying = false;
    this._popoverEntries = [];
    this._activePopoverEntry = null;
  }

  init() {
    if (typeof document !== 'undefined' && document.body) {
      this._bindControls();
    }

    eventBus.on('workspace:changed', ({ workspaceMode }) => {
      if (!this._applying) {
        this._applyWorkspaceEffects(workspaceMode, { open3D: false, silent: true });
      }
    });

    eventBus.on('viewmode:changed', () => {
      this._syncWorkspaceDOM();
      this.close3dPopovers();
    });

    eventBus.on('session:mode-changed', () => {
      this.syncSessionGuardBanner();
    });

    eventBus.on('jobsheet:active-changed', () => {
      this.syncSessionGuardBanner();
    });

    eventBus.on('auth:changed', () => {
      this.syncSessionGuardBanner();
    });

    eventBus.on('map3d:avatar-toggled', ({ active } = {}) => {
      this.syncAvatarGroupUI(Boolean(active));
    });

    eventBus.on('ui:close-mobile-dropdowns', () => {
      this.close3dPopovers();
    });

    if (typeof document !== 'undefined') {
      document.querySelectorAll('.hud-3d-popover-panel [data-mobile-dd-close]')?.forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.close3dPopovers();
        });
      });
    }

    const initialMode = stateManager.getWorkspaceMode();
    this._applyWorkspaceEffects(initialMode, { open3D: false, silent: true });
    this.syncSessionGuardBanner();
  }

  /**
   * Position an opened 3D HUD popover cleanly inside viewport bounds, escaping
   * horizontal scroll clipping on mobile `#hud-3d-controls`.
   * @param {{ wrap: HTMLElement, trigger: HTMLElement, panel: HTMLElement }} entry
   */
  position3dPopover(entry) {
    if (!entry?.trigger || !entry?.panel || typeof window === 'undefined') return;
    const vw = window.innerWidth || 1024;
    const vh = window.innerHeight || 768;
    const isMobileModal = vw <= 1024 || Boolean(document.body?.classList?.contains('is-mobile-touch'));

    if (isMobileModal) {
      const modalW = Math.min(380, Math.max(240, vw - 24));
      const maxHeight = Math.max(180, Math.floor(vh - 28));
      entry.panel.classList.add('is-mobile-modal');
      entry.panel.style.position = 'fixed';
      entry.panel.style.top = '50%';
      entry.panel.style.left = '50%';
      entry.panel.style.right = 'auto';
      entry.panel.style.bottom = 'auto';
      entry.panel.style.transform = 'translate(-50%, -50%)';
      entry.panel.style.width = `${modalW}px`;
      entry.panel.style.maxHeight = `${maxHeight}px`;
      entry.panel.style.zIndex = '1100';
      document.getElementById('mobile-dropdown-backdrop')?.classList?.add('active');
      return;
    }

    entry.panel.classList.remove('is-mobile-modal');
    entry.panel.style.width = '';
    const rect = entry.trigger.getBoundingClientRect?.();
    if (!rect) return;
    if (rect.right < 4 || rect.left > vw - 4) {
      this.close3dPopovers();
      return;
    }
    const measuredW = entry.panel.offsetWidth || entry.panel.getBoundingClientRect?.().width || 260;
    const panelW = Math.min(Math.max(measuredW, 220), Math.max(220, vw - 16));
    let top = Math.round(rect.bottom + 6);
    if (top > vh - 140) top = Math.max(8, vh - 150);
    top = Math.max(8, top);
    const maxHeight = Math.max(130, Math.floor(vh - top - 12));
    const idealLeft = rect.left + (rect.width / 2) - (panelW / 2);
    const left = Math.round(Math.max(8, Math.min(idealLeft, vw - panelW - 8)));

    entry.panel.style.position = 'fixed';
    entry.panel.style.top = `${top}px`;
    entry.panel.style.left = `${left}px`;
    entry.panel.style.right = 'auto';
    entry.panel.style.bottom = 'auto';
    entry.panel.style.transform = 'none';
    entry.panel.style.maxHeight = `${maxHeight}px`;
    entry.panel.style.zIndex = '260';
  }

  /**
   * Open a compact 3D HUD popover and portal its panel to document.body so it is
   * never clipped by `#hud-3d-controls` horizontal overflow on touch devices.
   * @param {{ wrap: HTMLElement, trigger: HTMLElement, panel: HTMLElement }} entry
   */
  open3dPopover(entry) {
    if (!entry?.wrap || !entry?.trigger || !entry?.panel || typeof document === 'undefined') return;
    this.close3dPopovers();
    entry.wrap.classList.add('open');
    entry.trigger.setAttribute?.('aria-expanded', 'true');
    if (document.body && entry.panel.parentElement !== document.body) {
      document.body.appendChild(entry.panel);
    }
    entry.panel.classList.add('open', 'is-floating');
    entry.panel.setAttribute?.('data-popover-for', entry.wrap.id || '');
    this._activePopoverEntry = entry;
    this.position3dPopover(entry);
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        if (this._activePopoverEntry === entry) this.position3dPopover(entry);
      });
    }
  }

  /**
   * Close compact 3D HUD popovers ('Kamera' & 'Tampilan 3D').
   */
  close3dPopovers() {
    if (typeof document === 'undefined') return;
    this._popoverEntries.forEach((entry) => {
      entry.wrap?.classList?.remove('open');
      entry.trigger?.setAttribute?.('aria-expanded', 'false');
      if (entry.panel) {
        entry.panel.classList?.remove('open', 'is-floating', 'is-mobile-modal');
        entry.panel.style.position = '';
        entry.panel.style.top = '';
        entry.panel.style.left = '';
        entry.panel.style.right = '';
        entry.panel.style.bottom = '';
        entry.panel.style.transform = '';
        entry.panel.style.width = '';
        entry.panel.style.maxHeight = '';
        entry.panel.style.zIndex = '';
        if (entry.wrap && entry.panel.parentElement !== entry.wrap) {
          entry.wrap.appendChild(entry.panel);
        }
      }
    });
    this._activePopoverEntry = null;
    document.querySelectorAll('.hud-3d-popover-wrap.open')?.forEach((w) => {
      w.classList.remove('open');
      w.querySelector('.hud-3d-pop-trigger')?.setAttribute?.('aria-expanded', 'false');
    });
    if (!document.body?.classList?.contains('mobile-dropdown-open')) {
      document.getElementById('mobile-dropdown-backdrop')?.classList?.remove('active');
    }
  }

  /**
   * Show contextual TPP/FPP toggle pill cleanly when Mode Teknisi is active.
   */
  syncAvatarGroupUI(avatarActive = false) {
    if (typeof document === 'undefined') return;
    const fppBtn = document.getElementById('btn-3d-fpp');
    if (fppBtn) {
      fppBtn.classList.toggle('is-contextual-active', Boolean(avatarActive));
    }
  }

  /**
   * Sync Master Read-Only / Student Practice Sandbox Guard Banner under top navbar.
   */
  syncSessionGuardBanner() {
    if (typeof document === 'undefined') return;
    const banner = document.getElementById('session-guard-banner');
    if (!banner) return;

    const sessionMode = stateManager.getSessionMode?.() || 'master-readonly';
    const isSandbox = sessionMode === 'student-sandbox';
    const activeJsId = stateManager.getActiveJobsheetId?.() || null;

    banner.classList.remove('is-readonly', 'is-sandbox', 'is-admin');

    const titleEl = document.getElementById('session-banner-text');
    const btnFork = document.getElementById('btn-banner-fork-sandbox');
    const btnJobsheet = document.getElementById('btn-banner-open-jobsheet');
    const btnReset = document.getElementById('btn-banner-reset-sandbox');
    const btnMaster = document.getElementById('btn-banner-return-master');

    if (isSandbox) {
      banner.classList.remove('hidden');
      banner.classList.add('is-sandbox');
      banner.style.display = 'flex';
      if (titleEl) {
        titleEl.textContent = activeJsId
          ? 'Mode Sandbox Praktikum Jobsheet Aktif — Master Sekolah Terlindungi'
          : 'Mode Sandbox Praktik (Aman — Perubahan Lokal)';
      }
      if (btnFork) btnFork.style.display = 'none';
      if (btnJobsheet) btnJobsheet.style.display = 'inline-flex';
      if (btnReset) btnReset.style.display = 'inline-flex';
      if (btnMaster) btnMaster.style.display = 'inline-flex';
    } else {
      banner.classList.add('hidden');
      banner.style.display = 'none';
      if (titleEl) titleEl.textContent = '';
    }
  }

  /**
   * Switch between 'build' (Studio Bangunan 3D) and 'network' (Lab Engineering Jaringan).
   * @param {'build'|'network'} mode
   * @param {{ open3D?: boolean, silent?: boolean }} [options]
   * @returns {'build'|'network'}
   */
  switchWorkspace(mode, { open3D = true, silent = false } = {}) {
    const normalized = mode === 'build' ? 'build' : 'network';
    this._applying = true;
    try {
      stateManager.setWorkspaceMode(normalized);
      this._applyWorkspaceEffects(normalized, { open3D, silent });
    } finally {
      this._applying = false;
    }

    return normalized;
  }

  _applyWorkspaceEffects(mode, { open3D = true, silent = false } = {}) {
    const isBuild = mode === 'build';

    if (typeof document !== 'undefined' && document.body) {
      document.body.setAttribute?.('data-workspace', mode);
      if (document.body.dataset) {
        document.body.dataset.workspace = mode;
      }
    }

    if (isBuild) {
      if (stateManager.getViewMode() === 'topology') {
        stateManager.setViewMode(open3D ? '3d' : '2d');
      } else if (open3D && stateManager.getViewMode() !== '3d') {
        stateManager.setViewMode('3d');
      }
      const curMode = stateManager.getMode();
      if (curMode === 'add-device' || curMode === 'draw-cable') {
        stateManager.setMode('select');
      }
      this.packetTracerPanel?.hide?.();
      this.ptDeviceWindow?.hide?.();
      this.packetTracerCanvas?.deactivate?.();
      this.map3DEngine?.exitSimulatorFocus?.({ restoreCamera: false });
      this.map3DEngine?.cancelAvatarCablePull?.({ silent: true });
      this.map3DEngine?.dropCarriedDevicesOnly?.();
      this.deviceManager?.deselectDevice?.();
      this.cableManager?.deselectConnection?.();
      if (typeof document !== 'undefined') {
        document.getElementById('tab-btn-properties')?.click?.();
      }
      this.map3DEngine?.setRoomsLocked?.(false, { silent: true });
      this.map3DEngine?.setBuildPlacementConfig?.({ buildModeEnabled: true }, { silent: true });
      this.map3DEngine?.setWorkspaceGhostDevices?.(true);
      if (!silent) {
        this.map3DEngine?.showStatusHint?.(
          'Edit Bangunan aktif — Fokus susun gedung, fasilitas, objek 3D & jalan. Kontrol perangkat & jaringan dikunci.'
        );
      }
    } else {
      this.map3DEngine?.setRoomsLocked?.(true, { silent: true });
      this.map3DEngine?.setBuildPlacementConfig?.({ buildModeEnabled: false }, { silent: true });
      this.map3DEngine?.setWorkspaceGhostDevices?.(false);
      if (!silent) {
        this.map3DEngine?.showStatusHint?.(
          'Simulasi Jaringan aktif — Bangunan terkunci otomatis; fokus pasang perangkat, kabel, CLI & Ping.'
        );
      }
    }

    this._syncWorkspaceDOM();
    this.map3DEngine?.syncBuildPlacementHudUI?.();
  }

  _syncWorkspaceDOM() {
    if (typeof document === 'undefined') return;
    const mode = stateManager.getWorkspaceMode();
    const isBuild = mode === 'build';
    const is3d = stateManager.getViewMode() === '3d';

    document.getElementById('btn-workspace-build')?.classList?.toggle('active', isBuild);
    document.getElementById('btn-workspace-network')?.classList?.toggle('active', !isBuild);
    document.getElementById('btn-mob-ws-build')?.classList?.toggle('active', isBuild);
    document.getElementById('btn-mob-ws-network')?.classList?.toggle('active', !isBuild);

    const sidebarTitle = document.getElementById('left-sidebar-title-text');
    const sidebarBadge = document.getElementById('left-sidebar-mode-badge');
    if (sidebarTitle) {
      sidebarTitle.textContent = isBuild ? 'Katalog Bangunan 3D' : 'Library Perangkat';
    }
    if (sidebarBadge) {
      sidebarBadge.textContent = isBuild ? 'Klik Pasang' : 'Drag & Drop';
    }

    const devPalette = document.getElementById('device-palette-container');
    const buildPalette = document.getElementById('build-studio-palette-container');
    if (devPalette) devPalette.style.display = isBuild ? 'none' : '';
    if (buildPalette) buildPalette.style.display = isBuild ? 'block' : 'none';
    const leftScroll = document.querySelector?.('.sidebar-left .sidebar-content');
    if (leftScroll) leftScroll.scrollTop = 0;

    const buildBar = document.getElementById('hud-3d-build-studio');
    if (buildBar) {
      const showBar = isBuild && is3d;
      buildBar.classList?.toggle('hidden', !showBar);
      buildBar.style.display = showBar ? 'flex' : 'none';
    }
  }

  duplicateSelectedBuildingOrObject() {
    const selRoomId = stateManager.getSelectedRoom3dId?.();
    if (selRoomId) {
      const room = stateManager.getRoom3dById?.(selRoomId);
      if (room) {
        const clone = {
          ...room,
          id: generateId('room3d'),
          name: `${room.name} (Copy)`,
          x: Math.min(0.95, (Number(room.x) || 0.5) + 0.04),
          y: Math.min(0.95, (Number(room.y) || 0.5) + 0.04),
          locked: false
        };
        stateManager.setRooms3d([...stateManager.getRooms3d(), clone]);
        stateManager.selectRoom3d?.(clone.id);
        this.map3DEngine?.showStatusHint?.(`Duplikat "${clone.name}" dibuat.`);
        return clone;
      }
    }

    const selObjId = stateManager.getSelectedObject3dId?.();
    if (selObjId) {
      const obj = stateManager.getObject3dById?.(selObjId);
      if (obj) {
        const clone = stateManager.addObject3d({
          ...obj,
          id: generateId('obj3d'),
          name: `${obj.name} (Copy)`,
          x: Math.min(0.95, (Number(obj.x) || 0.5) + 0.03),
          y: Math.min(0.95, (Number(obj.y) || 0.5) + 0.03),
          locked: false
        });
        this.map3DEngine?.showStatusHint?.(`Duplikat "${clone.name}" dibuat.`);
        return clone;
      }
    }

    this.map3DEngine?.showStatusHint?.('Pilih gedung atau objek 3D terlebih dahulu untuk diduplikasi.');
    return null;
  }

  _bindControls() {
    document.querySelectorAll('[data-workspace-switch]')?.forEach((btn) => {
      btn.addEventListener('click', () => {
        const ws = btn.getAttribute('data-workspace-switch');
        if (ws) this.switchWorkspace(ws, { open3D: ws === 'build' });
      });
    });

    document.getElementById('btn-open-packet-tracer')?.addEventListener('click', () => {
      if (stateManager.getWorkspaceMode() !== 'network') {
        this.switchWorkspace('network', { open3D: false, silent: true });
      }
      this.packetTracerPanel?.show('sim');
    });

    document.getElementById('btn-3d-packet-tracer')?.addEventListener('click', () => {
      if (stateManager.getWorkspaceMode() !== 'network') {
        this.switchWorkspace('network', { open3D: false, silent: true });
      }
      this.packetTracerPanel?.show('sim');
    });

    document.getElementById('btn-studio-grid-snap')?.addEventListener('click', () => {
      const cur = this.map3DEngine?.getBuildPlacementConfig?.();
      this.map3DEngine?.setBuildPlacementConfig?.({ gridSnapEnabled: !cur?.gridSnapEnabled });
    });
    document.getElementById('select-studio-grid-size')?.addEventListener('change', (ev) => {
      this.map3DEngine?.setBuildPlacementConfig?.({
        gridSnapMeters: Number(ev.target.value) || 0.5,
        gridSnapEnabled: true
      });
    });
    document.getElementById('select-studio-angle-snap')?.addEventListener('change', (ev) => {
      this.map3DEngine?.setBuildPlacementConfig?.({ angleSnapDeg: Number(ev.target.value) || 0 });
    });
    document.getElementById('btn-studio-rot-ccw')?.addEventListener('click', () => {
      const step = this.map3DEngine?.getBuildPlacementConfig?.()?.angleSnapDeg || 15;
      this.map3DEngine?.rotateSelectedIn3D?.({ dY: -step });
    });
    document.getElementById('btn-studio-rot-cw')?.addEventListener('click', () => {
      const step = this.map3DEngine?.getBuildPlacementConfig?.()?.angleSnapDeg || 15;
      this.map3DEngine?.rotateSelectedIn3D?.({ dY: step });
    });
    document.getElementById('btn-studio-collision')?.addEventListener('click', () => {
      const cur = this.map3DEngine?.getBuildPlacementConfig?.();
      this.map3DEngine?.setBuildPlacementConfig?.({ allowClipping: !cur?.allowClipping });
    });
    document.getElementById('btn-studio-surface-snap')?.addEventListener('click', () => {
      const cur = this.map3DEngine?.getBuildPlacementConfig?.();
      this.map3DEngine?.setBuildPlacementConfig?.({ surfaceSnapEnabled: !cur?.surfaceSnapEnabled });
    });
    document.getElementById('btn-studio-gizmo')?.addEventListener('click', () => {
      const cur = this.map3DEngine?.getBuildPlacementConfig?.();
      this.map3DEngine?.setBuildPlacementConfig?.({ gizmoEnabled: !cur?.gizmoEnabled });
    });
    document.getElementById('select-studio-gizmo-mode')?.addEventListener('change', (ev) => {
      this.map3DEngine?.setBuildPlacementConfig?.({ gizmoMode: ev.target.value, gizmoEnabled: true });
    });
    document.getElementById('btn-studio-road')?.addEventListener('click', () => {
      this.buildStudioPalette?.activateRoadStyle?.('stepping-slab');
    });
    document.getElementById('btn-studio-duplicate')?.addEventListener('click', () => {
      this.duplicateSelectedBuildingOrObject();
    });
    document.getElementById('btn-studio-to-network')?.addEventListener('click', () => {
      this.switchWorkspace('network', { open3D: false });
    });

    // Compact 3D HUD Popovers ('Kamera' & 'Tampilan 3D')
    this._popoverEntries = [];
    const popWraps = document.querySelectorAll('.hud-3d-popover-wrap');
    popWraps.forEach((wrap) => {
      const trigger = wrap.querySelector('.hud-3d-pop-trigger');
      const panel = wrap.querySelector('.hud-3d-popover-panel');
      if (!trigger || !panel) return;
      const entry = { wrap, trigger, panel };
      this._popoverEntries.push(entry);

      trigger.addEventListener('pointerdown', (e) => e.stopPropagation());
      trigger.addEventListener('click', (e) => {
        e.stopPropagation();
        const willOpen = !wrap.classList.contains('open');
        if (willOpen) {
          this.open3dPopover(entry);
        } else {
          this.close3dPopovers();
        }
      });

      panel.addEventListener('pointerdown', (e) => e.stopPropagation());
      panel.addEventListener('click', (e) => {
        e.stopPropagation();
        if (e.target?.closest?.('button') && !e.target.closest('.hud-3d-pop-keep-open')) {
          this.close3dPopovers();
        }
      });
    });

    const dismissIfOutside = (e) => {
      if (!this._activePopoverEntry) return;
      if (!e.target?.closest?.('.hud-3d-popover-wrap') && !e.target?.closest?.('.hud-3d-popover-panel')) {
        this.close3dPopovers();
      }
    };
    document.addEventListener('pointerdown', dismissIfOutside);
    document.addEventListener('click', dismissIfOutside);

    const repositionActive = () => {
      if (this._activePopoverEntry) {
        this.position3dPopover(this._activePopoverEntry);
      }
    };
    if (typeof window !== 'undefined') {
      window.addEventListener?.('resize', repositionActive);
      window.addEventListener?.('orientationchange', repositionActive);
    }
    document.getElementById('hud-3d-controls')?.addEventListener?.('scroll', repositionActive, { passive: true });
  }
}
