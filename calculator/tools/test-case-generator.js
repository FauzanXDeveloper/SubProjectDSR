/*
  Generates 10 test cases for each of the 6 modules (PF, HF, CC, PF+HF, PF+CC, HF+CC),
  runs them through the real calculation engines and writes the results as JSON.

  Usage:
    node tools/test-case-generator.js "C:\\path\\to\\Test Case"

  Output:
    <out>/<MODULE>/<CASE-ID>.json   (60 files)
    <out>/index.json                (summary)
*/

'use strict';

var path = require('path');
var fs = require('fs');

var BASE = path.resolve(__dirname, '..');
var OUT_ROOT = process.argv[2] || path.join(BASE, '..', 'Test Case');

/* ---------------- minimal DOM stub so the browser files load in Node ---------------- */
global.window = global;
global.document = {
  addEventListener: function () {},
  querySelector: function () { return null; },
  querySelectorAll: function () { return []; },
  getElementById: function () { return null; },
  createElement: function () {
    return {
      style: {}, classList: { add: function () {}, remove: function () {}, toggle: function () {} },
      appendChild: function () {}, setAttribute: function () {}, removeAttribute: function () {},
      addEventListener: function () {}, remove: function () {}, click: function () {},
      querySelector: function () { return null; }, querySelectorAll: function () { return []; }
    };
  },
  head: { appendChild: function () {} },
  body: { appendChild: function () {}, classList: { add: function () {}, remove: function () {} } },
  documentElement: { setAttribute: function () {}, classList: { add: function () {}, remove: function () {} } },
  readyState: 'complete'
};
window.addEventListener = function () {};
window.innerWidth = 1440;
window.innerHeight = 900;

var LOAD = [
  'data/geo/myPostcodes.js',
  'js/engine/geoLookup.js',
  'js/engine/config.js',
  'js/engine/pmt.js',
  'js/engine/age.js',
  'js/engine/facilityRates.js',
  'js/engine/ccrisLine.js',
  'js/engine/income.js',
  'data/ndiPricing.js',
  'js/engine/creditLimit.js',
  'js/engine/dsrThresholds.js',
  'js/engine/hfPricing.js',
  'js/engine/hfSummary.js',
  'js/engine/ndiV2.js',
  'js/engine/pfAggregate.js',
  'js/engine/assetAggregate.js',
  'js/core/ui.js',
  'js/core/state.js',
  'js/core/applicants.js',
  'js/core/intake.js',
  'products/pf/pf.js',
  'products/hf/hf.js',
  'products/cc/cc.js',
  'js/core/decision.js'
];

LOAD.forEach(function (file) {
  require(path.join(BASE, file));
});

var App = window.App;
var E = window.Engine;

/* ---------------- helpers ---------------- */
function money(v) { return Math.round((Number(v) || 0) * 100) / 100; }
function ratio(v) { return Math.round((Number(v) || 0) * 1000000) / 1000000; }
function num(v) { var n = parseFloat(String(v == null ? '' : v).replace(/[,\s%]/g, '')); return isFinite(n) ? n : 0; }

function months(basic, extra) {
  var out = [];
  for (var i = 0; i < 6; i++) {
    var row = {
      monthLabel: 'M' + (i + 1),
      basic: String(basic),
      fixedAllowance: String(Math.round(basic * 0.03)),
      fixedAllowanceDesc: '',
      other: '',
      commission: '',
      ot: '',
      epf: String(Math.round(basic * 0.11 * 100) / 100),
      pcb: String(Math.round(basic * 0.05 * 100) / 100),
      socso: String(Math.round(basic * 0.005 * 100) / 100),
      otherDeduction: '',
      edited: false
    };
    Object.keys(extra || {}).forEach(function (k) { row[k] = extra[k]; });
    out.push(row);
  }
  return out;
}

function row(facility, outstanding, opts) {
  return Object.assign({
    no: 1,
    date: '01/01/2025',
    capacity: 'OWN',
    collateral: '',
    facility: facility,
    outstanding: String(outstanding),
    limit: '',
    legalStatus: '',
    commitmentPerCCRIS: '',
    override: '',
    floating: 'NO',
    sourceSection: 'CCRIS',
    confirmed: true
  }, opts || {});
}

function bizman(bank1, bank2, opts) {
  var out = [];
  for (var i = 0; i < 12; i++) {
    out.push({ bank1: String(bank1), bank2: String(bank2 || 0) });
  }
  return Object.assign({
    months: out,
    bank1Name: 'Bank A',
    bank2Name: 'Bank B',
    profitMarginPct: '20',
    shareholdingPct: '100',
    avgITRAnnual: String(bank1 * 12 * 0.6),
    taxDeduction: '500',
    socso: '80'
  }, opts || {});
}

function base() {
  var s = App.defaultState();
  s.customer.name = 'TEST APPLICANT';
  s.customer.ic = '900101015555';
  s.customer.type = 'NORMAL';
  s.customer.householdSize = '2';
  s.customer.workplaceLocation = 'PETALING_JAYA';
  s.iScore = '700';
  s.income.manualMonths = months(6000);
  s.ccris = [];
  s.bt = [];
  return s;
}

