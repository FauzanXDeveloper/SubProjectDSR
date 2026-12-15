/* ---------------- product asset aggregate (outstanding basis) ---------------- */

/*
  One outstanding-based aggregator shared by PF, HF and Credit Card.

  Aggregated = total outstanding of the product's facilities in CCRIS
             + the amount being applied for in this application

  Facility lists are policy and live in Engine.CONFIG.<product>.aggregate.facilities.
*/

(function () {
  'use strict';
  window.Engine = window.Engine || {};
  var Engine = window.Engine;

  var DEFAULT_FACILITIES = {
    pf: ['PELNFNCE', 'PELNFNSA'],
    hf: ['HLFNNNPS', 'HLFNPRSR', 'HRPCNSCG', 'HRPCSCGD', 'HSLNFNCE'],
    cc: ['CRDTCARD']
  };

  function num(value) {
    var n = parseFloat(String(value == null ? '' : value).replace(/[,\s%]/g, ''));
    return isFinite(n) ? n : 0;
  }

  function facilitiesFor(key) {
    var config = Engine.CONFIG || {};
    var bucket = config[key] || {};
    var configured = bucket.aggregate && bucket.aggregate.facilities;
    var list = (configured && configured.length ? configured : DEFAULT_FACILITIES[key]) || [];
    return list.map(function (code) { return String(code).toUpperCase().trim(); });
  }

  function compute(key, input) {
    input = input || {};
    var facilities = facilitiesFor(key);
    var existing = 0;
    var byFacility = {};
    var count = 0;

    (input.rows || []).forEach(function (row) {
      if (!row) return;
      var code = String(row.facility || '').toUpperCase().trim();
      if (facilities.indexOf(code) === -1) return;
      var amount = Math.abs(num(row.outstanding));
      if (!(amount > 0)) return;

      existing += amount;
      byFacility[code] = (byFacility[code] || 0) + amount;
      count++;
    });

    var newAmount = num(input.newAmount);

    return {
      key: key,
      facilities: facilities,
      rowCount: count,
      existing: existing,
      newAmount: newAmount,
      total: existing + newAmount,
      perFacility: Object.keys(byFacility).sort().map(function (code) {
        return { code: code, amount: byFacility[code] };
      })
    };
  }

  Engine.assetAggregate = {
    compute: compute,
    facilities: facilitiesFor
  };
})();
