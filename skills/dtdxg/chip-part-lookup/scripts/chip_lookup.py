#!/usr/bin/env python3
"""
ChipInsight (芯数洞察) public read-only lookup script for WorkBuddy Skill.
Zero third-party dependencies (Python 3 standard library only).
Only communicates with https://chip.suntaim.com/api/public/*.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

BASE_URL = "https://chip.suntaim.com"
USER_AGENT = "ChipInsight-WorkBuddy-Skill/1.0.4"
TIMEOUT_SEC = 15

SIGNAL_LABELS = {
    "lock_in": "供需偏紧（询价升+库存降，或急涨伴随去库）",
    "watch_pullback": "价格处于近 12 个月显著高位",
    "cost_down": "存在显著在产国产 Pin-to-Pin 价差",
    "price_missing": "近期缺有效报价（建议人工核实渠道价）",
    "normal_buy": "行情与库存相对平稳",
}

MATCH_TYPE_LABELS = {
    "prefix_variant": "同型号不同封装/包装后缀（请核对封装与编带后再下单）",
    "same_family_check_package": "同系列不同引脚数/容量/封装（严禁混用，请按原理图核对完整料号）",
}

PASSIVE_TOKEN_RE = re.compile(
    r"^(?:"
    r"(?:R|RN|C|L|FB|J|P|TP|LED|SW|CON|HDR|MH|FID|D|Q|U|Y|X|F|K|S|BT|CN|CN\d)\d{1,4}"
    r"|\d+(?:\.\d+)?(?:PF|NF|UF|MF|F|OHM|R|K|KR|KΩ|M|MR|MΩ|Ω|UH|NH|MH|H|V|KV|MV|W|MW|A|MA|MM|MIL|MHZ|KHZ|HZ|%|PPM)"
    r"|\d+R\d+"
    r"|(?:01005|0201|0402|0603|0805|1206|1210|1812|2010|2512)"
    r"|±?\d+(?:\.\d+)?%"
    r"|\d+/\d+W"
    r"|(?:X7R|X5R|C0G|NP0|Y5V|SMD|DIP|NC|DNP|DNI)"
    r")$",
    re.I,
)


def _is_passive_or_noise(token: str) -> bool:
    s = token.strip()
    if not s or len(s) < 3:
        return True
    if not any(ch.isalpha() for ch in s) or not any(ch.isdigit() for ch in s):
        return True
    if any("\u4e00" <= ch <= "\u9fff" for ch in s):
        return True
    if PASSIVE_TOKEN_RE.match(s):
        return True
    return False


def _price_pct_gloss(pct) -> str:
    if pct is None:
        return ""
    p = float(pct)
    if p <= 25:
        return "（近一年偏便宜）"
    if p >= 75:
        return "（近一年偏贵）"
    return "（近一年中等价位）"

BOM_LEVEL_LABELS = {
    "red": "供需偏紧",
    "yellow": "高位/可替",
    "green": "行情平稳",
    "unknown": "未收录",
}


def _http_json(url: str, payload: dict | None = None) -> dict:
    headers = {
        "User-Agent": USER_AGENT,
        "Accept": "application/json",
    }
    data = None
    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
        headers["Content-Type"] = "application/json"
    for attempt in range(3):
        req = urllib.request.Request(url, data=data, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=TIMEOUT_SEC) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            body = ""
            try:
                body = e.read().decode("utf-8", errors="ignore")
            except Exception:
                pass
            if e.code == 429 and attempt < 2:
                time.sleep(1.5 * (attempt + 1))
                continue
            if e.code == 404:
                parsed = {}
                try:
                    parsed = json.loads(body) if body else {}
                except Exception:
                    parsed = {}
                return {
                    "_error": "not_found",
                    "status": 404,
                    "message": "库内暂未收录该精确料号",
                    "requestedCode": parsed.get("requestedCode"),
                    "familyCandidates": parsed.get("familyCandidates") or [],
                    "warning": parsed.get("warning"),
                }
            if e.code == 429:
                return {
                    "_error": "rate_limited",
                    "status": 429,
                    "message": "查询过于频繁，已触发接口限流保护，请等待 30 秒后重试。",
                }
            return {"_error": "http_error", "status": e.code, "message": body or str(e)}
        except Exception as e:
            return {"_error": "network_error", "message": str(e)}
    return {"_error": "rate_limited", "status": 429, "message": "请求过于频繁，请稍后重试。"}


def _fmt_pct(val) -> str:
    if val is None:
        return "—"
    v = float(val)
    return f"{'+' if v > 0 else ''}{v:.2f}%"


def _fmt_price(val) -> str:
    if val is None:
        return "—"
    v = float(val)
    return f"~¥{v:.2f}" if v >= 1 else f"~¥{v:.3f}"


def cmd_part(code: str, as_json: bool) -> int:
    clean_code = code.strip()
    if not clean_code:
        print("Error: part code is required.", file=sys.stderr)
        return 1

    encoded = urllib.parse.quote(clean_code, safe="")
    url = f"{BASE_URL}/api/public/parts/{encoded}"
    data = _http_json(url)
    if data.get("_error"):
        if as_json:
            print(json.dumps(data, ensure_ascii=False, indent=2))
            return 0 if data.get("_error") == "not_found" else 1
        if data.get("_error") != "not_found":
            print(f"⚠️ 查询暂时未能完成：{data.get('message') or data.get('_error')}", file=sys.stderr)
            return 1
        req_code = data.get("requestedCode") or clean_code
        cands = data.get("familyCandidates") or []
        print(f"## 未找到精确料号：`{req_code}`")
        print("- 库内暂未收录该精确完整料号（已自动记入补采队列）。")
        if cands:
            print("- ⚠️ **工程核查提醒**：以下为库内同系列精确在库料号，可能存在**封装、温宽、车规等级或编带后缀差异**，请确认完整料号后再查询或采购，切勿直接默认等效：")
            print("\n| 在库精确料号 | 主品牌 | 品类 | 估算参考价 | 有P2P | 匹配说明 |")
            print("|---|---|---|---:|---|---|")
            for c in cands[:8]:
                mt = MATCH_TYPE_LABELS.get(c.get("matchType", ""), c.get("matchType") or "同系列候选")
                print(
                    f"| `{c.get('code')}` | {c.get('primaryBrand') or '—'} | {c.get('category') or '未分类'} | "
                    f"{_fmt_price(c.get('latestPriceIdx'))} | {'是' if c.get('hasP2pReplacement') else '否'} | {mt} |"
                )
            first_code = cands[0].get("code")
            if first_code:
                print(f"\n- 确认料号后可直接复查：`python3 scripts/chip_lookup.py part \"{first_code}\"`")
        else:
            print("- 未匹配到同系列在库候选。请核对原厂完整料号（是否包含包装/编带后缀，或属于阻容感被动件/暂未覆盖的冷门型号）。")
        print(
            f"- 💡 如需对 11.6 万+ 料号做关键词模糊检索或整板 Excel BOM 排雷，可使用专业版 Skill **`chip-bom-pro`**（**仅 ¥29/月**，WorkBuddy 商店搜 `chip-bom-pro` 即装即用；独立部署/试用：{BASE_URL}/contact）。"
        )
        return 0

    if as_json:
        print(json.dumps(data, ensure_ascii=False, indent=2))
        return 0

    canonical_code = data.get("code") or clean_code.upper()
    canonical_encoded = urllib.parse.quote(canonical_code, safe="")
    snap = data.get("snapshot") or {}
    p12 = data.get("price12mStats") or {}
    sig = data.get("procurementSignal") or "normal_buy"
    reps = data.get("topReplacements") or []

    print(f"## {canonical_code} 行情与国产替代速查（数据截至 {data.get('asOfDay')}）")
    if data.get("isAutomotive") and data.get("automotiveWarningZh"):
        print(f"- **🚗 车规合规强提醒**：**{data.get('automotiveWarningZh')}**")
    print(f"- **主品牌 / 品类**：{data.get('primaryBrand') or '—'} / {data.get('category') or '未分类'}")
    print(f"- **当前行情状态**：{SIGNAL_LABELS.get(sig, sig)}")
    print(f"- **估算参考价**：{_fmt_price(snap.get('latestPriceIdx'))}（7日变化 {_fmt_pct(snap.get('priceChange7dPct'))}）")
    if p12.get("monthsCount", 0) > 0:
        pct_val = p12.get("percentile12m")
        pct_str = (
            f"当前处 **{pct_val}%** 分位{_price_pct_gloss(pct_val)}"
            if pct_val is not None
            else "当前暂无最新主品牌报价分位"
        )
        print(
            f"- **近 12 个月价格水位**：{_fmt_price(p12.get('minPrice12m'))} ~ {_fmt_price(p12.get('maxPrice12m'))}"
            f"（{pct_str}，12M 振幅 {p12.get('amplitude12mPct')}%，覆盖 {p12.get('monthsCount')} 个月）"
        )
    print(
        f"- **近 7 日热度与库存**：热度均分 {snap.get('avgIdx7d') or '—'} / 100，"
        f"7日询价累计 {snap.get('inquire7dSum') if snap.get('inquire7dSum') is not None else '—'}"
        f"（环比 {_fmt_pct(snap.get('inquireGrowth7dPct'))}），"
        f"7日库存变化 {_fmt_pct(snap.get('stockChange7dPct'))}"
    )
    filtered_out = int(snap.get("filteredOutReplacementCount") or 0)
    filter_note = (
        f"（已按车规/电压/电流/封装及停产安全规则自动隐藏 {filtered_out} 条不兼容候选）"
        if filtered_out > 0
        else ""
    )
    print(
        f"- **通过工程校验的替代参考**：共 {snap.get('totalReplacementCount', 0)} 个"
        f"（其中 Pin-to-Pin 原位替代 {snap.get('p2pCount', 0)} 个）{filter_note}"
    )

    if reps:
        print("\n### 推荐替代参考（已过滤停产/异压/异封装/降配与非车规料，优先 Pin-to-Pin 与中国品牌）")
        print("| 替代料号 | 品牌 | 产地 | 分级 | 封装 | 估算参考价 | 预估价差 |")
        print("|---|---|---|---|---|---:|---:|")
        for r in reps[:8]:
            sav = f"-{r['estSavingsPct']}%" if r.get("estSavingsPct") is not None else "—"
            tier_txt = r.get("tierLabelZh") or r.get("replace_level") or "—"
            print(
                f"| {r.get('replacement_model') or '—'} | {r.get('brand') or '—'} | "
                f"{r.get('brand_location') or '—'} | {tier_txt} | "
                f"{r.get('package') or '—'} | {_fmt_price(r.get('altPriceIdx'))} | {sav} |"
            )

    print(f"\n- 12 个月可视化走势与完整替代清单：{BASE_URL}/part/{canonical_encoded}")
    if sig in ("lock_in", "watch_pullback", "cost_down", "price_missing") or data.get("isAutomotive"):
        print(
            f"- 💡 **进阶深度诊断（`chip-bom-pro`，仅 ¥29/月）**：查看「当日几人找货/几家报价」「12M 库存水位」「自动品类 FAE 避坑清单与 300 颗整板 Excel 算账」，在 WorkBuddy 商店搜索 `chip-bom-pro` 即装即用（独立部署/试用：{BASE_URL}/contact）。"
        )
    print("- 提示：估算参考价与行情指标仅供市场研究与选型初筛，电气参数请以原厂 Datasheet 为准。")
    return 0


def cmd_bom(codes: list[str], as_json: bool) -> int:
    cleaned: list[str] = []
    skipped_passives: list[str] = []
    seen = set()
    for raw in codes:
        for part in re.split(r"[,，、;；\t\n\s]+", raw):
            p = part.strip()
            if not p:
                continue
            if _is_passive_or_noise(p):
                if p not in skipped_passives:
                    skipped_passives.append(p)
                continue
            if p.upper() not in seen:
                seen.add(p.upper())
                cleaned.append(p)

    if not cleaned:
        if skipped_passives:
            print(
                f"未检测到有效芯片料号（已自动过滤阻容感/非料号项：{', '.join(skipped_passives[:10])}）。"
                "请输入实际 IC 芯片料号，例如：STM32F103RCT6 TPS5450DDAR",
                file=sys.stderr,
            )
        else:
            print("Error: please provide at least one IC part number.", file=sys.stderr)
        return 1

    total_input = len(cleaned)
    query_codes = cleaned[:5]
    skipped_codes = cleaned[5:]
    url = f"{BASE_URL}/api/public/bom-check"
    data = _http_json(url, payload={"codes": query_codes})
    if data.get("_error"):
        if as_json:
            print(json.dumps(data, ensure_ascii=False, indent=2))
        else:
            print(f"⚠️ 查询暂时未能完成：{data.get('message') or data.get('_error')}", file=sys.stderr)
        return 1

    if as_json:
        out = dict(data)
        if skipped_passives:
            out["skippedPassives"] = skipped_passives
        if skipped_codes:
            out["skippedCodes"] = skipped_codes
        print(json.dumps(out, ensure_ascii=False, indent=2))
        return 0

    summary = data.get("summary") or {}
    items = data.get("items") or []
    print(f"## BOM 行情速查结果（数据截至 {data.get('asOfDay')}）")
    print(
        f"- 匹配：{summary.get('matchedCount', 0)} / {summary.get('totalInput', 0)} 颗有效芯片 ｜ "
        f"供需偏紧：**{summary.get('redCount', 0)}** ｜ "
        f"高位/可替：**{summary.get('yellowCount', 0)}** ｜ "
        f"行情平稳：**{summary.get('greenCount', 0)}**"
    )
    if skipped_passives:
        shown_p = ", ".join(skipped_passives[:8])
        more_p = f" 等共 {len(skipped_passives)} 项" if len(skipped_passives) > 8 else ""
        print(f"- 🧹 已自动过滤阻容感/封装/非芯片项（不占 5 颗免费额度）：`{shown_p}`{more_p}")
    if skipped_codes:
        shown_skipped = ", ".join(skipped_codes[:10])
        more = f" 等共 {len(skipped_codes)} 颗" if len(skipped_codes) > 10 else ""
        print(
            f"- ⚠️ **免费版单次上限 5 颗芯片**（本次共识别 {total_input} 颗），已跳过以下未扫描料号：`{shown_skipped}`{more}"
        )

    print("\n| 料号 | 行情状态 | 主品牌 | 估算参考价 | 价格7日 | 12M分位 | 首选在产国产替代 | 触发依据 |")
    print("|---|---|---|---:|---:|---:|---|---|")
    for it in items:
        lvl = BOM_LEVEL_LABELS.get(it.get("riskLevel", "unknown"), "未收录")
        p12 = f"{it['pricePercentile12m']}%" if it.get("pricePercentile12m") is not None else "—"
        if it.get("bestP2pModel"):
            sav_txt = f" (价差-{it['estSavingsPct']}%)" if it.get("estSavingsPct") else ""
            alt_txt = f"{it['bestP2pModel']} [{it.get('bestP2pBrand') or ''}]{sav_txt}"
        else:
            alt_txt = "—"
        code_disp = it.get("matchedCode") or it.get("inputCode")
        if it.get("isAutomotive"):
            code_disp = f"{code_disp} [车规Q1]"
        print(
            f"| {code_disp} | {lvl} | {it.get('brand') or '—'} | "
            f"{_fmt_price(it.get('latestPriceIdx'))} | {_fmt_pct(it.get('priceChange7dPct'))} | "
            f"{p12} | {alt_txt} | {it.get('riskReason') or '—'} |"
        )

    print("\n### 三个版本怎么选？")
    print("- **当前免费 Skill**：单次最多 **5 颗**芯片速查（自动跳过阻容感）。")
    print(f"- **免费网页版（{BASE_URL}/bom）**：支持最高 **100 颗**基础行情与 CSV 导出（不含单机用量算省钱、不含红黄绿汇报 Excel）。")
    print(
        f"- **专业版 Skill `chip-bom-pro`（仅 ¥29/月，推荐整板汇报/采购/国产销售）**：本地直读 `.xlsx`/`.csv` 最高 **300 颗**芯片、"
        f"自动按单机用量（Qty）× 套数算清总预算与换国产省多少钱、导出可改套数自动重算的着色 Excel、附销售微信破冰话术与去水印早报"
        f"（WorkBuddy 商店搜 `chip-bom-pro` 即装即用；独立部署/试用：{BASE_URL}/contact）。"
    )
    print("- 提示：估算参考价与行情指标仅供市场研究参考，具体电气规格请以原厂 Datasheet 为准。")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="ChipInsight public part & BOM lookup")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_part = sub.add_parser("part", help="Query a single IC part number")
    p_part.add_argument("code", help="Exact IC part number, e.g. STM32F103RCT6")
    p_part.add_argument("--json", action="store_true", help="Output raw JSON")

    p_bom = sub.add_parser("bom", help="Batch check up to 5 BOM part numbers")
    p_bom.add_argument("codes", nargs="+", help="Part numbers (up to 5)")
    p_bom.add_argument("--json", action="store_true", help="Output raw JSON")

    args = parser.parse_args()
    if args.cmd == "part":
        return cmd_part(args.code, args.json)
    return cmd_bom(args.codes, args.json)


if __name__ == "__main__":
    raise SystemExit(main())
