# Motion guide

Exact values for a 1920×1080 film at 30 frames a second. They are good starting values, not laws.

- [Time](#time)
- [Curves](#curves)
- [Text](#text)
- [Cursor and clicks](#cursor-and-clicks)
- [Camera](#camera)
- [From one shot to the next](#from-one-shot-to-the-next)
- [Recipes for interface moments](#recipes-for-interface-moments)
- [The first and the last frame](#the-first-and-the-last-frame)
- [Sound](#sound)
- [Words for the plan](#words-for-the-plan)

The names in `code` are commands of the bundled film maker in the `launch-video` skill. With another tool, use the same values.

## Time

| What | How long |
|---|---|
| A shot | 2.5 to 6 s. A shot with one long action can be 8 s |
| A small thing comes in (label, check mark) | 0.2 to 0.3 s |
| A panel or a line comes in | 0.4 to 0.6 s |
| Something leaves | 0.2 to 0.3 s. Leaving is faster than coming |
| A camera move | 0.8 to 1.2 s, then hold for 1.5 s or more |
| Between the rows of a list | 0.04 to 0.08 s |
| A counter | 1 to 2 s, then hold for 1 s |
| After a result | 1 s where nothing else happens |

Start the next thing when the last one is 80% done. If you wait until it stops, the film feels slow. If you start both together, people miss one.

## Curves

| Movement | Curve | In the film maker |
|---|---|---|
| Comes in | Fast start, soft stop | `out` (default) |
| Goes from A to B, camera | Soft start, soft stop | `inOut` (default for `zoom`) |
| Leaves | Soft start, fast end | `in` |
| A small label or badge | Goes 5 to 10% too far, then back | `pop` |
| A clock, a loading bar, a long scroll | The same speed | `linear` |

Never let text, panels or the camera jump over their end point. It looks like a toy.

## Text

- One line on the screen at a time. Two rows at most.
- Let words come one after the other, 0.05 s apart, with a small move up of half a line. Do not let single letters fly.
- The line stays for 0.3 s plus 0.33 s for each word, at least. The time while it moves does not count.
- Put the line at the same place in each shot. The eye learns where to look.
- Make one word important with color or weight, not with a bigger box. One word for each line.
- Lines that change one word ("a map", "a race") must keep the other words still. Only the new part moves.

## Cursor and clicks

- Make the cursor 2 to 3 times bigger than normal, so that it is visible on a phone.
- It comes from the last place where it was. It does not appear in the middle.
- It goes in a light curve, 0.4 to 0.9 s, and stops for 0.1 s before the press.
- Press: the button and the cursor get a little smaller for 0.1 s.
- The answer of the product starts 0.1 s after the press. A real wait is good if you show that it is real.
- `click("#send", 7)` does all of this.
- For a phone app, show a finger: a round mark that comes down on the button and goes away. It does not travel. `film({ touch: true, ... })` does this.

## Camera

- Start wide for 1 second, so that people know where they are. Then go close.
- Go close to 1.6 to 2.8 times. Less looks like a mistake. More loses the place.
- Move the camera only to answer "where must I look?". No slow drift for decoration.
- Let the camera stop before the action starts.
- Go from one detail to the next with one move. Do not go out and in again.
- Keep the title outside of the part that zooms.

## From one shot to the next

Choose one way and use it in the full film.

| Way | Good for | How |
|---|---|---|
| **It grows** | A result that becomes the next scene | A button, a label or a color fills the screen and is the new background |
| **Same place** | One task in steps | The interface stays. Only the content and the line change |
| **Camera travel** | Things that are next to each other | One big page, one move |
| **Same shape** | Very different scenes | Cut when both pictures have the same shape at the same place |
| **Hard cut** | A surprise, or a new chapter | On the first beat of the music. At most 3 or 4 in 30 s |

Leave out page turns, spins, light flashes and blur. They show the software, not the product.

## Recipes for interface moments

| Moment | What moves, in order |
|---|---|
| **A prompt** | The box is there, very big. The words type, 15 to 20 letters a second. Send. The box moves up and the answer comes under it. A long prompt types fast at the end |
| **An agent at work** | 3 or 4 real steps come as short lines, one after the other. Each gets a check. The last one becomes the result |
| **A list that works itself** | The labels change from top to bottom, 0.15 to 0.3 s apart. One row is different and stops. The eye goes there alone |
| **Approve** | All other things get dim. The question is in the middle. Cursor, click, then the change where it happens |
| **Code** | Grey for the lines that people know. The changed line comes in with a color. Never more than 6 lines |
| **A chart** | The axis is there. The line draws in 1 s. The one important point gets a number. No legend |
| **Before and after** | Both at the same place. One line moves over it in 1.2 s, stops for 1 s, and shows the new version |
| **Many at once** | One tile at full size. The camera goes out to 12 or 16. They finish in a mixed order, not in a wave |
| **An error that gets fixed** | Red, with the real words of the error. 1 s. Then the fix, then green. Do not hide the red part |

## The first and the last frame

- **Frame 0** is the picture that people see in the feed before the film plays. All important things are already there. Something moves before 0.5 s.
- **The end card** has the name, one line and one address. Everything stops after 0.8 s and stays still for 3 s or more. Do not fade to black.
- If the film will repeat by itself, make the last picture match the first.

## Sound

The film must work without sound. With sound it feels more real.

- Use the small sounds of the interface: a key, a click, a tick for each row. Keep them quiet.
- One stronger sound for the one important result. Use it once or twice.
- For that one result, a build can come before it: a sound that rises for 1 or 2 s and stops at the result.
- In the plan, name the sound and its second. The skill `launch-video` gives the best sound for each moment in `references/sounds.md`.
- No whoosh on each move. No sound for text that comes in.
- Music starts in the first frame, changes when the product answers the problem, and ends with the end card. It does not stop in the middle of a bar. The skill `launch-video` can make this music with code: see its `references/music.md`.
- With a voice, the music is about 15 dB lower than the voice.
- The full mix is about −14 LUFS, the highest peak −1 dB. LUFS is a measure of how loud people hear it. The bundled film maker does this.

## Words for the plan

Write movement so that another person makes the same thing.

| Do not write | Write |
|---|---|
| "The dashboard animates in" | "The table is there from frame 0. The 14 labels turn green from top to bottom in 4 s" |
| "Smooth transition" | "The green of the last label grows and fills the screen in 0.6 s. It is the end card" |
| "Zoom on the feature" | "The camera goes to row 9 in 1 s, 2.4 times closer, and stops. Then the photo opens" |
| "Dynamic text" | "The words come one after the other, 0.05 s apart, at the top left" |
