---
name: youtube-transcript-to-shorts
description: Finds the 3-8 strongest YouTube Shorts inside a creator's own long video from its transcript or caption file (.srt, .vtt, .sbv or timestamped text) and turns each into a ready-to-edit clip plan - exact start and end times, why it stands alone, a rewritten first-two-seconds hook, jump-cut edit points, on-screen text, captions, a title and description - plus an optional script of FFmpeg commands that cuts vertical 1080x1920 clips with re-timed per-clip captions. Use it whenever someone wants Shorts, clips, reels, highlights or vertical cuts from a long YouTube video, podcast or livestream they made, or pastes a transcript and asks what to clip, even if they never say "Shorts".
license: MIT. The full text is in LICENSE.txt
compatibility: Node.js 18+ for the bundled scripts. FFmpeg (free, LGPL/GPL) only if the user wants the clips cut locally.
metadata:
  version: "1.0.1"
  updated: "2026-12-25"
---

# YouTube Transcript to Shorts

Turn one long video the creator made into a shortlist of Shorts that work for someone who has never seen the original, with everything an editor needs to cut them, and optionally the cuts themselves.

A Short is watched with no context and a thumb ready to swipe; YouTube notes that the first seconds are when viewers decide to stay, especially for Shorts. So the job is not "find good parts". It is: find moments that stand alone, make the first two seconds land, end on the payoff, and keep each one to a single idea.

Write the plan in the language the user writes in. Hooks, on-screen text, titles and descriptions are for the Short's viewers, so keep them in the video's language unless the user asks for another. The bundled files are in English; the output is not.

## Inputs

- **The transcript, with timestamps.** A caption file the creator exported (YouTube Studio → Subtitles → the video → Edit → Options → Download subtitles), their editor's export, or pasted text with timestamps (save pasted text to a file such as `transcript.txt` first, so the script can read it). Without timestamps you can still pick moments, but you cannot give cut times; say so and ask for a timed file.
- **Context (optional, ask only if it changes the picks):** channel niche, how many clips they want, the long video's title/URL to link back to, whether the frame is a talking head, screen recording or wide shot, whether the video has licensed music.
- **The video file (optional):** only if they want the clips cut locally with FFmpeg.

Never download the video or captions from YouTube yourself; work with the files the creator gives you.

## Workflow

Script paths are relative to this skill's folder; input and output files live in the user's working folder.

### 1. Parse the transcript

```sh
node scripts/parse-transcript.mjs captions.srt --out transcript.md
```

It accepts `.srt`, `.vtt` (including auto-captions, whose repeated lines and word-timing tags it removes), `.sbv` and timestamped `.txt`, and writes ~10-second blocks like `[00:03:12.4-00:03:21.9] text`; starts are rounded down and ends up to the tenth of a second, so a block may end 0.1 s after the next one starts. Read the whole result before choosing anything; the best moment is often in the middle. For exact cut points, run it again with `--merge 0 --out cues.md` (one line per caption cue) and take start and end times from there. Lines it prints as `WARN` (unreadable or reversed times, timestamps going backwards) point at lines in the file to check; tell the user if a moment you want sits on one. If Node is unavailable, read the file directly and keep times to the tenth of a second yourself.

### 2. Shortlist candidates

Go through the transcript and mark every moment that could stand alone: surprising numbers, mistakes and confessions, contrarian rules, one-step how-tos, reveals, emotional peaks, takes on known debates. `references/clip-selection.md` has the patterns, what to skip, and counter-examples.

