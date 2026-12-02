# Brilliant Thanawy — Telesales

A small, mobile-first PWA for telesales calls. It's plain HTML, CSS and JS: no build step, no dependencies, no server, no login.

## Privacy
- **The repo contains no contacts.** Each phone imports its own `Mac.txt` or `mina.txt` file from the ⋮ menu (or from the import button on an empty list).
- Contacts, outcomes and notes are saved **only** in that device's `localStorage`.
- `.gitignore` blocks `*.txt` and `*.csv`, so lists and exports can't be committed by accident.

## Usage
1. Open the app and tap **Mac** or **Mina**.
2. Tap the import button and choose the matching TXT file.
3. Tap 📞 to open the phone's dialer. When you come back, the outcome sheet is waiting: مهتم / غير مهتم / لم يرد / اشترك / إعادة الاتصال لاحقًا, plus an optional note.
4. مهتم, غير مهتم and اشترك count as done: the contact is struck through and moved to the bottom, with a **تراجع** button. لم يرد and إعادة الاتصال stay at the top for retrying, with an attempt count.
5. The ⋮ menu has: re-import (keeps existing results), export results as CSV, and delete the list from this device.

### TXT format
```
1. Name
+201097831462
```
The app also reads `Name, phone` or `Name - phone` on a single line. Phone numbers are kept as text, so a leading `0` or `+` is never lost.

## Hosting
Any static host works, e.g. GitHub Pages or Netlify. It must be served over HTTPS for home-screen install and offline use.
- **iPhone (Safari):** Share → Add to Home Screen.
- **Android (Chrome):** ⋮ → Install app / Add to Home screen.

When you change the app, bump `CACHE` in `sw.js`.
