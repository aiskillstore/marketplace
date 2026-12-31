#!/usr/bin/env python3
"""Local, editable study-abroad task lists. Python 3.9+, standard library."""
import csv
import json
import os
from datetime import date, datetime, timezone
from pathlib import Path
import re
import sys
import tempfile
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from _language import Parser, configure, tr


if __name__ == "__main__":
    configure(tracker=True)


ASSETS = Path(__file__).resolve().parents[1] / "assets"
FIELDS = tr(
    ["事项", "负责人", "状态", "官方截止", "截止时区", "行动日", "依据", "核对日", "完成凭据", "下一步"],
    ["Task", "Owner", "Status", "Official deadline", "Time zone", "Action date", "Source", "Checked", "Completion evidence", "Next action"],
)
STEPS = tr(
    ["环节", "本地版", "门户草稿", "已提交版", "状态", "证据", "核对日", "下一步"],
    ["Step", "Local version", "Portal draft", "Submitted version", "Status", "Evidence", "Checked", "Next action"],
)
ACTIVE = set(tr(
    ["待核", "待办", "进行中", "等待", "受阻"],
    ["Unverified", "To do", "In progress", "Waiting", "Blocked"],
))
CLOSED = set(tr(
    ["完成", "不适用", "取消"],
    ["Done", "Not applicable", "Cancelled"],
))
FINAL_STEPS = tr({"已提交", "已收齐", "已撤回"}, {"Submitted", "Received", "Withdrawn"})
OPEN_STEPS = tr({"未开放", "未开始", "已解锁", "草稿", "草稿已保存"},
                {"Not open", "Not started", "Unlocked", "Draft", "Draft saved"})
TRACKS = tr(
    {
        "研究型": "核对导师预同意、招生与研究计划要求",
        "岗位制": "核对岗位招募、聘用条件和学籍申请的关系",
        "授课型": "核对先修学分、课程开放和职业目标",
        "本科": "核对课程组合、校方报告、活动及补充题",
        "交换": "核对校内提名、接收校和学分转换",
        "暑研": "核对接收方、经费、项目时间和成果要求",
        "短期项目": "核对活动档期、届时资格、差旅垫付、食宿及报销条件",
        "研究资助": "核对主表、专项和导师分表的开放顺序与资助条件",
        "其他": "明确特定申请渠道与评估方式",
    },
    {
        "research": "Check supervisor consent, recruiting and proposal requirements",
        "position": "Verify the relationship between the job, contract and enrollment",
        "taught": "Check prerequisites, available modules and career fit",
        "undergraduate": "Verify coursework, school reports, activities and supplements",
        "exchange": "Verify home nomination, host acceptance and credit transfer",
        "summer": "Check the host, funding, dates and required outputs",
        "short": "Verify dates, eligibility, travel advances, room, board and reimbursement",
        "fellowship": "Check the main application, award and mentor forms and when each opens",
        "other": "Identify the application route and selection process",
    },
)
TASK, OWNER, STATUS, DUE, ZONE, ACTION, SOURCE, CHECKED, PROOF, NEXT = FIELDS
UNVERIFIED = tr("待核", "Unverified")
PROFILE = tr("申请档案.md", "applicant-profile.md")
PROGRAMS = tr("项目", "programs")
SETTINGS = tr("设置.json", "settings.json")
LOCAL_ZONE = tr("本地时区", "timezone")
SHARED_TASKS = tr("共用任务.csv", "shared-tasks.csv")
CARD = tr("项目卡.md", "program-card.md")
TASKS = tr("任务.csv", "tasks.csv")
STEP_FILE = tr("环节.csv", "steps.csv")
UNSCHEDULED = tr("待排行动日", "Set an action date")
EMPTY_EVIDENCE = {"", "-", "—", "无", "暂无", "待核", "待补", "待确认", "n/a", "tbd",
                  "none", "unknown", "unverified", "missing", "pending"}
BOARD = tr("进度总览.md", "board.md")
MARKER = "<!-- study-abroad:generated-board-v1 -->"
UTC = timezone.utc


def canonical_status(value, choices):
    """Normalize known labels only. Preserve unfamiliar portal wording for review."""
    return next((s for s in choices if s.casefold() == value.casefold()), value)


