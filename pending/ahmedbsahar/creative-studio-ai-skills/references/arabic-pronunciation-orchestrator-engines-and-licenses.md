# Arabic voice engines and licences

Verified from the project pages on 2026-12-23. Re-verify the exact checkpoint licence at the source before any commercial use, because licences differ per checkpoint inside one project.

## Habibi-TTS, first candidate for Iraqi

- Source: https://github.com/SWivid/Habibi-TTS
- Dialects include Iraqi with code IRQ and Modern Standard Arabic with code MSA, plus other Arabic dialects. It supports voice cloning from a reference prompt.
- Licence split that decides commercial use. The code is MIT. The specialized ALG, EGY, IRQ, MAR and MSA checkpoints are Apache 2.0. The unified, SAU and UAE checkpoints are CC-BY-NC-SA-4.0, which is non-commercial, so never use those three for Ahmed Store ads or monetized videos.
- Practical note. This is an F5-TTS family model and is heavy for a CPU-only machine with about 8 GB of memory. Expect slow rendering or the need for a GPU host. Test one sentence before planning a batch on it.

## SILMA Arabic TTS, candidate for formal Arabic

- Source: https://github.com/SILMA-AI/silma-tts
- Bilingual Arabic and English, aimed at Modern Standard Arabic, with full diacritics support and instant voice cloning from a short reference.
- Licence. Code MIT, model weights Apache 2.0, presented by the project as commercial friendly.
- Practical note. It is not an Iraqi dialect model, so it fits formal narration better than Iraqi reels. The rights of any reference voice, including a bundled sample, are separate from the weights licence. Verify them, and clone only with documented consent.

## Lahgtna Chatterbox, candidate to test for Iraqi

- Source: https://github.com/oddadmix/lahgtna-chatterbox/blob/HEAD/README.md
- Dialect-aware Arabic text-to-speech on a Chatterbox backbone. Supported dialects include Iraqi with code iq, plus Egyptian, Saudi and Moroccan, with diacritics support reported by the project.
- Licence. The model is declared MIT by its uploader. Treat that as a declaration to re-verify at the source, and check the training data and reference speaker rights separately before commercial use, because derivative datasets in this family have unclear rights.
- Practical note. Younger and less proven than Habibi-TTS. It earns a place in the same-script comparison, not a default.

## Mishkal, diacritization draft aid only

- Source: https://github.com/linuxscout/mishkal
- Rule-based automatic Arabic diacritization. Useful as a first draft for formal text, weak on context and dialect words, so every output needs human correction.
- Licence GPL-3.0. Keep it separate from the core skills package. Do not copy its code into other tools or bundle it into a commercial product without meeting that licence.

## Standing rules

- Skills improve text, direction and checking. They do not change model weights, so engine choice and a listening test still decide the final quality.
- Clone a voice only with documented consent, and disclose AI-generated voice where the platform requires it.
- Inspect downloaded code before running it, pin versions, and never run unknown executables from archives.
- The current approved Iraqi voice stays the default until a same-script comparison, heard and approved by Ahmed, beats it.
