# -*- coding: utf-8 -*-
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from xiaoyuan_brain.flex_tools_v736 import postprocess_answer
from xiaoyuan_brain.local_format_tool import postprocess_answer as pp_local
from xiaoyuan_brain.flex_runtime import devarargs_candidates


def test_v741_english_concat_norm():
    t = {"prompt": "新格式题二：请只输出一个英文单词，表示数字 26。"}
    assert postprocess_answer(t, "twentysix", english_word_compound=True, english_word_concat=False) == "twentysix"
    assert postprocess_answer(t, "twentysix", english_word_compound=True, english_word_concat=True) == "twenty-six"
    assert pp_local(t, "sixtythree", unicode_norm=False, english_word_compound=True,
                    english_word_concat=True) == "sixty-three"
    assert pp_local(t, "twenty-six", unicode_norm=False, english_word_compound=True,
                    english_word_concat=True) == "twenty-six"


def test_v741_devarargs_candidates():
    code = "```python\ndef v10_min_plus_max(*nums):\n    return min(nums) + max(nums)\n```"
    cands = devarargs_candidates(code)
    assert len(cands) == 1
    assert "def v10_min_plus_max(nums):" in cands[0]
    assert devarargs_candidates("def f(a, b):\n    return a + b\n") == []
    assert devarargs_candidates("def f(*args, **kw):\n    return 1\n") == []
