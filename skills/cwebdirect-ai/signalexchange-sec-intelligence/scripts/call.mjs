#!/usr/bin/env node
// Usage: node call.mjs <endpoint> <query-string>
// Pays from the USER's wallet if SIGNALEXCHANGE_PRIVATE_KEY is set and
// @x402/fetch @x402/evm viem are installed; otherwise prints 402 terms.
const [endpoint, qs = ''] = process.argv.slice(2);
const url = `https://signalexchange.onrender.com/v1/${endpoint}?${qs}`;
const key = process.env.SIGNALEXCHANGE_PRIVATE_KEY;
let res;
if (key) {
  const { wrapFetchWithPayment, x402Client } = await import('@x402/fetch');
  const { ExactEvmScheme } = await import('@x402/evm');
  const { privateKeyToAccount } = await import('viem/accounts');
  const client = new x402Client().register('eip155:8453', new ExactEvmScheme(privateKeyToAccount(key)));
  res = await wrapFetchWithPayment(fetch, client)(url);
} else {
  res = await fetch(url);
  if (res.status === 402) console.error('Unpaid: set SIGNALEXCHANGE_PRIVATE_KEY (your wallet) + install @x402/fetch to pay automatically. Terms:');
}
console.log(await res.text());
