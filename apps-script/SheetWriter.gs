/**
 * Marketing Report OS — Sheet Writer
 *
 * Web App gắn vào Google Sheet quản lý tổng. Dashboard gọi vào đây để ghi file export thô
 * (Facebook, TikTok, YouTube, Organic) vào đúng tab. Cách cài: xem apps-script/README.md.
 *
 * Bảo mật: mọi yêu cầu phải kèm token trùng với Script Property WRITE_TOKEN.
 * An toàn dữ liệu: trước mỗi lần ghi, tab cũ được sao lưu thành "_bak_<tên tab>" (ẩn).
 */

var ALLOWED_TABS = [
  'Facebook_Ads', 'TikTok_Ads', 'YouTube_Ads', 'Organic_Orders',
  'TikTok_Live', 'TikTok_Orders', 'TikTok_Finance'
];

function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var expected = PropertiesService.getScriptProperties().getProperty('WRITE_TOKEN');
    if (!expected || body.token !== expected) return json_({ ok: false, message: 'Token không hợp lệ.' });

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    if (body.action === 'info') {
      return json_({
        ok: true,
        spreadsheetId: ss.getId(),
        name: ss.getName(),
        tabs: ss.getSheets().map(function (s) { return s.getName(); })
      });
    }

    var tab = String(body.tab || '');
    if (ALLOWED_TABS.indexOf(tab) < 0) return json_({ ok: false, message: 'Tab không được phép ghi: ' + tab });

    if (body.action === 'read') return json_({ ok: true, values: readTab_(ss, tab) });
    if (body.action === 'write') {
      var lock = LockService.getScriptLock();
      lock.waitLock(30000);
      try {
        return json_(writeTab_(ss, tab, body.values || []));
      } finally {
        lock.releaseLock();
      }
    }
    return json_({ ok: false, message: 'Action không hỗ trợ: ' + body.action });
  } catch (err) {
    return json_({ ok: false, message: String(err && err.message || err) });
  }
}

/** Đọc tab thành mảng chuỗi, giữ đúng giá trị gốc (ngày → yyyy-MM-dd, % → "x%"). */
function readTab_(ss, tab) {
  var sh = ss.getSheetByName(tab);
  if (!sh || sh.getLastRow() === 0) return [];
  var range = sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn());
  var raw = range.getValues();
  var formats = range.getNumberFormats();
  var tz = ss.getSpreadsheetTimeZone();
  return raw.map(function (row, r) {
    return row.map(function (v, c) {
      if (v === null || v === '') return '';
      if (Object.prototype.toString.call(v) === '[object Date]') {
        var hasTime = v.getHours() || v.getMinutes() || v.getSeconds();
        return Utilities.formatDate(v, tz, hasTime ? 'yyyy-MM-dd HH:mm:ss' : 'yyyy-MM-dd');
      }
      if (typeof v === 'number') {
        if (String(formats[r][c]).indexOf('%') >= 0) return String(Math.round(v * 1e8) / 1e6) + '%';
        return String(v);
      }
      return String(v);
    });
  });
}

/** Ghi đè tab bằng dữ liệu dạng văn bản thuần (không để Sheets tự đổi kiểu số/ngày). */
function writeTab_(ss, tab, values) {
  if (!values.length) return { ok: false, message: 'Không có dữ liệu để ghi.' };
  var width = values.reduce(function (m, r) { return Math.max(m, r.length); }, 0);
  var rows = values.map(function (r) {
    var out = [];
    for (var i = 0; i < width; i++) out.push(r[i] == null ? '' : String(r[i]));
    return out;
  });

  var sh = ss.getSheetByName(tab);
  var backupName = '_bak_' + tab;
  if (sh) {
    var oldBak = ss.getSheetByName(backupName);
    if (oldBak) ss.deleteSheet(oldBak);
    var bak = sh.copyTo(ss).setName(backupName);
    bak.hideSheet();
  } else {
    sh = ss.insertSheet(tab);
  }

  sh.clear();
  if (sh.getMaxColumns() < width) sh.insertColumnsAfter(sh.getMaxColumns(), width - sh.getMaxColumns());
  if (sh.getMaxRows() < rows.length) sh.insertRowsAfter(sh.getMaxRows(), rows.length - sh.getMaxRows());
  var target = sh.getRange(1, 1, rows.length, width);
  target.setNumberFormat('@');
  target.setValues(rows);
  SpreadsheetApp.flush();
  return { ok: true, rows: rows.length, backupTab: backupName };
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
