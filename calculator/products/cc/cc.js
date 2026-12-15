/* ---------------- credit card ---------------- */

(function () {
  'use strict';
  var App = window.App = window.App || {};
  var E = window.Engine;
  var fmt = App.mod.ui.fmt, fmtPct = App.mod.ui.fmtPct, DSR_DP = App.mod.ui.DSR_DP, num = App.mod.ui.num, esc = App.mod.ui.esc, el = App.mod.ui.el, vClass = App.mod.ui.vClass, vLabel = App.mod.ui.vLabel, tile = App.mod.ui.tile, gauge = App.mod.ui.gauge, field = App.mod.ui.field, bindNum = App.mod.ui.bindNum, cardShell = App.mod.ui.cardShell;
  var applicantPersonalIncome = App.mod.applicants.applicantPersonalIncome, applicantIScore = App.mod.applicants.applicantIScore, applicantExisting = App.mod.applicants.applicantExisting, applicantName = App.mod.applicants.applicantName, hfApplicantList = App.mod.applicants.hfApplicantList;

  function cardImagesHtml(product) {
    var imgs = product === 'BOTH'
      ? [['visa_platinum_cc.svg', 'Visa Platinum'], ['visa_signature_cc.svg', 'Visa Signature']]
      : product === 'VISA_SIGNATURE'
        ? [['visa_signature_cc.svg', 'Visa Signature']]
        : [['visa_platinum_cc.svg', 'Visa Platinum']];
    return '<div class="cc-cards' + (imgs.length > 1 ? ' both' : '') + '">' +
      imgs.map(function (c) {
        return '<div class="cc-card"><img src="public/' + c[0] + '" alt="' + c[1] +
          ' credit card"><div class="cc-card-name">' + c[1] + '</div></div>';
      }).join('') + '</div>';
  }
  function ccProductOptions(sel) {
    return [['VISA_PLATINUM', 'Visa Platinum'], ['VISA_SIGNATURE', 'Visa Signature'],
            ['BOTH', 'Both (Platinum + Signature)']]
      .map(function (o) { return '<option value="' + o[0] + '"' + (sel === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('');
  }

  App.renderCC = function () {
    var cc = App.state.cc;

    if (App.mode === 'hf-cc') {
      ensureCardSeed();
      var appList = hfApplicantList();
      var listHtml = cc.cards.map(function (card, i) {
        var usedByOthers = {};
        cc.cards.forEach(function (c2, j) { if (j !== i) usedByOthers[c2.applicant] = true; });
        var opts = appList.filter(function (a) { return a.key === card.applicant || !usedByOthers[a.key]; })
          .map(function (a) {
            return '<option value="' + a.key + '"' + (a.key === card.applicant ? ' selected' : '') + '>' +
              esc(a.name) + (a.key === 'MAIN' ? ' (Main)' : ' (Joint ' + a.key + ')') + '</option>';
          }).join('');
        return '<div class="cc-app" data-ci="' + i + '">' +
          '<div class="cc-app-head">' +
          '<div class="field"><label>Applicant</label><select class="editable" data-cf="applicant">' + opts + '</select></div>' +
          '<div class="field"><label>Card Product</label><select class="editable" data-cf="product">' + ccProductOptions(card.product) + '</select></div>' +
          (cc.cards.length > 1 ? '<button class="row-del" data-cdel="' + i + '" title="Remove application" type="button">&times;</button>' : '') +
          '</div>' +
          cardImagesHtml(card.product) +
          '<div class="grid c2">' +
          '<div class="field"><label>Proposed Limit (RM, optional)</label><input class="editable" data-cf="proposedLimit" type="text" inputmode="decimal" data-fmt="money" value="' + esc(card.proposedLimit) + '"></div>' +
          '<div class="field"><label>Figures Shown</label><select class="editable" data-cf="useProposed">' +
          '<option value="0"' + (!card.useProposed ? ' selected' : '') + '>Original (system-calculated)</option>' +
          '<option value="1"' + (card.useProposed ? ' selected' : '') + '>Proposed limit</option></select></div>' +
          '</div>' +
          '<div id="cc-out-' + i + '"></div>' +
          '</div>';
      }).join('');
      var canAdd = App.availableCardApplicants().length > 0;
      var body = '<div class="cc-list">' + listHtml + '</div>' +
        (canAdd ? '<div style="margin-top:12px"><button class="btn small secondary" id="cc-addcard" type="button">+ Add credit card application</button></div>' : '') +
        '<div id="cc-combined"></div>';
      el('panel-cc').innerHTML = cardShell('card-cc', 'Credit Cards - Limit &amp; DSR (per applicant)', body);
      bindCCList();
      return;
    }

    var body =
      cardImagesHtml(cc.product) +
      '<div class="grid c2">' +
      field('Proposed Limit (RM, optional override)', 'cc-proposed', cc.proposedLimit) +
      '<div class="field"><label>Figures Shown</label><select class="editable" id="cc-useproposed">' +
      '<option value="0"' + (!cc.useProposed ? ' selected' : '') + '>Original (system-calculated)</option>' +
      '<option value="1"' + (cc.useProposed ? ' selected' : '') + '>Proposed limit</option></select></div>' +
      '</div>' +
      '<div id="cc-out"></div>' +
      '<div id="cc-combined"></div>';
    el('panel-cc').innerHTML = cardShell('card-cc', 'Credit Card - Limit &amp; DSR Evaluation', body);
    bindNum('cc-proposed', cc, 'proposedLimit');
    var up = el('cc-useproposed');
    if (up) up.onchange = function () { App.state.cc.useProposed = this.value === '1'; App.refreshOutputs(); };
  };

  function bindCCList() {
    var panel = el('panel-cc');
    if (!panel) return;
    if (!panel._ccListBound) {
      panel._ccListBound = true;
      panel.addEventListener('input', function (ev) {
        var t = ev.target, box = t.closest ? t.closest('.cc-app') : null;
        if (!box || t.dataset.cf == null) return;
        var card = App.state.cc.cards[+box.dataset.ci];
        if (!card) return;
        var f = t.dataset.cf;
        if (f === 'useProposed') card.useProposed = t.value === '1';
        else card[f] = f === 'product' ? t.value : t.value;
        if (f === 'applicant' || f === 'product') { App.renderCC(); }
        App.refreshOutputs();
      });
      panel.addEventListener('click', function (ev) {
        var t = ev.target;
        if (t.id === 'cc-addcard') {
          var avail = App.availableCardApplicants();
          if (avail.length) {
            App.state.cc.cards.push({ applicant: avail[0].key, product: 'VISA_PLATINUM', proposedLimit: '', useProposed: false });
            App.renderCC(); App.refreshOutputs();
          }
          return;
        }
        if (t.dataset && t.dataset.cdel != null) {
          App.state.cc.cards.splice(+t.dataset.cdel, 1);
          App.renderCC(); App.refreshOutputs();
        }
      });
    }
  }


  /* RG1-RG4 has no multiplier in the policy, so no limit can be priced. */
  function riskBelowMin(iScore) {
    var raw = String(iScore == null ? '' : iScore).trim();
    return raw !== '' && E.multiplierFromIScore(iScore) === null;
  }
  function gradeLabel(iScore) {
    var rg = E.cardRiskGrade(iScore);
    if (rg) return rg;
    return String(iScore == null ? '' : iScore).trim() ? 'RG1-RG4' : '-';
  }
  function gradeWarning(iScore) {
    if (!riskBelowMin(iScore)) return '';
    return '<p class="grade-warn">Risk grade below RG5 has no multiplier in the policy - ' +
      'no credit limit can be calculated for this score.</p>';
  }

  App.computeCC = function () {
    var s = App.state, c = App.computed;
    var original = E.calculateMaxCreditLimit(c.grossIncome, s.iScore, s.cc.product);
    var active = original;
    if (s.cc.useProposed && num(s.cc.proposedLimit) > 0 && !riskBelowMin(s.iScore)) {
      active = E.evaluateProposedLimit(s.cc.proposedLimit, s.cc.product, c.grossIncome, s.iScore);
      active.multiplier = original.multiplier;
    }
    var threshold = E.ccDsrThreshold(c.grossIncome) / 100;

    /* ---------------- scoring ---------------- */
function evaluate(baseCommitment) {
      var newCommitment = baseCommitment + active.monthlyInstallment;
      var dsr = c.netIncome > 0 ? newCommitment / c.netIncome : 0;
      return {
        newCommitment: newCommitment, dsr: dsr,
        ndi: c.netIncome - newCommitment,
        eligible: active.isEligibleByLimit && dsr > 0 && dsr <= threshold && c.netIncome > 0
      };
    }
    var afterBT = evaluate(c.grandTotal);
    var beforeBT = evaluate(c.totalCommitment);

    /* v2 NDI enhancement - same layer as PF. */
    var enh = E.ndiV2.compute({
      netIncome: c.netIncome,
      ndi: afterBT.ndi,
      location: s.customer.workplaceLocation,
      household: s.customer.householdSize
    });

    return {
      original: original, active: active, threshold: threshold,
      afterBT: afterBT, beforeBT: beforeBT,
      enh: enh,
      assumedNetIncome: enh.assumedNetIncome,
      stressNdiV2: enh.stressNdiV2,
      verdict: afterBT.eligible ? E.VERDICT.ELIGIBLE : E.VERDICT.NOT_ELIGIBLE
    };
  };

  App.computeCCCard = function (card) {
    var pers = applicantPersonalIncome(card.applicant);
    var iScore = applicantIScore(card.applicant);
    var original = E.calculateMaxCreditLimit(pers.gross, iScore, card.product);
    var active = original;
    if (card.useProposed && num(card.proposedLimit) > 0 && !riskBelowMin(iScore)) {
      active = E.evaluateProposedLimit(card.proposedLimit, card.product, pers.gross, iScore);
      active.multiplier = original.multiplier;
    }
    var threshold = E.ccDsrThreshold(pers.gross) / 100;
    var existing = applicantExisting(card.applicant);
    var newCommitment = existing + active.monthlyInstallment;
    var dsr = pers.net > 0 ? newCommitment / pers.net : 0;

    var enh = E.ndiV2.compute({
      netIncome: pers.net,
      ndi: pers.net - newCommitment,
      location: App.state.customer.workplaceLocation,
      household: App.state.customer.householdSize
    });

    /* Per-applicant stress, unsecured and card aggregate (no core maths change). */
    var rows = applicantRows(card.applicant);
    var cardType = pers.gross >= E.CONFIG.classBreak ? 'TYPE B' : 'TYPE A';
    var totals = E.totalCommitments(rows, cardType);
    var uplift = totals.stressTotal - totals.total;
    var stressCommit = existing + active.monthlyInstallment + uplift;
    var stressDsr = pers.net > 0 ? stressCommit / pers.net : 0;
    var stressNdi = pers.net - stressCommit;
    var stressDsrV2 = enh.assumedNetIncome > 0 ? newCommitment / enh.assumedNetIncome : 0;
    var currentDsr = pers.net > 0 ? existing / pers.net : 0;
    var beforeBtDsr = pers.net > 0 ? (totals.total + active.monthlyInstallment) / pers.net : 0;
    var unsecOutstanding = 0;
    rows.forEach(function (row) {
      if (E.isUnsecuredLine(row)) unsecOutstanding += Math.abs(num(row.outstanding));
    });
    unsecOutstanding += active.maxCreditLimit;
    var unsecuredDsr = pers.net > 0
      ? Math.max(0, totals.unsecuredTotal + active.monthlyInstallment - applicantBtTotal(card.applicant)) / pers.net
      : 0;
    var ccAggregate = E.assetAggregate.compute('cc', {
      rows: rows,
      newAmount: active.maxCreditLimit
    });

    return {
      card: card, applicant: card.applicant, name: applicantName(card.applicant),
      personal: pers, iScore: iScore, original: original, active: active,
      threshold: threshold, existing: existing, newCommitment: newCommitment,
      dsr: dsr, ndi: pers.net - newCommitment,
      currentDsr: currentDsr, beforeBtDsr: beforeBtDsr,
      stressCommit: stressCommit, stressDsr: stressDsr, stressNdi: stressNdi,
      stressDsrV2: stressDsrV2,
      unsecOutstanding: unsecOutstanding, unsecuredDsr: unsecuredDsr,
      ccAggregate: ccAggregate,
      enh: enh, assumedNetIncome: enh.assumedNetIncome, stressNdiV2: enh.stressNdiV2,
      eligible: active.isEligibleByLimit && dsr > 0 && dsr <= threshold && pers.net > 0,
      verdict: (active.isEligibleByLimit && dsr > 0 && dsr <= threshold && pers.net > 0)
        ? E.VERDICT.ELIGIBLE : E.VERDICT.NOT_ELIGIBLE
    };
  };

  App.availableCardApplicants = function () {
    var used = {};
    (App.state.cc.cards || []).forEach(function (c) { used[c.applicant] = true; });
    return hfApplicantList().filter(function (a) { return !used[a.key]; });
  };

  function ensureCardSeed() {
    var cc = App.state.cc;
    if (!cc.cards) cc.cards = [];
    if (!cc.cards.length) {
      cc.cards.push({ applicant: 'MAIN', product: cc.product || 'VISA_PLATINUM',
        proposedLimit: cc.proposedLimit || '', useProposed: !!cc.useProposed });
    }

    var valid = {}; hfApplicantList().forEach(function (a) { valid[a.key] = true; });
    cc.cards = cc.cards.filter(function (c) { return valid[c.applicant]; });
    if (!cc.cards.length) cc.cards.push({ applicant: 'MAIN', product: 'VISA_PLATINUM', proposedLimit: '', useProposed: false });
  }

  /* ---------------- card result ---------------- */
  function applicantRows(key) {
    if (key === 'MAIN') return App.state.ccris || [];
    var joint = App.state.hfJoint[key] || {};
    return joint.ccris || [];
  }

  function applicantBtTotal(key) {
    if (key === 'MAIN') return App.computed.btTotal || 0;
    var btList = (App.state.hfJoint[key] || {}).bt || [];
    var total = 0;
    btList.forEach(function (b) {
      if (b.type === 'BT') total += E.btRepayment(b.outstanding);
      else total += num(b.repayment);
    });
    return total;
  }

  function ccResultCardHtml(rc) {
    var a = rc.active;
    var rgLabel = gradeLabel(rc.iScore);
    var below = riskBelowMin(rc.iScore);

    return App.resultBlocks.resultCard({
      title: 'Credit Card',
      dsr: rc.dsr,
      threshold: rc.threshold,
      cards: [
        { label: 'Credit Card Risk Grade', value: rgLabel, cls: below ? 'bad' : 'accent' },
        { label: 'Max Credit Limit', value: fmt(a.maxCreditLimit), cls: 'accent' },
        { label: 'Card Instalment (1%)', value: fmt(a.monthlyInstallment) },
        { label: 'Existing Commitment', value: fmt(rc.existing) },
        { label: 'New Commitment', value: fmt(rc.newCommitment) },
        { label: 'NDI', value: fmt(rc.ndi), cls: rc.ndi > 0 ? 'good' : 'accent' },
        { label: 'Current DSR', value: fmtPct(rc.currentDsr, DSR_DP) },
        { label: 'DSR Before BT', value: fmtPct(rc.beforeBtDsr, DSR_DP) },
        { label: 'DSR After BT', value: fmtPct(rc.dsr, DSR_DP) }
      ]
    }) + gradeWarning(rc.iScore);
  }

  function ccCardResultHtml(rc) {
    var R = App.resultBlocks;
    var v2Workplace = App.customerDetailsV2
      ? (App.customerDetailsV2.workplaceLabel(App.state.customer.workplaceLocation) || '-') : '-';
    var v2Household = App.customerDetailsV2
      ? (App.customerDetailsV2.householdLabel(App.state.customer.householdSize) || '-') : '-';

    return '<div class="subhead">' + esc(rc.name) +
      (rc.card && rc.card.useProposed ? ' - proposed limit' : '') + '</div>' +
      ccResultCardHtml(rc) +
      R.stress({
        old: { commit: rc.stressCommit, ndi: rc.stressNdi, dsr: rc.stressDsr },
        v2: {
          applied: rc.enh.applied,
          assumedNetIncome: rc.assumedNetIncome,
          stressNdi: rc.stressNdiV2,
          stressDsr: rc.stressDsrV2,
          workplace: v2Workplace,
          household: v2Household
        }
      }) +
      R.unsecured({ outstanding: rc.unsecOutstanding, newAmount: rc.active.maxCreditLimit, dsr: rc.unsecuredDsr }) +
      R.aggregate({
        title: 'Credit Card Aggregated (Outstanding)',
        short: 'Card',
        existing: rc.ccAggregate.existing,
        newAmount: rc.ccAggregate.newAmount,
        total: rc.ccAggregate.total,
        grossIncome: rc.personal.gross
      });
  }

  /* HF + CC, single applicant: both results and the shared sections under the CC panel. */
  function combinedHtml() {
    var s = App.state;
    var computed = App.computed;
    var R = App.resultBlocks;
    var card = (s.cc.cards || [])[0];
    if (!card || !R) return '';

    var rc = App.computeCCCard(card);
    var hfResult = App.hfResultCardHtml ? App.hfResultCardHtml() : '';
    var hfFinancing = App.hfFinancingBlockHtml ? App.hfFinancingBlockHtml() : '';
    var hfAggregate = App.hfAggregateValues ? App.hfAggregateValues()
      : { existing: 0, newAmount: 0, total: 0 };

    var hf = App.computeHF ? App.computeHF() : null;
    var hfInstalment = hf ? (hf.ctf !== 0 ? hf.ctf : hf.instalment) : 0;

    var net = computed.netIncome || 0;
    var combinedCommit = (computed.grandTotal || 0) + hfInstalment + rc.active.monthlyInstallment;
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
      (computed.unsecuredTotal || 0) + rc.active.monthlyInstallment - (computed.btTotal || 0));
    var unsecDsr = net > 0 ? unsecCommit / net : 0;

    var v2Workplace = App.customerDetailsV2
      ? (App.customerDetailsV2.workplaceLabel(s.customer.workplaceLocation) || '-') : '-';
    var v2Household = App.customerDetailsV2
      ? (App.customerDetailsV2.householdLabel(s.customer.householdSize) || '-') : '-';

    return hfResult +
      ccResultCardHtml(rc) +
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
      R.unsecured({
        outstanding: (computed.unsecuredOutstanding || 0) + rc.active.maxCreditLimit,
        newAmount: rc.active.maxCreditLimit,
        dsr: unsecDsr
      }) +
      R.aggregate({
        title: 'HF Aggregated (Outstanding)',
        short: 'HF',
        existing: hfAggregate.existing,
        newAmount: hfAggregate.newAmount,
        total: hfAggregate.total,
        grossIncome: computed.grossIncome
      }) +
      R.aggregate({
        title: 'Credit Card Aggregated (Outstanding)',
        short: 'Card',
        existing: rc.ccAggregate.existing,
        newAmount: rc.ccAggregate.newAmount,
        total: rc.ccAggregate.total,
        grossIncome: computed.grossIncome
      }) +
      '<div class="result-card">' +
      '<div class="rc-head"><span class="rc-title">' + esc(s.hf.product) + '</span></div>' +
      hfFinancing + '</div>';
  }

  /* PF + CC (no joint applicants): both results and the shared sections under the CC panel. */
  function combinedPfCcHtml() {
    var s = App.state;
    var computed = App.computed;
    var R = App.resultBlocks;
    if (!R) return '';

    var pf = App.computePF();
    var cc = App.computeCC();
    var a = cc.active;
    var net = computed.netIncome || 0;

    var pfResult = App.pfResultCardHtml ? App.pfResultCardHtml() : '';
    var ccResult = ccResultCardHtml({
      active: a,
      iScore: s.iScore,
      card: { useProposed: s.cc.useProposed },
      existing: computed.grandTotal,
      newCommitment: cc.afterBT.newCommitment,
      dsr: cc.afterBT.dsr,
      threshold: cc.threshold,
      ndi: cc.afterBT.ndi,
      currentDsr: net > 0 ? computed.grandTotal / net : 0,
      beforeBtDsr: cc.beforeBT.dsr
    });

    var combinedCommit = computed.grandTotal + pf.instalment + a.monthlyInstallment;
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
      (computed.unsecuredTotal || 0) + pf.instalment + a.monthlyInstallment - (computed.btTotal || 0));
    var unsecDsr = net > 0 ? unsecCommit / net : 0;
    var unsecOutstanding = (computed.unsecuredOutstanding || 0) + num(s.pf.amount) + a.maxCreditLimit;

    var ccAggregate = E.assetAggregate.compute('cc', {
      rows: s.ccris || [],
      newAmount: a.maxCreditLimit
    });

    var v2Workplace = App.customerDetailsV2
      ? (App.customerDetailsV2.workplaceLabel(s.customer.workplaceLocation) || '-') : '-';
    var v2Household = App.customerDetailsV2
      ? (App.customerDetailsV2.householdLabel(s.customer.householdSize) || '-') : '-';

    return pfResult +
      ccResult +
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
      R.unsecured({ outstanding: unsecOutstanding, newAmount: num(s.pf.amount) + a.maxCreditLimit, dsr: unsecDsr }) +
      R.aggregate({
        title: 'PF Aggregated (Outstanding)',
        short: 'PF',
        existing: pf.pfAggregate.existingPF,
        newAmount: pf.pfAggregate.newPF,
        total: pf.pfAggregate.totalPF,
        grossIncome: computed.grossIncome
      }) +
      R.aggregate({
        title: 'Credit Card Aggregated (Outstanding)',
        short: 'Card',
        existing: ccAggregate.existing,
        newAmount: ccAggregate.newAmount,
        total: ccAggregate.total,
        grossIncome: computed.grossIncome
      });
  }

  App.refreshCC = function () {

    if (App.mode === 'hf-cc') {
      var jointEnabled = !!(App.state.hfJoint.A.enabled || App.state.hfJoint.B.enabled);
      var combinedCell = el('cc-combined');

      if (!jointEnabled) {
        (App.state.cc.cards || []).forEach(function (card, i) {
          var cell = el('cc-out-' + i);
          if (cell) cell.innerHTML = '';
        });
        if (combinedCell) combinedCell.innerHTML = combinedHtml();
        return;
      }

      if (combinedCell) combinedCell.innerHTML = '';
      (App.state.cc.cards || []).forEach(function (card, i) {
        var cell = el('cc-out-' + i);
        if (cell) cell.innerHTML = ccCardResultHtml(App.computeCCCard(card));
      });
      return;
    }

    if (App.mode === 'pf-cc') {
      var outPfCc = el('cc-out');
      if (outPfCc) outPfCc.innerHTML = '';
      var combinedPfCell = el('cc-combined');
      if (combinedPfCell) combinedPfCell.innerHTML = combinedPfCcHtml();
      return;
    }

    var out = el('cc-out');
    if (!out) return;
    var r = App.computeCC();
    var a = r.active;

    var rgLabel = gradeLabel(App.state.iScore);
    var gradeBelow = riskBelowMin(App.state.iScore);
    var c = App.computed;
    var R = App.resultBlocks;
    var currentDSR = c.netIncome > 0 ? c.grandTotal / c.netIncome : 0;
    var instalment = a.monthlyInstallment;

    var stressCommit = c.grandTotal + instalment + (c.stressTotal - c.totalCommitment);
    var stressDsr = c.netIncome > 0 ? stressCommit / c.netIncome : 0;
    var stressNdi = c.netIncome - stressCommit;
    var stressDsrV2 = r.assumedNetIncome > 0 ? r.afterBT.newCommitment / r.assumedNetIncome : 0;

    var ccAggregate = E.assetAggregate.compute('cc', {
      rows: App.state.ccris,
      newAmount: a.maxCreditLimit
    });
    var unsecuredOutstanding = (c.unsecuredOutstanding || 0) + a.maxCreditLimit;
    var unsecuredCommit = Math.max(0, (c.unsecuredTotal || 0) + instalment - (c.btTotal || 0));
    var unsecuredDsr = c.netIncome > 0 ? unsecuredCommit / c.netIncome : 0;

    var v2Workplace = App.customerDetailsV2
      ? (App.customerDetailsV2.workplaceLabel(App.state.customer.workplaceLocation) || '-') : '-';
    var v2Household = App.customerDetailsV2
      ? (App.customerDetailsV2.householdLabel(App.state.customer.householdSize) || '-') : '-';

    out.innerHTML =
      '<div class="result-card">' +
      '<div class="rc-head"><span class="rc-title">Result' + (App.state.cc.useProposed ? ' (proposed limit)' : '') + '</span>' +
      '' +
      '</div>' +
      '<div class="pf-summary">' +
      R.hero({ dsr: r.afterBT.dsr, label: 'New DSR' }) +
      R.cards([
        { label: 'Credit Card Risk Grade', value: rgLabel, cls: gradeBelow ? 'bad' : 'accent' },
        { label: 'Max Credit Limit', value: fmt(a.maxCreditLimit), cls: 'accent' },
        { label: 'Card Instalment (1%)', value: fmt(instalment) },
        { label: 'Existing Commitment', value: fmt(c.grandTotal) },
        { label: 'New Commitment', value: fmt(r.afterBT.newCommitment) },
        { label: 'NDI', value: fmt(r.afterBT.ndi), cls: r.afterBT.ndi > 0 ? 'good' : 'accent' },
        { label: 'Current DSR', value: fmtPct(currentDSR, DSR_DP) },
        { label: 'DSR Before BT', value: fmtPct(r.beforeBT.dsr, DSR_DP) },
        { label: 'DSR After BT', value: fmtPct(r.afterBT.dsr, DSR_DP) }
      ]) +
      gradeWarning(App.state.iScore) +
      '</div></div>' +
      R.stress({
        old: { commit: stressCommit, ndi: stressNdi, dsr: stressDsr },
        v2: {
          applied: r.enh.applied,
          assumedNetIncome: r.assumedNetIncome,
          stressNdi: r.stressNdiV2,
          stressDsr: stressDsrV2,
          workplace: v2Workplace,
          household: v2Household
        }
      }) +
      R.unsecured({ outstanding: unsecuredOutstanding, newAmount: a.maxCreditLimit, dsr: unsecuredDsr }) +
      R.aggregate({
        title: 'Credit Card Aggregated (Outstanding)',
        short: 'Card',
        existing: ccAggregate.existing,
        newAmount: ccAggregate.newAmount,
        total: ccAggregate.total,
        grossIncome: c.grossIncome
      });
  };

  App.registerProduct({
    id: 'cc', label: 'Credit Card (CC)', name: 'Credit Card', short: 'CC',
    icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2.5" y="5.5" width="19" height="13" rx="2"/><path d="M2.5 10h19"/><path d="M6 14.5h5"/></svg>',
    panel: 'panel-cc', render: 'renderCC', refresh: 'refreshCC', seed: 'seedCC'
  });
  App.seedCC = ensureCardSeed;
  App.mod = App.mod || {};
  App.mod.cc = { cardImagesHtml: cardImagesHtml, ccProductOptions: ccProductOptions, bindCCList: bindCCList, ensureCardSeed: ensureCardSeed, ccCardResultHtml: ccCardResultHtml };
})();
