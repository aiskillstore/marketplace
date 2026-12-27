# All 320 sounds

From [SFX Kit by Wyzowl](https://github.com/wyzowl/sfx-kit), CC0. The words are from its data. For most films, the table in [sounds.md](sounds.md) is enough.

"Time" says which moment to give to `f.sound(name, time)`. "Move" is the length of the move or action, in seconds, that the sound fits.

- [Whooshes](#whooshes)
- [Swishes and zips](#swishes-and-zips)
- [Swipes](#swipes)
- [Reverse whooshes](#reverse-whooshes)
- [Risers and fallers](#risers-and-fallers)
- [Bounce, spin and zoom](#bounce-spin-and-zoom)
- [Impacts](#impacts)
- [Cinematic hits](#cinematic-hits)
- [Booms and bass](#booms-and-bass)
- [Pops](#pops)
- [Appear and vanish](#appear-and-vanish)
- [Shape changes](#shape-changes)
- [Interface](#interface)
- [Keyboard](#keyboard)
- [Writing and drawing](#writing-and-drawing)
- [Phone](#phone)
- [Mechanical](#mechanical)
- [Foley](#foley)
- [Everyday props](#everyday-props)
- [Notifications](#notifications)
- [Tones](#tones)
- [Shimmers](#shimmers)
- [Logo stings](#logo-stings)
- [Celebration](#celebration)
- [Time](#time)
- [Money](#money)
- [Digital](#digital)
- [Data](#data)

## Whooshes

| Name | Seconds | Move | What it is | Use it for | Not for | Time |
|---|---|---|---|---|---|---|
| `whoosh-fast-hard` | 0.25 | 0.12 to 0.44 | A fast, crisp whip of air with a bright edge and a little push behind it. | Whip pans; Fast cuts between scenes; Quick zooms | Calm or corporate pieces; Small UI details | the fastest point of the move |
| `whoosh-fast-medium` | 0.25 | 0.12 to 0.44 | A quick, clean swish of air with a defined middle. | Cards flicking in or out; Carousel and tab swipes; Menus and drawers opening | Very subtle micro-interactions (use soft); Slow, calm moves | the fastest point of the move |
| `whoosh-fast-soft` | 0.25 | 0.12 to 0.44 | A quick, gentle puff of air with a soft edge and no weight. | Small icons or text sliding in; A line of text changing; Tooltips, chips and small UI panels moving | Heavy objects; Big scene changes | the fastest point of the move |
| `whoosh-medium-hard` | 0.55 | 0.28 to 0.81 | A strong rush of air with a bright crack at its peak and weight behind it. | Big transitions between sections; Objects flying across the frame; Bold title moves | Calm or understated films; Small elements | the fastest point of the move |
| `whoosh-medium-medium` | 0.52 | 0.28 to 0.81 | A balanced swish of air: a clear rise, a defined peak and a smooth fade. | Standard scene transitions; Cards and screens sliding across; A device moving into frame | Tiny UI details; Very slow moves | the fastest point of the move |
| `whoosh-medium-soft` | 0.54 | 0.28 to 0.81 | A smooth, gentle sweep of air that rises and fades without an edge. | Panels sliding in; Gentle card reveals; Backgrounds shifting | Snappy, quick moves; Energetic edits | the fastest point of the move |
| `whoosh-slow-hard` | 1.02 | 0.52 to 1.5 | A big, slow rush of air: a deep swell, a bright peak and a long tail. | Large, dramatic moves; A big object passing slowly; Section openers | Small elements; Calm films | the fastest point of the move |
| `whoosh-slow-medium` | 1.00 | 0.52 to 1.5 | A slow, full sweep of air with a gentle swell and a long, settled tail. | Large panels or maps sliding; Slow pans across a scene; Deliberate reveals | Fast cuts; Small UI elements | the fastest point of the move |
| `whoosh-slow-soft` | 1.05 | 0.52 to 1.5 | A long, soft breath of air drifting past. | Slow camera drifts; Large shapes moving gently; Soft moves between calm scenes | Quick moves; Anything that needs energy | the fastest point of the move |

## Swishes and zips

| Name | Seconds | Move | What it is | Use it for | Not for | Time |
|---|---|---|---|---|---|---|
| `swish-hard` | 0.17 |  | A fast, sharp swish: a thin rod cutting the air. | Text, icons or arrows flicked into place; Quick cuts, wipes and whip transitions; A line or pointer sweeping across | Calm or understated films | the fastest point of the move |
| `swish-medium` | 0.20 |  | A quick, clean swish through the air, with a little whistle. | Text, icons or arrows flicked into place; Quick cuts, wipes and whip transitions; A line or pointer sweeping across | Slow, calm moves (use a whoosh) | the fastest point of the move |
| `swish-soft` | 0.22 |  | A soft, thin swish: something light flicked past. | Text, icons or arrows flicked into place; Quick cuts, wipes and whip transitions; A line or pointer sweeping across | Big, heavy moves (use a whoosh) | the fastest point of the move |
| `zip-in-hard` | 0.28 | 0.15 to 0.21 | A fast, bright zip that lands with a snap. | Icons, labels or badges zipping in and stopping; A line drawing to its end; Arrows reaching a target (add a light impact) | Calm or understated films; Things leaving (use zip out) | the end of the build |
| `zip-in-medium` | 0.35 | 0.19 to 0.26 | A quick zip in: rising to a stop. | Icons, labels or badges zipping in and stopping; A line drawing to its end; Arrows reaching a target (add a light impact) | Slow, calm moves (use a whoosh); Things leaving (use zip out) | the end of the build |
| `zip-in-soft` | 0.41 | 0.23 to 0.32 | Something small zipping gently into place. | Icons, labels or badges zipping in and stopping; A line drawing to its end; Arrows reaching a target (add a light impact) | Big, heavy moves (use a whoosh); Things leaving (use zip out) | the end of the build |
| `zip-out-hard` | 0.20 | 0.15 to 0.21 | A fast, bright zip launched away. | Elements leaving the frame quickly; Something sent flying: a message, a file; Swiping an item away | Calm or understated films; Things arriving (use zip in) | the moment it is let go |
| `zip-out-medium` | 0.26 | 0.19 to 0.26 | A quick zip out: off it goes, falling away. | Elements leaving the frame quickly; Something sent flying: a message, a file; Swiping an item away | Slow, calm moves (use a whoosh); Things arriving (use zip in) | the moment it is let go |
| `zip-out-soft` | 0.31 | 0.22 to 0.3 | Something zipping softly away. | Elements leaving the frame quickly; Something sent flying: a message, a file; Swiping an item away | Big, heavy moves (use a whoosh); Things arriving (use zip in) | the moment it is let go |

## Swipes

| Name | Seconds | Move | What it is | Use it for | Not for | Time |
|---|---|---|---|---|---|---|
| `swipe-fast-firm` | 0.20 | 0.14 to 0.19 | A quick, definite swipe: a fingertip pressed and flicked across glass. | Swiping between screens or photos; Dismissing a card or notification; Flicking through a carousel | Objects flying through the air (use a whoosh or swish); Very quiet, delicate scenes | the start |
| `swipe-fast-soft` | 0.21 | 0.14 to 0.19 | A light, quick flick of a fingertip across a screen. | Swiping between screens or photos; Dismissing a card or notification; Flicking through a carousel | Objects flying through the air (use a whoosh or swish); Moments that need to cut through music (use firm) | the start |
| `swipe-medium-firm` | 0.28 | 0.2 to 0.28 | A clear swipe across glass, with a crisp touch. | Swiping a card across in an app demo; Moving between tabs or pages; Swipe-to-unlock and swipe-to-confirm | Objects flying through the air (use a whoosh or swish); Very quiet, delicate scenes | the start |
| `swipe-medium-soft` | 0.29 | 0.2 to 0.28 | A soft fingertip swipe across a screen. | Swiping a card across in an app demo; Moving between tabs or pages; Swipe-to-unlock and swipe-to-confirm | Objects flying through the air (use a whoosh or swish); Moments that need to cut through music (use firm) | the start |
| `swipe-slow-firm` | 0.41 | 0.32 to 0.46 | A slow, pressed drag across glass. | Dragging an item to a new place; Scrubbing a slider or timeline; Slow pans of a map or image under a finger | Objects flying through the air (use a whoosh or swish); Very quiet, delicate scenes | the start |
| `swipe-slow-soft` | 0.43 | 0.32 to 0.46 | A slow, light drag of a fingertip across a screen. | Dragging an item to a new place; Scrubbing a slider or timeline; Slow pans of a map or image under a finger | Objects flying through the air (use a whoosh or swish); Moments that need to cut through music (use firm) | the start |

## Reverse whooshes

| Name | Seconds | Move | What it is | Use it for | Not for | Time |
|---|---|---|---|---|---|---|
| `reverse-whoosh-long-soft` | 1.35 | 0.91 to 1.23 | A long soft reverse whoosh: air drawn in, building to a sudden stop. | Something collapsing or shrinking into a point; The build into a hard cut, a hit or a reveal; An element pulled back into a button or icon | Moments that should land softly (it stops dead); Big, energetic moments (use strong) | the end of the build |
| `reverse-whoosh-long-strong` | 1.36 | 0.89 to 1.21 | A long strong, bright reverse whoosh: air drawn in, building to a sudden stop. | Something collapsing or shrinking into a point; The build into a hard cut, a hit or a reveal; An element pulled back into a button or icon | Moments that should land softly (it stops dead); Calm, understated films | the end of the build |
| `reverse-whoosh-medium-soft` | 0.86 | 0.52 to 0.71 | A soft reverse whoosh: air drawn in, building to a sudden stop. | Something collapsing or shrinking into a point; The build into a hard cut, a hit or a reveal; An element pulled back into a button or icon | Moments that should land softly (it stops dead); Big, energetic moments (use strong) | the end of the build |
| `reverse-whoosh-medium-strong` | 0.84 | 0.52 to 0.7 | A strong, bright reverse whoosh: air drawn in, building to a sudden stop. | Something collapsing or shrinking into a point; The build into a hard cut, a hit or a reveal; An element pulled back into a button or icon | Moments that should land softly (it stops dead); Calm, understated films | the end of the build |
| `reverse-whoosh-short-soft` | 0.51 | 0.25 to 0.34 | A short soft reverse whoosh: air drawn in, building to a sudden stop. | Something collapsing or shrinking into a point; The build into a hard cut, a hit or a reveal; An element pulled back into a button or icon | Moments that should land softly (it stops dead); Big, energetic moments (use strong) | the end of the build |
| `reverse-whoosh-short-strong` | 0.50 | 0.26 to 0.36 | A short strong, bright reverse whoosh: air drawn in, building to a sudden stop. | Something collapsing or shrinking into a point; The build into a hard cut, a hit or a reveal; An element pulled back into a button or icon | Moments that should land softly (it stops dead); Calm, understated films | the end of the build |

## Risers and fallers

| Name | Seconds | Move | What it is | Use it for | Not for | Time |
|---|---|---|---|---|---|---|
| `faller-1s-soft` | 0.86 | 0.74 to 0.9 | A 1-second soft, airy fall from its peak, descending and settling. | Something leaving, dropping or powering down; The release after a reveal; Transitions out of a section | Arrivals (use a rise or an impact); Big, energetic moments (use strong) | the moment it is let go |
| `faller-1s-strong` | 0.88 | 0.74 to 0.9 | A 1-second strong, bright fall from its peak, descending and settling. | Something leaving, dropping or powering down; The release after a reveal; Transitions out of a section | Arrivals (use a rise or an impact); Calm, understated films | the moment it is let go |
| `faller-2s-soft` | 1.83 | 1.59 to 1.95 | A 2-second soft, airy fall from its peak, descending and settling. | Something leaving, dropping or powering down; The release after a reveal; Transitions out of a section | Arrivals (use a rise or an impact); Big, energetic moments (use strong) | the moment it is let go |
| `faller-2s-strong` | 1.88 | 1.59 to 1.95 | A 2-second strong, bright fall from its peak, descending and settling. | Something leaving, dropping or powering down; The release after a reveal; Transitions out of a section | Arrivals (use a rise or an impact); Calm, understated films | the moment it is let go |
| `faller-4s-soft` | 3.86 | 3.18 to 3.88 | A 4-second soft, airy fall from its peak, descending and settling. | Something leaving, dropping or powering down; The release after a reveal; Transitions out of a section | Arrivals (use a rise or an impact); Big, energetic moments (use strong) | the moment it is let go |
| `faller-4s-strong` | 3.87 | 3.31 to 4.05 | A 4-second strong, bright fall from its peak, descending and settling. | Something leaving, dropping or powering down; The release after a reveal; Transitions out of a section | Arrivals (use a rise or an impact); Calm, understated films | the moment it is let go |
| `riser-1s-soft` | 1.19 | 0.82 to 1 | A 1-second soft, airy rise that builds to its peak at the end. | Building up to a reveal: a logo, a product, a big number; Leading into a new section; A short lift before something appears | Reveals that land before the rise ends: the peak is at its end; Big, energetic moments (use strong) | the end of the build |
| `riser-1s-strong` | 1.22 | 0.81 to 0.99 | A 1-second strong, bright rise that builds to its peak at the end. | Building up to a reveal: a logo, a product, a big number; Leading into a new section; A short lift before something appears | Reveals that land before the rise ends: the peak is at its end; Calm, understated films | the end of the build |
| `riser-2s-soft` | 2.19 | 1.68 to 2.06 | A 2-second soft, airy rise that builds to its peak at the end. | Building up to a reveal: a logo, a product, a big number; Leading into a new section; A short lift before something appears | Reveals that land before the rise ends: the peak is at its end; Big, energetic moments (use strong) | the end of the build |
| `riser-2s-strong` | 2.19 | 1.65 to 2.01 | A 2-second strong, bright rise that builds to its peak at the end. | Building up to a reveal: a logo, a product, a big number; Leading into a new section; A short lift before something appears | Reveals that land before the rise ends: the peak is at its end; Calm, understated films | the end of the build |
| `riser-4s-soft` | 4.18 | 3.3 to 4.04 | A 4-second soft, airy rise that builds to its peak at the end. | Building up to a reveal: a logo, a product, a big number; Leading into a new section; A long build under a title sequence | Reveals that land before the rise ends: the peak is at its end; Big, energetic moments (use strong) | the end of the build |
| `riser-4s-strong` | 4.19 | 3.27 to 4 | A 4-second strong, bright rise that builds to its peak at the end. | Building up to a reveal: a logo, a product, a big number; Leading into a new section; A long build under a title sequence | Reveals that land before the rise ends: the peak is at its end; Calm, understated films | the end of the build |

## Bounce, spin and zoom

| Name | Seconds | Move | What it is | Use it for | Not for | Time |
|---|---|---|---|---|---|---|
| `move-bounce` | 0.93 |  | A rubber ball bouncing to rest: bonk, bonk, bonk-bonk-bonk. | Elements bouncing into place; Playful, springy animation; A ball, a dot or a character bouncing | Serious or corporate scenes | the moment itself |
| `move-spin` | 1.14 | 0.92 to 1.3 | Something spinning fast, whirring up and winding down. | A logo, icon or wheel spinning; Loading and refreshing; A coin or a globe turning | Small, subtle moves (use a soft whoosh) | the start |
| `move-spring` | 0.90 | 0.36 to 0.51 | A coiled spring flicked: a wobbling boing. | Something springing up or popping out; Playful, cartoon moments; A jack-in-the-box reveal | Serious or corporate scenes | the start |
| `move-zoom-in` | 0.57 | 0.38 to 0.54 | Zooming in: air rushing nearer and rising to the moment it arrives. | Zooming into a detail or a screen; Pushing in on a scene; Focusing on one thing | Small, subtle moves (use a soft whoosh) | the end of the build |
| `move-zoom-out` | 0.55 | 0.34 to 0.48 | Zooming out: air falling away as it recedes. | Zooming out to the bigger picture; Pulling back from a scene; Revealing the whole | Small, subtle moves (use a soft whoosh) | the start |

## Impacts

| Name | Seconds | Move | What it is | Use it for | Not for | Time |
|---|---|---|---|---|---|---|
| `impact-deep-firm` | 1.15 |  | A deep, booming knock: a big object landing on a wooden stage. | Big, weighty landings with real bass; A title or object slamming down; Moments that need to be felt | On top of speech: the bass masks it; Small elements | the moment itself |
| `impact-deep-hard` | 1.21 |  | A deep, hard hit: a crisp crack over a heavy, rumbling low end. | Big, weighty landings with real bass; A title or object slamming down; Moments that need to be felt | On top of speech: the bass masks it; Small elements | the moment itself |
| `impact-deep-soft` | 1.28 |  | A deep, bass-heavy thud: something big landing on something soft. | Big, weighty landings with real bass; A title or object slamming down; Moments that need to be felt | On top of speech: the bass masks it; Small elements | the moment itself |
| `impact-heavy-firm` | 0.30 |  | A deep, weighty knock: a heavy object landing on a wooden floor. | Big elements landing; A product or device set down with weight; Section openers and emphatic beats | Small elements | the moment itself |
| `impact-heavy-hard` | 0.30 |  | A big, solid hit: crisp on top and deep underneath. | Big elements landing; A product or device set down with weight; Section openers and emphatic beats | Small elements; Calm, softly spoken films | the moment itself |
| `impact-heavy-soft` | 0.32 |  | A heavy, muffled thump: weight landing on something soft. | Big elements landing; A product or device set down with weight; Section openers and emphatic beats | Small elements; Moments that need a crisp edge | the moment itself |
| `impact-light-firm` | 0.10 |  | A light wooden tap: a small object set down on a table. | Small elements landing or snapping into place; Icons dropping into a grid; Labels and tags settling | Big, heavy moves | the moment itself |
| `impact-light-hard` | 0.09 |  | A light, crisp tick: a small, hard object landing on stone. | Small elements landing or snapping into place; Icons dropping into a grid; Labels and tags settling | Big, heavy moves; Calm, softly spoken films | the moment itself |
| `impact-light-soft` | 0.17 |  | A light, muffled landing: something small dropping onto a cushion. | Small elements landing or snapping into place; Icons dropping into a grid; Labels and tags settling | Big, heavy moves; Moments that need a crisp edge | the moment itself |
| `impact-medium-firm` | 0.17 |  | A solid knock: a medium-sized object landing on wood. | Cards and panels landing; Objects dropping into frame; A title setting into place | Tiny details | the moment itself |
| `impact-medium-hard` | 0.16 |  | A crisp, solid hit with a short, bright edge. | Cards and panels landing; Objects dropping into frame; A title setting into place | Tiny details; Calm, softly spoken films | the moment itself |
| `impact-medium-soft` | 0.21 |  | A soft, padded thud: something landing on fabric. | Cards and panels landing; Objects dropping into frame; A title setting into place | Tiny details; Moments that need a crisp edge | the moment itself |

## Cinematic hits

| Name | Seconds | Move | What it is | Use it for | Not for | Time |
|---|---|---|---|---|---|---|
| `cinematic-drum-big` | 2.18 |  | A giant drum struck hard: the crack of the stick and a big, deep boom. | Title slams and trailer beats; A logo or product landing with force; Dramatic reveals | On top of speech: the bass masks it; Calm, understated or friendly films | the moment itself |
| `cinematic-drum-massive` | 3.33 |  | A colossal drum hit: a crack, then a huge boom sinking into a vast hall. | Title slams and trailer beats; A logo or product landing with force; Dramatic reveals | On top of speech: the bass masks it; Calm, understated or friendly films | the moment itself |
| `cinematic-metal-big` | 2.12 |  | A big metal hit: a deep clang of steel ringing on. | Industrial, engineering and tech reveals; A heavy, hard statement; Strength, machines and steel | On top of speech: the bass masks it; Calm, understated or friendly films | the moment itself |
| `cinematic-metal-massive` | 3.22 |  | A massive metal hit: a great steel beam struck, its clang ringing into a vast hall. | Industrial, engineering and tech reveals; A heavy, hard statement; Strength, machines and steel | On top of speech: the bass masks it; Calm, understated or friendly films | the moment itself |
| `cinematic-slam-big` | 2.23 |  | A big slam: a heavy wooden door crashing shut in a hall. | A door closing on a scene, or an ending; Something final: done, locked, decided; A hard cut to black | On top of speech: the bass masks it; Calm, understated or friendly films | the moment itself |
| `cinematic-slam-massive` | 3.14 |  | A massive slam: a huge door crashing shut, its frame rattling, the hall booming. | A door closing on a scene, or an ending; Something final: done, locked, decided; A hard cut to black | On top of speech: the bass masks it; Calm, understated or friendly films | the moment itself |
| `cinematic-thunder-big` | 3.81 |  | A thunderclap: a sharp crack and a rolling rumble. | A shock or a big turn in the story; A dramatic warning or reveal; Power, scale and storms | On top of speech: the bass masks it; Calm, understated or friendly films | the moment itself |
| `cinematic-thunder-massive` | 4.94 |  | A massive thunderclap overhead: a crack tearing into a long, deep roll. | A shock or a big turn in the story; A dramatic warning or reveal; Power, scale and storms | On top of speech: the bass masks it; Calm, understated or friendly films | the moment itself |

## Booms and bass

| Name | Seconds | Move | What it is | Use it for | Not for | Time |
|---|---|---|---|---|---|---|
| `bass-808-long` | 2.55 |  | A long 808-style bass that slides down to F at the end. | A punchy accent on a beat or a cut; Modern, energetic edits and social videos; A title or a number hitting with bass | On top of speech: its low end masks it; Small elements and UI | the moment itself |
| `bass-808-medium` | 1.47 |  | An 808-style bass that rings on: a tuned bass kick on C. | A punchy accent on a beat or a cut; Modern, energetic edits and social videos; A title or a number hitting with bass | On top of speech: its low end masks it; Small elements and UI | the moment itself |
| `bass-808-short` | 0.68 |  | A short, punchy 808-style bass: a tuned bass kick on C. | A punchy accent on a beat or a cut; Modern, energetic edits and social videos; A title or a number hitting with bass | On top of speech: its low end masks it; Small elements and UI | the moment itself |
| `bass-rumble-long` | 4.68 | 3.26 to 4.6 | A long, deep rumble: a quake building and settling. | Tension building under a scene; Something huge approaching, or the ground shaking; Under a dramatic reveal | On top of speech: its low end masks it; Small elements and UI | the start |
| `bass-rumble-medium` | 2.81 | 1.8 to 2.54 | A low rumble of about three seconds: distant thunder, the ground shaking. | Tension building under a scene; Something huge approaching, or the ground shaking; Under a dramatic reveal | On top of speech: its low end masks it; Small elements and UI | the start |
| `bass-rumble-short` | 1.53 | 0.97 to 1.36 | A quick low rumble, rolling in and away. | Tension building under a scene; Something huge approaching, or the ground shaking; Under a dramatic reveal | On top of speech: its low end masks it; Small elements and UI | the start |
| `bass-sub-drop-long` | 3.91 |  | A long sub drop of about four seconds, sinking slowly away. | The moment after a build: a reveal, a logo or a big statement; Scene changes and title cards with weight; The bottom dropping out | On top of speech: its low end masks it; Small elements and UI | the moment itself |
| `bass-sub-drop-medium` | 2.15 |  | A sub drop of about two seconds: deep and falling, felt more than heard. | The moment after a build: a reveal, a logo or a big statement; Scene changes and title cards with weight; The bottom dropping out | On top of speech: its low end masks it; Small elements and UI | the moment itself |
| `bass-sub-drop-short` | 1.18 |  | A short sub drop: a deep tone dropping away, about a second. | The moment after a build: a reveal, a logo or a big statement; Scene changes and title cards with weight; The bottom dropping out | On top of speech: its low end masks it; Small elements and UI | the moment itself |
| `boom-drop-medium` | 3.44 |  | A deep drop: a boom sinking, with a low roll under it. | The reveal after a build (a riser or reverse whoosh into it); A bold opening or a section opener; A dramatic pause: the bottom dropping out | On top of speech: its low end masks it; Small elements and UI | the moment itself |
| `boom-drop-soft` | 2.90 |  | A soft boom that sinks away. | The reveal after a build (a riser or reverse whoosh into it); A bold opening or a section opener; A dramatic pause: the bottom dropping out | On top of speech: its low end masks it; Small elements and UI | the moment itself |
| `boom-drop-strong` | 4.29 |  | A huge, sinking drop with a rolling rumble: the biggest moment. | The reveal after a build (a riser or reverse whoosh into it); A bold opening or a section opener; A dramatic pause: the bottom dropping out | On top of speech: its low end masks it; Small elements and UI | the moment itself |
| `boom-hit-medium` | 1.30 |  | A deep, rounded boom with a warm hall. | A title card or logo landing with weight; A big statement or a key number; A scene change with impact | On top of speech: its low end masks it; Small elements and UI | the moment itself |
| `boom-hit-soft` | 1.02 |  | A soft, deep boom: a big drum struck gently in a hall. | A title card or logo landing with weight; A big statement or a key number; A scene change with impact | On top of speech: its low end masks it; Small elements and UI | the moment itself |
| `boom-hit-strong` | 1.69 |  | A big, deep boom that fills the room. | A title card or logo landing with weight; A big statement or a key number; A scene change with impact | On top of speech: its low end masks it; Small elements and UI | the moment itself |

## Pops

| Name | Seconds | Move | What it is | Use it for | Not for | Time |
|---|---|---|---|---|---|---|
| `pop-large-bubble` | 0.21 |  | A deep, round bubble bloop. | Playful appear moments; Chat bubbles and messages appearing; Light, friendly reveals | Serious or corporate moments; Tiny details | the moment itself |
| `pop-large-in` | 0.11 |  | A full, round pop with a little puff of air. | Elements appearing or scaling up into view; Icons, badges and stickers popping in; Points on a chart appearing | Things leaving the screen (use pop out); Tiny details | the moment itself |
| `pop-large-out` | 0.11 |  | A low, soft pop that sinks away. | Elements disappearing or scaling down; Closing or dismissing something; Removing an item from a list | Things arriving (use pop in); Tiny details | the moment itself |
| `pop-medium-bubble` | 0.13 |  | A clean bubble plip with a small one after it. | Playful appear moments; Chat bubbles and messages appearing; Light, friendly reveals | Serious or corporate moments | the moment itself |
| `pop-medium-in` | 0.06 |  | A round, friendly pop that lifts into place. | Elements appearing or scaling up into view; Icons, badges and stickers popping in; Points on a chart appearing | Things leaving the screen (use pop out) | the moment itself |
| `pop-medium-out` | 0.07 |  | A soft pop that falls away as something disappears. | Elements disappearing or scaling down; Closing or dismissing something; Removing an item from a list | Things arriving (use pop in) | the moment itself |
| `pop-small-bubble` | 0.08 |  | A tiny water-bubble blip, light and quick. | Playful appear moments; Chat bubbles and messages appearing; Light, friendly reveals | Serious or corporate moments; Big shapes | the moment itself |
| `pop-small-in` | 0.04 |  | A tiny, bright pop that lifts as it appears. | Elements appearing or scaling up into view; Icons, badges and stickers popping in; Points on a chart appearing | Things leaving the screen (use pop out); Big shapes | the moment itself |
| `pop-small-out` | 0.05 |  | A tiny, soft pop that drops away. | Elements disappearing or scaling down; Closing or dismissing something; Removing an item from a list | Things arriving (use pop in); Big shapes | the moment itself |

## Appear and vanish

| Name | Seconds | Move | What it is | Use it for | Not for | Time |
|---|---|---|---|---|---|---|
| `appear-burst` | 1.00 |  | Something bursting apart: a pop, a thump and pieces scattering. | A bubble or shape bursting; Breaking free, breaking through; An explosion of ideas or confetti | Things that simply slide or fade (a whoosh suits those) | the moment itself |
| `appear-dissolve` | 1.15 | 0.78 to 1.1 | Something dissolving into fine particles that drift away. | An element dissolving or breaking into particles; Problems or data fading away; Soft exits | Things that simply slide or fade (a whoosh suits those) | the start |
| `appear-flip-quick` | 0.18 | 0.13 to 0.18 | A card flipping over quickly, landing with a light tap. | A card flipping to reveal its back; Tiles turning over; Quick reveals | Things that simply slide or fade (a whoosh suits those) | the end of the build |
| `appear-flip-slow` | 0.44 | 0.34 to 0.48 | A panel turning over slowly, landing softly. | A big panel or page turning over; Before and after reveals; Considered reveals | Things that simply slide or fade (a whoosh suits those) | the end of the build |
| `appear-materialise` | 1.21 | 0.93 to 1.32 | Something materialising: particles gathering in and settling. | An element appearing out of particles; A product or idea taking shape; Soft, magical entrances | Things that simply slide or fade (a whoosh suits those) | the start |
| `appear-poof` | 0.62 |  | A poof: something vanishing in a puff of smoke, a few glints as it clears. | Something vanishing, magically; An icon or problem disappearing; A quick change of scene | Things that simply slide or fade (a whoosh suits those) | the moment itself |

## Shape changes

| Name | Seconds | Move | What it is | Use it for | Not for | Time |
|---|---|---|---|---|---|---|
| `transform-deflate` | 0.89 | 0.69 to 1.08 | Air going out of a balloon, its note falling, the neck fluttering. | A shape or balloon going flat; Deflated hopes, a let-down; Something losing air or value | Hard, mechanical movements (use whooshes or impacts) | the start |
| `transform-empty` | 0.95 | 0.73 to 1.14 | Water draining away with a gurgle. | Something running out or draining; Losing resources or time; Emptying a container | Hard, mechanical movements (use whooshes or impacts) | the start |
| `transform-fill` | 1.22 | 0.94 to 1.47 | Water filling a glass, its note rising as it fills. | A container or bar filling up; Progress, capacity, a goal filling; Pouring a drink | Hard, mechanical movements (use whooshes or impacts) | the start |
| `transform-grow` | 0.69 | 0.54 to 0.85 | Something growing: a swell of air rising, with a stretching creak. | A shape, icon or chart growing; Growth, progress, scaling up; A plant or an idea growing | Hard, mechanical movements (use whooshes or impacts) | the start |
| `transform-inflate` | 0.89 | 0.7 to 1.09 | A balloon inflating: air rushing in, its note rising. | A shape or balloon growing; Prices or numbers inflating; Something pumping up | Hard, mechanical movements (use whooshes or impacts) | the start |
| `transform-morph` | 0.80 | 0.62 to 0.97 | A soft, liquid morph: a shape reshaping itself. | A shape morphing into another; Icons transforming; Liquid, playful transitions | Hard, mechanical movements (use whooshes or impacts) | the start |
| `transform-shrink` | 0.60 | 0.46 to 0.72 | Something shrinking: air falling away, tucking in at the end. | A shape or icon shrinking away; Reducing costs, size or effort; Something tucking into a smaller space | Hard, mechanical movements (use whooshes or impacts) | the start |
| `transform-stretch` | 0.60 | 0.47 to 0.73 | Rubber stretching, squeaking higher as it tightens. | A shape stretching or pulling; Elastic, bouncy animation; Stretching a budget or a resource | Hard, mechanical movements (use whooshes or impacts) | the start |

## Interface

| Name | Seconds | Move | What it is | Use it for | Not for | Time |
|---|---|---|---|---|---|---|
| `click-button-firm` | 0.02 |  | A firm, bright button click with a little snap. | Pressing on-screen buttons; Submitting a form; Confirming a choice | Rapid repeated clicks (use soft or medium) | the moment itself |
| `click-button-medium` | 0.02 |  | A clean, crisp button click. | Pressing on-screen buttons; Submitting a form; Confirming a choice | Very quiet, delicate moments (use soft) | the moment itself |
| `click-button-soft` | 0.02 |  | A gentle, soft press of a small button. | Pressing on-screen buttons; Submitting a form; Confirming a choice | Moments that need to be noticed over music | the moment itself |
| `click-clap-firm` | 0.15 |  | A sharp, bright hand clap. | A moment of celebration or praise; Marking a beat or a start (a clapper); Something done well | Rapid repeated clicks (use soft or medium) | the moment itself |
| `click-clap-medium` | 0.17 |  | A single hand clap. | A moment of celebration or praise; Marking a beat or a start (a clapper); Something done well | Very quiet, delicate moments (use soft) | the moment itself |
| `click-clap-soft` | 0.18 |  | A soft, cupped hand clap. | A moment of celebration or praise; Marking a beat or a start (a clapper); Something done well | Moments that need to be noticed over music | the moment itself |
| `click-clip-firm` | 0.06 |  | A firm metal clip snapping shut with a ring. | Attaching a file or a document; Pinning, clipping or fastening something; Paperwork being put together | Rapid repeated clicks (use soft or medium) | the moment itself |
| `click-clip-medium` | 0.05 |  | A spring clip snapping shut on paper. | Attaching a file or a document; Pinning, clipping or fastening something; Paperwork being put together | Very quiet, delicate moments (use soft) | the moment itself |
| `click-clip-soft` | 0.05 |  | A small clip closing gently on paper. | Attaching a file or a document; Pinning, clipping or fastening something; Paperwork being put together | Moments that need to be noticed over music | the moment itself |
| `click-hover-firm` | 0.01 |  | A small, crisp tick: a hover that wants to be noticed. | A cursor moving over buttons, links or menu items; A highlight stepping through a list; Scrolling past items, one tick each | Rapid repeated clicks (use soft or medium); Clicks and presses (use button, tap or mouse) | the moment itself |
| `click-hover-medium` | 0.01 |  | A tiny, light tick for a hover or a highlight moving. | A cursor moving over buttons, links or menu items; A highlight stepping through a list; Scrolling past items, one tick each | Very quiet, delicate moments (use soft); Clicks and presses (use button, tap or mouse) | the moment itself |
| `click-hover-soft` | 0.01 |  | The faintest tick: a cursor gliding over something. | A cursor moving over buttons, links or menu items; A highlight stepping through a list; Scrolling past items, one tick each | Moments that need to be noticed over music; Clicks and presses (use button, tap or mouse) | the moment itself |
| `click-latch-firm` | 0.04 |  | A firm latch: a sharp, definite click with a metal tick. | A push button locking in: record, power, select; A pen click: writing, signing, noting; Something set and held | Rapid repeated clicks (use soft or medium) | the moment itself |
| `click-latch-medium` | 0.04 |  | A push button catching: the spring, then a crisp click home. | A push button locking in: record, power, select; A pen click: writing, signing, noting; Something set and held | Very quiet, delicate moments (use soft) | the moment itself |
| `click-latch-soft` | 0.04 |  | A soft push button latching, like a pen clicking. | A push button locking in: record, power, select; A pen click: writing, signing, noting; Something set and held | Moments that need to be noticed over music | the moment itself |
| `click-mouse-firm` | 0.09 |  | A firm, crisp mouse click with a clear release. | Mouse clicks in software demos; A cursor clicking a link or button; Selecting text or an item | Rapid repeated clicks (use soft or medium); Touchscreen taps (use tap) | the moment itself |
| `click-mouse-medium` | 0.09 |  | A natural mouse click: the press and its release. | Mouse clicks in software demos; A cursor clicking a link or button; Selecting text or an item | Very quiet, delicate moments (use soft); Touchscreen taps (use tap) | the moment itself |
| `click-mouse-soft` | 0.10 |  | A quiet mouse click, down and up. | Mouse clicks in software demos; A cursor clicking a link or button; Selecting text or an item | Moments that need to be noticed over music; Touchscreen taps (use tap) | the moment itself |
| `click-rocker-firm` | 0.05 |  | A firm rocker switch: a solid, chunky clunk, like a power switch. | A power switch: on, off, start; A physical switch on a device; A firm, chunky change of state | Rapid repeated clicks (use soft or medium) | the moment itself |
| `click-rocker-medium` | 0.04 |  | A rocker switch: it tips over and lands with a chunky clunk. | A power switch: on, off, start; A physical switch on a device; A firm, chunky change of state | Very quiet, delicate moments (use soft) | the moment itself |
| `click-rocker-soft` | 0.04 |  | A soft rocker switch: a tip and a gentle clunk. | A power switch: on, off, start; A physical switch on a device; A firm, chunky change of state | Moments that need to be noticed over music | the moment itself |
| `click-snap-firm` | 0.12 |  | A sharp, bright finger snap. | Just like that: a change done in an instant; A transition on a snap of the fingers; An idea, a trick, a magic moment | Rapid repeated clicks (use soft or medium) | the moment itself |
| `click-snap-medium` | 0.13 |  | A clean finger snap. | Just like that: a change done in an instant; A transition on a snap of the fingers; An idea, a trick, a magic moment | Very quiet, delicate moments (use soft) | the moment itself |
| `click-snap-soft` | 0.15 |  | A soft finger snap. | Just like that: a change done in an instant; A transition on a snap of the fingers; An idea, a trick, a magic moment | Moments that need to be noticed over music | the moment itself |
| `click-tap-firm` | 0.02 |  | A firm, definite tap with a crisp tick. | Touchscreen taps in app demos; A finger tapping a card or tile; Selecting an item on a phone screen | Rapid repeated clicks (use soft or medium); Mouse clicks (use mouse) | the moment itself |
| `click-tap-medium` | 0.02 |  | A clear tap on a screen, with a faint glassy tick. | Touchscreen taps in app demos; A finger tapping a card or tile; Selecting an item on a phone screen | Very quiet, delicate moments (use soft); Mouse clicks (use mouse) | the moment itself |
| `click-tap-soft` | 0.02 |  | A soft fingertip tap on glass. | Touchscreen taps in app demos; A finger tapping a card or tile; Selecting an item on a phone screen | Moments that need to be noticed over music; Mouse clicks (use mouse) | the moment itself |
| `click-toggle-firm` | 0.04 |  | A firm, definite switch: a crisp tick and snap. | Switching a setting on or off; Checkboxes and switches; Changing a mode | Rapid repeated clicks (use soft or medium) | the moment itself |
| `click-toggle-medium` | 0.04 |  | A neat toggle: tick, then a clear snap into place. | Switching a setting on or off; Checkboxes and switches; Changing a mode | Very quiet, delicate moments (use soft) | the moment itself |
| `click-toggle-off-firm` | 0.05 |  | A firm switch off: a crisp tick and a low, solid snap. | Turning a setting or feature off; A switch or checkbox going inactive; Disabling, muting, stopping | Rapid repeated clicks (use soft or medium) | the moment itself |
| `click-toggle-off-medium` | 0.05 |  | A switch flipping off: tick, then a lower, duller snap. | Turning a setting or feature off; A switch or checkbox going inactive; Disabling, muting, stopping | Very quiet, delicate moments (use soft) | the moment itself |
| `click-toggle-off-soft` | 0.05 |  | A soft switch flipping off: a tick falling into a dull snap. | Turning a setting or feature off; A switch or checkbox going inactive; Disabling, muting, stopping | Moments that need to be noticed over music | the moment itself |
| `click-toggle-on-firm` | 0.04 |  | A firm switch on: a crisp tick and a bright, definite snap. | Turning a setting or feature on; A switch or checkbox becoming active; Enabling, unlocking, starting | Rapid repeated clicks (use soft or medium) | the moment itself |
| `click-toggle-on-medium` | 0.03 |  | A switch flipping on: tick, then a bright snap above it. | Turning a setting or feature on; A switch or checkbox becoming active; Enabling, unlocking, starting | Very quiet, delicate moments (use soft) | the moment itself |
| `click-toggle-on-soft` | 0.04 |  | A soft switch flipping on: a light tick rising into a snap. | Turning a setting or feature on; A switch or checkbox becoming active; Enabling, unlocking, starting | Moments that need to be noticed over music | the moment itself |
| `click-toggle-soft` | 0.05 |  | A soft switch flip: a light tick, then a gentle snap. | Switching a setting on or off; Checkboxes and switches; Changing a mode | Moments that need to be noticed over music | the moment itself |

## Keyboard

| Name | Seconds | Move | What it is | Use it for | Not for | Time |
|---|---|---|---|---|---|---|
| `keyboard-letter-firm` | 0.08 |  | A firm, crisp keypress. | One character appearing; A keyboard shortcut being pressed; Building your own typing to match on-screen text | Long runs of typing (use a typing run); Quiet, delicate scenes | the moment itself |
| `keyboard-letter-medium` | 0.08 |  | A natural keypress: the key going down and coming back up. | One character appearing; A keyboard shortcut being pressed; Building your own typing to match on-screen text | Long runs of typing (use a typing run) | the moment itself |
| `keyboard-letter-soft` | 0.09 |  | A soft keypress and its quiet release. | One character appearing; A keyboard shortcut being pressed; Building your own typing to match on-screen text | Long runs of typing (use a typing run) | the moment itself |
| `keyboard-return-firm` | 0.09 |  | A firm, decisive Return: send, submit, done. | Pressing Enter to send, submit or search; The end of a typed line; A decisive keyboard moment | Long runs of typing (use a typing run); Quiet, delicate scenes | the moment itself |
| `keyboard-return-medium` | 0.10 |  | A Return key press: a fuller knock with a hint of rattle. | Pressing Enter to send, submit or search; The end of a typed line; A decisive keyboard moment | Long runs of typing (use a typing run) | the moment itself |
| `keyboard-return-soft` | 0.11 |  | A soft press of the Return key, a little fuller than a letter. | Pressing Enter to send, submit or search; The end of a typed line; A decisive keyboard moment | Long runs of typing (use a typing run) | the moment itself |
| `keyboard-space-firm` | 0.12 |  | A firm space bar: a deeper knock and a clear release. | A word finishing in a typing animation; The gap between typed words; Single key moments with weight | Long runs of typing (use a typing run); Quiet, delicate scenes | the moment itself |
| `keyboard-space-medium` | 0.10 |  | A space bar press with a hint of stabiliser rattle. | A word finishing in a typing animation; The gap between typed words; Single key moments with weight | Long runs of typing (use a typing run) | the moment itself |
| `keyboard-space-soft` | 0.12 |  | A soft space bar press, a little lower and wider than a key. | A word finishing in a typing animation; The gap between typed words; Single key moments with weight | Long runs of typing (use a typing run) | the moment itself |
| `keyboard-typing-quick-long` | 3.15 | 2.81 to 3.44 | Quick typing for a full line of text. | Text being typed into a field or document; Typing that lasts about 3.1 seconds; Fast, confident typing: search boxes, chat | Text that appears all at once (use a single key or nothing); Typing much longer than the run: loop a medium run instead of stretching it | the start |
| `keyboard-typing-quick-medium` | 1.66 | 1.44 to 1.76 | Quick, fluent typing, about a short phrase. | Text being typed into a field or document; Typing that lasts about 1.6 seconds; Fast, confident typing: search boxes, chat | Text that appears all at once (use a single key or nothing); Typing much longer than the run: loop a medium run instead of stretching it | the start |
| `keyboard-typing-quick-short` | 0.73 | 0.58 to 0.71 | A quick burst of typing: a word or two. | Text being typed into a field or document; Typing that lasts about 0.75 seconds; Fast, confident typing: search boxes, chat | Text that appears all at once (use a single key or nothing); Typing much longer than the run: loop a medium run instead of stretching it | the start |
| `keyboard-typing-steady-long` | 3.08 | 2.73 to 3.34 | Steady typing for a full line of text. | Text being typed into a field or document; Typing that lasts about 3.1 seconds; Calm, deliberate typing: forms, documents | Text that appears all at once (use a single key or nothing); Typing much longer than the run: loop a medium run instead of stretching it | the start |
| `keyboard-typing-steady-medium` | 1.53 | 1.34 to 1.64 | Steady typing, about a short phrase. | Text being typed into a field or document; Typing that lasts about 1.6 seconds; Calm, deliberate typing: forms, documents | Text that appears all at once (use a single key or nothing); Typing much longer than the run: loop a medium run instead of stretching it | the start |
| `keyboard-typing-steady-short` | 0.79 | 0.66 to 0.81 | A short burst of steady typing: a word or two. | Text being typed into a field or document; Typing that lasts about 0.75 seconds; Calm, deliberate typing: forms, documents | Text that appears all at once (use a single key or nothing); Typing much longer than the run: loop a medium run instead of stretching it | the start |

## Writing and drawing

| Name | Seconds | Move | What it is | Use it for | Not for | Time |
|---|---|---|---|---|---|---|
| `writing-chalk-draw` | 1.01 | 0.8 to 1.13 | Chalk on a blackboard, drawing a few long strokes. | Lines, arrows, shapes and diagrams being drawn; Whiteboard animations; Sketching an idea | Typed text (use keyboard); Loud moments: it's a quiet, close sound | the start |
| `writing-chalk-tick` | 0.24 |  | Chalk on a blackboard, ticking a box. | A checkbox being ticked; A to-do list done; Approving something | Typed text (use keyboard); Loud moments: it's a quiet, close sound | the moment itself |
| `writing-chalk-write` | 1.37 | 1.13 to 1.6 | Chalk on a blackboard, writing a word or two. | Handwritten words appearing; Whiteboard and hand-drawn explainers; Notes, signatures and labels being written | Typed text (use keyboard); Loud moments: it's a quiet, close sound | the start |
| `writing-eraser` | 0.76 | 0.63 to 0.89 | A rubber eraser rubbing out pencil on paper. | Mistakes being rubbed out; Changing a plan or a sketch | Typed text (use keyboard); Loud moments: it's a quiet, close sound | the start |
| `writing-highlighter` | 0.38 | 0.3 to 0.42 | A highlighter swept across a line of text. | Highlighting a key line or number; Marking what matters | Typed text (use keyboard); Loud moments: it's a quiet, close sound | the start |
| `writing-marker-draw` | 1.06 | 0.84 to 1.19 | A marker on a whiteboard, drawing a few long strokes. | Lines, arrows, shapes and diagrams being drawn; Whiteboard animations; Sketching an idea | Typed text (use keyboard); Loud moments: it's a quiet, close sound | the start |
| `writing-marker-tick` | 0.24 |  | A marker on a whiteboard, ticking a box. | A checkbox being ticked; A to-do list done; Approving something | Typed text (use keyboard); Loud moments: it's a quiet, close sound | the moment itself |
| `writing-marker-write` | 1.34 | 1.11 to 1.56 | A marker on a whiteboard, writing a word or two. | Handwritten words appearing; Whiteboard and hand-drawn explainers; Notes, signatures and labels being written | Typed text (use keyboard); Loud moments: it's a quiet, close sound | the start |
| `writing-pen-draw` | 1.27 | 1.04 to 1.46 | A pen on paper, drawing a few long strokes. | Lines, arrows, shapes and diagrams being drawn; Whiteboard animations; Sketching an idea | Typed text (use keyboard); Loud moments: it's a quiet, close sound | the start |
| `writing-pen-tick` | 0.24 |  | A pen on paper, ticking a box. | A checkbox being ticked; A to-do list done; Approving something | Typed text (use keyboard); Loud moments: it's a quiet, close sound | the moment itself |
| `writing-pen-write` | 1.33 | 1.1 to 1.55 | A pen on paper, writing a word or two. | Handwritten words appearing; Whiteboard and hand-drawn explainers; Notes, signatures and labels being written | Typed text (use keyboard); Loud moments: it's a quiet, close sound | the start |
| `writing-pencil-draw` | 1.45 | 1.21 to 1.7 | A pencil on paper, drawing a few long strokes. | Lines, arrows, shapes and diagrams being drawn; Whiteboard animations; Sketching an idea | Typed text (use keyboard); Loud moments: it's a quiet, close sound | the start |
| `writing-pencil-tick` | 0.24 |  | A pencil on paper, ticking a box. | A checkbox being ticked; A to-do list done; Approving something | Typed text (use keyboard); Loud moments: it's a quiet, close sound | the moment itself |
| `writing-pencil-write` | 1.19 | 0.98 to 1.39 | A pencil on paper, writing a word or two. | Handwritten words appearing; Whiteboard and hand-drawn explainers; Notes, signatures and labels being written | Typed text (use keyboard); Loud moments: it's a quiet, close sound | the start |
| `writing-scribble` | 1.00 | 0.82 to 1.16 | A quick, busy pencil scribble. | Scribbling out a mistake; Busy brainstorming | Typed text (use keyboard); Loud moments: it's a quiet, close sound | the start |
| `writing-wipe` | 0.74 | 0.59 to 0.84 | A whiteboard eraser wiping the board clean. | Clearing a whiteboard between scenes; A fresh start | Typed text (use keyboard); Loud moments: it's a quiet, close sound | the start |

## Phone

| Name | Seconds | Move | What it is | Use it for | Not for | Time |
|---|---|---|---|---|---|---|
| `phone-keypad` | 1.12 |  | Six keys dialled, each with its keypad tone. | Dialling a number; Calling support or sales; Entering a code | On top of speech: its tones sit in the voice's range | the moment itself |
| `phone-ring-classic` | 2.91 |  | A classic telephone ring: bells rattling, twice. | A call in a classic or retro scene; Phones ringing off the hook: demand; Old ways of doing things | On top of speech: its tones sit in the voice's range | the moment itself |
| `phone-ring-modern` | 2.08 |  | A modern ringtone: a short kalimba figure, played twice. | An incoming call on a smartphone; Customers calling, sales and support; Answering, connecting | On top of speech: its tones sit in the voice's range | the moment itself |
| `phone-vibrate-hand` | 0.34 |  | A phone buzzing once in the hand. | A quick alert on a phone in hand; Haptic feedback in an app demo; A reminder | Scenes with no phone in them: a buzz reads as a phone | the moment itself |
| `phone-vibrate-table` | 1.12 |  | A phone vibrating on a table, twice: a buzzing rattle. | A message or call arriving on a phone; Notifications piling up; A phone on a desk in a scene | Scenes with no phone in them: a buzz reads as a phone | the moment itself |

## Mechanical

| Name | Seconds | Move | What it is | Use it for | Not for | Time |
|---|---|---|---|---|---|---|
| `mechanical-latch-heavy` | 0.19 |  | A door latch catching: a slide and a solid click home. | A door, lid or panel closing; Something clicking securely into place; Locking a card or module in | Small, delicate UI (use light) | the moment itself |
| `mechanical-latch-light` | 0.11 |  | A small latch clicking shut, like a cabinet door. | A door, lid or panel closing; Something clicking securely into place; Locking a card or module in | Big, heavy objects (use heavy) | the moment itself |
| `mechanical-lock-heavy` | 0.46 |  | A deadbolt locking: pins turning, then a heavy clunk. | Security and privacy moments: data locked, account secured; Unlocking a feature; A padlock icon closing | Small, delicate UI (use light) | the moment itself |
| `mechanical-lock-light` | 0.29 |  | A small lock turning: pin clicks and a light bolt. | Security and privacy moments: data locked, account secured; Unlocking a feature; A padlock icon closing | Big, heavy objects (use heavy) | the moment itself |
| `mechanical-ratchet-heavy` | 0.53 | 0.46 to 0.57 | A heavier ratchet, slower and deeper clicks. | A dial or knob being turned; Values stepping up or down; Tightening or adjusting something | Small, delicate UI (use light) | the start |
| `mechanical-ratchet-light` | 0.40 | 0.35 to 0.43 | A small dial or ratchet turning, quick clicks. | A dial or knob being turned; Values stepping up or down; Tightening or adjusting something | Big, heavy objects (use heavy) | the start |
| `mechanical-shutter-heavy` | 0.18 |  | A camera's mirror and shutter: a fuller, slower ka-chunk. | A screenshot or photo being taken; Capturing a moment, snapshot transitions; Camera icons | Small, delicate UI (use light) | the moment itself |
| `mechanical-shutter-light` | 0.11 |  | A compact camera shutter: a quick ka-chik. | A screenshot or photo being taken; Capturing a moment, snapshot transitions; Camera icons | Big, heavy objects (use heavy) | the moment itself |
| `mechanical-slider-heavy` | 0.73 | 0.55 to 0.68 | A wooden drawer sliding shut. | A drawer or panel sliding shut; A slider control moving to its end; Sliding a tray or card into place | Small, delicate UI (use light) | the end of the build |
| `mechanical-slider-light` | 0.44 | 0.38 to 0.47 | A small slider gliding to its stop. | A drawer or panel sliding shut; A slider control moving to its end; Sliding a tray or card into place | Big, heavy objects (use heavy) | the end of the build |
| `mechanical-switch-heavy` | 0.10 |  | A heavy switch thrown: a deep, solid clack. | A setting switched on; Lights or power coming on; A physical-feeling toggle | Small, delicate UI (use light) | the moment itself |
| `mechanical-switch-light` | 0.03 |  | A light switch flicked: a crisp snap. | A setting switched on; Lights or power coming on; A physical-feeling toggle | Big, heavy objects (use heavy) | the moment itself |

## Foley

| Name | Seconds | Move | What it is | Use it for | Not for | Time |
|---|---|---|---|---|---|---|
| `foley-card-slide` | 0.36 | 0.3 to 0.38 | A card slid across a table: a smooth little zip. | Cards dealt or placed; Business or credit cards; Tickets and labels | Single taps (use touch) | the start |
| `foley-card-touch` | 0.05 |  | A stiff card set down: a short, crisp tack. | Cards dealt or placed; Business or credit cards; Tickets and labels | Long movements (use slide) | the moment itself |
| `foley-fabric-slide` | 0.44 | 0.35 to 0.44 | A cloth swish, soft and airy. | Clothing, bags and soft products; Gentle, human touches; Covers lifting | Single taps (use touch) | the start |
| `foley-fabric-touch` | 0.27 |  | A soft pat and rustle of fabric. | Clothing, bags and soft products; Gentle, human touches; Covers lifting | Long movements (use slide) | the moment itself |
| `foley-glass-slide` | 0.65 | 0.47 to 0.58 | Glass gliding on a surface, faintly singing. | Glasses and bottles; Glass screens and panels; A toast or a clink of success | Single taps (use touch) | the start |
| `foley-glass-touch` | 0.47 |  | A glass clink that rings out. | Glasses and bottles; Glass screens and panels; A toast or a clink of success | Long movements (use slide); Rapid repeats: it rings | the moment itself |
| `foley-paper-slide` | 0.49 | 0.4 to 0.5 | Paper sliding across a desk: a soft, dry hiss. | Documents, letters and invoices appearing; Pages turning or notes being handled; Paperwork and forms | Single taps (use touch) | the start |
| `foley-paper-touch` | 0.31 |  | A sheet of paper handled: a quick crinkle and rustle. | Documents, letters and invoices appearing; Pages turning or notes being handled; Paperwork and forms | Long movements (use slide) | the moment itself |
| `foley-plastic-slide` | 0.41 | 0.32 to 0.39 | Plastic sliding: a bright, light scrape. | Plastic products and packaging; Devices and cases; Containers opening or being set down | Single taps (use touch) | the start |
| `foley-plastic-touch` | 0.08 |  | A hollow tap on plastic. | Plastic products and packaging; Devices and cases; Containers opening or being set down | Long movements (use slide) | the moment itself |
| `foley-wood-slide` | 0.58 | 0.47 to 0.59 | Wood sliding on wood: a grainy rub. | Wooden objects and furniture; Knocking on a surface; Natural, crafted products | Single taps (use touch) | the start |
| `foley-wood-touch` | 0.13 |  | A knuckle knock on wood. | Wooden objects and furniture; Knocking on a surface; Natural, crafted products | Long movements (use slide) | the moment itself |

## Everyday props

| Name | Seconds | Move | What it is | Use it for | Not for | Time |
|---|---|---|---|---|---|---|
| `props-book-close` | 0.20 |  | A book closing: a puff of air and a thud of its cover. | Closing a chapter or a case; Finished: done reading or learning; Education and books | Abstract ideas better shown with a UI or motion sound | the moment itself |
| `props-box-open` | 0.69 | 0.55 to 0.75 | A cardboard box opening: two flaps scraping and thumping open. | Unboxing a product; A delivery arriving; Opening something new | Abstract ideas better shown with a UI or motion sound | the start |
| `props-doorbell` | 1.71 |  | A doorbell: two chime bars, ding and dong. | Someone at the door: a visitor, a delivery; Opportunity knocking; Home and deliveries | Abstract ideas better shown with a UI or motion sound | the moment itself |
| `props-drip` | 1.42 |  | Water dripping into a basin: plink, plink. | A leak, a drip, waste; Water, plumbing and saving water; Time passing slowly | Abstract ideas better shown with a UI or motion sound | the moment itself |
| `props-page-turn` | 0.54 | 0.42 to 0.57 | A page turning: lifted at the corner, swung over and falling flat. | Turning to the next page or chapter; Reports, documents and guides; Moving on to the next step | Abstract ideas better shown with a UI or motion sound | the start |
| `props-scissors` | 0.19 |  | Scissors sliding and snipping through paper. | Cutting costs, prices or red tape; Cutting something out or to size; Crafts and making | Abstract ideas better shown with a UI or motion sound | the moment itself |
| `props-shop-bell` | 1.42 |  | A shop door bell: a small brass bell jingling on its spring. | A customer walking into a shop; Retail, small businesses and cafés; A new arrival | Abstract ideas better shown with a UI or motion sound | the moment itself |
| `props-splash` | 0.67 |  | Something dropping into water: a plop, a splash and drops falling back. | Something dropping into water; Diving in, taking the plunge; Drinks, water and cleaning | Abstract ideas better shown with a UI or motion sound | the moment itself |
| `props-tape` | 0.61 | 0.51 to 0.69 | Sticky tape peeled off its roll in a quick, rising rip. | Packing and sealing a parcel; Fixing or sticking something together; Shipping and e-commerce | Abstract ideas better shown with a UI or motion sound | the start |
| `props-zip` | 0.61 | 0.53 to 0.71 | A zip pulled: its teeth clicking by, faster and faster. | Packing a bag, zipping up; Closing or securing something; Travel and clothing | Abstract ideas better shown with a UI or motion sound | the start |

## Notifications

| Name | Seconds | Move | What it is | Use it for | Not for | Time |
|---|---|---|---|---|---|---|
| `notification-alert-clear` | 0.66 |  | A bright double ding: an alert. | A new alert or warning; A badge or banner calling attention; Reminders | Calm, reassuring moments; Quiet, delicate scenes (use soft) | the moment itself |
| `notification-alert-soft` | 0.46 |  | A warm double note: something needs a look. | A new alert or warning; A badge or banner calling attention; Reminders | Calm, reassuring moments; Moments that must cut through loud music (use clear) | the moment itself |
| `notification-attention-clear` | 0.55 |  | A single ringing chime. | Asking the viewer to look; A gentle prompt or tip; Knocking: someone's here, something new | Under busy music: it's gentle; Quiet, delicate scenes (use soft) | the moment itself |
| `notification-attention-soft` | 0.33 |  | A knock-knock on wood. | Asking the viewer to look; A gentle prompt or tip; Knocking: someone's here, something new | Under busy music: it's gentle; Moments that must cut through loud music (use clear) | the moment itself |
| `notification-error-clear` | 0.91 |  | A clear, falling two-note chime: an error, without alarm. | A failed action or a wrong input; A cross or warning icon; Something that needs fixing | Positive moments; Quiet, delicate scenes (use soft) | the moment itself |
| `notification-error-soft` | 0.57 |  | A soft, falling two-note marimba: something's not right, gently. | A failed action or a wrong input; A cross or warning icon; Something that needs fixing | Positive moments; Moments that must cut through loud music (use clear) | the moment itself |
| `notification-failure-deflate` | 0.54 |  | Air whistling down, like a balloon letting go: a playful fail. | A wrong answer, a mistake or a failed attempt; A cross, a warning or something that didn't work; Before and after: the 'before' moment | Positive moments; Serious errors that need urgency (use an alert) | the moment itself |
| `notification-failure-fall` | 1.32 |  | Two bells falling a minor third: not quite. | A wrong answer, a mistake or a failed attempt; A cross, a warning or something that didn't work; Before and after: the 'before' moment | Positive moments; Serious errors that need urgency (use an alert) | the moment itself |
| `notification-failure-knock` | 0.32 |  | Two wooden knocks, the second lower: nope. | A wrong answer, a mistake or a failed attempt; A cross, a warning or something that didn't work; Before and after: the 'before' moment | Positive moments; Serious errors that need urgency (use an alert) | the moment itself |
| `notification-failure-low` | 0.70 |  | A single low, soft note: a quiet no. | A wrong answer, a mistake or a failed attempt; A cross, a warning or something that didn't work; Before and after: the 'before' moment | Positive moments; Serious errors that need urgency (use an alert) | the moment itself |
| `notification-failure-minor` | 0.75 |  | A soft marimba chord falling in a minor key: a gentle letdown. | A wrong answer, a mistake or a failed attempt; A cross, a warning or something that didn't work; Before and after: the 'before' moment | Positive moments; Serious errors that need urgency (use an alert) | the moment itself |
| `notification-failure-pluck` | 0.32 |  | A muted pluck falling a fourth: a dud. | A wrong answer, a mistake or a failed attempt; A cross, a warning or something that didn't work; Before and after: the 'before' moment | Positive moments; Serious errors that need urgency (use an alert) | the moment itself |
| `notification-failure-thud` | 0.98 |  | A dull, low bonk: that didn't work. | A wrong answer, a mistake or a failed attempt; A cross, a warning or something that didn't work; Before and after: the 'before' moment | Positive moments; Serious errors that need urgency (use an alert) | the moment itself |
| `notification-failure-wobble` | 0.54 |  | A kalimba note bending down as it rings: womp. | A wrong answer, a mistake or a failed attempt; A cross, a warning or something that didn't work; Before and after: the 'before' moment | Positive moments; Serious errors that need urgency (use an alert) | the moment itself |
| `notification-message-in-clear` | 0.61 |  | A bubble and a bright ping: a message arrives. | A message or email arriving; A chat bubble appearing; A new notification on a phone | Sending (use message out); Quiet, delicate scenes (use soft) | the moment itself |
| `notification-message-in-soft` | 0.42 |  | A little bubble and a warm note: a new message. | A message or email arriving; A chat bubble appearing; A new notification on a phone | Sending (use message out); Moments that must cut through loud music (use clear) | the moment itself |
| `notification-message-out-clear` | 0.57 |  | A quick airy send with a bright little ping. | A message or email being sent; Sharing or posting; Something flying off to someone | Receiving (use message in); Quiet, delicate scenes (use soft) | the moment itself |
| `notification-message-out-soft` | 0.28 |  | A soft puff of air with a small note: sent. | A message or email being sent; Sharing or posting; Something flying off to someone | Receiving (use message in); Moments that must cut through loud music (use clear) | the moment itself |
| `notification-success-bubble` | 0.64 |  | A bubble and two bright notes: a playful success. | A task done, a goal reached, a right answer; A tick, a badge or a reward appearing; Positive results and progress | Errors and warnings | the moment itself |
| `notification-success-chime` | 0.96 |  | Two bells rising a fifth: a clear, bright success. | A task done, a goal reached, a right answer; A tick, a badge or a reward appearing; Positive results and progress | Errors and warnings | the moment itself |
| `notification-success-clear` | 0.61 |  | A bright, rising three-note chime: success. | A task completed or a form submitted; A tick or checkmark appearing; Goals reached, positive results | Errors or warnings; Quiet, delicate scenes (use soft) | the moment itself |
| `notification-success-ding-ding` | 0.99 |  | Two quick bell dings: correct! | A task done, a goal reached, a right answer; A tick, a badge or a reward appearing; Positive results and progress | Errors and warnings | the moment itself |
| `notification-success-fanfare` | 0.52 |  | A little marimba ta-da: two quick chords, resolving. | A task done, a goal reached, a right answer; A tick, a badge or a reward appearing; Positive results and progress | Errors and warnings | the moment itself |
| `notification-success-flourish` | 0.54 |  | A fast marimba run up to a high, ringing note: achieved. | A task done, a goal reached, a right answer; A tick, a badge or a reward appearing; Positive results and progress | Errors and warnings | the moment itself |
| `notification-success-pluck` | 1.16 |  | A plucked string rising a fourth: a warm, simple yes. | A task done, a goal reached, a right answer; A tick, a badge or a reward appearing; Positive results and progress | Errors and warnings | the moment itself |
| `notification-success-soft` | 0.53 |  | A warm, rising three-note marimba arpeggio: done. | A task completed or a form submitted; A tick or checkmark appearing; Goals reached, positive results | Errors or warnings; Moments that must cut through loud music (use clear) | the moment itself |
| `notification-success-sparkle` | 0.63 |  | A quick kalimba arpeggio up an octave, with a few glints: delight. | A task done, a goal reached, a right answer; A tick, a badge or a reward appearing; Positive results and progress | Errors and warnings | the moment itself |
| `notification-success-warm` | 0.68 |  | A soft, rolled marimba chord: quietly done. | A task done, a goal reached, a right answer; A tick, a badge or a reward appearing; Positive results and progress | Errors and warnings | the moment itself |

## Tones

| Name | Seconds | Move | What it is | Use it for | Not for | Time |
|---|---|---|---|---|---|---|
| `tone-ding-high` | 0.81 |  | A small bell's clear ding (E, high). | Highlighting a key point, a feature or a benefit; A tick, an answer or a result appearing; An idea: the lightbulb moment | Errors or warnings | the moment itself |
| `tone-ding-low` | 1.14 |  | A small bell's clear ding (G, low). | Highlighting a key point, a feature or a benefit; A tick, an answer or a result appearing; An idea: the lightbulb moment | Errors or warnings | the moment itself |
| `tone-ding-mid` | 1.06 |  | A small bell's clear ding (C, middle). | Highlighting a key point, a feature or a benefit; A tick, an answer or a result appearing; An idea: the lightbulb moment | Errors or warnings | the moment itself |
| `tone-step-1` | 0.51 |  | Step 1 of 5: a soft marimba note (C), each one higher. | Words, lines or list items appearing one by one: step 1 for the first, 2 for the second…; Bullet points and checklists building up; Icons or cards appearing in a row | Items appearing all at once (use a single pop); Lists longer than five: there are five steps | the moment itself |
| `tone-step-2` | 0.45 |  | Step 2 of 5: a soft marimba note (E), each one higher. | Words, lines or list items appearing one by one: step 1 for the first, 2 for the second…; Bullet points and checklists building up; Icons or cards appearing in a row | Items appearing all at once (use a single pop); Lists longer than five: there are five steps | the moment itself |
| `tone-step-3` | 0.40 |  | Step 3 of 5: a soft marimba note (G), each one higher. | Words, lines or list items appearing one by one: step 1 for the first, 2 for the second…; Bullet points and checklists building up; Icons or cards appearing in a row | Items appearing all at once (use a single pop); Lists longer than five: there are five steps | the moment itself |
| `tone-step-4` | 0.37 |  | Step 4 of 5: a soft marimba note (A), each one higher. | Words, lines or list items appearing one by one: step 1 for the first, 2 for the second…; Bullet points and checklists building up; Icons or cards appearing in a row | Items appearing all at once (use a single pop); Lists longer than five: there are five steps | the moment itself |
| `tone-step-5` | 0.35 |  | Step 5 of 5: a soft marimba note (C), each one higher. | Words, lines or list items appearing one by one: step 1 for the first, 2 for the second…; Bullet points and checklists building up; Icons or cards appearing in a row | Items appearing all at once (use a single pop); Lists longer than five: there are five steps | the moment itself |

## Shimmers

| Name | Seconds | Move | What it is | Use it for | Not for | Time |
|---|---|---|---|---|---|---|
| `shimmer-long-bright` | 2.07 |  | A long shimmer: a bright cloud of glassy glints. | Positive reveals: a result, a product, a logo; Elements lighting up or being highlighted; A slow, lingering reveal | Negative or serious moments; Fast edits | the moment itself |
| `shimmer-long-soft` | 1.92 |  | A long shimmer: a few soft, glassy glints that ring out gently. | Gentle highlights: a feature, a benefit, a tick; Elements lighting up or being highlighted; A slow, lingering reveal | Negative or serious moments; Fast edits | the moment itself |
| `shimmer-long-sparkle` | 1.85 |  | A long shimmer: a dense, tinkling sparkle, high and light. | Magic moments: something new, delightful or premium; Elements lighting up or being highlighted; A slow, lingering reveal | Negative or serious moments; Fast edits | the moment itself |
| `shimmer-medium-bright` | 1.11 |  | A shimmer: a bright cloud of glassy glints. | Positive reveals: a result, a product, a logo; Elements lighting up or being highlighted; A quick highlight | Negative or serious moments | the moment itself |
| `shimmer-medium-soft` | 1.13 |  | A shimmer: a few soft, glassy glints that ring out gently. | Gentle highlights: a feature, a benefit, a tick; Elements lighting up or being highlighted; A quick highlight | Negative or serious moments | the moment itself |
| `shimmer-medium-sparkle` | 1.10 |  | A shimmer: a dense, tinkling sparkle, high and light. | Magic moments: something new, delightful or premium; Elements lighting up or being highlighted; A quick highlight | Negative or serious moments | the moment itself |
| `shimmer-short-bright` | 0.51 |  | A short shimmer: a bright cloud of glassy glints. | Positive reveals: a result, a product, a logo; Elements lighting up or being highlighted; A quick highlight | Negative or serious moments | the moment itself |
| `shimmer-short-soft` | 0.48 |  | A short shimmer: a few soft, glassy glints that ring out gently. | Gentle highlights: a feature, a benefit, a tick; Elements lighting up or being highlighted; A quick highlight | Negative or serious moments | the moment itself |
| `shimmer-short-sparkle` | 0.53 |  | A short shimmer: a dense, tinkling sparkle, high and light. | Magic moments: something new, delightful or premium; Elements lighting up or being highlighted; A quick highlight | Negative or serious moments | the moment itself |

## Logo stings

| Name | Seconds | Move | What it is | Use it for | Not for | Time |
|---|---|---|---|---|---|---|
| `sting-airy-long` | 4.65 |  | An airy sting: air swelling slowly into a soft bell and glass tones that hang in a big room. | Calm, caring brands: health, wellbeing, finance; Soft, elegant end cards; Reflective or hopeful endings | Mid-film transitions: a sting says 'ending' or 'brand moment'; On top of speech: time its hit to a pause in the voice | the moment itself |
| `sting-airy-short` | 3.14 |  | An airy sting: a breath into a soft bell over hanging glass tones. | Calm, caring brands: health, wellbeing, finance; Soft, elegant end cards; Reflective or hopeful endings | Mid-film transitions: a sting says 'ending' or 'brand moment'; On top of speech: time its hit to a pause in the voice | the moment itself |
| `sting-bold-long` | 2.63 |  | A bold sting: air building into a deep drum hit and a struck chord in a big hall. | Energetic, confident brands; Big openings and launch films; A title card that should land hard | Mid-film transitions: a sting says 'ending' or 'brand moment'; On top of speech: time its hit to a pause in the voice | the moment itself |
| `sting-bold-short` | 1.71 |  | A bold sting: a quick pull of air into a deep drum, a knock and a struck chord. | Energetic, confident brands; Big openings and launch films; A title card that should land hard | Mid-film transitions: a sting says 'ending' or 'brand moment'; On top of speech: time its hit to a pause in the voice | the moment itself |
| `sting-bright-long` | 3.21 |  | A bright sting: glints climbing into a bell chord and a long, glittering shimmer. | Premium or tech brands; A logo or product reveal that should sparkle; Launches and announcements | Mid-film transitions: a sting says 'ending' or 'brand moment'; On top of speech: time its hit to a pause in the voice | the moment itself |
| `sting-bright-short` | 1.53 |  | A bright sting: glass glints into a bell chord, with a shimmer trailing off. | Premium or tech brands; A logo or product reveal that should sparkle; Launches and announcements | Mid-film transitions: a sting says 'ending' or 'brand moment'; On top of speech: time its hit to a pause in the voice | the moment itself |
| `sting-minimal-long` | 2.22 |  | A minimal sting: a breath of air into a single bell over a soft low note. | Understated, elegant brands; A quiet end card; Calm films where a big sting would jar | Mid-film transitions: a sting says 'ending' or 'brand moment'; On top of speech: time its hit to a pause in the voice | the moment itself |
| `sting-minimal-short` | 1.26 |  | A minimal sting: two kalimba notes, rising. | Understated, elegant brands; A quiet end card; Calm films where a big sting would jar | Mid-film transitions: a sting says 'ending' or 'brand moment'; On top of speech: time its hit to a pause in the voice | the moment itself |
| `sting-playful-long` | 2.03 |  | A playful sting: plucked strings bouncing in like a ball, landing on a bright chord with a pop. | Fun, consumer and family brands; Apps, games and playful products; Light-hearted endings | Mid-film transitions: a sting says 'ending' or 'brand moment'; On top of speech: time its hit to a pause in the voice | the moment itself |
| `sting-playful-short` | 1.24 |  | A playful sting: two plucks bounce into a bright pluck chord with a wood block and a bubble. | Fun, consumer and family brands; Apps, games and playful products; Light-hearted endings | Mid-film transitions: a sting says 'ending' or 'brand moment'; On top of speech: time its hit to a pause in the voice | the moment itself |
| `sting-tech-long` | 4.36 |  | A tech sting: a scan sweeping up through data pips into a clean digital chord and a sparkle. | Software, SaaS and tech brands; Product and feature launches; Data, AI and digital services | Mid-film transitions: a sting says 'ending' or 'brand moment'; On top of speech: time its hit to a pause in the voice | the moment itself |
| `sting-tech-short` | 3.14 |  | A tech sting: a few data pips and a flick of glitch into a clean digital chord. | Software, SaaS and tech brands; Product and feature launches; Data, AI and digital services | Mid-film transitions: a sting says 'ending' or 'brand moment'; On top of speech: time its hit to a pause in the voice | the moment itself |
| `sting-warm-long` | 2.48 |  | A warm marimba sting: a gentle run up into a rich chord that rings and settles. | Friendly, human brands; A logo at the end of an explainer; Warm, reassuring endings | Mid-film transitions: a sting says 'ending' or 'brand moment'; On top of speech: time its hit to a pause in the voice | the moment itself |
| `sting-warm-short` | 1.67 |  | A warm marimba sting: a quick roll up into a rich, rounded chord. | Friendly, human brands; A logo at the end of an explainer; Warm, reassuring endings | Mid-film transitions: a sting says 'ending' or 'brand moment'; On top of speech: time its hit to a pause in the voice | the moment itself |

## Celebration

| Name | Seconds | Move | What it is | Use it for | Not for | Time |
|---|---|---|---|---|---|---|
| `celebration-applause-big` | 4.58 | 3.53 to 4.32 | A crowd applauding in a hall. | A big achievement or launch; An award, an event, a stage; Celebrating with customers or a community | Serious or sensitive moments; On top of speech: it's busy | the start |
| `celebration-applause-small` | 2.94 | 2.6 to 3.17 | A few people applauding warmly. | Praise for a person or a team; A small win or a milestone; A presentation or a demo ending | Serious or sensitive moments; On top of speech: it's busy | the start |
| `celebration-confetti` | 2.05 |  | A burst of confetti: a soft puff, then tiny paper flakes falling. | Confetti falling on screen; A success moment lingering; Celebrations and parties | Serious or sensitive moments; On top of speech: it's busy | the moment itself |
| `celebration-fireworks` | 3.33 |  | A firework: a rocket whistling up, a boom and a crackling shower. | Big launches and grand openings; New year, festivals and records; A grand finale | Serious or sensitive moments; On top of speech: it's busy | the moment itself |
| `celebration-popper` | 0.95 |  | A party popper: a sharp pop and streamers rustling out. | Congratulations, birthdays, anniversaries; A celebration starting; A new feature or milestone unveiled | Serious or sensitive moments; On top of speech: it's busy | the moment itself |

## Time

| Name | Seconds | Move | What it is | Use it for | Not for | Time |
|---|---|---|---|---|---|---|
| `time-alarm` | 2.31 | 1.89 to 2.31 | An alarm clock ringing: a hammer rattling between two bells. | Wake-up calls, reminders; A problem demanding attention; Starting the day | Calm scenes; On top of speech: it's loud and long | the start |
| `time-clock` | 3.04 | 2.75 to 3.36 | A clock ticking: tick, tock, once a second. | Time passing, waiting; Saving time, deadlines, schedules; Loop it under a scene | Moments that need no sense of time | the start |
| `time-clock-fast` | 2.53 | 2.29 to 2.8 | Fast, urgent ticking: twice a second. | Time running out, urgency; A deadline approaching; Tension before a reveal | Moments that need no sense of time | the start |
| `time-countdown` | 3.60 |  | A countdown: three beeps a second apart, then a higher beep on go. | 3, 2, 1, go: launches and starts; Counting down to a reveal; Races and challenges | Moments that need no sense of time | the moment itself |
| `time-stopwatch` | 1.63 |  | A stopwatch: a click to start, fine ticking, a click to stop. | Timing something: speed, records, races; How long something takes; Quick results | Moments that need no sense of time | the moment itself |
| `time-timer` | 1.10 |  | A timer finishing: a click and a bright ting-ting. | Time's up, done, ready; Cooking and processes finishing; A task complete | Moments that need no sense of time | the moment itself |

## Money

| Name | Seconds | Move | What it is | Use it for | Not for | Time |
|---|---|---|---|---|---|---|
| `money-card-tap` | 0.27 |  | A contactless card tapped on a reader, and its beep. | Paying by card or phone; Checkout and payments; A transaction approved | Abstract money moments that are better as a chart or a number (use data sounds) | the moment itself |
| `money-coin-drop` | 0.68 |  | A coin dropped on a table: it rings, bounces and rattles flat. | A saving or a small payment; Tips, change, a coin of the realm; One coin landing on a graph or pile | Abstract money moments that are better as a chart or a number (use data sounds) | the moment itself |
| `money-coin-spin` | 2.06 | 1.49 to 1.86 | A coin spinning on a table, rattling faster until it lies still. | A decision hanging: a coin toss; Money in motion; Waiting for a result | Abstract money moments that are better as a chart or a number (use data sounds) | the end of the build |
| `money-coin-stack` | 0.86 |  | Coins set down on a stack, one by one: short, dry chinks. | Savings growing step by step; Counting coins, adding up; A stack chart rising | Abstract money moments that are better as a chart or a number (use data sounds) | the moment itself |
| `money-coins-pour` | 1.12 | 0.9 to 1.12 | A handful of coins poured onto a pile: a dense, short clatter. | Savings, revenue or rewards piling up; A jackpot or a big win; Money flowing in | Abstract money moments that are better as a chart or a number (use data sounds) | the start |
| `money-notes` | 0.81 | 0.7 to 0.87 | Banknotes being counted, flicked through one by one. | Counting money, cash payments; Wages, budgets and costs; Saving up | Abstract money moments that are better as a chart or a number (use data sounds) | the start |
| `money-register` | 0.91 |  | A cash register: a key, the bell's ching and the drawer sliding open. | A sale made, revenue in; Ka-ching: profit, pricing and offers; Shops and retail | Abstract money moments that are better as a chart or a number (use data sounds) | the moment itself |

## Digital

| Name | Seconds | Move | What it is | Use it for | Not for | Time |
|---|---|---|---|---|---|---|
| `digital-blip-clear` | 0.16 |  | A clean, bright blip. | Small digital events: a data point, a selection; A cursor or highlight moving between items; Status changes | Natural, physical subjects (use foley, impacts or whooshes); Quiet, delicate scenes (use subtle) | the moment itself |
| `digital-blip-subtle` | 0.14 |  | A soft, low digital blip. | Small digital events: a data point, a selection; A cursor or highlight moving between items; Status changes | Natural, physical subjects (use foley, impacts or whooshes); Moments that must cut through music (use clear) | the moment itself |
| `digital-breach` | 0.92 |  | A security breach: an urgent two-tone alarm, three times. | A security breach or threat detected; A system alert or alarm; Something urgent going wrong | Calm, natural or friendly scenes | the moment itself |
| `digital-corrupt` | 0.65 | 0.54 to 0.76 | Data corrupting: a slice of data stuttering, crushed and smeared. | A data error or a corrupted file; A screen or text breaking up; Glitch transitions | Calm, natural or friendly scenes; On top of speech: its noise masks the voice | the start |
| `digital-decrypt` | 1.26 |  | Decrypted: a scramble slowing and resolving into a clean, rising chime. | Decrypted, unlocked, access granted; A password cracked or a code solved; Data made safe | Calm, natural or friendly scenes | the moment itself |
| `digital-denied` | 0.35 |  | Access denied: two short, low buzzes. | Access denied, a wrong password, a blocked action; A security block or firewall; A rejected payment or login | Calm, natural or friendly scenes | the moment itself |
| `digital-glitch-clear` | 0.24 |  | A crisp little glitch, stepping in pitch. | A digital error or interference; A screen or text glitching; Switching between digital states | Natural, physical subjects (use foley, impacts or whooshes); Quiet, delicate scenes (use subtle) | the moment itself |
| `digital-glitch-subtle` | 0.16 |  | A gentle, clean stutter. | A digital error or interference; A screen or text glitching; Switching between digital states | Natural, physical subjects (use foley, impacts or whooshes); Moments that must cut through music (use clear) | the moment itself |
| `digital-hacker` | 1.57 | 1.29 to 1.82 | Hacker chatter: a terminal pouring out data in tiny ticks and blips. | Hacking, code running, a terminal at work; Data being extracted or analysed; Cyber security scenes | Calm, natural or friendly scenes; On top of speech: its noise masks the voice | the start |
| `digital-interference` | 0.87 | 0.72 to 1.02 | Electrical interference: a buzz stuttering on and off with crackle. | A signal being disrupted or hacked; Faulty electronics or a power problem; Tension in a tech scene | Calm, natural or friendly scenes; On top of speech: its noise masks the voice | the start |
| `digital-power-down` | 0.88 |  | A device powering down: a click, then its hum sinking away. | A device or screen switching off; Shutting down, ending a session; Losing power, running out | Calm, natural or friendly scenes | the moment itself |
| `digital-power-up` | 1.13 |  | A device powering up: a click, its hum rising, a ping when it's ready. | A device or screen switching on; A system starting up, going live; Energy, launch, getting going | Calm, natural or friendly scenes | the moment itself |
| `digital-process-clear` | 1.10 | 0.83 to 1.06 | Busy processing: a bright, steady run of pips. | Something loading or computing; Data being processed; AI or automation at work | Natural, physical subjects (use foley, impacts or whooshes); Quiet, delicate scenes (use subtle) | the start |
| `digital-process-subtle` | 1.12 | 0.81 to 1.03 | Quiet processing: a soft run of tiny pips. | Something loading or computing; Data being processed; AI or automation at work | Natural, physical subjects (use foley, impacts or whooshes); Moments that must cut through music (use clear) | the start |
| `digital-radio` | 1.62 | 1.3 to 1.83 | A radio being tuned: static, whistles sweeping past, snatches of stations. | Searching for a signal, scanning channels; Retro or broadcast moments; Something tuning in to the right answer | Calm, natural or friendly scenes; On top of speech: its noise masks the voice | the start |
| `digital-scan-clear` | 0.84 | 0.7 to 0.9 | A clean scan: a defined tone gliding up, pulsing. | Scanning a document, face or code; A progress sweep or a search; Analysing or reading data | Natural, physical subjects (use foley, impacts or whooshes); Quiet, delicate scenes (use subtle) | the start |
| `digital-scan-subtle` | 0.84 | 0.68 to 0.86 | A soft scan: a gentle tone gliding up with slow pulses. | Scanning a document, face or code; A progress sweep or a search; Analysing or reading data | Natural, physical subjects (use foley, impacts or whooshes); Moments that must cut through music (use clear) | the start |
| `digital-scramble` | 0.95 | 0.79 to 1.12 | Scrambling: rapid random pips, like text decoding. | Text or code decoding or scrambling; Passwords and encryption; Data being shuffled | Calm, natural or friendly scenes; On top of speech: its noise masks the voice | the start |
| `digital-signal-drop` | 0.79 | 0.52 to 0.73 | A signal failing: a tone stuttering, sagging and cutting out. | A connection lost: a call, a stream, a network; Something switching off or failing; The moment before a cut to black | Calm, natural or friendly scenes | the start |
| `digital-static` | 0.65 | 0.53 to 0.75 | A burst of TV static: bright snow with a faint buzz in it. | A screen fuzzing or switching channel; A glitchy transition between scenes; Lost signal or old technology | Calm, natural or friendly scenes; On top of speech: its noise masks the voice | the start |

## Data

| Name | Seconds | Move | What it is | Use it for | Not for | Time |
|---|---|---|---|---|---|---|
| `data-bar-grow` | 0.35 | 0.27 to 0.38 | A quick upward swish that lands on a tick: a bar growing to its value. | A bar in a chart growing; A level meter rising; A value being set | Things that aren't data (use whooshes, pops or shimmers) | the end of the build |
| `data-chart-reveal` | 0.83 | 0.64 to 0.9 | A soft swell with a few glints: a chart appearing. | A chart or graph appearing; A dashboard revealing; A set of results arriving | Things that aren't data (use whooshes, pops or shimmers) | the start |
| `data-countup-long` | 2.22 | 1.84 to 2.6 | A long count-up of about 2.2 seconds. | A statistic counting up to its value; A percentage climbing; A price or total adding up | Counts much longer than the run: use the next length or a count tick per step | the start |
| `data-countup-medium` | 1.22 | 1.01 to 1.43 | A count-up of about 1.2 seconds: ticks that speed up and settle. | A statistic counting up to its value; A percentage climbing; A price or total adding up | Counts much longer than the run: use the next length or a count tick per step | the start |
| `data-countup-short` | 0.62 | 0.51 to 0.72 | A short count-up: ticks that speed up and settle, about 0.6 seconds. | A statistic counting up to its value; A percentage climbing; A price or total adding up | Counts much longer than the run: use the next length or a count tick per step | the start |
| `data-decrease-long` | 2.22 | 1.85 to 2.6 | A long count-down of about 2.2 seconds. | A cost, price or time coming down; Risks, errors or waste falling; Counting down to zero | Counts much longer than the run: use the next length or a count tick per step | the start |
| `data-decrease-medium` | 1.22 | 1.01 to 1.43 | A count-down of about 1.2 seconds: a value easing down. | A cost, price or time coming down; Risks, errors or waste falling; Counting down to zero | Counts much longer than the run: use the next length or a count tick per step | the start |
| `data-decrease-short` | 0.62 | 0.51 to 0.72 | A short count-down: ticks that speed up and settle, falling a little, about 0.6 seconds. | A cost, price or time coming down; Risks, errors or waste falling; Counting down to zero | Counts much longer than the run: use the next length or a count tick per step | the start |
| `data-number-land` | 0.23 |  | A woody knock with a small, bright ping: a number landing. | The final number of a count-up landing; A key figure appearing; A result confirmed | Things that aren't data (use whooshes, pops or shimmers) | the moment itself |
| `data-progress-long` | 1.98 | 1.64 to 2.31 | A two-second progress fill. | A progress bar filling; Loading or uploading; A goal being reached | Things that aren't data (use whooshes, pops or shimmers) | the start |
| `data-progress-short` | 0.99 | 0.82 to 1.15 | A one-second progress fill: rising air with soft ticks filling in. | A progress bar filling; Loading or uploading; A goal being reached | Things that aren't data (use whooshes, pops or shimmers) | the start |
| `data-tick` | 0.02 |  | A single soft, woody tick: one step of a number changing. | A number stepping up or down; Each value of a counter (repeat it, a little varied); Chart points appearing one by one | Long counts (use a count-up run) | the moment itself |
