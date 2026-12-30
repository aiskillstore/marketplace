---
name: arabic-tts-preparation
description: "Normalize Arabic script text for a text-to-speech engine, spelling numbers as words and preparing foreign names, abbreviations and punctuation so nothing is guessed."
license: MIT
---

# Arabic TTS Preparation

## Leave nothing for the engine to guess

- Spell every number as words in the pronunciation text, including percentages, prices, dates, times and phone-style digits. Write ثلاثة أرباع and اثنان وثمانون بالمئة as spoken, while the screen keeps English numerals such as 123.

- Expand abbreviations into their spoken form. Write the full words for units and symbols, such as گيگابايت for GB and بالمئة for the percent sign, and never send a bare symbol to the engine.

- Prepare foreign names phonetically in Arabic letters, broken into clear syllables, and keep the original English spelling on screen. Explain an English setting name slowly in Arabic instead of reading the English fast.

- Remove anything that is not spoken. Keep hashtags, links, emojis, markdown and stage directions out of the pronunciation text, and put them only in the caption or direction note.

## Chunk and punctuate for clean delivery

- Send one sentence per chunk where the engine allows it, and join the audio at sentence pauses. Short chunks stop one bad word from ruining a whole take and make re-rendering a single sentence cheap.

- Use punctuation as direction. A full stop gives a full pause, a comma a short pause, a question mark a light rise, and one exclamation mark at most. Never stack punctuation marks.

- Keep each sentence between six and twelve words for short video. Split any sentence with two commas, because engines rush the middle and swallow the end.

- Test the first sentence alone before rendering the full script. Confirm the engine kept the diacritics, the dialect letters and the pace, then render the rest.

## Version every render

- Name each render with the topic, register, engine and version, and keep superseded takes clearly separate. Never publish a superseded version, and confirm the exact approved file again at publish time.

- Keep the four texts with the audio. Save the clean subtitle text, the diacritized pronunciation text, the direction note and the quality log beside the render so a later fix starts from the exact input that produced it.

- Never compress or stretch the generated voice to fit a duration. Re-time the visuals, or shorten the script and re-render at natural pace.

- Match loudness to about minus fourteen LUFS for social video, keep the voice clearly above any music, and check the opening second is not clipped.

## Available connectors

- Use `muse.connector_search` to find other connectors and `muse.skill_search` to find related skills.

- If nothing here fits, look on the web for a maintained API or MCP server and set it up with [Custom Connectors and MCPs](/opt/muse/skills/custom-connector-setup/SKILL.md), or build a custom connector.
