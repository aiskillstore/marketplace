# Build the film

Read this before step 5 of the main skill. `<skill>` is the folder of the `launch-video` skill.

- [The bundled film maker](#the-bundled-film-maker)
- [Get the real screens](#get-the-real-screens)
- [Recipes](#recipes)
- [Tall and square versions](#tall-and-square-versions)
- [Voice and music](#voice-and-music)
- [HyperFrames and Remotion](#hyperframes-and-remotion)
- [When a person films](#when-a-person-films)
- [When something goes wrong](#when-something-goes-wrong)

## The bundled film maker

A film is one web page. `film.js` is a timeline. `render.mjs` opens the page in Chrome, takes a picture of each frame, and gives the pictures to FFmpeg. A film of 28 seconds in full HD needs about 15 seconds on a laptop.

1. Copy `<skill>/assets/film.html` and `<skill>/assets/film.js` to `launch-video/film/`. Keep the two files together.
2. Read `film.html` from start to end one time. It is a complete film and shows the correct way to use each part. The list of all commands is at the top of `film.js`.
3. Replace the look, the words, the screens and the times. Leave no "Refundly" behind.
4. Work in this order: pictures, check, small video, full video.

```bash
node <skill>/scripts/render.mjs launch-video/film/film.html --stills 0,4,12,26   # pictures of these seconds
node <skill>/scripts/render.mjs launch-video/film/film.html --check              # finds text that people cannot read
node <skill>/scripts/render.mjs launch-video/film/film.html --draft              # half size, fast
node <skill>/scripts/render.mjs launch-video/film/film.html --from 12 --to 16    # one part only
node <skill>/scripts/render.mjs launch-video/film/film.html --out launch-video/launch.mp4
```

The user can open `film.html` in a normal browser to play it. Space plays, the arrow keys go one frame.

Rules that keep the film correct:

- Put every part in `<div id="stage">`, and give every part a time with `f.shot()`.
- Put the interface in an element with `data-interface`. Then the checker knows that its small labels are not your message.
- To zoom, put the content in a `.camera` inside a parent with `overflow: clip`. The parent is the window. The title stays outside and nothing can cover it.
- Every value must come from the time. Do not use `Date.now()`, `Math.random()`, `setTimeout` or CSS transitions. If you do, two renders are different.
- Save fonts and pictures as files next to the film. A link to the web can fail in the middle of a render.

## Get the real screens

Use the first way that is possible.

1. **From the code of the product.** Copy the HTML and CSS of the real component into the film. The text stays sharp at every zoom and you can move each part. Keep the real words, colors, icons and corners. Show one part of the page and make it big. Do not show the full page.
2. **A picture of the running product.** Start the product with sample data. Take the picture at double size:

   ```bash
   "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --hide-scrollbars \
     --force-device-scale-factor=2 --window-size=1280,800 --screenshot=home.png http://localhost:3000
   ```

   On Linux the program is `google-chrome` or `chromium`. If the page needs a login, use the browser tool that you have and let the user log in.
3. **A recording from the user.** Ask for a clean account with sample data, a big window, a large cursor, no notifications, and 2 seconds of quiet at the start and the end. Then make a copy that the film maker can read quickly:

   ```bash
   ffmpeg -i take.mov -vf "scale=1920:-2,fps=30" -c:v libx264 -crf 16 -g 10 -pix_fmt yuv420p -an take.mp4
   ```

Look for private data in every screen before you use it: names, emails, keys, addresses, customer lists.

## Recipes

We tested all of these. The times are examples.

**A click in a picture.** Put an empty mark on the button. Zoom and click on the mark.

```html
<div class="window"><div class="camera"><img src="home.png" style="display:block;width:100%">
  <i id="send" style="position:absolute;left:24.2%;top:24.5%;width:9.3%;height:5%"></i></div></div>
```
```js
f.zoom("#s4 .camera", "#send", 2.6, 12.5, 1).click("#send", 14.6);
```

**A recording, with the slow part made faster.** Write the speed on the screen.

```js
f.video("#take", 16, { from: 3.2 });          // plays from 3.2 s of the recording
f.video("#wait", 20, { from: 9, rate: 8 });   // a second <video>, with "8× speed" on the screen
```

**A terminal.** The command is the title. Use the real command and the real answer.

```html
<pre id="term" data-interface><b>$ </b><span id="cmd"></span>
<span class="out">Read 214 queries</span>
<span class="out">Fixed 3. All tests pass. 41 s</span></pre>
```
```js
f.type("#cmd", "fixdb run shop-api", 0.4, { speed: 16 });
f.from(".out", { opacity: 0 }, 1.9, 0.05, { stagger: 0.5 });
```

**A race.** Both clocks start together. Let the slow side continue. End on two numbers.

```js
const clock = (el, start, stop) => f.frame((t) => { el.textContent = Math.min(stop, Math.max(0, t - start)).toFixed(1) + " s"; });
clock(document.querySelector("#ours b"), 4.5, 1.4);
clock(document.querySelector("#theirs b"), 4.5, 9.9);
f.class("#ours", "done", 5.9).sound("chime", 5.9);
```

**Many agents or jobs at once.** Give each one a name and a color. Finish them in a mixed order.

```js
document.querySelectorAll(".tile").forEach((tile, i) => {
  const at = 8.6 + ((i * 5) % 12) * 0.22;
  f.class(tile, "done", at).pulse(tile, at, 1.06).sound("tick", at);
});
```

**Only your tool has color.** `f.to("#page", { filter: "grayscale(1) opacity(.5)" }, 23, 0.6);`

**Before and after in the same place.** Put "before" on top with `clip-path: inset(0 0 0 0%)`. Then: `f.to("#before", { clipPath: "inset(0 0 0 100%)" }, 19, 1.2, { ease: "inOut" });`

**The next scene comes out of this one.** A round element grows from the button that the user pressed and becomes the next background. See `.fill` in `film.html`.

## Tall and square versions

`film({ duration: 28, width: 1080, height: 1920, touch: true })` makes a tall film. `touch: true` shows a finger in place of the cursor. Use it for each film of a phone app. Do not cut the sides off the wide film. Make a new layout: the line on top, the product under it, one thing in each shot.

In a tall film, apps put buttons and captions over the picture. Keep all text between 290 px and 1250 px from the top, 65 px from the left and 120 px from the right.

Start with 16:9. On X, 90% of the launch videos have this shape, and it also works on YouTube, on LinkedIn and on your site. Make another shape only for a place that you will really use.

## Voice and music

A voice is your choice. It did not help or hurt when the same company tried both. Without a voice, let 3 to 7 words on the screen tell each step.

- **The user speaks.** A phone close to the mouth in a quiet room is good. Bad sound is worse than a bad picture.
- **A computer voice.** Use a voice tool that the user already has. Ask before you use a paid service. Do not copy the voice of a real person without a clear yes from that person.
- Make the voice first. Then set the times of the shots to the voice, not the other way round.
- **Music.** The user chooses: their own file, or original music that you make with code. Read [music.md](music.md). Do not take a song from the web.

```bash
node <skill>/scripts/render.mjs launch-video/film/film.html --voice voice.wav --music track.mp3 --out launch-video/launch.mp4
```

The film maker sets the levels. The music goes down while the voice speaks and comes back in the pauses. The film plays at −14 LUFS and the music fades out at the end. The sounds of `film.js` are added too. Use `--no-sound` to turn all sound off.

**Sound effects.** The film maker has 320 sound files, from [SFX Kit by Wyzowl](https://github.com/wyzowl/sfx-kit). Everyone can use them, also in ads. Read [sounds.md](sounds.md): it gives the best sound for each moment.

## HyperFrames and Remotion

Stay with the bundled film maker for screens, text, cursor, camera and simple sound. Change the tool when the project already uses another one, or when you need more:

| You need | Use |
|---|---|
| A computer voice, captions in time with the words, 3D, special transitions | [HyperFrames](https://github.com/heygen-com/hyperframes): `npx skills add heygen-com/hyperframes`, then start with its `hyperframes` skill |
| React components of the product, or one film with a hundred versions from data | [Remotion](https://www.remotion.dev): `npx skills add remotion-dev/skills`. Some companies need a paid licence. Tell the user |

The script, the storyboard, the three pictures and the final check stay the same with every tool. Ask the user before you install anything.

## When a person films

Give the user this list, filled in:

```markdown
- Say this first, as you talk to one friend: "<the opening line>"
- Then show this, live, in one take: <the task, step by step>
- Keep the mistakes and the real wait. They prove that it is real.
- Camera at the height of your eyes. A window in front of you. The phone or microphone close to you.
- The product fills the screen. You are small in a corner, or you stand next to it.
- Film 3 takes. Send all 3.
```

Then cut the best take, start on the first strong word, and add short lines on the screen with the film maker.

## When something goes wrong

| You see | Do this |
|---|---|
| "Chrome, Edge or Chromium is not found" | Set `CHROME_PATH` to the program |
| "Cannot load the picture" | The path starts at the folder of the film. Check the name |
| "Cannot play the video" | Convert it with the FFmpeg command above. Chromium without H.264 needs WebM: `-c:v libvpx-vp9 -b:v 0 -crf 24 take.webm` |
| The font is not the font of the product | Add `@font-face` with a local file. A name alone is not enough on another computer |
| An element is not there | Its shot is over, or a `from` with opacity 0 starts later. Make a picture 0.1 s after it should arrive |
| Something jumps | Two animations change the same property at the same time. Use one, or put a second element around it |
| The page is empty in a preview panel | The panel does not load `film.js`. Open the page in a normal browser |
| The render is slow | Use `--draft` or `--from` and `--to` while you work. Big blurs and shadows cost the most time |
