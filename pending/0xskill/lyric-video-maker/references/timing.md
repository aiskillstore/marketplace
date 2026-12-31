# When each word is sung

## What `align.mjs` does

1. Lifts the voice out of the mix (Spleeter, two small networks). `song/voice.wav`, which the pictures show, keeps a quarter of the band, because lifting also takes away held notes.
2. Asks a speech model (Meta's HuBERT large, Apache-2.0) 50 times a second how likely each letter is, and lays the lyrics over that: the best path that sings exactly these words in this order.
3. Moves words whose vowel was held to the place where the sound changes.
4. Does 2 and 3 three times: on the lifted voice, and with 20% and 50% of the band left in. The middle of the three answers counts. Where they are more than 0.12 s apart, the word is **doubtful**. So is a word that begins on hardly any change of sound while a much stronger one follows within 0.6 s: it may have been put too early, on a breath; the later place is given as the other one.
5. Finds the beat and the loudness of the song (`beat`, `first`, `level` in `song/words.json`).

Everything runs on this computer; the song is not uploaded. 1 to 2 minutes for a minute of song, up to 4 while the computer is busy with other work, with a little over 5 GB of memory.

The models are downloaded once, 1.3 GB, into a cache folder (`LYRIC_MODELS` changes it), at fixed versions and checked by
SHA-256. A download that breaks goes on from where it was at the next run; it does not begin without room on the disk. The files: `hubert-large-ls960-ft` (1262 MB, Apache-2.0) from Meta's own repository on Hugging Face, two Spleeter networks (20 MB each, MIT).
`assets/hubert-graph.txt` holds only the wiring of the model, no weights. If huggingface.co is blocked, set `HF_ENDPOINT` to a mirror.

## How exact it is

Nobody has listened to any of this; starts were compared with known times.

| | Seven songs with a synthetic voice | One released song, a real singer, 3 min 37 s |
| --- | --- | --- |
| Words | 425 | 440 |
| Half within / nine in ten within | 0.02 s / 0.10 s | 0.04 s / 0.13 s |
| More than 0.3 s off | 8 (2 in 100), worst 0.6 s | 21 (5 in 100), worst 2.2 s |
| Wrong enough to be seen (over 0.12 s late or 0.25 s early) | 20 | 31 |
| of these, called doubtful by itself | 17 | 24 |
| Called doubtful in all | one word in six | one word in four |

What went wrong with the real singer: 12 of the 21 worst words lie in 15 seconds of the last chorus, where the lines follow each other without a pause.
Three more were an "oh" alone on its line, up to 2.2 s off and not called doubtful; since that test, lines of nothing but "oh", "ah" or "hey" always are.
A phrase sung twice in a row is another weak spot. So look at the doubtful words, expect a handful of others in
a whole song, and tell the user which part you are least sure of.

It is one song and one voice. Expect more mistakes with choirs, heavy effects, rap at speed, shouting, long slurred notes, and when the
band is louder than the voice. Times do not drift in a long song. The rule for early words in step 4 wrongly names 2 words in 100 and finds 4 in 10 of those that are 0.3 s early.

The lyrics must be what is sung, in order, every repeat written out. Ad-libs between lines are skipped. If a verse is missing
from the sheet, everything around it goes wrong: when a whole line sits in the wrong place, compare the sheet with the song first.

## Reading `song/look/*.jpg`

Only lines with doubtful words are drawn (`--look` draws all). Each strip is one line: time to the right, low sounds at the bottom, bright is
loud, a tick every quarter second. The stroke with a number is where that word is said to start; yellow is doubtful, the dotted strokes are the
other places it was heard at. The right place is usually one of them; but the last word of a line, after a long note, is often put too early, onto
that note: look to the right of the stroke for the next place where the bands jump or a new edge stands. A word starts:

- **s, sh, ch, t, k, f, h**: a cloud reaching to the top. The stroke belongs at its left edge.
- **b, p, d, t, k, g**: a dark gap, then a sharp edge. At the edge.
- **m, n, l, r, w, y**: the stripes go on, but the upper ones suddenly fade or bend. At that change.
- **a vowel** after another vowel: the bright bands jump to other heights. At the jump.

Suspicious: a stroke in the middle of a long even stretch; two strokes close together before a long gap; a word that seems to start
in silence; a very short word next to a very long one. In doubt choose the earlier place: a word 0.05 s early feels right, 0.1 s late does not.
Zoom in when you are unsure: `ffmpeg -ss 28 -t 1 -i song/voice.wav -lavfi showspectrumpic=s=1600x400:legend=0 zoom.png`.

`--fix "12=28.30 40=+0.12"` sets starts by number; the pictures of those lines are drawn again.

## LRC and SRT

- An `.lrc` with a time for each word (`<00:12.30>`) and an `.srt` with one word per entry are used as they are.
- With one time per line the first word is exact and the others are spread by length and marked `guessed`: too rough for words that land one by one. Add `--listen` to find them in the song (English), or let whole lines arrive at once.
- Languages other than English: LRC or SRT, or put the times in yourself with `--fix` from the pictures. Choose a font that has the letters. `createWriting` can write any script the font has; `createTubes`, `createCells` and `createFlaps` have A-Z and 0-9 only.

## `song/words.json`

`{ duration, beat, first, level: [0-1 every 0.05 s], words: [{ i, w, line, start, end, doubt, guessed, byEye }] }`. `beat` can be half or double of what you would tap.
