---
name: naver-smartstore-seller
description: "Use for Naver Smartstore seller-center tasks: listing, edits, order checks."
version: 1.0.0
license: MIT
metadata:
  hermes:
    tags: [naver, smartstore, seller, commerce, cdp]
---

# Naver Smartstore seller-center automation

## When to use
Product registration/edits, listing checks, or order work on `sell.smartstore.naver.com`. Posting product data to social channels is a separate skill.

## Access rules
- Drive it ONLY through a dedicated browser profile over a CDP remote-debugging endpoint. Plain urllib/API fetches from a host get 429 + error pages; the real browser session works. Start the dedicated browser at the first step and stop it after the last (profile logins persist across restarts).
- Seller session: verify at `sell.smartstore.naver.com/#/home/dashboard` — text `<account>님` means logged in. Do this FIRST on every run: the commerce session expires independently of any consumer Naver login and bounces you to `accounts.commerce.naver.com`, which is a different login page with no autofilled ID — a listing run that starts there wastes the whole turn. When bounced, relaunch headed, let the user press `로그인` / pick the saved account, and re-verify the dashboard before touching the form. Naver may present an image CAPTCHA to automated logins in fresh browsers: NEVER solve or proxy it — hand the user the visible window or a Naver-app QR (crop+screenshot of the QR img) and wait.
- The product-create page re-shows a draft modal ("이전에 작성하던 내용이 존재합니다") on EVERY navigation into it — trusted-click its `확인` (restore) or `취소` (discard) FIRST, or every later click lands on the modal.

## Form mechanics (Angular — JS clicks mostly no-op)
- **Discover routes from the page, never construct them.** Dump `a[href*=product]` / `a[href*=manage]` and read the real hashes: `#/products/create`, `#/products/origin-list` (상품 조회/수정), `#/products/bulkadd`, `#/products/standard-group-product-list`. A guessed path silently redirects — `#/products/update/<id>` landed on the PUBLIC storefront, which reads like a dead tab instead of an error, and the create page keeps re-showing its draft modal on unrelated navigations too.
- **Sidebar navigation is two-step:** the tree collapses on every route change, so a direct label match returns NOITEM — trusted-click the top item (상품관리) first, then the child (상품 조회/수정).
- For every control: read `getBoundingClientRect()` via Runtime.evaluate, then dispatch trusted `Input.dispatchMouseEvent` mouseMoved/mousePressed/mouseReleased at the center. `el.click()` from page JS does NOT toggle radios or advance Angular wizards.
- React/Angular inputs when typing isn't possible: native value setter + `input` event. Typeahead widgets (selectize) ignore that entirely — see category rule below.
- Info modals (친환경인증 필수, 원산지 표시제도 안내) block the section until closed — trusted-click their `×`. They reappear once per new category selection; treat as routine, close and continue.
- After any action, dump the section's innerText to confirm state moved (no silent failures).

## Product registration (#/products/create) flow
1. 모델명 modal → radio `텍스트로 직접입력` → fill input (placeholder `모델명을 입력하세요.`) → trusted-click `저장` INSIDE the dialog element.
2. Category: the `카테고리명 검색` selectize cannot be driven (needs real keystrokes it filters on). Use `카테고리명 선택` tree mode: trusted-click `.category-list a` items column by column, 대→중→소→세. The 3rd/4th columns populate only after the previous column's trusted click. Leaf must be the FINAL column selection before `최종 카테고리까지 선택해 주세요` clears.
3. Fill 상품명/판매가, then sticky bar `임시저장` (draft) before `저장하기` (publish). Publish only with values the owner approved (e.g. from your own product catalog file).

## Login rule (applies to every site)
- If the browser profile already has the ID saved: open the login page, the ID field is pre-filled → **click 로그인 only**. Never type a password yourself.
- A visible window is required for login/2FA: relaunch the dedicated browser headed and focus the window (title must show the site). Default headless mode shows no window.
- Finish with etiquette cleanup: disable cursor overlay, close only your tabs, stop the dedicated browser.

## Storefront price monitoring (works, no login wall)
- Read prices straight from `window.__PRELOADED_STATE__` of the category page in the browser (walk nested objects for `{name, salePrice}`). HTML/curl paths are dead here (429 + login wall); never parse `innerText` — the storefront renders an image view with ~1.4 KB of text and no tier labels.
- Guard is mandatory: abort when fewer than 3 products parse, and refuse to overwrite a tier whose live price differs >50% from the stored one (an unguarded regex previously rewrote prices from a 1.4 KB fragment).

## Eco-certification hard gates (measured)
- This deterministic category pair `딸기` and `감` REQUIRES 친환경 인증 (type + agency + number) — without a real certification number the listing CANNOT complete. `사과`, `감귤`, `오렌지` have no such gate.
- Never dodge the gate via an adjacent leaf like `기타과일` — Naver force-moves or suspends mismatched categories (their own modal says so). The only honest fixes: get the certification number from the wholesaler, pick a certified variant (e.g. a GAP-labeled product), or skip the item.
- When gated, stop and report exactly which fields are needed (인증 유형/기관/번호) rather than retrying.
- Wholesaler pages rarely publish cert numbers. To dig: detail descriptions are often pure IMAGES — collect `img` srcs via CDP (fetch with a Referer header), download, OCR each, and read it. The public 상품정보고시 tail table is usually placeholders ('상품페이지 참고'). If nothing surfaces, email the supplier contact in the site footer requesting 인증유형/기관/번호 per item, then watch the inbox for the reply. Seller-login-gated description areas may hold the cert — offer the user a login window only as a last step.

## Ownership expectation (standing rule)
- The agent performs listing end-to-end (login via saved session/form fill/publish) — do NOT prepare drafts and ask the user to upload. Only hard external gates (missing cert numbers, their-side actions like deposit top-ups) are valid stops, reported precisely.
- **A listed product stays owned.** Run a periodic check that the wholesaler's price and stock have not moved, and correct the listing when they do — a registration is not a finished task. Keep the `item_id ↔ listing` mapping with the last-seen wholesale price so the check is a diff, not a re-discovery, and report "sync skipped + reason" when the scrape fails instead of staying silent.

## Consignment context
- Keep a known-good uncontested leaf category and confirm the intended leaf inside the seller form, not from the public page — the storefront breadcrumb only shows 식품 (never the leaf).
- New products stay `listed:false` in your catalog JSON until actually registered; flip to true to join any social rotation.
- Smartstore ORDER pages are behind the same 429 wall — check them in the browser only; mail/order watchers must query `in:inbox` (your own SENT copies otherwise match keyword queries and false-fire).