function jointApplicant(key, opts) {
  var a = App.defaultState().hfJoint[key];
  a.enabled = true;
  a.name = 'JOINT APPLICANT ' + key;
  a.ic = key === 'A' ? '910202025555' : '920303035555';
  a.iScore = (opts && opts.iScore) || '700';
  a.type = (opts && opts.type) || 'NORMAL';
  a.incomeMode = 'MANUAL';
  a.months = months((opts && opts.basic) || 3000);
  a.ccris = (opts && opts.ccris) || [];
  a.bt = (opts && opts.bt) || [];
  return a;
}

function pfProduct(s, amount, tenure, deviation) {
  s.pf.amount = String(amount);
  s.pf.tenureMonths = String(tenure);
  s.pf.deviationPct = deviation || '';
}

function hfProduct(s, opts) {
  s.hf.product = (opts && opts.product) || 'HOME FINANCING';
  if (s.hf.product === 'HOME ONE ACCOUNT') {
    var h = opts || {};
    s.hf.hoa.propertyValue = String(h.propertyValue || 540000);
    s.hf.hoa.t1 = {
      financing: String(h.financing1 || 212184), renovation: String(h.renovation1 || 0),
      mrtt: String(h.mrtt1 || 0), valuation: String(h.valuation1 || 0), legal: String(h.legal1 || 0),
      tenureYears: String(h.tenure1 || 22), sbrPct: String(h.sbr || 2.75), spreadPct: String(h.spread1 || 1.2)
    };
    s.hf.hoa.t2 = {
      financing: String(h.financing2 || 117017), renovation: String(h.renovation2 || 0),
      mrtt: String(h.mrtt2 || 0), valuation: String(h.valuation2 || 0), legal: String(h.legal2 || 0),
      tenureYears: String(h.tenure2 || 10), sbrPct: String(h.sbr || 2.75), spreadPct: String(h.spread2 || 1.6)
    };
    s.hf.ctf = String(h.ctf || '');
  } else {
    var o = opts || {};
    s.hf.propertyValue = String(o.propertyValue || 500000);
    s.hf.financing = String(o.financing || 450000);
    s.hf.mrtt = String(o.mrtt || 5000);
    s.hf.valuation = String(o.valuation || 2000);
    s.hf.legal = String(o.legal || 3000);
    s.hf.tenureYears = String(o.tenureYears || 30);
    s.hf.sbrPct = String(o.sbr || 2.75);
    s.hf.spreadPct = String(o.spread || 1.5);
    s.hf.ctf = String(o.ctf || '');
  }
}

function ccProduct(s, product, proposedLimit, useProposed) {
  s.cc.product = product || 'VISA_PLATINUM';
  s.cc.proposedLimit = proposedLimit ? String(proposedLimit) : '';
  s.cc.useProposed = !!useProposed;
}

/* ---------------- result capture ---------------- */
function commitments() {
  var c = App.computed;
  return {
    grossIncome: money(c.grossIncome),
    netIncome: money(c.netIncome),
    cardType: c.customer ? c.customer.cardType : App.state.customer.cardType,
    totalCommitment: money(c.totalCommitment),
    stressTotal: money(c.stressTotal),
    btCC: money(c.btCC),
    btPF: money(c.btPF),
    btTotal: money(c.btTotal),
    grandTotal: money(c.grandTotal),
    unsecuredOutstanding: money(c.unsecuredOutstanding),
    intakeReady: !!c.intakeReady
  };
}

function pfSummary() {
  var r = App.computePF();
  return {
    riskGrade: r.riskGrade,
    product: r.product,
    flatRate: r.flatRate,
    eprRate: r.eprRate,
    deviationUsed: r.deviationUsed,
    rateFrac: r.rateFrac,
    gate: r.gate,
    instalment: money(r.instalment),
    newCommitment: money(r.newCommitment),
    ndi: money(r.ndi),
    ndiMin: r.ndiMin,
    currentDSR: ratio(r.currentDSR),
    dsrAfterBT: ratio(r.newDSR),
    dsrBeforeBT: ratio(r.dsrBeforeBT),
    threshold: ratio(r.threshold),
    verdict: r.verdict,
    stress: {
      commit: money(r.stressCommit), ndi: money(r.stressNdi), dsr: ratio(r.stressDSR), threshold: ratio(r.stressThreshold)
    },
    v2: {
      applied: r.enh.applied, assumedNetIncome: money(r.assumedNetIncome),
      stressNDI: money(r.stressNdiV2),
      costPct: money(r.enh && r.enh.costPct != null ? r.enh.costPct : r.costPct)
    },
    unsecured: {
      existing: money(r.unsecOutstanding - r.pfAggregate.newPF),
      newAmount: money(r.pfAggregate.newPF),
      outstanding: money(r.unsecOutstanding), dsr: ratio(r.unsecDSR)
    },
    pfAggregate: {
      existing: money(r.pfAggregate.existingPF),
      newPF: money(r.pfAggregate.newPF),
      total: money(r.pfAggregate.totalPF)
    }
  };
}

