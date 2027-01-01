# Angular — Detailed Architecture Guide (Angular 19 / Standalone Components, Signals (`input`, `computed`), `@for` Control Flow & `OnPush`)

## 1. Standalone Signal-First Components & OnPush Discipline

- Default every component to standalone architecture with `ChangeDetectionStrategy.OnPush` and derive view state declaratively via `signal()` and `computed()` instead of mutable getters.
- Replace legacy `@Input()` / `@Output()` decorators with signal-based `input()`, `input.required()`, and `output()` primitives for stricter template type checking.
- Inject services via functional `inject()` inside field initializers or constructor injection contexts rather than bloated constructor parameter lists.
- Avoid mutating signal state inside `effect()` unless synchronizing with an external DOM API or storage sink; prefer `computed()` or `linkedSignal()` for derived state.
- Configure `provideHttpClient(withFetch(), withInterceptors([...]))` and lazy route bundles via `loadComponent` to keep initial startup payloads small.

## 2. Built-In Control Flow, Tracked Lists & Deterministic Teardown

- Use built-in `@if`, `@switch`, `@for (item of list(); track item.id)`, and `@empty` template syntax with stable domain `track` keys for fast DOM reconciliation.
- Bind every imperative observable or browser listener to `DestroyRef` / `takeUntilDestroyed()` so route navigation never leaves zombie subscriptions behind.
- Enable `strictTemplates` and `strictInjectionParameters` in `angularCompilerOptions` so template bindings fail at compile time rather than runtime.
- Defer below-the-fold widgets with `@defer (on viewport)` and explicit `@placeholder` blocks to optimize initial Core Web Vitals.
- Test components with `TestBed.configureTestingModule` and signal input overrides via `fixture.componentRef.setInput()`.
