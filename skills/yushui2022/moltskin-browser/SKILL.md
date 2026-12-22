---
name: moltskin-browser
description: Drive isolated Moltskin Chromium browsers (multi-profile cookies, per-profile proxies, open-source Chromium 159/158/156 kernels) from Claude Code, Codex, Antigravity, or Cursor using token-efficient heredoc batch scripts and @N snapshot refs — without conflicting with Moltskin's built-in AI Agent.
---

# Moltskin Browser (`moltskin-browser`)

Use `moltskin-browser` whenever a task needs **isolated browser profiles**, **separate cookies/logins**, **per-profile proxies**, or **specific Chromium kernel versions (159 / 158 / 156)** while keeping Moltskin's built-in AI Agent and your other tabs untouched.

## Quick Check & Built-In 14-Platform CLI (`site`)

For 14 platforms (**YouTube, X, TikTok, Instagram, LinkedIn, Bilibili, Douyin, Xiaohongshu, Amazon, Reddit, GitHub, Hacker News, Threads, Facebook** — 211 vertical creator/content/search commands; run `site list` to browse them all), prefer `moltskin-browser site` first — it uses sub-second direct APIs where available or fast isolated-world extraction on Moltskin profiles, saving ~90% tokens compared to multi-turn raw DOM snapshots. Add `--format table` or `--format md` for human-readable output:

```bash
# List all 14 built-in platform CLIs (211 actions) + detected host official CLIs (e.g. douyin-open-cli, gh)
moltskin-browser site list --format md

# Creator profile (followers + recent works) & content intelligence
moltskin-browser site youtube channel "@JeffSu" --limit 5 --format table
moltskin-browser site youtube search "AI agent" --limit 5
moltskin-browser site youtube transcript "https://www.youtube.com/watch?v=FwOTs4UxQS4"
moltskin-browser site youtube comments "https://www.youtube.com/watch?v=FwOTs4UxQS4" --limit 8
moltskin-browser site bilibili hot --limit 8 --format table
moltskin-browser site bilibili user 946974 --format table
moltskin-browser site bilibili video BV1xx411c7mD
moltskin-browser site douyin hot --limit 8
moltskin-browser site douyin profile "https://www.douyin.com/user/..."
moltskin-browser site ig profile "@instagram" --limit 6
moltskin-browser site linkedin jobs "AI Engineer" --limit 8
moltskin-browser site amazon search "usb c hub" --limit 8
moltskin-browser site amazon product B09B8V1LZ3
moltskin-browser site x search "moltskin" --limit 8
moltskin-browser site x profile "@elonmusk" --limit 5
moltskin-browser site x thread "https://x.com/user/status/123456"
moltskin-browser site tiktok profile "@tiktok" --limit 6 --format table
moltskin-browser site tiktok video "https://www.tiktok.com/@tiktok/video/..."
moltskin-browser site xhs user "https://www.xiaohongshu.com/user/profile/..."
moltskin-browser site xhs search "效率工具" --limit 8
moltskin-browser site xhs note "https://www.xiaohongshu.com/explore/..."
moltskin-browser site github repo yushui2022/Moltskin-Browser
moltskin-browser site hn top --limit 10 --format table
```

```bash
moltskin-browser status
moltskin-browser profiles          # List existing fingerprint profiles in the control panel
```

## Recommended Batch Workflow (1 Heredoc = Multiple Steps)

Batch navigation, inspection, and interactions into a single `moltskin-browser run` heredoc instead of one shell call per click:

```bash
moltskin-browser run --profile "research-us" <<'EOF'
open_or_reuse_tab("https://example.com")
log(snapshot_text())
EOF
```

Then act directly on the `@1`, `@2` refs returned by `snapshot_text()` — `@N` refs and the active tab **persist across CLI turns** automatically until the page navigates:

```bash
moltskin-browser run --profile "research-us" <<'EOF'
fill("@2", "moltskin", submit=True)
wait_for(text="Results", timeout=15)
log(snapshot_text(scope="viewport"))
EOF
```

For a long page, use `snapshot_text(scope="viewport", max_elements=20, include_text=False)` after scrolling.
The limit applies to controls in view. Keep `include_text=True` when you also need document text.
To wait for a spinner to disappear, use `wait_for("#spinner", state="hidden", timeout=5)`.
Use `state="attached"` for a node that may be hidden. The default is `visible`.
If a numbered ref disappears or changes during a retry, take a new snapshot and check the label before acting again.

