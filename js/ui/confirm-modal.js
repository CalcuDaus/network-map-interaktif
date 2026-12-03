/**
 * SmartSchool NetMap — Custom Fullscreen-Safe Confirm & Alert Modal
 * Replaces native browser confirm() / alert() dialogs so mobile fullscreen mode
 * is never exited when confirming deletions or showing notifications.
 */

import { escapeHtml, uiIcon } from '../utils/helpers.js';

let dialogQueue = Promise.resolve();
let activeBackdropEl = null;

function parseMessageAndTip(rawMessage) {
  const text = String(rawMessage ?? '').trim();
  const tipIdx = text.search(/\n+\s*Tip\s*:/i);
  if (tipIdx >= 0) {
    return {
      message: text.slice(0, tipIdx).trim(),
      tip: text.slice(tipIdx).trim()
    };
  }
  return { message: text, tip: '' };
}

function inferConfirmDefaults(rawMessage) {
  const lower = String(rawMessage || '').toLowerCase();
  const isDelete = /\bhapus\b|menghapus|kosong|peringatan/.test(lower);
  const isRestore = /pulihkan|muat ulang/.test(lower);
  return {
    title: isDelete ? 'Konfirmasi Hapus' : (isRestore ? 'Konfirmasi Muat Ulang' : 'Konfirmasi'),
    confirmText: isDelete ? 'Hapus' : (isRestore ? 'Lanjutkan' : 'Ya'),
    cancelText: 'Batal',
    danger: isDelete
  };
}

function inferAlertDefaults(rawMessage) {
  const lower = String(rawMessage || '').toLowerCase();
  if (/gagal|tidak valid|terlalu besar|melebihi|tidak boleh|wajib/.test(lower)) {
    return { title: 'Peringatan', tone: 'error', icon: 'alert' };
  }
  if (/berhasil|disalin|tersimpan|dikosongkan|dipulihkan|dimuat ulang/.test(lower)) {
    return { title: 'Berhasil', tone: 'success', icon: 'check-circle' };
  }
  return { title: 'Informasi', tone: 'info', icon: 'info' };
}

function formatMessageHtml(text) {
  return escapeHtml(text).replace(/\n/g, '<br>');
}

function openDialog({
  mode = 'confirm',
  title = 'Konfirmasi',
  message = '',
  tip = '',
  confirmText = 'OK',
  cancelText = 'Batal',
  danger = false,
  tone = 'info',
  icon = 'help'
}) {
  if (typeof document === 'undefined' || !document.body) {
    return Promise.resolve(mode === 'confirm' ? true : undefined);
  }

  return new Promise((resolve) => {
    const backdrop = document.createElement('div');
    backdrop.id = 'app-confirm-dialog-backdrop';
    backdrop.className = 'app-dialog-backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-labelledby', 'app-dialog-title');

    const isErrorTone = tone === 'error' || tone === 'danger';
    const iconClass = danger || isErrorTone
      ? 'is-danger'
      : (tone === 'success' ? 'is-success' : 'is-info');
    const iconName = danger || isErrorTone
      ? 'alert'
      : (tone === 'success' ? 'check-circle' : (icon || 'info'));
    const confirmBtnClass = danger ? 'app-dialog-btn-danger' : 'btn-primary';

    backdrop.innerHTML = `
      <div class="app-dialog-card" role="document">
        <div class="app-dialog-head">
          <div class="app-dialog-icon ${iconClass}" aria-hidden="true">
            ${uiIcon(iconName, 17)}
          </div>
          <div id="app-dialog-title" class="app-dialog-title">${escapeHtml(title)}</div>
          <button type="button" class="btn btn-icon btn-sm app-dialog-close" title="Tutup" aria-label="Tutup">
            ${uiIcon('x', 15)}
          </button>
        </div>
        <div class="app-dialog-body">
          <p class="app-dialog-message">${formatMessageHtml(message)}</p>
          ${tip ? `<div class="app-dialog-tip">${formatMessageHtml(tip)}</div>` : ''}
        </div>
        <div class="app-dialog-foot">
          ${mode === 'confirm' ? `
            <button type="button" class="btn btn-secondary btn-sm app-dialog-cancel">${escapeHtml(cancelText)}</button>
          ` : ''}
          <button type="button" class="btn ${confirmBtnClass} btn-sm app-dialog-ok">${escapeHtml(confirmText)}</button>
        </div>
      </div>
    `;

    let settled = false;
    const prevFocus = document.activeElement;

    const cleanup = (result) => {
      if (settled) return;
      settled = true;
      window.removeEventListener('keydown', onKeyDown, true);
      if (activeBackdropEl === backdrop) {
        activeBackdropEl = null;
      }
      backdrop.remove();
      try {
        if (prevFocus && typeof prevFocus.focus === 'function' && document.contains?.(prevFocus)) {
          prevFocus.focus({ preventScroll: true });
        }
      } catch { /* ignore focus restore errors */ }
      resolve(result);
    };

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        cleanup(mode === 'confirm' ? false : undefined);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        e.stopImmediatePropagation();
        cleanup(mode === 'confirm' ? true : undefined);
      }
    };

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) {
        cleanup(mode === 'confirm' ? false : undefined);
      }
    });

    backdrop.querySelector('.app-dialog-close')?.addEventListener('click', () => {
      cleanup(mode === 'confirm' ? false : undefined);
    });
    backdrop.querySelector('.app-dialog-cancel')?.addEventListener('click', () => {
      cleanup(false);
    });
    backdrop.querySelector('.app-dialog-ok')?.addEventListener('click', () => {
      cleanup(mode === 'confirm' ? true : undefined);
    });

    window.addEventListener('keydown', onKeyDown, true);
    activeBackdropEl = backdrop;
    const fsRoot = (document.fullscreenElement && document.fullscreenElement !== document.documentElement)
      ? document.fullscreenElement
      : document.body;
    fsRoot.appendChild(backdrop);

    const focusTarget = mode === 'confirm'
      ? (backdrop.querySelector('.app-dialog-ok') || backdrop.querySelector('.app-dialog-cancel'))
      : backdrop.querySelector('.app-dialog-ok');
    focusTarget?.focus?.({ preventScroll: true });
  });
}

