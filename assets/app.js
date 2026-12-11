/* =========================================================================
 * LR Inventory — Learning Resources Inventory System (frontend)
 * Talks to the Google Apps Script backend defined in config.js (API_URL)
 * ========================================================================= */
(() => {
  'use strict';
  const CFG = window.LRIS_CONFIG || {};
  const S = { token: store('lris_token'), user: null, school: null, settings: null, schools: [], charts: [], maps: [], imgCache: new Map() };
  const PAGE_SIZE = 25;
  const PALETTE = ['#0d2b45', '#2a8c86', '#f5a524', '#c8413a', '#6b8fb3', '#8fb996', '#a07cc6', '#e07a5f', '#3d5a80', '#98c1d9', '#c9a227', '#5c946e', '#a26769', '#4f6d7a', '#d4a5a5', '#7f8c8d'];

  /* ------------------------------ utilities ------------------------------ */
  function store(k, v) {
    try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return null; }
  }
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (n) => Number(n || 0).toLocaleString('en-PH');
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
  const isAdmin = () => S.user && (S.user.role === 'superadmin' || S.user.role === 'admin');
  const isSuper = () => S.user && S.user.role === 'superadmin';
  const ROLE_LABEL = { superadmin: 'Super Admin', admin: 'Admin', school: 'School' };
  const debounce = (fn, ms = 350) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  const dateStr = (v) => { if (!v) return '—'; const d = new Date(v); return isNaN(d) ? String(v) : d.toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' }); };
  const dateTime = (v) => { if (!v) return '—'; const d = new Date(v); return isNaN(d) ? String(v) : d.toLocaleString('en-PH', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }); };
  const opts = (list, sel, blank) => (blank !== undefined ? `<option value="">${esc(blank)}</option>` : '') + (list || []).map((x) => `<option ${String(x) === String(sel ?? '') ? 'selected' : ''}>${esc(x)}</option>`).join('');
  const orderBy = (keys, ref) => keys.slice().sort((a, b) => { const ia = ref.indexOf(a), ib = ref.indexOf(b); return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib) || a.localeCompare(b); });

  const ICONS = {
    dash: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
    box: '<path d="M4 19.5V5a2 2 0 0 1 2-2h11v16H6a2 2 0 0 0-2 2zm0 0A2 2 0 0 0 6 22h13"/><path d="M8 7h6"/>',
    map: '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
    school: '<path d="m3 10 9-6 9 6"/><path d="M5 9v11h14V9"/><path d="M10 20v-5h4v5"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M21.5 20a6.5 6.5 0 0 0-4-6"/>',
    cog: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1A1.7 1.7 0 0 0 7 19.4l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0-1.2-2.9H3a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 4.6 7l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 10 3V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0 1.2 2.9H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    log: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>',
    key: '<circle cx="7.5" cy="15.5" r="4.5"/><path d="m10.7 12.3 9.3-9.3M17 6l3 3M15 8l2 2"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
    upload: '<path d="M12 21V9M7 14l5-5 5 5M5 3h14"/>',
    print: '<path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
    refresh: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
    camera: '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
    scan: '<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M7 8v8M10 8v8M13 8v8M17 8v8"/>',
    pin: '<path d="M12 22s7-7.4 7-12a7 7 0 1 0-14 0c0 4.6 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    locate: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/><circle cx="12" cy="12" r="8"/>'
  };
  const icon = (n) => `<svg viewBox="0 0 24 24">${ICONS[n] || ''}</svg>`;

  /* --------------------------------- API --------------------------------- */
  async function api(action, data = {}) {
    if (!CFG.API_URL || CFG.API_URL.indexOf('http') !== 0) throw new Error('API_URL is not set in config.js');
    let res;
    try {
      res = await fetch(CFG.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action, token: S.token, data }) });
    } catch (e) { throw new Error('Cannot reach the server. Check your internet connection.'); }
    let j;
    try { j = await res.json(); } catch (e) { throw new Error('Unexpected server response. Check the Apps Script deployment (access must be "Anyone").'); }
    if (!j.ok) {
      if (j.code === 'SESSION' && action !== 'login') { signOut(true); }
      throw new Error(j.error || 'Request failed');
    }
    return j;
  }

  /* --------------------------- toasts & modals --------------------------- */
  function toast(msg, type = '') {
    const t = document.createElement('div');
    t.className = 'toast ' + type; t.textContent = msg;
    $('#toasts').appendChild(t);
    setTimeout(() => t.remove(), type === 'err' ? 6000 : 3500);
  }
  function modal({ title, body, foot = '', wide = false, locked = false, onClose }) {
    const bg = document.createElement('div');
    bg.className = 'modal-bg';
    bg.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">
      <div class="modal-h"><h3>${esc(title)}</h3>${locked ? '' : `<button class="icon-btn" data-close aria-label="Close">${icon('x')}</button>`}</div>
      <div class="modal-b">${body}</div>${foot ? `<div class="modal-f">${foot}</div>` : ''}</div>`;
    $('#modalRoot').appendChild(bg);
    let closed = false;
    const close = () => { if (closed) return; closed = true; bg.remove(); onClose && onClose(); };
    if (!locked) {
      bg.addEventListener('mousedown', (e) => { if (e.target === bg) close(); });
      $$('[data-close]', bg).forEach((b) => b.addEventListener('click', close));
    }
    return { el: bg, close };
  }
  function confirmBox(msg, okLabel = 'Delete', danger = true) {
    return new Promise((resolve) => {
      let answered = false;
      const m = modal({ title: 'Please confirm', body: `<p style="margin:0">${msg}</p>`, foot: `<button class="btn" data-close>Cancel</button><button class="btn ${danger ? 'danger' : 'primary'}" id="cfOk">${esc(okLabel)}</button>`, onClose: () => { if (!answered) resolve(false); } });
      $('#cfOk', m.el).onclick = () => { answered = true; m.close(); resolve(true); };
    });
  }
  async function busy(btn, fn) {
    const html = btn.innerHTML; btn.disabled = true; btn.innerHTML = 'Please wait…';
    try { return await fn(); } finally { btn.disabled = false; btn.innerHTML = html; }
  }
  function lightbox(src) {
    const d = document.createElement('div'); d.className = 'lightbox'; d.innerHTML = `<img src="${src}" alt="">`;
    d.onclick = () => d.remove(); document.body.appendChild(d);
  }
  function showCredential(title, username, password, note) {
    modal({
      title, body: `<div class="hint-box">${esc(note || 'Give these login details to the account owner. They will be asked to change the password on first sign-in.')}</div>
      <div class="fgrid"><label>Username<input readonly value="${esc(username)}"></label><label>Temporary password<input readonly value="${esc(password)}" class="mono"></label></div>`,
      foot: `<button class="btn" id="cpCred">Copy</button><button class="btn primary" data-close>Done</button>`
    }).el.querySelector('#cpCred').onclick = () => { navigator.clipboard && navigator.clipboard.writeText(`Username: ${username}\nPassword: ${password}`); toast('Copied'); };
  }

  /* ------------------------------- images -------------------------------- */
  const thumbUrl = (id, w = 400) => `https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w${w}`;
  window.__lrisImgErr = async (el) => {
    const id = el.dataset.id; if (!id || el.dataset.fb) return;
    el.dataset.fb = '1';
    try {
      if (!S.imgCache.has(id)) S.imgCache.set(id, (await api('getImage', { id })).dataUrl);
      el.src = S.imgCache.get(id);
    } catch (e) { el.replaceWith(Object.assign(document.createElement('div'), { className: 'thumb ph', textContent: 'IMG' })); }
  };
  const imgTag = (id, cls = 'thumb', w = 200) => `<img class="${cls}" loading="lazy" src="${thumbUrl(id, w)}" data-id="${esc(id)}" onerror="__lrisImgErr(this)" alt="">`;

  function compressImage(file, max = 1400, q = 0.78) {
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
  }

  /* -------------------------------- CSV ---------------------------------- */
  function toCSV(rows, cols) {
    const cell = (v) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    return [cols.map((c) => cell(c[1])).join(',')].concat(rows.map((r) => cols.map((c) => cell(typeof c[0] === 'function' ? c[0](r) : r[c[0]])).join(','))).join('\r\n');
  }
  function download(name, text, type = 'text/csv') {
    const b = new Blob(['﻿' + text], { type: type + ';charset=utf-8' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(b), download: name });
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function parseCSV(text) {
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
  }

  /* ------------------------------- boot ---------------------------------- */
  function brand() {
    document.title = `${CFG.APP_NAME || 'LR Inventory'} · ${CFG.DIVISION || ''}`;
    $('#loginTitle').textContent = CFG.APP_NAME || 'LR Inventory';
    $('#loginSub').textContent = CFG.APP_SUBTITLE || '';
    $('#loginDivision').textContent = CFG.DIVISION || '';
    $('#loginCredit').textContent = CFG.CREDIT || '';
    $('#sideTitle').textContent = CFG.APP_NAME || 'LR Inventory';
    $('#sideSub').textContent = CFG.OFFICE || CFG.DIVISION || '';
    $('#footCredit').textContent = `${CFG.DIVISION || ''} · ${CFG.CREDIT || ''}`;
    if (window.Chart) {
      Chart.defaults.font.family = 'Figtree, system-ui, sans-serif';
      Chart.defaults.color = '#4a5463';
      Chart.defaults.plugins.legend.labels.boxWidth = 12;
    }
  }
  async function boot() {
    brand();
    $('.pw-toggle').onclick = (e) => { const i = $('#loginForm [name=password]'); i.type = i.type === 'password' ? 'text' : 'password'; e.target.textContent = i.type === 'password' ? 'Show' : 'Hide'; };
    $('#loginForm').onsubmit = onLogin;
    $('#btnLogout').onclick = () => signOut();
    $('#btnMenu').onclick = () => { $('#sidebar').classList.add('open'); $('#scrim').classList.add('open'); };
    $('#scrim').onclick = closeMenu;
    window.addEventListener('hashchange', route);
    if (S.token) {
      try { const r = await api('me'); S.user = r.user; S.school = r.school; await enter(); }
      catch (e) { showLogin(); }
    } else showLogin();
    $('#boot').classList.add('hidden');
  }
  function closeMenu() { $('#sidebar').classList.remove('open'); $('#scrim').classList.remove('open'); }
  function showLogin() { $('#app').classList.add('hidden'); $('#login').classList.remove('hidden'); $('#boot').classList.add('hidden'); }
  async function onLogin(e) {
    e.preventDefault();
    const f = e.target, btn = $('button[type=submit]', f);
    $('#loginErr').textContent = '';
    await busy(btn, async () => {
      try {
        const r = await api('login', { username: f.username.value.trim(), password: f.password.value });
        S.token = r.token; store('lris_token', r.token); S.user = r.user; S.school = r.school;
        f.password.value = '';
        await enter();
      } catch (err) { $('#loginErr').textContent = err.message; }
    });
  }
  async function signOut(expired) {
    if (!expired && S.token) { try { await api('logout'); } catch (e) { } }
    S.token = null; S.user = null; store('lris_token', null);
    destroyViews(); $('#modalRoot').innerHTML = '';
    showLogin();
    if (expired) $('#loginErr').textContent = 'Your session expired. Please sign in again.';
  }
  async function enter() {
    $('#boot').classList.remove('hidden');
    const [st, sc] = await Promise.all([api('getSettings'), api('listSchools')]);
    S.settings = st.settings; S.schools = sc.schools;
    $('#login').classList.add('hidden'); $('#app').classList.remove('hidden'); $('#boot').classList.add('hidden');
    renderNav(); renderMe();
    if (!location.hash || location.hash === '#') location.hash = '#/dashboard'; else route();
    if (S.user.mustChange) changePassword(true);
  }
  function renderMe() {
    const u = S.user;
    $('#meBox').innerHTML = `<b>${esc(u.fullName || u.username)}</b><span class="muted">${esc(u.role === 'school' && S.school ? S.school.SchoolName : u.username)}</span><br><span class="role-chip">${ROLE_LABEL[u.role]}</span>`;
  }
  function renderNav() {
    const items = [['Overview'], ['dashboard', 'Dashboard', 'dash'], ['inventory', 'Inventory', 'box'], ['map', 'School Map', 'map']];
    if (isAdmin()) items.push(['Management'], ['schools', 'Schools', 'school'], ['accounts', 'Accounts', 'users'], ['settings', 'Lists & Settings', 'cog'], ['logs', 'Activity Log', 'log']);
    else items.push(['My School'], ['myschool', 'School Profile', 'school']);
    items.push(['Account'], ['#password', 'Change Password', 'key']);
    $('#nav').innerHTML = items.map((i) => i.length === 1 ? `<div class="nav-sec">${i[0]}</div>`
      : `<a class="nav-a" href="${i[0][0] === '#' ? '#' : '#/' + i[0]}" data-r="${i[0]}">${icon(i[2])}<span>${i[1]}</span></a>`).join('');
    $('[data-r="#password"]').onclick = (e) => { e.preventDefault(); closeMenu(); changePassword(false); };
  }

  /* ------------------------------- router -------------------------------- */
  const ROUTES = { dashboard: viewDashboard, inventory: viewInventory, map: viewMap, schools: viewSchools, accounts: viewAccounts, settings: viewSettings, logs: viewLogs, myschool: viewMySchool };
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
    const adminOnly = ['schools', 'accounts', 'settings', 'logs'];
    if (!ROUTES[path] || (adminOnly.includes(path) && !isAdmin())) path = 'dashboard';
    $$('.nav-a').forEach((a) => a.classList.toggle('active', a.dataset.r === path));
    destroyViews();
    $('#topActions').innerHTML = '';
    $('#view').innerHTML = '<div class="loading"><div class="spinner"></div></div>';
    try { await ROUTES[path](params); }
    catch (e) { $('#view').innerHTML = `<div class="card empty"><b>Something went wrong</b>${esc(e.message)}<div style="margin-top:14px"><button class="btn" onclick="location.reload()">Reload</button></div></div>`; }
  }
  function header(title, sub, actions = '') { $('#pageTitle').textContent = title; $('#pageSub').textContent = sub || ''; $('#topActions').innerHTML = actions; }
  function setHash(path, params) {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v !== undefined && v !== null)).toString();
    const h = '#/' + path + (qs ? '?' + qs : '');
    if (location.hash !== h) location.hash = h; else route();
  }
  const districts = () => (S.settings.districts || []).slice();
  const schoolName = (id) => (S.schools.find((s) => s.SchoolID === id) || {}).SchoolName || id;

  /* ------------------------------ charts --------------------------------- */
  function chart(canvas, cfg) { const c = new Chart(canvas, cfg); S.charts.push(c); return c; }
  function barChart(el, entries, { horizontal = false, color = '#0d2b45', label = 'Copies' } = {}) {
    return chart(el, {
      type: 'bar',
      data: { labels: entries.map((e) => e[0]), datasets: [{ label, data: entries.map((e) => e[1]), backgroundColor: color, borderRadius: 6, maxBarThickness: 34 }] },
      options: {
        indexAxis: horizontal ? 'y' : 'x', maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => ` ${fmt(c.raw)} ${label.toLowerCase()}` } } },
        scales: { x: { grid: { display: !horizontal ? false : true, color: '#efebe3' }, ticks: { autoSkip: false, maxRotation: 50 } }, y: { grid: { display: horizontal ? false : true, color: '#efebe3' }, ticks: { autoSkip: false } } }
      }
    });
  }
  function donut(el, entries, colors) {
    return chart(el, {
      type: 'doughnut',
      data: { labels: entries.map((e) => e[0]), datasets: [{ data: entries.map((e) => e[1]), backgroundColor: colors || PALETTE, borderWidth: 2, borderColor: '#fff' }] },
      options: { maintainAspectRatio: false, cutout: '62%', plugins: { legend: { position: 'right' }, tooltip: { callbacks: { label: (c) => ` ${c.label}: ${fmt(c.raw)}` } } } }
    });
  }
  const entriesOf = (obj, key = 'copies') => Object.entries(obj || {}).map(([k, v]) => [k, v[key]]);

  /* ============================== DASHBOARD ============================== */
  async function viewDashboard(params) {
    const district = isAdmin() ? params.district || '' : '';
    header('Dashboard', isAdmin() ? (district ? `District: ${district}` : `${CFG.DIVISION || 'Division'} overview`) : (S.school ? S.school.SchoolName : ''),
      (isAdmin() ? `<select id="dashDistrict" style="width:190px">${opts(districts(), district, 'All districts')}</select>` : '') +
      `<button class="btn" id="dashRefresh">${icon('refresh')}<span class="lbl">Refresh</span></button><button class="btn" onclick="window.print()">${icon('print')}<span class="lbl">Print</span></button>`);
    if ($('#dashDistrict')) $('#dashDistrict').onchange = (e) => setHash('dashboard', { district: e.target.value });
    $('#dashRefresh').onclick = route;

    const d = await api('getDashboard', { district });
    const t = d.totals;
    const svcPct = pct(t.serviceable, t.copies);
    const target = CFG.TARGET_RATIO || 1;
    const kpis = [];
    if (isAdmin()) kpis.push(`<div class="kpi" style="--c:var(--teal)"><div class="lbl">Schools reporting</div><div class="val">${fmt(t.reporting)}<span class="muted" style="font-size:16px"> / ${fmt(t.schools)}</span></div><div class="bar-track"><div class="bar-fill" style="width:${pct(t.reporting, t.schools)}%"></div></div><div class="hint">${pct(t.reporting, t.schools)}% have encoded inventory</div></div>`);
    kpis.push(`<div class="kpi"><div class="lbl">Resource titles</div><div class="val">${fmt(t.titles)}</div><div class="hint">distinct inventory entries</div></div>`);
    kpis.push(`<div class="kpi" style="--c:var(--amber)"><div class="lbl">Total copies</div><div class="val">${fmt(t.copies)}</div><div class="hint">${fmt(t.unserviceable)} unserviceable</div></div>`);
    kpis.push(`<div class="kpi" style="--c:${svcPct >= 80 ? 'var(--green)' : 'var(--red)'}"><div class="lbl">Serviceable</div><div class="val">${svcPct}%</div><div class="bar-track"><div class="bar-fill" style="--c:${svcPct >= 80 ? 'var(--green)' : 'var(--red)'};width:${svcPct}%"></div></div><div class="hint">${fmt(t.serviceable)} usable copies</div></div>`);
    kpis.push(`<div class="kpi" style="--c:#6b8fb3"><div class="lbl">Resources per learner</div><div class="val">${t.ratio == null ? '—' : t.ratio.toFixed(2)}</div><div class="hint">${fmt(t.enrollment)} learners enrolled · target ${target}</div></div>`);
    if (isAdmin()) kpis.push(`<div class="kpi" style="--c:#a07cc6"><div class="lbl">Schools mapped</div><div class="val">${fmt(t.withCoords)}<span class="muted" style="font-size:16px"> / ${fmt(t.schools)}</span></div><div class="bar-track"><div class="bar-fill" style="--c:#a07cc6;width:${pct(t.withCoords, t.schools)}%"></div></div><div class="hint">with coordinates</div></div>`);

    const empty = t.titles === 0;
    $('#view').innerHTML = `
      <div class="print-head"><h2>${esc(CFG.DIVISION || '')}</h2><div>${esc(CFG.APP_SUBTITLE || '')} — Dashboard ${district ? '· ' + esc(district) : ''}</div><div class="tiny">Generated ${dateTime(d.generatedAt)}</div></div>
      <div class="kpis">${kpis.join('')}</div>
      ${!isAdmin() && S.school && (S.school.Latitude === '' || !S.school.Enrollment) ? `<div class="warn-box no-print">Your school profile is missing ${S.school.Latitude === '' ? 'map coordinates' : ''}${S.school.Latitude === '' && !S.school.Enrollment ? ' and ' : ''}${!S.school.Enrollment ? 'enrollment' : ''}. <a href="#/myschool">Complete it now</a> so your school appears correctly on the division map and ratios.</div>` : ''}
      ${empty ? `<div class="card empty"><b>No inventory encoded yet</b>${isAdmin() ? 'Once schools start encoding their learning resources, charts will appear here.' : 'Start by adding your first learning resource.'}<div style="margin-top:14px"><a class="btn primary" href="#/inventory?add=1">${icon('plus')} Add a resource</a></div></div>` : `
      <div class="grid g-7-5">
        <div class="card"><div class="card-head"><div><h3>Copies by resource type</h3><div class="sub">Total copies on hand per type</div></div></div><div class="chart-box tall"><canvas id="cType"></canvas></div></div>
        <div class="card"><div class="card-head"><div><h3>Condition</h3><div class="sub">Serviceable vs. unserviceable copies</div></div></div><div class="chart-box"><canvas id="cCond"></canvas></div>
          <div class="list" style="margin-top:10px"><div class="list-item"><span>Serviceable</span><b>${fmt(t.serviceable)}</b></div><div class="list-item"><span>Unserviceable / for replacement</span><b style="color:var(--red)">${fmt(t.unserviceable)}</b></div></div></div>
      </div>
      <div class="grid g2">
        <div class="card"><div class="card-head"><div><h3>Copies by learning area</h3></div></div><div class="chart-box tall"><canvas id="cArea"></canvas></div></div>
        <div class="card"><div class="card-head"><div><h3>Copies by grade level</h3></div></div><div class="chart-box tall"><canvas id="cGrade"></canvas></div></div>
      </div>
      <div class="grid g2">
        <div class="card"><div class="card-head"><div><h3>Source of resources</h3></div></div><div class="chart-box"><canvas id="cSource"></canvas></div></div>
        <div class="card"><div class="card-head"><div><h3>Curriculum</h3></div></div><div class="chart-box"><canvas id="cCurr"></canvas></div></div>
      </div>
      <div class="card"><div class="card-head"><div><h3>Coverage map: grade level × learning area</h3><div class="sub">Copies on hand. Empty cells show where no resources are recorded.</div></div></div><div style="overflow:auto" id="heat"></div></div>`}
      ${isAdmin() ? `
      <div class="card"><div class="card-head"><div><h3>By district</h3><div class="sub">Reporting status and resources per learner</div></div><button class="btn sm no-print" id="expDist">${icon('download')} CSV</button></div>
        <div class="table-wrap"><table><thead><tr><th>District</th><th class="num">Schools</th><th>Reporting</th><th class="num">Copies</th><th class="num">Learners</th><th class="num">Per learner</th></tr></thead><tbody>
        ${d.byDistrict.map((x) => { const r = x.enrollment ? x.serviceable / x.enrollment : null; return `<tr><td class="t-title"><a href="#/dashboard?district=${encodeURIComponent(x.district === 'Unassigned' ? '' : x.district)}">${esc(x.district)}</a></td><td class="num">${x.schools}</td><td style="min-width:150px"><div class="tiny">${x.reporting} of ${x.schools} (${pct(x.reporting, x.schools)}%)</div><div class="bar-track"><div class="bar-fill" style="width:${pct(x.reporting, x.schools)}%"></div></div></td><td class="num">${fmt(x.copies)}</td><td class="num">${fmt(x.enrollment)}</td><td class="num">${r == null ? '—' : `<span class="pill ${r >= target ? 'ok' : 'warn'}">${r.toFixed(2)}</span>`}</td></tr>`; }).join('') || '<tr><td colspan="6" class="empty">No schools yet</td></tr>'}
        </tbody></table></div></div>
      <div class="grid g3">
        <div class="card"><h3>Not yet reporting <span class="pill bad">${d.schools.filter((s) => !s.titles).length}</span></h3><div class="sub">Schools with no inventory encoded</div>
          <div class="list" style="margin-top:8px;max-height:320px;overflow:auto">${d.schools.filter((s) => !s.titles).map((s) => `<div class="list-item"><span>${esc(s.name)}<div class="t-sub">${esc(s.district)}</div></span><span class="mono muted">${esc(s.id)}</span></div>`).join('') || '<div class="muted" style="padding:12px 0">All schools are reporting.</div>'}</div></div>
        <div class="card"><h3>Lowest resources per learner</h3><div class="sub">Reporting schools below target (${target})</div>
          <div class="list" style="margin-top:8px;max-height:320px;overflow:auto">${d.schools.filter((s) => s.titles && s.ratio != null && s.ratio < target).sort((a, b) => a.ratio - b.ratio).slice(0, 25).map((s) => `<div class="list-item"><span><a href="#/inventory?school=${encodeURIComponent(s.id)}">${esc(s.name)}</a><div class="t-sub">${fmt(s.serviceable)} usable · ${fmt(s.enrollment)} learners</div></span><span class="pill warn">${s.ratio.toFixed(2)}</span></div>`).join('') || '<div class="muted" style="padding:12px 0">No reporting school is below target.</div>'}</div></div>
        <div class="card"><h3>Recently added</h3><div class="sub">Latest inventory entries</div>
          <div class="list" style="margin-top:8px">${d.recent.map((r) => `<div class="list-item"><span><span class="t-title">${esc(r.title)}</span><div class="t-sub">${esc(r.school)} · ${esc(r.type)}</div></span><span class="muted tiny">${dateStr(r.at)}</span></div>`).join('') || '<div class="muted" style="padding:12px 0">Nothing yet.</div>'}</div></div>
      </div>` : `
      <div class="card"><h3>Recently added</h3><div class="list" style="margin-top:8px">${d.recent.map((r) => `<div class="list-item"><span><span class="t-title">${esc(r.title)}</span><div class="t-sub">${esc(r.type)} · ${fmt(r.qty)} copies</div></span><span class="muted tiny">${dateStr(r.at)}</span></div>`).join('') || '<div class="muted" style="padding:12px 0">Nothing yet.</div>'}</div></div>`}`;

    if (isAdmin()) $('#expDist').onclick = () => download(`LRIS_district_summary_${Date.now()}.csv`, toCSV(d.byDistrict.map((x) => ({ ...x, ratio: x.enrollment ? (x.serviceable / x.enrollment).toFixed(2) : '' })), [['district', 'District'], ['schools', 'Schools'], ['reporting', 'Reporting'], ['copies', 'Copies'], ['serviceable', 'Serviceable'], ['enrollment', 'Enrollment'], ['ratio', 'Resources per learner']]));
    if (empty) return;

    const sorted = (o) => entriesOf(o).sort((a, b) => b[1] - a[1]);
    barChart($('#cType'), sorted(d.byType), { horizontal: true, color: '#0d2b45' });
    donut($('#cCond'), [['Serviceable', t.serviceable], ['Unserviceable', t.unserviceable]], ['#2f8a4c', '#c8413a']);
    barChart($('#cArea'), sorted(d.byArea), { horizontal: true, color: '#2a8c86' });
    const gk = orderBy(Object.keys(d.byGrade), S.settings.gradeLevels || []);
    barChart($('#cGrade'), gk.map((k) => [k.replace('Grade ', 'G'), d.byGrade[k].copies]), { color: '#f5a524' });
    donut($('#cSource'), sorted(d.bySource));
    donut($('#cCurr'), sorted(d.byCurriculum), ['#0d2b45', '#f5a524', '#98c1d9', '#7f8c8d']);
    renderHeat($('#heat'), d.matrix);
  }
  function renderHeat(el, m) {
    const grades = orderBy(Object.keys(m), S.settings.gradeLevels || []);
    const areaSet = new Set(); grades.forEach((g) => Object.keys(m[g]).forEach((a) => areaSet.add(a)));
    const areas = orderBy(Array.from(areaSet), S.settings.learningAreas || []);
    let max = 0; grades.forEach((g) => areas.forEach((a) => { max = Math.max(max, m[g][a] || 0); }));
    const color = (v) => { if (!v) return 'background:#fbe7e5;color:#c8413a'; const k = Math.sqrt(v / max); const l = 94 - k * 62; return `background:hsl(176 ${30 + k * 25}% ${l}%);color:${l < 55 ? '#fff' : '#1b2430'}`; };
    el.innerHTML = `<table class="heat"><thead><tr><th></th>${areas.map((a) => `<th class="rot"><div>${esc(a)}</div></th>`).join('')}</tr></thead><tbody>
      ${grades.map((g) => `<tr><th style="text-align:right">${esc(g)}</th>${areas.map((a) => `<td style="${color(m[g][a])}" title="${esc(g)} · ${esc(a)}: ${fmt(m[g][a] || 0)} copies">${m[g][a] ? (m[g][a] >= 10000 ? Math.round(m[g][a] / 1000) + 'k' : fmt(m[g][a])) : '–'}</td>`).join('')}</tr>`).join('')}
    </tbody></table>`;
  }

  /* ============================== INVENTORY ============================== */
  async function viewInventory(params) {
    const f = { district: params.district || '', school: isAdmin() ? params.school || '' : S.user.schoolId, type: params.type || '', area: params.area || '', grade: params.grade || '', q: params.q || '', condition: params.condition || '', sort: params.sort || 'updated', page: Number(params.page) || 1 };
    header('Inventory', isAdmin() ? (f.school ? schoolName(f.school) : 'All schools') : (S.school ? S.school.SchoolName : ''),
      `<button class="btn accent" id="btnAdd">${icon('plus')}<span class="lbl">Add resource</span></button><button class="btn" id="btnExp">${icon('download')}<span class="lbl">Export</span></button><button class="btn" onclick="window.print()">${icon('print')}<span class="lbl">Print</span></button>`);
    const schoolsIn = S.schools.filter((s) => !f.district || s.District === f.district);
    $('#view').innerHTML = `
      <div class="toolbar">
        <input class="grow" id="fQ" placeholder="Search title, ISBN, publisher, ID…" value="${esc(f.q)}">
        ${isAdmin() ? `<select id="fDistrict">${opts(districts(), f.district, 'All districts')}</select>
        <select id="fSchool"><option value="">All schools</option>${schoolsIn.map((s) => `<option value="${esc(s.SchoolID)}" ${s.SchoolID === f.school ? 'selected' : ''}>${esc(s.SchoolName)}</option>`).join('')}</select>` : ''}
        <select id="fType">${opts(S.settings.resourceTypes, f.type, 'All types')}</select>
        <select id="fArea">${opts(S.settings.learningAreas, f.area, 'All learning areas')}</select>
        <select id="fGrade">${opts(S.settings.gradeLevels, f.grade, 'All grade levels')}</select>
        <select id="fCond"><option value="">Any condition</option><option value="unserviceable" ${f.condition ? 'selected' : ''}>Has unserviceable</option></select>
        <select id="fSort"><option value="updated">Recently updated</option><option value="title" ${f.sort === 'title' ? 'selected' : ''}>Title A–Z</option><option value="qty" ${f.sort === 'qty' ? 'selected' : ''}>Most copies</option></select>
      </div>
      <div class="print-head"><h2>${esc(CFG.DIVISION || '')}</h2><div>Learning Resources Inventory — ${esc(f.school ? schoolName(f.school) : 'All schools')}</div><div class="tiny">Printed ${dateTime(new Date())}</div></div>
      <div id="invBody"><div class="loading"><div class="spinner"></div></div></div>`;
    const go = (patch) => setHash('inventory', { ...f, ...patch, page: patch.page || 1 });
    $('#fQ').oninput = debounce((e) => go({ q: e.target.value.trim() }), 500);
    if (isAdmin()) { $('#fDistrict').onchange = (e) => go({ district: e.target.value, school: '' }); $('#fSchool').onchange = (e) => go({ school: e.target.value }); }
    $('#fType').onchange = (e) => go({ type: e.target.value });
    $('#fArea').onchange = (e) => go({ area: e.target.value });
    $('#fGrade').onchange = (e) => go({ grade: e.target.value });
    $('#fCond').onchange = (e) => go({ condition: e.target.value });
    $('#fSort').onchange = (e) => go({ sort: e.target.value });
    $('#btnAdd').onclick = () => resourceForm(null, f.school);
    const filters = { schoolId: f.school, district: f.district, type: f.type, area: f.area, grade: f.grade, q: f.q, condition: f.condition, sort: f.sort };
    $('#btnExp').onclick = (e) => busy(e.currentTarget, async () => {
      const r = await api('listResources', { ...filters, pageSize: 0 });
      download(`LRIS_inventory_${f.school || 'all'}_${new Date().toISOString().slice(0, 10)}.csv`, toCSV(r.items, [['ResourceID', 'Resource ID'], ['SchoolID', 'School ID'], ['SchoolName', 'School'], ['District', 'District'], ['Title', 'Title'], ['ResourceType', 'Type'], ['LearningArea', 'Learning Area'], ['GradeLevel', 'Grade Level'], ['Curriculum', 'Curriculum'], ['ISBN', 'ISBN / Code'], ['Publisher', 'Publisher'], ['Source', 'Source'], ['YearAcquired', 'Year Acquired'], ['Quantity', 'Quantity'], ['Serviceable', 'Serviceable'], ['Unserviceable', 'Unserviceable'], ['Location', 'Location'], ['Remarks', 'Remarks'], [(x) => x.ImageIDs.map((i) => 'https://drive.google.com/file/d/' + i + '/view').join(' '), 'Photos'], ['UpdatedAt', 'Last Updated']]));
      toast(`Exported ${fmt(r.items.length)} rows`, 'ok');
    });
    if (params.add) { history.replaceState(null, '', location.hash.replace(/([?&])add=1&?/, '$1').replace(/[?&]$/, '')); resourceForm(null, f.school); }

    const r = await api('listResources', { ...filters, page: f.page, pageSize: PAGE_SIZE });
    S.lastItems = r.items;
    const pages = Math.max(1, Math.ceil(r.total / PAGE_SIZE));
    const sumQ = r.items.reduce((a, x) => a + x.Quantity, 0);
    $('#invBody').innerHTML = r.total === 0 ? `<div class="card empty"><b>No resources found</b>${f.q || f.type || f.area || f.grade ? 'Try clearing some filters.' : 'Add your first learning resource — you can snap a photo of it or scan its barcode.'}<div style="margin-top:14px"><button class="btn primary" id="emptyAdd">${icon('plus')} Add resource</button></div></div>`
      : `<div class="table-wrap"><table><thead><tr><th style="width:64px">Photo</th><th>Title</th><th>Type</th><th>Area / Grade</th>${isAdmin() && !f.school ? '<th>School</th>' : ''}<th class="num">Qty</th><th>Condition</th><th class="no-print"></th></tr></thead><tbody>
        ${r.items.map((x, i) => `<tr data-i="${i}">
          <td>${x.ImageIDs[0] ? imgTag(x.ImageIDs[0]) : '<div class="thumb ph">—</div>'}</td>
          <td><div class="t-title">${esc(x.Title)}</div><div class="t-sub">${x.ISBN ? `<span class="mono">${esc(x.ISBN)}</span> · ` : ''}${esc(x.Publisher || '')}${x.YearAcquired ? ' · ' + esc(x.YearAcquired) : ''}</div></td>
          <td><span class="pill info">${esc(x.ResourceType)}</span></td>
          <td>${esc(x.LearningArea || '—')}<div class="t-sub">${esc(x.GradeLevel || '')}</div></td>
          ${isAdmin() && !f.school ? `<td>${esc(x.SchoolName)}<div class="t-sub">${esc(x.District)}</div></td>` : ''}
          <td class="num"><b>${fmt(x.Quantity)}</b></td>
          <td>${x.Unserviceable ? `<span class="pill bad">${fmt(x.Unserviceable)} unserviceable</span>` : '<span class="pill ok">All serviceable</span>'}</td>
          <td class="no-print"><div class="row-actions"><button class="icon-btn" data-act="edit" title="Edit">${icon('edit')}</button><button class="icon-btn" data-act="del" title="Delete">${icon('trash')}</button></div></td></tr>`).join('')}
        </tbody></table></div>
        <div class="pager"><span>Showing ${fmt((f.page - 1) * PAGE_SIZE + 1)}–${fmt((f.page - 1) * PAGE_SIZE + r.items.length)} of <b>${fmt(r.total)}</b> entries · ${fmt(sumQ)} copies on this page</span>
          <span style="display:flex;gap:6px;align-items:center"><button class="btn sm" id="pPrev" ${f.page <= 1 ? 'disabled' : ''}>Previous</button><span>Page ${f.page} of ${pages}</span><button class="btn sm" id="pNext" ${f.page >= pages ? 'disabled' : ''}>Next</button></span></div>`;
    if ($('#emptyAdd')) $('#emptyAdd').onclick = () => resourceForm(null, f.school);
    if ($('#pPrev')) { $('#pPrev').onclick = () => go({ page: f.page - 1 }); $('#pNext').onclick = () => go({ page: f.page + 1 }); }
    $$('#invBody tr[data-i]').forEach((tr) => {
      const x = r.items[tr.dataset.i];
      tr.querySelector('[data-act=edit]').onclick = () => resourceForm(x);
      tr.querySelector('[data-act=del]').onclick = async () => {
        if (!(await confirmBox(`Delete <b>${esc(x.Title)}</b>? Its photos will also be removed.`))) return;
        try { await api('deleteResource', { ResourceID: x.ResourceID }); toast('Resource deleted', 'ok'); route(); } catch (e) { toast(e.message, 'err'); }
      };
      const img = tr.querySelector('img.thumb'); if (img) img.onclick = () => lightbox(img.src.replace(/sz=w\d+/, 'sz=w1600'));
    });
  }

  function resourceForm(x, presetSchool) {
    const st = S.settings, isNew = !x;
    x = x || { SchoolID: presetSchool || (isAdmin() ? '' : S.user.schoolId), Quantity: '', Serviceable: '', ImageIDs: [], Curriculum: 'MATATAG Curriculum' };
    const photos = { keep: (x.ImageIDs || []).slice(), added: [] };
    const yr = new Date().getFullYear();
    const m = modal({
      title: isNew ? 'Add learning resource' : 'Edit learning resource', wide: true,
      body: `<form id="resForm" class="fgrid" autocomplete="off">
        ${isAdmin() ? `<label class="full">School *<select name="SchoolID" required><option value="">Select school…</option>${S.schools.map((s) => `<option value="${esc(s.SchoolID)}" ${s.SchoolID === x.SchoolID ? 'selected' : ''}>${esc(s.SchoolName)} (${esc(s.SchoolID)})</option>`).join('')}</select></label>` : ''}
        <div class="full section-lbl">Photos</div>
        <div class="full"><div class="photos" id="photoBox"></div>
          <div class="photo-actions" style="margin-top:10px">
            <label class="btn sm">${icon('camera')} Take photo<input type="file" accept="image/*" capture="environment" hidden id="inCam"></label>
            <label class="btn sm">${icon('image')} Upload image<input type="file" accept="image/*" multiple hidden id="inUp"></label>
            <button type="button" class="btn sm" id="btnScan">${icon('scan')} Scan barcode / QR</button>
          </div>
          <div class="tiny muted" style="margin-top:6px">Up to 4 photos (cover, copyright page, stock pile). Images are compressed before upload.</div></div>
        <div class="full section-lbl">Details</div>
        <label class="full">Title *<input name="Title" required value="${esc(x.Title || '')}" placeholder="e.g., Science 4 Learner's Material"></label>
        <label>Resource type *<select name="ResourceType" required>${opts(st.resourceTypes, x.ResourceType, 'Select…')}</select></label>
        <label>Learning area<select name="LearningArea">${opts(st.learningAreas, x.LearningArea, 'Select…')}</select></label>
        <label>Grade level<select name="GradeLevel">${opts(st.gradeLevels, x.GradeLevel, 'Select…')}</select></label>
        <label>Curriculum<select name="Curriculum">${opts(st.curricula, x.Curriculum, 'Select…')}</select></label>
        <label>ISBN / Barcode / Code<div style="display:flex;gap:6px"><input name="ISBN" value="${esc(x.ISBN || '')}" class="mono"><button type="button" class="btn sm" id="btnLookup" title="Look up ISBN">Look up</button></div></label>
        <label>Publisher / Developer<input name="Publisher" value="${esc(x.Publisher || '')}"></label>
        <label>Source / Funding<select name="Source">${opts(st.sources, x.Source, 'Select…')}</select></label>
        <label>Year acquired<input name="YearAcquired" type="number" min="1980" max="${yr + 1}" value="${esc(x.YearAcquired || '')}" placeholder="${yr}"></label>
        <div class="full section-lbl">Quantity &amp; condition</div>
        <label>Total copies on hand *<input name="Quantity" type="number" min="0" required value="${esc(x.Quantity)}"></label>
        <label>Serviceable copies *<input name="Serviceable" type="number" min="0" required value="${esc(x.Serviceable)}"></label>
        <div class="full hint-box" id="condHint">Unserviceable copies are computed automatically.</div>
        <label>Storage location<input name="Location" value="${esc(x.Location || '')}" placeholder="e.g., Library, Grade 4 classroom, LR room"></label>
        <label>Remarks<input name="Remarks" value="${esc(x.Remarks || '')}"></label>
      </form>`,
      foot: `${!isNew ? `<span class="tiny muted" style="margin-right:auto">ID ${esc(x.ResourceID)} · updated ${dateTime(x.UpdatedAt)}</span>` : ''}<button class="btn" data-close>Cancel</button><button class="btn primary" id="resSave">${isNew ? 'Save resource' : 'Save changes'}</button>`
    });
    const form = $('#resForm', m.el);
    const drawPhotos = () => {
      const box = $('#photoBox', m.el);
      box.innerHTML = photos.keep.map((id, i) => `<div class="photo">${imgTag(id, '', 400)}<button type="button" data-k="${i}">×</button></div>`).join('') +
        photos.added.map((u, i) => `<div class="photo"><img src="${u}" alt=""><button type="button" data-a="${i}">×</button></div>`).join('') +
        (photos.keep.length + photos.added.length === 0 ? '<div class="photo" style="display:grid;place-items:center;color:var(--ink-3);font-size:12px">No photo</div>' : '');
      $$('button[data-k]', box).forEach((b) => b.onclick = () => { photos.keep.splice(+b.dataset.k, 1); drawPhotos(); });
      $$('button[data-a]', box).forEach((b) => b.onclick = () => { photos.added.splice(+b.dataset.a, 1); drawPhotos(); });
      $$('img', box).forEach((im) => im.onclick = () => lightbox(im.src.replace(/sz=w\d+/, 'sz=w1600')));
    };
    drawPhotos();
    const addFiles = async (files) => {
      for (const file of files) {
        if (photos.keep.length + photos.added.length >= 4) { toast('Maximum of 4 photos', 'err'); break; }
        try { photos.added.push(await compressImage(file)); } catch (e) { toast(e.message, 'err'); }
      }
      drawPhotos();
    };
    $('#inCam', m.el).onchange = (e) => { addFiles(e.target.files); e.target.value = ''; };
    $('#inUp', m.el).onchange = (e) => { addFiles(e.target.files); e.target.value = ''; };
    const cond = () => { const q = +form.Quantity.value || 0, s = +form.Serviceable.value || 0; $('#condHint', m.el).innerHTML = s > q ? '<b style="color:var(--red)">Serviceable copies cannot be more than the total.</b>' : `Unserviceable copies: <b>${fmt(Math.max(0, q - s))}</b>`; };
    form.Quantity.oninput = () => { if (form.Serviceable.value === '' || isNew && +form.Serviceable.value === 0) form.Serviceable.value = form.Quantity.value; cond(); };
    form.Serviceable.oninput = cond; cond();
    const lookup = async (code) => {
      const isbn = String(code || '').replace(/[^0-9Xx]/g, '');
      if (!(isbn.length === 10 || isbn.length === 13)) return false;
      try {
        const r = await fetch(`https://openlibrary.org/isbn/${isbn}.json`);
        if (!r.ok) throw 0;
        const b = await r.json();
        if (b.title && !form.Title.value) form.Title.value = b.title + (b.subtitle ? ': ' + b.subtitle : '');
        if (b.publishers && b.publishers[0] && !form.Publisher.value) form.Publisher.value = b.publishers[0];
        toast('Book details found and filled in', 'ok'); return true;
      } catch (e) { toast('No online record for this ISBN — please type the details.', ''); return false; }
    };
    $('#btnLookup', m.el).onclick = async (e) => {
      const v = String(form.ISBN.value).replace(/[^0-9Xx]/g, '');
      if (!(v.length === 10 || v.length === 13)) return toast('Enter or scan a 10- or 13-digit ISBN first.', 'err');
      await busy(e.currentTarget, () => lookup(v));
    };
    $('#btnScan', m.el).onclick = () => openScanner((code) => { form.ISBN.value = code; toast('Scanned: ' + code, 'ok'); lookup(code); });
    $('#resSave', m.el).onclick = (e) => {
      if (!form.reportValidity()) return;
      if (+form.Serviceable.value > +form.Quantity.value) { toast('Serviceable copies cannot exceed the total.', 'err'); return; }
      const data = Object.fromEntries(new FormData(form).entries());
      data.ResourceID = x.ResourceID || '';
      if (!isAdmin()) data.SchoolID = S.user.schoolId;
      data.keepImageIds = photos.keep;
      data.newImages = photos.added.map((u) => ({ dataUrl: u }));
      busy(e.currentTarget, async () => {
        try { await api('saveResource', data); toast(isNew ? 'Resource added' : 'Changes saved', 'ok'); m.close(); route(); }
        catch (err) { toast(err.message, 'err'); }
      });
    };
  }

  function openScanner(onResult) {
    let scanner = null, done = false;
    const stop = async () => { try { if (scanner && scanner.isScanning) await scanner.stop(); } catch (e) { } };
    const m = modal({
      title: 'Scan barcode or QR code',
      body: `<div id="qrReader" class="scanner"></div><div class="tiny muted" id="qrMsg">Point the camera at the ISBN barcode on the back cover, or at a QR code.</div>
        <label class="btn sm" style="justify-self:start">${icon('image')} Scan from a photo instead<input type="file" accept="image/*" hidden id="qrFile"></label>`,
      foot: '<button class="btn" data-close>Close</button>', onClose: stop
    });
    const finish = async (text) => { if (done) return; done = true; await stop(); m.close(); onResult(String(text).trim()); };
    if (!window.Html5Qrcode) { $('#qrMsg', m.el).textContent = 'Scanner library failed to load. Check your connection.'; return; }
    scanner = new Html5Qrcode('qrReader', { verbose: false });
    scanner.start({ facingMode: 'environment' }, { fps: 10, qrbox: (w, h) => ({ width: Math.min(w * 0.85, 320), height: Math.min(h * 0.6, 180) }) }, finish, () => { })
      .catch(() => { $('#qrMsg', m.el).innerHTML = '<b>Camera not available.</b> Allow camera access, or use “Scan from a photo instead”.'; });
    $('#qrFile', m.el).onchange = async (e) => {
      const file = e.target.files[0]; if (!file) return;
      await stop();
      try { finish(await scanner.scanFile(file, false)); } catch (err) { $('#qrMsg', m.el).innerHTML = '<b>No barcode found in that photo.</b> Try a sharper, closer shot.'; }
    };
  }

  /* ================================ MAP ================================== */
  function statusOf(s) {
    const target = CFG.TARGET_RATIO || 1;
    if (!s.titles) return { c: '#c8413a', t: 'No inventory yet' };
    if (s.ratio == null) return { c: '#6b8fb3', t: 'No enrollment data' };
    if (s.ratio < target) return { c: '#f5a524', t: 'Below target' };
    return { c: '#2f8a4c', t: 'Meets target' };
  }
  function baseLayers(map) {
    const osm = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap contributors' });
    const sat = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Imagery &copy; Esri' });
    osm.addTo(map);
    L.control.layers({ 'Street map': osm, 'Satellite': sat }, null, { position: 'topright' }).addTo(map);
  }
  async function viewMap(params) {
    const district = isAdmin() ? params.district || '' : '';
    header('School Map', 'Location and inventory status of schools', isAdmin() ? `<select id="mapDistrict" style="width:190px">${opts(districts(), district, 'All districts')}</select>` : '');
    if ($('#mapDistrict')) $('#mapDistrict').onchange = (e) => setHash('map', { district: e.target.value });
    const d = await api('getDashboard', { district });
    const withC = d.schools.filter((s) => s.lat !== '' && s.lng !== '' && s.lat != null);
    const without = d.schools.filter((s) => !withC.includes(s));
    $('#view').innerHTML = `
      <div class="legend"><span><i class="dot" style="background:#2f8a4c"></i>Meets target (≥ ${CFG.TARGET_RATIO || 1} per learner)</span><span><i class="dot" style="background:#f5a524"></i>Below target</span><span><i class="dot" style="background:#c8413a"></i>No inventory yet</span><span><i class="dot" style="background:#6b8fb3"></i>No enrollment data</span><span class="muted">Circle size = copies on hand</span></div>
      <div class="map-layout"><div id="bigMap"></div>
        <div class="map-side"><input id="mapQ" placeholder="Find a school…">
          <div class="map-list" id="mapList"></div>
          ${without.length ? `<div class="warn-box">${without.length} school(s) have no coordinates yet${isAdmin() ? ' — set them in <a href="#/schools?coords=missing">Schools</a>.' : '. <a href="#/myschool">Set your location</a>.'}</div>` : ''}
        </div></div>`;
    const map = L.map('bigMap', { zoomControl: true }).setView(CFG.MAP_CENTER || [9.05, 125.55], CFG.MAP_ZOOM || 9);
    S.maps.push(map); baseLayers(map);
    const markers = {};
    withC.forEach((s) => {
      const st = statusOf(s);
      const r = 7 + Math.min(14, Math.sqrt(s.copies) / 5);
      const mk = L.circleMarker([s.lat, s.lng], { radius: r, color: '#fff', weight: 2, fillColor: st.c, fillOpacity: 0.9 }).addTo(map);
      mk.bindPopup(`<div class="pop"><h4>${esc(s.name)}</h4><div class="muted">${esc(s.district || '')} · ${esc(s.level || '')} · <span class="mono">${esc(s.id)}</span></div>
        <div class="grid2"><div><span class="muted tiny">Titles</span><b>${fmt(s.titles)}</b></div><div><span class="muted tiny">Copies</span><b>${fmt(s.copies)}</b></div><div><span class="muted tiny">Learners</span><b>${fmt(s.enrollment)}</b></div><div><span class="muted tiny">Per learner</span><b>${s.ratio == null ? '—' : s.ratio.toFixed(2)}</b></div></div>
        <span class="pill" style="background:${st.c}22;color:${st.c}">${st.t}</span> <a href="#/inventory?school=${encodeURIComponent(s.id)}" style="margin-left:8px">View inventory →</a></div>`);
      mk.bindTooltip(esc(s.name), { direction: 'top', offset: [0, -r] });
      markers[s.id] = mk;
    });
    if (withC.length) map.fitBounds(L.latLngBounds(withC.map((s) => [s.lat, s.lng])).pad(0.15), { maxZoom: 14 });
    const drawList = (q = '') => {
      const ql = q.toLowerCase();
      $('#mapList').innerHTML = d.schools.filter((s) => !ql || (s.name + ' ' + s.id + ' ' + s.district).toLowerCase().includes(ql)).map((s) => {
        const st = statusOf(s);
        return `<div class="map-row" data-id="${esc(s.id)}"><i class="dot" style="background:${markers[s.id] ? st.c : '#cfd5dc'}"></i><div style="min-width:0;flex:1"><div class="t-title" style="font-size:14px">${esc(s.name)}</div><div class="t-sub">${esc(s.district)} · ${fmt(s.copies)} copies${markers[s.id] ? '' : ' · no location'}</div></div></div>`;
      }).join('') || '<div class="empty">No schools</div>';
      $$('#mapList .map-row').forEach((row) => row.onclick = () => {
        const mk = markers[row.dataset.id];
        if (mk) { map.setView(mk.getLatLng(), 14); mk.openPopup(); if (window.innerWidth < 1100) $('#bigMap').scrollIntoView({ behavior: 'smooth' }); }
        else toast('This school has no coordinates yet.');
      });
    };
    drawList();
    $('#mapQ').oninput = (e) => drawList(e.target.value);
    setTimeout(() => map.invalidateSize(), 200);
  }

  function coordPicker(el, latInput, lngInput) {
    const lat = parseFloat(latInput.value), lng = parseFloat(lngInput.value);
    const has = !isNaN(lat) && !isNaN(lng);
    const map = L.map(el).setView(has ? [lat, lng] : CFG.MAP_CENTER || [9.05, 125.55], has ? 15 : CFG.MAP_ZOOM || 9);
    baseLayers(map);
    let mk = has ? L.marker([lat, lng], { draggable: true }).addTo(map) : null;
    const set = (ll) => {
      latInput.value = ll.lat.toFixed(6); lngInput.value = ll.lng.toFixed(6);
      if (!mk) { mk = L.marker(ll, { draggable: true }).addTo(map); mk.on('dragend', () => set(mk.getLatLng())); } else mk.setLatLng(ll);
    };
    if (mk) mk.on('dragend', () => set(mk.getLatLng()));
    map.on('click', (e) => set(e.latlng));
    const sync = () => { const a = parseFloat(latInput.value), b = parseFloat(lngInput.value); if (!isNaN(a) && !isNaN(b)) { set({ lat: a, lng: b }); map.setView([a, b], Math.max(map.getZoom(), 14)); } };
    latInput.addEventListener('change', sync); lngInput.addEventListener('change', sync);
    setTimeout(() => map.invalidateSize(), 250);
    return { map, set };
  }
  function useMyLocation(picker) {
    if (!navigator.geolocation) return toast('Location is not supported on this device', 'err');
    toast('Getting your location…');
    navigator.geolocation.getCurrentPosition((p) => { const ll = { lat: p.coords.latitude, lng: p.coords.longitude }; picker.set(ll); picker.map.setView([ll.lat, ll.lng], 17); toast(`Location set (±${Math.round(p.coords.accuracy)} m)`, 'ok'); },
      () => toast('Could not get your location. Allow location access or click the map.', 'err'), { enableHighAccuracy: true, timeout: 15000 });
  }

  /* =============================== SCHOOLS =============================== */
  async function reloadSchools() { S.schools = (await api('listSchools')).schools; S.settings = (await api('getSettings')).settings; }
  async function viewSchools(params) {
    await reloadSchools();
    const f = { q: params.q || '', district: params.district || '', coords: params.coords || '', account: params.account || '' };
    header('Schools', `${fmt(S.schools.length)} schools registered`,
      `<button class="btn accent" id="scAdd">${icon('plus')}<span class="lbl">Add school</span></button><button class="btn" id="scImp">${icon('upload')}<span class="lbl">Import CSV</span></button><button class="btn" id="scExp">${icon('download')}<span class="lbl">Export</span></button>`);
    let list = S.schools.filter((s) => (!f.district || s.District === f.district) && (!f.q || (s.SchoolName + ' ' + s.SchoolID + ' ' + s.SchoolHead).toLowerCase().includes(f.q.toLowerCase()))
      && (!f.coords || (f.coords === 'missing' ? s.Latitude === '' : s.Latitude !== '')) && (!f.account || (f.account === 'none' ? !s.account : !!s.account)));
    $('#view').innerHTML = `
      <div class="toolbar"><input class="grow" id="sQ" placeholder="Search name, ID or school head…" value="${esc(f.q)}">
        <select id="sD">${opts(districts(), f.district, 'All districts')}</select>
        <select id="sC"><option value="">Any location</option><option value="missing" ${f.coords === 'missing' ? 'selected' : ''}>Missing coordinates</option><option value="set" ${f.coords === 'set' ? 'selected' : ''}>With coordinates</option></select>
        <select id="sA"><option value="">Any account</option><option value="none" ${f.account === 'none' ? 'selected' : ''}>No account</option><option value="has" ${f.account === 'has' ? 'selected' : ''}>Has account</option></select></div>
      ${list.length ? `<div class="table-wrap"><table><thead><tr><th>School ID</th><th>School</th><th>District</th><th class="num">Enrollment</th><th>Location</th><th>Account</th><th></th></tr></thead><tbody>
      ${list.map((s, i) => `<tr data-i="${i}"><td class="mono">${esc(s.SchoolID)}</td><td><div class="t-title">${esc(s.SchoolName)}</div><div class="t-sub">${esc(s.Level || '')}${s.SchoolHead ? ' · ' + esc(s.SchoolHead) : ''}</div></td><td>${esc(s.District || '—')}</td><td class="num">${fmt(s.Enrollment)}</td>
        <td>${s.Latitude !== '' ? `<span class="pill ok">${Number(s.Latitude).toFixed(4)}, ${Number(s.Longitude).toFixed(4)}</span>` : '<span class="pill bad">Not set</span>'}</td>
        <td>${s.account ? `<span class="mono">${esc(s.account.username)}</span><div class="t-sub">${s.account.active ? (s.account.lastLogin ? 'Last login ' + dateStr(s.account.lastLogin) : 'Never logged in') : 'Deactivated'}</div>` : '<span class="pill warn">None</span>'}</td>
        <td><div class="row-actions"><a class="icon-btn" title="Inventory" href="#/inventory?school=${encodeURIComponent(s.SchoolID)}">${icon('box')}</a><button class="icon-btn" data-act="edit" title="Edit">${icon('edit')}</button>${isSuper() ? `<button class="icon-btn" data-act="del" title="Delete">${icon('trash')}</button>` : ''}</div></td></tr>`).join('')}
      </tbody></table></div><div class="pager"><span>${fmt(list.length)} of ${fmt(S.schools.length)} schools</span></div>`
      : `<div class="card empty"><b>${S.schools.length ? 'No matching schools' : 'No schools yet'}</b>${S.schools.length ? 'Try other filters.' : 'Add schools one by one, or import all 200+ schools at once from a CSV file.'}</div>`}`;
    const go = (p) => setHash('schools', { ...f, ...p });
    $('#sQ').oninput = debounce((e) => go({ q: e.target.value.trim() }), 500);
    $('#sD').onchange = (e) => go({ district: e.target.value });
    $('#sC').onchange = (e) => go({ coords: e.target.value });
    $('#sA').onchange = (e) => go({ account: e.target.value });
    $('#scAdd').onclick = () => schoolForm(null);
    $('#scImp').onclick = importSchools;
    $('#scExp').onclick = () => download(`LRIS_schools_${new Date().toISOString().slice(0, 10)}.csv`, toCSV(S.schools, [['SchoolID', 'SchoolID'], ['SchoolName', 'SchoolName'], ['District', 'District'], ['Level', 'Level'], ['Enrollment', 'Enrollment'], ['Latitude', 'Latitude'], ['Longitude', 'Longitude'], ['Address', 'Address'], ['SchoolHead', 'SchoolHead'], ['Contact', 'Contact'], [(s) => s.account ? s.account.username : '', 'Account']]));
    $$('#view tr[data-i]').forEach((tr) => {
      const s = list[tr.dataset.i];
      tr.querySelector('[data-act=edit]').onclick = () => schoolForm(s);
      const del = tr.querySelector('[data-act=del]');
      if (del) del.onclick = async () => {
        if (!(await confirmBox(`Delete <b>${esc(s.SchoolName)}</b> and its school account? This only works if the school has no inventory records.`))) return;
        try { await api('deleteSchool', { SchoolID: s.SchoolID }); toast('School deleted', 'ok'); route(); } catch (e) { toast(e.message, 'err'); }
      };
    });
  }

  function schoolFields(s, admin) {
    return `<form class="fgrid" id="schForm" autocomplete="off">
      <label>School ID *<input name="SchoolID" required value="${esc(s.SchoolID || '')}" ${s.SchoolID ? 'readonly' : ''} class="mono" placeholder="e.g., 132501"></label>
      <label>School name *<input name="SchoolName" required value="${esc(s.SchoolName || '')}" ${admin ? '' : 'readonly'}></label>
      <label>District<input name="District" list="dlDistricts" value="${esc(s.District || '')}" ${admin ? '' : 'readonly'}><datalist id="dlDistricts">${districts().map((d) => `<option value="${esc(d)}">`).join('')}</datalist></label>
      <label>Level<select name="Level" ${admin ? '' : 'disabled'}>${opts(S.settings.schoolLevels, s.Level, 'Select…')}</select></label>
      <label>Enrollment (learners)<input name="Enrollment" type="number" min="0" value="${esc(s.Enrollment || '')}"></label>
      <label>School head<input name="SchoolHead" value="${esc(s.SchoolHead || '')}"></label>
      <label>Contact no. / email<input name="Contact" value="${esc(s.Contact || '')}"></label>
      <label>Address<input name="Address" value="${esc(s.Address || '')}" placeholder="Barangay, Municipality"></label>
      <div class="full section-lbl">Map location</div>
      <label>Latitude<input name="Latitude" value="${esc(s.Latitude ?? '')}" class="mono" placeholder="9.123456"></label>
      <label>Longitude<input name="Longitude" value="${esc(s.Longitude ?? '')}" class="mono" placeholder="125.123456"></label>
      <div class="full"><div class="mini-map" id="pickMap"></div><div style="display:flex;justify-content:space-between;gap:8px;margin-top:8px;flex-wrap:wrap"><span class="tiny muted">Click the map or drag the pin to set the location. Tip: switch to Satellite to find the school building.</span><button type="button" class="btn sm" id="btnGeo">${icon('locate')} Use my current location</button></div></div>
    </form>`;
  }
  function schoolForm(s) {
    const isNew = !s; s = s || {};
    const m = modal({
      title: isNew ? 'Add school' : 'Edit school', wide: true,
      body: schoolFields(s, true) + (isNew ? `<label class="check"><input type="checkbox" id="mkAcc" checked> Create the school's login account (username = School ID, password = default)</label>` : ''),
      foot: `<button class="btn" data-close>Cancel</button><button class="btn primary" id="schSave">Save school</button>`
    });
    const form = $('#schForm', m.el);
    const picker = coordPicker($('#pickMap', m.el), form.Latitude, form.Longitude);
    $('#btnGeo', m.el).onclick = () => useMyLocation(picker);
    $('#schSave', m.el).onclick = (e) => {
      if (!form.reportValidity()) return;
      const data = Object.fromEntries(new FormData(form).entries());
      data.isNew = isNew; data.createAccount = isNew ? $('#mkAcc', m.el).checked : false;
      busy(e.currentTarget, async () => {
        try {
          const r = await api('saveSchool', data);
          m.close(); toast('School saved', 'ok');
          if (r.account) showCredential('School account created', r.account.username, r.account.password);
          route();
        } catch (err) { toast(err.message, 'err'); }
      });
    };
  }
  async function viewMySchool() {
    S.school = (await api('me')).school;
    const s = S.school || {};
    header('School Profile', s.SchoolName || '');
    $('#view').innerHTML = `<div class="card">${schoolFields(s, false)}<div style="display:flex;justify-content:flex-end;margin-top:16px"><button class="btn primary" id="mySave">Save profile</button></div>
      <p class="tiny muted">School name, district and level are managed by the Division LRMS. Contact them for corrections.</p></div>`;
    const form = $('#schForm');
    const picker = coordPicker($('#pickMap'), form.Latitude, form.Longitude);
    S.maps.push(picker.map);
    $('#btnGeo').onclick = () => useMyLocation(picker);
    $('#mySave').onclick = (e) => busy(e.currentTarget, async () => {
      try { const data = Object.fromEntries(new FormData(form).entries()); data.isNew = false; const r = await api('saveSchool', data); S.school = r.school; toast('Profile saved', 'ok'); }
      catch (err) { toast(err.message, 'err'); }
    });
  }

  function importSchools() {
    let rows = [];
    const MAP = { schoolid: 'SchoolID', id: 'SchoolID', schoolname: 'SchoolName', name: 'SchoolName', school: 'SchoolName', district: 'District', level: 'Level', enrollment: 'Enrollment', enrolment: 'Enrollment', learners: 'Enrollment', latitude: 'Latitude', lat: 'Latitude', longitude: 'Longitude', lng: 'Longitude', long: 'Longitude', lon: 'Longitude', address: 'Address', schoolhead: 'SchoolHead', principal: 'SchoolHead', head: 'SchoolHead', contact: 'Contact' };
    const m = modal({
      title: 'Import schools from CSV', wide: true,
      body: `<div class="hint-box">Columns: <span class="mono">SchoolID, SchoolName, District, Level, Enrollment, Latitude, Longitude, Address, SchoolHead, Contact</span>. Only SchoolID and SchoolName are required. Existing School IDs are updated, new ones are added. You can export from Excel/Google Sheets as CSV, or paste the rows directly.</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap"><label class="btn sm">${icon('upload')} Choose CSV file<input type="file" accept=".csv,text/csv,.txt" hidden id="impFile"></label><button class="btn sm" id="impTpl">${icon('download')} Download template</button></div>
        <label>…or paste rows here (with header row)<textarea id="impTxt" rows="6" class="mono" placeholder="SchoolID,SchoolName,District,Level,Enrollment,Latitude,Longitude"></textarea></label>
        <div id="impPrev"></div>
        <label class="check"><input type="checkbox" id="impAcc" checked> Create a login account for each new school (username = School ID, default password)</label>`,
      foot: `<button class="btn" data-close>Cancel</button><button class="btn primary" id="impGo" disabled>Import</button>`
    });
    const parse = (text) => {
      const t = parseCSV(text);
      if (t.length < 2) { rows = []; $('#impPrev', m.el).innerHTML = ''; $('#impGo', m.el).disabled = true; return; }
      const head = t[0].map((h) => MAP[String(h).toLowerCase().replace(/[^a-z]/g, '')] || null);
      rows = t.slice(1).map((r) => { const o = {}; head.forEach((k, i) => { if (k) o[k] = String(r[i] ?? '').trim(); }); return o; }).filter((o) => o.SchoolID || o.SchoolName);
      const bad = rows.filter((o) => !o.SchoolID || !o.SchoolName).length;
      $('#impPrev', m.el).innerHTML = `<div class="${bad ? 'warn-box' : 'hint-box'}"><b>${rows.length}</b> rows ready${bad ? ` · ${bad} missing ID or name (will be skipped)` : ''}. Columns detected: ${head.filter(Boolean).join(', ') || 'none'}.</div>
        <div class="table-wrap" style="max-height:200px"><table><thead><tr><th>ID</th><th>Name</th><th>District</th><th class="num">Enrollment</th><th>Lat, Lng</th></tr></thead><tbody>${rows.slice(0, 6).map((o) => `<tr><td class="mono">${esc(o.SchoolID)}</td><td>${esc(o.SchoolName)}</td><td>${esc(o.District)}</td><td class="num">${esc(o.Enrollment)}</td><td class="mono">${esc(o.Latitude || '')}${o.Latitude ? ', ' : ''}${esc(o.Longitude || '')}</td></tr>`).join('')}</tbody></table></div>`;
      $('#impGo', m.el).disabled = !rows.length;
    };
    $('#impFile', m.el).onchange = (e) => { const f = e.target.files[0]; if (!f) return; const rd = new FileReader(); rd.onload = () => { $('#impTxt', m.el).value = rd.result; parse(rd.result); }; rd.readAsText(f); };
    $('#impTxt', m.el).oninput = debounce((e) => parse(e.target.value), 300);
    $('#impTpl', m.el).onclick = () => download('LRIS_schools_template.csv', 'SchoolID,SchoolName,District,Level,Enrollment,Latitude,Longitude,Address,SchoolHead,Contact\r\n132501,Sample Central Elementary School,Buenavista I,Elementary,850,8.974512,125.408731,"Poblacion, Buenavista",Juan Dela Cruz,09171234567\r\n');
    $('#impGo', m.el).onclick = (e) => busy(e.currentTarget, async () => {
      const valid = rows.filter((o) => o.SchoolID && o.SchoolName);
      const tot = { added: 0, updated: 0, accounts: 0, errors: [] };
      let pwd = '';
      try {
        for (let i = 0; i < valid.length; i += 100) {
          e.currentTarget.textContent = `Importing ${Math.min(i + 100, valid.length)} / ${valid.length}…`;
          const r = await api('importSchools', { rows: valid.slice(i, i + 100), createAccounts: $('#impAcc', m.el).checked });
          tot.added += r.added; tot.updated += r.updated; tot.accounts += r.accounts; tot.errors.push(...r.errors); pwd = r.defaultPassword;
        }
        m.close();
        modal({ title: 'Import complete', body: `<div class="kpis"><div class="kpi"><div class="lbl">Added</div><div class="val">${tot.added}</div></div><div class="kpi" style="--c:var(--teal)"><div class="lbl">Updated</div><div class="val">${tot.updated}</div></div><div class="kpi" style="--c:var(--amber)"><div class="lbl">Accounts created</div><div class="val">${tot.accounts}</div></div></div>
          ${tot.accounts ? `<div class="hint-box">New school accounts: username = School ID, temporary password = <b class="mono">${esc(pwd)}</b>. Schools must change it on first sign-in.</div>` : ''}${tot.errors.length ? `<div class="warn-box">${tot.errors.map(esc).join('<br>')}</div>` : ''}`, foot: '<button class="btn primary" data-close>Done</button>' });
        route();
      } catch (err) { toast(err.message, 'err'); }
    });
  }

  /* =============================== ACCOUNTS ============================== */
  async function viewAccounts(params) {
    const [{ users, limits }] = await Promise.all([api('listUsers'), reloadSchools()]);
    const f = { q: params.q || '', role: params.role || '' };
    const cnt = (r) => users.filter((u) => u.role === r && u.active).length;
    const noAcc = S.schools.filter((s) => !s.account);
    header('Accounts', '1 Super Admin · up to 3 Admins · 1 account per school', `<button class="btn accent" id="uAdd">${icon('plus')}<span class="lbl">Add account</span></button>`);
    const list = users.filter((u) => (!f.role || u.role === f.role) && (!f.q || (u.username + ' ' + u.fullName + ' ' + u.schoolName).toLowerCase().includes(f.q.toLowerCase())))
      .sort((a, b) => ['superadmin', 'admin', 'school'].indexOf(a.role) - ['superadmin', 'admin', 'school'].indexOf(b.role) || a.username.localeCompare(b.username));
    $('#view').innerHTML = `
      <div class="kpis">
        <div class="kpi" style="--c:var(--amber)"><div class="lbl">Super Admin</div><div class="val">${cnt('superadmin')} <span class="muted" style="font-size:16px">/ ${limits.superadmin}</span></div></div>
        <div class="kpi" style="--c:var(--teal)"><div class="lbl">Admins</div><div class="val">${cnt('admin')} <span class="muted" style="font-size:16px">/ ${limits.admin}</span></div></div>
        <div class="kpi"><div class="lbl">School accounts</div><div class="val">${users.filter((u) => u.role === 'school').length} <span class="muted" style="font-size:16px">/ ${S.schools.length}</span></div><div class="hint">${users.filter((u) => u.role === 'school' && !u.lastLogin).length} never logged in</div></div>
      </div>
      ${noAcc.length ? `<div class="warn-box" style="display:flex;justify-content:space-between;gap:10px;align-items:center;flex-wrap:wrap"><span><b>${noAcc.length}</b> school(s) have no account yet.</span><button class="btn sm" id="mkMissing">Create missing school accounts</button></div>` : ''}
      <div class="toolbar"><input class="grow" id="uQ" placeholder="Search username, name or school…" value="${esc(f.q)}"><select id="uR"><option value="">All roles</option>${['superadmin', 'admin', 'school'].map((r) => `<option value="${r}" ${f.role === r ? 'selected' : ''}>${ROLE_LABEL[r]}</option>`).join('')}</select></div>
      <div class="table-wrap"><table><thead><tr><th>Username</th><th>Name</th><th>Role</th><th>School</th><th>Status</th><th>Last login</th><th></th></tr></thead><tbody>
      ${list.map((u, i) => {
        const canManage = isSuper() || u.role === 'school';
        return `<tr data-i="${i}"><td class="mono">${esc(u.username)}</td><td>${esc(u.fullName || '—')}<div class="t-sub">${esc(u.email || '')}</div></td><td><span class="pill ${u.role === 'school' ? '' : 'info'}">${ROLE_LABEL[u.role]}</span></td><td>${esc(u.schoolName || '—')}</td>
        <td>${u.active ? (u.mustChange ? '<span class="pill warn">Must change password</span>' : '<span class="pill ok">Active</span>') : '<span class="pill bad">Deactivated</span>'}</td><td class="tiny">${dateTime(u.lastLogin)}</td>
        <td>${canManage && u.username !== S.user.username ? `<div class="row-actions"><button class="icon-btn" data-act="edit" title="Edit">${icon('edit')}</button><button class="icon-btn" data-act="reset" title="Reset password">${icon('key')}</button>${isSuper() ? `<button class="icon-btn" data-act="del" title="Delete">${icon('trash')}</button>` : ''}</div>` : ''}</td></tr>`;
      }).join('')}</tbody></table></div>`;
    const go = (p) => setHash('accounts', { ...f, ...p });
    $('#uQ').oninput = debounce((e) => go({ q: e.target.value.trim() }), 500);
    $('#uR').onchange = (e) => go({ role: e.target.value });
    $('#uAdd').onclick = () => userForm(null, users);
    if ($('#mkMissing')) $('#mkMissing').onclick = (e) => busy(e.currentTarget, async () => {
      try {
        let made = 0, pwd = '';
        for (let i = 0; i < noAcc.length; i += 100) {
          const r = await api('importSchools', { rows: noAcc.slice(i, i + 100).map((s) => ({ SchoolID: s.SchoolID, SchoolName: s.SchoolName })), createAccounts: true });
          made += r.accounts; pwd = r.defaultPassword;
        }
        toast(`${made} school accounts created · password: ${pwd}`, 'ok'); route();
      } catch (err) { toast(err.message, 'err'); }
    });
    $$('#view tr[data-i]').forEach((tr) => {
      const u = list[tr.dataset.i];
      const b = (a) => tr.querySelector(`[data-act=${a}]`);
      if (b('edit')) b('edit').onclick = () => userForm(u, users);
      if (b('reset')) b('reset').onclick = async () => {
        if (!(await confirmBox(`Reset the password of <b>${esc(u.username)}</b>? A temporary password will be generated.`, 'Reset password', false))) return;
        try { const r = await api('resetPassword', { username: u.username }); showCredential('Password reset', u.username, r.tempPassword); route(); } catch (e) { toast(e.message, 'err'); }
      };
      if (b('del')) b('del').onclick = async () => {
        if (!(await confirmBox(`Permanently delete the account <b>${esc(u.username)}</b>? Inventory records stay.`))) return;
        try { await api('deleteUser', { username: u.username }); toast('Account deleted', 'ok'); route(); } catch (e) { toast(e.message, 'err'); }
      };
    });
  }
  function userForm(u, users) {
    const isNew = !u; u = u || { role: isSuper() ? 'admin' : 'school', active: true };
    const roles = isSuper() ? ['admin', 'school'].concat(u.role === 'superadmin' ? ['superadmin'] : []) : ['school'];
    const taken = new Set(users.filter((x) => x.role === 'school' && x.username !== u.username).map((x) => x.schoolId));
    const m = modal({
      title: isNew ? 'Add account' : 'Edit account',
      body: `<form class="fgrid" id="uForm" autocomplete="off">
        <label>Role<select name="role" ${u.role === 'superadmin' ? 'disabled' : ''}>${roles.map((r) => `<option value="${r}" ${u.role === r ? 'selected' : ''}>${ROLE_LABEL[r]}</option>`).join('')}</select></label>
        <label>Username *<input name="username" required value="${esc(u.username || '')}" ${isNew ? '' : 'readonly'} class="mono"></label>
        <label class="full" id="schWrap">School *<select name="schoolId"><option value="">Select school…</option>${S.schools.filter((s) => !taken.has(s.SchoolID)).map((s) => `<option value="${esc(s.SchoolID)}" ${s.SchoolID === u.schoolId ? 'selected' : ''}>${esc(s.SchoolName)} (${esc(s.SchoolID)})</option>`).join('')}</select></label>
        <label>Full name<input name="fullName" value="${esc(u.fullName || '')}"></label>
        <label>Email<input name="email" type="email" value="${esc(u.email || '')}"></label>
        ${isNew ? '<label class="full">Initial password (leave blank to auto-generate)<input name="password" type="text" class="mono"></label>' : `<label class="check full"><input type="checkbox" name="active" ${u.active ? 'checked' : ''}> Account is active</label>`}
      </form>`,
      foot: `<button class="btn" data-close>Cancel</button><button class="btn primary" id="uSave">Save account</button>`
    });
    const form = $('#uForm', m.el);
    const sync = () => { const sch = form.role.value === 'school'; $('#schWrap', m.el).style.display = sch ? '' : 'none'; form.schoolId.required = sch; };
    form.role.onchange = () => { sync(); }; sync();
    form.schoolId.onchange = () => { if (isNew && form.role.value === 'school' && !form.username.value) form.username.value = form.schoolId.value; const s = S.schools.find((x) => x.SchoolID === form.schoolId.value); if (s && !form.fullName.value) form.fullName.value = s.SchoolName; };
    $('#uSave', m.el).onclick = (e) => {
      if (!form.reportValidity()) return;
      const data = { isNew, role: form.role.value || u.role, username: form.username.value.trim(), schoolId: form.schoolId.value, fullName: form.fullName.value, email: form.email.value };
      if (isNew) data.password = form.password.value; else data.active = form.active.checked;
      busy(e.currentTarget, async () => {
        try { const r = await api('saveUser', data); m.close(); toast('Account saved', 'ok'); if (r.tempPassword) showCredential('Account created', data.username, r.tempPassword); route(); }
        catch (err) { toast(err.message, 'err'); }
      });
    };
  }

  /* =============================== SETTINGS ============================== */
  async function viewSettings() {
    S.settings = (await api('getSettings')).settings;
    header('Lists & Settings', 'Dropdown choices used across the system');
    const F = [['resourceTypes', 'Resource types'], ['learningAreas', 'Learning areas'], ['gradeLevels', 'Grade levels'], ['sources', 'Sources / funding'], ['curricula', 'Curriculum'], ['schoolLevels', 'School levels'], ['districts', 'Districts']];
    $('#view').innerHTML = `<div class="hint-box">One item per line. Renaming an item does not change records already saved with the old name.</div>
      <div class="grid g3">${F.map(([k, l]) => `<div class="card"><h3>${l}</h3><textarea data-k="${k}" rows="12" style="margin-top:10px">${esc((S.settings[k] || []).join('\n'))}</textarea></div>`).join('')}</div>
      <div><button class="btn primary" id="stSave">Save all lists</button></div>
      <div class="card"><h3>System information</h3><div class="list" style="margin-top:8px">
        <div class="list-item"><span>Backend URL</span><span class="mono" style="word-break:break-all;text-align:right">${esc(CFG.API_URL)}</span></div>
        <div class="list-item"><span>Division</span><span>${esc(CFG.DIVISION)}</span></div>
        <div class="list-item"><span>Resources-per-learner target</span><span>${CFG.TARGET_RATIO || 1} (edit in config.js)</span></div></div></div>`;
    $('#stSave').onclick = (e) => busy(e.currentTarget, async () => {
      const data = {}; $$('textarea[data-k]').forEach((t) => { data[t.dataset.k] = t.value.split('\n').map((x) => x.trim()).filter(Boolean); });
      try { S.settings = (await api('saveSettings', data)).settings; toast('Lists saved', 'ok'); } catch (err) { toast(err.message, 'err'); }
    });
  }

  /* ================================ LOGS ================================= */
  async function viewLogs() {
    const { logs } = await api('getLogs');
    header('Activity Log', 'Latest 400 actions');
    $('#view').innerHTML = `<div class="toolbar"><input class="grow" id="lQ" placeholder="Filter by user, action or details…"><button class="btn" id="lExp">${icon('download')} Export</button></div><div id="lBody"></div>`;
    const draw = (q = '') => {
      const ql = q.toLowerCase();
      const rows = logs.filter((l) => !ql || (l.user + ' ' + l.action + ' ' + l.details).toLowerCase().includes(ql));
      $('#lBody').innerHTML = `<div class="table-wrap"><table><thead><tr><th>When</th><th>User</th><th>Action</th><th>Details</th></tr></thead><tbody>${rows.map((l) => `<tr><td class="tiny" style="white-space:nowrap">${dateTime(l.at)}</td><td><span class="mono">${esc(l.user)}</span><div class="t-sub">${esc(ROLE_LABEL[l.role] || l.role)}</div></td><td><span class="pill">${esc(l.action)}</span></td><td>${esc(l.details)}</td></tr>`).join('') || '<tr><td colspan="4" class="empty">No activity</td></tr>'}</tbody></table></div>`;
    };
    draw();
    $('#lQ').oninput = debounce((e) => draw(e.target.value), 250);
    $('#lExp').onclick = () => download('LRIS_activity_log.csv', toCSV(logs, [['at', 'Timestamp'], ['user', 'User'], ['role', 'Role'], ['action', 'Action'], ['details', 'Details']]));
  }

  /* =========================== CHANGE PASSWORD =========================== */
  function changePassword(force) {
    const m = modal({
      title: force ? 'Set a new password' : 'Change password', locked: force,
      body: `${force ? '<div class="warn-box">For security, please replace the temporary password before continuing.</div>' : ''}
        <form class="fgrid" id="pwForm"><label class="full">Current password<input name="oldPassword" type="password" required autocomplete="current-password"></label>
        <label>New password<input name="newPassword" type="password" required minlength="8" autocomplete="new-password"></label>
        <label>Confirm new password<input name="confirm" type="password" required minlength="8" autocomplete="new-password"></label>
        <div class="full tiny muted">At least 8 characters, with letters and numbers.</div></form>`,
      foot: `${force ? '<button class="btn ghost" id="pwOut">Sign out</button>' : '<button class="btn" data-close>Cancel</button>'}<button class="btn primary" id="pwSave">Update password</button>`
    });
    if (force) $('#pwOut', m.el).onclick = () => { m.close(); signOut(); };
    $('#pwSave', m.el).onclick = (e) => {
      const f = $('#pwForm', m.el);
      if (!f.reportValidity()) return;
      if (f.newPassword.value !== f.confirm.value) return toast('New passwords do not match', 'err');
      busy(e.currentTarget, async () => {
        try { const r = await api('changePassword', { oldPassword: f.oldPassword.value, newPassword: f.newPassword.value }); S.user = r.user; m.close(); toast('Password updated', 'ok'); }
        catch (err) { toast(err.message, 'err'); }
      });
    };
  }

  window.addEventListener('resize', debounce(() => S.maps.forEach((m) => m.invalidateSize()), 200));
  boot();
})();
