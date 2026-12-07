/**
 * NetMap — Connection Properties Panel (Right Sidebar Component)
 * Comprehensive inspection, physical engineering calculator & network metrics panel
 */

import { eventBus } from '../core/event-bus.js';
import { stateManager } from '../core/state-manager.js';
import { uiIcon } from '../utils/helpers.js';
import { 
  CABLE_CATEGORIES, 
  CABLE_STATUSES, 
  getMediaTypeByCableCategory, 
  estimateFiberAttenuation, 
  checkEthernetLengthLimit,
  calculateAccurateCableLength,
  calculateNetworkPerformanceMetrics
} from '../connections/cable-library.js';
import { evaluateCableNeatness } from '../connections/cable-routing-engine.js';
import { showConfirmDialog, showAlertDialog } from './confirm-modal.js';

export class ConnectionPanel {
  /**
   * @param {HTMLElement} container 
   * @param {import('../connections/cable-manager.js').CableManager} cableManager 
   * @param {import('../devices/device-manager.js').DeviceManager} deviceManager 
   */
  constructor(container, cableManager, deviceManager) {
    this.container = container;
    this.cableManager = cableManager;
    this.deviceManager = deviceManager;
    this.currentCable = null;

    this.bindEvents();
  }

  /**
   * Render the form for the selected cable
   * @param {Object} cable 
   */
  renderCableForm(cable) {
    if (stateManager.getWorkspaceMode?.() === 'build') {
      this.currentCable = null;
      return;
    }
    this.currentCable = cable;
    const catDef = CABLE_CATEGORIES[cable.cableCategory] || CABLE_CATEGORIES['cat6'];
    const statusDef = CABLE_STATUSES[cable.status] || CABLE_STATUSES.active;
    const isCustomColor = Boolean(cable.customColor && cable.customColor.trim());
    const activeColor = isCustomColor ? cable.customColor.trim() : catDef.color;

    const sourceDev = this.deviceManager.getDeviceById(cable.source);
    const destDev = this.deviceManager.getDeviceById(cable.destination);

    // Open right sidebar if collapsed on desktop (on mobile, user opens Properti explicitly)
    const isMobileTouch = typeof document !== 'undefined' && document.body?.classList?.contains?.('is-mobile-touch');
    if (!stateManager.getState().ui.rightSidebarOpen && !isMobileTouch) {
      stateManager.toggleSidebar('right', true);
    }

    const details = cable.details || {};
    const vSrc = typeof details.verticalDropSource === 'number' ? details.verticalDropSource : 1.5;
    const vDest = typeof details.verticalDropDest === 'number' ? details.verticalDropDest : 1.5;
    const vTotal = typeof details.verticalTotal === 'number' ? details.verticalTotal : (vSrc + vDest);
    const sLoop = typeof details.serviceLoopMeters === 'number' ? details.serviceLoopMeters : 2.0;
    const sMargin = typeof details.slackMarginPercent === 'number' ? details.slackMarginPercent : 5;
    const horizontalLen = typeof details.horizontalLength === 'number' ? details.horizontalLength : (cable.length || 0);
    const sAmount = typeof details.slackAmount === 'number' ? details.slackAmount : ((horizontalLen + vTotal + sLoop) * (sMargin / 100));
    const totalPhysical = typeof details.totalPhysicalLength === 'number' && details.totalPhysicalLength > 0 ? details.totalPhysicalLength : (cable.length || 0);
    const segments = Array.isArray(details.segmentLengths) ? details.segmentLengths : [];
    const waypointsCount = Array.isArray(cable.route) ? cable.route.length : 0;

    this.container.innerHTML = `
      <div class="connection-form-wrapper" style="display: flex; flex-direction: column; gap: 14px;">
        
        <!-- Header Info Card -->
        <div style="background-color: var(--bg-primary); border: 1px solid var(--border-color); border-radius: 8px; padding: 12px; display: flex; flex-direction: column; gap: 8px;">
          <div style="display: flex; align-items: flex-start; justify-content: space-between; gap: 8px;">
            <div style="flex: 1;">
              <div style="font-size: 10px; font-weight: 700; color: ${activeColor}; text-transform: uppercase; font-family: var(--font-mono); display: flex; align-items: center; gap: 5px;">
                <span style="display: inline-block; width: 8px; height: 8px; border-radius: 50%; background-color: ${activeColor};"></span>
                <span>${catDef.name}</span>
                ${isCustomColor ? '<span style="font-size: 9px; opacity: 0.85;">(Custom)</span>' : ''}
              </div>
              <input type="text" id="prop-cable-name" value="${this.escapeHtml(cable.name)}" 
                     style="background: transparent; border: 1px solid transparent; border-radius: 4px; color: var(--text-primary); font-size: 14px; font-weight: 700; width: 100%; padding: 2px 4px; margin-top: 2px;"
                     onfocus="this.style.borderColor='var(--border-focus)'; this.style.backgroundColor='var(--bg-tertiary)';"
                     onblur="this.style.borderColor='transparent'; this.style.backgroundColor='transparent';">
            </div>
            <button id="btn-cable-close" class="btn btn-icon btn-sm" title="Tutup / Batalkan Seleksi">
              <i data-lucide="x" style="width: 14px; height: 14px;"></i>
            </button>
          </div>

          <div style="display: flex; align-items: center; justify-content: space-between; font-size: 11px;">
            <span style="font-family: var(--font-mono); color: var(--text-muted); cursor: pointer; display: inline-flex; align-items: center; gap: 4px;" id="btn-copy-cable-id" title="Klik untuk salin ID">
              ID: ${cable.id} ${uiIcon('copy', 11)}
            </span>
            <div style="display: flex; align-items: center; gap: 6px;">
              <span style="width: 8px; height: 8px; border-radius: 50%; background-color: ${statusDef.color};"></span>
              <select id="prop-cable-status" style="background: var(--bg-tertiary); color: var(--text-primary); border: 1px solid var(--border-color); border-radius: 4px; font-size: 11px; padding: 2px 6px;">
                <option value="active" ${cable.status === 'active' ? 'selected' : ''}>Active</option>
                <option value="damaged" ${cable.status === 'damaged' ? 'selected' : ''}>Damaged / Cut</option>
                <option value="maintenance" ${cable.status === 'maintenance' ? 'selected' : ''}>Maintenance</option>
                <option value="inactive" ${cable.status === 'inactive' ? 'selected' : ''}>Inactive</option>
              </select>
            </div>
          </div>
        </div>

        <!-- Section: Endpoint Koneksi -->
        <div class="panel-section">
          <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px;">
            <span class="section-label" style="margin-bottom: 0;">Endpoint & Port Koneksi</span>
            <button type="button" id="btn-open-port-picker" class="btn btn-secondary btn-sm" style="font-size: 10.5px; padding: 3px 8px;">
              ${uiIcon('plug', 12)} Pilih Port (3D)
            </button>
          </div>
          <div class="info-card" style="display: flex; flex-direction: column; gap: 8px;">
            <!-- Source Device -->
            <div style="display: flex; align-items: center; justify-content: space-between; padding: 6px 8px; background: var(--bg-tertiary); border-radius: 6px;">
              <div style="display: flex; flex-direction: column; gap: 1px;">
                <span style="font-size: 10px; color: var(--accent-sky); font-weight: 600;">SUMBER (SOURCE)</span>
                <span style="font-size: 12px; font-weight: 600; color: var(--text-primary);">${sourceDev ? this.escapeHtml(sourceDev.name) : 'Unknown'}</span>
                <div style="display: flex; align-items: center; gap: 6px; margin-top: 1px;">
                  <span style="font-size: 10px; font-family: var(--font-mono); padding: 1px 6px; border-radius: 4px; background: rgba(2, 132, 199, 0.14); color: var(--accent-sky); font-weight: 700;">
                    Port: ${this.escapeHtml(details.portSource || 'Auto / Belum dipilih')}
                  </span>
                  <span style="font-size: 10px; color: var(--text-muted); font-family: var(--font-mono);">${sourceDev?.network?.ip || ''}</span>
                </div>
              </div>
              <button id="btn-goto-source" class="btn btn-icon btn-sm" title="Lompat ke Perangkat Sumber">
                <i data-lucide="crosshair" style="width: 14px; height: 14px;"></i>
              </button>
            </div>

            <!-- Arrow Indicator -->
            <div style="display: flex; justify-content: center; color: var(--text-muted); font-size: 12px;">
              <i data-lucide="arrow-down" style="width: 14px; height: 14px;"></i>
            </div>

            <!-- Destination Device -->
            <div style="display: flex; align-items: center; justify-content: space-between; padding: 6px 8px; background: var(--bg-tertiary); border-radius: 6px;">
              <div style="display: flex; flex-direction: column; gap: 1px;">
                <span style="font-size: 10px; color: var(--accent-blue); font-weight: 600;">TUJUAN (DESTINATION)</span>
                <span style="font-size: 12px; font-weight: 600; color: var(--text-primary);">${destDev ? this.escapeHtml(destDev.name) : 'Unknown'}</span>
                <div style="display: flex; align-items: center; gap: 6px; margin-top: 1px;">
                  <span style="font-size: 10px; font-family: var(--font-mono); padding: 1px 6px; border-radius: 4px; background: rgba(42, 83, 103, 0.14); color: var(--accent-blue); font-weight: 700;">
                    Port: ${this.escapeHtml(details.portDestination || 'Auto / Belum dipilih')}
                  </span>
                  <span style="font-size: 10px; color: var(--text-muted); font-family: var(--font-mono);">${destDev?.network?.ip || ''}</span>
                </div>
              </div>
              <button id="btn-goto-dest" class="btn btn-icon btn-sm" title="Lompat ke Perangkat Tujuan">
                <i data-lucide="crosshair" style="width: 14px; height: 14px;"></i>
              </button>
            </div>
          </div>
        </div>

        <!-- Section: Gaya Konektor di Mode Topologi -->
        <div class="panel-section">
          <span class="section-label">Gaya Konektor Topologi</span>
          <div class="info-card" style="display: flex; flex-direction: column; gap: 9px;">
            <div style="display: flex; flex-direction: column; gap: 4px;">
              <label style="font-size: 11px; color: var(--text-muted);">Label Tengah Kabel (Opsional)</label>
              <input type="text" id="prop-cable-topo-label" value="${this.escapeHtml(cable.topologyStyle?.label || '')}" placeholder="Mis. Trunk VLAN 10,20 • 10Gbps"
                     style="background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 4px; color: var(--text-primary); font-size: 11.5px; padding: 5px 8px;">
            </div>

            <div style="display: flex; flex-direction: column; gap: 4px;">
              <label style="font-size: 11px; color: var(--text-muted);">Gaya Routing Jalur</label>
              <div class="topo-inspector-chips">
                <button type="button" class="topo-inspector-chip ${(!cable.topologyStyle?.routing || cable.topologyStyle.routing === 'auto') ? 'active' : ''}" data-cab-topo-route="auto">Ikut Kanvas</button>
                <button type="button" class="topo-inspector-chip ${cable.topologyStyle?.routing === 'straight' ? 'active' : ''}" data-cab-topo-route="straight">Lurus</button>
                <button type="button" class="topo-inspector-chip ${cable.topologyStyle?.routing === 'orthogonal' ? 'active' : ''}" data-cab-topo-route="orthogonal">Siku 90 deg</button>
                <button type="button" class="topo-inspector-chip ${cable.topologyStyle?.routing === 'curved' ? 'active' : ''}" data-cab-topo-route="curved">Lengkung</button>
              </div>
            </div>

            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
              <div style="display: flex; flex-direction: column; gap: 3px;">
                <label style="font-size: 10.5px; color: var(--text-muted);">Pola Garis</label>
                <select id="prop-cable-topo-dash" style="background: var(--bg-tertiary); color: var(--text-primary); border: 1px solid var(--border-color); border-radius: 4px; font-size: 11px; padding: 4px 6px;">
                  <option value="" ${!cable.topologyStyle?.dashStyle ? 'selected' : ''}>Standar Media</option>
                  <option value="solid" ${cable.topologyStyle?.dashStyle === 'solid' ? 'selected' : ''}>Garis Penuh</option>
                  <option value="dashed" ${cable.topologyStyle?.dashStyle === 'dashed' ? 'selected' : ''}>Putus-putus</option>
                  <option value="dotted" ${cable.topologyStyle?.dashStyle === 'dotted' ? 'selected' : ''}>Titik-titik</option>
                  <option value="dash-dot" ${cable.topologyStyle?.dashStyle === 'dash-dot' ? 'selected' : ''}>Dash-Dot</option>
                </select>
              </div>
              <div style="display: flex; flex-direction: column; gap: 3px;">
                <label style="font-size: 10.5px; color: var(--text-muted);">Ketebalan (<span id="prop-cable-topo-wval">${Number(cable.topologyStyle?.lineWidth || 2.5).toFixed(1)}</span>px)</label>
                <input type="range" id="prop-cable-topo-width" min="1" max="7" step="0.5" value="${Number(cable.topologyStyle?.lineWidth || 2.5)}" style="width:100%;accent-color:var(--accent-blue);">
              </div>
            </div>

            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
              <div style="display: flex; flex-direction: column; gap: 3px;">
                <label style="font-size: 10.5px; color: var(--text-muted);">Ujung Sumber (A)</label>
                <select id="prop-cable-topo-sarrow" style="background: var(--bg-tertiary); color: var(--text-primary); border: 1px solid var(--border-color); border-radius: 4px; font-size: 11px; padding: 4px 6px;">
                  <option value="none" ${(cable.topologyStyle?.startArrow || 'none') === 'none' ? 'selected' : ''}>Tanpa Panah</option>
                  <option value="arrow" ${cable.topologyStyle?.startArrow === 'arrow' ? 'selected' : ''}>Panah</option>
                  <option value="dot" ${cable.topologyStyle?.startArrow === 'dot' ? 'selected' : ''}>Titik</option>
                </select>
              </div>
              <div style="display: flex; flex-direction: column; gap: 3px;">
                <label style="font-size: 10.5px; color: var(--text-muted);">Ujung Tujuan (B)</label>
                <select id="prop-cable-topo-earrow" style="background: var(--bg-tertiary); color: var(--text-primary); border: 1px solid var(--border-color); border-radius: 4px; font-size: 11px; padding: 4px 6px;">
                  <option value="none" ${(cable.topologyStyle?.endArrow || 'none') === 'none' ? 'selected' : ''}>Tanpa Panah</option>
                  <option value="arrow" ${cable.topologyStyle?.endArrow === 'arrow' ? 'selected' : ''}>Panah</option>
                  <option value="dot" ${cable.topologyStyle?.endArrow === 'dot' ? 'selected' : ''}>Titik</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        <!-- Section: Spesifikasi Jalur & Fisik -->
        <div class="panel-section">
          <span class="section-label">Spesifikasi Jalur</span>
          <div class="info-card" style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
            <div style="grid-column: span 2; display: flex; flex-direction: column; gap: 4px;">
              <label style="font-size: 11px; color: var(--text-muted); font-weight: 600;">Kategori / Tipe Media</label>
              <select id="prop-cable-category" style="background: var(--bg-tertiary); color: var(--text-primary); border: 1px solid var(--border-color); border-radius: 4px; font-size: 12px; padding: 6px 8px; font-weight: 500;">
                <option value="utp-straight" ${cable.cableCategory === 'utp-straight' ? 'selected' : ''}>UTP Straight-Through (T568B)</option>
                <option value="utp-cross" ${cable.cableCategory === 'utp-cross' ? 'selected' : ''}>UTP Crossover (T568A-T568B)</option>
                <option value="cat5e" ${cable.cableCategory === 'cat5e' ? 'selected' : ''}>UTP Cat5e (Biru - 1 Gbps / Auto)</option>
                <option value="cat6" ${cable.cableCategory === 'cat6' ? 'selected' : ''}>UTP Cat6 (Biru Tua - 10 Gbps / Auto)</option>
                <option value="cat6a" ${cable.cableCategory === 'cat6a' ? 'selected' : ''}>UTP Cat6A Shielded (Ungu - 10 Gbps)</option>
                <option value="fiber-sm" ${cable.cableCategory === 'fiber-sm' ? 'selected' : ''}>Fiber Optic Single Mode (Kuning OS2)</option>
                <option value="fiber-mm" ${cable.cableCategory === 'fiber-mm' ? 'selected' : ''}>Fiber Optic Multi Mode (Oranye OM3)</option>
                <option value="wireless-link" ${cable.cableCategory === 'wireless-link' ? 'selected' : ''}>Wireless Link PtP (Cyan Nirkabel)</option>
                <option value="coaxial" ${cable.cableCategory === 'coaxial' ? 'selected' : ''}>Coaxial (Abu-abu RG6/RG11)</option>
              </select>
            </div>

            <!-- Box Pengaturan Warna Kabel -->
            <div style="grid-column: span 2; display: flex; flex-direction: column; gap: 8px; padding: 10px; background: var(--bg-secondary); border-radius: 6px; border: 1px solid var(--border-color);">
              <div style="display: flex; align-items: center; justify-content: space-between;">
                <label style="font-size: 11px; font-weight: 600; color: var(--text-primary); display: flex; align-items: center; gap: 6px;">
                  <span id="cable-color-preview-dot" style="display: inline-block; width: 12px; height: 12px; border-radius: 50%; background-color: ${activeColor}; border: 1px solid rgba(0,0,0,0.25); box-shadow: 0 0 6px ${activeColor}88;"></span>
                  Warna Garis Kabel
                </label>
                <span id="prop-cable-color-mode-badge" style="font-size: 10px; padding: 2px 7px; border-radius: 10px; font-weight: 600; display: inline-flex; align-items: center; gap: 4px; ${isCustomColor ? 'background: rgba(245, 158, 11, 0.15); color: #b45309; border: 1px solid rgba(245, 158, 11, 0.3);' : 'background: rgba(42, 83, 103, 0.15); color: var(--accent-green); border: 1px solid rgba(42, 83, 103, 0.3);'}">
                  ${isCustomColor ? `${uiIcon('palette', 11)} Custom` : `${uiIcon('zap', 11)} Otomatis (Standar Tipe)`}
                </span>
              </div>

              <!-- Color picker input + Hex + Reset Button -->
              <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                <div id="cable-color-picker-box" style="position: relative; width: 34px; height: 28px; border-radius: 4px; overflow: hidden; border: 1px solid var(--border-color); cursor: pointer; flex-shrink: 0; background: ${activeColor};" title="Klik untuk pilih warna custom">
                  <input type="color" id="prop-cable-custom-color" value="${activeColor}" 
                         style="position: absolute; top: -10px; left: -10px; width: 60px; height: 50px; border: none; cursor: pointer; opacity: 0;">
                </div>
                
                <input type="text" id="prop-cable-custom-hex" value="${activeColor}" maxlength="7" placeholder="#HEX"
                       style="background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 4px; color: var(--text-primary); font-size: 11px; font-family: var(--font-mono); width: 70px; padding: 4px 6px; text-transform: uppercase;">

                <button type="button" id="btn-reset-cable-color" class="btn btn-secondary btn-sm" 
                        title="Kembalikan warna kabel ke standar tipe (${catDef.name})"
                        style="flex: 1; min-width: 100px; font-size: 10px; height: 28px; display: flex; align-items: center; justify-content: center; gap: 4px; white-space: nowrap; ${isCustomColor ? 'font-weight: 600;' : 'opacity: 0.6;'}">
                  <i data-lucide="rotate-ccw" style="width: 12px; height: 12px;"></i>
                  <span>Reset Standar</span>
                </button>
              </div>

              <!-- Quick Swatches Palette -->
              <div style="display: flex; flex-direction: column; gap: 4px; margin-top: 2px;">
                <span style="font-size: 10px; color: var(--text-muted); font-weight: 500;">Palet Cepat:</span>
                <div style="display: flex; align-items: center; gap: 5px; flex-wrap: wrap;">
                  <button type="button" class="cable-swatch-btn" data-color="#3b82f6" title="Cat5e Blue (#3b82f6)" style="width: 20px; height: 20px; border-radius: 4px; background: #3b82f6; border: 2px solid ${activeColor.toLowerCase() === '#3b82f6' ? 'var(--text-primary)' : 'transparent'}; cursor: pointer;"></button>
                  <button type="button" class="cable-swatch-btn" data-color="#2563eb" title="Cat6 Royal Blue (#2563eb)" style="width: 20px; height: 20px; border-radius: 4px; background: #2563eb; border: 2px solid ${activeColor.toLowerCase() === '#2563eb' ? 'var(--text-primary)' : 'transparent'}; cursor: pointer;"></button>
                  <button type="button" class="cable-swatch-btn" data-color="#8b5cf6" title="Cat6A Purple (#8b5cf6)" style="width: 20px; height: 20px; border-radius: 4px; background: #8b5cf6; border: 2px solid ${activeColor.toLowerCase() === '#8b5cf6' ? 'var(--text-primary)' : 'transparent'}; cursor: pointer;"></button>
                  <button type="button" class="cable-swatch-btn" data-color="#eab308" title="FO Single Mode Yellow (#eab308)" style="width: 20px; height: 20px; border-radius: 4px; background: #eab308; border: 2px solid ${activeColor.toLowerCase() === '#eab308' ? 'var(--text-primary)' : 'transparent'}; cursor: pointer;"></button>
                  <button type="button" class="cable-swatch-btn" data-color="#f97316" title="FO Multi Mode Orange (#f97316)" style="width: 20px; height: 20px; border-radius: 4px; background: #f97316; border: 2px solid ${activeColor.toLowerCase() === '#f97316' ? 'var(--text-primary)' : 'transparent'}; cursor: pointer;"></button>
                  <button type="button" class="cable-swatch-btn" data-color="#06b6d4" title="Wireless Cyan (#06b6d4)" style="width: 20px; height: 20px; border-radius: 4px; background: #06b6d4; border: 2px solid ${activeColor.toLowerCase() === '#06b6d4' ? 'var(--text-primary)' : 'transparent'}; cursor: pointer;"></button>
                  <button type="button" class="cable-swatch-btn" data-color="#64748b" title="Coaxial Slate (#64748b)" style="width: 20px; height: 20px; border-radius: 4px; background: #64748b; border: 2px solid ${activeColor.toLowerCase() === '#64748b' ? 'var(--text-primary)' : 'transparent'}; cursor: pointer;"></button>
                  <span style="display: inline-block; width: 1px; height: 16px; background: var(--border-color); margin: 0 1px;"></span>
                  <button type="button" class="cable-swatch-btn" data-color="#2a5367" title="Tema Forest Green (#2a5367)" style="width: 20px; height: 20px; border-radius: 4px; background: #2a5367; border: 2px solid ${activeColor.toLowerCase() === '#2a5367' ? 'var(--text-primary)' : 'transparent'}; cursor: pointer;"></button>
                  <button type="button" class="cable-swatch-btn" data-color="#22c55e" title="Success Green (#22c55e)" style="width: 20px; height: 20px; border-radius: 4px; background: #22c55e; border: 2px solid ${activeColor.toLowerCase() === '#22c55e' ? 'var(--text-primary)' : 'transparent'}; cursor: pointer;"></button>
                  <button type="button" class="cable-swatch-btn" data-color="#ef4444" title="Critical Red (#ef4444)" style="width: 20px; height: 20px; border-radius: 4px; background: #ef4444; border: 2px solid ${activeColor.toLowerCase() === '#ef4444' ? 'var(--text-primary)' : 'transparent'}; cursor: pointer;"></button>
                  <button type="button" class="cable-swatch-btn" data-color="#ec4899" title="Neon Pink (#ec4899)" style="width: 20px; height: 20px; border-radius: 4px; background: #ec4899; border: 2px solid ${activeColor.toLowerCase() === '#ec4899' ? 'var(--text-primary)' : 'transparent'}; cursor: pointer;"></button>
                  <button type="button" class="cable-swatch-btn" data-color="#1e293b" title="Dark Slate (#1e293b)" style="width: 20px; height: 20px; border-radius: 4px; background: #1e293b; border: 2px solid ${activeColor.toLowerCase() === '#1e293b' ? 'var(--text-primary)' : 'transparent'}; cursor: pointer;"></button>
                </div>
              </div>
            </div>

            <!-- Sub-section: Parameter Drop Teknis & Real-World BOM -->
            <div style="grid-column: span 2; display: flex; flex-direction: column; gap: 8px; padding: 10px; background: var(--bg-secondary); border-radius: 6px; border: 1px solid var(--border-color);">
              <div style="display: flex; align-items: center; justify-content: space-between;">
                <span style="font-size: 11px; font-weight: 700; color: var(--text-primary); display: flex; align-items: center; gap: 5px;">
                  <i data-lucide="ruler" style="width: 14px; height: 14px; color: var(--accent-green);"></i>
                  Kalkulasi Fisik Rute & Drop Teknis
                </span>
                <span style="font-size: 10px; color: var(--text-muted); font-family: var(--font-mono);">
                  Standar TIA/EIA-568
                </span>
              </div>

              <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
                <div style="display: flex; flex-direction: column; gap: 2px;">
                  <label style="font-size: 10px; color: var(--text-muted); font-weight: 600;" title="Jarak vertikal dari tray/plafon ke port perangkat sumber">
                    Drop Vertikal Sumber (A)
                  </label>
                  <div style="display: flex; align-items: center; gap: 4px;">
                    <input type="number" id="prop-cable-v-src" min="0" max="50" step="0.5" value="${vSrc}"
                           style="background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 4px; color: var(--text-primary); font-size: 11px; padding: 4px 6px; font-family: var(--font-mono); width: 100%;">
                    <span style="font-size: 10px; color: var(--text-muted);">m</span>
                  </div>
                </div>

                <div style="display: flex; flex-direction: column; gap: 2px;">
                  <label style="font-size: 10px; color: var(--text-muted); font-weight: 600;" title="Jarak vertikal dari tray/plafon ke port perangkat tujuan">
                    Drop Vertikal Tujuan (B)
                  </label>
                  <div style="display: flex; align-items: center; gap: 4px;">
                    <input type="number" id="prop-cable-v-dest" min="0" max="50" step="0.5" value="${vDest}"
                           style="background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 4px; color: var(--text-primary); font-size: 11px; padding: 4px 6px; font-family: var(--font-mono); width: 100%;">
                    <span style="font-size: 10px; color: var(--text-muted);">m</span>
                  </div>
                </div>

                <div style="display: flex; flex-direction: column; gap: 2px;">
                  <label style="font-size: 10px; color: var(--text-muted); font-weight: 600;" title="Cadangan gulungan kabel di termination box / rack untuk maintenance">
                    Service Loop Cadangan
                  </label>
                  <div style="display: flex; align-items: center; gap: 4px;">
                    <input type="number" id="prop-cable-loop" min="0" max="30" step="0.5" value="${sLoop}"
                           style="background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 4px; color: var(--text-primary); font-size: 11px; padding: 4px 6px; font-family: var(--font-mono); width: 100%;">
                    <span style="font-size: 10px; color: var(--text-muted);">m</span>
                  </div>
                </div>

                <div style="display: flex; flex-direction: column; gap: 2px;">
                  <label style="font-size: 10px; color: var(--text-muted); font-weight: 600;" title="Margin kelonggaran tarikan kabel akibat belokan conduit / tray">
                    Slack Margin Tarikan
                  </label>
                  <select id="prop-cable-slack" style="background: var(--bg-tertiary); color: var(--text-primary); border: 1px solid var(--border-color); border-radius: 4px; font-size: 11px; padding: 4px 6px;">
                    <option value="0" ${sMargin == 0 ? 'selected' : ''}>0% (Jalur Kaku)</option>
                    <option value="5" ${sMargin == 5 ? 'selected' : ''}>5% (Standar Tray)</option>
                    <option value="10" ${sMargin == 10 ? 'selected' : ''}>10% (Pipa Conduit)</option>
                    <option value="15" ${sMargin == 15 ? 'selected' : ''}>15% (Rute Berkelok)</option>
                  </select>
                </div>
              </div>

              <!-- Real-Time BOM Breakdown Card -->
              <div style="background: var(--bg-primary); border: 1px solid var(--border-color); border-radius: 6px; padding: 8px 10px; display: flex; flex-direction: column; gap: 5px;">
                <div style="font-size: 10px; font-weight: 700; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.5px;">
                  Rincian Panjang Fisik (BOM Penarikan):
                </div>
                
                <div style="display: flex; justify-content: space-between; font-size: 11px;">
                  <span style="color: var(--text-secondary);">• Rute Horizontal 2D (Denah):</span>
                  <span id="bom-horizontal-val" style="font-family: var(--font-mono); font-weight: 600; color: var(--text-primary);">${horizontalLen.toFixed(1)} m</span>
                </div>
                <div style="display: flex; justify-content: space-between; font-size: 11px;">
                  <span style="color: var(--text-secondary);">• Drop Vertikal (Src + Dest):</span>
                  <span id="bom-vertical-val" style="font-family: var(--font-mono); font-weight: 600; color: var(--accent-blue);">+${vTotal.toFixed(1)} m</span>
                </div>
                <div style="display: flex; justify-content: space-between; font-size: 11px;">
                  <span style="color: var(--text-secondary);">• Cadangan Service Loop:</span>
                  <span id="bom-loop-val" style="font-family: var(--font-mono); font-weight: 600; color: var(--accent-sky);">+${sLoop.toFixed(1)} m</span>
                </div>
                <div style="display: flex; justify-content: space-between; font-size: 11px;">
                  <span style="color: var(--text-secondary);">• Slack Margin Tarikan (${sMargin}%):</span>
                  <span id="bom-slack-val" style="font-family: var(--font-mono); font-weight: 600; color: var(--text-muted);">+${sAmount.toFixed(1)} m</span>
                </div>

                <div style="margin-top: 4px; padding-top: 6px; border-top: 1px dashed var(--border-color); display: flex; align-items: center; justify-content: space-between;">
                  <span style="font-size: 11px; font-weight: 700; color: var(--text-primary);">Total Panjang Fisik:</span>
                  <span id="bom-total-badge" style="font-size: 12px; font-weight: 700; font-family: var(--font-mono); padding: 3px 8px; border-radius: 4px; background: rgba(42, 83, 103, 0.15); color: var(--accent-green); border: 1px solid rgba(42, 83, 103, 0.35);">
                    ${totalPhysical.toFixed(1)} Meter
                  </span>
                </div>
              </div>
            </div>

            <!-- Panjang Akhir & Mode -->
            <div style="display: flex; flex-direction: column; gap: 4px;">
              <label style="font-size: 11px; color: var(--text-muted); font-weight: 600;">Total Panjang (Meter)</label>
              <input type="number" id="prop-cable-length" step="0.1" value="${cable.length || 0}"
                     style="background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 4px; color: var(--text-primary); font-size: 12px; padding: 5px 8px; font-family: var(--font-mono); font-weight: 600;">
            </div>

            <div style="display: flex; flex-direction: column; gap: 4px;">
              <label style="font-size: 11px; color: var(--text-muted); font-weight: 600;">Mode Panjang</label>
              <select id="prop-cable-len-mode" style="background: var(--bg-tertiary); color: var(--text-primary); border: 1px solid var(--border-color); border-radius: 4px; font-size: 12px; padding: 5px 8px;">
                <option value="auto" ${cable.lengthMode === 'auto' ? 'selected' : ''}>Auto (Kalkulasi Fisik)</option>
                <option value="manual" ${cable.lengthMode === 'manual' ? 'selected' : ''}>Manual (Override Bebas)</option>
              </select>
            </div>

            <!-- Ketebalan / Diameter Kabel 3D (Sesuai Port vs Custom) -->
            <div style="grid-column: span 2; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 6px 10px; background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 6px;">
              <div style="display: flex; flex-direction: column;">
                <label style="font-size: 11px; color: var(--text-primary); font-weight: 600;">Diameter Kabel 3D (Skala Port)</label>
                <span style="font-size: 10px; color: var(--text-muted);">1.0x = otomatis mengikuti ukuran lubang port 3D</span>
              </div>
              <div style="display: flex; align-items: center; gap: 6px;">
                <input type="number" id="prop-cable-diameter-3d" min="0.2" max="10" step="0.1"
                       value="${typeof details.cableDiameterScale === 'number' ? details.cableDiameterScale : 1.0}"
                       style="width: 68px; background: var(--bg-secondary); border: 1px solid var(--border-color); border-radius: 4px; color: var(--text-primary); font-size: 12px; padding: 4px 6px; font-family: var(--font-mono); font-weight: 600;">
                <span style="font-size: 11px; color: var(--text-muted); font-family: var(--font-mono);">x</span>
              </div>
            </div>

            <!-- Gaya Jalur & Kelengkungan (Photoshop Pen Tool) -->
            <div class="form-group">
              <label>Gaya Jalur (Pen Tool)</label>
              <select id="prop-cable-path-style">
                <option value="curve" ${(details.pathStyle || 'curve') === 'curve' ? 'selected' : ''}>Bezier Curve (Lengkung)</option>
                <option value="straight" ${details.pathStyle === 'straight' ? 'selected' : ''}>Lurus (Sudut Tajam)</option>
                <option value="orthogonal" ${details.pathStyle === 'orthogonal' ? 'selected' : ''}>Orthogonal 90° (Tray)</option>
              </select>
            </div>
            <div class="form-group">
              <label>Kelengkungan Bezier</label>
              <input type="number" id="prop-cable-curve-tension" min="0" max="0.8" step="0.05"
                     value="${typeof details.curveTension === 'number' ? details.curveTension : 0.38}">
            </div>

            <!-- Lengkungan & Bentuk Kabel 3D (Real Patch Cord) -->
            <div style="grid-column: span 2; display: flex; flex-direction: column; gap: 7px; padding: 8px 10px; background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 6px;">
              <div style="display: flex; flex-direction: column; gap: 1px;">
                <label style="font-size: 11px; color: var(--text-primary); font-weight: 700;">Lengkungan &amp; Bentuk Kabel 3D (Real Patch Cord)</label>
                <span style="font-size: 10px; color: var(--text-muted);">Atur arah lekukan patch cord atau tarik langsung titik biru/kuning di 3D.</span>
              </div>

              <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px;">
                <button type="button" class="btn btn-secondary btn-sm btn-cable-curve-preset" data-bow="auto" data-side="0" data-sag="auto" style="font-size: 10px; height: 22px; padding: 1px 5px; ${(details.bowOut === null || details.bowOut === undefined) && !(details.sideOffset) && (details.sagDrop === null || details.sagDrop === undefined) ? 'border-color: var(--accent-blue); color: var(--accent-blue); font-weight: 700;' : ''}">Auto Natural</button>
                <button type="button" class="btn btn-secondary btn-sm btn-cable-curve-preset" data-bow="0.45" data-side="0" data-sag="0.15" style="font-size: 10px; height: 22px; padding: 1px 5px;">Loop Depan</button>
                <button type="button" class="btn btn-secondary btn-sm btn-cable-curve-preset" data-bow="0.42" data-side="0" data-sag="0.65" style="font-size: 10px; height: 22px; padding: 1px 5px;">Loop Gantung Bawah</button>
                <button type="button" class="btn btn-secondary btn-sm btn-cable-curve-preset" data-bow="0.35" data-side="-0.65" data-sag="0.25" style="font-size: 10px; height: 22px; padding: 1px 5px;">Sapuan Kiri Rak</button>
                <button type="button" class="btn btn-secondary btn-sm btn-cable-curve-preset" data-bow="0.35" data-side="0.65" data-sag="0.25" style="font-size: 10px; height: 22px; padding: 1px 5px;">Sapuan Kanan Rak</button>
                <button type="button" class="btn btn-secondary btn-sm btn-cable-curve-preset" data-bow="0.10" data-side="0" data-sag="0.00" style="font-size: 10px; height: 22px; padding: 1px 5px;">Rapat / Tegang</button>
              </div>

              <!-- Bow Out -->
              <div style="display: flex; flex-direction: column; gap: 2px;">
                <div style="display: flex; justify-content: space-between; align-items: center;">
                  <label style="font-size: 10.5px; color: var(--text-muted);">Lengkungan Depan (Bow Out)</label>
                  <input type="number" id="prop-cable-bow" min="-1.5" max="3.0" step="0.02" placeholder="Auto"
                         value="${typeof details.bowOut === 'number' && !isNaN(details.bowOut) ? details.bowOut : ''}"
                         style="width: 58px; background: var(--bg-secondary); border: 1px solid var(--border-color); border-radius: 4px; color: var(--text-primary); font-size: 11px; padding: 2px 5px; text-align: right; font-family: var(--font-mono);">
                </div>
                <input type="range" id="prop-cable-bow-slider" min="-1.5" max="3.0" step="0.02"
                       value="${typeof details.bowOut === 'number' && !isNaN(details.bowOut) ? details.bowOut : 0.22}"
                       style="width: 100%; accent-color: var(--accent-blue); cursor: pointer;">
              </div>

              <!-- Side Offset -->
              <div style="display: flex; flex-direction: column; gap: 2px;">
                <div style="display: flex; justify-content: space-between; align-items: center;">
                  <label style="font-size: 10.5px; color: var(--text-muted);">Lengkungan Samping (Kiri/Kanan)</label>
                  <input type="number" id="prop-cable-side" min="-3.0" max="3.0" step="0.02"
                         value="${typeof details.sideOffset === 'number' && !isNaN(details.sideOffset) ? details.sideOffset : 0}"
                         style="width: 58px; background: var(--bg-secondary); border: 1px solid var(--border-color); border-radius: 4px; color: var(--text-primary); font-size: 11px; padding: 2px 5px; text-align: right; font-family: var(--font-mono);">
                </div>
                <input type="range" id="prop-cable-side-slider" min="-3.0" max="3.0" step="0.02"
                       value="${typeof details.sideOffset === 'number' && !isNaN(details.sideOffset) ? details.sideOffset : 0}"
                       style="width: 100%; accent-color: var(--accent-blue); cursor: pointer;">
              </div>

              <!-- Sag / Slack -->
              <div style="display: flex; flex-direction: column; gap: 2px;">
                <div style="display: flex; justify-content: space-between; align-items: center;">
                  <label style="font-size: 10.5px; color: var(--text-muted);">Kelendutan Bawah (Sag/Slack)</label>
                  <input type="number" id="prop-cable-sag" min="-1.5" max="2.5" step="0.02" placeholder="Auto"
                         value="${typeof details.sagDrop === 'number' && !isNaN(details.sagDrop) ? details.sagDrop : ''}"
                         style="width: 58px; background: var(--bg-secondary); border: 1px solid var(--border-color); border-radius: 4px; color: var(--text-primary); font-size: 11px; padding: 2px 5px; text-align: right; font-family: var(--font-mono);">
                </div>
                <input type="range" id="prop-cable-sag-slider" min="-1.5" max="2.5" step="0.02"
                       value="${typeof details.sagDrop === 'number' && !isNaN(details.sagDrop) ? details.sagDrop : 0.1}"
                       style="width: 100%; accent-color: var(--accent-blue); cursor: pointer;">
              </div>
            </div>

            <!-- Elevasi Kabel 3D (Level Sumbu Z) -->
            <div style="grid-column: span 2; display: flex; flex-direction: column; gap: 6px; padding: 8px 10px; background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 6px;">
              <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px;">
                <div style="display: flex; flex-direction: column;">
                  <label style="font-size: 11px; color: var(--text-primary); font-weight: 700;">Elevasi Level Kabel 3D (Sumbu Z)</label>
                  <span style="font-size: 10px; color: var(--text-muted);">Atur ketinggian lintasan kabel (lantai, tray, plafon, tiang)</span>
                </div>
                <div style="display: flex; align-items: center; gap: 4px;">
                  <button type="button" id="btn-cable-z-down" class="btn btn-secondary btn-sm" title="Turunkan kabel -0.2m" style="padding: 2px 6px; height: 24px; font-size: 11px;">▼</button>
                  <input type="number" id="prop-cable-elev-z" min="0.02" max="50" step="0.1"
                         placeholder="Auto"
                         value="${typeof details.elevationZ === 'number' ? details.elevationZ : ''}"
                         style="width: 62px; background: var(--bg-secondary); border: 1px solid var(--border-color); border-radius: 4px; color: var(--text-primary); font-size: 11.5px; padding: 3px 6px; font-family: var(--font-mono); font-weight: 600; text-align: center;">
                  <span style="font-size: 10px; color: var(--text-muted);">m</span>
                  <button type="button" id="btn-cable-z-up" class="btn btn-secondary btn-sm" title="Naikkan kabel +0.2m" style="padding: 2px 6px; height: 24px; font-size: 11px;">▲</button>
                </div>
              </div>
              <div style="display: flex; align-items: center; gap: 4px; flex-wrap: wrap;">
                <button type="button" class="btn btn-secondary btn-sm cable-z-preset-btn" data-z="auto" style="font-size: 10px; height: 21px; padding: 1px 7px; ${details.elevationZ === null || details.elevationZ === undefined ? 'border-color: var(--accent-blue); color: var(--accent-blue); font-weight: 700;' : ''}">Auto</button>
                <button type="button" class="btn btn-secondary btn-sm cable-z-preset-btn" data-z="0.05" style="font-size: 10px; height: 21px; padding: 1px 7px; ${details.elevationZ === 0.05 ? 'border-color: var(--accent-blue); color: var(--accent-blue); font-weight: 700;' : ''}">Lantai 0.05m</button>
                <button type="button" class="btn btn-secondary btn-sm cable-z-preset-btn" data-z="1.2" style="font-size: 10px; height: 21px; padding: 1px 7px; ${details.elevationZ === 1.2 ? 'border-color: var(--accent-blue); color: var(--accent-blue); font-weight: 700;' : ''}">Rack 1.2m</button>
                <button type="button" class="btn btn-secondary btn-sm cable-z-preset-btn" data-z="2.8" style="font-size: 10px; height: 21px; padding: 1px 7px; ${details.elevationZ === 2.8 ? 'border-color: var(--accent-blue); color: var(--accent-blue); font-weight: 700;' : ''}">Plafon 2.8m</button>
                <button type="button" class="btn btn-secondary btn-sm cable-z-preset-btn" data-z="4.5" style="font-size: 10px; height: 21px; padding: 1px 7px; ${details.elevationZ === 4.5 ? 'border-color: var(--accent-blue); color: var(--accent-blue); font-weight: 700;' : ''}">Tiang 4.5m</button>
              </div>
            </div>

            <!-- Phase 7: Kerapian Fisik 3D, Auto-Rapikan 90°, Ducting/Tray & Skor Praktikum -->
            ${(() => {
              const neatness = details.neatnessReport || evaluateCableNeatness(cable, sourceDev, destDev, {
                mapWidthMeters: this.cableManager?.mapWidthMeters || 170
              });
              const scoreCls = neatness.score >= 85 ? 'is-great' : (neatness.score >= 65 ? 'is-mid' : 'is-low');
              const conduitVal = details.conduitType || 'none';
              const clipsChecked = details.showClips3d !== false;
              return `
                <div class="cable-neatness-card" style="grid-column: span 2;">
                  <div class="cable-neatness-head">
                    <span class="cable-neatness-title">${uiIcon('route', 13)} Kerapian &amp; Jalur Fisik 3D</span>
                    <span class="cable-neatness-badge ${scoreCls}">Skor ${neatness.score}/100 (${neatness.grade})</span>
                  </div>
                  <div class="cable-tidy-btn-row">
                    <button type="button" class="btn btn-secondary btn-sm btn-cable-auto-tidy" data-tidy-preset="ceiling-run" title="Rapikan jalur naik ke plafon 2.75m siku 90° dengan klem otomatis">Rapikan Plafon 90°</button>
                    <button type="button" class="btn btn-secondary btn-sm btn-cable-auto-tidy" data-tidy-preset="skirting-run" title="Rapikan jalur menyusuri skirting lantai 0.25m siku 90°">Skirting Lantai</button>
                    <button type="button" class="btn btn-secondary btn-sm btn-cable-auto-tidy" data-tidy-preset="snap-90-existing" title="Luruskan titik klem yang sudah ditarik ke siku 90°">Siku 90° Klem</button>
                  </div>
                  <div style="display: grid; grid-template-columns: 1fr auto; gap: 8px; align-items: center;">
                    <div style="display: flex; flex-direction: column; gap: 2px;">
                      <label style="font-size: 10px; color: var(--text-muted); font-weight: 600;">Ducting / Jalur Pelindung 3D</label>
                      <select id="prop-cable-conduit-type" style="background: var(--bg-secondary); color: var(--text-primary); border: 1px solid var(--border-color); border-radius: 4px; font-size: 11px; padding: 4px 6px;">
                        <option value="none" ${conduitVal === 'none' ? 'selected' : ''}>Tanpa Ducting (Klem Langsung)</option>
                        <option value="pvc-duct" ${conduitVal === 'pvc-duct' ? 'selected' : ''}>PVC Trunking Duct (Putih)</option>
                        <option value="cable-tray" ${conduitVal === 'cable-tray' ? 'selected' : ''}>Cable Tray Besi (Plafon/Backbone)</option>
                      </select>
                    </div>
                    <label style="display: inline-flex; align-items: center; gap: 5px; font-size: 10.5px; color: var(--text-primary); font-weight: 600; cursor: pointer; padding-top: 14px;">
                      <input type="checkbox" id="prop-cable-show-clips" ${clipsChecked ? 'checked' : ''} style="accent-color: var(--accent-blue);">
                      <span>Klem 3D</span>
                    </label>
                  </div>
                  <div class="cable-neatness-checks">
                    ${(neatness.checks || []).map((ck) => `
                      <div class="cable-check-item ${ck.ok ? 'is-ok' : 'is-warn'}">
                        <span>${uiIcon(ck.ok ? 'check' : 'alert', 11)} ${this.escapeHtml(ck.label)}</span>
                        <span class="cable-check-pts">${ck.score}/${ck.max}</span>
                      </div>
                    `).join('')}
                  </div>
                  ${neatness.tips?.length ? `<div class="cable-neatness-tip">${this.escapeHtml(neatness.tips[0])}</div>` : ''}
                </div>
              `;
            })()}

            <!-- Per-Segment Breakdown & Per-Waypoint 3D Z Control -->
            ${segments.length > 1 ? `
              <div style="grid-column: span 2; display: flex; flex-direction: column; gap: 6px; padding: 8px 10px; background: var(--bg-tertiary); border-radius: 6px; border: 1px solid var(--border-color);">
                <div style="display: flex; align-items: center; justify-content: space-between; gap: 4px;">
                  <span style="font-size: 11px; font-weight: 600; color: var(--text-primary);">
                    Segmen & Level Z Titik Belok (${(cable.route || []).length} titik)
                  </span>
                  <div style="display: flex; gap: 4px;">
                    <button type="button" id="btn-add-mid-waypoint" class="btn btn-secondary btn-sm" style="font-size: 10px; height: 22px; padding: 2px 6px;" title="Tambah titik belok di tengah jalur">+ Titik</button>
                    <button type="button" id="btn-straighten-cable" class="btn btn-secondary btn-sm" style="font-size: 10px; height: 22px; padding: 2px 6px;">
                      Luruskan
                    </button>
                  </div>
                </div>
                <div style="display: flex; flex-direction: column; gap: 3px; max-height: 130px; overflow-y: auto; padding-right: 2px;">
                  ${(cable.route || []).map((wp, idx) => `
                    <div style="display: flex; align-items: center; justify-content: space-between; gap: 4px; font-size: 10.5px; padding: 3px 6px; background: var(--bg-secondary); border-radius: 4px;">
                      <span style="color: var(--text-secondary); font-weight: 600;">Titik ${idx + 1}</span>
                      <div style="display: flex; align-items: center; gap: 3px;">
                        <span style="font-size: 9.5px; color: var(--text-muted);">Z:</span>
                        <button type="button" class="btn btn-secondary btn-sm btn-wp-z-step" data-wp-idx="${idx}" data-delta="-0.2" style="padding: 0 4px; height: 19px; font-size: 9.5px;">▼</button>
                        <input type="number" class="input-wp-z" data-wp-idx="${idx}" min="0.02" max="50" step="0.1"
                               placeholder="${typeof details.elevationZ === 'number' ? details.elevationZ : 'Auto'}"
                               value="${typeof wp.z === 'number' ? wp.z : ''}"
                               style="width: 48px; background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 3px; color: var(--text-primary); font-size: 10.5px; padding: 1px 4px; font-family: var(--font-mono); text-align: center;">
                        <span style="font-size: 9.5px; color: var(--text-muted);">m</span>
                        <button type="button" class="btn btn-secondary btn-sm btn-wp-z-step" data-wp-idx="${idx}" data-delta="0.2" style="padding: 0 4px; height: 19px; font-size: 9.5px;">▲</button>
                        <button type="button" class="btn btn-secondary btn-sm btn-wp-del" data-wp-idx="${idx}" title="Hapus titik belok ini" style="padding: 0 5px; height: 19px; font-size: 10px; color: #ef4444;">&times;</button>
                      </div>
                    </div>
                  `).join('')}
                  ${segments.map((seg, idx) => `
                    <div style="display: flex; align-items: center; justify-content: space-between; font-size: 10px; padding: 2px 6px; color: var(--text-muted);">
                      <span>${idx === 0 ? 'Sumber -> Titik 1' : (idx === segments.length - 1 ? `Titik ${idx} -> Tujuan` : `Titik ${idx} -> Titik ${idx + 1}`)}:</span>
                      <span style="font-family: var(--font-mono);">${seg.toFixed(1)} m</span>
                    </div>
                  `).join('')}
                </div>
              </div>
            ` : `
              <div style="grid-column: span 2; display: flex; align-items: center; justify-content: space-between; gap: 6px; font-size: 11px; color: var(--text-muted); background: var(--bg-secondary); padding: 6px 10px; border-radius: 4px;">
                <span>Titik Belok: <strong>0 titik (Jalur Lurus)</strong></span>
                <button type="button" id="btn-add-mid-waypoint" class="btn btn-secondary btn-sm" style="font-size: 10px; height: 22px; padding: 2px 8px;">+ Tambah Titik Belok 3D</button>
              </div>
            `}

            <div style="grid-column: span 2; display: flex; flex-direction: column; gap: 4px;">
              <label style="font-size: 11px; color: var(--text-muted);">Catatan Rute / Ducting</label>
              <textarea id="prop-cable-notes" rows="2" placeholder="Jalur tray kabel, pipa bawah tanah, atau core FO ke..."
                        style="background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 4px; color: var(--text-primary); font-size: 12px; padding: 5px 8px; resize: vertical;">${this.escapeHtml(cable.notes || '')}</textarea>
            </div>
          </div>
        </div>

        <!-- Section: Detail Spesifikasi & Analisis Rekayasa Jaringan -->
        <div class="panel-section">
          <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px;">
            <span class="section-label" style="margin-bottom: 0;">Detail Spesifikasi & Analisis</span>
            <span style="font-size: 10px; color: var(--text-muted); font-weight: 600;">Metrik Jaringan</span>
          </div>
          <div id="prop-media-details-container">
            ${this.renderMediaDetailsHtml(cable.cableCategory, cable.length || 0, cable.details || {})}
          </div>
        </div>

        <!-- Action Buttons -->
        <div style="display: flex; flex-direction: column; gap: 8px; margin-top: 4px;">
          <button id="btn-save-cable" class="btn btn-primary" style="width: 100%;">
            <i data-lucide="check" style="width: 15px; height: 15px;"></i>
            <span>Simpan Perubahan Jalur</span>
          </button>

          <button id="btn-delete-cable" class="btn btn-sm" style="background-color: rgba(239, 68, 68, 0.15); color: var(--status-offline); border: 1px solid rgba(239, 68, 68, 0.3); width: 100%;">
            <i data-lucide="trash-2" style="width: 13px; height: 13px;"></i>
            <span>Hapus Jalur Kabel</span>
          </button>
        </div>

      </div>
    `;

    if (window.lucide) window.lucide.createIcons();
    this.bindFormHandlers();
  }