function pfAppSummary(app) {
  var r = App.computePFApp(app);
  return {
    applicant: app.applicant,
    riskGrade: r.riskGrade,
    instalment: money(r.instalment),
    existing: money(r.existing),
    newCommitment: money(r.newCommitment),
    ndi: money(r.ndi),
    dsr: ratio(r.dsr),
    threshold: ratio(r.threshold),
    verdict: r.verdict,
    stressNDI: money(r.stressNdiV2),
    v2: {
      applied: r.enh.applied, assumedNetIncome: money(r.assumedNetIncome),
      stressNDI: money(r.stressNdiV2),
      costPct: money(r.enh && r.enh.costPct != null ? r.enh.costPct : r.costPct)
    },
    pfAggregate: { total: money(r.pfAggregate.totalPF) }
  };
}

function hfSummary() {
  var r = App.computeHF();
  var net = (r.income && r.income.netIncome) || 0;
  var ndi = net - r.newCommitment;
  var enh = E.ndiV2.compute({
    netIncome: net, ndi: ndi,
    location: App.state.customer.workplaceLocation,
    household: App.state.customer.householdSize
  });
  var proposed = r.ctf !== 0 ? r.ctf : r.instalment;
  var uplift = r.stressTotal - r.totalCommitment;
  var stressCommit = r.grandTotal + proposed + uplift;
  return {
    product: App.state.hf.product,
    isHOA: r.isHOA,
    applicants: r.perApplicant.map(function (p) {
      return { key: p.key, l55: money(p.l55), l56: money(p.l56), l57: money(p.l57) };
    }),
    income: { gross: money(r.income.grossIncome), net: money(net) },
    fec: money(r.fec),
    totalFinancing: money(r.totalFinancing),
    totalMOF: ratio(r.totalMOF),
    effectiveRate: ratio(r.effectiveRate),
    instalment: money(r.instalment),
    ctf: money(r.ctf),
    newCommitment: money(r.newCommitment),
    ndi: money(ndi),
    currentDSR: ratio(net > 0 ? r.grandTotal / net : 0),
    dsrBeforeBT: ratio(net > 0 ? (r.totalCommitment + proposed) / net : 0),
    dsrAfterBT: ratio(r.newDSR),
    threshold: ratio(r.threshold),
    verdict: r.verdict,
    stress: {
      commit: money(stressCommit), ndi: money(net - stressCommit), dsr: ratio(net > 0 ? stressCommit / net : 0)
    },
    v2: {
      applied: enh.applied, assumedNetIncome: money(enh.assumedNetIncome),
      stressNDI: money(enh.stressNdiV2), costPct: money(enh.costPct)
    }
  };
}

function ccSummary() {
  var r = App.computeCC();
  var a = r.active;
  var c = App.computed;
  var instalment = a.monthlyInstallment;
  var uplift = (c.stressTotal || 0) - (c.totalCommitment || 0);
  var stressCommit = c.grandTotal + instalment + uplift;
  var net = c.netIncome || 0;
  var unsecCommit = Math.max(0, (c.unsecuredTotal || 0) + instalment - (c.btTotal || 0));
  return {
    riskGrade: E.cardRiskGrade(App.state.iScore),
    multiplier: a.multiplier,
    maxCreditLimit: money(a.maxCreditLimit),
    isEligibleByLimit: a.isEligibleByLimit,
    instalment: money(instalment),
    existing: money(c.grandTotal),
    newCommitment: money(r.afterBT.newCommitment),
    ndi: money(r.afterBT.ndi),
    currentDSR: ratio(net > 0 ? c.grandTotal / net : 0),
    dsrBeforeBT: ratio(r.beforeBT.dsr),
    dsrAfterBT: ratio(r.afterBT.dsr),
    threshold: ratio(r.threshold),
    verdict: r.verdict,
    stress: {
      commit: money(stressCommit), ndi: money(net - stressCommit), dsr: ratio(net > 0 ? stressCommit / net : 0)
    },
    v2: {
      applied: r.enh.applied, assumedNetIncome: money(r.assumedNetIncome),
      stressNDI: money(r.stressNdiV2),
      costPct: money(r.enh && r.enh.costPct != null ? r.enh.costPct : r.costPct)
    },
    unsecured: {
      existing: money(c.unsecuredOutstanding || 0), newAmount: money(a.maxCreditLimit),
      outstanding: money((c.unsecuredOutstanding || 0) + a.maxCreditLimit),
      dsr: ratio(net > 0 ? unsecCommit / net : 0)
    },
    ccAggregate: {
      existing: money(E.assetAggregate.compute('cc', { rows: App.state.ccris, newAmount: a.maxCreditLimit }).existing),
      newCard: money(a.maxCreditLimit)
    }
  };
}

function decisionSummary(mode) {
  var d = App.combinedDecisionData(mode);
  if (!d) return null;
  if (d.kind === 'per-applicant') {
    return {
      kind: 'per-applicant',
      hfInstalment: money(d.hfInst),
      applicants: d.rows.map(function (r) {
        return {
          key: r.key, name: r.name, existing: money(r.existing), commitment: money(r.commit),
          net: money(r.net), dsr: ratio(r.dsr), approved: !!r.ok, products: r.labelProds
        };
      })
    };
  }
  return {
    kind: 'single',
    multi: !!d.multi,
    parts: d.parts.map(function (p) {
      return { code: p.code, amount: money(p.amount), verdict: p.verdict };
    }),
    commitment: money(d.commitment),
    dsr: ratio(d.dsr),
    ndi: money(d.ndi),
    verdict: d.verdict,
    products: d.labelProds
  };
}

