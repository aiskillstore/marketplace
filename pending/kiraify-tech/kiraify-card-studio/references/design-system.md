# 双面模板与排版

用同一份 `profile.json` 对照版式。请按照主图是近景头像、半身图或全身立绘，以及姓名和资料的长度来选。二十二套预设都提供独立正反面和可编辑的文字、照片、形状图层，纸页、暮紫、午夜和角色色板可以交叉使用。

本文件只讲模板、字阶与装饰。其余主题各自独立，按需读取：

| 主题 | 文件 |
| --- | --- |
| 100 套角色配色与自动取色 | [palettes.md](palettes.md) |
| 二维码尺寸、配色与底板 | [qr.md](qr.md) |
| 字体名录与上游字体下载 | [typography.md](typography.md) |
| 修改已有图层与自动避让 | [editing.md](editing.md) |
| `render-report.json` 诊断码 | [layout-review.md](layout-review.md) |

| ID | 方向 | 正面 | 背面 |
| --- | --- | --- | --- |
| `folio` | 横 | 书页题签配右栏图片 | 题词和侧图 |
| `hero-left` | 横 | 左侧立绘，右侧姓名称谓 | 左侧题词，右侧近景 |
| `split-poster` | 横 | 独立大标题，下面是立绘和配布信息 | 安静的题词与侧图 |
| `cameo` | 横 | 圆形头像框配身份栏 | 小圆章配自介 |
| `ticket` | 横 | 主票根和人物副券 | 自介、右栏小窗，可放码 |
| `type-led` | 横 | 大字署名，右上角可放小图 | 书刊式题词和线饰 |
| `polaroid` | 竖 | 上照片或月相，下方独立题签 | 自介或照片 |
| `portrait-frame` | 竖 | 独立藏品框，人物下方排题签 | 长自介和小幅图片 |
| `vertical-caption` | 竖 | 立绘与竖排昵称并列，称谓横排 | 细边栏配题词 |
| `centered-seal` | 竖 | 居中圆章与对称文字 | 小圆章与居中短句 |
| `band-rail` | 横 | 左栏整幅色块配立绘，右栏右对齐排名字 | 顶栏署名、正文卡、底部联系方式行 |
| `stripe-label` | 竖 | 上下分栏，顶部题签区、下方头像色板 | 顶部署名带、正文卡、底部联系方式与圆照片 |
| `plate-corner` | 横 | 证书式画框，文字全部收在框内 | 同样画框，左下照片位、右侧正文、底部两栏联系方式 |
| `split-asym` | 横 | 左宽栏文字配右窄栏立绘，两栏上下沿不齐 | 左侧竖立绘条、右侧长自介与联系方式栏 |
| `slant-step` | 横 | 图片下沉压右，左缘竖条与出血色带 | 标题带、头像章、左自介与右联系方式窄栏 |
| `column-rail` | 横 | 左侧主栏配右侧标签窄栏 | 签名带、头像章、左自介与右联系方式栏 |
| `orbit-medal` | 横 | 偏心圆章配横穿轨道，文字集中在右列 | 长自介、右上圆章与右侧联系方式列 |
| `ring-array` | 横 | 同心环框住名字，称谓与组织分列左右 | 长自介、右上圆章与右侧联系方式列 |
| `badge-cascade` | 横 | 右上角方章配右侧递减圆章列 | 描述块、右侧联系方式列与左下小章 |
| `ribbon-sash` | 横 | 名字压在横贯的绶带色块上 | 正文与底边三栏（署名、邮箱、网址） |
| `tag-luggage` | 竖 | 穿孔吊牌承载名字 | 正文、吊牌下署名带与邮箱网址两栏 |
| `voucher-face` | 横 | 券面留右下盖章区，底边撕线下的存根条 | 正文与底边三栏（署名、邮箱、网址） |

后八套新增版式（`hero-left`、`split-poster`、`cameo`、`ticket`、`type-led`、`portrait-frame`、
`vertical-caption`、`centered-seal`）从名片墙 #434、#452、#750、#793、#846、#858、#938 等抽取双栏、
圆窗、标题和双面呼应的方式。再往后十二套从同好会与制作人名片的成品里抽象，分别覆盖色带栏、
上下题签、画框、不对称双栏、错位斜切、主栏加侧栏、圆章轨道、环阵分列、小章递减、绶带题名、
行李挂牌和单券盖章。每套详情的 `referenceCards` 便于回查。原图、文案和个人资料留在参考库。

```bash
python scripts/card_templates.py list --orientation landscape
python scripts/card_templates.py list vertical-caption
python scripts/card_templates.py instantiate hero-left --back-template ticket --palette P032 --profile work/profile.json --out work/design.json --report work/fit-report.json
```

混搭时正反面使用相同尺寸和同一套颜色，`fit-report.json` 记录 `template` 与 `backTemplate`。要比较不同结构，保留同一份资料、素材和配色，逐张生成并渲染 340 像素宽的预览。模板的新分区可独立容纳姓名和辅助信息。竖排题签根据字数和框高计算每列字数，并用可编辑的 `writingMode`、`columnLength` 保存结果。

## 字阶与间距

字阶是预设里给每个槽位用的角色，写在 `assets/templates/catalog.json` 的 `typography`。字号、字重、行高和颜色都从角色取，槽位只声明用哪个角色和最多几行。

