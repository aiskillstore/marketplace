# From a line to a place

## Finding the thing

Read the whole lyric twice before you look at single lines. Write down who sings, to whom, where, at what hour, and what has
changed at the end. That is the film. Then take each line through four questions:

1. **Where are we?** The line says it, or the line before does. "Coffee's gone cold" is a kitchen at six in the morning.
2. **What in this place already carries writing, or could?** Labels, windows, dust, tickets, steam, dough, sand, seats, shirts, ship's flags. Take what only this place has.
3. **What does the line do?** Its verb is how the words arrive. Break: they crack open. Wait: they drip, one letter at a time. Leave: they are wiped away behind somebody. A word that is only faded in has not been thought about.
4. **What does the word leave behind?** Light on the wall, crumbs, a shadow, a person who turns round. That is what makes it real.

A line without a picture ("I can't explain it") gets the thing the singer holds or looks at just then. Do not illustrate the
abstract word; stay with the person.

The test for every scene: **take the word away. Does the place miss something?** If not, it is a caption.

Things words have been, to loosen your thinking (do not pick from the list; it is not about your song): icing piped on a cake,
stitches on a jacket's back, magnets on a fridge, spines on a bookshelf, keys of a typewriter, a flight of starlings, seats in an
empty stadium, laundry on a line, a hedge cut into letters, tyre tracks, a receipt that grows, a crossword filled in, lanterns let
go, frost, a ship's hull, chalk on a kerb washed off by rain, a lighthouse beam passing over them, soup, vinyl grooves, wax, tape.

### How a word is built

| It is | Parts | It comes by |
| --- | --- | --- |
| cut from wood, metal, ice, bread, foil | `createLetters` + your material | `enter`: pop, drop, rise, turn; or your own push, fall, tip |
| written, carved, wiped, burned, projected on a surface | `createWriting` + `writeOn` | the stroke itself, with a hand, a brush, a flame at its tip (`writing.place`) |
| one bent line: neon, rope, icing, wire, smoke | `createTubes`, `createNeon` | `grow`, or it catches |
| many small things: birds, sparks, petals, coins, stars | `createSwarm` | they fly in, burst, settle |
| cells of a wall: windows, LEDs, tiles, seats, stitches | `createCells` | they switch, flip, stand up |
| cloth, paper, flags, a board | `createFlags`, `createCloth`, `createFlaps` | wind, a pull on the string, a rattle |

Three or four different kinds in 40 seconds is little; six is good.

## Every scene is a place

- Three depths: something large and near at the edge of the picture, the word in the middle, a world behind it.
- One light with a direction and a colour, one weak light from the other side. Dark behind bright letters, or bright behind dark ones; decide before you colour anything.
- Something alive: a person who does what the line says, an animal, weather, a machine. People look at the word, walk past it, carry it, lean on it.
- A camera with a reason: it follows the hand, falls with the word, finds it round a corner. Slow is fine; still is not.
- Not every scene is a sign seen from the front. Words lie on a floor seen from above, run along a wall into the distance, stand in a landscape with the camera passing between the letters. **At most two neighbours may have rows of words stacked in the middle.**

Two or three words large beat eight words small. Hold a line until its last word has been read (0.3 s at the least).
Do not cut while a word is held. No place stays longer than 7.5 s: a slow line gets two places, or the camera arrives at another side of it.

## Rise and climax

Look at the loudness in `song/words.json` (`level`) and at the parts of the song.

- **Verse**: one place, one thing that moves, muted colours, longer shots (a line each).
- **Before the chorus**: it narrows. Closer, darker, a countdown, a held breath.
- **The first second**: something already moves and something can be read: the first word, or, if nobody sings yet, the name of the song (`title`) as a thing of the first place: on the ticket, the cassette, the number plate. It stays until the first word comes, or becomes it.
- **Chorus**: the first word opens it. More light, more colours, more things, larger words, a cut every phrase or every bar, a camera that moves twice as fast. `check.mjs` compares verse and chorus: 1.35 times as bright **or** 1.35 times as much change from frame to frame (cuts count) is the least; aim for both. Darker, calmer verses are the easiest way.
- **Bridge**: something the film has not shown: one long shot, the smallest or the widest picture.
- **The moment**: one place in the film is larger than all others, usually the first word of the last chorus or the highest note. Decide which it is, and keep something back for it: the sky, the crowd, the colour.
- **The end**: the last 3-5 seconds are an action. The door closes, the balloon is let go, the lights go out one by one. It answers the first picture.

One thing goes through the whole film: a person, a dog, a red scarf, a paper plane. It ties the places together and gives a stranger something to follow.

## A whole song

Three to four minutes are 40-60 sung lines. Do not build 50 places, and do not repeat five.

- 12-16 places for a song with two verses, three choruses and a bridge. A verse place may hold two lines if something new happens with the second.
- **The chorus comes back changed.** Write its scene once with `take` (1, 2, 3 from `film/film.js`) and change what a stranger notices at once: the hour, the weather, the number of people, the side the camera is on, what has happened to the place since. The words may come back in the same material, never with the same arrival. The third time everything is there: people and things from the verses come back.
- Parts without words need a shot of their own: `{ name, from: 61.2, scene }`. Let the story go on there: a journey, somebody arriving. None is longer than 7.5 s.
- Work through the song in order: plan everything, then build and check part by part (`check.mjs --shot a,b`). Record everything once at the end.
- Time: 10-20 minutes of recording on a laptop GPU, up to 1 GB of disk while it runs. Say so before you start.

A good first delivery for a whole song is often the first verse and chorus (30-45 s, `new.mjs --cut`). Offer it, but make what was asked.

## Shapes

`away(wide)` puts the camera where `wide` units just fill the part of the picture that apps leave free, in every shape. The point
the camera looks at sits in the middle of that part.

- **9:16**: rows of about 9 letters, up to five rows, or one word across. Right 12%, bottom 18% and top 10% belong to the app.
- **16:9**: one or two rows of up to 22 letters, or words on one side and the place on the other. The place shows more left and right: it needs more things there. Use height: a street, a skyline, a table.
- **1:1**: rows of about 13 letters, two or three rows.

`rowsOf(words)` breaks rows to suit. To make a second shape, copy the project folder without `node_modules`, change `aspect` in
`film/film.js`, then go through every scene: rows, `away`, what stands at the edges. A scene cropped from another shape looks cropped.

## What goes wrong

- Letters that hang in the air before a scene. Every word has something that carries it: `mount`, a surface, a hand, a string.
- All words in the middle on a dark gradient with glow and floating dots. This is the picture everybody makes. If a scene looks like that, start again at question 1.
- Halos so strong that letters run together: lower `glow` and the power of the material; the core stays bright, the surroundings dark.
- Letters that pop one by one in every scene. It is a habit, not a thought.
- The word is there before it is sung: a sign that already hangs there dark is fine if it lights up on the word.
- A film of night scenes. Use the hours of the day.
