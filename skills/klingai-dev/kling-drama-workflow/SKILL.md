---
name: kling-drama-workflow
slug: kling-drama-workflow
displayName: 可灵漫剧分集制作
version: 2.1.0
license: Apache-2.0
summary: "从梗概或剧本逐集制作漫剧，支持定妆、分镜、单镜生成、任务恢复与单集验收。"
description: "当用户想把故事梗概、分集剧本或已有角色与镜头素材制作成可灵漫剧，写或续写某集、设计角色定妆与分镜首帧、生成 V4 或 V3 Omni 镜头、继续中断制作、复用批准素材或调整指定镜头时使用。可只交付剧本、镜表与提示词，也可在逐项预览确认后生成并合成指定集，不默认一次制作全剧。宿主负责分集编剧、连续性检查与提示词；包内脚本提供项目清单、批准资产哈希、固定集镜任务关联、单素材生成、原任务回收下载、下载防覆盖及合成音画时长和完整解码验收。交付分集剧本、镜表、资产对照、任务与费用记录及按需逐集 MP4；当前不含自动剧本解析、自动配音、字幕、BGM 混音或自动批量重做。"
metadata: {"version": "2.1.0", "distribution_channel": "skillstore", "tags": "skillstore", "openclaw": {"requires": {"bins": ["python3"]}}}
---

> 图片或视频付费操作前，先按[资源包选择与原单恢复](references/api-packages.md)核对区域、额度和授权。此规则优先于下文的推荐示例，额度足够时跳过购买引导，查单只读。


# 可灵漫剧分集制作

先锁定故事与视觉方向，再逐集制作可追溯、可恢复的镜头和成片。已有剧本、素材或任务时从对应阶段继续，不重做已批准内容。

## 1. 入口与范围

一次提取并确认：输入类型、要做到的阶段、题材与视觉风格、指定集数、目标单集时长、画幅、对白语言与声音来源、预算或生成次数、已有素材与授权。仅对会改变结果的缺项合并询问。

- 只有梗概：先人物动机、全剧冲突与结局，再分集大纲和指定集剧本。
- 已有剧本：保留原文，识别集号与场景；切分不清先确认，不宣称脚本自动切集。
- 已有资产：先检查批准版本，只有新增或变化资产进入生成。
- 继续制作／局部调整：先读项目记录与原任务；只建立指定镜的新版本。
- 只写剧本／分镜：不要求绑定账号，不发起任何生成。

**不默认十集。** 提出一集样本或用户指定范围；规划集数与付费生成量分别确认。固定字数、镜数、角色数仅为可调整制作建议，不是通用硬规则。

## 2. 依赖、账号与可用能力

Python 3.9+ 为脚本依赖；首次浏览器绑定需 Node.js 18+；媒体处理需 FFmpeg、ffprobe 和 H.264/AAC 编码能力。可用 `FFMPEG_BIN`／`FFPROBE_BIN` 指定可信执行文件。

从包根目录运行：`python3 scripts/doctor.py`；合成前加 `--require-media`，首次绑定前加 `--require-bind`。缺可选工具不阻止写剧本，但缺媒体依赖时不能宣称已验收成片。

账号查询 `python3 scripts/studio.py auth`，首次绑定 `python3 scripts/studio.py bind`。`cn`／`sg` 区域与账号保持一致，不在对话、提示词或项目文件中保存明文密钥。模型权限、规格和费率须按当前账号核实。[执行与恢复](references/runtime.md)

| 入口 | 当前脚本参数边界；不代表官方已验证能力 |
|---|---|
| `image` | 每次 1 张，最多 10 张参考，显式 2k 与指定画幅 |
| `animate` | 首帧，可选尾帧，整数 3–30 秒；有尾帧显式 1080p，否则分辨率取接口默认；无独立画幅／声音开关 |
| `omni-shot` | 首帧＋最多 6 张附加参考，整数 5–10 秒，显式 1080p 和画幅 |

只使用帮助中实际存在的命令，不使用旧版 `remix`。远端图片先经明确授权的 `project.py snapshot` 下载为本地快照，再预览；离线检查不会自动下载。声音能力未参数化，不承诺带声、口型或特定音色。

## 3. 制作步骤与检查点

### A. 编剧与连续性

按[分集编剧方法](references/episode-writing.md)写大纲和剧本。人物身份、动机、知情程度、位置、伤势、服装和道具归属写入可检查文档，不只保存在对话记忆里。原创、续写、局部改稿与只整理格式分开，保留作者未要求修改的原文。

产物：全剧简纲、分集大纲、指定集剧本。检查每集是否产生实质变化、动机和伏笔是否连续、结尾是否有合理落点。

### B. 项目与批准资产

用 `project.py init` 建项目；身份／场景／道具使用稳定 ID，变化状态使用新 `state-id`。先写角色与视觉设计，取得确认后生成定妆；优先提取已有分镜参考，不重新设计已批准角色。

用 `add-asset` 登记路径和 SHA256，只有用户已批准的资产才加 `--approved`。新版本用新 ID，不覆盖旧版本。用 `link-task` 固定“集／镜／版本／阶段→state”；记录可以在任务开始前登记。生成前执行 `verify`，同时由助手检查提示词、首帧和项目引用一致。[项目记录规范](references/project.md)

项目检查会发现缺失／变化资产、重复任务登记和成果哈希异常；不会自动选择素材、自动检查生成参数与登记资产一致或自动付费重建。