def zone(name):
    if not isinstance(name, str) or ("/" not in name and name not in {"UTC", "GMT"}):
        raise ValueError(tr(
            "请核实地区时区名，例如 America/New_York，避免缩写歧义",
            "Use an IANA zone such as America/New_York to avoid ambiguous abbreviations",
        ))
    try:
        return ZoneInfo(name)
    except (ValueError, ZoneInfoNotFoundError):
        raise ValueError(tr(
            f"无法识别时区 {name}，请核实 IANA 时区名和系统时区库",
            f"Unknown time zone {name}. Check the IANA name and local time zone database.",
        )) from None


def parse_day(value):
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        raise ValueError(tr("请写为 YYYY-MM-DD", "Use YYYY-MM-DD"))
    return date.fromisoformat(value)


def write_tasks(path, tasks):
    with path.open("x", encoding="utf-8-sig", newline="") as f:
        out = csv.DictWriter(f, fieldnames=FIELDS)
        out.writeheader()
        for item in tasks:
            out.writerow({TASK: item, STATUS: UNVERIFIED})


def setup(args):
    root = args.root
    zone(args.tz)
    if root.exists() and (not root.is_dir() or any(root.iterdir())):
        raise ValueError(tr(
            "目标非空，未覆盖。已有档案请使用 board，新档案请指定空目录",
            "Directory is not empty. Use board for existing records or choose an empty folder.",
        ))
    profile = (ASSETS / PROFILE).read_text(encoding="utf-8")
    root.mkdir(parents=True, exist_ok=True, mode=0o700)
    (root / PROGRAMS).mkdir(mode=0o700)
    (root / PROFILE).write_text(profile, encoding="utf-8")
    (root / SETTINGS).write_text(json.dumps({LOCAL_ZONE: args.tz}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    write_tasks(root / SHARED_TASKS, [
        tr("确认申请目标和资金底线", "Confirm your goals and minimum funding"), tr("核实成绩、语言和送分准备", "Check grades, language tests and score delivery"),
        tr("整理经历证据与可复用材料", "Collect evidence and reusable documents"), tr("核实推荐人意向和可用时间", "Confirm referee consent and availability"),
    ])


def add_project(args):
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_-]{0,63}", args.code):
        raise ValueError(tr(
            "代号用英文字母或数字开头，可含短横线和下划线，至多 64 位",
            "Use up to 64 letters, digits, hyphens or underscores, starting with a letter or digit.",
        ))
    if not args.name.strip() or len(args.name.splitlines()) != 1:
        raise ValueError(tr("项目名称须为一行非空文字", "Program name must be one nonempty line"))
    parent = args.root / PROGRAMS
    if any(p.name.casefold() == args.code.casefold() for p in parent.iterdir()):
        raise ValueError(tr("代号已存在，未覆盖", "Program ID already exists. Nothing was overwritten."))
    card = (ASSETS / CARD).read_text(encoding="utf-8")
    card = card.replace("{{ID}}", args.code).replace("{{TRACK}}", args.track).replace("{{NAME}}", args.name.strip())
    folder = parent / args.code
    folder.mkdir(mode=0o700)
    (folder / CARD).write_text(card, encoding="utf-8")
    write_tasks(folder / TASKS, [
        tr(
            "核实当季资格、轮次与申请入口",
            "Check eligibility, rounds and application links for the current cycle",
        ), TRACKS[args.track],
        tr("核实提名和资助截止", "Check nomination and funding deadlines"), tr("核实各材料题目、限制和协助规则", "Check prompts, limits and assistance rules"),
        tr(
            "核实推荐、认证及送达要求",
            "Verify references, certification and delivery requirements",
        ), tr("申请递交", "Submit the application"), tr("核实回执与收件", "Confirm receipt and matching of all materials"),
    ])


def deadline(raw, name, local, now):
    """Return local instant, display text, passed-instant flag and warnings."""
    if not raw:
        return None, "—", False, []
    stamp = (raw + " " + name).strip()
    try:
        parse_day(raw[:10])
        if len(raw) == 10:
            if name:
                zone(name)
            return None, stamp, False, [tr("只有日期，核实具体时间", "Date only. Verify the time") + ("" if name else tr("和时区", " and time zone"))]
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}", raw):
            raise ValueError(tr("使用 YYYY-MM-DD 或 YYYY-MM-DD HH:MM", "Use YYYY-MM-DD or YYYY-MM-DD HH:MM"))
        wall = datetime.fromisoformat(raw)
        if not name:
            return None, stamp, False, [tr("官方截止缺时区", "Official deadline has no time zone")]
        source = zone(name)
        # Never silently pick one side of a daylight-saving gap or overlap.
        options = {wall.replace(tzinfo=source, fold=i).astimezone(UTC) for i in (0, 1)}
        valid = [x for x in options if x.astimezone(source).replace(tzinfo=None) == wall]
        if len(valid) != 1:
            return None, stamp, False, [tr(
                "夏令时切换导致该时刻不存在或重复，请核实原文",
                "Ambiguous or nonexistent local time at a daylight saving transition. Check the source.",
            )]
        instant = valid[0]
        here = instant.astimezone(local)
        return here, f"{stamp} → {here:%Y-%m-%d %H:%M %z}", instant <= now.astimezone(UTC), []
    except (ValueError, OverflowError) as exc:
        return None, stamp, False, [tr(f"官方截止待核（{exc}）", f"Verify the official deadline ({exc})")]


