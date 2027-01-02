#!/usr/bin/env node
// 提示词风格库（微缩 3D 场景 + AI 编程视频）的检索、展示与按需下载脚本：
// 1) 独立安装模式：读取本技能内联的 assets/catalog.json（可选 assets/thumbs-*.json），
//    检索、查看指标与获取完整提示词 100% 离线可用；缩略图、HTML 源码、视频成片与 Releases 工程包按需拉取。
// 2) 本地仓库模式：自动识别仓库根目录的 works/、videos/ 与 images/ 本地文件；缺失 catalog.json 时回退读取 collection/*.js。
//
// 用法（任意工作目录执行）：
//   node "<技能目录>/scripts/catalog.js" index [--kind miniature|video|image]
//   node "<技能目录>/scripts/catalog.js" grep <词> [<词> …] [--kind miniature|video|image] [--all]
//   node "<技能目录>/scripts/catalog.js" show <作品id> [<作品id> …] [--fetch-thumbs] [--base <URL前缀>]
//   node "<技能目录>/scripts/catalog.js" prompt <作品id> [--variant <序号或模型名或版本名>]
//   node "<技能目录>/scripts/catalog.js" code <作品id> [--out-dir <目标目录>] [--variant <序号或模型名或版本名>] [--base <URL前缀>]

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { loadImages } from "./images.js";

const SKILL_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REPO_ROOT = path.resolve(SKILL_DIR, "../..");
const BUNDLED_CATALOG = path.join(SKILL_DIR, "assets/catalog.json");
const BUNDLED_THUMBS_INDEX = path.join(SKILL_DIR, "assets/thumbs-index.json");
const BUNDLED_THUMB_SHARDS = new Set([
  "thumbs-01.json",
  "thumbs-02.json",
  "thumbs-03.json",
  "thumbs-04.json"
]);
const CACHE_DIR = path.join(SKILL_DIR, "cache");
const FALLBACK_CACHE_DIR = path.join(os.tmpdir(), "prompt-match-cache");
const DEFAULT_REMOTE_BASES = [
  "https://cdn.jsdelivr.net/gh/WiseWong6/wise-prompt-eval@main/",
  "https://fastly.jsdelivr.net/gh/WiseWong6/wise-prompt-eval@main/",
  "https://raw.githubusercontent.com/WiseWong6/wise-prompt-eval/main/"
];
const GITHUB_TREE_BASE = "https://github.com/WiseWong6/wise-prompt-eval/tree/main/";
const GITHUB_BLOB_BASE = "https://github.com/WiseWong6/wise-prompt-eval/blob/main/";
const DATA_END = "\n  const $ = (selector, root = document) => root.querySelector(selector);";
const MISSING = "未记录";
const GREP_LIMIT = 30;

function hasLocalRepo() {
  return (
    existsSync(path.join(REPO_ROOT, "collection/collection.js"))
    && existsSync(path.join(REPO_ROOT, "works"))
  ) || (
    existsSync(path.join(REPO_ROOT, "collection/videos.js"))
    && existsSync(path.join(REPO_ROOT, "videos"))
  );
}

function normalizeWork(raw, defaultKind = "miniature") {
  const kind = raw.kind || defaultKind;
  if (kind === "image") return raw;
  if (kind === "video") {
    const variants = Array.isArray(raw.variants) && raw.variants.length
      ? raw.variants
      : [{
        model: raw.model,
        modelNote: raw.modelNote,
        agent: raw.agent,
        date: raw.date,
        duration: raw.duration,
        durationNote: raw.durationNote,
        tokens: raw.tokens,
        tokensNote: raw.tokensNote,
        src: raw.src,
        poster: raw.poster,
        projectZip: raw.projectZip,
        notice: raw.notice,
        silent: raw.silent
      }];
    return {
      ...raw,
      kind: "video",
      workDir: raw.workDir || `videos/${raw.id}`,
      variants
    };
  }
  return { ...raw, kind: "miniature" };
}

