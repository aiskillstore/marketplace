---
name: launch-video
description: Make a complete launch video for a SaaS or AI product, from the first idea to a finished MP4 and the launch post. Use this skill when someone wants a launch video, product video, demo video, announcement film, teaser, feature clip or Product Hunt video, or says "make a video" for an app, API, agent, CLI, website or repository, even if they do not say "launch". It finds the strongest moment of the product, writes and checks the script, plans the shots, renders motion graphics with the real interface, checks the file, and writes the post. The rules come from measurements of 907 real launch videos. For one part only, use launch-video-hook, launch-video-script, launch-video-storyboard, launch-video-review or launch-video-post.
license: MIT
compatibility: Rendering needs Node.js 22 or newer, FFmpeg, and Chrome, Edge or Chromium. No packages to install. The planning and writing steps work without them.
metadata:
  author: Shipdex
  version: "1.2.0"
---

# Launch video

Make a short film that stops the right person, shows what the product does, and gives one thing to do next.

In a command, `<skill>` is the folder of this file. The other skills of the set are in the folders next to it.

## Five targets

In 845 launch videos on X, only 1 in 4 stays inside the limits of the first three (product by 10 s, problem of 8 s or less, demo of 35% or more). Those videos got 31% more likes and 59% more saves for each view. For startups with one video it was 51% and 89%.

| | Target | What we measured |
|---|---|---|
| **Product on screen** | In the first 5 s. Never after 10 s. | By 5 s: 39% more likes, 64% more saves |
| **Problem** | 0 to 8 s | Over 30 s: 24% fewer likes, 38% fewer saves |
| **Demo** | Half of the film. Never under 35%. | At half or more: 24% more likes, 43% more saves |
| **Length** | 20 to 45 s for one idea | 60 to 120 s is the weakest length. Over 2 min works only for one complete, real job |
| **End card** | 3 to 5 s, one address | Under 3 s: 16% fewer likes, 25% fewer saves |

These numbers are links, not proof of cause. You can break a target for a good reason. Say the reason when you do. When someone asks "why", use the numbers in this table. Do not make up other numbers.

## Be honest on screen

Launch viewers know the field. One false screen costs more trust than a beautiful film wins.

- Show the real product: its screens, words, colors and results. Build the screens from its own code or from captures. Do not design a nicer product that does not exist.
- Take every number, quote, logo and price from the repository, the site or the user, and write down the source. If a fact is missing, ask for it or leave it out.
- Write "sample data" on made-up data. Write "10× speed" on a part that you made faster.
- Make no fake customers, fake reviews or fake people.

## Steps

Keep all files in one folder, `launch-video/`, in the user's project. Tell the user where you are after each step, in one line.

### 1. Learn the product

Read the README, the site, the docs, the changelog, the prices and the interface code. Run the product if you can. Look for the moment that makes a colleague say "wait, show me that again". Then write `launch-video/brief.md`:

```markdown
# Brief: <product>
- One sentence, no adjectives: <who> can now <do what> without <what>.
- The viewer: <the one kind of person who must stop scrolling>
- The news: <what is new today>
- The "look at this" moment: <one thing that people can see in 5 seconds>
- Proof that we can show: <number, real run, known customer> (source: <file or link>)
- The biggest doubt of the viewer: <the first thing that they will ask>
- At the end the viewer: <one action> at <one address or command>
- The look: <font, colors, corners, logo file> (source: <file or link>)
- Do not show: <names, data, claims>
- I assumed: <what you did not find>
```

Ask the user at most 3 questions, all together, and only for things you cannot find. Give your best guess with each one, so that "yes" is a full answer. No answer? Continue with your guesses and keep them in the brief.

Optional: if the Shipdex MCP server is connected, use `search_videos` and `find_hooks` to study 3 to 5 real launches that are close to this product.

### 2. Find the idea → `launch-video-hook`

Show the user 3 openings and say which one you would choose. **Wait for the choice.** Everything after this depends on it. If the user said "just do it", take your first choice, say so, and continue.

### 3. Write the script → `launch-video-script`

Save `launch-video/script.json`. Run the checker until there is nothing to fix. Show the script to the user as a table.

