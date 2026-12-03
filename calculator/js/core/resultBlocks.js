/* ---------------- shared result blocks ---------------- */

/*
  One visual language for every product's result panel:
    Result  -> hero DSR + fact cards
    Stress  -> old (v1) + new (v2)
    Unsecured exposure
    Product aggregated (outstanding)

  Products only pass numbers; nothing here recalculates anything.
*/

(function () {
  'use strict';
  var App = window.App = window.App || {};
  var ui = App.mod.ui;

  var tile = ui.tile;
  var fmt = ui.fmt;
  var fmtPct = ui.fmtPct;
  var DP = ui.DSR_DP;

  function hero(options) {
    var dsr = Number(options.dsr) || 0;
    var threshold = Number(options.threshold) || 0;
    var over = dsr > threshold;
    return '<div class="pf-hero">' +
      '<div class="pf-hero-main">' +
      '<div class="pf-hero-label">' + (options.label || 'New DSR') + '</div>' +
      '<div class="pf-hero-value">' + fmtPct(dsr, DP) + '</div>' +
      '<div class="pf-hero-note">Threshold ' + (threshold > 0 ? fmtPct(threshold, 0) : '-') + '</div>' +
      '</div>' +
      '<div class="pf-hero-meter">' +
      '<div class="gauge"><div class="fill' + (over ? ' over' : '') +
      '" style="width:' + Math.min(100, Math.max(0, dsr * 100)) + '%"></div></div>' +
      '<div class="pf-hero-note">' + (over ? 'Above threshold' : 'Within threshold') + '</div>' +
      '</div></div>';
  }

  function card(label, value, extraClass) {
    return '<div class="pf-card' + (extraClass ? ' ' + extraClass : '') + '">' +
      '<span>' + label + '</span><b>' + value + '</b></div>';
  }

  function cards(items) {
    return '<div class="pf-cards">' + (items || []).map(function (item) {
      return card(item.label, item.value, item.cls);
    }).join('') + '</div>';
  }

  function stress(options) {
    options = options || {};
    var old = options.old || {};
    var v2 = options.v2 || {};

    var oldBlock =
      '<div class="subhead">Old stress test (v1)</div>' +
      '<div class="tile-grid">' +
      tile('Stress Test Combined Instalment', fmt(old.commit)) +
      tile('Stress NDI', fmt(old.ndi)) +
      tile('Stress DSR', fmtPct(old.dsr, DP)) +
      '</div>';

    var v2Block =
      '<div class="subhead">New stress test (v2)</div>' +
      '<div class="tile-grid">' +
      tile('Net Income Increament', fmt(v2.assumedNetIncome)) +
      tile('Stress NDI (v2)', fmt(v2.stressNdi), v2.applied ? 'accent' : '') +
      tile('Stress DSR (v2)', v2.applied ? fmtPct(v2.stressDsr, DP) : '-') +
      tile('Workplace Location', v2.workplace || '-') +
      tile('Household', v2.household || '-') +
      '</div>';

    return '<div class="result-card stress">' +
      '<div class="rc-head"><span class="rc-title">Stress Test (requirement)</span></div>' +
      oldBlock + v2Block +
      '</div>';
  }

  function unsecured(options) {
    options = options || {};
    var outstanding = Number(options.outstanding) || 0;
    var newAmount = Number(options.newAmount) || 0;
    var existing = options.existing != null
      ? Number(options.existing) || 0
      : outstanding - newAmount;
    if (existing < 0) existing = 0;
    if (!existing && newAmount > outstanding) existing = 0;
    return '<div class="result-card">' +
      '<div class="rc-head"><span class="rc-title">Unsecured Exposure</span></div>' +
      '<div class="tile-grid">' +
      tile('Existing Unsecured', fmt(existing)) +
      tile('New Unsecured', fmt(newAmount)) +
      tile('Unsecured Outstanding', fmt(outstanding), 'accent') +
      tile('Unsecured DSR', fmtPct(options.dsr, DP)) +
      '</div></div>';
  }

  function aggregate(options) {
    options = options || {};
    var short = options.short || 'Amount';
    var netIncome = Number(options.netIncome) || 0;
    var total = Number(options.total) || 0;

    return '<div class="result-card">' +
      '<div class="rc-head"><span class="rc-title">' + options.title + '</span></div>' +
      '<div class="tile-grid">' +
      tile('Existing ' + short, fmt(options.existing)) +
      tile('New ' + short + ' (this application)', fmt(options.newAmount)) +
      tile(short + ' Aggregated', fmt(total), 'accent') +
      tile(short + ' Aggregated &#247; Net Income (months)',
        netIncome > 0 ? (total / netIncome).toFixed(2) + 'x' : '-') +
      '</div></div>';
  }

  function resultCard(options) {
    options = options || {};
    return '<div class="result-card">' +
      '<div class="rc-head"><span class="rc-title">' + (options.title || 'Result') + '</span>' +
      (options.headRight || '') + '</div>' +
      '<div class="pf-summary">' +
      hero({ dsr: options.dsr, threshold: options.threshold, label: options.label || 'New DSR' }) +
      cards(options.cards || []) +
      '</div></div>';
  }

  App.resultBlocks = {
    hero: hero,
    card: card,
    cards: cards,
    resultCard: resultCard,
    stress: stress,
    unsecured: unsecured,
    aggregate: aggregate
  };
})();
