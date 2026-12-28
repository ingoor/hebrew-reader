# Sync through a Google Sheet and a Drive folder

The Hebrew Reader can keep one vocabulary and one list of recent texts and files for all devices. The words, the list and
the reading positions are in a Google Sheet, the texts and books themselves in the folder "Hebrew Reader texts" in your
Google Drive. `Code.gs` is the script that belongs in that sheet, and `appsscript.json` lists its permissions. It receives
the changes of each device and merges them. It is free and runs in your own Google account.

## Set it up once

1. Create a new Google Sheet, for example "Hebrew Reader Vocabulary".
2. In the sheet, choose **Extensions > Apps Script**. Replace the text there with the content of [Code.gs](Code.gs).
   Then open **Project Settings** (gear), tick **Show "appsscript.json" manifest file in editor**, go back to the editor and
   replace the text of `appsscript.json` with [this file](appsscript.json). Save.
3. Choose the function `setup` in the toolbar and press **Run**. Google asks you to authorise the script. It gets access
   to this one sheet and to files in Drive that it made itself, not to your other files. "Connect to an external
   service" is needed because the script talks to Google Drive by its web address.
4. Choose **Deploy > New deployment**, type **Web app**, execute as **Me**, access **Anyone**. Press **Deploy** and copy the web app address.
5. In the sheet, open the tab **Connect** and paste the address into cell B2.

## Update from a version that only synced the vocabulary

1. Do steps 2 and 3 above again in the existing sheet. Nothing that is already there is changed, and Google asks for the new permissions.
2. **Deploy > Manage deployments > Edit (pencil) > Version: New version > Deploy**. The address stays the same, so the devices stay connected.
3. In the app, press the cloud button and **Sync now** on each device.

Until then the vocabulary keeps syncing as before, and the app says that the texts are waiting for the update.

## Connect a device

Open the sheet on the device, go to the tab **Connect** and tap the link in cell B4. The app opens and asks before it
connects. You can also use the cloud button at the top of the app, then **Copy link for another device**.

The cloud button shows the state: green dot = everything is synced, green ring = changes are being sent, red `!` = the last sync failed.

**Keep the link private.** Whoever has it can read and change the vocabulary and the recent texts. Never put it in this repo. If it got into
the wrong hands, run the function `newKey` in the script and connect your devices again.

## Good to know

- Word, translation, note, status, sentence and source can be edited in the sheet. New words can be typed in a new row.
- To delete a word, delete it in the app or set its status to `deleted`. A row that is simply removed comes back.
- If the same word was changed on two devices, the later change counts. Changes to the word and to its learning progress are kept apart.
- The tab **Days** holds the number of answers per day and device, for the daily goal and the day streak.
- The tab **Texts** shows the 20 texts and files read last, with the position, the device and a link to the file. It is only for looking: remove a text in the app.
- Removing a text in the app removes it on all devices. Its file goes to the bin of Google Drive, where it stays for 30 days. The same happens to a text that is no longer among the last 20.
- If a text was read on two devices, the most recent reading position counts. The app offers the other place if you are reading at that moment.
- Front pages of news sites are not stored, because they are fetched fresh. Files over 100 MB stay on their own device.
- On mobile data, books are only sent or loaded on Wi-Fi, or when you open them. Articles and pasted texts always sync.
- Checks: `node test/sync.test.js` (vocabulary) and `node test/texts.test.js` (texts). What they need is written at the top of each file.
- After a change to `Code.gs`: paste it again, then **Deploy > Manage deployments > Edit > New version**, so that the address stays the same.
