/* ---------------- print report ---------------- */

(function () {
  'use strict';
  var App = window.App = window.App || {};
  var E = window.Engine;

  var fmt = E.formatAmount;
  var amt = E.formatAmount;
  var pct = E.formatPct;
  var DP = 2;

  function num(v) { var n = parseFloat(String(v == null ? '' : v).replace(/[,\s%]/g, '')); return isFinite(n) ? n : 0; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function dash(v) { return (v === '' || v == null) ? '-' : v; }

  /* ---------------- small layout helpers ---------------- */
  function section(title, inner) {
    return '<section class="rep-sec"><h2 class="rep-h2">' + esc(title) + '</h2>' + inner + '</section>';
  }

  function dl(pairs, cols) {
    var cells = pairs.map(function (p) {
      return '<div class="rep-dl-item"><dt>' + esc(p[0]) + '</dt><dd>' + (p[2] ? p[1] : esc(p[1])) + '</dd></div>';
    }).join('');
    return '<dl class="rep-dl c' + (cols || 3) + '">' + cells + '</dl>';
  }

  /* Side-by-side single/dual column groups (financing on one side, stress on the other). */
  function dlGroup(columns) {
    return '<div class="rep-dl-group">' + columns.map(function (col) {
      return dl(col.pairs, col.cols || 1);
    }).join('') + '</div>';
  }

  function figures(items) {
    return '<div class="rep-figs">' + items.map(function (i) {
      return '<div class="rep-fig' + (i[2] ? ' ' + i[2] : '') + '">' +
        '<span class="rep-fig-l">' + esc(i[0]) + '</span>' +
        '<span class="rep-fig-v">' + esc(i[1]) + '</span></div>';
    }).join('') + '</div>';
  }
  function tableRows(head, rows) {
    var th = head.map(function (h, i) {
      return '<th' + (i ? ' class="num"' : '') + '>' + esc(h) + '</th>';
    }).join('');
    var body = rows.map(function (r) {
      var cls = r._total ? ' class="rep-total"' : '';
      return '<tr' + cls + '>' + r.cells.map(function (c, i) {
        return '<td' + (i ? ' class="num"' : '') + '>' + esc(c) + '</td>';
      }).join('') + '</tr>';
    }).join('');
    return '<table class="rep-tbl"><thead><tr>' + th + '</tr></thead><tbody>' + body + '</tbody></table>';
  }

  /* ---------------- header and footer ---------------- */
function headerHtml(mode) {
    var s = App.state;
    var printed = new Date(App.today() + 'T00:00:00Z')
      .toLocaleDateString('en-MY', { day: '2-digit', month: 'long', year: 'numeric', timeZone: 'UTC' });
    return '<header class="rep-head">' +
      '<img class="rep-logo" src="public/alrajhi_logo.png" alt="Al Rajhi Bank Malaysia">' +
      '<div class="rep-head-txt">' +
      '<div class="rep-title">' + esc(printTitleOverride || 'Financing & DSR Evaluation Report') + '</div>' +
      '<div class="rep-sub">' + esc(printSubOverride || (App.reportLabel(mode) + printPricingLabel)) + '</div>' +
      '</div>' +
      '<div class="rep-head-meta">' +
      '<div><span>Applicant</span>' + esc(s.customer.name || '-') + '</div>' +
      '<div><span>Printed</span>' + esc(printed) + '</div>' +
      '</div></header>';
  }

  function footerHtml(band) {
    return '<footer class="rep-foot">' + (band || '') +
      '<div class="rep-foot-legal">Copyright &copy; ' + new Date().getFullYear() +
      ' Al Rajhi Banking &amp; Investment Corporation (Malaysia) Bhd &middot; ' +
      'Built by Retail Credit Risk (RCR) &middot; For internal credit evaluation use only.</div></footer>';
  }

  function shellHtml(mode, content, band) {
    return '<table class="rep-shell">' +
      '<thead><tr><td>' + headerHtml(mode) + '</td></tr></thead>' +
      '<tbody><tr><td>' + content + '</td></tr></tbody>' +
      '<tfoot><tr><td' + (band ? ' class="rep-foot-room"' : '') + '></td></tr></tfoot>' +
    '</table>' + footerHtml(band);
  }

  /* Application summary lives in the page footer so it shows on every page. */
  function summaryBandHtml(d) {
    if (!d || d.kind !== 'single') return '';
    var instalment = d.parts.reduce(function (sum, part) { return sum + part.amount; }, 0);
    var parts = d.multi ? '<span class="rep-fs-part">' + d.parts.map(function (p) {
      return esc(p.label) + ' ' + fmt(p.amount);
    }).join(' &middot; ') + '</span>' : '';
    return '<div class="rep-foot-summary">' +
      '<span class="rep-fs-title">Application Summary</span>' + parts +
      '<span><i>Instalment</i><b>' + fmt(instalment) + '</b></span>' +
      '<span><i>New Commitment</i><b>' + fmt(d.commitment) + '</b></span>' +
      '<span><i>New DSR</i><b>' + pct(d.dsr, DP) + '</b></span>' +
      '<span><i>NDI (normal)</i><b>' + fmt(d.ndi) + '</b></span>' +
      '<span><i>Stress NDI (v2)</i><b>' + fmt(d.stressNdiV2) + '</b></span>' +
      '</div>';
  }

  /* ---------------- sections ---------------- */
function applicantHtml() {
    var s = App.state, c = App.computed;
    var basis = s.customer.type === 'BIZMAN' ? 'Business (ITR)'
      : (s.income.normalMode === 'EPF' ? 'EPF / KWSP statement' : 'Salary / Payslip');
    var v2 = App.customerDetailsV2;
    return section('Applicant', dl([
      ['Name', dash(s.customer.name)],
      ['NRIC', dash(E.formatIC(s.customer.ic))],
      ['Age', c.age != null ? c.age + ' years' : '-'],
      ['Type', dash(s.customer.type)],
      ['Segment', dash(s.customer.segment)],
      ['Class', dash(s.customer.cardType)],
      ['Risk Grade', (function () {
        var g = E.riskGradeFromIScore(s.iScore);
        return g != null ? 'RG' + g : '-';
      })()],
      ['Report Date', dash(s.reportDate)],
      ['Income Source', basis],
      ['Nature of Employment', dash(v2 && s.customer.natureOfEmployment
        ? (v2.natureLabel(s.customer.natureOfEmployment) || s.customer.natureOfEmployment) : '')],
      ['Number of Household', dash(v2 && s.customer.householdSize
        ? v2.householdLabel(s.customer.householdSize) : s.customer.householdSize)],
      ['Workplace Location', dash(v2 && s.customer.workplaceLocation
        ? (v2.workplaceLabel(s.customer.workplaceLocation) || s.customer.workplaceLocation) : '')]
    ], 3));
  }

  function incomeMonthsTableHtml() {
    var s = App.state, c = App.computed, inc = c.income;
    var months = s.income.manualMonths || [];
    var cols = [
      ['basic', 'Basic Income'], ['fixedAllowance', 'Fixed Allowance'],
      ['fixedAllowanceDesc', 'Fixed Allowance Desc'], ['other', 'Other Income'],
      ['commission', 'Commission Income'], ['ot', 'OT'],
      ['epf', 'EPF'], ['pcb', 'PCB / Zakat'], ['socso', 'SOCSO + EIS'],
      ['otherDeduction', 'Other Deductions']
    ];
    var head = cols.map(function (c2) { return c2[1]; });

    function monthHasData(m) {
      if (String((m && m.monthLabel) || '').trim() !== '') return true;
      return cols.some(function (c2) {
        var v = m ? m[c2[0]] : '';
        return String(v == null ? '' : v).replace(/[,\s%-]/g, '') !== '';
      });
    }
    var rows = months.map(function (m, i) { return { m: m, i: i }; })
      .filter(function (x) { return monthHasData(x.m); });
    var body = rows.map(function (x) {
      var m = x.m, i = x.i;
      return '<tr><td>' + esc(m.monthLabel || ('Month ' + (i + 1))) + '</td>' + cols.map(function (c2) {
        return c2[0] === 'fixedAllowanceDesc'
          ? '<td>' + esc(dash(m[c2[0]])) + '</td>'
          : '<td class="num">' + esc(num(m[c2[0]]) ? fmt(num(m[c2[0]])) : '-') + '</td>';
      }).join('') + '</tr>';
    }).join('');
    function colSum(key) {
      return rows.reduce(function (a, x) { return a + num(x.m[key]); }, 0);
    }
    var totalRow = '<tr class="rep-total"><td>Total</td>' + cols.map(function (c2) {
      return c2[0] === 'fixedAllowanceDesc' ? '<td></td>' : '<td class="num">' + fmt(colSum(c2[0])) + '</td>';
    }).join('') + '</tr>';

    var recognised = {
      basic: inc.basicRecog, fixedAllowance: inc.avgFixed, other: inc.avgOther,
      commission: inc.avgComm, ot: inc.avgOT,
      epf: inc.avgEPF, pcb: inc.avgPCB, socso: inc.avgSocso,
      otherDeduction: inc.avgOtherDeduction
    };
    var avgRow = '<tr class="rep-total"><td>Average</td>' + cols.map(function (c2) {
      return c2[0] === 'fixedAllowanceDesc' ? '<td></td>' : '<td class="num">' + fmt(recognised[c2[0]] || 0) + '</td>';
    }).join('') + '</tr>';
    return '<div class="rep-prod-h">Income for ' + esc(dash(s.customer.name)) + '</div>' +
      '<div class="rep-tbl-wrap"><table class="rep-tbl"><thead><tr><th></th>' +
      head.map(function (h) { return '<th class="num">' + esc(h) + '</th>'; }).join('') +
      '</tr></thead><tbody>' + body + totalRow + avgRow + '</tbody></table></div>';
  }

  function incomeBuildupHtml() {
    var c = App.computed, inc = c.income;
    return dl([
      ['(+) Basic + Fixed Allowance', fmt(inc.basicRecog + inc.avgFixed)],
      ['(+) Other Income', fmt(inc.avgOther)],
      ['(+) Commission (60%)', fmt(inc.average60Comm)],
      ['(+) OT', fmt(inc.avgOT)],
      ['(=) Gross Income', fmt(c.grossIncome)],
      ['(-) EPF + PCB/Zakat', fmt(inc.average60EPF + inc.avgPCB)],
      ['(-) SOCSO + EIS', fmt(inc.avgSocso)],
      ['(-) Other deductions', fmt(inc.avgOtherDeduction || 0)],
      ['(=) Net Income', fmt(c.netIncome)]
    ], 2);
  }

  function epfIncomeBuildupHtml() {
    var c = App.computed, inc = c.income || {};
    var ded = inc.deductions || {};
    return dl([
      ['(+) Fixed Income', fmt(inc.fixedIncome)],
      ['(+) Variable Income (60%)', fmt(inc.variableIncome)],
      ['(=) Gross Income', fmt(c.grossIncome)],
      ['(-) EPF + PCB/Zakat', fmt(num(ded.epf) + num(ded.pcb))],
      ['(-) SOCSO + EIS', fmt(ded.socso || 0)],
      ['(-) Other deductions', fmt(ded.other || 0)],
      ['(=) Net Income', fmt(c.netIncome)]
    ], 2);
  }

  function incomeHtml() {
    var s = App.state, c = App.computed;
    var isManualNormal = s.customer.type !== 'BIZMAN' && s.income.normalMode !== 'EPF';
    var isEpf = s.customer.type !== 'BIZMAN' && s.income.normalMode === 'EPF';

    var html = isManualNormal
      ? incomeMonthsTableHtml() + '<div style="margin-top:10px">' + incomeBuildupHtml() + '</div>'
      : (isEpf
        ? '<div style="margin-top:10px">' + epfIncomeBuildupHtml() + '</div>'
        : figures([
          ['Gross Income', fmt(c.grossIncome), 'accent'],
          ['Net Income', fmt(c.netIncome), 'good']
        ]));
    return section('Income', html);
  }

  function ccrisTableHtml() {
    var s = App.state, c = App.computed;
    var dataRows = (s.ccris || []).filter(function (r) {
      return String(r.facility || '').trim() !== '';
    }).map(function (r, i) {
      var lc = E.lineCommitment(r, s.customer.cardType);
      var floating = String(r.floating || '').toUpperCase() === 'YES';
      var stress = E.stressCommitment(lc.commitment, floating, E.stressFactorFor(r));
      return { cells: [
        String(i + 1), dash(r.date), dash(r.capacity), dash(r.collateral), dash(r.facility),
        amt(num(r.outstanding)), amt(num(r.limit)), dash(r.legalStatus),
        r.override !== '' && r.override != null ? amt(num(r.override)) : '-',
        amt(lc.commitment), floating ? 'Yes' : 'No', amt(stress)
      ] };
    });
    if (!dataRows.length) return '<p class="rep-empty">No CCRIS records captured.</p>';
    var head = ['No', 'Date', 'Capacity', 'Collateral', 'Facility', 'Outstanding', 'Limit',
      'Legal Status', 'Override', 'Commitment', 'Floating Rate', 'Stress Test Commitment'];
    var th = head.map(function (h, i) { return '<th' + (i ? ' class="num"' : '') + '>' + esc(h) + '</th>'; }).join('');
    var body = dataRows.map(function (r) {
      return '<tr>' + r.cells.map(function (c2, i) {
        return '<td' + (i ? ' class="num"' : '') + '>' + esc(c2) + '</td>';
      }).join('') + '</tr>';
    }).join('');

    if (c.btTotal) {
      body += '<tr><td colspan="9">Deduct Balance Transfer Commitment</td>' +
        '<td class="num">(' + esc(amt(c.btTotal)) + ')</td><td colspan="2"></td></tr>';
    }
    body += '<tr class="rep-total"><td colspan="5">TOTAL</td>' +
      '<td class="num">' + esc(amt(c.totalOutstanding)) + '</td>' +
      '<td class="num">' + esc(amt(c.totalLimit)) + '</td>' +
      '<td colspan="2"></td>' +
      '<td class="num">' + esc(amt(c.grandTotal)) + '</td><td></td>' +
      '<td class="num">' + esc(amt(c.stressTotal)) + '</td></tr>';
    return '<div class="rep-tbl-wrap"><table class="rep-tbl"><thead><tr>' + th + '</tr></thead>' +
      '<tbody>' + body + '</tbody></table></div>';
  }

  function balanceTransferHtml() {
    var s = App.state, c = App.computed;
    var rows = (s.bt || []).filter(function (r) {
      return num(r.outstanding) > 0 || num(r.repayment) > 0;
    }).map(function (r, i) {
    return { cells: [String(i + 1),
      amt(num(r.outstanding)),
      amt(App.btRepaymentOf(r))] };
    });
    if (!rows.length) return '';
    rows.push({ _total: true, cells: ['Total', amt(c.btOutstanding), amt(c.btTotal)] });
    return '<div class="rep-tbl-wrap" style="margin-top:10px">' +
      '<div class="rep-prod-h">Balance Transfer / Facilities To Be Settled</div>' +
      tableRows(['No', 'Outstanding', 'Monthly Repayment'], rows) + '</div>';
  }

  function commitmentsHtml() {

    return section('Commitments', ccrisTableHtml() + balanceTransferHtml());
  }

  /* ---------------- per-product decision blocks ---------------- */

  function pfBlock(res, heading, amount, tenure) {
    return '<div class="rep-prod">' +
      '<div class="rep-prod-h">' + esc(heading) + '</div>' +
      dl([
        ['Amount', fmt(num(amount))],
        ['Tenure', num(tenure) ? num(tenure) + ' months' : '-'],
        ['Profit Rate', res.rateFrac != null ? pct(res.rateFrac, 2) : '-'],
        ['Instalment', fmt(res.instalment)],
        ['PF Aggregated (Outstanding)', fmt(res.pfAggregate.totalPF)]
      ], 3) + '</div>';
  }
  function hfTenureText(res) {
    var h = App.state.hf;
    if (res.isHOA) {
      var t1 = res.term1 && num(res.term1.tenureYears);
      var t2 = res.term2 && num(res.term2.tenureYears);
      if (t1 || t2) {
        return 'Term 1: ' + (t1 ? t1 + ' years' : '-') +
          ' \u00b7 Term 2: ' + (t2 ? t2 + ' years' : '-');
      }
      return '-';
    }
    return num(h.tenureYears) ? num(h.tenureYears) + ' years' : '-';
  }
  function hfBlock(res) {
    var h = App.state.hf;
    var netIncome = (res.income && res.income.netIncome) || 0;
    var ndi = netIncome - res.newCommitment;
    var enh = E.ndiV2.compute({
      netIncome: netIncome,
      ndi: ndi,
      location: App.state.customer.workplaceLocation,
      household: App.state.customer.householdSize
    });
    var uplift = (App.computed.stressTotal || 0) - (App.computed.totalCommitment || 0);
    var proposed = res.ctf !== 0 ? res.ctf : res.instalment;
    var stressCommit = res.grandTotal + proposed + uplift;
    var stressNdi = netIncome - stressCommit;
    var stressDsr = netIncome > 0 ? stressCommit / netIncome : 0;
    return '<div class="rep-prod">' +
      '<div class="rep-prod-h">Home Financing - ' + esc(h.product) + '</div>' +
      dlGroup([
        { cols: 1, pairs: [
          ['Financing', fmt(res.totalFinancing)],
          ['Tenure', hfTenureText(res)],
          ['Effective Rate', pct(res.effectiveRate, 2)],
          ['Instalment', fmt(res.instalment)],
          ['NDI', fmt(ndi)]
        ] },
        { cols: 1, pairs: [
          ['Stress Test Combined Instalment', fmt(stressCommit)],
          ['Stress NDI', fmt(stressNdi)],
          ['Stress DSR (%)', pct(stressDsr, DP)],
          ['Stress NDI (v2)', fmt(enh.stressNdiV2)]
        ] }
      ]) + '</div>';
  }
  function ccBlock(res, heading) {
    return '<div class="rep-prod">' +
      '<div class="rep-prod-h">' + esc(heading) + '</div>' +
      dl([
        ['Approved Limit', fmt(res.active.maxCreditLimit)],
        ['Instalment (1%)', fmt(res.active.monthlyInstallment)]
      ], 3) + '</div>';
  }

  function pfFinancingDetailHtml(r) {
    /* In PF + CC the card limit is part of the unsecured exposure as well. */
    var extraUnsec = 0, extraUnsecInst = 0;
    if (App.mode === 'pf-cc') {
      var ccForUnsec = App.computeCC();
      if (ccForUnsec && ccForUnsec.active) {
        extraUnsec = ccForUnsec.active.maxCreditLimit || 0;
        extraUnsecInst = ccForUnsec.active.monthlyInstallment || 0;
      }
    }
    var pfNew = r.pfAggregate ? r.pfAggregate.newPF : 0;
    var unsecCommit = Math.max(0,
      (App.computed.unsecuredTotal || 0) + r.instalment + extraUnsecInst - (App.computed.btTotal || 0));
    var unsecDsr = App.computed.netIncome > 0 ? unsecCommit / App.computed.netIncome : 0;

    return '<div class="rep-prod">' +
      '<div class="rep-prod-h">Financing</div>' +
      dlGroup([
        { cols: 2, pairs: [
          ['Financing Requested', fmt(num(App.state.pf.amount))],
          ['Tenure (Month)', num(App.state.pf.tenureMonths) || '-'],
          ['Profit Rate', r.rateFrac != null ? pct(r.rateFrac, 2) : '-'],
          ['Instalment', fmt(r.instalment)],
          ['Existing Commitment', fmt(App.computed.grandTotal)],
          ['New Commitment', fmt(r.newCommitment)],
          ['Net Disposable Income (NDI)', fmt(r.ndi)],
          ['New DSR', pct(r.newDSR, DP)],
          ['Current DSR', pct(r.currentDSR, DP)],
          ['Net Income Increament (v2)', fmt(r.assumedNetIncome)],
          ['Existing PF (outstanding)', fmt(r.pfAggregate.existingPF)],
          ['New PF (this application)', fmt(r.pfAggregate.newPF)],
          ['PF Aggregated (outstanding)', fmt(r.pfAggregate.totalPF)],
          ['Existing Unsecured', fmt(r.unsecOutstanding - pfNew)],
          ['New Unsecured', fmt(pfNew + extraUnsec)],
          ['Unsecured Outstanding', fmt(r.unsecOutstanding + extraUnsec)],
          ['New DSR Unsecured (%)', pct(unsecDsr, DP)]
        ] },
        { cols: 1, pairs: [
          ['Stress Test Combined Instalment', fmt(r.stressCommit)],
          ['Stress Net Disposable Income (Stress NDI)', fmt(r.stressNdi)],
          ['Stress Test DSR (%)', pct(r.stressDSR, DP)],
          ['Revised Stress NDI (v2)', fmt(r.stressNdiV2)]
        ] }
      ]) + '</div>';
  }

  function productsHtml(mode) {
    var s = App.state;
    var blocks = '';

    if (mode.indexOf('pf') !== -1) {
      if (mode === 'pf-hf' && (s.pf.apps || []).length) {
        (s.pf.apps || []).forEach(function (a) {
          blocks += pfBlock(App.computePFApp(a),
            'Personal Financing - ' + applicantLabel(a.applicant), a.amount, a.tenureMonths);
        });
      } else if (mode !== 'pf-hf') {
        blocks += pfFinancingDetailHtml(App.computePF());
      }
    }

    if (mode.indexOf('hf') !== -1) {
      blocks += hfBlock(App.computeHF());
    }

    if (mode.indexOf('cc') !== -1) {
      if (mode === 'hf-cc' && (s.cc.cards || []).length) {
        (s.cc.cards || []).forEach(function (card) {
          var r = App.computeCCCard(card);
          blocks += ccBlock(r, 'Credit Card - ' + applicantLabel(card.applicant), r);
        });
      } else if (mode !== 'hf-cc') {
        var cc = App.computeCC();
        blocks += ccBlock(cc, 'Credit Card - ' + productName(s.cc.product), cc.afterBT);
      }
    }
    return section('Facilities', blocks || '<p class="rep-empty">No facility details captured.</p>');
  }

  function applicantLabel(key) {
    if (key === 'MAIN') return 'Main Applicant';
    return 'Joint Applicant ' + key;
  }
  function productName(p) {
    return String(p || '').replace(/_/g, ' ').replace(/\b\w/g, function (m) { return m.toUpperCase(); });
  }

  /* ---------------- final decision ---------------- */
  function decPill(verdict, prods) {
    var label = E.verdictLabel(verdict);
    var cls = E.verdictClass(verdict) || 'warn';
    if (!label) label = 'PENDING';
    return '<span class="rep-pill ' + cls + '">' +
      esc(label + (prods && prods.length ? ' ' + prods.join(' + ') : '')) + '</span>';
  }
  function decPillOk(ok, prods) {
    return '<span class="rep-pill ' + (ok ? 'ok' : 'fail') + '">' +
      esc((ok ? 'APPROVED' : 'REJECTED') + (prods && prods.length ? ' ' + prods.join(' + ') : '')) + '</span>';
  }



  /* ---------------- Home Financing pricing tabs ---------------- */
  var printPricingLabel = '';
  var printTitleOverride = '';
  var printSubOverride = '';

  function pricingLabel(tab) {
    if (tab === 'homeone') return 'Home One Account (Pricing)';
    if (tab === 'puc') return 'Property Financing (PUC)';
    return 'Property Financing (Structured)';
  }

  function bbaSubtitle(tab) {
    if (tab === 'homeone') return 'Home One Account';
    if (tab === 'puc') return '(Property Under Construction)';
    return '(Property Completed)';
  }

  function bbaSheetHtml(tab) {
    var hp = App.state.hfPricing;
    var name = App.state.customer.name || '-';
    function rate(v) { return num(v) / 100; }
    function signed(v) { return (v >= 0 ? '+' : '') + pct(v, 2); }

    var rows = [];
    function add(letter, label, value, money) {
      rows.push('<tr><td class="l">' + letter + '</td><td class="lbl">' + label + '</td>' +
        '<td class="rm">' + (money ? 'RM' : '') + '</td>' +
        '<td class="val">' + value + '</td></tr>');
    }

    var note = '';

    if (tab === 'homeone') {
      var ho = hp.homeOne;
      var rh = E.hfHomeOne({
        propertyValue: ho.propertyValue, sbr: rate(ho.sbrPct), ceiling: rate(ho.ceilingPct),
        t1: { financing: ho.t1.financing, renovation: ho.t1.renovation, mrtt: ho.t1.mrtt,
              valuation: ho.t1.valuation, legal: ho.t1.legal,
              tenureYears: ho.t1.tenureYears, spread: rate(ho.t1.spreadPct) },
        t2: { financing: ho.t2.financing, renovation: ho.t2.renovation, mrtt: ho.t2.mrtt,
              valuation: ho.t2.valuation, legal: ho.t2.legal,
              tenureYears: ho.t2.tenureYears, spread: rate(ho.t2.spreadPct) }
      });
      var t1 = rh.t1, t2 = rh.t2, tt = rh.totals;

      function money(v) { return num(v) ? 'RM ' + fmt(v) : '-'; }
      function row4(letter, label, a, b, c) {
        rows.push('<tr><td class="l">' + letter + '</td><td class="lbl">' + label + '</td>' +
          '<td class="val">' + a + '</td><td class="val">' + b + '</td><td class="val">' + c + '</td></tr>');
      }
      function rowSpan(letter, label, value) {
        rows.push('<tr><td class="l">' + letter + '</td><td class="lbl">' + label + '</td>' +
          '<td class="val" colspan="3">' + value + '</td></tr>');
      }

      rowSpan('a', 'Customer Name', esc(name));
      rowSpan('b', 'Property Value', money(rh.property));
      rows.push('<tr class="rep-sheet-group"><td></td><td>Facility</td>' +
        '<td class="val">Term Financing 1</td><td class="val">Term Financing 2</td>' +
        '<td class="val">Total</td></tr>');
      row4('c', 'Original Financing Amount', money(t1.financing), money(t2.financing), money(tt.financing));
      row4('c1', 'Renovation + Education', money(t1.renovation), money(t2.renovation), money(tt.renovation));
      row4('d', 'MRTT Contribution', money(t1.mrtt), money(t2.mrtt), money(tt.mrtt));
      row4('e', 'Valuation Cost', money(t1.valuation), money(t2.valuation), money(tt.valuation));
      row4('f', 'Legal &amp; Stamping Cost', money(t1.legal), money(t2.legal), money(tt.legal));
      row4('g', 'FEC (Entry Costs) [ e + f ]', money(t1.fec), money(t2.fec), money(tt.fec));
      row4('h', 'Financing Tenure (years)', num(t1.tenure) || '-', num(t2.tenure) || '-', '');
      row4('i', 'Total Financing Amount [ c + c1 + d + g ]', money(t1.totalFinancing), money(t2.totalFinancing), money(tt.totalFinancing));
      row4('j', 'Original HF MOF [ (c + c1) / b ]', pct(t1.origMOF, 2), pct(t2.origMOF, 2), pct(tt.origMOF, 2));
      row4('k', 'FEC MOF [ g / b ]', pct(t1.fecMOF, 2), pct(t2.fecMOF, 2), pct(tt.fecMOF, 2));
      row4('l', 'MRTT MOF (Inclusive FEC) [ (d + g) / b ]', pct(t1.mrttMOF, 2), pct(t2.mrttMOF, 2), pct(tt.mrttMOF, 2));
      row4('m', 'Total Margin of Financing (MOF) [ i / b ]', pct(t1.totalMOF, 2), pct(t2.totalMOF, 2), pct(tt.totalMOF, 2));
      row4('n', 'Ceiling Rate', pct(rh.ceiling, 2), pct(rh.ceiling, 2), pct(rh.ceiling, 2));
      row4('o', 'Selling Price (Based on Ceiling Rate)', money(t1.sellingPriceCeiling), money(t2.sellingPriceCeiling), money(tt.sellingPriceCeiling));
      row4('p', 'Instalment Based on Ceiling Rate', money(t1.instalmentCeiling), money(t2.instalmentCeiling), money(tt.instalmentCeiling));
      row4('q', 'Standardised Base Rate (SBR)', pct(rh.sbr, 2), pct(rh.sbr, 2), '');
      row4('r', 'Spread on SBR ( + or - )', signed(t1.spread), signed(t2.spread), '');
      row4('s', 'Effective Rate', pct(t1.effectiveRate, 2), pct(t2.effectiveRate, 2), '');
      row4('t', 'Instalment Based on Effective Rate', money(t1.instalmentEffective), money(t2.instalmentEffective), money(tt.instalmentEffective));

      var ratio = rh.property > 0 ? ((tt.mrtt || 0) + (tt.fec || 0)) / rh.property : 0;
      note = 'MRTT + FEC cost is ' + pct(ratio, 2) + ' of the property value.';

      return '<table class="rep-sheet rep-sheet-4">' +
        '<tbody>' + rows.join('') + '</tbody></table>' +
        '<div class="rep-sheet-note">' + note + '</div>';
    }

    var o = tab === 'puc' ? hp.puc : hp.structured;
    var r = tab === 'puc'
      ? E.hfPUC({
          propertyValue: o.propertyValue, financing: o.financing, mrtt: o.mrtt,
          valuation: o.valuation, legal: o.legal, tenureYears: o.tenureYears,
          graceYears: o.graceYears, ceilingRate: rate(o.ceilingPct),
          baseRate: rate(o.basePct), spread: rate(o.spreadPct)
        })
      : E.hfStructured({
          propertyValue: o.propertyValue, financing: o.financing, mrtt: o.mrtt,
          valuation: o.valuation, legal: o.legal, tenureYears: o.tenureYears,
          ceilingRate: rate(o.ceilingPct), baseRate: rate(o.basePct),
          spread: rate(o.spreadPct)
        });

    var property = num(o.propertyValue), financing = num(o.financing);
    var mrtt = num(o.mrtt), valuation = num(o.valuation), legal = num(o.legal);
    var tenure = num(o.tenureYears);
    var ceiling = rate(o.ceilingPct), base = rate(o.basePct), spread = rate(o.spreadPct);
    var origMOF = property > 0 ? financing / property : 0;
    var downPayment = Math.max(0, property - financing);

    add('a', 'Customer Name', esc(name), false);
    add('b', 'Property Value', fmt(property), true);

    if (tab === 'puc') {
      add('c', 'Down Payment [ b - d ]', fmt(downPayment), true);
      add('d', 'Original Financing Amount', fmt(financing), true);
      add('e', 'MRTT Contribution', fmt(mrtt), true);
      add('f', 'Valuation Cost', fmt(valuation), true);
      add('g', 'Legal &amp; Stamping Cost', fmt(legal), true);
      add('h', 'FEC (Entry Costs) [ f + g ]', fmt(r.fec), true);
      add('i', 'Financing Tenure (years)', num(tenure) || '-', false);
      add('j', 'Grace Period (years)', num(o.graceYears) || '-', false);
      add('k', 'Total Financing Amount [ d + e + h ]', fmt(r.totalFinancing), true);
      add('l', 'Original HF MOF [ d / b ]', pct(origMOF, 2), false);
      add('m', 'HF MOF [ d / b ]', pct(origMOF, 2), false);
      add('n', 'MRTT MOF (Inclusive FEC) [ (e + h) / b ]', pct(r.mrttFecRatio, 2), false);
      add('o', 'Total Margin of Financing (MOF) [ k / b ]', pct(r.totalMOF, 2), false);
      add('p', 'Ceiling Rate', pct(ceiling, 2), false);
      add('q', 'Selling Price (Based on Ceiling Rate)', fmt(r.sellingPriceWithGrace), true);
      add('r', 'Standardised Base Rate (SBR)', pct(base, 2), false);
      add('s', 'Spread on SBR ( + or - )', signed(spread), false);
      add('t', 'Effective Rate', pct(r.effectiveRate, 2), false);
      add('u', 'Monthly Instalment Based on Ceiling Rate', fmt(r.instalmentCeiling), true);
      add('v', 'Monthly Instalment during Grace Period', fmt(r.graceMonthlyEffective), true);
      add('w', 'Monthly Instalment during Completed Period', fmt(r.instalmentEffective), true);
    } else {
      add('c', 'Original Financing Amount', fmt(financing), true);
      add('d', 'MRTT Contribution', fmt(mrtt), true);
      add('e', 'Valuation Cost', fmt(valuation), true);
      add('f', 'Legal &amp; Stamping Cost', fmt(legal), true);
      add('g', 'FEC (Entry Costs) [ e + f ]', fmt(r.fec), true);
      add('h', 'Financing Tenure (years)', num(tenure) || '-', false);
      add('i', 'Total Financing Amount [ c + d + g ]', fmt(r.totalFinancing), true);
      add('j', 'Original HF MOF [ c / b ]', pct(origMOF, 2), false);
      add('k', 'HF MOF [ c / b ]', pct(origMOF, 2), false);
      add('l', 'MRTT MOF (Inclusive FEC) [ (d + g) / b ]', pct(r.mrttFecRatio, 2), false);
      add('m', 'Total Margin of Financing (MOF) [ i / b ]', pct(r.totalMOF, 2), false);
      add('n', 'Ceiling Rate', pct(ceiling, 2), false);
      add('o', 'Selling Price (Based on Ceiling Rate)', fmt(r.sellingPrice), true);
      add('p', 'Instalment Based on Ceiling Rate', fmt(r.instalmentCeiling), true);
      add('q', 'Standardised Base Rate (SBR)', pct(base, 2), false);
      add('r', 'Spread on SBR ( + or - )', signed(spread), false);
      add('s', 'Effective Rate', pct(r.effectiveRate, 2), false);
      add('t', 'Instalment Based on Effective Rate', fmt(r.instalmentEffective), true);
    }

    note = 'MRTT + FEC cost is ' + pct(r.mrttFecRatio, 2) + ' of the property value.';
    return '<table class="rep-sheet">' +
      '<tbody>' + rows.join('') + '</tbody></table>' +
      '<div class="rep-sheet-note">' + note + '</div>';
  }

  /* ---------------- stress test ---------------- */
  function stressHtml(mode) {
    var c = App.computed;
    var net = c.netIncome || 0;
    var uplift = (c.stressTotal || 0) - (c.totalCommitment || 0);
    var loc = App.state.customer.workplaceLocation;
    var hh = App.state.customer.householdSize;
    var rows = [];

    function add(label, commit, ndi, newCommit, baseNet) {
      var base = baseNet == null ? net : baseNet;
      var dsr = base > 0 ? commit / base : 0;
      var enh = E.ndiV2.compute({ netIncome: base, ndi: ndi, location: loc, household: hh });
      var dsrV2 = enh.assumedNetIncome > 0 ? newCommit / enh.assumedNetIncome : 0;
      rows.push({ cells: [label, fmt(commit), fmt(ndi), pct(dsr, DP),
        fmt(enh.stressNdiV2), pct(dsrV2, DP)] });
    }

    if (mode.indexOf('pf') !== -1) {
      var pf = App.computePF();
      add('Personal Financing', pf.stressCommit, pf.stressNdi, pf.newCommitment);
    }
    if (mode.indexOf('hf') !== -1) {
      var hf = App.computeHF();
      var proposed = hf.ctf !== 0 ? hf.ctf : hf.instalment;
      var commitHF = hf.grandTotal + proposed + uplift;
      var netHF = (hf.income && hf.income.netIncome) || net;
      add('Home Financing', commitHF, netHF - commitHF, hf.newCommitment, netHF);
    }
    if (mode.indexOf('cc') !== -1) {
      var cc = App.computeCC();
      var inst = cc.active ? cc.active.monthlyInstallment : 0;
      var commitCC = c.grandTotal + inst + uplift;
      add('Credit Card', commitCC, net - commitCC, cc.afterBT ? cc.afterBT.newCommitment : 0);
    }

    if (!rows.length) return '';
    return section('Stress Test', tableRows(
      ['Facility', 'Stress Commitment', 'Stress NDI', 'Stress DSR',
       'Stress NDI (v2)', 'Stress DSR (v2)'], rows));
  }

  /* ---------------- decision ---------------- */
function decisionHtml(mode) {
    if (!App.combinedDecisionData) return '';
    var d = App.combinedDecisionData(mode);
    if (!d) return '';

    if (d.kind === 'per-applicant') {
      var body = d.rows.map(function (r) {
        var build = r.build.map(function (b) { return b[0] + ' ' + fmt(b[1]); });
        if (r.existing) build.push('existing ' + fmt(r.existing));
        var instalment = r.build.reduce(function (sum, b) { return sum + b[1]; }, 0);
        return '<tr>' +
          '<td><b>' + esc(r.name) + '</b><br><span class="rep-dec-build">' + esc(build.join(' + ')) + '</span></td>' +
          '<td class="num">' + fmt(instalment) + '</td>' +
          '<td class="num">' + fmt(r.commit) + '</td>' +
          '<td class="num">' + fmt(r.net) + '</td>' +
          '<td class="num">' + fmt(r.ndi) + '</td>' +
          '<td class="num">' + fmt(r.stressNdiV2) + '</td>' +
          '<td class="num">' + pct(r.dsr, DP) + '</td></tr>';
      }).join('');
      var tbl = '<table class="rep-tbl rep-dec-tbl"><thead><tr>' +
        '<th>Applicant</th><th class="num">Monthly Instalment</th><th class="num">New Commitment</th>' +
        '<th class="num">Personal Net</th><th class="num">NDI</th><th class="num">Stress NDI (v2)</th>' +
        '<th class="num">DSR</th></tr></thead><tbody>' + body + '</tbody></table>';
      return section('Combined Decision',
        '<div class="rep-dec-note">Home instalment ' + fmt(d.hfInst) + ' split &divide; ' + d.N + '</div>' + tbl);
    }

    /* Single and combined totals render in the footer band instead. */
    return '';
  }

  /* ---------------- build ---------------- */
App.buildPrintReport = function () {
    var host = document.getElementById('print-report');
    if (!host) return;
    App.computeShared();
    var mode = App.mode;
    var body;

    /* BBA quotation pages print without the income / CCRIS intake. */
    var modeText = String(mode || '');
    var pricingTab = modeText.indexOf('bba-') === 0 ? modeText.slice(4) : '';
    printPricingLabel = '';
    printTitleOverride = pricingTab ? 'PROPERTY FINANCING CALCULATOR' : '';
    printSubOverride = pricingTab ? bbaSubtitle(pricingTab) : '';

    if (!App.computed.intakeReady && !pricingTab) {
      body = '<p class="rep-empty">Complete the applicant, Experian and income intake ' +
        'before exporting the evaluation report.</p>';
      host.innerHTML = shellHtml(mode, section('Status', body));
      return;
    }

    var footerBand = pricingTab ? '' : summaryBandHtml(App.combinedDecisionData(mode));
    host.innerHTML = shellHtml(mode,
      pricingTab
        ? ('<div class="rep-quote">' + bbaSheetHtml(pricingTab) + '</div>')
        : (applicantHtml() + commitmentsHtml() + incomeHtml() +
           productsHtml(mode) + decisionHtml(mode)),
      footerBand);
  };

  function collectReportStyles() {
    var styles = '';
    Array.prototype.forEach.call(document.querySelectorAll('style, link[rel="stylesheet"]'), function (node) {
      if (node.tagName === 'STYLE') {
        styles += node.outerHTML;
      } else if (node.tagName === 'LINK') {
        var copy = node.cloneNode(true);
        copy.href = new URL(node.getAttribute('href'), window.location.href).href;
        styles += copy.outerHTML;
      }
    });
    return styles;
  }

  /* SharePoint frames block window.print() and pop-ups: show the report in an
     in-app preview (isolated iframe so the print stylesheet can be reused). */
  function openReportPreview(reportHtml, styles) {
    var old = document.getElementById('report-preview');
    if (old) old.remove();

    var screenRules = '';
    Array.prototype.forEach.call(document.styleSheets, function (sheet) {
      try {
        Array.prototype.forEach.call(sheet.cssRules, function (rule) {
          if (rule.type === CSSRule.MEDIA_RULE && /print/i.test(rule.conditionText)) {
            Array.prototype.forEach.call(rule.cssRules, function (inner) {
              if (inner.type !== CSSRule.PAGE_RULE) screenRules += inner.cssText + '\n';
            });
          }
        });
      } catch (error) {  }
    });

    var overlay = document.createElement('div');
    overlay.id = 'report-preview';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:#fff;' +
      'display:flex;flex-direction:column;font-family:inherit;';

    var bar = document.createElement('div');
    bar.style.cssText = 'display:flex;gap:10px;align-items:center;justify-content:space-between;' +
      'padding:8px 12px;background:#0E1826;color:#fff;font-size:12px;line-height:1.4;flex:0 0 auto;';
    bar.innerHTML = '<div><b>Report preview.</b> SharePoint blocks printing and pop-ups inside this embedded ' +
      'view. Open the calculator file directly in its own tab to save it as PDF.</div>' +
      '<div style="display:flex;gap:8px;flex:0 0 auto">' +
      '<button id="report-preview-print" class="btn small" type="button">Print</button>' +
      '<button id="report-preview-close" class="btn small secondary" type="button">Close</button></div>';
    overlay.appendChild(bar);

    var frame = document.createElement('iframe');
    frame.style.cssText = 'flex:1;width:100%;border:0;background:#fff;';
    overlay.appendChild(frame);
    document.body.appendChild(overlay);

    frame.srcdoc = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>Financing &amp; DSR Evaluation Report</title>' +
      styles + '<style>' + screenRules + '\n#print-report{display:block !important;padding:0 14mm;background:#fff;}' +
      'html,body{margin:0;padding:0;background:#fff;}</style></head>' +
      '<body><div id="print-report">' + reportHtml + '</div></body></html>';

    overlay.querySelector('#report-preview-close').onclick = function () { overlay.remove(); };
    overlay.querySelector('#report-preview-print').onclick = function () {
      try { window.print(); } catch (error) {  }
    };
  }

  App.printReport = function () {
    App.buildPrintReport();

    /* Inside a SharePoint frame window.print() is blocked: open the report in
       its own window and print from there; if pop-ups are blocked too, show
       the report in an in-app preview. */
    var embedded = false;
    try { embedded = window.self !== window.top; } catch (error) { embedded = true; }

    if (embedded) {
      var host = document.getElementById('print-report');
      var reportHtml = host ? host.innerHTML : '';
      var styles = collectReportStyles();
      var popup = null;
      try { popup = window.open('', '_blank'); } catch (error) { popup = null; }
      if (!popup) {
        openReportPreview(reportHtml, styles);
        return;
      }
      popup.document.open();
      popup.document.write('<!DOCTYPE html><html><head><meta charset="utf-8">' +
        '<title>Financing &amp; DSR Evaluation Report</title>' + styles +
        '</head><body><div id="print-report">' + reportHtml + '</div></body></html>');
      popup.document.close();
      popup.focus();
      setTimeout(function () {
        try { popup.print(); } catch (error) {  }
      }, 500);
      return;
    }

    window.requestAnimationFrame(function () {
      window.requestAnimationFrame(function () { window.print(); });
    });
  };
})();