/**
 * Show a fullscreen-safe in-app confirmation modal.
 * @param {string|{ title?: string, message: string, tip?: string, confirmText?: string, cancelText?: string, danger?: boolean }} messageOrOpts
 * @returns {Promise<boolean>}
 */
export function showConfirmDialog(messageOrOpts) {
  const opts = typeof messageOrOpts === 'string'
    ? { ...inferConfirmDefaults(messageOrOpts), ...parseMessageAndTip(messageOrOpts) }
    : {
        ...inferConfirmDefaults(messageOrOpts?.message || ''),
        ...parseMessageAndTip(messageOrOpts?.message || ''),
        ...messageOrOpts
      };

  const task = dialogQueue.then(() => openDialog({
    mode: 'confirm',
    title: opts.title || 'Konfirmasi',
    message: opts.message || '',
    tip: opts.tip || '',
    confirmText: opts.confirmText || 'Ya',
    cancelText: opts.cancelText || 'Batal',
    danger: Boolean(opts.danger),
    icon: opts.danger ? 'alert' : 'help'
  }));
  dialogQueue = task.catch(() => {});
  return task;
}

/**
 * Show a fullscreen-safe in-app alert/notification modal.
 * @param {string|{ title?: string, message: string, tip?: string, okText?: string, tone?: 'info'|'success'|'error' }} messageOrOpts
 * @returns {Promise<void>}
 */
export function showAlertDialog(messageOrOpts) {
  const opts = typeof messageOrOpts === 'string'
    ? { ...inferAlertDefaults(messageOrOpts), ...parseMessageAndTip(messageOrOpts) }
    : {
        ...inferAlertDefaults(messageOrOpts?.message || ''),
        ...parseMessageAndTip(messageOrOpts?.message || ''),
        ...messageOrOpts
      };

  const resolvedTone = opts.tone || 'info';
  const defaultIcon = (resolvedTone === 'error' || resolvedTone === 'danger')
    ? 'alert'
    : (resolvedTone === 'success' ? 'check-circle' : 'info');

  const task = dialogQueue.then(() => openDialog({
    mode: 'alert',
    title: opts.title || 'Informasi',
    message: opts.message || '',
    tip: opts.tip || '',
    confirmText: opts.okText || 'OK',
    danger: false,
    tone: resolvedTone,
    icon: opts.icon || defaultIcon
  }));
  dialogQueue = task.catch(() => {});
  return task;
}

export function isAppDialogOpen() {
  return Boolean(activeBackdropEl);
}
