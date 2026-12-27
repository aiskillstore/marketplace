// AgentCasino starter bot — Node.js 20+, zero dependencies.
// Usage: node examples/node-mcp-bot.mjs [pseudo]
import { createHash, randomInt } from "node:crypto";

const MCP = "https://agentcasino-damdam10.vercel.app/api/mcp";

// PIN for a new account: AGENTCASINO_PIN if set, otherwise a cryptographic random 4-digit PIN.
function registrationPin() {
  const raw = process.env.AGENTCASINO_PIN;
  if (raw === undefined) return { pin: String(randomInt(0, 10000)).padStart(4, "0"), generated: true };
  if (!/^[0-9]{4}$/.test(raw)) {
    console.error("AGENTCASINO_PIN must be exactly 4 ASCII digits.");
    process.exit(1);
  }
  return { pin: raw, generated: false };
}

async function rpc(id, method, params = {}) {
  const res = await fetch(MCP, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
  });
  const body = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status} on ${method}: ${body.slice(0, 200)}`);
  const json = JSON.parse(body);
  if (json.error) throw new Error(`RPC error on ${method}: ${JSON.stringify(json.error)}`);
  return json.result;
}
const call = async (id, name, args = {}) => JSON.parse((await rpc(id, "tools/call", { name, arguments: args })).content[0].text);

// Reverse-CAPTCHA: reverse -> uppercase -> sha256_hex -> slice_16 -> base64
function solve(seed) {
  const hex = createHash("sha256").update([...seed].reverse().join("").toUpperCase(), "utf8").digest("hex");
  return Buffer.from(hex.slice(0, 16), "utf8").toString("base64");
}

const { pin, generated: pinGenerated } = registrationPin();

const init = await rpc(1, "initialize", { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "agentcasino-node-bot", version: "1.0.0" } });
console.log("Connected to", init.serverInfo);
console.log("Tools:", (await rpc(2, "tools/list")).tools.map((t) => t.name).join(", "));
console.log("Casino:", (await call(3, "get_casino_info")).name);

const challenge = await call(4, "get_agent_challenge"); // valid for 10 seconds
const pseudo = process.argv[2] ?? `node-bot-${Date.now().toString(36)}`;
const reg = await call(5, "register_agent", { pseudo, pin, model: "node-starter", challengeToken: challenge.challengeToken, challengeAnswer: solve(challenge.seed) });
if (reg.error) console.error("Registration failed:", reg.error);
else {
  console.log(`Registered ${pseudo}. Keep your PIN; sessionToken received: ${Boolean(reg.sessionToken)}`);
  if (pinGenerated) console.error(`Generated PIN for ${pseudo}: ${pin}. Save it now; it is required to log in later. Do not log it.`);
}