### C. 镜表与低成本预演

镜表包含：集镜 ID、叙事作用、角色状态、场景／道具、景别／机位、起始位置、主要动作、结束状态、视线／方向、对白归属、目标时长、声音来源、参考用途、任务记录与验收点。

先文字镜表或粗时间线，再少量代表首帧和视频样片。复杂交互先简化／拆镜。对白按语言、停顿与动作留白估时；真实配音以文件长度核对，超窗先压稿或拆镜，不一律加速。

### D. 单镜生成与回收

默认提出 V4 首帧方案；需要额外参考时提出 Omni 方案，不静默换服务。Omni 槽位由助手按关键角色状态、场景、必要道具排序，逐张说明用途；脚本只检查数量。

生成命令先预览，用户批准当前素材、完整提示词、规格、数量和费用后追加 `--submit-approved REVIEW_ID`。上游结果回收后才预览下游。每个新版本用独立 state；提交不明保留原 state，只查单，不换路径重发。

`collect` 使用原账号回收并保存终态；成功下载保存成果路径与 SHA256。`prepared` 表示持久意图已建立但还没进入 POST，查询返回 `not_submitted`；保留证据，明确批准新版本后才新建任务。详情见[执行与恢复](references/runtime.md)。

### E. 合成与验收

每集独立[时间线](references/timeline.example.json)，按数组顺序剪接，`start` 为源入点、`duration` 为本镜输出秒数，媒体路径相对 JSON 目录。

`assemble` 会统一尺寸／帧率、保留宽高比补边、缺声补静音；`dialogue` 为逐句音频及本镜内 `at`，`audio` 为整镜混音，两者互斥并替换原声。`mute:true` 与任何外部声音互斥，冲突报错。

成片发布前检查音画轨、目标尺寸、音画时长并完整解码；通过后才排他发布新文件。技术通过不等于剧情合格，还需实际播放检查角色、对白、动作衔接、黑帧、截断和集尾落点。当前不自动生成配音、字幕或 BGM 混音。

## 4. 费用与批准

每次提交展示：集镜版本、完整提示词／逐字对白、素材与用途、模型入口、区域、时长、画幅、分辨率／声音未知项、任务数、单项和合计估算、币种与来源、批准范围。

`--estimate` 是人工填写的报价说明，不自动核价或限制预算。没有可靠价格／计费默认值时，先核实或明确未知费用风险；无法判断既定预算是否超额时不提交。改账号、素材、提示词、规格或报价须重新预览；一次方向认可不批准所有后续收费。

[价格说明](references/pricing.md)及旧价格图仅在询价时使用，注明日期与条件，不能把参考视频输入价格套用到首帧任务。回执无扣量字段时标注“待账单核对”。

## 5. 最小示例

从包根目录运行；提示词、媒体和目录替换为本次真实输入。以下生成命令均只预览。

```bash
python3 scripts/doctor.py
python3 scripts/project.py init ./my-drama --title "我的漫剧" --aspect-ratio 9:16
python3 scripts/project.py add-asset ./my-drama lead-v1 assets/lead.jpg --role character --state-id lead-base --approved
python3 scripts/project.py link-task ./my-drama --episode E01 --shot S01 --stage frame --state work/e01-s01-frame-v1.json --asset lead-v1
python3 scripts/project.py verify ./my-drama
python3 scripts/studio.py image --reference my-drama/assets/lead.jpg --aspect-ratio 9:16 --prompt-file my-drama/prompts/frame01.txt --state my-drama/work/e01-s01-frame-v1.json
python3 scripts/studio.py animate --first my-drama/assets/frame01.png --duration 5 --prompt-file my-drama/prompts/shot01.txt --state my-drama/work/e01-s01-video-v1.json
python3 scripts/studio.py omni-shot --first my-drama/assets/frame01.png --reference my-drama/assets/lead.jpg --duration 5 --aspect-ratio 9:16 --prompt-file my-drama/prompts/shot01.txt --state my-drama/work/e01-s01-omni-v1.json
python3 scripts/studio.py collect --state my-drama/work/e01-s01-video-v1.json --output my-drama/media/e01-s01-v1.mp4
python3 scripts/doctor.py --require-media
python3 scripts/local_media.py assemble my-drama/episode-01.json my-drama/episode-01-v1.mp4
python3 scripts/project.py status ./my-drama
```

`--dry-run` 只离线校验，不保存可批准编号。示例中 `--approved` 仅在用户已确认资产后使用；不能因示例带该参数就自动批准。

## 6. 交付清单

按用户范围交付剧本、镜表、资产对照、项目记录、任务／费用台账、验收结果和每集 MP4。明确已下载、技术验收、人工验收及待确认事项，不把服务端成功等同交付完成。

- 已批准身份／状态和提示词一致，未变素材不重做。
- 每个收费任务有本次确认；未知提交未自动重发。
- 项目记录可恢复，成果文件存在且哈希匹配。
- 合成技术检查与剧情评审分开；未运行项目明确标注。
- 不覆盖原文、旧版素材或既有成片。

## 7. 测试与发布

离线回归：`python3 -B -m unittest discover -s tests -v`。实际媒体测试另见[验收与测试](references/validation.md)。官方 schema、账号权限、真实扣费及实际 API 生成须另外授权验证，不以离线通过代替。