/* ---------------- case runner ---------------- */
var index = [];

function runCase(moduleName, caseId, description, mode, build) {
  var s = base();
  build(s);
  App.state = s;
  window.App.state = s;
  App.mode = mode;
  try {
    App.computeShared();
  } catch (err) {
    console.error('computeShared failed for', caseId, err);
    throw err;
  }

  var result = {
    caseId: caseId,
    module: moduleName,
    mode: mode,
    description: description,
    generatedAt: new Date().toISOString(),
    inputs: {
      iScore: s.iScore,
      customerType: s.customer.type,
      household: s.customer.householdSize,
      workplace: s.customer.workplaceLocation,
      ccrisRows: s.ccris.length,
      btRows: s.bt.length,
      jointApplicants: ['A', 'B'].filter(function (k) { return s.hfJoint[k].enabled; })
    },
    commitments: commitments()
  };

  if (moduleName === 'PF') result.pf = pfSummary();
  if (moduleName === 'HF') result.hf = hfSummary();
  if (moduleName === 'CC') result.cc = ccSummary();
  if (moduleName === 'PF+HF') {
    result.pf = s.pf.apps.map(pfAppSummary);
    result.hf = hfSummary();
  }
  if (moduleName === 'PF+CC') {
    result.pf = pfSummary();
    result.cc = ccSummary();
  }
  if (moduleName === 'HF+CC') {
    result.hf = hfSummary();
    result.cc = s.cc.cards.map(function (card) {
      var r = App.computeCCCard(card);
      return {
        applicant: card.applicant,
        product: card.product,
        maxCreditLimit: money(r.active.maxCreditLimit),
        instalment: money(r.active.monthlyInstallment),
        existing: money(r.existing),
        newCommitment: money(r.newCommitment),
        ndi: money(r.ndi),
        dsr: ratio(r.dsr),
        threshold: ratio(r.threshold),
        verdict: r.verdict,
        stressNDI: money(r.stressNdiV2),
        v2: {
          applied: r.enh.applied, assumedNetIncome: money(r.assumedNetIncome),
          stressNDI: money(r.stressNdiV2),
          costPct: money(r.enh && r.enh.costPct != null ? r.enh.costPct : r.costPct)
        },
        ccAggregate: money(r.ccAggregate.total),
        unsecured: {
          existing: money(r.unsecOutstanding - r.active.maxCreditLimit),
          newAmount: money(r.active.maxCreditLimit),
          outstanding: money(r.unsecOutstanding), dsr: ratio(r.unsecuredDsr)
        }
      };
    });
  }

  if (mode.indexOf('-') !== -1) result.decision = decisionSummary(mode);

  var jsonText = JSON.stringify(result);
  result.checks = {
    intakeReady: !!App.computed.intakeReady,
    hasNaN: /NaN|Infinity/.test(jsonText)
  };

  var dir = path.join(OUT_ROOT, moduleName);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, caseId + '.json'), JSON.stringify(result, null, 2), 'utf8');

  index.push({
    caseId: caseId,
    module: moduleName,
    description: description,
    verdict: (result.pf && result.pf.verdict) || (result.hf && result.hf.verdict) || (result.cc && result.cc.verdict) ||
      (result.decision && result.decision.verdict) ||
      (result.decision && result.decision.applicants ? result.decision.applicants.map(function (a) {
        return a.key + ':' + (a.approved ? 'APPROVED' : 'REJECTED');
      }).join(' ') : '')
  });
}

