---
name: korean-bank-statements
description: "Export Korean bank statements to Excel and deliver them."
version: 1.0.0
license: MIT
platforms: [windows]
metadata:
  hermes:
    tags: [banking, korea, statements, excel, gmail, browser]
    category: productivity
---

# Korean bank statement exports

Getting 거래내역 out of a Korean corporate bank portal and into the user's hands:
security modules, certificate login, Excel export, delivery. Per-bank selectors and
URLs live in `references/portal-maps.md`.

## Preflight — settle the certificate before touching the portal

- List local certs first: `%LOCALAPPDATA%\NPKI\*\` gives the
  issuers, not the accounts. Ask which certificate covers the account.
- A corporate account's cert usually exists only on the machine the accountant uses.
  Installing every security module does NOT create one — confirm the cert exists
  before driving the portal, or the whole flow ends at an unusable cert dialog.
- No local cert: 금융인증서 (cloud, passcode from the bank app) works from any PC.
  Otherwise the user exports on the other machine. Say this early instead of
  walking them to the login screen and stopping there.
- Check the saved-login vault first — bank logins are normally absent. Never type a
  certificate password yourself and never accept one in chat.
- Standing user preference: install the security modules yourself and ask the user
  only for the certificate/password step. When they say "인증서 로그인 전까지만",
  stop at the rendered login screen with 공동인증서 selected and hand it over.

## Portal work

1. Start the dedicated browser profile (a CDP remote-debugging endpoint) — it does not auto-start, by design. Never use the personal Chrome profile.
2. Korean corporate portals are **framesets**: `document.body.innerText` is empty at
   the top level and the real content sits in `window.frames[i].document` with
   `name`/`src` per frame (e.g. a security frame plus a main frame). Read and click
   inside the frame document, not the top document.
3. Open the portal's 보안프로그램 설치 page and read the status column
   (설치완료 / 미설치). The 공동인증서 module is normally WizIN-Delfino G3.
4. Install from the page's own download function (`fn_download_<Name>('')`), not the
   Veraport GUI — it drops the signed installer straight into Downloads in ~30 s.
5. Silent install: `Start-Process -FilePath <exe> -ArgumentList
   '/VERYSILENT','/SUPPRESSMSGBOXES','/NORESTART' -Verb RunAs -PassThru` (the UAC
   prompt belongs to the user). Verify by re-reading the portal's install page until
   the row flips to 설치완료 — an install folder alone is not proof of success.
6. Login is the user's step: certificate selection, password, any SMS/OTP. Ask them to
   finish it in the browser window, then continue from the logged-in session
   (조회 → 거래내역조회 → account → period → 엑셀 저장).

## After the download

- Chrome suffixes repeat filenames: `name.xls`, `name (1).xls`, `name (2).xls`.
  **Download order is not query order.** Identify each file by the dates inside it
  (`re.findall(r'20\d{2}[.\-/]\d{2}[.\-/]\d{2}', text[:4000])`), then copy to clean
  names such as `<corp>_<bank>_<year>.xls`. Copy, never move — leave the originals in
  Downloads.
- Deliver with the Gmail API attachment recipe (`google-workspace`), then
  read the sent message back and confirm attachment count and byte sizes.
- Financial statements leaving the machine need an explicit go-ahead before sending;
  after sending, report the message id and the per-file sizes you verified.

## Pitfalls

- A portal page can wedge the renderer: `Runtime.evaluate` times out at 5 s, screenshots
  time out too, and the browser process dies. Retry once, then check whether CDP is
  alive; if it is gone, restart the browser and hand the login to the user
  rather than looping evaluate calls.
- An "Agent가 설치되어 있지 않습니다" alert is an install instruction, not a block — it
  names the module to install. Do not report the site as impossible.
- The security-module page and the login page are separate URLs; after installing,
  reload the install page to confirm, then navigate back to the login page.
- Never print certificate passwords, OTP codes, or account credentials in chat, memory,
  or logs. Reply only that the step is done.
