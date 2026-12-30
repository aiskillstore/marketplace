---
name: arabic-audio-quality-review
description: "Review generated Arabic audio word by word for pronunciation errors, score it against a fixed rubric and gate publishing on the user listening approval."
license: MIT
---

# Arabic Audio Quality Review

## Listen to the whole render first

- Listen to the full final render at least once before sending it, at normal speed, following the clean script word by word. Sampling the opening is not a review.

- Log every wrong, flattened or doubtful word with its timestamp, the intended word and what it sounded like. A vague note that the voice sounds off does not lead to a fix.

- Use automatic transcription of the render only as a second pair of ears. It can flag a word the engine changed, but it also normalizes dialect, so the human listen and the user ear decide.

## Score against the fixed rubric

- Score pronunciation accuracy, dialect naturalness, pace and pauses, stress and intonation, and audio cleanliness, each out of ten, and name the weakest point first in the report.

- Fail the take on any meaning-changing error, such as a swapped confusable letter, a wrong number or a negation that disappears, whatever the total score says. Fix the pronunciation text and re-render that sentence.

- Check the technical side in the same pass. Confirm duration, no clipped opening, no silence gap longer than a second, loudness near minus fourteen LUFS and subtitles matching the spoken meaning.

## Compare engines fairly

- Compare voice engines on the same script, the same pronunciation text and the same direction, rendered the same day. Use the test script in the orchestrator references, which loads the confusable letters, Iraqi words, numbers and foreign names into thirty seconds.

- Change one variable at a time. When the text changes and the engine changes together, nobody can tell which one fixed the word.

- Present the comparison with scores and the exact wrong words per engine, and let the user choose by ear. Never claim a synthetic dialect sounds natural before the user has heard it.

## Gate and learn

- Do not publish or schedule until the user has listened and approved the pronunciation of that batch. Send a numbered word list with the sample so the user can point at the exact wrong word by number.

- Write every confirmed fix into the problem-word lexicon in the orchestrator skill, with the engine it worked on. The lexicon is how each batch starts smarter than the last.

- When repeated takes still sound artificial to the user, offer the user recording their own voice as the natural alternative instead of generating another blind iteration.

## Available connectors

- Use `muse.connector_search` to find other connectors and `muse.skill_search` to find related skills.

- If nothing here fits, look on the web for a maintained API or MCP server and set it up with [Custom Connectors and MCPs](/opt/muse/skills/custom-connector-setup/SKILL.md), or build a custom connector.
