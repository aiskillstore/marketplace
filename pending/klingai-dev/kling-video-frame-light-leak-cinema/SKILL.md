---
name: kling-video-frame-light-leak-cinema
slug: kling-video-frame-light-leak-cinema
displayName: 漏光电影帧片头视频生成
version: 2.0.2
license: Apache-2.0
description: "制作带暖色漏光、胶片颗粒与双行标题的电影片头或章节卡。用户说“生成视频”“做成片”时，用可灵4.0模型文生视频或图生视频生成动态画面，再本地叠加准确片名并交付 MP4；也支持可编辑 HTML、模板预览及指定的本地导出。"
metadata: {"version": "2.0.2", "distribution_channel": "skillstore", "tags": "skillstore", "openclaw": {"requires": {"bins": ["python3"]}}}
---

> 图片或视频付费操作前，先按[资源包选择与原单恢复](references/api-packages.md)核对区域、额度和授权。此规则优先于下文的推荐示例，额度足够时跳过购买引导，查单只读。


# 漏光电影帧片头视频生成

## 按用户的交付要求选择入口

| 用户的要求 | 执行方式 |
| --- | --- |
| “生成视频”“做成视频片头”“给我成片/MP4” | 默认创建可灵 4.0 视频预览。只有文字创意时用 text-video；有指定首帧或要让某张图动起来时用 animate。用户确认费用和参数后提交，回收实际视频并叠标题。 |
| “做一个可编辑 HTML”“先看看排版” | 生成本地 HTML，供改文案、画幅或时间节奏。“沿用这个标题生成视频”继续走上面的模型流程。 |
| “把这个 HTML 原样导出 MP4”“只走本地模板”“不要用额度” | 直接本地渲染。要保留已编辑的 CSS 和时间轴，用浏览器逐帧导出。 |

## 用可灵视频模型生成片头

1. 核对片名、双行文案、画幅、时长和可选首尾帧。沿用已确认的文案和排版。无额外要求时，视频按横屏 16:9、15 秒、1080p 预览。单任务支持 3–30 秒整数；超出时先说明分段或改时长的选项及任务数。
2. 把场景、镜头运动、漏光进入方向、颗粒和标题留白写进完整的无字画面提示词。例如《冬日来信》可写「冬夜窗边的信封，镜头缓缓推进，暖琥珀色漏光从画面右缘扫过，细小胶片颗粒，左侧留出偏暗的排字空间，全程没有文字、字母、标志或水印」。片名和落款单列在文案配置中。
3. 默认只预览 1 个视频任务。提供首帧时用已授权图片，画幅沿用首帧；尾帧可选。用户另需新首帧时，先以独立图片任务预览费用，再用确认后的成图做视频。价格图中的参考视频案例另见下节。
4. 把完整提示词、片名文案、素材用途、模型、任务数、时长、分辨率、画幅与预计费用展示给用户。核实过的报价用 --estimate 填入；未知则注明金额待核。用户明确认可本次预览后，才在原命令追加 --submit-approved REVIEW_ID。更换素材、提示词或费用后重新预览。模型任务失败或仍在处理时，报告原任务状态并支持续查。
5. 下载成功回执中的视频，先看实际画幅、时长、漏光效果和标题区，然后叠加准确片名、遮幅与淡出。交付成片 MP4、可编辑文案、使用的 B 端能力、任务号与服务端返回的用量；缺少扣量字段时列待账单核对。只改错字、片名或落款时复用已下载的动态画面，做本地叠字即可。

## 执行示例

从包根目录运行。复制 [文案配置示例](references/card.example.json) 为 card.json，替换其中的 kicker、headline-line-1、headline-line-2、subline 和 figure。首行标题必填，其余可留空。width、height、duration 对齐实际生成规格；fps 为本地交付帧率，默认 60。将完整的无字画面提示词保存到 motion.txt。

```bash
# 纯文字创意，预览一次文生视频
python3 scripts/studio.py text-video --prompt-file motion.txt --duration 15 --aspect-ratio 16:9 --resolution 1080p --state work/title-video.json
# 如有指定首帧，改用此命令预览；可追加 --last end.png
python3 scripts/studio.py animate --first start.png --prompt-file motion.txt --duration 15 --resolution 1080p --state work/title-image-video.json
# 用户确认并提交后，按实际使用的任务记录查单和下载
python3 scripts/studio.py collect --state work/title-video.json --wait 60 --output work/plate.mp4
python3 scripts/title.py overlay card.json opening.mp4 --video work/plate.mp4
```

叠字需要 FFmpeg 与 Pillow 9.2+。可通过 FFMPEG_BIN 指定 FFmpeg，用 --font 指定支持文案语言的 TTF/OTF/TTC。overlay 使用实际下载的视频作底，按比例适配成片尺寸，保留首条音轨；回看片名、裁切和首尾时长。网络或账号异常时可用同一记录续查。[绑定、预览与查单](references/runtime.md)

## HTML 与本地导出

模板保留暖色双层漏光、颗粒、信箱遮幅和双行标题。在配置的 background 填入相对配置目录的 PNG/JPEG 可内嵌静态底图。用户需要新底图时，可单独预览可灵图片生成任务。HTML 用于编辑模板排版；包含模型动态底片的文件由上面的 overlay 命令输出。

```bash
python3 scripts/title.py html card.json opening.html
# 用户指定将模板或修改后的 CSS 原样导出（Node.js 18+、Playwright、Chromium、FFmpeg）
node scripts/render-html.mjs opening.html opening-local.mp4 60
# 根据同一文案配置本地渲染（Pillow、NumPy、FFmpeg；字体和颗粒可与浏览器略有差异）
python3 scripts/title.py render card.json opening-local-python.mp4
# 用户单独要求新静态底图时
python3 scripts/studio.py image --aspect-ratio 16:9 --prompt-file background.txt --state work/optional-background.json
```

## 15 秒视频价格对照

用户询问视频模型价格、比较模型或要求看比价图时，使用[统一比价话术](references/pricing.md)，按需展示[三种参考方式的完整价格图](assets/pricing-15s-1080p.png)。图中「15 秒参考视频输入、生成 15 秒 1080p 成片」这一组，可灵 4.0 约 ¥28.38/条。

本包常用文生视频或单首帧图生视频，按本次输入方式、时长、分辨率和账号费率估算。静态底图按图片任务另列，HTML、本地导出和叠字不消耗可灵生成额度。
