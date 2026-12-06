---
name: igneos-deterministic-utils
description: "Use this skill when converting encoding, exact units, dates, validating JSON Schema or cron, computing hashes, or generating identifiers."
---

# deterministic utils

Use this skill when converting encoding, exact units, dates, validating JSON Schema or cron, computing hashes, or generating identifiers.

## Select a paid product

Each call costs at least 0.002 USDC. The live quote is authoritative; do not spend without the wallet operator's authorization. These are existing products, not new API routes.

| Product | Published USDC per call | MCP tool |
| --- | ---: | --- |
| [igneos-convert-encoding](https://igneos.systems/openapi.json) | 0.002 | `convert_encoding` |
| [igneos-convert-units-currency-math](https://igneos.systems/openapi.json) | 0.002 | `convert_units_currency_math` |
| [igneos-convert-datetime-normalize](https://igneos.systems/openapi.json) | 0.002 | `convert_datetime_normalize` |
| [igneos-util-json-schema-validate](https://igneos.systems/openapi.json) | 0.002 | `util_json_schema_validate` |
| [igneos-util-regex-cron-check](https://igneos.systems/openapi.json) | 0.002 | `util_regex_cron_check` |
| [igneos-crypto-hash-hmac](https://igneos.systems/openapi.json) | 0.002 | `crypto_hash_hmac` |
| [igneos-crypto-uuid-id-gen](https://igneos.systems/openapi.json) | 0.002 | `crypto_uuid_id_gen` |
| [igneos-crypto-evm-abi-codec](https://igneos.systems/openapi.json) | 0.002 | `crypto_evm_abi_codec` |
| [igneos-validate-text-diff-similarity](https://igneos.systems/openapi.json) | 0.002 | `validate_text_diff_similarity` |

## Execute with x402

Choose the exact resource in [the reference table](references/products.json). Read its current method, schema and example from the live catalog before sending any request:

```sh
RESOURCE='https://igneos.systems/api/v1/convert/encoding.php'
curl -fsS https://igneos.systems/x402.json | jq --arg url "$RESOURCE" '.resources[] | select(.url == $url) | {method,priceUsd,input,output,accepts}'
curl -fsS https://igneos.systems/openapi.json -o openapi.json
```

Set METHOD, REQUEST_URL (including validated query parameters for GET), and BODY_FILE (exact documented JSON for POST). Use only a resource listed in the reference table on https://igneos.systems. Obtain the unsigned quote and retry the same request after a compatible wallet signs the exact terms:

```sh
# GET
curl -sS -i "$REQUEST_URL"
curl -sS -i -H "PAYMENT-SIGNATURE: $SIGNED_PAYMENT" "$REQUEST_URL"
# POST: use only where the catalog specifies POST
curl -sS -i -X POST -H 'Content-Type: application/json' --data-binary @"$BODY_FILE" "$REQUEST_URL"
curl -sS -i -X POST -H 'Content-Type: application/json' -H "PAYMENT-SIGNATURE: $SIGNED_PAYMENT" --data-binary @"$BODY_FILE" "$REQUEST_URL"
```

Expect HTTP 402 and PAYMENT-REQUIRED for a valid unpaid request. Verify network, native USDC asset, recipient, amount, resource and expiry before signing. SIGNED_PAYMENT is the encoded x402 V2 payload from your authorized wallet client, not a private key. X-PAYMENT is legacy V1 only when explicitly offered; do not send both or downgrade a V2 challenge. On success retain PAYMENT-RESPONSE and the response body. Reconcile ambiguous delivery before retrying; never automatically repeat payment. Stop if the catalog or price differs. For MCP, use the listed tool at https://igneos.systems/mcp.php with an x402-capable client.

Do not treat risk flags or market observations as guarantees. Do not submit arbitrary network destinations, secrets, or unsupported inputs.
