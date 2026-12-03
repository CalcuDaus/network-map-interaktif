/**
 * NetMap — Interactive Spotlight Feature Tour
 * Ditampilkan otomatis HANYA untuk pengguna terautentikasi yang baru pertama kali login
 * (BUKAN tamu / Mode Tamu / pengunjung lihat-lihat tanpa login).
 */

import { eventBus } from '../core/event-bus.js';
import { escapeHtml } from '../utils/helpers.js';

const TOUR_STORAGE_PREFIX = 'netmap_feature_tour_seen_v1:';

function getVisibleTargetRect(selectors = []) {
  if (typeof document === 'undefined') return null;
  for (const sel of selectors) {
    if (!sel) continue;
    const el = document.querySelector(sel);
    if (!el) continue;
    const style = typeof window !== 'undefined' ? window.getComputedStyle?.(el) : null;
    if (style && (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0)) {
      continue;
    }
    if (el.closest?.('#app-toolbar')) {
      el.scrollIntoView?.({ block: 'nearest', inline: 'center' });
    }
    const rect = el.getBoundingClientRect?.();
    if (rect && rect.width > 4 && rect.height > 4) {
      return { el, rect };
    }
  }
  return null;
}

export class FeatureTour {
  /**
   * @param {Object} options
   * @param {import('../storage/auth-manager.js').AuthManager} options.authManager
   * @param {() => import('./auth-modal.js').AuthModal} [options.getAuthModal]
   */
  constructor({ authManager, getAuthModal = null } = {}) {
    this.authManager = authManager;
    this.getAuthModal = getAuthModal;

    this.isOpen = false;
    this.stepIndex = 0;
    this.activeUserKey = '';
    this.pendingAutoLaunch = false;
    this.rootEl = null;
    this.spotlightEl = null;
    this.cardEl = null;
    this._boundResize = null;
    this._boundKeydown = null;

    if (typeof document !== 'undefined' && document.body) {
      this._createDOM();
      this._bindGlobalEvents();
    }
  }

  /**
   * Resolve a stable storage key for an authenticated non-guest user.
   * Returns empty string for guests / unauthenticated / view-only visitors.
   * @param {Object|null} [authSnapshot]
   * @returns {string}
   */
  getAuthenticatedUserKey(authSnapshot = null) {
    const snap = authSnapshot || this.authManager?.getAuthStateSnapshot?.() || null;
    if (!snap || !snap.authenticated || snap.publicPreviewMode) return '';
    const user = snap.user;
    if (!user) return '';
    const role = String(user.role || '').toLowerCase();
    const uname = String(user.username || '').trim().toLowerCase();
    const uid = String(user.id || '').trim().toLowerCase();
    if (!uname && !uid) return '';
    if (role === 'guest' || uname === 'guest' || uname === 'tamu') return '';
    return uid || uname;
  }

  hasSeenTour(userKey) {
    if (!userKey || typeof localStorage === 'undefined') return true;
    try {
      return localStorage.getItem(`${TOUR_STORAGE_PREFIX}${userKey}`) === '1';
    } catch {
      return false;
    }
  }

  markTourSeen(userKey) {
    if (!userKey || typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(`${TOUR_STORAGE_PREFIX}${userKey}`, '1');
    } catch { /* ignore storage restrictions */ }
  }

  /**
   * Strictly returns true ONLY when a newly logged-in authenticated user (never guest/view-only)
   * has not seen the Feature Tour yet.
   * @param {Object|null} [authSnapshot]
   * @returns {boolean}
   */
  shouldAutoLaunch(authSnapshot = null) {
    const userKey = this.getAuthenticatedUserKey(authSnapshot);
    if (!userKey) return false;
    return !this.hasSeenTour(userKey);
  }

