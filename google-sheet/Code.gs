/**
 * Hebrew Reader: keeps the vocabulary and the list of recent texts of all devices in this Google Sheet,
 * and the texts and books themselves in a folder in Google Drive.
 * The app sends its changes to doPost and gets back what changed elsewhere.
 * The permissions are listed in appsscript.json. For Drive it is only "files made by this script".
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
/* One row for each recent text. The hidden column Data holds everything the script needs, the others are for reading. */
const TEXTS = 'Texts', FOLDER = 'Hebrew Reader texts', TEXT_MAX = 20, REMOVED_MAX = 200, PART = 4 * 1024 * 1024;
const TEXT_HEAD = ['Title', 'Kind', 'Source', 'Position', 'Last read', 'Device', 'File', 'Status', 'ID', 'Data'];
const KINDS = { epub: 'EPUB', pdf: 'PDF', url: 'Web page', paste: 'Text' };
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
    else if (q.op === 'put') answer = putFile(q, props);
    else if (q.op === 'get') answer = getFile(q, props);
    else answer = locked(() => sync(q, props, Date.now()));
  } catch (err) {
    console.error(err && err.stack || err);
    answer = { error: 'script', message: String(err && err.message || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(answer)).setMimeType(ContentService.MimeType.JSON);
}

function locked(work) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return { error: 'busy' };
  try { const answer = work(); SpreadsheetApp.flush(); return answer; } finally { lock.releaseLock(); }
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
  /* A problem with the texts must not stop the vocabulary */
  let texts;
  if (q.texts) try { texts = syncTexts(book, q.texts, device, !since, props, now); }
  catch (err) { console.error(err && err.stack || err); texts = { error: String(err && err.message || err) }; }
  return {
    texts, ok: true, now, uid, rev: top, full: since === 0, url: book.getUrl(),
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

/* ── Recent texts and files ──
   A row: kind, name, title, n (number of sections), at (opened), i and f (section and place in it), pu (when read there),
   dev and pdev (devices of at and pu), front (page of headlines, has no file), file and fc (Drive file and its version), del (removed at). */
function syncTexts(book, t, device, all, props, now) {
  const sheet = textTab(book), table = readTexts(sheet), limit = now + 6e4, other = {}, trash = [], sent = Array.isArray(t.items) ? t.items : [];
  let rows = table.rows, hit = false;
  const at = new Map(rows.map(r => [r.id, r]));
  for (const id in t.del || {}) {
    const r = at.get(id), u = Math.min(num(t.del[id]), limit);
    if (!r || r.del || u <= lastRead(r)) continue;
    if (r.file) trash.push(r.file);
    r.del = u; r.file = ''; r.fc = 0; hit = true;
  }
  for (const it of sent) {
    if (!it || typeof it.id !== 'string' || !it.id || it.id.length > 3000 || !Object.keys(KINDS).includes(it.kind)) continue;
    const n = { id: it.id, kind: it.kind, name: clip(it.name, 3000), title: clip(it.title, 300), n: num(it.n), at: Math.min(num(it.at), limit),
      i: num(it.i), f: num(it.f), pu: Math.min(num(it.pu), limit), dev: device, pdev: device, front: !!it.front, file: '', fc: 0, del: 0 };
    let r = at.get(n.id);
    if (r && r.del) { if (lastRead(n) <= r.del) continue; Object.assign(r, n); hit = true; continue; }
    if (!r) { rows.push(n); at.set(n.id, n); hit = true; continue; }
    if (n.at > r.at) { for (const f of ['title', 'n', 'at', 'dev', 'front']) r[f] = n[f]; hit = true; }
    if (n.pu > r.pu) {
      /* This device did not know yet that the text was read elsewhere: tell it where */
      if (r.pu > num(it.bp) && r.pdev !== device && (r.i !== n.i || Math.abs(r.f - n.f) > .002)) other[r.id] = { i: r.i, f: r.f };
      for (const f of ['i', 'f', 'pu', 'pdev']) r[f] = n[f]; hit = true;
    }
  }
  const live = rows.filter(r => !r.del).sort((a, b) => lastRead(b) - lastRead(a));
  for (const r of live.splice(TEXT_MAX)) { if (r.file) trash.push(r.file); hit = true; }
  const gone = rows.filter(r => r.del).sort((a, b) => b.del - a.del).slice(0, REMOVED_MAX);
  let rev = num(props.getProperty('TREV'));
  if (hit) { writeTexts(sheet, [...live, ...gone], table.count); props.setProperty('TREV', String(++rev)); }
  trash.forEach(trashFile);
  const had = props.getProperty('FOLDER');
  return { rev, other, folder: had ? 'https://drive.google.com/drive/folders/' + had : '',
    items: all || hit || sent.length || num(t.rev) !== rev ? live.map(({ file, del, ...r }) => r) : null,
    del: Object.fromEntries(gone.map(r => [r.id, r.del])) };
}
function lastRead(r) { return Math.max(r.at, r.pu); }

function readTexts(sheet) {
  const count = Math.max(0, sheet.getLastRow() - 1), rows = [], ids = new Set();
  if (count) for (const c of sheet.getRange(2, 1, count, TEXT_HEAD.length).getValues()) {
    const r = json(c[9]); if (!r || !r.id || ids.has(r.id)) continue;
    ids.add(r.id); rows.push(r);
  }
  return { rows, count };
}
function writeTexts(sheet, rows, before) {
  const out = rows.map(r => [lit(r.title || r.name), KINDS[r.kind], lit(r.name), r.n > 1 ? lit((r.i + 1) + ' of ' + r.n) : '', new Date(lastRead(r)),
    lit(r.pu > r.at ? r.pdev : r.dev), r.file ? 'https://drive.google.com/file/d/' + r.file + '/view' : '', r.del ? 'removed' : 'active', lit(r.id), lit(JSON.stringify(r))]);
  while (out.length < before) out.push(TEXT_HEAD.map(() => ''));
  if (!out.length) return;
  const short = out.length + 1 - sheet.getMaxRows();
  if (short > 0) sheet.insertRowsAfter(sheet.getMaxRows(), short + 200);
  sheet.getRange(2, 1, out.length, TEXT_HEAD.length).setValues(out);
}
function textTab(book) {
  const had = book.getSheetByName(TEXTS); if (had) return had;
  const s = book.insertSheet(TEXTS, 1), n = s.getMaxRows() - 1;
  s.getRange(1, 1, 1, TEXT_HEAD.length).setValues([TEXT_HEAD]).setFontWeight('bold');
  s.setFrozenRows(1);
  for (const c of [1, 2, 3, 4, 6, 8, 9, 10]) s.getRange(2, c, n, 1).setNumberFormat('@');
  s.getRange(2, 5, n, 1).setNumberFormat('yyyy-mm-dd hh:mm');
  [320, 90, 260, 90, 130, 130, 260, 80].forEach((w, i) => s.setColumnWidth(i + 1, w));
  s.hideColumns(9, 2);
  s.protect().setDescription('Filled in by the Hebrew Reader').setWarningOnly(true);
  return s;
}

/* ── The texts themselves, in Google Drive ──
   They travel in parts, because a request may not become too large. An upload stays open for six hours. */
function putFile(q, props) {
  const cache = CacheService.getScriptCache(), bytes = Utilities.base64Decode(q.data);
  let up = q.token ? json(cache.get('up' + q.token)) : null, token = q.token;
  if (token && !up) return { error: 'restart' };
  if (!up) {
    const row = locked(() => ({ row: findText(q.id) }));
    if (row.error) return row;
    if (!row.row) return { ok: true, unknown: 1 };
    if (hasFile(row.row, num(q.fc))) return { ok: true, done: 1, fc: row.row.fc };
    const size = num(q.size);
    if (!size) throw new Error('The file is empty.');
    const r = drive('upload/drive/v3/files?uploadType=resumable&fields=id', { method: 'post', contentType: 'application/json',
      headers: { 'X-Upload-Content-Type': text(q.type) || 'application/octet-stream', 'X-Upload-Content-Length': String(size) },
      payload: JSON.stringify({ name: clip(q.name, 200) || 'Text', parents: [folder(props)] }) });
    const h = r.getAllHeaders(), uri = h.Location || h.location;
    if (r.getResponseCode() !== 200 || !uri) throw new Error(driveError(r));
    up = { uri, id: q.id, fc: num(q.fc), size }; token = Utilities.getUuid();
    cache.put('up' + token, JSON.stringify(up), 21600);
  }
  const from = num(q.from), r = UrlFetchApp.fetch(up.uri, { method: 'put', payload: bytes, contentType: 'application/octet-stream', followRedirects: false,
    muteHttpExceptions: true, headers: { 'Content-Range': 'bytes ' + from + '-' + (from + bytes.length - 1) + '/' + up.size } });
  const code = r.getResponseCode();
  if (code === 308) return { ok: true, token };
  if (code !== 200 && code !== 201) { cache.remove('up' + token); throw new Error(driveError(r)); }
  cache.remove('up' + token);
  const file = json(r.getContentText()).id;
  let old = file; /* what is left over: the version before, or this one when another device was faster */
  const answer = locked(() => {
    const row = findText(up.id);
    if (!row) return { ok: true, unknown: 1 };
    if (!hasFile(row, up.fc)) { old = row.file; row.file = file; row.fc = up.fc; saveText(row, props); }
    return { ok: true, done: 1, fc: row.fc };
  });
  if (old) trashFile(old);
  return answer;
}

function getFile(q, props) {
  const found = locked(() => ({ row: findText(q.id) })), row = found.row;
  if (found.error) return found;
  if (!row || !row.file) return { ok: true, gone: 1 };
  const from = num(q.from), url = 'drive/v3/files/' + row.file;
  if (!from) {
    const r = drive(url + '?fields=trashed'), code = r.getResponseCode();
    if (code === 404 || code === 200 && json(r.getContentText()).trashed) {
      /* Somebody deleted the file in Drive: a device that still has the text sends it again */
      locked(() => { const now = findText(q.id); if (now && now.file === row.file) { now.file = ''; now.fc = 0; saveText(now, props); } return {}; });
      return { ok: true, gone: 1 };
    }
  }
  const r = drive(url + '?alt=media', { headers: { Range: 'bytes=' + from + '-' + (from + PART - 1) } }), h = r.getAllHeaders();
  if (r.getResponseCode() !== 206 && r.getResponseCode() !== 200) throw new Error(driveError(r));
  const bytes = r.getContent(), range = String(h['Content-Range'] || h['content-range'] || '');
  return { ok: true, fc: row.fc, size: num(range.split('/')[1]) || bytes.length, data: Utilities.base64Encode(bytes) };
}

/* Books and pasted texts never change, a web page can be fetched again */
function hasFile(row, fc) { return !!row.file && (row.kind !== 'url' || row.fc >= fc); }
function findText(id) { return readTexts(textTab(SpreadsheetApp.getActiveSpreadsheet())).rows.find(r => r.id === id && !r.del); }
function saveText(row, props) {
  const sheet = textTab(SpreadsheetApp.getActiveSpreadsheet()), table = readTexts(sheet);
  writeTexts(sheet, table.rows.map(r => r.id === row.id ? row : r), table.count);
  props.setProperty('TREV', String(num(props.getProperty('TREV')) + 1));
}
function drive(path, o) {
  return UrlFetchApp.fetch('https://www.googleapis.com/' + path, Object.assign({ muteHttpExceptions: true }, o,
    { headers: Object.assign({ Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, o && o.headers) }));
}
function driveError(r) {
  const e = json(r.getContentText());
  return 'Google Drive answered ' + r.getResponseCode() + (e && e.error && e.error.message ? ': ' + e.error.message : '');
}
function trashFile(id) {
  try { drive('drive/v3/files/' + id, { method: 'patch', contentType: 'application/json', payload: '{"trashed":true}' }); } catch (err) { console.warn(err); }
}
function folder(props) {
  const had = props.getProperty('FOLDER');
  if (had) {
    const r = drive('drive/v3/files/' + had + '?fields=trashed'), code = r.getResponseCode();
    if (code === 200 && !json(r.getContentText()).trashed) return had;
    if (code !== 200 && code !== 404) throw new Error(driveError(r));
  }
  const r = drive('drive/v3/files?fields=id', { method: 'post', contentType: 'application/json',
    payload: JSON.stringify({ name: FOLDER, mimeType: 'application/vnd.google-apps.folder' }) });
  if (r.getResponseCode() !== 200) throw new Error(driveError(r));
  const id = json(r.getContentText()).id;
  props.setProperty('FOLDER', id);
  return id;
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

  textTab(book);
  folder(props);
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
  const s = book.getSheetByName(CONNECT) || book.insertSheet(CONNECT, 3);
  s.setColumnWidth(1, 220); s.setColumnWidth(2, 720);
  s.getRange('A1:A4').setValues([['Connect a device'], ['1. Web app address'], ['2. Secret key'], ['3. Link for your devices']]);
  s.getRange('A1').setFontWeight('bold');
  s.getRange('B1').setValue('Paste the web app address in B2. Then open this sheet on each device and tap the link in B4. Keep the link private.');
  s.getRange('B3').setValue("'" + props.getProperty('KEY'));
  s.getRange('B4').setFormula('=IFERROR(HYPERLINK("' + APP + '#sync="&REGEXEXTRACT(B2,"/s/([A-Za-z0-9_-]+)")&"."&B3),"Paste the web app address in B2 first")');
  s.getRange('B1:B4').setWrap(true);
}
