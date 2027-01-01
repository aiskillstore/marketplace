# -*- coding: utf-8 -*-
"""回归测试：train_v7_multitask_qlora.precompute_item 在汉字 byte-fallback offset 重叠样本上不误报。"""
import json
from pathlib import Path

import pytest
from transformers import AutoTokenizer

from distill.train_v7_multitask_qlora import precompute_item

ROOT = Path(__file__).resolve().parents[1]
BASE = Path(r"D:\AI模型\Qwen3-8B")


@pytest.mark.skipif(not BASE.exists(), reason="local Qwen3-8B base model missing")
def test_precompute_item_byte_fallback_overlap_and_tenths():
    tok = AutoTokenizer.from_pretrained(str(BASE), trust_remote_code=False, local_files_only=True)
    digit_ids = [tok.encode(str(d), add_special_tokens=False)[0] for d in range(10)]
    p1 = ROOT / "experiments" / "out" / "v40" / "p1" / "train" / "v7a_train.jsonl"
    rec = None
    for line in p1.read_text(encoding="utf-8").splitlines():
        x = json.loads(line)
        if x.get("id") == "v7a_new_0779_v7_cb_sr_089":
            rec = x
            break
    if rec is None:
        pytest.skip("specific P1 fixture record not present")
    # 旧断言确实失败（证实测试样本覆盖 byte-fallback 重叠）
    t_str = rec["target"]
    enc = tok(t_str, add_special_tokens=False, return_offsets_mapping=True)
    assert "".join(t_str[s:e] for s, e in enc["offset_mapping"]) != t_str

    it = precompute_item(rec, tok, 768, digit_ids)
    p_text = tok.apply_chat_template(
        [{"role": "system", "content": rec["system"]}, {"role": "user", "content": rec["user"]}],
        tokenize=False, add_generation_prompt=True, enable_thinking=False)
    p_len = len(tok(p_text, add_special_tokens=False)["input_ids"])
    labels = it["labels"]
    # Brier 位置对应的标签 token 必须是十分位数字
    assert labels[it["lp_ans"]] in digit_ids
    assert labels[it["lp_rt"]] in digit_ids
    assert it["lp_ans"] >= p_len and it["lp_rt"] >= p_len
    assert max(it["weights"][p_len:]) == 1.5 and min(it["weights"][p_len:]) >= 1.0
    assert len(it["input_ids"]) <= 768
