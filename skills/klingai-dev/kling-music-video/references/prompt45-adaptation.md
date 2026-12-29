# 4.5提示词适配、结构与验收

## 本版定位

2.1.0新增4.5 Preview的文生／单首帧提示词分支，保留2.0.0音乐分析、混剪、成片和返修。用户附件原文逐字保存在kling-v4-5-preview-prompt.md；它是写作范围与规则来源，不是生成接口文档。

**提示词遵循4.5规则，不等于已接通4.5生成。** 原4.0入口和4.5提示词严格分开，不能靠改接口字符串或套用4.0参数宣称升级完成。仅写提示词不查账号、不上传、不付费生成、不修改输入素材。

## 附件九部分对应关系

|附件章节|新版落实|可执行检查／人工检查|
|---|---|---|
|1 适用范围|4.5文生／单首帧；咨询不改写；其他任务不削减素材转换|目标模型与素材范围可检查；用户意图由Agent判断|
|2 保留与改变|锁定主体、数量、持物、方向／顺序、结局、镜数、原话与声音|镜数、时码与原文字面可检查；事实及语义由Agent核对|
|3 构建画面|文生主体场景→动作→结果；图生当下→下一步→落点|正文按需自然组织；不机械要求三段模板|
|4 必要细节|过程与取景、固定称谓、情绪细节、首帧、运镜／切镜、声音分别处理|结构及部分显式冲突可检查；不自称模型自动理解图片|
|5 定向反馈|没做／没拍到分开；时长不足先删自行加项；精度后期校准|保留镜号时间与未改段可检查；原因只依据真实反馈|
|6 输出形式|局部只给替换段；多镜简述＋逐镜；连续自然段；角色／音乐可选|不添空栏目、参数／分析／评分；已知时长不自动添一镜到底|
|7 示例|白鹭、相框揭晓、两镜交接、开盖反馈作为测试样本|题材仅测试示例，不用于未相关用户任务|
|8 自检|动作可见、首帧事实、镜数、原话声音、范围／无新增逐项核对|人工自检须明确记录；程序不冒称审片或逐像素控制|
|9 输出约定|默认仅正文，一份；冲突仅澄清；提醒在独立记录|正文与sidecar分离，部分改写只返回目标镜头|

## 执行方式

Agent先读用户需求／脚本、可读首帧或用户给的必要描述，再按规范拟稿，逐项完成语义自检。不是让非技术用户手写JSON。

prompt45.py compose读取结构化创作稿，check读取同稿返回独立检查记录，rewrite读取原稿和目标替换，仅输出目标段；均无网络、无生成调用。结构不是固定创作模板，不存在空栏目强制补齐。

### 创作稿字段

|字段|含义|
|---|---|
|model|固定kling-v4-5-preview，防错称|
|task|text-to-video或image-to-video|
|request|保留本次真实需求；不把附件例子当新需求|
|composition|continuous为自然连续叙述；multi为明确多镜。continuous不自动宣称一镜到底|
|one_take|仅用户明确一镜到底时true|
|duration|用户已知总秒数；未指定就不填，程序不补默认秒数|
|shots|非空body；多镜可保留label和start/end，时码须有总长并连续|
|required_literals|必须逐字保留的台词／唱词／场景文字或字幕；由Agent从原话抽取|
|first_frame|仅图生：role=first_frame、count=1、observed为真实读图或明确文字描述；不将猜测标已观察|
|brief／characters／music|用户指定或确实影响目标时选填；未需要不填|
|sound|unspecified不新增声音；silent为静音；onsite_only需onsite；dialogue_no_subtitles；custom需精确body|
|questions|尚需用户确认的关键冲突；非空时停止，不交猜测版|
|semantic_review|Agent根据真实需求和素材逐项核对，不能为了通过检查直接全填true|

语义项：requirements_preserved、action_process_visible、roles_and_props_clear、frame_continuation_checked、shots_and_camera_checked、speech_and_text_checked、sound_checked、no_unrequested_additions。未涉及时按“检查确认不适用”记录通过；不得假称已经看过图或成片。

### 文生示例：没有指定时长

以下是已人工核对的文档示例，不是实际用户生成任务：

```json
{
  "model":"kling-v4-5-preview",
  "task":"text-to-video",
  "request":"白鹭起飞时翼尖划过水面。",
  "composition":"continuous",
  "shots":[{"body":"湖边，一只白鹭从低矮的木桩上起飞，翼尖擦过水面，划出一道涟漪。"}],
  "semantic_review":{
    "requirements_preserved":true,"action_process_visible":true,
    "roles_and_props_clear":true,"frame_continuation_checked":true,
    "shots_and_camera_checked":true,"speech_and_text_checked":true,
    "sound_checked":true,"no_unrequested_additions":true
  }
}
```

只输出正文，不新增秒数、风格、背景音乐、人物设计或“一镜到底”。若用户确实指定一镜到底，再添加one_take=true。若说“只要现场声”，需明确雨声／振翅／脚步等，不自动静音。

### 命令（由Agent执行）

```bash
python3 "$PKG/scripts/prompt45.py" compose --spec creative-spec.json --output prompt-v1.txt
python3 "$PKG/scripts/prompt45.py" check --spec creative-spec.json
python3 "$PKG/scripts/prompt45.py" rewrite --spec creative-spec.json --shot 镜头二 --replacement replacement.json --output shot2-v2.txt
```

参数中的文件须真实存在。output不存在才写，已存在不覆盖。正文文件旁边.prompt45.json保存目标模型、来源hash、正文hash、人工自检和独立精度提醒。compose／rewrite标准输出只有正文，check是明确要求的检查记录。异常只报澄清或缺项，不同时生成猜测版。

replacement为目标body＋重新核对的semantic_review；可携带原label／start／end但不能改。原文保留项被删改会阻止，其他镜头保持相同。程序不自行创作对白、翻译原话或变更时长。

## 与MV时间线的衔接

- 一镜到底：plan增加--single-shot，不插拍点切点、不在中途混合风格。
- 明确镜数／切点：plan --shots-file使用对象列表，含start/end/prompt，可选style；从0到本次时长连续衔接，不默认加镜。本文prompt指已写好的镜头正文，不是风格方向。
- 样片范围与整条明确脚本不一致时暂停；不截断完整脚本。可先确认独立样片或复用原素材验证风格，然后保留完整脚本扩展。
- 用户明确要混剪、未指定镜数才允许约3秒自动草稿；标draft_requires_confirmation，不能冒充已确认镜数或4.5原生多镜生成精度。
- 未写正文标needs_authoring，creative_direction保留风格参考；空prompt不伪装已可提交。

## 保留与未改的能力

单首帧提示词不使用原4.0的@start／@end／@source参考ID模板。首尾帧／参考改编保持原能力边界，不能宣称被附件覆盖。图片、音乐分析、平面歌词、混剪和MP4仍按各自契约。

A/B精准演唱、原曲音频驱动口型、独立作曲、克隆、准确3D歌词仍未实现。规范允许写对白／唱词，不代表对应音频驱动功能已接入。程序检查不证明真实生成质量、动作出现率、逐帧命中、字符一致或区域权限。
