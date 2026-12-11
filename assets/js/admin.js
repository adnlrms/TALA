/* TALA · admin.js — School Map, Schools, School Profile, Accounts, Settings (lists, branding, signatories), Audit Trail */
(() => {
  'use strict';
  const T = window.TALA, S = T.S, $ = T.$, $$ = T.$$, esc = T.esc, fmt = T.fmt, icon = T.icon, api = T.api, CFG = T.CFG;

  /* ================================ SCHOOL MAP =============================== */
  function statusOf(s) {
    const target = CFG.TARGET_RATIO || 1;
    if (!s.titles) return { c: '#d6262f', t: 'No inventory yet' };
    if (s.ratio == null) return { c: '#5b8def', t: 'No enrollment data' };
    if (s.ratio < target) return { c: '#f2b705', t: 'Below target' };
    return { c: '#2f8a4c', t: 'Meets target' };
  }
  async function viewMap(params) {
    const admin = T.isAdmin();
    const district = admin ? params.district || '' : '';
    T.header('School Map', 'Location and inventory status of schools', admin ? `<select id="mapDistrict" class="sel-compact">${T.opts(T.districts(), district, 'All districts')}</select>` : '');
    if ($('#mapDistrict')) $('#mapDistrict').onchange = (e) => T.setHash('map', { district: e.target.value });
    const d = await api('getDashboard', { district });
    const withC = d.schools.filter((s) => s.lat !== '' && s.lng !== '' && s.lat != null);
    const without = d.schools.filter((s) => !withC.includes(s));
    $('#view').innerHTML = `
      <div class="legend"><span><i class="dot" style="background:#2f8a4c"></i>Meets target (≥ ${CFG.TARGET_RATIO || 1}/learner)</span><span><i class="dot" style="background:#f2b705"></i>Below target</span><span><i class="dot" style="background:#d6262f"></i>No inventory yet</span><span><i class="dot" style="background:#5b8def"></i>No enrollment data</span><span class="muted">Circle size = quantity on hand</span></div>
      <div class="map-layout"><div id="bigMap"></div>
        <div class="map-side"><input id="mapQ" placeholder="Find a school…">
          <div class="map-list" id="mapList"></div>
          ${without.length ? `<div class="warn-box">${without.length} school(s) have no coordinates yet${admin ? ' — set them in <a href="#/schools?coords=missing">Schools</a>.' : '. <a href="#/myschool">Set your location</a>.'}</div>` : ''}
        </div></div>`;
    const map = L.map('bigMap').setView(CFG.MAP_CENTER, CFG.MAP_ZOOM);
    S.maps.push(map); T.baseLayers(map);
    const markers = {};
    withC.forEach((s) => {
      const st = statusOf(s);
      const r = 7 + Math.min(14, Math.sqrt(s.copies) / 5);
      const mk = L.circleMarker([s.lat, s.lng], { radius: r, color: '#fff', weight: 2, fillColor: st.c, fillOpacity: 0.92 }).addTo(map);
      mk.bindPopup(`<div class="pop"><h4>${esc(s.name)}</h4><div class="muted">${esc(s.district || '')} · ${esc(s.level || '')} · <span class="mono">${esc(s.id)}</span></div>
        <div class="grid2"><div><span class="muted tiny">Items</span><b>${fmt(s.titles)}</b></div><div><span class="muted tiny">Quantity</span><b>${fmt(s.copies)}</b></div><div><span class="muted tiny">Learners</span><b>${fmt(s.enrollment)}</b></div><div><span class="muted tiny">Per learner</span><b>${s.ratio == null ? '—' : s.ratio.toFixed(2)}</b></div><div><span class="muted tiny">On loan</span><b>${fmt(s.onLoan)}</b></div><div><span class="muted tiny">Unserviceable</span><b>${fmt(s.unserviceable)}</b></div></div>
        <span class="pill" style="background:${st.c}22;color:${st.c}">${st.t}</span> <a href="#/inventory?school=${encodeURIComponent(s.id)}" style="margin-left:8px">View inventory →</a></div>`);
      mk.bindTooltip(esc(s.name), { direction: 'top', offset: [0, -r] });
      markers[s.id] = mk;
    });
    if (withC.length) map.fitBounds(L.latLngBounds(withC.map((s) => [s.lat, s.lng])).pad(0.15), { maxZoom: 14 });
    const drawList = (q = '') => {
      const ql = q.toLowerCase();
      $('#mapList').innerHTML = d.schools.filter((s) => !ql || (s.name + ' ' + s.id + ' ' + s.district).toLowerCase().includes(ql)).map((s) => {
        const st = statusOf(s);
        return `<div class="map-row" data-id="${esc(s.id)}"><i class="dot" style="background:${markers[s.id] ? st.c : '#cfd5dc'}"></i><div style="min-width:0;flex:1"><div class="t-title">${esc(s.name)}</div><div class="t-sub">${esc(s.district)} · ${fmt(s.copies)} qty${markers[s.id] ? '' : ' · no location'}</div></div></div>`;
      }).join('') || '<div class="empty">No schools</div>';
      $$('#mapList .map-row').forEach((row) => (row.onclick = () => {
        const mk = markers[row.dataset.id];
        if (mk) { map.setView(mk.getLatLng(), 14); mk.openPopup(); if (window.innerWidth < 1100) $('#bigMap').scrollIntoView({ behavior: 'smooth' }); }
        else T.toast('This school has no coordinates yet.');
      }));
    };
    drawList();
    $('#mapQ').oninput = (e) => drawList(e.target.value);
    setTimeout(() => map.invalidateSize(), 200);
  }

  function coordPicker(el, latInput, lngInput) {
    const lat = parseFloat(latInput.value), lng = parseFloat(lngInput.value);
    const has = !isNaN(lat) && !isNaN(lng);
    const map = L.map(el).setView(has ? [lat, lng] : CFG.MAP_CENTER, has ? 15 : CFG.MAP_ZOOM);
    T.baseLayers(map);
    let mk = null;
    const set = (ll) => {
      latInput.value = (+ll.lat).toFixed(6); lngInput.value = (+ll.lng).toFixed(6);
      if (!mk) { mk = L.marker(ll, { draggable: true }).addTo(map); mk.on('dragend', () => set(mk.getLatLng())); } else mk.setLatLng(ll);
    };
    if (has) set({ lat, lng });
    map.on('click', (e) => set(e.latlng));
    const sync = () => { const a = parseFloat(latInput.value), b = parseFloat(lngInput.value); if (!isNaN(a) && !isNaN(b)) { set({ lat: a, lng: b }); map.setView([a, b], Math.max(map.getZoom(), 14)); } };
    latInput.addEventListener('change', sync); lngInput.addEventListener('change', sync);
    setTimeout(() => map.invalidateSize(), 250);
    return { map, set };
  }
  function useMyLocation(picker) {
    if (!navigator.geolocation) return T.toast('Location is not supported on this device', 'err');
    T.toast('Getting your location…');
    navigator.geolocation.getCurrentPosition((p) => { const ll = { lat: p.coords.latitude, lng: p.coords.longitude }; picker.set(ll); picker.map.setView([ll.lat, ll.lng], 17); T.toast(`Location set (±${Math.round(p.coords.accuracy)} m)`, 'ok'); },
      () => T.toast('Could not get your location. Allow location access or click the map.', 'err'), { enableHighAccuracy: true, timeout: 15000 });
  }

  /* ================================= SCHOOLS ================================= */
  async function viewSchools(params) {
    await T.reloadBase();
    const f = { q: params.q || '', district: params.district || '', coords: params.coords || '', account: params.account || '' };
    T.header('Schools', `${fmt(S.schools.length)} schools registered`,
      `<button class="btn accent" id="scAdd">${icon('plus')}<span class="lbl">Add school</span></button><button class="btn" id="scImp">${icon('upload')}<span class="lbl">Import CSV</span></button><button class="btn" id="scExp">${icon('excel')}<span class="lbl">Excel</span></button>`);
    const list = S.schools.filter((s) => (!f.district || s.District === f.district) && (!f.q || (s.SchoolName + ' ' + s.SchoolID + ' ' + s.SchoolHead).toLowerCase().includes(f.q.toLowerCase()))
      && (!f.coords || (f.coords === 'missing' ? s.Latitude === '' : s.Latitude !== '')) && (!f.account || (f.account === 'none' ? !s.account : !!s.account)));
    $('#view').innerHTML = `
      <div class="toolbar"><input class="grow" id="sQ" placeholder="Search name, ID or school head…" value="${esc(f.q)}">
        <select id="sD">${T.opts(T.districts(), f.district, 'All districts')}</select>
        <select id="sC"><option value="">Any location</option><option value="missing" ${f.coords === 'missing' ? 'selected' : ''}>Missing coordinates</option><option value="set" ${f.coords === 'set' ? 'selected' : ''}>With coordinates</option></select>
        <select id="sA"><option value="">Any account</option><option value="none" ${f.account === 'none' ? 'selected' : ''}>No account</option><option value="has" ${f.account === 'has' ? 'selected' : ''}>Has account</option></select></div>
      ${list.length ? `<div class="table-wrap"><table class="resp"><thead><tr><th>School ID</th><th>School</th><th>District</th><th class="num">Learners</th><th>Location</th><th>Account</th><th></th></tr></thead><tbody>
      ${list.map((s, i) => `<tr data-i="${i}"><td data-l="School ID" class="mono">${esc(s.SchoolID)}</td><td data-l="School"><div class="t-title">${esc(s.SchoolName)}</div><div class="t-sub">${esc(s.Level || '')}${s.SchoolHead ? ' · ' + esc(s.SchoolHead) : ''}</div></td><td data-l="District">${esc(s.District || '—')}</td><td data-l="Learners" class="num">${fmt(s.Enrollment)}</td>
        <td data-l="Location">${s.Latitude !== '' ? `<span class="pill ok">${Number(s.Latitude).toFixed(4)}, ${Number(s.Longitude).toFixed(4)}</span>` : '<span class="pill bad">Not set</span>'}</td>
        <td data-l="Account">${s.account ? `<span class="mono">${esc(s.account.username)}</span><div class="t-sub">${s.account.active ? (s.account.lastLogin ? 'Last login ' + T.dateStr(s.account.lastLogin) : 'Never logged in') : 'Deactivated'}</div>` : '<span class="pill warn">None</span>'}</td>
        <td data-l=""><div class="row-actions"><a class="icon-btn" title="Inventory" href="#/inventory?school=${encodeURIComponent(s.SchoolID)}">${icon('box')}</a><button class="icon-btn" data-act="edit" title="Edit">${icon('edit')}</button>${T.isSuper() ? `<button class="icon-btn" data-act="del" title="Delete">${icon('trash')}</button>` : ''}</div></td></tr>`).join('')}
      </tbody></table></div><div class="pager"><span>${fmt(list.length)} of ${fmt(S.schools.length)} schools</span></div>`
      : `<div class="card empty"><b>${S.schools.length ? 'No matching schools' : 'No schools yet'}</b>${S.schools.length ? 'Try other filters.' : 'Add schools one by one, or import all 200+ schools at once from a CSV file.'}</div>`}`;
    const go = (p) => T.setHash('schools', { ...f, ...p });
    $('#sQ').oninput = T.debounce((e) => go({ q: e.target.value.trim() }), 500);
    $('#sD').onchange = (e) => go({ district: e.target.value });
    $('#sC').onchange = (e) => go({ coords: e.target.value });
    $('#sA').onchange = (e) => go({ account: e.target.value });
    $('#scAdd').onclick = () => schoolForm(null);
    $('#scImp').onclick = importSchools;
    $('#scExp').onclick = () => T.exportXLSX(`TALA_Schools_${T.today()}.xlsx`, [{ name: 'Schools', rows: [['SchoolID', 'SchoolName', 'District', 'Level', 'Enrollment', 'Latitude', 'Longitude', 'Address', 'SchoolHead', 'Contact', 'Account']].concat(S.schools.map((s) => [s.SchoolID, s.SchoolName, s.District, s.Level, s.Enrollment, s.Latitude, s.Longitude, s.Address, s.SchoolHead, s.Contact, s.account ? s.account.username : ''])) }]);
    $$('#view tr[data-i]').forEach((tr) => {
      const s = list[tr.dataset.i];
      tr.querySelector('[data-act=edit]').onclick = () => schoolForm(s);
      const del = tr.querySelector('[data-act=del]');
      if (del) del.onclick = async () => {
        if (!(await T.confirmBox(`Delete <b>${esc(s.SchoolName)}</b> and its school account? This only works if the school has no inventory records.`))) return;
        try { await api('deleteSchool', { SchoolID: s.SchoolID }); T.toast('School deleted', 'ok'); T.route(); } catch (e) { T.toast(e.message, 'err'); }
      };
    });
  }
  function schoolFields(s, admin) {
    return `<form class="fgrid" id="schForm" autocomplete="off">
      <label>School ID *<input name="SchoolID" required value="${esc(s.SchoolID || '')}" ${s.SchoolID ? 'readonly' : ''} class="mono" placeholder="e.g., 132501"></label>
      <label>School name *<input name="SchoolName" required value="${esc(s.SchoolName || '')}" ${admin ? '' : 'readonly'}></label>
      <label>District<input name="District" list="dlDistricts" value="${esc(s.District || '')}" ${admin ? '' : 'readonly'}><datalist id="dlDistricts">${T.districts().map((d) => `<option value="${esc(d)}">`).join('')}</datalist></label>
      <label>Level<select name="Level" ${admin ? '' : 'disabled'}>${T.opts(S.settings.schoolLevels, s.Level, 'Select…')}</select></label>
      <label>Enrollment (learners)<input name="Enrollment" type="number" min="0" value="${esc(s.Enrollment || '')}"></label>
      <label>School head<input name="SchoolHead" value="${esc(s.SchoolHead || '')}"></label>
      <label>Contact no. / email<input name="Contact" value="${esc(s.Contact || '')}"></label>
      <label>Address<input name="Address" value="${esc(s.Address || '')}" placeholder="Barangay, Municipality"></label>
      <div class="full section-lbl">Map location</div>
      <label>Latitude<input name="Latitude" value="${esc(s.Latitude ?? '')}" class="mono" placeholder="9.123456"></label>
      <label>Longitude<input name="Longitude" value="${esc(s.Longitude ?? '')}" class="mono" placeholder="125.123456"></label>
      <div class="full"><div class="mini-map" id="pickMap"></div><div class="flex-between mt8"><span class="tiny muted">Click the map or drag the pin. Tip: switch to Satellite to find the school building.</span><button type="button" class="btn sm" id="btnGeo">${icon('locate')} Use my current location</button></div></div>
    </form>`;
  }
  function schoolForm(s) {
    const isNew = !s; s = s || {};
    const m = T.modal({
      title: isNew ? 'Add school' : 'Edit school', size: 'wide',
      body: schoolFields(s, true) + (isNew ? `<label class="check"><input type="checkbox" id="mkAcc" checked> Create the school's login account (username = School ID, random one-time password)</label>` : ''),
      foot: `<button class="btn" data-close>Cancel</button><button class="btn primary" id="schSave">Save school</button>`
    });
    const form = $('#schForm', m.el);
    const picker = coordPicker($('#pickMap', m.el), form.Latitude, form.Longitude);
    $('#btnGeo', m.el).onclick = () => useMyLocation(picker);
    $('#schSave', m.el).onclick = (e) => {
      if (!form.reportValidity()) return;
      const data = { ...Object.fromEntries(new FormData(form).entries()), isNew, createAccount: isNew ? $('#mkAcc', m.el).checked : false };
      T.busy(e.currentTarget, async () => {
        try {
          const r = await api('saveSchool', data);
          m.close(); T.toast('School saved', 'ok');
          if (r.account) T.showCredential('School account created', r.account.username, r.account.password, 'Give these to the school. The one-time password is shown only once and must be changed at first sign-in.');
          T.route();
        } catch (err) { T.toast(err.message, 'err'); }
      });
    };
  }
  async function viewMySchool() {
    S.school = (await api('me')).school;
    const s = S.school || {};
    T.header('School Profile', s.SchoolName || '');
    $('#view').innerHTML = `<div class="card">${schoolFields(s, false)}<div class="flex-end mt12"><button class="btn primary" id="mySave">Save profile</button></div>
      <p class="tiny muted">School name, district and level are managed by the Division LRMS. Contact them for corrections.</p></div>`;
    const form = $('#schForm');
    const picker = coordPicker($('#pickMap'), form.Latitude, form.Longitude);
    S.maps.push(picker.map);
    $('#btnGeo').onclick = () => useMyLocation(picker);
    $('#mySave').onclick = (e) => T.busy(e.currentTarget, async () => {
      try { const r = await api('saveSchool', { ...Object.fromEntries(new FormData(form).entries()), isNew: false }); S.school = r.school; T.toast('Profile saved', 'ok'); }
      catch (err) { T.toast(err.message, 'err'); }
    });
  }
  function importSchools() {
    let rows = [];
    const MAP = { schoolid: 'SchoolID', id: 'SchoolID', schoolname: 'SchoolName', name: 'SchoolName', school: 'SchoolName', district: 'District', level: 'Level', enrollment: 'Enrollment', enrolment: 'Enrollment', learners: 'Enrollment', latitude: 'Latitude', lat: 'Latitude', longitude: 'Longitude', lng: 'Longitude', long: 'Longitude', lon: 'Longitude', address: 'Address', schoolhead: 'SchoolHead', principal: 'SchoolHead', head: 'SchoolHead', contact: 'Contact' };
    const m = T.modal({
      title: 'Import schools from CSV', size: 'wide',
      body: `<div class="hint-box">Columns: <span class="mono">SchoolID, SchoolName, District, Level, Enrollment, Latitude, Longitude, Address, SchoolHead, Contact</span>. Only SchoolID and SchoolName are required. Existing School IDs are updated; new ones are added. Export from Excel/Google Sheets as CSV, or paste the rows.</div>
        <div class="btn-row"><label class="btn sm">${icon('upload')} Choose CSV file<input type="file" accept=".csv,text/csv,.txt" hidden id="impFile"></label><button class="btn sm" id="impTpl">${icon('download')} Download template</button></div>
        <label>…or paste rows here (with header row)<textarea id="impTxt" rows="6" class="mono" placeholder="SchoolID,SchoolName,District,Level,Enrollment,Latitude,Longitude"></textarea></label>
        <div id="impPrev"></div>
        <label class="check"><input type="checkbox" id="impAcc" checked> Create a login account for each new school (username = School ID, random one-time password you can download)</label>`,
      foot: `<button class="btn" data-close>Cancel</button><button class="btn primary" id="impGo" disabled>Import</button>`
    });
    const parse = (text) => {
      const t = T.parseCSV(text);
      if (t.length < 2) { rows = []; $('#impPrev', m.el).innerHTML = ''; $('#impGo', m.el).disabled = true; return; }
      const head = t[0].map((h) => MAP[String(h).toLowerCase().replace(/[^a-z]/g, '')] || null);
      rows = t.slice(1).map((r) => { const o = {}; head.forEach((k, i) => { if (k) o[k] = String(r[i] ?? '').trim(); }); return o; }).filter((o) => o.SchoolID || o.SchoolName);
      const bad = rows.filter((o) => !o.SchoolID || !o.SchoolName).length;
      $('#impPrev', m.el).innerHTML = `<div class="${bad ? 'warn-box' : 'hint-box'}"><b>${rows.length}</b> rows ready${bad ? ` · ${bad} missing ID or name (will be skipped)` : ''}. Columns detected: ${head.filter(Boolean).join(', ') || 'none'}.</div>
        <div class="table-wrap" style="max-height:200px"><table><thead><tr><th>ID</th><th>Name</th><th>District</th><th class="num">Enrollment</th><th>Lat, Lng</th></tr></thead><tbody>${rows.slice(0, 6).map((o) => `<tr><td class="mono">${esc(o.SchoolID)}</td><td>${esc(o.SchoolName)}</td><td>${esc(o.District)}</td><td class="num">${esc(o.Enrollment)}</td><td class="mono">${esc(o.Latitude || '')}${o.Latitude ? ', ' : ''}${esc(o.Longitude || '')}</td></tr>`).join('')}</tbody></table></div>`;
      $('#impGo', m.el).disabled = !rows.length;
    };
    $('#impFile', m.el).onchange = (e) => { const f = e.target.files[0]; if (!f) return; const rd = new FileReader(); rd.onload = () => { $('#impTxt', m.el).value = rd.result; parse(rd.result); }; rd.readAsText(f); };
    $('#impTxt', m.el).oninput = T.debounce((e) => parse(e.target.value), 300);
    $('#impTpl', m.el).onclick = () => T.download('TALA_schools_template.csv', 'SchoolID,SchoolName,District,Level,Enrollment,Latitude,Longitude,Address,SchoolHead,Contact\r\n132501,Sample Central Elementary School,Buenavista I,Elementary,850,8.974512,125.408731,"Poblacion, Buenavista",Juan Dela Cruz,09171234567\r\n');
    $('#impGo', m.el).onclick = (e) => T.busy(e.currentTarget, async () => {
      const valid = rows.filter((o) => o.SchoolID && o.SchoolName);
      const tot = { added: 0, updated: 0, accounts: 0, errors: [] };
      const creds = [];
      try {
        for (let i = 0; i < valid.length; i += 100) {
          const r = await api('importSchools', { rows: valid.slice(i, i + 100), createAccounts: $('#impAcc', m.el).checked });
          tot.added += r.added; tot.updated += r.updated; tot.accounts += r.accounts; tot.errors.push(...r.errors); creds.push(...(r.credentials || []));
        }
        m.close();
        T.modal({ title: 'Import complete', body: `<div class="kpis"><div class="kpi"><div class="lbl">Added</div><div class="val">${tot.added}</div></div><div class="kpi" style="--c:var(--teal)"><div class="lbl">Updated</div><div class="val">${tot.updated}</div></div><div class="kpi" style="--c:var(--gold)"><div class="lbl">Accounts created</div><div class="val">${tot.accounts}</div></div></div>
          ${tot.errors.length ? `<div class="warn-box">${tot.errors.map(esc).join('<br>')}</div>` : ''}`, foot: '<button class="btn primary" data-close>Done</button>' });
        T.showCredentialList(creds);
        T.route();
      } catch (err) { T.toast(err.message, 'err'); }
    });
  }

  /* ================================= ACCOUNTS ================================ */
  async function viewAccounts(params) {
    const [{ users, limits }] = await Promise.all([api('listUsers'), T.reloadBase()]);
    const f = { q: params.q || '', role: params.role || '' };
    const cnt = (r) => users.filter((u) => u.role === r && u.active).length;
    const noAcc = S.schools.filter((s) => !s.account);
    T.header('Accounts', '1 Super Admin · up to 3 Admins · 1 account per school', `<button class="btn accent" id="uAdd">${icon('plus')}<span class="lbl">Add account</span></button>`);
    const list = users.filter((u) => (!f.role || u.role === f.role) && (!f.q || (u.username + ' ' + u.fullName + ' ' + u.schoolName).toLowerCase().includes(f.q.toLowerCase())))
      .sort((a, b) => ['superadmin', 'admin', 'school'].indexOf(a.role) - ['superadmin', 'admin', 'school'].indexOf(b.role) || a.username.localeCompare(b.username));
    $('#view').innerHTML = `
      <div class="kpis">
        <div class="kpi" style="--c:var(--gold)"><div class="lbl">Super Admin</div><div class="val">${cnt('superadmin')}<small>/${limits.superadmin}</small></div><div class="hint">full control</div></div>
        <div class="kpi" style="--c:var(--teal)"><div class="lbl">Admins</div><div class="val">${cnt('admin')}<small>/${limits.admin}</small></div><div class="hint">division level</div></div>
        <div class="kpi"><div class="lbl">School accounts</div><div class="val">${users.filter((u) => u.role === 'school').length}<small>/${S.schools.length}</small></div><div class="hint">${users.filter((u) => u.role === 'school' && !u.lastLogin).length} never logged in</div></div>
      </div>
      ${noAcc.length ? `<div class="warn-box flex-between"><span><b>${noAcc.length}</b> school(s) have no account yet.</span><button class="btn sm" id="mkMissing">Create missing school accounts</button></div>` : ''}
      <div class="toolbar"><input class="grow" id="uQ" placeholder="Search username, name or school…" value="${esc(f.q)}"><select id="uR"><option value="">All roles</option>${['superadmin', 'admin', 'school'].map((r) => `<option value="${r}" ${f.role === r ? 'selected' : ''}>${T.ROLE_LABEL[r]}</option>`).join('')}</select></div>
      <div class="table-wrap"><table class="resp"><thead><tr><th>Username</th><th>Name</th><th>Role</th><th>School</th><th>Status</th><th>Last login</th><th></th></tr></thead><tbody>
      ${list.map((u, i) => {
        const can = T.isSuper() || u.role === 'school';
        return `<tr data-i="${i}"><td data-l="Username" class="mono">${esc(u.username)}</td><td data-l="Name">${esc(u.fullName || '—')}<div class="t-sub">${esc(u.email || '')}</div></td><td data-l="Role"><span class="pill ${u.role === 'school' ? '' : 'info'}">${T.ROLE_LABEL[u.role]}</span></td><td data-l="School">${esc(u.schoolName || '—')}</td>
        <td data-l="Status">${u.active ? (u.mustChange ? '<span class="pill warn">Must change password</span>' : '<span class="pill ok">Active</span>') : '<span class="pill bad">Deactivated</span>'}</td><td data-l="Last login" class="tiny">${T.dateTime(u.lastLogin)}</td>
        <td data-l="">${can && u.username !== S.user.username ? `<div class="row-actions"><button class="icon-btn" data-act="edit" title="Edit">${icon('edit')}</button><button class="icon-btn" data-act="reset" title="Reset password">${icon('key')}</button>${T.isSuper() ? `<button class="icon-btn" data-act="del" title="Delete">${icon('trash')}</button>` : ''}</div>` : ''}</td></tr>`;
      }).join('')}</tbody></table></div>`;
    const go = (p) => T.setHash('accounts', { ...f, ...p });
    $('#uQ').oninput = T.debounce((e) => go({ q: e.target.value.trim() }), 500);
    $('#uR').onchange = (e) => go({ role: e.target.value });
    $('#uAdd').onclick = () => userForm(null, users);
    if ($('#mkMissing')) $('#mkMissing').onclick = (e) => T.busy(e.currentTarget, async () => {
      try {
        const creds = [];
        for (let i = 0; i < noAcc.length; i += 100) {
          const r = await api('importSchools', { rows: noAcc.slice(i, i + 100).map((s) => ({ SchoolID: s.SchoolID, SchoolName: s.SchoolName })), createAccounts: true });
          creds.push(...(r.credentials || []));
        }
        T.toast(`${creds.length} school accounts created`, 'ok'); T.route(); T.showCredentialList(creds);
      } catch (err) { T.toast(err.message, 'err'); }
    });
    $$('#view tr[data-i]').forEach((tr) => {
      const u = list[tr.dataset.i];
      const b = (a) => tr.querySelector(`[data-act=${a}]`);
      if (b('edit')) b('edit').onclick = () => userForm(u, users);
      if (b('reset')) b('reset').onclick = async () => {
        if (!(await T.confirmBox(`Reset the password of <b>${esc(u.username)}</b>? A new one-time password is issued and the user is signed out everywhere.`, 'Reset password', false))) return;
        try { const r = await api('resetPassword', { username: u.username }); T.showCredential('Password reset', u.username, r.tempPassword); T.route(); } catch (e) { T.toast(e.message, 'err'); }
      };
      if (b('del')) b('del').onclick = async () => {
        if (!(await T.confirmBox(`Permanently delete the account <b>${esc(u.username)}</b>? Inventory records stay.`))) return;
        try { await api('deleteUser', { username: u.username }); T.toast('Account deleted', 'ok'); T.route(); } catch (e) { T.toast(e.message, 'err'); }
      };
    });
  }
  function userForm(u, users) {
    const isNew = !u; u = u || { role: T.isSuper() ? 'admin' : 'school', active: true };
    const roles = T.isSuper() ? ['admin', 'school'].concat(u.role === 'superadmin' ? ['superadmin'] : []) : ['school'];
    const taken = new Set(users.filter((x) => x.role === 'school' && x.username !== u.username).map((x) => x.schoolId));
    const m = T.modal({
      title: isNew ? 'Add account' : 'Edit account',
      body: `<form class="fgrid" id="uForm" autocomplete="off">
        <label>Role<select name="role" ${u.role === 'superadmin' ? 'disabled' : ''}>${roles.map((r) => `<option value="${r}" ${u.role === r ? 'selected' : ''}>${T.ROLE_LABEL[r]}</option>`).join('')}</select></label>
        <label>Username *<input name="username" required value="${esc(u.username || '')}" ${isNew ? '' : 'readonly'} class="mono"></label>
        <label class="full" id="schWrap">School *<select name="schoolId">${T.schoolOpts(u.schoolId, 'Select school…', (s) => !taken.has(s.SchoolID))}</select></label>
        <label>Full name<input name="fullName" value="${esc(u.fullName || '')}"></label>
        <label>Email<input name="email" type="email" value="${esc(u.email || '')}"></label>
        ${isNew ? '<label class="full">Initial password (leave blank to auto-generate)<input name="password" type="text" class="mono"></label>' : `<label class="check full"><input type="checkbox" name="active" ${u.active ? 'checked' : ''}> Account is active</label>`}
      </form>`,
      foot: `<button class="btn" data-close>Cancel</button><button class="btn primary" id="uSave">Save account</button>`
    });
    const form = $('#uForm', m.el);
    const sync = () => { const sch = form.role.value === 'school'; $('#schWrap', m.el).style.display = sch ? '' : 'none'; form.schoolId.required = sch; };
    form.role.onchange = sync; sync();
    form.schoolId.onchange = () => { if (isNew && form.role.value === 'school' && !form.username.value) form.username.value = form.schoolId.value; const s = S.schools.find((x) => x.SchoolID === form.schoolId.value); if (s && !form.fullName.value) form.fullName.value = s.SchoolName; };
    $('#uSave', m.el).onclick = (e) => {
      if (!form.reportValidity()) return;
      const data = { isNew, role: form.role.value || u.role, username: form.username.value.trim(), schoolId: form.schoolId.value, fullName: form.fullName.value, email: form.email.value };
      if (isNew) data.password = form.password.value; else data.active = form.active.checked;
      T.busy(e.currentTarget, async () => {
        try { const r = await api('saveUser', data); m.close(); T.toast('Account saved', 'ok'); if (r.tempPassword) T.showCredential('Account created', data.username, r.tempPassword); T.route(); }
        catch (err) { T.toast(err.message, 'err'); }
      });
    };
  }

  /* ================================= SETTINGS ================================ */
  async function viewSettings(params) {
    await T.reloadBase();
    const tab = params.tab || (T.isSuper() ? 'branding' : 'lists');
    const tabs = [['lists', 'Lists'], ['signatories', 'Report signatories']];
    if (T.isSuper()) tabs.unshift(['branding', 'Branding']);
    T.header('Settings', 'System lists, report signatories' + (T.isSuper() ? ' and branding' : ''));
    $('#view').innerHTML = `<div class="seg">${tabs.map(([k, l]) => `<button class="${k === tab ? 'on' : ''}" data-t="${k}">${l}</button>`).join('')}</div><div id="setBody"></div>`;
    $$('.seg button').forEach((b) => (b.onclick = () => T.setHash('settings', { tab: b.dataset.t })));
    ({ lists: settingsLists, signatories: settingsSignatories, branding: settingsBranding })[tab in { lists: 1, signatories: 1, branding: 1 } && (tab !== 'branding' || T.isSuper()) ? tab : 'lists']();
  }
  function settingsLists() {
    const F = [['categories', 'Categories'], ['resourceTypes', 'Resource types'], ['learningAreas', 'Learning areas'], ['gradeLevels', 'Grade levels'], ['sources', 'Sources / funding'], ['curricula', 'Curriculum'], ['units', 'Units'], ['recipientTypes', 'Recipient types'], ['schoolLevels', 'School levels'], ['districts', 'Districts']];
    $('#setBody').innerHTML = `<div class="hint-box">One item per line. Renaming an item does not change records already saved with the old name.</div>
      <div class="grid g3">${F.map(([k, l]) => `<div class="card"><h3>${l}</h3><textarea data-k="${k}" rows="10" class="mt8">${esc((S.settings[k] || []).join('\n'))}</textarea></div>`).join('')}</div>
      <div><button class="btn primary" id="stSave">Save all lists</button></div>`;
    $('#stSave').onclick = (e) => T.busy(e.currentTarget, async () => {
      const data = {}; $$('textarea[data-k]').forEach((t) => { data[t.dataset.k] = t.value.split('\n').map((x) => x.trim()).filter(Boolean); });
      try { S.settings = (await api('saveSettings', data)).settings; T.toast('Lists saved', 'ok'); } catch (err) { T.toast(err.message, 'err'); }
    });
  }
  function settingsSignatories() {
    const sg = S.settings.signatories || {};
    const row = (k, l, ph) => `<div class="card"><h3>${l}</h3><div class="fgrid mt8"><label>Name<input data-k="${k}" data-f="name" value="${esc((sg[k] || {}).name || '')}"></label><label>Position<input data-k="${k}" data-f="position" value="${esc((sg[k] || {}).position || '')}" placeholder="${ph}"></label></div></div>`;
    $('#setBody').innerHTML = `<div class="hint-box">These names appear at the bottom of division and district reports. School reports use the school's own head and the reviewer below.</div>
      <div class="grid g3">${row('preparedBy', 'Prepared by', 'e.g., Librarian II / LRMS Staff')}${row('reviewedBy', 'Reviewed / validated by', 'e.g., Education Program Supervisor – LRMS')}${row('approvedBy', 'Approved by', 'e.g., Schools Division Superintendent')}</div>
      <div><button class="btn primary" id="sgSave">Save signatories</button></div>`;
    $('#sgSave').onclick = (e) => T.busy(e.currentTarget, async () => {
      const s = {}; $$('#setBody input[data-k]').forEach((i) => { s[i.dataset.k] = s[i.dataset.k] || {}; s[i.dataset.k][i.dataset.f] = i.value.trim(); });
      try { S.settings = (await api('saveSettings', { signatories: s })).settings; T.toast('Signatories saved', 'ok'); } catch (err) { T.toast(err.message, 'err'); }
    });
  }
  function settingsBranding() {
    const b = S.settings.branding || {};
    const card = (w, title, desc, ov) => `<div class="card brand-card">
      <h3>${title}</h3><div class="sub">${desc}</div>
      <div class="brand-prev ${w}" id="prev-${w}"><div class="brand-prev-inner">${w === 'login' ? `<img src="assets/img/tala-logo.png" alt=""><b>TALA</b><span>${esc(CFG.TAGLINE)}</span>` : `<img src="assets/img/tala-logo.png" alt=""><span class="nav-fake"></span><span class="nav-fake"></span><span class="nav-fake on"></span><span class="nav-fake"></span>`}</div></div>
      <label>Google Drive image link<input id="${w}Link" placeholder="https://drive.google.com/file/d/…/view" value=""></label>
      <div class="tiny muted">Current: ${b[w + 'BgId'] ? `<span class="mono">${esc(b[w + 'BgId'])}</span>` : 'default (no image)'}</div>
      <div class="btn-row"><label class="btn sm">${icon('upload')} Or upload an image<input type="file" accept="image/*" hidden id="${w}File"></label>${b[w + 'BgId'] ? `<button class="btn sm danger" id="${w}Clear">Remove image</button>` : ''}</div>
      <label>Dark overlay for readability: <b id="${w}OvV">${ov}%</b><input type="range" min="0" max="95" step="5" id="${w}Ov" value="${ov}"></label>
    </div>`;
    $('#setBody').innerHTML = `<div class="hint-box"><b>How to use a Google Drive image:</b> upload the picture to Google Drive → right-click → <b>Share</b> → General access: <b>Anyone with the link</b> (Viewer) → <b>Copy link</b> → paste it below. Landscape images at least 1600 px wide work best for the login page; tall images work best for the side panel.</div>
      <div class="grid g2">${card('login', 'Login page background', 'Shown behind the TALA logo on the sign-in page.', b.loginOverlay ?? 55)}${card('sidebar', 'Side panel background', 'Shown behind the navigation menu for all users.', b.sidebarOverlay ?? 80)}</div>
      <div><button class="btn primary" id="brSave">Save branding</button></div>`;
    const preview = (w) => {
      const id = b[w + 'BgId']; const el = $('#prev-' + w); const ov = +$('#' + w + 'Ov').value / 100;
      const src = el.dataset.src || (id ? `https://lh3.googleusercontent.com/d/${id}=w800` : '');
      el.style.backgroundImage = src ? `linear-gradient(rgba(7,26,66,${ov}),rgba(7,26,66,${Math.min(1, ov + 0.1)})),url("${src}")` : '';
    };
    ['login', 'sidebar'].forEach((w) => {
      preview(w);
      $('#' + w + 'Ov').oninput = (e) => { $('#' + w + 'OvV').textContent = e.target.value + '%'; preview(w); };
      $('#' + w + 'Link').oninput = T.debounce((e) => { const m = e.target.value.match(/\/d\/([\w-]{20,})|[?&]id=([\w-]{20,})/); if (m) { $('#prev-' + w).dataset.src = `https://lh3.googleusercontent.com/d/${m[1] || m[2]}=w800`; preview(w); } }, 400);
      $('#' + w + 'File').onchange = async (e) => {
        const f = e.target.files[0]; if (!f) return;
        try {
          const dataUrl = await T.compressImage(f, 2000, 0.82);
          $('#prev-' + w).dataset.src = dataUrl; preview(w);
          T.toast('Uploading…');
          const r = await api('uploadBrandImage', { which: w, dataUrl });
          S.settings.branding = r.branding; T.applyBranding(r.branding); T.toast('Background uploaded and applied', 'ok'); T.route();
        } catch (err) { T.toast(err.message, 'err'); }
      };
      const c = $('#' + w + 'Clear');
      if (c) c.onclick = async () => { try { const r = await api('saveBranding', { [w + 'Clear']: true }); S.settings.branding = r.branding; T.applyBranding(r.branding); T.toast('Background removed', 'ok'); T.route(); } catch (err) { T.toast(err.message, 'err'); } };
    });
    $('#brSave').onclick = (e) => T.busy(e.currentTarget, async () => {
      try {
        const r = await api('saveBranding', { loginLink: $('#loginLink').value, sidebarLink: $('#sidebarLink').value, loginOverlay: $('#loginOv').value, sidebarOverlay: $('#sidebarOv').value });
        S.settings.branding = r.branding; T.applyBranding(r.branding); T.toast('Branding saved', 'ok'); T.route();
      } catch (err) { T.toast(err.message, 'err'); }
    });
  }

  /* =============================== AUDIT TRAIL =============================== */
  async function viewAudit(params) {
    const admin = T.isAdmin();
    const f = { q: params.q || '', action: params.action || '', school: admin ? params.school || '' : '', from: params.from || '', to: params.to || '' };
    T.header('Audit Trail', admin ? 'Transaction history and user activities' : 'Activity history for your school', `<button class="btn" id="lExp">${icon('excel')}<span class="lbl">Excel</span></button>`);
    const ACTIONS = ['LOGIN', 'ADD_ITEM', 'EDIT_ITEM', 'DELETE_ITEM', 'PHYSICAL_COUNT', 'BORROW', 'ISSUE', 'RETURN', 'TRANSFER', 'TRANSFER_IN', 'RECEIVE', 'DISPOSE', 'ADD_REGISTRY', 'EDIT_REGISTRY', 'ADD_SCHOOL', 'EDIT_SCHOOL', 'IMPORT_SCHOOLS', 'ADD_USER', 'EDIT_USER', 'RESET_PASSWORD', 'CHANGE_PASSWORD', 'SAVE_SETTINGS', 'SAVE_BRANDING'];
    $('#view').innerHTML = `<div class="toolbar"><input class="grow" id="lQ" placeholder="Search user, action or details…" value="${esc(f.q)}">
      <select id="lA"><option value="">All actions</option>${ACTIONS.map((a) => `<option ${a === f.action ? 'selected' : ''}>${a}</option>`).join('')}</select>
      ${admin ? `<select id="lS">${T.schoolOpts(f.school, 'All schools')}</select>` : ''}
      <label class="lbl-inline">From<input type="date" id="lF" value="${esc(f.from)}"></label><label class="lbl-inline">To<input type="date" id="lT" value="${esc(f.to)}"></label></div><div id="lBody"><div class="loading"><div class="spinner"></div></div></div>`;
    const go = (p) => T.setHash('audit', { ...f, ...p });
    $('#lQ').oninput = T.debounce((e) => go({ q: e.target.value.trim() }), 500);
    $('#lA').onchange = (e) => go({ action: e.target.value });
    if ($('#lS')) $('#lS').onchange = (e) => go({ school: e.target.value });
    $('#lF').onchange = (e) => go({ from: e.target.value });
    $('#lT').onchange = (e) => go({ to: e.target.value });
    const { logs, total } = await api('getLogs', { q: f.q, action: f.action, schoolId: f.school, from: f.from, to: f.to, limit: 1000 });
    $('#lBody').innerHTML = `<div class="table-wrap"><table class="resp"><thead><tr><th>When</th><th>User</th><th>Action</th><th>Details</th>${admin ? '<th>School</th>' : ''}</tr></thead><tbody>${logs.map((l) => `<tr><td data-l="When" class="tiny nowrap">${T.dateTime(l.at)}</td><td data-l="User"><span class="mono">${esc(l.user)}</span><div class="t-sub">${esc(T.ROLE_LABEL[l.role] || l.role)}</div></td><td data-l="Action"><span class="pill">${esc(l.action)}</span></td><td data-l="Details">${esc(l.details)}</td>${admin ? `<td data-l="School">${l.schoolId ? esc(T.schoolName(l.schoolId)) : '<span class="muted">Division</span>'}</td>` : ''}</tr>`).join('') || '<tr><td colspan="5" class="empty">No activity</td></tr>'}</tbody></table></div>
      <div class="pager"><span>Showing ${fmt(logs.length)} of ${fmt(total || logs.length)} entries</span></div>`;
    $('#lExp').onclick = () => T.exportXLSX(`TALA_Audit_Trail_${T.today()}.xlsx`, [{ name: 'Audit Trail', rows: [['Timestamp', 'User', 'Role', 'Action', 'Details', 'School']].concat(logs.map((l) => [l.at, l.user, l.role, l.action, l.details, l.schoolId ? T.schoolName(l.schoolId) : ''])) }]);
  }

  T.register('map', viewMap);
  T.register('schools', viewSchools, { admin: true });
  T.register('accounts', viewAccounts, { admin: true });
  T.register('settings', viewSettings, { admin: true });
  T.register('myschool', viewMySchool, { school: true });
  T.register('audit', viewAudit);
})();