  _buildSteps(user) {
    const displayName = String(user?.displayName || user?.username || 'Pengguna').trim();
    return [
      {
        id: 'welcome',
        selectors: [],
        title: `Selamat Datang, ${displayName}`,
        description: 'Dari ruang kerja ini Anda dapat merancang topologi jaringan, menjalankan simulasi Cisco/MikroTik, berlatih 5 Level Praktik Dasar, hingga menjelajah kampus 3D. Mari lihat sekilas semua fitur utamanya.'
      },
      {
        id: 'workspace',
        selectors: ['#workspace-mode-switcher'],
        title: 'Edit Bangunan & Simulasi Jaringan',
        description: 'Gunakan pemindah ini untuk beralih antara menata gedung/fasilitas 3D di Edit Bangunan atau merakit topologi, kabel, & praktik lab di Simulasi Jaringan.'
      },
      {
        id: 'views',
        selectors: ['.view-switcher'],
        title: 'Mode Topologi, Peta 2D & Dunia 3D',
        description: 'Beralih bebas antara kanvas Topologi ala Cisco Packet Tracer, Denah 2D, dan tampilan 3D interaktif yang selalu tersinkronisasi.'
      },
      {
        id: 'palette',
        selectors: ['.sidebar-left:not(.collapsed)', '#btn-toggle-left-sidebar'],
        title: 'Library Perangkat Jaringan',
        description: 'Seret atau klik Router, Switch, PC, Laptop, Server, Access Point Wi-Fi, Smartphone, hingga Tower BTS 4G/5G dari panel kiri ke kanvas.'
      },
      {
        id: 'topo-tools',
        selectors: ['.pt-topo-dock', '[data-mode="draw-cable"]'],
        title: 'Kabel Straight/Cross, Auto-Connect & PDU',
        description: 'Pilih media kabel UTP Straight-Through, Crossover, Fiber, atau Wi-Fi, sambungkan port secara manual/otomatis, lalu kirim Simple PDU untuk uji Ping instan.'
      },
      {
        id: 'simulator',
        selectors: ['#btn-open-packet-tracer'],
        title: 'Simulasi Ping OSI, WinBox & CLI',
        description: 'Klik perangkat atau tombol Simulasi untuk mengakses konfigurasi IP, Sub-Interface VLAN, Static Route, NAT, layanan Server (DHCP/DNS/HTTP), dan Terminal CLI.'
      },
      {
        id: 'properties',
        selectors: ['.sidebar-right:not(.collapsed)', '#btn-toggle-right-sidebar'],
        title: 'Panel Properti & Layers',
        description: 'Atur detail perangkat, ganti tipe kabel Straight/Cross, dan kelola lapisan visual topologi langsung dari panel kanan.'
      },
      {
        id: 'menu-syllabus',
        selectors: ['#btn-navbar-menu'],
        title: 'Silabus Praktik Dasar 5 Level & Jobsheet',
        description: 'Buka Menu untuk menjalankan Silabus Praktik Dasar (5 Level otomatis dari Kabel hingga Mini Internet), Jobsheet SMK 3D, Tabel IP/VLAN, dan Ekspor PDF/PNG/JSON.'
      },
      {
        id: 'save-settings',
        selectors: ['#btn-navbar-save-json', '#btn-navbar-settings'],
        title: 'Simpan Proyek & Pengaturan',
        description: 'Simpan hasil kerja Anda ke akun atau file .JSON kapan saja. Gunakan tombol Cari dan Pengaturan di sebelah kanan untuk mengganti tema dan preferensi layar.'
      }
    ];
  }

  _createDOM() {
    this.rootEl = document.createElement('div');
    this.rootEl.id = 'feature-tour-root';
    this.rootEl.className = 'ft-overlay hidden';
    this.rootEl.style.display = 'none';
    this.rootEl.setAttribute('role', 'dialog');
    this.rootEl.setAttribute('aria-modal', 'true');
    this.rootEl.setAttribute('aria-label', 'Feature Tour');
    this.rootEl.innerHTML = `
      <div class="ft-backdrop-full"></div>
      <div id="ft-spotlight-ring" class="ft-spotlight-ring hidden"></div>
      <div id="ft-card" class="ft-card"></div>
    `;
    document.body.appendChild(this.rootEl);
    this.spotlightEl = this.rootEl.querySelector('#ft-spotlight-ring');
    this.cardEl = this.rootEl.querySelector('#ft-card');
  }

