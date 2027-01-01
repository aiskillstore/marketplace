#!/usr/bin/env node
import { constants, realpathSync } from 'node:fs';
import { lstat, open } from 'node:fs/promises';
import { isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';

const MAX_FILE_BYTES = 16 * 1024 * 1024;
const MAX_RECORDS = 100_000;
const USAGE = 'Usage: node scripts/compare.mjs BEFORE.json AFTER.json [--watch WATCH.json]';

// Early Node 22 resolves symlinks for import.meta.url but keeps the caller's
// spelling in argv. Resolve only the entry script, never the catalog files.
function isEntryScript(path) {
  if (import.meta.main !== undefined) return import.meta.main;
  if (import.meta.url === pathToFileURL(path).href) return true;
  try {
    return import.meta.url === pathToFileURL(realpathSync(path)).href;
  } catch {
    return false; // An importer may have a non-file argument in argv[1].
  }
}

const HANDLE = /^[a-z0-9][a-z0-9-]{0,254}$/;
const DOMAIN_LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

function object(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function domain(value) {
  if (typeof value !== 'string') return null;
  const host = value.trim().toLowerCase().replace(/\.+$/, '');
  const labels = host.split('.');
  if (host.length > 253 || labels.length < 2 || !/^[a-z]/.test(labels.at(-1)) ||
      !labels.every((label) => DOMAIN_LABEL.test(label))) return null;
  const storeDomain = host.replace(/^www\./, '');
  return storeDomain.includes('.') ? { host, storeDomain } : null;
}

function variantId(value) {
  if (typeof value === 'string' && /^\d+$/.test(value) && value.length <= 16) value = Number(value);
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}

function date(value) {
  if (typeof value !== 'string' || value.length > 29) return null;
  const match = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.exec(value);
  if (!match) return null;
  const local = new Date(`${match[1]}Z`);
  const time = new Date(value);
  if (!Number.isFinite(+time) || !Number.isFinite(+local) || local.toISOString().slice(0, 19) !== match[1]) return null;
  return time.toISOString();
}

function clockOrder(before, after) {
  // Parse again because an offset at the ISO year boundary can expand the year.
  return Date.parse(after) - Date.parse(before);
}

function price(value) {
  if (typeof value === 'string' && /^\d+(?:\.\d+)?$/.test(value.trim())) value = Number(value.trim());
  return Number.isFinite(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER ? value : null;
}

function currency(value) {
  return typeof value === 'string' && /^[A-Za-z]{3}$/.test(value.trim()) ? value.trim().toUpperCase() : null;
}

function label(value, limit) {
  return typeof value === 'string'
    ? value.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, ' ').trim().slice(0, limit) || null
    : null;
}

function isLocalPath(value) {
  return typeof value === 'string' && value.trim() !== '' && !value.startsWith('-') &&
    !/^(?:\/\/|\\\\)/.test(value) &&
    (!/^[a-z][a-z0-9+.-]*:/i.test(value) || (process.platform === 'win32' && isAbsolute(value)));
}

function parseArgs(argv) {
  if ((argv.length !== 2 && argv.length !== 4) ||
      (argv.length === 4 && (argv[2] !== '--watch' || !isLocalPath(argv[3]))) ||
      !isLocalPath(argv[0]) || !isLocalPath(argv[1])) throw new Error(USAGE);
  return [argv[0], argv[1], argv[3]];
}

async function readJson(filePath, name) {
  let file;
  let buffer;
  try {
    if (!(await lstat(filePath)).isFile()) throw new Error(`${name} must be a local regular file.`);
    file = await open(filePath, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
    const stat = await file.stat();
    if (!stat.isFile()) throw new Error(`${name} must be a local regular file.`);
    if (stat.size > MAX_FILE_BYTES) throw new Error(`${name} exceeds the 16 MiB file limit.`);
    buffer = Buffer.allocUnsafe(stat.size + 1);
    let offset = 0;
    while (offset < buffer.length) {
      const { bytesRead } = await file.read(buffer, offset, buffer.length - offset, offset);
      if (bytesRead === 0) break;
      offset += bytesRead;
    }
    if (offset !== stat.size || (await file.stat()).mtimeMs !== stat.mtimeMs) {
      throw new Error(`${name} changed while it was being read.`);
    }
    buffer = buffer.subarray(0, offset);
  } catch (error) {
    if (error.code) throw new Error(`${name} must be a readable local regular file.`);
    throw error;
  } finally {
    await file?.close();
  }

  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(buffer), (key, value, context) => {
      // Check the literal for numeric IDs so JSON rounding cannot turn a fractional ID into an integer.
      if ((key === 'id' || key === 'variantId') && typeof value === 'number') {
        return /^\d+$/.test(context.source) ? context.source : null;
      }
      return value;
    });
  } catch {
    throw new Error(`${name} must contain valid UTF-8 JSON.`);
  }
}

function pairKey(storeDomain, id) {
  return `${storeDomain}:${id}`;
}

function addHost(hostsByStore, { host, storeDomain }) {
  if (!hostsByStore.has(storeDomain)) hostsByStore.set(storeDomain, new Set());
  hostsByStore.get(storeDomain).add(host);
}

// The catalog exporter can omit "www." from storeDomain while preserving
// the exact hostname in url. Read only that authority, never the supplied
// path, query, credentials or port. An explicit www field cannot lose it.
function productStore(store, url) {
  if (!store || url == null) return store;
  const hostname = typeof url === 'string' && /^https?:\/\/([a-z0-9.-]{1,254})(?:[/?#]|$)/i.exec(url)?.[1];
  const source = domain(hostname);
  if (!source || source.storeDomain !== store.storeDomain) return null;
  if (store.host !== store.storeDomain && source.host !== store.host) return null;
  return source;
}

function singleHost(hosts) {
  return hosts?.size === 1 ? hosts.values().next().value : null;
}

function snapshot(input, name, countRecords) {
  const monitor = object(input) && input.schemaVersion === 2 && Array.isArray(input.products);
  if (!monitor && !Array.isArray(input)) throw new Error(`${name} must be an Actor JSON array or a version 2 monitor snapshot.`);
  const products = monitor ? input.products : input;
  const declared = monitor ? domain(input.storeDomain) : null;
  const declaredStore = declared?.storeDomain ?? null;
  const capturedAt = monitor ? date(input.capturedAt) : null;
  const maxProductsPerStore = monitor && Number.isSafeInteger(input.maxProductsPerStore) &&
    input.maxProductsPerStore > 0 ? input.maxProductsPerStore : null;
  const mode = monitor && ['catalog_only', 'profile_and_catalog', 'profile_only'].includes(input.mode) ? input.mode : null;
  const collectionHandle = monitor && typeof input.collectionHandle === 'string'
    ? input.collectionHandle.replace(/^\/+|\/+$/g, '') : null;
  const scope = {
    storeDomain: declaredStore,
    mode,
    collectionHandle: HANDLE.test(collectionHandle ?? '') ? collectionHandle : null,
    maxProductsPerStore,
  };
  const coverage = {
    format: monitor ? 'monitor_v2' : 'actor_export',
    capturedAt,
    scope,
    completeness: 'unknown',
    productCount: 0,
    variantCount: 0,
    identifiedPairs: 0,
    storeDomains: [],
    reviewReasons: {},
  };
  function review(reason) {
    coverage.reviewReasons[reason] = (coverage.reviewReasons[reason] ?? 0) + 1;
  }

  if (monitor) {
    if (!declaredStore) review('invalid_snapshot_store');
    if (!capturedAt) review('invalid_capture_time');
    if (input.collectionHandle != null && !scope.collectionHandle) review('invalid_collection_scope');
    if (input.mode != null && !mode) review('invalid_snapshot_mode');
    if (input.productCount != null && input.productCount !== products.length) review('product_count_mismatch');
    const capped = maxProductsPerStore !== null && products.length >= maxProductsPerStore;
    if (capped) coverage.completeness = 'sampled';
    else if (input.incomplete === true) coverage.completeness = 'incomplete';
    else if (input.incomplete === false) coverage.completeness = 'monitor_complete';
    if (input.runStatus != null && input.runStatus !== 'SUCCEEDED') {
      coverage.completeness = 'incomplete';
      review('run_not_succeeded');
    }
  }

  const entries = new Map();
  const hostsByStore = new Map();
  countRecords(products.length);
  for (const product of products) {
    if (product?.recordType === 'store_profile') continue;
    if (!object(product) || (product.recordType != null && product.recordType !== 'product')) {
      review('invalid_product_record');
      continue;
    }
    coverage.productCount += 1;
    const store = domain(product.storeDomain);
    if (!store) review('invalid_product_store');
    const inScope = !monitor || (declared !== null && store?.host === declared.host);
    const source = productStore(store, product.url);
    if (store) {
      if (!source) review('invalid_product_host');
      addHost(hostsByStore, source ?? store);
      if (!inScope) review('product_outside_snapshot_store');
    }
    if (!Array.isArray(product.variants) || product.variants.length === 0) {
      review('missing_variants');
      continue;
    }
    countRecords(product.variants.length);
    coverage.variantCount += product.variants.length;

    const observedAt = product.scrapedAt == null ? capturedAt : date(product.scrapedAt);
    const productTitle = label(product.productTitle, 160) ?? label(product.title, 160);
    const handle = typeof product.handle === 'string' && HANDLE.test(product.handle) ? product.handle : null;
    const code = currency(product.currency);
    for (const variant of product.variants) {
      const id = variantId(variant?.id);
      if (id === null) review('invalid_variant_id');
      if (id === null || !store) continue;
      const { storeDomain } = store;
      const key = pairKey(storeDomain, id);
      const previous = entries.get(key);
      if (previous) {
        if (previous.observation) review('duplicate_variant');
        previous.observation = null;
        continue;
      }
      entries.set(key, {
        storeDomain,
        variantId: id,
        inScope,
        validHost: source !== null,
        observation: {
          observedAt,
          sku: label(variant.sku, 96),
          variantTitle: label(variant.title, 160),
          productTitle,
          sourceUrl: handle === null || !source ? null : `https://${source.host}/products/${handle}?variant=${id}`,
          price: price(variant.price),
          currency: code,
          available: typeof variant.available === 'boolean' ? variant.available : null,
        },
      });
    }
  }

  coverage.identifiedPairs = entries.size;
  coverage.storeDomains = [...hostsByStore.keys()].sort();
  coverage.reviewReasons = Object.fromEntries(Object.entries(coverage.reviewReasons).sort());
  return { coverage, entries, hostsByStore };
}

function watchlist(input, countRecords) {
  if (!Array.isArray(input)) throw new Error('WATCH must be a JSON array of storeDomain and variantId pairs.');
  countRecords(input.length);
  const entries = new Map();
  const hostsByStore = new Map();
  const issues = [];
  input.forEach((item, index) => {
    const store = domain(item?.storeDomain);
    const id = variantId(item?.variantId);
    const reviewReasons = [];
    if (!object(item) || Object.keys(item).some((key) => key !== 'storeDomain' && key !== 'variantId')) {
      reviewReasons.push('invalid_watch_entry');
    }
    if (!store) reviewReasons.push('invalid_store_domain');
    if (id === null) reviewReasons.push('invalid_variant_id');
    if (reviewReasons.length > 0) {
      issues.push({ index, storeDomain: store?.storeDomain ?? null, variantId: id, reviewReasons });
      return;
    }

    addHost(hostsByStore, store);
    const { storeDomain } = store;
    const key = pairKey(storeDomain, id);
    const previous = entries.get(key);
    if (previous) previous.duplicate = true;
    else entries.set(key, { storeDomain, variantId: id, duplicate: false });
  });
  return { entries, hostsByStore, issues };
}

function compareScope(before, after) {
  const reasons = [];
  const oldScope = before.scope;
  const newScope = after.scope;
  const oldStores = oldScope.storeDomain ? [oldScope.storeDomain] : before.storeDomains;
  const newStores = newScope.storeDomain ? [newScope.storeDomain] : after.storeDomains;
  const newStoreSet = new Set(newStores);
  if (oldStores.length > 0 && newStores.length > 0 && !oldStores.some((store) => newStoreSet.has(store))) {
    reasons.push('store_scope_mismatch');
  }
  if (oldScope.mode && newScope.mode && oldScope.mode !== newScope.mode) reasons.push('mode_scope_mismatch');
  if (oldScope.collectionHandle && newScope.collectionHandle && oldScope.collectionHandle !== newScope.collectionHandle) {
    reasons.push('collection_scope_mismatch');
  }
  return reasons;
}

function comparePair(identity, previous, current, watch, comparisonIssues) {
  const { storeDomain, variantId } = identity;
  const key = pairKey(storeDomain, variantId);
  const oldEntry = previous.entries.get(key);
  const newEntry = current.entries.get(key);
  const beforeObservation = oldEntry?.observation ?? null;
  const afterObservation = newEntry?.observation ?? null;
  const reasons = [...comparisonIssues];
  const beforeHosts = previous.hostsByStore.get(storeDomain);
  const afterHosts = current.hostsByStore.get(storeDomain);
  const beforeHost = singleHost(beforeHosts);
  const afterHost = singleHost(afterHosts);
  if (beforeHosts?.size > 1) reasons.push('before_store_alias_conflict');
  if (afterHosts?.size > 1) reasons.push('after_store_alias_conflict');
  if (beforeHost && afterHost && beforeHost !== afterHost) reasons.push('store_alias_conflict');
  if (oldEntry?.validHost === false) reasons.push('before_invalid_product_host');
  if (newEntry?.validHost === false) reasons.push('after_invalid_product_host');
  if (!oldEntry) reasons.push('absent_before');
  else if (!beforeObservation) reasons.push('duplicate_before');
  if (!newEntry) reasons.push('absent_after');
  else if (!afterObservation) reasons.push('duplicate_after');
  if (oldEntry?.inScope === false || newEntry?.inScope === false) reasons.push('variant_outside_snapshot_store');

  const watched = watch.entries.get(key);
  if (watched) {
    const watchHost = singleHost(watch.hostsByStore.get(storeDomain));
    if (!watchHost || (beforeHost && watchHost !== beforeHost) || (afterHost && watchHost !== afterHost)) {
      reasons.push('watch_store_alias_conflict');
    }
  }
  const canCompare = reasons.length === 0;
  if (watched?.duplicate) reasons.push('duplicate_watch_pair');
  for (const [side, entry] of [['before', oldEntry], ['after', newEntry]]) {
    const observation = entry?.observation;
    if (!observation) continue;
    if (observation.observedAt === null) reasons.push(`${side}_unknown_observation_time`);
    if (entry.validHost && observation.sourceUrl === null) reasons.push(`${side}_invalid_handle`);
    if (observation.price === null) reasons.push(`${side}_unknown_price`);
    if (observation.currency === null) reasons.push(`${side}_unknown_currency`);
    if (observation.available === null) reasons.push(`${side}_unknown_availability`);
  }

  const changes = [];
  if (beforeObservation && afterObservation) {
    const { observedAt: oldTime, price: oldPrice, currency: oldCode, available: oldStock } = beforeObservation;
    const { observedAt: newTime, price: newPrice, currency: newCode, available: newStock } = afterObservation;
    const order = oldTime && newTime ? clockOrder(oldTime, newTime) : null;
    if (order < 0) reasons.push('observation_time_reversed');
    if (order === 0) reasons.push('same_observation_time');
    if (oldCode && newCode && oldCode !== newCode) reasons.push('currency_changed');
    if (canCompare && order > 0) {
      if (oldCode && oldCode === newCode && oldPrice !== null && newPrice !== null && oldPrice !== newPrice) {
        changes.push(newPrice < oldPrice ? 'price_drop' : 'price_increase');
      }
      if (oldStock !== null && newStock !== null && oldStock !== newStock) {
        changes.push(newStock ? 'restock' : 'out_of_stock');
      }
    }
  }

  let status = 'unchanged';
  if (changes.length > 0) status = 'changed';
  else if (!oldEntry || !newEntry) status = 'not_observed';
  else if (reasons.length > 0) status = 'review';
  return {
    storeDomain,
    variantId,
    watched: Boolean(watched),
    status,
    before: beforeObservation,
    after: afterObservation,
    changes,
    reviewReasons: reasons,
  };
}

export async function compareFiles(argv) {
  const [beforePath, afterPath, watchPath] = parseArgs(argv);
  let records = 0;
  function countRecords(count) {
    records += count;
    if (records > MAX_RECORDS) throw new Error('Input exceeds the 100,000 record limit.');
  }

  const previous = snapshot(await readJson(beforePath, 'BEFORE'), 'BEFORE', countRecords);
  const current = snapshot(await readJson(afterPath, 'AFTER'), 'AFTER', countRecords);
  const watch = watchlist(watchPath === undefined ? [] : await readJson(watchPath, 'WATCH'), countRecords);
  const before = previous.coverage;
  const after = current.coverage;
  const scopeIssues = compareScope(before, after);
  const scope = scopeIssues.length > 0 ? 'mismatch'
    : before.scope.collectionHandle && after.scope.collectionHandle ? 'same_collection'
    : 'unrecorded_collection';
  const comparisonIssues = [...scopeIssues];
  if (before.capturedAt && after.capturedAt && clockOrder(before.capturedAt, after.capturedAt) < 0) {
    comparisonIssues.push('capture_time_reversed');
  }
  // An explicit list is a filter. An empty or malformed list must never
  // silently expand to every other product in the catalogs.
  const identities = watchPath === undefined ? new Map([...previous.entries, ...current.entries]) : watch.entries;
  const ordered = [...identities.values()].sort((a, b) =>
    (a.storeDomain < b.storeDomain ? -1 : a.storeDomain > b.storeDomain ? 1 : 0) || a.variantId - b.variantId);
  const summary = {
    observedPairs: 0,
    watchedPairs: watch.entries.size,
    invalidWatchEntries: watch.issues.length,
    watchedMissingBefore: 0,
    watchedMissingAfter: 0,
    watchedMissingBoth: 0,
    changedPairs: 0,
    unchangedPairs: 0,
    reviewPairs: 0,
    notObservedPairs: 0,
    changes: { price_drop: 0, price_increase: 0, restock: 0, out_of_stock: 0 },
  };
  const variants = [];
  for (const identity of ordered) {
    const row = comparePair(identity, previous, current, watch, comparisonIssues);
    const missingBefore = row.reviewReasons.includes('absent_before');
    const missingAfter = row.reviewReasons.includes('absent_after');
    if (!missingBefore || !missingAfter) summary.observedPairs += 1;
    if (row.watched) {
      if (missingBefore) summary.watchedMissingBefore += 1;
      if (missingAfter) summary.watchedMissingAfter += 1;
      if (missingBefore && missingAfter) summary.watchedMissingBoth += 1;
    }
    if (row.status === 'changed') summary.changedPairs += 1;
    if (row.status === 'unchanged') summary.unchangedPairs += 1;
    if (row.status === 'not_observed') summary.notObservedPairs += 1;
    if (row.reviewReasons.length > 0) summary.reviewPairs += 1;
    for (const change of row.changes) summary.changes[change] += 1;
    if (row.watched || row.status !== 'unchanged') variants.push(row);
  }
  return {
    schemaVersion: 1,
    coverage: { before, after, scope, reviewReasons: comparisonIssues },
    summary,
    watchIssues: watch.issues,
    variants,
  };
}

if (process.argv[1] && isEntryScript(process.argv[1])) {
  try {
    const report = await compareFiles(process.argv.slice(2));
    process.stdout.write(`${JSON.stringify(report)}\n`);
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}
