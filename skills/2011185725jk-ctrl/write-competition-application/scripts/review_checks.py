"""Cross-check local evidence, review questions and manual sign-off. No network access."""
from __future__ import annotations

import csv
import hashlib
import json
import re
import unicodedata
from collections import Counter
from pathlib import Path
from urllib.parse import urlsplit

DONE = {"done", "verified", "confirmed", "complete", "已满足", "已核验", "已完成"}
NA = {"not_applicable", "n/a", "不适用", "无需"}
YES = {"1", "true", "yes", "y", "是", "必填", "强制"}
NO = {"0", "false", "no", "n", "否", "选填", "可选"}


def normalized(text):
    return re.sub(r"[\s\u200b-\u200f\ufeff]", "", unicodedata.normalize("NFKC", text)).casefold()


def load_json(path, default):
    if not path:
        return default
    data = json.loads(path.read_text(encoding="utf-8-sig"))
    if not isinstance(data, dict):
        raise ValueError(f"{path.name} 应为 JSON 对象")
    return data


def read_rows(path, required):
    if not path:
        return []
    with path.open(encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        missing = set(required.split()) - set(reader.fieldnames or [])
        if missing:
            raise ValueError(f"{path.name} 缺列 {sorted(missing)}")
        rows = []
        for row in reader:
            if None in row or None in row.values():
                raise ValueError(f"{path.name} 第 {reader.line_num} 行列数不符，请检查逗号和引号")
            rows.append({k: v.strip() for k, v in row.items()})
        return rows


def list_field(obj, name):
    value = obj.get(name, [])
    if not isinstance(value, list):
        raise ValueError(f"{name} 必须是数组")
    return value


def clean_strings(obj, name):
    values = list_field(obj, name)
    if any(not isinstance(v, str) or not v.strip() for v in values):
        raise ValueError(f"{name} 需要非空字符串数组")
    return [v.strip() for v in values]


def fingerprint(paths):
    digest = hashlib.sha256()
    for label, path in sorted(paths.items()):
        if path and path.is_file():
            digest.update(label.encode())
            contents = hashlib.sha256()
            with path.open("rb") as stream:
                for chunk in iter(lambda: stream.read(1024 * 1024), b""):
                    contents.update(chunk)
            digest.update(contents.digest())
    return digest.hexdigest()


def check_facts(path, errors, warnings, blockers, metrics, files):
    facts = list_field(load_json(path, {}), "facts")
    if not facts:
        blockers.append("未提供有效事实台账")
    statuses = {}
    for index, fact in enumerate(facts, 1):
        fid = fact.get("id", "").strip()
        status = fact.get("status")
        if not fid or fid in statuses:
            errors.append(f"第 {index} 条事实 ID 缺失或重复：{fid}")
            continue
        statuses[fid] = status
        if not fact.get("statement", "").strip():
            errors.append(f"事实 {fid} 缺表述")
        if status not in {"verified", "estimated", "user_provided"}:
            errors.append(f"事实 {fid} 状态未解决或无效：{status}")
        elif status == "estimated":
            warnings.append(f"{fid} 是估算，请核对正文中的假设和计算过程")
            if not fact.get("assumptions"):
                blockers.append(f"{fid} 缺估算假设 assumptions")
        elif status == "user_provided":
            warnings.append(f"{fid} 仅团队提供，核对表述及证明要求")
        else:
            urls = clean_strings(fact, "source_urls")
            local = clean_strings(fact, "evidence_files")
            if not urls and not local:
                errors.append(f"事实 {fid} 标为 verified 但没有来源")
            for url in urls:
                parts = urlsplit(url)
                if parts.scheme not in {"http", "https"} or not parts.hostname:
                    errors.append(f"{fid} 来源网址无效")
            for ref in local:
                relative = Path(ref.split("#", 1)[0])
                if relative.anchor or ".." in relative.parts:
                    errors.append(f"{fid} 证据请使用工作区相对路径")
                    continue
                evidence = path.parent / relative
                if not evidence.resolve().is_relative_to(path.parent.resolve()):
                    errors.append(f"{fid} 证据路径超出工作区")
                    continue
                if not evidence.is_file() or not evidence.stat().st_size:
                    errors.append(f"{fid} 证据文件缺失或为空：{ref}")
                else:
                    files[f"evidence:{evidence.resolve()}"] = evidence
    metrics["fact_status_counts"] = dict(Counter(statuses.values()))
    return statuses


def check_rules(path, errors, blockers, metrics):
    rows = read_rows(path, "id item mandatory status")
    metrics["requirements_rows"] = len(rows)
    seen = set()
    mandatory_count = 0
    for row in rows:
        rid = row["id"]
        if not rid or rid in seen or not row["item"]:
            errors.append(f"规则 ID 重复或缺 ID/名称：{rid}")
        seen.add(rid)
        flag = row["mandatory"].lower()
        status = row["status"].lower()
        if flag not in YES | NO:
            errors.append(f"{rid} 必填标志无法识别")
        if flag in YES:
            if status in NA:
                if not row.get("notes"):
                    blockers.append(f"{rid} 需说明不适用原因")
                continue
            mandatory_count += 1
            if status not in DONE:
                errors.append(f"强制规则未核验：{rid} {row['item']}")
            if not row.get("source_locator") or not row.get("requirement"):
                blockers.append(f"{rid} 缺要求原意或来源定位")
    if not mandatory_count:
        blockers.append("缺少适用的强制规则记录")


def check_links(rows, statuses, errors, label):
    refs = [s for s in re.split(r"[,，;；、\s]+", rows["evidence_ids"]) if s]
    if not refs:
        errors.append(f"{label} 缺证据 ID")
    for fid in refs:
        if fid not in statuses:
            errors.append(f"{label} 引用了不存在的事实 {fid}")
    return refs


def check_map(path, statuses, errors, blockers, metrics):
    rows = read_rows(path, "id basis criterion points source_locator section claim evidence_ids challenge decision")
    metrics["review_rows"] = len(rows)
    if not rows:
        blockers.append("缺少评审问题与正文的对照记录")
    seen = set()
    for row in rows:
        key = row["id"]
        if not key or key in seen:
            errors.append(f"评审项 ID 为空或重复：{key}")
        seen.add(key)
        if row["basis"] not in {"official", "diagnostic"}:
            errors.append(f"{key} 未区分官方评分与内部诊断")
        if row["basis"] == "diagnostic" and row["points"]:
            errors.append(f"{key} 内部诊断不得填官方分值")
        for name in ("criterion", "source_locator", "section", "claim", "challenge"):
            if not row[name]:
                blockers.append(f"{key} 缺 {name}")
        if row["decision"] not in {"supported", "narrowed"}:
            blockers.append(f"{key} 尚未处理评审疑问")
        refs = check_links(row, statuses, errors, key)
        if row["decision"] == "supported" and not any(statuses.get(r) == "verified" for r in refs):
            blockers.append(f"{key} 缺直接核验证据，请补证或收窄结论")


def check_portal(path, forbidden, pending, errors, metrics):
    counts = []
    for entry in list_field(load_json(path, {}), "fields"):
        label, limit, text = entry["label"], entry["max_chars"], entry["text"]
        if not label.strip() or type(limit) is not int or limit <= 0 or not isinstance(text, str):
            raise ValueError("网报字段须提供名称、正整数字符上限和文本")
        counts.append({"label": label, "actual": len(text), "limit": limit})
        if not text.strip() or len(text) > limit or pending.search(text) or "{{" in text:
            errors.append(f"网报字段 {label} 为空、残留占位或超限（{len(text)}/{limit}）")
        if any(normalized(term) in normalized(text) for term in forbidden):
            errors.append(f"网报字段 {label} 命中禁用词")
    metrics["portal_fields"] = counts


def check_reviews(path, files, errors, blockers, metrics):
    review = load_json(path, {})
    for key in ("content_review", "numeric_consistency_review", "policy_compliance_review", "visual_review"):
        if review.get(key) == "failed":
            errors.append(f"{key} 复核失败")
        elif review.get(key) != "passed":
            blockers.append(f"{key} 尚未通过复核")
    current = fingerprint(files)
    metrics["review_fingerprint"] = current
    if review.get("review_fingerprint") != current:
        blockers.append("缺少当前文件版本的复核记录，检查后更新 review_fingerprint")
