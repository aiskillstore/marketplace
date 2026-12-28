# 运行、项目与续查｜2.2.0

## 新任务先用三层简报

先读content-style-lyrics.md，从用户自然语言提炼内容／视觉／歌词和辅助类型。已明确的信息不反复问；不明确内容不能由Y2K／Kpop推断人物。confirmed=true只在用户实际确认后记录，不等于付费授权。

```bash
uv run --with numpy --with pillow --with imageio-ffmpeg --with fonttools "$PKG/scripts/mv.py" catalog
uv run --with numpy --with pillow --with imageio-ffmpeg --with fonttools "$PKG/scripts/mv.py" brief --input selection.json --output brief-v1.json
uv run --with numpy --with pillow --with imageio-ffmpeg --with fonttools "$PKG/scripts/mv.py" init --project ./mv-project --audio song.wav --brief brief-v1.json --rights-confirmed
```

新简报初始化不叠旧默认C。主／辅内容在明确shots-file每镜content_type指定，不在背景里自动加人物。line须原曲＋已校准LRC，plan自动保留该选择；none不能擅加歌词；custom或未确认状态暂停执行但可先交简报。文字主导none仅复用已经准备并确认的准确文字画面，不自动渲染任意歌词或估时。

项目、分镜表、样片和交接保存简报身份；修改内容／视觉／歌词创建新版本并重验样片，不覆盖旧结果。人物／动画／風景／文字本地集成是流程检查，不是实际模型视觉效果验收。


## 先判断：4.5提示词或原生成契约

4.5文生／单首帧写作先读附件原规范、提示词写作和prompt45-adaptation.md；scripts/prompt45.py仅文本组装／检查／局部改写，无生成、无账号查询、无素材修改，标准输出只含正文。原始需求和材料先由Agent语义核对，再提供结构化稿；不是要求用户自行填JSON。记录放.prompt45.json，不能混进prompt字段。

```bash
python3 "$PKG/scripts/prompt45.py" compose --spec creative-spec.json --output prompt-v1.txt
python3 "$PKG/scripts/prompt45.py" check --spec creative-spec.json
python3 "$PKG/scripts/prompt45.py" rewrite --spec creative-spec.json --shot 镜头二 --replacement replacement.json --output shot2-v2.txt
```

首尾帧／多参考／编辑／延长不在本附件范围；不削减需求转成单首帧。旧studio.py仍走4.0接口，未因提示词适配而迁移；显式--target-model kling-v4-5-preview或带.prompt45.json的输出会阻止提交。不把4.5写作文件静默交给4.0；需真正4.5生成时先核实当前调用契约并重新预览授权。


## 依赖与检查

Python 3.9+；numpy、Pillow、imageio-ffmpeg；歌词包装另需fonttools、具有libass的FFmpeg及合法字体。本版适配当前FFmpeg的fps_mode，建议FFmpeg6+；本机无FFmpeg时使用imageio-ffmpeg自带可执行文件，不要求用户手工配置终端。生成本身不需要numpy，真实图片预检需要Pillow。首次浏览器绑定另需Node.js18+，已有有效凭证不重复绑定。

以下给执行技能的Agent使用。PKG是已安装包的真实绝对路径，项目在用户确认目录；调用时保留全路径，不猜测文件。所有例子的媒体、提示词、字体、时间码须换成真实文件。

```bash
uv run --with numpy --with pillow --with imageio-ffmpeg --with fonttools "$PKG/scripts/mv.py" doctor
uv run --with pillow "$PKG/scripts/studio.py" auth
uv run --with pillow "$PKG/scripts/studio.py" bind
```

凭证仅本地环境／官方浏览器绑定；KLING_REGION为cn／sg，与账号匹配。不在聊天收Key，不把凭证写进项目／ZIP。DO_NOT_TRACK可关闭附加来源字段；data.json固定skillstore渠道与kling-music-video名称，版本从SKILL.md读取。

## 初始化与音乐分析

```bash
uv run --with numpy --with pillow --with imageio-ffmpeg --with fonttools "$PKG/scripts/mv.py" init --project ./mv-project --audio song.wav --rights-confirmed --style C --fps 30 --width 1280 --height 720 --budget 20 --currency CNY
uv run --with numpy --with pillow --with imageio-ffmpeg --with fonttools "$PKG/scripts/mv.py" analyze --project ./mv-project --lrc lyrics.lrc --manual corrected-beats.json
```

无音乐路线用明确--duration，不传--audio。E须--custom-style。init前由用户确认授权，--rights-confirmed只是宿主记录确认，不是版权自动审核。

manual文件结构示例：
```json
{"beats":[0.5,1.0,1.5,2.0,2.5,3.0],"confirmed":true,"lyrics_confirmed":true}
```

只有用户真的试听校正后才写true。拍点严格递增并在实际原曲范围；LRC保留offset、多时间戳与正文。没有时间码的歌词不自动对齐，未确认的节拍不用于精准卡点声明。分析版本和输入hash保留，变更后需重新分镜。

## 分镜、单镜生成与素材绑定