  _bindGlobalEvents() {
    eventBus.on('auth:changed', (snapshot) => {
      this.handleAuthChanged(snapshot);
    });

    eventBus.on('auth:modal-closed', () => {
      if (this.pendingAutoLaunch) {
        this.pendingAutoLaunch = false;
        this.maybeStartForCurrentUser();
      }
    });

    this._boundResize = () => {
      if (this.isOpen) this._positionCurrentStep();
    };
    this._boundKeydown = (ev) => {
      if (!this.isOpen) return;
      if (ev.key === 'Escape') {
        ev.preventDefault();
        this.finish();
      } else if (ev.key === 'ArrowRight' || ev.key === 'Enter') {
        ev.preventDefault();
        this.next();
      } else if (ev.key === 'ArrowLeft') {
        ev.preventDefault();
        this.prev();
      }
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', this._boundResize);
      window.addEventListener('orientationchange', this._boundResize);
      window.addEventListener('keydown', this._boundKeydown);
    }
  }

  handleAuthChanged(snapshot = null) {
    const snap = snapshot || this.authManager?.getAuthStateSnapshot?.();
    if (!snap?.authenticated || snap?.publicPreviewMode) {
      this.pendingAutoLaunch = false;
      if (this.isOpen) this.close({ markSeen: false });
      return false;
    }

    if (!this.shouldAutoLaunch(snap)) return false;

    // Wait for AuthModal to close before presenting the tour
    if (this.getAuthModal?.()?.isOpen?.()) {
      this.pendingAutoLaunch = true;
      return true;
    }

    setTimeout(() => {
      if (!this.getAuthModal?.()?.isOpen?.()) {
        this.maybeStartForCurrentUser();
      } else {
        this.pendingAutoLaunch = true;
      }
    }, 280);
    return true;
  }

  maybeStartForCurrentUser() {
    const snap = this.authManager?.getAuthStateSnapshot?.();
    if (!this.shouldAutoLaunch(snap)) return false;
    return this.start({ force: false });
  }

  /**
   * Launch Feature Tour. Only allowed for authenticated non-guest users (unless explicitly forced for demo/tests).
   * @param {{ force?: boolean }} [options]
   */
  start({ force = false } = {}) {
    const snap = this.authManager?.getAuthStateSnapshot?.();
    const userKey = this.getAuthenticatedUserKey(snap);
    if (!userKey) return false;
    if (!force && this.hasSeenTour(userKey)) return false;

    this.activeUserKey = userKey;
    this.steps = this._buildSteps(snap?.user || {});
    this.stepIndex = 0;
    this.isOpen = true;

    if (this.rootEl) {
      this.rootEl.classList.remove('hidden');
      this.rootEl.style.display = 'block';
    }
    this._renderStep();
    eventBus.emit('feature-tour:started', { userKey, totalSteps: this.steps.length });
    return true;
  }

  next() {
    if (!this.isOpen) return;
    if (this.stepIndex < (this.steps?.length || 1) - 1) {
      this.stepIndex += 1;
      this._renderStep();
    } else {
      this.finish();
    }
  }

  prev() {
    if (!this.isOpen || this.stepIndex <= 0) return;
    this.stepIndex -= 1;
    this._renderStep();
  }

  finish() {
    this.close({ markSeen: true });
    eventBus.emit('feature-tour:completed', { userKey: this.activeUserKey });
  }

  close({ markSeen = true } = {}) {
    if (markSeen && this.activeUserKey) {
      this.markTourSeen(this.activeUserKey);
    }
    this.isOpen = false;
    this.pendingAutoLaunch = false;
    if (this.rootEl) {
      this.rootEl.classList.add('hidden');
      this.rootEl.style.display = 'none';
    }
  }

