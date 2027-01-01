#!/usr/bin/env node
/**
 * Counts what is in a Lemon Squeezy store before a move. Read-only.
 *
 *   node inventory.mjs --demo          made-up data, no key, no network
 *   node inventory.mjs [--store ID]    needs LEMON_SQUEEZY_API_KEY (live mode)
 *
 * - Sends GET requests to https://api.lemonsqueezy.com/v1 and to nowhere else.
 * - Prints counts, product names and the store's own public links.
 *   Never customer names, emails, license keys or the API key.
 * - Writes no files. Has no dependencies. Needs Node.js 18 or newer.
 *
 * MIT licence. https://migratepack.com
 */
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

const API = "https://api.lemonsqueezy.com/v1/";
const LAST_DAY = "2027-03-31";
const PAUSE_MS = 250; // the API allows 300 requests a minute

/** resource -> may the report go on without it? */
const RESOURCES = {
  stores: false,
  products: false,
  variants: false,
  prices: false,
  subscriptions: false,
  "subscription-items": false,
  "license-keys": false,
  "license-key-instances": false,
  files: true,
  discounts: true,
  webhooks: true,
  affiliates: true,
};

const STILL_BILLING = ["on_trial", "active", "paused", "past_due", "unpaid"];
const KEY_STATUS = ["active", "inactive", "expired", "disabled"];

/** An error whose text is safe to show: it holds no key, no URL and no answer from the API. */
export class SafeError extends Error {}

const sleepFor = (ms) => new Promise((done) => setTimeout(done, ms));

async function getPage(resource, page, { key, fetchImpl, sleep }) {
  const url = `${API}${resource}?page[size]=100&page[number]=${page}`;
  for (let attempt = 1; ; attempt++) {
    let res;
    try {
      res = await fetchImpl(url, {
        method: "GET",
        redirect: "error", // the key never follows a redirect to another address
        headers: { Accept: "application/vnd.api+json", Authorization: `Bearer ${key}` },
        signal: AbortSignal.timeout(30_000),
      });
      if (res.ok) return await res.json();
    } catch {
      res = null; // the original error is dropped on purpose: it can quote request headers
    }
    const status = res ? res.status : 0;
    if (status === 401 || status === 403) {
      throw new SafeError(`Lemon Squeezy refused the API key (HTTP ${status}).`);
    }
    const worthRetrying = status === 0 || status === 429 || status >= 500 || res?.ok;
    if (!worthRetrying || attempt === 4) {
      const error = new SafeError(
        `Could not read "${resource}" (${status && !res.ok ? `HTTP ${status}` : "no usable answer"}).`,
      );
      error.status = status;
      throw error;
    }
    await sleep(status === 429 ? 60_000 : 2_000 * attempt);
  }
}

/** Reads every page of every resource. Returns { data, problems }. */
export async function readStore({ key, fetchImpl = fetch, sleep = sleepFor, log = () => {} }) {
  const data = {};
  const problems = [];
  for (const [resource, optional] of Object.entries(RESOURCES)) {
    const rows = new Map();
    let total = 0;
    try {
      for (let page = 1, last = 1; page <= last; page++) {
        const body = await getPage(resource, page, { key, fetchImpl, sleep });
        const info = body?.meta?.page;
        if (!Array.isArray(body?.data) || !Number.isInteger(info?.lastPage) || !Number.isInteger(info?.total)) {
          throw new SafeError(`"${resource}" came back in a form this script does not know.`);
        }
        for (const { id, attributes } of body.data) rows.set(String(id), { id: String(id), ...attributes });
        last = info.lastPage;
        total = info.total;
        await sleep(PAUSE_MS);
      }
    } catch (error) {
      if (!optional || error.status === 0 || !(error instanceof SafeError)) throw error;
      problems.push(`"${resource}" could not be read, so it is missing from this report.`);
      data[resource] = null;
      continue;
    }
    if (rows.size !== total) {
      problems.push(`"${resource}": read ${rows.size} of ${total}. Run the script again.`);
    }
    data[resource] = [...rows.values()];
    log(`${resource}: ${rows.size}`);
  }
  return { data, problems };
}

