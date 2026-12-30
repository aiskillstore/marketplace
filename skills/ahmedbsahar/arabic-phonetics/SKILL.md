---
name: arabic-phonetics
description: "Check Arabic letter articulation and confusable sounds such as س and ص or ت and ط when preparing Arabic voice-over text for a voice engine."
license: MIT
---

# Arabic Phonetics

## Check the sounds an engine confuses

- Scan every script for the confusable pairs س and ص, ت and ط, د and ض, ذ and ز and ظ, ح and ه, ع and ء, ق and ك, and ث and س. Confirm each letter is the intended one before diacritizing, because a wrong letter in the text becomes a wrong sound in the audio.

- Remember that ص, ط, ض and ظ are emphatic. They thicken the vowels around them, so a word such as صَور and سَور, or طِين and تِين, must keep its exact letter and full diacritics in the pronunciation text.

- Treat ذ, ث and ظ as tongue-tip sounds that many engines flatten into ز, س or ض. When a script is heavy with them and the engine keeps flattening them, prefer a synonym without the weak letter over repeated failed renders.

- Check ح against ه in words such as حَال and هَال, and ع against ء in words such as عَلَم and أَلَم. These two pairs carry meaning, so never leave them undiacritized.

## Handle the letters that change with context

- Write the sun-letter assimilation as it sounds when the engine needs it. ال الشمسية is pronounced with a doubled first letter, as in الشَّمْس, while ال القمرية keeps the ل, as in الْقَمَر.

- Decide the ending of every word at a pause. ة is pronounced ه at a stop, as in مَدْرَسَة becoming مَدْرَسَه, and tanween is usually dropped at a stop in narration. Write the pause form in the pronunciation text when the sentence ends there.

- Keep the shadda wherever a doubled letter carries meaning, such as عَلَّمَ against عَلَمَ, and درَّسَ against دَرَسَ. A missing shadda is the most common silent error in generated Arabic.

- Respect long vowels and madd. ا, و and ي lengthen the vowel before them, and shortening them changes words such as كَاتِب and كَتَب. Never delete a long vowel to save space in the pronunciation text.

- Place hamza correctly on its seat, أ, إ, ؤ, ئ or ء, and diacritize it. Engines guess hamza badly when the seat or the vowel is missing.

## Write foreign and dialect sounds as they sound

- Write Iraqi and foreign sounds with the letters that match the sound. Use گ for the Iraqi hard g, چ for ch, پ for p and ڤ for v in the pronunciation text, while the subtitle keeps the clean standard spelling.

- Break foreign names into clear syllables in the pronunciation text and slow them down with commas around them. Keep the original English spelling on screen.

- Avoid possessive suffixes stuck onto foreign names, such as واتسابك. Write واتساب مالتك in Iraqi or حسابك في واتساب in Modern Standard Arabic, because engines swallow the joined ending.

## Available connectors

- Use `muse.connector_search` to find other connectors and `muse.skill_search` to find related skills.

- If nothing here fits, look on the web for a maintained API or MCP server and set it up with [Custom Connectors and MCPs](/opt/muse/skills/custom-connector-setup/SKILL.md), or build a custom connector.
