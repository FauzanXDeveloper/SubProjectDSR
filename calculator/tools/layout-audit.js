/*
  Tablet/layout audit harness (dev only).

  Loads the calculator in an iframe of an exact pixel width, so media queries
  respond to that width without needing a browser resize tool. Reports:
    - page-level horizontal overflow
    - elements crossing the viewport edge, split into "visible" vs "clipped by
      a scrolling ancestor"
    - every element that scrolls horizontally (inner scroll = also bad)
    - clipped text, tiny text, and squeezed cards
*/
(function () {
  'use strict';

  var CUR = null;

  function months(basic) {
    var out = [];
    for (var i = 0; i < 6; i++) {
      out.push({
        monthLabel: '', basic: String(basic),
        fixedAllowance: String(Math.round(basic * 0.03)),
        fixedAllowanceDesc: '', other: '', commission: '', ot: '',
        epf: String(Math.round(basic * 0.11 * 100) / 100),
        pcb: String(Math.round(basic * 0.05 * 100) / 100),
        socso: String(Math.round(basic * 0.005 * 100) / 100),
        otherDeduction: '', edited: false
      });
    }
    return out;
  }

  function ccrisRow(no, facility, outstanding, opts) {
    return Object.assign({
      no: no, date: '01/01/2025', capacity: 'OWN', collateral: 'CLEAN',
      facility: facility, outstanding: String(outstanding), limit: '',
      legalStatus: '', commitmentPerCCRIS: '', override: '', floating: 'NO',
      sourceSection: 'CCRIS', confirmed: true
    }, opts || {});
  }

  function setupState(App, opt) {
    var s = App.defaultState();
    s.customer.name = 'AIDIRUL SHAFIQ BIN AHMAD';
    s.customer.ic = '980901016795';
    s.customer.type = 'NORMAL';
    s.customer.householdSize = '2';
    s.customer.workplaceLocation = 'PETALING_JAYA';
    s.iScore = opt.lowScore ? '590' : '586';
    s.income.manualMonths = months(opt.basic || 5400);

    s.ccris = [
      ccrisRow(1, 'HLFNNNPS', 300000, { collateral: 'PROPERTIES', limit: '320000', commitmentPerCCRIS: '1500', floating: 'YES' }),
      ccrisRow(2, 'PELNFNCE', 10000, { limit: '12000', commitmentPerCCRIS: '400' })
    ].concat(opt.manyRows ? [
      ccrisRow(3, 'CRDTCARD', 6000, { limit: '6000', override: '300' }),
      ccrisRow(4, 'ASBLOAN', 25000, { limit: '30000', commitmentPerCCRIS: '520' }),
      ccrisRow(5, 'HOUSELOAN', 180000, { collateral: 'PROPERTIES', limit: '200000', commitmentPerCCRIS: '900' }),
      ccrisRow(6, 'VEHICLELOAN', 45000, { limit: '50000', commitmentPerCCRIS: '700' })
    ] : []);
    s.bt = [];

    s.pf.apps = [{ applicant: 'MAIN', amount: '41000', tenureMonths: '96', deviationPct: '' }];
    s.cc.cards = [{ applicant: 'MAIN', product: 'VISA_PLATINUM', proposedLimit: '', useProposed: false }];
    s.cc.product = 'VISA_PLATINUM';
    s.cc.proposedLimit = '';

    s.hf.product = 'HOME FINANCING';
    s.hf.propertyValue = '500000';
    s.hf.financing = '450000';
    s.hf.mrtt = '5000';
    s.hf.valuation = '2000';
    s.hf.legal = '3000';
    s.hf.tenureYears = '30';
    s.hf.sbrPct = '2.75';
    s.hf.spreadPct = '1.5';
    s.hf.ctf = '';

    s.hfJoint.A.enabled = false;
    s.hfJoint.B.enabled = false;

    if (opt.joint) {
      var a = App.defaultState().hfJoint.A;
      a.enabled = true;
      a.name = 'NUR AIN BINTI HASSAN';
      a.ic = '910202025555';
      a.iScore = '700';
      a.type = 'NORMAL';
      a.incomeMode = 'MANUAL';
      a.months = months(4200);
      a.ccris = [ccrisRow(1, 'CRDTCARD', 4000, { limit: '4000', override: '200' })];
      a.bt = [];
      s.hfJoint.A = a;
      s.pf.apps.push({ applicant: 'A', amount: '15000', tenureMonths: '60', deviationPct: '' });
      s.cc.cards.push({ applicant: 'A', product: 'VISA_SIGNATURE', proposedLimit: '', useProposed: false });
    }
    if (opt.jointB) {
      var b = App.defaultState().hfJoint.B;
      b.enabled = true;
      b.name = 'MUHAMMAD HAKIM BIN YUSOF';
      b.ic = '930405065555';
      b.iScore = '700';
      b.type = 'NORMAL';
      b.incomeMode = 'MANUAL';
      b.months = months(3500);
      b.ccris = [];
      b.bt = [];
      s.hfJoint.B = b;
      s.pf.apps.push({ applicant: 'B', amount: '10000', tenureMonths: '60', deviationPct: '' });
      s.cc.cards.push({ applicant: 'B', product: 'VISA_PLATINUM', proposedLimit: '', useProposed: false });
    }
    return s;
  }

  /* Walks ancestors looking for one that clips the element. */
  function clippedBy(w, el, vw) {
    var node = el.parentElement;
    while (node && node !== w.document.body) {
      var cs = w.getComputedStyle(node);
      if (cs.overflowX === 'auto' || cs.overflowX === 'scroll' || cs.overflowX === 'hidden' || cs.overflowX === 'clip') {
        var r = node.getBoundingClientRect();
        if (r.right <= vw + 1.5) return node;
      }
      node = node.parentElement;
    }
    return null;
  }

  function label(el) {
    var cls = el.className && el.className.baseVal === undefined ? String(el.className) : '';
    var clsTrim = cls.trim().split(/\s+/).slice(0, 2).join('.');
    return el.tagName.toLowerCase() + (clsTrim ? '.' + clsTrim : '') + (el.id ? '#' + el.id : '');
  }

  function sectionOf(el) {
    var card = el.closest ? el.closest('.card') : null;
    if (card) {
      var head = card.querySelector(':scope > .card-head');
      if (head) return (head.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 34);
    }
    var panel = el.closest ? el.closest('.panel, .pf-panel, .cc-app, .pf-app') : null;
    if (panel) {
      var h = panel.querySelector('h3, h4');
      if (h) return (h.textContent || '').trim().slice(0, 34);
    }
    return '';
  }

  function measure(w, d, opt) {
    var vw = d.documentElement.clientWidth;
    var visible = [], scrollers = [], clippedText = [], tiny = [];
    var all = d.querySelectorAll('body *');

    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      var tag = el.tagName.toLowerCase();
      if (tag === 'script' || tag === 'style' || tag === 'link' || tag === 'svg' || tag === 'path') continue;
      var cs = w.getComputedStyle(el);

      /* horizontally scrolling containers */
      if ((cs.overflowX === 'auto' || cs.overflowX === 'scroll') && el.scrollWidth - el.clientWidth > 1) {
        scrollers.push({
          el: label(el), need: el.scrollWidth - el.clientWidth,
          have: el.clientWidth, content: el.scrollWidth,
          section: sectionOf(el),
          firstChild: el.firstElementChild ? label(el.firstElementChild) : ''
        });
      }

      var r = el.getBoundingClientRect();
      if (r.width < 1 && r.height < 1) continue;

      /* crossing the viewport edge */
      if (r.right > vw + 1.5 && !clippedBy(w, el, vw)) {
        visible.push({
          el: label(el), right: Math.round(r.right), over: Math.round(r.right - vw),
          w: Math.round(r.width), section: sectionOf(el),
          txt: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 28)
        });
      }

      if ((cs.overflowX === 'hidden' || cs.overflowX === 'clip') && el.children.length === 0 &&
          el.scrollWidth > el.clientWidth + 2 && (el.textContent || '').trim()) {
        clippedText.push({ el: label(el), need: el.scrollWidth, have: el.clientWidth,
          section: sectionOf(el), txt: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 30) });
      }

      var fs = parseFloat(cs.fontSize);
      if (fs && fs < 10.5 && (el.textContent || '').trim() && el.children.length === 0) {
        tiny.push({ fs: fs, el: label(el), txt: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 26) });
      }
    }

    var cards = [];
    d.querySelectorAll('.pf-card, .inc-card, .rc-card, .cb-stat').forEach(function (c) {
      cards.push(Math.round(c.getBoundingClientRect().width));
    });

    /* money values that no longer fit inside their input box */
    var inputClip = [];
    d.querySelectorAll('table.tbl input').forEach(function (inp) {
      if (inp.value && inp.scrollWidth > inp.clientWidth + 1) {
        inputClip.push({ v: inp.value, have: inp.clientWidth, need: inp.scrollWidth,
          f: inp.getAttribute('data-f') || inp.getAttribute('data-mf') ||
             inp.getAttribute('data-hfjf') || inp.getAttribute('data-pf') || '' });
      }
    });

    var tbl = d.querySelector('.tbl-wrap');
    var sidebar = d.querySelector('.sidebar');
    var sbW = sidebar ? Math.round(sidebar.getBoundingClientRect().width) : 0;

    return {
      vw: vw,
      pageOverflow: d.documentElement.scrollWidth - vw,
      bodyOverflow: d.body.scrollWidth - vw,
      sidebarW: sbW,
      mainW: d.querySelector('.main') ? Math.round(d.querySelector('.main').getBoundingClientRect().width) : 0,
      contentW: d.querySelector('.main .card') ? Math.round(d.querySelector('.main .card').getBoundingClientRect().width) : 0,
      tblScroll: tbl ? tbl.scrollWidth - tbl.clientWidth : 0,
      cardMin: cards.length ? Math.min.apply(null, cards) : 0,
      cardMed: cards.length ? cards.sort(function (x, y) { return x - y; })[Math.floor(cards.length / 2)] : 0,
      visible: visible.slice(0, 8), visibleCount: visible.length,
      scrollers: scrollers.slice(0, 8), scrollerCount: scrollers.length,
      clippedText: clippedText.slice(0, 6), clipCount: clippedText.length,
      inputClip: inputClip.slice(0, 5), inputClipCount: inputClip.length,
      tiny: tiny.slice(0, 5), tinyCount: tiny.length
    };
  }

  async function withFrame(opt, fn) {
    var f = document.createElement('iframe');
    f.style.cssText = 'position:absolute;top:0;left:-30000px;width:' + opt.width +
      'px;height:1800px;border:0;';
    f.src = 'index.html';
    document.body.appendChild(f);
    await new Promise(function (r) { f.onload = r; setTimeout(r, 8000); });
    var w = f.contentWindow, d = f.contentDocument;

    var st = d.createElement('style');
    st.textContent = 'body.auth-locked .layout{display:flex !important} #login-gate{display:none !important}';
    d.head.appendChild(st);

    var App = w.App;
    var s = setupState(App, opt);
    App.state = s;
    w.App.state = s;
    w.location.hash = opt.hash;
    await new Promise(function (r) { setTimeout(r, 260); });
    App.renderAll();
    await new Promise(function (r) { setTimeout(r, 220); });

    if (opt.expand) {
      var lay = d.querySelector('.layout');
      if (lay) lay.classList.remove('sidebar-collapsed');
      await new Promise(function (r) { setTimeout(r, 220); });
    }

    var out = null;
    try { out = fn(w, d, opt); } finally { f.remove(); }
    return out;
  }

  window.__audit = function (opt) {
    return withFrame(opt, function (w, d, o) {
      var m = measure(w, d, o);
      m.width = o.width;
      m.mode = o.hash;
      m.expand = !!o.expand;
      m.joint = !!o.joint;
      return m;
    });
  };

  /* List the widest elements in a section, to find what forces a table wide. */
  window.__probe = function (opt) {
    return withFrame(opt, function (w, d, o) {
      var host = d.querySelector(o.selector || '.tbl-wrap');
      if (!host) return { missing: true };
      var vw = d.documentElement.clientWidth;
      var rows = [];
      host.querySelectorAll('*').forEach(function (el) {
        var r = el.getBoundingClientRect();
        if (r.width > 0) {
          rows.push({ el: label(el), w: Math.round(r.width),
            txt: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 24) });
        }
      });
      rows.sort(function (a, b) { return b.w - a.w; });
      return {
        selector: o.selector, vw: vw,
        hostW: Math.round(host.getBoundingClientRect().width),
        hostScrollW: host.scrollWidth,
        needs: host.scrollWidth - host.clientWidth,
        widest: rows.slice(0, 12)
      };
    });
  };
})();
