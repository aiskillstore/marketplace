![Journal123 — 为你的研究找期刊](journal123.jpg)

# Journal123 · 论文选刊与期刊推荐

[English](README.md) · [Journal123 官网](https://journal123.com/zh/ai) · [技能说明](SKILL.md)

论文写好了，想找几本方向合适、费用也能接受的期刊？告诉助手你的研究方向和预算，或者给它一列 ISSN，逐本核对刊名、出版方和官网。

## 安装

使用 [skills CLI](https://skills.sh/) 安装，按提示选择你的 AI 助手：

```sh
npx skills add momo2029/journal123-skill
```

也可以[下载安装包](https://github.com/momo2029/journal123-skill/releases/download/v1.0.1/journal123-skill-v1.0.1.zip)，解压后把整个 `journal123-skill` 文件夹放进助手的技能目录。脚本需要 Python 3.9 或更新版本，并能访问 `journal123.com`。

## 选刊实例：研究慕课视频，预算 500 美元，投哪本？

[Guo、Kim 和 Rubin 发表的论文](https://doi.org/10.1145/2556325.2566239)分析了 edX 上 4 门课的 690 万次视频观看记录。学生看了多久？看完会不会做练习？假设你也写了一篇研究这两个问题的**新论文**，可以这样问：

> 用「online learning」搜索开放获取期刊。按 ISSN 对比 Online Learning 和 OLER，查一下投稿入口。如果期刊官网的文章处理费和目录里的不一样，请把两个价格都列出来。

两本期刊都能搜到。把 [Journal123 的对比结果](https://journal123.com/zh/compare?issn=1092-8235,2798-2351)和期刊官网放在一起看，差别就出来了（2026 年 12 月 29 日核对）：

| 期刊与投稿入口 | 收稿方向 | 目录费用 | 官网费用 |
| --- | --- | ---: | ---: |
| [Online Learning](https://olj.onlinelearningconsortium.org/index.php/olj/about/submissions) · 1092-8235 | 在线和混合式学习，以高等教育为主 | 0 美元 | [不收出版费](https://olj.onlinelearningconsortium.org/index.php/olj/about) |
| [Online Learning in Educational Research (OLER)](https://journal.foundae.com/index.php/oler/about/submissions) · 2798-2351 | [教学媒体设计与学习参与度](https://journal.foundae.com/index.php/oler/focusandscope) | 750 美元 | [录用后收 700 美元](https://journal.foundae.com/index.php/oler/apc) |

**如果研究对象是高校学生，先看 Online Learning。** OLER 也收视频设计方向的研究，但按官网报价算，仍超预算 200 美元，可能还要另付英文校对费。两本期刊的投稿页域名都与相应 ISSN 的官网记录一致。这次用的是公开关键词，没有上传摘要，也没有调用会员匹配功能。

## 试着这样问

> 帮我找 5 本教育学开放获取期刊，只列明确不收文章处理费的。费用不详的不要算。列出每本期刊的链接和判断依据。

> 把《自然》和《科学》的出版方、年发文量、引用指标放在一张表里，注明年份和来源。

也可以在仓库根目录直接按 ISSN 查询，无需登录或安装第三方 Python 包：

```sh
printf '%s' '{"queries":["0028-0836"],"lang":"zh"}' | python3 scripts/journal123.py get_journals
```

## 补全 Excel 名单

只有处理表格才需要安装 `openpyxl`。下面的命令使用当前工作表的 B 列，首行为表头。运行前请确认该列只含刊名或刊号。

```sh
python3 -m pip install 'openpyxl>=3.1,<4'
python3 scripts/spreadsheet.py input.xlsx enriched.xlsx --column B --lang zh
```

脚本仅发送指定列的查询值，不上传工作簿。结果另存为新文件，只有精确匹配的行会补全详情。未查到或有重名的条目可在 `journal123.status` 列查看。

## 隐私和使用范围

- 查询内容会发给 [Journal123 API](https://journal123.com/zh/ai)。如果只想初筛，用公开关键词即可，不必提供稿件。
- 按稿件匹配需要会员只读令牌 `JOURNAL123_TOKEN`。助手每次发送前都要征得你的同意，只发送脱敏标题和可选摘要。不要把令牌或未公开的稿件写进命令参数或聊天记录。
- 目录中的网址只能用于比对，不能证明网站真伪。费用未知不代表免费。投稿前请核对出版方最新的作者指南。

[接口参数与限额](references/api.md) · [更多示例](examples/requests.md)

## 许可

[MIT 许可证](LICENSE)适用于本仓库的客户端和说明文档，不包括在线服务或期刊数据库。