  bindFormHandlers() {
    if (!this.currentCable) return;
    const cableId = this.currentCable.id;

    // Close
    document.getElementById('btn-cable-close')?.addEventListener('click', () => {
      this.cableManager.deselectConnection();
    });

    // Copy ID
    document.getElementById('btn-copy-cable-id')?.addEventListener('click', () => {
      navigator.clipboard.writeText(cableId).then(() => {
        showAlertDialog({
          title: 'Berhasil Disalin',
          message: `ID Kabel "${cableId}" berhasil disalin.`,
          tone: 'success'
        });
      });
    });

    // Open Cisco Packet Tracer Port Picker
    document.getElementById('btn-open-port-picker')?.addEventListener('click', () => {
      eventBus.emit('cable:prompt-port-picker', { cableId });
    });

    // Live Topology Connector Style controls (Mode Topologi)
    const patchCabTopo = (stylePatch, rerender = false) => {
      const updated = this.cableManager.updateConnection(cableId, { topologyStyle: stylePatch });
      if (updated) {
        this.currentCable = updated;
        if (rerender) this.renderCableForm(updated);
      }
    };
    document.getElementById('prop-cable-topo-label')?.addEventListener('input', (e) => {
      patchCabTopo({ label: e.target.value }, false);
    });
    this.container.querySelectorAll('[data-cab-topo-route]')?.forEach((btn) => {
      btn.addEventListener('click', () => patchCabTopo({ routing: btn.getAttribute('data-cab-topo-route') }, true));
    });
    document.getElementById('prop-cable-topo-dash')?.addEventListener('change', (e) => {
      patchCabTopo({ dashStyle: e.target.value || '' }, false);
    });
    document.getElementById('prop-cable-topo-width')?.addEventListener('input', (e) => {
      const val = Number(e.target.value) || 2.5;
      const lbl = document.getElementById('prop-cable-topo-wval');
      if (lbl) lbl.textContent = val.toFixed(1);
      patchCabTopo({ lineWidth: val }, false);
    });
    document.getElementById('prop-cable-topo-sarrow')?.addEventListener('change', (e) => {
      patchCabTopo({ startArrow: e.target.value || 'none' }, false);
    });
    document.getElementById('prop-cable-topo-earrow')?.addEventListener('change', (e) => {
      patchCabTopo({ endArrow: e.target.value || 'none' }, false);
    });

    // Live 3D cable diameter scale change
    document.getElementById('prop-cable-diameter-3d')?.addEventListener('change', (e) => {
      const scaleVal = Math.max(0.2, Math.min(10, parseFloat(e.target.value) || 1.0));
      e.target.value = scaleVal;
      const nextDetails = { ...(this.currentCable.details || {}), cableDiameterScale: scaleVal };
      this.cableManager.updateConnection(cableId, { details: nextDetails });
    });

    // Live Pen Tool pathStyle & curveTension changes
    document.getElementById('prop-cable-path-style')?.addEventListener('change', (e) => {
      const nextStyle = e.target.value || 'curve';
      const nextDetails = { ...(this.currentCable.details || {}), pathStyle: nextStyle };
      this.cableManager.updateConnection(cableId, { details: nextDetails });
    });

    const tensionInput = document.getElementById('prop-cable-curve-tension');
    const applyCurveTension = (val) => {
      const tensionVal = Math.max(0, Math.min(0.8, parseFloat(val) || 0.38));
      const curCab = this.cableManager.getConnectionById(cableId) || this.currentCable;
      const nextDetails = { ...(curCab?.details || {}), curveTension: tensionVal, pathStyle: 'curve' };
      const pathSelect = document.getElementById('prop-cable-path-style');
      if (pathSelect && pathSelect.value !== 'curve') pathSelect.value = 'curve';
      const updated = this.cableManager.updateConnection(cableId, { details: nextDetails });
      if (updated) this.currentCable = updated;
    };
    tensionInput?.addEventListener('input', (e) => applyCurveTension(e.target.value));
    tensionInput?.addEventListener('change', (e) => {
      const tensionVal = Math.max(0, Math.min(0.8, parseFloat(e.target.value) || 0.38));
      e.target.value = tensionVal;
      applyCurveTension(tensionVal);
    });

    // Live 3D Patch Cord Curve Shaping Controls (Bow Out, Side Offset, Sag Drop & Presets)
    const bowInput = document.getElementById('prop-cable-bow');
    const bowSlider = document.getElementById('prop-cable-bow-slider');
    const sideInput = document.getElementById('prop-cable-side');
    const sideSlider = document.getElementById('prop-cable-side-slider');
    const sagInput = document.getElementById('prop-cable-sag');
    const sagSlider = document.getElementById('prop-cable-sag-slider');

    const applyCurveShapePatch = (patch, extraCableUpdates = null) => {
      const curCab = this.cableManager.getConnectionById(cableId) || this.currentCable;
      const nextDetails = { ...(curCab?.details || {}), ...patch, pathStyle: 'curve' };
      const pathSelect = document.getElementById('prop-cable-path-style');
      if (pathSelect && pathSelect.value !== 'curve') pathSelect.value = 'curve';

      if (patch.bowOut !== undefined) {
        if (bowInput && document.activeElement !== bowInput) {
          bowInput.value = patch.bowOut === null ? '' : patch.bowOut;
        }
        if (bowSlider && document.activeElement !== bowSlider) {
          bowSlider.value = patch.bowOut === null ? 0.22 : patch.bowOut;
        }
      }
      if (patch.sideOffset !== undefined) {
        if (sideInput && document.activeElement !== sideInput) sideInput.value = patch.sideOffset;
        if (sideSlider && document.activeElement !== sideSlider) sideSlider.value = patch.sideOffset;
      }
      if (patch.sagDrop !== undefined) {
        if (sagInput && document.activeElement !== sagInput) {
          sagInput.value = patch.sagDrop === null ? '' : patch.sagDrop;
        }
        if (sagSlider && document.activeElement !== sagSlider) {
          sagSlider.value = patch.sagDrop === null ? 0.1 : patch.sagDrop;
        }
      }
      const payload = { ...(extraCableUpdates || {}), details: nextDetails };
      const updated = this.cableManager.updateConnection(cableId, payload);
      if (updated) this.currentCable = updated;
    };

    const clampRange = (val, min, max, fallback = 0) => {
      const n = parseFloat(val);
      if (isNaN(n)) return fallback;
      return Number(Math.max(min, Math.min(max, n)).toFixed(2));
    };

    bowSlider?.addEventListener('input', (e) => {
      const val = clampRange(e.target.value, -1.5, 3.0, 0.22);
      if (bowInput) bowInput.value = val;
      applyCurveShapePatch({ bowOut: val });
    });
    const handleBowNum = (e, isChange) => {
      const raw = e.target.value.trim();
      if (raw === '') {
        if (isChange) applyCurveShapePatch({ bowOut: null });
        return;
      }
      const val = clampRange(raw, -1.5, 3.0, 0.22);
      if (isChange) e.target.value = val;
      if (bowSlider) bowSlider.value = val;
      applyCurveShapePatch({ bowOut: val });
    };
    bowInput?.addEventListener('input', (e) => handleBowNum(e, false));
    bowInput?.addEventListener('change', (e) => handleBowNum(e, true));

    sideSlider?.addEventListener('input', (e) => {
      const val = clampRange(e.target.value, -3.0, 3.0, 0);
      if (sideInput) sideInput.value = val;
      applyCurveShapePatch({ sideOffset: val });
    });
    const handleSideNum = (e, isChange) => {
      const raw = e.target.value.trim();
      if (raw === '' && !isChange) return;
      const val = clampRange(raw, -3.0, 3.0, 0);
      if (isChange) e.target.value = val;
      if (sideSlider) sideSlider.value = val;
      applyCurveShapePatch({ sideOffset: val });
    };
    sideInput?.addEventListener('input', (e) => handleSideNum(e, false));
    sideInput?.addEventListener('change', (e) => handleSideNum(e, true));

    sagSlider?.addEventListener('input', (e) => {
      const val = clampRange(e.target.value, -1.5, 2.5, 0.1);
      if (sagInput) sagInput.value = val;
      applyCurveShapePatch({ sagDrop: val });
    });
    const handleSagNum = (e, isChange) => {
      const raw = e.target.value.trim();
      if (raw === '') {
        if (isChange) applyCurveShapePatch({ sagDrop: null });
        return;
      }
      const val = clampRange(raw, -1.5, 2.5, 0.1);
      if (isChange) e.target.value = val;
      if (sagSlider) sagSlider.value = val;
      applyCurveShapePatch({ sagDrop: val });
    };
    sagInput?.addEventListener('input', (e) => handleSagNum(e, false));
    sagInput?.addEventListener('change', (e) => handleSagNum(e, true));

    document.querySelectorAll('.btn-cable-curve-preset').forEach((btn) => {
      btn.addEventListener('click', () => {
        const bowAttr = btn.getAttribute('data-bow');
        const sideAttr = btn.getAttribute('data-side');
        const sagAttr = btn.getAttribute('data-sag');
        applyCurveShapePatch({
          bowOut: bowAttr === 'auto' ? null : clampRange(bowAttr, -1.5, 3.0, 0.22),
          sideOffset: clampRange(sideAttr, -3.0, 3.0, 0),
          sagDrop: sagAttr === 'auto' ? null : clampRange(sagAttr, -1.5, 2.5, 0.1),
          elevationZ: null
        }, { route: [] });
        this.renderCableForm(this.cableManager.getConnectionById(cableId));
      });
    });

    // Live 3D Cable Z-Level elevation controls
    const applyCableElevZ = (val) => {
      const nextZ = (val === null || val === '' || isNaN(Number(val)))
        ? null
        : Number(Math.max(0.02, Math.min(50, Number(val))).toFixed(2));
      const nextDetails = { ...(this.currentCable.details || {}), elevationZ: nextZ };
      this.cableManager.updateConnection(cableId, { details: nextDetails });
      this.renderCableForm(this.cableManager.getConnectionById(cableId));
    };

    document.getElementById('prop-cable-elev-z')?.addEventListener('change', (e) => {
      const raw = e.target.value.trim();
      applyCableElevZ(raw === '' ? null : parseFloat(raw));
    });

    document.getElementById('btn-cable-z-up')?.addEventListener('click', () => {
      const cur = typeof this.currentCable.details?.elevationZ === 'number' ? this.currentCable.details.elevationZ : 0.4;
      applyCableElevZ(cur + 0.2);
    });

    document.getElementById('btn-cable-z-down')?.addEventListener('click', () => {
      const cur = typeof this.currentCable.details?.elevationZ === 'number' ? this.currentCable.details.elevationZ : 0.4;
      applyCableElevZ(Math.max(0.02, cur - 0.2));
    });

    document.querySelectorAll('.cable-z-preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const zAttr = btn.getAttribute('data-z');
        applyCableElevZ(zAttr === 'auto' ? null : parseFloat(zAttr));
      });
    });

    // Add midpoint waypoint directly from panel for 3D Z shaping
    document.getElementById('btn-add-mid-waypoint')?.addEventListener('click', () => {
      const cab = this.cableManager.getConnectionById(cableId);
      const srcDev = this.deviceManager.getDeviceById(cab?.source);
      const dstDev = this.deviceManager.getDeviceById(cab?.destination);
      if (!cab || !srcDev || !dstDev) return;
      const route = Array.isArray(cab.route) ? cab.route.map((p) => ({ ...p })) : [];
      const prev = route.length > 0 ? route[route.length - 1] : srcDev.position;
      const midX = Number(((prev.x + dstDev.position.x) * 0.5).toFixed(4));
      const midY = Number(((prev.y + dstDev.position.y) * 0.5).toFixed(4));
      const defaultZ = typeof cab.details?.elevationZ === 'number' ? cab.details.elevationZ : 1.2;
      route.push({ x: midX, y: midY, z: defaultZ });
      this.cableManager.updateConnection(cableId, { route });
      this.renderCableForm(this.cableManager.getConnectionById(cableId));
    });

    // Per-waypoint Z controls
    const updateWaypointZ = (idx, nextZ) => {
      const cab = this.cableManager.getConnectionById(cableId);
      if (!cab || !Array.isArray(cab.route) || !cab.route[idx]) return;
      const route = cab.route.map((p) => ({ ...p }));
      if (nextZ === null || nextZ === '' || isNaN(Number(nextZ))) {
        delete route[idx].z;
      } else {
        route[idx].z = Number(Math.max(0.02, Math.min(50, Number(nextZ))).toFixed(2));
      }
      this.cableManager.updateConnection(cableId, { route });
      this.renderCableForm(this.cableManager.getConnectionById(cableId));
    };

    document.querySelectorAll('.input-wp-z').forEach((inp) => {
      inp.addEventListener('change', (e) => {
        const idx = parseInt(inp.getAttribute('data-wp-idx'), 10);
        const raw = e.target.value.trim();
        updateWaypointZ(idx, raw === '' ? null : parseFloat(raw));
      });
    });

    document.querySelectorAll('.btn-wp-z-step').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.getAttribute('data-wp-idx'), 10);
        const delta = parseFloat(btn.getAttribute('data-delta') || '0.2');
        const cab = this.cableManager.getConnectionById(cableId);
        const curZ = typeof cab?.route?.[idx]?.z === 'number'
          ? cab.route[idx].z
          : (typeof cab?.details?.elevationZ === 'number' ? cab.details.elevationZ : 0.4);
        updateWaypointZ(idx, curZ + delta);
      });
    });

    document.querySelectorAll('.btn-wp-del').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.getAttribute('data-wp-idx'), 10);
        const cab = this.cableManager.getConnectionById(cableId);
        if (!cab || !Array.isArray(cab.route)) return;
        const route = cab.route.filter((_, i) => i !== idx);
        this.cableManager.updateConnection(cableId, { route });
        this.renderCableForm(this.cableManager.getConnectionById(cableId));
      });
    });

    // Go to source
    document.getElementById('btn-goto-source')?.addEventListener('click', () => {
      const srcDev = this.deviceManager.getDeviceById(this.currentCable.source);
      if (srcDev) {
        eventBus.emit('viewport:center-on', srcDev.position);
      }
    });

    // Go to destination
    document.getElementById('btn-goto-dest')?.addEventListener('click', () => {
      const destDev = this.deviceManager.getDeviceById(this.currentCable.destination);
      if (destDev) {
        eventBus.emit('viewport:center-on', destDev.position);
      }
    });

    // Phase 7: Auto-Tidy 90°, Conduit/Ducting & 3D Clips Handlers
    document.querySelectorAll('.btn-cable-auto-tidy').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = btn.getAttribute('data-tidy-preset') || 'ceiling-run';
        const map3d = window.__netmapApp?.map3DEngine;
        const wallSnapFn = (map3d && map3d.isActive && typeof map3d.snapNormalizedPointToNearestWall3D === 'function')
          ? (nx, ny, z) => map3d.snapNormalizedPointToNearestWall3D(nx, ny, z)
          : null;
        const updated = this.cableManager.applyAutoTidy?.(cableId, { preset, wallSnapFn });
        if (updated) {
          this.currentCable = updated;
          if (map3d?.isActive) map3d.syncCables?.();
          this.renderCableForm(updated);
        }
      });
    });

    document.getElementById('prop-cable-conduit-type')?.addEventListener('change', (e) => {
      const conduitType = e.target.value || 'none';
      const curCab = this.cableManager.getConnectionById(cableId) || this.currentCable;
      const updated = this.cableManager.updateConnection(cableId, {
        details: { ...(curCab?.details || {}), conduitType }
      });
      if (updated) {
        this.currentCable = updated;
        if (window.__netmapApp?.map3DEngine?.isActive) window.__netmapApp.map3DEngine.syncCables?.();
      }
    });

    document.getElementById('prop-cable-show-clips')?.addEventListener('change', (e) => {
      const showClips3d = Boolean(e.target.checked);
      const curCab = this.cableManager.getConnectionById(cableId) || this.currentCable;
      const updated = this.cableManager.updateConnection(cableId, {
        details: { ...(curCab?.details || {}), showClips3d }
      });
      if (updated) {
        this.currentCable = updated;
        if (window.__netmapApp?.map3DEngine?.isActive) window.__netmapApp.map3DEngine.syncCables?.();
      }
    });

    // Straighten cable (clear waypoints)
    document.getElementById('btn-straighten-cable')?.addEventListener('click', () => {
      this.cableManager.updateConnection(cableId, { route: [] });
      this.renderCableForm(this.cableManager.getConnectionById(cableId));
    });

    // Delete cable
    document.getElementById('btn-delete-cable')?.addEventListener('click', async () => {
      const cabName = this.currentCable?.name || cableId;
      const confirmed = await showConfirmDialog({
        title: 'Hapus Jalur Kabel',
        message: `Yakin ingin menghapus jalur kabel "${cabName}"?`,
        tip: 'Tindakan ini dapat dibatalkan sewaktu-waktu dengan menekan Ctrl + Z (Undo).',
        confirmText: 'Hapus',
        danger: true
      });
      if (confirmed) {
        this.cableManager.deleteConnection(cableId);
      }
    });

    // Status select change -> update status live on canvas immediately
    document.getElementById('prop-cable-status')?.addEventListener('change', (e) => {
      const newStatus = e.target.value;
      this.cableManager.updateConnection(cableId, { status: newStatus });
      const updatedCable = this.cableManager.getConnectionById(cableId);
      this.renderCableForm(updatedCable);
    });

    // Category change -> update cable category & automatically change color to new category color
    document.getElementById('prop-cable-category')?.addEventListener('change', (e) => {
      const newCat = e.target.value;
      const catDef = CABLE_CATEGORIES[newCat] || CABLE_CATEGORIES['cat6'];
      const mediaType = getMediaTypeByCableCategory(newCat);

      this.cableManager.updateConnection(cableId, {
        cableCategory: newCat,
        type: catDef.type || mediaType,
        customColor: '' // Reset custom color to follow standard category color
      });

      const updatedCable = this.cableManager.getConnectionById(cableId);
      this.renderCableForm(updatedCable);
    });

    // Custom Color Handlers
    const colorPicker = document.getElementById('prop-cable-custom-color');
    const hexInput = document.getElementById('prop-cable-custom-hex');
    const previewDot = document.getElementById('cable-color-preview-dot');
    const colorBadge = document.getElementById('prop-cable-color-mode-badge');
    const pickerBox = document.getElementById('cable-color-picker-box');

    const applyCustomColor = (hexVal) => {
      if (!/^#[0-9A-Fa-f]{6}$/.test(hexVal)) return;

      this.cableManager.updateConnection(cableId, { customColor: hexVal });
      this.currentCable.customColor = hexVal;

      if (colorPicker) colorPicker.value = hexVal;
      if (hexInput) hexInput.value = hexVal.toUpperCase();
      if (pickerBox) pickerBox.style.backgroundColor = hexVal;
      if (previewDot) {
        previewDot.style.backgroundColor = hexVal;
        previewDot.style.boxShadow = `0 0 6px ${hexVal}88`;
      }
      if (colorBadge) {
        colorBadge.innerText = 'Custom';
        colorBadge.style.background = 'rgba(245, 158, 11, 0.15)';
        colorBadge.style.color = '#b45309';
        colorBadge.style.borderColor = 'rgba(245, 158, 11, 0.3)';
      }
      const resetBtn = document.getElementById('btn-reset-cable-color');
      if (resetBtn) resetBtn.style.opacity = '1';

      document.querySelectorAll('.cable-swatch-btn').forEach((btn) => {
        const swatchCol = btn.getAttribute('data-color');
        btn.style.borderColor = (swatchCol && swatchCol.toLowerCase() === hexVal.toLowerCase()) 
          ? 'var(--text-primary)' 
          : 'transparent';
      });
    };

    colorPicker?.addEventListener('input', (e) => applyCustomColor(e.target.value));
    colorPicker?.addEventListener('change', (e) => applyCustomColor(e.target.value));

    hexInput?.addEventListener('input', (e) => {
      let val = e.target.value.trim();
      if (!val.startsWith('#') && val.length > 0) val = '#' + val;
      if (/^#[0-9A-Fa-f]{6}$/.test(val)) {
        applyCustomColor(val);
      }
    });

    document.querySelectorAll('.cable-swatch-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const col = btn.getAttribute('data-color');
        if (col) applyCustomColor(col);
      });
    });

    document.getElementById('btn-reset-cable-color')?.addEventListener('click', () => {
      this.cableManager.updateConnection(cableId, { customColor: '' });
      this.currentCable.customColor = '';
      const updatedCable = this.cableManager.getConnectionById(cableId);
      this.renderCableForm(updatedCable);
    });

    // Real-Time Physical Engineering Parameter Handlers
    const vSrcInput = document.getElementById('prop-cable-v-src');
    const vDestInput = document.getElementById('prop-cable-v-dest');
    const loopInput = document.getElementById('prop-cable-loop');
    const slackSelect = document.getElementById('prop-cable-slack');

    const recalculatePhysicalValues = () => {
      const vSrc = Math.max(0, parseFloat(vSrcInput?.value || '0'));
      const vDest = Math.max(0, parseFloat(vDestInput?.value || '0'));
      const sLoop = Math.max(0, parseFloat(loopInput?.value || '0'));
      const sMargin = Math.max(0, parseFloat(slackSelect?.value || '5'));

      const updated = this.cableManager.updateConnection(cableId, {
        details: {
          verticalDropSource: vSrc,
          verticalDropDest: vDest,
          serviceLoopMeters: sLoop,
          slackMarginPercent: sMargin
        }
      });

      if (updated) {
        this.currentCable = updated;
        const details = updated.details || {};
        const vTotal = typeof details.verticalTotal === 'number' ? details.verticalTotal : (vSrc + vDest);
        const sAmount = typeof details.slackAmount === 'number' ? details.slackAmount : 0;
        const total = updated.length || 0;

        // Update BOM Card
        const vEl = document.getElementById('bom-vertical-val');
        if (vEl) vEl.textContent = `+${vTotal.toFixed(1)} m`;

        const loopEl = document.getElementById('bom-loop-val');
        if (loopEl) loopEl.textContent = `+${sLoop.toFixed(1)} m`;

        const slackEl = document.getElementById('bom-slack-val');
        if (slackEl) slackEl.textContent = `+${sAmount.toFixed(1)} m`;

        const badgeEl = document.getElementById('bom-total-badge');
        if (badgeEl) badgeEl.textContent = `${total.toFixed(1)} Meter`;

        const lenInput = document.getElementById('prop-cable-length');
        if (lenInput && updated.lengthMode === 'auto') {
          lenInput.value = total.toFixed(1);
        }

        // Refresh technical network metrics box
        const cat = document.getElementById('prop-cable-category')?.value || 'cat6';
        const mediaContainer = document.getElementById('prop-media-details-container');
        if (mediaContainer) {
          mediaContainer.innerHTML = this.renderMediaDetailsHtml(cat, total, updated.details || {});
          if (window.lucide) window.lucide.createIcons();
        }
      }
    };

    vSrcInput?.addEventListener('input', recalculatePhysicalValues);
    vDestInput?.addEventListener('input', recalculatePhysicalValues);
    loopInput?.addEventListener('input', recalculatePhysicalValues);
    slackSelect?.addEventListener('change', recalculatePhysicalValues);

    // Length change handler (Manual mode or override)
    document.getElementById('prop-cable-length')?.addEventListener('input', (e) => {
      const newLen = parseFloat(e.target.value || '0');
      const cat = document.getElementById('prop-cable-category')?.value || 'cat6';
      const container = document.getElementById('prop-media-details-container');
      if (container) {
        container.innerHTML = this.renderMediaDetailsHtml(cat, newLen, this.currentCable.details || {});
        if (window.lucide) window.lucide.createIcons();
      }
    });

    // Length mode change
    document.getElementById('prop-cable-len-mode')?.addEventListener('change', (e) => {
      const mode = e.target.value;
      if (mode === 'auto') {
        const sourceDev = this.deviceManager.getDeviceById(this.currentCable.source);
        const destDev = this.deviceManager.getDeviceById(this.currentCable.destination);
        const autoLen = this.cableManager.calculateEstimatedLength(this.currentCable, sourceDev, destDev);
        this.cableManager.updateConnection(cableId, { lengthMode: 'auto', length: autoLen });
        const updatedCable = this.cableManager.getConnectionById(cableId);
        this.renderCableForm(updatedCable);
      } else {
        this.cableManager.updateConnection(cableId, { lengthMode: 'manual' });
      }
    });

    // Save changes
    document.getElementById('btn-save-cable')?.addEventListener('click', () => {
      const nameInput = document.getElementById('prop-cable-name');
      const statusSelect = document.getElementById('prop-cable-status');
      const catSelect = document.getElementById('prop-cable-category');
      const lengthInput = document.getElementById('prop-cable-length');
      const lenModeSelect = document.getElementById('prop-cable-len-mode');
      const notesInput = document.getElementById('prop-cable-notes');

      const currentCategory = catSelect?.value || 'cat6';
      const mediaType = getMediaTypeByCableCategory(currentCategory);
      const details = { ...(this.currentCable.details || {}) };
      const diam3dInput = document.getElementById('prop-cable-diameter-3d');
      if (diam3dInput) {
        details.cableDiameterScale = Math.max(0.2, Math.min(10, parseFloat(diam3dInput.value) || 1.0));
      }
      const pathStyleSelect = document.getElementById('prop-cable-path-style');
      if (pathStyleSelect) {
        details.pathStyle = pathStyleSelect.value || 'curve';
      }
      const tensionInput = document.getElementById('prop-cable-curve-tension');
      if (tensionInput) {
        details.curveTension = Math.max(0, Math.min(0.8, parseFloat(tensionInput.value) || 0.38));
      }
      const bowInput = document.getElementById('prop-cable-bow');
      if (bowInput) {
        const rawBow = bowInput.value.trim();
        details.bowOut = rawBow === '' ? null : Number(Math.max(-1.5, Math.min(3.0, parseFloat(rawBow) || 0)).toFixed(2));
      }
      const sideInput = document.getElementById('prop-cable-side');
      if (sideInput) {
        details.sideOffset = Number(Math.max(-3.0, Math.min(3.0, parseFloat(sideInput.value) || 0)).toFixed(2));
      }
      const sagInput = document.getElementById('prop-cable-sag');
      if (sagInput) {
        const rawSag = sagInput.value.trim();
        details.sagDrop = rawSag === '' ? null : Number(Math.max(-1.5, Math.min(2.5, parseFloat(rawSag) || 0)).toFixed(2));
      }

      // Collect technical media properties
      if (mediaType === 'fiber') {
        const coreCountEl = document.getElementById('detail-fiber-cores');
        const tubeEl = document.getElementById('detail-fiber-tube');
        const connSrcEl = document.getElementById('detail-fiber-conn-src');
        const connDestEl = document.getElementById('detail-fiber-conn-dest');
        const activeCoresEl = document.getElementById('detail-fiber-active-cores');
        const waveEl = document.getElementById('detail-fiber-wave');

        if (coreCountEl) details.fiberCoreCount = parseInt(coreCountEl.value, 10);
        if (tubeEl) details.tubeColor = tubeEl.value;
        if (connSrcEl) details.connectorSource = connSrcEl.value;
        if (connDestEl) details.connectorDest = connDestEl.value;
        if (activeCoresEl) details.fiberActiveCores = activeCoresEl.value.trim();
        if (waveEl) details.wavelength = waveEl.value;
      } else if (mediaType === 'twisted-pair') {
        const shieldEl = document.getElementById('detail-lan-shield');
        const standardEl = document.getElementById('detail-lan-standard');
        const poeEl = document.getElementById('detail-lan-poe');
        const jacketEl = document.getElementById('detail-lan-jacket');
        const portSrcEl = document.getElementById('detail-lan-port-src');
        const portDestEl = document.getElementById('detail-lan-port-dest');

        if (shieldEl) details.shielding = shieldEl.value;
        if (standardEl) details.wiringStandard = standardEl.value;
        if (poeEl) details.poeSupport = poeEl.value;
        if (jacketEl) details.jacketType = jacketEl.value;
        if (portSrcEl) details.portSource = portSrcEl.value.trim();
        if (portDestEl) details.portDestination = portDestEl.value.trim();
      } else if (mediaType === 'coaxial') {
        const coaxTypeEl = document.getElementById('detail-coax-type');
        const impedanceEl = document.getElementById('detail-coax-impedance');
        const coaxConnEl = document.getElementById('detail-coax-conn');
        const siameseEl = document.getElementById('detail-coax-siamese');

        if (coaxTypeEl) details.coaxType = coaxTypeEl.value;
        if (impedanceEl) details.impedance = impedanceEl.value;
        if (coaxConnEl) details.coaxConnector = coaxConnEl.value;
        if (siameseEl) details.isSiamese = siameseEl.checked;
      } else if (mediaType === 'wireless') {
        const freqEl = document.getElementById('detail-wireless-freq');
        const widthEl = document.getElementById('detail-wireless-width');
        const rssiEl = document.getElementById('detail-wireless-rssi');

        if (freqEl) details.frequency = freqEl.value;
        if (widthEl) details.channelWidth = widthEl.value;
        if (rssiEl) details.signalRssi = rssiEl.value.trim();
      }

      const updates = {
        name: nameInput?.value.trim() || 'Cable Link',
        status: statusSelect?.value || 'active',
        cableCategory: currentCategory,
        customColor: this.currentCable.customColor || '',
        length: parseFloat(lengthInput?.value || '0'),
        lengthMode: lenModeSelect?.value || 'auto',
        details: details,
        notes: notesInput?.value.trim() || ''
      };

      const updated = this.cableManager.updateConnection(cableId, updates);
      if (updated) {
        this.renderCableForm(updated);
      }
    });
  }

  bindEvents() {
    eventBus.on('connection:selected', (cable) => {
      if (stateManager.getWorkspaceMode?.() === 'build') {
        this.currentCable = null;
        return;
      }
      stateManager.clearInspectedRoom3d?.({ silent: true });
      this.renderCableForm(cable);
    });

    eventBus.on('connection:updated', (cable) => {
      if (!cable || this.currentCable?.id !== cable.id) return;
      const prevRouteLen = Array.isArray(this.currentCable.route) ? this.currentCable.route.length : 0;
      const nextRouteLen = Array.isArray(cable.route) ? cable.route.length : 0;
      const prevStyle = this.currentCable.details?.pathStyle;
      const nextStyle = cable.details?.pathStyle;
      this.currentCable = cable;
      if (prevRouteLen !== nextRouteLen || prevStyle !== nextStyle) {
        this.renderCableForm(cable);
        return;
      }
      const d = cable.details || {};
      const syncPair = (numId, sldId, rawVal, sliderFallback) => {
        const numEl = document.getElementById(numId);
        const sldEl = document.getElementById(sldId);
        if (numEl && document.activeElement !== numEl) {
          numEl.value = (typeof rawVal === 'number' && !isNaN(rawVal)) ? rawVal : '';
        }
        if (sldEl && document.activeElement !== sldEl) {
          sldEl.value = (typeof rawVal === 'number' && !isNaN(rawVal)) ? rawVal : sliderFallback;
        }
      };
      syncPair('prop-cable-bow', 'prop-cable-bow-slider', d.bowOut, 0.22);
      syncPair('prop-cable-side', 'prop-cable-side-slider', typeof d.sideOffset === 'number' ? d.sideOffset : 0, 0);
      syncPair('prop-cable-sag', 'prop-cable-sag-slider', d.sagDrop, 0.1);
      const topoLabelEl = document.getElementById('prop-cable-topo-label');
      if (topoLabelEl && document.activeElement !== topoLabelEl) {
        topoLabelEl.value = cable.topologyStyle?.label || '';
      }
    });

    eventBus.on('connection:deselected', () => {
      this.currentCable = null;
      const hasSelAnno = (stateManager.getSelectedTopologyAnnotationIds?.()?.length || 0) > 0;
      if (!this.deviceManager.selectedDeviceId && !stateManager.getInspectedRoom3dId?.() && !hasSelAnno) {
        this.renderEmpty();
      }
    });

    eventBus.on('connection:deleted', ({ connectionId }) => {
      if (this.currentCable?.id === connectionId) {
        this.currentCable = null;
        const hasSelAnno = (stateManager.getSelectedTopologyAnnotationIds?.()?.length || 0) > 0;
        if (!stateManager.getInspectedRoom3dId?.() && !hasSelAnno) {
          this.renderEmpty();
        }
      }
    });

    eventBus.on('map:scale-calibrated', () => {
      if (this.currentCable) {
        const updated = this.cableManager.getConnectionById(this.currentCable.id);
        if (updated) this.renderCableForm(updated);
      }
    });
  }

  renderEmpty() {
    this.container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">
          <i data-lucide="mouse-pointer-click" style="width: 22px; height: 22px;"></i>
        </div>
        <div class="empty-state-text">Belum ada perangkat terpilih</div>
        <div class="empty-state-hint">
          Klik salah satu marker perangkat pada denah atau garis koneksi kabel untuk membuka konfigurasi teknis.
        </div>
      </div>
    `;
    if (window.lucide) window.lucide.createIcons();
  }

  /**
   * Render dynamic technical detail form & network performance analysis
   * @param {string} category 
   * @param {number} length 
   * @param {Object} details 
   * @returns {string}
   */
  renderMediaDetailsHtml(category, length, details = {}) {
    const mediaType = getMediaTypeByCableCategory(category);
    const catDef = CABLE_CATEGORIES[category] || CABLE_CATEGORIES.cat6;
    const len = Number(length) || 0;

    // Calculate network performance metrics
    const metrics = calculateNetworkPerformanceMetrics({
      totalLength: len,
      horizontalLength: details.horizontalLength || len,
      category,
      poeSupport: details.poeSupport || 'poe+'
    });

    if (mediaType === 'fiber') {
      const fiberType = category === 'fiber-mm' ? 'mm' : 'sm';
      const estLoss = metrics.attenuationDb;
      const coreCount = details.fiberCoreCount || (category === 'fiber-mm' ? 4 : 12);
      const activeCores = details.fiberActiveCores || 'Core 1-2 (Uplink Tx/Rx)';
      const connSrc = details.connectorSource || 'LC/UPC';
      const connDest = details.connectorDest || 'LC/UPC';
      const wave = details.wavelength || (fiberType === 'sm' ? '1310/1550nm (OS2)' : '850/1300nm (OM3)');
      const tube = details.tubeColor || 'Biru (Tube 1)';

      return `
        <!-- Fiber Optic Details Card -->
        <div style="background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 6px; padding: 10px; display: flex; flex-direction: column; gap: 8px;">
          <div style="display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid var(--border-color); padding-bottom: 6px;">
            <div style="display: flex; align-items: center; gap: 6px;">
              <span style="width: 10px; height: 10px; border-radius: 50%; background: ${catDef.color};"></span>
              <span style="font-size: 11px; font-weight: 700; color: var(--text-primary); text-transform: uppercase;">
                ${fiberType === 'sm' ? 'Fiber Optik Single Mode (OS2)' : 'Fiber Optik Multi Mode (OM3/OM4)'}
              </span>
            </div>
            <span style="font-size: 10px; color: var(--text-muted); font-family: var(--font-mono);">
              ${fiberType === 'sm' ? '9/125 µm' : '50/125 µm'}
            </span>
          </div>

          <!-- Real-Time Optical Budget & Latency Box -->
          <div style="background: var(--bg-primary); border: 1px solid var(--border-color); border-radius: 4px; padding: 6px 8px; display: flex; flex-direction: column; gap: 4px; font-size: 11px;">
            <div style="display: flex; align-items: center; justify-content: space-between;">
              <span style="color: var(--text-muted);">Estimasi Redaman (Optical Loss):</span>
              <span style="font-weight: 700; color: ${estLoss > 3.0 ? 'var(--status-warning)' : 'var(--status-online)'}; font-family: var(--font-mono);">
                ${estLoss.toFixed(2)} dB (${len.toFixed(1)}m)
              </span>
            </div>
            <div style="display: flex; align-items: center; justify-content: space-between;">
              <span style="color: var(--text-muted);">Latensi Propagasi Fisik:</span>
              <span style="font-weight: 600; color: var(--text-primary); font-family: var(--font-mono);">
                ${metrics.latency.delayNanoseconds} ns (${metrics.latency.delayMicroseconds} µs)
              </span>
            </div>
          </div>

          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
            <div style="display: flex; flex-direction: column; gap: 2px;">
              <label style="font-size: 10px; color: var(--text-muted);">Jumlah Core</label>
              <select id="detail-fiber-cores" style="background: var(--bg-primary); color: var(--text-primary); border: 1px solid var(--border-color); border-radius: 4px; font-size: 11px; padding: 4px 6px;">
                <option value="2" ${coreCount == 2 ? 'selected' : ''}>2 Core (Duplex)</option>
                <option value="4" ${coreCount == 4 ? 'selected' : ''}>4 Core</option>
                <option value="6" ${coreCount == 6 ? 'selected' : ''}>6 Core</option>
                <option value="8" ${coreCount == 8 ? 'selected' : ''}>8 Core</option>
                <option value="12" ${coreCount == 12 ? 'selected' : ''}>12 Core (Standar)</option>
                <option value="24" ${coreCount == 24 ? 'selected' : ''}>24 Core (Backbone)</option>
                <option value="48" ${coreCount == 48 ? 'selected' : ''}>48 Core (Trunk)</option>
                <option value="96" ${coreCount == 96 ? 'selected' : ''}>96 Core (High Dens)</option>
              </select>
            </div>

            <div style="display: flex; flex-direction: column; gap: 2px;">
              <label style="font-size: 10px; color: var(--text-muted);">Warna Tube (TIA-598)</label>
              <select id="detail-fiber-tube" style="background: var(--bg-primary); color: var(--text-primary); border: 1px solid var(--border-color); border-radius: 4px; font-size: 11px; padding: 4px 6px;">
                <option value="Biru (Tube 1)" ${tube.includes('Biru') ? 'selected' : ''}>Biru (Tube 1)</option>
                <option value="Oranye (Tube 2)" ${tube.includes('Oranye') ? 'selected' : ''}>Oranye (Tube 2)</option>
                <option value="Hijau (Tube 3)" ${tube.includes('Hijau') ? 'selected' : ''}>Hijau (Tube 3)</option>
                <option value="Cokelat (Tube 4)" ${tube.includes('Cokelat') ? 'selected' : ''}>Cokelat (Tube 4)</option>
                <option value="Abu-abu (Tube 5)" ${tube.includes('Abu-abu') ? 'selected' : ''}>Abu-abu (Tube 5)</option>
                <option value="Putih (Tube 6)" ${tube.includes('Putih') ? 'selected' : ''}>Putih (Tube 6)</option>
              </select>
            </div>

            <div style="display: flex; flex-direction: column; gap: 2px;">
              <label style="font-size: 10px; color: var(--text-muted);">Konektor Sumber (A)</label>
              <select id="detail-fiber-conn-src" style="background: var(--bg-primary); color: var(--text-primary); border: 1px solid var(--border-color); border-radius: 4px; font-size: 11px; padding: 4px 6px;">
                <option value="LC/UPC" ${connSrc === 'LC/UPC' ? 'selected' : ''}>LC/UPC (Biru)</option>
                <option value="LC/APC" ${connSrc === 'LC/APC' ? 'selected' : ''}>LC/APC (Hijau)</option>
                <option value="SC/UPC" ${connSrc === 'SC/UPC' ? 'selected' : ''}>SC/UPC (Biru)</option>
                <option value="SC/APC" ${connSrc === 'SC/APC' ? 'selected' : ''}>SC/APC (Hijau)</option>
                <option value="FC/UPC" ${connSrc === 'FC/UPC' ? 'selected' : ''}>FC/UPC (Ulir)</option>
                <option value="ST" ${connSrc === 'ST' ? 'selected' : ''}>ST (Bayonet)</option>
                <option value="MPO/MTP" ${connSrc === 'MPO/MTP' ? 'selected' : ''}>MPO/MTP (Multi)</option>
              </select>
            </div>

            <div style="display: flex; flex-direction: column; gap: 2px;">
              <label style="font-size: 10px; color: var(--text-muted);">Konektor Tujuan (B)</label>
              <select id="detail-fiber-conn-dest" style="background: var(--bg-primary); color: var(--text-primary); border: 1px solid var(--border-color); border-radius: 4px; font-size: 11px; padding: 4px 6px;">
                <option value="LC/UPC" ${connDest === 'LC/UPC' ? 'selected' : ''}>LC/UPC (Biru)</option>
                <option value="LC/APC" ${connDest === 'LC/APC' ? 'selected' : ''}>LC/APC (Hijau)</option>
                <option value="SC/UPC" ${connDest === 'SC/UPC' ? 'selected' : ''}>SC/UPC (Biru)</option>
                <option value="SC/APC" ${connDest === 'SC/APC' ? 'selected' : ''}>SC/APC (Hijau)</option>
                <option value="FC/UPC" ${connDest === 'FC/UPC' ? 'selected' : ''}>FC/UPC (Ulir)</option>
                <option value="ST" ${connDest === 'ST' ? 'selected' : ''}>ST (Bayonet)</option>
                <option value="MPO/MTP" ${connDest === 'MPO/MTP' ? 'selected' : ''}>MPO/MTP (Multi)</option>
              </select>
            </div>

            <div style="grid-column: span 2; display: flex; flex-direction: column; gap: 2px;">
              <label style="font-size: 10px; color: var(--text-muted);">Alokasi / Label Core Aktif</label>
              <input type="text" id="detail-fiber-active-cores" value="${this.escapeHtml(activeCores)}" placeholder="Core 1-2: Uplink SW-Core..."
                     style="background: var(--bg-primary); border: 1px solid var(--border-color); border-radius: 4px; color: var(--text-primary); font-size: 11px; padding: 4px 6px;">
            </div>

            <div style="grid-column: span 2; display: flex; flex-direction: column; gap: 2px;">
              <label style="font-size: 10px; color: var(--text-muted);">Panjang Gelombang (Wavelength)</label>
              <select id="detail-fiber-wave" style="background: var(--bg-primary); color: var(--text-primary); border: 1px solid var(--border-color); border-radius: 4px; font-size: 11px; padding: 4px 6px;">
                <option value="1310/1550nm (OS2)" ${wave.includes('1310') ? 'selected' : ''}>1310 / 1550 nm (Single Mode OS2)</option>
                <option value="850/1300nm (OM3)" ${wave.includes('850') ? 'selected' : ''}>850 / 1300 nm (Multi Mode OM3)</option>
                <option value="1270-1610nm (CWDM)" ${wave.includes('CWDM') ? 'selected' : ''}>CWDM (1270-1610 nm)</option>
                <option value="DWDM C-Band" ${wave.includes('DWDM') ? 'selected' : ''}>DWDM C-Band Dense</option>
              </select>
            </div>
          </div>
        </div>
      `;
    }

    if (mediaType === 'twisted-pair') {
      const ethComp = metrics.ethernetCompliance;
      const poeData = metrics.poeAnalysis;
      const shield = details.shielding || (category === 'cat6a' ? 'S/FTP' : 'U/UTP');
      const standard = details.wiringStandard || 'T568B';
      const poe = details.poeSupport || 'poe+';
      const portSrc = details.portSource || '';
      const portDest = details.portDestination || '';
      const jacket = details.jacketType || 'indoor-pvc';

      return `
        <!-- LAN / Twisted Pair Details Card -->
        <div style="background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 6px; padding: 10px; display: flex; flex-direction: column; gap: 8px;">
          <div style="display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid var(--border-color); padding-bottom: 6px;">
            <div style="display: flex; align-items: center; gap: 6px;">
              <span style="width: 10px; height: 10px; border-radius: 50%; background: ${catDef.color};"></span>
              <span style="font-size: 11px; font-weight: 700; color: var(--text-primary); text-transform: uppercase;">
                ${catDef.name}
              </span>
            </div>
            <span style="font-size: 10px; color: var(--text-muted); font-family: var(--font-mono);">
              4 Pair 100Ω
            </span>
          </div>

          <!-- IEEE 802.3 100-Meter Compliance Box -->
          <div style="background: ${ethComp.status === 'exceeded' ? 'rgba(239, 68, 68, 0.12)' : (ethComp.status === 'warning' ? 'rgba(245, 158, 11, 0.12)' : 'var(--bg-primary)')}; 
                      border: 1px solid ${ethComp.status === 'exceeded' ? 'rgba(239, 68, 68, 0.4)' : (ethComp.status === 'warning' ? 'rgba(245, 158, 11, 0.4)' : 'var(--border-color)')}; 
                      border-radius: 6px; padding: 8px 10px; font-size: 11px; display: flex; flex-direction: column; gap: 5px;">
            <div style="display: flex; align-items: center; justify-content: space-between;">
              <span style="font-weight: 700; color: ${ethComp.badgeColor}; display: flex; align-items: center; gap: 5px;">
                ${ethComp.status === 'exceeded' || ethComp.status === 'warning' ? uiIcon('alert', 12) : uiIcon('check', 12)}
                ${ethComp.badgeText}
              </span>
              <span style="font-family: var(--font-mono); font-size: 10px; color: var(--text-muted);">
                ${ethComp.marginMeters >= 0 ? `Sisa Margin: ${ethComp.marginMeters}m` : `Kelebihan: ${Math.abs(ethComp.marginMeters)}m`}
              </span>
            </div>
            <div style="color: ${ethComp.status === 'exceeded' ? 'var(--status-offline)' : (ethComp.status === 'warning' ? 'var(--status-warning)' : 'var(--text-secondary)')}; font-size: 10.5px; line-height: 1.4;">
              ${ethComp.message}
            </div>
            ${ethComp.status === 'exceeded' ? `
              <div style="margin-top: 2px; padding: 4px 6px; background: rgba(239, 68, 68, 0.15); border-radius: 4px; font-size: 10px; color: var(--text-primary);">
                <strong>Solusi Rekayasa:</strong> Tambahkan PoE Extender, Switch Distribusi perantara di titik &lt;90m, atau ganti link ini ke Fiber Optic Single Mode.
              </div>
            ` : ''}
          </div>

          <!-- Network Performance Metrics (Latency & Attenuation) -->
          <div style="background: var(--bg-primary); border: 1px solid var(--border-color); border-radius: 6px; padding: 8px 10px; display: grid; grid-template-columns: 1fr 1fr; gap: 8px; font-size: 11px;">
            <div style="display: flex; flex-direction: column; gap: 2px;">
              <span style="color: var(--text-muted); font-size: 10px;">Latensi Propagasi Fisik</span>
              <span style="font-family: var(--font-mono); font-weight: 700; color: var(--text-primary);">
                ${metrics.latency.delayNanoseconds} ns <span style="font-size: 9px; font-weight: normal; color: var(--text-muted);">(${metrics.latency.delayMicroseconds} µs)</span>
              </span>
              <span style="font-size: 9.5px; color: var(--text-muted);">NVP: ${metrics.latency.nvpPercent}% kecepatan cahaya</span>
            </div>

            <div style="display: flex; flex-direction: column; gap: 2px;">
              <span style="color: var(--text-muted); font-size: 10px;">Redaman Sinyal (Loss)</span>
              <span style="font-family: var(--font-mono); font-weight: 700; color: ${metrics.attenuationDb > 20 ? 'var(--status-warning)' : 'var(--status-online)'};">
                ${metrics.attenuationDb.toFixed(2)} dB
              </span>
              <span style="font-size: 9.5px; color: var(--text-muted);">Termasuk 2x RJ45 Term</span>
            </div>
          </div>

          <!-- PoE Analysis Card (if PoE enabled) -->
          ${poeData ? `
            <div style="background: var(--bg-primary); border: 1px solid var(--border-color); border-radius: 6px; padding: 8px 10px; display: flex; flex-direction: column; gap: 5px;">
              <div style="display: flex; align-items: center; justify-content: space-between;">
                <span style="font-size: 10.5px; font-weight: 700; color: var(--text-primary); display: flex; align-items: center; gap: 4px;">
                  <i data-lucide="zap" style="width: 12px; height: 12px; color: var(--accent-orange);"></i>
                  Analisis Drop Daya PoE (${poeData.standard.toUpperCase()})
                </span>
                <span style="font-size: 10px; font-weight: 700; color: ${poeData.efficiencyPercent < 80 ? 'var(--status-warning)' : 'var(--status-online)'}; font-family: var(--font-mono);">
                  Efisiensi: ${poeData.efficiencyPercent}%
                </span>
              </div>

              <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px; font-size: 10.5px; margin-top: 2px;">
                <div style="display: flex; justify-content: space-between; padding: 2px 4px; background: var(--bg-secondary); border-radius: 3px;">
                  <span style="color: var(--text-muted);">Hambatan Loop:</span>
                  <span style="font-family: var(--font-mono); font-weight: 600;">${poeData.totalResistanceOhm} Ω</span>
                </div>
                <div style="display: flex; justify-content: space-between; padding: 2px 4px; background: var(--bg-secondary); border-radius: 3px;">
                  <span style="color: var(--text-muted);">Drop Voltase:</span>
                  <span style="font-family: var(--font-mono); font-weight: 600; color: ${poeData.voltageDropVolts > 5 ? 'var(--status-warning)' : 'var(--text-primary)'};">-${poeData.voltageDropVolts} V</span>
                </div>
                <div style="display: flex; justify-content: space-between; padding: 2px 4px; background: var(--bg-secondary); border-radius: 3px;">
                  <span style="color: var(--text-muted);">Voltase Tiba:</span>
                  <span style="font-family: var(--font-mono); font-weight: 600;">${poeData.deliveredVoltageVolts} V</span>
                </div>
                <div style="display: flex; justify-content: space-between; padding: 2px 4px; background: var(--bg-secondary); border-radius: 3px;">
                  <span style="color: var(--text-muted);">Daya Diterima:</span>
                  <span style="font-family: var(--font-mono); font-weight: 600; color: var(--accent-green);">${poeData.deliveredPowerWatts} W</span>
                </div>
              </div>
            </div>
          ` : ''}

          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
            <div style="display: flex; flex-direction: column; gap: 2px;">
              <label style="font-size: 10px; color: var(--text-muted);">Shielding (Pelindung)</label>
              <select id="detail-lan-shield" style="background: var(--bg-primary); color: var(--text-primary); border: 1px solid var(--border-color); border-radius: 4px; font-size: 11px; padding: 4px 6px;">
                <option value="U/UTP" ${shield === 'U/UTP' ? 'selected' : ''}>U/UTP (Unshielded)</option>
                <option value="F/UTP" ${shield === 'F/UTP' ? 'selected' : ''}>F/UTP (Foiled Luar)</option>
                <option value="S/FTP" ${shield === 'S/FTP' ? 'selected' : ''}>S/FTP (Shielded)</option>
                <option value="SF/UTP" ${shield === 'SF/UTP' ? 'selected' : ''}>SF/UTP (Screened)</option>
              </select>
            </div>

            <div style="display: flex; flex-direction: column; gap: 2px;">
              <label style="font-size: 10px; color: var(--text-muted);">Standar Crimping</label>
              <select id="detail-lan-standard" style="background: var(--bg-primary); color: var(--text-primary); border: 1px solid var(--border-color); border-radius: 4px; font-size: 11px; padding: 4px 6px;">
                <option value="T568B" ${standard === 'T568B' ? 'selected' : ''}>T568B (Straight)</option>
                <option value="T568A" ${standard === 'T568A' ? 'selected' : ''}>T568A (Straight)</option>
                <option value="Crossover" ${standard === 'Crossover' ? 'selected' : ''}>Crossover (D2D)</option>
              </select>
            </div>

            <div style="display: flex; flex-direction: column; gap: 2px;">
              <label style="font-size: 10px; color: var(--text-muted);">Dukungan PoE (Daya)</label>
              <select id="detail-lan-poe" style="background: var(--bg-primary); color: var(--text-primary); border: 1px solid var(--border-color); border-radius: 4px; font-size: 11px; padding: 4px 6px;">
                <option value="none" ${poe === 'none' ? 'selected' : ''}>Non-PoE (Data)</option>
                <option value="poe" ${poe === 'poe' ? 'selected' : ''}>PoE 802.3af (15.4W)</option>
                <option value="poe+" ${poe === 'poe+' ? 'selected' : ''}>PoE+ 802.3at (30W)</option>
                <option value="poe++" ${poe === 'poe++' ? 'selected' : ''}>PoE++ 802.3bt (60-90W)</option>
              </select>
            </div>

            <div style="display: flex; flex-direction: column; gap: 2px;">
              <label style="font-size: 10px; color: var(--text-muted);">Material Jaket</label>
              <select id="detail-lan-jacket" style="background: var(--bg-primary); color: var(--text-primary); border: 1px solid var(--border-color); border-radius: 4px; font-size: 11px; padding: 4px 6px;">
                <option value="indoor-pvc" ${jacket === 'indoor-pvc' ? 'selected' : ''}>PVC (Indoor)</option>
                <option value="lszh" ${jacket === 'lszh' ? 'selected' : ''}>LSZH (Low Smoke)</option>
                <option value="outdoor-pe" ${jacket === 'outdoor-pe' ? 'selected' : ''}>Outdoor UV PE</option>
                <option value="armored" ${jacket === 'armored' ? 'selected' : ''}>Steel Armored</option>
              </select>
            </div>

            <div style="display: flex; flex-direction: column; gap: 2px;">
              <label style="font-size: 10px; color: var(--text-muted);">Port Sumber (A)</label>
              <input type="text" id="detail-lan-port-src" value="${this.escapeHtml(portSrc)}" placeholder="Gi0/1, Eth1..."
                     style="background: var(--bg-primary); border: 1px solid var(--border-color); border-radius: 4px; color: var(--text-primary); font-size: 11px; padding: 4px 6px; font-family: var(--font-mono);">
            </div>

            <div style="display: flex; flex-direction: column; gap: 2px;">
              <label style="font-size: 10px; color: var(--text-muted);">Port Tujuan (B)</label>
              <input type="text" id="detail-lan-port-dest" value="${this.escapeHtml(portDest)}" placeholder="Eth0, LAN1..."
                     style="background: var(--bg-primary); border: 1px solid var(--border-color); border-radius: 4px; color: var(--text-primary); font-size: 11px; padding: 4px 6px; font-family: var(--font-mono);">
            </div>
          </div>
        </div>
      `;
    }

    if (mediaType === 'coaxial') {
      const coaxType = details.coaxType || 'RG-6';
      const impedance = details.impedance || '75 Ohm';
      const coaxConn = details.coaxConnector || 'BNC Compression';
      const isSiamese = details.isSiamese !== undefined ? details.isSiamese : true;

      return `
        <!-- Coaxial Details Card -->
        <div style="background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 6px; padding: 10px; display: flex; flex-direction: column; gap: 8px;">
          <div style="display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid var(--border-color); padding-bottom: 6px;">
            <div style="display: flex; align-items: center; gap: 6px;">
              <span style="width: 10px; height: 10px; border-radius: 50%; background: ${catDef.color};"></span>
              <span style="font-size: 11px; font-weight: 700; color: var(--text-primary); text-transform: uppercase;">
                Coaxial RF & CCTV Video
              </span>
            </div>
            <span style="font-size: 10px; color: var(--text-muted); font-family: var(--font-mono);">
              ${impedance}
            </span>
          </div>

          <!-- Coaxial Metrics -->
          <div style="background: var(--bg-primary); border: 1px solid var(--border-color); border-radius: 4px; padding: 6px 8px; display: flex; align-items: center; justify-content: space-between; font-size: 11px;">
            <span style="color: var(--text-muted);">Redaman RF (${len.toFixed(1)}m):</span>
            <span style="font-weight: 700; color: ${metrics.attenuationDb > 15 ? 'var(--status-warning)' : 'var(--status-online)'}; font-family: var(--font-mono);">
              ${metrics.attenuationDb.toFixed(2)} dB
            </span>
          </div>

          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
            <div style="display: flex; flex-direction: column; gap: 2px;">
              <label style="font-size: 10px; color: var(--text-muted);">Tipe Coaxial</label>
              <select id="detail-coax-type" style="background: var(--bg-primary); color: var(--text-primary); border: 1px solid var(--border-color); border-radius: 4px; font-size: 11px; padding: 4px 6px;">
                <option value="RG-59" ${coaxType === 'RG-59' ? 'selected' : ''}>RG-59 (&lt;150m)</option>
                <option value="RG-6" ${coaxType === 'RG-6' ? 'selected' : ''}>RG-6 (Std &lt;300m)</option>
                <option value="RG-11" ${coaxType === 'RG-11' ? 'selected' : ''}>RG-11 (Trunk &lt;600m)</option>
              </select>
            </div>

            <div style="display: flex; flex-direction: column; gap: 2px;">
              <label style="font-size: 10px; color: var(--text-muted);">Impedansi</label>
              <select id="detail-coax-impedance" style="background: var(--bg-primary); color: var(--text-primary); border: 1px solid var(--border-color); border-radius: 4px; font-size: 11px; padding: 3px 6px;">
                <option value="75 Ohm" ${impedance === '75 Ohm' ? 'selected' : ''}>75 Ohm (CCTV / TV)</option>
                <option value="50 Ohm" ${impedance === '50 Ohm' ? 'selected' : ''}>50 Ohm (RF / Radio)</option>
              </select>
            </div>

            <div style="grid-column: span 2; display: flex; flex-direction: column; gap: 2px;">
              <label style="font-size: 10px; color: var(--text-muted);">Tipe Konektor Ujung</label>
              <select id="detail-coax-conn" style="background: var(--bg-primary); color: var(--text-primary); border: 1px solid var(--border-color); border-radius: 4px; font-size: 11px; padding: 3px 6px;">
                <option value="BNC Compression" ${coaxConn.includes('Compression') ? 'selected' : ''}>BNC Male Compression (Pro)</option>
                <option value="BNC Crimp-On" ${coaxConn.includes('Crimp') ? 'selected' : ''}>BNC Crimp-On</option>
                <option value="BNC Twist-On" ${coaxConn.includes('Twist') ? 'selected' : ''}>BNC Twist-On</option>
                <option value="F-Connector" ${coaxConn.includes('F-') ? 'selected' : ''}>F-Connector Drat</option>
                <option value="SMA Male" ${coaxConn.includes('SMA') ? 'selected' : ''}>SMA / RP-SMA (RF)</option>
              </select>
            </div>

            <div style="grid-column: span 2; display: flex; align-items: center; gap: 6px; padding: 4px 0;">
              <input type="checkbox" id="detail-coax-siamese" ${isSiamese ? 'checked' : ''} style="accent-color: var(--accent-blue);">
              <label for="detail-coax-siamese" style="font-size: 11px; color: var(--text-primary); cursor: pointer;">
                Kabel Siamese (Kombinasi Coax + 2-Core Kabel Power DC 12V)
              </label>
            </div>
          </div>
        </div>
      `;
    }

    // Wireless Link
    const freq = details.frequency || '5 GHz';
    const chWidth = details.channelWidth || '40 MHz';
    const rssi = details.signalRssi || '-58 dBm';

    return `
      <!-- Wireless Link Details Card -->
      <div style="background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 6px; padding: 10px; display: flex; flex-direction: column; gap: 8px;">
        <div style="display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid var(--border-color); padding-bottom: 6px;">
          <div style="display: flex; align-items: center; gap: 6px;">
            <span style="width: 10px; height: 10px; border-radius: 50%; background: ${catDef.color};"></span>
            <span style="font-size: 11px; font-weight: 700; color: var(--text-primary); text-transform: uppercase;">
              Wireless Point-to-Point Link
            </span>
          </div>
          <span style="font-size: 10px; color: var(--text-muted); font-family: var(--font-mono);">
            AirMax / PtP
          </span>
        </div>

        <div style="background: var(--bg-primary); border: 1px solid var(--border-color); border-radius: 4px; padding: 6px 8px; display: flex; align-items: center; justify-content: space-between; font-size: 11px;">
          <span style="color: var(--text-muted);">Jarak Udara LoS:</span>
          <span style="font-weight: 700; color: var(--accent-sky); font-family: var(--font-mono);">
            ${len.toFixed(1)} Meter
          </span>
        </div>

        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
          <div style="display: flex; flex-direction: column; gap: 2px;">
            <label style="font-size: 10px; color: var(--text-muted);">Frekuensi Radio</label>
            <select id="detail-wireless-freq" style="background: var(--bg-primary); color: var(--text-primary); border: 1px solid var(--border-color); border-radius: 4px; font-size: 11px; padding: 3px 6px;">
              <option value="5 GHz" ${freq.includes('5') ? 'selected' : ''}>5 GHz AC/AX (Standar PtP)</option>
              <option value="2.4 GHz" ${freq.includes('2.4') ? 'selected' : ''}>2.4 GHz (Jarak Jauh/Halangan)</option>
              <option value="60 GHz" ${freq.includes('60') ? 'selected' : ''}>60 GHz Terragraph (Multi-Gigabit)</option>
              <option value="24 GHz" ${freq.includes('24') ? 'selected' : ''}>24 GHz License-Free Backhaul</option>
            </select>
          </div>

          <div style="display: flex; flex-direction: column; gap: 2px;">
            <label style="font-size: 10px; color: var(--text-muted);">Lebar Kanal</label>
            <select id="detail-wireless-width" style="background: var(--bg-primary); color: var(--text-primary); border: 1px solid var(--border-color); border-radius: 4px; font-size: 11px; padding: 3px 6px;">
              <option value="20 MHz" ${chWidth === '20 MHz' ? 'selected' : ''}>20 MHz (Tahan Interferensi)</option>
              <option value="40 MHz" ${chWidth === '40 MHz' ? 'selected' : ''}>40 MHz (Standar Seimbang)</option>
              <option value="80 MHz" ${chWidth === '80 MHz' ? 'selected' : ''}>80 MHz (High Throughput)</option>
              <option value="160 MHz" ${chWidth === '160 MHz' ? 'selected' : ''}>160 MHz (Ultra Speed)</option>
            </select>
          </div>

          <div style="grid-column: span 2; display: flex; flex-direction: column; gap: 2px;">
            <label style="font-size: 10px; color: var(--text-muted);">Kualitas Sinyal Target (RSSI)</label>
            <input type="text" id="detail-wireless-rssi" value="${this.escapeHtml(rssi)}" placeholder="-55 dBm..."
                   style="background: var(--bg-primary); border: 1px solid var(--border-color); border-radius: 4px; color: var(--text-primary); font-size: 11px; padding: 3px 6px; font-family: var(--font-mono);">
          </div>
        </div>
      </div>
    `;
  }

  escapeHtml(str) {
    if (!str) return '';
    return str.replace(/&/g, '&amp;')
              .replace(/</g, '&lt;')
              .replace(/>/g, '&gt;')
              .replace(/"/g, '&quot;');
  }
}
