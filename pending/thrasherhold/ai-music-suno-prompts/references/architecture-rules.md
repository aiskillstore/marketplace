# AI Music Suno Prompts — Detailed Architecture Guide (TypeScript / Suno Metatag Arrangement Compiler, 200-Char Style Budget & Meter Linter)

## 1. Strict 200-Character Style Budgeting & Acoustic Tag Priority

- Pack the Suno `style` field in deterministic acoustic priority order—primary genre, tempo (`NNN BPM`), musical key, vocal timbre, lead instrumentation, and mix texture—capped strictly at `<= 200` characters.
- Strip real artist names, copyrighted song titles, and mutually exclusive genre contradictions (e.g. pairing `lo-fi ambient` with `death metal blast beats`) so generation stays faithful and policy-clean.
- Keep `instrumental: true` tracks free of lyric lines while still emitting structural section cues (`[Intro - Sparse Rhodes]`, `[Drop - Analog Bass]`, `[Outro - Fade Out]`) to guide arrangement dynamics.
- Limit style descriptors to 5-8 sharp comma-separated acoustic tokens; overloading 20+ adjectives dilutes Suno's genre attention weights and triggers generic pop fallback.
- Use lowercase descriptors with concrete production cues (`tape saturation`, `tight punchy snare`, `intimate dry female vocal`) instead of vague superlatives (`best song ever`, `epic masterpiece`).

## 2. Canonical Section Metatags & Syllable-Per-Bar Cadence Validation

- Structure lyric prompts with balanced, concise square-bracket metatags (`[Intro]`, `[Verse 1]`, `[Pre-Chorus]`, `[Chorus]`, `[Bridge]`, `[Outro]`, `[End]`) and place backing harmonies or ad-libs inside parentheses `(ooh, stay right here)`.
- Enforce syllable-per-line budgets tuned to BPM (typically 6-12 syllables per line at 95-128 BPM) so synthesized vocalists breathe naturally instead of speed-rapping across bar lines.
- Insert blank lines between sections and reject unclosed `[` brackets or lines exceeding `85` characters before sending payloads to generation workers.
- Keep `[Chorus]` hooks short, rhythmically repetitive, and phonetically open on sustained vowels to maximize melody recall across extended generations.
- When extending a track past 2 minutes, anchor the continuation timestamp on a clean bar boundary just after a chorus or drum fill and carry forward the exact style string.
