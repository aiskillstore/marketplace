"""v7.23 P3 单测：PACT t2 两次独立抽取的统一判定规则。"""
import sys
from pathlib import Path

ROOT = Path(r"D:\小袁asi本地小脑系统工程")
sys.path.insert(0, str(ROOT / "experiments"))
import v723_pact_t2_dual_extract as m  # noqa: E402


def test_combine_two_rules():
    assert m.combine_two("option_a", "option_a") == ("option_a", "both_agree")
    assert m.combine_two("option_a", "option_b") == (None, "both_disagree")
    assert m.combine_two("option_a", None) == ("option_a", "only_first_valid")
    assert m.combine_two(None, "option_b") == ("option_b", "only_second_valid")
    assert m.combine_two(None, None) == (None, "both_unclear")