/* ---------------- PF (10) ---------------- */
runCase('PF', 'PF-01', 'Micro 1 · gross 5,200 · 8,000 / 60m · iScore 700', 'pf', function (s) {
  s.iScore = '700'; s.income.manualMonths = months(5200); pfProduct(s, 8000, 60);
});
runCase('PF', 'PF-02', 'Micro 2 · gross 6,500 · 15,000 / 60m · iScore 680', 'pf', function (s) {
  s.iScore = '680'; s.income.manualMonths = months(6500); pfProduct(s, 15000, 60);
});
runCase('PF', 'PF-03', 'Others · gross 7,000 · 30,000 / 84m · iScore 700', 'pf', function (s) {
  s.iScore = '700'; s.income.manualMonths = months(7000); pfProduct(s, 30000, 84);
});
runCase('PF', 'PF-04', 'High income · gross 12,000 · 100,000 / 96m · iScore 760', 'pf', function (s) {
  s.iScore = '760'; s.income.manualMonths = months(12000); pfProduct(s, 100000, 96);
});
runCase('PF', 'PF-05', 'Low income Type A · gross 3,200 · 10,000 / 60m · iScore 650', 'pf', function (s) {
  s.iScore = '650'; s.income.manualMonths = months(3200); pfProduct(s, 10000, 60);
});
runCase('PF', 'PF-06', 'With commitments and BT settlement', 'pf', function (s) {
  s.iScore = '700'; s.income.manualMonths = months(7000); pfProduct(s, 25000, 72);
  s.ccris = [
    row('PELNFNCE', 12000, { limit: 15000, commitmentPerCCRIS: 500 }),
    row('CRDTCARD', 6000, { limit: 6000, override: '300' })
  ];
  s.bt = [{ type: 'SETTLE', outstanding: 12000, repayment: '500', link: { i: 0, facility: 'PELNFNCE', date: '01/01/2025', prevOverride: '', mirrored: '500' } }];
  s.ccris[0].override = '500';
});
runCase('PF', 'PF-07', 'Floating property line (stress uplift)', 'pf', function (s) {
  s.iScore = '720'; s.income.manualMonths = months(8000); pfProduct(s, 35000, 84);
  s.ccris = [row('HLFNNNPS', 250000, { collateral: 'PROPERTIES', commitmentPerCCRIS: 1200, floating: 'YES' })];
});
runCase('PF', 'PF-08', 'Sub-urban · household 4 · gross 9,000', 'pf', function (s) {
  s.iScore = '700'; s.income.manualMonths = months(9000); pfProduct(s, 40000, 84);
  s.customer.workplaceLocation = 'OTHERS'; s.customer.householdSize = '4';
});
runCase('PF', 'PF-09', 'BIZMAN · bank 30,000/month · ITR 100,000', 'pf', function (s) {
  s.customer.type = 'BIZMAN'; s.iScore = '700';
  s.income.bizman = bizman(30000, 0, { avgITRAnnual: '100000' });
  pfProduct(s, 30000, 72);
});
runCase('PF', 'PF-10', 'No iScore · deviation 9.50% · gross 6,000', 'pf', function (s) {
  s.iScore = ''; s.income.manualMonths = months(6000); pfProduct(s, 20000, 60, '9.5');
});

/* ---------------- HF (10) ---------------- */
runCase('HF', 'HF-01', 'Home Financing · 450,000 / 500,000 · 30 years', 'hf', function (s) {
  s.iScore = '700'; s.income.manualMonths = months(6000); hfProduct(s, {});
});
runCase('HF', 'HF-02', 'Home One Account · two terms + renovation', 'hf', function (s) {
  s.iScore = '700'; s.income.manualMonths = months(6000);
  hfProduct(s, { product: 'HOME ONE ACCOUNT', renovation1: 25000, mrtt1: 25060, valuation1: 1900, legal1: 12000 });
});
runCase('HF', 'HF-03', 'High income 20,000 · 800,000 / 900,000', 'hf', function (s) {
  s.iScore = '760'; s.income.manualMonths = months(20000);
  hfProduct(s, { propertyValue: 900000, financing: 800000, tenureYears: 35 });
});
runCase('HF', 'HF-04', 'Low income 3,500 · 150,000 / 180,000', 'hf', function (s) {
  s.iScore = '650'; s.income.manualMonths = months(3500);
  hfProduct(s, { propertyValue: 180000, financing: 150000, tenureYears: 30, mrtt: 1000, valuation: 500, legal: 1500 });
});
runCase('HF', 'HF-05', 'Joint applicant A · combined income', 'hf', function (s) {
  s.iScore = '700'; s.income.manualMonths = months(6000);
  s.hfJoint.A = jointApplicant('A', { basic: 4000, iScore: '700' });
  hfProduct(s, {});
});
runCase('HF', 'HF-06', 'Floating property line (stress uplift)', 'hf', function (s) {
  s.iScore = '700'; s.income.manualMonths = months(8000); hfProduct(s, {});
  s.ccris = [row('HLFNNNPS', 200000, { collateral: 'PROPERTIES', commitmentPerCCRIS: 1000, floating: 'YES' })];
});
runCase('HF', 'HF-07', 'CTF refinance · ctf 1,200', 'hf', function (s) {
  s.iScore = '700'; s.income.manualMonths = months(7000);
  hfProduct(s, { ctf: 1200 });
});
runCase('HF', 'HF-08', 'BIZMAN applicant', 'hf', function (s) {
  s.customer.type = 'BIZMAN'; s.iScore = '700';
  s.income.bizman = bizman(30000, 0, { avgITRAnnual: '100000' });
  hfProduct(s, {});
});
runCase('HF', 'HF-09', 'Urban household 4 · existing PF 8,000', 'hf', function (s) {
  s.iScore = '700'; s.income.manualMonths = months(7500);
  s.customer.householdSize = '4'; s.customer.workplaceLocation = 'SUBANG_JAYA';
  hfProduct(s, {});
  s.ccris = [row('PELNFNCE', 8000, { limit: 10000, commitmentPerCCRIS: 350 })];
});
runCase('HF', 'HF-10', 'No existing commitments · 250,000 / 280,000', 'hf', function (s) {
  s.iScore = '720'; s.income.manualMonths = months(6500);
  hfProduct(s, { propertyValue: 280000, financing: 250000, mrtt: 2000, valuation: 800, legal: 2000, tenureYears: 30 });
});