### 4. Plan the shots → `launch-video-storyboard`

Save `launch-video/storyboard.md`: one visual idea, the look, and one row for each shot.

### 5. Choose how to make it

| The strong moment is… | Make | How |
|---|---|---|
| something that happens on the screen | motion graphics with the real interface | The bundled film maker (default) |
| a real run, with its real time | a screen recording with zooms and short lines | Record it, then use the bundled film maker |
| trust, or a claim that is hard to believe | a founder who shows it, in one take | The user films. You give a shot list |
| a physical thing | a camera on the thing | The user films. You give a shot list |

If the project already uses Remotion or HyperFrames, stay with that tool. Read [references/build.md](references/build.md) before you build. It has the commands, the recipes, and how to get real screens. Read [references/sounds.md](references/sounds.md) when you add sound effects: it gives the best sound for each moment.

### 6. Make 3 pictures first

Copy `<skill>/assets/film.html` and `<skill>/assets/film.js` to `launch-video/film/`. Build only three moments: the opening, the best moment of the demo, and the end card.

```bash
node <skill>/scripts/render.mjs launch-video/film/film.html --stills 0,14,26    # the seconds of your three moments
```

Look at the pictures. Then show them to the user. A wrong look costs a minute now and an hour later.

In the same message, let the user choose the music:

1. **Their own file.** They must have the right to use it in public and in ads.
2. **Music made with code.** You write a small plan, and `music.mjs` makes original music that follows the scenes.

Then read [references/music.md](references/music.md). It has the steps for both. If the user said "just do it", take 2 and say so.

### 7. Build, check, repeat → `launch-video-review`

Build all shots. Then go around this loop until nothing is wrong:

```bash
node <skill>/scripts/render.mjs launch-video/film/film.html --check                         # text too small, too short, cut off or covered
node <skill>/scripts/render.mjs launch-video/film/film.html --draft                         # small and fast
node <skill>/scripts/render.mjs launch-video/film/film.html --out launch-video/launch.mp4
```

Check the final file with `launch-video-review`. It measures the file and makes picture sheets. Look at every sheet. A file that renders is not yet a film that works.

### 8. Write the post → `launch-video-post`

Save `launch-video/post.md`. The first line of the post is half of the hook. Do not publish anything: the user does that.

### Hand over

End with these lines and nothing long:

- The video: path, length, size.
- The post: path.
- What is real and what is sample data.
- The music: the file of the user, or made with code. Say that you cannot hear it.
- What you assumed.
- The one thing that the user must check before posting.

## If another skill of the set is missing

Read its `SKILL.md` in the folder next to this one if your tool cannot call a skill by name. If it is not installed, do this:

| Part | The short version |
|---|---|
| Hook | Write 12 openings. Keep the one that shows a result before any explanation. 7 to 13 words, on screen in the first second, with something that moves. |
| Script | Write the demo first, then the opening, then the end. For each part write the seconds, what is on screen, and at most 14 words. Read each text aloud: it needs 0.33 s for each word. |
| Storyboard | One idea for the whole film. The font, colors and screens of the product. One thing moves at a time. Main text 80 px or more at 1920 px wide. |
| Review | Make one picture for each second with FFmpeg and look at them at the width of a phone. Does a stranger understand the film without sound? |
| Post | First line of 8 words or fewer. The result, not the news. Say who is there to answer for the first 2 hours. |

## Mistakes that agents make

- **The product comes last.** The film explains for 20 seconds and then "reveals" a logo. Start with the product at work.
- **Titles in place of a demo.** "Fast. Simple. Powerful." is not a demo. Show one task from start to end.
- **A video about everything.** Five features give five weak films. Choose one and make the others separate clips.
- **Everything moves.** If the title, the cursor and the camera move together, nobody sees the important thing.
- **The AI look.** Purple gradients, glass cards, glowing balls, particles and emoji icons say "template". The product already has a look. Use it.
- **Text for a desktop.** Most people see the film about 390 points wide. A label of 28 px becomes 6 px.
- **No look at the pictures.** The code can be right and the title can still be behind a panel. Always look.
