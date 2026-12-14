/**
 * Sunset visitor sign-in receiver (Google Apps Script web app).
 *
 * Replaces the Power Automate flow "Sunset Visitor Sign-In Webhook". The GitHub Pages kiosk
 * (sunsetindustriesengineering/sunset-visitor-kiosk) POSTs each sign-in as JSON; this script appends
 * it to the VisitorLog sheet, in the same columns as the October export, and emails a copy.
 *
 * Script properties (Project Settings > Script properties):
 *   KIOSK_TOKEN  - the value in the kiosk's CONFIG.KIOSK_TOKEN; posts without it are refused
 *   NOTIFY_TO    - optional address(es) for the "Visitor sign-in: name (company)" email
 *
 * Deploy: Deploy > New deployment > Web app; Execute as: Me; Who has access: Anyone.
 */

var SHEET_NAME = 'VisitorLog';
// kiosk field -> sheet column, in the order of 3.10.4_VisitorLogExport_2026-10-21
var FIELDS = [
  ['submittedAt', 'Submitted At'], ['visitType', 'Visit Type'], ['visitorName', 'Visitor Name'],
  ['company', 'Company'], ['purpose', 'Purpose'], ['dateOfVisit', 'Date of Visit'], ['timeIn', 'Time In'],
  ['timeOutEst', 'Time Out (Est.)'], ['timeOut', 'Time Out'], ['visitorAck', 'Visitor Acknowledgment'], ['visitorSig', 'Visitor Signature'],
  ['escortName', 'Escort Name'], ['usPersonSelfDecl', 'US Person Self-Decl'], ['briefingAck', 'Briefing Ack'],
  ['mgmtVerifiedId', 'Mgmt Verified ID'], ['areasAuthorized', 'Areas Authorized'], ['authStartDate', 'Auth Start Date'],
  ['authStartTime', 'Auth Start Time'], ['authEndDate', 'Auth End Date'], ['authEndTime', 'Auth End Time'],
  ['mgmtAuthName', 'Mgmt Auth Name'], ['authDate', 'Auth Date'], ['mgmtAuthSig', 'Mgmt Auth Signature'],
  ['notes', 'Notes'], ['source', 'Source']
];
var HEADERS = ['ID'].concat(FIELDS.map(function (f) { return f[1]; })).concat(['Received At']);
var MAX_LEN = 500;
var SENDER_NAME = 'Sunset Visitor Log';  // display name on the emails; replies go to NOTIFY_TO

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    var data = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var props = PropertiesService.getScriptProperties();
    var token = props.getProperty('KIOSK_TOKEN');
    if (!token || data.token !== token) return reply_({ ok: false, error: 'unauthorised' });
    lock.waitLock(10000);
    var sheet = sheet_();
    if (data.action === 'signout') return reply_(signOut_(sheet, data));
    if (!data.visitorName) return reply_({ ok: false, error: 'no visitor name' });

    var id = clean_(data.visitId) || Utilities.getUuid().slice(0, 8);
    if (findRow_(sheet, id)) return reply_({ ok: true, id: id, duplicate: true });  // a resent queued entry
    var row = [id].concat(FIELDS.map(function (f) { return clean_(data[f[0]]); })).concat([new Date()]);
    sheet.appendRow(row);
    lock.releaseLock();

    notify_(props.getProperty('NOTIFY_TO'), data);
    return reply_({ ok: true, id: id });
  } catch (err) {
    return reply_({ ok: false, error: String(err) });
  } finally {
    try { lock.releaseLock(); } catch (ignore) {}
  }
}

/**
 * Run once from the editor (Run > setup). Creates the VisitorLog sheet and the kiosk key, removes the
 * empty default Sheet1, and logs the key for CONFIG.KIOSK_TOKEN in index.html. Safe to run again.
 */
function setup() {
  var props = PropertiesService.getScriptProperties();
  var key = props.getProperty('KIOSK_TOKEN');
  if (!key) { key = Utilities.getUuid().replace(/-/g, ''); props.setProperty('KIOSK_TOKEN', key); }
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  sheet_();
  var s1 = ss.getSheetByName('Sheet1');
  if (s1 && s1.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(s1);
  Logger.log('KIOSK_TOKEN: ' + key);
}

/** Health check: opening the web app URL in a browser shows {"ok":true}. */
function doGet() {
  return reply_({ ok: true });
}

/** Not used by the kiosk since 2026-12-14 (sign-out removed); kept for any old queued sign-out. Writes the actual Time Out on the visit's row (found by its ID). */
function signOut_(sheet, data) {
  var r = findRow_(sheet, String(data.visitId || ''));
  if (!r) return { ok: false, error: 'visit not found' };
  var col = HEADERS.indexOf('Time Out') + 1;
  sheet.getRange(r, col).setValue(clean_(data.timeOut));
  return { ok: true, id: data.visitId };
}

function findRow_(sheet, id) {
  if (!id || sheet.getLastRow() < 2) return 0;
  var ids = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues();
  for (var i = ids.length - 1; i >= 0; i--) if (String(ids[i][0]) === id) return i + 2;
  return 0;
}

function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
  if (sh.getLastRow() === 0) {
    sh.appendRow(HEADERS);
    sh.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

/** Trim, cap length, and stop a typed value being read as a formula (=, +, -, @). */
function clean_(v) {
  var s = String(v == null ? '' : v).trim().slice(0, MAX_LEN);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function notify_(to, d) {
  if (!to) return;
  var co = d.company ? ' (' + clean_(d.company) + ')' : '';
  var body = FIELDS.filter(function (f) { return d[f[0]]; })
    .map(function (f) { return f[1] + ': ' + clean_(d[f[0]]); }).join('\n');
  MailApp.sendEmail(to, 'Visitor sign-in: ' + clean_(d.visitorName) + co, body, { name: SENDER_NAME, replyTo: to });
}

/**
 * Weekly health check. Add a time-driven trigger (Triggers > Add Trigger > weeklyDigest > Week timer >
 * Monday > 7am to 8am). Emails NOTIFY_TO the week's count; a week with no sign-ins means check the kiosk.
 */
function weeklyDigest() {
  var to = PropertiesService.getScriptProperties().getProperty('NOTIFY_TO');
  if (!to) return;
  var sheet = sheet_(), last = sheet.getLastRow();
  var since = new Date(Date.now() - 7 * 24 * 3600 * 1000), n = 0;
  if (last >= 2) {
    var rows = sheet.getRange(2, 1, last - 1, HEADERS.length).getValues();
    var rc = HEADERS.indexOf('Received At');
    rows.forEach(function (r) {
      if (r[rc] instanceof Date && r[rc] >= since) n++;
    });
  }
  var subject = n ? 'Visitor log: ' + n + ' sign-in' + (n === 1 ? '' : 's') + ' last week'
                  : 'Check the visitor kiosk: no sign-ins last week';
  var url = SpreadsheetApp.getActiveSpreadsheet().getUrl();
  var body = (n ? n + ' sign-in' + (n === 1 ? '' : 's') + ' in the last 7 days.'
                : 'No sign-ins reached the visitor log in the last 7 days. Check the kiosk footer for a queued count.')
             + String.fromCharCode(10) + url;
  MailApp.sendEmail(to, subject, body, { name: SENDER_NAME, replyTo: to });
}

function reply_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
