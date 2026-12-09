/**
 * NetMap — Pluggable Cisco Packet Tracer Device Window
 * Menyediakan tab Physical | Config | CLI | Desktop per perangkat.
 * Bagian Terminal (`renderTerminalMount`) dipisahkan total dan hanya memanggil `TerminalSessionEngine`
 * agar desain UI Terminal kustom di masa depan bisa langsung menggantikan bagian ini tanpa ubah logika simulasi.
 */

import { eventBus } from '../core/event-bus.js';
import { stateManager } from '../core/state-manager.js';
import { escapeHtml, uiIcon } from '../utils/helpers.js';
import {
  prefixToSubnetMask,
  parseVlanList,
  isRouterDevice,
  isSwitchDevice,
  isApDevice,
  isIspDevice
} from '../simulation/network-simulator.js';

export class PtDeviceWindow {
  /**
   * @param {Object} options
   * @param {import('../devices/device-manager.js').DeviceManager} options.deviceManager
   * @param {import('../connections/cable-manager.js').CableManager} options.cableManager
   * @param {import('../simulation/network-simulator.js').NetworkSimulator} options.simulator
   * @param {import('../simulation/terminal-session-engine.js').TerminalSessionEngine} options.terminalEngine
   * @param {() => import('./device-3d-modal.js').Device3DModelModal} [options.getDevice3DModelModal]
   * @param {() => import('../learning/jobsheet-engine.js').JobsheetEngine} [options.getJobsheetEngine]
   */
  constructor({
    deviceManager,
    cableManager,
    simulator,
    terminalEngine,
    getDevice3DModelModal = null,
    getJobsheetEngine = null
  } = {}) {
    this.deviceManager = deviceManager;
    this.cableManager = cableManager;
    this.simulator = simulator;
    this.terminalEngine = terminalEngine;
    this.getDevice3DModelModal = getDevice3DModelModal;
    this.getJobsheetEngine = getJobsheetEngine;

    this.activeDeviceId = null;
    this.activeTab = 'config'; // 'physical' | 'config' | 'services' | 'cli' | 'desktop'
    this.activeServiceTab = 'http'; // 'http' | 'dns' | 'dhcp'
    this.desktopApp = 'ipconfig'; // 'ipconfig' | 'browser' | 'wireless' | 'cmd' | 'ping'
    this._phoneStateByDevice = new Map(); // deviceId -> { screen, url, lastWebRes, lastPingRes, dhcpStatus, toast }
    this.isOpen = false;
    this.mountMode = 'modal'; // 'modal' | 'sidebar'
    this.sidebarMountEl = null;
    this._sidebarCallbacks = null;
    this.backdropEl = null;

    if (typeof document !== 'undefined' && document.body) {
      this._createDOM();
      this._bindGlobalEvents();
    }
  }

  _getHostRoot() {
    if (this.mountMode === 'sidebar' && this.sidebarMountEl) {
      return this.sidebarMountEl;
    }
    return this.backdropEl;
  }

  isOpenInSidebar() {
    return Boolean(this.isOpen && this.mountMode === 'sidebar');
  }

  getActiveViewState() {
    const dev = this.activeDeviceId ? this.deviceManager?.getDeviceById?.(this.activeDeviceId) : null;
    const isPhone = dev ? this._isSmartphone(dev) : false;
    const phoneScreen = isPhone && this.activeDeviceId
      ? (this._phoneStateByDevice.get(this.activeDeviceId)?.screen || 'home')
      : null;
    return {
      isOpen: Boolean(this.isOpen),
      mountMode: this.isOpen ? this.mountMode : 'none',
      deviceId: this.isOpen ? this.activeDeviceId : null,
      activeTab: this.isOpen ? this.activeTab : null,
      phoneScreen: this.isOpen ? phoneScreen : null
    };
  }

  _emitWindowState(force = false) {
    const st = this.getActiveViewState();
    const key = `${st.isOpen}|${st.mountMode}|${st.deviceId || ''}|${st.activeTab || ''}|${st.phoneScreen || ''}`;
    if (!force && this._lastEmittedViewKey === key) return;
    this._lastEmittedViewKey = key;
    eventBus.emit('pt-device-window:state-changed', st);
  }

  _resolveTabForDevice(dev, preferredTab = null) {
    if (!dev) return 'config';
    if (this._isSmartphone(dev)) {
      const pState = this._getPhoneState(dev.id);
      const screenMap = {
        home: 'home',
        settings: 'settings',
        browser: 'browser',
        ping: 'ping',
        about: 'about',
        config: 'settings',
        desktop: 'home',
        physical: 'about',
        cli: 'home'
      };
      if (preferredTab && screenMap[preferredTab]) {
        pState.screen = screenMap[preferredTab];
      } else if (!pState.screen) {
        pState.screen = 'home';
      }
      pState.toast = '';
      return 'phone';
    }

    if (preferredTab && ['physical', 'config', 'services', 'cli', 'desktop'].includes(preferredTab)) {
      if (preferredTab === 'services' && !this._hasServicesTab(dev)) {
        return 'config';
      }
      if (preferredTab === 'desktop' && !this._isEndHost(dev)) {
        return 'config';
      }
      return preferredTab;
    }

    return String(dev?.type || '').toLowerCase() === 'bts'
      ? 'config'
      : (this._hasServicesTab(dev) ? 'services' : (this._isEndHost(dev) ? 'desktop' : 'cli'));
  }

  _createDOM() {
    this.backdropEl = document.createElement('div');
    this.backdropEl.id = 'pt-device-window-backdrop';
    this.backdropEl.className = 'pt-device-window-backdrop hidden';
    this.backdropEl.style.display = 'none';
    this.backdropEl.innerHTML = `<div id="pt-device-window-card" class="pt-device-window" role="dialog" aria-modal="true"></div>`;
    document.body.appendChild(this.backdropEl);

    this.backdropEl.addEventListener('click', (ev) => {
      if (ev.target === this.backdropEl) this.hide();
    });
  }

