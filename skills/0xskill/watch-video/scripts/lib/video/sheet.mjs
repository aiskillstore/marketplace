// Contact sheets: frames taken from the video, laid out in a grid, each under a strip with its time and
// shot number. The digits are drawn here, so FFmpeg builds without `drawtext` give the same sheets.
import { SHEET, sheetSize } from "./plan.mjs";
import { formatTime } from "./timecode.mjs";
import { mapLimit, run } from "./tools.mjs";

// 5 × 7 dots per sign, one string per row.
const SIGNS = {
  0: "01110 10001 10011 10101 11001 10001 01110",
  1: "00100 01100 00100 00100 00100 00100 01110",
  2: "01110 10001 00001 00110 01000 10000 11111",
  3: "11110 00001 00001 01110 00001 00001 11110",
  4: "00010 00110 01010 10010 11111 00010 00010",
  5: "11111 10000 11110 00001 00001 10001 01110",
  6: "00110 01000 10000 11110 10001 10001 01110",
  7: "11111 00001 00010 00100 01000 01000 01000",
  8: "01110 10001 10001 01110 10001 10001 01110",
  9: "01110 10001 10001 01111 00001 00010 01100",
  ":": "00000 00100 00100 00000 00100 00100 00000",
  ".": "00000 00000 00000 00000 00000 01100 01100",
  "#": "01010 01010 11111 01010 11111 01010 01010",
};
const DOT = 2;
const DARK = [24, 24, 28];
const LIGHT = [255, 255, 255];
const NEW_SHOT = [255, 196, 0];

const fill = (sheet, { x, y, w, h }, colour) => {
  for (let row = y; row < y + h; row += 1) for (let col = x; col < x + w; col += 1) sheet.data.set(colour, (row * sheet.width + col) * 3);
};

const write = (sheet, text, x, y, colour) =>
  [...text].forEach((sign, i) =>
    (SIGNS[sign] ?? "").split(" ").forEach((dots, row) =>
      [...dots].forEach((dot, col) => {
        if (dot === "1") fill(sheet, { x: x + (i * 6 + col) * DOT, y: y + row * DOT, w: DOT, h: DOT }, colour);
      }),
    ),
  );

/** One frame at a moment, as RGB bytes of w × h. Near the end it steps back until there is a picture. */
export const grabFrame = async (file, t, { w, h }) => {
  for (const back of [0, 0.2, 0.6, 1.5]) {
    const at = Math.max(0, t - back).toFixed(3);
    const { stdout } = await run("ffmpeg", ["-v", "error", "-threads", "2", "-ss", at, "-i", file, "-an", "-sn", "-frames:v", "1", "-vf", `scale=${w}:${h}:flags=lanczos`, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]);
    if (stdout.length === w * h * 3) return stdout;
  }
  throw new Error(`No picture at ${formatTime(t)} in ${file}.`);
};

/** Lay frames ({ t, shot, first, row, col, pixels }) out on one sheet: { width, height, data }. `grid.digits` sets the decimals of the times (1). */
export const drawSheet = (cells, grid) => {
  const size = sheetSize(grid, cells.length);
  const sheet = { ...size, data: Buffer.alloc(size.width * size.height * 3, 255) };
  for (const { t, shot, first, row, col, pixels } of cells) {
    const x = (col - 1) * (grid.w + SHEET.gap);
    const y = (row - 1) * (grid.h + SHEET.strip + SHEET.gap);
    fill(sheet, { x, y, w: grid.w, h: SHEET.strip }, first ? NEW_SHOT : DARK);
    write(sheet, `${formatTime(t, grid.digits)} #${shot}`, x + 4, y + 3, first ? DARK : LIGHT);
    for (let line = 0; line < grid.h; line += 1) pixels.copy(sheet.data, ((y + SHEET.strip + line) * size.width + x) * 3, line * grid.w * 3, (line + 1) * grid.w * 3);
  }
  return sheet;
};

/** Take the frames of one sheet from the video and save it as a JPEG. */
export const saveSheet = async (file, cells, grid, out) => {
  const pixels = await mapLimit(cells, 4, ({ t }) => grabFrame(file, t, grid));
  const { width, height, data } = drawSheet(cells.map((cell, i) => ({ ...cell, pixels: pixels[i] })), grid);
  await run("ffmpeg", ["-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", `${width}x${height}`, "-i", "-", "-frames:v", "1", "-q:v", "3", out], { input: data });
  return { width, height };
};