function loadWorks() {
  if (existsSync(BUNDLED_CATALOG)) {
    const raw = JSON.parse(readFileSync(BUNDLED_CATALOG, "utf8"));
    const works = Array.isArray(raw) ? raw : raw.works;
    if (!Array.isArray(works)) throw new Error("assets/catalog.json 格式异常：缺少 works 数组");
    return works
      .map((work) => normalizeWork(work))
      .filter((work) => Array.isArray(work.variants) && work.variants.length);
  }
  if (!hasLocalRepo()) {
    throw new Error("未找到 assets/catalog.json，且当前目录不在完整评测仓库内");
  }

  const all = [];
  const collectionPath = path.join(REPO_ROOT, "collection/collection.js");
  if (existsSync(collectionPath)) {
    const context = { window: {}, console };
    vm.createContext(context);
    const pendingPath = path.join(REPO_ROOT, "collection/pending-works.js");
    if (existsSync(pendingPath)) {
      vm.runInContext(readFileSync(pendingPath, "utf8"), context);
    }
    const source = readFileSync(collectionPath, "utf8");
    const cut = source.indexOf(DATA_END);
    if (cut < 0) {
      throw new Error("collection/collection.js 里找不到数据段结束标记（const $ = …），请同步更新本脚本的 DATA_END");
    }
    const miniatures = vm.runInContext(source.slice(0, cut) + "\n  return WORKS;\n})();\n", context);
    for (const work of miniatures) {
      if (Array.isArray(work.variants) && work.variants.length) {
        all.push(normalizeWork(work, "miniature"));
      }
    }
  }

  const videosPath = path.join(REPO_ROOT, "collection/videos.js");
  if (existsSync(videosPath)) {
    const context = { window: {}, console };
    vm.createContext(context);
    vm.runInContext(readFileSync(videosPath, "utf8"), context);
    const videos = context.window.CITY_COLLECTION_VIDEOS;
    if (Array.isArray(videos)) {
      for (const video of videos) {
        all.push(normalizeWork(video, "video"));
      }
    }
  }

  if (existsSync(path.join(REPO_ROOT, "collection/images.js"))) all.push(...loadImages(REPO_ROOT));
  return all;
}

function normalizeKindFilter(value) {
  if (!value) return "";
  const v = String(value).trim().toLowerCase();
  if (v === "all" || v === "全部") return "";
  if (v === "miniature" || v === "miniatures" || v === "微缩" || v === "微缩3d") return "miniature";
  if (v === "video" || v === "videos" || v === "视频") return "video";
  if (["image", "images", "海报", "图像"].includes(v)) return "image";
  throw new Error(`未知的 --kind 取值「${value}」，可选：miniature（微缩）、video（视频）、image（图像）、all（全部）`);
}

function filterByKind(works, kindFilter) {
  const kind = normalizeKindFilter(kindFilter);
  return kind ? works.filter((work) => work.kind === kind) : works;
}

const kindLabel = (work) => ({ miniature: "微缩", video: "视频", image: "图像" })[work.kind];
const isHttpUrl = (value) => /^https?:\/\//i.test(String(value || "").trim());

function resolveAsset(work, relative) {
  const value = String(relative || "").trim();
  if (!value) return "";
  const base = work && work.workDir ? String(work.workDir).replace(/\/$/, "") : "";
  return !base || /^(?:https?:|data:|\/|works\/|videos\/|images\/)/i.test(value) ? value : `${base}/${value}`;
}

function variantThumb(work, variant) {
  if (work.kind === "video") {
    return resolveAsset(work, variant.poster || work.poster || variant.thumb || work.thumb);
  }
  const original = variant === work.variants[0];
  return resolveAsset(work, variant.thumb || (original && work.thumb) || variant.poster);
}

function orderedVariants(work) {
  if (work.kind === "video") {
    if (work.coverVariant) {
      const primary = work.variants.find((item) => item.id === work.coverVariant);
      if (primary) {
        return [primary, ...work.variants.filter((item) => item !== primary)];
      }
    }
    return work.variants.slice();
  }
  const primary = work.variants.find((item) => /^GPT(?:[-\s]|$)/i.test(item.model)) || work.variants[0];
  return work.variants.length < 2 ? work.variants.slice() : [primary, ...work.variants.filter((item) => item !== primary)];
}

const tokensPerUnit = { "": 1, K: 1_000, M: 1_000_000, B: 1_000_000_000 };
const millionsFormat = new Intl.NumberFormat("en-US", {
  useGrouping: false,
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});

