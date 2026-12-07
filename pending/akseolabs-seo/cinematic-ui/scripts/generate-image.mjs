#!/usr/bin/env node
// Runware fallback when Codex image generation isn't available. Review one image and its cost before batching.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { parseArgs } from 'node:util';

const DEFAULT_MODEL = 'runware:100@1'; // FLUX.1 [schnell], inexpensive for tests
const IMAGE_TYPES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };
const USAGE = `Usage: node scripts/generate-image.mjs --prompt "…" --out file.webp [options]
  --size WIDTHxHEIGHT  Output size (default 1536x1024, model limits apply)
  --model ID           Runware model AIR (default ${DEFAULT_MODEL})
  --negative TEXT      Negative prompt, if supported by the model
  --seed N             Numeric random seed, if supported
  --n N                Number of results (default 1)
  --remove-bg          Remove the background in a second pass and write PNG
  --env-file PATH      Read RUNWARE_API_KEY here if unset in the environment
  --ref-image INPUT    PNG/JPEG/WebP path or public HTTP(S) image URL
  --ref-mode MODE      seed (default, image-to-image) or reference (style/subject guidance)
  --mask INPUT         Inpaint with --ref-image; use matching dimensions, white edits/black preserves
  --help, -h           Show this help

Choose a model that supports the requested input and size. For a higher-quality style
reference, try --model openai:4@1 --ref-mode reference. Seed + mask uses seedImage and
maskImage (e.g. runware:101@1); reference mode uses referenceImages plus maskImage if given.`;

function parseOptions(argv) {
  const strings = ['prompt', 'out', 'size', 'model', 'negative', 'seed', 'n', 'env-file', 'ref-image', 'ref-mode', 'mask'];
  const options = Object.fromEntries(strings.map((name) => [name, { type: 'string' }]));
  options['remove-bg'] = { type: 'boolean' };
  options.help = { type: 'boolean', short: 'h' };
  return parseArgs({ args: argv, options }).values;
}

function outputSpec(args) {
  for (const name of ['prompt', 'out', 'model', 'env-file', 'ref-image', 'ref-mode', 'mask']) {
    if ((name === 'prompt' || name === 'out' || args[name] !== undefined) && !args[name]?.trim()) {
      throw new Error(`--${name} requires a non-empty value.`);
    }
  }
  const size = args.size ?? '1536x1024';
  const dimensions = /^(\d+)x(\d+)$/.exec(size);
  const [width, height] = dimensions ? dimensions.slice(1).map(Number) : [];
  if (![width, height].every((v) => Number.isSafeInteger(v) && v > 0)) {
    throw new Error('--size must be WIDTHxHEIGHT with positive integers (e.g. 1536x1024).');
  }
  const n = args.n === undefined ? 1 : Number(args.n);
  if (!/^\d+$/.test(args.n ?? '1') || !Number.isSafeInteger(n) || n < 1) {
    throw new Error('--n must be a positive integer.');
  }
  const seed = args.seed === undefined ? undefined : Number(args.seed);
  if (seed !== undefined && (!/^\d+$/.test(args.seed) || !Number.isSafeInteger(seed))) {
    throw new Error('--seed must be a non-negative safe integer.');
  }
  const out = path.resolve(args.out);
  const suffix = path.extname(out);
  const ext = args['remove-bg'] ? 'png' : (suffix.slice(1).toLowerCase() || 'webp').replace('jpeg', 'jpg');
  if (!['png', 'jpg', 'webp'].includes(ext)) throw new Error('--out must end in .png, .jpg, .jpeg, or .webp.');
  return { width, height, n, seed, stem: suffix ? out.slice(0, -suffix.length) : out, ext };
}

