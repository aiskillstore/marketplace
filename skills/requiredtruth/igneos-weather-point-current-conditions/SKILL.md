---
name: igneos-weather-point-current-conditions
description: "Use this skill when you need a recent National Weather Service station observation for a US latitude and longitude. Costs 0.005 USDC per call via x402."
---

# Weather Point Current Conditions

Retrieve a recent official NWS station observation for a US coordinate. Read the observation timestamp and check for missing sensor values.

## Request

Send a GET request with `lat` and `lon` in decimal degrees.

```bash
curl -si 'https://igneos.systems/api/v1/weather/point-current-conditions.php?lat=41.8781&lon=-87.6298'
```

## Payment and result

1. Decode the HTTP 402 `PAYMENT-REQUIRED` header and verify the request URL, asset, network, recipient and amount. The advertised Base price is 0.005 USDC.
2. Use an authorized x402 v2 wallet to repeat the request with `PAYMENT-SIGNATURE`. Retain the `PAYMENT-RESPONSE` receipt and reconcile uncertain settlements before paying again.
3. Use the returned station and observation timestamp when interpreting the available temperature, wind and humidity measurements.

Consult [OpenAPI](https://igneos.systems/openapi.json) for the current API catalog.
