---
name: fastapi-pydantic-kit
description: "Production Python async API kit pairing modular `fastapi` `APIRouter` endpoints with strict Pydantic v2 `ConfigDict(extra='forbid')` schemas, typed `Depends` injection, and idempotent transfer semantics."
license: MIT
metadata:
  category: "Python Async Web APIs"
  version: "2.4.0"
---

# Fastapi Pydantic Kit

Production Python async API kit pairing modular `fastapi` `APIRouter` endpoints with strict Pydantic v2 `ConfigDict(extra='forbid')` schemas, typed `Depends` injection, and idempotent transfer semantics.

## When to Use

Apply this skill when working on tasks involving:

- Building modular Python async HTTP endpoints with `fastapi` `APIRouter` and typed `Annotated[..., Depends(...)]` injection
- Validating request/response contracts with strict Pydantic v2 `BaseModel`, `ConfigDict(extra='forbid')`, and `model_validator` invariants
- Eliminating event-loop stalls by isolating async I/O repositories from synchronous CPU or blocking driver calls
- Enforcing `Idempotency-Key` headers, explicit `response_model` filtering, and deterministic 4xx/409 error envelopes

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), immediately run the bundled `check-fastapi-pydantic-kit.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/fastapi-pydantic-kit/scripts/check-fastapi-pydantic-kit.mjs --json || node .claude/skills/fastapi-pydantic-kit/scripts/check-fastapi-pydantic-kit.mjs --json || node .cursor/skills/fastapi-pydantic-kit/scripts/check-fastapi-pydantic-kit.mjs --json
```

*(Automatically resolves whether the skill is installed at `.agents/skills/fastapi-pydantic-kit/scripts/check-fastapi-pydantic-kit.mjs`, `.claude/skills/fastapi-pydantic-kit/scripts/check-fastapi-pydantic-kit.mjs`, or `.cursor/skills/fastapi-pydantic-kit/scripts/check-fastapi-pydantic-kit.mjs`.)*

## Architecture & Implementation Rules

### 1. Strict Pydantic v2 Contracts & Boundary Validation
- Configure every inbound request schema with `model_config = ConfigDict(extra='forbid', frozen=True, str_strip_whitespace=True)` so unexpected fields fail fast with HTTP 422 instead of silently passing through.
- Express cross-field invariants (distinct source/destination IDs, bounded monetary decimals, valid date ranges) inside `@model_validator(mode='after')` so domain services only receive valid value objects.
- Declare explicit `response_model` DTOs on every `APIRouter` route so internal ORM attributes, audit columns, or credential hashes can never leak into serialized JSON responses.

### 2. Async Event-Loop Hygiene, Dependency Injection & Lifespan Cleanup
- Inject database sessions, auth principals, and repository clients via `Annotated[..., Depends(...)]` so routes remain trivially testable with `dependency_overrides` and zero module-level connection globals.
- Never invoke blocking network or disk I/O (`requests`, synchronous SQL drivers) inside `async def` route handlers; use native async drivers or offload bounded work explicitly.
- Manage shared HTTP connection pools and database engines inside an async lifespan context manager so startup verifies readiness and shutdown drains pools cleanly.

### 3. Reference Pattern (`src/api/routers/ledger_transfers.py`)

```python3
from __future__ import annotations

from datetime import datetime
from typing import Annotated, Protocol
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field, model_validator

router = APIRouter(prefix="/v1/transfers", tags=["transfers"])


class TransferRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True, str_strip_whitespace=True)

    source_account_id: UUID
    destination_account_id: UUID
    amount_cents: int = Field(gt=0, le=50_000_000)
    currency: str = Field(pattern=r"^[A-Z]{3}$")
    memo: str = Field(default="", max_length=140)

    @model_validator(mode="after")
    def validate_distinct_accounts(self) -> TransferRequest:
        if self.source_account_id == self.destination_account_id:
            raise ValueError("source_account_id and destination_account_id must differ")
        return self


class TransferResponse(BaseModel):
    model_config = ConfigDict(frozen=True)

    transfer_id: UUID
    status: str
    amount_cents: int
    currency: str
    created_at: datetime


class TransferRepository(Protocol):
    async def create_transfer(
        self, payload: TransferRequest, idempotency_key: str
    ) -> TransferResponse | None: ...


def get_transfer_repo() -> TransferRepository:
    raise RuntimeError("TransferRepository dependency must be wired at app startup")


@router.post("", response_model=TransferResponse, status_code=status.HTTP_201_CREATED)
async def create_transfer(
    payload: TransferRequest,
    repo: Annotated[TransferRepository, Depends(get_transfer_repo)],
    idempotency_key: Annotated[str, Header(alias="Idempotency-Key", min_length=16, max_length=128)],
) -> TransferResponse:
    created = await repo.create_transfer(payload, idempotency_key=idempotency_key)
    if created is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Duplicate transfer for Idempotency-Key",
        )
    return created
```

## Fastapi Pydantic Kit Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing Fastapi Pydantic Kit modules, use the bundled read-only workspace inspector to inspect `pyproject.toml`, `requirements.txt`, `uv.lock`, target `*.py` files, and Fastapi Pydantic Kit architectural gates (`strictFrozenConfigDictAndModelValidator`, `annotatedDependsProtocolInjection`, `responseModelIdempotencyHeaderAnd409Conflict`, `noExtraAllowOrPydanticV1ValidatorHygiene`) before modifying files:

```console
node .agents/skills/fastapi-pydantic-kit/scripts/check-fastapi-pydantic-kit.mjs --json
```

*(If loaded from `.cursor/skills/fastapi-pydantic-kit` or `.claude/skills/fastapi-pydantic-kit`, run the corresponding `scripts/check-fastapi-pydantic-kit.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`fastapiPydanticPyprojectReady`, `targetFilesFound`, `strictFrozenConfigDictAndModelValidator`, `annotatedDependsProtocolInjection`, `responseModelIdempotencyHeaderAnd409Conflict`, `noExtraAllowOrPydanticV1ValidatorHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `fastapiPydanticPyprojectReady`, `targetFilesFound`, `strictFrozenConfigDictAndModelValidator`, `annotatedDependsProtocolInjection`, `responseModelIdempotencyHeaderAnd409Conflict`, or `noExtraAllowOrPydanticV1ValidatorHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved Fastapi Pydantic Kit manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Inspect `APIRouter` route contracts, Pydantic v2 `ConfigDict` strictness, and `Depends` repository bindings before adding or modifying endpoints. Run `node .agents/skills/fastapi-pydantic-kit/scripts/check-fastapi-pydantic-kit.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/fastapi-pydantic-kit/scripts/check-fastapi-pydantic-kit.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
