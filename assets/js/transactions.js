/* TALA · transactions.js — Issuance & Transfers (borrow, issue, transfer, receive, dispose, return) and QR Inventory */
(() => {
  'use strict';
  const T = window.TALA, S = T.S, $ = T.$, $$ = T.$$, esc = T.esc, fmt = T.fmt, icon = T.icon, api = T.api;
  const PAGE = 30;

  T.txnStatus = (t) => {
    if (t.Overdue) return `<span class="pill bad">Overdue · ${t.Outstanding} out</span><div class="t-sub">due ${T.dateStr(t.DueDate)}</div>`;
    if (t.Outstanding) return `<span class="pill warn">${esc(t.Status)} · ${t.Outstanding} out</span>${t.DueDate ? `<div class="t-sub">due ${T.dateStr(t.DueDate)}</div>` : ''}`;
    if (t.Status === 'Returned') return `<span class="pill ok">Returned</span><div class="t-sub">${T.dateStr(t.ReturnDate)}${t.DamagedQty ? ' · ' + t.DamagedQty + ' damaged' : ''}</div>`;
    if (t.Status === 'Closed with loss') return `<span class="pill bad">Closed · ${t.LostQty} lost</span>`;
    return `<span class="pill">${esc(t.Status)}</span>`;
  };

  /* ============================ ISSUANCE & TRANSFERS ============================ */
  async function viewTransactions(params) {
    const admin = T.isAdmin();
    const f = { type: params.type || '', status: params.status || '', from: params.from || '', to: params.to || '', q: params.q || '', school: admin ? params.school || '' : '', district: admin ? params.district || '' : '', page: Number(params.page) || 1 };
    T.header('Issuance & Transfers', 'Distribution, borrowing, returns and movement of resources',
      `<button class="btn accent" id="txNew">${icon('plus')}<span class="lbl">New transaction</span></button><button class="btn" id="txExp">${icon('excel')}<span class="lbl">Excel</span></button>`);
    $('#view').innerHTML = `
      <div class="seg" id="txSeg">${[['', 'All'], ['open', 'Open / on loan'], ['overdue', 'Overdue'], ['closed', 'Completed']].map(([v, l]) => `<button class="${f.status === v ? 'on' : ''}" data-v="${v}">${l}</button>`).join('')}</div>
      <div class="toolbar">
        <input class="grow" id="tQ" placeholder="Search item, borrower, reference, ID…" value="${esc(f.q)}">
        <select id="tType"><option value="">All types</option>${Object.keys(T.TXN).map((k) => `<option value="${k}" ${f.type === k ? 'selected' : ''}>${T.TXN[k].label}</option>`).join('')}</select>
        ${admin ? `<select id="tDist">${T.opts(T.districts(), f.district, 'All districts')}</select><select id="tSchool">${T.schoolOpts(f.school, 'All schools', (s) => !f.district || s.District === f.district)}</select>` : ''}
        <label class="lbl-inline">From<input type="date" id="tFrom" value="${esc(f.from)}"></label>
        <label class="lbl-inline">To<input type="date" id="tTo" value="${esc(f.to)}"></label>
      </div><div id="txBody"><div class="loading"><div class="spinner"></div></div></div>`;
    const go = (p) => T.setHash('transactions', { ...f, ...p, page: p.page || 1 });
    $$('#txSeg button').forEach((b) => (b.onclick = () => go({ status: b.dataset.v })));
    $('#tQ').oninput = T.debounce((e) => go({ q: e.target.value.trim() }), 500);
    $('#tType').onchange = (e) => go({ type: e.target.value });
    $('#tFrom').onchange = (e) => go({ from: e.target.value });
    $('#tTo').onchange = (e) => go({ to: e.target.value });
    if (admin) { $('#tDist').onchange = (e) => go({ district: e.target.value, school: '' }); $('#tSchool').onchange = (e) => go({ school: e.target.value }); }
    $('#txNew').onclick = () => pickResource((x) => chooseType(x), admin ? f.school : S.user.schoolId);
    const filt = { type: f.type, status: f.status, from: f.from, to: f.to, q: f.q, schoolId: f.school, district: f.district };
    $('#txExp').onclick = (e) => T.busy(e.currentTarget, async () => {
      const r = await api('listTransactions', { ...filt, pageSize: 0 });
      T.exportXLSX(`TALA_Transactions_${T.today()}.xlsx`, [{ name: 'Transactions', rows: [T.TXN_COLS.map((c) => c[1])].concat(r.items.map((t) => T.TXN_COLS.map((c) => (typeof c[0] === 'function' ? c[0](t) : t[c[0]])))) }]);
    });
    const r = await api('listTransactions', { ...filt, page: f.page, pageSize: PAGE });
    const pages = Math.max(1, Math.ceil(r.total / PAGE));
    $('#txBody').innerHTML = r.total ? `<div class="table-wrap"><table class="resp"><thead><tr><th>Date</th><th>Type</th><th>Item</th>${admin ? '<th>School</th>' : ''}<th class="num">Qty</th><th>Recipient / destination</th><th>Status</th><th></th></tr></thead><tbody>
      ${r.items.map((t, i) => `<tr data-i="${i}">
        <td data-l="Date" class="nowrap">${T.dateStr(t.TxnDate)}<div class="t-sub mono">${esc(t.TxnID)}</div></td>
        <td data-l="Type"><span class="pill ${T.txnCls(t.TxnType)}">${T.txnLabel(t.TxnType)}</span>${!admin && t.ToSchoolID === S.user.schoolId ? '<div class="t-sub">incoming</div>' : ''}</td>
        <td data-l="Item"><a href="#" data-open="${esc(t.ToSchoolID === S.user.schoolId && !admin ? t.ToResourceID : t.ResourceID)}" class="t-title">${esc(t.Title)}</a></td>
        ${admin ? `<td data-l="School">${esc(t.SchoolName)}<div class="t-sub">${esc(t.District)}</div></td>` : ''}
        <td data-l="Qty" class="num"><b>${fmt(t.Quantity)}</b></td>
        <td data-l="Recipient">${t.TxnType === 'Transfer' ? `${icon('school')} ${esc(t.ToSchoolName)}` : esc(t.Recipient || '—')}${t.RecipientType ? `<div class="t-sub">${esc(t.RecipientType)}</div>` : ''}${t.Reference ? `<div class="t-sub">Ref ${esc(t.Reference)}</div>` : ''}</td>
        <td data-l="Status">${T.txnStatus(t)}</td>
        <td data-l="">${t.Outstanding && (admin || t.SchoolID === S.user.schoolId) ? `<button class="btn sm primary" data-ret="${i}">Return</button>` : ''}</td></tr>`).join('')}
      </tbody></table></div>
      <div class="pager"><span>${fmt(r.total)} transactions</span><span class="pager-btns"><button class="btn sm" id="pPrev" ${f.page <= 1 ? 'disabled' : ''}>Previous</button><span>Page ${f.page} of ${pages}</span><button class="btn sm" id="pNext" ${f.page >= pages ? 'disabled' : ''}>Next</button></span></div>`
      : `<div class="card empty"><b>No transactions found</b>Record borrowing, issuance to learners, transfers to other schools, deliveries and disposals here. Each one updates the inventory automatically.<div style="margin-top:14px"><button class="btn primary" id="txEmpty">${icon('plus')} New transaction</button></div></div>`;
    if ($('#txEmpty')) $('#txEmpty').onclick = () => $('#txNew').click();
    if ($('#pPrev')) { $('#pPrev').onclick = () => go({ page: f.page - 1 }); $('#pNext').onclick = () => go({ page: f.page + 1 }); }
    $$('[data-ret]').forEach((b) => (b.onclick = () => T.returnForm(r.items[+b.dataset.ret], T.route)));
    $$('[data-open]').forEach((a) => (a.onclick = (e) => { e.preventDefault(); if (a.dataset.open) T.openResource(a.dataset.open); }));
  }
  T.TXN_COLS = [['TxnID', 'Transaction ID'], ['TxnDate', 'Date'], [(t) => T.txnLabel(t.TxnType), 'Type'], ['ResourceID', 'Item ID'], ['Title', 'Item'], ['SchoolID', 'School ID'], ['SchoolName', 'School'], ['District', 'District'], ['Quantity', 'Quantity'], ['Recipient', 'Recipient'], ['RecipientType', 'Recipient Type'], ['ToSchoolName', 'Transferred To'], ['Reference', 'Reference'], ['DueDate', 'Due Date'], ['Status', 'Status'], ['ReturnedQty', 'Returned'], ['DamagedQty', 'Damaged on Return'], ['LostQty', 'Lost'], ['ReturnDate', 'Return Date'], ['Remarks', 'Remarks'], ['CreatedBy', 'Recorded By']];

  /* -------- pick an item, then a type -------- */
  function pickResource(onPick, schoolId) {
    const admin = T.isAdmin();
    const m = T.modal({
      title: 'Select an item',
      body: `<div class="inline"><input id="pkQ" placeholder="Search title, ISBN, property no. or ID…" autofocus><button class="btn" id="pkScan">${icon('qr')} Scan</button></div>
        ${admin ? `<select id="pkSchool">${T.schoolOpts(schoolId, 'All schools')}</select>` : ''}
        <div id="pkList" class="pick-list"><div class="muted pad12">Type at least 2 letters, or scan the item's QR label.</div></div>`,
      foot: '<button class="btn" data-close>Cancel</button>'
    });
    const search = T.debounce(async () => {
      const q = $('#pkQ', m.el).value.trim();
      if (q.length < 2) return;
      $('#pkList', m.el).innerHTML = '<div class="loading"><div class="spinner"></div></div>';
      const r = await api('listResources', { q, schoolId: admin ? $('#pkSchool', m.el).value : S.user.schoolId, pageSize: 30, sort: 'title' });
      $('#pkList', m.el).innerHTML = r.items.map((x, i) => `<button class="pick" data-i="${i}"><div><b>${esc(x.Title)}</b><div class="t-sub">${esc(x.ResourceType)} · ${esc(x.GradeLevel || '')}${admin ? ' · ' + esc(x.SchoolName) : ''}</div></div><span class="pill ${x.Available ? 'ok' : ''}">${fmt(x.Available)} avail.</span></button>`).join('') || '<div class="muted pad12">No matching items.</div>';
      $$('.pick', m.el).forEach((b) => (b.onclick = () => { m.close(); onPick(r.items[+b.dataset.i]); }));
    }, 350);
    $('#pkQ', m.el).oninput = search;
    if ($('#pkSchool', m.el)) $('#pkSchool', m.el).onchange = search;
    $('#pkScan', m.el).onclick = () => T.openScanner(async (code) => {
      try { const r = await api('getResource', { id: code.replace(/^TALA:/i, '') }); m.close(); onPick(r.resource); } catch (e) { T.toast(e.message, 'err'); }
    });
  }
  function chooseType(x) {
    const m = T.modal({
      title: 'What do you want to record?',
      body: `<div class="hint-box"><b>${esc(x.Title)}</b> · ${fmt(x.Available)} available · ${fmt(x.OnLoan)} on loan · ${fmt(x.Unserviceable)} unserviceable</div>
        <div class="type-grid">${T.TXN_MAIN.map((k) => `<button class="type-card" data-k="${k}"><span class="pill ${T.TXN[k].cls}">${T.TXN[k].label}</span><span class="t-sub">${T.TXN[k].hint}</span></button>`).join('')}</div>`,
      foot: '<button class="btn" data-close>Cancel</button>'
    });
    $$('[data-k]', m.el).forEach((b) => (b.onclick = () => { m.close(); T.txnForm(b.dataset.k, x, T.route); }));
  }

  /* -------- transaction form -------- */
  T.txnForm = function (type, x, done) {
    const st = S.settings, today = T.today();
    const loan = type === 'Borrow' || type === 'Issue';
    const maxQ = type === 'Receive' ? 99999 : type === 'Dispose' ? x.Unserviceable + x.Available : x.Available;
    const m = T.modal({
      title: `${T.TXN[type].label} · ${x.Title}`,
      body: `<div class="hint-box">${T.TXN[type].hint}. <b>${fmt(x.Available)}</b> available${type === 'Dispose' ? `, <b>${fmt(x.Unserviceable)}</b> unserviceable` : ''}.</div>
      <form class="fgrid" id="txForm" autocomplete="off">
        <label>Quantity *<input name="Quantity" type="number" min="1" ${type === 'Receive' ? '' : `max="${maxQ}"`} required value="${type === 'Dispose' ? Math.min(maxQ, x.Unserviceable) || 1 : 1}"></label>
        <label>Date *<input name="TxnDate" type="date" required value="${today}" max="${today}"></label>
        ${loan ? `<label>Recipient *<input name="Recipient" required maxlength="80" placeholder="Name or LRN / section / office"></label>
          <label>Recipient type<select name="RecipientType">${T.opts(st.recipientTypes, type === 'Issue' ? 'Learner' : 'Teacher')}</select></label>
          <label>Due date ${type === 'Issue' ? '(e.g., end of school year)' : ''}<input name="DueDate" type="date" min="${today}" value="${type === 'Borrow' ? T.addDays(today, T.CFG.LOAN_DAYS || 14) : ''}"></label>` : ''}
        ${type === 'Transfer' ? `<label class="full">Receiving school *<select name="ToSchoolID" required>${T.schoolOpts('', 'Select school…', (s) => s.SchoolID !== x.SchoolID)}</select></label>` : ''}
        <label>${type === 'Receive' ? 'Delivery receipt / reference no.' : type === 'Transfer' ? 'Transfer document no. (e.g., PTR)' : 'Reference no.'}<input name="Reference"></label>
        <label class="full">${type === 'Dispose' ? 'Reason for disposal / write-off *' : 'Remarks'}<input name="Remarks" ${type === 'Dispose' ? 'required placeholder="e.g., Damaged beyond repair; lost; condemned per inspection"' : ''}></label>
      </form>
      ${type === 'Transfer' ? '<div class="tiny muted">The copies are deducted here and added to the receiving school\'s inventory right away (a new record is created there if it doesn\'t hold this item yet).</div>' : ''}
      ${type === 'Dispose' ? '<div class="tiny muted">Unserviceable copies are disposed first. Disposal is recorded permanently in the transaction history and the audit trail.</div>' : ''}`,
      foot: `<button class="btn" data-close>Cancel</button><button class="btn primary" id="txSave">Record ${T.TXN[type].label.toLowerCase()}</button>`
    });
    $('#txSave', m.el).onclick = (e) => {
      const f = $('#txForm', m.el);
      if (!f.reportValidity()) return;
      const data = { ...Object.fromEntries(new FormData(f).entries()), TxnType: type, ResourceID: x.ResourceID };
      T.busy(e.currentTarget, async () => {
        try { await api('saveTransaction', data); T.toast(`${T.TXN[type].label} recorded`, 'ok'); m.close(); done && done(); }
        catch (err) { T.toast(err.message, 'err'); }
      });
    };
  };

  T.returnForm = function (t, done) {
    const m = T.modal({
      title: 'Record return · ' + t.Title,
      body: `<div class="hint-box"><b>${esc(t.Recipient)}</b> has <b>${t.Outstanding}</b> outstanding (${T.txnLabel(t.TxnType).toLowerCase()} on ${T.dateStr(t.TxnDate)}${t.DueDate ? ', due ' + T.dateStr(t.DueDate) : ''}).</div>
        <form class="fgrid" id="retForm">
          <label>Number returned<input name="ReturnedQty" type="number" min="0" max="${t.Outstanding}" value="${t.Outstanding}"></label>
          <label>…of which damaged<input name="DamagedQty" type="number" min="0" value="0"></label>
          <label>Lost / not returned<input name="LostQty" type="number" min="0" max="${t.Outstanding}" value="0"></label>
          <label>Return date<input name="ReturnDate" type="date" value="${T.today()}" max="${T.today()}"></label>
          <label class="full">Remarks<input name="Remarks"></label>
        </form><div class="tiny muted">Damaged copies become unserviceable. Lost copies are removed from the total quantity. A partial return keeps the transaction open.</div>`,
      foot: '<button class="btn" data-close>Cancel</button><button class="btn primary" id="retSave">Record return</button>'
    });
    $('#retSave', m.el).onclick = (e) => {
      const f = $('#retForm', m.el);
      if (!f.reportValidity()) return;
      T.busy(e.currentTarget, async () => {
        try { await api('returnTransaction', { TxnID: t.TxnID, ...Object.fromEntries(new FormData(f).entries()) }); T.toast('Return recorded', 'ok'); m.close(); done && done(); }
        catch (err) { T.toast(err.message, 'err'); }
      });
    };
  };

  /* ================================ QR INVENTORY =============================== */
  async function viewQR(params) {
    const admin = T.isAdmin(), st = S.settings;
    const f = { school: admin ? params.school || '' : S.user.schoolId, category: params.category || '', type: params.type || '', grade: params.grade || '' };
    T.header('QR Inventory', 'Scan labels during inventory, and print 2 × 2 in QR labels');
    $('#view').innerHTML = `
      <div class="grid g2">
        <div class="card scan-card">
          <div class="scan-hero">${icon('qr')}</div>
          <h3 class="center" style="justify-content:center">Inventory check</h3>
          <p class="sub center">For the inventory team: scan each item's QR label one after another. TALA shows the item's details, and you mark it <b>In order</b>, <b>Damaged</b> or <b>For disposal</b>.</p>
          <button class="btn primary block" id="icStart">${icon('camera')} Start inventory check</button>
          <div class="inline mt12"><input id="qrId" placeholder="…or type an item ID (e.g., TALA-1A2B3C4D5E)" class="mono"><button class="btn" id="qrGo">Open</button></div>
        </div>
        <div class="card">
          <h3>Print QR labels · 2 × 2 in</h3><p class="sub">One QR code per registered item, sized 2 × 2 inches, 15 per A4 sheet. Stick it on the item, its box or the shelf.</p>
          <form class="fgrid mt12" id="lblForm">
            ${admin ? `<label class="full">School *<select name="school" required>${T.schoolOpts(f.school, 'Select school…')}</select></label>` : ''}
            <label>Category<select name="category">${T.opts(st.categories, f.category, 'All')}</select></label>
            <label>Type<select name="type">${T.opts(st.resourceTypes, f.type, 'All')}</select></label>
            <label>Grade level<select name="grade">${T.opts(st.gradeLevels, f.grade, 'All')}</select></label>
            <label>Labels per item<select name="copies"><option value="1">1 label per item</option><option value="qty">1 per copy (max 50 per item)</option></select></label>
          </form>
          <button class="btn accent mt12" id="lblGo">${icon('print')} Generate labels</button>
        </div>
      </div>
      <div id="lblPreview"></div>`;
    const openId = (code) => T.openResource(String(code).trim().replace(/^TALA:/i, ''));
    $('#icStart').onclick = () => T.inventoryCheck();
    $('#qrGo').onclick = () => { const v = $('#qrId').value.trim(); if (v) openId(v); };
    $('#qrId').onkeydown = (e) => { if (e.key === 'Enter') $('#qrGo').click(); };
    $('#lblGo').onclick = (e) => {
      const fm = $('#lblForm');
      if (!fm.reportValidity()) return;
      T.busy(e.currentTarget, async () => {
        const r = await api('listResources', { schoolId: admin ? fm.school.value : S.user.schoolId, category: fm.category.value, type: fm.type.value, grade: fm.grade.value, pageSize: 0, sort: 'title' });
        if (!r.items.length) return T.toast('No items match.', 'err');
        let items = r.items;
        if (fm.copies.value === 'qty') items = items.flatMap((x) => { const n = Math.min(50, Math.max(1, x.Quantity)); return Array.from({ length: n }, (_, i) => ({ ...x, _n: i + 1, _of: n })); });
        $('#lblPreview').innerHTML = `<div class="card"><div class="card-head"><div><h3>${fmt(items.length)} labels · ${Math.ceil(items.length / 15)} A4 sheet${items.length > 15 ? 's' : ''}</h3><div class="sub">Print at 100% / "Actual size" so each label is exactly 2 × 2 inches. Cut along the dashed lines.</div></div><button class="btn primary" id="lblPrint">${icon('print')} Print labels</button></div><div class="labels-preview">${labelsHTML(items.slice(0, 12))}</div>${items.length > 12 ? `<div class="tiny muted mt8">Preview shows 12 of ${fmt(items.length)}.</div>` : ''}</div>`;
        $('#lblPrint').onclick = () => T.printLabels(items);
      });
    };
    if (params.check) T.inventoryCheck();
  }

  /* ------------------------- inventory check session ------------------------- */
  T.inventoryCheck = function () {
    const tally = new Map();   // ResourceID → {title, school, status, qty, remarks, at}
    let scanner = null, paused = false, current = null, lastCode = '', lastAt = 0;
    const m = T.modal({
      title: 'Inventory check', size: 'wide',
      body: `<div class="ic-layout">
          <div class="ic-cam">
            <div id="icReader" class="scanner"></div>
            <div class="tiny muted" id="icMsg">Point the camera at a TALA QR label.</div>
            <div class="inline"><input id="icId" placeholder="Type item ID…" class="mono"><button class="btn sm" id="icGo">Open</button></div>
          </div>
          <div class="ic-side">
            <div id="icCard" class="ic-card"><div class="ic-empty">${icon('qr')}<span>Scan a label to see the item here.</span></div></div>
            <div class="flex-between"><span class="section-lbl">This session</span><span class="pills" id="icCount"></span></div>
            <div id="icTally" class="ic-tally"><div class="muted tiny">No items checked yet.</div></div>
          </div>
        </div>`,
      foot: `<button class="btn" id="icExport">${icon('excel')} Export checklist</button><button class="btn primary" data-close>Finish</button>`,
      onClose: async () => { try { if (scanner && scanner.isScanning) await scanner.stop(); } catch (e) { } }
    });
    const el = (s) => $(s, m.el);
    const STATUS = { ok: ['In order', 'ok'], damage: ['Damaged', 'bad'], disposal: ['For disposal', 'warn'], repair: ['Repaired', 'ok'], unflag: ['Disposal flag removed', ''], seen: ['Viewed', 'info'] };
    const drawTally = () => {
      const rows = [...tally.values()].reverse();
      el('#icTally').innerHTML = rows.length ? rows.map((r) => `<button class="ic-row" data-id="${esc(r.id)}"><span class="t-title">${esc(r.title)}</span><span class="pill ${STATUS[r.status][1]}">${STATUS[r.status][0]}${r.qty ? ' · ' + r.qty : ''}</span></button>`).join('') : '<div class="muted tiny">No items checked yet.</div>';
      const c = { ok: 0, damage: 0, disposal: 0 }; rows.forEach((r) => { if (c[r.status] !== undefined) c[r.status]++; });
      el('#icCount').innerHTML = `<span class="pill">${rows.length} scanned</span><span class="pill ok">${c.ok} OK</span><span class="pill bad">${c.damage} damaged</span><span class="pill warn">${c.disposal} disposal</span>`;
      $$('.ic-row', m.el).forEach((b) => (b.onclick = () => show(b.dataset.id)));
    };
    const layout = () => el('.ic-layout');
    const resume = () => { current = null; layout().classList.remove('has-item'); try { if (scanner && paused) { scanner.resume(); paused = false; } } catch (e) { } el('#icMsg').textContent = 'Ready. Scan the next label.'; };
    const stockChips = (x) => `<div class="ic-stock">
        <div><span>Total</span><b>${fmt(x.Quantity)}</b></div><div><span>Serviceable</span><b>${fmt(x.Serviceable)}</b></div>
        <div><span>Unserviceable</span><b class="${x.Unserviceable ? 'c-red' : ''}">${fmt(x.Unserviceable)}</b></div><div><span>On loan</span><b>${fmt(x.OnLoan)}</b></div>
        <div class="${x.ForDisposal ? 'flag' : ''}"><span>For disposal</span><b>${fmt(x.ForDisposal)}</b></div></div>`;
    async function show(id) {
      id = String(id).trim().replace(/^TALA:/i, '');
      if (!id) return;
      el('#icCard').innerHTML = '<div class="loading"><div class="spinner"></div></div>';
      let x;
      try { x = (await api('getResource', { id })).resource; }
      catch (e) { el('#icCard').innerHTML = `<div class="ic-empty bad">${icon('alert')}<span>${esc(e.message)}</span><button class="btn sm" id="icNext">Scan next</button></div>`; el('#icNext').onclick = resume; return; }
      current = x;
      layout().classList.add('has-item');
      const prev = tally.get(x.ResourceID);
      if (!prev) tally.set(x.ResourceID, { id: x.ResourceID, title: x.Title, school: x.SchoolName, status: 'seen', qty: 0, remarks: '', at: new Date().toISOString() });
      drawTally();
      el('#icCard').innerHTML = `
        <div class="ic-head">${x.ImageIDs[0] ? T.imgTag(x.ImageIDs[0], 'ic-photo', 300) : `<div class="ic-photo ph">${icon('box')}</div>`}
          <div style="min-width:0"><div class="ic-title">${esc(x.Title)}</div>
          <div class="t-sub">${esc(x.ResourceType)}${x.GradeLevel ? ' · ' + esc(x.GradeLevel) : ''}${x.LearningArea ? ' · ' + esc(x.LearningArea) : ''}</div>
          <div class="t-sub"><span class="mono">${esc(x.ResourceID)}</span> · ${esc(x.SchoolName)}</div>
          <div class="t-sub">${esc(x.Location || 'No location recorded')} · last check ${x.LastVerified ? T.dateStr(x.LastVerified) : '<b class="c-red">never</b>'}</div></div></div>
        ${prev && prev.status !== 'seen' ? `<div class="warn-box">Already marked <b>${STATUS[prev.status][0]}</b> in this session.</div>` : ''}
        ${stockChips(x)}
        <div class="ic-actions">
          <button class="btn ok-btn" data-a="ok">${icon('check')} In order</button>
          <button class="btn danger" data-a="damage">${icon('alert')} Damaged</button>
          <button class="btn warn-btn" data-a="disposal">${icon('trash')} For disposal</button>
          <button class="btn" data-a="more">${icon('eye')} Details</button>
        </div>
        <div class="ic-more">${x.Unserviceable - x.ForDisposal > 0 ? `<button class="btn sm" data-a="repair">Mark repaired</button>` : ''}${x.ForDisposal ? `<button class="btn sm" data-a="unflag">Remove from disposal list</button>` : ''}<button class="btn sm" data-a="count">${icon('clip')} Physical count</button><button class="btn sm" data-a="label">${icon('print')} Print 2×2 label</button><button class="btn sm primary mr0" data-a="next">Scan next →</button></div>`;
      $$('[data-a]', el('#icCard')).forEach((b) => (b.onclick = () => act(b.dataset.a, x)));
      if (window.innerWidth < 760) el('#icCard').scrollIntoView({ block: 'start', behavior: 'smooth' });
    }
    async function act(a, x) {
      if (a === 'next') return resume();
      if (a === 'more') return T.openResource(x.ResourceID);
      if (a === 'label') return T.printItemLabels(x);
      if (a === 'count') return T.countForm(x, () => show(x.ResourceID));
      const record = (status, qty, remarks) => { tally.set(x.ResourceID, { id: x.ResourceID, title: x.Title, school: x.SchoolName, status, qty, remarks, at: new Date().toISOString() }); drawTally(); };
      if (a === 'ok') {
        try { await api('markCondition', { ResourceID: x.ResourceID, action: 'ok' }); record('ok', 0, ''); T.toast('Marked in order', 'ok'); if (navigator.vibrate) navigator.vibrate(40); resume(); el('#icCard').innerHTML = `<div class="ic-empty ok">${icon('check')}<span><b>${esc(x.Title)}</b> is in order. Scan the next label.</span></div>`; }
        catch (e) { T.toast(e.message, 'err'); }
        return;
      }
      T.conditionForm(a, x, (res) => { record(a, res.qty, res.remarks); show(x.ResourceID); });
    }
    el('#icExport').onclick = () => {
      const rows = [...tally.values()];
      if (!rows.length) return T.toast('Nothing checked yet.');
      T.exportXLSX(`TALA_Inventory_Check_${T.today()}.xlsx`, [{ name: 'Inventory check', headerRows: T.LETTERHEAD_ROWS.length + 3, rows: [...T.LETTERHEAD_ROWS, [], ['INVENTORY CHECK · ' + T.dateTime(new Date()) + ' · by ' + (S.user.fullName || S.user.username)], [], ['Item ID', 'Title', 'School', 'Result', 'Quantity', 'Remarks', 'Time']].concat(rows.map((r) => [r.id, r.title, r.school, STATUS[r.status][0], r.qty || '', r.remarks, T.dateTime(r.at)])) }]);
    };
    el('#icGo').onclick = () => { const v = el('#icId').value.trim(); if (v) { el('#icId').value = ''; show(v); } };
    el('#icId').onkeydown = (e) => { if (e.key === 'Enter') el('#icGo').click(); };
    if (!window.Html5Qrcode) { el('#icMsg').textContent = 'Scanner library failed to load. Type item IDs instead.'; return; }
    scanner = new Html5Qrcode('icReader', { verbose: false });
    scanner.start({ facingMode: 'environment' }, { fps: 10, qrbox: (w, h) => { const s = Math.max(120, Math.min(w, h) * 0.7); return { width: s, height: s }; } }, (text) => {
      if (current) return;                                   // a card is open: finish it first
      if (text === lastCode && Date.now() - lastAt < 2500) return; // ignore the same label held in view
      lastCode = text; lastAt = Date.now();
      if (!/^TALA:/i.test(text)) { el('#icMsg').innerHTML = '<b>That is not a TALA label.</b> Scan the QR printed by TALA.'; return; }
      try { scanner.pause(true); paused = true; } catch (e) { }
      if (navigator.vibrate) navigator.vibrate(60);
      el('#icMsg').textContent = 'Label read. Mark the item, then press "Scan next".';
      show(text);
    }, () => { }).catch(() => { el('#icMsg').innerHTML = '<b>Camera not available.</b> Allow camera access, or type item IDs below.'; });
  };

  /* 2 × 2 inch QR labels (3 columns × 5 rows = 15 per A4 sheet). The QR holds "TALA:<Item ID>". */
  function labelsHTML(items) {
    return `<div class="labels">${items.map((x) => `<div class="label">
      <div class="label-top"><img src="assets/img/tala-logo.png" alt=""><span>TALA · ${esc(T.CFG.DIVISION_SHORT || 'SDO Agusan del Norte')}</span></div>
      <div class="label-qr">${T.qrSvg(T.qrText(x.ResourceID), 4)}</div>
      <div class="label-title">${esc(x.Title)}</div>
      <div class="label-id">${esc(x.ResourceID)}${x._n ? ` · ${x._n}/${x._of}` : ''}</div>
      <div class="label-school">${esc(x.SchoolName || T.schoolName(x.SchoolID))}${x.PropertyNo ? ` · PN ${esc(x.PropertyNo)}` : ''}</div>
    </div>`).join('')}</div>`;
  }
  T.labelsHTML = labelsHTML;
  /** Ask how many 2×2 labels to print for one item (1, or one per copy). */
  T.printItemLabels = function (x) {
    if (!x.Quantity || x.Quantity <= 1) return T.printLabels([x]);
    const m = T.modal({
      title: 'Print QR label (2 × 2 in)',
      body: `<div class="center">${labelsHTML([x])}</div>
        <label>How many labels?<select id="lblCount"><option value="1">1 label (for the shelf / box)</option><option value="all">${Math.min(x.Quantity, 150)} labels, one per copy</option></select></label>
        <div class="tiny muted">15 labels fit on one A4 sheet. Print at 100% scale ("Actual size") so each label is exactly 2 × 2 inches.</div>`,
      foot: `<button class="btn" data-close>Cancel</button><button class="btn primary" id="lblPrintGo">${icon('print')} Print</button>`
    });
    $('#lblPrintGo', m.el).onclick = () => {
      const all = $('#lblCount', m.el).value === 'all';
      const n = all ? Math.min(x.Quantity, 150) : 1;
      m.close();
      T.printLabels(all ? Array.from({ length: n }, (_, i) => ({ ...x, _n: i + 1, _of: n })) : [x]);
    };
  };
  T.printLabels = (items) => T.printHTML(labelsHTML(items), 'labels');

  T.register('transactions', viewTransactions);
  T.register('qr', viewQR);
})();
