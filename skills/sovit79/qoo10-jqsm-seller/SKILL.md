---
name: qoo10-jqsm-seller
description: "Use for Qoo10 JQSM seller uploads, session cookies and status checks."
version: 1.0.0
license: MIT
metadata:
  hermes:
    tags: [qoo10, jqsm, seller, ecommerce, upload]
---

# Qoo10 JQSM seller automation

## When to Use

Any Qoo10 JQSM seller task: bulk Excel 상품 등록/업로드, refreshing an expired login session (cookies), checking upload/registration status. Trigger words: Qoo10, QSM, 큐텐, jqsm, 상품 업로드.

## Layout

- Upload script (Playwright, `qsm.qoo10.jp`): `~/qoo10/qoo10_jqsm_upload.py`
- Session cookies: `~/qoo10/jqsm_cookies.json` (chmod 600; domains `.qoo10.jp`, `.qoo10.com`)
- Bulk Excel: `~/qoo10/qoo10_upload_latest.xlsx`; logs: `~/qoo10/logs/` (run receipts in `logs/upload_YYYY-MM-DD.jsonl`)
- Category-code downloader: `~/qoo10/dl_category_codes.py`; login-hold helper: `~/qoo10/login_hold.py`
- Upload target: `https://qsm.qoo10.jp/GMKT.INC.Gsm.Web/Product/DataExcelManagement.aspx`
- A daily review job owns 등록 상태 점검 and 처리중 알림 처리 — the upload receipt is not listing confirmation.

## Procedure

1. Session check: `python3 ~/qoo10/qoo10_jqsm_upload.py --dry-run` → `ok: cookie exp_min=N`. Good if N > 30; otherwise refresh cookies first.
2. Upload: `python3 ~/qoo10/qoo10_jqsm_upload.py` (add `--force` to ignore dedupe and re-upload).
3. Success proof = the script's state receipt: `already_uploaded, at: <ts>, file: <name> (sha256: ...), url: .../DataExcelManagement.aspx`. Report the receipt (file + timestamp + sha), never a bare exit code.
4. 등록 완료 is confirmed by the next daily review or a seller-page check — do not claim it from the upload receipt.

## Cookie refresh (dry-run says expired/invalid)

- A plain browser-automation runtime may not be allowed to read cookies unless its cookie-read flag is enabled; don't block waiting for that.
- Working path: a local Chrome CDP endpoint — connect a small script to the browser WebSocket URL from the browser's `/json/version` endpoint on the debugging port and call `Storage.getCookies` (`Network.getAllCookies` returns no result on a browser-level WS target) → write `jqsm_cookies.json`, chmod 600. Never print cookie values to output or logs.

## Pitfalls

- Rerun after an ambiguous or early-exited upload is SAFE: the script dedupes by file sha256 + timestamp and answers `already_uploaded` — that receipt doubles as proof the earlier run's upload succeeded.
- Validate every claimed upload against the receipt, not the process exit code; a fast exit with no receipt means the run died before uploading.
- Expired session shows up as a redirect to `.../login.aspx?ReturnUrl=...` (lowercase `login`) — compare case-insensitively or you'll falsely read it as logged in.
- `--login` is defeated by the sha-dedupe early-return: with a same-sha file already uploaded it prints `already_uploaded` and never opens a window. To get a human login window, run `login_hold.py` (headed, WSLg, persistent `jqsm_profile` context) which holds ~15min and saves cookies on success — verify its save path matches the canonical `jqsm_cookies.json` before relying on it.
- `build_xlsx.py` is hardcoded to BUYMA fashion items and fashion category codes. Non-fashion (뷰티/식품) 9-digit category codes exist only behind JQSM login via ファイルコードダウンロード (`dl_category_codes.py`) — never guess category codes.
- Receipt `processing_notice:false` means the processing notice text wasn't captured — treat registration as unconfirmed until the seller page or the daily review checks it.
