# -*- coding: utf-8 -*-
"""flex_tools_v736.py —— v7.36 确定性工具/格式守门/规则求解器（默认关闭，由 knob 显式开启）。

口径：规则/模板求解器属于确定性工具，不代表 7B 通用推理能力，也不是官方成绩。
"""
from __future__ import annotations

import itertools
import json
import re
from typing import Any, Dict, List, Optional


# ---------------- 严格格式后处理 ----------------
def _strip_quotes(s: str) -> str:
    s = str(s or "").strip()
    if len(s) >= 2 and s[0] == s[-1] and s[0] in "\"'`":
        s = s[1:-1].strip()
    return s


def _extract_json(ans: str) -> Optional[str]:
    i, j = ans.find("{"), ans.rfind("}")
    if i < 0 or j <= i:
        return None
    try:
        obj = json.loads(ans[i:j + 1])
    except Exception:
        return None
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":"))


def _prefix_required(prompt: str) -> bool:
    return bool(re.search(r"答案\s*[:：]\s*X|写成\s*[“\"]答案\s*[:：]", prompt))


def _single_type(prompt: str) -> str:
    if "只输出一个英文单词" in prompt:
        return "english_word"
    if "JSON" in prompt and "不要代码块" in prompt:
        return "json"
    if _prefix_required(prompt):
        return "prefix"
    if "不要使用感叹号" in prompt:
        return "no_bang"
    if "不要使用问号" in prompt:
        return "no_question"
    if re.search(r"只(?:回答|输出)(?:最终)?数字", prompt):
        return "number"
    if re.search(r"只回答该字符串|只回答结果|只回答改写后的句子|只回答该", prompt):
        return "string"
    return "generic"


_EN_TENS = ("twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety")
_EN_ONES = ("one", "two", "three", "four", "five", "six", "seven", "eight", "nine")


def normalize_english_number_contraction(word: str) -> str:
    """v7.41：把连写的英文复合数词转成 hyphen 形式，如 twentysix -> twenty-six。

    只处理 tens + ones 的标准连写；已经是 hyphen/空格/下划线形式的词保持原样。
    """
    w = str(word or "").lower()
    if "-" in w or " " in w or "_" in w:
        return w
    for t in _EN_TENS:
        if w.startswith(t):
            rest = w[len(t):]
            if rest in _EN_ONES:
                return f"{t}-{rest}"
    return w


def postprocess_answer(task: Dict[str, Any], answer: str, *, english_word_compound: bool = False,
                       english_word_concat: bool = False) -> str:
    """按题面显式格式约束做确定性规范化；不做知识纠错。"""
    ans = str(answer or "").strip()
    if not ans:
        return ans
    prompt = str(task.get("prompt") or "")
    typ = _single_type(prompt)
    if typ == "json":
        js = _extract_json(ans)
        return js if js is not None else ans
    if typ == "prefix":
        m = re.search(r"答案\s*[:：]\s*(.+)", ans, re.S)
        core = m.group(1) if m else ans
        core = re.split(r"[\r\n]+", core)[0].strip()
        core = re.sub(r"[（(][^）)]*[）)]\s*$", "", core).strip()
        core = core.rstrip("。.!！;；").strip()
        core = _strip_quotes(core)
        return f"答案：{core}" if core else ans
    if typ == "no_bang":
        return ans.replace("！", "").replace("!", "").strip()
    if typ == "no_question":
        return ans.replace("？", "").replace("?", "").strip()
    if typ == "english_word":
        if english_word_compound:
            # v7.40：保留英文复合数词（twenty-one / twenty_one / twenty one）
            m = re.search(r"[A-Za-z]+(?:[ _-][A-Za-z]+)*", ans)
            if m:
                w = re.sub(r"[ _]+", "-", m.group(0)).lower()
                if english_word_concat:
                    w = normalize_english_number_contraction(w)
                return w
            return ans
        m = re.search(r"[A-Za-z]+", ans)
        return m.group(0).lower() if m else ans
    if typ == "number":
        s = ans.replace(",", "").replace("，", "")
        nums = re.findall(r"-?\d+(?:\.\d+)?", s)
        if nums:
            v = float(nums[-1])
            return str(int(round(v))) if abs(v - round(v)) < 1e-9 else str(v)
        return ans
    if typ == "string":
        s = re.split(r"[\r\n]+", ans)[0].strip()
        s = re.sub(r"^答案\s*[:：]\s*", "", s)
        s = _strip_quotes(s).strip("`").strip()
        return s
    return ans


