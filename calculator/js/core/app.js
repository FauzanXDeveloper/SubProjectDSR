/* ---------------- app shell ---------------- */

(function () {
  'use strict';

  var CalculatorApp = window.App = window.App || {};

  var CASE_FILE_FORMAT = 'dsr-calculator-case';
  var CASE_FILE_VERSION = 1;

  var COMBO_ICON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">' +
    '<circle cx="8" cy="8" r="3.5"/><rect x="12" y="12" width="10" height="8" rx="1.5"/>' +
    '<path d="M12 15.5h10"/><path d="M2 20c0-3 2.6-5 6-5"/></svg>';

  CalculatorApp.modes = [];
  CalculatorApp.mode = '';

  CalculatorApp.modeHas = function (mode, productId) {
    var modeText = String(mode || '');
    if (modeText === productId) return true;
    var modeParts = modeText.split('-');
    return modeParts.indexOf(productId) !== -1;
  };

  function findMode(modeKey) {
    for (var index = 0; index < CalculatorApp.modes.length; index++) {
      if (CalculatorApp.modes[index].key === modeKey) {
        return CalculatorApp.modes[index];
      }
    }
    return null;
  }

  CalculatorApp.modeLabel = function (modeKey) {
    var mode = findMode(modeKey);
    return mode ? mode.label : modeKey;
  };

  CalculatorApp.reportLabel = function (modeKey) {
    var mode = findMode(modeKey);
    return mode ? mode.report : modeKey;
  };

  function buildModes() {
    var modeList = [];

    CalculatorApp.products.forEach(function (product) {
      modeList.push({
        key: product.id,
        label: product.label,
        report: product.report || product.label,
        nav: product.nav || product.label,
        icon: product.icon,
        combo: false,
        group: product.group || 'Standalone'
      });
    });

    var comboProducts = CalculatorApp.products.filter(function (product) {
      return !product.noCombo;
    });

    comboProducts.forEach(function (firstProduct, firstIndex) {
      comboProducts.slice(firstIndex + 1).forEach(function (secondProduct) {
        modeList.push({
          key: firstProduct.id + '-' + secondProduct.id,
          label: 'Combo: ' + firstProduct.name + ' + ' + secondProduct.name,
          report: firstProduct.name + ' + ' + secondProduct.name,
          nav: firstProduct.short + ' + ' + secondProduct.short,
          icon: COMBO_ICON,
          combo: true
        });
      });
    });

    return modeList;
  }

  function getModeFromHash() {
    var hashMode = (location.hash || '').replace(/^#\/?/, '');

    for (var index = 0; index < CalculatorApp.modes.length; index++) {
      if (CalculatorApp.modes[index].key === hashMode) {
        return hashMode;
      }
    }

    return CalculatorApp.products.length ? CalculatorApp.products[0].id : '';
  }

  function hasEnteredCaseData() {
    var calculatorState = CalculatorApp.state;

    return !!(
      calculatorState.customer.name ||
      calculatorState.customer.ic ||
      calculatorState.iScore ||
      (calculatorState.ccris && calculatorState.ccris.length) ||
      (calculatorState.bt && calculatorState.bt.length)
    );
  }

  CalculatorApp.applyMode = function () {
    CalculatorApp.mode = getModeFromHash();

    document.getElementById('page-title').textContent = CalculatorApp.modeLabel(CalculatorApp.mode);

    document.querySelectorAll('.nav-item[data-mode]').forEach(function (navButton) {
      var isCurrentMode = navButton.dataset.mode === CalculatorApp.mode;
      navButton.classList.toggle('active', isCurrentMode);
    });

    var intakeIsReady = CalculatorApp.computed.intakeReady;

    CalculatorApp.products.forEach(function (product) {
      var needsIntake = product.group !== 'BBA';
      var shouldShow = (intakeIsReady || !needsIntake) &&
        CalculatorApp.modeHas(CalculatorApp.mode, product.id);
      document.getElementById(product.panel).style.display = shouldShow ? '' : 'none';
    });

    /* BBA quotations price the facility only - CCRIS and income do not apply. */
    var onBbaPage = String(CalculatorApp.mode || '').indexOf('bba-') === 0;
    ['intake-ccris', 'intake-income'].forEach(function (hostId) {
      var host = document.getElementById(hostId);
      if (host) host.style.display = onBbaPage ? 'none' : '';
    });

    document.getElementById('combined-panel').style.display = intakeIsReady ? '' : 'none';
  };

  /* Add the RM prefix to money inputs built outside the shared field helper. */
  CalculatorApp.decorateMoneyFields = function (root) {
    var scope = root || document;
    var inputs = scope.querySelectorAll('.field > input[data-fmt="money"]');
    Array.prototype.forEach.call(inputs, function (input) {
      var wrap = document.createElement('div');
      wrap.className = 'money-input';
      var cur = document.createElement('span');
      cur.className = 'cur';
      cur.textContent = 'RM';
      if (!input.placeholder) input.placeholder = '0.00';
      input.parentNode.insertBefore(wrap, input);
      wrap.appendChild(cur);
      wrap.appendChild(input);
    });
  };

  CalculatorApp.refreshOutputs = function () {

    if (CalculatorApp.syncBtLinks) {
      CalculatorApp.syncBtLinks();
    }

    CalculatorApp.computeShared();
    CalculatorApp.refreshIntakeOutputs();
    CalculatorApp.applyMode();

    CalculatorApp.products.forEach(function (product) {
      var hookName = product.preRefresh;
      if (hookName && CalculatorApp.modeHas(CalculatorApp.mode, product.id) && CalculatorApp[hookName]) {
        CalculatorApp[hookName]();
      }
    });

    CalculatorApp.products.forEach(function (product) {
      if (!CalculatorApp.modeHas(CalculatorApp.mode, product.id)) return;
      if (CalculatorApp.computed.intakeReady || product.group === 'BBA') {
        CalculatorApp[product.refresh]();
      }
    });

    if (CalculatorApp.computed.intakeReady) {
      CalculatorApp.refreshCombined(CalculatorApp.mode);
    } else {
      document.getElementById('combined-panel').innerHTML = '';
    }

    CalculatorApp.decorateMoneyFields();
  };

  CalculatorApp.renderAll = function () {
    CalculatorApp.renderCustomer();
    CalculatorApp.renderCCRIS();
    CalculatorApp.renderIncome();

    CalculatorApp.products.forEach(function (product) {
      CalculatorApp[product.render]();
    });

    CalculatorApp.refreshOutputs();
  };

  function mountProductPanels() {
    var panelHost = document.getElementById('product-panels');

    CalculatorApp.products.forEach(function (product) {
      var panel = document.createElement('div');
      panel.id = product.panel;
      panelHost.appendChild(panel);
    });
  }

  /* ---------------- navigation ---------------- */
function buildNavigation() {
    function makeButton(mode, buttonText) {
      return '<button class="nav-item" data-mode="' + mode.key + '" title="' + mode.label + '">' +
        mode.icon + '<span class="nav-txt">' + buttonText + '</span></button>';
    }

    var standaloneModes = CalculatorApp.modes.filter(function (mode) { return !mode.combo; });
    var combos = CalculatorApp.modes.filter(function (mode) { return mode.combo; });

    var groupOrder = [];
    standaloneModes.forEach(function (mode) {
      var g = mode.group || 'Standalone';
      if (groupOrder.indexOf(g) === -1) groupOrder.push(g);
    });

    var navHtml = groupOrder.map(function (g) {
      return '<div class="group-label">' + g + '</div>' +
        standaloneModes.filter(function (mode) { return (mode.group || 'Standalone') === g; })
          .map(function (mode) { return makeButton(mode, mode.nav || mode.label); }).join('');
    }).join('');

    if (combos.length) {
      navHtml += '<div class="group-label">Combo</div>' +
        combos.map(function (mode) {
          return makeButton(mode, mode.nav);
        }).join('');
    }

    document.getElementById('sidebar-nav-section').innerHTML = navHtml;
  }

  /* ---------------- case files ---------------- */
function getModeFileSuffix(mode) {
    var modeText = String(mode || '');
    if (!modeText) {
      return 'Case';
    }

    var modeParts = modeText.split('-').map(function (part) {
      return part.toUpperCase();
    });

    var prefix = modeParts.length > 1 ? 'Combo_' : '';
    return prefix + modeParts.join('+');
  }

  function isEmbeddedFrame() {
    try { return window.self !== window.top; } catch (error) { return true; }
  }

  /* Export dialog used when the page runs inside an iframe (SharePoint web
     part): the browser blocks file downloads from a sandboxed frame, so the
     JSON can be copied instead. */
  function showExportDialog(jsonText, fileName, tryDownload) {
    var previous = document.getElementById('export-dialog');
    if (previous) previous.remove();

    var wrap = document.createElement('div');
    wrap.id = 'export-dialog';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.style.cssText = 'position:fixed;inset:0;z-index:2147483000;display:flex;' +
      'align-items:center;justify-content:center;padding:16px;background:rgba(10,18,30,.55);' +
      'font-family:inherit;';
    wrap.innerHTML =
      '<div style="background:var(--panel,#fff);color:var(--text,#111);width:min(760px,100%);' +
        'max-height:88vh;display:flex;flex-direction:column;border-radius:12px;padding:16px;' +
        'box-shadow:0 24px 60px rgba(0,0,0,.35);border:1px solid var(--border,#ddd);">' +
        '<div style="font-weight:700;font-size:15px;margin-bottom:4px">Export case (JSON)</div>' +
        '<div style="font-size:12px;color:var(--muted,#555);margin-bottom:10px">' +
          'This page is inside a SharePoint frame, which blocks file downloads. ' +
          'Click <b>Copy JSON</b> (or press Ctrl + C) and paste it into a text file named <b>' +
          fileName.replace(/[<>&]/g, '') + '</b>, or open the calculator file directly in its own tab to download.</div>' +
        '<textarea id="export-dialog-text" readonly spellcheck="false" style="width:100%;flex:1;' +
          'min-height:240px;font-family:ui-monospace,Consolas,monospace;font-size:11px;line-height:1.4;' +
          'padding:8px;border:1px solid var(--border,#ccc);border-radius:8px;' +
          'background:var(--editable,#fff);color:inherit;resize:vertical;"></textarea>' +
        '<div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:10px;">' +
          '<button id="export-dialog-copy" class="btn small" type="button">Copy JSON</button>' +
          '<button id="export-dialog-close" class="btn small secondary" type="button">Close</button>' +
        '</div>' +
      '</div>';

    document.body.appendChild(wrap);
    var textArea = document.getElementById('export-dialog-text');
    textArea.value = jsonText;
    setTimeout(function () { try { textArea.focus(); textArea.select(); } catch (error) {  } }, 60);

    function copyText() {
      textArea.focus();
      textArea.select();
      var copied = false;
      try { copied = document.execCommand('copy'); } catch (error) { copied = false; }
      if (!copied && navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(jsonText).then(function () {
          document.getElementById('export-dialog-copy').textContent = 'Copied';
        }, function () {
          document.getElementById('export-dialog-copy').textContent = 'Select the text and press Ctrl+C';
        });
        return;
      }
      document.getElementById('export-dialog-copy').textContent = copied ? 'Copied' : 'Select the text and press Ctrl+C';
    }

    document.getElementById('export-dialog-copy').onclick = copyText;
    document.getElementById('export-dialog-close').onclick = function () { wrap.remove(); };
  }

  CalculatorApp.exportCase = function () {
    var caseFile = {
      format: CASE_FILE_FORMAT,
      version: CASE_FILE_VERSION,
      exportedAt: new Date().toISOString(),
      exportedBy: '',
      mode: CalculatorApp.mode,
      state: CalculatorApp.state
    };

    var customerName = String(CalculatorApp.state.customer.name || '').trim()
      .replace(/[^A-Za-z0-9 _-]+/g, '')
      .replace(/\s+/g, '_')
      .replace(/^_+|_+$/g, '');

    var fileName = 'DSR_' + (customerName || 'case') + '_' +
      getModeFileSuffix(CalculatorApp.mode) + '.json';
    var jsonText = JSON.stringify(caseFile, null, 2);

    function download() {
      var fileBlob = new Blob([jsonText], { type: 'application/json' });
      var fileUrl = URL.createObjectURL(fileBlob);
      var downloadLink = document.createElement('a');
      downloadLink.href = fileUrl;
      downloadLink.download = fileName;
      document.body.appendChild(downloadLink);
      downloadLink.click();
      setTimeout(function () {
        URL.revokeObjectURL(fileUrl);
        downloadLink.remove();
      }, 1000);
    }

    /* Embedded in a SharePoint page: downloads are blocked by the frame. */
    if (isEmbeddedFrame()) {
      showExportDialog(jsonText, fileName, download);
      return;
    }

    download();
  };

  function caseNum(v) {
    var n = parseFloat(String(v == null ? '' : v).replace(/[,\s%]/g, ''));
    return isFinite(n) ? n : 0;
  }

  function normName(v) {
    return String(v == null ? '' : v).toUpperCase().replace(/[^A-Z0-9]/g, '');
  }

  /* "Fauzan" matches "Ahmad Fauzan bin Abu Aini"; punctuation and titles
     are ignored, and a shared word of 4+ letters is enough. */
  function caseNameSimilar(a, b) {
    var x = normName(a), y = normName(b);
    if (!x || !y) return true;
    if (x === y) return true;
    if (x.length >= 4 && y.length >= 4 &&
        (x.indexOf(y) !== -1 || y.indexOf(x) !== -1)) return true;

    var ta = String(a).toUpperCase().split(/[^A-Z]+/).filter(Boolean);
    var tb = String(b).toUpperCase().split(/[^A-Z]+/).filter(Boolean);
    var i;
    for (i = 0; i < ta.length; i++) {
      if (ta[i].length >= 4 && y.indexOf(ta[i]) !== -1) return true;
    }
    for (i = 0; i < tb.length; i++) {
      if (tb[i].length >= 4 && x.indexOf(tb[i]) !== -1) return true;
    }
    return false;
  }

  /*
    Drop an exported BBA quotation on the HF page: take only the quotation
    (never the CCRIS / income of the other case) and prefill the HF product.
  */
  function applyBbaQuote(fileText) {
    var parsed = null;
    try { parsed = JSON.parse(fileText); } catch (error) { parsed = null; }

    if (!parsed || parsed.format !== CASE_FILE_FORMAT || !parsed.state ||
        typeof parsed.state !== 'object') {
      return { ok: false, message: 'This file is not a DSR calculator case file.' };
    }

    var mode = String(parsed.mode || '');
    if (mode.indexOf('bba-') !== 0) {
      return { ok: false, message: 'This is not a BBA quotation file - use Import case for other files.' };
    }

    var current = CalculatorApp.state;
    var quoteName = parsed.state.customer && parsed.state.customer.name;
    var currentName = current.customer && current.customer.name;

    if (quoteName && currentName && !caseNameSimilar(quoteName, currentName)) {
      return { ok: false, message: 'This quotation belongs to ' + quoteName +
        ' - the current case is ' + currentName + '.' };
    }

    current.hfPricing = parsed.state.hfPricing;
    if (!currentName && quoteName) current.customer.name = quoteName;
    prefillHfFromBba(mode, true);

    var label = mode === 'bba-homeone' ? 'Home One Account'
      : (mode === 'bba-puc' ? 'Property Financing (PUC)' : 'Property Financing (Structured)');
    return { ok: true, message: 'Loaded the ' + label + ' quotation' +
      (quoteName ? ' for ' + quoteName : '') + '.' };
  }

  CalculatorApp.applyBbaQuote = applyBbaQuote;

  /*
    A BBA quotation is saved on its own (no CCRIS / income yet). When it is
    imported, copy the quoted financing into the Home Financing product so
    that once the intake is completed the HF/DSR page is already filled in.
  */
  function prefillHfFromBba(mode, force) {
    var m = String(mode || '');
    if (m.indexOf('bba-') !== 0) return;

    var s = CalculatorApp.state;
    var hp = s.hfPricing, h = s.hf;
    if (!hp || !h) return;

    if (m === 'bba-homeone') {
      var src = hp.homeOne || {};
      var t1src = src.t1 || {}, t2src = src.t2 || {};
      if (!force && (caseNum(h.hoa.propertyValue) || caseNum(h.hoa.t1.financing) ||
          caseNum(h.hoa.t2.financing))) return;

      h.product = 'HOME ONE ACCOUNT';
      h.hoa.propertyValue = src.propertyValue || '';
      if (caseNum(src.ceilingPct)) h.hoa.ceilingPct = src.ceilingPct;
      h.hoa.t1.financing = t1src.financing || '';
      h.hoa.t1.renovation = t1src.renovation || '';
      h.hoa.t1.mrtt = t1src.mrtt || '';
      h.hoa.t1.valuation = t1src.valuation || '';
      h.hoa.t1.legal = t1src.legal || '';
      h.hoa.t1.tenureYears = t1src.tenureYears || '';
      h.hoa.t1.spreadPct = t1src.spreadPct || '';
      h.hoa.t1.sbrPct = src.sbrPct || h.hoa.t1.sbrPct;
      h.hoa.t2.financing = t2src.financing || '';
      /* Keep Term 2 on the BT auto so the actual settlement drives it. */
      h.hoa.t2.financingAuto = true;
      h.hoa.t2.tenureYears = t2src.tenureYears || '';
      h.hoa.t2.spreadPct = t2src.spreadPct || '';
      h.hoa.t2.sbrPct = src.sbrPct || h.hoa.t2.sbrPct;
      return;
    }

    var src2 = m === 'bba-puc' ? hp.puc : hp.structured;
    if (!src2) return;
    if (!force && (caseNum(h.propertyValue) || caseNum(h.financing))) return;

    h.product = 'HOME FINANCING';
    h.propertyValue = src2.propertyValue || '';
    h.financing = src2.financing || '';
    h.mrtt = src2.mrtt || '';
    h.valuation = src2.valuation || '';
    h.legal = src2.legal || '';
    h.tenureYears = src2.tenureYears || '';
    h.sbrPct = src2.basePct || h.sbrPct;
    h.spreadPct = src2.spreadPct || '';
  }

  function resetEditModes() {
    CalculatorApp.incomeEditMode = false;
    CalculatorApp.ccrisEditIdx = null;
    CalculatorApp.ccrisEditSnapshot = null;
    CalculatorApp.stepAEditMode = false;

    if (CalculatorApp.hfJointEditIdx) {
      CalculatorApp.hfJointEditIdx.A = null;
      CalculatorApp.hfJointEditIdx.B = null;
    }

    if (CalculatorApp.hfJointEditSnapshot) {
      CalculatorApp.hfJointEditSnapshot.A = null;
      CalculatorApp.hfJointEditSnapshot.B = null;
    }

    if (CalculatorApp.hfJointIncomeEdit) {
      CalculatorApp.hfJointIncomeEdit.A = false;
      CalculatorApp.hfJointIncomeEdit.B = false;
    }
  }

  CalculatorApp.loadCase = function (fileText) {
    var parsedCaseFile = null;

    try {
      parsedCaseFile = JSON.parse(fileText);
    } catch (error) {
      parsedCaseFile = null;
    }

    var isOurFile = parsedCaseFile &&
      parsedCaseFile.format === CASE_FILE_FORMAT &&
      parsedCaseFile.state &&
      typeof parsedCaseFile.state === 'object';

    if (!isOurFile) {
      CalculatorApp.modal.alert('This file is not a DSR calculator case file.', { type: 'error' });
      return;
    }

    function applyCaseFile() {
      resetEditModes();
      CalculatorApp.importJSON(parsedCaseFile.state);
      prefillHfFromBba(parsedCaseFile.mode);

      var modeExists = CalculatorApp.modes.some(function (mode) {
        return mode.key === parsedCaseFile.mode;
      });

      if (modeExists) {
        var currentHashMode = (location.hash || '').replace(/^#\/?/, '');
        if (currentHashMode !== parsedCaseFile.mode) {
          location.hash = '#/' + parsedCaseFile.mode;
        }
      }

      CalculatorApp.renderAll();
    }

    if (hasEnteredCaseData()) {
      CalculatorApp.modal.confirm(
        'Replace the current case with the one in this file?',
        { title: 'Load case?', okLabel: 'Load case', danger: true }
      ).then(function (confirmed) {
        if (confirmed) {
          applyCaseFile();
        }
      });
    } else {
      applyCaseFile();
    }
  };

  function init() {
    CalculatorApp.modes = buildModes();
    CalculatorApp.mode = getModeFromHash();

    var todayText = new Date(CalculatorApp.today() + 'T00:00:00Z').toLocaleDateString('en-MY', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC'
    });
    document.getElementById('today-date').innerHTML =
      '<svg class="date-ico" width="13" height="13" viewBox="0 0 24 24" fill="none" ' +
      'stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="5" ' +
      'width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18"/></svg>' +
      '<span class="d-label">Date</span>' +
      '<span class="d-value">' + todayText + '</span>';

    mountProductPanels();
    buildNavigation();

    function goToMode(modeKey) {
      location.hash = '#/' + modeKey;
      document.getElementById('sidebar').classList.remove('open');
    }

    document.querySelectorAll('.nav-item[data-mode]').forEach(function (navButton) {
      navButton.addEventListener('click', function () {
        var targetMode = navButton.dataset.mode;

        if (targetMode === CalculatorApp.mode) {
          document.getElementById('sidebar').classList.remove('open');
          return;
        }

        if (hasEnteredCaseData()) {
          CalculatorApp.modal.confirm(
            'You have applicant data entered. It stays in this session - ' +
            'switching only changes which calculator is shown.\n\nSwitch to "' +
            CalculatorApp.modeLabel(targetMode) + '"?',
            { title: 'Change tab?', okLabel: 'Switch tab', cancelLabel: 'Stay here' }
          ).then(function (confirmed) {
            if (confirmed) {
              goToMode(targetMode);
            }
          });
        } else {
          goToMode(targetMode);
        }
      });
    });

    window.addEventListener('hashchange', function () {
      CalculatorApp.applyMode();
      CalculatorApp.renderCustomer();
      CalculatorApp.renderCCRIS();
      CalculatorApp.renderIncome();

      CalculatorApp.products.forEach(function (product) {
        CalculatorApp[product.render]();
      });

      CalculatorApp.refreshOutputs();
    });

    document.getElementById('btn-menu').addEventListener('click', function () {
      document.getElementById('sidebar').classList.toggle('open');
    });

    var layoutElement = document.querySelector('.layout');

    /* Sidebar starts collapsed (icon rail) on desktop. */
    if (window.innerWidth > 900) {
      layoutElement.classList.add('sidebar-collapsed');
      document.getElementById('btn-collapse').title = 'Expand sidebar';
    }

    document.getElementById('btn-collapse').addEventListener('click', function () {
      var isCollapsed = layoutElement.classList.toggle('sidebar-collapsed');
      document.getElementById('btn-collapse').title = isCollapsed ? 'Expand sidebar' : 'Collapse sidebar';
    });

    document.querySelector('.main').addEventListener('click', function (event) {
      if (event.target.closest && event.target.closest('#btn-menu')) {
        return;
      }
      document.getElementById('sidebar').classList.remove('open');
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') {
        document.getElementById('sidebar').classList.remove('open');
      }
    });

    window.addEventListener('resize', function () {
      if (window.innerWidth <= 900) {
        layoutElement.classList.remove('sidebar-collapsed');
      }
    });

    if (window.innerWidth <= 900) {
      layoutElement.classList.remove('sidebar-collapsed');
    }

    document.getElementById('btn-print').addEventListener('click', function () {
      CalculatorApp.printReport();
    });

    document.getElementById('btn-export').addEventListener('click', function () {
      CalculatorApp.exportCase();
    });

    document.getElementById('btn-import').addEventListener('click', function () {
      document.getElementById('import-file').click();
    });

    document.getElementById('import-file').addEventListener('change', function (event) {
      var selectedFile = event.target.files && event.target.files[0];
      event.target.value = '';
      if (!selectedFile) {
        return;
      }

      var fileReader = new FileReader();
      fileReader.onload = function () {
        CalculatorApp.loadCase(String(fileReader.result));
      };
      fileReader.readAsText(selectedFile);
    });

    document.getElementById('btn-reset').addEventListener('click', function () {
      CalculatorApp.modal.confirm(
        'This clears every field for this session. Export to JSON first if you want to keep it.',
        { title: 'Reset all inputs?', okLabel: 'Reset everything', danger: true }
      ).then(function (confirmed) {
        if (confirmed) {
          resetEditModes();
          CalculatorApp.resetState();
          CalculatorApp.renderAll();
        }
      });
    });

    CalculatorApp.renderAll();

    /* Running inside a SharePoint web-part frame: downloads and printing are
       blocked by SharePoint, so say so up front. */
    if (isEmbeddedFrame()) {
      var mainEl = document.querySelector('.main');
      var topbar = mainEl && mainEl.querySelector('.topbar');
      if (topbar && !document.getElementById('frame-banner')) {
        var banner = document.createElement('div');
        banner.id = 'frame-banner';
        banner.style.cssText = 'display:flex;gap:10px;align-items:flex-start;justify-content:space-between;' +
          'padding:8px 12px;margin-bottom:12px;border-radius:10px;' +
          'border:1px solid var(--readonly-border,#C9DCEE);background:var(--readonly,#EEF4FA);' +
          'color:var(--dark,#0F2740);font-size:12px;line-height:1.45;';
        banner.innerHTML = '<div><b>SharePoint frame:</b> SharePoint blocks downloads and printing inside this ' +
          'embedded view. To save the JSON or PDF, open the calculator file directly in its own tab (from the ' +
          'library link, not inside a page), or use <b>Copy JSON</b> in the Export dialog.</div>' +
          '<button type="button" class="btn small secondary" style="flex:0 0 auto" aria-label="Close banner">&times;</button>';
        banner.querySelector('button').onclick = function () { banner.remove(); };
        topbar.parentNode.insertBefore(banner, topbar);
      }
    }

    function getInputSignature() {
      var sectionIds = ['intake-customer', 'intake-ccris', 'intake-income', 'product-panels', 'signoff-panel'];
      var signatureParts = [];

      sectionIds.forEach(function (sectionId) {
        var section = document.getElementById(sectionId);
        if (!section) {
          return;
        }

        section.querySelectorAll('input, select, textarea').forEach(function (input) {
          if (input.type === 'file' || input.type === 'hidden') {
            return;
          }
          signatureParts.push(input.id || input.name || '', input.value);
        });
      });

      return signatureParts.join('|');
    }

    var blankInputSignature = getInputSignature();

    function dropBrowserRestoredValues() {
      if (hasEnteredCaseData()) {
        return;
      }
      if (getInputSignature() === blankInputSignature) {
        return;
      }
      CalculatorApp.renderAll();
    }

    window.addEventListener('pageshow', function () {
      setTimeout(dropBrowserRestoredValues, 0);
      setTimeout(dropBrowserRestoredValues, 400);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
