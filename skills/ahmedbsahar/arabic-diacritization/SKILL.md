---
name: arabic-diacritization
description: "Add correct contextual Arabic diacritics, shadda and sukoon to voice-over text so a voice engine pronounces each word as the sentence means it."
license: MIT
---

# Arabic Diacritization

## Diacritize by meaning, not by shape

- Read the whole sentence for meaning before adding any mark. The same written word changes sound with its role, such as كَتَبَ he wrote, كُتُب books and كُتِبَ it was written, or عَلَم flag, عِلْم knowledge and عَلَّمَ he taught.

- Diacritize the pronunciation text fully, every letter, including shadda, sukoon and the final vowel where the word connects to the next. Keep the subtitle text clean with no diacritics.

- Resolve every homograph from context and log the choice. Watch words such as ملك, قلب, ذهب, عرض, سكن, حمل, درس and قبل, and never let the engine choose between their readings.

- Diacritize names of people, places, apps and settings by hand from how they are actually pronounced. An automatic diacritizer does not know them.

## Use tools as a draft, never as the judge

- Treat automatic diacritization as a first draft that a human reading must correct. Rule-based tools miss context and dialect words, so check every verb, every homograph and every dialect word against the intended meaning.

- Keep Mishkal separate from the core package. It is GPL-3.0 licensed, so do not copy its code into other tools or bundle it into a commercial product without meeting that licence. Using it as an external draft aid still requires the same human correction.

- Prefer hand diacritization for short scripts such as reels and ads. A thirty-second script is short enough to mark correctly by hand, and hand marking beats fixing a tool draft full of small errors.

## Mark Iraqi words as Iraqis say them

- Write Iraqi words with their real vowels, such as هَسَّه now, شْلُون how, هْوَايَه a lot, كِلِّش very, زِين good, بَعْدِين later, هِيچ like this and يِگُول he says. Undiacritized Iraqi words are what made earlier reels mispronounce ordinary words.

- Write the Iraqi letters گ and چ in the pronunciation text wherever that is the sound, even when the subtitle writes ق or ك. The engine follows the letter it sees.

- Shorten or drop vowels the way Iraqi speech does, and mark the sukoon where the vowel disappears, such as لْگِيت I found and وَصْلَك it reached you. Writing a full formal vowel there makes the voice sound foreign.

## Check the marked text before generation

- Read the diacritized text aloud in your head at speaking speed. If a word can still be read two ways, the marking is not finished.

- Confirm every shadda, every sukoon cluster and every long vowel survived copying into the engine input. Some engines strip diacritics, so test one sentence first and listen before rendering the whole script.

- When an engine ignores diacritics, switch that engine to phonetic spelling, writing the word exactly as it sounds with plain letters, and record which form worked in the problem-word lexicon.

## Available connectors

- Use `muse.connector_search` to find other connectors and `muse.skill_search` to find related skills.

- If nothing here fits, look on the web for a maintained API or MCP server and set it up with [Custom Connectors and MCPs](/opt/muse/skills/custom-connector-setup/SKILL.md), or build a custom connector.
