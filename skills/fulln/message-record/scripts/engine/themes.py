"""Shared report theme catalogue for online and local renderers."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

ChatType = Literal["direct", "group"]


class ChatTypeMismatch(ValueError):
    """The supplied records do not match the conversation type of the template."""


@dataclass(frozen=True)
class Theme:
    label: str
    chat_type: ChatType
    palette: str
    description: str = ""

    def check_speakers(self, count: int) -> None:
        if self.chat_type == "direct" and count > 2:
            raise ChatTypeMismatch("该年份有超过两位发言人，请选择一对一私聊记录或改用群聊模板")


THEMES = {
    "pixel": Theme("像素风群聊天", "group", "", "像素翻页年报，回看群聊热词、活跃日历和年度时刻。"),
    "cyberpunk": Theme("赛博朋克风私聊模板", "direct", "", "深黑与霓虹微光，回顾两个人的月度对话和关键时刻。"),
    "disc": Theme("年度唱片架", "group", "", "用十二张主题唱片回看全年对话、月度手记和常用表情。"),
    "editorial": Theme("年度大字报", "group", "", "用编辑部大字标题、硬边分栏和年度数据回看一整年的群聊。"),
    "annual": Theme("群聊年度特刊", "group", "", "手机竖版年度杂志，由 AI 从聊天记录中选题写稿，可按日期翻看每篇的线索。"),
    "personal": Theme("我的年度手记", "group", "cobalt"),
    "social": Theme("好友放映室", "group", "amber"),
    "study": Theme("共读笔记", "group", "lime"),
    "project": Theme("团队工作簿", "group", "sky"),
    "friend": Theme("好友通信簿", "direct", "coral"),
    "partner": Theme("给你的年信", "direct", "pink"),
}

RETIRED_TEMPLATES = frozenset({"annual"})

# Keep the public surface deliberately small while the first template ships.
# Historical paid reports continue to use their recorded template IDs.
PUBLIC_PREVIEWS = {"pixel": "/example"}


def published_templates(chat_type: ChatType | None = None) -> list[dict[str, str]]:
    return [
        {
            "id": key,
            "name": theme.label,
            "chat_type": theme.chat_type,
            "description": theme.description,
            "preview_path": PUBLIC_PREVIEWS[key],
        }
        for key, theme in THEMES.items()
        if key in PUBLIC_PREVIEWS and (chat_type is None or theme.chat_type == chat_type)
    ]
