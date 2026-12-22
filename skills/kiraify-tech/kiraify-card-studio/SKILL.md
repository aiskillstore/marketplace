---
name: kiraify-card-studio
description: 免费制作、复刻和修改可编辑的 Kiraify 双面名片。支持设计语法、素材处理、手绘角色、可换图印刷模板与分层校样，可输出 json_card_v1、PNG 和 V2 视差草稿。连接 Kiraify 后可提交名片导入草稿。
license: Apache-2.0
---

# Kiraify 名片工作室

把需求或参考图变成 **可编辑 JSON + 正反面图片 + 素材**。默认在对话中完成，先制作，再展示可下载结果。与用户使用同一种语言。

## 运行环境

- 本包自带字体、日文字形回退、二维码编码器、动画人脸检测模型和 Python 渲染器。
- 使用 Python 3.9+，依赖见 `scripts/requirements.txt`。相对路径以本 Skill 文件夹为准。
- 首次使用运行 `python scripts/card_studio.py doctor`。完整角色检测应列出 `portrait` 和 `illustration`。
- 缺少 OpenCV 时仍可使用透明轮廓、前景差异及手工保护区。
- 图片语义识别使用对话模型的视觉能力；生图使用宿主实际提供的图片生成工具。脚本本身不调用模型。
- 工具不可用时说明缺少的具体能力，可以交付已完成部分和生图提示词。**不要声称已生成、解析或渲染图片。不要悄悄改用收费 API。**

仅在需要 ChatGPT 安装或对话启动说明时读 [references/chatgpt.md](references/chatgpt.md)。

## 选择工作方式

