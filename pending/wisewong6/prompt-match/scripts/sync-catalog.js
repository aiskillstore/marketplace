#!/usr/bin/env node
// 将仓库根目录的 collection/collection.js（+ pending-works.js）、collection/videos.js 与 collection/images.js
// 同步打包为 skills/prompt-match/assets/catalog.json（schemaVersion: 2）。
//
// 用法：
//   node skills/prompt-match/scripts/sync-catalog.js

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { loadImages } from "./images.js";

const SKILL_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REPO_ROOT = path.resolve(SKILL_DIR, "../..");
const OUTPUT_PATH = path.join(SKILL_DIR, "assets/catalog.json");
const REPO_URL = "https://github.com/WiseWong6/wise-prompt-eval";
const DATA_END = "\n  const $ = (selector, root = document) => root.querySelector(selector);";

function pickFields(obj, keys) {
  const out = {};
  for (const key of keys) {
    const val = obj[key];
    if (val !== undefined && val !== null && val !== "") {
      out[key] = val;
    }
  }
  return out;
}

function loadMiniatures() {
  const collectionPath = path.join(REPO_ROOT, "collection/collection.js");
  if (!existsSync(collectionPath)) {
    throw new Error(`未找到 ${collectionPath}`);
  }
  const context = { window: {}, console };
  vm.createContext(context);
  const pendingPath = path.join(REPO_ROOT, "collection/pending-works.js");
  if (existsSync(pendingPath)) {
    vm.runInContext(readFileSync(pendingPath, "utf8"), context);
  }
  const source = readFileSync(collectionPath, "utf8");
  const cut = source.indexOf(DATA_END);
  if (cut < 0) {
    throw new Error("collection/collection.js 里找不到数据段结束标记（const $ = …）");
  }
  const rawWorks = vm.runInContext(source.slice(0, cut) + "\n  return WORKS;\n})();\n", context);
  return rawWorks
    .filter((work) => Array.isArray(work.variants) && work.variants.length)
    .map((work) => ({
      ...pickFields(work, [
        "id",
        "workDir",
        "title",
        "subtitle",
        "routeId",
        "thumb",
        "uniquePoint",
        "source",
        "sourceLabel",
        "sourceUrl",
        "prompt"
      ]),
      kind: "miniature",
      variants: work.variants.map((variant) => pickFields(variant, [
        "model",
        "agent",
        "href",
        "duration",
        "durationNote",
        "tokens",
        "thumb",
        "poster",
        "uniquePoint",
        "routeIds"
      ]))
    }));
}

function loadVideos() {
  const videosPath = path.join(REPO_ROOT, "collection/videos.js");
  if (!existsSync(videosPath)) {
    throw new Error(`未找到 ${videosPath}`);
  }
  const context = { window: {}, console };
  vm.createContext(context);
  vm.runInContext(readFileSync(videosPath, "utf8"), context);
  const rawVideos = context.window.CITY_COLLECTION_VIDEOS;
  if (!Array.isArray(rawVideos)) {
    throw new Error("collection/videos.js 未导出 window.CITY_COLLECTION_VIDEOS 数组");
  }

  return rawVideos.map((video) => {
    const rawVariants = Array.isArray(video.variants) && video.variants.length
      ? video.variants
      : [pickFields(video, [
        "model",
        "modelNote",
        "agent",
        "date",
        "duration",
        "durationNote",
        "tokens",
        "tokensNote",
        "src",
        "poster",
        "projectZip",
        "notice",
        "silent"
      ])];

    const variants = rawVariants.map((variant) => {
      const picked = pickFields(variant, [
        "id",
        "label",
        "edition",
        "title",
        "subtitle",
        "model",
        "modelNote",
        "agent",
        "date",
        "duration",
        "durationNote",
        "tokens",
        "tokensNote",
        "src",
        "poster",
        "projectZip",
        "source",
        "sourceUrl",
        "reference",
        "notice",
        "retest",
        "silent"
      ]);
      if (variant.prompt && variant.prompt !== video.prompt) {
        picked.prompt = variant.prompt;
      }
      return picked;
    });

    return {
      ...pickFields(video, [
        "id",
        "title",
        "subtitle",
        "category",
        "keywords",
        "coverVariant",
        "source",
        "sourceUrl",
        "reference",
        "prompt",
        "notice"
      ]),
      kind: "video",
      workDir: video.workDir || `videos/${video.id}`,
      variants
    };
  });
}

function main() {
  const miniatures = loadMiniatures();
  const videos = loadVideos();
  const images = loadImages(REPO_ROOT);

  const seenIds = new Set();
  for (const work of [...miniatures, ...videos, ...images]) {
    if (seenIds.has(work.id)) {
      throw new Error(`发现重复作品 id：${work.id}`);
    }
    seenIds.add(work.id);
  }

  const miniatureVariants = miniatures.reduce((sum, w) => sum + w.variants.length, 0);
  const videoVariants = videos.reduce((sum, w) => sum + w.variants.length, 0);
  const imageVariants = images.reduce((sum, w) => sum + w.variants.length, 0);
  const works = [...miniatures, ...videos, ...images];

  const payload = {
    schemaVersion: 2,
    repository: REPO_URL,
    workCount: works.length,
    variantCount: miniatureVariants + videoVariants + imageVariants,
    counts: {
      miniature: { workCount: miniatures.length, variantCount: miniatureVariants },
      video: { workCount: videos.length, variantCount: videoVariants },
      image: { workCount: images.length, variantCount: imageVariants }
    },
    works
  };

  mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
  writeFileSync(OUTPUT_PATH, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
  writeFileSync(path.join(SKILL_DIR, "assets/poster-MIT.txt"), readFileSync(path.join(REPO_ROOT, "images/MIT.txt")));
  console.log(
    `已同步 ${OUTPUT_PATH}：共 ${payload.workCount} 件 / ${payload.variantCount} 版`
    + `（微缩 ${miniatures.length} 件/${miniatureVariants} 版，视频 ${videos.length} 件/${videoVariants} 版，图像 ${images.length} 件/${imageVariants} 版）`
  );
}

main();
