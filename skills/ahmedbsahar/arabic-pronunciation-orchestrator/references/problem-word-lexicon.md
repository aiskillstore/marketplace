# Problem-word lexicon

Every confirmed mispronunciation and the spelling that fixed it, per engine. Check this file before writing a new script, and add a row after every approved batch.

## Seed entries from Ahmed batches

- هسّه, write هَسَّه in the pronunciation text. Undiacritized Iraqi words caused the rejected WhatsApp v1 batch on 2026-12-22, and full diacritics plus phonetic Iraqi spelling fixed it in v2, approved the same night.
- واتساب مالتك, never واتسابك. A possessive suffix joined to a foreign app name gets swallowed. Keep the suffix separate in Iraqi, or use حسابك في واتساب in formal Arabic.
- يگول, چم, هيچ, لگيت, وصلك, يمك, write يِگُول, چَم, هِيچ, لْگِيت, وَصْلَك, يَمَّك. Iraqi letters گ and چ plus full diacritics, because the engine follows the letter it sees.
- Numbers and percentages, always words in the pronunciation text, such as ثلاثة أرباع and اثنان وثمانون بالمئة. Numerals stay on screen only.
- English setting names, explain slowly in Arabic in the voice and show the English name on screen. Reading English fast inside an Arabic sentence breaks the rhythm and the pronunciation.

- Test sample v1 approved by ear on 2026-12-23. Ahmed heard `workspace/your_files/arabic-pronunciation-skills/pronunciation-test-sample-v1.mp3` and said the pronunciation is much better now. The spellings هَسَّه, بَطِيء, صُوَرَك, التَّخْزِين, ثَلَاثَة أَرْبَاع, مَحْفُوظَة and گَبُل in that fully diacritized clear-Iraqi text are the approved baseline for the current generation voice. Keep this standard for every new batch and still send each batch for his listening approval.

## How to add an entry

- Write the clean word, the pronunciation spelling that worked, the engine and version, the date and who approved it by ear.
- Mark an entry as failed when a spelling stops working after an engine update, and keep the old row so the regression is visible.
