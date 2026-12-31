// SPDX-License-Identifier: MIT
// Copyright (c) 2026 FeedLatch contributors
// Adapted for plain CSV strings in the n8n JavaScript task runner.
export const maxBytes = 1024 * 1024;
export const sides = ["expected", "counted"];
export const fields = ["sku", "location", "qty"];
export const buckets = ["short", "over", "uncounted", "unknown", "identifier", "duplicate", "invalid"];
function fold(value) {
  if (/^[\p{ASCII}]+$/u.test(value)) return value.toLowerCase();
  return Array.from(value, (c) => c === "ı" ? c : c === "ẞ" ? "ss" : c.toUpperCase().toLowerCase()).join("");
}
function visible(value, length) {
  return !!value && value.length <= length * 2 && value.trim() === value && !/[\p{Cf}\p{Cc}]/u.test(value) && Array.from(value).length <= length;
}
function delimiterFor(text) {
  let quoted = false;
  const separators = /* @__PURE__ */ new Set();
  for (const ch of text) {
    if (ch === '"') quoted = !quoted;
    else if (!quoted) {
      if (ch === "\n" || ch === "\r") break;
      if (ch === "	" || ch === "," || ch === ";" || ch === "|") separators.add(ch);
    }
  }
  if (quoted) throw new Error("Unclosed quote in the header row.");
  if (separators.size !== 1) throw new Error("Use one delimiter in the header and quote any separators inside column names.");
  return [...separators][0];
}
export function parse(text, row) {
  if (text.length > maxBytes || Buffer.byteLength(text, "utf8") > maxBytes) {
    throw new Error("Choose a file up to 1 MiB.");
  }
  text = text.replace(/^\uFEFF/, "");
  if (!text.trim()) throw new Error("This file is empty. Include a header row and data.");
  if (/(?![\r\n\t])[\p{Cc}\uFFFD\uD800-\uDFFF]/u.test(text)) {
    throw new Error("Invalid text or encoding. Export a UTF-8 CSV and try again.");
  }
  const delimiter = delimiterFor(text);
  let headers = [];
  let pos = 0, rows = 0;
  while (pos < text.length) {
    const cells = [];
    const record = headers.length ? rows + 2 : 1;
    while (true) {
      if (cells.length >= 256) throw new Error("Use up to 256 columns per file.");
      if (text[pos] === '"') {
        const start = ++pos;
        let escaped = false;
        while (true) {
          const quote = text.indexOf('"', pos);
          if (quote < 0) throw new Error("Unclosed quote in record " + record + ".");
          pos = quote + 1;
          if (text[pos] !== '"') break;
          escaped = true;
          pos++;
        }
        if (pos < text.length && ![delimiter, "\r", "\n"].includes(text[pos])) {
          throw new Error("Unexpected text after a quote in record " + record + ".");
        }
        const raw = text.slice(start, pos - 1);
        if (raw.length > 262144) throw new Error("Field too long in record " + record + ".");
        cells.push(escaped ? raw.replaceAll('""', '"') : raw);
      } else {
        const start = pos;
        while (pos < text.length && ![delimiter, "\n", "\r"].includes(text[pos])) {
          if (text[pos] === '"') throw new Error("Unexpected quote in record " + record + ".");
          pos++;
        }
        cells.push(text.slice(start, pos));
      }
      if (cells[cells.length - 1].length > 131072) throw new Error("Field too long in record " + record + ".");
      if (text[pos] !== delimiter) break;
      pos++;
    }
    if (!headers.length) {
      headers = cells;
      if (headers.length < 3) throw new Error("Include separate columns for SKU, location and quantity.");
      if (headers.some((h) => !visible(h, 128))) throw new Error("Use visible headers up to 128 characters with no surrounding spaces.");
      if (new Set(headers.map((h) => fold(h.normalize("NFKC")).trim())).size !== headers.length) {
        throw new Error("Duplicate column names. Give every column a distinct header.");
      }
    } else {
      if (cells.length !== headers.length) throw new Error("Record " + record + " has " + cells.length + " fields. Expected " + headers.length + ". Check blank rows and quoting.");
      if (++rows > 5e3) throw new Error("Use up to 5,000 data records per file.");
      row?.(cells, record);
    }
    if (text[pos] === "\r") pos++;
    if (text[pos] === "\n") pos++;
  }
  if (!rows) throw new Error("This file has headers only. Include at least one data record.");
  return { headers, rows };
}
function nameKey(header) {
  return header.normalize("NFKC").toLowerCase().replace(/[\s._()/\-]+/g, "");
}
const stockColumns = {
  expected: ["账面库存", "账面数量", "账面库存数量", "系统库存", "系统数量", "在库数量", "在手库存", "当前在手库存", "库存现有量", "现有库存", "结存数量", "帐面库存", "现货当前", "现有量当前", "在手库存当前", "当前现货",
    "expected", "expectedqty", "expectedquantity", "onhandcurrent", "currentonhand", "onhand", "qtyonhand", "quantityonhand", "onhandquantity"],
  counted: ["实盘数量", "实盘数", "实际数量", "实盘库存数量", "盘点数量", "盘点数", "实盘库存", "盘点库存", "实点数量", "实际盘点数量",
    "counted", "countedqty", "countedquantity", "physicalcount", "count", "qtycounted", "quantitycounted"],
};
// Proposed, sellable and committed quantities must never hide a count difference.
// Keep unknown, genuinely custom headings open for explicit manual mapping.
export function forbiddenQuantity(header, side) {
  const name = nameKey(header);
  return name.includes("available") || /^(incoming|committed|reserved|onhandnew|newonhand|allocated|salable|sellable)/.test(name) ||
    /可用|可售|预留|占用|锁定|在途|待入库|冻结|已分配|已承诺|传入库存|入库中|(?:现货|现有量|在手库存)新|新(?:现货|现有量|在手库存)/.test(name) ||
    (side === "expected" ? /实盘|盘点|实点/.test(name) || stockColumns.counted.includes(name)
      : /[账帐]面|系统库存|结存/.test(name) || stockColumns.expected.includes(name));
}
export function mappingError(mapping, headers, side) {
  if (fields.some((field) => !headers.includes(mapping[field]))) return "Choose the SKU, location and quantity columns.";
  if (new Set(fields.map((field) => mapping[field])).size !== 3) return "Choose three different columns.";
  if (forbiddenQuantity(mapping.qty, side)) return side === "expected" ? "Use current on-hand stock as the reference." : "Use a quantity from the physical count.";
  return "";
}
const action = "Correct the source and rerun both files.";
const pairKey = (sku, location) => JSON.stringify([sku, location]);
const alias = (id) => fold(id).replace(/[0-9]+/g, (digits) => digits.replace(/^0+/, "") || "0");
const byText = (a, b) => a < b ? -1 : a > b ? 1 : 0;
export function reconcile(expected, counted) {
  if (expected === counted || expected.name === counted.name && expected.text === counted.text && fields.every((field) => expected.mapping[field] === counted.mapping[field])) {
    throw new Error("Choose separate files for expected stock and the physical count.");
  }
  const entries = /* @__PURE__ */ new Map();
  const exceptions = [];
  const totals = { short: 0, over: 0, uncounted: 0, unknown: 0, identifier: 0, duplicate: 0, invalid: 0 };
  let zeros = 0, hints = 0, equal = 0;
  const sites = /* @__PURE__ */ new Map();
  function finish(compared) {
    for (const item of exceptions) totals[item.bucket]++;
    exceptions.sort((a, b) => buckets.indexOf(a.bucket) - buckets.indexOf(b.bucket) || byText(a.location, b.location) || byText(a.sku, b.sku));
    return { compared, exceptions, totals, zeros, hints, equal, locations: Array.from(sites.values()).sort((a, b) => byText(a.location, b.location)) };
  }
  for (const side of sides) {
    const { mapping, headers, text } = side === "expected" ? expected : counted;
    const label = side === "expected" ? "Expected file. " : "Counted file. ";
    const problem = mappingError(mapping, headers, side);
    if (problem) throw new Error(label + problem);
    const [skuIndex, locationIndex, qtyIndex] = fields.map((field) => headers.indexOf(mapping[field]));
    parse(text, (cells, record) => {
      const sku = cells[skuIndex], location = cells[locationIndex], qty = cells[qtyIndex];
      function reject(finding, message, hide = false) {
        exceptions.push({
          bucket: finding === "duplicate_pair" ? "duplicate" : "invalid",
          finding,
          next: action,
          hint: "",
          sku: hide ? "" : sku,
          location: hide ? "" : location,
          evidence: label + message,
          expected: "",
          counted: "",
          expectedRecord: side === "expected" ? record : null,
          countRecord: side === "counted" ? record : null
        });
      }
      if (!visible(sku, 256) || !visible(location, 256)) {
        return reject("identifier", "Blank, padded, oversized or hidden SKU or location.", true);
      }
      const key = pairKey(sku, location);
      const entry = entries.get(key) ?? { sku, location };
      if (entry[side]) return reject("duplicate_pair", "Same SKU and location first seen at record " + entry[side].record + ".");
      const valid = /^[0-9]{1,18}$/.test(qty);
      entry[side] = { record, qty: valid ? BigInt(qty) : null };
      entries.set(key, entry);
      if (!valid && !(side === "counted" && qty === "")) reject("quantity", "Expected a whole, non-negative quantity with no spaces.");
    });
  }
  if (exceptions.length) return finish(false);
  const seen = /* @__PURE__ */ new Map();
  const similar = /* @__PURE__ */ new Map();
  for (const entry of entries.values()) {
    const key = pairKey(alias(entry.sku), alias(entry.location));
    const first = seen.get(key);
    if (!first) seen.set(key, entry);
    else {
      similar.set(entry, first);
      if (!similar.has(first)) similar.set(first, entry);
    }
  }
  for (const entry of entries.values()) {
    let flag = function(bucket, finding, evidence, next) {
      exceptions.push({
        bucket,
        finding,
        sku,
        location,
        evidence,
        next,
        hint,
        expectedRecord: entry.expected?.record ?? null,
        countRecord: entry.counted?.record ?? null,
        expected: left?.toString() ?? "",
        counted: right?.toString() ?? ""
      });
    };
    const { sku, location } = entry;
    const left = entry.expected?.qty, right = entry.counted?.qty;
    const site = sites.get(location) ?? { location, short: BigInt(0), over: BigInt(0), uncounted: 0, unknown: 0, zeros: 0 };
    sites.set(location, site);
    if (right === BigInt(0)) {
      zeros++;
      site.zeros++;
    }
    const other = similar.get(entry);
    const hint = other ? "Check case or zero padding against " + other.sku + " at " + other.location + ". Keys kept separate." : "";
    if (hint) hints++;
    if (left == null) {
      site.unknown++;
      flag("unknown", "no_expected_row", (right == null ? "Blank count" : "Counted " + right) + ". No reference row.", "Verify the location and item master.");
    } else if (right === void 0) {
      site.uncounted++;
      flag("uncounted", "missing_count_row", "Expected " + left + ". Count row absent.", "Confirm the count covered this location and SKU.");
    } else if (right === null) {
      site.uncounted++;
      flag("uncounted", "blank_count", "Expected " + left + ". Quantity left blank.", "Ask the counter to enter an explicit count.");
    } else if (left !== right) {
      const bucket = left > right ? "short" : "over";
      const difference = left > right ? left - right : right - left;
      site[bucket] += difference;
      flag(
        bucket,
        right === BigInt(0) ? "explicit_zero" : "quantity_difference",
        "Expected " + left + ". Counted " + right + ". " + difference + " " + bucket + ".",
        "Recount this pair and check movement cutoffs."
      );
    } else {
      equal++;
      if (hint) flag("identifier", "possible_collision", "Exact count agrees. A similar key also exists.", "Confirm the identifiers represent separate stock.");
    }
  }
  return finish(true);
}
function cell(value, identifier = false) {
  const raw = String(value ?? "");
  const prefix = raw && (identifier || /^[\s\p{Cf}]*[=+@\-＝＋＠－]/u.test(raw)) ? "'" : "";
  return '"' + prefix + raw.replaceAll('"', '""') + '"';
}
const columns = ["review_bucket", "finding", "warehouse_label", "item_reference", "expected_record", "count_record", "evidence", "follow_up", "identifier_hint"];
export function reviewCSV(report) {
  const lines = [columns.map((v) => cell(v)).join(",")];
  for (const row of report.exceptions) {
    lines.push([
      cell(row.bucket),
      cell(row.finding),
      cell(row.location, true),
      cell(row.sku, true),
      cell(row.expectedRecord),
      cell(row.countRecord),
      cell(row.evidence),
      cell(row.next),
      cell(row.hint)
    ].join(","));
  }
  return "\uFEFF" + lines.join("\r\n") + "\r\n";
}
