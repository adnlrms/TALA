/* TALA · dashboard.js — Dashboard (inventory overview, statistics, alerts) */
(() => {
  'use strict';
  const T = window.TALA, S = T.S, $ = T.$, esc = T.esc, fmt = T.fmt, pct = T.pct, icon = T.icon;

  async function viewDashboard(params) {
    const admin = T.isAdmin();
    const district = admin ? params.district || '' : '';
    T.header('Dashboard', admin ? (district ? `District: ${district}` : `${T.CFG.DIVISION} · inventory overview`) : (S.school ? S.school.SchoolName : ''),
      (admin ? `<select id="dashDistrict" class="sel-compact">${T.opts(T.districts(), district, 'All districts')}</select>` : '') +
      `<button class="btn" id="dashRefresh" title="Refresh">${icon('refresh')}<span class="lbl">Refresh</span></button><a class="btn" href="#/reports" title="Reports">${icon('report')}<span class="lbl">Reports</span></a>`);
    if ($('#dashDistrict')) $('#dashDistrict').onchange = (e) => T.setHash('dashboard', { district: e.target.value });
    $('#dashRefresh').onclick = () => { S.dashFresh = true; T.route(); };

    const fresh = !!S.dashFresh; S.dashFresh = false;
    const d = await T.api('getDashboard', { district, fresh });
    if (admin) $('#pageSub').textContent += ` · as of ${new Date(d.generatedAt).toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' })} (updates every 3 min; Refresh for latest)`;
    const t = d.totals, target = T.CFG.TARGET_RATIO || 1;
    const svcPct = pct(t.serviceable, t.copies);
    const kpi = (lbl, val, hint, c, bar) => `<div class="kpi" style="--c:${c}"><div class="lbl">${lbl}</div><div class="val">${val}</div>${bar !== undefined ? `<div class="bar-track"><div class="bar-fill" style="width:${bar}%"></div></div>` : ''}<div class="hint">${hint}</div></div>`;
    const kpis = [];
    if (admin) kpis.push(kpi('Schools reporting', `${fmt(t.reporting)}<small>/${fmt(t.schools)}</small>`, `${pct(t.reporting, t.schools)}% have encoded inventory`, 'var(--teal)', pct(t.reporting, t.schools)));
    kpis.push(kpi('Items / titles', fmt(t.titles), 'distinct inventory records', 'var(--blue)'));
    kpis.push(kpi('Total quantity', fmt(t.copies), `${fmt(t.available)} available now`, 'var(--gold)'));
    kpis.push(kpi('Serviceable', svcPct + '%', `${fmt(t.unserviceable)} unserviceable`, svcPct >= 80 ? 'var(--green)' : 'var(--red)', svcPct));
    kpis.push(kpi('On loan / issued', fmt(t.onLoan), `${fmt(t.openLoans)} open transactions`, '#5b8def'));
    kpis.push(kpi('Resources per learner', t.ratio == null ? '—' : t.ratio.toFixed(2), `${fmt(t.enrollment)} learners · target ${target}`, '#a07cc6'));

    const alerts = [];
    if (t.overdue) alerts.push(`<a class="alert bad" href="#/transactions?status=overdue">${icon('alert')}<span><b>${fmt(t.overdue)}</b> overdue loan${t.overdue > 1 ? 's' : ''}</span></a>`);
    const fd = Math.min(t.forDisposal || 0, t.unserviceable || 0), toRepair = (t.unserviceable || 0) - fd;
    if (toRepair > 0) alerts.push(`<a class="alert warn" href="#/inventory?condition=unserviceable">${icon('alert')}<span><b>${fmt(toRepair)}</b> unserviceable cop${toRepair > 1 ? 'ies' : 'y'} awaiting repair or a disposal decision</span></a>`);
    if (t.forDisposal) alerts.push(`<a class="alert warn" href="#/inventory?condition=fordisposal">${icon('trash')}<span><b>${fmt(t.forDisposal)}</b> cop${t.forDisposal > 1 ? 'ies' : 'y'} marked for disposal</span></a>`);
    if (t.unverified) alerts.push(`<a class="alert info" href="#/inventory?condition=unverified">${icon('clip')}<span><b>${fmt(t.unverified)}</b> item${t.unverified > 1 ? 's' : ''} not physically counted in ${d.verifyDays} days</span></a>`);
    if (admin && t.schools - t.reporting > 0) alerts.push(`<a class="alert bad" href="#/reports?r=compliance">${icon('school')}<span><b>${fmt(t.schools - t.reporting)}</b> school${t.schools - t.reporting > 1 ? 's' : ''} not yet reporting</span></a>`);
    if (admin && t.schools - t.withCoords > 0) alerts.push(`<a class="alert info" href="#/schools?coords=missing">${icon('map')}<span><b>${fmt(t.schools - t.withCoords)}</b> school${t.schools - t.withCoords > 1 ? 's' : ''} without map coordinates</span></a>`);
    if (!admin && S.school && (S.school.Latitude === '' || !S.school.Enrollment)) alerts.push(`<a class="alert warn" href="#/myschool">${icon('school')}<span>Complete your school profile (${S.school.Latitude === '' ? 'map location' : ''}${S.school.Latitude === '' && !S.school.Enrollment ? ', ' : ''}${!S.school.Enrollment ? 'enrollment' : ''})</span></a>`);
    if (!alerts.length) alerts.push(`<div class="alert ok">${icon('check')}<span>No alerts. Everything is accounted for.</span></div>`);

    const empty = t.titles === 0;
    const tx = d.txn30 || {};
    $('#view').innerHTML = `
      <div class="kpis">${kpis.join('')}</div>
      <div class="card"><div class="card-head"><div><h3>Alerts</h3><div class="sub">Items that need attention</div></div></div><div class="alerts">${alerts.join('')}</div></div>
      ${empty ? `<div class="card empty"><b>No inventory encoded yet</b>${admin ? 'Once schools start encoding their learning resources and equipment, charts will appear here.' : 'Start by adding your first learning resource or equipment.'}<div style="margin-top:14px"><a class="btn primary" href="#/inventory?add=1">${icon('plus')} Add an item</a></div></div>` : `
      <div class="grid g-7-5">
        <div class="card"><div class="card-head"><div><h3>Quantity by resource type</h3><div class="sub">Total copies / units on hand</div></div></div><div class="chart-box tall"><canvas id="cType"></canvas></div></div>
        <div class="card"><div class="card-head"><div><h3>By category</h3><div class="sub">Learning resources and equipment</div></div></div><div class="chart-box"><canvas id="cCat"></canvas></div></div>
      </div>
      <div class="grid g3">
        <div class="card"><div class="card-head"><div><h3>Condition</h3></div></div><div class="chart-box sm"><canvas id="cCond"></canvas></div>
          <div class="list mt8"><div class="list-item"><span>Available</span><b>${fmt(t.available)}</b></div><div class="list-item"><span>On loan / issued</span><b>${fmt(t.onLoan)}</b></div><div class="list-item"><span>Unserviceable</span><b class="c-red">${fmt(t.unserviceable)}</b></div>${t.forDisposal ? `<div class="list-item"><span>&nbsp;&nbsp;of which for disposal</span><b class="c-red">${fmt(t.forDisposal)}</b></div>` : ''}</div></div>
        <div class="card"><div class="card-head"><div><h3>Source / funding</h3></div></div><div class="chart-box"><canvas id="cSource"></canvas></div></div>
        <div class="card"><div class="card-head"><div><h3>Transactions · last 30 days</h3></div><a class="btn sm" href="#/transactions">View</a></div>
          <div class="list">${Object.keys(T.TXN).map((k) => `<div class="list-item"><span><span class="pill ${T.TXN[k].cls}">${T.TXN[k].label}</span></span><b>${fmt(tx[k] || 0)}</b></div>`).join('')}</div>
          ${d.overdueList.length ? `<div class="sub mt12"><b class="c-red">Overdue</b></div><div class="list">${d.overdueList.slice(0, 4).map((o) => `<div class="list-item"><span>${esc(o.title)}<div class="t-sub">${esc(o.recipient)}${admin ? ' · ' + esc(o.school) : ''}</div></span><span class="pill bad">due ${T.dateStr(o.due)}</span></div>`).join('')}</div>` : ''}</div>
      </div>
      <div class="grid g2">
        <div class="card"><div class="card-head"><div><h3>Quantity by learning area</h3></div></div><div class="chart-box tall"><canvas id="cArea"></canvas></div></div>
        <div class="card"><div class="card-head"><div><h3>Quantity by grade level</h3></div></div><div class="chart-box tall"><canvas id="cGrade"></canvas></div></div>
      </div>
      <div class="card"><div class="card-head"><div><h3>Coverage: grade level × learning area</h3><div class="sub">Copies on hand. Red cells show where nothing is recorded.</div></div></div><div class="scroll-x" id="heat"></div></div>`}
      ${admin ? `
      <div class="card"><div class="card-head"><div><h3>By district</h3><div class="sub">Reporting status and resources per learner. Tap a district to filter.</div></div><a class="btn sm" href="#/reports?r=division">${icon('report')} Full report</a></div>
        <div class="table-wrap"><table class="resp"><thead><tr><th>District</th><th class="num">Schools</th><th>Reporting</th><th class="num">Quantity</th><th class="num">On loan</th><th class="num">Learners</th><th class="num">Per learner</th></tr></thead><tbody>
        ${d.byDistrict.map((x) => { const r = x.enrollment ? x.serviceable / x.enrollment : null; return `<tr><td data-l="District" class="t-title"><a href="#/dashboard?district=${encodeURIComponent(x.district === 'Unassigned' ? '' : x.district)}">${esc(x.district)}</a></td><td data-l="Schools" class="num">${x.schools}</td><td data-l="Reporting" style="min-width:140px"><div class="tiny">${x.reporting} of ${x.schools} (${pct(x.reporting, x.schools)}%)</div><div class="bar-track"><div class="bar-fill" style="width:${pct(x.reporting, x.schools)}%"></div></div></td><td data-l="Quantity" class="num">${fmt(x.copies)}</td><td data-l="On loan" class="num">${fmt(x.onLoan)}</td><td data-l="Learners" class="num">${fmt(x.enrollment)}</td><td data-l="Per learner" class="num">${r == null ? '—' : `<span class="pill ${r >= target ? 'ok' : 'warn'}">${r.toFixed(2)}</span>`}</td></tr>`; }).join('') || '<tr><td colspan="7" class="empty">No schools yet</td></tr>'}
        </tbody></table></div></div>
      <div class="grid g3">
        <div class="card"><h3>Not yet reporting <span class="pill bad">${d.schools.filter((s) => !s.titles).length}</span></h3><div class="sub">Schools with no inventory encoded</div>
          <div class="list mt8 scroll-y">${d.schools.filter((s) => !s.titles).map((s) => `<div class="list-item"><span>${esc(s.name)}<div class="t-sub">${esc(s.district)}</div></span><span class="mono muted">${esc(s.id)}</span></div>`).join('') || '<div class="muted pad12">All schools are reporting.</div>'}</div></div>
        <div class="card"><h3>Lowest resources per learner</h3><div class="sub">Reporting schools below target (${target})</div>
          <div class="list mt8 scroll-y">${d.schools.filter((s) => s.titles && s.ratio != null && s.ratio < target).sort((a, b) => a.ratio - b.ratio).slice(0, 25).map((s) => `<div class="list-item"><span><a href="#/inventory?school=${encodeURIComponent(s.id)}">${esc(s.name)}</a><div class="t-sub">${fmt(s.serviceable)} usable · ${fmt(s.enrollment)} learners</div></span><span class="pill warn">${s.ratio.toFixed(2)}</span></div>`).join('') || '<div class="muted pad12">No reporting school is below target.</div>'}</div></div>
        <div class="card"><h3>Recently added</h3><div class="sub">Latest inventory entries</div>
          <div class="list mt8">${d.recent.map((r) => `<div class="list-item"><span><span class="t-title">${esc(r.title)}</span><div class="t-sub">${esc(r.school)} · ${esc(r.type)}</div></span><span class="muted tiny nowrap">${T.dateStr(r.at)}</span></div>`).join('') || '<div class="muted pad12">Nothing yet.</div>'}</div></div>
      </div>` : `
      <div class="card"><h3>Recently added</h3><div class="list mt8">${d.recent.map((r) => `<div class="list-item"><span><span class="t-title">${esc(r.title)}</span><div class="t-sub">${esc(r.type)} · ${fmt(r.qty)}</div></span><span class="muted tiny nowrap">${T.dateStr(r.at)}</span></div>`).join('') || '<div class="muted pad12">Nothing yet.</div>'}</div></div>`}`;
    if (empty) return;

    const sorted = (o) => T.entriesOf(o).sort((a, b) => b[1] - a[1]);
    T.barChart($('#cType'), sorted(d.byType), { horizontal: true, color: '#0d3b8e' });
    T.donut($('#cCat'), sorted(d.byCategory));
    T.donut($('#cCond'), [['Available', t.available], ['On loan', t.onLoan], ['Unserviceable', t.unserviceable]], ['#2f8a4c', '#5b8def', '#d6262f']);
    T.donut($('#cSource'), sorted(d.bySource));
    T.barChart($('#cArea'), sorted(d.byArea), { horizontal: true, color: '#2a8c86' });
    const gk = T.orderBy(Object.keys(d.byGrade), S.settings.gradeLevels || []);
    T.barChart($('#cGrade'), gk.map((k) => [k.replace('Grade ', 'G').replace('Kindergarten', 'K'), d.byGrade[k].copies]), { color: '#f2b705' });
    T.renderHeat($('#heat'), d.matrix);
  }

  T.renderHeat = function (el, m, forPrint) {
    const grades = T.orderBy(Object.keys(m), S.settings.gradeLevels || []);
    const areaSet = new Set(); grades.forEach((g) => Object.keys(m[g]).forEach((a) => areaSet.add(a)));
    const areas = T.orderBy(Array.from(areaSet), S.settings.learningAreas || []);
    let max = 0; grades.forEach((g) => areas.forEach((a) => { max = Math.max(max, m[g][a] || 0); }));
    const color = (v) => { if (!v) return ''; const k = Math.sqrt(v / max); return `background:rgba(31,91,208,${(0.12 + k * 0.88).toFixed(2)});color:${k > 0.45 ? '#fff' : 'inherit'}`; };
    const html = `<table class="heat"><thead><tr><th></th>${areas.map((a) => `<th class="rot"><div>${esc(a)}</div></th>`).join('')}</tr></thead><tbody>
      ${grades.map((g) => `<tr><th class="gl">${esc(g)}</th>${areas.map((a) => `<td class="${m[g][a] ? '' : 'h0'}" style="${color(m[g][a])}" title="${esc(g)} · ${esc(a)}: ${fmt(m[g][a] || 0)}">${m[g][a] ? (m[g][a] >= 10000 ? Math.round(m[g][a] / 1000) + 'k' : fmt(m[g][a])) : '–'}</td>`).join('')}</tr>`).join('')}
    </tbody></table>`;
    if (forPrint) return html;
    el.innerHTML = grades.length ? html : '<div class="muted pad12">No data.</div>';
  };

  T.register('dashboard', viewDashboard);
})();