function formatTokens(value, extraNote = "") {
  const raw = String(value ?? "").trim();
  const extra = String(extraNote ?? "").trim();
  const appendExtra = (base) => {
    if (!extra || base.includes(extra)) return base;
    return /[（(]/.test(base) ? `${base}，${extra}` : `${base}（${extra}）`;
  };
  const match = raw.match(/^(\d[\d,\s]*(?:\.\d+)?)\s*([KMB]?)\s*(?:tokens?\s*)?([（(].*[）)])?$/i);
  if (!match) return appendExtra(raw || MISSING);
  const [, number, unit, note = ""] = match;
  const tokens = Number(number.replace(/[,\s]/g, "")) * tokensPerUnit[unit.toUpperCase()];
  return appendExtra(`${millionsFormat.format(tokens / tokensPerUnit.M)}M${note}`);
}

function formatDuration(variant) {
  const duration = String(variant.duration || "").trim() || MISSING;
  const note = String(variant.durationNote || "").trim();
  if (!note) return duration;
  return /[（(]/.test(duration) ? `${duration}，${note}` : `${duration}（${note}）`;
}

const cleanRel = (relative) => String(relative || "").split("?")[0].replace(/^\/+/, "");
const text = (value) => String(value ?? "").trim() || MISSING;

function encodePath(rel) {
  return cleanRel(rel).split("/").map(encodeURIComponent).join("/");
}

function getRemoteBases(override) {
  const custom = override || process.env.PROMPT_MATCH_ASSET_BASE || "";
  if (custom) {
    if (!custom.endsWith("/")) throw new Error("--base 需要以 / 结尾的 URL 前缀");
    return [custom];
  }
  return DEFAULT_REMOTE_BASES;
}

let cachedThumbsIndex = null;
const cachedThumbShards = new Map();

function loadThumbsIndex() {
  if (cachedThumbsIndex !== null) return cachedThumbsIndex;
  if (!existsSync(BUNDLED_THUMBS_INDEX)) {
    cachedThumbsIndex = {};
    return cachedThumbsIndex;
  }
  cachedThumbsIndex = JSON.parse(readFileSync(BUNDLED_THUMBS_INDEX, "utf8"));
  return cachedThumbsIndex;
}

function writeWithFallback(targetPath, buf, fallbackPath = "") {
  try {
    mkdirSync(path.dirname(targetPath), { recursive: true });
    writeFileSync(targetPath, buf);
    return targetPath;
  } catch (err) {
    if (!fallbackPath) throw err;
    mkdirSync(path.dirname(fallbackPath), { recursive: true });
    writeFileSync(fallbackPath, buf);
    return fallbackPath;
  }
}

function extractBundledThumb(relative) {
  const rel = cleanRel(relative);
  if (!rel) return "";
  const index = loadThumbsIndex();
  const shardName = index[rel];
  if (!shardName || !BUNDLED_THUMB_SHARDS.has(shardName)) return "";
  let shard = cachedThumbShards.get(shardName);
  if (!shard) {
    const shardPath = path.join(SKILL_DIR, "assets", shardName);
    if (!existsSync(shardPath)) return "";
    shard = JSON.parse(readFileSync(shardPath, "utf8"));
    cachedThumbShards.set(shardName, shard);
  }
  const b64 = shard[rel];
  if (!b64) return "";
  const buf = Buffer.from(b64, "base64");
  const dest = path.join(CACHE_DIR, rel);
  const fallback = path.join(FALLBACK_CACHE_DIR, rel);
  return writeWithFallback(dest, buf, fallback);
}

function existingLocalPath(relative) {
  const rel = cleanRel(relative);
  if (!rel) return "";
  if (hasLocalRepo()) {
    const repoPath = path.join(REPO_ROOT, rel);
    if (existsSync(repoPath)) return repoPath;
  }
  const cachePath = path.join(CACHE_DIR, rel);
  if (existsSync(cachePath)) return cachePath;
  const tmpCachePath = path.join(FALLBACK_CACHE_DIR, rel);
  if (existsSync(tmpCachePath)) return tmpCachePath;
  return "";
}

async function fetchUrlToLocal(url, targetPath, fallbackPath = "", timeoutMs = 60_000) {
  const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs), redirect: "follow" });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} (${url})`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  const savedPath = writeWithFallback(targetPath, buf, fallbackPath);
  return { targetPath: savedPath, bytes: buf.length, url };
}

async function fetchToLocal(relative, targetPath, remoteBases, fallbackPath = "") {
  const rel = cleanRel(relative);
  const bases = Array.isArray(remoteBases) ? remoteBases : [remoteBases];
  const errors = [];
  for (const base of bases) {
    const url = `${base}${encodePath(rel)}`;
    try {
      return await fetchUrlToLocal(url, targetPath, fallbackPath, 30_000);
    } catch (err) {
      errors.push(err.message);
    }
  }
  throw new Error(`全部镜像下载失败：${errors.join("；")}`);
}

function findWork(works, key) {
  const wanted = String(key ?? "").trim().toLowerCase();
  const exact = works.find((work) => work.id.toLowerCase() === wanted
    || work.routeId === key
    || work.variants.some((item) => (item.routeIds || []).includes(key) || (item.id && item.id.toLowerCase() === wanted)));
  if (exact) return exact;
  const near = works.filter((work) => work.id.toLowerCase().includes(wanted)).slice(0, 5);
  throw new Error(`没有 id 为「${key}」的作品。${near.length ? `相近的有：${near.map((work) => work.id).join("、")}` : "用 index 查看全部 id"}`);
}

function highlight(work) {
  if (work.kind === "video") {
    return work.keywords || "";
  }
  return work.uniquePoint || orderedVariants(work).map((variant) => variant.uniquePoint).find(Boolean) || "";
}

function workSubtitleLine(work) {
  if (work.kind !== "miniature") {
    return [work.category, work.subtitle].filter(Boolean).join(" · ");
  }
  return work.subtitle || "";
}

function allPromptsText(work) {
  const seen = new Set();
  const parts = [];
  const add = (p) => {
    const s = String(p || "").trim();
    if (s && !seen.has(s)) {
      seen.add(s);
      parts.push(s);
    }
  };
  add(work.prompt);
  if (work.kind === "image") add(work.translation);
  for (const variant of work.variants) {
    add(variant.prompt);
  }
  return parts.join("\n\n");
}

function shortText(work) {
  const variantBits = work.variants.flatMap((v) => [v.label, v.edition, v.title, v.subtitle]);
  return [work.title, work.category, work.subtitle, highlight(work), ...variantBits].filter(Boolean).join("｜");
}

function variantTag(work, variant) {
  const tag = String(variant.label || variant.edition || "").trim();
  if (!tag || tag === work.title) return "";
  return tag;
}

function formatVariantModel(work, variant) {
  const model = text(variant.model);
  const tag = variantTag(work, variant);
  return tag ? `${model}（${tag}）` : model;
}

function parseFlags(args) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--all" || arg === "--fetch-thumbs") {
      flags[arg.slice(2)] = true;
    } else if (arg === "--out-dir" || arg === "--base" || arg === "--variant" || arg === "--kind") {
      if (!args[i + 1] || args[i + 1].startsWith("--")) throw new Error(`${arg} 缺少参数值`);
      flags[arg.slice(2)] = args[++i];
    } else if (arg.startsWith("--")) {
      throw new Error(`未知参数：${arg}`);
    } else {
      positional.push(arg);
    }
  }
  return { positional, flags };
}

function printIndex(works, flags) {
  const filtered = filterByKind(works, flags.kind);
  const variants = filtered.reduce((sum, work) => sum + work.variants.length, 0);
  if (!normalizeKindFilter(flags.kind)) {
    const minis = filtered.filter((w) => w.kind === "miniature");
    const vids = filtered.filter((w) => w.kind === "video");
    const images = filtered.filter((w) => w.kind === "image");
    const miniV = minis.reduce((s, w) => s + w.variants.length, 0);
    const vidV = vids.reduce((s, w) => s + w.variants.length, 0);
    console.log(
      `已实测 ${filtered.length} 件、${variants} 个版本（微缩 ${minis.length} 件/${miniV} 版，视频 ${vids.length} 件/${vidV} 版，图像 ${images.length} 件）。`
      + "每行：类型｜id｜标题｜分类/副标题｜看点"
    );
  } else {
    const label = kindLabel({ kind: normalizeKindFilter(flags.kind) });
    console.log(`已实测${label} ${filtered.length} 件、${variants} 个版本。每行：类型｜id｜标题｜分类/副标题｜看点`);
  }
  for (const work of filtered) {
    console.log(`${kindLabel(work)}｜${work.id}｜${work.title}｜${workSubtitleLine(work)}｜${highlight(work)}`);
  }
}

function printGrep(works, positional, flags) {
  const filtered = filterByKind(works, flags.kind);
  const escape = (word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const patterns = positional
    .map((word) => word.trim()).filter(Boolean)
    .map((word) => ({ word, pattern: new RegExp(escape(word), "gi") }));
  if (!patterns.length) throw new Error("grep 至少要给一个词");

  const hits = [];
  for (const work of filtered) {
    const prompt = allPromptsText(work);
    const short = shortText(work);
    const found = patterns.filter(({ pattern }) => short.search(pattern) >= 0 || prompt.search(pattern) >= 0);
    if (!found.length) continue;
    const inShort = found.some(({ pattern }) => short.search(pattern) >= 0);
    const count = found.reduce((sum, { pattern }) => sum + (prompt.match(pattern) || []).length, 0);
    let snippet = "";
    if (!inShort) {
      const first = found.map(({ pattern }) => prompt.search(pattern)).filter((index) => index >= 0).sort((a, b) => a - b)[0];
      if (first !== undefined) {
        snippet = `…${prompt.slice(Math.max(0, first - 24), first + 40).replace(/\s+/g, " ")}…`;
      }
    }
    hits.push({ work, inShort, count, snippet });
  }
  hits.sort((a, b) => Number(b.inShort) - Number(a.inShort) || b.count - a.count);

  const kindTag = normalizeKindFilter(flags.kind);
  const scopeLabel = kindTag ? `（仅${kindLabel({kind: kindTag})}）` : "";
  console.log(`「${patterns.map(({ word }) => word).join(" ")}」${scopeLabel}命中 ${hits.length} 件。每行：类型｜id｜标题｜分类/副标题｜提示词命中次数｜上下文`);
  const listed = flags.all ? hits : hits.slice(0, GREP_LIMIT);
  for (const { work, count, snippet } of listed) {
    console.log(`${kindLabel(work)}｜${work.id}｜${work.title}｜${workSubtitleLine(work)}｜提示词×${count}${snippet ? `｜${snippet}` : ""}`);
  }
  if (hits.length > listed.length) console.log(`还有 ${hits.length - listed.length} 件未列出，加 --all 查看。`);
}

async function printShow(works, keys, flags) {
  const remoteBases = getRemoteBases(flags.base);
  const localRepo = hasLocalRepo();
  const blocks = [];

  for (const key of keys) {
    const work = findWork(works, key);
    const isVideo = work.kind === "video";
    const point = highlight(work);
    const detail = isVideo
      ? (work.subtitle || point || "")
      : (point && point !== work.subtitle ? `${work.subtitle}。${point}` : work.subtitle);
    const rows = [];

    for (const variant of orderedVariants(work)) {
      const modelCell = formatVariantModel(work, variant);
      const rel = cleanRel(variantThumb(work, variant));
      let thumbTarget = existingLocalPath(rel) || extractBundledThumb(rel);
      if (!thumbTarget && flags["fetch-thumbs"] && rel) {
        const dest = path.join(CACHE_DIR, rel);
        const fallback = path.join(FALLBACK_CACHE_DIR, rel);
        try {
          const saved = await fetchToLocal(rel, dest, remoteBases, fallback);
          thumbTarget = saved.targetPath;
        } catch (err) {
          console.error(`警告：缩略图下载失败（${rel}）：${err.message}`);
        }
      }
      if (!thumbTarget && rel) {
        thumbTarget = `${remoteBases[0]}${encodePath(rel)}`;
      }
      const thumbCell = thumbTarget ? `![${text(variant.model)}](${thumbTarget})` : MISSING;
      rows.push(
        `| ${thumbCell} | ${modelCell} | ${text(variant.agent)} | ${formatDuration(variant)} | ${formatTokens(variant.tokens, variant.tokensNote)} |`
      );
    }

    const hash = work.kind === "miniature" ? `#${work.id}` : `#${work.kind}/${work.id}`;
    const catalogLink = localRepo
      ? `[目录页](${path.join(REPO_ROOT, "目录.html")}${hash})`
      : `[在线目录源码](${GITHUB_TREE_BASE}${encodePath(work.workDir || `${isVideo ? "videos" : "works"}/${work.id}`)})`;

    const typeBadge = work.category ? `${kindLabel(work)} · ${work.category}` : kindLabel(work);
    const comparison = work.archiveOnly ? "仅归档" : `[打开对照页](https://wisewong.com/projects/prompt-eval/${hash})`;
    const links = work.kind === "image"
      ? `${comparison} · ${imageSource(work)}\n\n原图仅标明 gpt-image，具体版本未披露。`
      : catalogLink;

    blocks.push([
      `### ${work.title}（${typeBadge}）`, "",
      detail, "",
      links, "",
      "| 缩略图 | 模型 | Agent | 耗时 | Token |",
      "| --- | --- | --- | --- | --- |",
      ...rows
    ].join("\n"));
  }
  console.log(blocks.join("\n\n"));
}

