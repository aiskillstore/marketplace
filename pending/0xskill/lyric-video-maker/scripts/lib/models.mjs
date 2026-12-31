// The two listening models: where they come from, how large they are, and how they are opened.
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { MB, checkRoom, download } from "./fetch.mjs";

const HUB = (process.env.HF_ENDPOINT || "https://huggingface.co").replace(/\/$/, ""); // HF_ENDPOINT: a mirror, where huggingface.co is blocked
export const CACHE = process.env.LYRIC_MODELS || join(process.env.LOCALAPPDATA || process.env.XDG_CACHE_HOME || join(homedir(), ".cache"), "lyric-video-maker");
const SPLEETER = "csukuangfj/sherpa-onnx-spleeter-2stems-fp16/resolve/93ba771920ade509f8cbd6825b1a90856c797e08";
export const MODELS = [
  { file: "hubert-large-ls960-ft.bin", what: "reads the letters", from: "Meta, hubert-large-ls960-ft, Apache-2.0", url: `${HUB}/facebook/hubert-large-ls960-ft/resolve/ece5fabbf034c1073acae96d5401b25be96709d8/pytorch_model.bin`, bytes: 1262057559, sha256: "9cf43abec3f0410ad6854afa4d376c69ccb364b48ddddfd25c4c5aa16398eab0" },
  { file: "spleeter-vocals.onnx", what: "lifts the voice", from: "Deezer, Spleeter 2stems, MIT, converted by k2-fsa", url: `${HUB}/${SPLEETER}/vocals.fp16.onnx`, bytes: 19681017, sha256: "24cef84aedcd1fe87c0b743ef3370ad34dc1fabf6c9014d6128a75a538c7b668" },
  { file: "spleeter-band.onnx", what: "recognises the band", from: "Deezer, Spleeter 2stems, MIT, converted by k2-fsa", url: `${HUB}/${SPLEETER}/accompaniment.fp16.onnx`, bytes: 19681024, sha256: "d14cea55793cc531a5875f5f4da08207d1c5ab9292e8e0099a104eecb014fcc0" },
];
const missing = () => MODELS.filter(({ file, bytes }) => { const path = join(CACHE, file); return !existsSync(path) || statSync(path).size !== bytes; });
/** One paragraph for the user, before anything is fetched. */
export const modelNote = () => {
  const need = missing();
  return need.length ? [`listening models to download once, ${MB(need.reduce((s, m) => s + m.bytes, 0))} in all, into ${CACHE}:`, ...need.map((m) => `  ${m.file}  ${MB(m.bytes)}  ${m.what} (${m.from})  ${m.url}`)].join("\n") : `listening models: ready in ${CACHE}`;
};
export const getModels = async () => {
  const need = missing().map((m) => ({ ...m, name: m.file, path: join(CACHE, m.file) }));
  console.log(modelNote());
  if (need.length) { mkdirSync(CACHE, { recursive: true }); checkRoom(need); for (const model of need) await download(model); }
};
const read = async (file) => { const parts = []; for await (const chunk of createReadStream(join(CACHE, file), { highWaterMark: 1 << 24 })) parts.push(chunk); return new Uint8Array(Buffer.concat(parts)); };
/** Meta's own weight file, wired up by the small graph in assets/ (made by scripts/model/make-graph.py). */
export const openReader = async (ort) => {
  const graph = gunzipSync(Buffer.from(readFileSync(new URL("../../assets/hubert-graph.txt", import.meta.url), "utf8"), "base64"));
  return ort.InferenceSession.create(new Uint8Array(graph), { externalData: [{ path: "weights", data: await read(MODELS[0].file) }], extra: { session: { disable_prepacking: "1" } } } /* prepacking would keep a second copy in memory */);
};
export const voiceNets = () => Promise.all([read(MODELS[1].file), read(MODELS[2].file)]);
