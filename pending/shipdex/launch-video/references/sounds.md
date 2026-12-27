# The best sound for each moment

Read this when you add sound to a film. `film.js` adds the sounds for typing and clicks by itself.

```js
f.sound("riser-1s-soft", 14).sound("data-number-land", 14);   // the riser starts early and ends at 14 s
f.sound("shimmer-short-soft", 18, 0.7);                       // quieter: 1 is normal
```

Give the second of the moment in the picture. Do not calculate the start of the sound: the film maker starts each file early enough. For a slide or a zoom, give the middle of the move. If the move starts fast and slows down, as `f.from` does, give the first quarter. A riser of 2 s needs 2 s of film before its moment.

## Choose

Find what happens on the screen. Take the first choice. Take the other choice only for the reason in the table.

| On the screen | First choice | Other choice |
|---|---|---|
| Text, an icon or a card appears | `pop-small-in`, `pop-medium-in` | `appear-materialise`: soft, like magic |
| Something goes away | `pop-small-out`, `appear-poof` | `appear-dissolve`: a soft end |
| Rows of a list appear one by one (up to 5) | `tone-step-1` to `tone-step-5` | `tick` for more than 5 rows |
| A panel or card slides in | `whoosh-medium-soft` | `whoosh-fast-soft` under 0.4 s, `whoosh-slow-soft` over 0.8 s |
| A small thing flies in, or a line draws | `swish-soft`, `zip-in-medium` | `zip-out-medium` when it leaves |
| A finger swipes on a phone | `swipe-medium-firm` | `swipe-fast-soft` |
| The camera zooms | `move-zoom-in`, `move-zoom-out` | `whoosh-slow-soft` for a zoom of 1 s or more |
| The scene changes | `reverse-whoosh-medium-soft` into the cut | `whoosh-slow-medium` |
| A mouse click, or a tap | `click` (made by `f.click`) | `click-mouse-medium`, `click-tap-medium` |
| A setting goes on or off | `click-toggle-on-medium`, `click-toggle-off-medium` |  |
| Typing | `key` (made by `f.type`) | `keyboard-return-medium` for the Return key |
| A message arrives, or goes out | `notification-message-in-soft`, `notification-message-out-soft` |  |
| An error: the problem at the start | `notification-error-soft` | `notification-failure-knock`, `digital-denied` |
| An agent or a job works | `digital-process-subtle` | `digital-scan-subtle` when it reads or scans, `data-progress-short` for a bar that fills |
| A task is done | `notification-success-soft` | `notification-success-chime`: clearer |
| A number counts up, then stops | `data-countup-medium` at the start, `data-number-land` at the end | `data-countup-short`, `data-countup-long` |
| A chart or a bar grows | `data-chart-reveal`, `data-bar-grow` |  |
| A sale or a payment | `money-register` | `money-card-tap`, `money-coin-drop` |
| A feature lights up | `shimmer-short-soft` | `tone-ding-mid` |
| Before the one big result | `riser-1s-soft`, `riser-2s-soft` | `riser-2s-strong`: more energy |
| The one big result | `data-number-land`, `shimmer-medium-bright` | `boom-hit-medium`: more weight |
| A big title hits | `impact-heavy-firm` | `cinematic-drum-big`: like a trailer |
| A screenshot or a photo | `mechanical-shutter-light` |  |
| A win or a party | `celebration-popper` | `celebration-applause-small` |
| The end card | `sting-warm-short`: friendly. `sting-minimal-short`: quiet. `sting-bold-short`: strong | `sting-tech-short`, `sting-bright-short` |

Nothing fits? [all-sounds.md](all-sounds.md) lists all 320 sounds, with what each one is for and what it is not for. It is long: read the list of groups, then search for the group or for a word.

Seven more sounds are made by code, are short and quiet, and need no file: `click`, `key`, `tick`, `pop`, `chime`, `thud`, `whoosh`.

## Keep it calm

- Use 3 to 5 different file sounds in one film. The same event always has the same sound.
- Use one build and one hit, for the one important result. Two big moments make both of them small.
- `soft` and `subtle` are for calm films and for films with a voice. `hard`, `strong` and `firm` are for fast films.
- `light` and `short` are for small things. `heavy` and `long` are for big things.
- Under a voice, use a gain of 0.5 to 0.8, and no boom, bass, drum or sting.
- Use one sound for the end card, or none. With music that ends well, use none.
- You cannot hear the film. Say so, and ask the user to listen one time before posting.

## Where the files come from

All 320 files are from [SFX Kit by Wyzowl](https://github.com/wyzowl/sfx-kit). The license is CC0: everyone can use them, also in ads, without credit. The table above uses the [guide of SFX Kit](https://github.com/wyzowl/sfx-kit/blob/main/GUIDE.md). See [the source](../assets/sounds/SOURCE.md) and [the license](../assets/sounds/LICENSE).

To add another sound, take it from a source that is CC0 or that the user owns. "Free" is not enough: Pixabay and Mixkit do not let you share the files in a project like this one.
