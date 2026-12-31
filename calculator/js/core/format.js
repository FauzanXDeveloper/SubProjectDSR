/* ---------------- input formatting ---------------- */

(function () {
  'use strict';

  var CalculatorApp = window.App = window.App || {};

  function removeFormatting(value) {
    return String(value == null ? '' : value).replace(/[,\s%-]/g, '');
  }

  function formatInputValue(value, kind) {
    if (kind === 'ic') {
      return window.Engine ? window.Engine.formatIC(value) : String(value == null ? '' : value);
    }

    var rawValue = removeFormatting(value);
    if (rawValue === '') {
      return '';
    }

    var number = parseFloat(rawValue);
    if (!isFinite(number)) {
      return String(value);
    }

    if (kind === 'money') {
      return number.toLocaleString('en-MY', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      });
    }

    if (kind === 'pct') {
      return number.toLocaleString('en-MY', {
        minimumFractionDigits: 0,
        maximumFractionDigits: 4
      }) + '%';
    }

    if (kind === 'int') {
      return number.toLocaleString('en-MY', { maximumFractionDigits: 0 });
    }

    return String(value);
  }

  CalculatorApp.fmtInput = formatInputValue;
  CalculatorApp.rawNum = removeFormatting;

  /* Group thousands while typing money, without forcing the 2 decimal places
     (those still appear when the field loses focus). */
  function formatLiveInputValue(value) {
    var raw = String(value == null ? '' : value).replace(/[,\s]/g, '');
    var negative = raw.charAt(0) === '-';
    if (negative) raw = raw.slice(1);
    raw = raw.replace(/[^0-9.]/g, '');

    var dotIndex = raw.indexOf('.');
    if (dotIndex !== -1) {
      raw = raw.slice(0, dotIndex + 1) + raw.slice(dotIndex + 1).replace(/\./g, '');
    }

    var parts = raw.split('.');
    var intPart = parts[0] || '';
    var hasDot = parts.length > 1;
    var fracPart = hasDot ? parts[1] : '';
    intPart = intPart.replace(/^0+(?=\d)/, '');
    if (intPart === '' && hasDot) intPart = '0';

    var grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (negative && (intPart || hasDot) ? '-' : '') + grouped + (hasDot ? '.' + fracPart : '');
  }

  function caretAfterLogicalChars(formatted, oldValue, oldCaret) {
    var logicalBefore = 0;
    for (var i = 0; i < oldCaret && i < oldValue.length; i++) {
      if (oldValue.charAt(i) !== ',') logicalBefore++;
    }
    if (logicalBefore <= 0) return 0;

    var seen = 0;
    for (var j = 0; j < formatted.length; j++) {
      if (formatted.charAt(j) !== ',') {
        seen++;
        if (seen === logicalBefore) return j + 1;
      }
    }
    return formatted.length;
  }

  document.addEventListener('input', function (event) {
    var target = event.target;
    if (!target || !target.dataset || target.dataset.fmt !== 'money') {
      return;
    }

    var oldValue = target.value;
    var formatted = formatLiveInputValue(oldValue);
    if (formatted === oldValue) {
      return;
    }

    var oldCaret = null;
    try { oldCaret = target.selectionStart; } catch (error) { oldCaret = null; }
    target.value = formatted;
    if (oldCaret != null && document.activeElement === target && target.setSelectionRange) {
      var newCaret = caretAfterLogicalChars(formatted, oldValue, oldCaret);
      try { target.setSelectionRange(newCaret, newCaret); } catch (error) {  }
    }
  });

  document.addEventListener('focusin', function (event) {
    var target = event.target;
    if (!target || !target.dataset || !target.dataset.fmt) {
      return;
    }

    var rawValue = removeFormatting(target.value);
    if (rawValue !== target.value) {
      target.value = rawValue;
    }

    if (target.select) {
      setTimeout(function () {
        try { target.select(); } catch (error) {  }
      }, 0);
    }
  });

  document.addEventListener('focusout', function (event) {
    var target = event.target;
    if (!target || !target.dataset || !target.dataset.fmt) {
      return;
    }

    var formattedValue = formatInputValue(target.value, target.dataset.fmt);
    if (formattedValue !== target.value) {
      target.value = formattedValue;

      var inputEvent = document.createEvent('Event');
      inputEvent.initEvent('input', true, true);
      target.dispatchEvent(inputEvent);
    }
  });

  function formatAllInputsIn(rootElement) {
    if (!rootElement || !rootElement.querySelectorAll) {
      return;
    }

    var inputs = rootElement.querySelectorAll('input[data-fmt]');
    for (var index = 0; index < inputs.length; index++) {
      var input = inputs[index];
      if (input === document.activeElement) {
        continue;
      }

      var formattedValue = formatInputValue(input.value, input.dataset.fmt);
      if (formattedValue !== input.value) {
        input.value = formattedValue;
      }
    }
  }

  if (typeof MutationObserver !== 'undefined') {
    new MutationObserver(function (mutations) {
      for (var mutationIndex = 0; mutationIndex < mutations.length; mutationIndex++) {
        var addedNodes = mutations[mutationIndex].addedNodes;
        for (var nodeIndex = 0; nodeIndex < addedNodes.length; nodeIndex++) {
          formatAllInputsIn(addedNodes[nodeIndex]);
        }
      }
    }).observe(document.documentElement, { childList: true, subtree: true });
  }

  CalculatorApp.formatAllInputs = function () {
    formatAllInputsIn(document);
  };

  function isHfOrBbaField(target) {
    return !!(target.closest && target.closest(
      '#panel-hf, #panel-bba-homeone, #panel-bba-structured, #panel-bba-puc'));
  }

  function nextHfBbaInput(target) {
    var scope = target.closest && target.closest('.card');
    if (!scope) return null;

    var inputs = scope.querySelectorAll('input[data-fmt]');
    var afterTarget = false;
    for (var i = 0; i < inputs.length; i++) {
      var input = inputs[i];
      if (input === target) {
        afterTarget = true;
        continue;
      }
      if (!afterTarget) continue;
      if (input.disabled || input.readOnly) continue;
      if (input.type === 'hidden' || input.type === 'file') continue;
      if (input.getClientRects && input.getClientRects().length === 0) continue;
      return input;
    }
    return null;
  }

  function nextManualIncomeInput(target) {
    var row = target.closest && target.closest('#income-manual-tbody tr[data-mi]');
    if (!row) return null;
    var inputs = row.querySelectorAll('input[data-mf]');
    var afterTarget = false;
    for (var i = 0; i < inputs.length; i++) {
      var input = inputs[i];
      if (input === target) {
        afterTarget = true;
        continue;
      }
      if (!afterTarget) continue;
      if (input.disabled || input.readOnly) continue;
      if (input.type === 'hidden' || input.type === 'file') continue;
      return input;
    }

    /* Last column: continue at the first editable cell of the next month row. */
    var tbody = row.parentNode;
    if (!tbody) return null;
    var rows = tbody.querySelectorAll('tr[data-mi]');
    var rowIdx = -1;
    for (var r = 0; r < rows.length; r++) {
      if (rows[r] === row) { rowIdx = r; break; }
    }
    for (var nr = rowIdx + 1; nr < rows.length; nr++) {
      var nextInputs = rows[nr].querySelectorAll('input[data-mf]');
      for (var k = 0; k < nextInputs.length; k++) {
        var candidate = nextInputs[k];
        if (candidate.disabled || candidate.readOnly) continue;
        if (candidate.type === 'hidden' || candidate.type === 'file') continue;
        return candidate;
      }
    }
    return null;
  }

  document.addEventListener('keydown', function (event) {
    if (event.key !== 'Enter' || event.isComposing) {
      return;
    }

    var target = event.target;
    if (!target || target.tagName !== 'INPUT') {
      return;
    }
    var isManualIncome = !!(target.closest &&
      target.closest('#income-manual-tbody tr[data-mi]') &&
      target.dataset && target.dataset.mf != null);
    if (!isManualIncome && !(target.dataset && target.dataset.fmt)) {
      return;
    }

    event.preventDefault();

    if (isManualIncome) {
      var nextIncome = nextManualIncomeInput(target);
      if (nextIncome) {
        nextIncome.focus();
        return;
      }
      target.blur();
      return;
    }

    if (isHfOrBbaField(target)) {
      var next = nextHfBbaInput(target);
      if (next) {
        next.focus();
        return;
      }
    }

    target.blur();
  });
})();