const count = (rows, test) => rows.reduce((n, row) => n + (test(row) ? 1 : 0), 0);
const group = (rows, name) => {
  const out = new Map();
  for (const row of rows) out.set(name(row), (out.get(name(row)) ?? 0) + 1);
  return out;
};

/** How a subscription is paid, as far as the API says. */
export function paidBy(sub) {
  if (sub.payment_processor === "paypal") return "paypal";
  if (sub.payment_processor !== "stripe") return "unrecognized";
  return sub.card_brand ? "card" : "no_card_shown";
}

/** Turns the raw rows into counts. Nothing about a single customer leaves this function. */
export function summarize(data, onlyStore = null) {
  const stores = data.stores.filter((s) => !onlyStore || s.id === String(onlyStore));
  if (!stores.length) throw new SafeError("This API key has no store with that ID.");

  return stores.map((store) => {
    const mine = (rows) => rows && rows.filter((r) => String(r.store_id) === store.id);
    const products = mine(data.products);
    const productIds = new Set(products.map((p) => p.id));
    const variants = data.variants.filter((v) => productIds.has(String(v.product_id)));
    const variantIds = new Set(variants.map((v) => v.id));
    const prices = data.prices.filter((p) => variantIds.has(String(p.variant_id)));
    const variantsWith = (test) => new Set(prices.filter(test).map((p) => String(p.variant_id))).size;

    const subs = mine(data.subscriptions);
    const billing = subs.filter((s) => STILL_BILLING.includes(s.status));
    // A subscription in its trial may have no item yet. Then its variant's prices decide.
    const items = new Map(data["subscription-items"].map((i) => [String(i.subscription_id), i]));
    const usageVariants = new Set(prices.filter((p) => p.usage_aggregation).map((p) => String(p.variant_id)));
    const isUsage = (s) => (items.has(s.id) ? Boolean(items.get(s.id).is_usage_based) : usageVariants.has(String(s.variant_id)));
    const paypal = billing.filter((s) => paidBy(s) === "paypal");

    const keys = mine(data["license-keys"]);
    const keyIds = new Set(keys.map((k) => k.id));
    const usable = keys.filter((k) => !k.disabled && ["active", "inactive"].includes(k.status));
    const subscriptionOrders = new Set(subs.map((s) => String(s.order_item_id)));
    const perBuyer = group(usable, (k) => `${k.customer_id}/${k.product_id}`);
    const devices = data["license-key-instances"].filter((i) => keyIds.has(String(i.license_key_id)));

    return {
      store,
      testMode: [...products, ...subs].some((r) => r.test_mode === true),
      products: products.map((p) => {
        const own = variants.filter((v) => String(v.product_id) === p.id);
        return {
          id: p.id,
          name: p.name,
          status: p.status,
          buyLink: p.buy_now_url,
          variants: own.length,
          withKeys: count(own, (v) => v.has_license_keys),
          billing: count(billing, (s) => String(s.product_id) === p.id),
        };
      }),
      variants: {
        all: variants.length,
        withKeys: count(variants, (v) => v.has_license_keys),
        withFiles: data.files && new Set(
          data.files.map((f) => String(f.variant_id)).filter((id) => variantIds.has(id)),
        ).size,
        usage: variantsWith((p) => p.usage_aggregation),
        tiered: variantsWith((p) => ["graduated", "volume", "package"].includes(p.scheme)),
        setupFee: variantsWith((p) => p.setup_fee_enabled),
        trial: variantsWith((p) => p.trial_interval_quantity),
        payWhatYouWant: variantsWith((p) => p.category === "pwyw"),
      },
      subscriptions: {
        all: subs.length,
        billing: billing.length,
        ending: count(subs, (s) => s.status === "cancelled"),
        ended: count(subs, (s) => s.status === "expired"),
        unrecognized: count(subs, (s) => ![...STILL_BILLING, "cancelled", "expired"].includes(s.status)),
        byStatus: Object.fromEntries(STILL_BILLING.map((st) => [st, count(billing, (s) => s.status === st)])),
        byPayment: Object.fromEntries(
          ["card", "paypal", "no_card_shown", "unrecognized"].map((m) => [m, count(billing, (s) => paidBy(s) === m)]),
        ),
        cardReady: count(billing, (s) => paidBy(s) === "card" && ["active", "on_trial"].includes(s.status) && !isUsage(s)),
        usage: count(billing, isUsage),
        paypalRenewals: [...group(paypal, (s) => {
          const day = String(s.renews_at ?? "").slice(0, 10);
          if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return "no date";
          return day >= LAST_DAY ? `on or after ${LAST_DAY}` : day.slice(0, 7);
        })].sort(([a], [b]) => a.localeCompare(b)),
      },
      keys: {
        all: keys.length,
        usable: usable.length,
        disabled: count(keys, (k) => k.disabled || k.status === "disabled"),
        expired: count(keys, (k) => !k.disabled && k.status === "expired"),
        unrecognized: count(keys, (k) => !k.disabled && !KEY_STATUS.includes(k.status)),
        fromSubscriptions: count(usable, (k) => subscriptionOrders.has(String(k.order_item_id))),
        unlimited: count(usable, (k) => !k.activation_limit),
        buyersWithSeveral: count([...perBuyer.values()], (n) => n > 1),
        devices: devices.length,
        keysInUse: new Set(devices.map((d) => String(d.license_key_id))).size,
      },
      discounts: mine(data.discounts)?.length ?? null,
      webhooks: mine(data.webhooks)?.length ?? null,
      affiliates: mine(data.affiliates)?.length ?? null,
    };
  });
}

