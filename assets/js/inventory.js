/* TALA · inventory.js — Resource Registry, School Inventory, item details, physical count */
(() => {
  'use strict';
  const T = window.TALA, S = T.S, $ = T.$, $$ = T.$$, esc = T.esc, fmt = T.fmt, icon = T.icon, api = T.api;
  const PAGE = 25;

  async function registryCache(force) {
    if (!S.registry || force) S.registry = (await api('listRegistry')).items;
    return S.registry;
  }
  T.registryCache = registryCache;

  /* ============================ RESOURCE REGISTRY ============================ */
  async function viewRegistry(params) {
    const admin = T.isAdmin();
    const f = { q: params.q || '', category: params.category || '', type: params.type || '', area: params.area || '', grade: params.grade || '', digital: params.digital || '', archived: params.archived || '' };
    T.header('Resource Registry', 'Division masterlist of learning resources and equipment',
      (admin ? `<button class="btn accent" id="regAdd">${icon('plus')}<span class="lbl">Add to registry</span></button>` : '') + `<button class="btn" id="regExp">${icon('download')}<span class="lbl">Export</span></button>`);
    const st = S.settings;
    $('#view').innerHTML = `
      <div class="toolbar">
        <input class="grow" id="rQ" placeholder="Search title, ISBN, publisher, catalog ID…" value="${esc(f.q)}">
        <select id="rCat">${T.opts(st.categories, f.category, 'All categories')}</select>
        <select id="rType">${T.opts(st.resourceTypes, f.type, 'All types')}</select>
        <select id="rArea">${T.opts(st.learningAreas, f.area, 'All learning areas')}</select>
        <select id="rGrade">${T.opts(st.gradeLevels, f.grade, 'All grade levels')}</select>
        <select id="rDig"><option value="">All entries</option><option value="1" ${f.digital ? 'selected' : ''}>Digital resource directory</option></select>
        ${admin ? `<label class="check tiny"><input type="checkbox" id="rArch" ${f.archived ? 'checked' : ''}> Show archived</label>` : ''}
      </div><div id="regBody"><div class="loading"><div class="spinner"></div></div></div>`;
    const go = (p) => T.setHash('registry', { ...f, ...p });
    $('#rQ').oninput = T.debounce((e) => go({ q: e.target.value.trim() }), 500);
    $('#rCat').onchange = (e) => go({ category: e.target.value });
    $('#rType').onchange = (e) => go({ type: e.target.value });
    $('#rArea').onchange = (e) => go({ area: e.target.value });
    $('#rGrade').onchange = (e) => go({ grade: e.target.value });
    $('#rDig').onchange = (e) => go({ digital: e.target.value });
    if ($('#rArch')) $('#rArch').onchange = (e) => go({ archived: e.target.checked ? '1' : '' });
    if ($('#regAdd')) $('#regAdd').onclick = () => registryForm(null);
    const r = await api('listRegistry', { q: f.q, category: f.category, type: f.type, area: f.area, grade: f.grade, digital: !!f.digital, includeArchived: !!f.archived });
    $('#regExp').onclick = () => T.exportXLSX(`TALA_Resource_Registry_${T.today()}.xlsx`, [{ name: 'Registry', rows: [['Catalog ID', 'Title', 'Category', 'Type', 'Learning Area', 'Grade', 'Curriculum', 'ISBN', 'Publisher', 'Digital Link', 'Schools holding', 'Total copies', 'Status']].concat(r.items.map((x) => [x.CatalogID, x.Title, x.Category, x.ResourceType, x.LearningArea, x.GradeLevel, x.Curriculum, x.ISBN, x.Publisher, x.DigitalLink, x.schools, x.copies, x.Active ? 'Active' : 'Archived'])) }]);
    $('#regBody').innerHTML = r.items.length ? `<div class="table-wrap"><table class="resp"><thead><tr><th style="width:60px"></th><th>Resource</th><th>Category / Type</th><th>Area / Grade</th><th class="num">${admin ? 'Held by' : 'In my school'}</th><th></th></tr></thead><tbody>
      ${r.items.map((x, i) => `<tr data-i="${i}" class="${x.Active ? '' : 'archived'}">
        <td data-l="">${x.ImageIDs[0] ? T.imgTag(x.ImageIDs[0]) : `<div class="thumb ph">${icon('book')}</div>`}</td>
        <td data-l="Resource"><div class="t-title">${esc(x.Title)} ${x.Active ? '' : '<span class="pill">Archived</span>'}</div><div class="t-sub"><span class="mono">${esc(x.CatalogID)}</span>${x.ISBN ? ' · ISBN ' + esc(x.ISBN) : ''}${x.Publisher ? ' · ' + esc(x.Publisher) : ''}</div>${x.DigitalLink ? `<a class="pill info mt4" href="${esc(x.DigitalLink)}" target="_blank" rel="noopener">${icon('link')} Open digital copy</a>` : ''}</td>
        <td data-l="Category / Type">${esc(x.Category || '—')}<div class="t-sub">${esc(x.ResourceType)}</div></td>
        <td data-l="Area / Grade">${esc(x.LearningArea || '—')}<div class="t-sub">${esc(x.GradeLevel || '')}</div></td>
        <td data-l="${admin ? 'Held by' : 'In my school'}" class="num">${admin ? `${fmt(x.schools)} school${x.schools === 1 ? '' : 's'}<div class="t-sub">${fmt(x.copies)} copies</div>` : (x.copies ? `${fmt(x.copies)}` : '<span class="muted">—</span>')}</td>
        <td data-l=""><div class="row-actions"><button class="btn sm" data-act="add">${icon('plus')} Inventory</button>${admin ? `<button class="icon-btn" data-act="edit" title="Edit">${icon('edit')}</button><button class="icon-btn" data-act="del" title="Delete">${icon('trash')}</button>` : ''}</div></td></tr>`).join('')}
      </tbody></table></div><div class="pager"><span>${fmt(r.items.length)} registry entries</span></div>`
      : `<div class="card empty"><b>No registry entries</b>${admin ? 'Build the division masterlist so schools can pick items when encoding their inventory.' : 'The Division LRMS has not added matching entries yet.'}</div>`;
    $$('#regBody tr[data-i]').forEach((tr) => {
      const x = r.items[tr.dataset.i];
      tr.querySelector('[data-act=add]').onclick = () => T.resourceForm(null, { schoolId: admin ? '' : S.user.schoolId, catalog: x });
      const e = tr.querySelector('[data-act=edit]'); if (e) e.onclick = () => registryForm(x);
      const d = tr.querySelector('[data-act=del]');
      if (d) d.onclick = async () => {
        if (!(await T.confirmBox(`Delete <b>${esc(x.Title)}</b> from the registry? (Only possible when no school holds it. Otherwise, edit it and untick "Active" to archive.)`))) return;
        try { await api('deleteRegistry', { CatalogID: x.CatalogID }); S.registry = null; T.toast('Deleted', 'ok'); T.route(); } catch (err) { T.toast(err.message, 'err'); }
      };
      const im = tr.querySelector('img.thumb'); if (im) im.onclick = () => T.lightbox(im.src.replace(/sz=w\d+/, 'sz=w1600'));
    });
  }

  function registryForm(x) {
    const st = S.settings, isNew = !x;
    x = x || { Active: true, ImageIDs: [] };
    const m = T.modal({
      title: isNew ? 'Add to Resource Registry' : 'Edit registry entry', size: 'wide',
      body: `<form id="regForm" class="fgrid" autocomplete="off">
        <label class="full">Title *<input name="Title" required value="${esc(x.Title || '')}"></label>
        <label>Category<select name="Category">${T.opts(st.categories, x.Category, 'Select…')}</select></label>
        <label>Resource type *<select name="ResourceType" required>${T.opts(st.resourceTypes, x.ResourceType, 'Select…')}</select></label>
        <label>Learning area<select name="LearningArea">${T.opts(st.learningAreas, x.LearningArea, 'Select…')}</select></label>
        <label>Grade level<select name="GradeLevel">${T.opts(st.gradeLevels, x.GradeLevel, 'Select…')}</select></label>
        <label>Curriculum<select name="Curriculum">${T.opts(st.curricula, x.Curriculum, 'Select…')}</select></label>
        <label>ISBN / Code<input name="ISBN" value="${esc(x.ISBN || '')}" class="mono"></label>
        <label class="full">Publisher / Developer<input name="Publisher" value="${esc(x.Publisher || '')}"></label>
        <label class="full">Description<textarea name="Description" rows="3">${esc(x.Description || '')}</textarea></label>
        <label class="full">Digital copy link (for the digital learning resource directory)<input name="DigitalLink" type="url" placeholder="https://…" value="${esc(x.DigitalLink || '')}"></label>
        <div class="full section-lbl">Photo</div><div class="full" id="regPhotos"></div>
        ${isNew ? '' : `<label class="check full"><input type="checkbox" name="Active" ${x.Active ? 'checked' : ''}> Active (untick to archive)</label>`}
      </form>`,
      foot: `<button class="btn" data-close>Cancel</button><button class="btn primary" id="regSave">Save</button>`
    });
    const pf = T.photoField($('#regPhotos', m.el), x.ImageIDs, 2);
    $('#regSave', m.el).onclick = (e) => {
      const form = $('#regForm', m.el);
      if (!form.reportValidity()) return;
      const data = { ...Object.fromEntries(new FormData(form).entries()), CatalogID: x.CatalogID || '', ...pf.get() };
      if (!isNew) data.Active = form.Active.checked;
      T.busy(e.currentTarget, async () => {
        try { await api('saveRegistry', data); S.registry = null; T.toast('Registry saved', 'ok'); m.close(); T.route(); } catch (err) { T.toast(err.message, 'err'); }
      });
    };
  }

  /* ============================= SCHOOL INVENTORY ============================ */
  async function viewInventory(params) {
    const admin = T.isAdmin(), st = S.settings;
    const f = { district: params.district || '', school: admin ? params.school || '' : S.user.schoolId, category: params.category || '', type: params.type || '', area: params.area || '', grade: params.grade || '', q: params.q || '', condition: params.condition || '', sort: params.sort || 'updated', page: Number(params.page) || 1 };
    T.header('School Inventory', admin ? (f.school ? T.schoolName(f.school) : 'All schools') : (S.school ? S.school.SchoolName : ''),
      `<button class="btn accent" id="btnAdd">${icon('plus')}<span class="lbl">Add item</span></button><button class="btn" id="btnScanFind" title="Scan QR">${icon('qr')}<span class="lbl">Scan</span></button><button class="btn" id="btnExp">${icon('excel')}<span class="lbl">Excel</span></button>`);
    $('#view').innerHTML = `
      <div class="toolbar">
        <input class="grow" id="fQ" placeholder="Search title, ISBN, property no., ID…" value="${esc(f.q)}">
        ${admin ? `<select id="fDistrict">${T.opts(T.districts(), f.district, 'All districts')}</select>
        <select id="fSchool">${T.schoolOpts(f.school, 'All schools', (s) => !f.district || s.District === f.district)}</select>` : ''}
        <select id="fCat">${T.opts(st.categories, f.category, 'All categories')}</select>
        <select id="fType">${T.opts(st.resourceTypes, f.type, 'All types')}</select>
        <select id="fArea">${T.opts(st.learningAreas, f.area, 'All learning areas')}</select>
        <select id="fGrade">${T.opts(st.gradeLevels, f.grade, 'All grade levels')}</select>
        <select id="fCond"><option value="">Any status</option><option value="unserviceable" ${f.condition === 'unserviceable' ? 'selected' : ''}>Has unserviceable</option><option value="onloan" ${f.condition === 'onloan' ? 'selected' : ''}>Has items on loan</option><option value="fordisposal" ${f.condition === 'fordisposal' ? 'selected' : ''}>Marked for disposal</option><option value="unverified" ${f.condition === 'unverified' ? 'selected' : ''}>Not counted in ${365} days</option></select>
        <select id="fSort"><option value="updated">Recently updated</option><option value="title" ${f.sort === 'title' ? 'selected' : ''}>Title A–Z</option><option value="qty" ${f.sort === 'qty' ? 'selected' : ''}>Highest quantity</option>${admin ? `<option value="school" ${f.sort === 'school' ? 'selected' : ''}>School</option>` : ''}</select>
      </div>
      <div id="invBody"><div class="loading"><div class="spinner"></div></div></div>`;
    const go = (p) => T.setHash('inventory', { ...f, ...p, page: p.page || 1 });
    $('#fQ').oninput = T.debounce((e) => go({ q: e.target.value.trim() }), 500);
    if (admin) { $('#fDistrict').onchange = (e) => go({ district: e.target.value, school: '' }); $('#fSchool').onchange = (e) => go({ school: e.target.value }); }
    [['#fCat', 'category'], ['#fType', 'type'], ['#fArea', 'area'], ['#fGrade', 'grade'], ['#fCond', 'condition'], ['#fSort', 'sort']].forEach(([s, k]) => ($(s).onchange = (e) => go({ [k]: e.target.value })));
    $('#btnAdd').onclick = () => T.resourceForm(null, { schoolId: f.school });
    $('#btnScanFind').onclick = () => T.openScanner((code) => T.openResource(code.replace(/^TALA:/i, '')), 'Scan a TALA QR label');
    const filters = { schoolId: f.school, district: f.district, category: f.category, type: f.type, area: f.area, grade: f.grade, q: f.q, condition: f.condition, sort: f.sort };
    $('#btnExp').onclick = (e) => T.busy(e.currentTarget, async () => {
      const r = await api('listResources', { ...filters, pageSize: 0 });
      T.exportXLSX(`TALA_Inventory_${f.school || 'all'}_${T.today()}.xlsx`, [{ name: 'Inventory', rows: [T.ITEM_COLS.map((c) => c[1])].concat(r.items.map((x) => T.ITEM_COLS.map((c) => (typeof c[0] === 'function' ? c[0](x) : x[c[0]])))) }]);
      T.toast(`Exported ${fmt(r.items.length)} items`, 'ok');
    });
    if (params.add) { history.replaceState(null, '', location.hash.replace(/([?&])add=1&?/, '$1').replace(/[?&]$/, '')); T.resourceForm(null, { schoolId: f.school }); }

    const r = await api('listResources', { ...filters, page: f.page, pageSize: PAGE });
    const pages = Math.max(1, Math.ceil(r.total / PAGE));
    const showSchool = admin && !f.school;
    $('#invBody').innerHTML = r.total === 0 ? `<div class="card empty"><b>No items found</b>${f.q || f.type || f.area || f.grade || f.category || f.condition ? 'Try clearing some filters.' : 'Add your first learning resource or equipment. You can snap a photo, scan its barcode, or pick it from the Resource Registry.'}<div style="margin-top:14px"><button class="btn primary" id="emptyAdd">${icon('plus')} Add item</button></div></div>`
      : `<div class="table-wrap"><table class="resp"><thead><tr><th style="width:60px"></th><th>Item</th><th>Category / Type</th><th>Area / Grade</th>${showSchool ? '<th>School</th>' : ''}<th class="num">Qty</th><th class="num">Available</th><th>Status</th><th></th></tr></thead><tbody>
        ${r.items.map((x, i) => `<tr data-i="${i}" class="clickable">
          <td data-l="">${x.ImageIDs[0] ? T.imgTag(x.ImageIDs[0]) : `<div class="thumb ph">${icon('box')}</div>`}</td>
          <td data-l="Item"><div class="t-title">${esc(x.Title)}</div><div class="t-sub"><span class="mono">${esc(x.ResourceID)}</span>${x.ISBN ? ' · ' + esc(x.ISBN) : ''}${x.PropertyNo ? ' · PN ' + esc(x.PropertyNo) : ''}</div></td>
          <td data-l="Category / Type">${esc(x.Category || '—')}<div class="t-sub">${esc(x.ResourceType)}</div></td>
          <td data-l="Area / Grade">${esc(x.LearningArea || '—')}<div class="t-sub">${esc(x.GradeLevel || '')}</div></td>
          ${showSchool ? `<td data-l="School">${esc(x.SchoolName)}<div class="t-sub">${esc(x.District)}</div></td>` : ''}
          <td data-l="Quantity" class="num"><b>${fmt(x.Quantity)}</b> <span class="t-sub">${esc(x.Unit || '')}</span></td>
          <td data-l="Available" class="num">${fmt(x.Available)}</td>
          <td data-l="Status">${statusPills(x)}</td>
          <td data-l=""><div class="row-actions"><button class="icon-btn" data-act="view" title="Details">${icon('eye')}</button><button class="icon-btn" data-act="edit" title="Edit">${icon('edit')}</button></div></td></tr>`).join('')}
        </tbody></table></div>
        <div class="pager"><span>${fmt((f.page - 1) * PAGE + 1)}–${fmt((f.page - 1) * PAGE + r.items.length)} of <b>${fmt(r.total)}</b> items</span>
          <span class="pager-btns"><button class="btn sm" id="pPrev" ${f.page <= 1 ? 'disabled' : ''}>Previous</button><span>Page ${f.page} of ${pages}</span><button class="btn sm" id="pNext" ${f.page >= pages ? 'disabled' : ''}>Next</button></span></div>`;
    if ($('#emptyAdd')) $('#emptyAdd').onclick = () => T.resourceForm(null, { schoolId: f.school });
    if ($('#pPrev')) { $('#pPrev').onclick = () => go({ page: f.page - 1 }); $('#pNext').onclick = () => go({ page: f.page + 1 }); }
    $$('#invBody tr[data-i]').forEach((tr) => {
      const x = r.items[tr.dataset.i];
      tr.onclick = (e) => { if (e.target.closest('[data-act=edit]')) return; T.openResource(x.ResourceID); };
      tr.querySelector('[data-act=edit]').onclick = (e) => { e.stopPropagation(); T.resourceForm(x); };
    });
  }
  function statusPills(x) {
    const p = [];
    if (x.OnLoan) p.push(`<span class="pill info">${fmt(x.OnLoan)} on loan</span>`);
    if (x.ForDisposal) p.push(`<span class="pill warn">${fmt(x.ForDisposal)} for disposal</span>`);
    if (x.Unserviceable - (x.ForDisposal || 0) > 0) p.push(`<span class="pill bad">${fmt(x.Unserviceable - (x.ForDisposal || 0))} unserviceable</span>`);
    const lim = new Date(Date.now() - 365 * 864e5).toISOString();
    if (!x.LastVerified || String(x.LastVerified) < lim) p.push('<span class="pill warn">Count due</span>');
    if (!p.length) p.push('<span class="pill ok">Good</span>');
    return `<div class="pills">${p.join('')}</div>`;
  }
  T.statusPills = statusPills;
  T.ITEM_COLS = [['ResourceID', 'Item ID'], ['SchoolID', 'School ID'], ['SchoolName', 'School'], ['District', 'District'], ['Title', 'Title'], ['Category', 'Category'], ['ResourceType', 'Type'], ['LearningArea', 'Learning Area'], ['GradeLevel', 'Grade Level'], ['Curriculum', 'Curriculum'], ['ISBN', 'ISBN / Code'], ['PropertyNo', 'Property / Serial No.'], ['Publisher', 'Publisher'], ['Source', 'Source'], ['YearAcquired', 'Year Acquired'], ['Unit', 'Unit'], ['Quantity', 'Quantity'], ['Serviceable', 'Serviceable'], ['Unserviceable', 'Unserviceable'], ['OnLoan', 'On Loan'], ['ForDisposal', 'For Disposal'], ['Available', 'Available'], ['Location', 'Location'], ['Remarks', 'Remarks'], [(x) => (x.LastVerified ? String(x.LastVerified).slice(0, 10) : ''), 'Last Physical Count'], [(x) => String(x.UpdatedAt || '').slice(0, 10), 'Last Updated']];

  /* ================================ ITEM FORM ================================ */
  T.resourceForm = async function (x, opt = {}) {
    const st = S.settings, isNew = !x, admin = T.isAdmin();
    const cat = opt.catalog;
    x = x || { SchoolID: opt.schoolId || (admin ? '' : S.user.schoolId), Quantity: '', Serviceable: '', ImageIDs: [], Curriculum: 'MATATAG Curriculum', Unit: 'copy', Category: 'Print Learning Resource' };
    if (cat) Object.assign(x, { Title: cat.Title, Category: cat.Category, ResourceType: cat.ResourceType, LearningArea: cat.LearningArea, GradeLevel: cat.GradeLevel, Curriculum: cat.Curriculum, ISBN: cat.ISBN, Publisher: cat.Publisher, CatalogID: cat.CatalogID });
    const yr = new Date().getFullYear();
    const m = T.modal({
      title: isNew ? 'Add inventory item' : 'Edit inventory item', size: 'wide',
      body: `<form id="resForm" class="fgrid" autocomplete="off">
        ${admin ? `<label class="full">School *<select name="SchoolID" required ${isNew ? '' : 'disabled'}>${T.schoolOpts(x.SchoolID, 'Select school…')}</select></label>` : ''}
        <div class="full section-lbl">Photos &amp; identification</div>
        <div class="full" id="resPhotos"></div>
        <div class="full section-lbl">Details</div>
        <label class="full">Title / item name *<input name="Title" required list="dlReg" value="${esc(x.Title || '')}" placeholder="Type to search the Resource Registry, or enter a new title"><datalist id="dlReg"></datalist></label>
        <div class="full" id="catLink"></div>
        <label>Category<select name="Category">${T.opts(st.categories, x.Category, 'Select…')}</select></label>
        <label>Resource type *<select name="ResourceType" required>${T.opts(st.resourceTypes, x.ResourceType, 'Select…')}</select></label>
        <label>Learning area<select name="LearningArea">${T.opts(st.learningAreas, x.LearningArea, 'Select…')}</select></label>
        <label>Grade level<select name="GradeLevel">${T.opts(st.gradeLevels, x.GradeLevel, 'Select…')}</select></label>
        <label>Curriculum<select name="Curriculum">${T.opts(st.curricula, x.Curriculum, 'Select…')}</select></label>
        <label>ISBN / Barcode<div class="inline"><input name="ISBN" value="${esc(x.ISBN || '')}" class="mono"><button type="button" class="btn sm" id="btnLookup">Look up</button></div></label>
        <label>Property / Serial No. <span class="muted">(equipment)</span><input name="PropertyNo" value="${esc(x.PropertyNo || '')}" class="mono"></label>
        <label>Publisher / Brand<input name="Publisher" value="${esc(x.Publisher || '')}"></label>
        <label>Source / Funding<select name="Source">${T.opts(st.sources, x.Source, 'Select…')}</select></label>
        <label>Year acquired<input name="YearAcquired" type="number" min="1980" max="${yr + 1}" value="${esc(x.YearAcquired || '')}" placeholder="${yr}"></label>
        <div class="full section-lbl">Quantity &amp; condition</div>
        <label>Total quantity on hand *<input name="Quantity" type="number" min="0" required value="${esc(x.Quantity)}"></label>
        <label>Unit<select name="Unit">${T.opts(st.units, x.Unit)}</select></label>
        <label>Serviceable *<input name="Serviceable" type="number" min="0" required value="${esc(x.Serviceable)}"></label>
        <div class="hint-box" id="condHint"></div>
        <label>Storage location<input name="Location" value="${esc(x.Location || '')}" placeholder="e.g., Library, LR room, Grade 4 classroom"></label>
        <label>Remarks<input name="Remarks" value="${esc(x.Remarks || '')}"></label>
        <input type="hidden" name="CatalogID" value="${esc(x.CatalogID || '')}">
      </form>`,
      foot: `${!isNew ? `<span class="tiny muted mr-auto">ID ${esc(x.ResourceID)} · updated ${T.dateTime(x.UpdatedAt)}</span>` : ''}<button class="btn" data-close>Cancel</button><button class="btn primary" id="resSave">${isNew ? 'Save item' : 'Save changes'}</button>`
    });
    const form = $('#resForm', m.el);
    const pf = T.photoField($('#resPhotos', m.el), x.ImageIDs, 4);
    pf.extra.innerHTML = `<button type="button" class="btn sm" id="btnScan">${icon('scan')} Scan barcode / QR</button>`;
    $('#resPhotos', m.el).insertAdjacentHTML('beforeend', '<div class="tiny muted">Privacy: photograph the item only, with no learners, faces, names or other personal information (Data Privacy Act).</div>');
    const onLoan = x.OnLoan || 0;
    const cond = () => {
      const q = +form.Quantity.value || 0, s = +form.Serviceable.value || 0;
      $('#condHint', m.el).innerHTML = s > q ? '<b class="c-red">Serviceable cannot be more than the total.</b>' : s < onLoan ? `<b class="c-red">Serviceable cannot be below the ${onLoan} on loan.</b>` : `Unserviceable: <b>${fmt(Math.max(0, q - s))}</b>${onLoan ? ` · On loan: <b>${onLoan}</b>` : ''}`;
    };
    form.Quantity.oninput = () => { if (isNew && (form.Serviceable.value === '' || +form.Serviceable.value === +form.Serviceable.dataset.auto)) { form.Serviceable.value = form.Quantity.value; form.Serviceable.dataset.auto = form.Quantity.value; } cond(); };
    form.Serviceable.oninput = cond; cond();
    const linkBox = () => {
      const id = form.CatalogID.value;
      $('#catLink', m.el).innerHTML = id ? `<div class="hint-box flex-between"><span>${icon('book')} Linked to Resource Registry <span class="mono">${esc(id)}</span></span><button type="button" class="btn sm" id="unlink">Unlink</button></div>` : '';
      if (id) $('#unlink', m.el).onclick = () => { form.CatalogID.value = ''; linkBox(); };
    };
    linkBox();
    registryCache().then((reg) => {
      $('#dlReg', m.el).innerHTML = reg.map((r) => `<option value="${esc(r.Title)}">${esc([r.ResourceType, r.GradeLevel].filter(Boolean).join(' · '))}</option>`).join('');
      form.Title.addEventListener('change', () => {
        const hit = reg.find((r) => r.Title.toLowerCase() === form.Title.value.trim().toLowerCase());
        if (!hit) return;
        ['Category', 'ResourceType', 'LearningArea', 'GradeLevel', 'Curriculum', 'ISBN', 'Publisher'].forEach((k) => { if (hit[k]) { if (form[k].tagName === 'SELECT' && ![...form[k].options].some((o) => o.value === hit[k])) form[k].add(new Option(hit[k], hit[k])); form[k].value = hit[k]; } });
        form.CatalogID.value = hit.CatalogID; linkBox();
        T.toast('Details filled from the Resource Registry', 'ok');
      });
    }).catch(() => { });
    const lookup = async (code) => {
      const isbn = String(code || '').replace(/[^0-9Xx]/g, '');
      if (!(isbn.length === 10 || isbn.length === 13)) return;
      const reg = await registryCache().catch(() => []);
      const hit = reg.find((r) => String(r.ISBN).replace(/[^0-9Xx]/g, '') === isbn);
      if (hit) { form.Title.value = hit.Title; form.Title.dispatchEvent(new Event('change')); return; }
      try {
        const r = await fetch(`https://openlibrary.org/isbn/${isbn}.json`);
        if (!r.ok) throw 0;
        const b = await r.json();
        if (b.title && !form.Title.value) form.Title.value = b.title + (b.subtitle ? ': ' + b.subtitle : '');
        if (b.publishers && b.publishers[0] && !form.Publisher.value) form.Publisher.value = b.publishers[0];
        T.toast('Book details found and filled in', 'ok');
      } catch (e) { T.toast('No online record for this ISBN. Please type the details.'); }
    };
    $('#btnLookup', m.el).onclick = (e) => {
      const v = String(form.ISBN.value).replace(/[^0-9Xx]/g, '');
      if (!(v.length === 10 || v.length === 13)) return T.toast('Enter or scan a 10- or 13-digit ISBN first.', 'err');
      T.busy(e.currentTarget, () => lookup(v));
    };
    $('#btnScan', m.el).onclick = () => T.openScanner((code) => {
      if (/^TALA:/i.test(code)) return T.toast('That is a TALA item label. Use it from QR Inventory to open the item.', 'err');
      if (/^\d{9}[\dXx]$|^\d{13}$/.test(code)) { form.ISBN.value = code; lookup(code); } else { form.PropertyNo.value = code; }
      T.toast('Scanned: ' + code, 'ok');
    });
    $('#resSave', m.el).onclick = (e) => {
      if (!form.reportValidity()) return;
      if (+form.Serviceable.value > +form.Quantity.value) return T.toast('Serviceable cannot exceed the total.', 'err');
      if (+form.Serviceable.value < onLoan) return T.toast(`Serviceable cannot be below the ${onLoan} on loan.`, 'err');
      const data = { ...Object.fromEntries(new FormData(form).entries()), ResourceID: x.ResourceID || '', ...pf.get() };
      data.SchoolID = admin ? (isNew ? form.SchoolID.value : x.SchoolID) : S.user.schoolId;
      T.busy(e.currentTarget, async () => {
        try {
          const r = await api('saveResource', data); T.toast(isNew ? 'Item added' : 'Changes saved', 'ok'); m.close();
          if (opt.onSaved) opt.onSaved(r.resource); else T.route();
          if (isNew) labelPrompt(r.resource);
        }
        catch (err) { T.toast(err.message, 'err'); }
      });
    };
  };

  function labelPrompt(x) {
    const m = T.modal({
      title: 'Item registered · print its QR label?',
      body: `<div class="flex-between" style="align-items:flex-start;flex-wrap:nowrap;gap:16px"><div>${T.labelsHTML([x])}</div><div class="sub">This 2 × 2 in label identifies <b>${esc(x.Title)}</b>. During inventory, scanning it opens this item so the team can mark it in order, damaged or for disposal.</div></div>`,
      foot: `<button class="btn" data-close>Later</button><button class="btn primary" id="lpGo">${icon('print')} Print label</button>`
    });
    $('#lpGo', m.el).onclick = () => { m.close(); T.printItemLabels(x); };
  }

  /* ========================= DAMAGED / DISPOSAL / REPAIR ======================== */
  T.conditionForm = function (act, x, done) {
    const U = x.Unserviceable, F = x.ForDisposal || 0, A = x.Available;
    const cfg = {
      damage: { title: 'Report damaged copies', max: A, def: 1, hint: `Damaged copies move from serviceable to <b>unserviceable</b>. ${fmt(A)} serviceable on hand.`, need: true, ph: 'e.g., Torn pages, water damage, missing cover', btn: 'Mark damaged', cls: 'danger' },
      disposal: { title: 'Mark copies for disposal', max: U - F + A, def: Math.max(1, U - F), hint: `Flagged copies appear on the <b>Unserviceable & For Disposal</b> report for approval. Nothing is removed until a Disposal transaction is recorded. ${fmt(U - F)} unserviceable not yet flagged${A ? `, plus ${fmt(A)} serviceable (those become unserviceable)` : ''}.`, need: true, ph: 'e.g., Beyond repair; obsolete edition; condemned', btn: 'Mark for disposal', cls: 'accent' },
      repair: { title: 'Mark copies repaired', max: U - F, def: U - F, hint: `Repaired copies return to <b>serviceable</b>. ${fmt(U - F)} unserviceable (not flagged for disposal).`, need: false, ph: 'e.g., Rebound', btn: 'Mark repaired', cls: 'primary' },
      unflag: { title: 'Remove from disposal list', max: F, def: F, hint: `${fmt(F)} copies are flagged for disposal. Removed copies stay unserviceable.`, need: false, ph: 'Reason', btn: 'Remove flag', cls: 'primary' }
    }[act];
    if (!cfg) return;
    if (cfg.max < 1) return T.toast('There are no copies available for that action.', 'err');
    const m = T.modal({
      title: `${cfg.title} · ${x.Title}`,
      body: `<div class="hint-box">${cfg.hint}</div>
        <form class="fgrid" id="cfForm"><label>Number of copies<input name="Quantity" type="number" min="1" max="${cfg.max}" required value="${Math.min(cfg.def || 1, cfg.max)}"></label>
        <label class="full">${cfg.need ? 'Remarks / reason *' : 'Remarks'}<input name="Remarks" maxlength="300" ${cfg.need ? 'required' : ''} placeholder="${esc(cfg.ph)}"></label></form>`,
      foot: `<button class="btn" data-close>Cancel</button><button class="btn ${cfg.cls}" id="cfGo">${esc(cfg.btn)}</button>`
    });
    $('#cfGo', m.el).onclick = (e) => {
      const f = $('#cfForm', m.el);
      if (!f.reportValidity()) return;
      T.busy(e.currentTarget, async () => {
        try {
          const r = await api('markCondition', { ResourceID: x.ResourceID, action: act, Quantity: f.Quantity.value, Remarks: f.Remarks.value });
          T.toast(`${cfg.btn}: ${f.Quantity.value}`, 'ok'); m.close(); done && done({ qty: +f.Quantity.value, remarks: f.Remarks.value, resource: r.resource });
        } catch (err) { T.toast(err.message, 'err'); }
      });
    };
  };

  /* =============================== ITEM DETAILS ============================== */
  T.openResource = async function (id) {
    let r;
    try { r = await api('getResource', { id }); } catch (e) { return T.toast(e.message, 'err'); }
    const x = r.resource, tx = r.transactions;
    const lim = new Date(Date.now() - 365 * 864e5).toISOString();
    const m = T.modal({
      title: x.Title, size: 'wide',
      body: `<div class="detail">
        <div class="detail-main">
          <div class="photo-strip">${x.ImageIDs.length ? x.ImageIDs.map((i) => T.imgTag(i, 'dphoto', 600)).join('') : `<div class="dphoto ph">${icon('image')}</div>`}</div>
          <div class="pills">${x.Category ? `<span class="pill">${esc(x.Category)}</span>` : ''}<span class="pill info">${esc(x.ResourceType)}</span>${x.CatalogID ? `<span class="pill violet">${icon('book')} ${esc(x.CatalogID)}</span>` : ''}</div>
          <div class="stock">
            <div><span>Total</span><b>${fmt(x.Quantity)}</b></div><div><span>Serviceable</span><b>${fmt(x.Serviceable)}</b></div>
            <div><span>Unserviceable</span><b class="${x.Unserviceable ? 'c-red' : ''}">${fmt(x.Unserviceable)}</b></div><div><span>For disposal</span><b class="${x.ForDisposal ? 'c-gold' : ''}">${fmt(x.ForDisposal)}</b></div><div><span>On loan</span><b>${fmt(x.OnLoan)}</b></div><div class="hl"><span>Available</span><b>${fmt(x.Available)}</b></div>
          </div>
          <dl class="kv">
            <dt>School</dt><dd>${esc(x.SchoolName)} <span class="mono muted">${esc(x.SchoolID)}</span></dd>
            <dt>Learning area / grade</dt><dd>${esc(x.LearningArea || '—')} · ${esc(x.GradeLevel || '—')}</dd>
            <dt>Curriculum</dt><dd>${esc(x.Curriculum || '—')}</dd>
            <dt>ISBN / Barcode</dt><dd class="mono">${esc(x.ISBN || '—')}</dd>
            <dt>Property / Serial No.</dt><dd class="mono">${esc(x.PropertyNo || '—')}</dd>
            <dt>Publisher / Brand</dt><dd>${esc(x.Publisher || '—')}</dd>
            <dt>Source · Year</dt><dd>${esc(x.Source || '—')} · ${esc(x.YearAcquired || '—')}</dd>
            <dt>Location</dt><dd>${esc(x.Location || '—')}</dd>
            <dt>Last physical count</dt><dd>${x.LastVerified ? T.dateStr(x.LastVerified) + ' by ' + esc(x.VerifiedBy) : '<span class="c-red">Never</span>'} ${!x.LastVerified || x.LastVerified < lim ? '<span class="pill warn">Count due</span>' : ''}</dd>
            <dt>Remarks</dt><dd>${esc(x.Remarks || '—')}</dd>
          </dl>
        </div>
        <div class="detail-side">
          <div class="qr-box">${T.qrSvg(T.qrText(x.ResourceID), 4)}<div class="mono">${esc(x.ResourceID)}</div><button class="btn sm" id="dQrPrint">${icon('print')} Print 2×2 label</button></div>
          <div class="act-grid">
            <button class="btn" data-tx="Borrow">${icon('swap')} Borrow</button><button class="btn" data-tx="Issue">${icon('users')} Issue</button>
            <button class="btn" data-tx="Transfer">${icon('school')} Transfer</button><button class="btn" data-tx="Receive">${icon('plus')} Receive</button>
            <button class="btn" data-tx="Dispose">${icon('trash')} Dispose</button><button class="btn" id="dCount">${icon('clip')} Physical count</button>
          </div>
          <div class="section-lbl">Condition</div>
          <div class="act-grid">
            <button class="btn danger" data-cond="damage">${icon('alert')} Damaged</button><button class="btn" data-cond="disposal">${icon('trash')} For disposal</button>
            ${x.Unserviceable - (x.ForDisposal || 0) > 0 ? `<button class="btn" data-cond="repair">${icon('check')} Repaired</button>` : ''}${x.ForDisposal ? `<button class="btn" data-cond="unflag">${icon('x')} Unflag</button>` : ''}
          </div>
        </div>
      </div>
      <div class="section-lbl">Transaction history</div>
      ${tx.length ? `<div class="table-wrap"><table class="resp"><thead><tr><th>Date</th><th>Type</th><th class="num">Qty</th><th>Details</th><th>Status</th><th></th></tr></thead><tbody>
        ${tx.map((t, i) => `<tr><td data-l="Date" class="nowrap">${T.dateStr(t.TxnDate)}</td><td data-l="Type"><span class="pill ${T.txnCls(t.TxnType)}">${T.txnLabel(t.TxnType)}</span>${t.ToResourceID === x.ResourceID ? ' <span class="t-sub">(received)</span>' : ''}</td><td data-l="Qty" class="num">${fmt(t.Quantity)}</td>
          <td data-l="Details">${esc(t.Recipient || t.ToSchoolName || '')}${t.Reference ? `<div class="t-sub">Ref ${esc(t.Reference)}</div>` : ''}${t.Remarks ? `<div class="t-sub">${esc(t.Remarks)}</div>` : ''}</td>
          <td data-l="Status">${T.txnStatus(t)}</td><td data-l="">${t.Outstanding && t.ResourceID === x.ResourceID ? `<button class="btn sm" data-ret="${i}">Return</button>` : ''}</td></tr>`).join('')}
      </tbody></table></div>` : '<div class="muted pad12">No transactions yet.</div>'}`,
      foot: `<button class="btn danger mr-auto" id="dDel">${icon('trash')} Delete</button><button class="btn" id="dEdit">${icon('edit')} Edit</button><button class="btn primary" data-close>Close</button>`
    });
    const reopen = () => { m.close(); T.openResource(x.ResourceID); if (/#\/(inventory|transactions|dashboard)/.test(location.hash)) T.route(); };
    $$('[data-tx]', m.el).forEach((b) => (b.onclick = () => T.txnForm(b.dataset.tx, x, reopen)));
    $$('[data-ret]', m.el).forEach((b) => (b.onclick = () => T.returnForm(tx[+b.dataset.ret], reopen)));
    $('#dCount', m.el).onclick = () => countForm(x, reopen);
    $$('[data-cond]', m.el).forEach((b) => (b.onclick = () => T.conditionForm(b.dataset.cond, x, reopen)));
    $('#dEdit', m.el).onclick = () => { m.close(); T.resourceForm(x, { onSaved: () => { T.openResource(x.ResourceID); T.route(); } }); };
    $('#dQrPrint', m.el).onclick = () => T.printItemLabels(x);
    $('#dDel', m.el).onclick = async () => {
      if (!(await T.confirmBox(`Delete <b>${esc(x.Title)}</b> permanently? Its photos are removed too. To remove copies for accountability purposes, use <b>Dispose</b> instead, which keeps a record.`))) return;
      try { await api('deleteResource', { ResourceID: x.ResourceID }); T.toast('Item deleted', 'ok'); m.close(); T.route(); } catch (e) { T.toast(e.message, 'err'); }
    };
    $$('img.dphoto', m.el).forEach((im) => (im.onclick = () => T.lightbox(im.src.replace(/sz=w\d+/, 'sz=w1600'))));
  };

  T.countForm = (x, done) => countForm(x, done);
  function countForm(x, done) {
    const m = T.modal({
      title: 'Physical count · ' + x.Title,
      body: `<div class="hint-box">Count the items <b>physically present</b> now. ${x.OnLoan ? `<b>${fmt(x.OnLoan)}</b> are currently on loan and will be added automatically.` : ''}</div>
        <form class="fgrid" id="cntForm">
          <label>Serviceable items present<input name="Serviceable" type="number" min="0" required value="${Math.max(0, x.Serviceable - x.OnLoan)}"></label>
          <label>Unserviceable items present<input name="Unserviceable" type="number" min="0" required value="${x.Unserviceable}"></label>
          <label class="full">Remarks<input name="Remarks" placeholder="e.g., Annual physical inventory ${new Date().getFullYear()}"></label>
          <div class="full tiny muted" id="cntHint"></div></form>`,
      foot: '<button class="btn" data-close>Cancel</button><button class="btn primary" id="cntSave">Record count</button>'
    });
    const f = $('#cntForm', m.el);
    const hint = () => { const tot = (+f.Serviceable.value || 0) + x.OnLoan + (+f.Unserviceable.value || 0); const diff = tot - x.Quantity; $('#cntHint', m.el).innerHTML = `New total: <b>${fmt(tot)}</b> (was ${fmt(x.Quantity)}) ${diff ? `<span class="pill ${diff < 0 ? 'bad' : 'ok'}">${diff > 0 ? '+' : ''}${diff}</span>` : '<span class="pill ok">matches</span>'}`; };
    f.oninput = hint; hint();
    $('#cntSave', m.el).onclick = (e) => {
      if (!f.reportValidity()) return;
      T.busy(e.currentTarget, async () => {
        try { await api('verifyCount', { ResourceID: x.ResourceID, Serviceable: f.Serviceable.value, Unserviceable: f.Unserviceable.value, Remarks: f.Remarks.value }); T.toast('Physical count recorded', 'ok'); m.close(); done && done(); }
        catch (err) { T.toast(err.message, 'err'); }
      });
    };
  }

  T.register('registry', viewRegistry);
  T.register('inventory', viewInventory);
})();
