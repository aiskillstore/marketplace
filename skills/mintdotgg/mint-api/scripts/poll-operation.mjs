#!/usr/bin/env node

import { isPausedOperation, pollMintOperation } from "./api-client.mjs";

const operationId = process.argv[2];

pollMintOperation(operationId)
  .then((operation) => {
    console.log(JSON.stringify(operation, null, 2));
    if (isPausedOperation(operation)) {
      console.error(
        `Operation ${operation.id} is paused (${operation.status}). Show its billing action and keep the operation ID; resume only after the user resolves it.`,
      );
      process.exitCode = 2;
    }
  })
  .catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