/* ---------------- CC (10) ---------------- */
runCase('CC', 'CC-01', 'Visa Platinum · gross 6,000 · iScore 700', 'cc', function (s) {
  s.iScore = '700'; s.income.manualMonths = months(6000); ccProduct(s, 'VISA_PLATINUM');
});
runCase('CC', 'CC-02', 'Visa Signature · gross 6,500 · iScore 680', 'cc', function (s) {
  s.iScore = '680'; s.income.manualMonths = months(6500); ccProduct(s, 'VISA_SIGNATURE');
});
runCase('CC', 'CC-03', 'Both cards · gross 2,500 · salary cap', 'cc', function (s) {
  s.iScore = '700'; s.income.manualMonths = months(2500); ccProduct(s, 'BOTH');
});
runCase('CC', 'CC-04', 'Low score 590 · RG5 · gross 5,000', 'cc', function (s) {
  s.iScore = '590'; s.income.manualMonths = months(5000); ccProduct(s, 'VISA_PLATINUM');
});
runCase('CC', 'CC-05', 'High income 15,000 · gross 15,000', 'cc', function (s) {
  s.iScore = '760'; s.income.manualMonths = months(15000); ccProduct(s, 'VISA_SIGNATURE');
});
runCase('CC', 'CC-06', 'Proposed limit 20,000', 'cc', function (s) {
  s.iScore = '700'; s.income.manualMonths = months(6000); ccProduct(s, 'VISA_PLATINUM', 20000, true);
});
runCase('CC', 'CC-07', 'Existing card outstanding 12,000', 'cc', function (s) {
  s.iScore = '700'; s.income.manualMonths = months(6000); ccProduct(s, 'VISA_PLATINUM');
  s.ccris = [row('CRDTCARD', 12000, { limit: 12000, override: '600' })];
});
runCase('CC', 'CC-08', 'BT-settled card', 'cc', function (s) {
  s.iScore = '700'; s.income.manualMonths = months(6000); ccProduct(s, 'VISA_PLATINUM');
  s.ccris = [row('CRDTCARD', 8000, { limit: 8000, override: '400' })];
  s.bt = [{ type: 'BT', outstanding: 8000, repayment: '', link: { i: 0, facility: 'CRDTCARD', date: '01/01/2025', prevOverride: '400', mirrored: '400' } }];
});
runCase('CC', 'CC-09', 'Sub-urban · household 4 · gross 9,000', 'cc', function (s) {
  s.iScore = '700'; s.income.manualMonths = months(9000); ccProduct(s, 'VISA_PLATINUM');
  s.customer.workplaceLocation = 'OTHERS'; s.customer.householdSize = '4';
});
runCase('CC', 'CC-10', 'Boundary iScore 605', 'cc', function (s) {
  s.iScore = '605'; s.income.manualMonths = months(6000); ccProduct(s, 'VISA_PLATINUM');
});

/* ---------------- PF + HF (10) ---------------- */
function pfHf(s, pfAmount, pfTenure, hfOpts, joint) {
  s.hfJoint.A.enabled = false; s.hfJoint.B.enabled = false;
  s.pf.apps = [{ applicant: 'MAIN', amount: String(pfAmount), tenureMonths: String(pfTenure), deviationPct: '' }];
  if (joint === 'A' || joint === 'AB') {
    s.hfJoint.A = jointApplicant('A', { basic: 4000 });
    s.pf.apps.push({ applicant: 'A', amount: '15000', tenureMonths: '60', deviationPct: '' });
  }
  if (joint === 'AB') {
    s.hfJoint.B = jointApplicant('B', { basic: 3500 });
    s.pf.apps.push({ applicant: 'B', amount: '10000', tenureMonths: '60', deviationPct: '' });
  }
  hfProduct(s, hfOpts || {});
}

