/**
 * Hebrew Reader: keeps the vocabulary of all devices in this Google Sheet.
 * The app sends its changes to doPost and gets back what changed elsewhere.
 * How to set it up: see README.md in this folder. Run setup() once, then deploy as a web app.
 *
 * @OnlyCurrentDoc
 */
const APP = 'https://ingoor.github.io/hebrew-reader.html';
const WORDS = 'Words', DAYS = 'Days', CONNECT = 'Connect';
/* Columns up to Status, plus Sentence and Source, may be edited by hand. The hidden ones belong to the script. */
const HEAD = ['Word', 'Translation', 'Note', 'Status', 'Sentence', 'Source', 'Added', 'Level', 'Next review', 'Answers',
  'Key', 'Progress', 'Changed', 'Progress changed', 'Revision', 'Check'];
const SHOWN = 10;
const DAY_HEAD = ['Date', 'Device', 'Answers', 'Correct', 'New words', 'Revision'];
const PROGRESS = ['st', 'p', 'd', 'i', 'e', 'n', 'l', 'x'];

/* ── Requests from the app ── */
function doGet() {
  return ContentService.createTextOutput('This address is used by the Hebrew Reader app. There is nothing to see here.');
}

function doPost(e) {
  let answer;
  try {
    const q = JSON.parse(e.postData.contents), props = PropertiesService.getScriptProperties(), key = props.getProperty('KEY');
    if (!key || q.key !== key) answer = { error: 'key' };
    else {
      const lock = LockService.getScriptLock();
      if (!lock.tryLock(25000)) answer = { error: 'busy' };
      else try { answer = sync(q, props, Date.now()); SpreadsheetApp.flush(); } finally { lock.releaseLock(); }
    }
  } catch (err) {
    console.error(err && err.stack || err);
    answer = { error: 'script', message: String(err && err.message || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(answer)).setMimeType(ContentService.MimeType.JSON);
}

function sync(q, props, now) {
  const book = SpreadsheetApp.getActiveSpreadsheet(), words = tab(book, WORDS), days = tab(book, DAYS);
  const table = readWords(words, now), log = readDays(days);
  const old = Math.max(Number(props.getProperty('REV')) || 0, table.rev, log.rev), rev = old + 1;
  const sent = new Set();

  for (const it of Array.isArray(q.items) ? q.items : []) {
    if (!it || typeof it.k !== 'string' || !it.k || it.k.length > 200) continue;
    sent.add(it.k);
    const row = table.byKey.get(it.k);
    if (row) { if (merge(row, it, now)) row.dirty = true; }
    else if (!it.del && text(it.word)) table.add(fresh(it, now));
  }
  const device = clip(q.dev, 40) || 'unknown';
  for (const d of Array.isArray(q.days) ? q.days : []) {
    if (!Array.isArray(d) || !/^\d{4}-\d\d-\d\d$/.test(d[0])) continue;
    const id = d[0] + '|' + device, n = d.slice(1, 4).map(num), had = log.byId.get(id);
    if (had) { if (had.n.join() !== n.join()) { had.n = n; had.dirty = true; } }
    else { const r = { day: d[0], dev: device, n, rev: 0, dirty: true }; log.byId.set(id, r); log.rows.push(r); }
  }

  const changed = table.rows.some(r => r.dirty) || log.rows.some(r => r.dirty);
  if (changed) {
    writeWords(words, table.rows, rev);
    writeDays(days, log.rows, rev);
    props.setProperty('REV', String(rev));
  }
  const top = changed ? rev : old, uid = props.getProperty('UID');
  /* A device that knows another sheet, or a later state than this one, gets everything */
  const since = q.uid === uid && num(q.since) <= top ? num(q.since) : 0;
  return {
    ok: true, now, uid, rev: top, full: since === 0, url: book.getUrl(),
    items: [...table.byKey.values()].filter(r => r.rev > since || sent.has(r.k)).map(toApp),
    days: log.rows.filter(r => r.dev !== device && r.rev > since).map(r => [r.day, r.dev, ...r.n])
  };
}

/* ── Merging ──
   u   when the word itself was changed, us when its progress was changed (ms).
   From the app: 0 means "from a time before syncing", add means "newly saved on that device". */
function merge(row, it, now) {
  const limit = now + 6e4, iu = Math.min(num(it.u), limit), ius = Math.min(num(it.us), limit), s = progress(it.s);
  if (it.del) {
    if (row.status === 'deleted' || iu <= row.u) return false;
    row.status = 'deleted'; row.s = null; row.u = row.us = iu; return true;
  }
  if (!text(it.word)) return false;
  if (row.status === 'deleted') {
    if ((iu || num(it.added)) <= row.u) return false;
    const u = row.u, n = fresh(it, now);
    for (const f of ['word', 'tr', 'note', 'ctx', 'src', 'status', 'added', 's']) row[f] = n[f];
    row.u = Math.max(iu, u + 1); row.us = Math.max(ius, u + 1); return true;
  }
  let done = false;
  if (iu && !it.add) {
    if (iu > row.u) { Object.assign(row, content(it), { u: iu }); done = true; }
  } else {
    /* Both sides had this word on their own: keep what is here and fill in what is missing */
    const n = content(it);
    for (const f of ['tr', 'note', 'ctx', 'src']) if (!row[f] && n[f]) { row[f] = n[f]; done = true; }
    if (row.word === plain(row.word) && n.word !== plain(n.word)) { row.word = n.word; done = true; }
    if (it.add) { if (row.status === 'archived') { row.status = 'active'; done = true; } }
    else if (row.u <= 1) {
      if (n.status === 'archived' && row.status !== 'archived') { row.status = 'archived'; done = true; }
      if (num(it.added) && num(it.added) < row.added - 999) { row.added = num(it.added); done = true; }
    }
    if (done) row.u++;
  }
  if (ius) { if (ius > row.us) { row.s = s; row.us = ius; done = true; } }
  else if (s && s.n > (row.s ? row.s.n : 0)) { row.s = s; row.us++; done = true; }
  return done;
}

function content(it) {
  return { word: clip(it.word, 200), tr: clip(it.tr), note: clip(it.note), ctx: clip(it.ctx), src: clip(it.src),
    status: it.archived ? 'archived' : 'active' };
}
function fresh(it, now) {
  return Object.assign(content(it), { k: it.k, added: num(it.added) || now, s: progress(it.s),
    u: Math.min(num(it.u), now + 6e4) || 1, us: Math.min(num(it.us), now + 6e4) || 1, rev: 0, dirty: true });
}
function toApp(r) {
  if (r.status === 'deleted') return { k: r.k, del: 1, u: r.u };
  return { k: r.k, word: r.word, tr: r.tr, note: r.note, ctx: r.ctx, src: r.src, archived: r.status === 'archived',
    added: r.added, s: r.s, u: r.u, us: r.us };
}

/* ── Reading and writing the tabs ── */
function readWords(sheet, now) {
  const last = sheet.getLastRow(), rows = [], byKey = new Map();
  const add = r => { rows.push(r); byKey.set(r.k, r); return r; };
  let rev = 0;
  if (last < 2) return { rows, byKey, rev, add };
  const all = sheet.getRange(2, 1, last - 1, HEAD.length).getValues().map((c, i) => {
    const r = { at: i + 2, word: text(c[0]), tr: text(c[1]), note: text(c[2]), status: status(c[3]), ctx: text(c[4]), src: text(c[5]),
      added: ms(c[6]) || now, k: String(c[10]), s: progress(json(c[11])), u: num(c[12]), us: num(c[13]), rev: num(c[14]) };
    rev = Math.max(rev, r.rev);
    r.edited = String(c[15]) !== check(r);
    r.was = r.k;
    if (r.edited && r.word) r.k = plain(r.word);
    return r;
  }).filter(r => r.was || /[א-ת]/.test(r.word));

  const gone = [];
  for (const r of all) {
    if (!r.word) { r.word = r.k = r.was; r.status = 'deleted'; } /* the word was cleared by hand */
    const had = byKey.get(r.k);
    if (had && !(had.status === 'deleted' && r.status !== 'deleted')) {
      /* The same word stands in the sheet twice: the first one counts */
      if (r.was && r.was !== r.k) gone.push(r);
      continue;
    }
    byKey.set(r.k, r);
  }
  for (const r of byKey.values()) {
    rows.push(r);
    if (!r.edited) continue;
    r.dirty = true; r.u = Math.max(now, r.u + 1); if (!r.us) r.us = 1;
    if (r.status === 'deleted') r.s = null;
    if (r.was && r.was !== r.k) gone.push({ was: r.was });
  }
  /* A word that was rewritten by hand: its old form has to leave the devices */
  for (const g of gone) {
    if (byKey.has(g.was)) continue;
    const r = { word: g.was, tr: '', note: '', status: 'deleted', ctx: '', src: '', added: now, k: g.was, s: null, u: now, us: now, rev: 0, dirty: true };
    if (g.at) r.at = g.at;
    add(r);
  }
  return { rows, byKey, rev, add };
}

function writeWords(sheet, rows, rev) {
  const out = rows.filter(r => r.dirty).map(r => {
    r.rev = rev;
    return { at: r.at, cells: [lit(r.word), lit(r.tr), lit(r.note), r.status, lit(r.ctx), lit(r.src), new Date(r.added), level(r.s),
      r.s && r.status !== 'deleted' ? new Date(r.s.d) : '', r.s ? r.s.n : '', lit(r.k), r.s ? lit(JSON.stringify(r.s)) : '', r.u, r.us, rev, check(r)] };
  });
  write(sheet, out, HEAD.length);
}

function readDays(sheet) {
  const last = sheet.getLastRow(), rows = [], byId = new Map();
  let rev = 0;
  if (last > 1) sheet.getRange(2, 1, last - 1, DAY_HEAD.length).getValues().forEach((c, i) => {
    const r = { at: i + 2, day: text(c[0]).slice(0, 10), dev: text(c[1]), n: c.slice(2, 5).map(num), rev: num(c[5]) }, id = r.day + '|' + r.dev;
    if (!/^\d{4}-\d\d-\d\d$/.test(r.day) || byId.has(id)) return;
    rev = Math.max(rev, r.rev); byId.set(id, r); rows.push(r);
  });
  return { rows, byId, rev };
}
function writeDays(sheet, rows, rev) {
  write(sheet, rows.filter(r => r.dirty).map(r => { r.rev = rev; return { at: r.at, cells: [lit(r.day), lit(r.dev), ...r.n, rev] }; }), DAY_HEAD.length);
}

/* Writes changed rows in place and new ones at the end, neighbouring rows in one go */
function write(sheet, out, width) {
  const old = out.filter(r => r.at).sort((a, b) => a.at - b.at), add = out.filter(r => !r.at);
  for (let i = 0; i < old.length;) {
    let j = i + 1; while (j < old.length && old[j].at === old[j - 1].at + 1) j++;
    sheet.getRange(old[i].at, 1, j - i, width).setValues(old.slice(i, j).map(r => r.cells)); i = j;
  }
  if (!add.length) return;
  const from = sheet.getLastRow() + 1, short = from + add.length - 1 - sheet.getMaxRows();
  if (short > 0) sheet.insertRowsAfter(sheet.getMaxRows(), short + 200);
  sheet.getRange(from, 1, add.length, width).setValues(add.map(r => r.cells));
}

/* ── Small helpers ── */
function plain(s) { return s.replace(/[\u0591-\u05C7]/g, ''); }
function num(x) { const n = Number(x); return isFinite(n) && n > 0 ? n : 0; }
function text(x) { return x == null ? '' : x instanceof Date ? Utilities.formatDate(x, SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone(), 'yyyy-MM-dd') : String(x).replace(/\r\n?/g, '\n').trim(); }
function clip(x, n) { return text(x).slice(0, n || 2000).trim(); }
/* The leading apostrophe makes Sheets keep the text as it is, so that it never turns into a formula, number or date */
function lit(s) { return s ? "'" + s : ''; }
function ms(x) { return x instanceof Date ? x.getTime() : num(new Date(x || NaN).getTime()); }
function json(x) { try { return JSON.parse(x); } catch (e) { return null; } }
function status(x) { const s = text(x).toLowerCase(); return s === 'archived' || s === 'deleted' ? s : 'active'; }
function progress(s) {
  if (!s || !PROGRESS.slice(0, 7).every(f => typeof s[f] === 'number' && isFinite(s[f]))) return null;
  const o = {}; for (const f of PROGRESS) o[f] = Number(s[f]) || 0; return o;
}
function level(s) { return !s ? 'New' : s.st === 0 ? 'Learning' : s.i < 21 ? 'Reviewing' : 'Learned'; }
/* A fingerprint of the columns that may be edited by hand. When it no longer fits, somebody edited the row. */
function check(r) {
  const s = [r.word, r.tr, r.note, r.status, r.ctx, r.src].join('\u0001');
  let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0;
  return 'c' + h.toString(36) + '_' + s.length;
}
function tab(book, name) {
  const s = book.getSheetByName(name);
  if (!s) throw new Error('The tab "' + name + '" is missing. Run setup again.');
  return s;
}

/* ── Run once: prepares the tabs and makes the secret key. Running it again changes nothing that is already there. ── */
function setup() {
  const book = SpreadsheetApp.getActiveSpreadsheet(), props = PropertiesService.getScriptProperties();
  if (!props.getProperty('KEY')) props.setProperty('KEY', secret());
  if (!props.getProperty('UID')) props.setProperty('UID', Utilities.getUuid());

  const words = book.getSheetByName(WORDS) || book.insertSheet(WORDS, 0);
  words.getRange(1, 1, 1, HEAD.length).setValues([HEAD]).setFontWeight('bold');
  words.setFrozenRows(1);
  const n = words.getMaxRows() - 1;
  for (const c of [1, 2, 3, 4, 5, 6, 11, 12, 16]) words.getRange(2, c, n, 1).setNumberFormat('@');
  for (const c of [7, 9]) words.getRange(2, c, n, 1).setNumberFormat('yyyy-mm-dd');
  for (const c of [13, 14, 15]) words.getRange(2, c, n, 1).setNumberFormat('0');
  for (const c of [1, 5]) words.getRange(2, c, n, 1).setHorizontalAlignment('right');
  words.getRange(2, 4, n, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['active', 'archived', 'deleted'], true).build());
  [140, 200, 180, 90, 320, 180, 100, 100, 100, 80].forEach((w, i) => words.setColumnWidth(i + 1, w));
  words.hideColumns(SHOWN + 1, HEAD.length - SHOWN);
  if (!words.getProtections(SpreadsheetApp.ProtectionType.RANGE).length)
    words.getRange(1, 7, words.getMaxRows(), HEAD.length - 6).protect().setDescription('Filled in by the Hebrew Reader').setWarningOnly(true);

  const days = book.getSheetByName(DAYS) || book.insertSheet(DAYS, 1);
  days.getRange(1, 1, 1, DAY_HEAD.length).setValues([DAY_HEAD]).setFontWeight('bold');
  days.setFrozenRows(1);
  days.getRange(2, 1, days.getMaxRows() - 1, 2).setNumberFormat('@');
  days.hideColumns(6);
  if (!days.getProtections(SpreadsheetApp.ProtectionType.SHEET).length)
    days.protect().setDescription('Filled in by the Hebrew Reader').setWarningOnly(true);

  showConnect(book, props);
}

/* Run this if the link got into the wrong hands: the old link stops working, and every device has to connect again. */
function newKey() {
  const props = PropertiesService.getScriptProperties();
  props.setProperty('KEY', secret());
  showConnect(SpreadsheetApp.getActiveSpreadsheet(), props);
}
function secret() { return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').slice(0, 40); }
function showConnect(book, props) {
  const s = book.getSheetByName(CONNECT) || book.insertSheet(CONNECT, 2);
  s.setColumnWidth(1, 220); s.setColumnWidth(2, 720);
  s.getRange('A1:A4').setValues([['Connect a device'], ['1. Web app address'], ['2. Secret key'], ['3. Link for your devices']]);
  s.getRange('A1').setFontWeight('bold');
  s.getRange('B1').setValue('Paste the web app address in B2. Then open this sheet on each device and tap the link in B4. Keep the link private.');
  s.getRange('B3').setValue("'" + props.getProperty('KEY'));
  s.getRange('B4').setFormula('=IFERROR(HYPERLINK("' + APP + '#sync="&REGEXEXTRACT(B2,"/s/([A-Za-z0-9_-]+)")&"."&B3),"Paste the web app address in B2 first")');
  s.getRange('B1:B4').setWrap(true);
}
