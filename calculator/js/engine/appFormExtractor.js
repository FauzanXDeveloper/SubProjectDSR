/* ---------------- application form extraction ---------------- */

/*
  Reads the Personal Financing-i Application Form PDF and returns the
  customer-detail fields the calculator needs.

  The form is a two-column table: the label and its value sit on the same
  visual line (label left, value right). pdf.js groups them into one row,
  so a row can hold several field/value pairs. We therefore take everything
  after the label on that row, then cut it at the next known label.

  Fallback: when the value is not on the same row, the next usable line is
  used instead (older template revisions).

  Extraction is best-effort: every field reports whether it was found and
  the caller asks the underwriter to confirm.
*/

(function () {
  'use strict';
  window.Engine = window.Engine || {};
  var Engine = window.Engine;

  /* Longest phrases first so "Town / City" wins over "Town city". */
  var LABEL_PHRASES = [
    'Application Date & Time', 'Purpose of Financing', 'Tenure of Financing',
    'Nature of Business', 'Employer Type', 'Employment Status', 'Type of Employment',
    'Company Address', 'Company Name', 'Company Code', 'Employed Since',
    'Identification Type', 'New NRIC Number', 'Old NRIC Number', 'Date of Birth',
    'Place of Birth', 'Marital Status', 'No. of Dependants', 'Residential Status',
    'Highest Education', 'Residential Address', 'Ownership Status', 'Residence Since',
    'Monthly Income', 'Financing Amount', 'Contact Number', 'Sales Person Information',
    'Sales Name', 'Sales Email', 'Full Name', 'IC Number', 'Title', 'Gender',
    'Nationality', 'Bumiputera', 'Occupation', 'Post code', 'Postcode', 'Town / City',
    'Town city', 'State', 'Country', 'Mobile No.', 'Position', 'Website',
    'Email Addess', 'Email Address', 'Ext.', 'Signature', 'Information'
  ].sort(function (a, b) { return b.length - a.length; });

  function escapeRe(text) {
    return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  var LABEL_GROUP = '(' + LABEL_PHRASES.map(escapeRe).join('|') + ')';
  var NEXT_LABEL = new RegExp('\\b' + LABEL_GROUP + '\\s*:?', 'i');
  var KNOWN_LABEL = new RegExp('^' + LABEL_GROUP + '\\s*:?\\s*$', 'i');
  var NOISE_BOUNDARY = new RegExp(
    '\\b(' +
    'Agree|Personal Data Protection Notice|Letter of Consent|Shariah Compliant Transaction|' +
    'Charges|Marketing & Promotions|Document Review and Acceptance|For Office Use Only|' +
    'Personal Financing-i Declaration|Product Disclosure Sheet|Terms and Conditions|' +
    'Sales Person Information|Signature' +
    ')\\b', 'i');
  var DATE_TOKEN = /\b\d{2}\/\d{2}\/\d{4}\b/;
  var PAGE_HEADER = /^(Personal Financing-i Application|Page \d+ of \d+|For Office Use Only|Document Review and Acceptance|Shariah Compliant Transaction|Charges|Agree)$/i;
  var SECTION_LINE = /^\s*\d+(\.\d+)?\.\s+[A-Z]/;

  function clean(value) {
    return String(value == null ? '' : value)
      .replace(/\u00a0/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function rowText(row) {
    return clean(row && row.text);
  }

  function isBlankValue(value) {
    var text = clean(value);
    return text === '' || text === '-' || text === '\u2013' || text === '\u2014';
  }

  function stripLabel(text, labelRe) {
    var match = text.match(labelRe);
    if (!match) return '';
    return clean(text.slice(match.index + match[0].length).replace(/^[:\-\u2013]\s*/, ''));
  }

  /* Everything up to the next field label belongs to this field. */
  function cutAtNextLabel(text) {
    var value = clean(text);
    if (!value) return '';

    var cut = value.length;
    [NEXT_LABEL, NOISE_BOUNDARY, DATE_TOKEN].forEach(function (re) {
      var match = value.match(re);
      if (match && match.index < cut) cut = match.index;
    });

    value = clean(value.slice(0, cut));
    return value;
  }

  function isLabelText(value) {
    var text = clean(value);
    if (!text) return true;
    return KNOWN_LABEL.test(text) || /^[:\-\u2013\u2014]+$/.test(text);
  }

  /* Labels can sit anywhere in a row, not only at the start. */
  function unanchored(labelRe) {
    var source = String(labelRe.source).replace(/^\^/, '');
    return new RegExp('\\b' + source, labelRe.flags || 'i');
  }

  function valueFromItems(row, labelRe) {
    if (!row || !row.items || row.items.length < 2) return '';

    var labelEnd = null;
    row.items.forEach(function (item) {
      var str = clean(item.str);
      if (!str) return;
      if (labelRe.test(str)) {
        var width = String(item.str || '').length * 6;
        labelEnd = item.x + width;
      }
    });
    if (labelEnd === null) return '';

    var parts = [];
    row.items.forEach(function (item) {
      var str = clean(item.str);
      if (!str) return;
      if (item.x <= labelEnd) return;
      if (KNOWN_LABEL.test(str) || NEXT_LABEL.test(str)) return;
      parts.push(str);
    });
    return cutAtNextLabel(parts.join(' '));
  }

  function sameRowValue(row, labelRe) {
    var text = rowText(row);
    var inline = stripLabel(text, labelRe);
    if (inline) {
      var cut = cutAtNextLabel(inline);
      if (cut && !isLabelText(cut)) return cut;
    }
    return valueFromItems(row, labelRe);
  }

  /* Extra lines belonging to a multi-line value (company address, purpose). */
  function continuation(rows, index, options, wanted) {
    var out = [];
    var stopRe = options.stopRe || null;
    for (var i = index + 1; i < rows.length && out.length < wanted; i++) {
      var text = rowText(rows[i]);
      if (!text) continue;
      if (PAGE_HEADER.test(text)) continue;
      if (SECTION_LINE.test(text)) break;
      if (stopRe && stopRe.test(text)) break;
      if (KNOWN_LABEL.test(text) || NEXT_LABEL.test(text)) break;

      var piece = cutAtNextLabel(text);
      if (!piece) break;
      out.push(piece);
    }
    return clean(out.join(' '));
  }

  function field(rows, labelRe, options) {
    options = options || {};
    var re = unanchored(labelRe);
    for (var i = 0; i < rows.length; i++) {
      var text = rowText(rows[i]);
      if (!re.test(text)) continue;

      var value = sameRowValue(rows[i], re);

      if (value && options.maxLines > 1) {
        var extra = continuation(rows, i, options, options.maxLines - 1);
        if (extra) value = clean(value + ' ' + extra);
      }

      if (!value) {
        var next = continuation(rows, i, options, options.maxLines || 1);
        if (next) value = next;
      }

      if (value) return { value: value, index: i };
    }
    return { value: '', index: -1 };
  }

  /* First label variant that returns a value (digital vs ERG template). */
  function firstField(rows, regexes, options) {
    for (var i = 0; i < regexes.length; i++) {
      var spec = field(rows, regexes[i], options);
      if (spec.value) return spec;
    }
    return { value: '', index: -1 };
  }

  /* Rows between two section headers. */
  function section(rows, startRe, endRe) {
    var start = -1;
    var end = rows.length;
    for (var i = 0; i < rows.length; i++) {
      var text = rowText(rows[i]);
      if (start < 0) {
        if (startRe.test(text)) start = i;
      } else if (endRe && endRe.test(text)) {
        end = i;
        break;
      }
    }
    return start < 0 ? [] : rows.slice(start, end);
  }

  function digits(value) {
    return String(value == null ? '' : value).replace(/\D/g, '');
  }

  function money(value) {
    if (isBlankValue(value)) return null;
    var text = String(value).replace(/RM|MYR/gi, '').replace(/[,\s]/g, '');
    var match = text.match(/-?\d+(\.\d+)?/);
    return match ? parseFloat(match[0]) : null;
  }

  function integer(value) {
    if (isBlankValue(value)) return null;
    var match = String(value).match(/\d+/);
    return match ? parseInt(match[0], 10) : null;
  }

  function titleCase(value) {
    return String(value == null ? '' : value)
      .toLowerCase()
      .replace(/\b([a-z])/g, function (m) { return m.toUpperCase(); });
  }

  /* ---------------- Credit Card-i Application Form (ENG) ---------------- */

  var CC_LABEL_RE = /^(?:Full Name|Name to appear on Card|New NRIC|Old NRIC|Date of Birth|City of Birth|Sex:|Marital Status:|Nationality:|No\. of Dependants:|Bumiputera Status:|Highest Education|Residential Address|Line \d|Ownership Status:|Residence since:|Mobile No\.|Home Telephone|Email Address|Mailing Address|Mother|Employment Status:|If salaried|Permanent Staff|Contract Staff|Company Name|Company Address|Position:|Employer Type:|Nature of Business:|Contact No\.|Work Email|Previous Company Name|Basic Salary|Fixed Allowance|Other Income|Card will be sent|APPLICANT|CONNECTED|CUSTOMER|AUTHORISATION|Note:|Name:|Relationship)/i;

  function ccRowsOnPage(rows, page) {
    return (rows || []).filter(function (row) { return (row.page || 1) === page; });
  }

  function ccFindIndex(scope, re) {
    for (var i = 0; i < scope.length; i++) {
      if (re.test(rowText(scope[i]))) return i;
    }
    return -1;
  }

  function ccFindRow(scope, re) {
    var i = ccFindIndex(scope, re);
    return i < 0 ? null : scope[i];
  }

  function ccSlice(scope, startRe, endRe) {
    var start = ccFindIndex(scope, startRe);
    if (start < 0) return [];
    var end = scope.length;
    for (var i = start + 1; i < scope.length; i++) {
      if (endRe && endRe.test(rowText(scope[i]))) { end = i; break; }
    }
    return scope.slice(start, end);
  }

  function ccItemsText(row, xMin, xMax) {
    if (!row || !row.items) return '';
    return clean(row.items.filter(function (it) {
      return (xMin == null || it.x >= xMin) && (xMax == null || it.x < xMax);
    }).map(function (it) { return it.str; }).join(' '));
  }

  function ccLooksLikeLabel(text) {
    var t = clean(text);
    if (!t) return true;
    return /:$/.test(t) || CC_LABEL_RE.test(t);
  }

  function ccValueBelow(scope, labelRe, xMin, xMax) {
    var i = ccFindIndex(scope, labelRe);
    if (i < 0) return '';
    var row = scope[i + 1];
    if (!row || ccLooksLikeLabel(rowText(row))) return '';
    return ccItemsText(row, xMin, xMax);
  }

  function ccInlineNumber(scope, labelRe) {
    var row = ccFindRow(scope, labelRe);
    if (!row || !row.items) return '';
    for (var i = 0; i < row.items.length; i++) {
      var s = clean(row.items[i].str);
      if (/^\d[\d,]*(?:\.\d+)?$/.test(s)) return s;
    }
    return '';
  }

  function ccParseAddress(scope) {
    var out = { line1: '', line2: '', line3: '', postcode: '', town: '', state: '', country: '' };
    for (var i = 0; i < scope.length; i++) {
      var text = rowText(scope[i]);
      var val = scope[i + 1];
      if (!val) continue;
      if (/^Line 1\b/i.test(text)) {
        out.line1 = ccItemsText(val, null, 300);
        out.postcode = ccItemsText(val, 300, 405);
        out.town = ccItemsText(val, 405, null);
      } else if (/^Line 2\b/i.test(text)) {
        out.line2 = ccItemsText(val, null, 300);
        out.state = ccItemsText(val, 300, null);
      } else if (/^Line 3\b/i.test(text)) {
        out.line3 = ccItemsText(val, null, 300);
        out.country = ccItemsText(val, 300, null);
      }
    }
    return out;
  }

  function ccPageTicks(rows, page) {
    var all = rows && rows.pageTicks;
    return (all && all[page]) || [];
  }

  function ccOptionTicked(row, ticks, optionRe) {
    if (!row || !row.items || !ticks || !ticks.length) return false;
    for (var i = 0; i < row.items.length; i++) {
      /* Multi-word options can be split into separate text items. */
      var phrase = '';
      for (var k = i; k < row.items.length && k < i + 4; k++) {
        phrase += (phrase ? ' ' : '') + clean(row.items[k].str);
        if (phrase.length > 40) break;
      }
      if (!optionRe.test(phrase)) continue;
      var x = row.items[i].x;
      for (var j = 0; j < ticks.length; j++) {
        var t = ticks[j];
        if (t.cx >= x - 18 && t.cx <= x - 2 &&
            Math.abs(t.cy - (row.y + 3.5)) <= 8) {
          return true;
        }
      }
    }
    return false;
  }

  function ccSelectedOption(row, ticks, options) {
    for (var i = 0; i < options.length; i++) {
      if (ccOptionTicked(row, ticks, options[i][0])) return options[i][1];
    }
    return '';
  }

  /* ---------------- Credit Card-i Application Form (BM) ---------------- */

  var CC_BM_LABEL_RE = /^(?:Nama Penuh|Nama tertera|No\.\s*K\.P\.|Tarikh Lahir|Bandar Kelahiran|Jantina|Warganegara|Bilangan Tanggungan|Status Bumiputera|Taraf Pendidikan|Alamat Kediaman|Baris \d|Taraf Pemilikan|Menetap sejak|No\.\s*Telefon|Alamat E-mel|Alamat Surat|Nama Ibu|Status Pekerjaan|Jika bergaji|Kakitangan|Nama Syarikat|Alamat Syarikat|Jawatan|Bekerja sejak|Jenis Majikan|Jenis Perniagaan|Nama Syarikat Terdahulu|Pendapatan Bulanan|Elaun Tetap|Pendapatan Lain|Penghantaran kad|NOMBOR KECEMASAN|Hubungan dengan pemohon|PENDEDAHAN|MAKLUMAT|PENGESAHAN|PEKERJAAN|Credit Card-i Application Form|Page \d)/i;

  /* BM form values are printed one character per box; join box characters
     into words using the gap between items. */
  function ccGridItems(row, xMin, xMax) {
    if (!row || !row.items) return '';
    var items = row.items.filter(function (it) {
      return (xMin == null || it.x >= xMin) && (xMax == null || it.x < xMax);
    });
    var out = '', prev = null;
    items.forEach(function (it) {
      var str = clean(it.str);
      if (!str) return;
      if (out) {
        var prevStr = clean(prev.str);
        var gap = it.x - prev.x;
        if (prevStr.length > 1 || str.length > 1 || gap > 16.5) out += ' ';
      }
      out += str;
      prev = it;
    });
    return clean(out).replace(/\s*,\s*/g, ', ');
  }

  function ccBmValueBelow(scope, labelRe, xMin, xMax) {
    var i = ccFindIndex(scope, labelRe);
    if (i < 0) return '';
    var row = scope[i + 1];
    if (!row || CC_BM_LABEL_RE.test(rowText(row))) return '';
    return ccGridItems(row, xMin, xMax);
  }

  function ccBmSlashTicked(row, optionRe) {
    if (!row || !row.items) return false;
    for (var i = 0; i < row.items.length; i++) {
      var phrase = '';
      for (var k = i; k < row.items.length && k < i + 4; k++) {
        phrase += (phrase ? ' ' : '') + clean(row.items[k].str);
        if (phrase.length > 50) break;
      }
      if (!optionRe.test(phrase)) continue;
      var x = row.items[i].x;
      for (var j = 0; j < row.items.length; j++) {
        var mark = clean(row.items[j].str);
        if ((mark === '/' || mark === '\u221a' || mark === '\u2713') &&
            row.items[j].x >= x - 18 && row.items[j].x <= x - 2) {
          return true;
        }
      }
    }
    return false;
  }

  function ccBmSlashOption(row, options) {
    if (!row) return '';
    for (var i = 0; i < options.length; i++) {
      if (ccBmSlashTicked(row, options[i][0])) return options[i][1];
    }
    return '';
  }

  function ccBmInlineMoney(scope, labelRe) {
    var row = ccFindRow(scope, labelRe);
    if (!row) return '';
    var text = ccGridItems(row, 181, null).replace(/[^\d.,]/g, '');
    return text;
  }

  function ccBmParseAddress(scope) {
    var out = { line1: '', line2: '', line3: '', postcode: '', town: '', state: '', country: '' };
    for (var i = 0; i < scope.length; i++) {
      var text = rowText(scope[i]);
      var val = scope[i + 1];
      if (!val) continue;
      if (/^Baris\s+1\b/i.test(text)) {
        out.line1 = ccGridItems(val, null, 300);
        out.postcode = ccGridItems(val, 300, 405);
        out.town = ccGridItems(val, 405, null);
      } else if (/^Baris\s+2\b/i.test(text)) {
        out.line2 = ccGridItems(val, null, 300);
        out.state = ccGridItems(val, 300, null);
      } else if (/^Baris\s+3\b/i.test(text)) {
        out.line3 = ccGridItems(val, null, 300);
        out.country = ccGridItems(val, 300, null);
      }
    }
    return out;
  }

  function ccBmDob(row) {
    if (!row || !row.items) return '';
    var xHari = null, xBulan = null, xTahun = null;
    row.items.forEach(function (it) {
      var s = clean(it.str);
      if (/^Hari$/i.test(s)) xHari = it.x;
      else if (/^Bulan$/i.test(s)) xBulan = it.x;
      else if (/^Tahun$/i.test(s)) xTahun = it.x;
    });
    if (xHari == null || xBulan == null || xTahun == null) return '';
    var day = ccGridItems(row, null, xHari).replace(/\s/g, '');
    var month = ccGridItems(row, xHari + 1, xBulan).replace(/\s/g, '');
    var year = ccGridItems(row, xBulan + 1, xTahun).replace(/\s/g, '');
    return day && month && year ? day + '/' + month + '/' + year : '';
  }

  function ccBmEmployedSince(row) {
    if (!row || !row.items) return '';
    var xBulan = null, xTahun = null;
    row.items.forEach(function (it) {
      var s = clean(it.str);
      if (/^Bulan$/i.test(s)) xBulan = it.x;
      else if (/^Tahun$/i.test(s)) xTahun = it.x;
    });
    if (xBulan == null || xTahun == null) return '';
    var month = ccGridItems(row, 310, xBulan).replace(/\s/g, '');
    var year = ccGridItems(row, xBulan + 1, xTahun).replace(/\s/g, '');
    if (!month || !year) return '';
    return ('0' + month).slice(-2) + '/' + year;
  }

  function ccAnnots(rows, page) {
    var all = rows && rows.pageAnnots;
    return (all && all[page]) || [];
  }

  function ccAnnotSlashTicks(rows, page) {
    return ccAnnots(rows, page).filter(function (a) {
      return clean(a.text) === '/';
    }).map(function (a) {
      var r = a.rect || [];
      return { cx: (r[0] + r[2]) / 2, cy: (r[1] + r[3]) / 2 };
    });
  }

  function ccBmTicks(rows, page) {
    return ccPageTicks(rows, page).concat(ccAnnotSlashTicks(rows, page));
  }

  function ccAnnotsBetweenLabels(scope, annots, labelRe) {
    var idx = ccFindIndex(scope, labelRe);
    if (idx < 0) return [];
    var row = scope[idx];
    var nextY = idx + 1 < scope.length ? scope[idx + 1].y : row.y - 60;
    return (annots || []).filter(function (a) {
      var r = a.rect || [];
      if (r.length < 4) return false;
      if (clean(a.text) === '/') return false;
      var cy = (r[1] + r[3]) / 2;
      return cy < row.y - 1 && cy > nextY - 3;
    }).sort(function (a, b) { return a.rect[0] - b.rect[0]; });
  }

  function ccAnnotText(list, xMin, xMax) {
    if (!list || !list.length) return '';
    var parts = [];
    list.forEach(function (a) {
      var x = a.rect[0];
      if ((xMin != null && x < xMin) || (xMax != null && x >= xMax)) return;
      var t = clean(a.text);
      if (t) parts.push({ x: x, t: t });
    });
    parts.sort(function (a, b) { return a.x - b.x; });
    return clean(parts.map(function (p) { return p.t; }).join(' '));
  }

  function ccBmValueAnnot(scope, annots, labelRe, xMin, xMax) {
    return ccAnnotText(ccAnnotsBetweenLabels(scope, annots, labelRe), xMin, xMax);
  }

  function ccAnnotBandText(annots, yTop, yBottom, xMin, xMax) {
    var parts = [];
    (annots || []).forEach(function (a) {
      var r = a.rect || [];
      if (r.length < 4) return;
      if (clean(a.text) === '/') return;
      var cy = (r[1] + r[3]) / 2;
      if (!(cy < yTop - 0.5 && cy > yBottom)) return;
      var x = r[0];
      if ((xMin != null && x < xMin) || (xMax != null && x >= xMax)) return;
      var t = clean(a.text);
      if (t) parts.push({ x: x, t: t });
    });
    parts.sort(function (a, b) { return a.x - b.x; });
    return clean(parts.map(function (p) { return p.t; }).join(' '))
      .replace(/\s*,\s*/g, ', ');
  }

  function ccBmParseAddressAnnots(scope, annots, bottomLimit) {
    var out = { line1: '', line2: '', line3: '', postcode: '', town: '', state: '', country: '' };
    var lineRows = [];
    for (var i = 0; i < scope.length; i++) {
      var m = rowText(scope[i]).match(/^Baris\s+([123])\b/i);
      if (m) lineRows.push({ n: +m[1], y: scope[i].y });
    }
    lineRows.sort(function (a, b) { return b.y - a.y; });
    for (var k = 0; k < lineRows.length; k++) {
      var lr = lineRows[k];
      var bottom = k + 1 < lineRows.length ? lineRows[k + 1].y : (bottomLimit == null ? -1e9 : bottomLimit);
      if (lr.n === 1) {
        out.line1 = ccAnnotBandText(annots, lr.y, bottom, null, 300);
        out.postcode = ccAnnotBandText(annots, lr.y, bottom, 300, 405);
        out.town = ccAnnotBandText(annots, lr.y, bottom, 405, null);
      } else if (lr.n === 2) {
        out.line2 = ccAnnotBandText(annots, lr.y, bottom, null, 300);
        out.state = ccAnnotBandText(annots, lr.y, bottom, 300, null);
      } else if (lr.n === 3) {
        out.line3 = ccAnnotBandText(annots, lr.y, bottom, null, 300);
        out.country = ccAnnotBandText(annots, lr.y, bottom, 300, null);
      }
    }
    return out;
  }

  function ccBmAnnotMoney(annots, row, xMin) {
    if (!row) return '';
    var best = null, bestDist = 10.5;
    (annots || []).forEach(function (a) {
      var r = a.rect || [];
      if (r.length < 4 || r[0] < xMin) return;
      var cy = (r[1] + r[3]) / 2;
      var dist = Math.abs(cy - row.y);
      if (dist < bestDist) { best = a; bestDist = dist; }
    });
    return best ? clean(best.text).replace(/\s+/g, '') : '';
  }

  function parseCreditCardBmRows(rows, base) {
    var result = base || { ok: false, fields: {}, found: {}, warnings: [], pages: 0, rowCount: rows.length };
    result.pages = (rows || []).reduce(function (max, row) {
      return Math.max(max, row.page || 1);
    }, 1);

    var p1 = ccRowsOnPage(rows, 1);
    var p2 = ccRowsOnPage(rows, 2);
    var p3 = ccRowsOnPage(rows, 3);
    var a1 = ccAnnots(rows, 1);
    var a2 = ccAnnots(rows, 2);
    var a3 = ccAnnots(rows, 3);
    var t1 = ccBmTicks(rows, 1);
    var t2 = ccBmTicks(rows, 2);
    var f = {};

    f.name = ccBmValueAnnot(p1, a1, /^Nama\s+Penuh/i);
    f.cardName = ccBmValueAnnot(p1, a1, /^Nama\s+tertera/i);
    f.ic = ccBmValueAnnot(p1, a1, /^No\.\s*K\.P\.\s*Baru/i, null, 230);

    var dobParts = ccAnnotsBetweenLabels(p1, a1, /^Tarikh\s+Lahir/i).map(function (a) {
      return clean(a.text).replace(/\s+/g, '');
    }).filter(Boolean);
    f.dob = dobParts.length >= 3
      ? (('0' + dobParts[0]).slice(-2) + '/' + ('0' + dobParts[1]).slice(-2) + '/' + dobParts[2])
      : '';

    f.cityOfBirth = ccBmValueAnnot(p1, a1, /^Bandar\s+Kelahiran/i).replace(/\s*,\s*/g, ', ');

    var maritalRow = ccFindRow(p1, /\bBerkahwin\b/);
    f.maritalStatus = ccSelectedOption(maritalRow, t1, [
      [/^Berkahwin\b/i, 'Married'],
      [/^Bujang\b/i, 'Single'],
      [/^Bercerai\b/i, 'Divorced']
    ]);

    var natAnnots = ccAnnotsBetweenLabels(p1, a1, /^Warganegara\b/i);
    f.nationality = ccAnnotText(natAnnots, null, 230);
    f.dependants = ccAnnotText(natAnnots, 230, null);

    var res = ccBmParseAddressAnnots(ccSlice(p1, /^Alamat\s+Kediaman/i, null), a1, 0);
    f.residentialAddress = clean([res.line1, res.line2, res.line3].filter(Boolean).join(', '));
    f.residentialPostcode = digits(res.postcode);
    f.residentialTown = titleCase(res.town);
    f.residentialState = titleCase(res.state);
    f.residentialCountry = titleCase(res.country);

    var platRow = ccFindRow(p1, /VISA\s+Platinum/i);
    var sigRow = ccFindRow(p1, /VISA\s+Signature/i);
    var platTicked = ccOptionTicked(platRow, t1, /^VISA\s+Platinum\b/i);
    var sigTicked = ccOptionTicked(sigRow, t1, /^VISA\s+Signature\b/i);
    f.ccProduct = platTicked && sigTicked ? 'BOTH'
      : (platTicked ? 'VISA_PLATINUM' : (sigTicked ? 'VISA_SIGNATURE' : ''));

    f.mobile = ccBmValueAnnot(p2, a2, /^No\.\s*Telefon\s+Bimbit/i, null, 175);
    if (!/^[0-9+\-\s()]{6,}$/.test(f.mobile.replace(/\s+/g, ''))) f.mobile = '';
    f.email = (ccBmValueAnnot(p2, a2, /^Alamat\s+E-mel\s*$/i) || '').replace(/\s+/g, '');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email)) f.email = '';
    f.motherMaidenName = ccBmValueAnnot(p2, a2, /^Nama\s+Ibu/i);

    var statusRow = ccFindRow(p2, /^Status\s+Pekerjaan/i);
    f.employmentStatus = ccSelectedOption(statusRow, t2, [
      [/^Bekerja\s+Sendiri\b/i, 'Self-Employed'],
      [/^Bergaji\b/i, 'Salaried']
    ]);

    var empTypeRow = ccFindRow(p2, /Kakitangan\s+Tetap/i);
    f.employmentType = ccSelectedOption(empTypeRow, t2, [
      [/^Kakitangan\s+Tetap\b/i, 'Permanent Staff'],
      [/^Kakitangan\s+Kontrak\b/i, 'Contract Staff']
    ]);

    f.companyName = ccBmValueAnnot(p2, a2, /^Nama\s+Syarikat\s*$/i);

    var jawatanIdx = ccFindIndex(p2, /^Jawatan\s*:/i);
    var companyStopY = jawatanIdx >= 0 ? p2[jawatanIdx].y : 0;
    var company = ccBmParseAddressAnnots(ccSlice(p2, /^Alamat\s+Syarikat/i, /^Jawatan\b/i), a2, companyStopY);
    f.companyAddress = clean([company.line1, company.line2, company.line3].filter(Boolean).join(' '));
    f.companyPostcode = digits(company.postcode);
    f.companyTown = titleCase(company.town);
    f.companyState = titleCase(company.state);
    f.country = titleCase(company.country);

    var posAnnots = ccAnnotsBetweenLabels(p2, a2, /^Jawatan\s*:/i);
    f.position = ccAnnotText(posAnnots, null, 310);
    var since = posAnnots.filter(function (a) { return a.rect[0] >= 310; });
    f.employedSince = since.length >= 2
      ? (('0' + clean(since[0].text).replace(/\s+/g, '')).slice(-2) + '/' +
         clean(since[since.length - 1].text).replace(/\s+/g, ''))
      : '';

    f.natureOfBusiness = ccBmValueAnnot(p2, a2, /^Jenis\s+Perniagaan/i);
    f.contactNo = ccBmValueAnnot(p2, a2, /^No\.\s*Telefon\s*\(Pilihan\)/i, null, 160);
    if (!/^[0-9+\-\s()]{6,}$/.test(f.contactNo.replace(/\s+/g, ''))) f.contactNo = '';
    f.workEmail = (ccBmValueBelow(p2, /^Alamat\s+E-mel\s+Kerja/i) || '').replace(/\s+/g, '');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.workEmail)) f.workEmail = '';

    var basicRow = ccFindRow(p3, /^Pendapatan\s+Bulanan\s*:/i);
    var fixedRow = ccFindRow(p3, /^Elaun\s+Tetap/i);
    var otherRow = ccFindRow(p3, /^Pendapatan\s+Lain/i);
    f.basicSalary = money(ccBmAnnotMoney(a3, basicRow, 180));
    f.fixedAllowance = money(ccBmAnnotMoney(a3, fixedRow, 180));
    f.otherIncome = money(ccBmAnnotMoney(a3, otherRow, 180));
    var monthlyParts = [f.basicSalary, f.fixedAllowance, f.otherIncome].filter(function (v) { return v != null; });
    f.monthlyIncome = monthlyParts.length ? monthlyParts.reduce(function (a, b) { return a + b; }, 0) : null;

    var emergency = ccSlice(p3, /^NOMBOR\s+KECEMASAN\s+PEMOHON/i, /^PENDEDAHAN\s+PIHAK\s+BERKAITAN/i);
    f.emergencyContactName = ccBmValueAnnot(emergency, a3, /^Nam\s*a\s*:/i);
    var relAnnots = ccAnnotsBetweenLabels(emergency, a3, /^Hubungan\s+dengan\s+pemohon/i);
    f.emergencyContactRelationship = ccAnnotText(relAnnots, null, 280);
    f.emergencyContactNo = ccAnnotText(relAnnots, 280, null);

    f.name = clean(f.name);
    f.ic = digits(f.ic);
    if (f.ic.length !== 12) {
      var icMatch = String(rows.map(rowText).join('\n')).match(/\b\d{6}-\d{2}-\d{4}\b/);
      if (icMatch) f.ic = digits(icMatch[0]);
    }
    f.dependants = integer(String(f.dependants == null ? '' : f.dependants).replace(/\s+/g, ''));
    f.residentialPostcode = f.residentialPostcode.slice(0, 5);
    f.companyPostcode = f.companyPostcode.slice(0, 5);

    result.fields = f;
    result.found = {};
    Object.keys(f).forEach(function (key) {
      var v = f[key];
      result.found[key] = !(v == null || v === '');
    });

    if (!f.name) result.warnings.push('Name not found.');
    if (!f.ic) result.warnings.push('IC number not found.');
    if (!f.employmentStatus) {
      result.warnings.push('Employment status not found - set Nature of Employment manually.');
    } else if (/salaried/i.test(f.employmentStatus) && !f.employmentType) {
      result.warnings.push('Permanent / Contract staff not ticked - set Nature of Employment manually.');
    }
    if (f.dependants == null) {
      result.warnings.push('No. of Dependants not found - set Number of Household manually.');
    }
    if (!f.companyPostcode && !f.companyTown) {
      result.warnings.push('Company address / postcode not found - set Workplace Location manually.');
    }

    result.ok = true;
    return result;
  }

  function parseCreditCardBmRowsLegacy(rows, base) {
    var result = base || { ok: false, fields: {}, found: {}, warnings: [], pages: 0, rowCount: rows.length };
    result.pages = (rows || []).reduce(function (max, row) {
      return Math.max(max, row.page || 1);
    }, 1);

    var p1 = ccRowsOnPage(rows, 1);
    var p2 = ccRowsOnPage(rows, 2);
    var p3 = ccRowsOnPage(rows, 3);
    var f = {};

    f.name = ccBmValueBelow(p1, /^Nama\s+Penuh/i);
    f.cardName = ccBmValueBelow(p1, /^Nama\s+tertera/i);
    f.ic = ccBmValueBelow(p1, /^No\.\s*K\.P\.\s*Baru/i, null, 230);
    var dobIndex = ccFindIndex(p1, /^Tarikh\s+Lahir/i);
    f.dob = dobIndex >= 0 ? ccBmDob(p1[dobIndex + 1]) : '';
    f.cityOfBirth = ccBmValueBelow(p1, /^Bandar\s+Kelahiran/i);

    var maritalRow = ccFindRow(p1, /\bBerkahwin\b/);
    f.maritalStatus = ccBmSlashOption(maritalRow, [
      [/^Berkahwin\b/i, 'Married'],
      [/^Bujang\b/i, 'Single'],
      [/^Bercerai\b/i, 'Divorced']
    ]);

    var natIndex = ccFindIndex(p1, /^Warganegara\b/i);
    var natRow = natIndex >= 0 ? p1[natIndex + 1] : null;
    f.nationality = natRow ? ccGridItems(natRow, null, 230) : '';
    f.dependants = natRow ? ccGridItems(natRow, 230, null) : '';

    var res = ccBmParseAddress(ccSlice(p1, /^Alamat\s+Kediaman/i, null));
    f.residentialAddress = clean([res.line1, res.line2, res.line3].filter(Boolean).join(', '));
    f.residentialPostcode = digits(res.postcode);
    f.residentialTown = titleCase(res.town);
    f.residentialState = titleCase(res.state);
    f.residentialCountry = titleCase(res.country);

    var platRow = ccFindRow(p1, /VISA\s+Platinum/i);
    var sigRow = ccFindRow(p1, /VISA\s+Signature/i);
    var platTicked = ccBmSlashTicked(platRow, /^VISA\s+Platinum\b/i);
    var sigTicked = ccBmSlashTicked(sigRow, /^VISA\s+Signature\b/i);
    f.ccProduct = platTicked && sigTicked ? 'BOTH'
      : (platTicked ? 'VISA_PLATINUM' : (sigTicked ? 'VISA_SIGNATURE' : ''));

    f.mobile = ccBmValueBelow(p2, /^No\.\s*Telefon\s+Bimbit/i, null, 175);
    if (!/^[0-9+\-\s()]{6,}$/.test(f.mobile.replace(/\s+/g, ''))) f.mobile = '';
    f.email = (ccBmValueBelow(p2, /^Alamat\s+E-mel\s*$/i) || '').replace(/\s+/g, '');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email)) f.email = '';
    f.motherMaidenName = ccBmValueBelow(p2, /^Nama\s+Ibu/i);

    var statusRow = ccFindRow(p2, /^Status\s+Pekerjaan/i);
    f.employmentStatus = ccBmSlashOption(statusRow, [
      [/^Bekerja\s+Sendiri\b/i, 'Self-Employed'],
      [/^Bergaji\b/i, 'Salaried']
    ]);

    var empTypeRow = ccFindRow(p2, /Kakitangan\s+Tetap/i);
    f.employmentType = ccBmSlashOption(empTypeRow, [
      [/^Kakitangan\s+Tetap\b/i, 'Permanent Staff'],
      [/^Kakitangan\s+Kontrak\b/i, 'Contract Staff']
    ]);

    f.companyName = ccBmValueBelow(p2, /^Nama\s+Syarikat\s*$/i);

    var company = ccBmParseAddress(ccSlice(p2, /^Alamat\s+Syarikat/i, /^Jawatan\b/i));
    f.companyAddress = clean([company.line1, company.line2, company.line3].filter(Boolean).join(' '));
    f.companyPostcode = digits(company.postcode);
    f.companyTown = titleCase(company.town);
    f.companyState = titleCase(company.state);
    f.country = titleCase(company.country);

    var posIndex = ccFindIndex(p2, /^Jawatan\s*:/i);
    var posRow = posIndex >= 0 ? p2[posIndex + 1] : null;
    f.position = posRow ? ccGridItems(posRow, null, 310) : '';
    f.employedSince = posRow ? ccBmEmployedSince(posRow) : '';

    f.natureOfBusiness = ccBmValueBelow(p2, /^Jenis\s+Perniagaan/i);
    f.contactNo = ccBmValueBelow(p2, /^No\.\s*Telefon\s*\(Pilihan\)/i, null, 160);
    if (!/^[0-9+\-\s()]{6,}$/.test(f.contactNo.replace(/\s+/g, ''))) f.contactNo = '';
    f.workEmail = (ccBmValueBelow(p2, /^Alamat\s+E-mel\s+Kerja/i) || '').replace(/\s+/g, '');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.workEmail)) f.workEmail = '';

    var basicRaw = ccBmInlineMoney(p3, /^Pendapatan\s+Bulanan/i);
    var fixedRaw = ccBmInlineMoney(p3, /^Elaun\s+Tetap/i);
    var otherRaw = ccBmInlineMoney(p3, /^Pendapatan\s+Lain/i);
    f.basicSalary = money(basicRaw);
    f.fixedAllowance = money(fixedRaw);
    f.otherIncome = money(otherRaw);
    var monthlyParts = [f.basicSalary, f.fixedAllowance, f.otherIncome].filter(function (v) { return v != null; });
    f.monthlyIncome = monthlyParts.length ? monthlyParts.reduce(function (a, b) { return a + b; }, 0) : null;

    var emergency = ccSlice(p3, /^NOMBOR\s+KECEMASAN\s+PEMOHON/i, /^PENDEDAHAN\s+PIHAK\s+BERKAITAN/i);
    f.emergencyContactName = ccBmValueBelow(emergency, /^Nama\s*:/i);
    var relIndex = ccFindIndex(emergency, /^Hubungan\s+dengan\s+pemohon/i);
    var relRow = relIndex >= 0 ? emergency[relIndex + 1] : null;
    f.emergencyContactRelationship = relRow ? ccGridItems(relRow, null, 250) : '';
    f.emergencyContactNo = relRow ? ccGridItems(relRow, 250, null) : '';

    f.name = clean(f.name);
    f.ic = digits(f.ic);
    if (f.ic.length !== 12) {
      var icMatch = String(rows.map(rowText).join('\n')).match(/\b\d{6}-\d{2}-\d{4}\b/);
      if (icMatch) f.ic = digits(icMatch[0]);
    }
    f.dependants = integer(f.dependants);
    f.residentialPostcode = f.residentialPostcode.slice(0, 5);
    f.companyPostcode = f.companyPostcode.slice(0, 5);

    result.fields = f;
    result.found = {};
    Object.keys(f).forEach(function (key) {
      var v = f[key];
      result.found[key] = !(v == null || v === '');
    });

    if (!f.name) result.warnings.push('Name not found.');
    if (!f.ic) result.warnings.push('IC number not found.');
    if (!f.employmentStatus) {
      result.warnings.push('Employment status not found - set Nature of Employment manually.');
    } else if (/salaried/i.test(f.employmentStatus) && !f.employmentType) {
      result.warnings.push('Permanent / Contract staff not ticked - set Nature of Employment manually.');
    }
    if (f.dependants == null) {
      result.warnings.push('No. of Dependants not found - set Number of Household manually.');
    }
    if (!f.companyPostcode && !f.companyTown) {
      result.warnings.push('Company address / postcode not found - set Workplace Location manually.');
    }

    result.ok = true;
    return result;
  }

  function parseCreditCardRows(rows, base) {
    var result = base || { ok: false, fields: {}, found: {}, warnings: [], pages: 0, rowCount: rows.length };
    result.pages = (rows || []).reduce(function (max, row) {
      return Math.max(max, row.page || 1);
    }, 1);

    var p1 = ccRowsOnPage(rows, 1);
    var p2 = ccRowsOnPage(rows, 2);
    var p3 = ccRowsOnPage(rows, 3);
    var t1 = ccPageTicks(rows, 1);
    var t2 = ccPageTicks(rows, 2);

    var f = {};

    f.name = ccValueBelow(p1, /^Full Name\b/i);
    f.cardName = ccValueBelow(p1, /^Name to appear on Card/i);
    f.ic = ccValueBelow(p1, /^New NRIC No/i, null, 230);

    var dobIndex = ccFindIndex(p1, /^Date of Birth/i);
    var dobRow = dobIndex >= 0 ? p1[dobIndex + 1] : null;
    var dobParts = dobRow ? dobRow.items.filter(function (it) {
      return /^\d+$/.test(clean(it.str));
    }).map(function (it) { return clean(it.str); }) : [];
    f.dob = dobParts.length >= 3
      ? (('0' + dobParts[0]).slice(-2) + '/' + ('0' + dobParts[1]).slice(-2) + '/' + dobParts[2])
      : '';

    f.cityOfBirth = ccValueBelow(p1, /^City of Birth/i);

    var maritalRow = ccFindRow(p1, /\bMarried\b.*\bSingle\b|\bSingle\b.*\bDivorced\b/);
    f.maritalStatus = ccSelectedOption(maritalRow, t1, [
      [/^Married\b/i, 'Married'],
      [/^Single\b/i, 'Single'],
      [/^Divorced\b/i, 'Divorced']
    ]);

    var natIndex = ccFindIndex(p1, /Nationality:/i);
    var natRow = natIndex >= 0 ? p1[natIndex + 1] : null;
    f.nationality = natRow ? ccItemsText(natRow, null, 230) : '';
    f.dependants = natRow ? ccItemsText(natRow, 230, null) : '';

    var resSection = ccSlice(p1, /^Residential Address/i, null);
    var res = ccParseAddress(resSection);
    f.residentialAddress = clean([res.line1, res.line2, res.line3].filter(Boolean).join(', '));
    f.residentialPostcode = digits(res.postcode);
    f.residentialTown = titleCase(res.town);
    f.residentialState = titleCase(res.state);
    f.residentialCountry = titleCase(res.country);

    var platRow = ccFindRow(p1, /^VISA Platinum\b/i);
    var sigRow = ccFindRow(p1, /^VISA Signature\b/i);
    var platTicked = ccOptionTicked(platRow, t1, /^VISA Platinum\b/i);
    var sigTicked = ccOptionTicked(sigRow, t1, /^VISA Signature\b/i);
    f.ccProduct = platTicked && sigTicked ? 'BOTH'
      : (platTicked ? 'VISA_PLATINUM' : (sigTicked ? 'VISA_SIGNATURE' : ''));

    f.mobile = ccValueBelow(p2, /^Mobile No\./i, null, 175);
    f.email = ccValueBelow(p2, /^Email Address/i);
    f.motherMaidenName = ccValueBelow(p2, /^Mother/i);

    var empRow = ccFindRow(p2, /^Employment Status:/i);
    f.employmentStatus = ccSelectedOption(empRow, t2, [
      [/^Self-Employed\b/i, 'Self-Employed'],
      [/^Salaried\b/i, 'Salaried']
    ]);

    var empTypeRow = ccFindRow(p2, /^Permanent Staff\b/i);
    f.employmentType = ccSelectedOption(empTypeRow, t2, [
      [/^Permanent Staff\b/i, 'Permanent Staff'],
      [/^Contract Staff\b/i, 'Contract Staff']
    ]);

    f.companyName = ccValueBelow(p2, /^Company Name/i);

    var companyAddressSection = ccSlice(p2, /^Company Address/i, /^Position:/i);
    var company = ccParseAddress(companyAddressSection);
    f.companyAddress = clean([company.line1, company.line2, company.line3].filter(Boolean).join(' '));
    f.companyPostcode = digits(company.postcode);
    f.companyTown = titleCase(company.town);
    f.companyState = titleCase(company.state);
    f.country = titleCase(company.country);

    var posIndex = ccFindIndex(p2, /^Position:/i);
    var posRow = posIndex >= 0 ? p2[posIndex + 1] : null;
    f.position = posRow ? ccItemsText(posRow, null, 310) : '';
    var sinceParts = posRow ? posRow.items.filter(function (it) {
      return it.x >= 310 && /^\d+$/.test(clean(it.str));
    }).map(function (it) { return clean(it.str); }) : [];
    f.employedSince = sinceParts.length >= 2
      ? (('0' + sinceParts[0]).slice(-2) + '/' + sinceParts[sinceParts.length - 1]) : '';

    f.natureOfBusiness = ccValueBelow(p2, /^Nature of Business:/i);
    f.contactNo = ccValueBelow(p2, /^Contact No\./i, null, 160);
    f.workEmail = ccValueBelow(p2, /^Work Email Address/i);

    var basicRaw = ccInlineNumber(p3, /^Basic Salary\b/i);
    var fixedRaw = ccInlineNumber(p3, /^Fixed Allowance\b/i);
    var otherRaw = ccInlineNumber(p3, /^Other Income\b/i);
    f.basicSalary = money(basicRaw);
    f.fixedAllowance = money(fixedRaw);
    f.otherIncome = money(otherRaw);
    var monthlyParts = [f.basicSalary, f.fixedAllowance, f.otherIncome].filter(function (v) { return v != null; });
    f.monthlyIncome = monthlyParts.length ? monthlyParts.reduce(function (a, b) { return a + b; }, 0) : null;

    var emergencySection = ccSlice(p3, /^APPLICANT.*EMERGENCY CONTACT/i, /^CONNECTED PARTIES/i);
    f.emergencyContactName = ccValueBelow(emergencySection, /^Name:/i);
    var relIndex = ccFindIndex(emergencySection, /^Relationship with applicant:/i);
    var relRow = relIndex >= 0 ? emergencySection[relIndex + 1] : null;
    f.emergencyContactRelationship = relRow ? ccItemsText(relRow, null, 250) : '';
    f.emergencyContactNo = relRow ? ccItemsText(relRow, 250, null) : '';

    f.name = clean(f.name);
    f.ic = digits(f.ic);
    if (f.ic.length !== 12) {
      var icMatch = String(rows.map(rowText).join('\n')).match(/\b\d{6}-\d{2}-\d{4}\b/);
      if (icMatch) f.ic = digits(icMatch[0]);
    }
    f.dependants = integer(f.dependants);
    f.residentialPostcode = f.residentialPostcode.slice(0, 5);
    f.companyPostcode = f.companyPostcode.slice(0, 5);

    result.fields = f;
    result.found = {};
    Object.keys(f).forEach(function (key) {
      var v = f[key];
      result.found[key] = !(v == null || v === '');
    });

    if (!f.name) result.warnings.push('Name not found.');
    if (!f.ic) result.warnings.push('IC number not found.');
    if (!f.employmentStatus) {
      result.warnings.push('Employment status not found - set Nature of Employment manually.');
    } else if (/salaried/i.test(f.employmentStatus) && !f.employmentType) {
      result.warnings.push('Permanent / Contract staff not ticked - set Nature of Employment manually.');
    }
    if (f.dependants == null) {
      result.warnings.push('No. of Dependants not found - set Number of Household manually.');
    }
    if (!f.companyPostcode && !f.companyTown) {
      result.warnings.push('Company address / postcode not found - set Workplace Location manually.');
    }

    result.ok = true;
    return result;
  }

  function parseRows(rows) {
    rows = rows || [];
    var result = {
      ok: false,
      fields: {},
      found: {},
      warnings: [],
      pages: 0,
      rowCount: rows.length
    };

    if (!rows.length) {
      result.warnings.push('The PDF has no readable text - it is a scan. ' +
        'Use the digital form, or run tools/ocr_appform.py and import the case file.');
      return result;
    }

    var all = rows.map(rowText).join('\n');
    if (all.replace(/\s+/g, '').length < 200) {
      result.warnings.push('This PDF is a scanned image with no text layer. The older ' +
        'ERG/08/2026 form is usually a scan - use the digital form, run ' +
        'tools/ocr_appform.py and import the case file, or key the fields in manually.');
      return result;
    }
    var ccTitle = /Credit\s*Card\s*-?\s*i\s+Application\s+Form/i.test(all);
    var isCreditCardForm = ccTitle &&
      /PRODUCT\s+TYPE/i.test(all) &&
      /PERSONAL\s+DETAILS/i.test(all) &&
      /MONTHLY\s+INCOME\s+DETAILS/i.test(all) &&
      /New\s+NRIC\s+No\.?/i.test(all) &&
      /Employment\s+Status\s*:/i.test(all) &&
      /VISA\s+Platinum/i.test(all) &&
      /VISA\s+Signature/i.test(all);
    if (isCreditCardForm) {
      return parseCreditCardRows(rows, result);
    }

    var bmTitle = /Borang\s+Permohonan\s+Kad\s+Kredit\s*-?\s*i/i.test(all) ||
      /Credit\s*Card\s*-?\s*i\s+Application\s+Form\s*\(\s*BM\s*\)/i.test(all);
    var isBmCreditCardForm = bmTitle &&
      /Credit\s*Card\s*-?\s*i\s+Application\s+Form\s*\(\s*BM\s*\)/i.test(all) &&
      /JENIS\s+PRODUK/i.test(all) &&
      /Nama\s+Penuh/i.test(all) &&
      /PENDAPATAN\s+BULANAN\s+PEMOHON/i.test(all) &&
      /No\.\s*K\.P\.\s*Baru/i.test(all) &&
      /Status\s+Pekerjaan/i.test(all) &&
      /Alamat\s+Kediaman/i.test(all) &&
      /VISA\s+Platinum/i.test(all) &&
      /VISA\s+Signature/i.test(all);
    if (isBmCreditCardForm) {
      return parseCreditCardBmRows(rows, result);
    }

    if (ccTitle || bmTitle) {
      result.warnings.push('This PDF looks like a different credit card application form version. ' +
        'Only the Al Rajhi Credit Card-i Application Form (ENG / BM) - Aug 2026 / Ogos 2026 is supported.');
      return result;
    }
    if (!/Personal Financing-i Application|Financing Details/i.test(all)) {
      result.warnings.push('This PDF does not look like a supported Al Rajhi application form.');
      return result;
    }

    result.pages = rows.reduce(function (max, row) {
      return Math.max(max, row.page || 1);
    }, 1);

    var applicant = section(rows,
      /^\s*1\.\s*Applicant|APPLICANT'?S INFORMATION/i,
      /^\s*2\.\s*|APPLICANT'?S HOME ADDRESS/i);
    var employment = section(rows,
      /^\s*4\.\s*Applicant|APPLICANT'?S CURRENT EMPLOYMENT/i,
      /^\s*5\.\s*|APPLICANT'?S PREVIOUS EMPLOYMENT/i);
    var financing = section(rows, /Financing Details|FINANCING PURPOSE/i,
      /For Office Use Only|Sales Person Information|APPLICANT'?S INFORMATION/i);
    var moneyScope = financing.length ? financing : rows;

    function put(key, spec) {
      var value = spec && spec.value ? clean(spec.value) : '';
      if (isBlankValue(value)) value = '';
      result.fields[key] = value;
      result.found[key] = !!value;
    }

    /* Identity - the page header carries name and IC on every page. */
    put('name', field(rows, /^Full Name\s*:?/i));
    put('ic', firstField(rows, [
      /^IC Number\s*:?/i,
      /^New NRIC No\.?\s*\/?\s*Passport No\.?\s*:?/i
    ]));

    /* Section 1 - applicant */
    put('dependants', field(applicant, /^No\. of Dependants\s*:?/i));
    put('maritalStatus', field(applicant, /^Marital Status\s*:?/i));
    put('nationality', field(applicant, /^Nationality\s*:?/i));

    /* Section 1.1 - spouse. An empty occupation means the spouse is not working. */
    var spouse = section(rows,
      /APPLICANT'?S SPOUSE INFORMATION/i,
      /^\s*2\.\s*|APPLICANT'?S HOME ADDRESS/i);
    put('spouseOccupation', field(spouse, /^Occupation\s*:?/i));

    /* Section 4 - current employment (source of the three policy fields) */
    put('employmentStatus', field(employment, /^Employment Status\s*:?/i));
    put('employmentType', field(employment, /^Type of Employment\s*:?/i));
    put('companyName', field(employment, /^Company Name\s*:?/i));
    put('companyAddress', field(employment, /^Company Address\s*:?/i, {
      maxLines: 3, stopRe: /^Post ?code\s*:?/i
    }));
    put('companyPostcode', field(employment, /^Post ?code\s*:?/i));
    put('companyTown', field(employment, /^Town ?\/ ?City\s*:?/i));
    put('companyState', field(employment, /^State\s*:?/i));
    put('country', field(employment, /^Country\s*:?/i));

    /* Financing details */
    put('financingAmount', firstField(moneyScope, [
      /^Financing Amount\s*:?/i,
      /^Financing Limit Requested\s*:?/i
    ]));
    put('tenureMonths', firstField(moneyScope, [/^Tenure of Financing\s*:?/i]));
    put('monthlyIncome', field(moneyScope, /^Monthly Income\s*:?/i));
    put('purpose', field(moneyScope, /^Purpose of Financing\s*:?/i, {
      maxLines: 2, stopRe: /^For Office Use Only/i
    }));

    var f = result.fields;

    f.name = clean(f.name);
    f.ic = digits(f.ic);
    if (f.ic.length !== 12) {
      var icMatch = all.match(/\b\d{6}-\d{2}-\d{4}\b/);
      if (icMatch) f.ic = digits(icMatch[0]);
    }

    f.dependants = integer(f.dependants);
    f.financingAmount = money(f.financingAmount);
    f.tenureMonths = integer(f.tenureMonths);
    f.monthlyIncome = money(f.monthlyIncome);
    f.companyPostcode = digits(f.companyPostcode);
    if (f.companyPostcode.length > 5) f.companyPostcode = f.companyPostcode.slice(0, 5);
    f.companyState = titleCase(f.companyState);
    f.companyTown = titleCase(f.companyTown);
    f.country = titleCase(f.country);

    Object.keys(f).forEach(function (key) {
      if (f[key] === null || f[key] === '') result.found[key] = false;
    });

    /* Application forms: married applicant is treated as having a working spouse. */
    if (/married|kahwin/i.test(String(f.maritalStatus || ''))) {
      f.spouseWorking = 'YES';
      result.found.spouseWorking = true;
    }

    if (!f.name) result.warnings.push('Name not found.');
    if (!f.ic) result.warnings.push('IC number not found.');
    if (!f.employmentStatus && !f.employmentType) {
      result.warnings.push('Employment status / type not found - set Nature of Employment manually.');
    }
    if (f.dependants == null) {
      result.warnings.push('No. of Dependants not found - set Number of Household manually.');
    }
    if (!f.companyPostcode && !f.companyTown) {
      result.warnings.push('Company address / postcode not found - set Workplace Location manually.');
    }

    result.ok = true;
    return result;
  }

  async function extract(file) {
    if (!window.Engine.extractTextRows) {
      throw new Error('PDF library not available.');
    }
    var rows = await window.Engine.extractTextRows(file, { ticks: true, annotations: true });
    var parsed = parseRows(rows);
    parsed.fileName = file && file.name ? file.name : '';
    return parsed;
  }

  Engine.appForm = {
    parseRows: parseRows,
    extract: extract
  };
})();
