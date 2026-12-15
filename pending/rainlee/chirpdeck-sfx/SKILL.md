---
name: chirpdeck-sfx
description: Render short game sound effects from timestamped actions. Use for game jams, pickup streaks, footsteps, arcade feedback, or matching UI sounds to a gameplay clip. Produces individual WAVs, a timed audio preview and an event sheet offline.
compatibility: Python 3.9 or later with its standard library. No internet or API key needed.
license: See the Usage section below.
metadata:
  runtime: python3
  version: "1.0.0"
  author: Chirpdeck
---

# Sound for a game sequence

Use the actual gameplay beats to design a few distinct cues. A pickup should read clearly over movement, and a missed input should sound different from a successful tap even with the screen hidden.

## Choose the timing

Read the requested game actions and their timestamps. When working from a clip, convert each frame number to milliseconds by rounding 1000 times the frame number divided by the frame rate. Count from frame zero. If timing is unknown, make a short example and label it as a proposed timing pass.

Choose from these sounds.

| Cue | Use | Duration |
| --- | --- | --- |
| tap | Button press | 42 ms |
| step | Light footfall | 80 ms |
| land | Landing thump | 94 ms |
| hop | Upward jump | 138 ms |
| coin | Pickup | 207 ms |
| miss | Broken streak | 215 ms |
| heal | Recovery | 435 ms |
| win | Level complete | 693 ms |

## Render

Use a writable project directory as the working directory. Resolve `scripts/render.py` relative to this skill folder and pass its actual path to Python. Choose a new folder name. The script refuses existing paths.

For a jump through three pickups followed by a landing and a win, run this example from the skill folder.

```sh
python3 scripts/render.py --out jump-pass hop@0 coin@180 coin+4@345 coin+7@510 land@690 win@910
```

Each token uses a cue, an optional signed pitch offset in semitones and a start time in milliseconds after `@`. Use offsets from -12 to +12 and up to 64 events with starts between 0 and 30000 ms. Tuning leaves duration unchanged. For steps try `step@0 step-2@240 step@480 step+1@720`. For a miss, end a streak with `miss` and reset the next pickup to its base pitch.

## Check and deliver

Confirm that the script exits successfully and the reported event count matches the request. It reads back every WAV and verifies the samples. Inspect `events.csv` to check the sorted timings, pitches and filenames. Repeated cue and pitch pairs share one asset.

Listen to `preview.wav` against the game or provide it for listening if audio playback is unavailable. Overlapping notes can cause masking. If the printed mix gain falls well below one, try spacing out cues and render to a fresh directory. Only the preview mix is attenuated to leave headroom.

Deliver the preview, the event sheet and individual 48 kHz mono PCM16 WAVs. In a live game, trigger the individual cues from gameplay events. Ask before changing an existing audio implementation if the request only covers assets.

## Usage

You may use and adapt this skill locally and include its rendered sounds in personal and commercial games, apps and videos. Credit is optional. Please do not redistribute the sounds as a standalone audio library. The sound recipes and script were built with AI assistance.
