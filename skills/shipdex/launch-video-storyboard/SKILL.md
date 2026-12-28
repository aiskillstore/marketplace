---
name: launch-video-storyboard
description: Turn a video script or an idea into a shot plan with one clear visual idea, a look that comes from the real product, and exact motion for each shot, then make still pictures to approve before anyone animates. Use this skill for storyboards, shot lists, art direction, visual style, motion design, UI animation or "how should this look", and when a video looks generic, cheap, messy, too busy or AI-made. Also use it to show things that have no screen, such as an API, a CLI, background agents, speed, safety or data. Works for motion graphics, screen recordings and films with a camera.
license: MIT
metadata:
  author: Shipdex
  version: "1.2.0"
---

# Launch video storyboard

A storyboard decides three things before you animate: the one visual idea, the look, and what moves in each shot. A change here costs a minute. The same change in a finished film costs an hour.

You need a script with times. Look for `launch-video/script.json`. If there is none, use the `launch-video-script` skill, or write the parts with their seconds first.

## 1. Choose one visual idea

The film needs one thing that stays, so that people feel one story and not a slide show. Write it in one sentence without the name of the product: *"A table of refunds turns green, row by row, until the green fills the screen."*

| Idea | Use it when | Example |
|---|---|---|
| **One object to follow** | The product moves a thing through steps | One order goes from the message to the refund |
| **One place** | The product is one screen | The camera moves inside one big page and never leaves |
| **One shape** | The brand has a simple form, or the scenes are very different | A round button becomes a clock, a plate, a wheel |
| **One movement** | The product changes A to B | A line goes over the picture and leaves the new version. It repeats with new files |
| **One color** | There is a clear "done" | All is grey. Only finished work gets the color |

Good films close the circle: the last picture has the same shape, place or color as the first one.

If your sentence needs "and then", you have two ideas. Choose one.

## 2. Take the look from the product

Open the code, the site or the brand files and copy the real values. Do not choose a style first.

```markdown
## Look
- Font: <name and file> (source: <file>)
- Background: <one calm color from the product>
- Text: <color>. Accent: <one color>. It means: <done / new / you>
- Corners and lines: <radius, border>
- Interface: <which real components, from which files>
- Never: <what this brand does not do>
```

One accent color with one meaning is stronger than five colors. If everything is bright, nothing is important.

These things say "template" and hide the product: purple gradients, glass cards, glowing balls, particles, neon grids, emoji icons, screens that float at an angle in empty space. The last one we could measure: 18% fewer likes and 19% fewer saves. Keep the interface flat, big and in its place.

## 3. Write one row for each shot

```markdown
| # | Seconds | The viewer understands | Picture | What moves, in order | Words | Sound | Source of the screen |
|---|---|---|---|---|---|---|---|
| 1 | 0-4.5 | It does many refunds alone | Refund table, 14 rows, fills the width | 1. labels turn green from top to bottom 2. the clock runs to 0:38 | Your agent approved 13 refunds in 38 seconds | tick for each row | components/refund-table.tsx |
```

- **Start with "the viewer understands".** One shot, one thing. If you write "and", make two shots.
- **Show one part of the interface, very big.** 4 to 8 elements. Take away menus, side bars and empty space. Keep the real words.
- **One thing moves at a time:** the cursor goes, it clicks, the product answers, then the line comes. If two things move together, people see neither.
- **Change something every 2 to 3 seconds,** but do not cut more. Films with fewer than 4 hard cuts a minute got 24% more likes and 41% more saves. Move the camera, or let one scene grow out of the other.
- **Hold each result for 1 second.** People must see that it worked.
- **Join the shots.** Say how this picture becomes the next one. Use the same way in the full film.
- **Real data that is fun to read.** "Vase, arrived broken" is better than "Item 1". Write "sample data" on it.

Read [references/motion.md](references/motion.md) when you plan the movement: sizes, times, curves, camera, cursor and sound, with exact values.

## 4. Things that have no screen

| You must show | Do not show | Show |
|---|---|---|
| An API or a library | A full file of code | The one line that you add, very big. Then what the app does now |
| A command line tool | A fast scroll of logs | The real command and the last success line. Cut the middle |
| Agents in the background | A turning circle | A name, a color and a place for each one, with its current task in 3 words |
| Speed | The word "fast" | Two clocks that start together, or one real clock |
| Safety and control | A shield or a lock | The moment when it stops and asks. The limit. The undo button |
| Data | A full dashboard | One number that changes, and the reason next to it |
| Quality of an answer | A long text | The one sentence that surprises, and the source that it comes from |
| A price | A price table | The price next to the work that it buys |
| Many integrations | A cloud of logos | One real task that crosses two tools that everybody knows |
| A physical thing | A 3D model that you do not have | The real thing in a hand, in daylight |

## 5. Check the sizes

Most people see the film about 390 points wide. That is 5 times smaller than your 1920 px picture.

| In a 1920 px wide film | Size |
|---|---|
| Main line | 80 to 120 px. 1 or 2 rows |
| Second line, labels that matter | 56 px or more |
| Interface text that people must read | 48 px or more. Zoom until it is |
| Interface text that is only there to look real | Any size |
| Free space at each side | 96 px |

For a square or tall film that is 1080 px wide: main line 64 px or more, second line 40 px or more.

## 6. Make 3 still pictures

The opening, the best moment of the demo, the end card. Make them with the tool that will make the film. With the bundled film maker of the `launch-video` skill it is `render.mjs film.html --stills 0,14,26`. If a person will film, use screenshots and simple drawings.

Look at them yourself first, at full size and at 390 px wide:

- Can you read every important word on the small one?
- Cover the words. Is it still clear what happens?
- Cover the logo. Is it still this product, or can it be any product?
- Do the three pictures belong to one film?
- Is the opening picture interesting when nothing moves?

Then show them to the user together with the one-sentence idea. **Wait for a yes** before you animate all shots, or say that you continue because the user asked you not to stop.

Save everything in `launch-video/storyboard.md`: the idea, the look, the shot table.

## When a video "looks AI-made"

Go through this list from the top. The first two repair most films.

1. The screens are not real. Replace them with the real interface and real words.
2. Every shot is a title card. Give half of the time to the product at work.
3. Everything has the same size and moves the same way. Make one thing big, and stop the rest.
4. Each scene has another style. Choose one background, one font, one way to join shots.
5. The words are general. Go back to the script.
