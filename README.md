# Sunset Visitor Kiosk

Visitor sign-in and sign-out for the front-entrance Chromebook, served by GitHub Pages:
https://sunsetindustriesengineering.github.io/sunset-visitor-kiosk/

Sign-ins and sign-outs post to a Google Apps Script web app (`apps_script/Code.gs`), which writes them to a Google Sheet and emails a copy. Anything that can't be sent waits in a queue on the Chromebook and retries every minute. Set-up steps are in `SETUP.md`.
