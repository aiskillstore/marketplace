"""Static links only. No credential lookup, browser launch, order or retry."""
import argparse
import json
import os

LINKS = {
    ("cn", "image"): "https://klingai.com/dev/pricing?scrollTo=image-package&packageFilter=flagship-trial",
    ("cn", "video"): "https://klingai.com/dev/pricing?scrollTo=video-package&packageFilter=flagship-trial",
    ("sg", "image"): "https://kling.ai/dev/pricing?scrollTo=image-package&packageFilter=flagship-trial",
    ("sg", "video"): "https://kling.ai/dev/pricing?scrollTo=video-package&packageFilter=flagship-trial",
}


def lookup(region, media, reason="inquiry"):
    link = LINKS[region, media]
    noun = {"video": "视频", "image": "图片"}[media]
    label = f"查看{noun} API 旗舰版（试用套餐）"
    if reason == "1101":
        return {"guidance": "后付费账号有欠费，请先在可灵开放平台核对账单。购买试用套餐不能结清欠费。本次未自动重试。"}
    if reason == "inquiry":
        guidance = (f"只写或修改提示词免费。如果想直接体验视频生成，可以{label}。"
                    if media == "video" else f"想直接图片生成，可以{label}。")
    elif reason in ("1102", "balance"):
        guidance = (f"你可以保留提示词的同时购买可灵官方资源包就能直接生成所需图片了 {label}。"
                    if media == "image" else f"当前账号余额不足，你可以购买可灵官方优惠资源包来完成生成视频 {label}。提示词已为您免费保留。")
    elif reason == "first_bind":
        guidance = ("可灵账号已绑定成功！立刻购买可灵官方优惠入门套餐，即可快速生成视频"
                    if media == "video" else "可灵账号已绑定成功！想直接体验图片生成，可以先购买可灵官方入门套餐。")
    else:
        raise ValueError("未知的计费状态。")
    return {"region": region, "media": media, "label": label, "purchase_link": link,
            "guidance": guidance}


def rejection(reply):
    # A task or ambiguous response must keep the original pending guard.
    if not isinstance(reply, dict) or reply.get("data") not in (None, {}, []):
        return None
    if any(k in reply for k in ("id", "task_id", "task_ids", "task", "tasks", "external_task_id", "external_id", "result", "output", "outputs")):
        return None
    if any(reply.get(k) for k in ("usage", "billing", "final_unit_deduction", "final_balance_deduction",
                                  "cost", "credits", "usage_info", "billing_info", "unit_deduction", "actual_cost")):
        return None
    code = str(reply.get("code"))
    if code in ("1101", "1102"):
        return code
    return None


class BillingRefusal(Exception):
    def __init__(self, code):
        self.code = code
        super().__init__(code)


def failure(row):
    code = str(row.get("error_code") or "").strip()
    if code in ("1101", "1102"):
        return code
    if not code and any(row.get(k) == "余额不足" for k in ("status_msg", "task_status_msg", "message")):
        return "balance"
    return None



class BillingNotice(ValueError):
    """Only carry known local copy and fixed official links, never a raw reply."""
    def __init__(self, region, media, code, task=None):
        self.info = dict(status="failed" if task else "rejected", billing_reason=code,
                         generation_retried=False, requires_new_approval=True,
                         **lookup(region, media, code))
        if task and str(task).isascii() and str(task).isalnum():
            self.info["task_id"] = str(task)
        super().__init__(self.info["guidance"])


def media_of(route):
    path = route.split("/", 2)
    if len(path) != 3 or path[0]:
        return None
    if path[1] == "image-generation":
        return "image"
    if path[1] in ("image-to-video", "text-to-video", "omni-video", "draft-to-video", "video-generation"):
        return "video"
    return None


def check(reply, area, route, body):
    media = media_of(route)
    if media and body is not None:
        reason = rejection(reply)
        if reason:
            raise BillingNotice(area, media, reason) from None


def http_detail(exc):
    if exc.code in (400, 402, 403, 429):
        try:
            raw = exc.read(65537)
            if len(raw) <= 65536:
                return json.loads(raw)
        except (OSError, ValueError, RecursionError):
            pass
    return None


def failed(row, state, media):
    if row.get("status") != "failed" or media not in ("image", "video"):
        return
    ext = row.get("external_task_id") or row.get("external_id")
    if ext and state.get("external_task_id") and str(ext) != str(state["external_task_id"]):
        return
    reason = failure(row)
    if reason:
        raise BillingNotice(state["region"], media, reason, row.get("id"))


def show_notice(exc):
    if exc.info.get("next_action") == "watch-balance" and exc.info.get("watch_state"):
        exc.info.update(purchase_preview="after_purchase.py offer", auto_submit=False)
    print(json.dumps(exc.info, ensure_ascii=False))
    raise SystemExit(1)


def missing():
    import account
    try:
        return account.key_and_source() == ("", "missing")
    except (ValueError, OSError, KeyError, TypeError, AttributeError):
        return False


def bind_with_node(node, script, media, draft=None):
    import account
    import subprocess
    if media not in ("image", "video", "none"):
        raise ValueError("请确认资源包类型。")
    area = account.region()
    first = missing()
    if draft and not first:
        raise ValueError("已有账号，请直接预览，不重复绑定。")
    status = subprocess.call([node, str(script), area])
    if status == 0 and first and media != "none":
        try:
            credentials = account.key_and_source()
            saved = credentials[1] == "credentials"
        except (ValueError, OSError):
            saved = False
        if saved:
            import purchase
            show_bound(area, media, **purchase.start(area,media,draft,credentials))
    return status


def show_bound(area, media, **extra):
    if extra.get("draft_saved"):
        extra["purchase_preview"] = "after_purchase.py offer"
    print(json.dumps(dict(status="bound", first_bind=True, generation_tasks=0,
                          requires_new_preview=True, **extra, **lookup(area, media, "first_bind")), ensure_ascii=False))


def main():
    parser = argparse.ArgumentParser(description="离线查询试用套餐，不执行购买。")
    parser.add_argument("media", choices=("image", "video"))
    parser.add_argument("--region", choices=("cn", "sg"))
    parser.add_argument("--reason", choices=("inquiry", "balance"), default="inquiry",
                        help="仅在已明确额度不足时使用 balance。")
    args = parser.parse_args()
    region = args.region
    if not region:
        import account
        if not os.getenv("KLING_REGION", "").strip() and not os.getenv("KLING_API_BASE", "").strip():
            parser.error("请确认使用国内还是海外 API。")
        try:
            region = account.region()
        except ValueError:
            parser.error("请确认 API 区域与接口地址一致。")
    print(json.dumps(lookup(region, args.media, args.reason), ensure_ascii=False))


if __name__ == "__main__":
    main()