runCase('PF+HF', 'PFHF-01', 'Single · PF 30,000 + HF 450,000', 'pf-hf', function (s) {
  s.iScore = '700'; s.income.manualMonths = months(7000); pfHf(s, 30000, 60, {});
});
runCase('PF+HF', 'PFHF-02', 'Single · PF 50,000 + HF 600,000', 'pf-hf', function (s) {
  s.iScore = '720'; s.income.manualMonths = months(9000);
  pfHf(s, 50000, 84, { propertyValue: 700000, financing: 600000, tenureYears: 35 });
});
runCase('PF+HF', 'PFHF-03', 'Single · CTF 1,200', 'pf-hf', function (s) {
  s.iScore = '700'; s.income.manualMonths = months(8000); pfHf(s, 25000, 72, { ctf: 1200 });
});
runCase('PF+HF', 'PFHF-04', 'Joint A · PF for both', 'pf-hf', function (s) {
  s.iScore = '700'; s.income.manualMonths = months(6000); pfHf(s, 30000, 60, {}, 'A');
});
runCase('PF+HF', 'PFHF-05', 'Joint A + B · PF for all', 'pf-hf', function (s) {
  s.iScore = '700'; s.income.manualMonths = months(6000); pfHf(s, 25000, 60, {}, 'AB');
});
runCase('PF+HF', 'PFHF-06', 'BIZMAN · PF 20,000 + HF 400,000', 'pf-hf', function (s) {
  s.customer.type = 'BIZMAN'; s.iScore = '700';
  s.income.bizman = bizman(30000, 0, { avgITRAnnual: '100000' });
  pfHf(s, 20000, 60, { financing: 400000, propertyValue: 450000 });
});
runCase('PF+HF', 'PFHF-07', 'Floating commitments (stress uplift)', 'pf-hf', function (s) {
  s.iScore = '700'; s.income.manualMonths = months(9000); pfHf(s, 30000, 60, {});
  s.ccris = [row('HLFNNNPS', 250000, { collateral: 'PROPERTIES', commitmentPerCCRIS: 1200, floating: 'YES' })];
});
runCase('PF+HF', 'PFHF-08', 'Home One Account', 'pf-hf', function (s) {
  s.iScore = '700'; s.income.manualMonths = months(8000);
  pfHf(s, 25000, 60, { product: 'HOME ONE ACCOUNT', renovation1: 20000 });
});
runCase('PF+HF', 'PFHF-09', 'Low income joint A', 'pf-hf', function (s) {
  s.iScore = '650'; s.income.manualMonths = months(3200);
  pfHf(s, 10000, 60, { propertyValue: 250000, financing: 220000 }, 'A');
});
runCase('PF+HF', 'PFHF-10', 'High income · PF 80,000 + HF 900,000', 'pf-hf', function (s) {
  s.iScore = '760'; s.income.manualMonths = months(20000);
  pfHf(s, 80000, 96, { propertyValue: 1000000, financing: 900000, tenureYears: 35 });
});

/* ---------------- PF + CC (10) ---------------- */
function pfCc(s, pfAmount, pfTenure, product, proposedLimit, useProposed) {
  pfProduct(s, pfAmount, pfTenure);
  ccProduct(s, product, proposedLimit, useProposed);
}

runCase('PF+CC', 'PFCC-01', 'PF 30,000 + Platinum', 'pf-cc', function (s) {
  s.iScore = '700'; s.income.manualMonths = months(7000); pfCc(s, 30000, 60, 'VISA_PLATINUM');
});
runCase('PF+CC', 'PFCC-02', 'PF 15,000 + Signature', 'pf-cc', function (s) {
  s.iScore = '680'; s.income.manualMonths = months(6500); pfCc(s, 15000, 48, 'VISA_SIGNATURE');
});
runCase('PF+CC', 'PFCC-03', 'PF 8,000 + Both cards', 'pf-cc', function (s) {
  s.iScore = '700'; s.income.manualMonths = months(5200); pfCc(s, 8000, 36, 'BOTH');
});
runCase('PF+CC', 'PFCC-04', 'Proposed limit 20,000', 'pf-cc', function (s) {
  s.iScore = '700'; s.income.manualMonths = months(6000); pfCc(s, 25000, 60, 'VISA_PLATINUM', 20000, true);
});
runCase('PF+CC', 'PFCC-05', 'BT-settled card + PF', 'pf-cc', function (s) {
  s.iScore = '700'; s.income.manualMonths = months(7000); pfCc(s, 30000, 60, 'VISA_PLATINUM');
  s.ccris = [row('CRDTCARD', 6000, { limit: 6000, override: '300' })];
  s.bt = [{ type: 'BT', outstanding: 6000, repayment: '', link: { i: 0, facility: 'CRDTCARD', date: '01/01/2025', prevOverride: '300', mirrored: '300' } }];
});
runCase('PF+CC', 'PFCC-06', 'Low income · PF 10,000 + Platinum', 'pf-cc', function (s) {
  s.iScore = '650'; s.income.manualMonths = months(3200); pfCc(s, 10000, 60, 'VISA_PLATINUM');
});
runCase('PF+CC', 'PFCC-07', 'High income · PF 100,000 + Signature', 'pf-cc', function (s) {
  s.iScore = '760'; s.income.manualMonths = months(15000); pfCc(s, 100000, 96, 'VISA_SIGNATURE');
});
runCase('PF+CC', 'PFCC-08', 'Sub-urban · household 4', 'pf-cc', function (s) {
  s.iScore = '700'; s.income.manualMonths = months(9000); pfCc(s, 40000, 84, 'VISA_PLATINUM');
  s.customer.workplaceLocation = 'OTHERS'; s.customer.householdSize = '4';
});
runCase('PF+CC', 'PFCC-09', 'BIZMAN · PF 20,000 + Platinum', 'pf-cc', function (s) {
  s.customer.type = 'BIZMAN'; s.iScore = '700';
  s.income.bizman = bizman(30000, 0, { avgITRAnnual: '100000' });
  pfCc(s, 20000, 60, 'VISA_PLATINUM');
});
runCase('PF+CC', 'PFCC-10', 'No commitments · PF 50,000 + Both', 'pf-cc', function (s) {
  s.iScore = '720'; s.income.manualMonths = months(12000); pfCc(s, 50000, 84, 'BOTH');
});

