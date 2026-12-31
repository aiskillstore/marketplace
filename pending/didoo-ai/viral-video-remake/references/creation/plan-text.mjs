// Plan text as the Source compiler will read it.
//
// A plan's wording is copied into a Script verbatim; only the marker notation changes. The
// Script parser therefore owns what a word is, and an anchor that falls inside one cannot be
// translated at all: an anchor has no address inside a word (`SCRIPT_MARKER_TOKEN_BOUNDARY`), and
// stage 2 may not move an anchor, so a plan that writes one is defective before anything is built.
//
// `anchorsIn` is the marker inventory the validator reads for names and bindings; the file also
// owns the placement question, so one reader answers both. The lexical rule matches stage 2's parser:
// one Han, Hiragana or Katakana character, one number, or one word of
// the other scripts including its internal `'`, `-` and `.`; attached punctuation belongs to the unit
// before it, and an opening quote or bracket to the unit after. Markers contribute no text, so
// `me@{x}et` is the single word `meet` and the marker is inside it.
//
// The escape mask and the text left once markers are removed live here too: the validator, the
// canvas and the film must read one plan wording the same way.
//
// The validator and the other text readers all read one plan wording the same way; keep this mirror
// and the parser stage 2 uses in agreement when a lexical rule changes.

// The anchor-name grammar, shared by the validator and every text reader.
export const ANCHOR_NAME_SOURCE = '[a-z][a-z0-9_-]{0,63}';

const MASKED = [['\\\\', '\u0000'], ['\\@', '\u0001'], ['\\<', '\u0002'], ['\\>', '\u0003'], ['\\{', '\u0004'], ['\\}', '\u0005'], ['\\|', '\u0006']];
const UNMASKED = [['\u0000', '\\'], ['\u0001', '@'], ['\u0002', '<'], ['\u0003', '>'], ['\u0004', '{'], ['\u0005', '}'], ['\u0006', '|']];

// The escape mask comes first in every reader: `\<` is literal text, not a marker.
export const maskEscapes = (value) => MASKED.reduce((text, [from, to]) => text.split(from).join(to), String(value ?? ''));

// Delete anchors, restore the escapes, and squeeze the whitespace. This is the wording a turn says.
export function plainWording(value) {
  let text = maskEscapes(value)
    .replace(/@\{[^}]*\}/g, '')
    .replace(new RegExp(`@\\/${ANCHOR_NAME_SOURCE}`, 'g'), '')
    .replace(new RegExp(`@${ANCHOR_NAME_SOURCE}!?`, 'g'), '');
  for (const [from, to] of UNMASKED) text = text.split(from).join(to);
  return text.replace(/\s+/g, ' ').trim();
}

const MARKER = /@\{([^}]*)\}|@\/([A-Za-z_][A-Za-z0-9_-]*)|@([A-Za-z_][A-Za-z0-9_-]*!?)/g;

// Every marker one turn's text carries: its name, and whether it opens or closes.
// Both notations name the same anchors; braces delimit the name, they do not change it.
export function anchorsIn(value) {
  const anchors = [];
  for (const m of maskEscapes(String(value ?? '')).matchAll(MARKER)) {
    const braced = m[1];
    const close = (braced !== undefined && braced.startsWith('/')) || m[2] !== undefined;
    // Braces only delimit the name, so their content is the name unchanged; `!` belongs to the bare
    // point form and is not part of a name either way.
    const name = braced !== undefined ? (close ? braced.slice(1) : braced) : (m[2] ?? m[3].replace(/!$/u, ''));
    anchors.push({ name, open: !close });
  }
  return anchors;
}

const CHARACTER_UNIT = String.raw`[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]`;
const WORD_CHARACTER = String.raw`(?:(?!${CHARACTER_UNIT})[\p{L}\p{M}\p{N}])`;
const LEXICAL_UNIT = new RegExp([
  String.raw`(?:\p{N}{1,3}(?:[,\uFF0C]\p{N}{3})+|\p{N}+)(?:[.\uFF0E]\p{N}+)?(?:-\p{N}+(?:[.\uFF0E]\p{N}+)?)*(?!\p{N}|-[\p{L}\p{M}])`,
  String.raw`${CHARACTER_UNIT}\p{M}*`,
  String.raw`(?:(?!${CHARACTER_UNIT})[\p{L}\p{N}])${WORD_CHARACTER}*(?:['’.-]${WORD_CHARACTER}+)*`,
].join('|'), 'gu');

// The first character of `gap` that opens the word after it: a bracket, an opening quote or a
// currency sign, or an ASCII quote that starts the gap or follows whitespace. Everything before that
// point still belongs to the previous word's trailing punctuation.
function openingAt(gap, hasPrevious) {
  for (const m of gap.matchAll(/./gu)) {
    const character = m[0];
    if (/[\p{Ps}\p{Pi}\p{Sc}]/u.test(character)
      || ((/["'`]/u.test(character) || /\p{Pf}/u.test(character)) && (!hasPrevious || /\s$/u.test(gap.slice(0, m.index))))) {
      return m.index;
    }
  }
  return gap.length;
}

// The edit surface of every lexical unit: where it starts, and where it ends once the punctuation
// attached to it is included. Mirrors the stage-2 parser's `analyzeProse`.
function unitRanges(value) {
  const units = [...value.matchAll(LEXICAL_UNIT)].map((m) => ({ text: m[0], index: m.index }));
  const words = [];
  let cursor = 0;
  for (const unit of units) {
    const gap = value.slice(cursor, unit.index);
    const opening = openingAt(gap, words.length > 0);
    const closing = gap.slice(0, opening);
    const previous = words.at(-1);
    if (previous) previous.end = cursor + closing.trimEnd().length;
    const start = previous ? cursor + opening : value.slice(0, unit.index).search(/\S/u);
    words.push({ start: start < 0 ? unit.index : start, end: unit.index + unit.text.length });
    cursor = unit.index + unit.text.length;
  }
  const last = words.at(-1);
  if (last) last.end = value.trimEnd().length;
  return units.map((unit, index) => {
    let end = unit.index + unit.text.length;
    // Whitespace is a legal insertion boundary; only the punctuation attached to the word counts as
    // part of it.
    const trailing = value.slice(end, words[index].end);
    const whitespace = trailing.search(/\s/u);
    end += whitespace < 0 ? trailing.length : whitespace;
    return { start: words[index].start, end, text: unit.text };
  });
}

// Anchors that fall inside a lexical unit: a plan defect (an anchor has no address there).
export function boundaryBreaks(value) {
  const text = maskEscapes(String(value ?? ''));
  const anchors = [];
  let stripped = '';
  let cursor = 0;
  for (const m of text.matchAll(MARKER)) {
    stripped += text.slice(cursor, m.index);
    cursor = m.index + m[0].length;
    anchors.push(stripped.length);
  }
  stripped += text.slice(cursor);
  const ranges = unitRanges(stripped);
  const inside = (at) => ranges.find((range) => range.start < at && at < range.end);
  return {
    anchors: anchors.map(inside).filter(Boolean).map((range) => ({ unit: range.text })),
  };
}
