# 多类型MV入口｜2.2.0

## 按已有能力组织，不新增未实现承诺

内容类型、视觉风格、歌词方式是三条独立选择轴。新任务先提炼用户已给信息，只对真正影响成片的缺项合并确认；不反复盘问，不默认Y2K或人物，不自动全选生成。只要方案／分镜／提示词零生成，无需查账号或先上传。

## 第一层：内容类型

|类型|可用素材与制作方式|需要检查／边界|
|---|---|---|
|人物|用户有权使用的真人片、人物照片或写实人物镜头，直接复用或按已接入生成契约制作|身份、服装、道具、人数人工检查；不承诺按原曲精准演唱／口型／跳舞|
|动画|已有动画、插画、角色图或风格化片段，复用／单项生成后混剪|角色外观与跨镜视觉人工检查；不是自动动画工程／绑定／骨骼／口型引擎|
|风景氛围|自然、城市、建筑、光影、抽象背景，不需要人物|地点／授权、光线、画面衔接；不因Kpop／Y2K自动加入人物|
|文字主导|已校准LRC配真实背景和现有行级文字层，或已有含准确文字的画面|准确文字不依赖模型字形；其他效果待确认；没有时码不假同步|

这四类是入口和内容方向，不是四条都已做真实付费模型效果验收的生产线。现有本地渲染适用于四类已有图片／视频；生成模型选择、授权和媒体约束仍按原契约。

## 第二层：视觉风格

写实、电影感、Y2K、Kpop、插画、3D、自定义；未指定时不附加新风格。风格应作用于已确认内容：风景可电影感／插画／3D，动画可Y2K／Kpop／插画，人物可写实／电影感。不要强制“动画＝3D”“Kpop＝真人偶像”或把每个风格都生成一份。

四套旧配方A–D＋E仍保留兼容，新简报内部用E保存真实内容／视觉方向，不能再默认叠C的甜酷人物设定。新明确分镜也不夹旧style ID，风格变更先重新确认项目版本。

## 第三层：歌词方式

- **不加**：不添加歌词层。即便Agent在plan输入lyrics，也不能绕过简报擅加；用户另要标题仍需提供准确已有文字画面。
- **行级歌词**：原曲＋已校准LRC＋合法覆盖字体；现有平面淡入淡出。支持人物、动画、风景或文字主导，不是独立画风。LRC导入不等于校准通过。
- **其他待确认**：逐词变色、弹跳、3D、人物遮挡等先说明需求和现有能力。没有实现就停对应项，不默默降成普通字幕；用户接受行级方案须新确认。

只有歌词先做创意／意象／分镜／提示词，不自动作曲、听写或对齐。歌曲同步必须有音频与可靠时码。无音乐文字短片可另确认时长与文字节奏，但本版执行只复用含准确文字的已准备画面；不能把文字字符串当作已渲染结果。

## 混合内容

可选主线与辅助，如人物＋风景，动画＋文字。简报记录supporting_content，明确分镜记录每镜content_type；只有已确认主／辅类型可用。先单一视觉方向样片，不自动四类都生成；内容穿插不意味着画风突变。

歌词“副歌加”需要真实时间范围。Agent先提炼此要求，但不可凭歌词文本猜副歌，也不能把本版LRC整条包装宣称已有自动副歌选择功能。

## 现有流程内的简报和验证

scripts/creative.py与mv.py的catalog／brief只做选择目录与JSON记录，无网络、无生成。用户不会填写JSON，Agent从自然语言提炼，得到真实确认后再写confirmed=true。

简报字段：content_type为people／animation／landscape／text；visual_style为realistic／cinematic／y2k／kpop／illustration／3d／custom／unspecified；lyric_mode为none／line／custom；supporting_content为已确认辅助类型；可选purpose／requirements／custom_visual。lip_sync只能不要求／未支持，不能通过选人物开放精准演唱。

**示例（结构样例，不是假用户已确认）：**
```json
{
  "content_type":"people",
  "visual_style":"realistic",
  "lyric_mode":"line",
  "supporting_content":["landscape"],
  "requirements":"用用户照片作为人物主线，海边空镜，副歌歌词需校准范围，不要求演唱口型",
  "confirmed":false
}
```

未确认简报可保存供审阅，执行初始化会拒绝。文字主导且none需要text_source与text_in_assets_confirmed，表示用户已经准备和确认准确文字画面；该字段不代表程序自动OCR或排版成功。custom效果保持pending；line且无音频拒绝同步执行。

```bash
uv run --with numpy --with pillow --with imageio-ffmpeg --with fonttools "$PKG/scripts/mv.py" catalog
uv run --with numpy --with pillow --with imageio-ffmpeg --with fonttools "$PKG/scripts/mv.py" brief --input selection.json --output brief-v1.json
uv run --with numpy --with pillow --with imageio-ffmpeg --with fonttools "$PKG/scripts/mv.py" init --project ./mv-project --audio song.wav --brief brief-v1.json --rights-confirmed
```

例中素材文件需真实存在；不能照抄confirmed或报价作用户授权。内容选择确认不等于新增付费任务授权。

项目、时间线、分镜表和handoff保留制作简报hash及每镜内容／视觉／歌词身份；变更使旧渲染／样片不再适用，创建新版本并确认。原镜头返修仍仅失效目标镜头，其他素材不变。只改简报不代表已重制对应画面。

## 当前与未来分开

已支持：三层目录、简报验证、内容穿插检查、分镜身份记录、已有素材混剪、行级歌词、4.5提示词、成片／交接与镜头级返修。

尚未新增：自动选原曲片段、自动歌词对齐／行级返修、多尺寸发布队列、真人精准演唱、动画工程／骨骼、自动人物一致性、准确3D歌词、4.5生成API。原生成仍4.0契约，不把4.5提示词错投进去。