/** Names come from the store. Keep each one on its line and in its table cell. */
const plain = (text) =>
  String(text ?? "").replace(/[|`<>[\]]/g, "").replace(/[\p{C}\p{Z}]+/gu, " ").trim().slice(0, 80) || "(none)";

/** The public buy link without anything that was added behind the path. */
const link = (value) => {
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? plain(url.origin + url.pathname).slice(0, 200) : "(none)";
  } catch {
    return "(none)";
  }
};

export function report(summaries, problems = [], { demo = false } = {}) {
  const out = ["# Lemon Squeezy inventory", ""];
  const row = (label, value) => out.push(`- ${label}: ${value ?? "could not be read"}`);
  if (demo) out.push("**Made-up data. This is not a real store.**", "");
  if (problems.length) out.push("**INCOMPLETE. Do not plan on these numbers yet.**", ...problems.map((p) => `- ${p}`), "");

  for (const s of summaries) {
    const { subscriptions: sub, keys, variants } = s;
    out.push(`## Store ${s.store.id}: ${plain(s.store.name)}`, "");
    if (s.testMode) out.push("**This is test-mode data. Use an API key made in live mode.**", "");
    row("Country in the store settings", plain(s.store.country));
    row("Currency", plain(s.store.currency));
    row("Store address, to search for in code and texts", plain(s.store.domain));
    row("Discounts", s.discounts);
    row("Webhooks", s.webhooks);
    row("Affiliates", s.affiliates);

    out.push("", "### Subscriptions", "");
    row("Still billing, or trying to", sub.billing);
    for (const [status, n] of Object.entries(sub.byStatus)) if (n) row(`  - ${status}`, n);
    row("Paid by card", sub.byPayment.card);
    row("  - active or in trial, and not usage-based", sub.cardReady);
    row("Paid by PayPal", sub.byPayment.paypal);
    for (const [month, n] of sub.paypalRenewals) row(`  - PayPal, next renewal ${month}`, n);
    row("No card shown (another method, a trial, or nothing to pay)", sub.byPayment.no_card_shown);
    row("Usage-based", sub.usage);
    row("Cancelled, access until the paid period ends", sub.ending);
    row("Already ended", sub.ended);
    if (sub.unrecognized || sub.byPayment.unrecognized) {
      row("In a form this script does not know, check by hand", sub.unrecognized + sub.byPayment.unrecognized);
    }

    out.push("", "### License keys", "");
    row("All keys", keys.all);
    row("Usable", keys.usable);
    row("  - sold with a subscription", keys.fromSubscriptions);
    row("  - without an activation limit", keys.unlimited);
    row("Disabled", keys.disabled);
    row("Expired", keys.expired);
    if (keys.unrecognized) row("With a status this script does not know, check by hand", keys.unrecognized);
    row("Activated devices", `${keys.devices}, on ${keys.keysInUse} keys`);
    row("Buyers with more than one usable key for the same product", keys.buyersWithSeveral);

    out.push("", "### Products", "");
    row("Variants", variants.all);
    row("  - with license keys", variants.withKeys);
    row("  - with files", variants.withFiles);
    out.push("- Variants that have or once had one of these prices:");
    row("  - usage-based", variants.usage);
    row("  - tiered or package", variants.tiered);
    row("  - setup fee", variants.setupFee);
    row("  - trial", variants.trial);
    row("  - pay what you want", variants.payWhatYouWant);
    out.push("", "| Product | Status | Variants | With keys | Subscriptions still billing | Buy link |", "|---|---|---|---|---|---|");
    for (const p of s.products.slice(0, 100)) {
      out.push(`| ${plain(p.name)} (${p.id}) | ${plain(p.status)} | ${p.variants} | ${p.withKeys} | ${p.billing} | ${link(p.buyLink)} |`);
    }
    if (s.products.length > 100) out.push("", `${s.products.length - 100} more products are not listed.`);
    out.push("");
  }

  out.push(
    "## What the API does not say",
    "",
    "- Links attached to variants. Copy them by hand from each variant in the dashboard.",
    "- Whether a card was issued in India.",
    "- Whether the app itself asks Lemon Squeezy to check license keys. Look in the code.",
    "- Where the buy links are used: website, emails, videos, app, marketplaces.",
    "",
  );
  return out.join("\n").replace(/^- {3}- /gm, "  - ");
}

