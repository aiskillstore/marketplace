---
name: instagram-carousel-builder
description: Make a complete Instagram carousel from a topic, notes, a post or an article - every slide designed in HTML with drawings, mock-ups or charts that fit the content, drawn to upload-ready PNGs of the exact size (1080x1350, 1080x1440 or 1080x1080) with the Chrome or Edge already on the computer, then checked for cut-off text, faint or tiny text, safe area, alt text, one call to action and Instagram's caption limits. Hands over the slides, a contact sheet, the caption with at most 5 hashtags and alt text per slide. Use this whenever someone wants an Instagram or IG carousel, swipe post, multi-slide post, educational slides, a listicle or how-to as images, or wants a blog post, thread or idea turned into carousel slides, even if they only say "make a carousel about X" or "turn this into IG slides".
license: MIT. The full text is in LICENSE.txt
compatibility: Needs Node.js 18 or later and an installed Chrome, Edge, Chromium or Brave. No npm packages, no account, no network.
metadata:
  version: "2.0.1"
  updated: "2026-12-25"
---

# Instagram carousel builder

You design the slides; there is no template. The script draws them at the exact size and checks
what is easy to miss. Work in one folder:

| You write | The script writes |
| --- | --- |
| `carousel.html`: all slides | `slides/slide-01.png` ...: upload in this order |
| `caption.txt`: ready to paste | `contact-sheet.png`: all slides at about phone size |
| | `alt-text.txt`: collected from the slides |

Write everything in the user's language. Do not interview them: choose what is missing (goal,
style, size 1080x1350) and name the choices that matter in your reply.

## 1. Decide what each slide shows

Before any HTML, write one line per slide: the point, and the picture that makes the point. The
test: with the words covered, would someone still get a hint of it? A mistake becomes the moment
it goes wrong; a comparison becomes two things side by side at their true proportions; a
number becomes a shape of that size; a step becomes the tool or object at that moment. Choose things
that can be drawn well from shapes: objects, tools, screens, diagrams. Hands, faces and animals
rarely come out right.
Ten cards of text on one background are a document, and people do not swipe through documents.

**Look for the picture idea in the account first**: its name, its product, its place. A locksmith
called Blue Door gets a blue door that opens slide by slide, not another key. Carry that idea through
the set: it is what makes the post theirs. Objects that anyone in the trade could post are the fallback.

What earns the swipe and the save:

- **Cover**: up to 10 words, readable in two seconds in a feed, with one large picture that
  belongs to this topic and no other. For a list, a how-to or a story it opens a question the next
  slide starts to answer.
- **An announcement is different** (dates, an opening, a launch, a new price). The cover states the
  news itself, what and when, in the largest type: many people see nothing but the cover, and a teaser
  keeps the news from them. One slide then holds all of it: what, when, where, how to book or
  buy, the account. People screenshot that one and send it on without the rest.
- **One idea per slide**, in few words: a headline, the picture, one or two short sentences. If
  the user asked for seven items, give seven slides; never merge two to fit.
- **Something carries over** from slide to slide, so the set reads as one piece: a horizon that
  lines up at the edge, an object that changes, progress that fills up.
- **One rhythm, different pictures.** Headline, text and picture keep their places and sizes through
  the set, so the reader always knows where to look; what changes is the picture. Give it about
  half of the slide, big enough to have detail. One slide may break the rhythm, for a reason.
- **Last slide**: a reason and one action, for example a recap worth keeping and "Save this".
  Two requests split attention, so any second one goes into the caption or away.

Stay inside the colours the user names: they carry every background and all type, and tints of them
give depth. Any other colour appears only where a drawn thing needs it (a lemon is yellow), never as a
dark or gradient background of your own. If they name none, take a palette and typeface from the
subject, not from habit.

**Only true things.** No invented numbers, quotes, customers or results, also not inside a
mock-up where they read as real data. Use what the user gave and what is common knowledge in the
field. A claim that needs checking ("most users leave because ...") stays off the slides and out of
the caption, or becomes a question.

## 2. Build carousel.html

