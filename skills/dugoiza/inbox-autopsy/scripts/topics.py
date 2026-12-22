"""Offline thematic neighbours for the packed Studio message directory."""
import base64
import math
import re
from collections import defaultdict
from pathlib import Path

STOP = set("""about after also best could email from have hello here into just mail message more please regards reply some that them then there these they this thanks with would your
было были будет будут ваше ваши если есть еще здравствуйте который можно наши наше письмо после привет просто спасибо тема только этом этот""".split())
WORDS = re.compile(r"[^\W\d_][^\W_]{2,}", re.UNICODE)
ENDING = re.compile(r"(иями|ами|ями|ого|его|ому|ему|ах|ях|ов|ей|ам|ям|ой|ый|ые|ая|ую|ых|ом|а|у|ы|и|е)$")


def terms(text):
    result = {}
    for word in WORDS.findall(text.casefold().replace("ё", "е")):
        if word in STOP:
            continue
        stem = word
        if len(word) >= 5:
            stem = ENDING.sub("", word) if re.search("[а-я]", word) else word.removesuffix("s")
        if len(stem) >= 3:
            result.setdefault(stem, word)
    return result


def eligible(model):
    records = base64.b64decode(model["index"])
    for i, (_, subject, snippet, _) in enumerate(model["letters"]):
        if records[16*i+13] & 16 or records[16*i+14] & 66:
            continue
        if terms(subject + " " + snippet):
            yield i, subject, snippet


def term_links(model):
    docs = {}
    postings = defaultdict(list)
    for i, subject, snippet in eligible(model):
        title = terms(subject)
        words = {**terms(snippet), **title}
        docs[i] = (words, title)
        for word in words:
            postings[word].append(i)
    cap = min(48, max(4, len(docs)//8))
    links = []
    for i, (words, title) in docs.items():
        shared = defaultdict(list)
        for word in words:
            matches = postings[word]
            if 1 < len(matches) <= cap:
                for j in matches:
                    if j < i:
                        shared[j].append(word)
        candidates = []
        for j, common in shared.items():
            other_title = docs[j][1]
            salient = [w for w in common if w in title or w in other_title]
            if len(common) < 2 or (not salient and len(common) < 3):
                continue
            if not salient:
                salient = common
            score = sum(math.log1p(len(docs)/len(postings[w])) for w in common)
            ranked = sorted(salient, key=lambda w: (len(postings[w]), w))
            label = "Тема: " + " · ".join(words[w] for w in ranked[:3])
            candidates.append((score, j, label))
        for _, j, label in sorted(candidates, reverse=True)[:2]:
            links.append([j, i, label[:80], "terms"])
    return links


def model_links(model, path):
    """Approximate cosine neighbours using bounded random-projection buckets."""
    path = Path(path).resolve(strict=True)
    if not path.is_dir():
        raise ValueError("Expected a local sentence-transformers model directory")
    try:
        from sentence_transformers import SentenceTransformer
    except (ImportError, RuntimeError, OSError) as exc:
        raise RuntimeError("Local model requires a working sentence-transformers installation") from exc
    encoder = SentenceTransformer(str(path), local_files_only=True, trust_remote_code=False)
    rows = list(eligible(model))
    if len(rows) < 2:
        return []
    vectors = encoder.encode([f"{s}. {t}" for _, s, t in rows], normalize_embeddings=True,
                             convert_to_numpy=True, show_progress_bar=False)
    return embedding_links(rows, vectors)


def embedding_links(rows, vectors):
    import numpy as np
    planes = np.random.default_rng(42).standard_normal((vectors.shape[1], 48)).astype("float32")
    signatures = np.packbits((vectors @ planes) >= 0, axis=1)
    buckets = defaultdict(list)
    links = []
    for n, (i, subject, snippet) in enumerate(rows):
        candidates = set(range(n)) if len(rows) <= 128 else set()
        for key in enumerate(signatures[n]):
            bucket = buckets[key]
            candidates.update(bucket)
            bucket.append(n)
            if len(bucket) > 24:
                bucket.pop(0)
        if candidates:
            ids = sorted(candidates)
            scores = vectors[ids] @ vectors[n]
            for k in scores.argsort()[-2:][::-1]:
                if scores[k] >= 0.73:
                    links.append([rows[ids[k]][0], i, "По смыслу: " + (subject or snippet)[:64], "model"])
    return links


def overlay(model, links):
    pairs = {tuple(row[:2]): row for row in model.get("topics", [])}
    for a,b,label,method in links:
        if (a,b) not in pairs or pairs[a,b][3] != "agent":
            pairs[a,b] = [a,b,label,method]
    model["topics"] = list(pairs.values())


def apply_agent(model, supplied):
    allowed = {i for i, _, _ in eligible(model)}
    raw = base64.b64decode(model["index"])
    ids = {raw[16*i:16*i+8][::-1].hex(): i for i in allowed}
    if not isinstance(supplied, list):
        raise ValueError("topics must be a JSON array")
    links = []
    for entry in supplied:
        if not isinstance(entry, dict):
            continue
        a, b = (ids.get(str(entry.get(k, "")).lower()) for k in ("a", "b"))
        topic = entry.get("topic")
        if a is None or b is None or a == b or not isinstance(topic, str) or not topic.strip():
            continue
        links.append([min(a,b), max(a,b), " ".join(topic.split())[:80], "agent"])
    overlay(model, links)
