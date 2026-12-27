---
name: launch-video-script
description: Write, fix, shorten or check the script of a launch video, demo video, product video, ad or feature clip, with exact seconds, on-screen words, shots and an optional voice. Use this skill when someone asks for a video script, voiceover, narration, captions, a shot-by-shot plan or a 15, 30, 45, 60 or 120 second version, or shares a script and says it is too long, too slow or sounds like AI. It also has a checker that finds text that is too fast to read, a product that comes too late, a demo that is too short, claims without a source, and empty words. Use it even when people only say "write something for our video".
license: MIT
compatibility: The checker needs Node.js 18 or newer. No packages to install.
metadata:
  author: Shipdex
  version: "1.2.0"
---

# Launch video script

A script is a time plan: what people see, what they read, and for how long. The picture tells the story. The words tell people where to look.

`<skill>` is the folder of this file.

## 1. Get the facts

You need five things. Look in `launch-video/brief.md`, the README, the site and the product before you ask the user.

- **The viewer:** one kind of person.
- **The task:** the one job that the film shows from start to end.
- **The opening:** the picture and the line. Not chosen yet? Use the `launch-video-hook` skill first, or write three and ask.
- **The proof:** each number with its file or link.
- **The end:** one address or one command, exactly as people must type it.

## 2. Choose the length and the structure

| Length | Use it for | Opening | Problem | Demo | Proof | End card |
|---|---|---|---|---|---|---|
| 15 to 20 s | One effect that explains itself | 4 to 5 s | none | 8 to 12 s | none | 3 to 4 s |
| 30 s | One feature, one task | 4 to 5 s | 0 to 4 s | 15 to 18 s | 0 to 3 s | 4 s |
| 45 s | A new product, one full task | 4 to 6 s | 0 to 6 s | 24 to 28 s | 4 to 6 s | 4 to 5 s |
| 2 min and more | One real job, or a person who shows it | 5 to 8 s | 0 to 8 s | 80 s and more | 10 to 15 s | 5 to 8 s |

No facts that say otherwise? Take 30 s. Stay away from 60 to 120 s. It is too long for one idea and too short for a real job. From 60 to 90 s we measured 9% fewer likes and 16% fewer saves.

Then read [references/structures.md](references/structures.md). It has nine structures with their times and example lines. Choose one. Do not mix two.

## 3. Write in this order

1. **The demo.** Write one task as 3 to 5 steps that people can see: the input, what the product does, the result. Use a real task with real words. If a step is not visible, cut it or show what it changes.
2. **The opening.** The best second of the demo, moved to the start.
3. **The end card.** The name, what it does in 4 to 6 words, one address.
4. **The answer to the doubt.** What does the viewer not believe? Show the limit, the approval, the test or the price. One shot is enough.
5. **The problem.** Write it last, and only if the opening is not clear without it. 8 s at most. Show the exact annoying screen. Do not describe a feeling.

## 4. Save it as `launch-video/script.json`

```bash
node <skill>/scripts/check-script.mjs --example    # a complete script that passes
```

| Field | What to write |
|---|---|
| `product` | The name that viewers must remember |
| `length` | Seconds |
| `cta` | The address or command, letter for letter |
| `proof` | A list of `{ "claim": "38 seconds", "source": "take-3.mov, 0:04 to 0:42" }`. Every number on the screen needs one |
| `beats` | The parts, in order. Each one has `start`, `end`, `type`, `show`, and `text` or `say` |
| `type` | `hook`, `pain`, `demo`, `proof`, `outcome`, `cta`, `reveal` or `story` |
| `product` in a part | `true` when the real product is on the screen. Demo parts count without it |
| `show` | What is on the screen, what moves, and where the eye goes. A stranger must be able to film it |
| `text` | The words on the screen. A list means one after the other |
| `say` | The voice, if there is one |

A good `show`: *"Refund table, full screen. 14 labels change from Waiting to green, one after the other. A clock runs to 0:38."* A bad `show`: *"Dynamic montage of the dashboard."*

## 5. Write the words

**On the screen:** 3 to 7 words for each line, one line at a time. A reader needs 0.33 s for each word and 0.3 s to find the line. A 30 s film has 6 to 8 lines, about 40 words in all.

**With a voice:** 2.2 to 2.5 words a second. That is about 70 words in 30 s, and 105 in 45 s. Put the key words of the voice on the screen, not a second message. The film must also be clear with no sound.

- Say what happens. Cut each adjective, then look if something is missing.
- Start with "you", with a verb, or with the thing that moves. "We" and the company name come later.
- Use the words of the customer. Look in reviews, support messages and sales calls.
- Exact numbers are stronger than round ones. "38 seconds" is better than "in seconds".
- Do not read the interface aloud. Say what it means.
- Write as you speak to one friend. Then read it aloud. Where you stop to breathe, make two sentences.

| Weak | Better | Why |
|---|---|---|
| "Streamline your refund workflow with AI" | "Give it one rule" | People can see it |
| "Powerful automation that scales" | "It checks every order" | It says what the product does |
| "You stay in control" | "Over $50, it asks you" | It answers the real fear |
| "Get started today!" | "Clear your refunds today: refundly.example" | One clear thing to do, and where |

## 6. Check, change, check again

```bash
node <skill>/scripts/check-script.mjs launch-video/script.json
```

- **FIX** means that viewers will miss something or stop. Change it. Repeat until there is no FIX.
- **CONSIDER** is a question. Answer it for yourself. You can keep it if you have a reason.

Do not trick the checker. If you call a problem part "demo", the number is good and the film is still slow.

Then do two tests that a script cannot do:

1. Read only the `text` lines, in order. Is the story complete?
2. Read only the `show` lines. Can a stranger say what the product does?

## 7. Show it to the user

```bash
node <skill>/scripts/check-script.mjs launch-video/script.json --table
```

Give the table, then three lines: the length, which facts still need a source, and the one choice that you want them to check. If the checker still has a CONSIDER that you keep, say why.

## When the user brings a script

1. Put it in the JSON format without changes and run the checker. Now you both see the same problems.
2. Tell them the 3 changes that help most, with the seconds.
3. Give the new version. Keep their voice, their facts and the lines that work.

**Too long?** Cut in this order: the introduction, the second problem, every feature after the first, proof that repeats, then words. Do not cut the result or the time of the end card. Do not make the text faster.

**Two openings** are cheap and useful. Write a second one with the same rest, so that the user can compare them.
