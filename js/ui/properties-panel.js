/**
 * NetMap — Device Properties Panel (Right Sidebar Component)
 * Comprehensive inspection, school inventory, and editing panel for network devices
 */

import { eventBus } from '../core/event-bus.js';
import { stateManager } from '../core/state-manager.js';
import { DEVICE_CATEGORIES, DEVICE_STATUSES, DEVICE_CATALOG } from '../devices/device-library.js';
import { validateIp, validateMac, validateVlan, getDefaultSpatial3d, FUNDING_SOURCE_PRESETS } from '../devices/device-schema.js';
import { clamp, formatDecimals, uiIcon, escapeHtml } from '../utils/helpers.js';
import { getDefaultObject3dPassThrough, ROAD3D_PRESETS, isFence3DStyle, isHedge3DStyle, getRoad3DTotalLength } from '../map/map-3d-models.js';
import { NETWORK_ICON_DEFS, getDeviceIconSvg, getDefaultIconForType } from '../devices/device-icon-factory.js';
import { metersToPixels, calculateCoverageArea, formatCoverageArea } from '../devices/wireless-coverage.js';
import { showConfirmDialog, showAlertDialog } from './confirm-modal.js';
import {
  TOPOLOGY_LABEL_V_POSITIONS,
  TOPOLOGY_SWATCH_COLORS,
  createTopologyAnnotation,
  getAnnotationBounds
} from '../topology/topology-annotations.js';

export class PropertiesPanel {
  /**
   * @param {HTMLElement} container 
   * @param {import('../devices/device-manager.js').DeviceManager} deviceManager 
   */
  constructor(container, deviceManager, options = {}) {
    this.container = container;
    this.deviceManager = deviceManager;
    this.getMap3DEngine = options?.getMap3DEngine || null;
    this.getPacketTracerCanvas = options?.getPacketTracerCanvas || null;
    this.currentDevice = null;
    this.currentAnnotationId = null;

    this.renderEmpty();
    this.bindEvents();
  }

