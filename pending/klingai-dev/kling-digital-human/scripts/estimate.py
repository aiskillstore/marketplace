"""Resource estimates for a sequence of Avatar clips, including optional TTS."""
import re
from decimal import Decimal
from inputs import seconds

RATES = {"std": Decimal("0.4"), "pro": Decimal("0.8")}
TTS = Decimal("0.05")


def speech_duration(text, lang, speed):
    # Planning heuristic only. The receipt supplies actual duration before Avatar.
    words = re.findall(r"[A-Za-z]+(?:['-][A-Za-z]+)*", text)
    rest = re.sub(r"[A-Za-z]+(?:['-][A-Za-z]+)*", "", text)
    chars = sum(c.isalnum() for c in rest)
    pause = len(re.findall(r"[，。！？；,.!?;]", text))
    return round((len(words) / (2.5 if lang == "en" else 2.2) + chars / 4 + pause * .22) / speed, 2)


def quote(durations, mode, tts_count=0, price=None):
    if tts_count < 0:
        raise ValueError("配音次数不能为负数")
    if not durations and not tts_count:
        raise ValueError("请给出视频秒数或配音次数")
    clips = [Decimal(str(seconds(d))) for d in durations]
    cost = sum(clips, Decimal(0)) * RATES[mode]
    total = cost + TTS * tts_count
    result = dict(tts_tasks=tts_count, avatar_tasks=len(clips),
                  planned_tasks=tts_count + len(clips), tts_units=float(TTS * tts_count),
                  avatar_units=round(float(cost), 5), total_units=round(float(total), 5),
                  basis="公开参考，视频按输出秒数计费，以账号实际扣量为准")
    if clips:
        result.update(mode=mode, units_per_second=float(RATES[mode]),
                      clips=[dict(seconds=float(d), units=round(float(d*RATES[mode]),5)) for d in clips])
    if price is not None:
        if not re.fullmatch(r"[0-9]{1,8}(?:\.[0-9]{1,8})?", price) or Decimal(price) <= 0:
            raise ValueError("--cny-per-unit 仅填写账号已核实的每 Unit 人民币价格")
        result.update(cny_per_unit=price, estimated_cny=str((total*Decimal(price)).quantize(Decimal(".01"))))
    return result
