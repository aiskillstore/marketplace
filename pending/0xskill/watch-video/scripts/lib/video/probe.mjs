// What a video file is: length, picture size as shown (rotation and pixel shape applied), speed, sound.
import { stat } from "node:fs/promises";
import { parseTime } from "./timecode.mjs";
import { run } from "./tools.mjs";

const LINK = /^[a-z]+:\/\//i;
const HDR = new Set(["smpte2084", "arib-std-b67"]);

const ratio = (text, fallback) => {
  const [a, b] = String(text ?? "").split(/[:/]/).map(Number);
  return a > 0 && b > 0 ? a / b : fallback;
};

/**
 * Raw ffprobe output → the facts the other modules use. `measured` is the length of the picture track when
 * the file does not state it (screen recorders often leave it out). Pure, so it can be tested without a file.
 */
export const describe = (data, { size = 0, measured } = {}) => {
  const picture = data.streams.find((s) => s.codec_type === "video" && !s.disposition?.attached_pic);
  if (!picture) throw new Error("This file has no picture track. For a sound recording, transcribe it instead.");
  if (/mpegts/.test(data.format?.format_name ?? "")) throw new Error("This is an MPEG transport stream (.ts, .mts, .m2ts), and FFmpeg cannot jump to an exact frame in one. Make a copy in another container, which takes seconds and loses nothing, and use that:\n  ffmpeg -i <file> -map 0:v:0 -map '0:a?' -c copy <name>.mp4");
  const sound = data.streams.find((s) => s.codec_type === "audio");
  const turn = Number(picture.side_data_list?.find((d) => "rotation" in d)?.rotation ?? 0);
  const shown = { width: Math.round(picture.width * ratio(picture.sample_aspect_ratio, 1)), height: picture.height };
  const stated = Number(data.format?.duration);
  const picturePart = Number(picture.duration) || measured || stated;
  const duration = stated || picturePart;
  if (!(duration > 0)) throw new Error("The length of this file cannot be read; it may be damaged or still being written.");
  return {
    duration,
    pictureEnd: Math.min(duration, picturePart),
    ...(Math.abs(turn) % 180 === 90 ? { width: shown.height, height: shown.width } : shown),
    fps: ratio(picture.avg_frame_rate, ratio(picture.r_frame_rate, 30)),
    codec: picture.codec_name,
    hdr: HDR.has(picture.color_transfer),
    audio: sound ? { codec: sound.codec_name, channels: sound.channels } : null,
    size,
  };
};

/** The length of the picture track, by reading through it without decoding. */
const measurePicture = async (file) => {
  const { stderr } = await run("ffmpeg", ["-hide_banner", "-i", file, "-map", "0:v:0", "-c", "copy", "-f", "null", "-"]);
  const last = [...stderr.matchAll(/time=(\d+:\d{2}:\d{2}\.\d+)/g)].at(-1);
  return last && parseTime(last[1]);
};

/** Facts about a video file on this computer: { duration, pictureEnd, width, height, fps, codec, hdr, audio, size, modified }. */
export const probe = async (file) => {
  if (LINK.test(file)) throw new Error("That is a link, not a file. These scripts read video files on this computer and download nothing: ask for the file itself (the user's own export or recording, or one they have the right to use).");
  const info = await stat(file).catch(() => null);
  if (!info?.isFile()) throw new Error(`No file at ${file}. Check the name and the folder.`);
  const { stdout } = await run("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", file]);
  const data = JSON.parse(stdout);
  const pictures = data.streams.filter((s) => s.codec_type === "video");
  const measured = pictures.length && !pictures.some((s) => Number(s.duration)) ? await measurePicture(file) : undefined;
  return { ...describe(data, { size: info.size, measured }), modified: Math.round(info.mtimeMs) };
};