/* ---------------- HF + CC (10) ---------------- */
function hfCc(s, hfOpts, cards, joint) {
  s.hfJoint.A.enabled = false; s.hfJoint.B.enabled = false;
  hfProduct(s, hfOpts || {});
  if (joint === 'A' || joint === 'AB') s.hfJoint.A = jointApplicant('A', { basic: 4000 });
  if (joint === 'AB') s.hfJoint.B = jointApplicant('B', { basic: 3500 });
  s.cc.cards = cards;
}

runCase('HF+CC', 'HFCC-01', 'Single · HF 450,000 + Platinum', 'hf-cc', function (s) {
  s.iScore = '700'; s.income.manualMonths = months(7000);
  hfCc(s, {}, [{ applicant: 'MAIN', product: 'VISA_PLATINUM', proposedLimit: '', useProposed: false }]);
});
runCase('HF+CC', 'HFCC-02', 'Single · HF 300,000 + Signature', 'hf-cc', function (s) {
  s.iScore = '680'; s.income.manualMonths = months(6500);
  hfCc(s, { propertyValue: 350000, financing: 300000 }, [{ applicant: 'MAIN', product: 'VISA_SIGNATURE', proposedLimit: '', useProposed: false }]);
});
runCase('HF+CC', 'HFCC-03', 'Single · CTF 1,200 + Platinum', 'hf-cc', function (s) {
  s.iScore = '700'; s.income.manualMonths = months(8000);
  hfCc(s, { ctf: 1200 }, [{ applicant: 'MAIN', product: 'VISA_PLATINUM', proposedLimit: '', useProposed: false }]);
});
runCase('HF+CC', 'HFCC-04', 'Joint A · CC per applicant', 'hf-cc', function (s) {
  s.iScore = '700'; s.income.manualMonths = months(6000);
  hfCc(s, {}, [
    { applicant: 'MAIN', product: 'VISA_PLATINUM', proposedLimit: '', useProposed: false },
    { applicant: 'A', product: 'VISA_SIGNATURE', proposedLimit: '', useProposed: false }
  ], 'A');
});
runCase('HF+CC', 'HFCC-05', 'Joint A + B · three cards', 'hf-cc', function (s) {
  s.iScore = '700'; s.income.manualMonths = months(6000);
  hfCc(s, {}, [
    { applicant: 'MAIN', product: 'VISA_PLATINUM', proposedLimit: '', useProposed: false },
    { applicant: 'A', product: 'VISA_PLATINUM', proposedLimit: '', useProposed: false },
    { applicant: 'B', product: 'VISA_SIGNATURE', proposedLimit: '', useProposed: false }
  ], 'AB');
});
runCase('HF+CC', 'HFCC-06', 'Home One Account + Platinum', 'hf-cc', function (s) {
  s.iScore = '700'; s.income.manualMonths = months(7000);
  hfCc(s, { product: 'HOME ONE ACCOUNT', renovation1: 20000 }, [{ applicant: 'MAIN', product: 'VISA_PLATINUM', proposedLimit: '', useProposed: false }]);
});
runCase('HF+CC', 'HFCC-07', 'Floating commitments (stress uplift)', 'hf-cc', function (s) {
  s.iScore = '700'; s.income.manualMonths = months(9000);
  hfCc(s, {}, [{ applicant: 'MAIN', product: 'VISA_PLATINUM', proposedLimit: '', useProposed: false }]);
  s.ccris = [row('HLFNNNPS', 250000, { collateral: 'PROPERTIES', commitmentPerCCRIS: 1200, floating: 'YES' })];
});
runCase('HF+CC', 'HFCC-08', 'Low income · HF 220,000 + Platinum', 'hf-cc', function (s) {
  s.iScore = '650'; s.income.manualMonths = months(3200);
  hfCc(s, { propertyValue: 250000, financing: 220000 }, [{ applicant: 'MAIN', product: 'VISA_PLATINUM', proposedLimit: '', useProposed: false }]);
});
runCase('HF+CC', 'HFCC-09', 'High income · HF 900,000 + Signature', 'hf-cc', function (s) {
  s.iScore = '760'; s.income.manualMonths = months(20000);
  hfCc(s, { propertyValue: 1000000, financing: 900000, tenureYears: 35 }, [{ applicant: 'MAIN', product: 'VISA_SIGNATURE', proposedLimit: '', useProposed: false }]);
});
runCase('HF+CC', 'HFCC-10', 'No commitments · HF 250,000 + Both', 'hf-cc', function (s) {
  s.iScore = '720'; s.income.manualMonths = months(6500);
  hfCc(s, { propertyValue: 280000, financing: 250000 }, [{ applicant: 'MAIN', product: 'BOTH', proposedLimit: '', useProposed: false }]);
});

/* ---------------- index ---------------- */
fs.mkdirSync(OUT_ROOT, { recursive: true });
fs.writeFileSync(path.join(OUT_ROOT, 'index.json'), JSON.stringify({
  generatedAt: new Date().toISOString(),
  total: index.length,
  cases: index
}, null, 2), 'utf8');

console.log('Generated ' + index.length + ' cases into ' + OUT_ROOT);
index.forEach(function (c) { console.log('  ' + c.caseId + '  ' + c.verdict + '  ' + c.description); });
