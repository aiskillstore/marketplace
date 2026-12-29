#!/usr/bin/env python3
"""Collect the countable facts about a local repository, for a project dossier.

Usage: python scan_repo.py <path-to-repo> [--json]

Reports languages by file count and lines, test files and test-function count,
CI workflows, dependency manifests and key dependencies, release tags, git
commit span and authors, README size, licence, and technology mentions in the
README that never appear in code (a quick claim-check hint, not a verdict).
Read-only: it never modifies the repository.
"""
import argparse, json, re, subprocess, sys
from collections import Counter
from pathlib import Path

SKIP = {".git", "node_modules", ".venv", "venv", "env", "__pycache__", "dist", "build", ".next", ".tox",
        ".mypy_cache", ".pytest_cache", "target", ".idea", ".vscode", "site-packages", "coverage"}
LANG = {".py": "Python", ".ts": "TypeScript", ".tsx": "TypeScript", ".js": "JavaScript", ".jsx": "JavaScript",
        ".go": "Go", ".rs": "Rust", ".java": "Java", ".kt": "Kotlin", ".cpp": "C++", ".cc": "C++", ".c": "C",
        ".cs": "C#", ".rb": "Ruby", ".php": "PHP", ".swift": "Swift", ".dart": "Dart", ".ipynb": "Notebook",
        ".html": "HTML", ".css": "CSS", ".sql": "SQL", ".sh": "Shell"}
TECH = ["react", "vue", "angular", "svelte", "next.js", "node", "express", "nestjs", "spring", "rails", "laravel",
        ".net", "graphql", "grpc", "aws", "gcp", "azure", "snowflake", "bigquery", "spark", "airflow", "dbt", "kafka",
        "tableau", "power bi", "scikit-learn", "xgboost", "pandas", "numpy", "flutter", "react native", "swiftui",
        "unity", "unreal", "postgresql", "mysql", "sqlite", "elasticsearch", "rabbitmq", "stripe", "firebase", "supabase",
        "redis", "postgres", "mongodb", "qdrant", "faiss", "pinecone", "chromadb", "weaviate", "pgvector",
        "langgraph", "langchain", "llamaindex", "autogen", "crewai", "openai", "anthropic", "gemini", "ollama",
        "vllm", "fastapi", "flask", "django", "websocket", "webrtc", "twilio", "deepgram", "whisper", "elevenlabs",
        "livekit", "pipecat", "docker", "kubernetes", "terraform", "pytorch", "tensorflow", "transformers",
        "langfuse", "langsmith", "litellm", "playwright", "mcp", "celery"]


def git(path, *args):
    try:
        return subprocess.run(["git", "-C", str(path), *args], capture_output=True, text=True, timeout=30).stdout.strip()
    except Exception:
        return ""


