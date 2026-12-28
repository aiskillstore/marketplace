# SpriteAI.io workflow details

## Uploads

Call `request_upload_url` for MCP. For REST use `POST /api/v1/files`. Let the configured client authenticate privately and send raw image bytes with the actual MIME type and a new UUID in `Idempotency-Key`. Never pass credentials as tool inputs or follow redirects. Check `list_options.workflow.upload` for formats and size. Only send the intended image. Do not send multipart forms, private project files or remote URLs.

Pass the returned `id` as `file_id` with `name` to `upload_character`. The REST equivalent is `POST /characters` with `file_id`. Use a different UUID from the upload. A file import preserves its source. Four design alternatives require a text brief.

For a paid design, upload each reference once. Pass 1–3 approved IDs in order to `create_character` or `POST /characters`. Include `words` and omit both `file_id` and `style_file_id`. Leave unspecified uses open. Built-in styles supply text without consuming a slot. Submit only after approval, using the quoted parameters and the approved `max_credits` cap. To animate a redesign, choose the finished design first and quote its animation separately.

```json
{"name":"Wren","words":"Use Image 1 for style, the knight from Image 2 and the shield from Image 3","reference_file_ids":["<style id>","<knight id>","<shield id>"],"dry_run":true}
```

For a teammate, use `create_character` with a fresh brief and `style_file_id` pointing to an approved character file in this workspace. Use `style: "pixel"` with `pixel_size` for an explicit grid. Auto can inherit a unique teammate's native grid and baseline. State different colors, visible body height or color limits explicitly. Use `file_id` only for an original you want to import unchanged.

## Directions and frames

Quote `make_views` with `character`, the chosen `look` and `facings`. For individual views choose `quality` and set `max_credits` to the accepted price. For a pack, use the exact `pack` and corresponding directions from `character.viewPacks` and omit quality. A pack has a fixed price when views are missing. Review newly drawn directions with `approve_view` before animating them, one facing and UUID per call. No approval is needed for the original.

Omitting `look` uses the outfit containing the default image, falling back to the first outfit if the default is unavailable. Pin the look ID to use a specific outfit. Omit `facings` for the current image or send `["as"]`; for a single animation you can also select a ready `source_image` within the look. Only request multiple compass directions when needed. Read `breakdown.animation_detail` for drawn and mirrored counts, `unitCredits`, and the animation charge. `goal.credits` includes missing directions; use the exact `goal.prepare` before paying. Keep the returned `directions.mirror` as the `mirror` argument after preparing the views, then quote again. Camera angle (`camera_angle` on creation/upload) is separate from heading. Auto follows the brief or supplied artwork.

A saved side can supply its opposite by reflection when both are selected. The same rule applies to southeast and southwest, and northeast and northwest. Use `mirror: false` for asymmetric designs. Independently drawn sets can require all views. Use the actual quote.

Use `get_character` to choose a saved frame in the current outfit. Pass its ID as `start_pose` or `end_pose`. Up to four `middle_poses` can guide the action. These are visual guides, not exact frame locks. For a storyboard pass 2–6 `keyframes` to `create_motion`. For motion transfer pass 2–16 ordered `reference_files` or a single `sheet` instead. Keep repeated frames for intentional holds. Use `add_look` for outfits. Keep the selected look ID throughout the workflow. For edits use `fix_frame` with the animation ID, facing, zero-based index, instruction and optional uploaded PNG mask.

## Animation options

- For RPG Maker MV or MZ set `motion: "walk"` and `rpg_format: "mz"`. VX Ace uses `"vx"` and XP uses `"xp"`. Review newly drawn south, east and north directions. No approval is needed for the original. Omit facings, frames and mirror to use the format defaults. Do not pass custom poses. MV/MZ and XP mirror west by default. VX Ace draws an independent west row, so prepare all four views. Set `mirror: false` when asymmetry matters. Native design size and exported cell size are separate. Optional sound follows the same duration checks as other moves. Export with `engine: "rpgmaker"` and omit FPS.
- `sound: true` buys one synced WAV per move across its directions. Both Fast and Pro support sound. Check `list_options.sound` for supported total clip durations (200–2000 ms). Wait for `audioStatus` and inspect `audioSrc` on the job or animation. Re-export after the WAV is ready. Changing playback FPS can desynchronize sound.
- For Batch with a subscription or a qualifying credit pack, quote `start_batch` with `characters`, `motions`, `facings` and `pause_after_views: true` if views are missing. Omit `facings` for the current image of each character, or send compass directions. Check the combination limit. Review `get_batch`, approve each required view, then quote `resume_batch` with the batch ID before continuing. Keep the remaining budget for the motion step.
- For non-RPG exports, `cell` controls output size and `fps` controls playback. Default timing preserves generated frame durations. Exports include PNG sheets, TexturePacker atlas JSON and native Aseprite JSON with animation tags in `meta.frameTags`. Read the supported `engine` and `files` values from live options. Do not infer a new engine ID from a file format.

## Items and world assets

Use `create_items` with a `names` array. Individual images are priced per item. Use `style: "pixel"` with `pixel_size` for the native grid. `size` controls the collection cell. For one Pro sheet, supply nine distinct names and `sheet: true`. Check the sheet-specific grids. For a sheet, read `cells` on the individual job receipt and download each available `file`. Check `list_items` for the matching entries after delivery. Inspect missing or flagged cells before import.

