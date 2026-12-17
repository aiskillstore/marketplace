---
name: safe-refactor
description: "Refactors code in small, reversible steps with the tests green after each one. Use Cleaning up code an agent wrote quickly."
---

# Safe refactor in small steps

Ask for any of these that are missing before you start: module, goal, test command.

Refactor {{module}} to {{goal}} in small steps. After each step, run {{test_command}} and stop if anything fails. Do not change public function signatures or behaviour. At the end, list each step and what it changed.

Small steps with tests in between make it easy to stop halfway and still ship.
