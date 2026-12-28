# Ready-to-Use Prompt Cookbook / 实战提示词库

Copy and paste any prompt below into **Claude Code**, **Codex**, **Cursor**, or **WorkBuddy** after connecting `hongyan-mcp`.

---

## 1. Teardown the Currently Open Post / 拆解当前打开的爆款作品

**中文**
```text
用红研读取我当前打开的小红书/抖音页面（不要额外发起搜索）：
1. 如果是小红书多图笔记，保存原图并用本地 OCR 识别文字；如果是抖音视频，提取视频逐字稿。
2. 结合正文、口播/图页内容和热评，拆解：开头 3 秒钩子、核心结构、用户追问最多的 3 个痛点，以及我可以复刻的 3 个选题角度。
3. 严格标注数据缺口（gaps）和原帖链接。
```

**English**
```text
Use Hongyan to read the currently open Xiaohongshu/Douyin post (do not run extra searches):
1. Save original image pages with local OCR for multi-image Xiaohongshu notes, or fetch the video transcript for Douyin videos.
2. Break down the opening hook, narrative structure, top 3 recurring audience pain points from comments, and 3 actionable follow-up angles.
3. Explicitly report any data gaps and include exact source URLs / millisecond timestamps.
```

---

## 2. Find Recent Low-Follower Breakout Creators / 找近期低粉高赞对标账号

**中文**
```text
先调用 hongyan_preflight 核对 low_follower_benchmarks 能力边界。
然后在小红书搜索「桌面改造」（先采综合池 8 篇），落盘后用 hongyan_evidence 筛选近 30 天内、粉丝数低于 30000（开启 allowApproximateBounds）且来源链接核对通过的高赞作品。
对缺失粉丝数的候选作者串行核验主页，再重跑筛选输出：合格名单、超出阈值数、证据不足数，并附上每位博主的点赞中位数与代表作链接。
```

**English**
```text
Run hongyan_preflight for goal="low_follower_benchmarks" first.
Search Xiaohongshu for "桌面改造" (sort="general", limit=8), then use hongyan_evidence to filter works published within the last 30 days with followersBelow=30000 (allowApproximateBounds=true) and requireSource=true, ranked by likes.
Verify missing candidate authors serially with hongyan_author_overview, then re-run evidence filtering and report matched, outside, and unknown counts with exact links.
```

---

## 3. Mine Comment Pain Points & Buying Intent / 挖掘评论区痛点与付费信号

**中文**
```text
读取我当前打开的 1-3 篇相关作品，用 hongyan_enrich_works 补采每篇最多 50 条评论并阅读生成的 digest.md。
把评论原话归类为三栏：
1. 明确痛点 / 吐槽
2. 使用障碍 / 卡点
3. 明确付费或求工具意向
每条结论都必须引用原始评论 ID、点赞数和父评论上下文（用 hongyan_evidence 核验）。
```

**English**
```text
Enrich the target 1–3 posts with up to 50 comments each via hongyan_enrich_works and read the compiled digest.md.
Cluster real user quotes into: (1) explicit pain points, (2) adoption friction, and (3) direct willingness-to-pay signals.
Cite comment IDs, like counts, and parent comment context verified via hongyan_evidence.
```

---

## 4. Long-Tail Search Autocomplete Demand Map / 原生下拉长尾需求地图

**中文**
```text
读取我当前已打开的小红书搜索页，用 hongyan_keyword_suggest 提取「AI 效率工具」的原生下拉联想词（先不展开 A-Z，快速拿主词联想）。
按「入门教程 / 对比选型 / 避坑吐槽 / 变现场景」聚类，选出最多 5 个能明确看出用户需求的长尾词并给出标题草稿。不要从下拉词推断实际销量或竞争强度。
```

**English**
```text
Use hongyan_keyword_suggest on the open Xiaohongshu search page for “AI 效率工具”. Skip A–Z expansion.
Group the suggestions into beginner guides, comparisons, pitfalls and ways to earn income. Pick up to five phrases with a clear need and draft a headline for each. Do not infer competition or sales from autocomplete.
```

---

## 5. Extract Douyin Video Transcript with Millisecond Citations / 提取抖音逐字稿与金句定位

**中文**
```text
对这篇抖音视频调用 hongyan_enrich_works（transcript=true，asrMode="local" 优先走本地 Whisper 不扣积分）。
拿到逐字稿后：
1. 提炼完整口播大纲和转折点，每个关键观点附上精确毫秒时间戳（可用 hongyan_evidence section="transcript" 复核）。
2. 总结它的完播留人节奏，给出一份 60 秒同结构脚本模板。
```

**English**
```text
Call hongyan_enrich_works on this Douyin video with transcript=true, comments=0 and asrMode="local".
Use hongyan_evidence with section="transcript" to check each key point and timestamp. Describe the changes of pace, then outline a 60-second script. If the transcript is missing, flag the gap and stop.
```

---

## 6. Reuse Existing Hongyan Monitor & Saved Topics / 零请求盘活已有对标监控与选题库

**中文**
```text
调用 hongyan_read_library 分别查看我红研插件里已有的 monitor（对标监控达标作品）和 topics（收藏选题），零平台请求。
帮我按「近 7 天新命中爆款」整理一份本周选题排期表，标出哪些值得立刻补采逐字稿深入拆解。
```

**English**
```text
Read monitor hits and saved topics through hongyan_read_library. Do not make any platform requests.
Build a weekly topic plan from hits recorded over the last seven days. Flag which works would benefit from a transcript, without requesting transcription.
```

---

## 7. Turn a YouTube vocabulary example into an idea / 从 YouTube 生词例句提炼选题

**中文**
```text
只用红研本地资料库。用 hongyan_read_library(kind="vocab") 找一条有原句和视频时间点的记录，结合已有精读笔记（kind="study"），给我一个英语学习短视频选题。
先展示原句、译文、视频原址和时间点。没有对应记录就说明缺口，不要编写例句。
我确认选题后，再用 hongyan_save_topic 保存一次，把来源和时间点写入备注。凭回执的 briefId 回查并告诉我保存结果。
```

**English**
```text
Use only the local Hongyan library. Look up a YouTube vocabulary entry with an original sentence and timestamp via hongyan_read_library(kind="vocab"). Use related study notes (kind="study") to suggest a short English lesson.
Show the sentence, translation, video link and timestamp. If the entry is missing, report that gap and stop.
Once I approve the idea, call hongyan_save_topic once. Include the source and timestamp in the note. Look up the returned briefId to verify the save.
```
