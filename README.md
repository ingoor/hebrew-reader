# Hebrew Reader

A web app for learning to read Hebrew: https://ingoor.github.io/hebrew-reader.html

It works in Chrome on a computer and on Android, including e-ink tablets with a pen, and can be installed as an app.

## What it does

- **Read** EPUB and PDF files, web pages, news headlines and pasted text. The last 20 texts and files are kept with their reading position.
- **Understand**: translation and Hebrew speech for single words and for selected sentences.
- **Copy**: with the copy mode button on, selected text is copied without hearing or translating it.
- **Write a new text**: Google Gemini writes a Hebrew text for your level, on request with words from your vocabulary. It needs a free key of your own.
- **Vocabulary**: save words while reading, search, archive, export and import.
- **Train**: spaced repetition with flashcards, multiple choice, listening, typing, handwriting, fill the gap and matching pairs.
- **Sync**: one vocabulary, with learning progress and daily answers, and one list of recent texts and files, with reading positions, for all devices. It uses a Google Sheet and a Drive folder of your own. The cloud button in the toolbar shows the state.

![Vocabulary trainer](images/vocabulary-trainer.png)

![States of the cloud button](images/sync-cloud-icon.png)

## Where things are

| What | Where |
|---|---|
| The app, one file without a build step | `hebrew-reader.html` in the repo [ingoor.github.io](https://github.com/ingoor/ingoor.github.io) |
| App icons and install information | `hebrew-reader-icons/` and `hebrew-reader.webmanifest` in the same repo |
| Development notes: decisions, features, storage, open points | [`handoff hebrew reader.md`](handoff%20hebrew%20reader.md) |
| Script and setup of the sync | [`google-sheet/`](google-sheet/) |
| Checks of the sync | [`google-sheet/test/`](google-sheet/test/) |

`index.html` and `hebrew-reader.html` in this repo only redirect to the app.

## Data and keys

All data stays in the browser, unless sync is connected. Both repos are public: the connection link of the sheet and the
Gemini key must never be added to them.
