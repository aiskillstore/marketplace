/** How much room words take, about. Known before anything is drawn, so also on the server. No React in here. */

/** The width of a text in bold, rather too wide than too narrow. */
export const widthOf = (text: string, size: number) =>
  size *
  [...text].reduce((sum, letter) => {
    if (/[\s.,:;'’|!ijlI]/.test(letter)) return sum + 0.29;
    if (letter > '⺀') return sum + 1.05;
    if (/[mwMW%@]/.test(letter)) return sum + 0.87;
    if (/[-−()frt]/.test(letter)) return sum + 0.4;
    if (/[A-Z€]/.test(letter)) return sum + 0.7;
    return sum + (/[\d$]/.test(letter) ? 0.61 : 0.57);
  }, 0);

/** On how many lines a text stands in some room, broken at its spaces. A word that is wider than the room makes it 99, or goes on in the next line if it may break. */
export function linesOf(text: string, size: number, room: number, mayBreak = false) {
  const space = 0.29 * size;
  let [lines, used] = [1, 0];
  for (const word of text.split(' ')) {
    const width = widthOf(word, size);
    if (width > room && !mayBreak) return 99;
    if (width > room) [lines, used] = [lines + (used ? 1 : 0) + Math.floor(width / room), width % room];
    else if (used && used + space + width > room) [lines, used] = [lines + 1, width];
    else used += (used ? space : 0) + width;
  }
  return lines;
}
