/**
 * NetMap — Guided Jobsheet Modal, Floating Live Checklist HUD,
 * Teacher Custom Jobsheet Authoring Lite & Practice Sandbox Fork Dialog (Phase 9D)
 */

import { eventBus } from '../core/event-bus.js';
import { stateManager } from '../core/state-manager.js';
import { uiIcon, escapeHtml } from '../utils/helpers.js';
import { EVALUATOR_TEMPLATES } from '../learning/jobsheet-catalog.js';
import { PdfReportGenerator } from '../export/pdf-report-generator.js';

export class JobsheetPanel {
  /**
   * @param {Object} options
   * @param {import('../learning/jobsheet-engine.js').JobsheetEngine} options.jobsheetEngine
   * @param {import('../storage/project-storage.js').ProjectStorage} options.projectStorage
   * @param {() => import('../map/map-3d-engine.js').Map3DEngine} [options.getMap3DEngine]
   * @param {() => import('../core/workspace-controller.js').WorkspaceController} [options.getWorkspaceController]
   */
  constructor({
    jobsheetEngine,
    projectStorage,
    getMap3DEngine = null,
    getWorkspaceController = null
  }) {
    this.jobsheetEngine = jobsheetEngine;
    this.projectStorage = projectStorage;
    this.getMap3DEngine = getMap3DEngine;
    this.getWorkspaceController = getWorkspaceController;

    this.modalEl = null;
    this.trackerEl = null;
    this.forkModalEl = null;
    this.activeTab = 'basic'; // 'basic' | 'catalog' | 'author' | 'submit'
    this.isTrackerMinimized = false;
    this.expandedHintIds = new Set();

    if (typeof document !== 'undefined' && document.body) {
      this._createModalDOM();
      this._createTrackerDOM();
      this._createSandboxForkModalDOM();
      this._bindEvents();
    }
  }

  _createModalDOM() {
    this.modalEl = document.createElement('div');
    this.modalEl.id = 'jobsheet-modal';
    this.modalEl.className = 'modal-overlay js-modal-overlay';
    this.modalEl.style.display = 'none';
    this.modalEl.innerHTML = `
      <div class="modal-card js-modal-card">
        <div class="modal-header js-modal-header">
          <div class="js-modal-head-left">
            ${uiIcon('clipboard-list', 17)}
            <span class="js-modal-title">Praktikum Jaringan</span>
            <button type="button" id="btn-js-modal-info" class="js-info-icon-btn" title="Tentang Praktikum Jaringan" aria-label="Info Praktikum Jaringan">
              ${uiIcon('info', 14)}
            </button>
          </div>
          <button type="button" id="btn-js-modal-close" class="btn btn-icon btn-sm" title="Tutup">
            ${uiIcon('x', 16)}
          </button>
        </div>

        <div class="js-tab-bar" role="tablist">
          <button type="button" class="js-tab-btn active" role="tab" aria-selected="true" data-js-tab="basic">
            ${uiIcon('graduation-cap', 13)} <span>Praktik Dasar</span>
          </button>
          <button type="button" class="js-tab-btn" role="tab" aria-selected="false" data-js-tab="catalog">
            ${uiIcon('book-open', 13)} <span>Jobsheet 3D</span>
          </button>
          <button type="button" class="js-tab-btn" role="tab" aria-selected="false" data-js-tab="author">
            ${uiIcon('upload', 13)} <span>Tugas Guru</span>
          </button>
          <button type="button" class="js-tab-btn" role="tab" aria-selected="false" data-js-tab="submit">
            ${uiIcon('award', 13)} <span>Nilai &amp; PDF</span>
          </button>
        </div>

        <div id="js-tab-body" class="js-tab-body"></div>
        <div id="js-detail-sheet" class="js-detail-sheet" style="display:none;" role="dialog" aria-modal="true"></div>
      </div>
    `;
    document.body.appendChild(this.modalEl);
  }

  _createTrackerDOM() {
    this.trackerEl = document.createElement('div');
    this.trackerEl.id = 'hud-jobsheet-tracker';
    this.trackerEl.className = 'hud-jobsheet-tracker hidden';
    this.trackerEl.style.display = 'none';
    const host = document.getElementById('map-viewport') || document.body;
    host.appendChild(this.trackerEl);
  }

  _createSandboxForkModalDOM() {
    this.forkModalEl = document.createElement('div');
    this.forkModalEl.id = 'sandbox-fork-modal';
    this.forkModalEl.className = 'modal-overlay js-modal-overlay';
    this.forkModalEl.style.display = 'none';
    this.forkModalEl.innerHTML = `
      <div class="modal-card js-fork-card">
        <div class="modal-header js-modal-header">
          <div style="display:flex;align-items:center;gap:8px;">
            ${uiIcon('flask', 17)}
            <div>
              <div class="js-modal-title">Salin ke Sandbox Praktik Aman</div>
              <div class="js-modal-subtitle">Peta Master SMKN 1 Beringin tetap 100% terlindungi dari perubahan</div>
            </div>
          </div>
          <button type="button" id="btn-fork-close" class="btn btn-icon btn-sm" title="Tutup">
            ${uiIcon('x', 15)}
          </button>
        </div>
        <div class="js-fork-body">
          <button type="button" id="btn-fork-keep-devices" class="js-fork-option">
            <div class="js-fork-icon">${uiIcon('network', 20)}</div>
            <div class="js-fork-text">
              <div class="js-fork-opt-title">Salin Gedung + Perangkat Sekolah</div>
              <div class="js-fork-opt-desc">Cocok untuk latihan troubleshooting, uji Ping, konfigurasi VLAN/CLI, dan ekspansi jaringan yang sudah ada.</div>
            </div>
          </button>
          <button type="button" id="btn-fork-buildings-only" class="js-fork-option">
            <div class="js-fork-icon">${uiIcon('building', 20)}</div>
            <div class="js-fork-text">
              <div class="js-fork-opt-title">Salin Gedung Sekolah Saja (Kosongkan Perangkat)</div>
              <div class="js-fork-opt-desc">Seluruh gedung 3D SMKN 1 Beringin tetap utuh, perangkat &amp; kabel dikosongkan agar Anda bisa merakit dari nol!</div>
            </div>
          </button>
        </div>
      </div>
    `;
    document.body.appendChild(this.forkModalEl);
  }