Input cadence defaults to `--mode auto`: social media and high-risk commerce/payment/auth pages automatically use
biometric Fitts/Bézier mouse trajectories, digraph keystroke cadence, and natural inter-action pacing, while normal
pages, docs, forms, and local QA tasks automatically run in low-latency fast mode. Use `run --fast` (or `--mode fast`)
to force direct CDP input with zero pauses everywhere, `run --human` (or `--mode human`) to force biometric input
everywhere, or call `set_input_mode("auto" | "fast" | "human")` / per-call `humanize=True|False` inside a script.

### Rich Interactive Primitives (Forms, Uploads, Dialogs, Popups, Downloads, Shadow/iframe)

- **Shadow DOM & same-origin `<iframe>` piercing**: `snapshot_text()` automatically inspects open Shadow DOM (`[shadow]`) and visible same-origin iframes (`[iframe]`), generating `>>>` selectors that `click()` / `fill()` / `hover()` interact with natively.
- A visible cross-origin iframe embedded directly in the top document can also expose named control refs. Use the origin shown beside the ref to identify the form. Take a fresh snapshot if the embedded document reloads.
- **Dropdowns & File Uploads**: `select_option("@4", "Japan")` (matches option value or label); `upload("@5", "/path/to/photo.png")` (or list of paths).
- **Blocking Dialogs (`alert`/`confirm`/`prompt`)**: `click("@6", dialog="accept", prompt_text="ok")` handles dialogs atomically without hanging (returns `dialogs` info); or `handle_dialog(accept=True)` for an already-open dialog. During click, fill, or key input an unexpected dialog is dismissed and reported as `UNEXPECTED_DIALOG`. Read the page before repeating any input.
- **Popup Tracking (`target="_blank"`)**: `res = click("@7")` returns `res["popups"]` if clicking opened a new tab, so you can immediately `use_tab(res["popups"][0]["target_id"])`.
- **Downloads**: `dl = wait_for_download("@8", timeout=30)` (or pass a lambda) returns `{"path", "name", "size"}`.
- **Coordinates, Drag, History, Network, Safe CDP**: `click(x=400, y=300)`, `move_mouse(x, y)`, `drag("@1", "@2")`, `go_back()`, `go_forward()`, `reload()`, `capture_network_json(url, ["api/feed"])`, `cdp("Page.printToPDF", {...})`.

## Multi-Profile, Proxy & Kernel Options

```bash
# Auto-create and launch an isolated profile on Chromium 158 with a dedicated proxy
moltskin-browser run --profile "shop-eu" --kernel "158.0.8127.88" --proxy "socks5://user:pass@host:1080" <<'EOF'
open_or_reuse_tab("https://httpbin.org/ip")
log(snapshot_text())
EOF
```

Or switch between multiple isolated profiles inside one script:

```bash
moltskin-browser run <<'EOF'
log(list_profiles())
use_profile("account-a", kernel="159.0.8154.59")
open_or_reuse_tab("https://example.com")
log(snapshot_text(include_text=False))
EOF
```

## Core Rules

1. **Batch steps in one heredoc** — combine `open_or_reuse_tab`, `snapshot_text`, `click`, `fill`, `wait_for`, and `js` in one invocation to save tokens and round-trips.
2. **Use `open_or_reuse_tab(url)`** — idempotently reuses an existing tab for that URL/origin instead of opening duplicate tabs on retries.
3. **Prefer `@N` or `loc=` locators** — `@1` (from latest `snapshot_text()`), `loc=text:Sign in`, `loc=role:button:Submit`, `loc=href:/pricing`, `loc=css:...`, or raw CSS. Transient DOM errors auto-retry; permanent errors fail fast.
4. **Stealth-first defaults** — `snapshot_text()` and `js()` run in an **isolated world** (`isolated=True`) by default, and sequential interactions (`click`/`fill`/`press`/`scroll`) automatically include humanized motion + randomized inter-action pacing (`0.25–0.72s`) so batching saves LLM tokens without producing robotic 0ms bursts. Only pass `--fast` for local dev/QA.
5. **Human handoff for 2FA / login / CAPTCHA** — call `wait_for_human("请完成 2FA 验证", url_contains="/dashboard", timeout=180)` to send a desktop notification and auto-resume as soon as the user finishes in the visible Moltskin window.
6. **Zero conflict with built-in Moltskin Agent** — `moltskin-browser` only talks to profile/page endpoints (`/api/v1/profiles/...`) on the profile you specify. Never stop or modify profiles you did not select unless the user asks.
7. **Visual inspection** — call `screenshot("/tmp/page.png")` when layout/visual state matters (returns a saved PNG path instead of dumping base64 into context). Use `full_page=True` to capture the full document. Oversized images return `SCREENSHOT_TOO_LARGE`.
8. **Full API on demand** — run `moltskin-browser help` (or call `help()` inside a script) for all helper signatures.