export async function main(args, env, { print = console.log, log = console.error, ...options } = {}) {
  const demo = args.includes("--demo");
  let store = null;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--demo") continue;
    if (args[i] === "--store" && /^\d+$/.test(args[i + 1] ?? "")) store = args[++i];
    // The argument is not repeated here: somebody may have typed the API key.
    else throw new SafeError("Usage: node inventory.mjs [--demo] [--store ID]. The API key is never an argument.");
  }

  let key = "made-up";
  if (demo) {
    const { demoFetch } = await import("./demo-store.mjs");
    options = { fetchImpl: demoFetch(), sleep: async () => {} };
  } else {
    key = (env.LEMON_SQUEEZY_API_KEY || env.LEMONSQUEEZY_API_KEY || "").trim();
    if (!key) throw new SafeError("LEMON_SQUEEZY_API_KEY is not set. To try the script without a key, add --demo.");
    if (!/^[\x21-\x7e]+$/.test(key)) throw new SafeError("LEMON_SQUEEZY_API_KEY holds a space or a line break. Set it again.");
  }

  const { data, problems } = await readStore({ key, log, ...options });
  print(report(summarize(data, store), problems, { demo }));
  return problems.length ? 2 : 0;
}

// The path is resolved first, because skills are often installed as symbolic links.
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  main(process.argv.slice(2), process.env).then(
    (code) => { process.exitCode = code; },
    (error) => {
      console.error(error instanceof SafeError ? error.message : `The script stopped on an unexpected ${error?.name ?? "error"}.`);
      process.exitCode = 1;
    },
  );
}