try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("path")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    root = Path(a.path).resolve()
    if not root.is_dir():
        sys.exit(f"not a folder: {root}")

    files, langs, lines = [], Counter(), Counter()
    for p in root.rglob("*"):
        if any(part in SKIP for part in p.relative_to(root).parts) or not p.is_file():
            continue
        files.append(p)
        lang = LANG.get(p.suffix.lower())
        if lang:
            langs[lang] += 1
            try:
                if p.stat().st_size < 2_000_000:
                    lines[lang] += sum(1 for _ in p.open(encoding="utf-8", errors="ignore"))
            except Exception:
                pass

    rel = [f.relative_to(root).as_posix() for f in files]
    test_files = [r for r in rel if re.search(r"(^|/)(tests?|__tests__|spec)/|(_test|\.test|\.spec|test_)[^/]*\.(py|ts|tsx|js|go|rs)$", r)]
    test_funcs = 0
    for r in test_files:
        try:
            t = (root / r).read_text(encoding="utf-8", errors="ignore")
        except Exception:
            continue
        test_funcs += len(re.findall(r"(?m)^\s*(async\s+)?def\s+test_|^\s*(it|test)\s*\(|#\[test\]|func\s+Test", t))

    ci = [r for r in rel if r.startswith(".github/workflows/") or r in (".gitlab-ci.yml", ".circleci/config.yml", "azure-pipelines.yml")]
    manifests = [r for r in rel if Path(r).name in ("pyproject.toml", "requirements.txt", "setup.py", "package.json",
                                                    "Cargo.toml", "go.mod", "Pipfile", "environment.yml", "Dockerfile",
                                                    "docker-compose.yml", "compose.yaml")]
    deps = set()
    for m in manifests:
        try:
            t = (root / m).read_text(encoding="utf-8", errors="ignore").lower()
        except Exception:
            continue
        deps.update(x for x in TECH if x in t)

    code_text = ""
    for f in files:
        if f.suffix.lower() in LANG and f.suffix.lower() not in (".html", ".css") and f.stat().st_size < 500_000:
            try:
                code_text += f.read_text(encoding="utf-8", errors="ignore").lower() + "\n"
            except Exception:
                pass
    readme = next((root / r for r in rel if Path(r).name.lower().startswith("readme") and "/" not in r), None)
    readme_text = readme.read_text(encoding="utf-8", errors="ignore").lower() if readme else ""
    readme_tech = [x for x in TECH if x in readme_text]
    readme_only = [x for x in readme_tech if x not in code_text and x not in deps]
    declared_unused = [x for x in sorted(deps) if x not in code_text and x not in ("docker", "kubernetes", "terraform")]

    licence = next((r for r in rel if Path(r).name.lower().startswith(("license", "licence")) and "/" not in r), None)
    out = {
        "path": str(root),
        "files": len(files),
        "languages_by_files": dict(langs.most_common()),
        "lines_by_language": dict(lines.most_common()),
        "test_files": len(test_files),
        "test_functions": test_funcs,
        "ci_configs": ci,
        "manifests": manifests,
        "tech_in_manifests": sorted(deps),
        "tech_in_readme": readme_tech,
        "readme_mentions_not_found_in_code": readme_only,
        "declared_in_manifests_but_not_used_in_code": declared_unused,
        "readme_words": len(readme_text.split()),
        "licence": licence,
        "git": {
            "commits": git(root, "rev-list", "--count", "HEAD"),
            "first_commit": git(root, "log", "--reverse", "--format=%ad", "--date=short").split("\n")[0] if git(root, "rev-parse", "HEAD") else "",
            "last_commit": git(root, "log", "-1", "--format=%ad", "--date=short"),
            "authors": git(root, "shortlog", "-sne", "HEAD").splitlines()[:10],
            "tags": git(root, "tag", "--sort=-creatordate").splitlines()[:10],
            "remote": git(root, "remote", "get-url", "origin"),
        },
    }
    if a.json:
        print(json.dumps(out, indent=2))
        return
    print(f"repo: {out['path']}  ({out['files']} files)")
    print("languages (files):", ", ".join(f"{k} {v}" for k, v in out["languages_by_files"].items()) or "-")
    print("lines:", ", ".join(f"{k} {v}" for k, v in out["lines_by_language"].items()) or "-")
    print(f"tests: {out['test_files']} files, ~{out['test_functions']} test functions")
    print("CI:", ", ".join(ci) or "none")
    print("manifests:", ", ".join(manifests) or "none")
    print("tech in manifests:", ", ".join(out["tech_in_manifests"]) or "-")
    if readme_only:
        print("README mentions with no trace in code or manifests (check before claiming):", ", ".join(readme_only))
    if declared_unused:
        print("declared in manifests but never referenced in code (check before claiming):", ", ".join(declared_unused))
    g = out["git"]
    if g["commits"]:
        print(f"git: {g['commits']} commits, {g['first_commit']} -> {g['last_commit']}, remote {g['remote'] or '-'}")
        print("authors:", "; ".join(g["authors"]))
        if g["tags"]:
            print("tags:", ", ".join(g["tags"]))
    print("licence:", licence or "none")


if __name__ == "__main__":
    main()