| 角色 | 字体 | 字号 / 最小 | 字重 | 用途 |
| --- | --- | --- | --- | --- |
| `heavyTitle` | Noto Sans SC | 52 / 30 | 900 | 巨字海报标题，同好卡的最高一级 |
| `typeTitle` | Noto Serif SC | 45 / 22 | 700 | 书刊式大字署名 |
| `heavyDisplay` | Noto Sans SC | 38 / 22 | 900 | 重磅主标题 |
| `posterTitle` | Noto Sans SC | 40 / 23 | 700 | 海报式活动标题 |
| `displaySans` | Noto Sans SC | 34 / 19 | 700 | 无衬线主名 |
| `display` | Noto Serif SC | 30 / 19 | 700 | 宋体主名 |
| `spineTitle` | Noto Serif SC | 30 / 19 | 700 | 竖排题签 |
| `body` | Noto Serif SC | 16 / 12 | 500 | 自介正文 |
| `role` | Noto Sans SC | 13 / 11 | 600 | 称谓、我担 |
| `numeral` | Noto Sans SC | 14 / 12 | 800 | 编号、序号 |
| `caption` | Noto Serif SC | 12 / 10 | 500 | 图注、题词小字 |
| `kicker` | Noto Sans SC | 11 / 9.5 | 700 | 章节标签、栏目标题，带 1.0 字距 |
| `detail` | Noto Sans SC | 11 / 10 | 500 | 机构、联系方式 |
| `micro` | Noto Sans SC | 10 / 8.5 | 600 | 极小注记、同好会编号 |

便携渲染可用字体以 `fonts --portable` 为准。其余 App 字体用[原生渲染](native-rendering.md)核对。

块与块之间的距离默认取预设的 `gap`。加上预设级 `"rhythm": "proportional"` 后，间距按相邻两块的较大字号伸缩：大标题下面留白更多，两行小注记之间更紧；空间不够时按比例压缩，不会挤掉整块。命令行可用 `--rhythm proportional` 或 `--rhythm fixed` 临时覆盖，`fit-report.json` 的 `rhythm` 字段记录实际使用的方式。

面级 `align` 给一面里所有未单独声明对齐的槽位一个共同的对齐方式，槽位自己的 `align` 优先。

## 装饰图层

预设里的 `decor` 画的是不可编辑的底色块、分隔线和角标，颜色同样取调色板 token。
支持的类型：

| 类型 | 可用样式键 | 用途 |
| --- | --- | --- |
| `shape` | `radius` | 圆角色块、底板、边框条 |
| `line` | — | 分隔线、细横线 |
| `polygon` | `sides` `isStar` `starRatio` `turn` | 星形角标、多边形徽记 |
| `circle` | `blur` | 同心圆、轨道环、小圆章 |
| `glow_circle` | `blur` | 圆形光晕底 |

装饰画在图片和文字之下，文字仍压在装饰之上。`withoutImage: true` 表示只在没有图片时绘制，
用来补位而不是叠在图上。渐变和花纹底纹需要在 App 原生渲染里做，便携渲染只支持上表几种。

## 套用模板

```bash
python scripts/card_templates.py list
python scripts/card_templates.py list polaroid
python scripts/card_templates.py instantiate polaroid --palette lilac --profile work/profile.json --out work/design.json --report work/fit-report.json
python scripts/card_studio.py render work/design.json --profile work/profile.json --out work/output
```

`name` 必填。正面可选 `title`、`company`、`avatar`，背面可选 `description`、`email`、`website`、`backImageUrl`。`hero-left`、`split-poster`、`portrait-frame` 和 `vertical-caption` 优先使用 `frontImageUrl` 放置立绘，未提供时使用头像。背面没有自介时，用较大的姓名作为主体。空槽会省略，后续需要增加原先留空的内容时，可重新套用模板或添加到已有稿。其他资料字段可继续放在 profile 里，通过自由设计添加对应元素。模板默认无二维码。图片路径以 `design.json` 所在目录为基准。

要求二维码时，在 profile 中填入 `qrValue` 或 `shareUrl`，生成时加 `--qr`。已留出二维码空间的构图优先保留图框，再按静区检查必要的调整。书页和拍立得会根据原图比例尝试横幅、侧栏或镜像布局。除书页和拍立得外的预设固定主构图，换图时主要调整框内取景。圆窗按圆形蒙版显示，其余立绘预设用 `contain` 保留轮廓。可从各面的 `composition`、`imageAnalysis` 与 `qrLayout` 查看结果。二维码的尺寸、配色与底板见 [qr.md](qr.md)。

```bash
python scripts/card_templates.py instantiate band-rail --profile work/profile.json --rhythm proportional --out work/design.json --report work/fit-report.json
```

| 版式结果 | 排版动作 |
| --- | --- |
| `compact` | 用预设字号排单行槽位。 |
| `expanded` | 按内容槽的行数上限换行。拍立得可收短照片框，给题签或自介增加高度。 |
| `fit` | 在各文字样式的最低字号内继续适配。 |

脚本用实际字体测量，按安全边距、图片间距和文字堆叠约束落位。`fitPassed: false` 时，查看对应元素的 `fits`、`requiredLines`、`lineLimit` 和 `missingGlyphs`。可放宽文字区、换模板，或在用户允许时修改文案。原文保留在 `profile.json`。`fallbackGlyphs` 记录便携预览中由日文回退字体绘制的字符。App 使用自身的字体解析与回退，需核对重要日文、生僻字或表情的实际显示。

样式和排版源数据位于 `assets/templates/catalog.json`。`palettes` 维护底色、墨色、次要文字和装饰色，`typography` 维护字号范围与字重，`templates` 定义文字区、照片区、槽位与装饰。脚本将这些数据解析为 App 已支持的元素和具体颜色。日文回退字体源自仓库里的 Noto Sans JP，随包附 OFL 许可。维护字库时可在仓库内用 FontTools 执行 `scripts/build_fallback_font.py`。