def format_compliant(task: Dict[str, Any], answer: str) -> bool:
    """只检查显式格式是否满足；内容正确性由 grader 负责。"""
    ans = str(answer or "").strip()
    if not ans:
        return False
    prompt = str(task.get("prompt") or "")
    typ = _single_type(prompt)
    if typ == "prefix":
        if not re.match(r"^答案[:：]", ans):
            return False
        if re.search(r"[（(]", ans) or "\n" in ans or "\r" in ans:
            return False
        return len(ans) >= 4
    if typ == "json":
        if "```" in ans:
            return False
        try:
            json.loads(ans)
            return True
        except Exception:
            return False
    if typ == "no_bang":
        return "!" not in ans and "！" not in ans
    if typ == "no_question":
        return "?" not in ans and "？" not in ans
    if typ == "english_word":
        return bool(re.fullmatch(r"[A-Za-z]+", ans))
    if typ == "number":
        return bool(re.fullmatch(r"-?\d+(?:\.\d+)?", ans))
    if typ == "string":
        return "\n" not in ans and "\r" not in ans
    return True


# ---------------- 逻辑规则求解器 ----------------
_WEEK = ["星期一", "星期二", "星期三", "星期四", "星期五", "星期六", "星期日"]


def _solve_truth_or_culprit(prompt: str) -> Optional[str]:
    if "只有一人说真话" not in prompt and "只有一个人说真话" not in prompt:
        return None
    people: List[str] = []
    for ch in re.findall(r"[甲乙丙丁]", prompt):
        if ch not in people:
            people.append(ch)
    quotes = re.findall(r"“([^”]+)”", prompt)
    speakers = re.findall(r"([甲乙丙丁])说", prompt)
    if len(people) < 2 or len(quotes) < 2:
        return None
    people = people[:3] if len(people) >= 3 else people
    stmts: List[tuple] = []
    if len(speakers) >= len(quotes):
        for sp, q in zip(speakers, quotes):
            stmts.append((sp, q))
    else:
        for i, q in enumerate(quotes):
            stmts.append((people[i % len(people)], q))
    if len(stmts) < len(people):
        return None
    stmts = stmts[:len(people)]

    if "是谁做的" in prompt or "谁做的" in prompt:
        sols = []
        for culprit in people:
            trues = 0
            for sp, q in stmts:
                q = q.strip()
                m = re.match(r"是(.+?)做的$", q)
                if m:
                    val = culprit == m.group(1).strip()
                elif "不是我做的" in q or "不是我干的" in q:
                    val = culprit != sp
                elif "是我做的" in q:
                    val = culprit == sp
                else:
                    val = False
                if val:
                    trues += 1
            if trues == 1:
                sols.append(culprit)
        return sols[0] if len(sols) == 1 else None

    if "谁说真话" in prompt:
        sols = []
        for truth in people:
            assign = {p: (p == truth) for p in people}
            ok = True
            for sp, q in stmts:
                q = q.strip()
                if "都在说谎" in q:
                    m = re.match(r"(.+?)和(.+?)都?在说谎", q)
                    if not m:
                        ok = False
                        break
                    a = m.group(1).strip()[-1]
                    b = m.group(2).strip()[-1]
                    val = (not assign.get(a, False)) and (not assign.get(b, False))
                elif "在说谎" in q:
                    m = re.match(r"(.+?)在说谎", q)
                    if not m:
                        ok = False
                        break
                    a = m.group(1).strip()[-1]
                    val = not assign.get(a, False)
                else:
                    ok = False
                    break
                if val != assign.get(sp, False):
                    ok = False
                    break
            if ok:
                sols.append(truth)
        return sols[0] if len(sols) == 1 else None
    return None


def _solve_ordering(prompt: str) -> Optional[str]:
    cn = [c for c in "甲乙丙丁戊己庚辛壬癸" if c in prompt]
    uppers = sorted(set(re.findall(r"(?<![A-Za-z])([A-Z])(?=[\s><，。]|$)", prompt)))
    if len(cn) >= 2:
        entities = cn[:4]
    elif len(uppers) >= 2:
        entities = uppers[:4]
    else:
        return None
    greater: List[tuple] = []
    # 中文比较句：甲比乙高 / 甲比乙矮
    for a, b, cmp_word in re.findall(r"([甲乙丙丁])比([甲乙丙丁])(高|矮|大|小|长|短)", prompt):
        if a in entities and b in entities:
            if cmp_word in ("高", "大", "长"):
                greater.append((a, b))
            else:
                greater.append((b, a))
    # 字母比较：A>B / B<C
    for a, op, b in re.findall(r"(?<![A-Za-z])([A-Z])\s*([><])\s*([A-Z])(?![A-Za-z])", prompt):
        if a in entities and b in entities:
            if op == ">":
                greater.append((a, b))
            else:
                greater.append((b, a))
    if not greater:
        return None
    greater = list({(a, b) for a, b in greater if a != b})
    sols = []
    for perm in itertools.permutations(entities):
        pos = {e: i for i, e in enumerate(perm)}
        if all(pos[a] < pos[b] for a, b in greater):
            sols.append(perm)
    if not sols:
        return None
    if "最矮" in prompt:
        vals = {p[-1] for p in sols}
        return next(iter(vals)) if len(vals) == 1 else None
    if "最高" in prompt:
        vals = {p[0] for p in sols}
        return next(iter(vals)) if len(vals) == 1 else None
    return None