def cell(value):
    return " ".join(str(value).split()).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("|", r"\|")


def start_steps(root, code):
    folder = root / PROGRAMS / code
    if (not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_-]{0,63}", code)
            or folder.is_symlink() or not (folder / CARD).is_file()):
        raise ValueError(tr("请先确认已有项目和代号", "Confirm the existing program ID before adding steps"))
    with (folder / STEP_FILE).open("x", encoding="utf-8-sig", newline="") as f:
        csv.writer(f).writerow(STEPS)


def read_steps(folder):
    """Only report what each individual form says. Separate draft and live versions."""
    path = folder / STEP_FILE
    if not path.exists():
        return
    with path.open(encoding="utf-8-sig", newline="") as f:
        source = csv.DictReader(f)
        if sorted(source.fieldnames or []) != sorted(STEPS):
            raise ValueError(tr(f"{path} 环节表头需修复", f"Repair the steps header in {path}"))
        for row in source:
            if None in row or None in row.values():
                raise ValueError(tr(
                    f"{path} 第 {source.line_num} 行列数不符",
                    f"Wrong column count in {path} on line {source.line_num}",
                ))
            step, local, draft, live, state, proof, checked, todo = (row[k].strip() for k in STEPS)
            if not any([step, local, draft, live, state, proof, checked, todo]):
                continue
            warnings = []
            if checked:
                try:
                    parse_day(checked)
                except ValueError:
                    warnings.append(tr("核对日格式错误", "Invalid verification date"))
                    checked = ""
            state = canonical_status(state, FINAL_STEPS | OPEN_STEPS)
            if state in FINAL_STEPS or live:
                if not checked or proof.casefold() in EMPTY_EVIDENCE:
                    warnings.append(tr("补实际回执或核对日", "Add a receipt or verification date"))
                    state = UNVERIFIED
            if live and draft and draft != live:
                warnings.append(tr(
                    "门户有不同草稿，核是否需重提",
                    "The portal draft differs. Check whether resubmission is required.",
                ))
            if local and local not in (draft, live):
                warnings.append(tr("本地稿未与门户对应", "Local version differs from the portal record"))
            if not live and state in OPEN_STEPS:
                warnings.append(tr("此环节无提交记录", "No submission recorded for this step"))
            if state == tr("已撤回", "Withdrawn") and live:
                warnings.append(tr("已提交版仅作历史留档", "Submitted version retained for history only"))
            summary = [folder.name, step or tr("环节待核", "Unknown step"), local, draft, live,
                       state or UNVERIFIED, checked, todo, " · ".join(warnings)]
            yield "| " + " | ".join(cell(x) or "—" for x in summary) + " |"


