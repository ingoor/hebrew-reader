This is a handoff from an earlier chat. Check it against the files in this folder, then confirm the next step with me before changing anything.

Last updated: 28 Dec 2026. Live app: https://ingoor.github.io/hebrew-reader.html

## GOAL

A standalone web app for learning to read Hebrew: open a Hebrew EPUB, PDF, web address or pasted text, see English translations, hear words and sentences spoken in Hebrew, build a vocabulary list, train it, and keep it in step on all devices. One self-contained HTML file, opened in Chrome on a PC and on Android. The main device is an Onyx Boox Tab X C (colour e-ink, Android) with a pen.

## DECISIONS (and why)

- **One HTML file** without a build step. It was opened locally at first; since 25 Dec 2026 it is hosted on GitHub Pages and can be installed as an app.
- **Online translation**, not an offline dictionary: best coverage. Google's free web endpoint first, MyMemory as fallback.
- **Vocabulary in browser storage plus export/import JSON backup.** Since 27 Dec 2026 it can also be synced between devices through a Google Sheet. A private Apps Script link was chosen over Google sign-in: free, no Google Cloud setup, no repeated sign-in on the Boox. Learning progress and daily answers are shared too.
- **Recent texts and files are synced too** (28 Dec 2026). Ingo chose a private folder in Google Drive for the texts and books, over cells in the sheet or syncing only the list; and that removing an item removes it on all devices. The script asks Google only for files it made itself (`drive.file`), not for the whole Drive. That is why it calls Drive by its web address instead of `DriveApp`, which always asks for everything.
- **The most recent reading position counts.** A text that is open and untouched moves there by itself; while somebody is reading, the other place is offered with a button. A newer text from another device is offered, never opened by itself.
- **Scrolling is continuous** and carries on into the next section; Previous/Next also kept.
- **Vocabulary panel**: side panel on PC, split screen on Android (reader above, vocabulary below).
- **Archived words** are shown dimmed with a Restore button; hidden by default.
- **Delete** a word for good, with a confirmation step.
- **PDFs are reflowed text** (layout and images dropped), one section per page. Scanned pages go through OCR (Tesseract.js), accepting the large download and slower speed.
- **Web pages go through Jina Reader in HTML mode** (`X-Return-Format: html`) and Mozilla Readability picks the main article. An earlier Markdown version of this was rejected because it lost the page structure. Main article only. If Jina refuses (a 403 was seen on ynet.co.il from the Boox, not reproducible on the PC), microlink.io is tried next.
- **Front pages are shown as headlines**, each with an "Open article" button; the article then has "Back to headlines". Readability alone dropped nearly all headlines on ynet's front page.
- **Pasted text keeps its formatting** (headings, lists, tables).
- **Selecting sentences** uses the phone's own long-press selection on Android (not a custom sentence mode).
- **Copy mode is a button in the toolbar** (Ingo's choice, 27 Dec 2026). Selecting still reads and translates at once; only while copy mode is on does it copy in silence. A small menu after each selection was built first and not chosen, because it costs an extra tap per translation. Copy mode is always off after a restart.
- **Tapping a word on Android** reads it aloud and opens a popup with the translation and an "Add to vocabulary" button, because hover and right-click do not exist there.
- **A pen behaves like a finger for tapping** (popup with "Add to vocabulary"), but drawing it across the text selects whole words instead of scrolling. A pen started in the page margin still scrolls. Done with touch events that take over the move, because Chrome on Android scrolls on a pen drag.
- **Screen direction** uses the browser's orientation lock. The installed app may lock directly; a browser tab needs full screen, so the app enters it, and leaving full screen returns to Auto. If the device refuses, a message says so.
- **Recent list (last 20)**: articles open from the saved copy, news front pages are fetched again (Ingo's choice, 25 Dec 2026). Startup opens the top item by the same rule.
- **New texts are written by Google Gemini on its free tier** (25 Dec 2026). A paid Claude API key was built first and rejected: Ingo already pays for a Claude plan and wants no extra cost. The Gemini key is typed once per device and stays in that browser; it must never be in the code or a repository. Google may use free-tier content to improve its products.
- **Interface was fully redesigned** in the last round, with a progress bar for loading and in-page error cards rather than only small messages.

## MY REQUIREMENTS AND PREFERENCES

- Do not make assumptions. Ask before starting if anything is unclear, and give clear choices to pick from instead of asking for typed answers.
- Change the existing file rather than rewriting it from scratch.
- Say plainly what was changed and what could not be tested.
- Keep GitHub up to date after every change, with all necessary information (27 Dec 2026): app, script, README files and these notes.

## CURRENT STATUS

`hebrew-reader.html` is complete and working. Features in the current version:

**Reading**
- Opens EPUB, PDF, a web address, or pasted text. Continuous scroll across sections; mouse wheel on PC, swipe on Android.
- **Recent texts and files** (Open menu, or `r`): the last 20 items, newest first, each with its own reading position and a saved copy. Items can be removed. The top item reopens at startup.
- Toolbar: one **Open** menu (recent list / file / web address / paste / write a new text), document name, position chip with ‹ ›, Vocabulary button with count, Train button with the number of due words, copy mode button, cloud button for sync, a landscape/portrait button, a dark/light button, settings (☰) holding theme, screen direction, text size and speech speed. Narrow screens: Train is hidden below 620px (it is also in the vocabulary panel), the landscape and dark/light buttons below 560px (they are also in the settings), the א logo below 430px.
- Reading-progress line under the toolbar. On a phone the toolbar slides away when scrolling down and returns when scrolling up. Touch targets at least 44px.
- **Contents panel** (opened from the position chip or `c`): chapter list from the EPUB's TOC (nav.xhtml or toc.ncx) or the PDF outline, a "go to number" box, and the current chapter highlighted.
- Drag and drop a file anywhere on the page.
- Keyboard: `n` next, `p` previous, `c` contents, `v` vocabulary, `t` trainer, `s` speak again, `y` copy mode on or off, `o` open menu, `r` recent list, `+` / `−` text size, `Esc` close.

**Words and sentences**
- Hover a word (PC) for the translation; click or tap to hear it; tap on Android also opens a popup with translation and "Add to vocabulary"; right-click on PC adds it.
- Select several words or sentences (mouse drag, or long-press and handles on Android, or drawing across the text with a pen): read aloud and translated in a popup with "Read again" and "Close". A single selected word is ignored.
- **Copy mode** (toolbar button with two sheets, or `y`; filled while on): selected text is copied with its vowel marks and paragraph breaks, and a tapped word is copied too. Nothing is read aloud or translated.
  - Chrome only allows copying shortly after a tap. A long press with a finger may not count as one; the message then becomes a button "Tap here to copy".
- Long speech is split into chunks so Chrome does not cut it off; long selections are translated in parts, capped at 12 parts.

**New texts by Gemini** (Open menu or start screen)
- Form: number of words (20 to 1500), difficulty (child, beginner, intermediate, advanced), use words from my vocabulary, vowel marks (on by default for child and beginner), optional topic, model, API key.
- Without a topic, the form of text and theme are drawn at random. The last 20 titles are sent along so that a new text differs. A random sample of non-archived vocabulary is sent (one word per 8 words of text, 5 to 40).
- If a model's allowance is used up, or it is busy or withdrawn, the next model in `GEN_MODELS` is tried.
- The result opens like pasted text and enters the recent list as "Written by Gemini" (name prefix `gemini-`).
- Tested only against a simulated Gemini. A real request with a real key has not been tested.

**Vocabulary**
- Search box, sort (newest / oldest / random with Shuffle), archive and restore, delete with confirmation, export and import JSON, archived count.
- Words in the vocabulary get a dotted underline in the text; archived ones do not.

**Vocabulary trainer** (25 Dec 2026; opened with Train in the toolbar, in the vocabulary panel or on the start screen, or key `t`)
- Spaced repetition (SM-2 style: Again / Hard / Good / Easy, next interval shown on each button), daily limit of new words, daily goal, day streak, undo.
- Exercises: flashcards, multiple choice, listening, typing with an on-screen Hebrew keyboard, handwriting with a pen (self-graded, optional tracing), fill the gap in the saved sentence, matching pairs, and a smart mix that chooses by strength.
- Words due come first; when nothing is due, extra practice leaves the review dates alone. Matching pairs never changes them.
- Word groups: all, last 7 days, difficult, or by source document. Add words as a list, 200 starter words in 10 topics (ticked by the user, never added by themselves), edit a word, note, sentence, statistics, options.
- Learned = next review at least 21 days away. By default the user is then asked whether to archive the word.
- Tested in headless Chromium only. Not tested: a real pen and real speech.

**Sync between devices** (27 Dec 2026; cloud button in the toolbar, as in the typing trainer)
- Cloud button: green dot = everything is synced, green ring = changes are on their way, red `!` = the last sync failed, no mark = not connected. The shapes differ because small colours are hard to tell apart on e-ink.
- The script in `google-sheet/Code.gs` runs inside the sheet as a web app and merges the changes. Setup: `google-sheet/README.md`.
- A device is connected with a link `hebrew-reader.html#sync=<script id>.<secret key>`. **The link is secret and must never be in GitHub**, because both repos are public. It removes itself from the address bar, and nothing is sent before Connect is pressed.
- First connection: lists are merged by the word without vowel marks. Missing translations, notes and sentences are filled in, and the progress with more answers wins. Later: the later change wins, separately for the word and its progress. Deletions are kept in the sheet as status `deleted`.
- Syncs at startup, 15 seconds after a change, when the app goes to the background or returns, and when the connection is back. Everything keeps working offline. During a training round it only sends.
- **Recent texts and files** (28 Dec 2026): the list with positions is in the sheet (tab Texts), the contents in the Drive folder "Hebrew Reader texts". Contents are sent and loaded in parts of 4 MB, after the list. Pasted and Gemini texts and articles become HTML files, books stay as they are.
  - A new position alone is sent after 2 minutes, and when the app is left. Everything else after 15 seconds.
  - Only a scroll after a touch, wheel, pen or key counts as reading. Starting the app does not make its text the newest.
  - Front pages are not stored. Books wait for Wi-Fi on mobile data, unless opened. Limit 100 MB per file.
  - With the older script in the sheet the vocabulary keeps syncing, and the sync window says that the script needs an update.
- Trainer options and settings are not synced.
- Tested with simulated devices, sheet and Drive running the real script, 43 checks (`google-sheet/test/texts.test.js`). Also tested with the real sheet and Google Drive from a computer browser (28 Dec 2026): a 5 MB book sent and loaded back unchanged, position, removal. The test data was removed. Not confirmed yet: two real devices.
- Tested with simulated devices and a simulated Google Sheet running the real script, 32 checks (`google-sheet/test/`), and with the real sheet from a computer browser. An Android device of Ingo's has connected to the real sheet; a second device is not confirmed yet.

**Testing done** (headless Chromium, with the CDN libraries served locally because the sandbox blocks CDNs): EPUB with chapters, PDF with pages, hover translation, right-click add, vocabulary search and badge, keyboard next, jump box, sentence selection, error card, mobile layout at 360px and 412px. No console errors.

Pen, dark/light and screen direction were tested in headless Chromium with a simulated pen and a simulated orientation lock (25 Dec 2026).

Copy mode was tested in headless Chromium with a mouse, and with simulated touch and pen (27 Dec 2026).

The recent list was tested in headless Chromium, including the upgrade from the version before it (25 Dec 2026).

**Confirmed by Ingo on 25 Dec 2026**: the update with pen, landscape and dark/light works fine.

**Not confirmed on a real device**: copy mode, speech, installing the app on the Boox, OCR, pen handwriting in the trainer, a text by Gemini with a real key, and the sync between two real devices.

## NEXT STEPS

1. Press **Sync now** once on each device, then confirm on two devices that recent texts and words arrive. (The script in the real sheet was updated on 28 Dec 2026, version 2.)
2. Confirm the points listed above as not confirmed on a real device.
3. Possible features discussed but not built: add a selected sentence to the vocabulary, a switch to flip reversed Hebrew in PDFs, an offline dictionary, un-archive from the text itself.

## OPEN QUESTIONS

- Do real Hebrew PDFs come out in the right order? Some PDFs store Hebrew reversed, and two-column layouts may read out of order. (unconfirmed)

## KEY FACTS (exact names, numbers, links, code)

- Libraries loaded from CDNs at runtime: JSZip 3.10.1, pdf.js 3.11.174 (worker from the same CDN path), Tesseract.js 5.1.1 (`heb`, loaded only when a scanned page appears), Mozilla Readability 0.5.0 (loaded on first URL use), fonts Assistant and Frank Ruhl Libre from Google Fonts.
- Translation endpoints: `https://translate.googleapis.com/translate_a/single?client=gtx&sl=iw&tl=en&dt=t&q=…` then `https://api.mymemory.translated.net/get?langpair=he|en&q=…`
- Page fetch: `https://r.jina.ai/<url>` with header `X-Return-Format: html`, then `https://api.microlink.io/?url=<url>&meta=false&data.html.selector=html&data.html.type=html` (free, limited use). Both confirmed working from the hosted page on 25 Dec 2026. allorigins, codetabs, corsproxy.io and cors.lol were tried and do not work without a key or at all.
- Gemini: `https://generativelanguage.googleapis.com/v1beta/models/<model>:streamGenerateContent?alt=sse`, header `x-goog-api-key`, JSON output (title, paragraphs). Models: `gemini-helium`, `gemini-3.8-flash`, `gemini-3.5-flash-lite`. Free keys: https://aistudio.google.com/apikey
- Browser storage of the text generator: `hgkey` Gemini API key, `hgen` form settings, `hgt` titles of the last 20 generated texts.
- Speech: `SpeechSynthesisUtterance` with `lang = 'he-IL'`, rate from the slider (default 0.8, range 0.5–1.4). A Hebrew voice must be installed on the device.
- Browser storage keys: `hv` vocabulary, `ht` theme, `hrec` recent list with reading positions (fields are explained in the code above `RECENT_MAX`), `hfs` text size, `hrate` speech speed, `hori` screen direction (`auto` / `portrait` / `landscape`). IndexedDB database `hr`, store `k`, key `r:<id>` holds the content of each recent item. The old keys `lk`, `lu`, `hp` and `book` are only read once, to move them into the list.
- Vocabulary entry in `hv`: `id, word, k, tr, added, archived`, plus optional trainer fields `s` (progress: `st` 0 learning / 1 review, `p` step, `d` due in ms, `i` interval in days, `e` ease, `n` answers, `l` lapses, `x` days after relearning), `ctx` (sentence), `src` (document name), `note`. Export and import carry them. Trainer options are in `hto`, answers per day in `hts` (neither is in the export).
- Sync storage: `hsy` connection and changes waiting to be sent, `hdev` name of the device. Removing `hsy` disconnects the device.
- Palette: `--bg #e4e3dd`, `--paper #fcfcfa`, `--ink #191b1c`, `--mut #666c70`, `--acc #0e5c53`, `--line #d2d1ca`, `--hl #f6dd93`; dark mode `--bg #121517`, `--paper #1b1f21`, `--ink #e7e8e4`, `--acc #5bc9b6`.
- Hebrew word matching: `/[\u05D0-\u05EA\u0591-\u05BD\u05BF\u05C1\u05C2\u05C7\u05F3\u05F4]+/g`; vowel marks stripped with `/[\u0591-\u05C7]/g` for the vocabulary key.
- `#tail` spacer: its height is set so the last section can be scrolled to the top; without it, jumping to the last chapter of a short document fails.

## FILES

The project folder and GitHub hold the same files.

Repo `ingoor/ingoor.github.io` (GitHub Pages, branch `main`; also hosts other apps, leave their files alone):
- `hebrew-reader.html` — the whole app, latest version. The only source file; no build step.
- `hebrew-reader.webmanifest` and `hebrew-reader-icons/` — make the hosted page installable as an app in Chrome. Scope is `/hebrew-reader.html` only, because other apps share the site. No service worker, so no offline use.

Repo `ingoor/hebrew-reader`:
- `README.md` — overview. `handoff hebrew reader.md` — this file. `images/` — pictures for the README.
- `google-sheet/` — the script for the sync and its permissions (`appsscript.json`), how to set it up, and in `test/` the checks of the sync.
- `index.html` and `hebrew-reader.html` — only redirect to the live app.

To publish: merge into `main`; the page is live after about a minute. A change to `google-sheet/Code.gs` or `appsscript.json` also has to be pasted into the script of the sheet and deployed as a new version.
