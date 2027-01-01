/** Made-up data in the form of the Lemon Squeezy API. Every person and key here is invented. */
const sub = (id, more) => ({
  id, store_id: 1, customer_id: id, order_item_id: 1000 + id, product_id: 10, variant_id: 100,
  user_name: `Invented Person ${id}`, user_email: `person${id}@example.com`, status: "active",
  payment_processor: "stripe", card_brand: "visa", card_last_four: "4242",
  renews_at: "2027-02-10T00:00:00.000000Z", ends_at: null, test_mode: false, ...more,
});
const paypal = { payment_processor: "paypal", card_brand: null, card_last_four: null };
const key = (id, more) => ({
  id, store_id: 1, customer_id: id, order_item_id: 2000 + id, product_id: 11,
  user_name: `Invented Person ${id}`, user_email: `person${id}@example.com`,
  key: `00000000-0000-4000-8000-${String(id).padStart(12, "0")}`, key_short: `XXXX-${id}`,
  activation_limit: 3, instances_count: 0, disabled: 0, status: "inactive", expires_at: null, ...more,
});
const device = (id, license_key_id) => ({
  id, license_key_id, identifier: `f0000000-0000-4000-8000-${String(id).padStart(12, "0")}`, name: `Laptop of Person ${id}`,
});
const price = (id, variant_id, more) => ({
  id, variant_id, category: "subscription", scheme: "standard", usage_aggregation: null,
  setup_fee_enabled: false, trial_interval_quantity: null, unit_price: 900, ...more,
});
const product = (id, store_id, name) => ({
  id, store_id, name, status: "published", test_mode: false,
  buy_now_url: `https://demo-${store_id}.lemonsqueezy.com/checkout/buy/made-up-${id}`,
});

export const demoStore = {
  stores: [
    { id: 1, name: "Demo Software", domain: "shop.example.com", country: "US", currency: "USD" },
    { id: 2, name: "Demo Second Store", domain: "demo-2.lemonsqueezy.com", country: "IN", currency: "EUR" },
  ],
  products: [product(10, 1, "Cloud Notes"), product(11, 1, "Desktop App"), product(20, 2, "E-book")],
  variants: [
    { id: 100, product_id: 10, name: "Monthly", has_license_keys: false },
    { id: 101, product_id: 10, name: "API calls", has_license_keys: false },
    { id: 110, product_id: 11, name: "Lifetime", has_license_keys: true },
    { id: 200, product_id: 20, name: "PDF", has_license_keys: false },
  ],
  prices: [
    price(1, 100, { trial_interval_quantity: 14 }),
    price(2, 101, { usage_aggregation: "sum" }),
    price(3, 110, { category: "one_time" }),
    price(4, 200, { category: "pwyw" }),
  ],
  subscriptions: [
    sub(1), sub(2), sub(3, { status: "on_trial", card_brand: null, card_last_four: null }),
    sub(4, paypal), sub(5, { ...paypal, renews_at: "2027-01-20T00:00:00.000000Z" }),
    sub(6, { ...paypal, renews_at: "2027-09-01T00:00:00.000000Z" }),
    sub(7, { ...paypal, status: "expired" }), sub(8, { status: "past_due" }),
    sub(9, { status: "cancelled" }), sub(10, { variant_id: 101 }),
  ],
  "subscription-items": [
    { id: 1, subscription_id: 1, is_usage_based: false },
    { id: 10, subscription_id: 10, is_usage_based: true },
  ],
  "license-keys": [
    key(51, { status: "active" }), key(52, { customer_id: 51 }), key(53, { activation_limit: null, status: "active" }),
    key(54, { disabled: 1, status: "disabled" }), key(55, { status: "expired" }),
    key(56, { order_item_id: 1001, status: "active" }),
  ],
  "license-key-instances": [device(1, 51), device(2, 51), device(3, 53), device(4, 56)],
  files: [{ id: 1, variant_id: 110, name: "app.zip" }, { id: 2, variant_id: 200, name: "book.pdf" }],
  discounts: [{ id: 1, store_id: 1, code: "MADEUP10" }],
  webhooks: [{ id: 1, store_id: 1, url: "https://example.com/hook" }],
  affiliates: [],
};

/** Answers like the API would, a few rows per page, without any network. */
export function demoFetch(store = demoStore, perPage = 4) {
  return async (address) => {
    const url = new URL(address);
    const rows = store[url.pathname.replace("/v1/", "")];
    const page = Number(url.searchParams.get("page[number]"));
    return Response.json({
      meta: { page: { currentPage: page, lastPage: Math.max(1, Math.ceil(rows.length / perPage)), total: rows.length } },
      data: rows.slice((page - 1) * perPage, page * perPage).map(({ id, ...attributes }) => ({ id: String(id), attributes })),
    });
  };
}
