/* =========================================================================
 * TALA — Tracking and Administration of Learning Assets
 * core.js: shared state, utilities, API, UI helpers, branding, router
 * ========================================================================= */
(() => {
  'use strict';
  const CFG = window.TALA_CONFIG || {};
  const T = (window.TALA = { CFG, routes: {}, S: { token: store('tala_token'), user: null, school: null, settings: null, schools: [], charts: [], maps: [], imgCache: new Map() } });
  const S = T.S;

  /* ------------------------------ utilities ------------------------------ */
  function store(k, v) {
    try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return null; }
  }
  T.store = store;
  T.$ = (s, el = document) => el.querySelector(s);
  T.$$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const $ = T.$, $$ = T.$$;
  T.esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const esc = T.esc;
  T.fmt = (n) => Number(n || 0).toLocaleString('en-PH');
  T.pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
  T.isAdmin = () => !!S.user && (S.user.role === 'superadmin' || S.user.role === 'admin');
  T.isSuper = () => !!S.user && S.user.role === 'superadmin';
  T.ROLE_LABEL = { superadmin: 'Super Admin', admin: 'Admin', school: 'School' };
  T.TXN = {
    Borrow: { label: 'Borrowing', cls: 'info', hint: 'Lend to a teacher, learner or office; to be returned' },
    Issue: { label: 'Issuance', cls: 'info', hint: 'Issue to learners/teachers for the school year; returnable' },
    Transfer: { label: 'Transfer', cls: 'violet', hint: 'Move copies to another school' },
    Receive: { label: 'Receipt / Delivery', cls: 'ok', hint: 'Add newly delivered or acquired copies' },
    Dispose: { label: 'Disposal / Write-off', cls: 'bad', hint: 'Remove unserviceable, lost or condemned copies' },
    // recorded by inventory checks (QR scanning)
    Damage: { label: 'Reported damaged', cls: 'bad', hint: 'Serviceable copies found damaged' },
    MarkDisposal: { label: 'Marked for disposal', cls: 'warn', hint: 'Copies flagged for disposal' },
    Repair: { label: 'Repaired', cls: 'ok', hint: 'Unserviceable copies back in service' },
    Unflag: { label: 'Disposal flag removed', cls: '', hint: 'Copies taken off the disposal list' }
  };
  T.TXN_MAIN = ['Borrow', 'Issue', 'Transfer', 'Receive', 'Dispose'];
  T.txnLabel = (k) => (T.TXN[k] || { label: k }).label;
  T.txnCls = (k) => (T.TXN[k] || { cls: '' }).cls;
  T.debounce = (fn, ms = 350) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  T.today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  T.addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + n); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  T.dateStr = (v) => { if (!v) return '—'; const d = new Date(String(v).length === 10 ? v + 'T00:00:00' : v); return isNaN(d) ? String(v) : d.toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' }); };
  T.dateTime = (v) => { if (!v) return '—'; const d = new Date(v); return isNaN(d) ? String(v) : d.toLocaleString('en-PH', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }); };
  T.opts = (list, sel, blank) => (blank !== undefined ? `<option value="">${esc(blank)}</option>` : '') + (list || []).map((x) => `<option ${String(x) === String(sel ?? '') ? 'selected' : ''}>${esc(x)}</option>`).join('') + (sel && list && !list.includes(sel) ? `<option selected>${esc(sel)}</option>` : '');
  T.orderBy = (keys, ref) => keys.slice().sort((a, b) => { const ia = ref.indexOf(a), ib = ref.indexOf(b); return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib) || a.localeCompare(b); });
  T.districts = () => (S.settings.districts || []).slice();
  T.schoolName = (id) => (S.schools.find((s) => s.SchoolID === id) || {}).SchoolName || id;
  T.schoolOpts = (sel, blank = 'All schools', filterFn) => `<option value="">${esc(blank)}</option>` + S.schools.filter(filterFn || (() => true)).map((s) => `<option value="${esc(s.SchoolID)}" ${s.SchoolID === sel ? 'selected' : ''}>${esc(s.SchoolName)}</option>`).join('');
  T.small = () => window.innerWidth < 640;

  const ICONS = {
    dash: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
    book: '<path d="M2 4h7a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H2z"/><path d="M22 4h-7a3 3 0 0 0-3 3v13a2 2 0 0 1 2-2h8z"/>',
    box: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
    swap: '<path d="M7 4 3 8l4 4"/><path d="M3 8h13a4 4 0 0 1 4 4"/><path d="m17 20 4-4-4-4"/><path d="M21 16H8a4 4 0 0 1-4-4"/>',
    qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM18 18h3v3h-3zM14 20h2M20 14v2"/>',
    report: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/><path d="M8 17v-3M12 17v-6M16 17v-4"/>',
    map: '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
    school: '<path d="m3 10 9-6 9 6"/><path d="M5 9v11h14V9"/><path d="M10 20v-5h4v5"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M21.5 20a6.5 6.5 0 0 0-4-6"/>',
    cog: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
    log: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    key: '<circle cx="7.5" cy="15.5" r="4.5"/><path d="m10.7 12.3 9.3-9.3M17 6l3 3M15 8l2 2"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
    eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z"/><circle cx="12" cy="12" r="3"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
    upload: '<path d="M12 21V9M7 14l5-5 5 5M5 3h14"/>',
    print: '<path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
    refresh: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
    camera: '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
    scan: '<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M7 8v8M10 8v8M13 8v8M17 8v8"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
    alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
    locate: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/><circle cx="12" cy="12" r="8"/>',
    excel: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="m8 8 8 8M16 8l-8 8"/>',
    clip: '<path d="M9 4h6a1 1 0 0 1 1 1v1H8V5a1 1 0 0 1 1-1z"/><path d="M16 5h2a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2"/><path d="m9 13 2 2 4-4"/>'
  };
  T.icon = (n) => `<svg viewBox="0 0 24 24">${ICONS[n] || ''}</svg>`;
  const icon = T.icon;

  /* --------------------------------- API --------------------------------- */
  /* Requests are retried automatically when Google is busy (too many people at once,
   * save queue full, network blip). Every request carries a unique id (rid), and the
   * server remembers the result of each save, so a retried save is never applied twice. */
  const BUSY_RE = /too many|simultaneous|invoked too many|lock|busy|timed out|timeout|try again|service error|internal error|server error|unavailable|exceeded maximum|still being processed/i;
  const MAX_TRIES = 6;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const newRid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)).replace(/[^\w-]/g, '');
  let busyToastAt = 0;
  T.api = async function api(action, data = {}) {
    if (!CFG.API_URL || CFG.API_URL.indexOf('http') !== 0) throw new Error('API_URL is not set in config.js');
    const body = JSON.stringify({ action, token: S.token, data, rid: newRid() });
    let lastErr;
    for (let attempt = 0; attempt < MAX_TRIES; attempt++) {
      if (attempt) {
        if (attempt >= 2 && Date.now() - busyToastAt > 8000) { busyToastAt = Date.now(); T.toast('The server is busy. Retrying automatically…'); }
        await sleep(Math.min(12000, 700 * 2 ** (attempt - 1)) + Math.random() * 700);
      }
      let res, j;
      try {
        res = await fetch(CFG.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body });
      } catch (e) { lastErr = new Error('Cannot reach the server. Check your internet connection.'); continue; }
      try { j = await res.json(); } catch (e) {
        // Google returns an HTML page when it is overloaded; retry. A persistent HTML reply means a deployment problem.
        lastErr = new Error('Unexpected server response. Check the Apps Script deployment (access must be "Anyone").');
        continue;
      }
      if (j.ok) return j;
      if (j.code === 'SESSION' && action !== 'login') { signOut(true); throw new Error(j.error); }
      if (j.code === 'MUSTCHANGE') { throw new Error(j.error); }
      lastErr = new Error(j.error || 'Request failed');
      if (j.code === 'BUSY' || BUSY_RE.test(j.error || '')) continue;
      throw lastErr;
    }
    throw new Error((lastErr ? lastErr.message + ' ' : '') + '(Tried ' + MAX_TRIES + ' times. Please try again in a minute.)');
  };
  const api = T.api;

  /* --------------------------- toasts & modals --------------------------- */
  T.toast = function (msg, type = '') {
    const t = document.createElement('div');
    t.className = 'toast ' + type; t.textContent = msg;
    $('#toasts').appendChild(t);
    setTimeout(() => t.remove(), type === 'err' ? 6000 : 3500);
  };
  T.modal = function ({ title, body, foot = '', size = '', locked = false, onClose }) {
    const bg = document.createElement('div');
    bg.className = 'modal-bg';
    bg.innerHTML = `<div class="modal ${size}" role="dialog" aria-modal="true">
      <div class="modal-h"><h3>${esc(title)}</h3>${locked ? '' : `<button class="icon-btn" data-close aria-label="Close">${icon('x')}</button>`}</div>
      <div class="modal-b">${body}</div>${foot ? `<div class="modal-f">${foot}</div>` : ''}</div>`;
    $('#modalRoot').appendChild(bg);
    document.body.classList.add('modal-open');
    let closed = false;
    const close = () => { if (closed) return; closed = true; bg.remove(); if (!$('#modalRoot .modal-bg')) document.body.classList.remove('modal-open'); onClose && onClose(); };
    if (!locked) {
      bg.addEventListener('mousedown', (e) => { if (e.target === bg) close(); });
      $$('[data-close]', bg).forEach((b) => b.addEventListener('click', close));
    }
    return { el: bg, close };
  };
  T.confirmBox = function (msg, okLabel = 'Delete', danger = true) {
    return new Promise((resolve) => {
      let answered = false;
      const m = T.modal({ title: 'Please confirm', body: `<p style="margin:0">${msg}</p>`, foot: `<button class="btn" data-close>Cancel</button><button class="btn ${danger ? 'danger' : 'primary'}" id="cfOk">${esc(okLabel)}</button>`, onClose: () => { if (!answered) resolve(false); } });
      $('#cfOk', m.el).onclick = () => { answered = true; m.close(); resolve(true); };
    });
  };
  T.busy = async function (btn, fn) {
    const html = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<span class="mini-spin"></span> Please wait…';
    try { return await fn(); } finally { btn.disabled = false; btn.innerHTML = html; }
  };
  T.lightbox = function (src) {
    const d = document.createElement('div'); d.className = 'lightbox'; d.innerHTML = `<img src="${src}" alt="">`;
    d.onclick = () => d.remove(); document.body.appendChild(d);
  };
  /** One-time school passwords: shown once, offered as an Excel file to hand out. */
  T.showCredentialList = function (creds) {
    if (!creds || !creds.length) return;
    const m = T.modal({
      title: `${creds.length} one-time password${creds.length > 1 ? 's' : ''} created`,
      body: `<div class="warn-box"><b>Download this list now. It is shown only once.</b> Each school signs in with its School ID and its own one-time password, then must set a new password. Keep the file private, and delete it after distribution.</div>
        <div class="table-wrap" style="max-height:260px"><table><thead><tr><th>School</th><th>Username</th><th>One-time password</th></tr></thead><tbody>${creds.slice(0, 50).map((c) => `<tr><td>${esc(c.SchoolName || '')}</td><td class="mono">${esc(c.username)}</td><td class="mono">${esc(c.password)}</td></tr>`).join('')}</tbody></table></div>${creds.length > 50 ? `<div class="tiny muted">Showing 50 of ${creds.length}. The download has all of them.</div>` : ''}`,
      foot: `<button class="btn primary" id="credDl">${icon('download')} Download Excel</button><button class="btn" data-close>Done</button>`
    });
    $('#credDl', m.el).onclick = () => T.exportXLSX(`TALA_one-time_passwords_${T.today()}.xlsx`, [{ name: 'Accounts', rows: [['School ID', 'School', 'Username', 'One-time password', 'Sign-in page']].concat(creds.map((c) => [c.SchoolID, c.SchoolName, c.username, c.password, location.origin + location.pathname])) }]);
  };
  T.showCredential = function (title, username, password, note) {
    T.modal({
      title, body: `<div class="hint-box">${esc(note || 'Give these login details to the account owner. They will be asked to change the password on first sign-in.')}</div>
      <div class="fgrid"><label>Username<input readonly value="${esc(username)}"></label><label>Temporary password<input readonly value="${esc(password)}" class="mono"></label></div>`,
      foot: `<button class="btn" id="cpCred">Copy</button><button class="btn primary" data-close>Done</button>`
    }).el.querySelector('#cpCred').onclick = () => { navigator.clipboard && navigator.clipboard.writeText(`Username: ${username}\nPassword: ${password}`); T.toast('Copied'); };
  };

  /* ------------------------------- images -------------------------------- */
  T.thumbUrl = (id, w = 400) => `https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w${w}`;
  window.__talaImgErr = async (el) => {
    const id = el.dataset.id; if (!id || el.dataset.fb) return;
    el.dataset.fb = '1';
    try {
      if (!S.imgCache.has(id)) S.imgCache.set(id, (await api('getImage', { id })).dataUrl);
      el.src = S.imgCache.get(id);
    } catch (e) { el.replaceWith(Object.assign(document.createElement('div'), { className: el.className + ' ph', textContent: 'IMG' })); }
  };
  T.imgTag = (id, cls = 'thumb', w = 200) => `<img class="${cls}" loading="lazy" src="${T.thumbUrl(id, w)}" data-id="${esc(id)}" alt="">`;
  // one capturing listener instead of inline onerror="" attributes (keeps the CSP free of inline script)
  document.addEventListener('error', (e) => { const t = e.target; if (t && t.tagName === 'IMG' && t.dataset && t.dataset.id) window.__talaImgErr(t); }, true);
  T.compressImage = function (file, max = 1400, q = 0.78) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const s = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL('image/jpeg', q));
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read that image.')); };
      img.src = url;
    });
  };
  /** Photo picker used by item & registry forms. Returns {get:()=>({keep, added})}. */
  T.photoField = function (root, existing, max = 4) {
    const st = { keep: (existing || []).slice(), added: [] };
    root.innerHTML = `<div class="photos"></div>
      <div class="photo-actions" style="margin-top:10px">
        <label class="btn sm">${icon('camera')} Take photo<input type="file" accept="image/*" capture="environment" hidden data-cam></label>
        <label class="btn sm">${icon('image')} Upload image<input type="file" accept="image/*" multiple hidden data-up></label>
        <span data-extra></span>
      </div><div class="tiny muted" style="margin-top:6px">Up to ${max} photos. Images are compressed before upload.</div>`;
    const box = $('.photos', root);
    const draw = () => {
      box.innerHTML = st.keep.map((id, i) => `<div class="photo">${T.imgTag(id, '', 400)}<button type="button" data-k="${i}" aria-label="Remove">×</button></div>`).join('') +
        st.added.map((u, i) => `<div class="photo"><img src="${u}" alt=""><button type="button" data-a="${i}" aria-label="Remove">×</button></div>`).join('') +
        (st.keep.length + st.added.length === 0 ? '<div class="photo empty-photo">No photo</div>' : '');
      $$('button[data-k]', box).forEach((b) => (b.onclick = () => { st.keep.splice(+b.dataset.k, 1); draw(); }));
      $$('button[data-a]', box).forEach((b) => (b.onclick = () => { st.added.splice(+b.dataset.a, 1); draw(); }));
      $$('img', box).forEach((im) => (im.onclick = () => T.lightbox(im.src.replace(/sz=w\d+/, 'sz=w1600'))));
    };
    const add = async (files) => {
      for (const f of files) {
        if (st.keep.length + st.added.length >= max) { T.toast(`Maximum of ${max} photos`, 'err'); break; }
        try { st.added.push(await T.compressImage(f)); } catch (e) { T.toast(e.message, 'err'); }
      }
      draw();
    };
    $('[data-cam]', root).onchange = (e) => { add(e.target.files); e.target.value = ''; };
    $('[data-up]', root).onchange = (e) => { add(e.target.files); e.target.value = ''; };
    draw();
    return { get: () => ({ keepImageIds: st.keep, newImages: st.added.map((u) => ({ dataUrl: u })) }), extra: $('[data-extra]', root) };
  };

  /* ---------------------------- CSV / Excel ------------------------------ */
  T.toCSV = function (rows, cols) {
    const cell = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    return [cols.map((c) => cell(c[1])).join(',')].concat(rows.map((r) => cols.map((c) => cell(typeof c[0] === 'function' ? c[0](r) : r[c[0]])).join(','))).join('\r\n');
  };
  T.download = function (name, text, type = 'text/csv') {
    const b = text instanceof Blob ? text : new Blob(['﻿' + text], { type: type + ';charset=utf-8' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(b), download: name });
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  };
  /** sheets: [{name, rows:[[...],[...]]}] (first row = header) */
  T.exportXLSX = function (name, sheets) {
    if (!window.XLSX) return T.toast('Excel library failed to load', 'err');
    const wb = XLSX.utils.book_new();
    sheets.forEach((s) => {
      const ws = XLSX.utils.aoa_to_sheet(s.rows);
      const body = s.rows.slice(s.headerRows || 0);
      ws['!cols'] = (body[0] || []).map((_, i) => ({ wch: Math.min(48, Math.max(8, ...body.slice(0, 200).map((r) => String(r[i] ?? '').length + 2))) }));
      XLSX.utils.book_append_sheet(wb, ws, String(s.name).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31));
    });
    XLSX.writeFile(wb, name);
  };
  T.parseCSV = function (text) {
    const rows = []; let row = [], f = '', q = false;
    text = text.replace(/^﻿/, '');
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true;
      else if (c === ',' || c === '\t') { row.push(f); f = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
      else f += c;
    }
    if (f !== '' || row.length) { row.push(f); rows.push(row); }
    return rows.filter((r) => r.some((x) => String(x).trim() !== ''));
  };

  /* --------------------------- QR & scanning ----------------------------- */
  T.qrSvg = function (text, cell = 3) {
    if (!window.qrcode) return '<div class="tiny muted">QR library not loaded</div>';
    const q = qrcode(0, 'M'); q.addData(text); q.make();
    return q.createSvgTag({ cellSize: cell, margin: 2, scalable: true });
  };
  T.qrText = (id) => 'TALA:' + id;
  /* Camera scanning. The box has a fixed size before the camera starts and the video only fills it
   * (object-fit: cover), so the sheet never jumps when a phone's tall portrait camera stream arrives.
   * TALA draws its own viewfinder; the whole frame is decoded, so codes anywhere in view are read. */
  T.startCamera = function (elId, onDecode) {
    const box = document.getElementById(elId);
    box.classList.add('scanner', 'cam-starting');
    const scanner = new Html5Qrcode(elId, { verbose: false });
    const ov = document.createElement('div'); ov.className = 'scan-frame'; ov.innerHTML = '<i></i><span>Starting camera…</span>';
    box.appendChild(ov);
    let stopped = false, starting = true;
    const ctl = {
      scanner,
      started: scanner.start({ facingMode: 'environment' }, { fps: 10, disableFlip: false }, (t) => { if (!stopped) onDecode(t); }, () => { })
        .then(() => { starting = false; box.classList.remove('cam-starting'); if (!box.contains(ov)) box.appendChild(ov); if (stopped) return scanner.stop().catch(() => { }); })
        .catch((e) => { starting = false; box.classList.remove('cam-starting'); box.classList.add('cam-off'); throw e; }),
      async stop() { stopped = true; if (starting) return; try { if (scanner.isScanning) await scanner.stop(); } catch (e) { } }
    };
    return ctl;
  };
  T.openScanner = function (onResult, title = 'Scan barcode or QR code') {
    if (document.getElementById('qrReader')) return;            // already open (double tap)
    let cam = null, done = false;
    const stop = async () => { if (cam) await cam.stop(); };
    const m = T.modal({
      title,
      body: `<div id="qrReader" class="scanner"></div><div class="tiny muted" id="qrMsg">Point the camera at a TALA QR label, an ISBN barcode, or any QR code.</div>
        <label class="btn sm" style="justify-self:start">${icon('image')} Scan from a photo instead<input type="file" accept="image/*" hidden id="qrFile"></label>`,
      foot: '<button class="btn" data-close>Close</button>', onClose: stop
    });
    const finish = async (text) => { if (done) return; done = true; await stop(); m.close(); onResult(String(text).trim()); };
    if (!window.Html5Qrcode) { $('#qrMsg', m.el).textContent = 'Scanner library failed to load. Check your connection.'; return; }
    cam = T.startCamera('qrReader', finish);
    cam.started.catch(() => { $('#qrMsg', m.el).innerHTML = '<b>Camera not available.</b> Allow camera access, or use “Scan from a photo instead”.'; });
    $('#qrFile', m.el).onchange = async (e) => {
      const file = e.target.files[0]; if (!file) return;
      await stop();
      try { finish(await cam.scanner.scanFile(file, false)); }
      catch (err) { $('#qrMsg', m.el).innerHTML = '<b>No code found in that photo.</b> Try a sharper, closer shot.'; }
    };
  };

  /* ------------------------------ printing ------------------------------- */
  T.printHTML = function (html, mode = 'report') {
    const pa = $('#printArea');
    pa.innerHTML = html;
    document.body.classList.add('print-' + mode);
    const done = () => { document.body.classList.remove('print-' + mode); pa.innerHTML = ''; window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    setTimeout(() => window.print(), 300);
  };
  /* Official SDO letterhead (assets/img/report-header.png / report-footer.png, cut from the division template).
   * Printing rule: the HEADER appears on the FIRST page only; the FOOTER repeats on EVERY page.
   * Both rules (lines) are drawn by CSS so they span the full printable width, portrait or landscape. */
  T.reportHead = function (title, subtitle) {
    return `<div class="rp-title"><h2>${esc(title)}</h2>${subtitle ? `<div>${esc(subtitle)}</div>` : ''}<div class="rp-meta">Generated through TALA · ${esc(CFG.APP_SUBTITLE || '')} · ${T.dateTime(new Date())}</div></div>`;
  };
  T.paper = function (inner, landscape) {
    return `<div class="paper ${landscape ? 'landscape' : ''}">
      <table class="lh-frame" role="presentation">
        <tbody><tr><td class="lh-body">
          <div class="lh-head"><img src="assets/img/report-header.png" alt="Republic of the Philippines · Department of Education · Caraga Region · Schools Division of Agusan del Norte"></div>
          ${inner}
        </td></tr></tbody>
        <tfoot><tr><td><div class="lh-fspace"></div></td></tr></tfoot></table>
      <div class="lh-foot"><img src="assets/img/report-footer.png" alt="Address: J.P. Rosales Avenue, Butuan City · PAAC Hotline 09071957643 (TNT) | 09274598449 (Globe) · agusan.norte@deped.gov.ph · depedagnor.com"></div>
    </div>`;
  };
  T.LETTERHEAD_ROWS = [['Republic of the Philippines'], ['Department of Education'], ['CARAGA REGION'], ['SCHOOLS DIVISION OF AGUSAN DEL NORTE'], ['Address: J.P. Rosales Avenue, Butuan City · Email: agusan.norte@deped.gov.ph · Website: depedagnor.com']];

  /* ------------------------------ branding ------------------------------- */
  async function bgUrl(which, id) {
    const key = 'tala_bg_' + id;
    const cached = store(key);
    if (cached) return cached;
    const tryLoad = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(src); i.onerror = no; i.src = src; });
    try { return await tryLoad(`https://lh3.googleusercontent.com/d/${id}=w2000`); }
    catch (e) {
      try { return await tryLoad(T.thumbUrl(id, 2000)); }
      catch (e2) {
        const r = await api('getBrandImage', { which });
        if (r.dataUrl.length < 2.5e6) store(key, r.dataUrl);
        return r.dataUrl;
      }
    }
  }
  T.applyBranding = async function (b) {
    b = b || {};
    store('tala_branding', JSON.stringify(b));
    const set = async (el, which, id, overlay, base) => {
      if (!el) return;
      if (!id) { el.style.backgroundImage = ''; el.classList.remove('has-bg'); return; }
      try {
        const url = await bgUrl(which, id);
        const a = Math.max(0, Math.min(95, Number(overlay))) / 100;
        el.style.backgroundImage = `linear-gradient(rgba(${base},${a}),rgba(${base},${Math.min(1, a + 0.1)})),url("${url}")`;
        el.classList.add('has-bg');
      } catch (e) { el.style.backgroundImage = ''; }
    };
    set($('#loginArt'), 'login', b.loginBgId, b.loginOverlay ?? 55, '7,26,66');
    set($('#sidebar'), 'sidebar', b.sidebarBgId, b.sidebarOverlay ?? 80, '7,26,66');
  };

  /* ------------------------------- charts -------------------------------- */
  T.PALETTE = ['#0d3b8e', '#f2b705', '#d6262f', '#2a8c86', '#5b8def', '#8fb996', '#a07cc6', '#e07a5f', '#3d5a80', '#98c1d9', '#c9a227', '#5c946e', '#a26769', '#4f6d7a', '#d4a5a5', '#7f8c8d'];
  T.cv = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const DARK_SWAP = { '#0d3b8e': '#5b8def', '#0a2a66': '#7aa2f7', '#2a8c86': '#3fb8b0', '#3d5a80': '#7f9cc4', '#4f6d7a': '#86a7b5' };
  T.chart = (canvas, cfg) => {
    Chart.defaults.color = T.cv('--ink-2') || '#4a5468';
    if (document.documentElement.getAttribute('data-theme') === 'dark') (cfg.data.datasets || []).forEach((ds) => {
      const sw = (c) => DARK_SWAP[String(c).toLowerCase()] || c;
      ds.backgroundColor = Array.isArray(ds.backgroundColor) ? ds.backgroundColor.map(sw) : sw(ds.backgroundColor);
    });
    const c = new Chart(canvas, cfg); S.charts.push(c); return c;
  };
  const trunc = (s, n) => (String(s).length > n ? String(s).slice(0, n - 1) + '…' : s);
  T.barChart = function (el, entries, { horizontal = false, color = '#0d3b8e', label = 'Copies' } = {}) {
    return T.chart(el, {
      type: 'bar',
      data: { labels: entries.map((e) => e[0]), datasets: [{ label, data: entries.map((e) => e[1]), backgroundColor: color, borderRadius: 999, borderSkipped: false, maxBarThickness: 26 }] },
      options: {
        indexAxis: horizontal ? 'y' : 'x', maintainAspectRatio: false, responsive: true,
        plugins: { legend: { display: false }, tooltip: { callbacks: { title: (c) => c[0].label, label: (c) => ` ${T.fmt(c.raw)} ${label.toLowerCase()}` } } },
        scales: {
          x: { grid: { display: horizontal, color: T.cv('--line') }, ticks: { autoSkip: !horizontal, maxRotation: 60, callback: function (v) { const l = this.getLabelForValue(v); return horizontal ? T.fmt(v) : trunc(l, T.small() ? 8 : 14); } } },
          y: { grid: { display: !horizontal, color: T.cv('--line') }, ticks: { autoSkip: false, callback: function (v) { return horizontal ? trunc(this.getLabelForValue(v), T.small() ? 14 : 26) : T.fmt(v); } } }
        }
      }
    });
  };
  T.donut = function (el, entries, colors) {
    return T.chart(el, {
      type: 'doughnut',
      data: { labels: entries.map((e) => e[0]), datasets: [{ data: entries.map((e) => e[1]), backgroundColor: colors || T.PALETTE, borderWidth: 2, borderColor: T.cv('--sky-0') || '#fff', hoverOffset: 6 }] },
      options: { maintainAspectRatio: false, responsive: true, cutout: '62%', plugins: { legend: { position: T.small() ? 'bottom' : 'right', labels: { boxWidth: 12, padding: 10, generateLabels: (ch) => Chart.overrides.doughnut.plugins.legend.labels.generateLabels(ch).map((l) => ({ ...l, text: trunc(l.text, T.small() ? 22 : 30) })) } }, tooltip: { callbacks: { label: (c) => ` ${c.label}: ${T.fmt(c.raw)}` } } } }
    });
  };
  T.entriesOf = (obj, key = 'copies') => Object.entries(obj || {}).map(([k, v]) => [k, v[key]]);

  /* -------------------------------- maps --------------------------------- */
  T.baseLayers = function (map) {
    const osm = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap contributors' });
    const sat = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Imagery &copy; Esri' });
    osm.addTo(map);
    L.control.layers({ 'Street map': osm, Satellite: sat }, null, { position: 'topright' }).addTo(map);
  };

  /* --------------------------- theme & glass ----------------------------- */
  const mqDark = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
  T.applyTheme = function () {
    const t = store('tala_theme') || 'auto';
    const dark = t === 'dark' || (t === 'auto' && mqDark && mqDark.matches);
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = dark ? '#050c22' : '#e9f0fb';
  };
  T.setTheme = (t) => { store('tala_theme', t); T.applyTheme(); renderThemeCtl(); if (S.user) T.route(); };
  T.setGlass = (g) => { store('tala_glass', g); document.documentElement.setAttribute('data-glass', g); renderThemeCtl(); };
  function renderThemeCtl() {
    const el = $('#themeCtl'); if (!el) return;
    const t = store('tala_theme') || 'auto', g = document.documentElement.getAttribute('data-glass') || 'full';
    const seg = (items, cur, fn) => `<div class="mini-seg">${items.map(([v, l, tip]) => `<button type="button" class="${v === cur ? 'on' : ''}" data-v="${v}" title="${tip}">${l}</button>`).join('')}</div>`;
    el.innerHTML = `<span class="mini-lbl">Appearance</span>${seg([['auto', 'Auto', 'Follow device'], ['light', 'Light', 'Light theme'], ['dark', 'Dark', 'Dark theme']], t)}
      <span class="mini-lbl">Glass effect</span>${seg([['full', 'Full', 'Full liquid glass'], ['lite', 'Lite', 'Lighter, for older phones'], ['off', 'Solid', 'No transparency, fastest']], g)}`;
    const [a, b] = $$('.mini-seg', el);
    $$('button', a).forEach((x) => (x.onclick = () => T.setTheme(x.dataset.v)));
    $$('button', b).forEach((x) => (x.onclick = () => T.setGlass(x.dataset.v)));
  }
  if (mqDark && mqDark.addEventListener) mqDark.addEventListener('change', () => { if ((store('tala_theme') || 'auto') === 'auto') { T.applyTheme(); if (S.user) T.route(); } });
  /* specular highlight that follows the pointer on glass controls */
  let rafPending = false;
  document.addEventListener('pointermove', (e) => {
    if (rafPending || e.pointerType === 'touch') return;
    rafPending = true;
    requestAnimationFrame(() => {
      rafPending = false;
      const el = e.target.closest && e.target.closest('.btn,.nav-a,.kpi,.rp-item,.tab,.type-card,.pick');
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', (e.clientX - r.left) + 'px'); el.style.setProperty('--my', (e.clientY - r.top) + 'px');
    });
  }, { passive: true });

  /* ------------------------------- boot ---------------------------------- */
  function brand() {
    document.title = `${CFG.APP_NAME} · ${CFG.APP_FULL}`;
    $('#loginTitle').textContent = CFG.APP_NAME;
    $('#loginFull').textContent = CFG.APP_FULL;
    $('#loginTag').textContent = CFG.TAGLINE;
    $('#loginSub').textContent = CFG.APP_SUBTITLE;
    $('#loginDivision').textContent = CFG.DIVISION;
    $('#loginCredit').textContent = CFG.CREDIT;
    $('#sideTitle').textContent = CFG.APP_NAME;
    $('#sideSub').textContent = CFG.APP_SUBTITLE;
    $('#footCredit').innerHTML = `<b>${esc(CFG.APP_NAME)}</b> · ${esc(CFG.APP_FULL)} · <i>${esc(CFG.TAGLINE)}</i><br>${esc(CFG.DIVISION)} · ${esc(CFG.CREDIT)}`;
    if (window.Chart) {
      Chart.defaults.font.family = 'Figtree, system-ui, sans-serif';
      Chart.defaults.color = '#4a5468';
    }
  }
  T.boot = async function () {
    brand(); T.applyTheme(); renderThemeCtl();
    try { const b = JSON.parse(store('tala_branding') || 'null'); if (b) T.applyBranding(b); } catch (e) { }
    api('getBranding').then((r) => T.applyBranding(r.branding)).catch(() => { });
    $('.pw-toggle').onclick = (e) => { const i = $('#loginForm [name=password]'); i.type = i.type === 'password' ? 'text' : 'password'; e.target.textContent = i.type === 'password' ? 'Show' : 'Hide'; };
    $('#loginForm').onsubmit = onLogin;
    $('#btnLogout').onclick = () => signOut();
    $('#btnMenu').onclick = () => { $('#sidebar').classList.add('open'); $('#scrim').classList.add('open'); };
    $('#scrim').onclick = closeMenu;
    window.addEventListener('hashchange', route);
    window.addEventListener('resize', T.debounce(() => {
      S.maps.forEach((m) => m.invalidateSize());
      S.charts.forEach((c) => { if (c.config.type === 'doughnut') c.options.plugins.legend.position = T.small() ? 'bottom' : 'right'; c.update('none'); });
    }, 200));
    if (S.token) {
      try { const r = await api('me'); S.user = r.user; S.school = r.school; await enter(); }
      catch (e) { showLogin(); }
    } else showLogin();
    $('#boot').classList.add('hidden');
  };
  function closeMenu() { $('#sidebar').classList.remove('open'); $('#scrim').classList.remove('open'); }
  function showLogin() { $('#app').classList.add('hidden'); $('#login').classList.remove('hidden'); $('#boot').classList.add('hidden'); }
  async function onLogin(e) {
    e.preventDefault();
    const f = e.target, btn = $('button[type=submit]', f);
    $('#loginErr').textContent = '';
    await T.busy(btn, async () => {
      try {
        const r = await api('login', { username: f.username.value.trim(), password: f.password.value });
        S.token = r.token; store('tala_token', r.token); S.user = r.user; S.school = r.school;
        f.password.value = '';
        await enter();
      } catch (err) { $('#loginErr').textContent = err.message; }
    });
  }
  async function signOut(expired) {
    if (!expired && S.token) { try { await api('logout'); } catch (e) { } }
    S.token = null; S.user = null; store('tala_token', null);
    destroyViews(); $('#modalRoot').innerHTML = ''; document.body.classList.remove('modal-open');
    showLogin();
    if (expired) $('#loginErr').textContent = 'Your session expired. Please sign in again.';
  }
  T.signOut = signOut;
  T.reloadBase = async function () {
    const [st, sc] = await Promise.all([api('getSettings'), api('listSchools', { all: true })]);
    S.settings = st.settings; S.schools = sc.schools;
    T.applyBranding(S.settings.branding);
  };
  async function enter() {
    if (S.user.mustChange) {
      $('#login').classList.add('hidden'); $('#boot').classList.add('hidden');
      const ok = await T.changePassword(true);
      if (!ok) return;
    }
    $('#boot').classList.remove('hidden');
    await T.reloadBase();
    $('#login').classList.add('hidden'); $('#app').classList.remove('hidden'); $('#boot').classList.add('hidden');
    renderNav(); renderMe();
    if (!location.hash || location.hash === '#') location.hash = '#/dashboard'; else route();
  }
  function renderMe() {
    const u = S.user;
    $('#meBox').innerHTML = `<b>${esc(u.fullName || u.username)}</b><span>${esc(u.role === 'school' && S.school ? S.school.SchoolName : u.username)}</span><span class="role-chip">${T.ROLE_LABEL[u.role]}</span>`;
  }
  function renderNav() {
    const items = [['Overview'], ['dashboard', 'Dashboard', 'dash'], ['map', 'School Map', 'map'],
      ['Inventory'], ['registry', 'Resource Registry', 'book'], ['inventory', 'School Inventory', 'box'], ['transactions', 'Issuance & Transfers', 'swap'], ['qr', 'QR Inventory', 'qr'],
      ['Accountability'], ['reports', 'Inventory Reports', 'report'], ['audit', 'Audit Trail', 'log']];
    if (T.isAdmin()) items.push(['Administration'], ['schools', 'Schools', 'school'], ['accounts', 'Accounts', 'users'], ['settings', 'Settings', 'cog']);
    else items.push(['My School'], ['myschool', 'School Profile', 'school']);
    items.push(['Account'], ['#password', 'Change Password', 'key']);
    $('#nav').innerHTML = items.map((i) => (i.length === 1 ? `<div class="nav-sec">${i[0]}</div>`
      : `<a class="nav-a" href="${i[0][0] === '#' ? '#' : '#/' + i[0]}" data-r="${i[0]}">${icon(i[2])}<span>${i[1]}</span></a>`)).join('');
    $('[data-r="#password"]').onclick = (e) => { e.preventDefault(); closeMenu(); T.changePassword(false); };
    const tabs = [['dashboard', 'Home', 'dash'], ['inventory', 'Inventory', 'box'], ['#scan', 'Scan', 'qr'], ['transactions', 'Issuance', 'swap'], ['#more', 'More', 'menu']];
    ICONS.menu = '<path d="M4 6h16M4 12h16M4 18h10"/>';
    $('#tabbar').innerHTML = tabs.map(([r, l, ic]) => r === '#scan'
      ? `<button class="tab scan" id="tabScan" aria-label="Scan QR label">${icon(ic)}<span>${l}</span></button>`
      : r === '#more' ? `<button class="tab" id="tabMore">${icon(ic)}<span>${l}</span></button>`
      : `<a class="tab" href="#/${r}" data-r="${r}">${icon(ic)}<span>${l}</span></a>`).join('');
    $('#tabScan').onclick = () => T.openScanner((code) => T.openResource(code.replace(/^TALA:/i, '')), 'Scan a TALA QR label');
    $('#tabMore').onclick = () => { $('#sidebar').classList.add('open'); $('#scrim').classList.add('open'); };
  }

  /* ------------------------------- router -------------------------------- */
  T.register = (name, fn, opts = {}) => { T.routes[name] = { fn, admin: !!opts.admin, school: !!opts.school }; };
  function parseHash() {
    const [p, qs] = location.hash.replace(/^#\/?/, '').split('?');
    return { path: p || 'dashboard', params: Object.fromEntries(new URLSearchParams(qs || '')) };
  }
  function destroyViews() {
    S.charts.forEach((c) => c.destroy()); S.charts = [];
    S.maps.forEach((m) => m.remove()); S.maps = [];
  }
  async function route() {
    if (!S.user) return;
    closeMenu();
    let { path, params } = parseHash();
    const r = T.routes[path];
    if (!r || (r.admin && !T.isAdmin()) || (r.school && T.isAdmin())) path = 'dashboard';
    $$('.nav-a').forEach((a) => a.classList.toggle('active', a.dataset.r === path));
    $$('.tab[data-r]').forEach((a) => a.classList.toggle('on', a.dataset.r === path));
    destroyViews();
    $('#topActions').innerHTML = '';
    $('#view').innerHTML = '<div class="loading"><div class="spinner"></div></div>';
    window.scrollTo(0, 0);
    try { await T.routes[path].fn(params); }
    catch (e) { console.error(e); $('#view').innerHTML = `<div class="card empty"><b>Something went wrong</b>${esc(e.message)}<div style="margin-top:14px"><button class="btn" id="btnReload">Reload</button></div></div>`; const rb = $('#btnReload'); if (rb) rb.onclick = () => location.reload(); }
  }
  T.route = route;
  T.header = (title, sub, actions = '') => { $('#pageTitle').textContent = title; $('#pageSub').textContent = sub || ''; $('#topActions').innerHTML = actions; };
  T.setHash = function (path, params = {}) {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v !== undefined && v !== null && v !== false)).toString();
    const h = '#/' + path + (qs ? '?' + qs : '');
    if (location.hash !== h) location.hash = h; else route();
  };

  /* --------------------------- change password --------------------------- */
  T.changePassword = function (force) {
    let done; const result = new Promise((r) => (done = r));
    const m = T.modal({
      title: force ? 'Set a new password' : 'Change password', locked: force,
      body: `${force ? '<div class="warn-box">For security, please replace the temporary password before continuing.</div>' : ''}
        <form class="fgrid" id="pwForm"><label class="full">Current password<input name="oldPassword" type="password" required autocomplete="current-password"></label>
        <label>New password<input name="newPassword" type="password" required minlength="8" autocomplete="new-password"></label>
        <label>Confirm new password<input name="confirm" type="password" required minlength="8" autocomplete="new-password"></label>
        <div class="full tiny muted">At least 8 characters with letters and numbers, not containing your username. Don't reuse a password from another site.</div></form>`,
      foot: `${force ? '<button class="btn ghost" id="pwOut">Sign out</button>' : '<button class="btn" data-close>Cancel</button>'}<button class="btn primary" id="pwSave">Update password</button>`
    });
    if (force) $('#pwOut', m.el).onclick = () => { m.close(); done(false); signOut(); };
    $('#pwSave', m.el).onclick = (e) => {
      const f = $('#pwForm', m.el);
      if (!f.reportValidity()) return;
      if (f.newPassword.value !== f.confirm.value) return T.toast('New passwords do not match', 'err');
      T.busy(e.currentTarget, async () => {
        try { const r = await api('changePassword', { oldPassword: f.oldPassword.value, newPassword: f.newPassword.value }); S.user = r.user; m.close(); T.toast('Password updated. Other devices were signed out.', 'ok'); done(true); }
        catch (err) { T.toast(err.message, 'err'); }
      });
    };
    if (!force) m.el.addEventListener('click', (e) => { if (e.target.closest('[data-close]') || e.target === m.el) done(false); });
    return result;
  };
})();