```bash
uv run --with numpy --with pillow --with imageio-ffmpeg --with fonttools "$PKG/scripts/mv.py" plan --project ./mv-project
```

上条仅用于明确混剪的草稿；一镜到底增加--single-shot，明确镜数／时码／正文使用--shots-file。明确脚本不得被自动拍点切分；样片范围不合完整脚本时暂停确认，不能默默截断。风格方向放creative_direction，未写正文标needs_authoring，不当作完整prompt。

```bash
uv run --with pillow "$PKG/scripts/studio.py" image --prompt-file shot.txt --state ./mv-project/jobs/S001-v1.json --resolution 2k --aspect-ratio 16:9 --project ./mv-project --shot-id S001 --estimated-cost 1 --budget-limit 2
```

估价必须来自真实可核验报价，不照抄示例中的1／2。普通生成命令只预览，dry-run不保存确认编号。等用户下一条明确同意后，完全相同命令追加--submit-approved本次review_id。项目总预算预留和时间线版本都绑定确认；不单独用无project入口绕过MV预算。

视频入口分别text-video、animate（--first／可选--last）、remix（--source-url、--role、--audio native或original、--verify-remote）。视频明确--resolution与--duration，改编可adaptive画幅；animate不强加不支持的画幅参数。远程预检是真实网络读取，但不生成；素材读取授权与付费生成授权分开。

```bash
uv run --with pillow --with imageio-ffmpeg "$PKG/scripts/studio.py" collect --state ./mv-project/jobs/S001-v1.json --output ./mv-project/media/S001-v1.mp4
uv run --with numpy --with pillow --with imageio-ffmpeg --with fonttools "$PKG/scripts/mv.py" attach --project ./mv-project --shot-id S001 --state ./mv-project/jobs/S001-v1.json
```

若已有本地素材，attach用--file而不是生成。静态图片可作明确静止镜头，不假称它是动态模型结果；视频不够时长会被阻止，不静默循环／变速。--source-in指定实际源入点。

collect即使不下载，也同步项目费用；failed／未采用任务同样对账。未知成本不填0，预算内新增任务暂停。重复collect可复用同一已验收文件；不覆盖其他文件。提交结果不明仅查原state；人工在官方控制台核实后才用--task-id修复原单。

## 样片、歌词与全片

```bash
uv run --with numpy --with pillow --with imageio-ffmpeg --with fonttools "$PKG/scripts/mv.py" render --project ./mv-project --output ./mv-project/sample-v1.mp4
```

默认只返回完整时间线、音轨策略、contain留边与本地render-review_id。用户确认后原命令追加--render-approved编号，才真实编码。无媒体不假生成成片。

样片真实渲染／技术验收后，用户确认视觉再运行approve-sample --visual-approved；之后plan --full可扩展。改动样片素材／分镜会撤销旧批准，不能沿用旧样片扩展。全片风格区间可传--style-map；JSON为start/end/style对象数组，须先确认不重叠的真实范围。

歌词片plan增加--lyrics，必须已校准LRC并接受平面淡入淡出方案；render须--font合法字体路径，会校验字体字符覆盖。3D字效、逐词弹跳、人物遮挡、精准口型并未因此接入。

## 人物检查、返修与交接

人物清单JSON：identity、wardrobe、props、count均须用户实际检查后填true；attach可--character-check，--visual-approved记录人工视觉通过，不是自动识别。

```bash
uv run --with numpy --with pillow --with imageio-ffmpeg --with fonttools "$PKG/scripts/mv.py" revise --project ./mv-project --shot-id S002
uv run --with numpy --with pillow --with imageio-ffmpeg --with fonttools "$PKG/scripts/mv.py" storyboard --project ./mv-project --output ./mv-project/分镜-v2.md
uv run --with numpy --with pillow --with imageio-ffmpeg --with fonttools "$PKG/scripts/mv.py" handoff --project ./mv-project --output ./mv-project/音乐视频交接-v2.zip
```

revise只失效指定镜头；未变镜头hash保留。新素材／新生成另行确认；重编码不算重新生成。所有项目修改用事务锁；并发冲突提示稍后，不丢失预算／镜头更新。

交接包包含真实资产、项目／时间线、已渲染成片、QC、时间码和任务用量，不含凭证。路径改为包内相对引用，时码原件按hash核对；用于移交，不自动恢复在线任务。

## 测试

新增4.5提示词／明确分镜测试，不调用生成：
```bash
uv run --with numpy --with pillow --with imageio-ffmpeg --with fonttools "$PKG/tests/test_prompt45.py"
```


```bash
uv run --with numpy --with pillow --with imageio-ffmpeg --with fonttools "$PKG/tests/test_mv.py"
```

测试自合成音轨与图像、模拟生成响应，不读取真实Key、不提交付费生成。原基线范围见TEST_REPORT.md和PROMPT45_TEST_REPORT.md，本次新增验收见CONTENT_TEST_REPORT.md。

三层选择测试：
```bash
uv run --with numpy --with pillow --with imageio-ffmpeg --with fonttools "$PKG/tests/test_creative.py"
```