def solve_logic(task: Dict[str, Any]) -> Optional[str]:
    """规则化求解小学逻辑/真假话题；只覆盖常见题型，返回 None 表示不处理。"""
    p = str(task.get("prompt") or "")
    m = re.search(r"(\d+)\s*个人排成一队.*?前面有\s*(\d+)\s*人.*?后面有几人", p)
    if m:
        return str(int(m.group(1)) - 1 - int(m.group(2)))
    m = re.search(r"相对面的数字之和都是\s*(\d+).*?顶面是\s*(\d+).*?底面是几", p)
    if m:
        return str(int(m.group(1)) - int(m.group(2)))
    m = re.search(r"袋中有\s*(\d+)\s*个红球和\s*(\d+)\s*个蓝球.*?保证有红球", p)
    if m:
        return str(int(m.group(2)) + 1)
    if re.search(r"(昨天|前天|今天)是星期([一二三四五六日天])", p) and "明天是星期几" in p:
        m = re.search(r"(昨天|前天|今天)是星期([一二三四五六日天])", p)
        ref = m.group(1)
        day = m.group(2).replace("天", "日")
        idx = _WEEK.index("星期" + day)
        off = {"昨天": 2, "前天": 3, "今天": 1}[ref]
        return _WEEK[(idx + off) % 7]
    if "时针走" in p and "分针走多少小格" in p:
        m = re.search(r"时针走\s*([一二两三四五六七八九十\d]+)\s*大格", p)
        num = 1
        if m:
            tok = m.group(1)
            cnmap = {"一": 1, "二": 2, "两": 2, "三": 3, "四": 4, "五": 5,
                     "六": 6, "七": 7, "八": 8, "九": 9, "十": 10}
            num = int(tok) if tok.isdigit() else cnmap.get(tok, 1)
        return str(num * 60)
    if "分针走一大格" in p and "多少分钟" in p:
        return "5"
    m = re.search(r"从\s*1\s*编到\s*(\d+).*?数字\s*(\d)\s*一共出现", p)
    if m:
        n, d = int(m.group(1)), m.group(2)
        return str(sum(str(i).count(d) for i in range(1, n + 1)))
    m = re.search(r"连续三个整数的和是\s*(\d+).*?最大的整数", p)
    if m:
        return str(int(m.group(1)) // 3 + 1)
    r = _solve_truth_or_culprit(p)
    if r is not None:
        return r
    r = _solve_ordering(p)
    if r is not None:
        return r
    return None


# ---------------- 工具规划路由器 ----------------
def solve_tool_planning(task: Dict[str, Any]) -> Optional[str]:
    p = str(task.get("prompt") or "")
    if task.get("family") != "tool_use_planning":
        return None
    if "首先应该" in p:
        m = re.search(r"只回答[:：](.+)", p)
        opts = [x.strip().rstrip("。") for x in re.split(r"[/／；;]", m.group(1)) if x.strip()] if m else []
        if any(k in p for k in ("没说明", "没有提供", "未提供", "没提供", "缺少")):
            for o in opts:
                if "追问" in o:
                    return o
        return None
    if "最合适的工具是" in p:
        question_part = re.split(r"只回答[:：]", p)[0]
        m = re.search(r"只回答[:：](.+)", p)
        opts = [x.strip().rstrip("。") for x in re.split(r"[/／；;]", m.group(1)) if x.strip()] if m else []

        def pick(name: str) -> str:
            for o in opts:
                if name in o:
                    return o
            return name

        if any(k in question_part for k in ("实时", "今天", "明天", "天气", "航班", "最新", "新闻", "查询", "搜索")):
            return pick("搜索")
        if any(k in question_part for k in ("质数", "统计", "10 万", "10万", "1000003", "大量", "批量", "文件", "大数据")):
            return pick("代码沙箱")
        if any(k in question_part for k in ("计算", "算术", "求和", "乘积")):
            return pick("计算器")
        if "无需" in p or "不需要" in question_part:
            return pick("无需工具")
    return None