  /**
   * Render comprehensive Visual Paradigm-style Inspector for a selected Topology Annotation (Label, Zone, Note, Callout, Shape).
   * @param {Object} anno
   */
  renderTopologyAnnotationForm(anno) {
    if (!anno || !this.container) return;
    if (stateManager.getWorkspaceMode?.() === 'build') return;
    this.currentDevice = null;
    this.currentAnnotationId = anno.id;
    this._lastRenderedSig = null;

    const isMobileTouch = typeof document !== 'undefined' && document.body?.classList?.contains?.('is-mobile-touch');
    if (!stateManager.getState().ui.rightSidebarOpen && !isMobileTouch) {
      stateManager.toggleSidebar('right', true);
    }

    const selAnnoIds = stateManager.getSelectedTopologyAnnotationIds?.() || [anno.id];
    const selDevIds = this.deviceManager?.getSelectedDeviceIds?.() || [];
    const totalSelected = selAnnoIds.length + selDevIds.length;
    const b = getAnnotationBounds(anno);
    const kindLabels = {
      text: 'Label Teks Topologi',
      zone: 'Zona / Container VLAN',
      note: 'Sticky Note Topologi',
      callout: 'Callout Berpanah',
      shape: 'Bentuk Diagram'
    };
    const dashKey = !Array.isArray(anno.strokeDash) || anno.strokeDash.length === 0
      ? 'solid'
      : (anno.strokeDash[0] <= 3 ? 'dotted' : 'dashed');
    const activeVAlign = TOPOLOGY_LABEL_V_POSITIONS.includes(anno.textVAlign)
      ? anno.textVAlign
      : (anno.kind === 'zone' || anno.kind === 'note' ? 'top' : 'middle');
    const offsetX = Math.round(Number(anno.labelOffsetX) || 0);
    const offsetY = Math.round(Number(anno.labelOffsetY) || 0);
    const hAlign = anno.textAlign || (anno.kind === 'callout' || anno.kind === 'shape' ? 'center' : 'left');

    const variantOptions = anno.kind === 'zone'
      ? [
          ['header-box', 'Header Strip'],
          ['rounded', 'Rounded Box'],
          ['dashed', 'Dashed Box'],
          ['cloud', 'Cloud / WAN'],
          ['pill', 'Pill Frame']
        ]
      : anno.kind === 'shape'
        ? [
            ['rounded', 'Kotak'],
            ['pill', 'Kapsul'],
            ['ellipse', 'Elips']
          ]
        : [
            ['plain', 'Polos'],
            ['rounded', 'Kotak'],
            ['pill', 'Pill Badge']
          ];

    this.container.innerHTML = `
      <div class="prop-o3d-card" id="prop-topo-anno-panel" data-topo-anno-id="${escapeHtml(anno.id)}">
        <div class="roomdoc-header" style="margin-bottom: 4px;">
          <div class="roomdoc-title-wrap">
            <div class="roomdoc-eyebrow">${kindLabels[anno.kind] || 'Anotasi Topologi'}</div>
            <h3 class="roomdoc-title">
              ${escapeHtml((anno.text || 'Tanpa Teks').split('\n')[0].slice(0, 28))}
              ${anno.locked ? `<span class="roomdoc-lock-badge">${uiIcon('lock', 10)} Terkunci</span>` : ''}
            </h3>
            <div class="roomdoc-dims">
              ${Math.round(b.width)} &times; ${Math.round(b.height)} px &bull; Z-Order ${Number(anno.zIndex) || 0}
            </div>
          </div>
          <button type="button" id="btn-topo-anno-close" class="btn btn-icon btn-sm" title="Batalkan Pilihan">
            ${uiIcon('x', 14)}
          </button>
        </div>

        ${totalSelected >= 2 ? `
        <div class="roomdoc-collision-card">
          <div class="roomdoc-section-title" style="margin:0 0 6px;">
            ${uiIcon('align-center', 12)} <span>Ratakan &amp; Sebar (${totalSelected} Objek)</span>
          </div>
          <div class="topo-inspector-chips">
            <button type="button" class="topo-inspector-chip" data-insp-align="left">Kiri</button>
            <button type="button" class="topo-inspector-chip" data-insp-align="center-x">Tengah H</button>
            <button type="button" class="topo-inspector-chip" data-insp-align="right">Kanan</button>
            <button type="button" class="topo-inspector-chip" data-insp-align="top">Atas</button>
            <button type="button" class="topo-inspector-chip" data-insp-align="center-y">Tengah V</button>
            <button type="button" class="topo-inspector-chip" data-insp-align="bottom">Bawah</button>
            ${totalSelected >= 3 ? `
              <button type="button" class="topo-inspector-chip" data-insp-align="dist-x">Sebar H</button>
              <button type="button" class="topo-inspector-chip" data-insp-align="dist-y">Sebar V</button>
            ` : ''}
          </div>
        </div>
        ` : ''}

        <div class="roomdoc-collision-card">
          <div class="roomdoc-section-title" style="margin:0 0 6px;">
            ${uiIcon('type', 12)} <span>Teks &amp; Keterangan</span>
          </div>
          <label class="prop-o3d-field">
            <span>Teks Utama</span>
            <textarea id="prop-topo-text" rows="${anno.kind === 'note' ? 3 : 2}" style="background:var(--bg-tertiary);border:1px solid var(--border-color);border-radius:6px;color:var(--text-primary);font-size:12px;padding:6px 8px;resize:vertical;">${escapeHtml(anno.text || '')}</textarea>
          </label>
          <label class="prop-o3d-field">
            <span>Subteks / Subnet (Opsional)</span>
            <input type="text" id="prop-topo-subtext" value="${escapeHtml(anno.subtext || '')}" placeholder="Mis. 192.168.10.0/24 • VLAN 10">
          </label>

          <div class="roomdoc-grid-2">
            <label class="prop-o3d-field">
              <span>Ukuran Font (${Number(anno.fontSize) || 13}px)</span>
              <input type="range" id="prop-topo-fontsize" min="9" max="36" step="1" value="${Number(anno.fontSize) || 13}">
            </label>
            <label class="prop-o3d-field">
              <span>Horizontal &amp; Gaya</span>
              <div class="topo-inspector-chips">
                <button type="button" class="topo-inspector-chip ${anno.fontWeight === '700' ? 'active' : ''}" id="prop-topo-bold" title="Bold">B</button>
                <button type="button" class="topo-inspector-chip ${anno.fontStyle === 'italic' ? 'active' : ''}" id="prop-topo-italic" title="Italic"><em>I</em></button>
                <button type="button" class="topo-inspector-chip ${hAlign === 'left' ? 'active' : ''}" data-topo-align="left" title="Rata Kiri">${uiIcon('align-left', 11)}</button>
                <button type="button" class="topo-inspector-chip ${hAlign === 'center' ? 'active' : ''}" data-topo-align="center" title="Rata Tengah">${uiIcon('align-center', 11)}</button>
                <button type="button" class="topo-inspector-chip ${hAlign === 'right' ? 'active' : ''}" data-topo-align="right" title="Rata Kanan">${uiIcon('align-right', 11)}</button>
              </div>
            </label>
          </div>

          <div class="prop-o3d-field" style="margin-top:4px;">
            <span>Letak Label (Vertikal / Dekat Border)</span>
            <div class="topo-inspector-chips">
              <button type="button" class="topo-inspector-chip ${activeVAlign === 'top' ? 'active' : ''}" data-topo-valign="top" title="Di dalam kotak bagian atas dekat border">Dalam Atas</button>
              <button type="button" class="topo-inspector-chip ${activeVAlign === 'middle' ? 'active' : ''}" data-topo-valign="middle" title="Tengah kotak secara vertikal">Tengah</button>
              <button type="button" class="topo-inspector-chip ${activeVAlign === 'bottom' ? 'active' : ''}" data-topo-valign="bottom" title="Di dalam kotak bagian bawah dekat border">Dalam Bawah</button>
              <button type="button" class="topo-inspector-chip ${activeVAlign === 'top-border' ? 'active' : ''}" data-topo-valign="top-border" title="Menempel tepat di garis border atas">Di Border Atas</button>
              <button type="button" class="topo-inspector-chip ${activeVAlign === 'top-outside' ? 'active' : ''}" data-topo-valign="top-outside" title="Di luar kotak tepat di atas border">Luar Atas</button>
              <button type="button" class="topo-inspector-chip ${activeVAlign === 'bottom-border' ? 'active' : ''}" data-topo-valign="bottom-border" title="Menempel tepat di garis border bawah">Di Border Bawah</button>
              <button type="button" class="topo-inspector-chip ${activeVAlign === 'bottom-outside' ? 'active' : ''}" data-topo-valign="bottom-outside" title="Di luar kotak tepat di bawah border">Luar Bawah</button>
            </div>
          </div>

          <div class="roomdoc-grid-2" style="margin-top:4px;">
            <label class="prop-o3d-field">
              <span>Geser Label X (<span id="prop-topo-lox-val">${offsetX}</span>px)</span>
              <input type="range" id="prop-topo-lox" min="-150" max="150" step="2" value="${offsetX}">
            </label>
            <label class="prop-o3d-field">
              <span>Geser Label Y (<span id="prop-topo-loy-val">${offsetY}</span>px)</span>
              <input type="range" id="prop-topo-loy" min="-150" max="150" step="2" value="${offsetY}">
            </label>
          </div>
          <button type="button" id="btn-topo-label-offset-reset" class="btn btn-secondary btn-sm" style="margin-top:2px;${(offsetX !== 0 || offsetY !== 0) ? '' : 'display:none;'}">Reset Geser Label (0, 0)</button>
        </div>

        <div class="roomdoc-collision-card">
          <div class="roomdoc-section-title" style="margin:0 0 6px;">
            ${uiIcon('palette', 12)} <span>Gaya Visual &amp; Warna</span>
          </div>
          ${anno.kind !== 'note' ? `
          <div class="prop-o3d-field">
            <span>Varian Bentuk</span>
            <div class="topo-inspector-chips">
              ${variantOptions.map(([val, lbl]) => `
                <button type="button" class="topo-inspector-chip ${anno.shapeVariant === val ? 'active' : ''}" data-topo-variant="${val}">${lbl}</button>
              `).join('')}
            </div>
          </div>
          ` : ''}

          <div class="prop-o3d-field">
            <span>Palet Warna Cepat</span>
            <div class="topo-inspector-swatch-row">
              ${TOPOLOGY_SWATCH_COLORS.map((hex) => `
                <button type="button" class="pt-qsb-swatch ${anno.strokeColor === hex ? 'active' : ''}" data-topo-swatch="${hex}" style="background:${hex};" title="${hex}"></button>
              `).join('')}
            </div>
          </div>

          <div class="roomdoc-grid-2">
            <label class="prop-o3d-field">
              <span>Warna Latar (Fill)</span>
              <input type="color" id="prop-topo-fill" value="${escapeHtml(anno.fillColor || '#2563eb')}">
            </label>
            <label class="prop-o3d-field">
              <span>Warna Garis (Border)</span>
              <input type="color" id="prop-topo-stroke" value="${escapeHtml(anno.strokeColor || '#2563eb')}">
            </label>
          </div>

          <label class="prop-o3d-field">
            <span>Opasitas Latar (<span id="prop-topo-opacity-val">${Math.round((Number(anno.fillOpacity) || 0) * 100)}%</span>)</span>
            <input type="range" id="prop-topo-opacity" min="0" max="1" step="0.02" value="${Number(anno.fillOpacity) ?? 0.1}">
          </label>

          <div class="roomdoc-grid-2">
            <label class="prop-o3d-field">
              <span>Tebal Garis (${Number(anno.strokeWidth) || 0}px)</span>
              <input type="range" id="prop-topo-strokew" min="0" max="6" step="0.2" value="${Number(anno.strokeWidth) ?? 1.6}">
            </label>
            <label class="prop-o3d-field">
              <span>Pola Garis</span>
              <select id="prop-topo-dash">
                <option value="solid" ${dashKey === 'solid' ? 'selected' : ''}>Garis Penuh (Solid)</option>
                <option value="dashed" ${dashKey === 'dashed' ? 'selected' : ''}>Putus-putus (Dashed)</option>
                <option value="dotted" ${dashKey === 'dotted' ? 'selected' : ''}>Titik-titik (Dotted)</option>
              </select>
            </label>
          </div>

          <div class="roomdoc-grid-2">
            <label class="prop-o3d-field">
              <span>Warna Teks</span>
              <input type="color" id="prop-topo-textcolor" value="${escapeHtml(anno.textColor || '#0f172a')}">
            </label>
            <div class="prop-o3d-field" style="justify-content:flex-end;">
              <button type="button" id="btn-topo-textcolor-auto" class="btn btn-secondary btn-sm">Ikut Tema / Aksen</button>
            </div>
          </div>
        </div>

        <div class="roomdoc-collision-card">
          <div class="roomdoc-section-title" style="margin:0 0 6px;">
            ${uiIcon('ruler', 12)} <span>Geometri &amp; Susunan</span>
          </div>
          <div class="roomdoc-grid-2">
            <label class="prop-o3d-field"><span>Posisi X</span><input type="number" id="prop-topo-x" value="${Math.round(b.x)}"></label>
            <label class="prop-o3d-field"><span>Posisi Y</span><input type="number" id="prop-topo-y" value="${Math.round(b.y)}"></label>
            <label class="prop-o3d-field"><span>Lebar (px)</span><input type="number" id="prop-topo-w" min="48" value="${Math.round(b.width)}"></label>
            <label class="prop-o3d-field"><span>Tinggi (px)</span><input type="number" id="prop-topo-h" min="26" value="${Math.round(b.height)}"></label>
          </div>
          <label class="prop-o3d-field">
            <span>Rotasi (${Math.round(Number(anno.rotation) || 0)} deg)</span>
            <input type="range" id="prop-topo-rot" min="-45" max="45" step="1" value="${Math.round(Number(anno.rotation) || 0)}">
          </label>
          <label class="roomdoc-collision-toggle" style="margin-top:4px;">
            <input type="checkbox" id="prop-topo-locked" ${anno.locked ? 'checked' : ''}>
            <div>
              <strong>Kunci Posisi &amp; Ukuran</strong>
              <div class="roomdoc-collision-hint">Mencegah elemen tergeser tidak sengaja saat merapikan perangkat.</div>
            </div>
          </label>
        </div>

        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;">
          <button type="button" id="btn-topo-front" class="btn btn-secondary btn-sm" style="flex:1;">${uiIcon('bring-to-front', 12)} Depan</button>
          <button type="button" id="btn-topo-back" class="btn btn-secondary btn-sm" style="flex:1;">${uiIcon('send-to-back', 12)} Belakang</button>
          <button type="button" id="btn-topo-dup" class="btn btn-secondary btn-sm" style="flex:1;">${uiIcon('copy', 12)} Duplikat</button>
          <button type="button" id="btn-topo-del" class="btn btn-danger btn-sm" style="flex:1;">${uiIcon('trash-2', 12)} Hapus</button>
        </div>
      </div>
    `;

    const root = this.container.querySelector('#prop-topo-anno-panel');
    if (!root) return;
    const patch = (updates) => stateManager.updateTopologyAnnotation?.(anno.id, updates);

    root.querySelector('#btn-topo-anno-close')?.addEventListener('click', () => {
      stateManager.deselectTopologyAnnotations?.();
    });
    root.querySelectorAll('[data-insp-align]')?.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.getPacketTracerCanvas?.()?.applySelectionLayoutAction?.(btn.getAttribute('data-insp-align'));
      });
    });
    root.querySelector('#prop-topo-text')?.addEventListener('input', (e) => patch({ text: e.target.value }));
    root.querySelector('#prop-topo-subtext')?.addEventListener('input', (e) => patch({ subtext: e.target.value }));
    root.querySelector('#prop-topo-fontsize')?.addEventListener('input', (e) => {
      patch({ fontSize: Number(e.target.value) || 13 });
    });
    root.querySelector('#prop-topo-bold')?.addEventListener('click', () => {
      const cur = stateManager.getTopologyAnnotationById?.(anno.id);
      if (cur) {
        patch({ fontWeight: cur.fontWeight === '700' ? '400' : '700' });
        this.renderTopologyAnnotationForm(stateManager.getTopologyAnnotationById(anno.id));
      }
    });
    root.querySelector('#prop-topo-italic')?.addEventListener('click', () => {
      const cur = stateManager.getTopologyAnnotationById?.(anno.id);
      if (cur) {
        patch({ fontStyle: cur.fontStyle === 'italic' ? 'normal' : 'italic' });
        this.renderTopologyAnnotationForm(stateManager.getTopologyAnnotationById(anno.id));
      }
    });
    root.querySelectorAll('[data-topo-align]')?.forEach((btn) => {
      btn.addEventListener('click', () => {
        patch({ textAlign: btn.getAttribute('data-topo-align') });
        this.renderTopologyAnnotationForm(stateManager.getTopologyAnnotationById(anno.id));
      });
    });
    root.querySelectorAll('[data-topo-valign]')?.forEach((btn) => {
      btn.addEventListener('click', () => {
        patch({ textVAlign: btn.getAttribute('data-topo-valign') });
        this.renderTopologyAnnotationForm(stateManager.getTopologyAnnotationById(anno.id));
      });
    });
    const syncOffsetResetBtn = (ox, oy) => {
      const resetBtn = root.querySelector('#btn-topo-label-offset-reset');
      if (resetBtn) resetBtn.style.display = (ox !== 0 || oy !== 0) ? '' : 'none';
    };
    root.querySelector('#prop-topo-lox')?.addEventListener('input', (e) => {
      const val = Math.round(Number(e.target.value) || 0);
      const lbl = root.querySelector('#prop-topo-lox-val');
      if (lbl) lbl.textContent = String(val);
      const oyVal = Math.round(Number(root.querySelector('#prop-topo-loy')?.value) || 0);
      syncOffsetResetBtn(val, oyVal);
      patch({ labelOffsetX: val });
    });
    root.querySelector('#prop-topo-loy')?.addEventListener('input', (e) => {
      const val = Math.round(Number(e.target.value) || 0);
      const lbl = root.querySelector('#prop-topo-loy-val');
      if (lbl) lbl.textContent = String(val);
      const oxVal = Math.round(Number(root.querySelector('#prop-topo-lox')?.value) || 0);
      syncOffsetResetBtn(oxVal, val);
      patch({ labelOffsetY: val });
    });
    root.querySelector('#btn-topo-label-offset-reset')?.addEventListener('click', () => {
      patch({ labelOffsetX: 0, labelOffsetY: 0 });
      this.renderTopologyAnnotationForm(stateManager.getTopologyAnnotationById(anno.id));
    });
    root.querySelectorAll('[data-topo-variant]')?.forEach((btn) => {
      btn.addEventListener('click', () => {
        const v = btn.getAttribute('data-topo-variant');
        const extra = v === 'dashed' ? { strokeDash: [8, 5] } : (v === 'header-box' ? { strokeDash: [6, 4] } : {});
        patch({ shapeVariant: v, ...extra });
        this.renderTopologyAnnotationForm(stateManager.getTopologyAnnotationById(anno.id));
      });
    });
    root.querySelectorAll('[data-topo-swatch]')?.forEach((btn) => {
      btn.addEventListener('click', () => {
        const hex = btn.getAttribute('data-topo-swatch');
        const upd = anno.kind === 'text'
          ? { textColor: hex, strokeColor: hex, fillColor: hex }
          : (anno.kind === 'note'
              ? { fillColor: hex, strokeColor: hex, textColor: '#ffffff' }
              : { fillColor: hex, strokeColor: hex });
        patch(upd);
        this.renderTopologyAnnotationForm(stateManager.getTopologyAnnotationById(anno.id));
      });
    });
    root.querySelector('#prop-topo-fill')?.addEventListener('input', (e) => patch({ fillColor: e.target.value }));
    root.querySelector('#prop-topo-stroke')?.addEventListener('input', (e) => patch({ strokeColor: e.target.value }));
    root.querySelector('#prop-topo-opacity')?.addEventListener('input', (e) => {
      const val = Number(e.target.value);
      const lbl = root.querySelector('#prop-topo-opacity-val');
      if (lbl) lbl.textContent = `${Math.round(val * 100)}%`;
      patch({ fillOpacity: val });
    });
    root.querySelector('#prop-topo-strokew')?.addEventListener('input', (e) => patch({ strokeWidth: Number(e.target.value) }));
    root.querySelector('#prop-topo-dash')?.addEventListener('change', (e) => {
      const v = e.target.value;
      const strokeDash = v === 'dashed' ? [8, 5] : (v === 'dotted' ? [2.5, 4] : []);
      patch({ strokeDash });
    });
    root.querySelector('#prop-topo-textcolor')?.addEventListener('input', (e) => patch({ textColor: e.target.value }));
    root.querySelector('#btn-topo-textcolor-auto')?.addEventListener('click', () => patch({ textColor: '' }));
    root.querySelector('#prop-topo-x')?.addEventListener('change', (e) => patch({ x: Math.round(Number(e.target.value) || 0) }));
    root.querySelector('#prop-topo-y')?.addEventListener('change', (e) => patch({ y: Math.round(Number(e.target.value) || 0) }));
    root.querySelector('#prop-topo-w')?.addEventListener('change', (e) => patch({ width: Math.max(48, Math.round(Number(e.target.value) || 120)) }));
    root.querySelector('#prop-topo-h')?.addEventListener('change', (e) => patch({ height: Math.max(26, Math.round(Number(e.target.value) || 36)) }));
    root.querySelector('#prop-topo-rot')?.addEventListener('input', (e) => patch({ rotation: Number(e.target.value) || 0 }));
    root.querySelector('#prop-topo-locked')?.addEventListener('change', (e) => {
      patch({ locked: Boolean(e.target.checked) });
      this.renderTopologyAnnotationForm(stateManager.getTopologyAnnotationById(anno.id));
    });
    root.querySelector('#btn-topo-front')?.addEventListener('click', () => stateManager.reorderTopologyAnnotation?.(anno.id, 'front'));
    root.querySelector('#btn-topo-back')?.addEventListener('click', () => stateManager.reorderTopologyAnnotation?.(anno.id, 'back'));
    root.querySelector('#btn-topo-dup')?.addEventListener('click', () => {
      const cur = stateManager.getTopologyAnnotationById?.(anno.id);
      if (!cur) return;
      const clone = createTopologyAnnotation(cur.presetKey || cur.kind, {
        ...cur,
        id: undefined,
        x: (Number(cur.x) || 0) + 28,
        y: (Number(cur.y) || 0) + 28,
        locked: false
      });
      stateManager.addTopologyAnnotation?.(clone, { select: true });
    });
    root.querySelector('#btn-topo-del')?.addEventListener('click', () => {
      stateManager.deleteTopologyAnnotation?.(anno.id);
    });

    if (window.lucide) window.lucide.createIcons();
  }

  renderEmpty() {
    const isBuildWs = stateManager.getWorkspaceMode?.() === 'build';
    this.container.innerHTML = isBuildWs
      ? `
        <div class="empty-state">
          <div class="empty-state-icon">
            <i data-lucide="building-2" style="width: 22px; height: 22px;"></i>
          </div>
          <div class="empty-state-text">Mode Edit Bangunan &amp; Objek 3D</div>
          <div class="empty-state-hint">
            Klik bangunan, fasilitas, jalan, atau objek 3D pada peta untuk mengatur posisi, skala, rotasi, dan opsi tembus (pass-through).
          </div>
        </div>
      `
      : `
        <div class="empty-state">
          <div class="empty-state-icon">
            <i data-lucide="mouse-pointer-click" style="width: 22px; height: 22px;"></i>
          </div>
          <div class="empty-state-text">Belum ada perangkat terpilih</div>
          <div class="empty-state-hint">
            Klik salah satu marker perangkat pada denah atau drag perangkat dari panel kiri untuk membuka konfigurasi teknis.
          </div>
        </div>
      `;
    if (window.lucide) window.lucide.createIcons();
  }

  /**
   * Render dedicated properties editor for a selected 3D Road or Modular School Fence.
   * @param {Object} road
   */
  renderRoad3dForm(road) {
    if (!road || !this.container) return;
    if (stateManager.getWorkspaceMode?.() !== 'build') {
      this.renderEmpty();
      return;
    }
    this.currentDevice = null;
    this._lastRenderedSig = null;

    const preset = ROAD3D_PRESETS[road.style] || ROAD3D_PRESETS['stepping-slab'];
    const isFence = isFence3DStyle(road);
    const isHedge = isHedge3DStyle(road);
    const isSchoolAsphalt = road.style === 'asphalt-school-gravel' || road.style === 'asphalt-courtyard';
    const engine = this.getMap3DEngine?.() || null;
    const totalLen = engine?.normToWorld
      ? getRoad3DTotalLength(road, (nx, ny) => engine.normToWorld(nx, ny))
      : 0;
    const widthVal = Number(road.widthMeters ?? preset.widthMeters ?? (isFence ? 0.24 : 4.5));
    const heightVal = Number(road.heightMeters ?? preset.heightMeters ?? 1.35);
    const slabLenVal = Number(road.slabLengthMeters ?? preset.slabLengthMeters ?? (isFence ? 3.0 : 0.64));
    const gutterVal = Number(road.sideGutterMeters ?? preset.sideGutterMeters ?? 0);
    const gapVal = Number(road.slabGapMeters ?? preset.slabGapMeters ?? (isFence ? 0.09 : 0.14));
    const elevVal = Number(road.elevationMeters ?? 0);
    const hasSlots = typeof road.hasSlots === 'boolean' ? road.hasSlots : Boolean(preset.hasSlots);
    const isPassThrough = Boolean(road.passThrough);
    const slabColor = road.slabColor || preset.slabColor || (isFence ? '#c6dfb0' : '#8b8d8f');
    const curbColor = road.curbColor || preset.curbColor || (isFence ? '#78a238' : '#d7d5ce');
    const ptsCount = Array.isArray(road.points) ? road.points.length : 0;

    const roadOptions = Object.values(ROAD3D_PRESETS).filter((p) => p.kind !== 'fence');
    const fenceOptions = Object.values(ROAD3D_PRESETS).filter((p) => p.kind === 'fence');

    this.container.innerHTML = `
      <div class="prop-o3d-card" id="prop-road3d-panel" data-road3d-id="${escapeHtml(road.id)}">
        <div class="roomdoc-header" style="margin-bottom: 2px;">
          <div class="roomdoc-title-wrap">
            <div class="roomdoc-eyebrow">${isHedge ? 'Properti Semak &amp; Taman 3D' : (isFence ? 'Properti Pagar 3D Modular' : 'Properti Jalan 3D')}</div>
            <h3 class="roomdoc-title">
              ${escapeHtml(road.name || preset.name)}
              ${isFence ? `
                <span class="roomdoc-pass-badge ${isPassThrough ? '' : 'is-solid'}">
                  ${uiIcon(isPassThrough ? 'wind' : 'shield', 10)} ${isPassThrough ? 'Bisa Ditembus' : 'Padat (Solid)'}
                </span>
              ` : ''}
            </h3>
            <div class="roomdoc-dims">
              Panjang ${totalLen.toFixed(1)}m • ${ptsCount} titik${isFence ? ` • T ${heightVal.toFixed(2)}m • Tebal ${widthVal.toFixed(2)}m` : ` • Lebar ${widthVal.toFixed(2)}m`}
            </div>
          </div>
          <button type="button" id="btn-prop-road3d-close" class="btn btn-icon btn-sm" title="Batalkan Pilihan">
            ${uiIcon('x', 14)}
          </button>
        </div>

        <label class="prop-o3d-field">
          <span>Nama ${isFence ? 'Pagar' : 'Jalan'}</span>
          <input type="text" id="prop-road3d-name" value="${escapeHtml(road.name || preset.name)}">
        </label>

        <div class="roomdoc-grid-2">
          <label class="prop-o3d-field">
            <span>Model / Gaya</span>
            <select id="prop-road3d-style">
              <optgroup label="Jalan &amp; Aspal Sekolah">
                ${roadOptions.map((p) => `<option value="${escapeHtml(p.style)}" ${road.style === p.style ? 'selected' : ''}>${escapeHtml(p.name)}</option>`).join('')}
              </optgroup>
              <optgroup label="Pagar &amp; Tembok Sekolah">
                ${fenceOptions.map((p) => `<option value="${escapeHtml(p.style)}" ${road.style === p.style ? 'selected' : ''}>${escapeHtml(p.name)}</option>`).join('')}
              </optgroup>
            </select>
          </label>
          <label class="prop-o3d-field">
            <span>Mode Jalur</span>
            <select id="prop-road3d-path-mode">
              <option value="straight" ${road.pathMode === 'straight' ? 'selected' : ''}>Lurus Sudut</option>
              <option value="smooth" ${road.pathMode !== 'straight' ? 'selected' : ''}>Lengkung Mulus</option>
            </select>
          </label>
        </div>

        <div class="roomdoc-collision-card">
          <div class="roomdoc-section-title" style="margin: 0 0 6px;">
            ${uiIcon('ruler', 12)} <span>Ukuran Real (Meter)</span>
          </div>

          <label class="prop-o3d-field">
            <span>Panjang Total Real (m)</span>
            <div style="display:flex;gap:6px;align-items:center;">
              <input type="number" id="prop-road3d-total-len" min="0.5" max="500" step="0.5" value="${totalLen.toFixed(1)}" style="flex:1;">
              <button type="button" id="btn-prop-road3d-apply-len" class="btn btn-secondary btn-sm" title="Sesuaikan panjang total ke nilai meter ini">Terapkan</button>
            </div>
          </label>

          <label class="prop-o3d-field">
            <span>${isHedge ? 'Lebar Rumpun Semak (m)' : (isFence ? 'Tebal / Lebar Dinding (m)' : 'Lebar Jalan Aspal / Jalur (m)')}</span>
            <div style="display:flex;gap:6px;align-items:center;">
              <input type="range" id="prop-road3d-width-slider" min="${isHedge ? '0.30' : (isFence ? '0.12' : '0.6')}" max="${isHedge ? '2.6' : (isFence ? '1.5' : '24')}" step="${isFence ? '0.02' : '0.1'}" value="${widthVal.toFixed(2)}" style="flex:1;">
              <input type="number" id="prop-road3d-width" min="${isHedge ? '0.30' : (isFence ? '0.12' : '0.6')}" max="${isHedge ? '2.6' : (isFence ? '1.5' : '24')}" step="${isFence ? '0.02' : '0.1'}" value="${widthVal.toFixed(2)}" style="width:68px;">
            </div>
            <div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:4px;">
              ${(isHedge ? [0.55, 0.80, 1.15, 1.6] : (isFence ? [0.18, 0.24, 0.35, 0.5] : [3.5, 5.2, 8.5, 12])).map((v) => `<button type="button" class="btn btn-secondary btn-xs prop-road3d-w-preset" data-val="${v}">${v}m</button>`).join('')}
            </div>
          </label>

          ${isFence ? `
          <label class="prop-o3d-field">
            <span>${isHedge ? 'Tinggi Semak (m)' : 'Tinggi Pagar / Tembok (m)'}</span>
            <div style="display:flex;gap:6px;align-items:center;">
              <input type="range" id="prop-road3d-height-slider" min="${isHedge ? '0.30' : '0.45'}" max="${isHedge ? '3.2' : '5.5'}" step="0.05" value="${heightVal.toFixed(2)}" style="flex:1;">
              <input type="number" id="prop-road3d-height" min="${isHedge ? '0.30' : '0.45'}" max="${isHedge ? '3.2' : '5.5'}" step="0.05" value="${heightVal.toFixed(2)}" style="width:68px;">
            </div>
            <div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:4px;">
              ${(isHedge ? [0.55, 0.85, 1.2, 1.65] : [1.35, 1.8, 2.45, 3.0]).map((v) => `<button type="button" class="btn btn-secondary btn-xs prop-road3d-h-preset" data-val="${v}">${v}m</button>`).join('')}
            </div>
          </label>
          ` : ''}

          <div class="roomdoc-grid-2">
            <label class="prop-o3d-field">
              <span>${isHedge ? 'Jarak Rumpun (m)' : (isFence ? 'Jarak Tiang (m)' : 'Segmen / Papan (m)')}</span>
              <input type="number" id="prop-road3d-slab-len" min="${isHedge ? '0.30' : (isFence ? '1.2' : '0.2')}" max="${isHedge ? '2.4' : (isFence ? '8' : '6')}" step="0.05" value="${slabLenVal.toFixed(2)}">
            </label>
            ${isSchoolAsphalt ? `
            <label class="prop-o3d-field">
              <span>Bahu Kerikil (m)</span>
              <input type="number" id="prop-road3d-gutter" min="0" max="2.5" step="0.05" value="${gutterVal.toFixed(2)}">
            </label>
            ` : `
            <label class="prop-o3d-field">
              <span>${isFence ? 'Lebar Celah (m)' : 'Jarak Celah (m)'}</span>
              <input type="number" id="prop-road3d-slab-gap" min="${isFence ? '0.04' : '0.01'}" max="${isFence ? '0.28' : '1.5'}" step="0.01" value="${gapVal.toFixed(2)}">
            </label>
            `}
          </div>

          ${isSchoolAsphalt ? `
          <div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:4px;">
            <button type="button" class="btn btn-secondary btn-xs prop-road3d-g-preset" data-val="0">Polos (0m)</button>
            <button type="button" class="btn btn-secondary btn-xs prop-road3d-g-preset" data-val="0.62">Kerikil Standar (0.62m)</button>
            <button type="button" class="btn btn-secondary btn-xs prop-road3d-g-preset" data-val="1.1">Bahu Lebar (1.1m)</button>
          </div>
          ` : ''}

          <label class="prop-o3d-field" style="margin-top:6px;">
            <span>Elevasi Z Dasar (m)</span>
            <input type="number" id="prop-road3d-elev" min="0" max="20" step="0.1" value="${elevVal.toFixed(2)}">
          </label>
        </div>

        <div class="roomdoc-collision-card">
          <div class="roomdoc-section-title" style="margin: 0 0 6px;">
            ${uiIcon('palette', 12)} <span>Tampilan &amp; Fisik</span>
          </div>
          <div class="roomdoc-grid-2">
            <label class="prop-o3d-field">
              <span>${isHedge ? 'Warna Daun Semak' : (isFence ? 'Warna Dinding' : 'Warna Aspal / Jalan')}</span>
              <input type="color" id="prop-road3d-slab-color" value="${escapeHtml(slabColor)}">
            </label>
            <label class="prop-o3d-field">
              <span>${isHedge ? 'Warna Bunga / Pucuk' : (isFence ? 'Warna List Atas' : 'Warna Kanstin Tepi')}</span>
              <input type="color" id="prop-road3d-curb-color" value="${escapeHtml(curbColor)}">
            </label>
          </div>
          ${isFence ? `
          <label class="roomdoc-collision-toggle" style="margin-top:6px;">
            <input type="checkbox" id="prop-road3d-has-slots" ${hasSlots ? 'checked' : ''}>
            <div>
              <strong>${isHedge ? 'Tampilkan Bunga Mekar' : 'Lubang Celah Vertikal (Roster)'}</strong>
              <div class="roomdoc-collision-hint">${isHedge ? 'Tampilkan kuntum bunga warna-warni di sela-sela daun semak.' : 'Tampilkan celah ventilasi vertikal pada panel dinding pagar.'}</div>
            </div>
          </label>
          <label class="roomdoc-collision-toggle">
            <input type="checkbox" id="prop-road3d-pass-through" ${isPassThrough ? 'checked' : ''}>
            <div>
              <strong>Bisa Ditembus Avatar (Pass-Through)</strong>
              <div class="roomdoc-collision-hint">Matikan agar pagar padat menahan karakter Mode Teknisi.</div>
            </div>
          </label>
          ` : ''}
        </div>

        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;">
          <button type="button" id="btn-prop-road3d-extend" class="btn btn-primary btn-sm" style="flex:1;">
            ${uiIcon('plus-circle', 12)} Sambung Ujung
          </button>
          ${ptsCount >= 3 ? `
          <button type="button" id="btn-prop-road3d-close-loop" class="btn btn-secondary btn-sm">
            ${uiIcon('repeat', 12)} Tutup Loop
          </button>
          ` : ''}
          <button type="button" id="btn-prop-road3d-delete" class="btn btn-danger btn-sm">
            ${uiIcon('trash-2', 12)} Hapus
          </button>
        </div>
      </div>
    `;

    const root = this.container.querySelector('#prop-road3d-panel');
    if (!root) return;

    const commitPatch = (patch) => {
      stateManager.updateRoad3d?.(road.id, patch);
    };

    root.querySelector('#btn-prop-road3d-close')?.addEventListener('click', () => {
      stateManager.deselectRoad3d?.();
      this.renderEmpty();
    });
    root.querySelector('#prop-road3d-name')?.addEventListener('change', (ev) => {
      const val = String(ev.target.value || '').trim();
      if (val) commitPatch({ name: val });
    });
    root.querySelector('#prop-road3d-style')?.addEventListener('change', (ev) => {
      const st = ev.target.value;
      const p = ROAD3D_PRESETS[st];
      if (!p) return;
      commitPatch({
        style: p.style,
        kind: p.kind || 'road',
        pathMode: p.pathMode || 'smooth',
        widthMeters: p.widthMeters,
        heightMeters: p.heightMeters ?? 1.35,
        curbWidthMeters: p.curbWidthMeters,
        curbHeightMeters: p.curbHeightMeters,
        slabLengthMeters: p.slabLengthMeters,
        slabGapMeters: p.slabGapMeters,
        sideGutterMeters: p.sideGutterMeters ?? 0,
        hasSlots: p.hasSlots ?? false,
        passThrough: p.passThrough ?? false,
        slabColor: p.slabColor,
        curbColor: p.curbColor,
        gravelColor: p.gravelColor
      });
    });
    root.querySelector('#prop-road3d-path-mode')?.addEventListener('change', (ev) => {
      commitPatch({ pathMode: ev.target.value === 'straight' ? 'straight' : 'smooth' });
    });
    root.querySelector('#btn-prop-road3d-apply-len')?.addEventListener('click', () => {
      const targetLen = Number(root.querySelector('#prop-road3d-total-len')?.value);
      this.getMap3DEngine?.()?.scaleSelectedRoadToLength?.(road.id, targetLen);
    });

    const wInp = root.querySelector('#prop-road3d-width');
    const wSlider = root.querySelector('#prop-road3d-width-slider');
    const applyW = (rawVal) => {
      const v = isHedge
        ? clamp(Number(rawVal) || 0.80, 0.30, 2.6)
        : (isFence ? clamp(Number(rawVal) || 0.24, 0.12, 1.5) : clamp(Number(rawVal) || 4.5, 0.6, 24));
      if (wInp) wInp.value = v.toFixed(2);
      if (wSlider) wSlider.value = v.toFixed(2);
      commitPatch({ widthMeters: Number(v.toFixed(2)) });
    };
    wInp?.addEventListener('change', (ev) => applyW(ev.target.value));
    wSlider?.addEventListener('input', (ev) => applyW(ev.target.value));
    root.querySelectorAll('.prop-road3d-w-preset')?.forEach((btn) => {
      btn.addEventListener('click', () => applyW(btn.getAttribute('data-val')));
    });

    const hInp = root.querySelector('#prop-road3d-height');
    const hSlider = root.querySelector('#prop-road3d-height-slider');
    const applyH = (rawVal) => {
      const v = clamp(Number(rawVal) || (isHedge ? 0.85 : 1.35), isHedge ? 0.30 : 0.45, isHedge ? 3.2 : 5.5);
      if (hInp) hInp.value = v.toFixed(2);
      if (hSlider) hSlider.value = v.toFixed(2);
      commitPatch({ heightMeters: Number(v.toFixed(2)) });
    };
    hInp?.addEventListener('change', (ev) => applyH(ev.target.value));
    hSlider?.addEventListener('input', (ev) => applyH(ev.target.value));
    root.querySelectorAll('.prop-road3d-h-preset')?.forEach((btn) => {
      btn.addEventListener('click', () => applyH(btn.getAttribute('data-val')));
    });

    root.querySelector('#prop-road3d-slab-len')?.addEventListener('change', (ev) => {
      const v = isHedge
        ? clamp(Number(ev.target.value) || 0.56, 0.30, 2.4)
        : (isFence ? clamp(Number(ev.target.value) || 3.0, 1.2, 8.0) : clamp(Number(ev.target.value) || 0.64, 0.2, 6.0));
      commitPatch({ slabLengthMeters: Number(v.toFixed(2)) });
    });
    root.querySelector('#prop-road3d-gutter')?.addEventListener('change', (ev) => {
      const v = clamp(Number(ev.target.value) || 0, 0, 2.5);
      commitPatch({ sideGutterMeters: Number(v.toFixed(2)) });
    });
    root.querySelectorAll('.prop-road3d-g-preset')?.forEach((btn) => {
      btn.addEventListener('click', () => {
        const v = clamp(Number(btn.getAttribute('data-val')) || 0, 0, 2.5);
        commitPatch({ sideGutterMeters: Number(v.toFixed(2)) });
      });
    });
    root.querySelector('#prop-road3d-slab-gap')?.addEventListener('change', (ev) => {
      const v = isFence ? clamp(Number(ev.target.value) || 0.09, 0.04, 0.28) : clamp(Number(ev.target.value) || 0.14, 0.01, 1.5);
      commitPatch({ slabGapMeters: Number(v.toFixed(2)) });
    });
    root.querySelector('#prop-road3d-elev')?.addEventListener('change', (ev) => {
      commitPatch({ elevationMeters: Number(clamp(Number(ev.target.value) || 0, 0, 20).toFixed(2)) });
    });
    root.querySelector('#prop-road3d-slab-color')?.addEventListener('change', (ev) => {
      commitPatch({ slabColor: ev.target.value });
    });
    root.querySelector('#prop-road3d-curb-color')?.addEventListener('change', (ev) => {
      commitPatch({ curbColor: ev.target.value });
    });
    root.querySelector('#prop-road3d-has-slots')?.addEventListener('change', (ev) => {
      commitPatch({ hasSlots: Boolean(ev.target.checked) });
    });
    root.querySelector('#prop-road3d-pass-through')?.addEventListener('change', (ev) => {
      commitPatch({ passThrough: Boolean(ev.target.checked) });
    });
    root.querySelector('#btn-prop-road3d-extend')?.addEventListener('click', () => {
      this.getMap3DEngine?.()?.extendSelectedRoadFromEnd?.(road.id);
    });
    root.querySelector('#btn-prop-road3d-close-loop')?.addEventListener('click', () => {
      this.getMap3DEngine?.()?.closeSelectedRoadLoop?.(road.id);
    });
    root.querySelector('#btn-prop-road3d-delete')?.addEventListener('click', () => {
      stateManager.deleteRoad3d?.(road.id);
      this.renderEmpty();
    });

    if (window.lucide) window.lucide.createIcons();
  }

  /**
   * Render the form for the selected device
   * @param {Object} device 
   */
  renderObject3dForm(obj) {
    if (!obj || !this.container) return;
    if (stateManager.getWorkspaceMode?.() !== 'build') {
      this.renderEmpty();
      return;
    }
    this.currentDevice = null;
    this._lastRenderedSig = null;

    const isPassThrough = getDefaultObject3dPassThrough(obj);
    const isLocked = Boolean(obj.locked);
    const elev = Number(obj.elevationMeters ?? 0).toFixed(2);
    const rotY = Math.round(Number(obj.rotationY ?? obj.rotationDeg ?? 0));
    const dimsText = `${Number(obj.widthMeters || 1).toFixed(1)} × ${Number(obj.depthMeters || 1).toFixed(1)} × ${Number(obj.heightMeters || 1).toFixed(1)} m`;

    this.container.innerHTML = `
      <div class="prop-o3d-card" id="prop-o3d-panel" data-object3d-id="${escapeHtml(obj.id)}">
        <div class="roomdoc-header" style="margin-bottom: 2px;">
          <div class="roomdoc-title-wrap">
            <div class="roomdoc-eyebrow">Properti Objek 3D</div>
            <h3 class="roomdoc-title">
              ${escapeHtml(obj.name || obj.label || 'Objek 3D')}
              ${isLocked ? `<span class="roomdoc-lock-badge">${uiIcon('lock', 10)} Terkunci</span>` : ''}
              <span id="prop-o3d-pass-badge" class="roomdoc-pass-badge ${isPassThrough ? '' : 'is-solid'}">
                ${uiIcon(isPassThrough ? 'wind' : 'shield', 10)} ${isPassThrough ? 'Bisa Ditembus' : 'Padat (Solid)'}
              </span>
            </h3>
            <div class="roomdoc-dims">${escapeHtml(obj.shape || obj.preset || 'box')} • ${dimsText} • Z ${elev}m</div>
          </div>
          <button type="button" id="btn-prop-o3d-close" class="btn btn-icon btn-sm" title="Batalkan Pilihan">
            ${uiIcon('x', 14)}
          </button>
        </div>

        <label class="prop-o3d-field">
          <span>Nama Objek 3D</span>
          <input type="text" id="prop-o3d-name" value="${escapeHtml(obj.name || obj.label || '')}">
        </label>

        <div class="roomdoc-collision-card">
          <div class="roomdoc-section-title" style="margin: 0;">
            ${uiIcon('shield', 12)} <span>Pengaturan Fisik &amp; Tabrakan (3D)</span>
          </div>
          <label class="roomdoc-collision-toggle">
            <input type="checkbox" id="prop-o3d-pass-through" ${isPassThrough ? 'checked' : ''}>
            <div>
              <strong>Bisa Ditembus Avatar (Pass-Through)</strong>
              <div class="roomdoc-collision-hint">
                Aktifkan untuk pohon kecil / semak agar avatar bisa melewati objek; matikan agar padat untuk wastafel, keran, dinding, atau meja.
              </div>
            </div>
          </label>
          <label class="roomdoc-collision-toggle">
            <input type="checkbox" id="prop-o3d-locked" ${isLocked ? 'checked' : ''}>
            <div>
              <strong>Kunci Posisi Objek</strong>
              <div class="roomdoc-collision-hint">Mencegah objek tergeser saat menyusun bangunan lain.</div>
            </div>
          </label>
        </div>

        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
          <label class="prop-o3d-field">
            <span>Elevasi Z (m)</span>
            <input type="number" id="prop-o3d-elev" step="0.05" min="0" max="40" value="${Number(obj.elevationMeters ?? 0)}">
          </label>
          <label class="prop-o3d-field">
            <span>Rotasi Y (deg)</span>
            <input type="number" id="prop-o3d-rot" step="15" min="-360" max="360" value="${rotY}">
          </label>
        </div>

        <div style="display: flex; gap: 4px; flex-wrap: wrap;">
          <button type="button" class="btn btn-secondary btn-sm btn-prop-o3d-elev-step" data-delta="-0.5" style="flex: 1;">-0.5m</button>
          <button type="button" class="btn btn-secondary btn-sm btn-prop-o3d-elev-step" data-delta="-0.1" style="flex: 1;">-0.1m</button>
          <button type="button" class="btn btn-secondary btn-sm btn-prop-o3d-elev-step" data-reset="0" style="flex: 1;">0m</button>
          <button type="button" class="btn btn-secondary btn-sm btn-prop-o3d-elev-step" data-delta="0.1" style="flex: 1;">+0.1m</button>
          <button type="button" class="btn btn-secondary btn-sm btn-prop-o3d-elev-step" data-delta="0.5" style="flex: 1;">+0.5m</button>
        </div>

        <button type="button" id="btn-prop-o3d-snap-surface" class="btn btn-secondary btn-sm" style="width: 100%; justify-content: center;">
          ${uiIcon('magnet', 12)} <span>Tempel ke Atas Permukaan</span>
        </button>

        <div style="display: flex; gap: 6px;">
          <button type="button" id="btn-prop-o3d-rot-left" class="btn btn-secondary btn-sm" style="flex: 1;">-15°</button>
          <button type="button" id="btn-prop-o3d-rot-90" class="btn btn-secondary btn-sm" style="flex: 1;">+90°</button>
          <button type="button" id="btn-prop-o3d-rot-right" class="btn btn-secondary btn-sm" style="flex: 1;">+15°</button>
        </div>

        <div style="display: flex; gap: 6px; margin-top: 2px;">
          <button type="button" id="btn-prop-o3d-open-editor" class="btn btn-secondary btn-sm" style="flex: 1;">
            ${uiIcon('sliders', 13)} <span>Editor Lengkap</span>
          </button>
          <button type="button" id="btn-prop-o3d-delete" class="btn btn-secondary btn-sm" style="color: #dc2626;">
            ${uiIcon('trash-2', 13)} <span>Hapus</span>
          </button>
        </div>
      </div>
    `;

    const panel = this.container.querySelector('#prop-o3d-panel');
    if (!panel) return;

    panel.querySelector('#btn-prop-o3d-close')?.addEventListener('click', () => {
      stateManager.deselectObject3d?.();
    });

    panel.querySelector('#prop-o3d-name')?.addEventListener('change', (e) => {
      const val = String(e.target.value || '').trim();
      if (val) stateManager.updateObject3d?.(obj.id, { name: val });
    });

    panel.querySelector('#prop-o3d-pass-through')?.addEventListener('change', (e) => {
      const passThrough = Boolean(e.target.checked);
      stateManager.updateObject3d?.(obj.id, { passThrough });
      const latest = stateManager.getObject3dById?.(obj.id);
      if (latest) this.renderObject3dForm(latest);
    });

    panel.querySelector('#prop-o3d-locked')?.addEventListener('change', (e) => {
      stateManager.updateObject3d?.(obj.id, { locked: Boolean(e.target.checked) });
      const latest = stateManager.getObject3dById?.(obj.id);
      if (latest) this.renderObject3dForm(latest);
    });

    panel.querySelector('#prop-o3d-elev')?.addEventListener('change', (e) => {
      const val = Math.max(0, Math.min(40, Math.round((parseFloat(e.target.value) || 0) * 100) / 100));
      stateManager.updateObject3d?.(obj.id, { elevationMeters: val });
    });

    panel.querySelectorAll('.btn-prop-o3d-elev-step').forEach((btn) => {
      btn.addEventListener('click', () => {
        const latest = stateManager.getObject3dById?.(obj.id) || obj;
        const resetAttr = btn.getAttribute('data-reset');
        const rawNext = resetAttr !== null
          ? Number(resetAttr)
          : (Number(latest.elevationMeters) || 0) + (parseFloat(btn.getAttribute('data-delta')) || 0);
        const val = Math.max(0, Math.min(40, Math.round(rawNext * 100) / 100));
        stateManager.updateObject3d?.(obj.id, { elevationMeters: val });
        const refreshed = stateManager.getObject3dById?.(obj.id);
        if (refreshed) this.renderObject3dForm(refreshed);
      });
    });

    panel.querySelector('#btn-prop-o3d-snap-surface')?.addEventListener('click', () => {
      this.getMap3DEngine?.()?.snapObject3dToSurface?.(obj.id);
      const refreshed = stateManager.getObject3dById?.(obj.id);
      if (refreshed) this.renderObject3dForm(refreshed);
    });

    panel.querySelector('#prop-o3d-rot')?.addEventListener('change', (e) => {
      const val = (((parseFloat(e.target.value) || 0) % 360) + 360) % 360;
      stateManager.updateObject3d?.(obj.id, { rotationY: val });
    });

    const rotDelta = (delta) => {
      const latest = stateManager.getObject3dById?.(obj.id) || obj;
      const next = (((Number(latest.rotationY ?? latest.rotationDeg ?? 0) + delta) % 360) + 360) % 360;
      stateManager.updateObject3d?.(obj.id, { rotationY: next });
    };
    panel.querySelector('#btn-prop-o3d-rot-left')?.addEventListener('click', () => rotDelta(-15));
    panel.querySelector('#btn-prop-o3d-rot-90')?.addEventListener('click', () => rotDelta(90));
    panel.querySelector('#btn-prop-o3d-rot-right')?.addEventListener('click', () => rotDelta(15));

    panel.querySelector('#btn-prop-o3d-open-editor')?.addEventListener('click', () => {
      document.getElementById('btn-3d-objects')?.click?.();
    });

    panel.querySelector('#btn-prop-o3d-delete')?.addEventListener('click', () => {
      stateManager.deleteObject3d?.(obj.id);
      this.renderEmpty();
    });

    if (window.lucide) window.lucide.createIcons();
  }


  renderDeviceForm(device) {
    if (stateManager.getWorkspaceMode?.() === 'build') {
      this.currentDevice = null;
      this._lastRenderedSig = null;
      if (!stateManager.getInspectedRoom3dId?.() && !stateManager.getSelectedObject3dId?.()) {
        this.renderEmpty();
      }
      return;
    }
    this.currentDevice = device;
    const cat = DEVICE_CATEGORIES[device.category] || DEVICE_CATEGORIES.core;
    const statusDef = DEVICE_STATUSES[device.status] || DEVICE_STATUSES.unknown;

    // Wireless coverage calculations
    const cov = device.wirelessCoverage || null;
    const radiusMeters = cov?.radiusMeters || 25;
    const radiusPixels = metersToPixels(radiusMeters);
    const areaM2 = calculateCoverageArea(radiusMeters);
    const hatchStyle = ['diagonal', 'reverse', 'cross'].includes(cov?.hatchStyle) ? cov.hatchStyle : 'diagonal';
    const hatchSpacing = clamp(Number(cov?.hatchSpacing ?? 14) || 14, 6, 36);
    const hatchThickness = clamp(Number(cov?.hatchThickness ?? 1.2) || 1.2, 0.5, 4);
    const hatchOpacity = clamp(Number(cov?.hatchOpacity ?? 0.35) || 0.35, 0.05, 0.95);
    const hatchAreaPercent = clamp(Number(cov?.hatchAreaPercent ?? 100) || 100, 25, 100);
    const fillOpacity = clamp(Number(cov?.opacity ?? 0.18) || 0.18, 0.05, 0.6);
    const hatchAreaMeters = Math.round((radiusMeters * hatchAreaPercent) / 100);
    const spatial = device.spatial3d || getDefaultSpatial3d(device.type);
    const inv = device.inventory || {};
    const specs = device.specs || {};

    // Open right sidebar if collapsed on desktop (on mobile, user opens Properti explicitly)
    const isMobileTouch = typeof document !== 'undefined' && document.body?.classList?.contains?.('is-mobile-touch');
    if (!stateManager.getState().ui.rightSidebarOpen && !isMobileTouch) {
      stateManager.toggleSidebar('right', true);
    }

    const selectedDevices = this.deviceManager.getSelectedDevices?.() || [device];
    const selectedCount = selectedDevices.length;
    const unlockedSelectedCount = selectedDevices.filter((d) => !d.layerLocked).length;
    this._lastRenderedSig = `${device.id}:${selectedCount}:${unlockedSelectedCount}`;

    const multiBannerHtml = selectedCount > 1
      ? `
        <div id="prop-multiselect-banner" style="background: rgba(42, 83, 103, 0.14); border: 1px solid rgba(42, 83, 103, 0.45); border-radius: 8px; padding: 10px 12px; display: flex; flex-direction: column; gap: 6px;">
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px;">
            <span style="font-size: 12px; font-weight: 700; color: var(--accent-green); display: inline-flex; align-items: center; gap: 5px;">
              <i data-lucide="layers" style="width: 14px; height: 14px;"></i>
              <span>${selectedCount} Perangkat Terpilih</span>
            </span>
            <span style="font-size: 10px; color: var(--text-muted); font-family: var(--font-mono);">
              ${unlockedSelectedCount}/${selectedCount} dapat digeser
            </span>
          </div>
          <div style="font-size: 11px; color: var(--text-secondary); line-height: 1.35;">
            Drag salah satu perangkat terpilih di <strong>Mode 2D</strong> atau <strong>3D Move (M)</strong> untuk memindahkan semuanya bersamaan.
          </div>
          <div style="display: flex; gap: 6px; margin-top: 2px;">
            <button type="button" id="btn-multi-delete" class="btn btn-secondary btn-sm" style="flex: 1; font-size: 11px; color: var(--status-offline); border-color: rgba(239, 68, 68, 0.35);">
              <i data-lucide="trash-2" style="width: 12px; height: 12px;"></i>
              <span>Hapus (${selectedCount})</span>
            </button>
            <button type="button" id="btn-multi-clear" class="btn btn-secondary btn-sm" style="font-size: 11px;">
              <span>Batal Pilih</span>
            </button>
          </div>
        </div>
      `
      : '';

    this.container.innerHTML = `
      <div class="properties-form-wrapper" style="display: flex; flex-direction: column; gap: 14px;">
        ${multiBannerHtml}
        
        <!-- Header Info Card -->
        <div style="background-color: var(--bg-primary); border: 1px solid var(--border-color); border-radius: 8px; padding: 12px; display: flex; flex-direction: column; gap: 8px;">
          <div style="display: flex; align-items: flex-start; justify-content: space-between; gap: 8px;">
            <div style="flex: 1;">
              <div style="font-size: 10px; font-weight: 700; color: ${cat.color}; text-transform: uppercase; font-family: var(--font-mono);">
                ${cat.name}
              </div>
              <input type="text" id="prop-device-name" value="${this.escapeHtml(device.name)}" 
                     style="background: transparent; border: 1px solid transparent; border-radius: 4px; color: var(--text-primary); font-size: 15px; font-weight: 700; width: 100%; padding: 2px 4px; margin-top: 2px;"
                     onfocus="this.style.borderColor='var(--border-focus)'; this.style.backgroundColor='var(--bg-tertiary)';"
                     onblur="this.style.borderColor='transparent'; this.style.backgroundColor='transparent';">
            </div>
            <div style="display: flex; align-items: center; gap: 4px;">
              <button type="button" id="btn-prop-jump-layer" class="btn btn-icon btn-sm" title="Lihat Perangkat ini di Tab Layers">
                <i data-lucide="layers" style="width: 14px; height: 14px;"></i>
              </button>
              <button id="btn-prop-close" class="btn btn-icon btn-sm" title="Tutup / Batalkan Seleksi">
                <i data-lucide="x" style="width: 14px; height: 14px;"></i>
              </button>
            </div>
          </div>

          <div style="display: flex; align-items: center; justify-content: space-between; font-size: 11px;">
            <span style="font-family: var(--font-mono); color: var(--text-muted); cursor: pointer;" id="btn-copy-id" title="Klik untuk salin ID">
              ID: ${device.id} <i data-lucide="copy" style="width: 11px; height: 11px; vertical-align: middle;"></i>
            </span>
            <div style="display: flex; align-items: center; gap: 6px;">
              <span style="width: 8px; height: 8px; border-radius: 50%; background-color: ${statusDef.color};"></span>
              <select id="prop-status" style="background: var(--bg-tertiary); color: var(--text-primary); border: 1px solid var(--border-color); border-radius: 4px; font-size: 11px; padding: 2px 6px;">
                <option value="online" ${device.status === 'online' ? 'selected' : ''}>Online</option>
                <option value="offline" ${device.status === 'offline' ? 'selected' : ''}>Offline</option>
                <option value="warning" ${device.status === 'warning' ? 'selected' : ''}>Warning</option>
                <option value="unknown" ${device.status === 'unknown' ? 'selected' : ''}>Unknown</option>
              </select>
            </div>
          </div>
        </div>

        <!-- Quick Actions: Detail & Konfigurasi -->
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px;">
          <button type="button" id="btn-open-device-detail" class="btn btn-primary btn-sm" style="width: 100%; justify-content: center; font-size: 11.5px; padding: 7px 10px;" title="Detail Lengkap, Spesifikasi &amp; Anggaran (DAK/BOS) — Pintasan: D">
            <i data-lucide="file-text" style="width: 14px; height: 14px; flex-shrink: 0;"></i>
            <span>Detail</span>
          </button>
          <button type="button" id="btn-open-device-net-config" class="btn btn-secondary btn-sm" style="width: 100%; justify-content: center; font-size: 11.5px; padding: 7px 10px;" title="Konfigurasi Detail IP, VLAN &amp; SSID">
            <i data-lucide="wifi" style="width: 14px; height: 14px; flex-shrink: 0; color: var(--accent-blue);"></i>
            <span>Konfigurasi</span>
          </button>
        </div>

        <!-- Section: Ikon & Tampilan Marker -->
        <div class="panel-section">
          <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px;">
            <span class="section-label" style="margin-bottom: 0;">Ikon & Gambar Perangkat</span>
            <span style="font-size: 10px; color: var(--text-muted); font-weight: 600;">Kustomisasi Marker</span>
          </div>

          <div class="info-card" style="display: flex; flex-direction: column; gap: 12px;">
            <!-- Live Marker Preview & Style Selector -->
            <div style="display: flex; align-items: center; gap: 12px; background: var(--bg-tertiary); padding: 10px; border-radius: 6px; border: 1px solid var(--border-color);">
              <div id="prop-marker-preview" style="width: 52px; height: 52px; display: flex; align-items: center; justify-content: center; background: #0b1620; border: 2px solid ${cat.color}; border-radius: ${device.markerStyle === 'circle' ? '50%' : device.markerStyle === 'icon-only' ? '4px' : '10px'}; position: relative; flex-shrink: 0; box-shadow: 0 4px 10px rgba(0,0,0,0.35);">
                ${device.customImage
        ? `<img src="${device.customImage}" style="width: 32px; height: 32px; object-fit: contain; border-radius: 4px;" alt="Custom">`
        : `<div style="width: 32px; height: 32px; display: flex; align-items: center; justify-content: center;">${getDeviceIconSvg(device.customIcon || getDefaultIconForType(device.type), { color: cat.color, size: 28 })}</div>`
      }
                <span style="position: absolute; top: -3px; right: -3px; width: 10px; height: 10px; border-radius: 50%; background-color: ${statusDef.color}; border: 2px solid #0b1620;"></span>
              </div>

              <div style="flex: 1; display: flex; flex-direction: column; gap: 4px;">
                <label style="font-size: 11px; font-weight: 600; color: var(--text-primary);">Bentuk / Desain Marker</label>
                <select id="prop-marker-style" style="background: var(--bg-primary); color: var(--text-primary); border: 1px solid var(--border-color); border-radius: 4px; font-size: 12px; padding: 5px 8px; width: 100%;">
                  <option value="rounded" ${(device.markerStyle || 'rounded') === 'rounded' ? 'selected' : ''}>Kotak Melengkung (Default)</option>
                  <option value="circle" ${device.markerStyle === 'circle' ? 'selected' : ''}>Lingkaran / Badge Bulat</option>
                  <option value="icon-only" ${device.markerStyle === 'icon-only' ? 'selected' : ''}>Ikon Melayang (Tanpa Bingkai)</option>
                </select>
                <span style="font-size: 10px; color: var(--text-muted);">Ubah bentuk card perangkat pada denah</span>
              </div>
            </div>

            <!-- Icon Picker Gallery -->
            <div style="display: flex; flex-direction: column; gap: 6px;">
              <div style="display: flex; justify-content: space-between; align-items: center;">
                <label style="font-size: 11px; font-weight: 600; color: var(--text-primary);">Pilih Ikon Vektor Jaringan</label>
                <span style="font-size: 10px; color: var(--text-muted);">18+ Ikon Tersedia</span>
              </div>
              <div id="prop-icon-gallery" style="display: grid; grid-template-columns: repeat(6, 1fr); gap: 6px; max-height: 140px; overflow-y: auto; padding: 6px; background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 6px;">
                ${Object.keys(NETWORK_ICON_DEFS).map(key => {
        const def = NETWORK_ICON_DEFS[key];
        const isCurrent = (!device.customImage && (device.customIcon || getDefaultIconForType(device.type)) === key);
        return `
                    <button type="button" class="btn-icon-choice ${isCurrent ? 'active' : ''}" 
                            data-icon-key="${key}" title="${def.name}"
                            style="display: flex; align-items: center; justify-content: center; width: 100%; aspect-ratio: 1; border-radius: 5px; border: 1px solid ${isCurrent ? 'var(--accent-sky)' : 'transparent'}; background: ${isCurrent ? 'rgba(83, 123, 142, 0.25)' : 'var(--bg-primary)'}; cursor: pointer; padding: 4px; transition: all 120ms ease;">
                      <div style="width: 22px; height: 22px; pointer-events: none; display: flex; align-items: center; justify-content: center;">
                        ${getDeviceIconSvg(key, { color: isCurrent ? 'var(--accent-moss)' : 'var(--text-primary)', size: 20 })}
                      </div>
                    </button>
                  `;
      }).join('')}
              </div>
            </div>

            <!-- Insert Custom Image / File Upload -->
            <div style="display: flex; flex-direction: column; gap: 6px; border-top: 1px dashed var(--border-color); padding-top: 10px;">
              <label style="font-size: 11px; font-weight: 600; color: var(--text-primary);">
                Atau Masukkan Gambar / Foto Sendiri
              </label>

              <div style="display: flex; gap: 6px;">
                <input type="file" id="prop-file-input" accept="image/png,image/jpeg,image/svg+xml,image/webp" style="display: none;">
                <button type="button" id="btn-trigger-upload" class="btn btn-secondary btn-sm" style="flex: 1; display: flex; align-items: center; justify-content: center; gap: 6px;">
                  <i data-lucide="upload" style="width: 13px; height: 13px;"></i>
                  <span>Unggah File Gambar...</span>
                </button>
                ${device.customImage ? `
                  <button type="button" id="btn-remove-custom-img" class="btn btn-sm" style="background: rgba(239, 68, 68, 0.15); color: var(--status-offline); border: 1px solid rgba(239, 68, 68, 0.3); padding: 4px 8px;" title="Hapus Gambar Kustom & Kembali ke Ikon">
                    <i data-lucide="trash" style="width: 13px; height: 13px;"></i>
                  </button>
                ` : ''}
              </div>

              <!-- Custom URL -->
              <div style="display: flex; gap: 6px; margin-top: 2px;">
                <input type="text" id="prop-image-url" placeholder="Atau URL gambar (https://...)" 
                       value="${(device.customImage && !device.customImage.startsWith('data:')) ? this.escapeHtml(device.customImage) : ''}"
                       style="background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 4px; color: var(--text-primary); font-size: 11px; padding: 4px 8px; flex: 1;">
                <button type="button" id="btn-apply-img-url" class="btn btn-secondary btn-sm" style="font-size: 11px; padding: 4px 8px;">
                  Terapkan
                </button>
              </div>
              <span style="font-size: 10px; color: var(--text-muted);">Mendukung file PNG, JPG, SVG, WebP. Tersimpan otomatis di IndexedDB.</span>
            </div>

          </div>
        </div>

        <!-- Section: Area Cakupan Nirkabel (Wi-Fi) -->
        <div class="panel-section">
          <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px;">
            <span class="section-label" style="margin-bottom: 0;">Area Cakupan Nirkabel</span>
            <label style="display: flex; align-items: center; gap: 6px; font-size: 11px; cursor: pointer; color: var(--accent-moss); font-weight: 600;">
              <input type="checkbox" id="prop-coverage-enable" ${cov?.enabled ? 'checked' : ''} style="accent-color: var(--accent-blue);">
              <span>Aktif</span>
            </label>
          </div>

          <div id="prop-coverage-controls" class="info-card" style="display: ${cov?.enabled ? 'flex' : 'none'}; flex-direction: column; gap: 10px;">
            
            <!-- Real-Time Metrics Highlight Box -->
            <div style="background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 6px; padding: 10px; display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
              <div style="display: flex; flex-direction: column;">
                <span style="font-size: 10px; color: var(--text-muted); text-transform: uppercase;">Jarak / Radius</span>
                <span id="metric-radius-val" style="font-size: 16px; font-weight: 700; color: ${cov?.color || '#537b8e'}; font-family: var(--font-mono);">
                  ${radiusMeters} m
                </span>
                <span id="metric-pixels-val" style="font-size: 10px; color: var(--text-muted);">
                  ≈ ${Math.round(radiusPixels)} px di denah
                </span>
              </div>
              <div style="display: flex; flex-direction: column;">
                <span style="font-size: 10px; color: var(--text-muted); text-transform: uppercase;">Luas Area Cakupan</span>
                <span id="metric-area-val" style="font-size: 16px; font-weight: 700; color: var(--text-primary); font-family: var(--font-mono);">
                  ${formatCoverageArea(areaM2)}
                </span>
                <span id="metric-diameter-val" style="font-size: 10px; color: var(--text-muted);">
                  Diameter: ${radiusMeters * 2} m
                </span>
              </div>
            </div>

            <!-- Radius Slider & Input -->
            <div style="display: flex; flex-direction: column; gap: 4px;">
              <div style="display: flex; justify-content: space-between; align-items: center;">
                <label style="font-size: 11px; font-weight: 600; color: var(--text-primary);">Atur Jarak Jangkauan (Radius)</label>
                <div style="display: flex; align-items: center; gap: 4px;">
                  <input type="number" id="prop-coverage-meters-input" min="5" max="150" value="${radiusMeters}"
                         style="width: 55px; background: var(--bg-primary); border: 1px solid var(--border-color); border-radius: 4px; color: var(--text-primary); font-size: 11px; padding: 2px 4px; text-align: right; font-family: var(--font-mono);">
                  <span style="font-size: 11px; color: var(--text-muted);">Meter</span>
                </div>
              </div>
              <input type="range" id="prop-coverage-radius-slider" min="5" max="150" step="1" value="${radiusMeters}" 
                     style="width: 100%; accent-color: var(--accent-blue); cursor: pointer;">
              <div style="display: flex; justify-content: space-between; font-size: 9px; color: var(--text-muted);">
                <span>5m</span>
                <span>25m (AP)</span>
                <span>50m (Outdoor)</span>
                <span>150m (PtP)</span>
              </div>
            </div>

            <!-- Quick Presets -->
            <div style="display: flex; flex-direction: column; gap: 4px;">
              <label style="font-size: 11px; font-weight: 600; color: var(--text-primary);">Preset Cepat Jangkauan</label>
              <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 4px;">
                <button type="button" class="btn btn-secondary btn-sm btn-preset-cov" data-meters="15" data-band="5ghz" title="Indoor 15m (Luas: 707 m²)" style="font-size: 10px; padding: 4px 6px; justify-content: flex-start;">
                  Indoor 15m
                </button>
                <button type="button" class="btn btn-secondary btn-sm btn-preset-cov" data-meters="25" data-band="dual-band" title="Standar AP 25m (Luas: 1.964 m²)" style="font-size: 10px; padding: 4px 6px; justify-content: flex-start;">
                  Standar AP 25m
                </button>
                <button type="button" class="btn btn-secondary btn-sm btn-preset-cov" data-meters="40" data-band="dual-band" title="Gedung 40m (Luas: 5.027 m²)" style="font-size: 10px; padding: 4px 6px; justify-content: flex-start;">
                  Gedung 40m
                </button>
                <button type="button" class="btn btn-secondary btn-sm btn-preset-cov" data-meters="60" data-band="2.4ghz" title="Outdoor 60m (Luas: 11.310 m²)" style="font-size: 10px; padding: 4px 6px; justify-content: flex-start;">
                  Outdoor 60m
                </button>
                <button type="button" class="btn btn-secondary btn-sm btn-preset-cov" data-meters="100" data-band="ptp" title="PtP Wireless Bridge 100m (Luas: 31.416 m²)" style="grid-column: span 2; font-size: 10px; padding: 4px 6px; justify-content: center;">
                  PtP Wireless Bridge 100m
                </button>
              </div>
            </div>

            <!-- Band & Visual Options -->
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
              <div style="display: flex; flex-direction: column; gap: 3px;">
                <label style="font-size: 11px; color: var(--text-muted);">Frekuensi / Band</label>
                <select id="prop-coverage-band" style="background: var(--bg-tertiary); color: var(--text-primary); border: 1px solid var(--border-color); border-radius: 4px; font-size: 11px; padding: 4px 6px;">
                  <option value="dual-band" ${(cov?.band || 'dual-band') === 'dual-band' ? 'selected' : ''}>Dual-Band (2.4 + 5G)</option>
                  <option value="5ghz" ${cov?.band === '5ghz' ? 'selected' : ''}>5 GHz High-Speed</option>
                  <option value="2.4ghz" ${cov?.band === '2.4ghz' ? 'selected' : ''}>2.4 GHz Wide Range</option>
                  <option value="ptp" ${cov?.band === 'ptp' ? 'selected' : ''}>PtP Wireless Link</option>
                </select>
              </div>

              <div style="display: flex; flex-direction: column; gap: 3px;">
                <label style="font-size: 11px; color: var(--text-muted);">Warna Sinyal</label>
                <div style="display: flex; gap: 4px; align-items: center; margin-top: 2px;">
                  ${['#537b8e', '#06b6d4', '#f59e0b', '#2a5367', '#a855f7'].map(c => `
                    <button type="button" class="btn-cov-color ${(cov?.color || '#537b8e') === c ? 'active' : ''}" data-color="${c}"
                            style="width: 20px; height: 20px; border-radius: 50%; background: ${c}; border: 2px solid ${(cov?.color || '#537b8e') === c ? 'var(--text-primary)' : 'transparent'}; cursor: pointer; padding: 0;"></button>
                  `).join('')}
                </div>
              </div>
            </div>

            <!-- Toggles: Hatching & Label -->
            <div style="display: flex; justify-content: space-between; align-items: center; border-top: 1px dashed var(--border-color); padding-top: 8px;">
              <label style="display: flex; align-items: center; gap: 6px; font-size: 11px; cursor: pointer;">
                <input type="checkbox" id="prop-coverage-hatch" ${cov?.hatch !== false ? 'checked' : ''} style="accent-color: var(--accent-blue);">
                <span>Arsiran Diagonal</span>
              </label>
              <label style="display: flex; align-items: center; gap: 6px; font-size: 11px; cursor: pointer;">
                <input type="checkbox" id="prop-coverage-label" ${cov?.showLabel !== false ? 'checked' : ''} style="accent-color: var(--accent-blue);">
                <span>Label di Denah</span>
              </label>
            </div>

            <!-- Sub-Panel: Pengaturan Area Arsiran Diagonal -->
            <div id="prop-coverage-hatch-settings" style="display: ${cov?.hatch !== false ? 'flex' : 'none'}; flex-direction: column; gap: 8px; background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 6px; padding: 9px 10px;">
              <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px;">
                <span style="font-size: 10.5px; font-weight: 700; color: var(--text-primary); display: inline-flex; align-items: center; gap: 5px;">
                  ${uiIcon('sliders', 12)} <span>Pengaturan Area Arsiran Diagonal</span>
                </span>
                <button type="button" id="btn-coverage-hatch-reset" class="btn btn-secondary btn-sm" style="font-size: 9.5px; padding: 1px 6px; height: auto;" title="Kembalikan pengaturan arsiran ke default">
                  Reset
                </button>
              </div>

              <div style="display: flex; flex-direction: column; gap: 3px;">
                <label for="prop-coverage-hatch-style" style="font-size: 10.5px; color: var(--text-muted);">Pola Garis Arsiran</label>
                <select id="prop-coverage-hatch-style" style="background: var(--bg-primary); color: var(--text-primary); border: 1px solid var(--border-color); border-radius: 4px; font-size: 11px; padding: 4px 6px;">
                  <option value="diagonal" ${hatchStyle === 'diagonal' ? 'selected' : ''}>Diagonal Miring (/)</option>
                  <option value="reverse" ${hatchStyle === 'reverse' ? 'selected' : ''}>Diagonal Balik (\\)</option>
                  <option value="cross" ${hatchStyle === 'cross' ? 'selected' : ''}>Silang / Grid (X)</option>
                </select>
              </div>

              <div style="display: flex; flex-direction: column; gap: 2px;">
                <div style="display: flex; justify-content: space-between; font-size: 10.5px;">
                  <span style="color: var(--text-muted);">Cakupan Area Arsiran</span>
                  <strong id="val-hatch-area" style="color: var(--text-primary); font-family: var(--font-mono);">${hatchAreaPercent}% (${hatchAreaMeters}m)</strong>
                </div>
                <input type="range" id="prop-coverage-hatch-area" min="25" max="100" step="5" value="${hatchAreaPercent}" style="width: 100%; accent-color: var(--accent-blue); cursor: pointer;">
              </div>

              <div style="display: flex; flex-direction: column; gap: 2px;">
                <div style="display: flex; justify-content: space-between; font-size: 10.5px;">
                  <span style="color: var(--text-muted);">Jarak / Kerapatan Garis</span>
                  <strong id="val-hatch-spacing" style="color: var(--text-primary); font-family: var(--font-mono);">${hatchSpacing} px</strong>
                </div>
                <input type="range" id="prop-coverage-hatch-spacing" min="6" max="36" step="1" value="${hatchSpacing}" style="width: 100%; accent-color: var(--accent-blue); cursor: pointer;">
              </div>

              <div style="display: flex; flex-direction: column; gap: 2px;">
                <div style="display: flex; justify-content: space-between; font-size: 10.5px;">
                  <span style="color: var(--text-muted);">Ketebalan Garis Arsiran</span>
                  <strong id="val-hatch-thickness" style="color: var(--text-primary); font-family: var(--font-mono);">${hatchThickness} px</strong>
                </div>
                <input type="range" id="prop-coverage-hatch-thickness" min="0.5" max="4" step="0.5" value="${hatchThickness}" style="width: 100%; accent-color: var(--accent-blue); cursor: pointer;">
              </div>

              <div style="display: flex; flex-direction: column; gap: 2px;">
                <div style="display: flex; justify-content: space-between; font-size: 10.5px;">
                  <span style="color: var(--text-muted);">Ketajaman Garis Arsiran</span>
                  <strong id="val-hatch-opacity" style="color: var(--text-primary); font-family: var(--font-mono);">${Math.round(hatchOpacity * 100)}%</strong>
                </div>
                <input type="range" id="prop-coverage-hatch-opacity" min="10" max="95" step="5" value="${Math.round(hatchOpacity * 100)}" style="width: 100%; accent-color: var(--accent-blue); cursor: pointer;">
              </div>

              <div style="display: flex; flex-direction: column; gap: 2px;">
                <div style="display: flex; justify-content: space-between; font-size: 10.5px;">
                  <span style="color: var(--text-muted);">Opasitas Warna Dasar Area</span>
                  <strong id="val-fill-opacity" style="color: var(--text-primary); font-family: var(--font-mono);">${Math.round(fillOpacity * 100)}%</strong>
                </div>
                <input type="range" id="prop-coverage-fill-opacity" min="5" max="60" step="5" value="${Math.round(fillOpacity * 100)}" style="width: 100%; accent-color: var(--accent-blue); cursor: pointer;">
              </div>
            </div>

          </div>
        </div>

        <!-- Section: Dimensi 3D & Penumpukan -->
        <div class="panel-section">
          <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px;">
            <span class="section-label" style="margin-bottom: 0;">Dimensi 3D & Penumpukan</span>
            <button type="button" id="btn-focus-3d-device" class="btn btn-secondary btn-sm" style="font-size: 10px; padding: 2px 7px; height: auto;" title="Buka mode 3D & fokus ke perangkat ini">
              Lihat di 3D
            </button>
          </div>
          <div class="info-card" style="display: flex; flex-direction: column; gap: 10px;">
            <div style="display: flex; flex-direction: column; gap: 4px;">
              <div style="display: flex; justify-content: space-between; align-items: center;">
                <label style="font-size: 11px; font-weight: 600; color: var(--text-primary);">Ketinggian / Elevasi Z</label>
                <div style="display: flex; align-items: center; gap: 4px;">
                  <input type="number" id="prop-3d-elevation" min="0" max="30" step="0.1" value="${Number(spatial.elevationMeters ?? 0).toFixed(1)}"
                         style="width: 58px; background: var(--bg-primary); border: 1px solid var(--border-color); border-radius: 4px; color: var(--text-primary); font-size: 11px; padding: 2px 4px; text-align: right; font-family: var(--font-mono);">
                  <span style="font-size: 11px; color: var(--text-muted);">m</span>
                </div>
              </div>
              <input type="range" id="prop-3d-elevation-slider" min="0" max="10" step="0.1" value="${Math.min(10, Number(spatial.elevationMeters ?? 0))}"
                     style="width: 100%; accent-color: var(--accent-blue); cursor: pointer;">
              <div style="display: flex; gap: 4px; flex-wrap: wrap;">
                <button type="button" class="btn btn-secondary btn-sm btn-3d-elev-preset" data-elev="0.4" data-mount="rack" style="font-size: 9.5px; padding: 1px 6px; height: auto;">Rack Bawah (0.4m)</button>
                <button type="button" class="btn btn-secondary btn-sm btn-3d-elev-preset" data-elev="1.2" data-mount="rack" style="font-size: 9.5px; padding: 1px 6px; height: auto;">Rack Tengah (1.2m)</button>
                <button type="button" class="btn btn-secondary btn-sm btn-3d-elev-preset" data-elev="1.8" data-mount="rack" style="font-size: 9.5px; padding: 1px 6px; height: auto;">Rack Atas (1.8m)</button>
                <button type="button" class="btn btn-secondary btn-sm btn-3d-elev-preset" data-elev="2.8" data-mount="ceiling" style="font-size: 9.5px; padding: 1px 6px; height: auto;">Plafon AP (2.8m)</button>
              </div>
            </div>

            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
              <div style="display: flex; flex-direction: column; gap: 3px;">
                <label style="font-size: 10.5px; color: var(--text-muted);">Posisi Pasang</label>
                <select id="prop-3d-mount" style="background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 4px; color: var(--text-primary); font-size: 11px; padding: 4px 6px;">
                  <option value="rack" ${spatial.mountType === 'rack' ? 'selected' : ''}>Rack Cabinet</option>
                  <option value="floor" ${spatial.mountType === 'floor' ? 'selected' : ''}>Lantai / Meja</option>
                  <option value="wall" ${spatial.mountType === 'wall' ? 'selected' : ''}>Dinding</option>
                  <option value="ceiling" ${spatial.mountType === 'ceiling' ? 'selected' : ''}>Plafon / Atap</option>
                  <option value="pole" ${spatial.mountType === 'pole' ? 'selected' : ''}>Tiang / Tower</option>
                </select>
              </div>
              <div style="display: flex; flex-direction: column; gap: 3px;">
                <label style="font-size: 10.5px; color: var(--text-muted);">Skala Model 3D</label>
                <input type="number" id="prop-3d-scale" min="0.3" max="5" step="0.1" value="${spatial.modelScale || 1}" title="Skala Model 3D"
                       style="width: 100%; background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 4px; color: var(--text-primary); font-size: 11px; padding: 4px 6px; font-family: var(--font-mono);">
              </div>
            </div>

            <!-- Rotasi & Orientasi 3D (X / Y / Z) -->
            <div style="display: flex; flex-direction: column; gap: 8px; border-top: 1px dashed var(--border-color); padding-top: 8px;">
              <div style="display: flex; justify-content: space-between; align-items: center;">
                <span style="font-size: 11px; font-weight: 700; color: var(--text-primary);">Rotasi &amp; Orientasi 3D (X / Y / Z)</span>
                <button type="button" id="btn-3d-rot-reset" class="btn btn-secondary btn-sm" style="font-size: 9.5px; padding: 1px 6px; height: auto;" title="Kembalikan semua sudut rotasi ke 0°">
                  Reset 0°
                </button>
              </div>

              <!-- Preset Orientasi Pasang -->
              <div style="display: flex; flex-direction: column; gap: 4px;">
                <span style="font-size: 10px; color: var(--text-muted);">Preset Cepat Tempel Dinding / Plafon</span>
                <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px;">
                  <button type="button" class="btn btn-secondary btn-sm btn-3d-orient-preset" data-rx="0" data-ry="0" data-rz="0" data-mount="floor" style="font-size: 9.5px; padding: 3px 4px; height: auto;" title="Datar di lantai atau meja">Lantai / Meja (0°)</button>
                  <button type="button" class="btn btn-secondary btn-sm btn-3d-orient-preset" data-rx="90" data-ry="0" data-rz="0" data-mount="wall" style="font-size: 9.5px; padding: 3px 4px; height: auto;" title="Menghadap Depan (+Z) tegak pada dinding">Dinding Depan (+Z)</button>
                  <button type="button" class="btn btn-secondary btn-sm btn-3d-orient-preset" data-rx="90" data-ry="180" data-rz="0" data-mount="wall" style="font-size: 9.5px; padding: 3px 4px; height: auto;" title="Menghadap Belakang (-Z) tegak pada dinding">Dinding Belakang (-Z)</button>
                  <button type="button" class="btn btn-secondary btn-sm btn-3d-orient-preset" data-rx="90" data-ry="90" data-rz="0" data-mount="wall" style="font-size: 9.5px; padding: 3px 4px; height: auto;" title="Menghadap Kanan (+X) tegak pada dinding">Dinding Kanan (+X)</button>
                  <button type="button" class="btn btn-secondary btn-sm btn-3d-orient-preset" data-rx="90" data-ry="270" data-rz="0" data-mount="wall" style="font-size: 9.5px; padding: 3px 4px; height: auto;" title="Menghadap Kiri (-X) tegak pada dinding">Dinding Kiri (-X)</button>
                  <button type="button" class="btn btn-secondary btn-sm btn-3d-orient-preset" data-rx="180" data-ry="0" data-rz="0" data-mount="ceiling" style="font-size: 9.5px; padding: 3px 4px; height: auto;" title="Terbalik menghadap bawah (Plafon AP)">Plafon Terbalik (180°)</button>
                </div>
              </div>

              <!-- Rotasi Y (Yaw / Arah Hadap) -->
              <div style="display: flex; flex-direction: column; gap: 3px;">
                <div style="display: flex; justify-content: space-between; align-items: center;">
                  <label style="font-size: 10.5px; color: var(--text-muted);">Rotasi Y — Arah Hadap (°)</label>
                  <div style="display: flex; align-items: center; gap: 4px;">
                    <button type="button" class="btn btn-secondary btn-sm btn-3d-rot-y" data-delta="45" style="font-size: 9.5px; padding: 1px 5px; height: auto;">+45°</button>
                    <button type="button" class="btn btn-secondary btn-sm btn-3d-rot-y" data-delta="90" style="font-size: 9.5px; padding: 1px 5px; height: auto;">+90°</button>
                    <input type="number" id="prop-3d-rotation" min="0" max="360" step="5" value="${Number(spatial.rotationY || 0)}"
                           style="width: 52px; background: var(--bg-primary); border: 1px solid var(--border-color); border-radius: 4px; color: var(--text-primary); font-size: 11px; padding: 2px 4px; text-align: right; font-family: var(--font-mono);">
                  </div>
                </div>
                <input type="range" id="prop-3d-rotation-slider" min="0" max="360" step="5" value="${Number(spatial.rotationY || 0)}"
                       style="width: 100%; accent-color: var(--accent-blue); cursor: pointer;">
              </div>

              <!-- Rotasi X (Pitch / Kemiringan Tempel Dinding) -->
              <div style="display: flex; flex-direction: column; gap: 3px;">
                <div style="display: flex; justify-content: space-between; align-items: center;">
                  <label style="font-size: 10.5px; color: var(--text-muted);">Rotasi X — Kemiringan / Dinding (°)</label>
                  <div style="display: flex; align-items: center; gap: 3px;">
                    <button type="button" class="btn btn-secondary btn-sm btn-3d-rot-x-set" data-val="0" style="font-size: 9.5px; padding: 1px 5px; height: auto;">0°</button>
                    <button type="button" class="btn btn-secondary btn-sm btn-3d-rot-x-set" data-val="90" style="font-size: 9.5px; padding: 1px 5px; height: auto;">90°</button>
                    <button type="button" class="btn btn-secondary btn-sm btn-3d-rot-x-set" data-val="-90" style="font-size: 9.5px; padding: 1px 5px; height: auto;">-90°</button>
                    <input type="number" id="prop-3d-rotation-x" min="-180" max="180" step="5" value="${Number(spatial.rotationX || 0)}"
                           style="width: 52px; background: var(--bg-primary); border: 1px solid var(--border-color); border-radius: 4px; color: var(--text-primary); font-size: 11px; padding: 2px 4px; text-align: right; font-family: var(--font-mono);">
                  </div>
                </div>
                <input type="range" id="prop-3d-rotation-x-slider" min="-180" max="180" step="5" value="${Number(spatial.rotationX || 0)}"
                       style="width: 100%; accent-color: var(--accent-blue); cursor: pointer;">
              </div>

              <!-- Rotasi Z (Roll Samping) -->
              <div style="display: flex; flex-direction: column; gap: 3px;">
                <div style="display: flex; justify-content: space-between; align-items: center;">
                  <label style="font-size: 10.5px; color: var(--text-muted);">Rotasi Z — Roll Samping (°)</label>
                  <input type="number" id="prop-3d-rotation-z" min="-180" max="180" step="5" value="${Number(spatial.rotationZ || 0)}"
                         style="width: 52px; background: var(--bg-primary); border: 1px solid var(--border-color); border-radius: 4px; color: var(--text-primary); font-size: 11px; padding: 2px 4px; text-align: right; font-family: var(--font-mono);">
                </div>
                <input type="range" id="prop-3d-rotation-z-slider" min="-180" max="180" step="5" value="${Number(spatial.rotationZ || 0)}"
                       style="width: 100%; accent-color: var(--accent-blue); cursor: pointer;">
              </div>
            </div>

            <div style="display: flex; flex-direction: column; gap: 4px; border-top: 1px dashed var(--border-color); padding-top: 6px;">
              <label style="font-size: 10.5px; color: var(--text-muted);">Model 3D Kustom (.glb / .gltf - Opsional)</label>
              <input type="file" id="prop-3d-glb-file" accept=".glb,.gltf" style="display: none;">
              <div style="display: flex; gap: 6px;">
                <button type="button" id="btn-upload-3d-glb" class="btn btn-secondary btn-sm" style="flex: 1; font-size: 11px; padding: 4px 8px;">
                  Unggah Model .GLB...
                </button>
                ${spatial.customModelUrl ? `
                  <button type="button" id="btn-clear-3d-glb" class="btn btn-sm" style="background: rgba(239, 68, 68, 0.14); color: var(--status-offline); border: 1px solid rgba(239, 68, 68, 0.3); font-size: 10.5px; padding: 4px 8px;">
                    Reset
                  </button>
                ` : ''}
              </div>
              <input type="text" id="prop-3d-glb-url" placeholder="Atau URL/path .glb (mis. assets/models/router.glb)"
                     value="${(spatial.customModelUrl && !spatial.customModelUrl.startsWith('data:')) ? this.escapeHtml(spatial.customModelUrl) : ''}"
                     style="background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 4px; color: var(--text-primary); font-size: 11px; padding: 4px 8px; font-family: var(--font-mono);">
            </div>
          </div>
        </div>

        <!-- Section: Gaya Visual Node di Mode Topologi -->
        <div class="panel-section">
          <span class="section-label">Gaya Visual Topologi</span>
          <div class="info-card" style="display: flex; flex-direction: column; gap: 9px;">
            <div style="display: flex; flex-direction: column; gap: 4px;">
              <label style="font-size: 11px; color: var(--text-muted);">Bentuk Kartu Node</label>
              <div class="topo-inspector-chips">
                <button type="button" class="topo-inspector-chip ${(device.topologyStyle?.shape || 'card') === 'card' ? 'active' : ''}" data-node-topo-shape="card">Kartu</button>
                <button type="button" class="topo-inspector-chip ${device.topologyStyle?.shape === 'circle' ? 'active' : ''}" data-node-topo-shape="circle">Lingkaran</button>
                <button type="button" class="topo-inspector-chip ${device.topologyStyle?.shape === 'frameless' ? 'active' : ''}" data-node-topo-shape="frameless">Ikon Polos</button>
              </div>
            </div>

            <div style="display: flex; flex-direction: column; gap: 4px;">
              <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--text-muted);">
                <span>Skala Node</span>
                <span id="prop-node-topo-scale-val" style="font-family:var(--font-mono);font-weight:700;">${Number(device.topologyStyle?.scale || 1).toFixed(2)}x</span>
              </div>
              <input type="range" id="prop-node-topo-scale" min="0.75" max="1.5" step="0.05" value="${Number(device.topologyStyle?.scale || 1)}" style="width:100%;accent-color:var(--accent-blue);">
            </div>

            <div style="display: flex; flex-direction: column; gap: 4px;">
              <label style="font-size: 11px; color: var(--text-muted);">Posisi Label Nama</label>
              <div class="topo-inspector-chips">
                <button type="button" class="topo-inspector-chip ${(device.topologyStyle?.labelPosition || 'bottom') === 'bottom' ? 'active' : ''}" data-node-topo-lpos="bottom">Bawah</button>
                <button type="button" class="topo-inspector-chip ${device.topologyStyle?.labelPosition === 'top' ? 'active' : ''}" data-node-topo-lpos="top">Atas</button>
                <button type="button" class="topo-inspector-chip ${device.topologyStyle?.labelPosition === 'right' ? 'active' : ''}" data-node-topo-lpos="right">Kanan</button>
              </div>
            </div>

            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
              <label style="display:flex;flex-direction:column;gap:3px;font-size:10.5px;color:var(--text-muted);">
                <span>Warna Bingkai</span>
                <input type="color" id="prop-node-topo-border" value="${device.topologyStyle?.borderColor || '#2a5367'}" style="width:100%;height:26px;border:1px solid var(--border-color);border-radius:4px;cursor:pointer;">
              </label>
              <label style="display:flex;flex-direction:column;gap:3px;font-size:10.5px;color:var(--text-muted);">
                <span>Warna Kartu</span>
                <input type="color" id="prop-node-topo-bg" value="${device.topologyStyle?.bgColor || '#f5f9fa'}" style="width:100%;height:26px;border:1px solid var(--border-color);border-radius:4px;cursor:pointer;">
              </label>
            </div>

            <div style="display: flex; flex-direction: column; gap: 4px;">
              <label style="font-size: 11px; color: var(--text-muted);">Tag Badge Kustom (Opsional)</label>
              <div style="display:flex;gap:6px;">
                <input type="text" id="prop-node-topo-tag" value="${this.escapeHtml(device.topologyStyle?.customTag || '')}" placeholder="Mis. CORE-1, DHCP, DMZ..." style="flex:1;background:var(--bg-tertiary);border:1px solid var(--border-color);border-radius:4px;color:var(--text-primary);font-size:11.5px;padding:4px 7px;">
                <button type="button" id="btn-node-topo-reset" class="btn btn-secondary btn-sm" title="Kembalikan Gaya Topologi ke Default">Reset</button>
              </div>
            </div>
          </div>
        </div>

        <!-- Section: Identitas & Inventaris Sekolah -->
        <div class="panel-section">
          <span class="section-label">Identitas, Spesifikasi &amp; Inventaris</span>
          <div class="info-card" style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
            <div style="display: flex; flex-direction: column; gap: 4px;">
              <label style="font-size: 11px; color: var(--text-muted);">Merek / Brand</label>
              <input type="text" id="prop-brand" value="${this.escapeHtml(device.brand || '')}" placeholder="Cisco, MikroTik..."
                     style="background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 4px; color: var(--text-primary); font-size: 12px; padding: 5px 8px;">
            </div>
            <div style="display: flex; flex-direction: column; gap: 4px;">
              <label style="font-size: 11px; color: var(--text-muted);">Model</label>
              <input type="text" id="prop-model" value="${this.escapeHtml(device.model || '')}" placeholder="RB4011, SG300..."
                     style="background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 4px; color: var(--text-primary); font-size: 12px; padding: 5px 8px;">
            </div>
            <div style="display: flex; flex-direction: column; gap: 4px;">
              <label style="font-size: 11px; color: var(--text-muted);">Tahun Beli</label>
              <input type="text" id="prop-purchase-year" value="${this.escapeHtml(inv.purchaseYear || '')}" placeholder="cth: 2020"
                     style="background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 4px; color: var(--text-primary); font-size: 12px; padding: 5px 8px;">
            </div>
            <div style="display: flex; flex-direction: column; gap: 4px;">
              <label style="font-size: 11px; color: var(--text-muted);">Anggaran (DAK/BOS)</label>
              <input type="text" id="prop-funding-source" list="prop-funding-datalist" value="${this.escapeHtml(inv.fundingSource || '')}" placeholder="DAK, BOS..."
                     style="background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 4px; color: var(--text-primary); font-size: 12px; padding: 5px 8px;">
              <datalist id="prop-funding-datalist">
                ${FUNDING_SOURCE_PRESETS.map((src) => `<option value="${this.escapeHtml(src)}"></option>`).join('')}
              </datalist>
            </div>
            <div style="grid-column: span 2; display: flex; flex-direction: column; gap: 4px;">
              <label style="font-size: 11px; color: var(--text-muted);">Lokasi Fisik / Ruangan</label>
              <input type="text" id="prop-location" value="${this.escapeHtml(device.location || '')}" placeholder="Gedung Utama Lt. 2 Ruang Server..."
                     style="background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 4px; color: var(--text-primary); font-size: 12px; padding: 5px 8px;">
            </div>
            <div style="grid-column: span 2; display: flex; flex-direction: column; gap: 4px;">
              <label style="font-size: 11px; color: var(--text-muted);">Spesifikasi Ringkas</label>
              <textarea id="prop-spec-summary" rows="2" placeholder="CPU, RAM, jumlah port, daya PoE, atau keterangan tipe unit..."
                        style="background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 4px; color: var(--text-primary); font-size: 12px; padding: 5px 8px; resize: vertical;">${this.escapeHtml(specs.summary || '')}</textarea>
            </div>
          </div>
        </div>

        <!-- Section: Konfigurasi Jaringan -->
        <div class="panel-section">
          <span class="section-label">Konfigurasi Jaringan &amp; Wireless</span>
          <div class="info-card" style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
            <div style="grid-column: span 2; display: flex; flex-direction: column; gap: 4px;">
              <label style="font-size: 11px; color: var(--text-muted);">IP Address</label>
              <input type="text" id="prop-ip" value="${this.escapeHtml(device.network?.ip || '')}" placeholder="192.168.1.1"
                     style="background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 4px; color: var(--text-primary); font-size: 12px; padding: 5px 8px; font-family: var(--font-mono);">
              <span id="ip-error" style="color: var(--status-offline); font-size: 10px; display: none;">Format IPv4 tidak valid</span>
            </div>
            <div style="display: flex; flex-direction: column; gap: 4px;">
              <label style="font-size: 11px; color: var(--text-muted);">Subnet</label>
              <input type="text" id="prop-subnet" value="${this.escapeHtml(device.network?.subnet || '255.255.255.0')}" placeholder="255.255.255.0"
                     style="background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 4px; color: var(--text-primary); font-size: 12px; padding: 5px 8px; font-family: var(--font-mono);">
            </div>
            <div style="display: flex; flex-direction: column; gap: 4px;">
              <label style="font-size: 11px; color: var(--text-muted);">VLAN ID</label>
              <input type="number" id="prop-vlan" min="1" max="4094" value="${device.network?.vlan || 1}"
                     style="background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 4px; color: var(--text-primary); font-size: 12px; padding: 5px 8px; font-family: var(--font-mono);">
            </div>
            <div style="display: flex; flex-direction: column; gap: 4px;">
              <label style="font-size: 11px; color: var(--text-muted);">Gateway</label>
              <input type="text" id="prop-gateway" value="${this.escapeHtml(device.network?.gateway || '')}" placeholder="192.168.1.254"
                     style="background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 4px; color: var(--text-primary); font-size: 12px; padding: 5px 8px; font-family: var(--font-mono);">
            </div>
            <div style="display: flex; flex-direction: column; gap: 4px;">
              <label style="font-size: 11px; color: var(--text-muted);">SSID Wi-Fi</label>
              <input type="text" id="prop-ssid" value="${this.escapeHtml(device.network?.ssid || '')}" placeholder="SMK_HOTSPOT"
                     style="background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 4px; color: var(--text-primary); font-size: 12px; padding: 5px 8px;">
            </div>
            <div style="grid-column: span 2; display: flex; flex-direction: column; gap: 4px;">
              <label style="font-size: 11px; color: var(--text-muted);">MAC Address</label>
              <input type="text" id="prop-mac" value="${this.escapeHtml(device.network?.mac || '')}" placeholder="00:1A:2B:3C:4D:5E"
                     style="background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 4px; color: var(--text-primary); font-size: 12px; padding: 5px 8px; font-family: var(--font-mono);">
              <span id="mac-error" style="color: var(--status-offline); font-size: 10px; display: none;">Format MAC tidak valid</span>
            </div>
            <div style="grid-column: span 2; display: flex; flex-direction: column; gap: 4px;">
              <label style="font-size: 11px; color: var(--text-muted);">Hostname</label>
              <input type="text" id="prop-hostname" value="${this.escapeHtml(device.network?.hostname || '')}" placeholder="router-core.campus.net"
                     style="background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 4px; color: var(--text-primary); font-size: 12px; padding: 5px 8px;">
            </div>
          </div>
        </div>

        <!-- Section: Operasional & Koordinat -->
        <div class="panel-section">
          <span class="section-label">Operasional & Lokasi Peta</span>
          <div class="info-card" style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
            <div style="display: flex; flex-direction: column; gap: 4px;">
              <label style="font-size: 11px; color: var(--text-muted);">Firmware</label>
              <input type="text" id="prop-firmware" value="${this.escapeHtml(device.firmware || '')}" placeholder="v7.12..."
                     style="background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 4px; color: var(--text-primary); font-size: 12px; padding: 5px 8px;">
            </div>
            <div style="display: flex; flex-direction: column; gap: 4px;">
              <label style="font-size: 11px; color: var(--text-muted);">Tgl Instalasi</label>
              <input type="date" id="prop-installed" value="${device.installedAt || ''}"
                     style="background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 4px; color: var(--text-primary); font-size: 12px; padding: 5px 8px;">
            </div>
            <div style="grid-column: span 2; display: flex; flex-direction: column; gap: 6px; background: var(--bg-secondary); padding: 8px; border-radius: 6px; border: 1px solid var(--border-color);">
              <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px;">
                <span style="font-size: 10.5px; font-weight: 700; color: var(--text-primary);">Posisi X / Y Denah</span>
                <span id="prop-coord-readout" style="font-size: 10px; color: var(--text-muted); font-family: var(--font-mono);">Koordinat: X=${formatDecimals(device.position.x, 4)}, Y=${formatDecimals(device.position.y, 4)}</span>
              </div>
              <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px;">
                <label style="display: flex; align-items: center; gap: 4px; font-size: 11px; color: var(--text-muted);">
                  <span>X:</span>
                  <input type="number" id="prop-pos-x" min="0" max="1" step="0.004" value="${formatDecimals(device.position.x, 4)}" ${device.layerLocked ? 'disabled' : ''}
                         style="width: 100%; background: var(--bg-primary); border: 1px solid var(--border-color); border-radius: 4px; color: var(--text-primary); font-size: 11px; padding: 3px 5px; font-family: var(--font-mono);">
                </label>
                <label style="display: flex; align-items: center; gap: 4px; font-size: 11px; color: var(--text-muted);">
                  <span>Y:</span>
                  <input type="number" id="prop-pos-y" min="0" max="1" step="0.004" value="${formatDecimals(device.position.y, 4)}" ${device.layerLocked ? 'disabled' : ''}
                         style="width: 100%; background: var(--bg-primary); border: 1px solid var(--border-color); border-radius: 4px; color: var(--text-primary); font-size: 11px; padding: 3px 5px; font-family: var(--font-mono);">
                </label>
              </div>
              <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px;">
                <button type="button" class="btn btn-secondary btn-sm btn-prop-nudge" data-dx="-0.004" data-dy="0" ${device.layerLocked ? 'disabled' : ''} style="font-size: 10px; padding: 3px 4px; height: auto;" title="Geser kiri (-X) • Arrow Left">Kiri (-X)</button>
                <button type="button" class="btn btn-secondary btn-sm btn-prop-nudge" data-dx="0" data-dy="-0.004" ${device.layerLocked ? 'disabled' : ''} style="font-size: 10px; padding: 3px 4px; height: auto;" title="Geser atas (-Y) • Arrow Up">Atas (-Y)</button>
                <button type="button" class="btn btn-secondary btn-sm btn-prop-nudge" data-dx="0" data-dy="0.004" ${device.layerLocked ? 'disabled' : ''} style="font-size: 10px; padding: 3px 4px; height: auto;" title="Geser bawah (+Y) • Arrow Down">Bawah (+Y)</button>
                <button type="button" class="btn btn-secondary btn-sm btn-prop-nudge" data-dx="0.004" data-dy="0" ${device.layerLocked ? 'disabled' : ''} style="font-size: 10px; padding: 3px 4px; height: auto;" title="Geser kanan (+X) • Arrow Right">Kanan (+X)</button>
              </div>
            </div>
            <div style="grid-column: span 2; display: flex; flex-direction: column; gap: 4px;">
              <label style="font-size: 11px; color: var(--text-muted);">Catatan Teknis</label>
              <textarea id="prop-notes" rows="2" placeholder="Catatan maintenance, konfigurasi port, atau riwayat..."
                        style="background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 4px; color: var(--text-primary); font-size: 12px; padding: 5px 8px; resize: vertical;">${this.escapeHtml(device.notes || '')}</textarea>
            </div>
          </div>
        </div>

        <!-- Action Buttons -->
        <div style="display: flex; flex-direction: column; gap: 8px; margin-top: 4px;">
          <button id="btn-save-device" class="btn btn-primary" style="width: 100%;">
            <i data-lucide="check" style="width: 15px; height: 15px;"></i>
            <span>Simpan Perubahan</span>
          </button>

          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
            <button id="btn-center-device" class="btn btn-secondary btn-sm" title="Pusatkan Kamera ke Perangkat Ini">
              <i data-lucide="crosshair" style="width: 13px; height: 13px;"></i>
              <span>Pusatkan</span>
            </button>
            <button id="btn-duplicate-device" class="btn btn-secondary btn-sm" title="Duplikasi Perangkat">
              <i data-lucide="copy" style="width: 13px; height: 13px;"></i>
              <span>Duplikasi</span>
            </button>
          </div>

          <button id="btn-delete-device" class="btn btn-sm" style="background-color: rgba(239, 68, 68, 0.15); color: var(--status-offline); border: 1px solid rgba(239, 68, 68, 0.3); width: 100%;">
            <i data-lucide="trash-2" style="width: 13px; height: 13px;"></i>
            <span>Hapus Perangkat</span>
          </button>
        </div>

      </div>
    `;

    if (window.lucide) window.lucide.createIcons();
    this.bindFormHandlers();
  }

  bindFormHandlers() {
    if (!this.currentDevice) return;
    const devId = this.currentDevice.id;

    // Jump to Layers tab
    document.getElementById('btn-prop-jump-layer')?.addEventListener('click', () => {
      eventBus.emit('sidebar-right:switch-tab', { tab: 'layers', deviceId: devId });
    });

    // Open Device Detail Modal
    document.getElementById('btn-open-device-detail')?.addEventListener('click', () => {
      eventBus.emit('modal:open-device-detail', { deviceId: devId, tab: 'overview' });
    });

    document.getElementById('btn-open-device-net-config')?.addEventListener('click', () => {
      eventBus.emit('modal:open-device-detail', { deviceId: devId, tab: 'network' });
    });

    // Close button
    document.getElementById('btn-prop-close')?.addEventListener('click', () => {
      this.deviceManager.deselectDevice();
    });

    // Topology Node Visual Customization (Mode Topologi)
    const patchNodeTopo = (stylePatch, rerender = false) => {
      const updated = this.deviceManager.updateDevice(devId, { topologyStyle: stylePatch });
      if (updated) {
        this.currentDevice = updated;
        if (rerender) this.renderDeviceForm(updated);
      }
    };
    this.container.querySelectorAll('[data-node-topo-shape]')?.forEach((btn) => {
      btn.addEventListener('click', () => patchNodeTopo({ shape: btn.getAttribute('data-node-topo-shape') }, true));
    });
    this.container.querySelectorAll('[data-node-topo-lpos]')?.forEach((btn) => {
      btn.addEventListener('click', () => patchNodeTopo({ labelPosition: btn.getAttribute('data-node-topo-lpos') }, true));
    });
    document.getElementById('prop-node-topo-scale')?.addEventListener('input', (e) => {
      const val = Number(e.target.value) || 1;
      const lbl = document.getElementById('prop-node-topo-scale-val');
      if (lbl) lbl.textContent = `${val.toFixed(2)}x`;
      patchNodeTopo({ scale: val }, false);
    });
    document.getElementById('prop-node-topo-border')?.addEventListener('input', (e) => patchNodeTopo({ borderColor: e.target.value }, false));
    document.getElementById('prop-node-topo-bg')?.addEventListener('input', (e) => patchNodeTopo({ bgColor: e.target.value }, false));
    document.getElementById('prop-node-topo-tag')?.addEventListener('input', (e) => patchNodeTopo({ customTag: e.target.value.trim() }, false));
    document.getElementById('btn-node-topo-reset')?.addEventListener('click', () => {
      const updated = this.deviceManager.updateDevice(devId, {
        topologyStyle: { shape: 'card', scale: 1, bgColor: '', borderColor: '', labelPosition: 'bottom', customTag: '', showFields: {} }
      });
      if (updated) {
        this.currentDevice = updated;
        this.renderDeviceForm(updated);
      }
    });

    // Multi-Select Banner Actions
    document.getElementById('btn-multi-clear')?.addEventListener('click', () => {
      this.deviceManager.deselectDevice();
    });

    document.getElementById('btn-multi-delete')?.addEventListener('click', async () => {
      const count = this.deviceManager.getSelectedDeviceIds?.().length || 0;
      if (count <= 0) return;
      const confirmed = await showConfirmDialog({
        title: 'Hapus Perangkat',
        message: `Hapus ${count} perangkat terpilih beserta seluruh kabelnya?`,
        tip: 'Tindakan ini dapat dibatalkan sewaktu-waktu dengan menekan Ctrl + Z (Undo).',
        confirmText: 'Hapus',
        danger: true
      });
      if (confirmed) {
        this.deviceManager.deleteSelectedDevices();
      }
    });

    // Copy ID
    document.getElementById('btn-copy-id')?.addEventListener('click', () => {
      navigator.clipboard.writeText(devId).then(() => {
        showAlertDialog({
          title: 'Berhasil Disalin',
          message: `ID "${devId}" berhasil disalin ke clipboard.`,
          tone: 'success'
        });
      });
    });

    // Center on map
    document.getElementById('btn-center-device')?.addEventListener('click', () => {
      eventBus.emit('viewport:center-on', this.currentDevice.position);
    });

    // Live sync device name (updates 2D Map, Topology Mode, and Modal immediately as user edits)
    const nameInput = document.getElementById('prop-device-name');
    if (nameInput) {
      nameInput.addEventListener('input', (e) => {
        const nextName = String(e.target.value || '').trim();
        if (!nextName) return;
        this.currentDevice.name = nextName;
        this.deviceManager.updateDevice(devId, { name: nextName });
      });
      nameInput.addEventListener('change', (e) => {
        const nextName = String(e.target.value || '').trim() || 'Unnamed Device';
        e.target.value = nextName;
        this.currentDevice.name = nextName;
        this.deviceManager.updateDevice(devId, { name: nextName });
      });
      nameInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          e.target.blur();
        }
      });
    }

    // Live sync inline identity / network / spec inputs on change (or Enter) without losing focus
    const inlineFieldIds = [
      'prop-brand', 'prop-model', 'prop-purchase-year', 'prop-funding-source',
      'prop-location', 'prop-spec-summary', 'prop-ip', 'prop-subnet',
      'prop-vlan', 'prop-gateway', 'prop-ssid', 'prop-mac',
      'prop-hostname', 'prop-firmware', 'prop-installed', 'prop-notes'
    ];
    inlineFieldIds.forEach((fid) => {
      const el = document.getElementById(fid);
      if (!el) return;
      el.addEventListener('change', () => this.saveForm(devId, { rerender: false }));
      if (el.tagName === 'INPUT') {
        el.addEventListener('keydown', (ev) => {
          if (ev.key === 'Enter') {
            ev.preventDefault();
            el.blur();
          }
        });
      }
    });

    // Marker shape style change
    document.getElementById('prop-marker-style')?.addEventListener('change', (e) => {
      const style = e.target.value;
      this.currentDevice.markerStyle = style;
      const updated = this.deviceManager.updateDevice(devId, { markerStyle: style });
      if (updated) this.renderDeviceForm(updated);
    });

    // Icon gallery button click
    const iconButtons = this.container.querySelectorAll('.btn-icon-choice');
    iconButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const iconKey = btn.dataset.iconKey;
        this.currentDevice.customIcon = iconKey;
        this.currentDevice.customImage = '';
        const updated = this.deviceManager.updateDevice(devId, { customIcon: iconKey, customImage: '' });
        if (updated) this.renderDeviceForm(updated);
      });
    });

    // Custom image file upload
    const fileInput = document.getElementById('prop-file-input');
    const uploadBtn = document.getElementById('btn-trigger-upload');
    if (uploadBtn && fileInput) {
      uploadBtn.addEventListener('click', () => fileInput.click());
      fileInput.addEventListener('change', (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (file.size > 3 * 1024 * 1024) {
          showAlertDialog({
            title: 'Berkas Terlalu Besar',
            message: 'Ukuran berkas terlalu besar. Silakan pilih gambar di bawah 3MB.',
            tone: 'danger'
          });
          return;
        }
        const reader = new FileReader();
        reader.onload = (loadEvt) => {
          const dataUrl = loadEvt.target.result;
          this.currentDevice.customImage = dataUrl;
          const updated = this.deviceManager.updateDevice(devId, { customImage: dataUrl });
          if (updated) this.renderDeviceForm(updated);
        };
        reader.readAsDataURL(file);
      });
    }

    // Remove custom image
    document.getElementById('btn-remove-custom-img')?.addEventListener('click', () => {
      this.currentDevice.customImage = '';
      const updated = this.deviceManager.updateDevice(devId, { customImage: '' });
      if (updated) this.renderDeviceForm(updated);
    });

    // Apply custom image URL
    document.getElementById('btn-apply-img-url')?.addEventListener('click', () => {
      const urlInput = document.getElementById('prop-image-url');
      const url = urlInput?.value.trim();
      if (!url) return;
      this.currentDevice.customImage = url;
      const updated = this.deviceManager.updateDevice(devId, { customImage: url });
      if (updated) this.renderDeviceForm(updated);
    });

    // Wireless Coverage Handlers
    const covEnable = document.getElementById('prop-coverage-enable');
    const covControls = document.getElementById('prop-coverage-controls');
    const hatchSettingsEl = document.getElementById('prop-coverage-hatch-settings');
    const ensureCoverage = () => {
      if (!this.currentDevice.wirelessCoverage) {
        this.currentDevice.wirelessCoverage = {
          enabled: true,
          radiusMeters: 25,
          color: '#537b8e',
          opacity: 0.18,
          hatch: true,
          hatchStyle: 'diagonal',
          hatchSpacing: 14,
          hatchThickness: 1.2,
          hatchOpacity: 0.35,
          hatchAngle: 45,
          hatchAreaPercent: 100,
          band: 'dual-band',
          showLabel: true
        };
      }
      return this.currentDevice.wirelessCoverage;
    };

    covEnable?.addEventListener('change', (e) => {
      const isEnabled = e.target.checked;
      if (covControls) covControls.style.display = isEnabled ? 'flex' : 'none';

      const currentCov = ensureCoverage();
      this.currentDevice.wirelessCoverage = {
        ...currentCov,
        enabled: isEnabled
      };
      this.deviceManager.updateDevice(devId, { wirelessCoverage: this.currentDevice.wirelessCoverage });
    });

    // Coverage Radius Slider & Number Input
    const covSlider = document.getElementById('prop-coverage-radius-slider');
    const covMetersInput = document.getElementById('prop-coverage-meters-input');
    const updateMetricsDisplay = (meters) => {
      const radiusPx = metersToPixels(meters);
      const area = calculateCoverageArea(meters);
      const metricRadius = document.getElementById('metric-radius-val');
      const metricPixels = document.getElementById('metric-pixels-val');
      const metricArea = document.getElementById('metric-area-val');
      const metricDiameter = document.getElementById('metric-diameter-val');
      const hatchAreaVal = document.getElementById('val-hatch-area');

      if (metricRadius) metricRadius.textContent = `${meters} m`;
      if (metricPixels) metricPixels.textContent = `≈ ${Math.round(radiusPx)} px di denah`;
      if (metricArea) metricArea.textContent = formatCoverageArea(area);
      if (metricDiameter) metricDiameter.textContent = `Diameter: ${meters * 2} m`;
      if (hatchAreaVal) {
        const pct = Number(this.currentDevice?.wirelessCoverage?.hatchAreaPercent ?? 100);
        hatchAreaVal.textContent = `${pct}% (${Math.round((meters * pct) / 100)}m)`;
      }
    };

    const handleRadiusChange = (meters) => {
      const validMeters = clamp(parseInt(meters, 10) || 25, 5, 150);
      if (covSlider) covSlider.value = validMeters;
      if (covMetersInput) covMetersInput.value = validMeters;
      updateMetricsDisplay(validMeters);

      const covObj = ensureCoverage();
      covObj.radiusMeters = validMeters;
      this.deviceManager.updateDevice(devId, { wirelessCoverage: covObj });
    };

    covSlider?.addEventListener('input', (e) => handleRadiusChange(e.target.value));
    covMetersInput?.addEventListener('change', (e) => handleRadiusChange(e.target.value));

    // Preset buttons
    this.container.querySelectorAll('.btn-preset-cov').forEach((btn) => {
      btn.addEventListener('click', () => {
        const meters = parseInt(btn.dataset.meters, 10);
        const band = btn.dataset.band;
        const covObj = ensureCoverage();
        covObj.enabled = true;
        covObj.radiusMeters = meters;
        if (band) covObj.band = band;
        const updated = this.deviceManager.updateDevice(devId, { wirelessCoverage: covObj });
        if (updated) this.renderDeviceForm(updated);
      });
    });

    // Band select
    document.getElementById('prop-coverage-band')?.addEventListener('change', (e) => {
      if (!this.currentDevice.wirelessCoverage) return;
      this.currentDevice.wirelessCoverage.band = e.target.value;
      this.deviceManager.updateDevice(devId, { wirelessCoverage: this.currentDevice.wirelessCoverage });
    });

    // Color buttons
    this.container.querySelectorAll('.btn-cov-color').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!this.currentDevice.wirelessCoverage) return;
        const color = btn.dataset.color;
        this.currentDevice.wirelessCoverage.color = color;
        const updated = this.deviceManager.updateDevice(devId, { wirelessCoverage: this.currentDevice.wirelessCoverage });
        if (updated) this.renderDeviceForm(updated);
      });
    });

    // Hatch toggle & Diagonal Hatching Area Settings
    document.getElementById('prop-coverage-hatch')?.addEventListener('change', (e) => {
      const covObj = ensureCoverage();
      covObj.hatch = e.target.checked;
      if (hatchSettingsEl) hatchSettingsEl.style.display = e.target.checked ? 'flex' : 'none';
      this.deviceManager.updateDevice(devId, { wirelessCoverage: covObj });
    });

    document.getElementById('prop-coverage-hatch-style')?.addEventListener('change', (e) => {
      const covObj = ensureCoverage();
      covObj.hatchStyle = ['diagonal', 'reverse', 'cross'].includes(e.target.value) ? e.target.value : 'diagonal';
      this.deviceManager.updateDevice(devId, { wirelessCoverage: covObj });
    });

    document.getElementById('prop-coverage-hatch-area')?.addEventListener('input', (e) => {
      const covObj = ensureCoverage();
      const pct = clamp(parseInt(e.target.value, 10) || 100, 25, 100);
      covObj.hatchAreaPercent = pct;
      const meters = Number(covObj.radiusMeters || 25);
      const labelEl = document.getElementById('val-hatch-area');
      if (labelEl) labelEl.textContent = `${pct}% (${Math.round((meters * pct) / 100)}m)`;
      this.deviceManager.updateDevice(devId, { wirelessCoverage: covObj });
    });

    document.getElementById('prop-coverage-hatch-spacing')?.addEventListener('input', (e) => {
      const covObj = ensureCoverage();
      const spacing = clamp(parseInt(e.target.value, 10) || 14, 6, 36);
      covObj.hatchSpacing = spacing;
      const labelEl = document.getElementById('val-hatch-spacing');
      if (labelEl) labelEl.textContent = `${spacing} px`;
      this.deviceManager.updateDevice(devId, { wirelessCoverage: covObj });
    });

    document.getElementById('prop-coverage-hatch-thickness')?.addEventListener('input', (e) => {
      const covObj = ensureCoverage();
      const thickness = clamp(parseFloat(e.target.value) || 1.2, 0.5, 4);
      covObj.hatchThickness = thickness;
      const labelEl = document.getElementById('val-hatch-thickness');
      if (labelEl) labelEl.textContent = `${thickness} px`;
      this.deviceManager.updateDevice(devId, { wirelessCoverage: covObj });
    });

    document.getElementById('prop-coverage-hatch-opacity')?.addEventListener('input', (e) => {
      const covObj = ensureCoverage();
      const pct = clamp(parseInt(e.target.value, 10) || 35, 10, 95);
      covObj.hatchOpacity = Number((pct / 100).toFixed(2));
      const labelEl = document.getElementById('val-hatch-opacity');
      if (labelEl) labelEl.textContent = `${pct}%`;
      this.deviceManager.updateDevice(devId, { wirelessCoverage: covObj });
    });

    document.getElementById('prop-coverage-fill-opacity')?.addEventListener('input', (e) => {
      const covObj = ensureCoverage();
      const pct = clamp(parseInt(e.target.value, 10) || 18, 5, 60);
      covObj.opacity = Number((pct / 100).toFixed(2));
      const labelEl = document.getElementById('val-fill-opacity');
      if (labelEl) labelEl.textContent = `${pct}%`;
      this.deviceManager.updateDevice(devId, { wirelessCoverage: covObj });
    });

    document.getElementById('btn-coverage-hatch-reset')?.addEventListener('click', () => {
      const covObj = ensureCoverage();
      covObj.hatch = true;
      covObj.hatchStyle = 'diagonal';
      covObj.hatchSpacing = 14;
      covObj.hatchThickness = 1.2;
      covObj.hatchOpacity = 0.35;
      covObj.hatchAngle = 45;
      covObj.hatchAreaPercent = 100;
      covObj.opacity = 0.18;
      const updated = this.deviceManager.updateDevice(devId, { wirelessCoverage: covObj });
      if (updated) this.renderDeviceForm(updated);
    });

    // Label toggle
    document.getElementById('prop-coverage-label')?.addEventListener('change', (e) => {
      if (!this.currentDevice.wirelessCoverage) return;
      this.currentDevice.wirelessCoverage.showLabel = e.target.checked;
      this.deviceManager.updateDevice(devId, { wirelessCoverage: this.currentDevice.wirelessCoverage });
    });

    // 3D Spatial & Custom GLB Controls
    const ensureSpatial = () => {
      if (!this.currentDevice.spatial3d) {
        this.currentDevice.spatial3d = getDefaultSpatial3d(this.currentDevice.type);
      }
      return this.currentDevice.spatial3d;
    };

    const elevInput = document.getElementById('prop-3d-elevation');
    const elevSlider = document.getElementById('prop-3d-elevation-slider');
    const updateElev = (val) => {
      const m = Math.max(0, Math.min(30, parseFloat(val) || 0));
      const sp = ensureSpatial();
      sp.elevationMeters = m;
      if (elevInput) elevInput.value = m.toFixed(1);
      if (elevSlider) elevSlider.value = Math.min(10, m);
      this.deviceManager.updateDevice(devId, { spatial3d: sp });
    };
    elevSlider?.addEventListener('input', (e) => updateElev(e.target.value));
    elevInput?.addEventListener('change', (e) => updateElev(e.target.value));

    this.container.querySelectorAll('.btn-3d-elev-preset').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sp = ensureSpatial();
        sp.elevationMeters = parseFloat(btn.dataset.elev) || 1.0;
        sp.mountType = btn.dataset.mount || 'rack';
        const updated = this.deviceManager.updateDevice(devId, { spatial3d: sp });
        if (updated) this.renderDeviceForm(updated);
      });
    });

    document.getElementById('prop-3d-mount')?.addEventListener('change', (e) => {
      const sp = ensureSpatial();
      sp.mountType = e.target.value;
      this.deviceManager.updateDevice(devId, { spatial3d: sp });
    });

    const rotYInput = document.getElementById('prop-3d-rotation');
    const rotYSlider = document.getElementById('prop-3d-rotation-slider');
    const rotXInput = document.getElementById('prop-3d-rotation-x');
    const rotXSlider = document.getElementById('prop-3d-rotation-x-slider');
    const rotZInput = document.getElementById('prop-3d-rotation-z');
    const rotZSlider = document.getElementById('prop-3d-rotation-z-slider');
    const mountSelect = document.getElementById('prop-3d-mount');

    const applyRotationPatch = (patch) => {
      const sp = ensureSpatial();
      Object.assign(sp, patch);
      if (rotYInput && patch.rotationY !== undefined) rotYInput.value = patch.rotationY;
      if (rotYSlider && patch.rotationY !== undefined) rotYSlider.value = patch.rotationY;
      if (rotXInput && patch.rotationX !== undefined) rotXInput.value = patch.rotationX;
      if (rotXSlider && patch.rotationX !== undefined) rotXSlider.value = patch.rotationX;
      if (rotZInput && patch.rotationZ !== undefined) rotZInput.value = patch.rotationZ;
      if (rotZSlider && patch.rotationZ !== undefined) rotZSlider.value = patch.rotationZ;
      if (mountSelect && patch.mountType !== undefined) mountSelect.value = patch.mountType;

      const selectedList = this.deviceManager.getSelectedDevices?.() || [];
      const targets = selectedList.length > 1 ? selectedList : [this.currentDevice];
      targets.forEach((tDev) => {
        if (!tDev || tDev.layerLocked) return;
        const baseSp = tDev.id === devId
          ? sp
          : { ...getDefaultSpatial3d(tDev.type), ...(tDev.spatial3d || {}), ...patch };
        this.deviceManager.updateDevice(tDev.id, { spatial3d: baseSp });
      });
    };

    const normY = (val) => ((Math.round(parseFloat(val) || 0) % 360) + 360) % 360;
    const normXZ = (val) => Math.max(-180, Math.min(180, Math.round(parseFloat(val) || 0)));

    rotYSlider?.addEventListener('input', (e) => applyRotationPatch({ rotationY: normY(e.target.value) }));
    rotYInput?.addEventListener('change', (e) => applyRotationPatch({ rotationY: normY(e.target.value) }));
    rotXSlider?.addEventListener('input', (e) => applyRotationPatch({ rotationX: normXZ(e.target.value) }));
    rotXInput?.addEventListener('change', (e) => applyRotationPatch({ rotationX: normXZ(e.target.value) }));
    rotZSlider?.addEventListener('input', (e) => applyRotationPatch({ rotationZ: normXZ(e.target.value) }));
    rotZInput?.addEventListener('change', (e) => applyRotationPatch({ rotationZ: normXZ(e.target.value) }));

    this.container.querySelectorAll('.btn-3d-rot-y').forEach((btn) => {
      btn.addEventListener('click', () => {
        const delta = parseFloat(btn.dataset.delta) || 45;
        const sp = ensureSpatial();
        applyRotationPatch({ rotationY: normY((sp.rotationY || 0) + delta) });
      });
    });

    this.container.querySelectorAll('.btn-3d-rot-x-set').forEach((btn) => {
      btn.addEventListener('click', () => {
        applyRotationPatch({ rotationX: normXZ(btn.dataset.val) });
      });
    });

    this.container.querySelectorAll('.btn-3d-orient-preset').forEach((btn) => {
      btn.addEventListener('click', () => {
        applyRotationPatch({
          rotationX: normXZ(btn.dataset.rx),
          rotationY: normY(btn.dataset.ry),
          rotationZ: normXZ(btn.dataset.rz),
          mountType: btn.dataset.mount || 'wall'
        });
      });
    });

    document.getElementById('btn-3d-rot-reset')?.addEventListener('click', () => {
      applyRotationPatch({ rotationX: 0, rotationY: 0, rotationZ: 0 });
    });

    document.getElementById('prop-3d-scale')?.addEventListener('change', (e) => {
      const sp = ensureSpatial();
      sp.modelScale = Math.max(0.3, Math.min(5, parseFloat(e.target.value) || 1));
      this.deviceManager.updateDevice(devId, { spatial3d: sp });
    });

    const glbFileInput = document.getElementById('prop-3d-glb-file');
    document.getElementById('btn-upload-3d-glb')?.addEventListener('click', () => glbFileInput?.click());
    glbFileInput?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        const sp = ensureSpatial();
        sp.customModelUrl = ev.target.result;
        const updated = this.deviceManager.updateDevice(devId, { spatial3d: sp });
        if (updated) this.renderDeviceForm(updated);
      };
      reader.readAsDataURL(file);
    });

    document.getElementById('btn-clear-3d-glb')?.addEventListener('click', () => {
      const sp = ensureSpatial();
      sp.customModelUrl = '';
      const updated = this.deviceManager.updateDevice(devId, { spatial3d: sp });
      if (updated) this.renderDeviceForm(updated);
    });

    document.getElementById('prop-3d-glb-url')?.addEventListener('change', (e) => {
      const sp = ensureSpatial();
      sp.customModelUrl = e.target.value.trim();
      this.deviceManager.updateDevice(devId, { spatial3d: sp });
    });

    document.getElementById('btn-focus-3d-device')?.addEventListener('click', () => {
      stateManager.setViewMode('3d');
      setTimeout(() => {
        eventBus.emit('map3d:focus-device', { deviceId: devId });
      }, 60);
    });

    // Duplicate
    document.getElementById('btn-duplicate-device')?.addEventListener('click', () => {
      this.deviceManager.duplicateDevice(devId);
    });

    // Delete
    document.getElementById('btn-delete-device')?.addEventListener('click', async () => {
      const devName = this.currentDevice?.name || devId;
      const confirmed = await showConfirmDialog({
        title: 'Hapus Perangkat',
        message: `Yakin ingin menghapus perangkat "${devName}"?`,
        tip: 'Tindakan ini dapat dibatalkan sewaktu-waktu dengan menekan Ctrl + Z (Undo).',
        confirmText: 'Hapus',
        danger: true
      });
      if (confirmed) {
        this.deviceManager.deleteDevice(devId);
      }
    });

    // Save changes
    document.getElementById('btn-save-device')?.addEventListener('click', () => {
      this.saveForm(devId);
    });

    // Live X/Y numeric controls & directional nudge buttons
    const posXInput = document.getElementById('prop-pos-x');
    const posYInput = document.getElementById('prop-pos-y');
    const applyPosCoords = (nx, ny) => {
      if (this.currentDevice?.layerLocked) return;
      const x = clamp(Number((Number(nx) || 0).toFixed(4)), 0, 1);
      const y = clamp(Number((Number(ny) || 0).toFixed(4)), 0, 1);
      this.deviceManager.moveDeviceGroup([{ id: devId, position: { x, y } }], { syncRenderer: true });
      if (stateManager.getViewMode?.() === '3d') {
        window.__netmapApp?.map3DEngine?.syncDevices?.();
        window.__netmapApp?.map3DEngine?.syncCables?.();
      }
    };
    posXInput?.addEventListener('change', (e) => applyPosCoords(e.target.value, this.currentDevice?.position?.y ?? 0.5));
    posYInput?.addEventListener('change', (e) => applyPosCoords(this.currentDevice?.position?.x ?? 0.5, e.target.value));
    this.container.querySelectorAll('.btn-prop-nudge').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (this.currentDevice?.layerLocked) return;
        const dx = parseFloat(btn.getAttribute('data-dx')) || 0;
        const dy = parseFloat(btn.getAttribute('data-dy')) || 0;
        const curX = Number(this.currentDevice?.position?.x ?? 0.5);
        const curY = Number(this.currentDevice?.position?.y ?? 0.5);
        applyPosCoords(curX + dx, curY + dy);
      });
    });

    // Live status update immediately on dropdown change
    document.getElementById('prop-status')?.addEventListener('change', (e) => {
      const nextStatus = e.target.value || 'unknown';
      this.currentDevice.status = nextStatus;
      const updated = this.deviceManager.updateDevice(devId, { status: nextStatus });
      if (updated) {
        this.renderDeviceForm(updated);
      }
    });
  }

  saveForm(devId, { rerender = true } = {}) {
    const nameInput = document.getElementById('prop-device-name');
    const brandInput = document.getElementById('prop-brand');
    const modelInput = document.getElementById('prop-model');
    const locInput = document.getElementById('prop-location');
    const purchaseYearInput = document.getElementById('prop-purchase-year');
    const fundingSourceInput = document.getElementById('prop-funding-source');
    const specSummaryInput = document.getElementById('prop-spec-summary');
    const statusSelect = document.getElementById('prop-status');
    const ipInput = document.getElementById('prop-ip');
    const subnetInput = document.getElementById('prop-subnet');
    const vlanInput = document.getElementById('prop-vlan');
    const gatewayInput = document.getElementById('prop-gateway');
    const ssidInput = document.getElementById('prop-ssid');
    const macInput = document.getElementById('prop-mac');
    const hostnameInput = document.getElementById('prop-hostname');
    const fwInput = document.getElementById('prop-firmware');
    const installedInput = document.getElementById('prop-installed');
    const notesInput = document.getElementById('prop-notes');

    const ip = ipInput?.value.trim() || '';
    const mac = macInput?.value.trim() || '';
    const vlan = vlanInput?.value ? parseInt(vlanInput.value, 10) : 1;

    // Validate IP
    let hasError = false;
    const ipError = document.getElementById('ip-error');
    if (!validateIp(ip)) {
      if (ipError) ipError.style.display = 'block';
      hasError = true;
    } else {
      if (ipError) ipError.style.display = 'none';
    }

    // Validate MAC
    const macError = document.getElementById('mac-error');
    if (!validateMac(mac)) {
      if (macError) macError.style.display = 'block';
      hasError = true;
    } else {
      if (macError) macError.style.display = 'none';
    }

    if (hasError) return;

    const styleSelect = document.getElementById('prop-marker-style');
    const markerStyle = styleSelect ? styleSelect.value : (this.currentDevice.markerStyle || 'rounded');

    const updates = {
      name: nameInput?.value.trim() || 'Unnamed Device',
      brand: brandInput?.value.trim() || '',
      model: modelInput?.value.trim() || '',
      location: locInput?.value.trim() || '',
      status: statusSelect?.value || 'unknown',
      customIcon: this.currentDevice.customIcon,
      customImage: this.currentDevice.customImage,
      markerStyle: markerStyle,
      wirelessCoverage: this.currentDevice.wirelessCoverage,
      spatial3d: this.currentDevice.spatial3d,
      inventory: {
        purchaseYear: purchaseYearInput?.value.trim() || '',
        fundingSource: fundingSourceInput?.value.trim() || ''
      },
      specs: {
        summary: specSummaryInput?.value.trim() || ''
      },
      network: {
        ip: ip,
        subnet: subnetInput?.value.trim() || '255.255.255.0',
        vlan: vlan,
        gateway: gatewayInput?.value.trim() || '',
        ssid: ssidInput?.value.trim() || '',
        mac: mac,
        hostname: hostnameInput?.value.trim() || ''
      },
      firmware: fwInput?.value.trim() || '',
      installedAt: installedInput?.value || '',
      notes: notesInput?.value.trim() || ''
    };

    const updated = this.deviceManager.updateDevice(devId, updates);
    if (updated) {
      this.currentDevice = updated;
      if (rerender) {
        this.renderDeviceForm(updated);
      }
    }
  }

  bindEvents() {
    eventBus.on('device:selected', (device) => {
      if (!device) return;
      if (stateManager.getWorkspaceMode?.() === 'build') {
        this.currentDevice = null;
        this._lastRenderedSig = null;
        return;
      }
      stateManager.clearInspectedRoom3d?.({ silent: true });
      const selectedDevices = this.deviceManager.getSelectedDevices?.() || [device];
      const unlockedCount = selectedDevices.filter((d) => !d.layerLocked).length;
      const sig = `${device.id}:${selectedDevices.length}:${unlockedCount}`;
      if (this._lastRenderedSig === sig && this.currentDevice?.id === device.id) {
        return;
      }
      this.renderDeviceForm(device);
    });

    eventBus.on('object3d:selected', (obj) => {
      if (!obj || stateManager.getWorkspaceMode?.() !== 'build') return;
      stateManager.clearInspectedRoom3d?.({ silent: true });
      this.currentDevice = null;
      this._lastRenderedSig = null;
      this.renderObject3dForm?.(obj);
    });

    eventBus.on('object3d:changed', () => {
      if (stateManager.getWorkspaceMode?.() !== 'build') return;
      const selObjId = stateManager.getSelectedObject3dId?.();
      const obj = selObjId ? stateManager.getObject3dById?.(selObjId) : null;
      if (obj && this.container?.querySelector?.('#prop-o3d-panel')) {
        this.renderObject3dForm?.(obj);
      }
    });

    eventBus.on('object3d:deselected', () => {
      if (stateManager.getWorkspaceMode?.() !== 'build') return;
      if (!stateManager.getInspectedRoom3dId?.() && !stateManager.getSelectedObject3dId?.() && !stateManager.getSelectedRoad3dId?.()) {
        this.renderEmpty();
      }
    });

    eventBus.on('road3d:selected', (road) => {
      if (!road || stateManager.getWorkspaceMode?.() !== 'build') return;
      stateManager.clearInspectedRoom3d?.({ silent: true });
      this.currentDevice = null;
      this._lastRenderedSig = null;
      this.renderRoad3dForm?.(road);
    });

    eventBus.on('road3d:changed', () => {
      if (stateManager.getWorkspaceMode?.() !== 'build') return;
      const selRoadId = stateManager.getSelectedRoad3dId?.();
      const road = selRoadId ? stateManager.getRoad3dById?.(selRoadId) : null;
      if (road && this.container?.querySelector?.('#prop-road3d-panel')) {
        this.renderRoad3dForm?.(road);
      }
    });

    eventBus.on('road3d:deselected', () => {
      if (stateManager.getWorkspaceMode?.() !== 'build') return;
      if (!stateManager.getInspectedRoom3dId?.() && !stateManager.getSelectedObject3dId?.() && !stateManager.getSelectedRoad3dId?.()) {
        this.renderEmpty();
      }
    });

    eventBus.on('workspace:changed', ({ workspaceMode } = {}) => {
      this.currentDevice = null;
      this._lastRenderedSig = null;
      if (workspaceMode === 'build') {
        const selObjId = stateManager.getSelectedObject3dId?.();
        const obj = selObjId ? stateManager.getObject3dById?.(selObjId) : null;
        if (obj) {
          this.renderObject3dForm?.(obj);
        } else if (!stateManager.getInspectedRoom3dId?.()) {
          this.renderEmpty();
        }
      } else if (!stateManager.getInspectedRoom3dId?.() && !this.deviceManager?.selectedDeviceId && !this.cableManager?.selectedCableId) {
        this.renderEmpty();
      }
    });

    eventBus.on('device:selection-changed', ({ primaryId, devices }) => {
      const primary = primaryId ? this.deviceManager.getDeviceById(primaryId) : null;
      if (!primary) return;
      stateManager.clearInspectedRoom3d?.({ silent: true });
      const list = Array.isArray(devices) ? devices : (this.deviceManager.getSelectedDevices?.() || [primary]);
      const unlockedCount = list.filter((d) => !d.layerLocked).length;
      const sig = `${primary.id}:${list.length}:${unlockedCount}`;
      if (this._lastRenderedSig !== sig || this.currentDevice?.id !== primary.id) {
        this.renderDeviceForm(primary);
      }
    });

    eventBus.on('device:deselected', () => {
      this._lastRenderedSig = null;
      this.currentDevice = null;
      const selAnnos = stateManager.getSelectedTopologyAnnotationIds?.() || [];
      if (selAnnos.length > 0) {
        const primary = stateManager.getPrimarySelectedTopologyAnnotation?.();
        if (primary) {
          this.renderTopologyAnnotationForm(primary);
          return;
        }
      }
      if (!stateManager.getInspectedRoom3dId?.()) {
        this.renderEmpty();
      }
    });

    eventBus.on('topology:annotation-selection-changed', ({ selectedIds = [], primary = null } = {}) => {
      if (stateManager.getWorkspaceMode?.() === 'build') return;
      if (selectedIds.length > 0 && primary) {
        this.renderTopologyAnnotationForm(primary);
        return;
      }
      this.currentAnnotationId = null;
      if (!this.deviceManager?.selectedDeviceId && !stateManager.getInspectedRoom3dId?.()) {
        if (this.container?.querySelector?.('#prop-topo-anno-panel')) {
          this.renderEmpty();
        }
      }
    });

    eventBus.on('topology:diagram-changed', () => {
      const panel = this.container?.querySelector?.('#prop-topo-anno-panel');
      if (!panel || !this.currentAnnotationId) return;
      const anno = stateManager.getTopologyAnnotationById?.(this.currentAnnotationId);
      if (!anno) {
        this.currentAnnotationId = null;
        this.renderEmpty();
        return;
      }
      const b = getAnnotationBounds(anno);
      const curOx = Math.round(Number(anno.labelOffsetX) || 0);
      const curOy = Math.round(Number(anno.labelOffsetY) || 0);
      [
        ['prop-topo-x', Math.round(b.x)],
        ['prop-topo-y', Math.round(b.y)],
        ['prop-topo-w', Math.round(b.width)],
        ['prop-topo-h', Math.round(b.height)],
        ['prop-topo-fontsize', Number(anno.fontSize) || 13],
        ['prop-topo-lox', curOx],
        ['prop-topo-loy', curOy]
      ].forEach(([id, val]) => {
        const el = panel.querySelector(`#${id}`);
        if (el && document.activeElement !== el) el.value = val;
      });
      const activeV = TOPOLOGY_LABEL_V_POSITIONS.includes(anno.textVAlign)
        ? anno.textVAlign
        : (anno.kind === 'zone' || anno.kind === 'note' ? 'top' : 'middle');
      panel.querySelectorAll('[data-topo-valign]')?.forEach((btn) => {
        btn.classList.toggle('active', btn.getAttribute('data-topo-valign') === activeV);
      });
      panel.querySelector('#prop-topo-bold')?.classList.toggle('active', anno.fontWeight === '700');
      const oxLbl = panel.querySelector('#prop-topo-lox-val');
      const oyLbl = panel.querySelector('#prop-topo-loy-val');
      const resetOffBtn = panel.querySelector('#btn-topo-label-offset-reset');
      if (oxLbl) oxLbl.textContent = String(curOx);
      if (oyLbl) oyLbl.textContent = String(curOy);
      if (resetOffBtn) resetOffBtn.style.display = (curOx !== 0 || curOy !== 0) ? '' : 'none';
    });

    eventBus.on('device:deleted', ({ deviceId }) => {
      if (this.currentDevice?.id === deviceId && !this.deviceManager?.selectedDeviceId) {
        this._lastRenderedSig = null;
        this.currentDevice = null;
        if (!stateManager.getInspectedRoom3dId?.()) {
          this.renderEmpty();
        }
      }
    });

    // Update coordinates & 3D rotation display if modified externally (e.g. canvas drag or Arrow keys)
    eventBus.on('device:moved', ({ deviceId, position }) => {
      if (this.currentDevice?.id === deviceId && position) {
        this.currentDevice.position = position;
        const coordEl = document.getElementById('prop-coord-readout');
        if (coordEl) {
          coordEl.textContent = `Koordinat: X=${formatDecimals(position.x, 4)}, Y=${formatDecimals(position.y, 4)}`;
        }
        const posXEl = document.getElementById('prop-pos-x');
        const posYEl = document.getElementById('prop-pos-y');
        if (posXEl && document.activeElement !== posXEl) posXEl.value = formatDecimals(position.x, 4);
        if (posYEl && document.activeElement !== posYEl) posYEl.value = formatDecimals(position.y, 4);
      }
    });

    eventBus.on('device:updated', (dev) => {
      if (dev && this.currentDevice?.id === dev.id) {
        this.currentDevice = dev;
        const sp = dev.spatial3d || {};
        [
          ['prop-3d-rotation', 'prop-3d-rotation-slider', sp.rotationY ?? 0],
          ['prop-3d-rotation-x', 'prop-3d-rotation-x-slider', sp.rotationX ?? 0],
          ['prop-3d-rotation-z', 'prop-3d-rotation-z-slider', sp.rotationZ ?? 0]
        ].forEach(([numId, sldId, val]) => {
          const numEl = document.getElementById(numId);
          const sldEl = document.getElementById(sldId);
          if (numEl && document.activeElement !== numEl) numEl.value = val;
          if (sldEl && document.activeElement !== sldEl) sldEl.value = val;
        });

        const inv = dev.inventory || {};
        const specs = dev.specs || {};
        const net = dev.network || {};
        [
          ['prop-device-name', dev.name || ''],
          ['prop-brand', dev.brand || ''],
          ['prop-model', dev.model || ''],
          ['prop-purchase-year', inv.purchaseYear || ''],
          ['prop-funding-source', inv.fundingSource || ''],
          ['prop-location', dev.location || ''],
          ['prop-spec-summary', specs.summary || ''],
          ['prop-ip', net.ip || ''],
          ['prop-subnet', net.subnet || '255.255.255.0'],
          ['prop-vlan', net.vlan || 1],
          ['prop-gateway', net.gateway || ''],
          ['prop-ssid', net.ssid || ''],
          ['prop-mac', net.mac || ''],
          ['prop-hostname', net.hostname || ''],
          ['prop-firmware', dev.firmware || ''],
          ['prop-installed', dev.installedAt || ''],
          ['prop-notes', dev.notes || '']
        ].forEach(([fieldId, val]) => {
          const el = document.getElementById(fieldId);
          if (el && document.activeElement !== el) {
            el.value = val;
          }
        });
      }
    });
  }

  escapeHtml(str) {
    if (!str) return '';
    return str.replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}
