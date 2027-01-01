---
name: angular
description: "Production Angular 19 application architecture using standalone components, signal inputs/outputs, `ChangeDetectionStrategy.OnPush`, built-in `@if`/`@for` control flow, and `inject()` DI."
license: MIT
metadata:
  category: "Frontend Frameworks"
  version: "2.4.0"
---

# Angular

Production Angular 19 application architecture using standalone components, signal inputs/outputs, `ChangeDetectionStrategy.OnPush`, built-in `@if`/`@for` control flow, and `inject()` DI.

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), run the bundled `check-angular.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/angular/scripts/check-angular.mjs --json || node "$HOME/.agents/skills/angular/scripts/check-angular.mjs" --json || node "%USERPROFILE%/.agents/skills/angular/scripts/check-angular.mjs" --json || node .claude/skills/angular/scripts/check-angular.mjs --json || node .cursor/skills/angular/scripts/check-angular.mjs --json
```

*(Resolves both project-local installs at `.agents/skills/angular/scripts/check-angular.mjs`, `.claude/skills/angular/scripts/check-angular.mjs`, `.cursor/skills/angular/scripts/check-angular.mjs` and global `-g` installs at `~/.agents/skills/angular/`.)*

## When to Use

Apply this skill when working on tasks involving:

- Building standalone Angular 19 components with `input.required()`, `output()`, `signal()`, and `computed()`
- Migrating templates from legacy structural directives to built-in `@if`, `@for (...; track ...)`, and `@empty` blocks
- Eliminating unnecessary change-detection cycles with `ChangeDetectionStrategy.OnPush` and zoneless-ready signals
- Using functional `inject()` dependency resolution and `DestroyRef` for leak-free subscriptions

## Architecture & Implementation Rules

### 1. Standalone Signal-First Components & OnPush Discipline
- Default every component to standalone architecture with `ChangeDetectionStrategy.OnPush` and derive view state declaratively via `signal()` and `computed()` instead of mutable getters.
- Replace legacy `@Input()` / `@Output()` decorators with signal-based `input()`, `input.required()`, and `output()` primitives for stricter template type checking.
- Inject services via functional `inject()` inside field initializers or constructor injection contexts rather than bloated constructor parameter lists.

### 2. Built-In Control Flow, Tracked Lists & Deterministic Teardown
- Use built-in `@if`, `@switch`, `@for (item of list(); track item.id)`, and `@empty` template syntax with stable domain `track` keys for fast DOM reconciliation.
- Bind every imperative observable or browser listener to `DestroyRef` / `takeUntilDestroyed()` so route navigation never leaves zombie subscriptions behind.
- Enable `strictTemplates` and `strictInjectionParameters` in `angularCompilerOptions` so template bindings fail at compile time rather than runtime.

### 3. Reference Pattern (`src/app/features/billing/invoice-panel.component.ts`)

```typescript
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, input, output, signal } from "@angular/core";
import { CurrencyPipe } from "@angular/common";

export interface InvoiceLine {
  readonly id: string;
  readonly description: string;
  readonly amountCents: number;
  readonly paid: boolean;
}

@Component({
  selector: "app-invoice-panel",
  imports: [CurrencyPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="invoice-panel" [attr.aria-label]="'Invoices for ' + accountCode()">
      <header>
        <h2>Account {{ accountCode() }}</h2>
        <button type="button" (click)="toggleUnpaidOnly()">
          {{ unpaidOnly() ? "Show all" : "Show unpaid only" }}
        </button>
      </header>
      <p>Outstanding total: {{ outstandingDollars() | currency: "USD" }}</p>
      <ul>
        @for (inv of visibleInvoices(); track inv.id) {
          <li>
            <span>{{ inv.description }}</span>
            <strong>{{ inv.amountCents / 100 | currency: "USD" }}</strong>
            @if (!inv.paid) {
              <button type="button" (click)="payRequested.emit(inv.id)">Pay now</button>
            }
          </li>
        } @empty {
          <li>No matching invoices found.</li>
        }
      </ul>
    </section>
  `,
})
export class InvoicePanelComponent {
  readonly accountCode = input.required<string>();
  readonly invoices = input.required<readonly InvoiceLine[]>();
  readonly payRequested = output<string>();

  protected readonly unpaidOnly = signal(false);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly visibleInvoices = computed(() =>
    this.unpaidOnly() ? this.invoices().filter((item) => !item.paid) : this.invoices(),
  );

  protected readonly outstandingDollars = computed(
    () => this.invoices().filter((item) => !item.paid).reduce((sum, item) => sum + item.amountCents, 0) / 100,
  );

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.unpaidOnly.set(false);
    });
  }

  protected toggleUnpaidOnly(): void {
    this.unpaidOnly.update((prev) => !prev);
  }
}
```

## Angular Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing Angular modules, use the bundled read-only workspace inspector to inspect `angular.json`, `package.json`, `tsconfig.json`, target `*.component.ts, *.ts` files, and Angular architectural gates (`onPushStandaloneAndSignalInputs`, `controlFlowForWithTrackId`, `destroyRefCleanupRegistration`, `noLegacyNgModuleOrTrackByIndexHygiene`) before modifying files:

```console
node .agents/skills/angular/scripts/check-angular.mjs --json
```

*(If loaded from `.cursor/skills/angular` or `.claude/skills/angular`, run the corresponding `scripts/check-angular.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`angularStandaloneConfigReady`, `targetFilesFound`, `onPushStandaloneAndSignalInputs`, `controlFlowForWithTrackId`, `destroyRefCleanupRegistration`, `noLegacyNgModuleOrTrackByIndexHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `angularStandaloneConfigReady`, `targetFilesFound`, `onPushStandaloneAndSignalInputs`, `controlFlowForWithTrackId`, `destroyRefCleanupRegistration`, or `noLegacyNgModuleOrTrackByIndexHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved Angular manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Audit Angular `tsconfig` `strictTemplates`, standalone component boundaries, signal usage, and `OnPush` coverage before refactoring views. Run `node .agents/skills/angular/scripts/check-angular.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/angular/scripts/check-angular.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
