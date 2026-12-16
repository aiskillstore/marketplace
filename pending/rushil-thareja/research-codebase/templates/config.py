"""Project settings: paths, pinned model revisions, prices, thresholds and seeds, in one place."""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

from dotenv import dotenv_values

REPO_ROOT = Path(__file__).resolve().parents[3]  # src/<pkg>/common/config.py -> repo


@dataclass(frozen=True)
class Settings:
    """Settings shared by every package; nothing else hard-codes paths, models or numbers."""

    data_dir: Path = field(default=REPO_ROOT / "data")
    # Slurm sets a unique output directory for each submitted job.
    job_dir: Path | None = field(
        default_factory=lambda: Path(os.environ["RUN_DIR"]).resolve() if os.getenv("RUN_DIR") else None
    )
    # Embedding model, pinned to a revision so cached vectors stay valid.
    embedding_model: str = "<org/model>"
    embedding_revision: str = "<commit hash>"
    # Chat model for labels; provider pinned so price and behaviour repeat. Checked <date>.
    chat_model: str = "<provider/model-version>"
    chat_provider: str = "<provider>"
    chat_usd_per_m: tuple[float, float] = (0.0, 0.0)  # input, output; checked <date>
    # Thresholds: say why each value (which run picked it).
    route_threshold: float = 0.35  # from <run folder>
    seed: int = 20260101


def _secrets() -> dict[str, str]:
    """Read keys from .env (then the environment), mapped to the names SDKs expect."""
    env = {**dotenv_values(REPO_ROOT / ".env"), **os.environ}
    return {"OPENAI_API_KEY": env.get("OPENAI", ""), "OPENROUTER_API_KEY": env.get("OPENROUTER", "")}


def api_key(name: str) -> str:
    """Return one API key; never print or log it."""
    key = _secrets().get(name, "")
    if not key:
        raise KeyError(f"{name} is not set in .env")
    return key


settings = Settings()