```html
<!doctype html>
<html lang="en">
<meta charset="utf-8">
<style>
  .slide { width: 1080px; height: 1350px; box-sizing: border-box; overflow: hidden; position: relative; }
</style>
<section class="slide" data-alt="What the slide shows, with the words on it.">...</section>
<section class="slide" data-alt="..."> ... <p data-cta>The one thing you ask for</p></section>
```

- Stack the `.slide` sections, at most 20. Draw with inline SVG and CSS. The user's own photos and
  logo go in as files.
- **Draw the main object first.** The one that is on the cover or returns on most slides decides how
  good the set looks. Put it alone and large on a first slide, run the script, open the picture at
  full size, and rework it until the outline is smooth, the parts join the way they do in reality and
  nobody needs a label to know what it is. Then make it a `<symbol>` and build the slides around it.
  Natural shapes come out smooth from few points joined by curves, with holes and notches cut by a
  `<mask>`; repeated or measured shapes are easier to compute in a few lines of JavaScript.
- Install nothing. Node.js and the browser are enough, and this is someone else's computer: no
  packages, no other tools, and no working files left behind beside the carousel folder.
- Sentences: 48 px, never under 40. Labels inside a drawing: never under 30. A phone shows the slide
  about 390 points wide, so 48 px is read at 17 points, like the phone's own text, and 30 px at 11.
  If it does not fit, cut words or draw fewer parts; do not shrink the type.
- Installed fonts work. If you link a web font, the computer has to be online.
- `data-alt` on every slide: what it shows and its words as they stand there, one to three
  sentences, without "Image of". It is the only version some followers get, so write it last, from
  the finished picture.
- `data-cta` on the one element of the last slide that asks for something.
- `data-bleed` on a drawing that runs off the slide on purpose, such as a horizon or a cropped
  wheel. Screens, forms and cards look broken when the edge cuts them: keep those whole.
- `data-decor` on letters that are only a shape (a giant cropped numeral), so the text checks skip
  them. Do not use it to silence a real problem.
- Put words in normal elements, not in `::before` or form values, or the checks cannot see them.

`caption.txt` has to work for someone who never swipes:

- First line: a reason to tap "more", in under 125 characters: the surprising item, the cost of the
  mistake, the thing nobody says. The title of the carousel again is not one.
- Then the content in words: the list or the steps, one short line each with what to do, so the
  caption alone helps and Search finds it (it reads the caption, not the comments).
- The account by name (@...) if you know it, so a post that is shared leads back to it.
- One ask, the same as on the last slide, or one question that is easy to answer. Not both.
- At most 5 hashtags. Limits and their sources are in `references/instagram-facts.md`.

## 3. Draw, look, fix

```sh
node <this skill's folder>/scripts/render-carousel.mjs <your folder> --size 1080x1350
```

Use `--size 1080x1440` for 3:4 and `1080x1080` for square. Fix everything it lists; `--help`
explains each check.

Then **open `contact-sheet.png` and look at it**, and open the cover and the busiest slide at
full size. The checks find broken slides, not dull or wrong ones. Ask yourself:

- Would the cover stop someone who does not know this account? Is its picture the best in the set?
- If the post announces something: does the cover alone say what and when, and is one slide enough as
  a screenshot?
- Could another account in the same trade post this set unchanged? Then the picture idea is too general.
- Which slide is weakest: an empty area, a small or generic picture, a drawing that does not look
  like the thing or shows the opposite of the text? Redo that one.
- Do lines, arrows and labels touch what they belong to? Do drawings run into text?
- Is anything cut in half, by the edge or by its own frame, such as a form field or a row? End it
  between two parts.
- Does every shape mean something? A band or box that stands for nothing takes the room of the picture.
- Are these still the user's colours on every slide? The script prints the main colour of each.
- Read the caption alone, without the slides: is there anything in it to save or to answer?

Change the file, draw again and look again until you would post it yourself. The first render is
almost never the one to hand over.

If the script finds no browser, it says what to install. Hand over `carousel.html`, the caption
and the alt text, say plainly that the pictures are not drawn yet, and give that one step.

## 4. Hand over

Reply briefly, for someone about to post: where the slides are and that they go up in number
order, the caption in full, where the alt text is and where it goes (one per slide, under
Accessibility or Advanced settings when posting), and what you assumed or could not verify. The
contact sheet is a preview, not a slide. Offer to change wording or colours.
