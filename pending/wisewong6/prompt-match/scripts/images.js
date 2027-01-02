// Keep the actual prompt and input provenance. The comparison is not a second run.
import { readFileSync } from "node:fs";
import vm from "node:vm";

function mapVariant(v) {
  return {
    id: v.id || "result",
    agent: v.agent,
    model: v.model,
    modelNote: v.modelNote || "工具未披露具体版本",
    ...(v.method ? { method: v.method } : {}),
    ...(v.inputNote ? { inputNote: v.inputNote } : {}),
    date: v.generatedAt.slice(0, 10),
    duration: (v.durationMs / 1000).toFixed(1) + " 秒",
    durationNote: "含等待",
    thumb: v.thumb,
    src: v.original
  };
}

export function loadImages(root) {
  const context = { window: {} };
  const file = `${root}/collection/images.js`;
  vm.runInNewContext(readFileSync(file, "utf8"), context);
  return context.window.CITY_COLLECTION_IMAGES.map((item) => {
    const rawVariants = Array.isArray(item.variants) && item.variants.length
      ? item.variants
      : [{
          id: "result",
          agent: item.agent,
          model: item.model,
          method: item.method,
          generatedAt: item.generatedAt,
          durationMs: item.durationMs,
          thumb: item.thumb,
          original: item.original
        }];
    return {
      ...item,
      kind: "image",
      workDir: `images/${item.id}`,
      subtitle: [`${item.width} × ${item.height}`, item.sourceLabel, item.license, item.inputNote].filter(Boolean).join(" · "),
      variants: rawVariants.map(mapVariant)
    };
  });
}