- **全新制作**：先从需求中提取人物、姓名、文案、场景与素材，按[设计语法](references/design-grammar.md)选组合并运行 `compose`。用户点名预设或希望混搭已有正反面时，按[模板与排版](references/design-system.md)使用 22 套预设。自定义尺寸沿用自由设计流程。信息不完整时用明确的示例文案，不捏造用户的电话、公司或网址。
- **上传图复刻**：用户图是布局和文字的依据。读 [references/reconstruction.md](references/reconstruction.md)，先看图、裁正卡面，再重建图层。只有一面时，把补充设计的背面记作 `inferred`，不能声称复刻了未提供的背面。
- **参考图改编或分层设计**　读[分层设计与校样](references/layered-design.md)，区分参考元素和新创作内容，安排可编辑文字与独立图层。
- **同图多款或印刷效果**　读[素材处理与印刷构图](references/print-studio.md)。用 `materials` 比较素材效果，`print-card` 从一张透明立绘生成双面稿，`print-sheet` 对照多款。
- **手绘示例与模板草稿**　读[示例与提交校验](references/print-release.md)。`print-example` 可复现六款随包示例。`print-draft` 离线准备可换图底稿和视差前景。
- **继续修改**：以最近一次 `design.json` 为源。绑定内容优先更新 `profile.json`，坐标、字样或取景通过元素 ID 局部修改，命令见[修改已有名片](references/editing.md#修改已有名片)。单面修改保持另一面的 JSON 完全一致。
- **原图保真卡**：仅当用户要完整原图而不要求文字可编辑时，用 `photoFace: true`、`backgroundImageUrl` 和空 `elements`。不要用这个模式冒充可编辑复刻。

先读 [references/json-contract.md](references/json-contract.md)，以 `json_card_v1` 保存可编辑源稿。用户需要 V2 视差或 `.kiraify` 时，用 `layers` 另行导出，复核底稿、缩略图和左右倾斜效果。`assets/examples/minimal.json` 是可运行示例，可作为结构参考，不要把示例样式固定为所有名片的风格。

## 制作要点

### 人物与构图

人物或角色名片先看原图，确定脸、姿态和能辨认人物的细节。

- 横幅立绘的留白可承载姓名；主体居中时把字放进图外的题签。
- 头像和立绘分别用近景和半身构图，保留可替换的图片图层。
- 交付前缩到手机预览尺寸，检查眼睛、发饰、手势与署名的相对位置。

### 素材取舍

- 用户要求完整立绘或对比风格时，优先选看过原图的完整素材。
- 沿用上一轮名片的派生素材前，先确认画幅和出处。

### 语法制卡

- 正面确定人物和标题的主次，背面按实际字段排版。
- 半身立绘先去除透明空边，再检查横切口是否与卡底接合；完整立绘和头像按构图框布置。
- 检查背景大字遮挡是否保留了完整可读的前景姓名。
- 修改已有语法卡时，给 `render` 和 `arrange` 传 `--ir design-ir.json`，在高清与 340 像素宽各运行一次 `render --strict`。
- 仅换图、字体或色板时，优先在当前稿的对应图层修改。
- 预设模式可以用 `--back-template` 混搭同方向背面。

`fit-report.json` 中：

- `sourceFraming` 记录源图文件名、透明裁边范围及疑似已截断的边。
- `layoutReview` 记录卡面取景和圆角裁切。

需求明确禁止沿用已截断素材时加 `--reject-source-cuts`，并打开源图复核。

### 排版密度

排版密度看字阶。

| 内容 | 字阶角色 |
| --- | --- |
| 大标题 | `heavyTitle` 或 `typeTitle` |
| 称谓 | `role` |
| 机构与联系方式 | `detail` |
| 编号、角标、同好会编号 | `kicker`、`numeral` 或 `micro` |

块间距默认取预设的 `gap`。需要按字号伸缩时给预设加 `"rhythm": "proportional"`，或用 `--rhythm proportional` 临时覆盖。

### 配色

给人物名片自动配色时：

- 用风格的明暗结构组织卡底、正文和点缀，再用角色代表色调整分区和强调色。
- 双人卡分别提取两个角色的颜色。
- 用户指定的编号、配色或局部改色优先。

查看匹配依据、模板适配和扫码选项时读[角色配色库](references/palettes.md)。

### 字体

- 制作文字图层或换字时，按[字体选择](references/typography.md)查询 App 字体名录。
- 交付便携 PNG 时用 `fonts --portable` 找可直接渲染的家族。
- 需要查看原始来源或为日文、韩文补充字体时，按[上游字体下载](references/typography.md#上游字体下载)处理。
- 保留用户指定的字体和原文，用实际姓名检查缺字、换行与裁切。

### MCP 分层制卡

使用 Kiraify MCP 分层制卡时：

- 先查看 `cutout_design_asset` 的透明预览，检查发梢、人物手中物件及身体下缘。
- 多人或带悬浮配件的图可用 `primary_only=false`。
- 把纹理细节放到人物侧，给姓名留净区。
- 根据人物已有的发饰、衣纹或道具选择一组装饰，在两面的不同位置重复。
- 用 `compose_card_design` 分别传入人物和背景，保持文字、饰纹可独立移动。
- 若原立绘截在腰部：裁掉素材透明底边，将图片框下缘对齐卡底，再用 `cropAlignY: 1` 调整框内取景并复查面部。

### 人物分色剪影

用户要求人物分色剪影时，色块层次默认 **50**，可指定 0–100。

**MCP 流程**

1. 用 `color_block_design_asset` 处理已暂存的人物图，查看透明预览。
2. 把返回的 `asset_ref` 用作 `compose_card_design` 的 `subject_cutout`。
3. 同时传入返回的 `portrait_blocks`，供 App 继续调节。

**离线流程**

1. 运行 `python scripts/card_studio.py portrait-blocks 人物透明图.png --out assets/人物分色.png`，需要时传 `--detail 70`。
2. 把导出的 PNG 用作独立图片图层的 `fallback`。
3. 将 CLI 返回的 `portraitEffect` 写入该图层的 `style`。
4. 把 `source` 改成包内相对路径，随设计一并打包原透明图。

两种流程都要检查脸、眼睛、发丝和透明边缘，保留卡面的原图层坐标和取景。

### 导入 Kiraify

用户要求导入 Kiraify 或调整详情页时，读[整页设计](references/page-design.md)。

- 免费账号可导入双面卡面，列表采用默认样式，只有列表底色和页面纯色背景可自定。
- Plus 可自定整页样式。

## 制作步骤

1. **确定方向。** 尺寸、风格、内容与图片角色。默认横版 `340 × 214.4065420561`，竖版交换宽高；用户或已有 JSON 提供尺寸时保留。正反面一致。
   - 用户要求二维码时，从紧凑尺寸起排。
   - 二维码区域的卡底够干净、对比度足且实测可扫时，直接用卡底作静区。
   - 底板、圆角和颜色可分别指定，详见[二维码样式](references/qr.md)。
2. **准备素材。** 按当前任务读取、生成或提取素材。
   - 文字、简单几何、渐变、分隔线做成可编辑元素。
   - 照片、插画、复杂纹理作为独立图片。
   - 生图方式见 [references/image-generation.md](references/image-generation.md)，需要生图时再读。
3. **写 `design.json`。** 根对象为完整 `JsonCardDesign`。
   - 真人资料用 `binding`，展示值写入单独的 `profile.json`。
   - 固定装饰文字使用 `fallback`。
   - 保留用户明确要求的原文字，不把不确定的识别结果当作事实。
4. **校验、排版、渲染。**

   ```bash
   python scripts/card_studio.py validate /path/to/design.json
   python scripts/card_studio.py arrange /path/to/design.json --profile /path/to/profile.json --out /path/to/arranged.json --report /path/to/layout.json
   python scripts/card_studio.py render /path/to/arranged.json --profile /path/to/profile.json --out /path/to/output
   ```

   - 无绑定资料时省略 `--profile`。
   - 自由设计、换角色图或替换长文案后运行 `arrange` 处理碰撞与换行；原图精确复刻先用 `render` 定位问题，保持原有排版意图。定点编辑时可传 `--face front` 或 `--face back`。
   - 跨层对齐和手工标注见[自动排版规则](references/editing.md#自动排版规则)。
   - 排版成功后使用新生成的设计，默认导出 1360 像素宽的正面、背面、并排预览和 `render-report.json`。
   - 若报告 `no_clear_space`，根据元素 ID 调整保护区、缩小图片框或换版式后再运行。
   - 带码成品另以 340 像素宽渲染，检查完整背面能解出预期内容。
5. **看图修正。** 打开实际生成的双面图片，在卡面尺寸与手机缩略尺寸检查姓名、正文、主体裁切和二维码。
   - 按 `render-report.json` 中的 `layoutReview.findings` 定位到面和元素 ID，修正溢出、缺字、遮挡或对比度后重渲染。诊断码见[检查排版](references/layout-review.md)。
   - 模板的 `fit-report.json` 还记录了版式及字号调整。
   - 仍有问题时保留最后可用版本并说明剩余问题。
6. **复刻验收。** 对复刻结果，将已裁正的原图和渲染图并排查看；可运行 `compare` 生成叠图和差分。
   - 不要把像素差异当作 OCR 正确率或"复刻成功率"。
   - 低置信度文案保留待确认标记，不反复猜测。
7. **输出。** 输出文件，并简短说明可继续用自然语言修改。
   - 默认展示正反面预览，提供 `design.json`、素材和打包文件链接，不在聊天中铺满大段 JSON。
   - 用户明确要"只输出 JSON"时，最终正文只给一个有效 JSON 对象；校验和渲染仍在内部完成，不插入注释、Markdown 围栏或说明。

## 交付结构

为每次任务创建独立目录，避免覆盖上一版。至少交付：

```text
card-result/
  design.json          # App 可读的完整 JsonCardDesign
  profile.json         # 本次渲染资料；有资料时提供
  assets/              # 实际使用的本地素材
  output/              # {templateId}-front.png / -back.png / -preview.png，与 render-report.json
  manifest.json        # 模式、来源、生成素材、推断、待确认、校验状态
```

`manifest.json` 记录：

- `mode`、`sourceImages`、`renderer`、`validation`、`visualReview`
- `generatedAssets`：实际文件和提示词
- `inferred`、`uncertainFields`
- 模板流程另保留 `fit-report.json`，可在 manifest 引用模板 ID、配色和报告路径
- 复刻时另外提供 `analysis.json`，格式见复刻参考

用 `passed` 记录已执行且通过的步骤，未执行时用 `not_run`。

图片路径相对于 `design.json` 所在目录，例如 `assets/illustration.png`，资料文件可用 `assetMap` 映射原 URL 到本地素材。

- 打包时包含素材和字体许可。
- 不要交付只存在于当前会话的临时图片链接。
- **本地素材路径需要上传为 App 可访问 URL 后才能在其他设备使用。**
- 默认只制作文件；上传、发布模板或修改线上名片须有用户明确请求。

## App 一致性

便携渲染器用于 ChatGPT 内的可检查预览，**不宣称与 Flutter 像素完全一致**。文字换行、图案算法、照片底纹、字体粗细可能不同；工艺、统一形状对象、图像复杂裁切等高级样式应使用 App 原生渲染。

只有在当前环境有 Kiraify 源码与 Flutter，且需要核对 App 效果时，读 [references/native-rendering.md](references/native-rendering.md)，使用随包原生渲染入口。不要为了完成 ChatGPT 任务要求用户搭建 Flutter。