def read_tasks(path, code, local, now):
    today = now.date()
    with path.open(encoding="utf-8-sig", newline="") as f:
        source = csv.DictReader(f)
        if not source.fieldnames or sorted(source.fieldnames) != sorted(FIELDS):
            raise ValueError(tr(
                f"{path} 表头与模板不一致，请修复后再生成总览",
                f"Repair the header in {path} to match the template before rebuilding the board",
            ))
        for row in source:
            if None in row or None in row.values():
                raise ValueError(tr(
                    f"{path} 第 {source.line_num} 行列数不符，请检查逗号与引号",
                    f"Wrong column count in {path} on line {source.line_num}. Check commas and quotes.",
                ))
            r = {k: v.strip() for k, v in row.items()}
            if not any(r.values()):
                continue
            label = r[TASK] or tr(f"第 {source.line_num} 行缺事项", f"Missing task on line {source.line_num}")
            warnings = []
            state = canonical_status(r[STATUS], ACTIVE | CLOSED)
            if state in CLOSED:
                if r[PROOF].casefold() not in EMPTY_EVIDENCE:
                    yield None
                    continue
                warnings.append(tr(
                    "缺完成凭据或关闭理由，保留在待核清单",
                    "Missing completion evidence or closure reason. Still open for review.",
                ))
                state = UNVERIFIED
            elif state not in ACTIVE:
                warnings.append(tr("状态待核", "Check status"))
            here, display, passed, issues = deadline(r[DUE], r[ZONE], local, now)
            due = here.date() if here else None
            warnings.extend(issues)
            if r[DUE] and (not r[SOURCE] or not r[CHECKED]):
                warnings.append(tr("补截止依据及核对日", "Add deadline source and verification date"))
            for key in [CHECKED, ACTION]:
                if r[key]:
                    try:
                        parse_day(r[key])
                    except ValueError:
                        warnings.append(tr(f"{key}格式错误", f"Invalid format for {key}"))
                        r[key] = ""
            act = parse_day(r[ACTION]) if r[ACTION] else None
            if passed:
                warnings.append(tr("所列截止已过，先查实际状态", "Deadline has passed. Check actual status."))
            elif due == today:
                warnings.append(tr("本地今天截止", "Due today in local time"))
            if act and due and act > due:
                warnings.append(tr("行动日晚于截止", "Action date falls after the deadline"))
            if act and act < today:
                warnings.append(tr("行动日已过", "Action date has passed"))
            if not act and not due:
                warnings.append(UNSCHEDULED)
            if state == tr("受阻", "Blocked"):
                warnings.append(tr("受阻", "Blocked"))
            first = min((x for x in [act, due] if x), default=date.max)
            key = (first, not passed, here.timestamp() if here else float("inf"), code, source.line_num)
            columns = [code, label, state or UNVERIFIED, r[OWNER] or tr("待定", "Unassigned"), r[ACTION] or "—",
                       display, r[NEXT] or "—", " · ".join(warnings) or "—"]
            upcoming = here if not passed else None
            yield key, "| " + " | ".join(cell(v) for v in columns) + " |", warnings, label, upcoming


def make_board(root, local, now):
    target = root / BOARD
    if target.is_symlink() or (target.exists() and not target.read_text(encoding="utf-8").startswith(MARKER)):
        raise ValueError(tr(
            "总览文件名被占用，未覆盖自有文件",
            "An unrelated file or link occupies the board path. Nothing was overwritten.",
        ))
    rows, issues, links, dates = [], [], [], []
    steps = []
    closed = 0
    tables = [(tr("共用", "Shared"), root / SHARED_TASKS)]
    for p in sorted((root / PROGRAMS).iterdir()):
        if not p.is_dir() or p.name.startswith("."):
            continue
        if p.is_symlink() or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_-]{0,63}", p.name):
            raise ValueError(tr(f"请检查项目目录 {p.name}", f"Check program folder {p.name}"))
        title = (p / CARD).read_text(encoding="utf-8").partition("\n")[0].lstrip("# ")
        links.append(tr(
            f"- [{cell(title)}](项目/{p.name}/项目卡.md) · [任务](项目/{p.name}/任务.csv)",
            f"- [{cell(title)}](programs/{p.name}/program-card.md) · [Tasks](programs/{p.name}/tasks.csv)",
        ))
        tables.append((p.name, p / TASKS))
        steps.extend(read_steps(p))
    for code, path in tables:
        for item in read_tasks(path, code, local, now):
            if item is None:
                closed += 1
                continue
            key, line, warnings, label, upcoming = item
            rows.append((key, line))
            if upcoming:
                dates.append((upcoming.astimezone(UTC),
                              f"- **{upcoming:%Y-%m-%d %H:%M %z}**  {cell(code)} · {cell(label)}"))
            important = [x for x in warnings if x != UNSCHEDULED]
            if important:
                issues.append(f"- **{cell(code)}** {cell(label)} — {cell(' · '.join(important))}")
    header = [
        MARKER, tr("# 申请进度总览", "# Application board"), "",
        tr(
            f"生成于 {now:%Y-%m-%d %H:%M %z}（{local.key}）。{len(rows)} 项待跟进，{closed} 项已关闭。",
            f"Updated {now:%Y-%m-%d %H:%M %z} ({local.key}). {len(rows)} open, {closed} closed.",
        ),
        tr(
            "此页由本地任务表生成。更新原表后重新生成。未核实的日期、时区或凭据请对照项目卡确认。",
            "Generated from local task tables. Update the tables and rebuild. Verify dates, time zones and receipts on the program card.",
        ), "",
        tr(
            "[申请档案](申请档案.md) · [共用任务](共用任务.csv)",
            "[Applicant profile](applicant-profile.md) · [Shared tasks](shared-tasks.csv)",
        ), "", *links, "",
    ]
    if dates:
        header += [tr("## 最近的截止时间", "## Upcoming deadlines"), "", tr(
            "仅列时间和时区明确的未结事项，以下均为本地时间。",
            "Only open tasks with known times and zones appear here. All times are local.",
        ), "",
                   *[line for _, line in sorted(dates)[:5]], ""]
    if issues:
        header += [tr("## 先核对", "## Verify first"), "", *issues, ""]
    if steps:
        header += [tr("## 各入口最后核实的状态", "## Last verified status by form"), "", tr(
            "按环节独立记录。核对日、回执和是否需要重新提交以相应入口为准。",
            "Track each form independently. Check dates, receipts and resubmission requirements in the relevant portal.",
        ), "",
                   tr(
                       "| 项目 | 环节 | 本地版 | 门户草稿 | 已提交版 | 状态 | 核对日 | 下一步 | 提示 |",
                       "| Program | Step | Local version | Portal draft | Submitted version | Status | Checked | Next action | Flags |",
                   ),
                   "|---|---|---|---|---|---|---|---|---|", *steps, ""]
    header += [tr("## 行动顺序", "## Action order"), "", tr(
        "按行动日和可换算的截止日中较早者排列。箭头后为本地时间。仅给日期或时区不明时不推定截止时刻。",
        "Sorted by the earlier of the action date and converted deadline. The arrow points to local time. No time is inferred for date-only or unzoned entries.",
    ), "",
               tr(
                   "| 项目 | 事项 | 状态 | 负责人 | 行动日 | 官方截止 → 本地 | 下一步 | 提示 |",
                   "| Program | Task | Status | Owner | Action date | Official deadline → local | Next action | Flags |",
               ),
               "|---|---|---|---|---|---|---|---|"]
    result = "\n".join(header + [x[1] for x in sorted(rows)]) + "\n"
    with tempfile.NamedTemporaryFile("w", dir=root, encoding="utf-8", delete=False) as out:
        out.write(result)
    os.replace(out.name, target)
    print(tr(
        f"{target}  待跟进 {len(rows)} 项，重点提示 {len(issues)} 项，已关闭 {closed} 项",
        f"{target}  {len(rows)} open, {len(issues)} flagged, {closed} closed",
    ))