  _bindEvents() {
    this.modalEl?.querySelector('#btn-js-modal-close')?.addEventListener('click', () => this.hide());
    this.modalEl?.querySelector('#btn-js-modal-info')?.addEventListener('click', () => {
      this._showDetailSheet({
        title: 'Praktikum Jaringan',
        description: 'Latihan praktik jaringan dengan penilaian otomatis (auto-graded) di Mode Sandbox aman tanpa mengubah data proyek utama.'
      });
    });
    this.modalEl?.addEventListener('click', (e) => {
      if (e.target === this.modalEl) this.hide();
    });
    this.modalEl?.querySelector('#js-detail-sheet')?.addEventListener('click', (e) => {
      if (e.target === e.currentTarget) this._hideDetailSheet();
    });
    this.modalEl?.querySelectorAll('[data-js-tab]')?.forEach((btn) => {
      btn.addEventListener('click', () => {
        this._hideDetailSheet();
        this.activeTab = btn.getAttribute('data-js-tab') || 'basic';
        this._syncTabUI();
        this._renderModalBody();
      });
    });

    this.forkModalEl?.querySelector('#btn-fork-close')?.addEventListener('click', () => this.hideSandboxForkDialog());
    this.forkModalEl?.addEventListener('click', (e) => {
      if (e.target === this.forkModalEl) this.hideSandboxForkDialog();
    });
    this.forkModalEl?.querySelector('#btn-fork-keep-devices')?.addEventListener('click', () => {
      this.projectStorage?.forkToPracticeSandbox?.({
        keepDevices: true,
        sandboxId: 'student_full',
        label: 'Sandbox Praktik'
      });
      this.hideSandboxForkDialog();
    });
    this.forkModalEl?.querySelector('#btn-fork-buildings-only')?.addEventListener('click', () => {
      this.projectStorage?.forkToPracticeSandbox?.({
        keepDevices: false,
        sandboxId: 'student_clean',
        label: 'Sandbox Gedung Kosong'
      });
      this.hideSandboxForkDialog();
    });

    eventBus.on('jobsheet:started', ({ evaluation }) => {
      this.expandedHintIds.clear();
      this.isTrackerMinimized = false;
      this.renderTracker(evaluation);
    });

    eventBus.on('jobsheet:evaluated', (evaluation) => {
      this.renderTracker(evaluation);
      if (this.modalEl?.style?.display === 'flex' && this.activeTab === 'submit') {
        this._renderModalBody();
      }
    });

    eventBus.on('jobsheet:stopped', () => {
      this.renderTracker(null);
    });

    eventBus.on('jobsheet:catalog-updated', () => {
      if (this.modalEl?.style?.display === 'flex') {
        this._renderModalBody();
      }
    });

    eventBus.on('sandbox:exited', () => {
      this.jobsheetEngine?.stopJobsheet?.();
      this.renderTracker(null);
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        const sheet = this.modalEl?.querySelector('#js-detail-sheet');
        if (sheet && sheet.style.display === 'flex') {
          this._hideDetailSheet();
          return;
        }
        if (this.modalEl?.style?.display === 'flex') this.hide();
        if (this.forkModalEl?.style?.display === 'flex') this.hideSandboxForkDialog();
      }
    });
  }

  show(tab = 'basic') {
    this._hideDetailSheet();
    this.activeTab = tab || 'basic';
    this._syncTabUI();
    this._renderModalBody();
    if (this.modalEl) this.modalEl.style.display = 'flex';
  }

  hide() {
    this._hideDetailSheet();
    if (this.modalEl) this.modalEl.style.display = 'none';
  }

  _showDetailSheet({ code = '', badge = '', title = '', description = '', warning = '', tasks = [], actionLabel = '', onAction = null } = {}) {
    const sheet = this.modalEl?.querySelector('#js-detail-sheet');
    if (!sheet) return;

    sheet.innerHTML = `
      <div class="js-detail-card">
        <div class="js-detail-head">
          <div class="js-detail-head-meta">
            ${code ? `<span class="js-code-pill">${escapeHtml(code)}</span>` : ''}
            ${badge ? `<span class="js-level-pill">${escapeHtml(badge)}</span>` : ''}
            <span class="js-detail-title">${escapeHtml(title)}</span>
          </div>
          <button type="button" class="btn btn-icon btn-sm js-detail-close" title="Tutup">
            ${uiIcon('x', 15)}
          </button>
        </div>
        <div class="js-detail-body">
          ${description ? `<p class="js-detail-desc">${escapeHtml(description)}</p>` : ''}
          ${warning ? `
            <div class="js-detail-warning">
              ${uiIcon('alert', 14)}
              <span><strong>Waspada:</strong> ${escapeHtml(warning)}</span>
            </div>
          ` : ''}
          ${Array.isArray(tasks) && tasks.length > 0 ? `
            <div class="js-detail-tasks">
              <div class="js-detail-tasks-label">Target Penilaian (${tasks.length})</div>
              <ul>
                ${tasks.map((t) => `<li>${uiIcon('check-circle', 12)} <span>${escapeHtml(t.label || '')}</span></li>`).join('')}
              </ul>
            </div>
          ` : ''}
        </div>
        <div class="js-detail-foot">
          <button type="button" class="btn btn-secondary btn-sm js-detail-close">Tutup</button>
          ${actionLabel && typeof onAction === 'function' ? `
            <button type="button" class="btn btn-primary btn-sm js-detail-action">
              ${uiIcon('play', 12)} <span>${escapeHtml(actionLabel)}</span>
            </button>
          ` : ''}
        </div>
      </div>
    `;

    sheet.style.display = 'flex';
    sheet.querySelectorAll('.js-detail-close').forEach((b) => {
      b.addEventListener('click', () => this._hideDetailSheet());
    });
    sheet.querySelector('.js-detail-action')?.addEventListener('click', () => {
      this._hideDetailSheet();
      onAction?.();
    });
  }

  _hideDetailSheet() {
    const sheet = this.modalEl?.querySelector('#js-detail-sheet');
    if (sheet) {
      sheet.style.display = 'none';
      sheet.innerHTML = '';
    }
  }

  openSandboxForkDialog() {
    if (this.forkModalEl) this.forkModalEl.style.display = 'flex';
  }

  hideSandboxForkDialog() {
    if (this.forkModalEl) this.forkModalEl.style.display = 'none';
  }

  _syncTabUI() {
    this.modalEl?.querySelectorAll('[data-js-tab]')?.forEach((btn) => {
      const isActive = btn.getAttribute('data-js-tab') === this.activeTab;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
    });
  }

  _renderModalBody() {
    const body = this.modalEl?.querySelector('#js-tab-body');
    if (!body) return;

    if (this.activeTab === 'basic') {
      this._renderBasicSyllabusTab(body);
    } else if (this.activeTab === 'catalog') {
      this._renderCatalogTab(body);
    } else if (this.activeTab === 'author') {
      this._renderAuthorTab(body);
    } else {
      this._renderSubmitTab(body);
    }
  }

  _startBasicLab(id) {
    if (!id) return;
    this.getWorkspaceController?.()?.switchWorkspace?.('network', { open3D: false, silent: true });
    if (stateManager.getViewMode() !== 'topology') {
      stateManager.setViewMode('topology');
    }
    this.jobsheetEngine?.startJobsheet?.(id);
    this.hide();
  }

  _startCatalogJobsheet(id) {
    if (!id) return;
    this.getWorkspaceController?.()?.switchWorkspace?.('network', { open3D: true, silent: true });
    if (stateManager.getViewMode() !== '3d') {
      stateManager.setViewMode('3d');
    }
    const started = this.jobsheetEngine?.startJobsheet?.(id);
    this.hide();
    if (started?.targetRoom?.id) {
      setTimeout(() => {
        this.getMap3DEngine?.()?.focusOnRoom3d?.(started.targetRoom.id);
      }, 100);
    }
  }

  _renderBasicSyllabusTab(body) {
    const levels = this.jobsheetEngine?.getBasicSyllabusLevels?.() || [];
    const labs = this.jobsheetEngine?.getBasicSyllabusLabs?.() || [];
    const progress = this.jobsheetEngine?.getBasicSyllabusProgress?.() || {};
    const activeId = this.jobsheetEngine?.activeJobsheet?.id || null;
    const freeMode = Boolean(this.jobsheetEngine?.basicFreeMode);
    const passedTotal = labs.filter((l) => Boolean(progress[l.id]?.passed)).length;
    const pct = labs.length > 0 ? Math.round((passedTotal / labs.length) * 100) : 0;

    body.innerHTML = `
      <div class="bs-roadmap-wrap">
        <div class="bs-summary-bar">
          <div class="bs-progress-inline">
            <span class="bs-progress-text">${passedTotal}/${labs.length} Lulus</span>
            <div class="bs-progress-track"><div class="bs-progress-fill" style="width:${pct}%;"></div></div>
            <button type="button" id="btn-bs-syllabus-info" class="js-info-icon-btn" title="Info silabus" aria-label="Info silabus">
              ${uiIcon('info', 14)}
            </button>
          </div>
          <label class="bs-freemode-toggle" title="Buka semua level tanpa urutan">
            <input type="checkbox" id="bs-toggle-freemode" ${freeMode ? 'checked' : ''}>
            <span>Mode Bebas</span>
          </label>
        </div>

        <div class="bs-levels-list">
          ${levels.map((lvl) => {
            const levelLabs = labs.filter((l) => l.levelNumber === lvl.levelNumber);
            const lvlPassed = levelLabs.filter((l) => Boolean(progress[l.id]?.passed)).length;
            return `
              <section class="bs-level-group">
                <div class="bs-level-head">
                  <div class="bs-level-title-wrap">
                    <span class="bs-level-title">${escapeHtml(lvl.title)}</span>
                    ${lvl.subtitle ? `
                      <button type="button" class="js-info-icon-btn" data-info-level="${Number(lvl.levelNumber)}" title="Detail level" aria-label="Detail ${escapeHtml(lvl.title)}">
                        ${uiIcon('info', 13)}
                      </button>
                    ` : ''}
                  </div>
                  <span class="bs-level-badge ${lvlPassed === levelLabs.length && levelLabs.length > 0 ? 'is-done' : ''}">${lvlPassed}/${levelLabs.length}</span>
                </div>
                <div class="bs-labs-grid">
                  ${levelLabs.map((lab) => {
                    const p = progress[lab.id] || { bestScore: 0, passed: false };
                    const unlocked = this.jobsheetEngine?.isBasicLabUnlocked?.(lab.id);
                    const isActive = lab.id === activeId;
                    const statusLabel = p.passed
                      ? `Lulus ${p.bestScore}%`
                      : (unlocked ? (isActive ? 'Aktif' : 'Siap') : 'Terkunci');
                    const statusCls = p.passed ? 'is-passed' : (unlocked ? 'is-ready' : 'is-locked');
                    const shortTitle = String(lab.title || '').replace(/^Lab\s+\d+\.\d+\s*:\s*/i, '').trim() || lab.title;
                    return `
                      <div class="js-card bs-lab-card ${isActive ? 'is-active' : ''} ${!unlocked ? 'is-locked' : ''}">
                        <div class="js-card-top">
                          <span class="js-code-pill">${escapeHtml(lab.code)}</span>
                          <span class="bs-status-pill ${statusCls}">${escapeHtml(statusLabel)}</span>
                          <button type="button" class="js-info-icon-btn js-card-info-btn" data-info-lab="${escapeHtml(lab.id)}" title="Detail &amp; tips lab" aria-label="Detail ${escapeHtml(shortTitle)}">
                            ${uiIcon('info', 14)}
                          </button>
                        </div>
                        <div class="js-card-title">${escapeHtml(shortTitle)}</div>
                        <div class="js-card-footer">
                          <span class="js-task-meta">
                            <span>${uiIcon('clock', 11)} ${Number(lab.estimatedMinutes || 12)}m</span>
                            <span>&middot;</span>
                            <span>${uiIcon('check-circle', 11)} ${lab.tasks.length} cek</span>
                          </span>
                          <button type="button" class="btn ${p.passed || isActive ? 'btn-secondary' : 'btn-primary'} btn-sm btn-bs-start"
                            data-start-bs="${escapeHtml(lab.id)}" ${!unlocked ? 'disabled' : ''}>
                            ${uiIcon(unlocked ? 'play' : 'lock', 12)}
                            <span>${!unlocked ? 'Terkunci' : (isActive ? 'Ulangi' : (p.passed ? 'Latih' : 'Mulai'))}</span>
                          </button>
                        </div>
                      </div>
                    `;
                  }).join('')}
                </div>
              </section>
            `;
          }).join('')}
        </div>
      </div>
    `;

    body.querySelector('#bs-toggle-freemode')?.addEventListener('change', (ev) => {
      this.jobsheetEngine?.setBasicFreeMode?.(Boolean(ev.target.checked));
    });

    body.querySelector('#btn-bs-syllabus-info')?.addEventListener('click', () => {
      this._showDetailSheet({
        title: 'Silabus Praktik Dasar (5 Level)',
        description: '5 Level berurutan (10 Lab) dari kabel Straight/Cross, VLAN, Routing, DHCP/DNS hingga Mini Internet NAT & Wi-Fi. Skor minimal 75% membuka lab berikutnya, atau aktifkan Mode Bebas.'
      });
    });

    body.querySelectorAll('[data-info-level]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const num = Number(btn.getAttribute('data-info-level'));
        const lvl = levels.find((item) => Number(item.levelNumber) === num);
        if (!lvl) return;
        this._showDetailSheet({
          title: lvl.title,
          description: lvl.subtitle
        });
      });
    });

    body.querySelectorAll('[data-info-lab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-info-lab');
        const lab = labs.find((item) => item.id === id);
        if (!lab) return;
        const unlocked = this.jobsheetEngine?.isBasicLabUnlocked?.(lab.id);
        this._showDetailSheet({
          code: lab.code,
          badge: `${Number(lab.estimatedMinutes || 12)} mnt`,
          title: String(lab.title || '').replace(/^Lab\s+\d+\.\d+\s*:\s*/i, '').trim() || lab.title,
          description: lab.description,
          warning: lab.commonMistakes || '',
          tasks: lab.tasks || [],
          actionLabel: unlocked ? 'Mulai Praktik' : '',
          onAction: unlocked ? () => this._startBasicLab(lab.id) : null
        });
      });
    });

    body.querySelectorAll('.btn-bs-start')?.forEach((btn) => {
      btn.addEventListener('click', () => {
        this._startBasicLab(btn.getAttribute('data-start-bs'));
      });
    });
  }

  _renderCatalogTab(body) {
    const list = this.jobsheetEngine?.getSmkJobsheets?.() || this.jobsheetEngine?.getAllJobsheets?.() || [];
    const activeId = this.jobsheetEngine?.activeJobsheet?.id || null;

    body.innerHTML = `
      <div class="js-catalog-grid">
        ${list.map((js) => {
          const isActive = js.id === activeId;
          return `
            <div class="js-card ${isActive ? 'is-active' : ''}">
              <div class="js-card-top">
                <span class="js-code-pill">${escapeHtml(js.code || 'LAB')}</span>
                <span class="js-level-pill">${escapeHtml(js.level || 'SMK TJKT')}</span>
                <div class="js-card-top-actions">
                  ${js.isCustom ? `<button type="button" class="js-del-custom-btn" data-del-js="${escapeHtml(js.id)}" title="Hapus jobsheet kustom">${uiIcon('trash-2', 13)}</button>` : ''}
                  <button type="button" class="js-info-icon-btn" data-info-js="${escapeHtml(js.id)}" title="Detail jobsheet" aria-label="Detail ${escapeHtml(js.title)}">
                    ${uiIcon('info', 14)}
                  </button>
                </div>
              </div>
              <div class="js-card-title">${escapeHtml(js.title)}</div>
              <div class="js-card-footer">
                <span class="js-task-meta">
                  <span>${uiIcon('clock', 11)} ${Number(js.estimatedMinutes || 20)}m</span>
                  <span>&middot;</span>
                  <span>${uiIcon('check-circle', 11)} ${js.tasks.length} cek</span>
                </span>
                <button type="button" class="btn ${isActive ? 'btn-secondary' : 'btn-primary'} btn-sm btn-js-start" data-start-js="${escapeHtml(js.id)}">
                  ${uiIcon('play', 12)}
                  <span>${isActive ? 'Ulangi' : 'Mulai'}</span>
                </button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;

    body.querySelectorAll('[data-info-js]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-info-js');
        const js = list.find((item) => item.id === id);
        if (!js) return;
        this._showDetailSheet({
          code: js.code || 'LAB',
          badge: `${js.level || 'SMK TJKT'} · ${Number(js.estimatedMinutes || 20)} mnt`,
          title: js.title,
          description: js.description,
          tasks: js.tasks || [],
          actionLabel: 'Mulai Praktikum',
          onAction: () => this._startCatalogJobsheet(js.id)
        });
      });
    });

    body.querySelectorAll('.btn-js-start').forEach((btn) => {
      btn.addEventListener('click', () => {
        this._startCatalogJobsheet(btn.getAttribute('data-start-js'));
      });
    });

    body.querySelectorAll('.js-del-custom-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.getAttribute('data-del-js');
        if (id) this.jobsheetEngine?.deleteCustomJobsheet?.(id);
      });
    });
  }

  _renderAuthorTab(body) {
    const rooms = stateManager.getRooms3d?.() || [];
    const roomOptions = rooms
      .map((r) => `<option value="${escapeHtml(r.name)}">${escapeHtml(r.name)}</option>`)
      .join('');

    body.innerHTML = `
      <div class="js-author-layout">
        <div class="js-box js-import-bar">
          <div class="js-box-title">
            ${uiIcon('upload', 14)}
            <span>Impor Tugas (.json)</span>
            <button type="button" id="btn-js-import-info" class="js-info-icon-btn" title="Info impor file" aria-label="Info impor file">
              ${uiIcon('info', 13)}
            </button>
          </div>
          <div class="js-import-actions">
            <span id="js-import-feedback" style="font-size:11.5px;color:var(--text-muted);"></span>
            <label class="btn btn-primary btn-sm" style="cursor:pointer;margin:0;">
              ${uiIcon('upload', 13)} <span>Pilih File</span>
              <input type="file" id="input-import-jobsheet-json" accept=".json" style="display:none;">
            </label>
          </div>
        </div>

        <div class="js-box">
          <div class="js-box-title">${uiIcon('pencil', 14)} <span>Buat Jobsheet Guru</span></div>
          <div class="js-form-grid">
            <label class="js-field">
              <span>Judul</span>
              <input type="text" id="js-auth-title" placeholder="Contoh: Praktik VLAN Lab PPLG">
            </label>
            <label class="js-field">
              <span>Kelas</span>
              <input type="text" id="js-auth-level" placeholder="Contoh: XI TJKT 1" value="Kelas XI TJKT">
            </label>
            <label class="js-field">
              <span>Gedung Target</span>
              <select id="js-auth-room">
                <option value="pplg">Lab PPLG (Default)</option>
                <option value="lab_kc">Lab KC</option>
                <option value="ruang_bk">Ruang BK / TU</option>
                <option value="perakitan">Lab Perakitan 1</option>
                ${roomOptions}
              </select>
            </label>
            <label class="js-field">
              <span>Mode Awal</span>
              <select id="js-auth-setup">
                <option value="clear-target-room">Kosongkan Gedung Target</option>
                <option value="keep-current">Pertahankan Topologi</option>
              </select>
            </label>
          </div>

          <div class="js-field" style="margin-top:4px;">
            <span>Syarat Penilaian Otomatis</span>
            <div class="js-eval-checklist">
              ${EVALUATOR_TEMPLATES.map((tpl, idx) => `
                <label class="js-eval-check-row">
                  <input type="checkbox" class="js-auth-eval-cb" value="${escapeHtml(tpl.type)}" ${idx < 3 ? 'checked' : ''}>
                  <span>${escapeHtml(tpl.label)}</span>
                </label>
              `).join('')}
            </div>
          </div>

          <div style="display:flex;gap:8px;margin-top:6px;align-items:center;flex-wrap:wrap;">
            <button type="button" id="btn-js-author-save" class="btn btn-primary btn-sm">
              ${uiIcon('download', 13)} <span>Simpan &amp; Unduh (.json)</span>
            </button>
            <span id="js-author-feedback" style="font-size:11.5px;color:var(--accent-green);"></span>
          </div>
        </div>
      </div>
    `;

    body.querySelector('#btn-js-import-info')?.addEventListener('click', () => {
      this._showDetailSheet({
        title: 'Impor File Jobsheet (.json)',
        description: 'Unggah file tugas .json dari guru untuk menambahkannya ke tab Jobsheet 3D dan langsung mempraktikkannya di Mode Sandbox.'
      });
    });

    // Handle Import JSON
    const fileInp = body.querySelector('#input-import-jobsheet-json');
    const impFb = body.querySelector('#js-import-feedback');
    fileInp?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        const res = this.jobsheetEngine?.importCustomJobsheet?.(String(ev.target?.result || ''));
        if (res?.valid && res.jobsheet) {
          if (impFb) {
            impFb.style.color = '#16a34a';
            impFb.textContent = `Berhasil mengimpor "${res.jobsheet.title}".`;
          }
        } else if (impFb) {
          impFb.style.color = '#dc2626';
          impFb.textContent = (res?.errors || ['Gagal mengimpor file.']).join(' ');
        }
      };
      reader.readAsText(file);
      fileInp.value = '';
    });

    // Handle Authoring Save & Download
    body.querySelector('#btn-js-author-save')?.addEventListener('click', () => {
      const title = String(body.querySelector('#js-auth-title')?.value || '').trim();
      const fb = body.querySelector('#js-author-feedback');
      if (!title) {
        if (fb) {
          fb.style.color = '#dc2626';
          fb.textContent = 'Isi judul terlebih dahulu.';
        }
        return;
      }
      const level = String(body.querySelector('#js-auth-level')?.value || 'SMK TJKT').trim();
      const targetRoom = String(body.querySelector('#js-auth-room')?.value || 'pplg').trim();
      const setupMode = String(body.querySelector('#js-auth-setup')?.value || 'clear-target-room');
      const checkedTypes = Array.from(body.querySelectorAll('.js-auth-eval-cb:checked')).map((el) => el.value);
      if (checkedTypes.length === 0) {
        if (fb) {
          fb.style.color = '#dc2626';
          fb.textContent = 'Pilih minimal 1 syarat penilaian.';
        }
        return;
      }

      const weightEach = Math.floor(100 / checkedTypes.length);
      const tasks = checkedTypes.map((type, idx) => {
        const tpl = EVALUATOR_TEMPLATES.find((t) => t.type === type);
        const params = { ...(tpl?.defaultParams || {}) };
        if (type === 'devices-in-room') params.roomMatch = targetRoom.toLowerCase();
        return {
          id: `ct-${idx + 1}`,
          label: tpl?.label || type,
          weight: idx === checkedTypes.length - 1 ? (100 - weightEach * (checkedTypes.length - 1)) : weightEach,
          hint: `Selesaikan syarat "${tpl?.label || type}" pada gedung ${targetRoom}.`,
          evaluator: { type, ...params }
        };
      });

      const payload = {
        id: `js-guru-${Date.now().toString(36)}`,
        code: 'GURU',
        title,
        level,
        estimatedMinutes: 25,
        targetRoomPreset: targetRoom.toLowerCase(),
        targetRoomKeywords: [targetRoom.toLowerCase()],
        setupMode,
        description: `Tugas praktikum jaringan dari Guru SMK untuk gedung ${targetRoom}.`,
        tasks
      };

      const res = this.jobsheetEngine?.importCustomJobsheet?.(payload);
      if (res?.valid && res.jobsheet) {
        this._downloadJson(res.jobsheet, `${res.jobsheet.id}.jobsheet.json`);
        if (fb) {
          fb.style.color = '#16a34a';
          fb.textContent = `"${res.jobsheet.title}" tersimpan & terunduh.`;
        }
      }
    });
  }

  _renderSubmitTab(body) {
    const evalState = this.jobsheetEngine?.evaluateAll?.();
    if (!evalState) {
      body.innerHTML = `
        <div class="js-empty-submit">
          ${uiIcon('clipboard-list', 28)}
          <div style="font-weight:700;font-size:13px;color:var(--text-primary);">Belum Ada Praktikum Aktif</div>
          <div style="font-size:12px;color:var(--text-muted);max-width:300px;">
            Mulai salah satu lab terlebih dahulu untuk melihat nilai dan mencetak bukti PDF.
          </div>
          <button type="button" id="btn-js-go-catalog" class="btn btn-primary btn-sm">Pilih Praktikum</button>
        </div>
      `;
      body.querySelector('#btn-js-go-catalog')?.addEventListener('click', () => {
        this.activeTab = 'basic';
        this._syncTabUI();
        this._renderModalBody();
      });
      return;
    }

    const savedName = (typeof localStorage !== 'undefined' ? localStorage.getItem('netmap_student_name') : '') || '';
    const savedClass = (typeof localStorage !== 'undefined' ? localStorage.getItem('netmap_student_class') : '') || '';
    const savedNum = (typeof localStorage !== 'undefined' ? localStorage.getItem('netmap_student_num') : '') || '';

    body.innerHTML = `
      <div class="js-submit-layout">
        <div class="js-score-banner ${evalState.isComplete ? 'is-complete' : ''}">
          <div>
            <div style="font-size:11px;font-weight:700;text-transform:uppercase;opacity:0.8;">${escapeHtml(evalState.jobsheet.code)} &middot; ${escapeHtml(evalState.jobsheet.level)}</div>
            <div style="font-size:14px;font-weight:700;margin-top:2px;">${escapeHtml(evalState.jobsheet.title)}</div>
            <div style="font-size:11.5px;margin-top:2px;">${evalState.passedCount}/${evalState.totalCount} target tuntas</div>
          </div>
          <div class="js-score-big">${evalState.score}<span>/100</span></div>
        </div>

        <div class="js-box">
          <div class="js-box-title">${uiIcon('user', 14)} <span>Identitas Siswa</span></div>
          <div class="js-form-grid">
            <label class="js-field">
              <span>Nama Lengkap</span>
              <input type="text" id="js-sub-name" value="${escapeHtml(savedName)}" placeholder="Nama siswa">
            </label>
            <label class="js-field">
              <span>Kelas</span>
              <input type="text" id="js-sub-class" value="${escapeHtml(savedClass)}" placeholder="XI TJKT 1">
            </label>
            <label class="js-field">
              <span>No. Absen</span>
              <input type="text" id="js-sub-num" value="${escapeHtml(savedNum)}" placeholder="12">
            </label>
          </div>
          <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap;">
            <button type="button" id="btn-js-export-pdf" class="btn btn-primary btn-sm" style="flex:1;">
              ${uiIcon('printer', 13)} <span>Cetak Bukti PDF</span>
            </button>
            <button type="button" id="btn-js-export-submit-json" class="btn btn-secondary btn-sm">
              ${uiIcon('download', 13)} <span>Unduh .json</span>
            </button>
          </div>
          <div id="js-sub-checksum-box" class="js-checksum-box" style="display:none;"></div>
        </div>
      </div>
    `;

    const collectStudentInfo = () => {
      const studentName = String(body.querySelector('#js-sub-name')?.value || '').trim() || 'Siswa TJKT';
      const studentClass = String(body.querySelector('#js-sub-class')?.value || '').trim() || '-';
      const studentNumber = String(body.querySelector('#js-sub-num')?.value || '').trim() || '-';
      try {
        localStorage.setItem('netmap_student_name', studentName);
        localStorage.setItem('netmap_student_class', studentClass);
        localStorage.setItem('netmap_student_num', studentNumber);
      } catch { /* ignore */ }
      return { studentName, studentClass, studentNumber };
    };

    body.querySelector('#btn-js-export-pdf')?.addEventListener('click', async () => {
      const info = collectStudentInfo();
      const report = this.jobsheetEngine?.generateSubmissionReport?.(info);
      if (!report) return;
      const box = body.querySelector('#js-sub-checksum-box');
      if (box) {
        box.style.display = 'block';
        box.innerHTML = `${uiIcon('shield-check', 13)} Kode Verifikasi Checksum: <code>${escapeHtml(report.checksum)}</code>`;
      }
      await PdfReportGenerator.generateJobsheetSubmissionPdf(report);
    });

    body.querySelector('#btn-js-export-submit-json')?.addEventListener('click', () => {
      const info = collectStudentInfo();
      const report = this.jobsheetEngine?.generateSubmissionReport?.(info);
      if (!report) return;
      const projectData = this.projectStorage?.serializeProject?.() || {};
      const bundle = {
        type: 'netmap-jobsheet-submission',
        submission: report,
        project: projectData
      };
      const slug = `${info.studentClass}-${info.studentName}`.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32);
      this._downloadJson(bundle, `${report.jobsheetCode.toLowerCase()}-${slug || 'siswa'}.netmap-submit.json`);
    });
  }

  /**
   * Render or hide the Floating Live Checklist HUD (#hud-jobsheet-tracker).
   * @param {Object|null} evalState
   */
  renderTracker(evalState) {
    if (!this.trackerEl) return;
    if (!evalState?.jobsheet) {
      this.trackerEl.classList.add('hidden');
      this.trackerEl.style.display = 'none';
      this.trackerEl.innerHTML = '';
      return;
    }

    this.trackerEl.classList.remove('hidden');
    this.trackerEl.style.display = 'flex';
    this.trackerEl.classList.toggle('is-minimized', Boolean(this.isTrackerMinimized));

    const js = evalState.jobsheet;
    if (this.isTrackerMinimized) {
      this.trackerEl.innerHTML = `
        <button type="button" id="btn-tracker-expand" class="js-tracker-pill-btn" title="Buka Checklist Jobsheet">
          ${uiIcon('clipboard-list', 13)}
          <span>${escapeHtml(js.code || 'LAB')}: ${evalState.passedCount}/${evalState.totalCount} • <strong>${evalState.score}%</strong></span>
          ${uiIcon('chevron-up', 12)}
        </button>
      `;
      this.trackerEl.querySelector('#btn-tracker-expand')?.addEventListener('click', () => {
        this.isTrackerMinimized = false;
        this.renderTracker(this.jobsheetEngine?.lastEvaluation || evalState);
      });
      return;
    }

    const isBasicLab = js.track === 'basic-syllabus' || js.setupMode === 'topology-canvas';
    const nextBasicLab = isBasicLab ? this.jobsheetEngine?.getNextBasicLab?.(js.id) : null;
    const canGoNext = Boolean(nextBasicLab && evalState.score >= 75);

    this.trackerEl.innerHTML = `
      <div class="js-tracker-head">
        <div class="js-tracker-title-wrap">
          <span class="js-code-pill">${escapeHtml(js.code || 'LAB')}</span>
          <span class="js-tracker-title">${escapeHtml(js.title)}</span>
        </div>
        <div class="js-tracker-head-right">
          <span class="js-tracker-score ${evalState.isComplete ? 'is-complete' : ''}">${evalState.score}/100</span>
          <button type="button" id="btn-tracker-min" class="js-tracker-icon-btn" title="Kecilkan menjadi pill">${uiIcon('chevron-down', 13)}</button>
        </div>
      </div>

      <div class="js-tracker-progress-bar">
        <div class="js-tracker-progress-fill" style="width:${evalState.score}%;"></div>
      </div>

      <div class="js-tracker-tasks">
        ${evalState.tasks.map((t) => {
          const showHint = this.expandedHintIds.has(t.id);
          return `
            <div class="js-tracker-task ${t.passed ? 'is-passed' : ''}">
              <div class="js-task-row">
                <span class="js-task-check">${t.passed ? uiIcon('check', 12) : ''}</span>
                <div class="js-task-main">
                  <div class="js-task-label">${escapeHtml(t.label)}</div>
                  <div class="js-task-detail">${escapeHtml(t.detail)}</div>
                </div>
                <button type="button" class="js-hint-toggle" data-hint-task="${escapeHtml(t.id)}" title="Tampilkan petunjuk langkah">
                  ${uiIcon('lightbulb', 12)}
                </button>
              </div>
              ${showHint ? `<div class="js-task-hint">${escapeHtml(t.hint)}</div>` : ''}
            </div>
          `;
        }).join('')}
      </div>

      <div class="js-tracker-actions">
        ${isBasicLab ? `
          <button type="button" id="btn-tracker-check" class="btn btn-secondary btn-sm" title="Periksa jawaban saat ini">
            ${uiIcon('check-circle', 12)} <span>Cek</span>
          </button>
        ` : `
          <button type="button" id="btn-tracker-jump" class="btn btn-secondary btn-sm" title="Arahkan kamera 3D ke gedung target jobsheet">
            ${uiIcon('target', 12)} <span>Gedung</span>
          </button>
        `}
        <button type="button" id="btn-tracker-restart" class="btn btn-secondary btn-sm" title="Reset arena dan ulangi lab">
          ${uiIcon('rotate-ccw', 12)} <span>Ulangi</span>
        </button>
        ${canGoNext ? `
          <button type="button" id="btn-tracker-next-lab" class="btn btn-primary btn-sm" style="flex:1;" title="Lanjut ke ${escapeHtml(nextBasicLab.title)}">
            ${uiIcon('arrow-right', 12)} <span>Lanjut ${escapeHtml(nextBasicLab.code)}</span>
          </button>
        ` : `
          <button type="button" id="btn-tracker-submit" class="btn btn-primary btn-sm" style="flex:1;">
            ${uiIcon('award', 12)} <span>${evalState.isComplete ? 'Cetak Nilai PDF' : 'Kumpulkan'}</span>
          </button>
        `}
      </div>
    `;

    this.trackerEl.querySelector('#btn-tracker-min')?.addEventListener('click', () => {
      this.isTrackerMinimized = true;
      this.renderTracker(this.jobsheetEngine?.lastEvaluation || evalState);
    });

    this.trackerEl.querySelectorAll('.js-hint-toggle').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tid = btn.getAttribute('data-hint-task');
        if (!tid) return;
        if (this.expandedHintIds.has(tid)) this.expandedHintIds.delete(tid);
        else this.expandedHintIds.add(tid);
        this.renderTracker(this.jobsheetEngine?.lastEvaluation || evalState);
      });
    });

    this.trackerEl.querySelector('#btn-tracker-check')?.addEventListener('click', () => {
      this.jobsheetEngine?.evaluateAll?.();
    });

    this.trackerEl.querySelector('#btn-tracker-next-lab')?.addEventListener('click', () => {
      if (nextBasicLab) {
        this.jobsheetEngine?.startJobsheet?.(nextBasicLab.id);
      }
    });

    this.trackerEl.querySelector('#btn-tracker-jump')?.addEventListener('click', () => {
      if (stateManager.getViewMode() !== '3d') stateManager.setViewMode('3d');
      const roomId = evalState.targetRoomId || this.jobsheetEngine?.targetRoomId;
      setTimeout(() => {
        if (roomId) this.getMap3DEngine?.()?.focusOnRoom3d?.(roomId);
        else this.getMap3DEngine?.()?.zoomExtents?.();
      }, 60);
    });

    this.trackerEl.querySelector('#btn-tracker-restart')?.addEventListener('click', () => {
      this.jobsheetEngine?.restartActiveJobsheet?.();
    });

    this.trackerEl.querySelector('#btn-tracker-submit')?.addEventListener('click', () => {
      this.show('submit');
    });
  }

  _downloadJson(data, filename) {
    try {
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      console.warn('[JobsheetPanel] JSON download failed:', err);
    }
  }
}
