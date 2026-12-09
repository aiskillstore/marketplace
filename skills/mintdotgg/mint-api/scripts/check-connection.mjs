#!/usr/bin/env node

import { mintApiRequest } from "./api-client.mjs";

export async function checkMintConnection(options = {}) {
  const [{ body: identity }, { body: usage }] = await Promise.all([
    mintApiRequest("/me", options),
    mintApiRequest("/usage", options),
  ]);
  return { identity, usage };
}

// Only non-secret fields: no key prefix, no email, no raw API responses.
export function summarizeConnection({ identity, usage }) {
  const key = identity?.apiKey;
  const credits = usage?.credits;
  return {
    connected: true,
    apiKey: key
      ? { id: key.id ?? null, name: key.name ?? null, environment: key.environment ?? null }
      : null,
    userId: identity?.owner?.userId ?? null,
    modelerAccess: identity?.modeler?.access ?? null,
    credits: credits
      ? {
          totalAvailable: credits.totalAvailable ?? null,
          totalReserved: credits.totalReserved ?? null,
        }
      : null,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  checkMintConnection()
    .then((result) => {
      console.log(JSON.stringify(summarizeConnection(result), null, 2));
    })
    .catch((error) => {
      const status = error?.status ? ` ${error.status}` : "";
      const requestId = error?.requestId ? ` (request ${error.requestId})` : "";
      console.error(
        error?.status
          ? `Mint API${status}${requestId}`
          : error instanceof Error
            ? error.message
            : String(error),
      );
      process.exitCode = 1;
    });
}