function imageInput(value, flag) {
  if (/^https?:\/\//i.test(value)) {
    let url;
    try { url = new URL(value); }
    catch { throw new Error(`${flag} needs a valid HTTP(S) image URL.`); }
    if (url.username || url.password) throw new Error(`${flag} needs a public HTTP(S) image URL without embedded credentials.`);
    return url.href;
  }
  if (/^[a-z][a-z\d+.-]*:\/\//i.test(value)) throw new Error(`${flag} only accepts HTTP(S) URLs or local paths.`);
  const file = path.resolve(value);
  const type = IMAGE_TYPES[path.extname(file).toLowerCase()];
  if (!type) throw new Error(`${flag} local file must be PNG, JPEG or WebP.`);
  if (!fs.statSync(file, { throwIfNoEntry: false })?.isFile()) throw new Error(`${flag} local file not found: ${file}`);
  const data = fs.readFileSync(file);
  if (!data.length) throw new Error(`${flag} local file is empty: ${file}`);
  return `data:${type};base64,${data.toString('base64')}`;
}

function imageInputs(args) {
  const reference = args['ref-image'];
  const mode = args['ref-mode'] ?? 'seed';
  if (!['seed', 'reference'].includes(mode)) throw new Error('--ref-mode must be seed or reference.');
  if (!reference) {
    if (args.mask) throw new Error('--mask requires --ref-image as the source image.');
    if (args['ref-mode']) throw new Error('--ref-mode requires --ref-image.');
    return undefined;
  }
  const image = imageInput(reference, '--ref-image');
  const inputs = mode === 'seed' ? { seedImage: image } : { referenceImages: [image] };
  if (args.mask) inputs.maskImage = imageInput(args.mask, '--mask');
  return inputs;
}

function readKey(envFile) {
  if (process.env.RUNWARE_API_KEY) return process.env.RUNWARE_API_KEY;
  if (envFile) {
    const config = fs.readFileSync(path.resolve(envFile), 'utf8');
    const match = /^\s*RUNWARE_API_KEY\s*=(.*)$/m.exec(config);
    const key = match?.[1].trim().replace(/^["']|["']$/g, '');
    if (key) return key;
  }
  throw new Error('No RUNWARE_API_KEY. Set the environment variable or pass --env-file.');
}

async function callRunware(key, task) {
  const response = await fetch('https://api.runware.ai/v1', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
    body: JSON.stringify([{ ...task, taskUUID: crypto.randomUUID(), includeCost: true }]),
  });
  let json;
  try { json = await response.json(); }
  catch { throw new Error(`Runware returned a non-JSON response (HTTP ${response.status}).`); }
  if (!response.ok || json.errors?.length) {
    const detail = json.errors?.map(({ code, message }) => [code, message].filter(Boolean).join(': ')).join('; ');
    throw new Error(`Runware (HTTP ${response.status}): ${(detail || 'request failed').replaceAll(key, '[redacted]').slice(0, 400)}`);
  }
  return json.data ?? [];
}

async function download(url, file) {
  if (!url) throw new Error('Runware response did not include an image URL.');
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Image download failed (HTTP ${response.status}).`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.from(await response.arrayBuffer()));
}

async function generate(key, args, spec, inputs) {
  const { width, height, n, seed, stem, ext } = spec;
  const model = args.model ?? DEFAULT_MODEL;
  const images = await callRunware(key, {
    taskType: 'imageInference', positivePrompt: args.prompt, model, width, height, seed, inputs,
    negativePrompt: args.negative || undefined, numberResults: n, outputFormat: ext.toUpperCase(),
  });
  if (!images.length) throw new Error('Runware returned no image.');
  let cost = 0;
  for (const [index, image] of images.entries()) {
    cost += image.cost || 0;
    let url = image.imageURL;
    if (args['remove-bg']) {
      if (!url) throw new Error('Runware response did not include an image URL for background removal.');
      const [cutout] = await callRunware(key, {
        taskType: 'imageBackgroundRemoval', inputImage: url, model: 'runware:112@3', outputFormat: 'PNG',
      });
      if (!cutout?.imageURL) throw new Error('Runware background removal returned no cutout.');
      cost += cutout.cost || 0;
      url = cutout.imageURL;
    }
    const file = `${stem}${images.length > 1 ? `-${index + 1}` : ''}.${ext}`;
    await download(url, file);
    console.log(`${file}  (${width}x${height}, seed ${image.seed ?? '?'})`);
  }
  console.log(`cost: $${cost.toFixed(4)}  model: ${model}`);
}

try {
  const args = parseOptions(process.argv.slice(2));
  if (args.help) console.log(USAGE);
  else {
    const spec = outputSpec(args);
    const inputs = imageInputs(args);
    await generate(readKey(args['env-file']), args, spec, inputs);
  }
} catch (error) {
  console.error(`${error.message}\nRun with --help for usage.`);
  process.exitCode = 1;
}
