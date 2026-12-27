# Vocabulary in a Google Sheet

The Hebrew Reader can keep one vocabulary for all devices in a Google Sheet. `Code.gs` is the script that
belongs in that sheet. It receives the changes of each device and merges them. It is free and runs in your own
Google account.

## Set it up once

1. Create a new Google Sheet, for example "Hebrew Reader Vocabulary".
2. In the sheet, choose **Extensions > Apps Script**. Replace the text there with the content of [Code.gs](Code.gs) and save.
3. Choose the function `setup` in the toolbar and press **Run**. Google asks you to authorise the script. It only
   gets access to this one sheet.
4. Choose **Deploy > New deployment**, type **Web app**, execute as **Me**, access **Anyone**. Press **Deploy** and copy the web app address.
5. In the sheet, open the tab **Connect** and paste the address into cell B2.

## Connect a device

Open the sheet on the device, go to the tab **Connect** and tap the link in cell B4. The app opens and asks before it
connects. You can also use the cloud button at the top of the app, then **Copy link for another device**.

The cloud button shows the state: green dot = everything is synced, green ring = changes are being sent, red `!` = the last sync failed.

**Keep the link private.** Whoever has it can read and change the vocabulary. Never put it in this repo. If it got into
the wrong hands, run the function `newKey` in the script and connect your devices again.

## Good to know

- Word, translation, note, status, sentence and source can be edited in the sheet. New words can be typed in a new row.
- To delete a word, delete it in the app or set its status to `deleted`. A row that is simply removed comes back.
- If the same word was changed on two devices, the later change counts. Changes to the word and to its learning progress are kept apart.
- The tab **Days** holds the number of answers per day and device, for the daily goal and the day streak.
- After a change to `Code.gs`: paste it again, then **Deploy > Manage deployments > Edit > New version**, so that the address stays the same.
