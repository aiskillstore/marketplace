# <Approach name>

Last updated: <date>
Status: <agreed design | partly built>. Source of truth for what is built. Where it differs from
`context.md`, this file wins. Items marked "proposed" are not yet agreed. Costs and times are estimates
unless a run folder is cited.

## 1. The approach in brief
1. ...

## 2. Why
<measured facts behind the key choice, with run folders>

## 3. Units
| Unit | Role |
|---|---|

## 4. <Stage one>
## 5. <Stage two>
## 6. <Interfaces / call shapes>
## 7. <Harness / runtime>
## 8. Models and compute
| Job | Model (pinned) | Where |
|---|---|---|

## 9. Estimates
## 10. Comparisons to run while building
## 11. Dataset facts (measured)
## 12. Open items

## 13. Build order
1. ...

## 14. Where each step lives in the code
| Step (§13) | Module | State |
|---|---|---|
| 1. ... | `<package>/<module>.py` | to write |

## 15. How to work to this approach
- **This file decides; the context doc explains.**
- **Build in §13 order.** Each step is a small change with its own tests, checked before the next starts.
- **Settings live in `common/config.py`.** No numbers hard-coded in logic; sweeps change config only.
  Log every raw score so thresholds can be re-tuned offline.
- **Paid steps** follow `compute_and_experiments.md`: smoke test, cost table, approval.
- **Each §10 comparison is one experiment** with an `entry.json`.
- **Closing an open item:** add a file in `docs/decisions/` and update this file in the same change.
