/* TALA · reports.js — Inventory Reports (consolidated reports & accountability records) */
(() => {
  'use strict';
  const T = window.TALA, S = T.S, $ = T.$, $$ = T.$$, esc = T.esc, fmt = T.fmt, icon = T.icon, api = T.api;
  const ratio = (s, e) => (e ? (s / e).toFixed(2) : '—');

  /* ---------- small builders ---------- */
  function tbl(head, rows, { num = [], total = null, cls = '' } = {}) {
    const n = (i) => (num.includes(i) ? ' class="num"' : '');
    return `<table class="rp-table ${cls}"><thead><tr>${head.map((h, i) => `<th${n(i)}>${esc(h)}</th>`).join('')}</tr></thead><tbody>
      ${rows.map((r) => `<tr>${r.map((c, i) => `<td${n(i)}>${typeof c === 'number' ? fmt(c) : esc(c ?? '')}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${head.length}" class="center muted">No records.</td></tr>`}
      </tbody>${total ? `<tfoot><tr>${total.map((c, i) => `<td${n(i)}>${typeof c === 'number' ? fmt(c) : esc(c ?? '')}</td>`).join('')}</tr></tfoot>` : ''}</table>`;
  }
  const kpiRow = (pairs) => `<div class="rp-kpis">${pairs.map(([l, v]) => `<div><span>${esc(l)}</span><b>${v}</b></div>`).join('')}</div>`;
  const sum = (a, k) => a.reduce((s, x) => s + (Number(typeof k === 'function' ? k(x) : x[k]) || 0), 0);
  function signatures(level, school) {
    const sg = (S.settings.signatories || {});
    const box = (lbl, name, pos) => `<div class="sig"><div class="sig-lbl">${lbl}</div><div class="sig-name">${esc(name || '')}&nbsp;</div><div class="sig-pos">${esc(pos || '')}</div></div>`;
    if (level === 'school') {
      return `<div class="sigs">${box('Prepared by:', S.user.role === 'school' ? S.user.fullName : '', 'Property Custodian / LR Coordinator')}${box('Noted by:', school && school.SchoolHead, 'School Head')}${box('Validated by:', sg.reviewedBy && sg.reviewedBy.name, (sg.reviewedBy && sg.reviewedBy.position) || 'Division LRMS')}</div>`;
    }
    return `<div class="sigs">${box('Prepared by:', sg.preparedBy && sg.preparedBy.name, sg.preparedBy && sg.preparedBy.position)}${box('Reviewed by:', sg.reviewedBy && sg.reviewedBy.name, sg.reviewedBy && sg.reviewedBy.position)}${box('Approved by:', sg.approvedBy && sg.approvedBy.name, sg.approvedBy && sg.approvedBy.position)}</div>`;
  }
  const scopeLabel = (p) => (p.school ? T.schoolName(p.school) : p.district ? `District of ${p.district}` : T.CFG.DIVISION);
  const periodLabel = (p) => (p.from || p.to ? `Period: ${p.from ? T.dateStr(p.from) : 'start'} to ${p.to ? T.dateStr(p.to) : 'present'}` : 'All dates');
  const asOf = () => `As of ${T.dateStr(T.today())}`;
  const itemRow = (x, i) => [i + 1, x.ResourceID, x.Title, x.ResourceType, [x.LearningArea, x.GradeLevel].filter(Boolean).join(' · '), x.ISBN || x.PropertyNo || '', x.Source || '', x.YearAcquired || '', x.Quantity, x.Serviceable, x.Unserviceable, x.OnLoan, x.Location || ''];
  const ITEM_HEAD = ['#', 'Item ID', 'Title / Description', 'Type', 'Area · Grade', 'ISBN / Prop. No.', 'Source', 'Year', 'Qty', 'Serv.', 'Unserv.', 'On loan', 'Location'];

  /* ---------- report definitions ---------- */
  const REPORTS = [
    {
      id: 'division', name: 'Division Inventory Summary', admin: true, desc: 'Consolidated totals per district, with category and type breakdowns.', params: [],
      async build() {
        const d = await api('getDashboard', { fresh: true });
        const t = d.totals, rows = d.byDistrict.map((x) => [x.district, x.schools, x.reporting, x.titles, x.copies, x.serviceable, x.unserviceable, x.onLoan, x.enrollment, ratio(x.serviceable, x.enrollment)]);
        const cats = T.entriesOf(d.byCategory).sort((a, b) => b[1] - a[1]).map(([k]) => [k, d.byCategory[k].titles, d.byCategory[k].copies]);
        const types = T.entriesOf(d.byType).sort((a, b) => b[1] - a[1]).map(([k]) => [k, d.byType[k].titles, d.byType[k].copies]);
        const H = ['District', 'Schools', 'Reporting', 'Items', 'Quantity', 'Serviceable', 'Unserviceable', 'On loan', 'Learners', 'Per learner'];
        const tot = ['TOTAL', t.schools, t.reporting, t.titles, t.copies, t.serviceable, t.unserviceable, t.onLoan, t.enrollment, ratio(t.serviceable, t.enrollment)];
        return {
          title: 'Division Learning Resource Inventory Summary', subtitle: asOf(), level: 'division', landscape: true,
          html: kpiRow([['Schools', fmt(t.schools)], ['Reporting', `${fmt(t.reporting)} (${T.pct(t.reporting, t.schools)}%)`], ['Items', fmt(t.titles)], ['Total quantity', fmt(t.copies)], ['Serviceable', `${T.pct(t.serviceable, t.copies)}%`], ['On loan', fmt(t.onLoan)], ['Per learner', ratio(t.serviceable, t.enrollment)]]) +
            '<h4>A. Summary by district</h4>' + tbl(H, rows, { num: [1, 2, 3, 4, 5, 6, 7, 8, 9], total: tot }) +
            `<div class="rp-2col"><div><h4>B. By category</h4>${tbl(['Category', 'Items', 'Quantity'], cats, { num: [1, 2] })}</div><div><h4>C. By resource type</h4>${tbl(['Type', 'Items', 'Quantity'], types, { num: [1, 2] })}</div></div>`,
          sheets: [{ name: 'By District', rows: [H, ...rows, tot] }, { name: 'By Category', rows: [['Category', 'Items', 'Quantity'], ...cats] }, { name: 'By Type', rows: [['Type', 'Items', 'Quantity'], ...types] }]
        };
      }
    },
    {
      id: 'district', name: 'District Inventory Report', admin: true, desc: 'Per-school inventory status for one district or all districts.', params: ['district'],
      async build(p) {
        const d = await api('getDashboard', { district: p.district, fresh: true });
        const H = ['School ID', 'School', 'District', 'Learners', 'Items', 'Quantity', 'Serviceable', 'Unserviceable', 'On loan', 'Overdue', 'Per learner', 'Last update'];
        const rows = d.schools.map((s) => [s.id, s.name, s.district, s.enrollment, s.titles, s.copies, s.serviceable, s.unserviceable, s.onLoan, s.overdue, s.ratio == null ? '—' : s.ratio.toFixed(2), s.lastUpdate ? T.dateStr(s.lastUpdate) : 'Not reporting']);
        const t = d.totals;
        const tot = ['', 'TOTAL', '', t.enrollment, t.titles, t.copies, t.serviceable, t.unserviceable, t.onLoan, t.overdue, ratio(t.serviceable, t.enrollment), ''];
        return {
          title: 'District Learning Resource Inventory Report', subtitle: `${p.district ? 'District: ' + p.district : 'All districts'} · ${asOf()}`, level: 'division', landscape: true,
          html: kpiRow([['Schools', fmt(t.schools)], ['Reporting', `${fmt(t.reporting)}`], ['Items', fmt(t.titles)], ['Quantity', fmt(t.copies)], ['Unserviceable', fmt(t.unserviceable)], ['Overdue loans', fmt(t.overdue)]]) + tbl(H, rows, { num: [3, 4, 5, 6, 7, 8, 9, 10], total: tot }),
          sheets: [{ name: 'Schools', rows: [H, ...rows, tot] }]
        };
      }
    },
    {
      id: 'school', name: 'School Inventory Report', desc: 'Complete itemized inventory of a school, grouped by category, with signatories.', params: ['school'],
      async build(p) {
        const sid = p.school;
        if (!sid) throw new Error('Select a school.');
        const [r, d] = await Promise.all([api('listResources', { schoolId: sid, pageSize: 0, sort: 'title' }), api('getDashboard', T.isAdmin() ? { schoolId: sid, fresh: true } : {})]);
        const sch = T.isAdmin() ? S.schools.find((s) => s.SchoolID === sid) : S.school;
        const t = d.totals;
        const groups = {};
        r.items.forEach((x) => { (groups[x.Category || 'Uncategorized'] = groups[x.Category || 'Uncategorized'] || []).push(x); });
        const order = T.orderBy(Object.keys(groups), S.settings.categories || []);
        let html = `<div class="rp-info"><div><span>School</span><b>${esc(sch ? sch.SchoolName : sid)}</b></div><div><span>School ID</span><b>${esc(sid)}</b></div><div><span>District</span><b>${esc(sch ? sch.District : '')}</b></div><div><span>Learners</span><b>${fmt(sch ? sch.Enrollment : 0)}</b></div></div>` +
          kpiRow([['Items', fmt(t.titles)], ['Total quantity', fmt(t.copies)], ['Serviceable', fmt(t.serviceable)], ['Unserviceable', fmt(t.unserviceable)], ['On loan', fmt(t.onLoan)], ['Per learner', ratio(t.serviceable, t.enrollment)]]);
        const allRows = [];
        order.forEach((c, gi) => {
          const items = groups[c]; const rows = items.map(itemRow);
          allRows.push(...items.map((x, i) => [c, ...itemRow(x, i).slice(1)]));
          html += `<h4>${String.fromCharCode(65 + gi)}. ${esc(c)} <span class="muted">(${items.length} items)</span></h4>` + tbl(ITEM_HEAD, rows, { num: [0, 8, 9, 10, 11], total: ['', '', 'Subtotal', '', '', '', '', '', sum(items, 'Quantity'), sum(items, 'Serviceable'), sum(items, 'Unserviceable'), sum(items, 'OnLoan'), ''], cls: 'small' });
        });
        if (!order.length) html += '<p class="muted">No inventory recorded.</p>';
        return { title: 'School Learning Resource Inventory Report', subtitle: `${sch ? sch.SchoolName : sid} · ${asOf()}`, level: 'school', school: sch, landscape: true, html, sheets: [{ name: 'Inventory', rows: [['Category', ...ITEM_HEAD.slice(1)], ...allRows] }] };
      }
    },
    {
      id: 'count', name: 'Physical Count Sheet', desc: 'Printable worksheet for the annual physical inventory, with blank columns for actual counts.', params: ['school'],
      async build(p) {
        if (!p.school) throw new Error('Select a school.');
        const r = await api('listResources', { schoolId: p.school, pageSize: 0, sort: 'title' });
        const sch = T.isAdmin() ? S.schools.find((s) => s.SchoolID === p.school) : S.school;
        const H = ['#', 'Item ID', 'Title / Description', 'Type · Grade', 'Location', 'Per record', 'On loan', 'Counted: serviceable', 'Counted: unserviceable', 'Remarks'];
        const rows = r.items.map((x, i) => [i + 1, x.ResourceID, x.Title, [x.ResourceType, x.GradeLevel].filter(Boolean).join(' · '), x.Location || '', x.Quantity, x.OnLoan, '', '', '']);
        return { title: 'Physical Inventory Count Sheet', subtitle: `${sch ? sch.SchoolName : p.school} · Date of count: ____________________`, level: 'school', school: sch, landscape: true, html: '<p class="tiny">Count the items physically present. Record the results in TALA through <b>QR Inventory → Physical count</b>.</p>' + tbl(H, rows, { num: [0, 5, 6], cls: 'small count' }), sheets: [{ name: 'Count Sheet', rows: [H, ...rows] }] };
      }
    },
    {
      id: 'coverage', name: 'Coverage by Grade & Learning Area', desc: 'Matrix of copies per grade level and learning area, showing gaps.', params: ['district', 'school'],
      async build(p) {
        const d = await api('getDashboard', T.isAdmin() ? { district: p.district, schoolId: p.school, fresh: true } : {});
        const m = d.matrix;
        const grades = T.orderBy(Object.keys(m), S.settings.gradeLevels || []);
        const areas = T.orderBy([...new Set(grades.flatMap((g) => Object.keys(m[g])))], S.settings.learningAreas || []);
        const rows = grades.map((g) => [g, ...areas.map((a) => m[g][a] || 0), sum(areas, (a) => m[g][a] || 0)]);
        const H = ['Grade level', ...areas, 'Total'];
        return { title: 'Learning Resource Coverage by Grade Level and Learning Area', subtitle: `${scopeLabel(p)} · ${asOf()}`, level: p.school && !T.isAdmin() ? 'school' : 'division', landscape: true, html: `<p class="tiny">Figures are total copies on hand. Shaded cells with “–” show where no resources are recorded.</p><div class="rp-heat">${T.renderHeat(null, m, true)}</div>`, sheets: [{ name: 'Coverage', rows: [H, ...rows] }] };
      }
    },
    {
      id: 'condition', name: 'Unserviceable & For Disposal', desc: 'Items with unserviceable copies, for repair, replacement or disposal.', params: ['district', 'school'],
      async build(p) {
        const r = await api('listResources', { condition: 'unserviceable', district: p.district, schoolId: p.school, pageSize: 0, sort: 'school' });
        const H = ['#', 'School', 'Item ID', 'Title', 'Type', 'Grade', 'Total', 'Serviceable', 'Unserviceable', 'For disposal', '% Unserv.', 'Remarks'];
        r.items.sort((a, b) => (b.ForDisposal || 0) - (a.ForDisposal || 0));
        const rows = r.items.map((x, i) => [i + 1, x.SchoolName, x.ResourceID, x.Title, x.ResourceType, x.GradeLevel, x.Quantity, x.Serviceable, x.Unserviceable, x.ForDisposal || 0, T.pct(x.Unserviceable, x.Quantity) + '%', x.Remarks]);
        const tot = ['', 'TOTAL', '', '', '', '', sum(r.items, 'Quantity'), sum(r.items, 'Serviceable'), sum(r.items, 'Unserviceable'), sum(r.items, 'ForDisposal'), '', ''];
        return { title: 'Report on Unserviceable Learning Resources and Equipment', subtitle: `${scopeLabel(p)} · ${asOf()}`, level: T.isAdmin() ? 'division' : 'school', landscape: true, html: kpiRow([['Items', fmt(r.items.length)], ['Unserviceable copies', fmt(sum(r.items, 'Unserviceable'))], ['Marked for disposal', fmt(sum(r.items, 'ForDisposal'))]]) + tbl(H, rows, { num: [0, 6, 7, 8, 9, 10], total: tot, cls: 'small' }), sheets: [{ name: 'Unserviceable', rows: [H, ...rows, tot] }] };
      }
    },
    {
      id: 'transactions', name: 'Issuance, Borrowing & Transfers', desc: 'All movements within a period: issuance, borrowing, returns, transfers, receipts and disposals.', params: ['district', 'school', 'dates', 'type'],
      async build(p) {
        const r = await api('listTransactions', { district: p.district, schoolId: p.school, from: p.from, to: p.to, type: p.type, pageSize: 0 });
        const H = ['Date', 'Txn ID', 'Type', 'School', 'Item', 'Qty', 'Recipient / To', 'Reference', 'Status', 'Returned', 'Lost'];
        const rows = r.items.map((t) => [t.TxnDate, t.TxnID, T.txnLabel(t.TxnType), t.SchoolName, t.Title, t.Quantity, t.TxnType === 'Transfer' ? t.ToSchoolName : t.Recipient, t.Reference, t.Status, t.ReturnedQty, t.LostQty]);
        const by = Object.keys(T.TXN).map((k) => [T.TXN[k].label, r.items.filter((t) => t.TxnType === k).length, sum(r.items.filter((t) => t.TxnType === k), 'Quantity')]);
        return { title: 'Report on Issuance, Borrowing and Transfer of Learning Resources', subtitle: `${scopeLabel(p)} · ${periodLabel(p)}`, level: T.isAdmin() ? 'division' : 'school', landscape: true,
          html: '<h4>A. Summary</h4>' + tbl(['Transaction type', 'Transactions', 'Quantity'], by, { num: [1, 2] }) + '<h4>B. Details</h4>' + tbl(H, rows, { num: [5, 9, 10], cls: 'small' }),
          sheets: [{ name: 'Summary', rows: [['Type', 'Transactions', 'Quantity'], ...by] }, { name: 'Transactions', rows: [H, ...rows] }] };
      }
    },
    {
      id: 'loans', name: 'Outstanding & Overdue Loans', desc: 'Accountability list of items still with borrowers and recipients.', params: ['district', 'school'],
      async build(p) {
        const r = await api('listTransactions', { district: p.district, schoolId: p.school, status: 'open', pageSize: 0 });
        const H = ['School', 'Item', 'Type', 'Recipient', 'Recipient type', 'Date', 'Due', 'Outstanding', 'Status'];
        const rows = r.items.map((t) => [t.SchoolName, t.Title, T.txnLabel(t.TxnType), t.Recipient, t.RecipientType, t.TxnDate, t.DueDate || '—', t.Outstanding, t.Overdue ? 'OVERDUE' : t.Status]);
        return { title: 'Report on Outstanding and Overdue Borrowed / Issued Learning Resources', subtitle: `${scopeLabel(p)} · ${asOf()}`, level: T.isAdmin() ? 'division' : 'school', landscape: true,
          html: kpiRow([['Open transactions', fmt(r.items.length)], ['Copies outstanding', fmt(sum(r.items, 'Outstanding'))], ['Overdue', fmt(r.items.filter((t) => t.Overdue).length)]]) + tbl(H, rows, { num: [7], cls: 'small' }), sheets: [{ name: 'Outstanding', rows: [H, ...rows] }] };
      }
    },
    {
      id: 'compliance', name: 'Reporting & Data Compliance', admin: true, desc: 'Which schools have encoded, counted and mapped their inventory.', params: ['district'],
      async build(p) {
        const d = await api('getDashboard', { district: p.district, fresh: true });
        const H = ['School ID', 'School', 'District', 'Reporting', 'Items', 'Last update', 'Last physical count', 'Items due for count', 'Enrollment set', 'Map location'];
        const rows = d.schools.map((s) => [s.id, s.name, s.district, s.titles ? 'Yes' : 'NO', s.titles, s.lastUpdate ? T.dateStr(s.lastUpdate) : '—', s.lastVerified ? T.dateStr(s.lastVerified) : 'Never', s.unverified, s.enrollment ? 'Yes' : 'NO', s.lat !== '' && s.lat != null ? 'Yes' : 'NO']);
        const t = d.totals;
        return { title: 'Learning Resource Inventory Reporting Compliance', subtitle: `${p.district ? 'District: ' + p.district : 'All districts'} · ${asOf()}`, level: 'division', landscape: true,
          html: kpiRow([['Schools', fmt(t.schools)], ['Reporting', `${fmt(t.reporting)} (${T.pct(t.reporting, t.schools)}%)`], ['Mapped', fmt(t.withCoords)], ['Items due for count', fmt(t.unverified)]]) + tbl(H, rows, { num: [4, 7], cls: 'small' }), sheets: [{ name: 'Compliance', rows: [H, ...rows] }] };
      }
    }
  ];

  /* ---------- view ---------- */
  async function viewReports(params) {
    const admin = T.isAdmin();
    const list = REPORTS.filter((r) => admin || !r.admin);
    const sel = list.find((r) => r.id === params.r) || list[0];
    T.header('Inventory Reports', admin ? 'Consolidated reports for all districts and schools' : 'Reports and accountability records for your school');
    $('#view').innerHTML = `
      <div class="rp-layout">
        <div class="rp-menu">${list.map((r) => `<button class="rp-item ${r === sel ? 'on' : ''}" data-id="${r.id}"><b>${esc(r.name)}</b><span>${esc(r.desc)}</span></button>`).join('')}</div>
        <div class="rp-main">
          <div class="card"><h3>${esc(sel.name)}</h3><div class="sub">${esc(sel.desc)}</div>
            <form class="toolbar mt12" id="rpForm">
              ${admin && sel.params.includes('district') ? `<select name="district" id="rpDist">${T.opts(T.districts(), params.district || '', 'All districts')}</select>` : ''}
              ${admin && sel.params.includes('school') ? `<select name="school" id="rpSchool">${T.schoolOpts(params.school || '', sel.id === 'school' || sel.id === 'count' ? 'Select school…' : 'All schools in scope', (s) => !params.district || s.District === params.district)}</select>` : ''}
              ${sel.params.includes('dates') ? `<label class="lbl-inline">From<input type="date" name="from" value="${esc(params.from || '')}"></label><label class="lbl-inline">To<input type="date" name="to" value="${esc(params.to || '')}"></label>` : ''}
              ${sel.params.includes('type') ? `<select name="type"><option value="">All transaction types</option>${Object.keys(T.TXN).map((k) => `<option value="${k}">${T.TXN[k].label}</option>`).join('')}</select>` : ''}
              <button class="btn primary" type="submit">${icon('report')} Generate report</button>
            </form></div>
          <div id="rpOut"></div>
        </div>
      </div>`;
    $$('.rp-item').forEach((b) => (b.onclick = () => T.setHash('reports', { r: b.dataset.id })));
    if ($('#rpDist') && $('#rpSchool')) $('#rpDist').onchange = (e) => { const v = e.target.value; $('#rpSchool').innerHTML = T.schoolOpts('', sel.id === 'school' || sel.id === 'count' ? 'Select school…' : 'All schools in scope', (s) => !v || s.District === v); };
    $('#rpForm').onsubmit = (e) => {
      e.preventDefault();
      const p = Object.fromEntries(new FormData(e.target).entries());
      if (!admin) { p.school = S.user.schoolId; p.district = ''; }
      generate(sel, p, e.submitter || $('#rpForm button'));
    };
    if (!admin && !sel.params.some((x) => x === 'dates')) generate(sel, { school: S.user.schoolId });
  }

  async function generate(def, p, btn) {
    const out = $('#rpOut');
    out.innerHTML = '<div class="loading"><div class="spinner"></div></div>';
    const run = async () => {
      try {
        const r = await def.build(p);
        const paper = T.paper(`${T.reportHead(r.title, r.subtitle)}<div class="rp-body">${r.html}</div>${signatures(r.level, r.school)}<div class="rp-foot">TALA · ${esc(T.CFG.APP_FULL)} · ${esc(T.CFG.TAGLINE)}</div>`, r.landscape);
        out.innerHTML = `<div class="card rp-actions"><div><b>${esc(r.title)}</b><div class="sub">${esc(r.subtitle || '')}</div></div><div class="btn-row"><button class="btn primary" id="rpPrint">${icon('print')} Print / Save as PDF</button><button class="btn" id="rpXls">${icon('excel')} Excel</button></div></div><div class="paper-wrap">${paper}</div>`;
        $('#rpPrint').onclick = () => T.printHTML(paper, r.landscape ? 'report-land' : 'report');
        // Excel copies carry the same letterhead lines, report title and date above each table
        const head = [...T.LETTERHEAD_ROWS, [], [r.title.toUpperCase()], [r.subtitle || ''], ['Generated ' + T.dateTime(new Date())], []];
        $('#rpXls').onclick = () => T.exportXLSX(`TALA_${def.id}_${(p.school || p.district || 'division').replace(/\W+/g, '_')}_${T.today()}.xlsx`, r.sheets.map((s) => ({ name: s.name, rows: head.concat(s.rows), headerRows: head.length })));
      } catch (e) { out.innerHTML = `<div class="card empty"><b>Could not generate the report</b>${esc(e.message)}</div>`; }
    };
    if (btn) await T.busy(btn, run); else await run();
  }

  T.register('reports', viewReports);
})();