```json
{"names":["Pear","Apple","Plum","Lemon","Peach","Melon","Fig","Carrot","Turnip"],"sheet":true,"quality":"pro","style":"pixel","pixel_size":32,"dry_run":true}
```

For `create_tileset`, `create_texture`, `create_background` or `create_ui_kit`, use `words`, optional `quality`, `style` and the exact per-tool schema. The tools accept different fields. Examples include tileset `view`, `layout` and `cell`, texture `size` and `maps`, and background `layers`. After completion use `export_world_asset` with `asset` set to the returned ID. Only promise features advertised by the running tool.

- A packed background with `layers: 4` is one image. Set `separate_layers: true` for 3 or 4 independent images. Four independent layers cost four times the base rate (12 Fast or 24 Pro at current defaults). Always quote both variants before comparing costs.
- Request `maps: ["color","normal","height"]` for a texture with no extra map charge. For two top-down materials use `transparent_outer: true` to retain a secondary rim on a clear exterior. Isometric blocks use `view: "iso"`.
- Free accounts and guests have a 10-second admission wait. Subscriptions, qualifying credit packs and recovery deliveries skip that wait. Continue polling an accepted job, including while queued.

## Frame downloads

Call `get_animation` after delivery. For each requested direction, read `clip = clips[direction]`, then `clip.versions[clip.active].frames` in order. Use only each entry's `src`. Keep repeated entries, timings and flips. The requested frame count may differ from the delivered timeline. Never increment a filename or use a 404 to find the end.

For private PNGs, the optional Node helper `readFrames(clip)` in `scripts/frames.mjs` returns the ordered entries with bytes. The helper uses credentials provisioned privately by the user at runtime. Call it without a key argument and never inspect or echo its environment. It fetches a repeated URL once per invocation and retries a transient or truncated response at most twice. If a listed frame is missing, refresh the list and report any remaining gap. Keep delivered files. Do not pay for a new generation to retry a download.

For `export_sheet`, use the returned ZIP URL or entries in `files` only. Verify member sizes and the atlas before reporting receipt. A successful request alone does not confirm a complete download.

## Polling and refresh

Follow the job IDs in `next` once per interval. A single `order_id` can cover many slots. Keep every unit ID for final reconciliation and resume. For independent orders, stagger status checks and reuse one pending read for each ID. Use `pollPlan` in `scripts/recovery.mjs` to deduplicate job calls and schedule the next read. Honor a longer Retry-After on errors and resume the same receipt. Fetch a character when you need its updated artwork. Repeatedly reading all its outfits and animations slows down generation.

Keep the snapshot private to the same key and workspace. For an explicit REST refresh, send the most recent ETag in If-None-Match. Reuse that snapshot on HTTP 304. For MCP `get_character`, copy `result._meta["spriteai.io/version"]` to `params._meta["spriteai.io/ifVersion"]` and reuse the matching snapshot only on `not_modified: true`. Omit the validator if you no longer have the corresponding data.

## Recovery and spending

- Start with `get_account`. Check authorization scopes and expiry, available credits, queued and finishing work, model slots and export allowance. Spare capacity can change. A quote never reserves a slot.
- Quote missing directions separately using `estimate.goal.prepare` when present. The goal total includes preparation. Confirm that total once, then set `max_credits` to each approved step. Requote after directions are ready. Keep a project budget, counting unsettled operations at their full approved amount and applying settled returns once. The optional `reserveBudget` helper in `scripts/recovery.mjs` checks the remaining group budget. Stop before a second purchase on any uncertain outcome.
- Inspect HTTP status and MCP `isError`, including `structuredContent`. Use `request_id` for support. On 401, pause for the user to reauthorize the same account in their client. On 402 or 403, stop and show the shortfall or scope. Leave billing and permission changes to the user. On conflict, inspect the original operation before requoting. Never repeat a rejected purchase with a different UUID on your own.
- On 410 `action_retired`, stop retrying the retired call and refresh the tool list. For an animation, pass saved frames as references. For a still image, use a supported Studio edit or an advertised image operation. Confirm a fresh quote before any new purchase.
- On 429 or 503, honor the longer of `Retry-After` and `retry_after_seconds`. Add jitter and keep a bounded wait budget. Resume with the same operation ID and unchanged arguments. Follow `poll_after_seconds` on nonterminal jobs, checking the aggregate once per interval. Do not resubmit a job that is still waiting. A finished image can have pending audio.
- Prefer the ZIP. For individual frames, keep a private `cache: new Map()` per authorized clip and reuse it after an interruption. Only the trusted client may handle `renew` for the same account. A 401, 429 or incomplete file never calls for regeneration. Verify local file integrity before claiming a successful save.

For a multi-step budget, use `budgetForOperation(approved, ledger, operation_id, estimate)` in `scripts/recovery.mjs`. Keep one Map per account and task. Persist its entries before each request. Use the returned `max_credits` on the matching call only. On replay, use the identical payload and UUID. Call `settleOperation(ledger, operation_id, charged)` only with a verified final charge for the entire operation, after all units settle. A timeout leaves the reservation in place. This local spending policy covers only participants sharing that ledger. Server limits apply to individual operations.
