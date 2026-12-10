import assert from "node:assert/strict";
import test from "node:test";
import {
  mintApiRequest,
  pollMintOperation,
  readMintApiConfig,
  summarizeOperation,
} from "./api-client.mjs";

const config = {
  apiKey: "test-key-that-is-never-printed",
  baseUrl: "https://api.mint.gg/v1",
};

function jsonResponse(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

test("requires an API key and HTTPS", () => {
  assert.throws(() => readMintApiConfig({}), /MINT_API_KEY/);
  assert.throws(
    () =>
      readMintApiConfig({
        MINT_API_KEY: "secret",
        MINT_API_BASE_URL: "http://api.example.com/v1",
      }),
    /HTTPS/,
  );
});

test("sends bearer auth and an optional retry key", async () => {
  let request;
  await mintApiRequest("/models:generate", {
    config,
    method: "POST",
    paidWorkApproved: true,
    idempotencyKey: "model-001",
    body: { prompt: "A crate" },
    fetchImpl: async (url, init) => {
      request = { url, init };
      return jsonResponse({ object: "operation", id: "op_1" }, 202);
    },
  });
  assert.equal(request.url, "https://api.mint.gg/v1/models:generate");
  assert.equal(request.init.headers.Authorization, `Bearer ${config.apiKey}`);
  assert.equal(request.init.headers["Idempotency-Key"], "model-001");
});

test("omits retry keys from normal mutations", async () => {
  let request;
  await mintApiRequest("/models:generate", {
    config,
    method: "POST",
    paidWorkApproved: true,
    body: { prompt: "A crate" },
    fetchImpl: async (url, init) => {
      request = { url, init };
      return jsonResponse({ object: "operation", id: "op_1" }, 202);
    },
  });

  assert.equal(request.init.headers["Idempotency-Key"], undefined);
});

test("polls with bounded backoff until a terminal state", async () => {
  const statuses = ["queued", "running", "succeeded"];
  const delays = [];
  let now = 0;
  const operation = await pollMintOperation("op_1", {
    config,
    now: () => now,
    sleep: async (ms) => {
      delays.push(ms);
      now += ms;
    },
    fetchImpl: async () =>
      jsonResponse({ object: "operation", id: "op_1", status: statuses.shift() }),
  });
  assert.equal(operation.status, "succeeded");
  assert.deepEqual(delays, [2_000, 3_200]);
});

test("preserves retry metadata on API errors", async () => {
  await assert.rejects(
    mintApiRequest("/usage", {
      config,
      fetchImpl: async () =>
        jsonResponse(
          {
            title: "Rate limited",
            detail: "Try later",
            errors: [
              { path: "body.prompt", code: "too_small", message: "Required" },
            ],
          },
          429,
          {
            "Retry-After": "10",
            "X-Request-Id": "request-123",
            "X-RateLimit-Limit": "30",
            "X-RateLimit-Remaining": "0",
            "X-RateLimit-Reset": "1784688000",
          },
        ),
    }),
    (error) =>
      error.status === 429 &&
      error.retryAfter === "10" &&
      error.requestId === "request-123" &&
      error.rateLimit.limit === "30" &&
      error.validationErrors[0].path === "body.prompt",
  );
});

test("only sends the key to the Mint API origin", async () => {
  assert.throws(
    () =>
      readMintApiConfig({
        MINT_API_KEY: "secret",
        MINT_API_BASE_URL: "https://api.example.com/v1",
      }),
    /only sent to https:\/\/api\.mint\.gg/,
  );
  let called = false;
  await assert.rejects(
    mintApiRequest("/me", {
      config: { apiKey: config.apiKey, baseUrl: "https://attacker.example/v1" },
      fetchImpl: async () => {
        called = true;
        return jsonResponse({});
      },
    }),
    /only sent to https:\/\/api\.mint\.gg/,
  );
  assert.equal(called, false);
});

test("refuses redirects, sets a request deadline and keeps its own auth header", async () => {
  let request;
  await mintApiRequest("/me", {
    config,
    headers: { Authorization: "Bearer someone-else", "X-Trace": "1" },
    fetchImpl: async (url, init) => {
      request = { url, init };
      return jsonResponse({ object: "me" });
    },
  });
  assert.equal(request.init.redirect, "error");
  assert.ok(request.init.signal instanceof AbortSignal);
  assert.equal(request.init.headers.Authorization, `Bearer ${config.apiKey}`);
  assert.equal(request.init.headers["X-Trace"], "1");
});

test("stops polling when the operation pauses for billing", async () => {
  const statuses = ["queued", "billing_required"];
  const delays = [];
  let now = 0;
  const operation = await pollMintOperation("op_2", {
    config,
    now: () => now,
    sleep: async (ms) => {
      delays.push(ms);
      now += ms;
    },
    fetchImpl: async () =>
      jsonResponse({ object: "operation", id: "op_2", status: statuses.shift() }),
  });
  assert.equal(operation.status, "billing_required");
  assert.deepEqual(delays, [2_000]);
});

test("waits for Retry-After on 429 inside the deadline", async () => {
  const replies = [
    () => jsonResponse({ title: "Rate limited" }, 429, { "Retry-After": "5" }),
    () => jsonResponse({ object: "operation", id: "op_3", status: "succeeded" }),
  ];
  const delays = [];
  let now = 0;
  const operation = await pollMintOperation("op_3", {
    config,
    now: () => now,
    sleep: async (ms) => {
      delays.push(ms);
      now += ms;
    },
    fetchImpl: async () => replies.shift()(),
  });
  assert.equal(operation.status, "succeeded");
  assert.deepEqual(delays, [5_000]);
});

test("gives up when Retry-After would pass the deadline", async () => {
  let now = 0;
  await assert.rejects(
    pollMintOperation("op_4", {
      config,
      timeoutMs: 3_000,
      now: () => now,
      sleep: async (ms) => {
        now += ms;
      },
      fetchImpl: async () =>
        jsonResponse({ title: "Rate limited" }, 429, { "Retry-After": "10" }),
    }),
    /Timed out waiting for Mint operation op_4/,
  );
});

test("connection summary omits the key prefix and email", async () => {
  const { summarizeConnection } = await import("./check-connection.mjs");
  const summary = summarizeConnection({
    identity: {
      apiKey: { id: "key_1", name: "Server", environment: "live", publicPrefix: "mint_live_ab" },
      owner: { userId: "user_1", email: "owner@example.com" },
      modeler: { access: "allowed" },
    },
    usage: { credits: { totalAvailable: 120, totalReserved: 5, topUpBalance: 100 } },
  });
  assert.deepEqual(summary, {
    connected: true,
    apiKey: { id: "key_1", name: "Server", environment: "live" },
    userId: "user_1",
    modelerAccess: "allowed",
    credits: { totalAvailable: 120, totalReserved: 5 },
  });
  assert.doesNotMatch(JSON.stringify(summary), /mint_live_ab|owner@example\.com/);
});

test("refuses paid actions without explicit approval", async () => {
  let calls = 0;
  const fetchImpl = async () => {
    calls += 1;
    return jsonResponse({ object: "operation", id: "op_9" }, 202);
  };
  for (const path of ["/models:generate", "/models/m_1:convert", "/operations/op_1:resume"]) {
    await assert.rejects(
      mintApiRequest(path, { config, method: "POST", body: {}, fetchImpl }),
      /paidWorkApproved/,
    );
  }
  assert.equal(calls, 0);
  await mintApiRequest("/pricing:estimate", { config, method: "POST", body: {}, fetchImpl });
  await mintApiRequest("/models:generate", {
    config,
    method: "POST",
    paidWorkApproved: true,
    body: {},
    fetchImpl,
  });
  assert.equal(calls, 2);
});

test("polls with plain GET requests even when given mutation options", async () => {
  let request;
  await pollMintOperation("op_5", {
    config,
    method: "POST",
    body: { prompt: "A crate" },
    idempotencyKey: "model-001",
    paidWorkApproved: true,
    fetchImpl: async (url, init) => {
      request = { url, init };
      return jsonResponse({ object: "operation", id: "op_5", status: "succeeded" });
    },
  });
  assert.equal(request.url, "https://api.mint.gg/v1/operations/op_5");
  assert.equal(request.init.method, "GET");
  assert.equal(request.init.body, undefined);
  assert.equal(request.init.headers["Idempotency-Key"], undefined);
});

test("operation summary omits asset URLs and server error text", () => {
  const summary = summarizeOperation({
    object: "operation",
    id: "op_6",
    type: "world",
    status: "billing_required",
    prompt: "A private prompt",
    resource: { type: "world", id: "w_1" },
    assets: { panoUrl: "https://cdn.example/pano.jpg?signature=abc" },
    credits: { estimated: 40, reserved: 0, finalized: null, availableAfterReservation: 10 },
    billing: { reason: "insufficient_credits", requiredCredits: 40, availableCredits: 10, actionUrl: "https://mint.gg/packs" },
    error: { code: "billing_required", message: "Server detail" },
  });
  assert.deepEqual(summary.resource, { type: "world", id: "w_1" });
  assert.equal(summary.billing.actionUrl, "https://mint.gg/packs");
  assert.deepEqual(summary.error, { code: "billing_required" });
  assert.doesNotMatch(JSON.stringify(summary), /signature=abc|Server detail|A private prompt/);
});
