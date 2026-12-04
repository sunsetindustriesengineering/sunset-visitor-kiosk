# Set-up: Google Sheet back end

1. **Google account.** Create a free Google account on a Sunset email address, with 2-Step Verification on.
2. **Sheet.** Create a Google Sheet named "Sunset Visitor Log". Share it with Alex as Viewer and nobody else.
3. **Script.** In the sheet, open Extensions > Apps Script and paste in `apps_script/Code.gs`.
4. **Script properties.** In Project Settings > Script properties, add:
   - `KIOSK_TOKEN`: a long random value.
   - `NOTIFY_TO`: the address for the "Visitor sign-in: name (company)" emails.
5. **Deploy.** Choose Deploy > New deployment > Web app, with Execute as **Me** and access for **Anyone**. Authorise it and copy the URL. Opening that URL in a browser should show `{"ok":true}`.
6. **Kiosk.** In `index.html` > `CONFIG`, set `WEBHOOK_URL` to the web app URL and `KIOSK_TOKEN` to the same value as in step 4. Commit, and GitHub Pages republishes in about a minute.
7. **Test.** Sign in and then sign out on the Chromebook. Check that the row appears, the Time Out fills in, and the email arrives.

Until `WEBHOOK_URL` is set, the kiosk keeps every entry in its queue on the Chromebook. Nothing is lost, and once the URL is live everything queued sends on its own. The script ignores an entry it has already stored, so a resend can't create a duplicate.

**Sheet columns:** ID, then the same columns as the October export (`3.10.4_VisitorLogExport_2026-10-21`) plus the actual Time Out, then Received At.

**Limits.** The page is public, so the web app URL and token can be read from its code. The token stops casual junk posts, not a determined person. Typed values can't run as formulas in the sheet. A free account can send 100 emails a day.