def main():
    parser = Parser(description=tr("本地申请档案、任务和进度管理。需要 Python 3.9 或以上版本。", __doc__))
    subs = parser.add_subparsers(dest="cmd", required=True)
    init = subs.add_parser("init", help=tr(
        "在空目录建立申请档案",
        "Create an application workspace in an empty directory",
    ))
    init.add_argument("root", type=Path)
    init.add_argument("--tz", required=True, help=tr("申请人本地 IANA 时区名", "Applicant’s local IANA time zone"))
    add = subs.add_parser("add", help=tr("为项目新建独立档案和任务表", "Create a program card and task table"))
    add.add_argument("root", type=Path)
    add.add_argument("code", help=tr("项目代号", "Program ID"))
    add.add_argument("--name", required=True, help=tr("学校、项目和入学季", "Institution, program and intake"))
    add.add_argument("--track", choices=TRACKS, required=True, help=tr("申请类别", "Application track"))
    steps = subs.add_parser("steps", help=tr(
        "为已有项目创建独立的主表与分表记录，不覆盖原表",
        "Create a tracker for main and supplementary forms without overwriting earlier records",
    ))
    steps.add_argument("root", type=Path)
    steps.add_argument("code", help=tr("已有项目代号", "Existing program ID"))
    board = subs.add_parser("board", help=tr("仅从本地记录重建进度总览", "Rebuild the board from local records"))
    board.add_argument("root", type=Path)
    args = parser.parse_args()
    if args.cmd == "init":
        setup(args)
    cfg = json.loads((args.root / SETTINGS).read_text(encoding="utf-8"))
    local = zone(cfg[LOCAL_ZONE])
    if args.cmd == "add":
        add_project(args)
    if args.cmd == "steps":
        start_steps(args.root, args.code)
    make_board(args.root, local, datetime.now(local))


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, KeyError, TypeError, csv.Error) as exc:
        print(tr(f"未完成，请检查档案或参数。{exc}", f"Check the workspace or arguments. {exc}"), file=sys.stderr)
        sys.exit(2)