function makeFence(body) {
  const longestRun = Math.max(2, ...(body.match(/`+/g) || []).map((run) => run.length));
  return "`".repeat(longestRun + 1);
}

function formatPromptBlock(heading, promptText, source, sourceUrl) {
  const body = String(promptText || "");
  const fence = makeFence(body);
  return [
    heading, "",
    `来源：${source || MISSING}${sourceUrl ? `（${sourceUrl}）` : ""} · ${body.length} 字`, "",
    `${fence}text`, body, fence
  ].join("\n");
}

function pickVariants(work, variantQuery) {
  const all = orderedVariants(work);
  if (!variantQuery) return all;
  const q = String(variantQuery).trim();
  if (/^\d+$/.test(q)) {
    const idx = Number(q) - 1;
    if (idx < 0 || idx >= all.length) throw new Error(`版本序号超出范围（1..${all.length}）：${q}`);
    return [all[idx]];
  }
  const lower = q.toLowerCase();
  const matched = all.filter((v) =>
    text(v.model).toLowerCase().includes(lower)
    || text(v.agent).toLowerCase().includes(lower)
    || String(v.id || "").toLowerCase().includes(lower)
    || String(v.label || "").toLowerCase().includes(lower)
    || String(v.edition || "").toLowerCase().includes(lower)
  );
  if (!matched.length) {
    throw new Error(`未找到匹配「${q}」的版本；可选：${all.map((v, i) => `${i + 1}:${formatVariantModel(work, v)}`).join("、")}`);
  }
  return matched;
}

function printPrompt(works, key, flags) {
  const work = findWork(works, key);
  const topPrompt = String(work.prompt || "");
  const topSource = work.sourceLabel || work.source || MISSING;
  const topSourceUrl = work.sourceUrl || "";

  if (flags.variant) {
    const selected = pickVariants(work, flags.variant);
    const blocks = selected.map((v) => {
      const promptText = v.prompt || topPrompt;
      const source = v.source || topSource;
      const sourceUrl = v.sourceUrl || (v.source ? "" : topSourceUrl);
      return formatPromptBlock(`### ${work.title}（${formatVariantModel(work, v)}）的提示词`, promptText, source, sourceUrl);
    });
    console.log(blocks.join("\n\n"));
    return;
  }

  const all = orderedVariants(work);
  const hasDistinctVariantPrompt = all.some((v) => v.prompt && v.prompt !== topPrompt);
  if (!hasDistinctVariantPrompt) {
    console.log(formatPromptBlock(`### ${work.title} 的提示词`, topPrompt, topSource, topSourceUrl));
    return;
  }

  // 合并使用相同提示词的版本，避免重复刷屏
  const groups = [];
  for (const v of all) {
    const promptText = v.prompt || topPrompt;
    const source = v.source || topSource;
    const sourceUrl = v.sourceUrl || (v.source ? "" : topSourceUrl);
    const existing = groups.find((g) => g.promptText === promptText && g.source === source && g.sourceUrl === sourceUrl);
    if (existing) {
      existing.variants.push(v);
    } else {
      groups.push({ promptText, source, sourceUrl, variants: [v] });
    }
  }

  const blocks = groups.map((g, idx) => {
    const label = g.variants.map((v) => formatVariantModel(work, v)).join(" / ");
    return formatPromptBlock(`### ${work.title} · 提示词 ${idx + 1}（${label}）`, g.promptText, g.source, g.sourceUrl);
  });
  console.log(blocks.join("\n\n"));
}

async function exportAssetFile({ rel, url, outDir, targetName, remoteBases }) {
  const targetPath = path.join(outDir, targetName);
  if (existsSync(targetPath)) {
    throw new Error(`目标文件已存在，已停止写入以避免覆盖：${targetPath}`);
  }
  if (rel) {
    const localExisting = existingLocalPath(rel);
    if (localExisting) {
      mkdirSync(outDir, { recursive: true });
      writeFileSync(targetPath, readFileSync(localExisting));
      return targetPath;
    }
    const saved = await fetchToLocal(rel, targetPath, remoteBases);
    return saved.targetPath;
  }
  if (url) {
    const saved = await fetchUrlToLocal(url, targetPath);
    return saved.targetPath;
  }
  return "";
}

async function printVideoCode(work, variants, flags) {
  const remoteBases = getRemoteBases(flags.base);
  const outDir = flags["out-dir"] ? path.resolve(flags["out-dir"]) : "";

  console.log(`### ${work.title} 的成片与工程源码\n`);
  for (let i = 0; i < variants.length; i++) {
    const variant = variants[i];
    const title = `${formatVariantModel(work, variant)}（${text(variant.agent)}）`;
    const parts = [];

    // 1. 视频成片 (.mp4)
    const videoRel = cleanRel(resolveAsset(work, variant.src));
    if (videoRel) {
      const videoName = path.basename(videoRel);
      const localVideo = existingLocalPath(videoRel);
      const githubVideoUrl = `${GITHUB_BLOB_BASE}${encodePath(videoRel)}`;
      if (outDir) {
        const targetName = variants.length > 1 ? `${work.id}-${i + 1}-${videoName}` : `${work.id}-${videoName}`;
        const savedPath = await exportAssetFile({ rel: videoRel, outDir, targetName, remoteBases });
        parts.push(`成片：已导出到 [${targetName}](${savedPath})（仓库：[${videoName}](${githubVideoUrl})）`);
      } else if (localVideo) {
        parts.push(`成片：[${videoName}](${localVideo})`);
      } else {
        parts.push(`成片：[${videoName}](${githubVideoUrl})`);
      }
    } else {
      parts.push("成片：未记录");
    }

    // 2. 工程源码包 (projectZip)
    const zipRaw = String(variant.projectZip || "").trim();
    if (!zipRaw) {
      parts.push("工程包：未记录");
    } else if (isHttpUrl(zipRaw)) {
      const zipName = path.basename(new URL(zipRaw).pathname) || `${work.id}-project.zip`;
      if (outDir) {
        const targetName = variants.length > 1 ? `${work.id}-${i + 1}-${zipName}` : zipName;
        try {
          const savedPath = await exportAssetFile({ url: zipRaw, outDir, targetName, remoteBases });
          parts.push(`工程包：已下载到 [${targetName}](${savedPath})（Release：[${zipName}](${zipRaw})）`);
        } catch (err) {
          parts.push(`工程包：Release 下载链接 [${zipName}](${zipRaw})（本地下载失败：${err.message}）`);
        }
      } else {
        parts.push(`工程包：[${zipName}](${zipRaw})`);
      }
    } else {
      const zipRel = cleanRel(resolveAsset(work, zipRaw));
      const zipName = path.basename(zipRel);
      const localZip = existingLocalPath(zipRel);
      if (localZip) {
        if (outDir) {
          const targetName = variants.length > 1 ? `${work.id}-${i + 1}-${zipName}` : `${work.id}-${zipName}`;
          const savedPath = await exportAssetFile({ rel: zipRel, outDir, targetName, remoteBases });
          parts.push(`工程包：已导出到 [${targetName}](${savedPath})`);
        } else {
          parts.push(`工程包：[${zipName}](${localZip})`);
        }
      } else {
        parts.push(`工程包：未随公开仓库发布（仅本地仓库可用：\`${zipRel}\`）`);
      }
    }

    console.log(`- ${title}：${parts.join("；")}`);
  }
}

function imageSource(work) {
  const license = work.licenseUrl === work.sourceUrl ? work.license : `[${work.license}](${work.licenseUrl})`;
  return `[来源](${work.sourceUrl}) · ${license}`;
}

async function printCode(works, key, flags) {
  const work = findWork(works, key);
  const variants = pickVariants(work, flags.variant);

  if (work.kind === "image") {
    const rel = work.original;
    const out = flags["out-dir"] ? path.resolve(flags["out-dir"]) : "";
    const result = out
      ? await exportAssetFile({ rel, outDir: out, targetName: work.id + ".png", remoteBases: getRemoteBases(flags.base) })
      : existingLocalPath(rel) || GITHUB_BLOB_BASE + encodePath(rel);
    console.log(`[${work.title} · 复测原图](${result}) · ${imageSource(work)}`);
    return;
  }
  if (work.kind === "video") {
    await printVideoCode(work, variants, flags);
    return;
  }

  const remoteBases = getRemoteBases(flags.base);
  const outDir = flags["out-dir"] ? path.resolve(flags["out-dir"]) : "";

  console.log(`### ${work.title} 的代码\n`);
  for (let i = 0; i < variants.length; i++) {
    const variant = variants[i];
    const rel = cleanRel(resolveAsset(work, variant.href));
    if (!rel) {
      console.log(`- ${text(variant.model)}（${text(variant.agent)}）：未记录源码路径`);
      continue;
    }

    const baseName = path.basename(rel);
    const localExisting = existingLocalPath(rel);
    const githubUrl = `${GITHUB_BLOB_BASE}${encodePath(rel)}`;

    if (outDir) {
      const targetName = variants.length > 1
        ? `${work.id}-${i + 1}-${baseName}`
        : `${work.id}-${baseName}`;
      const savedPath = await exportAssetFile({ rel, outDir, targetName, remoteBases });
      console.log(`- ${text(variant.model)}（${text(variant.agent)}）：已导出到 [${targetName}](${savedPath})（仓库：[${baseName}](${githubUrl})）`);
      continue;
    }

    if (localExisting) {
      console.log(`- ${text(variant.model)}（${text(variant.agent)}）：[${baseName}](${localExisting})`);
      continue;
    }

    const cacheTarget = path.join(CACHE_DIR, rel);
    const fallbackTarget = path.join(FALLBACK_CACHE_DIR, rel);
    try {
      const saved = await fetchToLocal(rel, cacheTarget, remoteBases, fallbackTarget);
      console.log(`- ${text(variant.model)}（${text(variant.agent)}）：已下载到 [${baseName}](${saved.targetPath})（仓库：[${baseName}](${githubUrl})）`);
    } catch (err) {
      console.log(`- ${text(variant.model)}（${text(variant.agent)}）：在线源码 [${baseName}](${githubUrl})（本地下载失败：${err.message}）`);
    }
  }
}

const COMMANDS = {
  index: { usage: "index [--kind miniature|video|image]", run: (works, _pos, flags) => printIndex(works, flags) },
  grep: { usage: "grep <词> [<词> …] [--kind miniature|video|image] [--all]", run: (works, pos, flags) => printGrep(works, pos, flags) },
  show: { usage: "show <作品id> [<作品id> …] [--fetch-thumbs] [--base <URL>]", needsTarget: true, run: (works, pos, flags) => printShow(works, pos, flags) },
  prompt: { usage: "prompt <作品id> [--variant <序号或模型名或版本名>]", needsTarget: true, run: (works, pos, flags) => printPrompt(works, pos[0], flags) },
  code: { usage: "code <作品id> [--out-dir <目录>] [--variant <序号或模型名或版本名>] [--base <URL>]", needsTarget: true, run: (works, pos, flags) => printCode(works, pos[0], flags) }
};

async function main() {
  const [name, ...rest] = process.argv.slice(2);
  const command = COMMANDS[name];
  if (!command) {
    console.log(`用法：catalog.js ${Object.values(COMMANDS).map((item) => item.usage).join(" | ")}`);
    process.exit(name ? 1 : 0);
  }
  const { positional, flags } = parseFlags(rest);
  if (command.needsTarget && !positional.length) throw new Error(`${name} 至少要给一个作品 id`);
  await command.run(loadWorks(), positional, flags);
}

main().catch((error) => {
  console.error(`catalog.js：${error.message}`);
  process.exit(1);
});