  _bindGlobalEvents() {
    eventBus.on('workspace:changed', ({ workspaceMode }) => {
      if (workspaceMode === 'build') {
        this.hide();
      }
    });

    eventBus.on('terminal:updated', ({ deviceId }) => {
      if (!this.isOpen || deviceId !== this.activeDeviceId) return;
      if (this.activeTab === 'cli' || (this.activeTab === 'desktop' && this.desktopApp === 'cmd')) {
        this._syncTerminalScreen();
      }
    });

    eventBus.on('device:updated', (dev) => {
      if (this.isOpen && dev?.id === this.activeDeviceId && this.activeTab !== 'cli') {
        this.render();
      }
    });

    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', (ev) => {
        if (ev.key === 'Escape' && this.isOpen) {
          this.hide();
        }
      });
    }
  }

  _isSmartphone(dev) {
    const t = String(dev?.type || '').toLowerCase();
    return t === 'smartphone' || dev?.slotId === 'pt-smartphone';
  }

  _getPhoneState(deviceId) {
    if (!this._phoneStateByDevice.has(deviceId)) {
      this._phoneStateByDevice.set(deviceId, {
        screen: 'home', // 'home' | 'settings' | 'browser' | 'ping' | 'about'
        url: '',
        lastWebRes: null,
        lastPingRes: null,
        dhcpStatus: '',
        toast: ''
      });
    }
    return this._phoneStateByDevice.get(deviceId);
  }

  _isEndHost(dev) {
    const t = String(dev?.type || '').toLowerCase();
    const c = String(dev?.category || '').toLowerCase();
    return ['pc', 'computer', 'workstation', 'laptop', 'smartphone', 'server', 'nvr'].includes(t) || c === 'end-device' || c === 'enddevice';
  }

  _hasServicesTab(dev) {
    const t = String(dev?.type || '').toLowerCase();
    return t === 'server' || dev?.slotId === 'pt-server' || isIspDevice(dev);
  }

  _hasWirelessPort(dev) {
    const ports = this.simulator?.getDevicePortList?.(dev) || dev?.ports || [];
    return ports.some((p) => String(p?.type || '').toLowerCase() === 'wireless' || /^wlan/i.test(p?.name || ''));
  }

  /**
   * Open the Packet Tracer Device Window in floating modal mode.
   * For Smartphone devices, always opens the Touchscreen LCD Smartphone Simulator.
   * Respects Build-mode isolation (`workspaceMode === 'build'` blocks opening).
   * @param {string} deviceId
   * @param {'physical'|'config'|'services'|'cli'|'desktop'|'home'|'settings'|'browser'|'ping'|'about'|null} [preferredTab=null]
   */
  show(deviceId, preferredTab = null) {
    if (stateManager.getWorkspaceMode?.() === 'build') return false;
    const dev = this.deviceManager?.getDeviceById?.(deviceId);
    if (!dev || !this.backdropEl) return false;

    if (this.mountMode === 'sidebar' && this.sidebarMountEl) {
      const prevCb = this._sidebarCallbacks;
      this.sidebarMountEl.classList.add('hidden');
      this.sidebarMountEl.style.display = 'none';
      this.sidebarMountEl.innerHTML = '';
      this.sidebarMountEl = null;
      this._sidebarCallbacks = null;
      this.mountMode = 'modal';
      prevCb?.onClose?.();
    }

    this.mountMode = 'modal';
    this.activeDeviceId = dev.id;
    this.activeTab = this._resolveTabForDevice(dev, preferredTab);

    this.isOpen = true;
    this.backdropEl.classList.remove('hidden');
    this.backdropEl.style.display = 'flex';
    this.render();
    this._emitWindowState();
    return true;
  }

  /**
   * Mount the interactive Packet Tracer Device Window directly inside the Right Sidebar
   * (replaces the Properti area cleanly on mobile & desktop Topology Mode).
   * @param {string} deviceId
   * @param {'physical'|'config'|'services'|'cli'|'desktop'|'home'|'settings'|'browser'|'ping'|'about'|null} [preferredTab=null]
   * @param {HTMLElement|null} [mountEl=null]
   * @param {{ onClose?: Function }} [callbacks={}]
   */
  showInSidebar(deviceId, preferredTab = null, mountEl = null, callbacks = {}) {
    if (stateManager.getWorkspaceMode?.() === 'build') return false;
    const dev = this.deviceManager?.getDeviceById?.(deviceId);
    if (!dev) return false;

    const targetMount = mountEl
      || this.sidebarMountEl
      || (typeof document !== 'undefined' ? document.getElementById('pt-sidebar-device-panel') : null);
    if (!targetMount) {
      return this.show(deviceId, preferredTab);
    }

    if (this.backdropEl) {
      this.backdropEl.classList.add('hidden');
      this.backdropEl.style.display = 'none';
    }

    this.mountMode = 'sidebar';
    this.sidebarMountEl = targetMount;
    this._sidebarCallbacks = callbacks && typeof callbacks === 'object' ? callbacks : null;
    this.activeDeviceId = dev.id;
    this.activeTab = this._resolveTabForDevice(dev, preferredTab);

    if (!targetMount.querySelector('#pt-device-window-card')) {
      targetMount.innerHTML = `<div id="pt-device-window-card" class="pt-device-window is-sidebar-embedded" role="region" aria-label="Menu Perangkat Topologi"></div>`;
    }

    this.isOpen = true;
    targetMount.classList.remove('hidden');
    targetMount.style.display = 'flex';
    this.render();
    this._emitWindowState();
    return true;
  }

  hideSidebar({ silent = false } = {}) {
    if (this.mountMode === 'sidebar') {
      this.hide({ silent });
      return;
    }
    const fallbackMount = this.sidebarMountEl
      || (typeof document !== 'undefined' ? document.getElementById('pt-sidebar-device-panel') : null);
    if (fallbackMount) {
      fallbackMount.classList.add('hidden');
      fallbackMount.style.display = 'none';
      fallbackMount.innerHTML = '';
    }
  }

  hide({ silent = false } = {}) {
    if (this.activeDeviceId && this.terminalEngine?.isStreaming?.(this.activeDeviceId)) {
      this.terminalEngine.interrupt(this.activeDeviceId);
    }
    const wasOpen = this.isOpen;
    const prevMode = this.mountMode;
    const prevCb = this._sidebarCallbacks;

    this.isOpen = false;
    this.mountMode = 'modal';
    this._sidebarCallbacks = null;

    if (this.backdropEl) {
      this.backdropEl.classList.add('hidden');
      this.backdropEl.style.display = 'none';
    }
    if (this.sidebarMountEl) {
      this.sidebarMountEl.classList.add('hidden');
      this.sidebarMountEl.style.display = 'none';
      this.sidebarMountEl.innerHTML = '';
      this.sidebarMountEl = null;
    }

    if (prevMode === 'sidebar' && !silent) {
      prevCb?.onClose?.();
    }
    if (wasOpen && !silent) {
      this._emitWindowState();
    }
  }

  setActiveTab(tab) {
    if (!['physical', 'config', 'services', 'cli', 'desktop'].includes(tab)) return;
    this.activeTab = tab;
    this.render();
    this._emitWindowState();
  }

  render() {
    const hostRoot = this._getHostRoot();
    if (!hostRoot) return;
    const card = hostRoot.querySelector('#pt-device-window-card');
    const dev = this.deviceManager?.getDeviceById?.(this.activeDeviceId);
    if (!card || !dev) {
      this.hide();
      return;
    }

    const isSidebar = this.mountMode === 'sidebar';
    const isPhone = this._isSmartphone(dev);
    card.classList?.toggle?.('is-sidebar-embedded', isSidebar);
    card.classList?.toggle?.('pt-phone-window', isPhone);
    if (isPhone) {
      this._renderSmartphoneWindow(card, dev);
      this._emitWindowState();
      return;
    }

    const isOnline = dev.status !== 'offline';
    const isEndHost = this._isEndHost(dev);
    const hasServices = this._hasServicesTab(dev);
    if (this.activeTab === 'services' && !hasServices) {
      this.activeTab = 'config';
    }
    if (this.activeTab === 'desktop' && !isEndHost) {
      this.activeTab = 'config';
    }

    const tabLabelMap = {
      physical: 'Physical',
      config: 'Config',
      services: 'Services',
      cli: 'Terminal CLI',
      desktop: 'Desktop'
    };

    card.innerHTML = `
      <div class="pt-dw-header ${isSidebar ? 'is-sidebar-header' : ''}">
        <div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1;">
          ${isSidebar ? `
            <button type="button" id="pt-dw-back-props-btn" class="pt-dw-back-btn" title="Kembali ke Panel Properti">
              ${uiIcon('chevron-left', 14)}
              <span>Properti</span>
            </button>
          ` : ''}
          <span style="width:9px;height:9px;border-radius:50%;background:${isOnline ? '#22c55e' : '#ef4444'};flex-shrink:0;"></span>
          <div style="min-width:0;flex:1;">
            <div style="font-size:${isSidebar ? '12.5px' : '14px'};font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(dev.name)}</div>
            <div style="font-size:10.5px;color:var(--text-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${isSidebar ? `${escapeHtml(tabLabelMap[this.activeTab] || this.activeTab)} &bull; ` : `${escapeHtml([dev.brand, dev.model].filter(Boolean).join(' ') || dev.type)} &bull; `}IP: ${escapeHtml(dev.network?.ip || 'Belum diatur')} &bull; VLAN ${Number(dev.network?.vlan || 1)}</div>
          </div>
        </div>
        <div style="display:inline-flex;align-items:center;gap:4px;flex-shrink:0;">
          ${isSidebar ? `
            <button type="button" id="pt-dw-popout-btn" class="btn btn-icon btn-sm" title="Buka di Jendela Modal Lebar">${uiIcon('maximize-2', 13)}</button>
          ` : ''}
          <button type="button" id="pt-dw-close-btn" class="btn btn-icon btn-sm" title="${isSidebar ? 'Kembali ke Properti (Esc)' : 'Tutup (Esc)'}">${uiIcon('x', 15)}</button>
        </div>
      </div>

      ${isSidebar ? '' : `
        <div class="pt-dw-tabs" role="tablist">
          <button type="button" class="pt-dw-tab ${this.activeTab === 'physical' ? 'active' : ''}" data-pt-dw-tab="physical">${uiIcon('cpu', 13)} <span>Physical</span></button>
          <button type="button" class="pt-dw-tab ${this.activeTab === 'config' ? 'active' : ''}" data-pt-dw-tab="config">${uiIcon('sliders', 13)} <span>Config</span></button>
          ${hasServices ? `<button type="button" class="pt-dw-tab ${this.activeTab === 'services' ? 'active' : ''}" data-pt-dw-tab="services">${uiIcon('server', 13)} <span>Services</span></button>` : ''}
          <button type="button" class="pt-dw-tab ${this.activeTab === 'cli' ? 'active' : ''}" data-pt-dw-tab="cli">${uiIcon('terminal', 13)} <span>CLI</span></button>
          ${isEndHost ? `<button type="button" class="pt-dw-tab ${this.activeTab === 'desktop' ? 'active' : ''}" data-pt-dw-tab="desktop">${uiIcon('monitor', 13)} <span>Desktop</span></button>` : ''}
        </div>
      `}

      <div id="pt-dw-body" class="pt-dw-body"></div>
    `;

    card.querySelector('#pt-dw-close-btn')?.addEventListener('click', () => this.hide());
    card.querySelector('#pt-dw-back-props-btn')?.addEventListener('click', () => this.hide());
    card.querySelector('#pt-dw-popout-btn')?.addEventListener('click', () => {
      const targetId = this.activeDeviceId;
      const targetTab = this.activeTab;
      if (targetId) {
        this.show(targetId, targetTab);
      }
    });
    card.querySelectorAll('[data-pt-dw-tab]')?.forEach((btn) => {
      btn.addEventListener('click', () => this.setActiveTab(btn.getAttribute('data-pt-dw-tab')));
    });

    const bodyEl = card.querySelector('#pt-dw-body');
    if (this.activeTab === 'physical') this._renderPhysicalTab(bodyEl, dev);
    else if (this.activeTab === 'config') this._renderConfigTab(bodyEl, dev);
    else if (this.activeTab === 'services') this._renderServicesTab(bodyEl, dev);
    else if (this.activeTab === 'cli') this.renderTerminalMount(bodyEl, dev);
    else if (this.activeTab === 'desktop') this._renderDesktopTab(bodyEl, dev);
    this._emitWindowState();
  }

  _renderPhysicalTab(hostEl, dev) {
    const isOnline = dev.status !== 'offline';
    const ports = this.simulator?.getDevicePortList?.(dev) || [];
    const cables = this.cableManager?.getConnectionsByDeviceId?.(dev.id) || [];
    const glbUrl = dev.spatial3d?.customModelUrl || '';

    const portBadges = ports.map((p) => {
      const boundCable = cables.find((c) => (
        (c.source === dev.id && c.details?.portSource === p.name) ||
        (c.destination === dev.id && c.details?.portDestination === p.name)
      ));
      const ifCfg = this.simulator?.getEffectiveInterfaceConfig?.(dev, p.name) || {};
      const up = isOnline && Boolean(boundCable) && boundCable.status !== 'damaged' && boundCable.status !== 'inactive' && ifCfg.status !== 'down';
      const dotColor = !boundCable ? '#94a3b8' : (up ? '#22c55e' : '#ef4444');
      return `
        <div style="display:flex;align-items:center;justify-content:space-between;padding:6px 8px;border-radius:7px;border:1px solid var(--border-color);background:var(--bg-secondary);font-size:11px;">
          <span style="display:inline-flex;align-items:center;gap:6px;font-family:var(--font-mono);font-weight:700;">
            <span style="width:8px;height:8px;border-radius:50%;background:${dotColor};"></span>
            ${escapeHtml(p.name)}
          </span>
          <span style="color:var(--text-muted);font-size:10px;">${escapeHtml(p.type || 'rj45')} &bull; ${escapeHtml(p.speed || '1G')} &bull; ${boundCable ? 'Tersambung' : 'Kosong'}</span>
        </div>
      `;
    }).join('');

    hostEl.innerHTML = `
      <div class="pt-dw-card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
          <div>
            <div style="font-size:12.5px;font-weight:700;">Status Daya Perangkat (Power Switch)</div>
            <div style="font-size:11px;color:var(--text-muted);">Matikan daya untuk mensimulasikan gangguan Layer 1 di Mode Topologi &amp; 3D.</div>
          </div>
          <button type="button" id="pt-dw-power-toggle" class="btn ${isOnline ? 'btn-primary' : 'btn-secondary'} btn-sm">
            ${uiIcon('power', 13)} <span>${isOnline ? 'Power ON (Aktif)' : 'Power OFF (Mati)'}</span>
          </button>
        </div>
      </div>

      <div class="pt-dw-card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
          <div>
            <div style="font-size:12.5px;font-weight:700;">Slot Model 3D (.GLB)</div>
            <div style="font-size:11px;color:var(--text-muted);">${glbUrl ? `Terpasang: ${escapeHtml(glbUrl)}` : 'Slot 3D Siap — Saat ini menggunakan placeholder mesh 3D standar sampai file .GLB Anda dimasukkan.'}</div>
          </div>
          <button type="button" id="pt-dw-link-glb-btn" class="btn btn-secondary btn-sm">
            ${uiIcon('box', 13)} <span>${glbUrl ? 'Ganti Model .GLB' : 'Pasang Model .GLB'}</span>
          </button>
        </div>
      </div>

      <div class="pt-dw-card">
        <div style="font-size:12.5px;font-weight:700;">Daftar Port Fisik (${ports.length} Port)</div>
        <div class="pt-dw-grid">${portBadges || '<span style="font-size:11px;color:var(--text-muted);">Belum ada port terdaftar.</span>'}</div>
      </div>
    `;

    hostEl.querySelector('#pt-dw-power-toggle')?.addEventListener('click', () => {
      this.deviceManager?.updateDevice?.(dev.id, { status: isOnline ? 'offline' : 'online' });
      this.render();
    });

    hostEl.querySelector('#pt-dw-link-glb-btn')?.addEventListener('click', () => {
      const modal = this.getDevice3DModelModal?.();
      if (modal?.show) {
        this.hide();
        modal.show(dev.id);
      } else {
        eventBus.emit('modal:open-device-3d-model', { deviceId: dev.id });
      }
    });
  }

  _renderConfigTab(hostEl, dev) {
    const ports = this.simulator?.getDevicePortList?.(dev) || [];
    const curPort = ports[0]?.name || 'ether1';
    const isRouter = isRouterDevice(dev);
    const isSwitch = isSwitchDevice(dev);
    const isAp = isApDevice(dev);
    const isBts = String(dev.type || '').toLowerCase() === 'bts';

    const ifRows = ports.map((p) => {
      const cfg = this.simulator?.getEffectiveInterfaceConfig?.(dev, p.name) || {};
      const isUp = cfg.status !== 'down';
      const allowedStr = Array.isArray(cfg.allowedVlans) && cfg.allowedVlans.length > 0
        ? cfg.allowedVlans.join(',')
        : String(cfg.vlan || 1);
      return `
        <div class="pt-dw-card" data-cfg-iface="${escapeHtml(p.name)}" style="padding:10px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <strong style="font-size:12px;font-family:var(--font-mono);">${escapeHtml(p.name)} <span style="font-weight:400;color:var(--text-muted);">(${escapeHtml(p.type || 'rj45')})</span></strong>
            <label style="display:inline-flex;align-items:center;gap:5px;font-size:11px;font-weight:600;cursor:pointer;">
              <input type="checkbox" class="pt-cfg-if-up" ${isUp ? 'checked' : ''} style="accent-color:var(--accent-blue);">
              <span>Port Up (No Shutdown)</span>
            </label>
          </div>
          <div class="pt-dw-grid">
            <label class="pt-dw-field">
              <span>IP Address</span>
              <input type="text" class="pt-cfg-if-ip" value="${escapeHtml(cfg.ip || '')}" placeholder="192.168.10.1">
            </label>
            <label class="pt-dw-field">
              <span>Subnet Mask</span>
              <input type="text" class="pt-cfg-if-mask" value="${escapeHtml(cfg.subnet || prefixToSubnetMask(cfg.prefix ?? 24))}" placeholder="255.255.255.0">
            </label>
            <label class="pt-dw-field">
              <span>Mode &amp; VLAN${isSwitch ? ' / Allowed Trunk' : ''}</span>
              <div style="display:flex;gap:5px;">
                <select class="pt-cfg-if-mode" style="flex:1;">
                  <option value="routed" ${cfg.mode === 'routed' ? 'selected' : ''}>Routed</option>
                  <option value="access" ${cfg.mode === 'access' ? 'selected' : ''}>Access</option>
                  <option value="trunk" ${cfg.mode === 'trunk' ? 'selected' : ''}>Trunk</option>
                </select>
                <input type="number" class="pt-cfg-if-vlan" min="1" max="4094" value="${Number(cfg.vlan || dev.network?.vlan || 1)}" title="VLAN ID (Access/Native)" style="width:64px;">
                <input type="text" class="pt-cfg-if-allowed" value="${escapeHtml(allowedStr)}" placeholder="10,20" title="Daftar Allowed VLAN saat Mode Trunk (mis. 10,20)" style="width:76px;${cfg.mode === 'trunk' ? '' : 'opacity:0.6;'}">
              </div>
            </label>
          </div>
        </div>
      `;
    }).join('');

    // Access Point Wi-Fi Settings Card (SSID, Open/WPA2, Password, Channel)
    let apWifiCardHtml = '';
    if (isAp) {
      const w = dev.network?.wireless || {};
      const apOn = w.enabled !== false && dev.wirelessCoverage?.enabled !== false;
      const apSsid = w.ssid || dev.wirelessCoverage?.ssid || dev.name || 'WiFi-Sekolah';
      const apSec = w.security || 'open';
      const apPass = w.password || '';
      const apCh = Number(w.channel || 6);
      apWifiCardHtml = `
        <div class="pt-dw-card" style="border-color:rgba(6,182,212,0.45);">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <strong style="font-size:12.5px;display:inline-flex;align-items:center;gap:6px;">${uiIcon('wifi', 14)} Pengaturan Wi-Fi Access Point</strong>
            <label style="display:inline-flex;align-items:center;gap:5px;font-size:11px;font-weight:600;cursor:pointer;">
              <input type="checkbox" id="pt-ap-wifi-on" ${apOn ? 'checked' : ''} style="accent-color:var(--accent-blue);">
              <span>Radio Wi-Fi ON</span>
            </label>
          </div>
          <div class="pt-dw-grid">
            <label class="pt-dw-field">
              <span>Nama SSID</span>
              <input type="text" id="pt-ap-ssid" value="${escapeHtml(apSsid)}" placeholder="WiFi-Sekolah">
            </label>
            <label class="pt-dw-field">
              <span>Keamanan Wi-Fi</span>
              <select id="pt-ap-sec">
                <option value="open" ${apSec !== 'wpa2' ? 'selected' : ''}>Open (Tanpa Password)</option>
                <option value="wpa2" ${apSec === 'wpa2' ? 'selected' : ''}>WPA2-PSK (Password)</option>
              </select>
            </label>
            <label class="pt-dw-field">
              <span>Password WPA2</span>
              <input type="text" id="pt-ap-pass" value="${escapeHtml(apPass)}" placeholder="minimal 8 karakter">
            </label>
            <label class="pt-dw-field">
              <span>Channel Radio</span>
              <select id="pt-ap-ch">
                ${[1, 6, 11, 36, 44].map((ch) => `<option value="${ch}" ${apCh === ch ? 'selected' : ''}>Ch ${ch}</option>`).join('')}
              </select>
            </label>
          </div>
          <div style="display:flex;justify-content:flex-end;">
            <button type="button" id="pt-ap-wifi-save" class="btn btn-primary btn-sm">${uiIcon('save', 12)} Simpan Wi-Fi AP</button>
          </div>
        </div>
      `;
    }

    // Router Advanced Cards: Sub-Interface VLAN (Router-on-a-Stick), Static Routes, NAT Masquerade
    let routerToolsHtml = '';
    if (isRouter) {
      const explicitMap = this.simulator?.getDeviceInterfacesMap?.(dev) || {};
      const subIfEntries = Object.entries(explicitMap).filter(([name, cfg]) => cfg?.isSubInterface || /\.\d+$/.test(name));
      const routes = Array.isArray(dev.network?.routes) ? dev.network.routes : [];
      const natOn = Boolean(dev.network?.nat?.masquerade);
      const natOut = dev.network?.nat?.outInterface || ports[0]?.name || 'ether1';
      const portOpts = ports.map((p) => `<option value="${escapeHtml(p.name)}" ${p.name === natOut ? 'selected' : ''}>${escapeHtml(p.name)}</option>`).join('');

      routerToolsHtml = `
        <div class="pt-dw-card" style="border-color:rgba(37,99,235,0.35);">
          <div style="font-size:12.5px;font-weight:700;">Sub-Interface VLAN (Router-on-a-Stick / dot1Q)</div>
          <div style="display:flex;flex-direction:column;gap:5px;">
            ${subIfEntries.length > 0 ? subIfEntries.map(([name, c]) => `
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:5px 8px;border-radius:6px;background:var(--bg-secondary);border:1px solid var(--border-color);font-size:11px;font-family:var(--font-mono);">
                <span><strong>${escapeHtml(name)}</strong> &bull; dot1Q VLAN ${Number(c.vlan || 1)} &bull; ${escapeHtml(c.ip || 'unassigned')}/${Number(c.prefix ?? 24)}</span>
                <button type="button" class="btn btn-secondary btn-sm" data-del-subif="${escapeHtml(name)}" style="padding:2px 7px;font-size:10px;">Hapus</button>
              </div>
            `).join('') : '<div style="font-size:11px;color:var(--text-muted);">Belum ada sub-interface. Tambahkan di bawah untuk Inter-VLAN Routing (mis. VLAN 10 &amp; 20).</div>'}
          </div>
          <div class="pt-dw-grid">
            <label class="pt-dw-field">
              <span>Port Induk (Trunk)</span>
              <select id="pt-subif-parent">${ports.map((p) => `<option value="${escapeHtml(p.name)}">${escapeHtml(p.name)}</option>`).join('')}</select>
            </label>
            <label class="pt-dw-field">
              <span>VLAN ID (dot1Q)</span>
              <input type="number" id="pt-subif-vlan" min="1" max="4094" value="10">
            </label>
            <label class="pt-dw-field">
              <span>IP Gateway VLAN</span>
              <input type="text" id="pt-subif-ip" placeholder="192.168.10.1">
            </label>
            <label class="pt-dw-field">
              <span>Subnet Mask</span>
              <input type="text" id="pt-subif-mask" value="255.255.255.0">
            </label>
          </div>
          <div style="display:flex;justify-content:flex-end;">
            <button type="button" id="pt-subif-add-btn" class="btn btn-primary btn-sm">${uiIcon('plus', 12)} Tambah Sub-Interface</button>
          </div>
        </div>

        <div class="pt-dw-card">
          <div style="font-size:12.5px;font-weight:700;">Static &amp; Default Routing (ip route)</div>
          <div style="display:flex;flex-direction:column;gap:5px;">
            ${routes.length > 0 ? routes.map((r, idx) => `
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:5px 8px;border-radius:6px;background:var(--bg-secondary);border:1px solid var(--border-color);font-size:11px;font-family:var(--font-mono);">
                <span>${escapeHtml(r.dstNetwork)}/${Number(r.prefix)} &rarr; via ${escapeHtml(r.gateway)}</span>
                <button type="button" class="btn btn-secondary btn-sm" data-del-route="${idx}" style="padding:2px 7px;font-size:10px;">Hapus</button>
              </div>
            `).join('') : '<div style="font-size:11px;color:var(--text-muted);">Belum ada static route. Tambahkan 0.0.0.0/0 untuk Default Route ke ISP atau subnet tujuan.</div>'}
          </div>
          <div class="pt-dw-grid">
            <label class="pt-dw-field">
              <span>Network Tujuan</span>
              <input type="text" id="pt-rt-dst" placeholder="192.168.99.0 atau 0.0.0.0">
            </label>
            <label class="pt-dw-field">
              <span>Prefix (/CIDR)</span>
              <input type="number" id="pt-rt-prefix" min="0" max="32" value="24">
            </label>
            <label class="pt-dw-field">
              <span>Next-Hop Gateway</span>
              <input type="text" id="pt-rt-gw" placeholder="10.0.0.2">
            </label>
          </div>
          <div style="display:flex;justify-content:flex-end;">
            <button type="button" id="pt-rt-add-btn" class="btn btn-primary btn-sm">${uiIcon('plus', 12)} Tambah Static Route</button>
          </div>
        </div>

        <div class="pt-dw-card">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
            <div>
              <div style="font-size:12.5px;font-weight:700;">NAT Masquerade / Overload (Internet WAN)</div>
              <div style="font-size:11px;color:var(--text-muted);">Aktifkan agar IP privat LAN dapat keluar ke jaringan publik / ISP.</div>
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <label style="display:inline-flex;align-items:center;gap:5px;font-size:11.5px;font-weight:600;cursor:pointer;">
                <input type="checkbox" id="pt-nat-enabled" ${natOn ? 'checked' : ''} style="accent-color:var(--accent-blue);">
                <span>NAT Aktif</span>
              </label>
              <select id="pt-nat-out-if" style="height:28px;border-radius:6px;border:1px solid var(--border-color);background:var(--bg-secondary);color:var(--text-primary);font-size:11px;padding:0 6px;">${portOpts}</select>
              <button type="button" id="pt-nat-save-btn" class="btn btn-primary btn-sm">Terapkan NAT</button>
            </div>
          </div>
        </div>
      `;
    }

    let btsCardHtml = '';
    if (isBts) {
      const allDevs = this.deviceManager?.getAllDevices?.() || [];
      const btsCables = this.cableManager?.getConnectionsByDeviceId?.(dev.id) || [];
      const connectedPhones = btsCables.filter((c) => {
        const pid = c.source === dev.id ? c.destination : c.source;
        const peer = this.deviceManager?.getDeviceById?.(pid);
        return String(peer?.type || '').toLowerCase() === 'smartphone';
      });
      const backhaulLinked = btsCables.some((c) => {
        const bp = c.source === dev.id ? c.details?.portSource : c.details?.portDestination;
        return /backhaul/i.test(bp || '');
      });
      const totalPhones = allDevs.filter((d) => String(d?.type || '').toLowerCase() === 'smartphone').length;
      btsCardHtml = `
        <div class="pt-dw-card" style="border-color:rgba(16,185,129,0.45);">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <div>
              <div style="font-size:12.5px;font-weight:700;">Kontrol Tower BTS 4G LTE / 5G NR</div>
              <div style="font-size:11px;color:var(--text-muted);">
                Backhaul Router/ISP: <strong style="color:${backhaulLinked ? '#16a34a' : '#d97706'};">${backhaulLinked ? 'Tersambung' : 'Belum tersambung (sambungkan backhaul-eth0 / SFP+ ke Router)'}</strong>
                &bull; Smartphone Terhubung: <strong>${connectedPhones.length} / ${totalPhones}</strong>
              </div>
            </div>
            <button type="button" id="pt-bts-autoconnect-phones" class="btn btn-primary btn-sm">
              ${uiIcon('radio', 13)} <span>Hubungkan Smartphone (5G/4G)</span>
            </button>
          </div>
        </div>
      `;
    }

    hostEl.innerHTML = `
      ${btsCardHtml}
      ${apWifiCardHtml}
      <div class="pt-dw-card">
        <div style="font-size:12.5px;font-weight:700;">Identitas &amp; Global Routing</div>
        <div class="pt-dw-grid">
          <label class="pt-dw-field">
            <span>Nama Perangkat</span>
            <input type="text" id="pt-cfg-name" value="${escapeHtml(dev.name || '')}">
          </label>
          <label class="pt-dw-field">
            <span>Hostname CLI</span>
            <input type="text" id="pt-cfg-hostname" value="${escapeHtml(dev.network?.hostname || dev.name || '')}">
          </label>
          <label class="pt-dw-field">
            <span>Default Gateway</span>
            <input type="text" id="pt-cfg-gateway" value="${escapeHtml(dev.network?.gateway || '')}" placeholder="192.168.10.1">
          </label>
        </div>
        <div style="display:flex;justify-content:flex-end;">
          <button type="button" id="pt-cfg-save-btn" class="btn btn-primary btn-sm">${uiIcon('save', 13)} Simpan Konfigurasi Config</button>
        </div>
      </div>

      ${routerToolsHtml}
      ${ifRows || `<div class="pt-dw-card"><span style="font-size:11px;color:var(--text-muted);">Port default: ${escapeHtml(curPort)}</span></div>`}
    `;

    // Bind AP Wi-Fi Save
    hostEl.querySelector('#pt-ap-wifi-save')?.addEventListener('click', () => {
      this.simulator?.configureAccessPointWifi?.(dev.id, {
        enabled: Boolean(hostEl.querySelector('#pt-ap-wifi-on')?.checked),
        ssid: hostEl.querySelector('#pt-ap-ssid')?.value?.trim() || dev.name,
        security: hostEl.querySelector('#pt-ap-sec')?.value || 'open',
        password: hostEl.querySelector('#pt-ap-pass')?.value || '',
        channel: Number(hostEl.querySelector('#pt-ap-ch')?.value || 6)
      });
      this.render();
    });

    // Bind Router Sub-Interface Add / Delete
    hostEl.querySelector('#pt-subif-add-btn')?.addEventListener('click', () => {
      const parent = hostEl.querySelector('#pt-subif-parent')?.value || curPort;
      const vid = Math.max(1, Math.min(4094, Number(hostEl.querySelector('#pt-subif-vlan')?.value || 10)));
      const ip = hostEl.querySelector('#pt-subif-ip')?.value?.trim() || '';
      const subnet = hostEl.querySelector('#pt-subif-mask')?.value?.trim() || '255.255.255.0';
      this.simulator?.createSubInterface?.(dev.id, parent, vid, { ip, subnet, status: 'up' });
      this.render();
    });
    hostEl.querySelectorAll('[data-del-subif]')?.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.simulator?.deleteSubInterface?.(dev.id, btn.getAttribute('data-del-subif'));
        this.render();
      });
    });

    // Bind Router Static Route Add / Delete
    hostEl.querySelector('#pt-rt-add-btn')?.addEventListener('click', () => {
      const dstNetwork = hostEl.querySelector('#pt-rt-dst')?.value?.trim() || '0.0.0.0';
      const prefix = Number(hostEl.querySelector('#pt-rt-prefix')?.value ?? 24);
      const gateway = hostEl.querySelector('#pt-rt-gw')?.value?.trim() || '';
      if (gateway) {
        this.simulator?.addStaticRoute?.(dev.id, { dstNetwork, prefix, gateway });
        this.render();
      }
    });
    hostEl.querySelectorAll('[data-del-route]')?.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.simulator?.removeStaticRoute?.(dev.id, Number(btn.getAttribute('data-del-route')));
        this.render();
      });
    });

    // Bind Router NAT Masquerade
    hostEl.querySelector('#pt-nat-save-btn')?.addEventListener('click', () => {
      const enabled = Boolean(hostEl.querySelector('#pt-nat-enabled')?.checked);
      const outIf = hostEl.querySelector('#pt-nat-out-if')?.value || curPort;
      this.simulator?.setNatMasquerade?.(dev.id, outIf, enabled);
      this.render();
    });

    hostEl.querySelector('#pt-bts-autoconnect-phones')?.addEventListener('click', () => {
      const allDevs = this.deviceManager?.getAllDevices?.() || [];
      const phones = allDevs.filter((d) => String(d?.type || '').toLowerCase() === 'smartphone');
      const allCables = this.cableManager?.getAllConnections?.() || [];
      const btsPorts = (this.simulator?.getDevicePortList?.(dev) || []).filter((p) => String(p?.type || '').toLowerCase() === 'cellular' || /^cell/i.test(p?.name || ''));
      const usedBtsPorts = new Set(allCables.filter((c) => c.source === dev.id || c.destination === dev.id).map((c) => (c.source === dev.id ? c.details?.portSource : c.details?.portDestination)));

      phones.forEach((hp) => {
        const already = allCables.some((c) => (c.source === dev.id && c.destination === hp.id) || (c.source === hp.id && c.destination === dev.id));
        if (already) return;
        const freeBtsPort = btsPorts.find((p) => !usedBtsPorts.has(p.name));
        if (!freeBtsPort) return;
        usedBtsPorts.add(freeBtsPort.name);
        const is4g = hp.network?.cellularMode === '4g';
        this.cableManager?.addConnection?.({
          name: `${hp.name} (cell0) <-> ${dev.name} (${freeBtsPort.name})`,
          source: hp.id,
          destination: dev.id,
          type: 'cellular',
          cableCategory: is4g ? 'cellular-4g' : 'cellular-5g',
          status: 'active',
          details: { portSource: 'cell0', portDestination: freeBtsPort.name }
        });
      });
      this.render();
    });

    hostEl.querySelector('#pt-cfg-save-btn')?.addEventListener('click', () => {
      const nextName = hostEl.querySelector('#pt-cfg-name')?.value?.trim() || dev.name;
      const nextHost = hostEl.querySelector('#pt-cfg-hostname')?.value?.trim() || nextName;
      const nextGw = hostEl.querySelector('#pt-cfg-gateway')?.value?.trim() || '';

      this.deviceManager?.updateDevice?.(dev.id, {
        name: nextName,
        network: {
          hostname: nextHost,
          gateway: nextGw
        }
      });

      hostEl.querySelectorAll('[data-cfg-iface]')?.forEach((row) => {
        const ifName = row.getAttribute('data-cfg-iface');
        const ip = row.querySelector('.pt-cfg-if-ip')?.value?.trim() || '';
        const subnet = row.querySelector('.pt-cfg-if-mask')?.value?.trim() || '255.255.255.0';
        const up = Boolean(row.querySelector('.pt-cfg-if-up')?.checked);
        const mode = row.querySelector('.pt-cfg-if-mode')?.value || 'routed';
        const vlan = Math.max(1, Math.min(4094, Number(row.querySelector('.pt-cfg-if-vlan')?.value || 1)));
        const allowedRaw = row.querySelector('.pt-cfg-if-allowed')?.value?.trim() || '';
        const allowedVlans = mode === 'trunk' ? (parseVlanList(allowedRaw).length > 0 ? parseVlanList(allowedRaw) : [vlan]) : [vlan];
        this.simulator?.setInterfaceConfig?.(dev.id, ifName, {
          ip,
          subnet,
          status: up ? 'up' : 'down',
          mode,
          vlan,
          allowedVlans
        });
      });

      this.render();
    });
  }

  /**
   * Cisco Packet Tracer-style Services Tab for Server & ISP devices:
   * HTTP/Web Server, DNS Server (Custom A/CNAME Records), and DHCP Server Pool.
   */
  _renderServicesTab(hostEl, dev) {
    const svcs = this.simulator?.getDeviceServices?.(dev) || { http: { enabled: true, title: '', htmlContent: '' }, dns: { enabled: false, records: [] } };
    const ports = this.simulator?.getDevicePortList?.(dev) || [{ name: 'eth0' }];
    const defaultPort = ports[0]?.name || 'eth0';
    const dhcpServers = dev.network?.dhcp?.servers || {};
    const curDhcpPort = Object.keys(dhcpServers)[0] || defaultPort;
    const curPool = dhcpServers[curDhcpPort] || { enabled: false, poolStart: '192.168.10.100', poolEnd: '192.168.10.200', gateway: dev.network?.gateway || dev.network?.ip || '192.168.10.1', dns: dev.network?.ip || '192.168.99.10', prefix: 24 };

    let paneHtml = '';
    if (this.activeServiceTab === 'dns') {
      paneHtml = `
        <div class="pt-dw-card">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <div>
              <strong style="font-size:12.5px;">DNS Server (Resolusi Domain)</strong>
              <div style="font-size:11px;color:var(--text-muted);">Terjemahkan nama domain (mis. www.sekolah.local) ke alamat IPv4 Web Server.</div>
            </div>
            <label style="display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:700;cursor:pointer;">
              <input type="checkbox" id="pt-svc-dns-on" ${svcs.dns.enabled ? 'checked' : ''} style="accent-color:var(--accent-blue);">
              <span>${svcs.dns.enabled ? 'DNS ON' : 'DNS OFF'}</span>
            </label>
          </div>
          <div class="pt-dw-grid">
            <label class="pt-dw-field">
              <span>Nama Domain</span>
              <input type="text" id="pt-svc-dns-domain" placeholder="www.sekolah.local">
            </label>
            <label class="pt-dw-field">
              <span>Tipe Record</span>
              <select id="pt-svc-dns-type">
                <option value="A">A Record (IPv4)</option>
                <option value="CNAME">CNAME (Alias)</option>
              </select>
            </label>
            <label class="pt-dw-field">
              <span>Alamat IP / Target</span>
              <input type="text" id="pt-svc-dns-ip" value="${escapeHtml(dev.network?.ip || '')}" placeholder="192.168.99.10">
            </label>
          </div>
          <div style="display:flex;justify-content:flex-end;">
            <button type="button" id="pt-svc-dns-add" class="btn btn-primary btn-sm">${uiIcon('plus', 12)} Tambah Record DNS</button>
          </div>
          <div style="display:flex;flex-direction:column;gap:5px;margin-top:4px;">
            ${svcs.dns.records.length > 0 ? svcs.dns.records.map((r, idx) => `
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 9px;border-radius:6px;background:var(--bg-secondary);border:1px solid var(--border-color);font-size:11.5px;font-family:var(--font-mono);">
                <span><strong>${escapeHtml(r.domain)}</strong> &bull; <span style="color:var(--accent-blue);">${escapeHtml(r.type)}</span> &rarr; ${escapeHtml(r.ip)}</span>
                <button type="button" class="btn btn-secondary btn-sm" data-del-dns="${idx}" style="padding:2px 7px;font-size:10px;">Hapus</button>
              </div>
            `).join('') : '<div style="font-size:11px;color:var(--text-muted);">Belum ada DNS record terdaftar.</div>'}
          </div>
        </div>
      `;
    } else if (this.activeServiceTab === 'dhcp') {
      paneHtml = `
        <div class="pt-dw-card">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <div>
              <strong style="font-size:12.5px;">DHCP Server Pool</strong>
              <div style="font-size:11px;color:var(--text-muted);">Bagikan IPv4, Subnet, Gateway, dan DNS otomatis ke seluruh klien (DORA).</div>
            </div>
            <label style="display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:700;cursor:pointer;">
              <input type="checkbox" id="pt-svc-dhcp-on" ${curPool.enabled ? 'checked' : ''} style="accent-color:var(--accent-blue);">
              <span>${curPool.enabled ? 'DHCP ON' : 'DHCP OFF'}</span>
            </label>
          </div>
          <div class="pt-dw-grid">
            <label class="pt-dw-field">
              <span>Interface</span>
              <select id="pt-svc-dhcp-if">${ports.map((p) => `<option value="${escapeHtml(p.name)}" ${p.name === curDhcpPort ? 'selected' : ''}>${escapeHtml(p.name)}</option>`).join('')}</select>
            </label>
            <label class="pt-dw-field">
              <span>Start IP Pool</span>
              <input type="text" id="pt-svc-dhcp-start" value="${escapeHtml(curPool.poolStart || '')}" placeholder="192.168.10.100">
            </label>
            <label class="pt-dw-field">
              <span>End IP Pool</span>
              <input type="text" id="pt-svc-dhcp-end" value="${escapeHtml(curPool.poolEnd || '')}" placeholder="192.168.10.200">
            </label>
            <label class="pt-dw-field">
              <span>Default Gateway</span>
              <input type="text" id="pt-svc-dhcp-gw" value="${escapeHtml(curPool.gateway || '')}" placeholder="192.168.10.1">
            </label>
            <label class="pt-dw-field">
              <span>DNS Server</span>
              <input type="text" id="pt-svc-dhcp-dns" value="${escapeHtml(curPool.dns || '')}" placeholder="192.168.99.10">
            </label>
            <label class="pt-dw-field">
              <span>Prefix (/CIDR)</span>
              <input type="number" id="pt-svc-dhcp-prefix" min="8" max="30" value="${Number(curPool.prefix ?? 24)}">
            </label>
          </div>
          <div style="display:flex;justify-content:flex-end;">
            <button type="button" id="pt-svc-dhcp-save" class="btn btn-primary btn-sm">${uiIcon('save', 12)} Simpan DHCP Pool</button>
          </div>
        </div>
      `;
    } else {
      paneHtml = `
        <div class="pt-dw-card">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <div>
              <strong style="font-size:12.5px;">HTTP / Web Server (Port 80 / 443)</strong>
              <div style="font-size:11px;color:var(--text-muted);">Halaman web yang ditampilkan saat diakses dari Web Browser PC, Laptop, atau Smartphone.</div>
            </div>
            <label style="display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:700;cursor:pointer;">
              <input type="checkbox" id="pt-svc-http-on" ${svcs.http.enabled ? 'checked' : ''} style="accent-color:var(--accent-blue);">
              <span>${svcs.http.enabled ? 'HTTP ON' : 'HTTP OFF'}</span>
            </label>
          </div>
          <label class="pt-dw-field">
            <span>Judul Situs Web</span>
            <input type="text" id="pt-svc-http-title" value="${escapeHtml(svcs.http.title)}" placeholder="Portal Sekolah Lokal">
          </label>
          <label class="pt-dw-field">
            <span>Konten Halaman (HTML / Teks)</span>
            <textarea id="pt-svc-http-html" rows="4" style="width:100%;padding:7px 9px;border-radius:6px;border:1px solid var(--border-color);background:var(--bg-secondary);color:var(--text-primary);font-family:var(--font-mono);font-size:11.5px;resize:vertical;">${escapeHtml(svcs.http.htmlContent)}</textarea>
          </label>
          <div style="display:flex;justify-content:flex-end;">
            <button type="button" id="pt-svc-http-save" class="btn btn-primary btn-sm">${uiIcon('save', 12)} Simpan Web Server</button>
          </div>
        </div>
      `;
    }

    hostEl.innerHTML = `
      <div class="pt-desktop-launcher" style="margin-bottom:4px;">
        <button type="button" class="pt-desktop-app-btn ${this.activeServiceTab === 'http' ? 'active' : ''}" data-pt-svc="http">
          ${uiIcon('globe', 16)} <span>HTTP / Web</span>
        </button>
        <button type="button" class="pt-desktop-app-btn ${this.activeServiceTab === 'dns' ? 'active' : ''}" data-pt-svc="dns">
          ${uiIcon('book-open', 16)} <span>DNS (${svcs.dns.records.length})</span>
        </button>
        <button type="button" class="pt-desktop-app-btn ${this.activeServiceTab === 'dhcp' ? 'active' : ''}" data-pt-svc="dhcp">
          ${uiIcon('network', 16)} <span>DHCP Server</span>
        </button>
      </div>
      ${paneHtml}
    `;

    hostEl.querySelectorAll('[data-pt-svc]')?.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeServiceTab = btn.getAttribute('data-pt-svc') || 'http';
        this.render();
      });
    });

    hostEl.querySelector('#pt-svc-http-save')?.addEventListener('click', () => {
      this.simulator?.setHttpService?.(dev.id, {
        enabled: Boolean(hostEl.querySelector('#pt-svc-http-on')?.checked),
        title: hostEl.querySelector('#pt-svc-http-title')?.value?.trim() || dev.name,
        htmlContent: hostEl.querySelector('#pt-svc-http-html')?.value || ''
      });
      this.render();
    });
    hostEl.querySelector('#pt-svc-http-on')?.addEventListener('change', (ev) => {
      this.simulator?.setHttpService?.(dev.id, { enabled: Boolean(ev.target.checked) });
      this.render();
    });

    hostEl.querySelector('#pt-svc-dns-on')?.addEventListener('change', (ev) => {
      this.simulator?.setDnsService?.(dev.id, { enabled: Boolean(ev.target.checked) });
      this.render();
    });
    hostEl.querySelector('#pt-svc-dns-add')?.addEventListener('click', () => {
      const domain = hostEl.querySelector('#pt-svc-dns-domain')?.value?.trim() || '';
      const type = hostEl.querySelector('#pt-svc-dns-type')?.value || 'A';
      const ip = hostEl.querySelector('#pt-svc-dns-ip')?.value?.trim() || '';
      if (domain && ip) {
        this.simulator?.addDnsRecord?.(dev.id, { domain, type, ip });
        this.render();
      }
    });
    hostEl.querySelectorAll('[data-del-dns]')?.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.simulator?.removeDnsRecord?.(dev.id, Number(btn.getAttribute('data-del-dns')));
        this.render();
      });
    });

    hostEl.querySelector('#pt-svc-dhcp-save')?.addEventListener('click', () => {
      const iface = hostEl.querySelector('#pt-svc-dhcp-if')?.value || defaultPort;
      this.simulator?.configureDhcpServer?.(dev.id, iface, {
        enabled: Boolean(hostEl.querySelector('#pt-svc-dhcp-on')?.checked),
        poolStart: hostEl.querySelector('#pt-svc-dhcp-start')?.value?.trim() || '',
        poolEnd: hostEl.querySelector('#pt-svc-dhcp-end')?.value?.trim() || '',
        gateway: hostEl.querySelector('#pt-svc-dhcp-gw')?.value?.trim() || '',
        dns: hostEl.querySelector('#pt-svc-dhcp-dns')?.value?.trim() || '',
        prefix: Number(hostEl.querySelector('#pt-svc-dhcp-prefix')?.value || 24)
      });
      this.render();
    });
  }

  /**
   * PLUGGABLE TERMINAL UI MOUNT POINT
   * Antarmuka konsol terminal asli (inline prompt + kursor blok berkedip + streaming I/O).
   * Seluruh logika eksekusi CLI berada di `this.terminalEngine` (`TerminalSessionEngine`).
   */
  renderTerminalMount(hostEl, dev, { forceFlavor = null } = {}) {
    if (!hostEl || !dev || !this.terminalEngine) return;
    if (forceFlavor) {
      this.terminalEngine.setFlavor(dev.id, forceFlavor);
    }
    const session = this.terminalEngine.getSession(dev.id);
    const activeFlavor = session.flavorOverride || 'auto';
    const resolvedOs = activeFlavor === 'auto' ? session.osType : activeFlavor;
    const devLabel = dev.network?.hostname || dev.name || 'Device';
    const windowTitle = resolvedOs === 'host-cmd'
      ? `Command Prompt -- ${devLabel}`
      : resolvedOs === 'mikrotik'
        ? `admin@${devLabel} -- MikroTik RouterOS`
        : `Console tty0 -- ${devLabel} -- Cisco IOS`;

    hostEl.innerHTML = `
      <div class="pt-terminal-shell" data-terminal-device="${escapeHtml(dev.id)}" data-terminal-os="${escapeHtml(resolvedOs)}">
        <div class="pt-terminal-titlebar">
          <div class="pt-term-title-left">
            <div class="pt-term-window-dots" aria-hidden="true">
              <span class="pt-term-dot is-red"></span>
              <span class="pt-term-dot is-amber"></span>
              <span class="pt-term-dot is-green"></span>
            </div>
            <span id="pt-term-window-title" class="pt-term-window-title">${escapeHtml(windowTitle)}</span>
          </div>
          <div class="pt-term-title-actions">
            <select id="pt-term-flavor-select" class="pt-term-os-select" title="Mode Sintaks Terminal">
              <option value="auto" ${activeFlavor === 'auto' ? 'selected' : ''}>Auto OS</option>
              <option value="mikrotik" ${activeFlavor === 'mikrotik' ? 'selected' : ''}>MikroTik ROS</option>
              <option value="cisco" ${activeFlavor === 'cisco' ? 'selected' : ''}>Cisco IOS</option>
              <option value="host-cmd" ${activeFlavor === 'host-cmd' ? 'selected' : ''}>Host CMD</option>
            </select>
            <button type="button" id="pt-term-copy-btn" class="pt-term-chrome-btn" title="Salin seluruh output terminal">${uiIcon('copy', 11)}<span>Copy</span></button>
            <button type="button" id="pt-term-help-btn" class="pt-term-chrome-btn" title="Tampilkan Daftar Perintah (?)">?</button>
            <button type="button" id="pt-term-clear-btn" class="pt-term-chrome-btn" title="Bersihkan Layar (Ctrl+L)">Clear</button>
          </div>
        </div>

        <div id="pt-term-screen" class="pt-terminal-screen" tabindex="-1">
          <div id="pt-term-history" class="pt-terminal-history"></div>
          <div id="pt-term-live-line" class="pt-terminal-live-line">
            <span id="pt-term-prompt" class="pt-terminal-prompt-prefix"></span><span class="pt-terminal-editor-wrap"><span id="pt-term-mirror-before" class="pt-terminal-mirror"></span><span id="pt-term-cursor" class="pt-terminal-cursor">&nbsp;</span><span id="pt-term-mirror-after" class="pt-terminal-mirror"></span><span id="pt-term-ghost" class="pt-terminal-ghost"></span><input id="pt-term-input" type="text" class="pt-terminal-hidden-input" autocorrect="off" autocapitalize="off" autocomplete="off" spellcheck="false" enterkeyhint="send" aria-label="Terminal command input"></span>
          </div>
        </div>

        <div class="pt-terminal-statusbar">
          <span id="pt-term-status-left" class="pt-term-status-left">READY</span>
          <span class="pt-term-status-shortcuts">Tab: Complete | Up/Down: History | Ctrl+C: Stop | Ctrl+L: Clear</span>
        </div>
      </div>
    `;

    this._syncTerminalScreen();

    const shellEl = hostEl.querySelector('.pt-terminal-shell');
    const screenEl = hostEl.querySelector('#pt-term-screen');
    const inputEl = hostEl.querySelector('#pt-term-input');
    const flavorSel = hostEl.querySelector('#pt-term-flavor-select');
    const copyBtn = hostEl.querySelector('#pt-term-copy-btn');

    const focusInput = () => {
      inputEl?.focus?.();
      this._syncTerminalCursorMirror();
    };

    // Click anywhere inside console viewport to focus inline cursor (unless user highlighted text to copy)
    screenEl?.addEventListener('click', () => {
      const sel = typeof window !== 'undefined' ? window.getSelection?.()?.toString?.() : '';
      if (!sel) focusInput();
    });

    flavorSel?.addEventListener('change', (ev) => {
      this.terminalEngine.setFlavor(dev.id, ev.target.value || 'auto');
      this.render();
    });

    copyBtn?.addEventListener('click', () => {
      const lines = (this.terminalEngine.getSession(dev.id)?.bufferLines || []).map((l) =>
        l.type === 'input' ? `${l.prompt || ''}${l.text}` : l.text
      ).join('\n');
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(lines).catch(() => {});
      }
      const lbl = copyBtn.querySelector('span');
      if (lbl) {
        lbl.textContent = 'Copied';
        setTimeout(() => { lbl.textContent = 'Copy'; }, 1200);
      }
      focusInput();
    });

    hostEl.querySelector('#pt-term-clear-btn')?.addEventListener('click', () => {
      this.terminalEngine.clear(dev.id);
      this._syncTerminalCursorMirror();
      focusInput();
    });

    hostEl.querySelector('#pt-term-help-btn')?.addEventListener('click', () => {
      this.terminalEngine.showInlineHelp(dev.id, inputEl?.value || '');
      focusInput();
    });

    inputEl?.addEventListener('focus', () => {
      shellEl?.classList?.add('is-focused');
      this._syncTerminalCursorMirror();
    });
    inputEl?.addEventListener('blur', () => {
      shellEl?.classList?.remove('is-focused');
    });

    ['input', 'keyup', 'click', 'select'].forEach((evtName) => {
      inputEl?.addEventListener(evtName, () => this._syncTerminalCursorMirror());
    });

    inputEl?.addEventListener('keydown', (ev) => {
      const key = String(ev.key || '');
      if ((ev.ctrlKey || ev.metaKey) && key.toLowerCase() === 'c') {
        const sel = typeof window !== 'undefined' ? window.getSelection?.()?.toString?.() : '';
        if (!sel) {
          ev.preventDefault();
          const draft = inputEl.value || '';
          inputEl.value = '';
          this.terminalEngine.interrupt(dev.id, draft);
          this._syncTerminalCursorMirror();
        }
        return;
      }
      if ((ev.ctrlKey || ev.metaKey) && key.toLowerCase() === 'l') {
        ev.preventDefault();
        this.terminalEngine.clear(dev.id);
        this._syncTerminalCursorMirror();
        return;
      }
      if (key === 'Enter') {
        ev.preventDefault();
        const cmd = inputEl.value || '';
        inputEl.value = '';
        this._syncTerminalCursorMirror();
        this.terminalEngine.executeInteractive(dev.id, cmd);
        focusInput();
        return;
      }
      if (key === 'Tab') {
        ev.preventDefault();
        const cur = inputEl.value || '';
        const res = this.terminalEngine.complete(dev.id, cur);
        if (res?.completed && res.completed !== cur) {
          inputEl.value = res.completed;
          const endPos = res.completed.length;
          inputEl.setSelectionRange?.(endPos, endPos);
        } else if (res?.suggestions?.length > 1) {
          this.terminalEngine.showTabCandidates(dev.id, cur, res.suggestions);
        }
        this._syncTerminalCursorMirror();
        return;
      }
      if (key === 'ArrowRight') {
        const cur = inputEl.value || '';
        const caret = typeof inputEl.selectionStart === 'number' ? inputEl.selectionStart : cur.length;
        if (cur.length > 0 && caret === cur.length) {
          const ghostEl = this._getHostRoot()?.querySelector('#pt-term-ghost');
          const ghostText = ghostEl?.textContent || '';
          if (ghostText) {
            ev.preventDefault();
            inputEl.value = `${cur}${ghostText}`;
            const endPos = inputEl.value.length;
            inputEl.setSelectionRange?.(endPos, endPos);
            this._syncTerminalCursorMirror();
            return;
          }
        }
      }
      if (key === 'ArrowUp' || key === 'ArrowDown') {
        ev.preventDefault();
        const recalled = this.terminalEngine.navigateHistory(dev.id, key === 'ArrowUp' ? -1 : 1);
        inputEl.value = recalled;
        const endPos = recalled.length;
        inputEl.setSelectionRange?.(endPos, endPos);
        this._syncTerminalCursorMirror();
        return;
      }
      if (key === '?' && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
        const cur = inputEl.value || '';
        const ses = this.terminalEngine.getSession(dev.id);
        const curOs = ses.flavorOverride === 'auto' ? ses.osType : ses.flavorOverride;
        if ((curOs === 'cisco' || curOs === 'mikrotik') && !cur.includes('"')) {
          ev.preventDefault();
          this.terminalEngine.showInlineHelp(dev.id, cur);
        }
      }
    });

    shellEl?.classList?.add('is-focused');
    focusInput();
  }

  _formatTerminalLineHtml(line, osType = 'cisco') {
    if (!line) return '';
    if (line.type === 'banner') {
      return `<div class="pt-term-line pt-term-banner">${escapeHtml(line.text || '')}</div>`;
    }
    if (line.type === 'input') {
      const promptCls = osType === 'mikrotik'
        ? 'pt-term-prompt-mt'
        : (osType === 'host-cmd' ? 'pt-term-prompt-cmd' : 'pt-term-prompt-cs');
      return `<div class="pt-term-line"><span class="pt-terminal-line-prompt ${promptCls}">${escapeHtml(line.prompt || '')}</span><span class="pt-term-entered-cmd">${escapeHtml(line.text || '')}</span></div>`;
    }
    if (line.type === 'error') {
      return `<div class="pt-term-line pt-terminal-line-error">${escapeHtml(line.text || '')}</div>`;
    }

    let safe = escapeHtml(line.text || '');
    safe = safe.replace(
      /\b(\d{1,3}(?:\.\d{1,3}){3}(?:\/\d{1,2})?)\b/g,
      '<span class="pt-term-kw-ip">$1</span>'
    );
    safe = safe.replace(
      /\b(Reply from|REACHABLE|Media Connected|0% loss|Success rate is 100|UP)\b/g,
      '<span class="pt-term-kw-ok">$1</span>'
    );
    safe = safe.replace(
      /\b(Request timed out|unreachable|100% loss|Disabled|DOWN|administratively down|FAILED)\b/gi,
      '<span class="pt-term-kw-err">$1</span>'
    );
    return `<div class="pt-term-line pt-term-output">${safe}</div>`;
  }

  _syncTerminalCursorMirror() {
    const hostRoot = this._getHostRoot();
    if (!hostRoot || !this.activeDeviceId || !this.terminalEngine) return;
    const inputEl = hostRoot.querySelector('#pt-term-input');
    const beforeEl = hostRoot.querySelector('#pt-term-mirror-before');
    const cursorEl = hostRoot.querySelector('#pt-term-cursor');
    const afterEl = hostRoot.querySelector('#pt-term-mirror-after');
    const ghostEl = hostRoot.querySelector('#pt-term-ghost');
    if (!inputEl || !beforeEl || !cursorEl || !afterEl) return;

    const val = String(inputEl.value || '');
    const caret = typeof inputEl.selectionStart === 'number'
      ? Math.max(0, Math.min(val.length, inputEl.selectionStart))
      : val.length;

    beforeEl.textContent = val.slice(0, caret);
    cursorEl.textContent = caret < val.length ? val[caret] : '\u00a0';
    cursorEl.classList?.toggle('is-char', caret < val.length);
    afterEl.textContent = caret < val.length ? val.slice(caret + 1) : '';

    if (ghostEl) {
      if (val.trim().length > 0 && caret === val.length) {
        const comp = this.terminalEngine.complete(this.activeDeviceId, val);
        const completed = String(comp?.completed || '');
        if (completed.toLowerCase().startsWith(val.toLowerCase()) && completed.length > val.length) {
          ghostEl.textContent = completed.slice(val.length);
        } else {
          ghostEl.textContent = '';
        }
      } else {
        ghostEl.textContent = '';
      }
    }
  }

  _syncTerminalScreen() {
    const hostRoot = this._getHostRoot();
    if (!hostRoot || !this.activeDeviceId || !this.terminalEngine) return;
    const screen = hostRoot.querySelector('#pt-term-screen');
    const historyEl = hostRoot.querySelector('#pt-term-history');
    const liveLineEl = hostRoot.querySelector('#pt-term-live-line');
    const promptEl = hostRoot.querySelector('#pt-term-prompt');
    const statusLeftEl = hostRoot.querySelector('#pt-term-status-left');

    const session = this.terminalEngine.getSession(this.activeDeviceId);
    const resolvedOs = session.flavorOverride === 'auto' ? session.osType : session.flavorOverride;
    const streaming = this.terminalEngine.isStreaming(this.activeDeviceId);
    const dev = this.deviceManager?.getDeviceById?.(this.activeDeviceId);
    const isOffline = dev?.status === 'offline';

    if (promptEl) {
      promptEl.textContent = this.terminalEngine.getPrompt(this.activeDeviceId);
      promptEl.className = `pt-terminal-prompt-prefix ${
        resolvedOs === 'mikrotik'
          ? 'pt-term-prompt-mt'
          : (resolvedOs === 'host-cmd' ? 'pt-term-prompt-cmd' : 'pt-term-prompt-cs')
      }`;
    }

    if (liveLineEl?.style) {
      liveLineEl.style.display = streaming ? 'none' : 'flex';
    }

    if (statusLeftEl) {
      const ipInfo = dev?.network?.ip || 'No IP';
      if (isOffline) {
        statusLeftEl.innerHTML = `<span class="pt-term-status-dot is-off"></span><span>POWER OFF -- Nyalakan perangkat di tab Physical</span>`;
      } else if (streaming) {
        statusLeftEl.innerHTML = `<span class="pt-term-status-dot is-run"></span><span>RUNNING: ${escapeHtml(session.activeStream?.cmd || 'command')} (Tekan Ctrl+C untuk berhenti)</span>`;
      } else {
        statusLeftEl.innerHTML = `<span class="pt-term-status-dot is-ready"></span><span>CONNECTED &bull; ${escapeHtml(resolvedOs.toUpperCase())} &bull; ${escapeHtml(ipInfo)}</span>`;
      }
    }

    if (historyEl) {
      historyEl.innerHTML = (session.bufferLines || [])
        .map((line) => this._formatTerminalLineHtml(line, resolvedOs))
        .join('');
    }
    if (screen) {
      screen.scrollTop = screen.scrollHeight;
    }
    this._syncTerminalCursorMirror();
  }

  _renderDesktopTab(hostEl, dev) {
    const hasWifi = this._hasWirelessPort(dev);
    if (this.desktopApp === 'wireless' && !hasWifi) this.desktopApp = 'ipconfig';
    hostEl.innerHTML = `
      <div class="pt-desktop-launcher">
        <button type="button" class="pt-desktop-app-btn ${this.desktopApp === 'ipconfig' ? 'active' : ''}" data-pt-desktop-app="ipconfig">
          ${uiIcon('sliders', 18)}
          <span>IP Configuration</span>
        </button>
        <button type="button" class="pt-desktop-app-btn ${this.desktopApp === 'browser' ? 'active' : ''}" data-pt-desktop-app="browser">
          ${uiIcon('globe', 18)}
          <span>Web Browser</span>
        </button>
        ${hasWifi ? `
          <button type="button" class="pt-desktop-app-btn ${this.desktopApp === 'wireless' ? 'active' : ''}" data-pt-desktop-app="wireless">
            ${uiIcon('wifi', 18)}
            <span>PC Wireless</span>
          </button>
        ` : ''}
        <button type="button" class="pt-desktop-app-btn ${this.desktopApp === 'cmd' ? 'active' : ''}" data-pt-desktop-app="cmd">
          ${uiIcon('terminal', 18)}
          <span>Command Prompt</span>
        </button>
        <button type="button" class="pt-desktop-app-btn ${this.desktopApp === 'ping' ? 'active' : ''}" data-pt-desktop-app="ping">
          ${uiIcon('mail', 18)}
          <span>Quick Ping PDU</span>
        </button>
      </div>
      <div id="pt-desktop-app-host"></div>
    `;

    hostEl.querySelectorAll('[data-pt-desktop-app]')?.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.desktopApp = btn.getAttribute('data-pt-desktop-app') || 'ipconfig';
        this.render();
      });
    });

    const appHost = hostEl.querySelector('#pt-desktop-app-host');
    if (this.desktopApp === 'cmd') {
      this.renderTerminalMount(appHost, dev, { forceFlavor: 'host-cmd' });
      return;
    }

    if (this.desktopApp === 'wireless' && hasWifi) {
      const pState = this._getPhoneState(dev.id);
      const allDevs = this.deviceManager?.getAllDevices?.() || [];
      const aps = allDevs.filter((d) => d && d.id !== dev.id && isApDevice(d));
      const devCables = this.cableManager?.getConnectionsByDeviceId?.(dev.id) || [];
      const wifiLink = devCables.find((c) => c && (String(c.cableCategory || '').toLowerCase() === 'wireless-link' || c.type === 'wireless')) || null;
      const connectedApId = wifiLink ? (wifiLink.source === dev.id ? wifiLink.destination : wifiLink.source) : '';
      const connectedAp = connectedApId ? this.deviceManager?.getDeviceById?.(connectedApId) : null;
      const connectedSsid = connectedAp?.network?.wireless?.ssid || connectedAp?.wirelessCoverage?.ssid || dev.network?.wifi?.ssid || connectedAp?.name || '';

      appHost.innerHTML = `
        <div class="pt-dw-card">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <div>
              <strong style="font-size:12.5px;">PC Wireless (Wi-Fi wlan0)</strong>
              <div style="font-size:11px;color:var(--text-muted);">
                Status: <strong style="color:${connectedAp ? '#16a34a' : 'var(--text-muted)'};">${connectedAp ? `Terhubung ke "${escapeHtml(connectedSsid)}" (${escapeHtml(connectedAp.name)})` : 'Belum terhubung ke Access Point'}</strong>
              </div>
            </div>
            ${connectedAp ? `<button type="button" id="pt-pc-wifi-disc" class="btn btn-secondary btn-sm">Putuskan Wi-Fi</button>` : ''}
          </div>
          ${pState.toast ? `<div style="font-size:11px;padding:6px 8px;border-radius:6px;background:var(--bg-secondary);border:1px solid var(--border-color);">${escapeHtml(pState.toast)}</div>` : ''}
          <label class="pt-dw-field">
            <span>Password WPA2 (isi jika Access Point terkunci)</span>
            <input type="text" id="pt-pc-wifi-pass" value="${escapeHtml(dev.network?.wifi?.password || '')}" placeholder="Kosongkan jika AP Open">
          </label>
          <div style="display:flex;flex-direction:column;gap:6px;">
            ${aps.length > 0 ? aps.map((ap) => {
              const apW = ap.network?.wireless || {};
              const ssid = apW.ssid || ap.wirelessCoverage?.ssid || ap.name;
              const isWpa2 = apW.security === 'wpa2' && Boolean(apW.password);
              const isLinked = connectedApId === ap.id;
              return `
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 9px;border-radius:7px;background:var(--bg-secondary);border:1px solid var(--border-color);font-size:11.5px;">
                  <div>
                    <strong>${escapeHtml(ssid)}</strong>
                    <span style="font-size:10px;color:var(--text-muted);margin-left:6px;">${escapeHtml(ap.name)} &bull; ${isWpa2 ? 'WPA2-PSK' : 'Open'} &bull; Ch ${Number(apW.channel || 6)}</span>
                  </div>
                  ${isLinked
                    ? `<span style="color:#16a34a;font-weight:700;font-size:11px;">Terhubung</span>`
                    : `<button type="button" class="btn btn-primary btn-sm" data-pc-wifi-ap="${escapeHtml(ap.id)}">Hubungkan</button>`}
                </div>
              `;
            }).join('') : '<div style="font-size:11px;color:var(--text-muted);">Belum ada Access Point (Wi-Fi) di kanvas topologi.</div>'}
          </div>
        </div>
      `;

      appHost.querySelector('#pt-pc-wifi-disc')?.addEventListener('click', () => {
        this.simulator?.disconnectWirelessClient?.(dev.id);
        pState.toast = 'Koneksi Wi-Fi diputuskan.';
        this.render();
      });
      appHost.querySelectorAll('[data-pc-wifi-ap]')?.forEach((btn) => {
        btn.addEventListener('click', () => {
          const apId = btn.getAttribute('data-pc-wifi-ap');
          const password = appHost.querySelector('#pt-pc-wifi-pass')?.value || '';
          const res = this.simulator?.connectWirelessClient?.(dev.id, apId, {
            password,
            autoDhcp: dev.network?.connectionMode === 'dhcp'
          });
          pState.toast = res?.ok
            ? `${res.reason}${res.dhcpResult?.success ? ` IP DHCP: ${res.dhcpResult.lease?.ip}` : ''}`
            : (res?.reason || 'Gagal terhubung ke Access Point.');
          this.render();
        });
      });
      return;
    }

    if (this.desktopApp === 'browser') {
      const pState = this._getPhoneState(dev.id);
      const webRes = pState.lastWebRes;
      const curUrl = pState.url || 'www.sekolah.local';
      const safePageText = webRes?.pageHtml
        ? String(webRes.pageHtml).replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
        : '';
      appHost.innerHTML = `
        <div class="pt-dw-card">
          <div style="display:flex;align-items:center;gap:6px;">
            <span style="color:var(--accent-blue);">${uiIcon('globe', 14)}</span>
            <input type="text" id="pt-desk-web-url" value="${escapeHtml(curUrl)}" placeholder="http://www.sekolah.local atau www.internet.sim" style="flex:1;padding:6px 9px;border-radius:6px;border:1px solid var(--border-color);background:var(--bg-secondary);color:var(--text-primary);font-size:12px;font-family:var(--font-mono);">
            <button type="button" id="pt-desk-web-go" class="btn btn-primary btn-sm">Buka</button>
          </div>
          <div id="pt-desk-web-out" style="padding:10px;border-radius:8px;border:1px solid var(--border-color);background:var(--bg-secondary);font-size:11.5px;line-height:1.45;">
            ${webRes
              ? (webRes.success
                ? `<div style="color:#16a34a;font-weight:700;margin-bottom:4px;">200 OK &bull; ${escapeHtml(webRes.pageTitle || webRes.host)}</div>
                   <div><strong>Resolved IP:</strong> ${escapeHtml(webRes.resolvedIp)} &bull; <strong>DNS:</strong> ${escapeHtml(webRes.dnsServer || '-')} &bull; <strong>Latensi:</strong> ${escapeHtml(String(webRes.latencyMs ?? '-'))} ms &bull; <strong>Media:</strong> ${escapeHtml(webRes.transportLabel || 'RJ45 LAN')}</div>
                   <div style="color:var(--text-muted);margin-top:3px;">${escapeHtml(webRes.pageSubtitle || '')}</div>
                   ${safePageText ? `<div style="margin-top:8px;padding:8px 10px;border-radius:6px;background:var(--bg-primary);border:1px solid var(--border-color);color:var(--text-primary);">${escapeHtml(safePageText)}</div>` : ''}`
                : `<div style="color:#dc2626;font-weight:700;margin-bottom:4px;">${escapeHtml(webRes.code || 'ERR')} &bull; ${escapeHtml(webRes.title || 'Gagal Membuka Situs')}</div>
                   <div>${escapeHtml(webRes.reason || '')}</div>`)
              : '<span style="color:var(--text-muted);">Ketik alamat domain (mis. www.sekolah.local, www.internet.sim) atau IP server lalu klik <strong>Buka</strong>.</span>'}
          </div>
        </div>
      `;
      const goDesktopWeb = () => {
        const val = appHost.querySelector('#pt-desk-web-url')?.value?.trim() || '';
        pState.url = val;
        const res = this.simulator?.simulateWebRequest?.(dev.id, val);
        pState.lastWebRes = res || null;
        if (res?.pingResult) {
          this.getJobsheetEngine?.()?.recordPingResult?.(res.pingResult);
          eventBus.emit('topology:pdu-dispatched', { sourceId: dev.id, result: res.pingResult });
        }
        if (res) {
          this.getJobsheetEngine?.()?.recordWebResult?.(res);
        }
        this.render();
      };
      appHost.querySelector('#pt-desk-web-go')?.addEventListener('click', goDesktopWeb);
      appHost.querySelector('#pt-desk-web-url')?.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') { ev.preventDefault(); goDesktopWeb(); }
      });
      return;
    }

    if (this.desktopApp === 'ping') {
      const others = (this.deviceManager?.getAllDevices?.() || []).filter((d) => d.id !== dev.id);
      const opts = others.map((d) => `<option value="${escapeHtml(d.id)}">${escapeHtml(d.name)} (${escapeHtml(d.network?.ip || 'no IP')})</option>`).join('');
      appHost.innerHTML = `
        <div class="pt-dw-card">
          <div style="font-size:12.5px;font-weight:700;">Kirim Simple PDU / Ping dari ${escapeHtml(dev.name)}</div>
          <div class="pt-dw-grid">
            <label class="pt-dw-field">
              <span>Pilih Perangkat Tujuan</span>
              <select id="pt-desk-ping-target">${opts || '<option value="">(belum ada target lain)</option>'}</select>
            </label>
            <label class="pt-dw-field">
              <span>Atau Ketik IP Tujuan</span>
              <input type="text" id="pt-desk-ping-ip" placeholder="mis. 192.168.10.1">
            </label>
          </div>
          <div style="display:flex;justify-content:flex-end;">
            <button type="button" id="pt-desk-ping-run" class="btn btn-primary btn-sm">${uiIcon('play', 12)} Kirim Paket Ping</button>
          </div>
          <div id="pt-desk-ping-out" style="font-size:11.5px;color:var(--text-muted);">Pilih target lalu klik Kirim Paket Ping.</div>
        </div>
      `;

      appHost.querySelector('#pt-desk-ping-run')?.addEventListener('click', () => {
        const ipTyped = appHost.querySelector('#pt-desk-ping-ip')?.value?.trim();
        const selId = appHost.querySelector('#pt-desk-ping-target')?.value?.trim();
        const target = ipTyped || selId;
        const outEl = appHost.querySelector('#pt-desk-ping-out');
        if (!target) {
          if (outEl) outEl.textContent = 'Pilih perangkat atau masukkan IP tujuan terlebih dahulu.';
          return;
        }
        const res = this.simulator?.simulatePing?.(dev.id, target);
        if (res) {
          this.getJobsheetEngine?.()?.recordPingResult?.(res);
          eventBus.emit('topology:pdu-dispatched', { sourceId: dev.id, result: res });
          if (outEl) {
            outEl.innerHTML = res.success
              ? `<strong style="color:#16a34a;">BERHASIL:</strong> ${escapeHtml(res.summary)}`
              : `<strong style="color:#dc2626;">GAGAL:</strong> ${escapeHtml(res.reason || res.summary)}`;
          }
        }
      });
      return;
    }

    // Default: IP Configuration (DHCP vs Static)
    const isDhcp = dev.network?.connectionMode === 'dhcp';
    const devPorts = this.simulator?.getDevicePortList?.(dev) || [];
    const primaryPort = devPorts[0]?.name || 'eth0';
    const primaryPortType = String(devPorts[0]?.type || 'rj45').toUpperCase();
    const primaryPortSpeed = devPorts[0]?.speed || '1G';
    const devCables = this.cableManager?.getConnectionsByDeviceId?.(dev.id) || [];
    const linkedEth = devCables.find((c) => c && c.status !== 'damaged' && c.status !== 'inactive' && (
      (c.source === dev.id && c.details?.portSource === primaryPort) ||
      (c.destination === dev.id && c.details?.portDestination === primaryPort)
    )) || null;
    appHost.innerHTML = `
      <div class="pt-dw-card">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
          <strong style="font-size:12.5px;display:inline-flex;align-items:center;gap:6px;">
            ${uiIcon('ethernet-port', 14)}
            <span>IP Configuration (${escapeHtml(primaryPort)} &bull; ${escapeHtml(primaryPortType)} ${escapeHtml(primaryPortSpeed)})</span>
          </strong>
          <div style="display:flex;align-items:center;gap:12px;font-size:12px;font-weight:600;">
            <span style="font-size:10.5px;padding:2px 7px;border-radius:99px;background:${linkedEth ? 'rgba(34,197,94,0.16)' : 'rgba(148,163,184,0.2)'};color:${linkedEth ? '#15803d' : 'var(--text-muted)'};">
              ${linkedEth ? 'Link UP (Tersambung)' : 'Kabel Belum Tercolok'}
            </span>
            <label style="display:inline-flex;align-items:center;gap:4px;cursor:pointer;">
              <input type="radio" name="pt-desk-ipmode" value="dhcp" ${isDhcp ? 'checked' : ''} style="accent-color:var(--accent-blue);"> DHCP
            </label>
            <label style="display:inline-flex;align-items:center;gap:4px;cursor:pointer;">
              <input type="radio" name="pt-desk-ipmode" value="static" ${!isDhcp ? 'checked' : ''} style="accent-color:var(--accent-blue);"> Static
            </label>
          </div>
        </div>
        <div class="pt-dw-grid">
          <label class="pt-dw-field">
            <span>IPv4 Address</span>
            <input type="text" id="pt-desk-ip" value="${escapeHtml(dev.network?.ip || '')}" ${isDhcp ? 'readonly' : ''} placeholder="192.168.10.10">
          </label>
          <label class="pt-dw-field">
            <span>Subnet Mask</span>
            <input type="text" id="pt-desk-mask" value="${escapeHtml(dev.network?.subnet || '255.255.255.0')}" ${isDhcp ? 'readonly' : ''}>
          </label>
          <label class="pt-dw-field">
            <span>Default Gateway</span>
            <input type="text" id="pt-desk-gw" value="${escapeHtml(dev.network?.gateway || '')}" ${isDhcp ? 'readonly' : ''} placeholder="192.168.10.1">
          </label>
          <label class="pt-dw-field">
            <span>DNS Server</span>
            <input type="text" id="pt-desk-dns" value="${escapeHtml(dev.network?.dns || '')}" ${isDhcp ? 'readonly' : ''} placeholder="8.8.8.8">
          </label>
        </div>
        <div id="pt-desk-dhcp-status" style="font-size:11px;color:var(--text-muted);"></div>
        <div style="display:flex;justify-content:flex-end;gap:8px;">
          <button type="button" id="pt-desk-dhcp-renew" class="btn btn-secondary btn-sm">${uiIcon('refresh-cw', 12)} Minta DHCP</button>
          <button type="button" id="pt-desk-ip-save" class="btn btn-primary btn-sm">${uiIcon('save', 12)} Simpan IP Static</button>
        </div>
      </div>
    `;

    const requestDhcp = () => {
      const lease = this.simulator?.requestDhcpLease?.(dev.id, primaryPort);
      const statusEl = appHost.querySelector('#pt-desk-dhcp-status');
      if (statusEl) {
        statusEl.innerHTML = lease?.success
          ? `<span style="color:#16a34a;font-weight:700;">DHCP Request Successful:</span> ${escapeHtml(lease.lease?.ip || lease.leasedIp || '')}`
          : `<span style="color:#dc2626;font-weight:700;">DHCP Failed:</span> ${escapeHtml((lease?.steps || []).slice(-1)[0] || lease?.reason || 'Server DHCP tidak ditemukan')}`;
      }
      if (lease?.success) this.render();
    };

    appHost.querySelectorAll('input[name="pt-desk-ipmode"]')?.forEach((radio) => {
      radio.addEventListener('change', (ev) => {
        const mode = ev.target.value === 'dhcp' ? 'dhcp' : 'static';
        this.deviceManager?.updateDevice?.(dev.id, { network: { connectionMode: mode } });
        if (mode === 'dhcp') requestDhcp();
        else this.render();
      });
    });

    appHost.querySelector('#pt-desk-dhcp-renew')?.addEventListener('click', requestDhcp);

    appHost.querySelector('#pt-desk-ip-save')?.addEventListener('click', () => {
      const ip = appHost.querySelector('#pt-desk-ip')?.value?.trim() || '';
      const subnet = appHost.querySelector('#pt-desk-mask')?.value?.trim() || '255.255.255.0';
      const gateway = appHost.querySelector('#pt-desk-gw')?.value?.trim() || '';
      const dns = appHost.querySelector('#pt-desk-dns')?.value?.trim() || '';
      this.deviceManager?.updateDevice?.(dev.id, {
        network: { ip, subnet, gateway, dns, connectionMode: 'static' }
      });
      this.simulator?.setInterfaceConfig?.(dev.id, primaryPort, {
        ip,
        subnet,
        status: 'up',
        dhcpClient: false
      });
      this.render();
    });
  }

  /**
   * Render realistic Touchscreen Smartphone Hardware Frame + LCD Simulator.
   * Replaces Desktop/Config/CLI tabs for Smartphone devices with native phone UX:
   * - Hardware & on-screen Power ON/OFF toggle (controls device.status online/offline)
   * - Wi-Fi & IP Settings (DHCP/Static, IPv4, Subnet, Gateway, DNS, VLAN)
   * - Mobile Web Browser (real DNS & HTTP reachability test against topology devices)
   * - Quick Mobile Ping & Device Info
   */
  _renderSmartphoneWindow(card, dev) {
    const pState = this._getPhoneState(dev.id);
    const isPowerOn = dev.status !== 'offline';
    const devPorts = this.simulator?.getDevicePortList?.(dev) || [];
    const wifiPort = devPorts.find((p) => String(p?.type || '').toLowerCase() === 'wireless' || /^wlan/i.test(p?.name || ''))?.name || 'wlan0';
    const cellPort = devPorts.find((p) => String(p?.type || '').toLowerCase() === 'cellular' || /^cell/i.test(p?.name || ''))?.name || 'cell0';
    const wifiIfCfg = this.simulator?.getEffectiveInterfaceConfig?.(dev, wifiPort) || {};
    const cellIfCfg = this.simulator?.getEffectiveInterfaceConfig?.(dev, cellPort) || {};
    const wifiEnabled = wifiIfCfg.status !== 'down';
    const cellularEnabled = cellIfCfg.status !== 'down' && dev.network?.cellularEnabled !== false;
    const cellularMode = dev.network?.cellularMode === '4g' ? '4g' : '5g';

    const cables = this.cableManager?.getConnectionsByDeviceId?.(dev.id) || [];
    const activeCables = cables.filter((c) => c && c.status !== 'damaged' && c.status !== 'inactive');
    const getPeer = (c) => {
      if (!c) return null;
      const pid = c.source === dev.id ? c.destination : c.source;
      return pid ? this.deviceManager?.getDeviceById?.(pid) : null;
    };
    const wifiLink = activeCables.find((c) => {
      const bp = c.source === dev.id ? c.details?.portSource : c.details?.portDestination;
      return c.cableCategory === 'wireless-link' || c.type === 'wireless' || bp === wifiPort;
    }) || null;
    const cellLink = activeCables.find((c) => {
      const bp = c.source === dev.id ? c.details?.portSource : c.details?.portDestination;
      return c.cableCategory === 'cellular-5g' || c.cableCategory === 'cellular-4g' || c.type === 'cellular' || bp === cellPort;
    }) || null;

    const wifiPeer = getPeer(wifiLink);
    const cellPeer = getPeer(cellLink);
    const isWifiConnected = isPowerOn && wifiEnabled && Boolean(wifiLink) && (!wifiPeer || wifiPeer.status !== 'offline');
    const isCellConnected = isPowerOn && cellularEnabled && Boolean(cellLink) && (!cellPeer || cellPeer.status !== 'offline');
    const isAnyConnected = isWifiConnected || isCellConnected;
    const activeCellBadge = cellLink?.cableCategory === 'cellular-4g' || cellularMode === '4g' ? '4G' : '5G';
    const primaryPort = isCellConnected && !isWifiConnected ? cellPort : wifiPort;
    const ifCfg = isCellConnected && !isWifiConnected ? cellIfCfg : wifiIfCfg;

    const now = new Date();
    const clockStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const curIp = dev.network?.ip || ifCfg.ip || '';
    const isSidebar = this.mountMode === 'sidebar';
    const curScreen = pState.screen || 'home';

    card.innerHTML = `
      ${isSidebar ? `
        <div class="pt-dw-header is-sidebar-header">
          <div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1;">
            <button type="button" id="pt-dw-back-props-btn" class="pt-dw-back-btn" title="Kembali ke Panel Properti">
              ${uiIcon('chevron-left', 14)}
              <span>Properti</span>
            </button>
            <span style="width:9px;height:9px;border-radius:50%;background:${isPowerOn ? '#22c55e' : '#ef4444'};flex-shrink:0;"></span>
            <div style="min-width:0;flex:1;">
              <div style="font-size:12.5px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(dev.name)}</div>
              <div style="font-size:10.5px;color:var(--text-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">Smartphone &bull; ${escapeHtml(curIp || 'Tanpa IP')}</div>
            </div>
          </div>
          <div style="display:inline-flex;align-items:center;gap:4px;flex-shrink:0;">
            <button type="button" id="pt-dw-popout-btn" class="btn btn-icon btn-sm" title="Buka di Jendela Modal">${uiIcon('maximize-2', 13)}</button>
            <button type="button" id="pt-dw-close-btn" class="btn btn-icon btn-sm" title="Kembali ke Properti (Esc)">${uiIcon('x', 15)}</button>
          </div>
        </div>
      ` : ''}
      <div class="pt-phone-stage ${isSidebar ? 'is-sidebar-embedded' : ''}">
        ${isSidebar ? '' : `
          <button type="button" id="pt-dw-close-btn" class="pt-phone-close-fab" title="Tutup Layar Smartphone (Esc)">
            ${uiIcon('x', 15)}
          </button>
        `}

        <div class="pt-phone-chassis ${isPowerOn ? 'is-on' : 'is-off'}">
          <div class="pt-phone-vol-up" aria-hidden="true"></div>
          <div class="pt-phone-vol-down" aria-hidden="true"></div>

          <button type="button" id="pt-phone-hw-power" class="pt-phone-hw-power ${isPowerOn ? 'is-on' : 'is-off'}"
            title="${isPowerOn ? 'Tombol Power Fisik — Tekan untuk Mematikan HP' : 'Tombol Power Fisik — Tekan untuk Menyalakan HP'}">
            <span class="pt-phone-hw-power-bar"></span>
            <span class="pt-phone-hw-power-tag">
              <span class="pt-phone-hw-led"></span>
              <span>${isPowerOn ? 'POWER ON' : 'POWER OFF'}</span>
            </span>
          </button>

          <div class="pt-phone-bezel">
            <div class="pt-phone-notch" aria-hidden="true">
              <span class="pt-phone-speaker"></span>
              <span class="pt-phone-camera"></span>
            </div>

            <div id="pt-phone-lcd" class="pt-phone-lcd ${isPowerOn ? 'is-power-on' : 'is-power-off'}">
              ${isPowerOn ? `
                <div class="pt-phone-statusbar">
                  <span class="pt-phone-clock">${clockStr}</span>
                  <div class="pt-phone-status-right">
                    ${isCellConnected ? `
                      <span class="pt-phone-signal-pill is-linked" title="Seluler ${activeCellBadge} Terhubung (${escapeHtml(cellPeer?.name || 'Tower BTS')})">
                        ${uiIcon('radio', 11)}
                        <span>${activeCellBadge}</span>
                      </span>
                    ` : ''}
                    <span class="pt-phone-signal-pill ${isWifiConnected ? 'is-linked' : (isCellConnected ? 'is-muted' : 'is-unlinked')}" title="${isWifiConnected ? `Wi-Fi Terhubung (${escapeHtml(wifiPeer?.name || 'AP')})` : (isCellConnected ? `Aktif via ${activeCellBadge} BTS` : 'Tidak Ada Sinyal Wi-Fi / 4G-5G')}">
                      ${uiIcon(isWifiConnected ? 'wifi' : 'wifi-off', 11)}
                      <span>${isWifiConnected ? 'Wi-Fi' : (isCellConnected ? 'No Wi-Fi' : 'No Signal')}</span>
                    </span>
                    <span class="pt-phone-battery">${uiIcon('battery', 12)} 94%</span>
                    <button type="button" id="pt-phone-status-power" class="pt-phone-mini-power" title="Matikan Daya Smartphone (Power OFF)">
                      ${uiIcon('power', 11)}
                    </button>
                  </div>
                </div>
                <div id="pt-phone-screen-body" class="pt-phone-screen-body"></div>
                ${pState.toast ? `<div id="pt-phone-toast" class="pt-phone-toast">${escapeHtml(pState.toast)}</div>` : ''}
                <div class="pt-phone-navbar" role="navigation" aria-label="Navigasi Smartphone">
                  <button type="button" id="pt-phone-nav-back" class="pt-phone-nav-btn" title="Kembali ke Layar Utama" ${curScreen === 'home' ? 'disabled' : ''}>
                    ${uiIcon('chevron-left', 15)}
                  </button>
                  <button type="button" id="pt-phone-nav-home" class="pt-phone-nav-btn ${curScreen === 'home' ? 'active' : ''}" title="Beranda (Home)">
                    ${uiIcon('home', 14)}
                  </button>
                  <button type="button" id="pt-phone-nav-close" class="pt-phone-nav-btn" title="Tutup Smartphone">
                    ${uiIcon('x', 14)}
                  </button>
                </div>
              ` : `
                <div class="pt-phone-off-screen">
                  <div class="pt-phone-off-badge">${escapeHtml(dev.name || 'Smartphone Wi-Fi / 5G')}</div>
                  <button type="button" id="pt-phone-screen-power-on" class="pt-phone-off-power-btn" title="Nyalakan Daya Smartphone (Power ON)">
                    ${uiIcon('power', 28)}
                  </button>
                  <div class="pt-phone-off-title">Daya HP Mati</div>
                  <div class="pt-phone-off-sub">Power OFF &bull; Wi-Fi &amp; Sinyal 4G/5G nonaktif.<br>Tekan tombol <strong>Power</strong> di sisi kanan atau sentuh tombol di atas untuk menyalakan HP.</div>
                </div>
              `}
            </div>
          </div>
        </div>
      </div>
    `;

    const togglePower = () => {
      const nextStatus = isPowerOn ? 'offline' : 'online';
      pState.toast = nextStatus === 'online' ? 'Smartphone menyala (Power ON)' : '';
      this.deviceManager?.updateDevice?.(dev.id, { status: nextStatus });
      this.render();
    };

    card.querySelector('#pt-dw-close-btn')?.addEventListener('click', () => this.hide());
    card.querySelector('#pt-dw-back-props-btn')?.addEventListener('click', () => this.hide());
    card.querySelector('#pt-dw-popout-btn')?.addEventListener('click', () => {
      const targetId = this.activeDeviceId;
      const targetScreen = pState.screen || 'home';
      if (targetId) this.show(targetId, targetScreen);
    });
    card.querySelector('#pt-phone-hw-power')?.addEventListener('click', togglePower);
    card.querySelector('#pt-phone-status-power')?.addEventListener('click', togglePower);
    card.querySelector('#pt-phone-screen-power-on')?.addEventListener('click', togglePower);

    if (!isPowerOn) return;

    card.querySelector('#pt-phone-nav-back')?.addEventListener('click', () => {
      pState.screen = 'home';
      pState.toast = '';
      this.render();
      this._emitWindowState();
    });
    card.querySelector('#pt-phone-nav-home')?.addEventListener('click', () => {
      pState.screen = 'home';
      pState.toast = '';
      this.render();
      this._emitWindowState();
    });
    card.querySelector('#pt-phone-nav-close')?.addEventListener('click', () => this.hide());

    const screenBody = card.querySelector('#pt-phone-screen-body');
    if (!screenBody) return;
    const ctx = {
      pState, primaryPort, wifiPort, cellPort, ifCfg, wifiIfCfg, cellIfCfg,
      wifiEnabled, cellularEnabled, cellularMode, activeCellBadge,
      wifiLink, cellLink, wifiPeer, cellPeer, peerDev: wifiPeer || cellPeer,
      isWifiConnected, isCellConnected, isAnyConnected, curIp, togglePower
    };

    if (curScreen === 'settings') {
      this._renderPhoneSettingsScreen(screenBody, dev, ctx);
    } else if (curScreen === 'browser') {
      this._renderPhoneBrowserScreen(screenBody, dev, ctx);
    } else if (curScreen === 'ping') {
      this._renderPhonePingScreen(screenBody, dev, ctx);
    } else if (curScreen === 'about') {
      this._renderPhoneAboutScreen(screenBody, dev, ctx);
    } else {
      this._renderPhoneHomeScreen(screenBody, dev, ctx);
    }
  }

  _renderPhoneHomeScreen(hostEl, dev, ctx) {
    const { pState, wifiPeer, cellPeer, isWifiConnected, isCellConnected, isAnyConnected, activeCellBadge, curIp, togglePower } = ctx;
    const gw = dev.network?.gateway || '-';
    const dns = dev.network?.dns || '-';
    const modeLabel = dev.network?.connectionMode === 'dhcp' ? 'DHCP' : 'Statis';
    const connParts = [];
    if (isWifiConnected) connParts.push(`Wi-Fi (${wifiPeer?.name || 'AP'})`);
    if (isCellConnected) connParts.push(`${activeCellBadge} BTS (${cellPeer?.name || 'Tower BTS'})`);
    const connSummary = connParts.length > 0 ? connParts.join(' • ') : 'Belum terhubung Wi-Fi / Tower BTS';

    hostEl.innerHTML = `
      <div class="pt-phone-home">
        <div class="pt-phone-hero-card">
          <div class="pt-phone-hero-top">
            <div>
              <div class="pt-phone-hero-name">${escapeHtml(dev.name || 'Smartphone Wi-Fi / 5G')}</div>
              <div class="pt-phone-hero-sub">${escapeHtml(connSummary)}</div>
            </div>
            <span class="pt-phone-live-dot ${isAnyConnected ? 'is-on' : 'is-off'}"></span>
          </div>
          <div class="pt-phone-net-pills">
            <div class="pt-phone-net-row"><span>IP Address</span><strong>${escapeHtml(curIp || 'Belum diatur')}</strong></div>
            <div class="pt-phone-net-row"><span>Gateway / DNS</span><strong>${escapeHtml(gw)} / ${escapeHtml(dns)}</strong></div>
            <div class="pt-phone-net-row"><span>Mode / Seluler</span><strong>${modeLabel} &bull; ${activeCellBadge} Ready</strong></div>
          </div>
        </div>

        <div class="pt-phone-app-section-label">Aplikasi Smartphone</div>
        <div class="pt-phone-app-grid">
          <button type="button" class="pt-phone-app-tile" data-phone-app="settings">
            <span class="pt-phone-app-icon is-settings">${uiIcon('wifi', 20)}</span>
            <span class="pt-phone-app-label">Wi-Fi &amp; 4G/5G</span>
          </button>
          <button type="button" class="pt-phone-app-tile" data-phone-app="browser">
            <span class="pt-phone-app-icon is-browser">${uiIcon('globe', 20)}</span>
            <span class="pt-phone-app-label">Browser</span>
          </button>
          <button type="button" class="pt-phone-app-tile" data-phone-app="ping">
            <span class="pt-phone-app-icon is-ping">${uiIcon('activity', 20)}</span>
            <span class="pt-phone-app-label">Cek Ping</span>
          </button>
          <button type="button" class="pt-phone-app-tile" data-phone-app="about">
            <span class="pt-phone-app-icon is-about">${uiIcon('smartphone', 20)}</span>
            <span class="pt-phone-app-label">Info HP</span>
          </button>
        </div>

        <div class="pt-phone-home-footer">
          <button type="button" id="pt-phone-home-power-off" class="pt-phone-power-pill">
            ${uiIcon('power', 13)} <span>Matikan Daya HP (Power OFF)</span>
          </button>
        </div>
      </div>
    `;

    hostEl.querySelectorAll('[data-phone-app]')?.forEach((btn) => {
      btn.addEventListener('click', () => {
        pState.screen = btn.getAttribute('data-phone-app') || 'home';
        pState.toast = '';
        this.render();
      });
    });
    hostEl.querySelector('#pt-phone-home-power-off')?.addEventListener('click', togglePower);
  }

  _renderPhoneSettingsScreen(hostEl, dev, ctx) {
    const {
      pState, primaryPort, wifiPort, cellPort, ifCfg,
      wifiEnabled, cellularEnabled, cellularMode, activeCellBadge,
      wifiPeer, cellPeer, cellLink, isWifiConnected, isCellConnected
    } = ctx;
    const isDhcp = dev.network?.connectionMode === 'dhcp';
    const curIp = dev.network?.ip || ifCfg.ip || '';
    const curMask = dev.network?.subnet || ifCfg.subnet || '255.255.255.0';
    const curGw = dev.network?.gateway || '';
    const curDns = dev.network?.dns || '';
    const curVlan = Number(ifCfg.vlan || dev.network?.vlan || 1);
    const curApn = dev.network?.apn || 'internet.smkn1.id';
    const allDevices = this.deviceManager?.getAllDevices?.() || [];
    const availableBtsList = allDevices.filter((d) => d && d.id !== dev.id && String(d.type || '').toLowerCase() === 'bts');
    const availableWifiList = allDevices.filter((d) => {
      if (!d || d.id === dev.id) return false;
      const t = String(d.type || '').toLowerCase();
      if (t === 'smartphone' || t === 'bts') return false;
      const ports = this.simulator?.getDevicePortList?.(d) || d.ports || [];
      return ports.some((p) => String(p?.type || '').toLowerCase() === 'wireless' || /^wlan/i.test(p?.name || ''));
    });

    const wifiPickerHtml = availableWifiList.length > 0
      ? `
        <input type="text" id="pt-phone-wifi-pass" value="${escapeHtml(dev.network?.wifi?.password || '')}" placeholder="Password WPA2 (jika AP terkunci)"
          style="width:100%;padding:5px 8px;border-radius:7px;border:1px solid #cbd5e1;background:#ffffff;color:#0f172a;font-size:10.5px;margin-bottom:5px;">
        <div class="pt-phone-net-scan-list">${availableWifiList.map((ap) => {
        const linked = ctx.wifiPeer?.id === ap.id && Boolean(ctx.wifiLink);
        const apSsid = ap.network?.wireless?.ssid || ap.wirelessCoverage?.ssid || ap.name;
        const isWpa2 = ap.network?.wireless?.security === 'wpa2' && Boolean(ap.network?.wireless?.password);
        return `
          <div class="pt-phone-scan-row">
            <span class="pt-phone-scan-name">${uiIcon('wifi', 11)} ${escapeHtml(apSsid)}${isWpa2 ? ' (WPA2)' : ''}</span>
            ${linked
              ? `<button type="button" class="pt-phone-mini-btn is-danger" data-phone-disconnect-link="${escapeHtml(ctx.wifiLink.id)}">Putuskan</button>`
              : `<button type="button" class="pt-phone-mini-btn is-connect" data-phone-connect-wifi="${escapeHtml(ap.id)}">Hubungkan</button>`}
          </div>`;
      }).join('')}</div>`
      : `<div style="font-size:9.5px;color:#64748b;">Tambahkan Access Point / Router Wi-Fi di topologi untuk koneksi Wi-Fi.</div>`;

    const btsPickerHtml = availableBtsList.length > 0
      ? `<div class="pt-phone-net-scan-list">${availableBtsList.map((bts) => {
        const linked = ctx.cellPeer?.id === bts.id && Boolean(cellLink);
        return `
          <div class="pt-phone-scan-row">
            <span class="pt-phone-scan-name">${uiIcon('radio', 11)} ${escapeHtml(bts.name)}</span>
            ${linked
              ? `<button type="button" class="pt-phone-mini-btn is-danger" data-phone-disconnect-link="${escapeHtml(cellLink.id)}">Putuskan</button>`
              : `<button type="button" class="pt-phone-mini-btn is-connect" data-phone-connect-bts="${escapeHtml(bts.id)}">Hubungkan ${cellularMode.toUpperCase()}</button>`}
          </div>`;
      }).join('')}</div>`
      : `<div style="font-size:9.5px;color:#64748b;">Tambahkan perangkat <strong>Tower BTS 4G / 5G</strong> dari panel kiri untuk sinyal seluler.</div>`;

    hostEl.innerHTML = `
      <div class="pt-phone-app-screen">
        <div class="pt-phone-app-header">
          <button type="button" class="pt-phone-back-btn" data-phone-go-home="1">${uiIcon('chevron-left', 16)}</button>
          <div class="pt-phone-app-title">Wi-Fi, 4G/5G &amp; IP</div>
          <span class="pt-phone-header-chip">${isCellConnected ? activeCellBadge : 'Wi-Fi'}</span>
        </div>

        <div class="pt-phone-scroll-area">
          <div class="pt-phone-card">
            <div class="pt-phone-setting-row">
              <div>
                <div class="pt-phone-setting-title">Wi-Fi (${escapeHtml(wifiPort)})</div>
                <div class="pt-phone-setting-sub">${isWifiConnected ? `Tersambung ke ${escapeHtml(wifiPeer?.name || 'Access Point')}` : (wifiEnabled ? 'Pilih Access Point / Router di bawah' : 'Wi-Fi dimatikan')}</div>
              </div>
              <label class="pt-phone-switch" title="Aktifkan / Matikan Wi-Fi">
                <input type="checkbox" id="pt-phone-wifi-toggle" ${wifiEnabled ? 'checked' : ''}>
                <span class="pt-phone-switch-slider"></span>
              </label>
            </div>
            ${wifiPickerHtml}
          </div>

          <div class="pt-phone-card">
            <div class="pt-phone-setting-row">
              <div>
                <div class="pt-phone-setting-title">Data Seluler 4G / 5G (${escapeHtml(cellPort)})</div>
                <div class="pt-phone-setting-sub">${isCellConnected ? `${activeCellBadge} Aktif &bull; ${escapeHtml(cellPeer?.name || 'Tower BTS')}` : (cellularEnabled ? 'Pilih Tower BTS di bawah untuk sambungkan 4G/5G' : 'Data seluler dimatikan')}</div>
              </div>
              <label class="pt-phone-switch" title="Aktifkan / Matikan Data Seluler 4G/5G">
                <input type="checkbox" id="pt-phone-cell-toggle" ${cellularEnabled ? 'checked' : ''}>
                <span class="pt-phone-switch-slider"></span>
              </label>
            </div>
            <div class="pt-phone-seg" role="radiogroup" aria-label="Mode Jaringan Seluler">
              <button type="button" class="pt-phone-seg-btn ${cellularMode === '5g' ? 'active' : ''}" data-phone-cellmode="5g">5G NR (Cepat)</button>
              <button type="button" class="pt-phone-seg-btn ${cellularMode === '4g' ? 'active' : ''}" data-phone-cellmode="4g">4G LTE</button>
            </div>
            ${btsPickerHtml}
            <div style="font-size:9.5px;color:#64748b;">APN: <strong style="color:#0f172a;font-family:ui-monospace,Consolas,monospace;">${escapeHtml(curApn)}</strong> &bull; Nirkabel murni (tanpa port kabel LAN)</div>
          </div>

          <div class="pt-phone-card">
            <div class="pt-phone-section-mini">Mode Pengaturan IP (${escapeHtml(primaryPort)})</div>
            <div class="pt-phone-seg" role="radiogroup" aria-label="Mode IP Smartphone">
              <button type="button" class="pt-phone-seg-btn ${isDhcp ? 'active' : ''}" data-phone-ipmode="dhcp">DHCP (Otomatis)</button>
              <button type="button" class="pt-phone-seg-btn ${!isDhcp ? 'active' : ''}" data-phone-ipmode="static">Statis (Manual)</button>
            </div>

            ${isDhcp ? `
              <button type="button" id="pt-phone-dhcp-btn" class="pt-phone-action-btn is-secondary">
                ${uiIcon('refresh-cw', 13)} <span>Minta IP Otomatis (DHCP)</span>
              </button>
            ` : ''}

            ${pState.dhcpStatus ? `<div id="pt-phone-dhcp-status" class="pt-phone-info-note">${escapeHtml(pState.dhcpStatus)}</div>` : '<div id="pt-phone-dhcp-status" class="pt-phone-info-note hidden"></div>'}

            <div class="pt-phone-form-list">
              <label class="pt-phone-field">
                <span>Alamat IPv4</span>
                <input type="text" id="pt-phone-ip" value="${escapeHtml(curIp)}" ${isDhcp ? 'readonly' : ''} placeholder="192.168.10.25">
              </label>
              <label class="pt-phone-field">
                <span>Subnet Mask</span>
                <input type="text" id="pt-phone-mask" value="${escapeHtml(curMask)}" ${isDhcp ? 'readonly' : ''} placeholder="255.255.255.0">
              </label>
              <label class="pt-phone-field">
                <span>Default Gateway</span>
                <input type="text" id="pt-phone-gw" value="${escapeHtml(curGw)}" ${isDhcp ? 'readonly' : ''} placeholder="192.168.10.1">
              </label>
              <label class="pt-phone-field">
                <span>DNS Server</span>
                <input type="text" id="pt-phone-dns" value="${escapeHtml(curDns)}" ${isDhcp ? 'readonly' : ''} placeholder="8.8.8.8">
              </label>
              <label class="pt-phone-field">
                <span>VLAN ID</span>
                <input type="number" id="pt-phone-vlan" min="1" max="4094" value="${curVlan}">
              </label>
            </div>

            <button type="button" id="pt-phone-ip-save" class="pt-phone-action-btn is-primary">
              ${uiIcon('save', 13)} <span>Simpan Setelan IP</span>
            </button>
          </div>
        </div>
      </div>
    `;

    hostEl.querySelector('[data-phone-go-home]')?.addEventListener('click', () => {
      pState.screen = 'home';
      pState.toast = '';
      this.render();
    });

    hostEl.querySelector('#pt-phone-wifi-toggle')?.addEventListener('change', (ev) => {
      const nextUp = Boolean(ev.target.checked);
      pState.toast = nextUp ? 'Wi-Fi Smartphone diaktifkan' : 'Wi-Fi Smartphone dimatikan';
      this.simulator?.setInterfaceConfig?.(dev.id, wifiPort, { status: nextUp ? 'up' : 'down' });
      this.render();
    });

    hostEl.querySelector('#pt-phone-cell-toggle')?.addEventListener('change', (ev) => {
      const nextUp = Boolean(ev.target.checked);
      pState.toast = nextUp ? `Data Seluler ${cellularMode.toUpperCase()} diaktifkan` : 'Data Seluler dimatikan';
      this.deviceManager?.updateDevice?.(dev.id, { network: { cellularEnabled: nextUp } });
      this.simulator?.setInterfaceConfig?.(dev.id, cellPort, { status: nextUp ? 'up' : 'down' });
      this.render();
    });

    hostEl.querySelectorAll('[data-phone-cellmode]')?.forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextBand = btn.getAttribute('data-phone-cellmode') === '4g' ? '4g' : '5g';
        pState.toast = `Mode Seluler diubah ke ${nextBand === '5g' ? '5G NR' : '4G LTE'}`;
        this.deviceManager?.updateDevice?.(dev.id, { network: { cellularMode: nextBand } });
        if (cellLink?.id && this.cableManager?.updateConnection) {
          this.cableManager.updateConnection(cellLink.id, {
            cableCategory: nextBand === '4g' ? 'cellular-4g' : 'cellular-5g'
          });
        }
        this.render();
      });
    });

    // 1-Tap Connect Smartphone -> Wi-Fi AP / Router (supports WPA2 password & auto DHCP)
    hostEl.querySelectorAll('[data-phone-connect-wifi]')?.forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetId = btn.getAttribute('data-phone-connect-wifi');
        const password = hostEl.querySelector('#pt-phone-wifi-pass')?.value || '';
        const res = this.simulator?.connectWirelessClient?.(dev.id, targetId, {
          password,
          autoDhcp: dev.network?.connectionMode === 'dhcp'
        });
        pState.toast = res?.ok
          ? `${res.reason}${res.dhcpResult?.success ? ` (${res.dhcpResult.lease?.ip})` : ''}`
          : (res?.reason || 'Gagal terhubung ke Wi-Fi');
        this.render();
      });
    });

    // 1-Tap Connect Smartphone -> Tower BTS 4G / 5G
    hostEl.querySelectorAll('[data-phone-connect-bts]')?.forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetId = btn.getAttribute('data-phone-connect-bts');
        const bts = this.deviceManager?.getDeviceById?.(targetId);
        if (!bts || !this.cableManager) return;
        if (cellLink?.id) this.cableManager.deleteConnection?.(cellLink.id);
        const allCables = this.cableManager.getAllConnections?.() || [];
        const usedBts = new Set(allCables.filter((c) => c.source === bts.id || c.destination === bts.id).map((c) => (c.source === bts.id ? c.details?.portSource : c.details?.portDestination)));
        const btsCellPorts = (this.simulator?.getDevicePortList?.(bts) || bts.ports || []).filter((p) => String(p?.type || '').toLowerCase() === 'cellular' || /^cell/i.test(p?.name || ''));
        const dstPort = (btsCellPorts.find((p) => !usedBts.has(p.name)) || btsCellPorts[0])?.name || 'cell-5g-1';
        this.deviceManager?.updateDevice?.(dev.id, { network: { cellularEnabled: true } });
        this.simulator?.setInterfaceConfig?.(dev.id, cellPort, { status: 'up' });
        this.cableManager.addConnection({
          name: `${dev.name} (${cellPort}) <-> ${bts.name} (${dstPort})`,
          source: dev.id,
          destination: bts.id,
          type: 'cellular',
          cableCategory: cellularMode === '4g' ? 'cellular-4g' : 'cellular-5g',
          status: 'active',
          details: { portSource: cellPort, portDestination: dstPort }
        });
        pState.toast = `Terhubung ke ${bts.name} via ${cellularMode === '4g' ? '4G LTE' : '5G NR'}`;
        this.render();
      });
    });

    // 1-Tap Disconnect Wi-Fi or BTS link
    hostEl.querySelectorAll('[data-phone-disconnect-link]')?.forEach((btn) => {
      btn.addEventListener('click', () => {
        const cid = btn.getAttribute('data-phone-disconnect-link');
        if (cid) this.cableManager?.deleteConnection?.(cid);
        pState.toast = 'Koneksi nirkabel diputuskan';
        this.render();
      });
    });

    const runDhcp = () => {
      const lease = this.simulator?.requestDhcpLease?.(dev.id, primaryPort);
      if (lease?.success) {
        pState.dhcpStatus = `DHCP berhasil: IP ${lease.leasedIp || ''} (GW ${lease.gateway || '-'}, DNS ${lease.dns || '-'})`;
        pState.toast = `IP DHCP diterima: ${lease.leasedIp || ''}`;
      } else {
        pState.dhcpStatus = `DHCP gagal: ${(lease?.steps || []).slice(-1)[0] || 'Server DHCP tidak ditemukan'}`;
        pState.toast = 'Gagal meminta IP DHCP';
      }
      this.render();
    };

    hostEl.querySelectorAll('[data-phone-ipmode]')?.forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.getAttribute('data-phone-ipmode') === 'dhcp' ? 'dhcp' : 'static';
        pState.toast = '';
        this.deviceManager?.updateDevice?.(dev.id, { network: { connectionMode: mode } });
        if (mode === 'dhcp') runDhcp();
        else {
          pState.dhcpStatus = '';
          this.render();
        }
      });
    });

    hostEl.querySelector('#pt-phone-dhcp-btn')?.addEventListener('click', runDhcp);

    hostEl.querySelector('#pt-phone-ip-save')?.addEventListener('click', () => {
      const ip = hostEl.querySelector('#pt-phone-ip')?.value?.trim() || '';
      const subnet = hostEl.querySelector('#pt-phone-mask')?.value?.trim() || '255.255.255.0';
      const gateway = hostEl.querySelector('#pt-phone-gw')?.value?.trim() || '';
      const dns = hostEl.querySelector('#pt-phone-dns')?.value?.trim() || '';
      const vlan = Math.max(1, Math.min(4094, Number(hostEl.querySelector('#pt-phone-vlan')?.value || 1)));
      const nextMode = isDhcp && !ip ? 'dhcp' : 'static';
      pState.dhcpStatus = '';
      pState.toast = ip ? `IP ${ip} berhasil disimpan` : 'Pengaturan jaringan disimpan';
      this.deviceManager?.updateDevice?.(dev.id, {
        network: { ip, subnet, gateway, dns, vlan, connectionMode: nextMode }
      });
      this.simulator?.setInterfaceConfig?.(dev.id, wifiPort, {
        ip, subnet, vlan, status: wifiEnabled ? 'up' : 'down', dhcpClient: nextMode === 'dhcp'
      });
      this.simulator?.setInterfaceConfig?.(dev.id, cellPort, {
        ip, subnet, vlan, status: cellularEnabled ? 'up' : 'down', dhcpClient: nextMode === 'dhcp'
      });
      this.render();
    });
  }

  _renderPhoneBrowserScreen(hostEl, dev, ctx) {
    const { pState } = ctx;
    const allDevices = this.deviceManager?.getAllDevices?.() || [];
    const quickDomains = ['smkn1beringin.sch.id', 'google.com'];
    allDevices.forEach((d) => {
      if (!d || d.id === dev.id) return;
      const t = String(d.type || '').toLowerCase();
      if (d.network?.domain && !quickDomains.includes(d.network.domain)) {
        quickDomains.push(d.network.domain);
      } else if ((t === 'server' || t === 'router' || t === 'isp') && d.network?.ip && quickDomains.length < 5) {
        quickDomains.push(d.network.ip);
      }
    });

    const curUrl = pState.url || '';
    const webRes = pState.lastWebRes;

    let viewportHtml = `
      <div class="pt-phone-browser-start">
        <div class="pt-phone-browser-logo">${uiIcon('globe', 26)}</div>
        <div class="pt-phone-browser-welcome">Browser Smartphone</div>
        <div class="pt-phone-browser-hint">Ketik alamat domain (contoh: <strong>smkn1beringin.sch.id</strong>, <strong>google.com</strong>) atau IP server tujuan untuk menguji DNS &amp; koneksi jaringan.</div>
        <div class="pt-phone-bookmarks-grid">
          ${quickDomains.map((dom) => `
            <button type="button" class="pt-phone-bookmark-chip" data-phone-open-url="${escapeHtml(dom)}">
              ${uiIcon('globe', 12)} <span>${escapeHtml(dom)}</span>
            </button>
          `).join('')}
        </div>
      </div>
    `;

    if (webRes && webRes.success) {
      const badgeText = webRes.pageType === 'school-portal'
        ? 'SERVER SEKOLAH AKTIF'
        : (webRes.pageType === 'internet-search' ? 'INTERNET TERHUBUNG' : (webRes.pageType === 'router-webfig' ? 'WEB ADMIN PERANGKAT' : 'HTTP 200 OK'));
      const safePageText = webRes.pageHtml
        ? String(webRes.pageHtml).replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
        : '';
      viewportHtml = `
        <div class="pt-phone-web-ok">
          <div class="pt-phone-web-banner">
            <span class="pt-phone-http-badge">200 OK &bull; ${escapeHtml(badgeText)}</span>
            <div class="pt-phone-web-title">${escapeHtml(webRes.pageTitle || webRes.host)}</div>
            <div class="pt-phone-web-sub">${escapeHtml(webRes.pageSubtitle || '')}</div>
          </div>

          ${safePageText ? `<div class="pt-phone-web-card" style="font-size:11px;line-height:1.45;color:#0f172a;">${escapeHtml(safePageText)}</div>` : ''}

          <div class="pt-phone-web-card">
            <div class="pt-phone-web-row"><span>Domain / URL</span><strong>${escapeHtml(webRes.host)}</strong></div>
            <div class="pt-phone-web-row"><span>Resolved IP</span><strong>${escapeHtml(webRes.resolvedIp || '-')}</strong></div>
            <div class="pt-phone-web-row"><span>DNS Resolver</span><strong>${escapeHtml(webRes.dnsServer || '-')}</strong></div>
            <div class="pt-phone-web-row"><span>Jaringan Aktif</span><strong>${escapeHtml(webRes.transportLabel || 'Wi-Fi')}</strong></div>
            <div class="pt-phone-web-row"><span>Latensi / TTL</span><strong>${escapeHtml(String(webRes.latencyMs ?? '-'))} ms &bull; TTL ${escapeHtml(String(webRes.ttl ?? '-'))}</strong></div>
            <div class="pt-phone-web-row"><span>Host Tujuan</span><strong>${escapeHtml(webRes.targetDevice?.name || '-')}</strong></div>
          </div>

          ${(webRes.hopNames?.length || 0) > 0 ? `
            <div class="pt-phone-web-trace">
              <div class="pt-phone-section-mini">Jalur Paket (${webRes.hopNames.length} Hop)</div>
              <div class="pt-phone-trace-path">${webRes.hopNames.map((n) => `<span>${escapeHtml(n)}</span>`).join(' &rarr; ')}</div>
            </div>
          ` : ''}
        </div>
      `;
    } else if (webRes && !webRes.success) {
      const osi = webRes.osiLayers || {};
      viewportHtml = `
        <div class="pt-phone-web-err">
          <div class="pt-phone-err-icon">${uiIcon('wifi-off', 26)}</div>
          <div class="pt-phone-err-title">${escapeHtml(webRes.title || 'Situs Tidak Dapat Dijangkau')}</div>
          <div class="pt-phone-err-code">${escapeHtml(webRes.code || 'ERR_CONNECTION_FAILED')}</div>
          <div class="pt-phone-err-desc">${escapeHtml(webRes.reason || 'Gagal membuka halaman web.')}</div>
          ${(osi.l1 || osi.l2 || osi.l3) ? `
            <div class="pt-phone-osi-box">
              <div><strong>L1:</strong> ${escapeHtml(osi.l1 || '-')}</div>
              <div><strong>L2:</strong> ${escapeHtml(osi.l2 || '-')}</div>
              <div><strong>L3:</strong> ${escapeHtml(osi.l3 || '-')}</div>
            </div>
          ` : ''}
          <button type="button" id="pt-phone-err-open-settings" class="pt-phone-action-btn is-secondary">
            ${uiIcon('wifi', 13)} <span>Periksa Setelan IP &amp; DNS</span>
          </button>
        </div>
      `;
    }

    hostEl.innerHTML = `
      <div class="pt-phone-app-screen">
        <div class="pt-phone-browser-bar">
          <button type="button" class="pt-phone-back-btn" data-phone-go-home="1" title="Kembali">${uiIcon('chevron-left', 15)}</button>
          <div class="pt-phone-url-wrap">
            <span class="pt-phone-url-icon">${uiIcon(webRes?.success ? 'lock' : 'globe', 12)}</span>
            <input type="text" id="pt-phone-browser-url" value="${escapeHtml(curUrl)}" placeholder="smkn1beringin.sch.id / google.com" autocomplete="off" spellcheck="false">
          </div>
          <button type="button" id="pt-phone-browser-go" class="pt-phone-url-go" title="Buka Alamat Domain">Buka</button>
          <button type="button" id="pt-phone-browser-refresh" class="pt-phone-back-btn" title="Muat Ulang">${uiIcon('refresh-cw', 13)}</button>
        </div>

        <div class="pt-phone-quickbar-strip">
          ${quickDomains.map((dom) => `
            <button type="button" class="pt-phone-quick-chip ${curUrl.toLowerCase().includes(dom.toLowerCase()) ? 'active' : ''}" data-phone-open-url="${escapeHtml(dom)}">${escapeHtml(dom)}</button>
          `).join('')}
        </div>

        <div class="pt-phone-scroll-area pt-phone-browser-body">
          ${viewportHtml}
        </div>
      </div>
    `;

    const navigateTo = (targetUrl) => {
      const val = String(targetUrl || '').trim();
      pState.url = val;
      pState.toast = '';
      if (!val) {
        pState.lastWebRes = null;
        this.render();
        return;
      }
      const res = this.simulator?.simulateWebRequest?.(dev.id, val) || {
        success: false,
        code: 'ERR_SIMULATOR_UNAVAILABLE',
        title: 'Simulator Tidak Tersedia',
        reason: 'Engine simulasi jaringan tidak aktif.'
      };
      pState.lastWebRes = res;
      if (res.pingResult) {
        this.getJobsheetEngine?.()?.recordPingResult?.(res.pingResult);
        eventBus.emit('topology:pdu-dispatched', { sourceId: dev.id, result: res.pingResult });
      }
      this.render();
    };

    hostEl.querySelector('[data-phone-go-home]')?.addEventListener('click', () => {
      pState.screen = 'home';
      pState.toast = '';
      this.render();
    });

    const urlInput = hostEl.querySelector('#pt-phone-browser-url');
    hostEl.querySelector('#pt-phone-browser-go')?.addEventListener('click', () => {
      navigateTo(urlInput?.value || '');
    });
    hostEl.querySelector('#pt-phone-browser-refresh')?.addEventListener('click', () => {
      navigateTo(urlInput?.value || pState.url || '');
    });
    urlInput?.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        navigateTo(urlInput.value || '');
      }
    });
    hostEl.querySelectorAll('[data-phone-open-url]')?.forEach((btn) => {
      btn.addEventListener('click', () => {
        navigateTo(btn.getAttribute('data-phone-open-url') || '');
      });
    });
    hostEl.querySelector('#pt-phone-err-open-settings')?.addEventListener('click', () => {
      pState.screen = 'settings';
      pState.toast = '';
      this.render();
    });
  }

  _renderPhonePingScreen(hostEl, dev, ctx) {
    const { pState } = ctx;
    const others = (this.deviceManager?.getAllDevices?.() || []).filter((d) => d.id !== dev.id);
    const opts = others.map((d) => `<option value="${escapeHtml(d.id)}">${escapeHtml(d.name)} (${escapeHtml(d.network?.ip || 'no IP')})</option>`).join('');
    const lastPing = pState.lastPingRes;

    hostEl.innerHTML = `
      <div class="pt-phone-app-screen">
        <div class="pt-phone-app-header">
          <button type="button" class="pt-phone-back-btn" data-phone-go-home="1">${uiIcon('chevron-left', 16)}</button>
          <div class="pt-phone-app-title">Cek Ping Jaringan</div>
        </div>

        <div class="pt-phone-scroll-area">
          <div class="pt-phone-card">
            <div class="pt-phone-form-list">
              <label class="pt-phone-field">
                <span>Perangkat Tujuan</span>
                <select id="pt-phone-ping-target">${opts || '<option value="">(belum ada perangkat lain)</option>'}</select>
              </label>
              <label class="pt-phone-field">
                <span>Atau Ketik IP Tujuan</span>
                <input type="text" id="pt-phone-ping-ip" placeholder="192.168.10.1">
              </label>
            </div>
            <button type="button" id="pt-phone-ping-run" class="pt-phone-action-btn is-primary">
              ${uiIcon('play', 12)} <span>Kirim Ping</span>
            </button>
          </div>

          ${lastPing ? `
            <div class="pt-phone-card">
              <div style="font-size:11.5px;font-weight:700;color:${lastPing.success ? '#16a34a' : '#dc2626'};">
                ${lastPing.success ? 'PING BERHASIL' : 'PING GAGAL'}
              </div>
              <div style="font-size:11px;line-height:1.45;">${escapeHtml(lastPing.success ? lastPing.summary : (lastPing.reason || lastPing.summary))}</div>
            </div>
          ` : ''}
        </div>
      </div>
    `;

    hostEl.querySelector('[data-phone-go-home]')?.addEventListener('click', () => {
      pState.screen = 'home';
      pState.toast = '';
      this.render();
    });

    hostEl.querySelector('#pt-phone-ping-run')?.addEventListener('click', () => {
      const ipTyped = hostEl.querySelector('#pt-phone-ping-ip')?.value?.trim();
      const selId = hostEl.querySelector('#pt-phone-ping-target')?.value?.trim();
      const target = ipTyped || selId;
      if (!target) return;
      const res = this.simulator?.simulatePing?.(dev.id, target);
      if (res) {
        pState.lastPingRes = res;
        this.getJobsheetEngine?.()?.recordPingResult?.(res);
        eventBus.emit('topology:pdu-dispatched', { sourceId: dev.id, result: res });
        this.render();
      }
    });
  }

  _renderPhoneAboutScreen(hostEl, dev, ctx) {
    const { pState, wifiPort, cellPort, isWifiConnected, isCellConnected, activeCellBadge, wifiPeer, cellPeer, curIp } = ctx;
    const glbUrl = dev.spatial3d?.customModelUrl || '';

    hostEl.innerHTML = `
      <div class="pt-phone-app-screen">
        <div class="pt-phone-app-header">
          <button type="button" class="pt-phone-back-btn" data-phone-go-home="1">${uiIcon('chevron-left', 16)}</button>
          <div class="pt-phone-app-title">Info Smartphone</div>
        </div>

        <div class="pt-phone-scroll-area">
          <div class="pt-phone-card">
            <label class="pt-phone-field">
              <span>Nama Smartphone</span>
              <input type="text" id="pt-phone-name" value="${escapeHtml(dev.name || '')}">
            </label>
            <button type="button" id="pt-phone-save-name" class="pt-phone-action-btn is-primary">
              ${uiIcon('save', 12)} <span>Simpan Nama</span>
            </button>
          </div>

          <div class="pt-phone-card">
            <div class="pt-phone-web-row"><span>Model</span><strong>${escapeHtml(dev.model || 'iPhone 18 Pro Max')}</strong></div>
            <div class="pt-phone-web-row"><span>Wi-Fi (${escapeHtml(wifiPort)})</span><strong>${isWifiConnected ? `Terhubung (${escapeHtml(wifiPeer?.name || '-')})` : 'Terputus'}</strong></div>
            <div class="pt-phone-web-row"><span>Seluler (${escapeHtml(cellPort)})</span><strong>${isCellConnected ? `${activeCellBadge} (${escapeHtml(cellPeer?.name || 'Tower BTS')})` : 'Belum ke BTS'}</strong></div>
            <div class="pt-phone-web-row"><span>Alamat IP</span><strong>${escapeHtml(curIp || 'Belum diatur')}</strong></div>
            <div class="pt-phone-web-row"><span>Gateway</span><strong>${escapeHtml(dev.network?.gateway || '-')}</strong></div>
            <div class="pt-phone-web-row"><span>DNS</span><strong>${escapeHtml(dev.network?.dns || '-')}</strong></div>
          </div>

          <div class="pt-phone-card">
            <div class="pt-phone-section-mini">Model 3D (.GLB)</div>
            <div class="pt-phone-setting-sub">${glbUrl ? `Terpasang: ${escapeHtml(glbUrl)}` : 'Menggunakan model placeholder 3D bawaan.'}</div>
            <button type="button" id="pt-phone-link-glb" class="pt-phone-action-btn is-secondary">
              ${uiIcon('box', 12)} <span>${glbUrl ? 'Ganti Model .GLB' : 'Pasang Model .GLB'}</span>
            </button>
          </div>
        </div>
      </div>
    `;

    hostEl.querySelector('[data-phone-go-home]')?.addEventListener('click', () => {
      pState.screen = 'home';
      pState.toast = '';
      this.render();
    });

    hostEl.querySelector('#pt-phone-save-name')?.addEventListener('click', () => {
      const nextName = hostEl.querySelector('#pt-phone-name')?.value?.trim() || dev.name;
      pState.toast = 'Nama perangkat diperbarui';
      this.deviceManager?.updateDevice?.(dev.id, { name: nextName });
      this.render();
    });

    hostEl.querySelector('#pt-phone-link-glb')?.addEventListener('click', () => {
      const modal = this.getDevice3DModelModal?.();
      if (modal?.show) {
        this.hide();
        modal.show(dev.id);
      } else {
        eventBus.emit('modal:open-device-3d-model', { deviceId: dev.id });
      }
    });
  }
}
