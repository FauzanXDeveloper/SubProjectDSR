/* ---------------- PF aggregate (outstanding basis) ---------------- */

/*
  PF Aggregated = total PF outstanding in CCRIS + the PF amount being applied for.

  Both figures are balances, not monthly instalments:
    - existing PF : the outstanding balance of every CCRIS line whose facility
                    code is in Engine.CONFIG.pf.aggregate.facilities
    - new PF      : the financing amount requested (not its instalment)

  Because this is a balance measure there is no balance-transfer netting:
  a BT/settlement changes the monthly commitment, not the outstanding balance.
*/

(function () {
  'use strict';
  window.Engine = window.Engine || {};
  var Engine = window.Engine;

  var DEFAULT_FACILITIES = ['PELNFNCE', 'PELNFNSA'];

  function num(value) {
    var n = parseFloat(String(value == null ? '' : value).replace(/[,\s%]/g, ''));
    return isFinite(n) ? n : 0;
  }

  function facilityList() {
    var configured = window.Engine.CONFIG &&
      window.Engine.CONFIG.pf &&
      window.Engine.CONFIG.pf.aggregate &&
      window.Engine.CONFIG.pf.aggregate.facilities;
    return (configured && configured.length ? configured : DEFAULT_FACILITIES)
      .map(function (code) { return String(code).toUpperCase().trim(); });
  }

  function isPfFacility(code) {
    var value = String(code == null ? '' : code).toUpperCase().trim();
    return value !== '' && facilityList().indexOf(value) !== -1;
  }

  /*
    rows      : App.state.ccris
    newAmount : financing amount requested for the PF being applied for
    newInstalment is still accepted for backwards compatibility.
  */
  function compute(input) {
    input = input || {};
    var rows = input.rows || [];

    var existing = 0;
    var byFacility = {};
    var count = 0;

    rows.forEach(function (row) {
      if (!row) return;
      var code = String(row.facility || '').toUpperCase().trim();
      if (!isPfFacility(code)) return;

      var amount = Math.abs(num(row.outstanding));
      if (!(amount > 0)) return;

      existing += amount;
      byFacility[code] = (byFacility[code] || 0) + amount;
      count++;
    });

    var newAmount = num(input.newAmount != null ? input.newAmount : input.newInstalment);
    var perFacility = Object.keys(byFacility).sort().map(function (code) {
      return { code: code, amount: byFacility[code] };
    });

    return {
      facilities: facilityList(),
      rowCount: count,
      existingPF: existing,
      newPF: newAmount,
      totalPF: existing + newAmount,
      perFacility: perFacility
    };
  }

  Engine.pfAggregate = {
    facilities: facilityList,
    isPfFacility: isPfFacility,
    compute: compute
  };
})();
