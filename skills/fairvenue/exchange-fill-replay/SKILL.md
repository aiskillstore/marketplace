---
name: exchange-fill-replay
description: Test a trading bot’s order accounting offline with six synthetic cases for duplicate fills, partial fills, cancelled quantities and VWAP after a reconnect.
---

# Test order accounting offline

Work locally with the synthetic buy orders below. Keep this check offline. It needs no account, credentials, network requests or trading permission.

1. For each case, give the adapter only requested, remainder and deliveries. Keep expected separate for scoring. Reset state between cases.
2. Count finalized fills once per case and fill ID. Two IDs can have identical size and price. Flag inconsistent repeats for reconciliation. Use integer cents or decimal arithmetic.
3. Compute gross cost as the sum of units times price. Divide by filled units for VWAP. Use null for an unfilled order. Assign the remaining units to resting or cancelled according to remainder. Check that the three quantities sum to the request.
4. Compare all five outputs with expected. Replay the deliveries twice against the same state and verify the outcome stays the same. Report the first differing field, actual and expected values, and the number of cases checked. If no adapter is supplied, report a reference calculation and identify it as such.

Each row describes a separate order in this synthetic dataset. For actual integrations, check the venue’s ID scope, finalization and cancellation semantics before adapting these checks.

## FairVenue fill replay v1

[
  {
    "id": "duplicate",
    "requested": 3,
    "remainder": "rest",
    "deliveries": [
      {
        "id": "A",
        "units": 1,
        "price": "100.00"
      },
      {
        "id": "A",
        "units": 1,
        "price": "100.00"
      },
      {
        "id": "B",
        "units": 2,
        "price": "100.30"
      }
    ],
    "expected": {
      "filled": 3,
      "resting": 0,
      "cancelled": 0,
      "cost": "300.60",
      "vwap": "100.20"
    }
  },
  {
    "id": "reordered",
    "requested": 3,
    "remainder": "rest",
    "deliveries": [
      {
        "id": "B",
        "units": 2,
        "price": "100.30"
      },
      {
        "id": "A",
        "units": 1,
        "price": "100.00"
      },
      {
        "id": "B",
        "units": 2,
        "price": "100.30"
      }
    ],
    "expected": {
      "filled": 3,
      "resting": 0,
      "cancelled": 0,
      "cost": "300.60",
      "vwap": "100.20"
    }
  },
  {
    "id": "same-price",
    "requested": 2,
    "remainder": "rest",
    "deliveries": [
      {
        "id": "A",
        "units": 1,
        "price": "100.00"
      },
      {
        "id": "B",
        "units": 1,
        "price": "100.00"
      }
    ],
    "expected": {
      "filled": 2,
      "resting": 0,
      "cancelled": 0,
      "cost": "200.00",
      "vwap": "100.00"
    }
  },
  {
    "id": "resting",
    "requested": 5,
    "remainder": "rest",
    "deliveries": [
      {
        "id": "A",
        "units": 2,
        "price": "100.00"
      },
      {
        "id": "B",
        "units": 2,
        "price": "100.10"
      }
    ],
    "expected": {
      "filled": 4,
      "resting": 1,
      "cancelled": 0,
      "cost": "400.20",
      "vwap": "100.05"
    }
  },
  {
    "id": "cancelled",
    "requested": 5,
    "remainder": "cancel",
    "deliveries": [
      {
        "id": "A",
        "units": 2,
        "price": "100.00"
      },
      {
        "id": "B",
        "units": 2,
        "price": "100.10"
      }
    ],
    "expected": {
      "filled": 4,
      "resting": 0,
      "cancelled": 1,
      "cost": "400.20",
      "vwap": "100.05"
    }
  },
  {
    "id": "unfilled",
    "requested": 5,
    "remainder": "cancel",
    "deliveries": [],
    "expected": {
      "filled": 0,
      "resting": 0,
      "cancelled": 5,
      "cost": "0.00",
      "vwap": null
    }
  }
]

[Method and data formats](https://github.com/FairVenue/exchange-fill-replay)
