/* ---------------- home financing ---------------- */

(function () {
  'use strict';
  var App = window.App = window.App || {};
  var E = window.Engine;
  var fmt = App.mod.ui.fmt, amt = App.mod.ui.amt, fmtPct = App.mod.ui.fmtPct, DSR_DP = App.mod.ui.DSR_DP, num = App.mod.ui.num, esc = App.mod.ui.esc, el = App.mod.ui.el, vClass = App.mod.ui.vClass, vLabel = App.mod.ui.vLabel, tile = App.mod.ui.tile, gauge = App.mod.ui.gauge, field = App.mod.ui.field, bindNum = App.mod.ui.bindNum, cardShell = App.mod.ui.cardShell;
  var HF_CAPACITIES = App.mod.applicants.HF_CAPACITIES, HF_COLLATERALS = App.mod.applicants.HF_COLLATERALS, HF_MONTH_COLS = App.mod.applicants.HF_MONTH_COLS, applicantPersonalIncome = App.mod.applicants.applicantPersonalIncome, hfApplicants = App.mod.applicants.hfApplicants, hfSelect = App.mod.applicants.hfSelect;

  App.hfJointEditIdx = App.hfJointEditIdx || { A: null, B: null };
  App.hfJointEditSnapshot = App.hfJointEditSnapshot || { A: null, B: null };
  App.hfJointIncomeEdit = App.hfJointIncomeEdit || { A: false, B: false };
  var ICON_EDIT = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 20h4l10-10-4-4L4 16v4Z"/><path d="M13 6l4 4"/></svg>';
  var ICON_DONE = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 6 9 17l-5-5"/></svg>';

  function epfCellChanged(m, f) {
    if (!m || !m.orig) return false;
    if (f === 'employee') {
      return (parseFloat(String(m[f] == null ? '' : m[f]).replace(/[,\s%]/g, '')) || 0) !==
        (parseFloat(String(m.orig[f] == null ? '' : m.orig[f]).replace(/[,\s%]/g, '')) || 0);
    }
    return String(m[f] == null ? '' : m[f]) !== String(m.orig[f] == null ? '' : m.orig[f]);
  }

  /* ---------------- HF tenure dropdown (1-35 years) ---------------- */
  function hfTenureOptions(value, max) {
    var maxYears = num(max) || 35;
    var selectedYears = num(value);
    if (selectedYears > maxYears) selectedYears = maxYears;
    var yearList = [];

    for (var year = 1; year <= maxYears; year++) {
      yearList.push(year);
    }

    if (selectedYears > 0 && yearList.indexOf(selectedYears) === -1) {
      yearList.push(selectedYears);
    }

    yearList.sort(function (first, second) { return first - second; });

    return '<option value="">Select tenure</option>' + yearList.map(function (year) {
      var isSelected = String(year) === String(selectedYears);
      return '<option value="' + year + '"' + (isSelected ? ' selected' : '') + '>' +
        year + (year === 1 ? ' year' : ' years') + ' (' + (year * 12) + ' months)</option>';
    }).join('');
  }

  function hfTenureField(label, inputId, value, maxYears) {
    return '<div class="field"><label>' + label + '</label>' +
      '<select class="editable" id="' + inputId + '">' +
      hfTenureOptions(value, maxYears) + '</select></div>';
  }

  function bindTenureSelect(inputId, targetObject, propertyName) {
    var select = el(inputId);
    if (!select) return;
    select.onchange = function () {
      targetObject[propertyName] = this.value;
      App.refreshOutputs();
    };
  }

  /* ---------------- joint applicant ---------------- */
function hfJointCCRISRows(a, k) {
    function isEditedField(r, f) { return !!(r.editedFields && r.editedFields[f]); }
    function editCls(r, f) { return isEditedField(r, f) ? ' edited' : ''; }
    return a.ccris.map(function (r, i) {
      var src = r.sourceSection || 'USER_ADDED';
      var editing = App.hfJointEditIdx[k] === i;
      var editable = src === 'USER_ADDED' || editing;
      var h = '<tr data-i="' + i + '" class="src-' + src + '">' +
        '<td class="num">' + (i + 1) + '</td>';
      if (editable) {
        h += '<td class="editable"><input class="editable' + editCls(r, 'date') + '" data-f="date" type="date" value="' + esc(r.date) + '" style="min-width:86px"></td>' +
          '<td class="editable">' + hfSelect(HF_CAPACITIES, r.capacity, 'data-f="capacity" class="editable' + editCls(r, 'capacity') + '"') + '</td>' +
          '<td class="editable">' + hfSelect(HF_COLLATERALS, r.collateral, 'data-f="collateral" class="editable' + editCls(r, 'collateral') + '"') + '</td>' +
          '<td class="editable">' + App.facilityDropdownHtml(r.facility, editCls(r, 'facility').trim()) + '</td>' +
          '<td class="editable"><input class="editable' + editCls(r, 'outstanding') + '" data-f="outstanding" type="text" inputmode="decimal" data-fmt="money" value="' + esc(r.outstanding) + '"></td>' +
          '<td class="editable"><input class="editable' + editCls(r, 'limit') + '" data-f="limit" type="text" inputmode="decimal" data-fmt="money" value="' + esc(r.limit) + '"></td>' +
          '<td class="editable"><input class="editable' + editCls(r, 'legalStatus') + '" data-f="legalStatus" value="' + esc(r.legalStatus) + '" style="min-width:60px"></td>' +
          '<td class="editable"><input class="editable' + editCls(r, 'commitmentPerCCRIS') + '" data-f="commitmentPerCCRIS" type="text" inputmode="decimal" data-fmt="money" value="' + esc(r.commitmentPerCCRIS) + '"></td>';
      } else {
        var lock = function (f, isNum) {
          var v = r[f];
          return '<td class="locked' + (isNum ? ' num' : '') +
            (isEditedField(r, f) ? ' edited-cell' : '') + '">' +
            (isNum ? (num(v) ? fmt(v) : '-') : (esc(v) || '-')) + '</td>';
        };
        h += lock('date') + lock('capacity') + lock('collateral') + lock('facility') +
          lock('outstanding', true) + lock('limit', true) + lock('legalStatus') +
          lock('commitmentPerCCRIS', true);
      }
      h += '<td class="override"><input data-f="override" type="text" inputmode="decimal" data-fmt="money" value="' + esc(r.override) +
        '" class="' + (E.hasOverride(r.override) ? 'has-value' : '') + editCls(r, 'override') + '"></td>' +
        '<td class="readonly" id="hfj-commit-' + k + '-' + i + '">-</td>' +
        '<td class="src-cell">' + esc(src) + '</td>' +
        '<td class="row-actions">' +
        (src === 'USER_ADDED'
          ? '<button class="row-del" data-del="' + i + '" title="Delete row">&times;</button>'
          : (editing
            ? '<button class="row-edit done" data-editdone="' + i + '" title="Done - lock this row">' + ICON_DONE + '</button>'
            : '<button class="row-edit' + (r.edited ? ' is-edited' : '') + '" data-edit="' + i +
              '" title="' + (r.edited ? 'Edited - click to edit again' : 'Edit this extracted row') + '">' + ICON_EDIT + '</button>')) +
        '</td></tr>';
      return h;
    }).join('');
  }

  App.hfJointStepBHtml = function (k) {
    var a = App.state.hfJoint[k];
    if (!a.enabled) return '';
    var sub = k === 'A' ? 'B1' : 'B2';

    var btRows = (a.bt || []).map(function (r, i) {

      var linked = App.btLinkResolve(a.ccris, r) >= 0;
      var jrepNow = App.btRepaymentOf(r, 'HF');
      var repShown = jrepNow ? Math.round(jrepNow * 100) / 100 : '';
      return '<tr data-bti="' + i + '">' +
        '<td class="editable">' + hfSelect(['BT', 'SETTLE'], r.type, 'data-btf="type"')
          .replace('>BT<', '>CC Balance Transfer<').replace('>SETTLE<', '>Facility Settlement<') + '</td>' +
        '<td class="editable">' + App.btLinkSelectHtml(a.ccris, a.bt, i) +
        '<input data-btf="outstanding" type="text" inputmode="decimal" data-fmt="money" placeholder="Manual amount"' +
        ' value="' + esc(r.outstanding) + '"' + (linked ? ' disabled' : '') + '></td>' +
        '<td class="editable"><input data-btf="repayment" type="text" inputmode="decimal" data-fmt="money"' +
        ' placeholder="Auto 5%" value="' + esc(repShown) + '"></td>' +
        '<td><button class="row-del" data-btdel="' + i + '">&times;</button></td></tr>';
    }).join('');

    return '<div class="card" id="hfj-box-' + k + '" style="margin-top:10px">' +
      '<div class="card-head" data-toggle="hfj-box-' + k + '">' +
      '<span><span class="step-tag">STEP ' + sub + '</span>Joint Applicant ' + k +
      (a.name ? ' - ' + esc(a.name) : '') + '</span>' +
      '<button class="row-del" data-hfj-del="' + k + '" title="Remove applicant" type="button">&times;</button></div>' +
      '<div class="card-body">' +

      '<div class="grid c4" style="margin-bottom:8px">' +
      '<div class="field"><label>Customer Name</label><span class="readonly-val" id="hfj-name-' + k + '">' + (esc(a.name) || '-') + '</span></div>' +
      '<div class="field"><label>IC / Passport Number</label><span class="readonly-val" id="hfj-ic-' + k + '">' + (esc(E.formatIC(a.ic)) || '-') + '</span></div>' +
      '<div class="field"><label>Age (derived from IC)</label><span class="readonly-val" id="hfj-age-' + k + '">-</span></div>' +
      '<div class="field"><label>Experian iScore</label><span class="readonly-val" id="hfj-iscore-' + k + '">' + (esc(a.iScore) || '-') + '</span></div>' +
      '</div>' +
      '<div class="dropzone" id="dz-hfj-' + k + '">' +
      '<div class="dz-title">Experian report</div>' +
      '<div class="dz-sub">Drop or click.</div>' +
      '<input type="file" id="file-hfj-' + k + '" accept=".pdf" style="display:none"></div>' +
      '<div id="dz-hfj-' + k + '-msg"></div>' +
      '<div class="subhead">CCRIS Records - Joint Applicant ' + k + '</div>' +
      '<div class="tbl-wrap ccris-wrap"><table class="tbl"><thead><tr>' +
      '<th>No</th><th>Date</th><th>Capacity</th><th>Collateral</th><th>Facility</th>' +
      '<th>Outstanding</th><th>Limit</th><th>Legal Status</th>' +
      '<th>Instalment per<br>CCRIS</th><th>Override</th><th>Commitment</th><th>Source</th><th></th></tr></thead>' +
      '<tbody data-hfjccris="' + k + '">' + hfJointCCRISRows(a, k) + '</tbody>' +
      '<tfoot><tr class="total-row"><td colspan="10">Total CCRIS Commitment</td>' +
      '<td class="num" id="hfj-total-' + k + '">-</td><td colspan="2"></td></tr></tfoot></table></div>' +
      '<div style="margin-top:8px"><button class="btn small secondary" data-hfj-addrow="' + k + '" type="button">+ Add CCRIS / other commitment row</button></div>' +

      '<div class="subhead" style="margin-top:26px">Balance Transfer / Facilities To Be Settled - Joint Applicant ' + k + '</div>' +
      ((a.bt || []).length
        ? '<div class="tbl-wrap"><table class="tbl"><thead><tr>' +
          '<th>Type</th><th>Outstanding</th><th>Monthly Repayment</th><th></th>' +
          '</tr></thead><tbody data-hfjbt="' + k + '">' + btRows + '</tbody>' +
          '<tfoot><tr class="total-row"><td colspan="2">Total To Be Settled</td>' +
          '<td class="num" id="hfj-bt-total-' + k + '">-</td><td></td></tr>' +
          '<tr class="total-row"><td colspan="2">Grand Total Commitment After Settlement</td>' +
          '<td class="num" id="hfj-grand-' + k + '">-</td><td></td></tr></tfoot></table></div>'
        : '') +
      '<div style="margin-top:8px"><button class="btn small secondary" data-hfj-addbt="' + k + '" type="button">+ Add settlement row</button></div>' +
      '</div></div>';
  };

  function hfJointEPFForm(a, k, locked) {
    var epf = a.epf;
    var rows = '';
    for (var i = 0; i < 12; i++) {
      var m = epf.months[i] || { label: '', employee: '' };

      var rowLocked = locked && !!m.orig;
      var rowDisabled = rowLocked ? ' disabled' : '';
      var cls = 'editable' + (epfCellChanged(m, 'label') || epfCellChanged(m, 'employee') ? ' edited' : '');
      var listId = 'income-copy-joint-epf-' + k + '-' + i;
      var listHtml = '<datalist id="' + listId + '">' +
        App.copyDatalistOptionsHtml(epf.months, i, 'employee', 'epf') + '</datalist>';
      var employeeHtml = '<div class="income-dd"><input class="' + cls + '" data-jef="employee"' +
        ' data-copy-list="' + listId + '" type="text" inputmode="decimal" data-fmt="money"' +
        ' autocomplete="off"' + rowDisabled + ' value="' + esc(m.employee) + '">' +
        '<button type="button" class="income-dd-toggle" data-dd-income' +
        ' aria-haspopup="listbox" aria-label="Previous amounts"' + rowDisabled +
        '><span class="dd-arrow"></span></button></div>';

      rows += '<tr data-jei="' + i + '"><td class="num">' + (i + 1) + '</td>' +
        '<td class="editable"><input class="' + cls + '" data-jef="label"' + rowDisabled +
        (rowLocked ? ' title="Imported value - click Edit income to change"' : '') +
        ' value="' + esc(m.label) + '" placeholder="e.g. Jan-25"></td>' +
        '<td class="editable">' + employeeHtml + listHtml + '</td>' +
        '<td class="readonly" id="hfj-epf-mi-' + k + '-' + i + '">-</td></tr>';
    }
    var d = epf.deductions;

    var rate = num(epf.epfRatePct) || 11;
    var preview = E.calcEPFIncome((epf.months || []).map(function (m) { return m.employee; }),
      epf.epfRatePct, epf.deductions, epf.deductionsAuto);
    var eff = preview.deductions || d;
    var money2 = function (v) { return v === '' || v == null ? '' : String(Math.round(num(v) * 100) / 100); };
    var jsoc = E.socsoBreakdown ? E.socsoBreakdown(preview.grossIncome) : null;
    var jsocTip = jsoc
      ? 'PERKESO: SOCSO ' + money2(jsoc.employee) + ' + Faedah Lindung 24 Jam ' + money2(jsoc.coverage24h) +
        ' + Akta 800 (EIS) ' + money2(jsoc.eis) + ' = ' + money2(jsoc.total) +
        ' (ceiling RM' + num(E.CONFIG.income.socsoWageCeiling) + '). Type your own figure to override, clear it to go back to auto.'
      : 'Type your own figure to override, clear it to go back to auto.';
    return '<div class="tbl-wrap" style="margin-top:10px"><table class="tbl"><thead><tr><th>#</th><th>Month</th><th>Caruman Ahli</th><th>Implied Income (@' + esc(rate) + '%)</th></tr></thead>' +
      '<tbody data-hfjepf="' + k + '">' + rows + '</tbody></table></div>' +
      '<div class="subhead">Deductions</div>' +
      '<div class="grid c4">' +
      '<div class="field"><label>EPF</label>' +
      '<input class="editable" type="text" inputmode="decimal" data-fmt="money" data-jedf="epf" value="' + esc(money2(eff.epf)) + '" title="11% of the recognised gross income - type your own figure to override, clear it to go back to auto"></div>' +
      '<div class="field"><label>PCB / Zakat</label><input class="editable" type="text" inputmode="decimal" data-fmt="money" data-jedf="pcb" value="' + esc(d.pcb) + '"></div>' +
      '<div class="field"><label>SOCSO / EIS</label>' +
      '<input class="editable" type="text" inputmode="decimal" data-fmt="money" data-jedf="socso" value="' + esc(money2(eff.socso)) + '" title="' + esc(jsocTip) + '"></div>' +
      '<div class="field"><label>Other</label><input class="editable" type="text" inputmode="decimal" data-fmt="money" data-jedf="other" value="' + esc(d.other) + '"></div></div>';
  }

  function jointRecognisedHtml(k, type, mode) {
    function t(label, id, cls) {
      return '<div class="tile' + (cls ? ' ' + cls : '') + '"><div class="t-label">' + label +
        '</div><div class="t-value" id="hfj-inc-' + id + '-' + k + '">-</div></div>';
    }
    var detail = type === 'BIZMAN'
      ? t('Avg Monthly Credit', 'bizcredit') + t('Monthly Business Income', 'bizbus') + t('Monthly Personal Income', 'bizpers')
      : mode === 'EPF'
        ? t('Fixed Income', 'fixed') + t('Variable Income', 'var') + t('Income Type', 'itype')
        : t('Basic Income', 'basic') + t('Other Income', 'other') + t('Total Deductions', 'ded');
    return '<div class="subhead">Recognised Income</div><div class="tile-grid">' +
      detail + t('Gross Income', 'gross', 'accent') + t('Net Income', 'net', 'good') + '</div>';
  }

  App.hfJointStepCHtml = function (k) {
    var a = App.state.hfJoint[k];
    if (!a.enabled) return '';
    var isBiz = a.type === 'BIZMAN';

    var manualTable =
      '<div class="tbl-wrap"><table class="tbl income-tbl"><thead><tr><th>Month</th>' +
      HF_MONTH_COLS.map(function (c) { return '<th>' + c[1] + '</th>'; }).join('') +
      '</tr></thead><tbody data-hfjinc="' + k + '">' +
      a.months.map(function (m, i) {
        return '<tr data-mi="' + i + '"><td class="num">M' + (i + 1) + '</td>' +
          HF_MONTH_COLS.map(function (c) {
            var isText = c[0] === 'fixedAllowanceDesc';
            var listId = 'income-copy-joint-' + k + '-' + i + '-' + c[0];
            var listHtml = isText ? '' :
              '<datalist id="' + listId + '">' +
              App.copyDatalistOptionsHtml(a.months, i, c[0], 'manual') + '</datalist>';
            var inputHtml = '<input data-mf="' + c[0] + '"' +
              (isText ? '' : ' data-copy-list="' + listId + '" type="text" inputmode="decimal" data-fmt="money"') +
              ' autocomplete="off" value="' + esc(m[c[0]]) + '">';
            if (!isText) {
              inputHtml = '<div class="income-dd">' + inputHtml +
                '<button type="button" class="income-dd-toggle" data-dd-income' +
                ' aria-haspopup="listbox" aria-label="Previous amounts">' +
                '<span class="dd-arrow"></span></button></div>';
            }
            return '<td class="editable">' + inputHtml + listHtml + '</td>';
          }).join('') + '</tr>';
      }).join('') + '</tbody></table></div>';

    var bizHtml = '';
    if (isBiz) {
      var b = a.bizman;
      var bizRows = b.months.map(function (m, i) {
        return '<tr data-bi="' + i + '"><td class="num">M' + (i + 1) + '</td>' +
          '<td class="editable"><input data-bf="bank1" type="text" inputmode="decimal" data-fmt="money" value="' + esc(m.bank1) + '"></td>' +
          '<td class="editable"><input data-bf="bank2" type="text" inputmode="decimal" data-fmt="money" value="' + esc(m.bank2) + '"></td></tr>';
      }).join('');
      bizHtml = '<div class="subhead">Income for Bizman - ' + esc('Joint Applicant ' + k) + '</div>' +
        '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Month</th><th>Bank I Total Credit</th><th>Bank II Total Credit</th></tr></thead>' +
        '<tbody data-hfjbiz="' + k + '">' + bizRows + '</tbody></table></div>' +
        '<div class="grid c4" style="margin-top:8px">' +
        '<div class="field"><label>Profit Margin (%)</label><input class="editable" type="text" inputmode="decimal" data-fmt="pct" data-bs="profitMarginPct" value="' + esc(b.profitMarginPct) + '" step="0.01"></div>' +
        '<div class="field"><label>Shareholding (%)</label><input class="editable" type="text" inputmode="decimal" data-fmt="pct" data-bs="shareholdingPct" value="' + esc(b.shareholdingPct) + '"></div>' +
        '<div class="field"><label>Avg Latest 2 Years ITR (annual)</label><input class="editable" type="text" inputmode="decimal" data-fmt="money" data-bs="avgITRAnnual" value="' + esc(b.avgITRAnnual) + '"></div>' +
        '<div class="field"><label>Tax Deduction LHDN (monthly)</label><input class="editable" type="text" inputmode="decimal" data-fmt="money" data-bs="taxDeduction" value="' + esc(b.taxDeduction) + '"></div></div>';
    }

    var typeSel = '<div class="field narrow" style="margin-bottom:10px"><label>Customer Type</label>' +
      '<select class="editable" data-jtype="' + k + '">' +
      '<option value="NORMAL"' + (!isBiz ? ' selected' : '') + '>NORMAL</option>' +
      '<option value="BIZMAN"' + (isBiz ? ' selected' : '') + '>BIZMAN</option></select></div>';

    var incomeBody;
    if (isBiz) {
      incomeBody = bizHtml;
    } else {

      var mode = a.incomeMode === 'EPF' ? 'EPF' : 'MANUAL';
      var editOn = !!App.hfJointIncomeEdit[k];
      var docMode = a.incomeSource === 'DOC' && mode === 'EPF';
      var locked = docMode && !editOn;
      var jointDropzone =
        '<div class="dropzone" id="dz-hfjinc-' + k + '">' +
        '<div class="dz-title">Income documents - Joint Applicant ' + k + '</div>' +
        '<div class="dz-sub">Drop or click &middot; payslip or EPF statement</div>' +
        '<input type="file" id="file-hfjinc-' + k + '" accept=".pdf" multiple style="display:none"></div>' +
        '<div id="dz-hfjinc-' + k + '-msg"></div>';
      incomeBody = jointDropzone +
        (docMode
          ? '<div class="income-toolbar"><span class="income-src-note">Imported from EPF statement' +
            (locked ? ' - locked' : ' - editing') + '</span>' +
            '<button class="btn small secondary" data-hfj-edit="' + k + '" type="button">' +
            (locked ? 'Edit income' : 'Done editing') + '</button></div>'
          : '') +
        '<div class="tabs" data-hfjinctab="' + k + '">' +
        '<button data-tab="MANUAL" class="' + (mode === 'MANUAL' ? 'active' : '') + '">Salary / Payslip (6 months)</button>' +
        '<button data-tab="EPF" class="' + (mode === 'EPF' ? 'active' : '') + '">EPF Statement</button></div>' +
        (mode === 'EPF' ? hfJointEPFForm(a, k, locked) : manualTable);
    }

    return '<div class="card" id="hfj-inc-box-' + k + '" style="margin-top:10px">' +
      '<div class="card-head"><span>Income - Joint Applicant ' + k + (a.name ? ' (' + esc(a.name) + ')' : '') + '</span></div>' +
      '<div class="card-body">' + typeSel + incomeBody +
      jointRecognisedHtml(k, a.type, a.incomeMode) + '</div></div>';
  };

  function rerenderHFJoint() {
    App.renderCCRIS();
    App.renderIncome();
    App.renderHF();
    App.renderPF();
    App.renderCC();
    App.refreshOutputs();
  }

  function rerenderHFJointCCRIS() {
    App.renderCCRIS();
    App.renderPF();
    App.renderCC();
    App.refreshOutputs();
  }

  App.addHFJointApplicant = function () {
    var j = App.state.hfJoint;
    var k = !j.A.enabled ? 'A' : (!j.B.enabled ? 'B' : null);
    if (!k) return;
    j[k].enabled = true;
    rerenderHFJoint();
  };

  App.bindHFJointStepB = function (k) {
    var a = App.state.hfJoint[k];
    if (!a.enabled) return;
    var box = el('hfj-box-' + k);
    if (!box) return;

    box.addEventListener('input', function (ev) {
      var t = ev.target;

      var tr = t.closest('tr'); if (!tr) return;
      if (t.dataset.f != null && tr.dataset.i != null) {
        var i = +tr.dataset.i;
        var src = a.ccris[i].sourceSection || 'USER_ADDED';
        var editing = App.hfJointEditIdx[k] === i;
        if (src !== 'USER_ADDED' && !editing && t.dataset.f !== 'override') return;
        var v = t.value;
        if (t.dataset.f === 'facility') v = v.toUpperCase();
        a.ccris[i][t.dataset.f] = v;
        if (t.dataset.f === 'override') t.classList.toggle('has-value', E.hasOverride(v));

        if (t.dataset.f === 'facility' || t.dataset.f === 'date') {
          var jl = App.btLinkOfList(a.ccris, a.bt, i);
          if (jl != null) { App.btDetach(a.ccris, a.bt[jl]); rerenderHFJointCCRIS(); return; }
        }
        App.refreshOutputs();
      } else if (t.dataset.btf != null && tr.dataset.bti != null) {
        if (t.dataset.btf === 'link') return;
        var jb = a.bt[+tr.dataset.bti];
        jb[t.dataset.btf] = t.value;

        if (t.dataset.btf === 'repayment') {
          jb.repaymentAuto = String(t.value).trim() === '';
        }

        if (t.dataset.btf === 'outstanding' && !jb.link &&
            jb.repaymentAuto !== false) {
          var jder = Math.round(E.btRepayment(t.value) * 100) / 100;
          jb.repayment = jder ? String(jder) : '';
          var jrep = tr.querySelector('input[data-btf="repayment"]');
          if (jrep) jrep.value = jb.repayment;
        }

        if (t.dataset.btf === 'type') {
          var b = a.bt[+tr.dataset.bti];

          if (b.link) {
            var lrow = a.ccris[App.btLinkResolve(a.ccris, b)];
            var isCard = lrow && String(lrow.facility || '').toUpperCase().trim() === 'CRDTCARD';
            if (lrow && (b.type === 'BT') !== isCard) App.btDetach(a.ccris, b);
          }

          if (b.type !== 'BT' && b.link &&
              (b.repayment == null || String(b.repayment).trim() === '')) {
            var li = App.btLinkResolve(a.ccris, b);
            if (li >= 0) {
              b.repayment = String(Math.round(E.lineCommitment(
                a.ccris[li], (App.computeHF() || {}).hfType, 'HF').commitment * 100) / 100);
              b.repaymentAuto = false;
            }
          }

          if (!b.link && b.repaymentAuto !== false) {
            var jd2 = Math.round(E.btRepayment(b.outstanding) * 100) / 100;
            b.repayment = jd2 ? String(jd2) : '';
          }
          rerenderHFJointCCRIS(); return;
        }
        App.refreshOutputs();
      }
    });

    box.addEventListener('change', function (ev) {
      var t = ev.target;
      var tr = t.closest('tr'); if (!tr || tr.dataset.bti == null) return;
      if (t.dataset.btf === 'repayment') {
        var rb = a.bt[+tr.dataset.bti];
        if (rb && rb.repaymentAuto !== false && String(t.value).trim() === '') {
          var dr = Math.round(E.btRepayment(rb.outstanding) * 100) / 100;
          t.value = dr ? String(dr) : '';
        }
        return;
      }
      if (t.dataset.btf !== 'link') return;
      App.applyBtLink(a.ccris, a.bt, +tr.dataset.bti, t.value,
        (App.computeHF() || {}).hfType, 'HF');
      rerenderHFJointCCRIS();
    });

    box.addEventListener('click', function (ev) {
      var t = ev.target;
      var editBtn = t.closest ? t.closest('[data-edit]') : null;
      if (editBtn && editBtn.closest('[data-hfjccris]')) {
        var ei = +editBtn.dataset.edit;
        App.hfJointEditIdx[k] = ei;
        App.hfJointEditSnapshot[k] = JSON.stringify(a.ccris[ei]);

        var erow = a.ccris[ei];
        if (erow && !erow.orig) {
          erow.orig = {};
          ['date', 'capacity', 'collateral', 'facility', 'outstanding', 'limit',
            'legalStatus', 'commitmentPerCCRIS', 'override'].forEach(function (f) {
            erow.orig[f] = erow[f];
          });
        }
        rerenderHFJointCCRIS();
        return;
      }
      var doneBtn = t.closest ? t.closest('[data-editdone]') : null;
      if (doneBtn && doneBtn.closest('[data-hfjccris]')) {
        var di0 = +doneBtn.dataset.editdone;
        var row0 = a.ccris[di0];
        if (row0 && row0.orig) {
          var numeric = { outstanding: 1, limit: 1, commitmentPerCCRIS: 1 };
          var ef = {};
          Object.keys(row0.orig).forEach(function (f) {
            var av = numeric[f] ? num(row0[f]).toFixed(2) : String(row0[f] == null ? '' : row0[f]).trim();
            var bv = numeric[f] ? num(row0.orig[f]).toFixed(2) : String(row0.orig[f] == null ? '' : row0.orig[f]).trim();
            if (av !== bv) ef[f] = true;
          });
          row0.editedFields = ef;
          row0.edited = Object.keys(ef).length > 0;
        } else if (row0 && App.hfJointEditSnapshot[k] != null &&
            JSON.stringify(row0) !== App.hfJointEditSnapshot[k]) {
          row0.edited = true;
        }
        App.hfJointEditIdx[k] = null;
        App.hfJointEditSnapshot[k] = null;
        rerenderHFJointCCRIS();
        return;
      }
      if (t.dataset.hfjDel != null) {
        App.modal.confirm('This removes Joint Applicant ' + k + ' and all of their data.',
          { title: 'Remove Joint Applicant ' + k + '?', okLabel: 'Remove', danger: true })
          .then(function (ok) {
            if (ok) {
              App.state.hfJoint[k] = App.defaultState().hfJoint[k];
              App.hfJointEditIdx[k] = null;
              App.hfJointEditSnapshot[k] = null;
              App.hfJointIncomeEdit[k] = false;
              rerenderHFJoint();
            }
          });
        return;
      }
      if (t.dataset.hfjAddrow != null) {
        a.ccris.push({ no: a.ccris.length + 1, date: '', capacity: 'OWN', collateral: '',
          facility: '', outstanding: '', limit: '', legalStatus: '',
          commitmentPerCCRIS: '', override: '', floating: 'NO', sourceSection: 'USER_ADDED' });
        rerenderHFJointCCRIS();
        return;
      }
      if (t.dataset.hfjAddbt != null) {
        a.bt.push({ type: 'BT', outstanding: '', repayment: '', link: null });
        rerenderHFJointCCRIS();
        return;
      }
      if (t.dataset.btdel != null && t.closest('[data-hfjbt]')) {
        var bi = +t.dataset.btdel;
        App.btDetach(a.ccris, a.bt[bi]);
        a.bt.splice(bi, 1);
        rerenderHFJointCCRIS();
        return;
      }
      if (t.dataset.del != null && t.closest('[data-hfjccris]')) {
        var di = +t.dataset.del;
        App.fixBtLinksOnDelete(a.bt, di);
        a.ccris.splice(di, 1);
        rerenderHFJointCCRIS();
      }
    });

    App.bindDropzone('dz-hfj-' + k, 'file-hfj-' + k, function (files) {
      handleHFJointPDF(k, files);
    }, false);
  };

  App.bindHFJointStepC = function (k) {
    var a = App.state.hfJoint[k];
    if (!a.enabled) return;
    var box = el('hfj-inc-box-' + k);
    if (!box) return;

    var tabs = box.querySelector('[data-hfjinctab="' + k + '"]');
    if (tabs) tabs.addEventListener('click', function (ev) {
      var b = ev.target.closest('button'); if (!b) return;
      a.incomeMode = b.dataset.tab;
      App.hfJointIncomeEdit[k] = false;
      rerenderHFJoint();
    });

    box.addEventListener('click', function (ev) {
      var b = ev.target.closest ? ev.target.closest('[data-hfj-edit]') : null;
      if (!b) return;
      App.hfJointIncomeEdit[k] = !App.hfJointIncomeEdit[k];
      rerenderHFJoint();
    });

    box.addEventListener('input', function (ev) {
      var t = ev.target;
      if (t.dataset.jtype != null) { a.type = t.value; rerenderHFJoint(); return; }
      if (t.dataset.bs) { a.bizman[t.dataset.bs] = t.value; App.refreshOutputs(); return; }
      if (t.dataset.jedf) {
        var jf = t.dataset.jedf;
        a.epf.deductions[jf] = t.value;
        if (jf === 'epf' || jf === 'socso') {
          var jauto = a.epf.deductionsAuto ||
            (a.epf.deductionsAuto = { epf: true, socso: true });
          jauto[jf] = String(t.value).trim() === '';
        }
        App.refreshOutputs(); return;
      }
      var tr = t.closest('tr'); if (!tr) return;
      if (t.dataset.jef != null && tr.dataset.jei != null) {
        var ji = +tr.dataset.jei;
        while (a.epf.months.length <= ji) a.epf.months.push({ label: '', employee: '' });
        a.epf.months[ji][t.dataset.jef] = t.value;
        if (t.dataset.jef === 'label') a.epf.months[ji].labelAuto = false;
        if (a.incomeSource === 'DOC' && App.hfJointIncomeEdit[k]) {
          a.epf.months[ji].edited = true;

          var parsed = a.epf.parsedMonths || (a.epf.parsedMonths = []);
          var jm = a.epf.months[ji];
          if (!parsed[ji]) parsed[ji] = { label: jm.label, monthIndex: null, year: null, employee: jm.employee };
          parsed[ji].label = jm.label;
          parsed[ji].employee = jm.employee;
        }
      } else if (t.dataset.mf != null && tr.dataset.mi != null) {
        a.months[+tr.dataset.mi][t.dataset.mf] = t.value;
      } else if (t.dataset.bf != null && tr.dataset.bi != null) {
        a.bizman.months[+tr.dataset.bi][t.dataset.bf] = t.value;
      } else { return; }
      App.refreshCopyListsIn('[data-hfjinc="' + k + '"]', a.months, 'manual');
      App.refreshCopyListsIn('[data-hfjepf="' + k + '"]', a.epf.months, 'epf', 'data-jei', 'data-jef');
      App.refreshOutputs();
    });

    box.addEventListener('change', function (ev) {
      var t = ev.target;
      if (t.dataset.jef != null) {
        if (t.dataset.jef === 'label') {
          var labelRow = t.closest('tr');
          if (labelRow && labelRow.dataset.jei != null) {
            App.autofillEpfLabels(a.epf.months, +labelRow.dataset.jei,
              '[data-hfjepf="' + k + '"]', 'data-jei', 'data-jef');
          }
        }
        App.refreshCopyListsIn('[data-hfjepf="' + k + '"]', a.epf.months, 'epf', 'data-jei', 'data-jef');
      } else if (t.dataset.mf != null) {
        App.refreshCopyListsIn('[data-hfjinc="' + k + '"]', a.months, 'manual');
      }
    });

    App.bindDropzone('dz-hfjinc-' + k, 'file-hfjinc-' + k, function (files) {
      handleHFJointIncome(k, files);
    }, true);
  };

  /* Joint applicant income: one dropzone for payslips or EPF statements. */
  async function handleHFJointIncome(k, files) {
    var list = files || [];
    var pdfs = list.filter(function (f) { return /\.pdf$/i.test(f.name); });
    if (!pdfs.length) {
      App.dzState('dz-hfjinc-' + k, 'success',
        list.length + ' file(s) attached - PDF payslips and EPF statements are parsed locally.');
      return;
    }

    var epfFiles = [];
    for (var i = 0; i < pdfs.length; i++) {
      var candidate = pdfs[i];
      var looksEPF = /epf|kwsp/i.test(candidate.name);
      if (!looksEPF && E.pdfAvailable()) {
        try {
          looksEPF = E.isEPFStatementRows(await E.extractTextRows(candidate));
        } catch (ignore) { }
      }
      if (looksEPF) epfFiles.push(candidate);
    }

    if (epfFiles.length) {
      await handleHFJointEPF(k, epfFiles);
      return;
    }
    await handleHFJointPayslips(k, pdfs);
  }

  function blankJointMonth() {
    return { monthLabel: '', basic: '', fixedAllowance: '', fixedAllowanceDesc: '',
      other: '', commission: '', ot: '', epf: '', pcb: '', socso: '',
      otherDeduction: '', edited: false };
  }

  async function handleHFJointPayslips(k, files) {
    var a = App.state.hfJoint[k];
    App.dzState('dz-hfjinc-' + k, 'loading', 'Reading ' + files.length + ' payslip(s) ...');
    try {
      var parsed = [];
      for (var i = 0; i < files.length; i++) {
        parsed.push({ name: files[i].name, data: await E.extractPayslip(files[i]) });
      }

      var allDated = parsed.every(function (p) {
        return p.data.monthIndex != null && p.data.year != null;
      });
      if (allDated) {
        parsed.sort(function (x, y) {
          return (x.data.year * 12 + x.data.monthIndex) - (y.data.year * 12 + y.data.monthIndex);
        });
      }

      var recognised = parsed.filter(function (p) { return !E.payslipEmpty(p.data); });
      if (!recognised.length) {
        App.dzState('dz-hfjinc-' + k, 'error',
          'No income figures could be read from the payslip PDF(s) - key the months in manually.');
        return;
      }

      var errors = [], notes = [];
      recognised.forEach(function (p) {
        var pInfo = App.identityMatchInfo(p.data.employeeName, p.data.ic, a.name, a.ic);
        var mismatch = pInfo.ok ? '' : pInfo.reason;
        if (pInfo.ok && pInfo.note) notes.push(p.name + ': ' + pInfo.note);
        if (!mismatch && a.epf && (a.epf.holderName || a.epf.holderIC)) {
          var pInfo2 = App.identityMatchInfo(p.data.employeeName, p.data.ic,
            a.epf.holderName, a.epf.holderIC);
          mismatch = pInfo2.ok ? '' : pInfo2.reason;
          if (pInfo2.ok && pInfo2.note) notes.push(p.name + ': ' + pInfo2.note);
        }
        if (mismatch) errors.push(p.name + ': ' + mismatch.replace(/\n/g, '; '));
      });
      if (errors.length) {
        App.modal.alert(errors.join('\n') + '\n\nNothing was loaded. Attach payslips belonging to ' +
          'Joint Applicant ' + k + '.', { type: 'error', title: 'Payslip rejected' });
        App.dzState('dz-hfjinc-' + k, 'error', 'Payslip rejected - ' +
          esc(errors.join(' | ')) + '. Nothing was loaded.');
        return;
      }

      var use = recognised.slice(-6);
      a.incomeMode = 'MANUAL';
      a.incomeSource = 'DOC';
      App.hfJointIncomeEdit[k] = false;
      while (a.months.length < 6) a.months.push(blankJointMonth());

      use.forEach(function (p, j) {
        var d = p.data;
        var row = blankJointMonth();
        row.monthLabel = d.monthLabel || '';
        row.basic = d.basic ? String(d.basic) : '';
        row.fixedAllowance = d.fixedAllowance ? String(d.fixedAllowance) : '';
        row.other = d.other ? String(d.other) : '';
        row.commission = d.commission ? String(d.commission) : '';
        row.ot = d.ot ? String(d.ot) : '';
        row.epf = d.epf ? String(d.epf) : '';
        row.pcb = d.pcb ? String(d.pcb) : '';
        row.socso = (d.socso || d.eis) ? String(num(d.socso) + num(d.eis)) : '';
        row.otherDeduction = d.otherDeduction ? String(d.otherDeduction) : '';
        row.orig = {};
        ['monthLabel', 'basic', 'fixedAllowance', 'fixedAllowanceDesc', 'other', 'commission',
          'ot', 'epf', 'pcb', 'socso', 'otherDeduction'].forEach(function (fieldName) {
          row.orig[fieldName] = row[fieldName] == null ? '' : row[fieldName];
        });
        a.months[j] = row;
      });

      rerenderHFJoint();
      var scanned = parsed.length - recognised.length;
      App.dzState('dz-hfjinc-' + k, 'success',
        'Read ' + use.length + ' payslip(s) into Joint Applicant ' + k + "'s income grid." +
        (scanned ? ' ' + scanned + ' file(s) had no readable text.' : '') +
        (notes.length ? ' ' + notes.join(' ') : ''));
    } catch (error) {
      App.dzState('dz-hfjinc-' + k, 'error', 'Payslip parsing failed: ' + esc(error.message) +
        ' - enter the months manually.');
      console.error(error);
    }
  }

  async function handleHFJointEPF(k, files) {
    var a = App.state.hfJoint[k];
    var epfFiles = (files || []).filter(function (f) { return /\.pdf$/i.test(f.name); });
    if (!epfFiles.length) return;
    App.dzState('dz-hfjinc-' + k, 'loading', 'Parsing ' + epfFiles.length + ' EPF statement(s) ...');
    try {
      var results = [];
      for (var i = 0; i < epfFiles.length; i++) {
        results.push(await E.extractFromEPFStatement(epfFiles[i]));
      }
      var epfName = '', epfIC = '';
      results.forEach(function (r) {
        if (!epfName && r.name) epfName = r.name;
        if (!epfIC && r.ic) epfIC = r.ic;
      });

      var identityNote = '';
      var jInfo = App.identityMatchInfo(epfName, epfIC, a.name, a.ic);
      var mismatch = jInfo.ok ? '' : jInfo.reason;
      if (jInfo.ok && jInfo.note) identityNote = 'EPF statement: ' + jInfo.note;
      if (!mismatch && (a.epf.holderName || a.epf.holderIC)) {
        var jInfo2 = App.identityMatchInfo(epfName, epfIC, a.epf.holderName, a.epf.holderIC);
        mismatch = jInfo2.ok ? '' : jInfo2.reason;
        if (jInfo2.ok && jInfo2.note) identityNote = 'EPF statement: ' + jInfo2.note;
      }
      if (mismatch) {
        App.modal.alert(mismatch + '\n\nNothing was loaded. Attach the EPF/KWSP statement ' +
          'belonging to Joint Applicant ' + k + '.',
          { type: 'error', title: 'EPF statement rejected' });
        App.dzState('dz-hfjinc-' + k, 'error', 'EPF statement rejected - identity does not match ' +
          'Joint Applicant ' + k + ': ' + esc(mismatch.replace(/\n/g, '; ')) + '. Nothing was loaded' +
          (a.epf.months.length ? ' and the ' + a.epf.months.length + ' month(s) already attached are unchanged.' : '.'));
        return;
      }

      if (App.rememberEpfHolder) App.rememberEpfHolder(a.epf, results);
      var prior = a.epf.parsedMonths || [];
      var months = E.mergeEPFMonths([{ months: prior }].concat(results));
      if (!months.length) throw new Error('No contribution rows recognised in the PDF(s).');
      var added = months.length - prior.length;

      a.incomeMode = 'EPF';

      a.incomeSource = 'DOC';
      App.hfJointIncomeEdit[k] = false;
      a.epf.parsedMonths = months;
      a.epf.months = months.map(function (m) {
        return {
          label: m.label, employee: m.employee, edited: false,

          orig: {
            label: m.label == null ? '' : m.label,
            employee: m.employee == null ? '' : m.employee
          }
        };
      });

      while (a.epf.months.length < 12) a.epf.months.push({ label: '', employee: '', edited: false });
      rerenderHFJoint();
      App.dzState('dz-hfjinc-' + k, 'success',
        'EPF statement' + (epfFiles.length > 1 ? 's' : '') + ' parsed (' + epfFiles.length +
        ' file' + (epfFiles.length > 1 ? 's' : '') + '): ' + months.length + ' months loaded (' +
        months[0].label + ' to ' + months[months.length - 1].label + ')' +
        (prior.length ? ' - ' + (added > 0 ? added + ' new month' + (added === 1 ? '' : 's') +
          ' merged with the ' + prior.length + ' already attached' : 'already-attached months refreshed') : '') +
        '. Attach another year to extend the timeline.' +
        (identityNote ? ' ' + identityNote : ''));
    } catch (e) {
      App.dzState('dz-hfjinc-' + k, 'error', 'EPF parsing failed: ' + esc(e.message) + ' - enter the months manually.');
      console.error(e);
    }
  }

  async function handleHFJointPDF(k, files) {
    var file = files[0];
    if (!file) return;
    var a = App.state.hfJoint[k];
    App.dzState('dz-hfj-' + k, 'loading', 'Reading ' + esc(file.name) + ' ...');
    try {
      var res = await E.extractFromExperian(file);

      var preInfo = App.jointIncomeMismatch
        ? App.jointIncomeMismatch(a, res.name, res.icNumber) : null;
      var preMismatch = preInfo && !preInfo.ok ? preInfo.reason : '';
      if (preMismatch) {
        App.modal.alert(
          'The EPF statement already attached for Joint Applicant ' + k +
          ' belongs to a different person:\n\n' + preMismatch +
          '\n\nNothing was loaded. Clear that applicant or attach their correct report.',
          { type: 'error', title: 'Experian report rejected' });
        App.dzState('dz-hfj-' + k, 'error', 'Report rejected - it does not match the EPF ' +
          'already attached for Joint Applicant ' + k + ': ' +
          esc(preMismatch.replace(/\n/g, ' | ')) + '. Nothing was loaded.');
        return;
      }
      if (res.name) a.name = res.name;
      if (res.icNumber) a.ic = res.icNumber;
      if (res.iScore != null) a.iScore = res.iScore;
      if (res.reportDate) a.reportDate = res.reportDate;
      a.ccris = res.records.concat(res.nlciRecords);
      App.fillCardOverrides(a.ccris);

      App.relinkBtList(a.ccris, a.bt);
      rerenderHFJointCCRIS();
      if (preInfo && preInfo.ok && preInfo.note) {
        App.dzState('dz-hfj-' + k, 'success', 'EPF statement: ' + preInfo.note);
      } else {
        App.dzState('dz-hfj-' + k, '', '');
      }
    } catch (e) {
      App.dzState('dz-hfj-' + k, 'error', 'Extraction failed: ' + esc(e.message) +
        ' - you can still key in the CCRIS rows manually.');
      console.error(e);
    }
  }

  /* The settlement table's outstanding total - Term 2 of the Home One
     Account takes this amount unless the user types their own. */
  function hoaBtOutstanding() {
    var total = 0;
    ((App.state && App.state.bt) || []).forEach(function (r) {
      total += Math.abs(num(r.outstanding));
    });
    return total;
  }

  /* Hand cash tops the two terms up to the property value. */
  function hoaAutoHandCash(ho) {
    var pv = num(ho && ho.propertyValue);
    if (!(pv > 0)) return 0;
    var t1 = (ho && ho.t1) || {};
    var t1Total = num(t1.financing) + num(t1.renovation) + num(t1.mrtt) +
      num(t1.valuation) + num(t1.legal);
    var t2Fin = num(ho && ho.t2 && ho.t2.financing);
    var gap = pv - (t1Total + t2Fin);
    return gap > 0 ? Math.round(gap * 100) / 100 : 0;
  }

  /* ---------------- hf form ---------------- */
App.renderHF = function () {
    var h = App.state.hf;

    var finGrid;
    if (h.product === 'HOME ONE ACCOUNT') {
      var ho = h.hoa;
      /* Term 2 carries financing, tenure and spread only. */
      if (ho.t2) {
        ho.t2.renovation = '0'; ho.t2.mrtt = '0';
        ho.t2.valuation = '0'; ho.t2.legal = '0';
        ho.t2.sbrPct = ho.t1.sbrPct;
        if (num(ho.t2.tenureYears) > 10) ho.t2.tenureYears = '10';
        /* Term 2 is funded by the facilities being settled; hand cash is
           whatever is still needed to reach the property value. */
        if (ho.t2.financingAuto !== false) {
          ho.t2.financing = String(hoaBtOutstanding());
        }
        if (ho.t2.handCashAuto !== false) {
          ho.t2.handCash = String(hoaAutoHandCash(ho));
        }
      }
      var termGrid = function (t, p, coreOnly) {
        return field('Original Financing Amount', p + '-fin', t.financing) +
          (coreOnly ? field('Hand Cash', p + '-hand', t.handCash) :
            field('Renovation + Education', p + '-ren', t.renovation) +
            field('MRTT Contribution', p + '-mrtt', t.mrtt) +
            field('Valuation Cost', p + '-val', t.valuation) +
            field('Legal &amp; Stamping Cost', p + '-legal', t.legal)) +
          hfTenureField('Financing Tenure (Years)', p + '-tenure', t.tenureYears,
            coreOnly ? 10 : undefined) +
          (coreOnly ? '' : field('SBR (%)', p + '-sbr', t.sbrPct, { step: '0.01' })) +
          field('Spread on SBR (%)', p + '-spread', t.spreadPct, { step: '0.01' });
      };
      finGrid =
        '<div class="grid c3">' +
        field('Property Value', 'hoa-prop', ho.propertyValue) +
        field('Monthly CTF Installment', 'hf-ctf', h.ctf) +
        '</div>' +
        '<div class="subhead">Term Financing 1</div><div class="grid c4">' + termGrid(ho.t1, 'hoa1') + '</div>' +
        '<div class="subhead">Term Financing 2</div><div class="grid c4">' + termGrid(ho.t2, 'hoa2', true) + '</div>';
    } else {
      finGrid =
        '<div class="grid c3">' +
        field('Property Value', 'hf-prop', h.propertyValue) +
        field('Original Financing Amount', 'hf-fin', h.financing) +
        field('MRTT Contribution', 'hf-mrtt', h.mrtt) +
        field('Valuation Cost', 'hf-val', h.valuation) +
        field('Legal &amp; Stamping Cost', 'hf-legal', h.legal) +
        hfTenureField('Financing Tenure (Years)', 'hf-tenure', h.tenureYears) +
        field('SBR (%)', 'hf-sbr', h.sbrPct, { step: '0.01' }) +
        field('Spread on SBR (%)', 'hf-spread', h.spreadPct, { step: '0.01' }) +
        field('Monthly CTF Installment', 'hf-ctf', h.ctf) +
        '</div>';
    }

    var dsrBody =
      '<div class="subhead">' + esc(h.product) + '</div>' +
      finGrid +
      '<div id="hf-out"></div>';

    /* Property Fin (Fixed) is retired: the tab is not shown and the state
       falls back to DSR. The calculation stays in hfPricing so it can be
       brought back later. */
    /* DSR Decision is the only view on the Home Financing page. The three
       BBA quotation forms live in the sidebar under the BBA group. */
    el('panel-hf').innerHTML = cardShell('card-hf', 'Home Financing', dsrBody);
    if (h.product === 'HOME ONE ACCOUNT') {
      bindNum('hoa-prop', h.hoa, 'propertyValue'); bindNum('hf-ctf', h, 'ctf');
      [['hoa1', h.hoa.t1], ['hoa2', h.hoa.t2]].forEach(function (p) {
        bindNum(p[0] + '-fin', p[1], 'financing'); bindNum(p[0] + '-ren', p[1], 'renovation');
        bindNum(p[0] + '-mrtt', p[1], 'mrtt');
        bindNum(p[0] + '-val', p[1], 'valuation'); bindNum(p[0] + '-legal', p[1], 'legal');
        bindNum(p[0] + '-hand', p[1], 'handCash');
        bindTenureSelect(p[0] + '-tenure', p[1], 'tenureYears'); bindNum(p[0] + '-sbr', p[1], 'sbrPct');
        bindNum(p[0] + '-spread', p[1], 'spreadPct');
      });
      /* Term 2 financing follows the BT outstanding; typing over it fixes the
         figure, clearing it goes back to the automatic amount. */
      var hoa2Fin = el('hoa2-fin');
      if (hoa2Fin) {
        hoa2Fin.title = 'Auto: total outstanding in the Balance Transfer / Facilities To Be Settled table. Type your own figure to override, clear it to go back to auto.';
        var hoa2FinPrev = hoa2Fin.oninput;
        hoa2Fin.oninput = function () {
          App.state.hf.hoa.t2.financingAuto = String(this.value).trim() === '';
          if (hoa2FinPrev) hoa2FinPrev.call(this);
        };
      }
      var hoa2Hand = el('hoa2-hand');
      if (hoa2Hand) {
        hoa2Hand.title = 'Auto: property value less Term 1 and Term 2 financing. Type your own figure to override, clear it to go back to auto.';
        var hoa2HandPrev = hoa2Hand.oninput;
        hoa2Hand.oninput = function () {
          App.state.hf.hoa.t2.handCashAuto = String(this.value).trim() === '';
          if (hoa2HandPrev) hoa2HandPrev.call(this);
        };
      }
      /* Term 2 shares term 1's SBR - only the spread differs. */
      var hoaSbrInput = el('hoa1-sbr');
      if (hoaSbrInput) {
        var hoaSbrPrev = hoaSbrInput.oninput;
        hoaSbrInput.oninput = function () {
          if (hoaSbrPrev) hoaSbrPrev.call(this);
          App.state.hf.hoa.t2.sbrPct = this.value;
        };
      }
    } else {
      bindNum('hf-prop', h, 'propertyValue'); bindNum('hf-fin', h, 'financing');
      bindNum('hf-mrtt', h, 'mrtt'); bindNum('hf-val', h, 'valuation');
      bindNum('hf-legal', h, 'legal'); bindTenureSelect('hf-tenure', h, 'tenureYears');
      bindNum('hf-sbr', h, 'sbrPct'); bindNum('hf-spread', h, 'spreadPct');
      bindNum('hf-ctf', h, 'ctf');
    }
  };

  /* ---------------- hf calculation ---------------- */
App.computeHF = function () {
    var s = App.state, h = s.hf;

    if (h.product === 'HOME ONE ACCOUNT' && h.hoa.t2) {
      if (h.hoa.t2.financingAuto !== false) {
        h.hoa.t2.financing = String(hoaBtOutstanding());
      }
      if (h.hoa.t2.handCashAuto !== false) {
        h.hoa.t2.handCash = String(hoaAutoHandCash(h.hoa));
      }
    }

    return E.computeHFSummary({
      applicants: hfApplicants(),
      customerType: s.customer.type,
      product: h.product,
      hf: h, hoa: h.hoa, ctf: h.ctf
    });
  };

  /* Mirrors the approved Home One Excel sheet: rows c1..t, totals column. */
  function hoaFinTable(r, s) {
    var hoa = s.hf.hoa;
    var pv = num(hoa.propertyValue);
    var ceilingPct = num(hoa.ceilingPct) || 10;
    var ceiling = ceilingPct / 100;

    function term(t) {
      var financing = num(t.financing) + num(t.handCash);
      var renovation = num(t.renovation);
      var mrtt = num(t.mrtt), valuation = num(t.valuation), legal = num(t.legal);
      var fec = valuation + legal;
      var total = financing + renovation + mrtt + fec;
      var tenure = num(t.tenureYears);
      var sbr = num(t.sbrPct), spread = num(t.spreadPct);
      var effective = (sbr + spread) / 100;
      return {
        financing: financing, renovation: renovation, mrtt: mrtt,
        valuation: valuation, legal: legal, fec: fec, total: total,
        tenure: tenure, sbr: sbr, spread: spread, effective: effective,
        origMof: pv > 0 ? (financing + renovation) / pv : 0,
        fecMof: pv > 0 ? fec / pv : 0,
        mrttMof: pv > 0 ? (mrtt + fec) / pv : 0,
        totalMof: pv > 0 ? total / pv : 0,
        selling: E.sellingPrice(ceiling, tenure, total),
        instCeiling: E.monthlyInstalment(ceiling, tenure, total),
        instEffective: E.monthlyInstalment(effective, tenure, total)
      };
    }

    var a = term(hoa.t1);
    /* One SBR for both terms; only the spread differs. Term 2 has no fees. */
    var b = term({
      financing: hoa.t2.financing, handCash: hoa.t2.handCash,
      renovation: 0, mrtt: 0, valuation: 0, legal: 0,
      tenureYears: hoa.t2.tenureYears, sbrPct: hoa.t1.sbrPct, spreadPct: hoa.t2.spreadPct
    });
    var valuation = a.valuation + b.valuation;
    var legal = a.legal + b.legal;
    var mrtt = a.mrtt + b.mrtt;
    var fec = a.fec + b.fec;
    var total = a.total + b.total;
    var original = a.financing + a.renovation + b.financing + b.renovation;
    var selling = a.selling + b.selling;
    var instCeiling = a.instCeiling + b.instCeiling;
    var instEffective = a.instEffective + b.instEffective;
    var mrttFecRatio = pv > 0 ? (mrtt + fec) / pv : 0;

    function pct(v) { return fmtPct(v, 2); }
    function yrs(v) { return num(v) ? String(num(v)) : ''; }

    var rows = [
      ['Property Value', '', '', fmt(pv)],
      ['Original Financing Amount', fmt(a.financing), fmt(b.financing), fmt(a.financing + b.financing)],
      ['Renovation + Education', fmt(a.renovation), fmt(b.renovation), fmt(a.renovation + b.renovation)],
      ['MRTT Contribution', fmt(a.mrtt), fmt(b.mrtt), fmt(mrtt)],
      ['Valuation Cost', fmt(a.valuation), fmt(b.valuation), fmt(valuation)],
      ['Legal &amp; Stamping Cost', fmt(a.legal), fmt(b.legal), fmt(legal)],
      ['FEC (Entry Costs)', fmt(a.fec), fmt(b.fec), fmt(fec)],
      ['Financing Tenure (Years)', yrs(a.tenure), yrs(b.tenure), ''],
      ['Total Financing Amount', fmt(a.total), fmt(b.total), fmt(total), true],
      ['Original HF MOF', pct(a.origMof), pct(b.origMof), pct(pv > 0 ? original / pv : 0)],
      ['FEC MOF', pct(a.fecMof), pct(b.fecMof), pct(pv > 0 ? fec / pv : 0)],
      ['MRTT MOF (Inclusive FEC)', pct(a.mrttMof), pct(b.mrttMof), pct(pv > 0 ? (mrtt + fec) / pv : 0)],
      ['Total Margin of Financing (MOF)', pct(a.totalMof), pct(b.totalMof), pct(pv > 0 ? total / pv : 0), true],
      ['Ceiling Rate', pct(ceiling), pct(ceiling), pct(ceiling)],
      ['Selling Price (Based on Ceiling Rate)', fmt(a.selling), fmt(b.selling), fmt(selling)],
      ['Instalment Based on Ceiling Rate', fmt(a.instCeiling), fmt(b.instCeiling), fmt(instCeiling), true],
      ['Standardised Base Rate (SBR)', pct(a.sbr / 100), pct(b.sbr / 100), ''],
      ['Spread on SBR ( + or - )', pct(a.spread / 100), pct(b.spread / 100), ''],
      ['Effective Rate', pct(a.effective), pct(b.effective), ''],
      ['Instalment Based on Effective Rate', fmt(a.instEffective), fmt(b.instEffective), fmt(instEffective), true]
    ];

    var body = rows.map(function (rw) {
      var cls = rw[4] ? ' class="hoa-emph"' : '';
      return '<tr' + cls + '><td class="hoa-lbl">' + rw[0] + '</td>' +
        '<td class="num">' + (rw[1] === '' ? '-' : rw[1]) + '</td>' +
        '<td class="num">' + (rw[2] === '' ? '-' : rw[2]) + '</td>' +
        '<td class="num hoa-total">' + (rw[3] === '' ? '-' : rw[3]) + '</td></tr>';
    }).join('');

    return '<div class="tbl-wrap"><table class="tbl hoa-tbl">' +
      '<thead><tr><th>Facility</th><th class="num">Term Financing 1</th>' +
      '<th class="num">Term Financing 2</th><th class="num">Total</th></tr></thead>' +
      '<tbody>' + body + '</tbody></table></div>' +
      '<p class="hoa-note">Note: MRTT + FEC cost is ' +
      (mrttFecRatio <= 0.10 ? 'within' : 'exceeded') + ' 10%</p>';
  }

  App.refreshHFJointBlocks = function () {
    var s = App.state;
    if (!(s.hfJoint.A.enabled || s.hfJoint.B.enabled)) return;
    var r = App.computeHF();
    ['A', 'B'].forEach(function (k) {
      var a = s.hfJoint[k];
      if (!a || !a.enabled) return;
      a.ccris.forEach(function (row, i) {
        var cell = el('hfj-commit-' + k + '-' + i);
        if (!cell) return;
        var lc = E.lineCommitment(row, r.hfType, 'HF');
        cell.textContent = amt(lc.commitment);
        cell.classList.toggle('override', lc.overridden);

        var box0 = el('hfj-box-' + k);
        var ov = box0 && box0.querySelector('[data-hfjccris="' + k + '"] tr[data-i="' + i + '"] input[data-f="override"]');
        if (ov && document.activeElement !== ov) {
          var want = row.override == null ? '' : String(row.override);
          if (ov.value !== want) ov.value = want;
          ov.classList.toggle('has-value', E.hasOverride(want));
        }
      });
      (a.bt || []).forEach(function (row, i) {
        var cell = el('hfj-btrep-' + k + '-' + i);

        if (cell) cell.textContent = amt(App.btRepaymentOf(row, 'HF'));

        var boxB = el('hfj-box-' + k);
        var trB = boxB && boxB.querySelector('[data-hfjbt="' + k + '"] tr[data-bti="' + i + '"]');
        if (App.btLinkResolve(a.ccris, row) >= 0) {
          var oi = trB && trB.querySelector('input[data-btf="outstanding"]');
          if (oi && oi.value !== String(row.outstanding == null ? '' : row.outstanding)) {
            oi.value = String(row.outstanding == null ? '' : row.outstanding);
          }
        }
        var ri = trB && trB.querySelector('input[data-btf="repayment"]');
        var jrepWant = App.btRepaymentOf(row, 'HF');
        jrepWant = jrepWant ? String(Math.round(jrepWant * 100) / 100) : '';
        if (ri && document.activeElement !== ri && ri.value !== jrepWant) {
          ri.value = jrepWant;
        }
      });
      var totals = null;
      r.perApplicant.forEach(function (p) { if (p.key === k) totals = p; });
      if (totals) {
        var t55 = el('hfj-total-' + k); if (t55) t55.textContent = amt(totals.l55);
        var t56 = el('hfj-bt-total-' + k); if (t56) t56.textContent = amt(totals.l56);
        var t57 = el('hfj-grand-' + k); if (t57) t57.textContent = amt(totals.l57);
      }
      var nameEl = el('hfj-name-' + k); if (nameEl) nameEl.textContent = a.name || '-';
      var icEl = el('hfj-ic-' + k); if (icEl) icEl.textContent = E.formatIC(a.ic) || '-';
      var isEl = el('hfj-iscore-' + k); if (isEl) isEl.textContent = (a.iScore || a.iScore === 0) ? a.iScore : '-';
      var ageCell = el('hfj-age-' + k);
      if (ageCell) {
        var age = E.calculateAgeFromIC(a.ic);
        ageCell.textContent = age != null ? age + ' years' : '-';
      }

      var set = function (id, v) { var cc = el(id); if (cc) cc.textContent = fmt(v); };
      var setText = function (id, v) { var cc = el(id); if (cc) cc.textContent = v; };
      var pers = applicantPersonalIncome(k);
      if (a.type === 'BIZMAN') {
        var bz = E.calcBizmanHF(a.bizman);
        set('hfj-inc-bizcredit-' + k, bz.bizAvgCredit);
        set('hfj-inc-bizbus-' + k, bz.monthlyBusinessIncome);
        set('hfj-inc-bizpers-' + k, bz.monthlyPersonalIncome);
      } else if (a.incomeMode === 'EPF') {
        var ei = E.calcEPFIncome((a.epf.months || []).map(function (m) { return m.employee; }),
          a.epf.epfRatePct, a.epf.deductions, a.epf.deductionsAuto,
          App.pcbProfile ? App.pcbProfile() : null);
        (ei.monthlyIncomes || []).forEach(function (v, i) {
          var cell = el('hfj-epf-mi-' + k + '-' + i);
          if (cell) cell.textContent = fmt(v);
        });
        var jbox = el('hfj-box-' + k);
        var jeff = ei.deductions || {};
        [['epf', jeff.epf], ['socso', jeff.socso]].forEach(function (p2) {
          var inp = jbox && jbox.querySelector('[data-jedf="' + p2[0] + '"]');
          if (!inp) return;
          if (document.activeElement === inp && String(inp.value).trim() !== '') return;
          var want = String(Math.round((parseFloat(p2[1]) || 0) * 100) / 100);
          if (inp.value !== want) inp.value = want;
        });
        set('hfj-inc-fixed-' + k, ei.fixedIncome);
        set('hfj-inc-var-' + k, ei.variableRaw);
        setText('hfj-inc-itype-' + k, ei.incomeType);
      } else {
        var mi = E.calcNormalManual(a.months || []);
        set('hfj-inc-basic-' + k, mi.basicRecog);
        set('hfj-inc-other-' + k, mi.avgOther);
        set('hfj-inc-ded-' + k, mi.average60EPF + mi.avgPCB + mi.avgSocso);
      }
      set('hfj-inc-gross-' + k, pers.gross);
      set('hfj-inc-net-' + k, pers.net);
    });
  };

  /* Financing detail block shared by the HF panel and the HF + CC combined view. */
  function financingBlock(r, s) {
    if (r.isHOA) return hoaFinTable(r, s);
    return '<div class="tile-grid">' +
      tile('FEC (Entry Cost)', fmt(r.fec)) +
      tile('Total Financing Amount', fmt(r.totalFinancing)) +
      tile('Total Margin of Financing', fmtPct(r.totalMOF)) +
      tile('Effective Rate (SBR + Spread)', fmtPct(r.effectiveRate, 2)) +
      tile('Instalment Based on Effective Rate', fmt(r.instalment), 'accent') +
      '</div>';
  }

  /* HF result card, reused by the HF panel and the PF + HF combined view. */
  function hfResultCardHtml(r, s, title, showVerdict) {
    var netIncome = (r.income && r.income.netIncome) || 0;
    var ndi = netIncome - r.newCommitment;
    var proposed = r.ctf !== 0 ? r.ctf : r.instalment;
    var currentDSR = netIncome > 0 ? r.grandTotal / netIncome : 0;
    var beforeBTDSR = netIncome > 0 ? (r.totalCommitment + proposed) / netIncome : 0;

    return App.resultBlocks.resultCard({
      title: title || 'Result',
      dsr: r.newDSR,
      cards: [
        { label: 'Monthly Instalment', value: fmt(r.instalment), cls: 'accent' },
        { label: 'Monthly CTF Installment', value: fmt(r.ctf) },
        { label: 'Existing Commitment', value: fmt(r.grandTotal) },
        { label: 'New Commitment', value: fmt(r.newCommitment) },
        { label: 'NDI', value: fmt(ndi), cls: ndi > 0 ? 'good' : 'accent' },
        { label: 'Current DSR', value: fmtPct(currentDSR, DSR_DP) },
        { label: 'DSR Before BT', value: fmtPct(beforeBTDSR, DSR_DP) },
        { label: 'DSR After BT', value: fmtPct(r.newDSR, DSR_DP) }
      ]
    });
  }

  function hfProposedFinancing(r, s) {
    return r.isHOA
      ? num(s.hf.hoa.t1.financing) + num(s.hf.hoa.t2.financing)
      : num(s.hf.financing);
  }

  /* PF + HF with a single applicant: both results and the shared sections in one block. */
  function pfHfCombinedHtml(r, s) {
    var R = App.resultBlocks;
    var computed = App.computed;
    var pfApp = (s.pf.apps || [])[0];
    if (!pfApp || !R) return '';

    var pf = App.computePFApp(pfApp);
    var pfResult = App.pfAppResultCardHtml ? App.pfAppResultCardHtml(pfApp) : '';
    var hfResult = hfResultCardHtml(r, s, 'Home Financing', false);
    var finBlock = financingBlock(r, s);

    var net = (r.income && r.income.netIncome) || 0;
    var proposedHf = r.ctf !== 0 ? r.ctf : r.instalment;
    var combinedCommit = (computed.grandTotal || 0) + pf.instalment + proposedHf;
    var uplift = (computed.stressTotal || 0) - (computed.totalCommitment || 0);
    var stressCommit = combinedCommit + uplift;
    var stressDsr = net > 0 ? stressCommit / net : 0;
    var stressNdi = net - stressCommit;
    var combinedNdi = net - combinedCommit;
    var enh = E.ndiV2.compute({
      netIncome: net,
      ndi: combinedNdi,
      location: s.customer.workplaceLocation,
      household: s.customer.householdSize
    });
    var stressDsrV2 = enh.assumedNetIncome > 0 ? combinedCommit / enh.assumedNetIncome : 0;

    var unsecCommit = Math.max(0,
      (computed.unsecuredTotal || 0) + pf.instalment - (computed.btTotal || 0));
    var unsecDsr = net > 0 ? unsecCommit / net : 0;
    var unsecOutstanding = (computed.unsecuredOutstanding || 0) + num(pfApp.amount);

    var hfAgg = E.assetAggregate.compute('hf', {
      rows: s.ccris || [],
      newAmount: hfProposedFinancing(r, s)
    });

    var v2Workplace = App.customerDetailsV2
      ? (App.customerDetailsV2.workplaceLabel(s.customer.workplaceLocation) || '-') : '-';
    var v2Household = App.customerDetailsV2
      ? (App.customerDetailsV2.householdLabel(s.customer.householdSize) || '-') : '-';

    return pfResult + hfResult +
      R.stress({
        old: { commit: stressCommit, ndi: stressNdi, dsr: stressDsr },
        v2: {
          applied: enh.applied,
          assumedNetIncome: enh.assumedNetIncome,
          stressNdi: enh.stressNdiV2,
          stressDsr: stressDsrV2,
          workplace: v2Workplace,
          household: v2Household
        }
      }) +
      R.unsecured({ outstanding: unsecOutstanding, newAmount: num(pfApp.amount), dsr: unsecDsr }) +
      R.aggregate({
        title: 'PF Aggregated (Outstanding)',
        short: 'PF',
        existing: pf.pfAggregate.existingPF,
        newAmount: pf.pfAggregate.newPF,
        total: pf.pfAggregate.totalPF,
        netIncome: net
      }) +
      R.aggregate({
        title: 'HF Aggregated (Outstanding)',
        short: 'HF',
        existing: hfAgg.existing,
        newAmount: hfAgg.newAmount,
        total: hfAgg.total,
        netIncome: net
      }) +
      '<div class="result-card">' +
      '<div class="rc-head"><span class="rc-title">' + esc(s.hf.product) + '</span></div>' +
      finBlock + '</div>';
  }

  App.refreshHF = function () {
    /* One SBR for both terms; only the spread differs. */
    if (App.state.hf.product === 'HOME ONE ACCOUNT' && App.state.hf.hoa.t2) {
      App.state.hf.hoa.t2.sbrPct = App.state.hf.hoa.t1.sbrPct;
      App.state.hf.hoa.t2.renovation = '0';
      App.state.hf.hoa.t2.mrtt = '0';
      App.state.hf.hoa.t2.valuation = '0';
      App.state.hf.hoa.t2.legal = '0';
    }
    var r = App.computeHF();
    if (App.state.hf.product === 'HOME ONE ACCOUNT') {
      var fin2 = el('hoa2-fin');
      if (fin2 && (document.activeElement !== fin2 ||
          String(fin2.value).trim() === '')) {
        fin2.value = App.fmtInput(App.state.hf.hoa.t2.financing, 'money');
      }
      var hand2 = el('hoa2-hand');
      if (hand2 && (document.activeElement !== hand2 ||
          String(hand2.value).trim() === '')) {
        hand2.value = App.fmtInput(App.state.hf.hoa.t2.handCash, 'money');
      }
    }
    var s = App.state;

    App.refreshHFJointBlocks();

    /* v2 NDI enhancement - additive, the legacy DSR above is untouched. */
    var netIncome = (r.income && r.income.netIncome) || 0;
    var ndi = netIncome - r.newCommitment;
    var enh = E.ndiV2.compute({
      netIncome: netIncome,
      ndi: ndi,
      location: s.customer.workplaceLocation,
      household: s.customer.householdSize
    });

    var out = el('hf-out');

    /* In HF + CC with a single applicant the results render under the CC panel. */
    var jointEnabled = !!(s.hfJoint.A.enabled || s.hfJoint.B.enabled);
    if (App.mode === 'hf-cc' && !jointEnabled) {
      if (out) out.innerHTML = '';
      return;
    }

    /* In PF + HF with a single applicant both results render in one combined block here. */
    if (App.mode === 'pf-hf' && !jointEnabled) {
      if (out) out.innerHTML = pfHfCombinedHtml(r, s);
      return;
    }

    if (out) {
      var finBlock = financingBlock(r, s);

      var inc = r.income;
      var proposed = r.ctf !== 0 ? r.ctf : r.instalment;
      var currentDSR = netIncome > 0 ? r.grandTotal / netIncome : 0;
      var beforeBTDSR = netIncome > 0 ? (r.totalCommitment + proposed) / netIncome : 0;

      /* Income already appears in Step C - repeat it only when applicants are combined. */
      var incomeCard = r.perApplicant.length > 1
        ? '<div class="result-card">' +
          '<div class="rc-head"><span class="rc-title">Income (combined, ' + r.perApplicant.length + ' applicants)</span></div>' +
          '<div class="tile-grid">' +
          tile('Basic Income', fmt(inc.basic)) +
          tile('Fixed Allowance', fmt(inc.fixedAllowance)) +
          tile('Other Income', fmt(inc.otherIncome)) +
          tile('Commission', fmt(inc.commission)) +
          tile('OT', fmt(inc.ot)) +
          tile('Gross Income', fmt(inc.grossIncome), 'accent') +
          tile('EPF', fmt(inc.epf)) +
          tile('PCB/Zakat/Tax Deduction', fmt(inc.pcb)) +
          tile('Socso', fmt(inc.socso)) +
          tile('Net Income', fmt(inc.netIncome), 'good') +
          '</div></div>'
        : '';

      /* Stress is displayed for requirement only - the summary uses the normal DSR/NDI. */
      var stressCommit = r.grandTotal + proposed + (r.stressTotal - r.totalCommitment);
      var stressDSR = netIncome > 0 ? stressCommit / netIncome : 0;
      var stressNDI = netIncome - stressCommit;
      var stressDSRV2 = enh.assumedNetIncome > 0 ? r.newCommitment / enh.assumedNetIncome : 0;

      var R = App.resultBlocks;
      var v2Workplace = App.customerDetailsV2
        ? (App.customerDetailsV2.workplaceLabel(s.customer.workplaceLocation) || '-') : '-';
      var v2Household = App.customerDetailsV2
        ? (App.customerDetailsV2.householdLabel(s.customer.householdSize) || '-') : '-';

      var proposedFinancing = r.isHOA
        ? num(s.hf.hoa.t1.financing) + num(s.hf.hoa.t2.financing)
        : num(s.hf.financing);
      var hfAggregate = E.assetAggregate.compute('hf', {
        rows: s.ccris,
        newAmount: proposedFinancing
      });
      var unsecuredDsr = netIncome > 0 ? (App.computed.unsecuredTotal || 0) / netIncome : 0;

      /* In PF + HF the personal financing is unsecured too, so the shared
         exposure card has to carry the PF amounts, not just the CCRIS base. */
      var pfNewUnsecured = 0;
      var pfInstTotal = 0;
      var unsecExisting = App.computed.unsecuredOutstanding || 0;
      var unsecCommitBase = App.computed.unsecuredTotal || 0;
      var unsecBtTotal = App.computed.btTotal || 0;
      if (App.mode === 'pf-hf') {
        (s.pf.apps || []).forEach(function (pfAppRow) {
          pfNewUnsecured += num(pfAppRow.amount);
          pfInstTotal += App.computePFApp(pfAppRow).instalment || 0;
        });
      }
      if (App.mode === 'pf-hf' || App.mode === 'hf') {
        /* joint applicants carry their own unsecured lines, class and transfers */
        ['A', 'B'].forEach(function (k) {
          var ja = s.hfJoint && s.hfJoint[k];
          if (!ja || !ja.enabled) return;
          var jaGross = applicantPersonalIncome(k).gross;
          var jaType = jaGross >= E.CONFIG.classBreak ? 'TYPE B' : 'TYPE A';
          (ja.ccris || []).forEach(function (row) {
            if (E.isUnsecuredLine(row)) unsecExisting += Math.abs(num(row.outstanding));
          });
          (ja.bt || []).forEach(function (b) {
            unsecBtTotal += App.btRepaymentOf(b, 'HF');
          });
          unsecCommitBase += E.totalCommitments(ja.ccris || [], jaType, 'HF').unsecuredTotal;
        });
      }
      var unsecCommit = Math.max(0, unsecCommitBase + pfInstTotal - unsecBtTotal);
      unsecuredDsr = netIncome > 0 ? unsecCommit / netIncome : 0;
      var unsecOutstandingTotal = unsecExisting + pfNewUnsecured;

      out.innerHTML = incomeCard +
        hfResultCardHtml(r, s, 'Result', true) +
        R.stress({
          old: { commit: stressCommit, ndi: stressNDI, dsr: stressDSR },
          v2: {
            applied: enh.applied,
            assumedNetIncome: enh.assumedNetIncome,
            stressNdi: enh.stressNdiV2,
            stressDsr: stressDSRV2,
            workplace: v2Workplace,
            household: v2Household
          }
        }) +
        (App.mode === 'hf-cc' ? '' : R.unsecured({
          outstanding: unsecOutstandingTotal,
          newAmount: pfNewUnsecured,
          dsr: unsecuredDsr
        })) +
        R.aggregate({
          title: 'HF Aggregated (Outstanding)',
          short: 'HF',
          existing: hfAggregate.existing,
          newAmount: hfAggregate.newAmount,
          total: hfAggregate.total,
          netIncome: netIncome
        }) +
        '<div class="result-card">' +
        '<div class="rc-head"><span class="rc-title">' + esc(s.hf.product) + '</span></div>' +
        finBlock + '</div>';
    }
  };

  /* ---------------- HF + CC combined view helpers ---------------- */
  App.hfFinancingBlockHtml = function () {
    return financingBlock(App.computeHF(), App.state);
  };

  App.hfResultCardHtml = function () {
    var r = App.computeHF();
    var netIncome = (r.income && r.income.netIncome) || 0;
    var ndi = netIncome - r.newCommitment;
    var proposed = r.ctf !== 0 ? r.ctf : r.instalment;
    var currentDSR = netIncome > 0 ? r.grandTotal / netIncome : 0;
    var beforeBTDSR = netIncome > 0 ? (r.totalCommitment + proposed) / netIncome : 0;

    return App.resultBlocks.resultCard({
      title: 'Home Financing',
      dsr: r.newDSR,
      cards: [
        { label: 'Monthly Instalment', value: fmt(r.instalment), cls: 'accent' },
        { label: 'Monthly CTF Installment', value: fmt(r.ctf) },
        { label: 'Existing Commitment', value: fmt(r.grandTotal) },
        { label: 'New Commitment', value: fmt(r.newCommitment) },
        { label: 'NDI', value: fmt(ndi), cls: ndi > 0 ? 'good' : 'accent' },
        { label: 'Current DSR', value: fmtPct(currentDSR, DSR_DP) },
        { label: 'DSR Before BT', value: fmtPct(beforeBTDSR, DSR_DP) },
        { label: 'DSR After BT', value: fmtPct(r.newDSR, DSR_DP) }
      ]
    });
  };

  App.hfAggregateValues = function () {
    var r = App.computeHF();
    var s = App.state;
    var proposedFinancing = r.isHOA
      ? num(s.hf.hoa.t1.financing) + num(s.hf.hoa.t2.financing)
      : num(s.hf.financing);
    return window.Engine.assetAggregate.compute('hf', {
      rows: s.ccris,
      newAmount: proposedFinancing
    });
  };

  /* ---------------- B2 pricing sub-calculators (quotation only) ---------------- */
  function renderHFPricingTab(container, tab) {
    var hp = App.state.hfPricing;
    var html = '';

    if (tab === 'structured' || tab === 'puc') {
      var o = tab === 'puc' ? hp.puc : hp.structured;
      html += '<div class="grid c3">' +
        field('Property Value', 'hpx-prop', o.propertyValue) +
        field('Original Financing Amount', 'hpx-fin', o.financing) +
        field('MRTT Contribution', 'hpx-mrtt', o.mrtt) +
        field('Valuation Cost', 'hpx-val', o.valuation) +
        field('Legal &amp; Stamping', 'hpx-legal', o.legal) +
        hfTenureField('Tenure (years)', 'hpx-tenure', o.tenureYears) +
        (tab === 'puc' ? field('Grace Period (years)', 'hpx-grace', o.graceYears) : '') +
        field('Ceiling Rate (%)', 'hpx-ceil', o.ceilingPct, { step: '0.01' }) +
        field('Base / SBR (%)', 'hpx-base', o.basePct, { step: '0.01' }) +
        field('Spread (%)', 'hpx-spread', o.spreadPct, { step: '0.01' }) +
        '</div><div id="hfp-out"></div>';
      container.innerHTML = html;
      bindNum('hpx-prop', o, 'propertyValue'); bindNum('hpx-fin', o, 'financing');
      bindNum('hpx-mrtt', o, 'mrtt'); bindNum('hpx-val', o, 'valuation');
      bindNum('hpx-legal', o, 'legal'); bindTenureSelect('hpx-tenure', o, 'tenureYears');
      bindNum('hpx-ceil', o, 'ceilingPct'); bindNum('hpx-base', o, 'basePct');
      bindNum('hpx-spread', o, 'spreadPct');
      if (tab === 'puc') bindNum('hpx-grace', o, 'graceYears');
    } else if (tab === 'fixed') {
      var f = hp.fixed;
      html += '<div class="grid c3">' +
        field('Property Value', 'hpf-prop', f.propertyValue) +
        field('Financing Amount', 'hpf-fin', f.financing) +
        field('MRTT', 'hpf-mrtt', f.mrtt) +
        field('Valuation Cost', 'hpf-val', f.valuation) +
        field('Legal &amp; Stamping', 'hpf-legal', f.legal) +
        hfTenureField('Tenure (years)', 'hpf-tenure', f.tenureYears) +
        field('Fixed Rate (%)', 'hpf-rate', f.ratePct, { step: '0.01' }) +
        '</div><div id="hfp-out"></div>';
      container.innerHTML = html;
      bindNum('hpf-prop', f, 'propertyValue'); bindNum('hpf-fin', f, 'financing');
      bindNum('hpf-mrtt', f, 'mrtt'); bindNum('hpf-val', f, 'valuation');
      bindNum('hpf-legal', f, 'legal'); bindTenureSelect('hpf-tenure', f, 'tenureYears');
      bindNum('hpf-rate', f, 'ratePct');
    } else if (tab === 'homeone') {
      var ho = hp.homeOne;
      /* Term 2 carries financing, tenure and spread only. */
      if (ho.t2) {
        ho.t2.renovation = '0'; ho.t2.mrtt = '0';
        ho.t2.valuation = '0'; ho.t2.legal = '0';
        if (num(ho.t2.tenureYears) > 10) ho.t2.tenureYears = '10';
      }
      function hoTermInputs(t, p, coreOnly) {
        return field('Original Financing Amount', p + '-fin', t.financing) +
          (coreOnly ? '' :
            field('Renovation + Education', p + '-ren', t.renovation) +
            field('MRTT Contribution', p + '-mrtt', t.mrtt) +
            field('Valuation Cost', p + '-val', t.valuation) +
            field('Legal &amp; Stamping', p + '-legal', t.legal)) +
          hfTenureField('Financing Tenure (Years)', p + '-tenure', t.tenureYears,
            coreOnly ? 10 : undefined) +
          field('Spread on SBR (%)', p + '-spread', t.spreadPct, { step: '0.01' });
      }
      html += '<div class="grid c3">' +
        field('Property Value', 'hph-prop', ho.propertyValue) +
        field('Standardised Base Rate SBR (%)', 'hph-sbr', ho.sbrPct, { step: '0.01' }) +
        field('Ceiling Rate (%)', 'hph-ceil', ho.ceilingPct, { step: '0.01' }) +
        '</div>' +
        '<div class="subhead">Term Financing 1</div><div class="grid c4">' + hoTermInputs(ho.t1, 'hph1') + '</div>' +
        '<div class="subhead">Term Financing 2</div><div class="grid c4">' + hoTermInputs(ho.t2, 'hph2', true) + '</div>' +
        '<div id="hfp-out"></div>';
      container.innerHTML = html;
      bindNum('hph-prop', ho, 'propertyValue');
      bindNum('hph-sbr', ho, 'sbrPct'); bindNum('hph-ceil', ho, 'ceilingPct');
      [['hph1', ho.t1], ['hph2', ho.t2]].forEach(function (pr) {
        bindNum(pr[0] + '-fin', pr[1], 'financing'); bindNum(pr[0] + '-ren', pr[1], 'renovation');
        bindNum(pr[0] + '-mrtt', pr[1], 'mrtt'); bindNum(pr[0] + '-val', pr[1], 'valuation');
        bindNum(pr[0] + '-legal', pr[1], 'legal'); bindTenureSelect(pr[0] + '-tenure', pr[1], 'tenureYears');
        bindNum(pr[0] + '-spread', pr[1], 'spreadPct');
      });
    }
  }

  function refreshHFPricing(tab) {
    var out = el('hfp-out');
    if (!out) return;
    var hp = App.state.hfPricing, html = '';
    tab = tab || App.bbaTab || 'structured';

    function pct(v) { return num(v) / 100; }

    if (tab === 'structured') {
      var o = hp.structured;
      var r = E.hfStructured({
        propertyValue: o.propertyValue, financing: o.financing, mrtt: o.mrtt,
        valuation: o.valuation, legal: o.legal, tenureYears: o.tenureYears,
        ceilingRate: pct(o.ceilingPct), baseRate: pct(o.basePct), spread: pct(o.spreadPct)
      });
      html = '<div class="tile-grid" style="margin-top:12px">' +
        tile('FEC (Entry Cost)', fmt(r.fec)) +
        tile('Total Financing', fmt(r.totalFinancing)) +
        tile('Original HF MOF', fmtPct(r.origMOF)) +
        tile('Total MOF', fmtPct(r.totalMOF)) +
        tile('Effective Rate', fmtPct(r.effectiveRate, 2)) +
        tile('Selling Price @ Ceiling', fmt(r.sellingPrice), 'accent') +
        tile('Instalment @ Ceiling', fmt(r.instalmentCeiling)) +
        tile('Instalment @ Effective', fmt(r.instalmentEffective), 'good') +
        '</div>';
    } else if (tab === 'fixed') {
      var f = hp.fixed;
      var rf = E.hfFixed({
        propertyValue: f.propertyValue, financing: f.financing, mrtt: f.mrtt,
        valuation: f.valuation, legal: f.legal, tenureYears: f.tenureYears,
        rate: pct(f.ratePct)
      });
      html = '<div class="tile-grid" style="margin-top:12px">' +
        tile('Entry Costs', fmt(rf.entryCosts)) +
        tile('3% Entry Guide', fmt(rf.entryGuide3pct)) +
        tile('Total Financing', fmt(rf.totalFinancing)) +
        tile('HF MOF', fmtPct(rf.hfMOF)) +
        tile('Total MOF', fmtPct(rf.totalMOF)) +
        tile('Selling Price', fmt(rf.sellingPrice), 'accent') +
        tile('Monthly Instalment', fmt(rf.instalment), 'good') +
        '</div>';
    } else if (tab === 'puc') {
      var pz = hp.puc;
      var rp = E.hfPUC({
        propertyValue: pz.propertyValue, financing: pz.financing, mrtt: pz.mrtt,
        valuation: pz.valuation, legal: pz.legal, tenureYears: pz.tenureYears,
        graceYears: pz.graceYears, ceilingRate: pct(pz.ceilingPct),
        baseRate: pct(pz.basePct), spread: pct(pz.spreadPct)
      });
      html = '<div class="tile-grid" style="margin-top:12px">' +
        tile('FEC (Entry Cost)', fmt(rp.fec)) +
        tile('Total Financing', fmt(rp.totalFinancing)) +
        tile('Total MOF', fmtPct(rp.totalMOF)) +
        tile('Effective Rate', fmtPct(rp.effectiveRate, 2)) +
        tile('Selling Price incl Grace @ Ceiling', fmt(rp.sellingPriceWithGrace), 'accent') +
        tile('Grace Monthly Profit @ Ceiling', fmt(rp.graceMonthlyCeiling)) +
        tile('Grace Monthly Profit @ Effective', fmt(rp.graceMonthlyEffective)) +
        tile('Instalment @ Ceiling (after grace)', fmt(rp.instalmentCeiling)) +
        tile('Instalment @ Effective (after grace)', fmt(rp.instalmentEffective), 'good') +
        '</div>';
    } else if (tab === 'homeone') {
      var ho = hp.homeOne;
      var rh = E.hfHomeOne({
        propertyValue: ho.propertyValue, sbr: pct(ho.sbrPct), ceiling: pct(ho.ceilingPct),
        t1: { financing: ho.t1.financing, renovation: ho.t1.renovation, mrtt: ho.t1.mrtt,
              valuation: ho.t1.valuation, legal: ho.t1.legal, tenureYears: ho.t1.tenureYears, spread: pct(ho.t1.spreadPct) },
        t2: { financing: ho.t2.financing, renovation: ho.t2.renovation, mrtt: ho.t2.mrtt,
              valuation: ho.t2.valuation, legal: ho.t2.legal, tenureYears: ho.t2.tenureYears, spread: pct(ho.t2.spreadPct) }
      });
      var t1 = rh.t1, t2 = rh.t2, tt = rh.totals;
      function yrs(v) { return num(v) ? String(num(v)) : ''; }

      var rows = [
        ['Property Value', '', '', fmt(rh.property)],
        ['Original Financing Amount', fmt(t1.financing), fmt(t2.financing), fmt(tt.financing)],
        ['Renovation + Education', fmt(t1.renovation), fmt(t2.renovation), fmt(tt.renovation)],
        ['MRTT Contribution', fmt(t1.mrtt), fmt(t2.mrtt), fmt(tt.mrtt)],
        ['Valuation Cost', fmt(t1.valuation), fmt(t2.valuation), fmt(tt.valuation)],
        ['Legal &amp; Stamping Cost', fmt(t1.legal), fmt(t2.legal), fmt(tt.legal)],
        ['FEC (Entry Costs) [ e + f ]', fmt(t1.fec), fmt(t2.fec), fmt(tt.fec)],
        ['Financing Tenure (Years)', yrs(t1.tenure), yrs(t2.tenure), ''],
        ['Total Financing Amount [ c + c1 + d + g ]', fmt(t1.totalFinancing), fmt(t2.totalFinancing), fmt(tt.totalFinancing), true],
        ['Original HF MOF [ (c + c1) / b ]', fmtPct(t1.origMOF, 2), fmtPct(t2.origMOF, 2), fmtPct(tt.origMOF, 2)],
        ['FEC MOF [ g / b ]', fmtPct(t1.fecMOF, 2), fmtPct(t2.fecMOF, 2), fmtPct(tt.fecMOF, 2)],
        ['MRTT MOF (Inclusive FEC) [ (d + g) / b ]', fmtPct(t1.mrttMOF, 2), fmtPct(t2.mrttMOF, 2), fmtPct(tt.mrttMOF, 2)],
        ['Total Margin of Financing (MOF) [ i / b ]', fmtPct(t1.totalMOF, 2), fmtPct(t2.totalMOF, 2), fmtPct(tt.totalMOF, 2)],
        ['Ceiling Rate', fmtPct(rh.ceiling, 2), fmtPct(rh.ceiling, 2), fmtPct(rh.ceiling, 2)],
        ['Selling Price (Based on Ceiling Rate)', fmt(t1.sellingPriceCeiling), fmt(t2.sellingPriceCeiling), fmt(tt.sellingPriceCeiling)],
        ['Instalment Based on Ceiling Rate', fmt(t1.instalmentCeiling), fmt(t2.instalmentCeiling), fmt(tt.instalmentCeiling)],
        ['Standardised Base Rate (SBR)', fmtPct(rh.sbr, 2), fmtPct(rh.sbr, 2), ''],
        ['Spread on SBR ( + or - )', fmtPct(t1.spread, 2), fmtPct(t2.spread, 2), ''],
        ['Effective Rate', fmtPct(t1.effectiveRate, 2), fmtPct(t2.effectiveRate, 2), ''],
        ['Instalment Based on Effective Rate', fmt(t1.instalmentEffective), fmt(t2.instalmentEffective), fmt(tt.instalmentEffective), true]
      ];
      var bodyRows = rows.map(function (rw) {
        var cls = rw[4] ? ' class="hoa-emph"' : '';
        return '<tr' + cls + '><td class="hoa-lbl">' + rw[0] + '</td>' +
          '<td class="num">' + (rw[1] === '' ? '-' : rw[1]) + '</td>' +
          '<td class="num">' + (rw[2] === '' ? '-' : rw[2]) + '</td>' +
          '<td class="num hoa-total">' + (rw[3] === '' ? '-' : rw[3]) + '</td></tr>';
      }).join('');
      html = '<div class="tbl-wrap" style="margin-top:12px"><table class="tbl hoa-tbl">' +
        '<thead><tr><th>Facility</th><th class="num">Term Financing 1</th>' +
        '<th class="num">Term Financing 2</th><th class="num">Total</th></tr></thead>' +
        '<tbody>' + bodyRows + '</tbody></table></div>' +
        '<div class="tile-grid" style="margin-top:10px">' +
        tile('Blended Effective Rate', fmtPct(rh.blendedRate, 3), 'accent') +
        tile('Total Monthly Instalment (Effective)', fmt(tt.instalmentEffective), 'good') +
        '</div>' +
        '';
    }
    out.innerHTML = html;
  }

  App.registerProduct({
    id: 'hf', label: 'Home Financing (HF)', name: 'Home Financing', short: 'HF',
    icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v9.5h13V10"/><rect x="10" y="14" width="4" height="5.5"/></svg>',
    panel: 'panel-hf', render: 'renderHF', refresh: 'refreshHF',
    preRefresh: 'refreshHFJointBlocks'
  });
  App.mod = App.mod || {};

  /* ---------------- BBA quotation pages ---------------- */
  var BBA_ICON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">' +
    '<path d="M6 2h9l4 4v16H6z"/><path d="M14 2v5h5"/><path d="M9 12h7"/><path d="M9 16h7"/></svg>';

  function renderBbaPage(tab, mode, panelId, title) {
    var host = el(panelId);
    if (!host) return;
    if (App.mode !== mode) { host.innerHTML = ''; return; }
    host.innerHTML = cardShell('card-' + mode, title, '<div id="bba-host"></div>');
    App.bbaTab = tab;
    renderHFPricingTab(el('bba-host'), tab);
  }

  App.renderBBAHomeOne = function () {
    renderBbaPage('homeone', 'bba-homeone', 'panel-bba-homeone', 'Home One Account (Pricing)');
  };
  App.refreshBBAHomeOne = function () { refreshHFPricing('homeone'); };

  App.renderBBAStructured = function () {
    renderBbaPage('structured', 'bba-structured', 'panel-bba-structured', 'Property Financing (Structured)');
  };
  App.refreshBBAStructured = function () { refreshHFPricing('structured'); };

  App.renderBBAPuc = function () {
    renderBbaPage('puc', 'bba-puc', 'panel-bba-puc', 'Property Financing (PUC)');
  };
  App.refreshBBAPuc = function () { refreshHFPricing('puc'); };

  App.registerProduct({
    id: 'bba-homeone', label: 'BBA - Home One Account (Pricing)', name: 'BBA Home One Account',
    short: 'Home One Account (Pricing)', nav: 'Home One Account (Pricing)', group: 'BBA', noCombo: true,
    panel: 'panel-bba-homeone', icon: BBA_ICON,
    render: 'renderBBAHomeOne', refresh: 'refreshBBAHomeOne'
  });
  App.registerProduct({
    id: 'bba-structured', label: 'BBA - Property Financing (Structured)', name: 'BBA Property Financing (Structured)',
    short: 'Property Fin (Structured)', nav: 'Property Fin (Structured)', group: 'BBA', noCombo: true,
    panel: 'panel-bba-structured', icon: BBA_ICON,
    render: 'renderBBAStructured', refresh: 'refreshBBAStructured'
  });
  App.registerProduct({
    id: 'bba-puc', label: 'BBA - Property Financing (PUC)', name: 'BBA Property Financing (PUC)',
    short: 'Property Fin (PUC)', nav: 'Property Fin (PUC)', group: 'BBA', noCombo: true,
    panel: 'panel-bba-puc', icon: BBA_ICON,
    render: 'renderBBAPuc', refresh: 'refreshBBAPuc'
  });

  App.mod.hf = { hfJointCCRISRows: hfJointCCRISRows, hfJointEPFForm: hfJointEPFForm, jointRecognisedHtml: jointRecognisedHtml, rerenderHFJoint: rerenderHFJoint, rerenderHFJointCCRIS: rerenderHFJointCCRIS, hoaFinTable: hoaFinTable, renderHFPricingTab: renderHFPricingTab, refreshHFPricing: refreshHFPricing };
})();
