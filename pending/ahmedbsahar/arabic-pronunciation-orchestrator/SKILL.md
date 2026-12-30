---
name: arabic-pronunciation-orchestrator
description: "Prepare, direct and quality-check Arabic voice-over in Modern Standard Arabic or Iraqi dialect for videos, reels, ads and narration, and use it before any Arabic text-to-speech generation."
license: MIT
---

# Arabic Pronunciation Orchestrator

## Run this before any Arabic voice generation

- Use this skill for every Arabic voice-over, reel narration, ad, dub or spoken message, in Modern Standard Arabic or Iraqi dialect. Do not send raw script text straight to a voice engine.

- Read the companion skills that the task needs before writing the pronunciation text. Their files are `../arabic-phonetics/SKILL.md`, `../arabic-diacritization/SKILL.md`, `../iraqi-dialect-pronunciation/SKILL.md`, `../arabic-tts-preparation/SKILL.md`, `../arabic-voice-direction/SKILL.md` and `../arabic-audio-quality-review/SKILL.md`.

- Decide the register first and state it in the working notes. Choose clear Iraqi for an Iraqi audience, Modern Standard Arabic for formal or pan-Arab content, and a light blend only when the user asks for it. Never drift between registers inside one script.

- Keep four separate texts for every script. Keep a clean subtitle text with no diacritics, a fully diacritized pronunciation text for the voice engine, a short direction note for pace and stress, and a quality log that records every doubtful word and how it was resolved.

- Treat the skills as rules and procedure only. They improve the text, the direction and the checking, but they do not change the weights of a voice model, so a weak engine can still mispronounce a correct text.

## Prepare the script in order

- Rewrite for the ear before diacritizing. Use one idea per sentence, six to twelve words per sentence for short video, and replace any word that a voice engine repeatedly mangles with a clearer synonym that keeps the meaning.

- Apply the diacritization skill to the pronunciation text, then the phonetics skill to check confusable letters, then the Iraqi dialect skill when the register is Iraqi.

- Apply the text-to-speech preparation skill to numbers, percentages, abbreviations, foreign names and punctuation, so nothing is left for the engine to guess.

- Add direction from the voice direction skill. Mark the one stressed word in each sentence in the working notes, and use punctuation to set the pauses.

## Choose and verify the engine

- Read `references/engines-and-licenses.md` in this skill folder before choosing or installing any open-source voice engine, and re-verify the licence of the exact checkpoint at the source before commercial use.

- Prefer a commercially licensed Iraqi or Modern Standard Arabic checkpoint for paid or monetized work. Never use a non-commercial checkpoint, a reference voice or a dataset whose rights are unclear for Ahmed Store ads or monetized videos.

- Clone a voice only with the documented consent of the speaker, and disclose AI-generated voice where the platform requires it.

- Inspect any downloaded code before running it, pin the version, and test it on a short harmless script first. Never run an unknown executable or installer supplied in an archive.

- When the current approved voice already sounds right, keep it and improve the text. Change the engine only after a same-script comparison that the user has heard.

## Check, get approval, then learn

- Run the audio quality review skill on the full render before sending it. Listen to the whole file, log every wrong or doubtful word with its timestamp, fix the pronunciation text and re-render instead of sending a flawed take.

- Do not publish or schedule a new Arabic voice batch until the user has listened and approved the pronunciation of that batch. Approval of one batch does not carry to the next.

- Never compress or stretch the voice to fit the timing. Extend or re-time the visuals to fit the natural voice.

- Record every confirmed mispronunciation and its fix in `references/problem-word-lexicon.md` in this skill folder, with the clean word, the pronunciation spelling that worked and the engine it worked on. Check that lexicon at the start of every new script.

- Report what was checked by name, such as diacritics, confusable letters, numbers spoken as words, pauses and a full listen, and say plainly which words remain doubtful.

## Available connectors

- Use `muse.connector_search` to find other connectors and `muse.skill_search` to find related skills.

- If nothing here fits, look on the web for a maintained API or MCP server and set it up with [Custom Connectors and MCPs](/opt/muse/skills/custom-connector-setup/SKILL.md), or build a custom connector.