  _renderStep() {
    if (!this.cardEl || !Array.isArray(this.steps) || !this.steps[this.stepIndex]) return;
    const step = this.steps[this.stepIndex];
    const total = this.steps.length;
    const isFirst = this.stepIndex === 0;
    const isLast = this.stepIndex === total - 1;

    this.cardEl.innerHTML = `
      <div class="ft-card-top">
        <div class="ft-kicker-row">
          <span class="ft-kicker">FEATURE TOUR</span>
          <span class="ft-counter">${this.stepIndex + 1} dari ${total}</span>
        </div>
        <button type="button" id="ft-btn-close" class="ft-close-btn" title="Tutup Feature Tour" aria-label="Tutup">&times;</button>
      </div>
      <div class="ft-card-title">${escapeHtml(step.title)}</div>
      <div class="ft-card-desc">${escapeHtml(step.description)}</div>
      <div class="ft-card-footer">
        <button type="button" id="ft-btn-skip" class="ft-skip-btn">Lewati</button>
        <div class="ft-nav-btns">
          ${!isFirst ? `<button type="button" id="ft-btn-back" class="ft-back-btn">Kembali</button>` : ''}
          <button type="button" id="ft-btn-next" class="ft-next-btn">${isLast ? 'Mulai Praktik' : 'Lanjut'}</button>
        </div>
      </div>
    `;

    this.cardEl.querySelector('#ft-btn-close')?.addEventListener('click', () => this.finish());
    this.cardEl.querySelector('#ft-btn-skip')?.addEventListener('click', () => this.finish());
    this.cardEl.querySelector('#ft-btn-back')?.addEventListener('click', () => this.prev());
    this.cardEl.querySelector('#ft-btn-next')?.addEventListener('click', () => this.next());

    this._positionCurrentStep();
  }

  _positionCurrentStep() {
    if (!this.rootEl || !this.cardEl || !this.spotlightEl) return;
    const step = this.steps?.[this.stepIndex];
    const backdropFull = this.rootEl.querySelector('.ft-backdrop-full');
    const vw = window.innerWidth || 1024;
    const vh = window.innerHeight || 768;
    const hit = step?.selectors?.length ? getVisibleTargetRect(step.selectors) : null;

    if (!hit) {
      // Centered welcome / fallback card with full dimmed backdrop
      this.spotlightEl.classList.add('hidden');
      this.spotlightEl.style.display = 'none';
      if (backdropFull) backdropFull.style.display = 'block';
      this.cardEl.style.top = '50%';
      this.cardEl.style.left = '50%';
      this.cardEl.style.transform = 'translate(-50%, -50%)';
      return;
    }

    const pad = 6;
    const r = hit.rect;
    const spotTop = Math.max(4, r.top - pad);
    const spotLeft = Math.max(4, r.left - pad);
    const spotW = Math.min(vw - spotLeft - 4, r.width + pad * 2);
    const spotH = Math.min(vh - spotTop - 4, r.height + pad * 2);

    if (backdropFull) backdropFull.style.display = 'none';
    this.spotlightEl.classList.remove('hidden');
    this.spotlightEl.style.display = 'block';
    this.spotlightEl.style.top = `${Math.round(spotTop)}px`;
    this.spotlightEl.style.left = `${Math.round(spotLeft)}px`;
    this.spotlightEl.style.width = `${Math.round(spotW)}px`;
    this.spotlightEl.style.height = `${Math.round(spotH)}px`;

    // Measure card & place below, above, right, or centered cleanly inside viewport
    const cardW = Math.min(390, vw - 24);
    const cardH = this.cardEl.offsetHeight || 215;
    const gap = 14;
    const margin = 12;

    let top = spotTop + spotH + gap;
    let left = spotLeft + (spotW / 2) - (cardW / 2);

    if (top + cardH > vh - margin) {
      const aboveTop = spotTop - cardH - gap;
      if (aboveTop >= margin) {
        top = aboveTop;
      } else if (spotLeft + spotW + gap + cardW <= vw - margin) {
        top = Math.max(margin, Math.min(vh - cardH - margin, spotTop));
        left = spotLeft + spotW + gap;
      } else if (spotLeft - gap - cardW >= margin) {
        top = Math.max(margin, Math.min(vh - cardH - margin, spotTop));
        left = spotLeft - gap - cardW;
      } else {
        top = Math.max(margin, Math.round((vh - cardH) / 2));
      }
    }

    left = Math.max(margin, Math.min(vw - cardW - margin, Math.round(left)));
    top = Math.max(margin, Math.min(vh - cardH - margin, Math.round(top)));

    this.cardEl.style.transform = 'none';
    this.cardEl.style.top = `${top}px`;
    this.cardEl.style.left = `${left}px`;
  }
}