Score each candidate 1-5 on **Standalone**, **Hook**, **Payoff** and **Clarity**; keep those at 15/20 or more. Pick 3-8 (the user's number if they gave one), favouring variety of moment types.

### 3. Build each clip

For every pick, decide:

- **Ranges.** Start and end on caption-cue times: the start of the cue with the first strong words and the end of the cue that lands the payoff. Use the printed times as they are: they are rounded outward, so a cut on them never clips a word and needs no extra padding. Use more than one range to remove a tangent or to pull the payoff to the front (a jump cut); ranges play in the order listed. Ranges overlap only for a deliberate cold-open tease (the payoff line shown first and again in place). Total length: as short as the idea allows, usually 20-60 s; never over 180 s (the Shorts maximum). Over 60 s, warn about music: a Short over a minute with an active Content ID claim is blocked.
- **Why it stands alone**, in one sentence. If it needs context, write the one line of on-screen context that fixes it, or drop the clip.
- **Hook (first 2 seconds).** What the viewer hears first (after trimming or reordering) plus a 3-7 word on-screen hook line. Optionally a re-recorded first line, marked optional. Never promise what the clip does not show.
- **Edit points.** Each cut and the reason (filler, restart, "like I said earlier").
- **On-screen text** beyond the hook: the key number or rule, with roughly when it appears.
- **Framing.** `crop` (9:16 crop; `cropX` 0.5 is the centre, lower moves the window left) for talking heads, `blur` (whole frame over a blurred copy) for screen recordings or wide shots, `none` for footage that is already vertical.
- **Title** (at most 100 characters, the hook as a statement or question) and a **description** of one or two sentences pointing to the full video.

### 4. Write the plan files

Write `shorts-plan.md` for the creator and `shorts-plan.json` for the cut script. The JSON:

```json
{
  "clips": [
    {
      "id": "01-interest-sticky-note",
      "title": "The number that finally made us pay off $38k",
      "ranges": [["00:01:24.0", "00:01:41.9"]],
      "layout": "crop",
      "cropX": 0.5
    }
  ]
}
```

`id` becomes the file name (letters, digits, `-`, `_`, `.`). Every time must come from the transcript; do not round to whole seconds. The script reads `id`, `ranges`, `layout` and `cropX`; keep the rest of the plan in the Markdown file.

In `shorts-plan.md`, give a summary table first, then one section per clip:

```markdown
| # | Clip | Length | Score | Type |
| - | ---- | ------ | ----- | ---- |

## 01. [Title]  (00:01:24.0-00:01:41.9, 17.9 s)

**Why it stands alone:** ...
**Hook (0-2 s):** audio "..." · on-screen "..."
**Ranges / edit points:** ...
**On-screen text:** ...
**Captions:** shorts/01-....srt (re-timed to this clip; lines up only if the clip is cut at exactly these ranges), or: YouTube auto-captions
**Framing:** crop, cropX 0.5
**Title:** ... **Description:** ...
**Transcript of the clip:** the exact words kept, in order
```

### 5. Cut the clips or write the captions (only if asked, or offered as the next step)

```sh
node scripts/cut-commands.mjs shorts-plan.json --source long-video.mp4 --transcript captions.srt --out-dir shorts
sh shorts/cut-clips.sh
```

If the creator cuts in their own editor, write only the captions: `node scripts/cut-commands.mjs shorts-plan.json --captions-only --transcript captions.srt` (no `--source`, no `cut-clips.sh`). Each clip's **Captions:** line then names its `shorts/<id>.srt` and says it lines up only if the clip is cut at exactly the planned ranges.

`cut-commands.mjs` checks the plan (every range ends after it starts, no clip over 180 s) and stops with `ERROR` lines if something is wrong; fix the plan and run it again. It prints `WARN` for clips over 60 s (Content ID), overlapping ranges, and ranges past the last caption or holding no captions; act on each or say why it is fine. It writes `shorts/cut-clips.sh` with one FFmpeg command per clip (accurate seeking, jump cuts joined, 1080x1920, H.264/AAC, clips saved next to the script as `shorts/<id>.mp4`) and, with `--transcript`, a `shorts/<id>.srt` per clip re-timed to start at zero. `--layout` (`crop`, `blur` or `none`) applies to clips without their own `layout`. The script names the video once, in `SRC` at the top (a relative `--source` is stored relative to the script's folder, so the whole folder can be moved), and `sh shorts/cut-clips.sh /path/to/video.mp4` uses another copy. The video does not have to exist yet; the script stops with a clear message if it is missing when run. Run the shell script only if FFmpeg is installed and the user wants the files now; FFmpeg is free (LGPL 2.1+, some parts GPL) from https://ffmpeg.org/download.html. If they edit in their own editor, the plan's times are all they need.

Per-clip captions come from whole caption cues, so the first or last line may hold a few words that were trimmed off; say so, and fix those lines in the `.srt` if you trimmed mid-cue.

If the transcript is auto-generated (all lowercase, no punctuation), clean the text of each per-clip `.srt`: capitals, punctuation, and obvious mis-hearings only when you are certain. Leave timings and word order alone, and tell the creator to proofread the captions before uploading.

### 6. Deliver

Hand over `shorts-plan.md`, `shorts-plan.json`, and (if generated) `shorts/cut-clips.sh` and/or the per-clip `.srt` files. End with a short **Next steps**:

1. Cut (script above, their editor, or YouTube Studio's own clip tool, which links the source video automatically).
2. Upload each as a vertical video of 3 minutes or less (classified as a Short automatically); add the captions file.
3. Add the long video as each Short's **related video** in YouTube Studio (links in Shorts descriptions and comments are not clickable).
4. Space them out and note which hook types perform, to pick better next time.

## Quality bar

- Every clip makes sense to someone who never saw the long video.
- Every start and end time exists in the transcript, and the clip ends on its payoff.
- The first two seconds are written, not left as "the start of the segment".
- No clip is over 180 s; any clip over 60 s carries the music/Content ID warning.
- Titles at most 100 characters; no hook or title promises more than the clip delivers.
- The clip transcript in the plan matches the kept ranges.

## References

- `references/clip-selection.md`: moment types, scoring, hook rewrites (trim in, payoff first, on-screen line), edit points, captions, titles, counter-examples.
- `references/shorts-facts.md`: Shorts length, Content ID, related video links, Studio's clip tool, caption formats, with official sources and check dates.
