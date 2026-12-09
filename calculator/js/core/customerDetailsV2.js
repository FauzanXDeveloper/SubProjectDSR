/* ---------------- customer details v2 (application form) ---------------- */

/*
  Additive extension of STEP A. Mounted by renderCustomer() in intake.js.

  Responsibilities:
    1. Drag-and-drop / click dropzone for the Personal Financing-i
       application form PDF.
    2. Three policy fields: Nature of Employment, Number of Household,
       Workplace Location.
    3. Auto-capture of those fields when a form is loaded; manual
       dropdowns when only the Experian report is used.
    4. Identity guard: once a form is loaded, any Experian report whose
       name / IC differs is rejected before it touches the case.

  It never writes to iScore, reportDate, CCRIS, income, HF or CC state.
*/

(function () {
  'use strict';
  var App = window.App = window.App || {};
  var E = window.Engine;

  var esc = App.mod.ui.esc;
  var el = App.mod.ui.el;

  var NATURE = [
    ['SALARIED_PERMANENT', 'Salaried Permanent'],
    ['SALARIED_CONTRACTUAL', 'Salaried Contractual'],
    ['VARIABLE_INCOME', 'Variable Income Earner'],
    ['SELF_EMPLOYED', 'Self-Employed'],
    ['OTHERS', 'Others']
  ];

  var HOUSEHOLD = [
    ['1', '1'],
    ['2', '2'],
    ['3', '3'],
    ['4', '4 and above']
  ];

  function norm(value) {
    return String(value == null ? '' : value).toUpperCase().replace(/\s+/g, ' ').trim();
  }

  var CHILDREN = [];
  for (var ci = 0; ci <= 10; ci++) CHILDREN.push([String(ci), String(ci)]);

  /* Married -> K/KA(n); single -> Bujang. */
  function maritalFromText(value) {
    var t = String(value || '').toLowerCase();
    if (/single|bujang/.test(t)) return 'SINGLE';
    if (/married|kahwin|berkahwin|spouse/.test(t)) return 'MARRIED';
    return '';
  }

  function spouseFromText(value) {
    var t = String(value || '').toLowerCase().trim();
    if (!t) return '';
    if (/not working|tidak bekerja|housewife|surirumah|unemployed/.test(t)) return 'NO';
    if (/working|bekerja|employed/.test(t)) return 'YES';
    return 'YES';   /* an occupation / employer was filled in */
  }

  /* Writes only the PCB fields; returns what was applied. */
  function applyPcbProfile(fields) {
    var c = App.state.customer, applied = [];
    var marital = maritalFromText(fields.maritalStatus);
    if (marital) {
      c.maritalStatus = marital;
      applied.push('marital status ' + (marital === 'MARRIED' ? 'married' : 'single'));
    }
    var dep = fields.dependants;
    if (dep != null && String(dep).trim() !== '') {
      var n = parseInt(dep, 10);
      if (isFinite(n)) {
        n = Math.max(0, Math.min(10, n));
        c.pcbDependants = String(n);
        applied.push(n + ' dependant' + (n === 1 ? '' : 's'));
      }
    }
    var spouse = spouseFromText(fields.spouseWorking || fields.spouseOccupation ||
      fields.spouseEmployment);
    if (spouse) {
      c.spouseWorking = spouse;
      applied.push('spouse ' + (spouse === 'YES' ? 'working' : 'not working'));
    }
    return applied;
  }

  async function handlePcbForm(files) {
    var file = files[0];
    if (!file) return;
    App.dzState('dz-pcbform', 'loading', 'Reading ' + esc(file.name) + ' ...');
    try {
      var parsed = await E.appForm.extract(file);
      if (!parsed.ok) {
        App.dzState('dz-pcbform', 'error', parsed.warnings.join(' ') || 'Could not read this form.');
        return;
      }
      var applied = applyPcbProfile(parsed.fields || {});
      App.renderCustomer();
      App.renderIncome();
      App.refreshOutputs();
      if (!applied.length) {
        App.dzState('dz-pcbform', 'error',
          'Marital status / dependants not found on this form - set them manually.');
      } else {
        App.dzState('dz-pcbform', 'success', 'Read from the form: ' + applied.join(', ') +
          '. Set Spouse Working if it is not printed on the form.');
      }
    } catch (error) {
      App.dzState('dz-pcbform', 'error', 'Extraction failed: ' + esc(error.message));
      console.error(error);
    }
  }

  function selected(options, value) {
    return options.map(function (option) {
      return '<option value="' + esc(option[0]) + '"' +
        (String(option[0]) === String(value) ? ' selected' : '') + '>' +
        esc(option[1]) + '</option>';
    }).join('');
  }

  function labelOf(options, value) {
    for (var i = 0; i < options.length; i++) {
      if (options[i][0] === value) return options[i][1];
    }
    return '';
  }

  /* ---------------- mapping rules ---------------- */

  function natureFromForm(fields) {
    var status = norm(fields.employmentStatus);
    var type = norm(fields.employmentType);
    var both = status + ' ' + type;

    if (/SELF[\s-]?EMPLOYED|BUSINESS\s*OWNER|OWN\s*BUSINESS|ENTERPRISE|SOLE\s*PROPRIETOR/.test(both)) {
      return 'SELF_EMPLOYED';
    }
    if (/VARIABLE|COMMISSION/.test(both)) return 'VARIABLE_INCOME';

    if (/SALARIED|EMPLOYED|STAFF|PERMANENT|CONTRACT/.test(status)) {
      if (/PERMANENT|CONFIRM|TETAP/.test(type)) return 'SALARIED_PERMANENT';
      if (/CONTRACT|TEMPORARY|KONTRAK/.test(type)) return 'SALARIED_CONTRACTUAL';
      return '';
    }
    if (/SALARIED|EMPLOYED/.test(type)) return 'SALARIED_PERMANENT';
    return '';
  }

  function householdFromDependants(dependants) {
    var n = parseInt(dependants, 10);
    if (!isFinite(n) || n < 0) return '';
    if (n <= 1) return '1';
    if (n === 2) return '2';
    if (n === 3) return '3';
    return '4';
  }

  function workplaceFromForm(fields) {
    var address = [fields.companyAddress, fields.companyTown, fields.companyState]
      .filter(Boolean).join(' ');
    return E.geo.resolveWorkplace({
      postcode: fields.companyPostcode,
      address: address,
      country: fields.country
    });
  }

  /* ---------------- html ---------------- */

  function otherField(id, value, visible, placeholder) {
    return '<input class="editable appform-other" id="' + id + '" value="' + esc(value) + '"' +
      ' placeholder="' + esc(placeholder) + '" autocomplete="off"' +
      (visible ? '' : ' hidden') + '>';
  }

  function html() {
    var c = App.state.customer;
    var natureOther = c.natureOfEmployment === 'OTHERS';
    var placeOther = c.workplaceLocation === 'OTHERS';

    var bucketOptions = E.GEO_BUCKET_ORDER.map(function (key) {
      return [key, E.GEO_BUCKETS[key].label];
    });

    var mode = String(App.mode || '');
    var formTitle = mode === 'hf' ? 'Home Financing application form'
      : mode === 'cc' ? 'Credit Card application form'
      : mode === 'pf' ? 'Personal Financing-i application form'
      : 'Application form';

    return '<div class="subhead appform-sub">Application Form (optional)</div>' +
      '<div class="dropzone" id="dz-appform">' +
      '<div class="dz-title">' + esc(formTitle) + '</div>' +
      '<div class="dz-sub">Drop or click &middot; PDF &middot; fills this step automatically</div>' +
      '<input type="file" id="file-appform" accept=".pdf" style="display:none"></div>' +
      '<div id="dz-appform-msg"></div>' +

      '<div class="subhead appform-sub">Policy Fields</div>' +
      '<div class="grid c3">' +
      '<div class="field"><label>Nature of Employment</label>' +
      '<select class="editable" id="cust-nature">' +
      '<option value="">Select</option>' + selected(NATURE, c.natureOfEmployment) +
      '</select>' + otherField('cust-nature-other', c.natureOfEmploymentOther, natureOther, 'Describe') +
      '</div>' +
      '<div class="field"><label>Number of Household Including Applicant</label>' +
      '<select class="editable" id="cust-household">' +
      '<option value="">Select</option>' + selected(HOUSEHOLD, c.householdSize) +
      '</select></div>' +
      '<div class="field"><label>Workplace Location</label>' +
      '<select class="editable" id="cust-workplace">' +
      '<option value="">Select</option>' + selected(bucketOptions, c.workplaceLocation) +
      '</select>' + otherField('cust-workplace-other', c.workplaceLocationOther, placeOther, 'City / area') +
      '</div>' +
      '</div>' +

      '<div class="subhead appform-sub">PCB / Tax Profile</div>' +
      '<div class="grid c3">' +
      '<div class="field"><label>Marital Status</label>' +
      '<select class="editable" id="cust-marital">' +
      '<option value="">Select</option>' +
      selected([['SINGLE', 'Single'], ['MARRIED', 'Married']], c.maritalStatus) +
      '</select></div>' +
      '<div class="field"><label>Spouse Working</label>' +
      '<select class="editable" id="cust-spouse">' +
      '<option value="">Select</option>' +
      selected([['YES', 'Working'], ['NO', 'Not working']], c.spouseWorking) +
      '</select></div>' +
      '<div class="field"><label>Number of Children</label>' +
      '<select class="editable" id="cust-pcb-dep">' +
      '<option value="">Select</option>' +
      selected(CHILDREN, c.pcbDependants) +
      '</select></div>' +
      '</div>' +
      '<div class="dropzone" id="dz-pcbform">' +
      '<div class="dz-title">Application form - PCB details</div>' +
      '<div class="dz-sub">Drop or click &middot; PDF &middot; fills marital status and dependants</div>' +
      '<input type="file" id="file-pcbform" accept=".pdf" style="display:none"></div>' +
      '<div id="dz-pcbform-msg"></div>';
  }


  /* ---------------- apply the parsed form ---------------- */

  function applyParsedForm(parsed) {
    var c = App.state.customer;
    var f = parsed.fields || {};

    if (f.name) c.name = f.name;
    if (f.ic) c.ic = f.ic;
    c.fromAppForm = true;
    c.appForm = {
      fileName: parsed.fileName || '',
      fields: f,
      found: parsed.found || {},
      warnings: parsed.warnings || []
    };

    c.companyAddress = f.companyAddress || '';
    c.companyPostcode = f.companyPostcode || '';
    c.companyTown = f.companyTown || '';
    c.companyState = f.companyState || '';

    var nature = natureFromForm(f);
    if (nature) {
      c.natureOfEmployment = nature;
      c.natureOfEmploymentOther = nature === 'OTHERS'
        ? [f.employmentStatus, f.employmentType].filter(Boolean).join(' / ') : '';
    }

    var household = householdFromDependants(f.dependants);
    if (household) c.householdSize = household;

    /* Same form values drive the PCB table. */
    applyPcbProfile(f);

    var geo = workplaceFromForm(f);
    c.workplaceLocation = geo.bucket;
    c.workplaceLocationOther = geo.bucket === 'OTHERS' ? geo.freeText : '';
    c.geoPostcode = geo.postcode || f.companyPostcode || '';
    c.geoMethod = geo.method;
    c.geoConfidence = geo.confidence;

    prefillFinancing(f);
  }

  /*
    Financing Amount and Tenure only. Monthly Income from the form is never
    written to the income engine.
  */
  function prefillFinancing(f) {
    var pf = App.state.pf;
    if (!pf) return;
    var previous = (App.state.customer.appForm && App.state.customer.appForm.previousFields) || {};

    if (f.financingAmount != null && f.financingAmount > 0) {
      var currentAmount = String(pf.amount == null ? '' : pf.amount).replace(/[,\s]/g, '');
      var lastAmount = String(previous.financingAmount == null ? '' : previous.financingAmount);
      if (!currentAmount || currentAmount === lastAmount) pf.amount = String(f.financingAmount);
    }
    if (f.tenureMonths != null && f.tenureMonths > 0) {
      var currentTenure = String(pf.tenureMonths == null ? '' : pf.tenureMonths).trim();
      var lastTenure = String(previous.tenureMonths == null ? '' : previous.tenureMonths);
      if (!currentTenure || currentTenure === lastTenure) pf.tenureMonths = String(f.tenureMonths);
    }

    /* Remember what this form proposed so a re-upload can update safely. */
    if (App.state.customer.appForm) {
      App.state.customer.appForm.previousFields = {
        financingAmount: f.financingAmount,
        tenureMonths: f.tenureMonths
      };
    }
  }

  /* ---------------- dropzone ---------------- */

  async function handleFiles(files) {
    var file = files && files[0];
    if (!file) return;

    App.dzState('dz-appform', 'loading', 'Reading ' + esc(file.name) + ' ...');
    try {
      var parsed = await E.appForm.extract(file);
      if (!parsed.ok) {
        App.dzState('dz-appform', 'error', parsed.warnings.join(' ') || 'Could not read this form.');
        return;
      }

      applyParsedForm(parsed);
      App.renderCustomer();
      App.renderPF();
      App.refreshOutputs();

      if (parsed.warnings.length) {
        App.dzState('dz-appform', 'error', parsed.warnings.join(' '));
      } else {
        App.dzState('dz-appform', '', '');
      }
    } catch (error) {
      App.dzState('dz-appform', 'error', 'Extraction failed: ' + esc(error.message) +
        ' - set the policy fields manually below.');
      console.error(error);
    }
  }

  function bind() {
    if (App.bindDropzone) {
      App.bindDropzone('dz-appform', 'file-appform', handleFiles, false);
      App.bindDropzone('dz-pcbform', 'file-pcbform', handlePcbForm, false);
    }

    var marital = el('cust-marital');
    if (marital) {
      marital.onchange = function () {
        App.state.customer.maritalStatus = this.value;
        App.renderIncome();
        App.refreshOutputs();
      };
    }
    var spouse = el('cust-spouse');
    if (spouse) {
      spouse.onchange = function () {
        App.state.customer.spouseWorking = this.value;
        App.renderIncome();
        App.refreshOutputs();
      };
    }
    var pcbDep = el('cust-pcb-dep');
    if (pcbDep) {
      pcbDep.onchange = function () {
        App.state.customer.pcbDependants = this.value;
        App.renderIncome();
        App.refreshOutputs();
      };
    }

    var nature = el('cust-nature');
    if (nature) {
      nature.onchange = function () {
        App.state.customer.natureOfEmployment = this.value;
        toggleOther('cust-nature-other', this.value === 'OTHERS');
        App.refreshOutputs();
      };
    }

    var natureOther = el('cust-nature-other');
    if (natureOther) {
      natureOther.oninput = function () {
        App.state.customer.natureOfEmploymentOther = this.value;
        App.refreshOutputs();
      };
    }

    var household = el('cust-household');
    if (household) {
      household.onchange = function () {
        App.state.customer.householdSize = this.value;
        App.refreshOutputs();
      };
    }

    var workplace = el('cust-workplace');
    if (workplace) {
      workplace.onchange = function () {
        App.state.customer.workplaceLocation = this.value;
        toggleOther('cust-workplace-other', this.value === 'OTHERS');
        App.refreshOutputs();
      };
    }

    var workplaceOther = el('cust-workplace-other');
    if (workplaceOther) {
      workplaceOther.oninput = function () {
        App.state.customer.workplaceLocationOther = this.value;
        App.refreshOutputs();
      };
    }
  }

  function toggleOther(id, visible) {
    var input = el(id);
    if (!input) return;
    if (visible) input.removeAttribute('hidden');
    else input.setAttribute('hidden', '');
  }

  /* ---------------- Experian identity guard ---------------- */

  /* Returns a mismatch description when the report is not the same person. */
  function validateExperianInfo(result) {
    var c = App.state.customer;
    if (!c.fromAppForm || !c.appForm) return null;
    if (!App.identityMatchInfo) return null;
    return App.identityMatchInfo(result.name, result.icNumber, c.name, c.ic);
  }

  function validateExperian(result) {
    var info = validateExperianInfo(result);
    return info && !info.ok ? info.reason : '';
  }

  App.customerDetailsV2 = {
    html: html,
    bind: bind,
    handleFiles: handleFiles,
    validateExperian: validateExperian,
    validateExperianInfo: validateExperianInfo,
    natureFromForm: natureFromForm,
    householdFromDependants: householdFromDependants,
    workplaceFromForm: workplaceFromForm,
    natureLabel: function (value) { return labelOf(NATURE, value); },
    householdLabel: function (value) { return labelOf(HOUSEHOLD, value); },
    workplaceLabel: function (value) {
      return E.GEO_BUCKETS[value] ? E.GEO_BUCKETS[value].label : '';
    }
  };

  App.mod = App.mod || {};
  App.mod.customerDetailsV2 = App.customerDetailsV2;
})();
