# Golf Tee Edit · 高尔夫开球剪辑

作者 **dirkcaiusa** · **0.1 初版（0.1.0）** · [MIT](LICENSE)

把高尔夫开球原片整理成原色原声的集锦：按拍摄时间排序、去掉空挥、保留正式起杆前约一秒到完整收杆，并可合成白色渐隐短尾轨迹。

**这是给 Agent 使用的工作流程与本地工具包，不是开箱即用的自动球追踪模型。** 实际击球识别和轨迹坐标需要视觉审查。首次使用建议从 1–2 杆样片开始。

## 能做什么

- 核对拍摄时间、重复片段、真正击球和完整收杆，适应不同杆数及文件命名。
- 输出无轨迹版和 C 版白色短尾，默认保留原构图、原速、原色和现场声音。
- 球可见时紧跟实测球位；用户允许时，丢失后根据既有运动估计，并在工作记录中区分实测和估计。
- 合并原始音频后一次编码，检查帧数、时序、色彩标签、切点背景与逐杆声音同步。

## 使用条件

Agent 需要能够读取本地视频、查看视频帧、执行命令并保存文件。附带 Swift 工具使用 macOS 的 AVFoundation、CoreGraphics 和 VideoToolbox，需要可用的 Xcode Command Line Tools。音频和验收工具需要 Python 3、FFmpeg/ffprobe，验收另需 NumPy、SciPy。

`render_c.swift` 只支持 **BT.2020 HLG、摆正后的画面、恒定整数帧率**，输出 10-bit HEVC。SDR、PQ、变帧率、29.97 等非整数帧率和混合方向素材需要其他适合其色彩与时序的流程。Windows/Linux 可参考剪辑和跟踪规范，**不能直接运行附带的 Swift 渲染链路**。

本地脚本不调用云端服务、不要求 API Key、不自带上传或发布功能。Agent 如何处理输入文件仍取决于所用宿主及其配置。

## 安装与调用

也可通过通用 `skills` CLI 安装（需要 Node.js 22.20 或更新版本）：

```bash
npx skills add dirkcaiusa/golf-tee-edit --skill golf-tee-edit
```

命令会让你选择安装到哪个 Agent。仅查看仓库中的技能可用 `npx skills add dirkcaiusa/golf-tee-edit --list`。CLI 能发现并安装此仓库，不代表 skills.sh 排行榜已经收录；榜单按实际安装数据更新。

下载 [Releases](https://github.com/dirkcaiusa/golf-tee-edit/releases) 的标准技能包，解压出 `golf-tee-edit` 文件夹，放入所用 Agent 的 skills 目录。例如：

- Codex：`~/.codex/skills/golf-tee-edit/`
- WorkBuddy 本地技能：`~/.workbuddy/skills/golf-tee-edit/`
- 其他支持 Agent Skills 的工具：使用对应的技能导入入口。

安装后让宿主重新发现技能，并提供原片的实际路径：

> 使用 golf-tee-edit 剪辑这些高尔夫开球视频。按拍摄时间排序，去掉空挥，保留正式起杆前约一秒到完整收杆。输出原色原声的无轨迹版和白色短尾轨迹版；球看不见时先结束轨迹。

如果希望延长不可见部分，可另行说明：

> 球看不清后允许按此前运动短时估计，重新看见球后恢复实测跟踪，并保留逐帧状态记录。

具体步骤见 [SKILL.md](SKILL.md)，坐标与剪辑点约定、编译和运行命令见 [渲染说明](references/rendering.md)。脚本不会自动生成剪辑点或跟踪点；输入 JSON 必须先根据实际素材核实。

## 0.1 的范围

- 无自动检测模型、无人值守全流程或“一键爆款”承诺。
- 没有测距或落点判定能力；推测轨迹不能证明球实际落在哪里。
- 默认不加入滤镜、音乐、标题包装和进度条，用户可另行指定。
- 技术验收不能替代对空挥、球位、遮挡和完整收杆的视觉核对。
- 只发布技能说明、源代码与打包资源，不附带个人原片、账号数据或机器相关可执行文件。

## 市场发布包

不同市场对清单字段和目录结构要求不同；发布产物由 `packaging/build_release.py` 生成，标准技能正文和渲染脚本共用同一来源。

构建需要 Python 3 和 PyYAML；在仓库根目录运行 `python3 packaging/build_release.py`，输出位于 `dist/`。发布包分别标为 `standard`、`workbuddy`、`skillhub`、`doubao` 和 `doubao-skill`，并附 SHA-256 校验文件。

豆包「公开技能 → 创建技能」使用 `doubao-skill` 包，`SKILL.md` 直接位于 ZIP 根目录。`doubao` 包则用于标准插件入口，内含插件清单和业务 Skill，限定桌面端可见；没有附加远程服务。两个入口的包结构不同，按实际上传页面选择。

实际检查结果和待验证项见 [评测记录](EVALUATION.md)，本地文件处理方式见 [隐私说明](PRIVACY.md)。

GitHub Release 可下载不代表腾讯或豆包市场已审核上架；市场状态以各平台的实际回执为准。

## English

Golf Tee Edit is an Agent Skill for trimming real golf tee shots and rendering a short, fading white ball trail while preserving the original look and sound. It requires frame-by-frame visual review; no automatic ball detector is bundled. The included Swift rendering pipeline targets macOS and upright, constant-integer-frame-rate BT.2020 HLG footage. See [SKILL.md](SKILL.md) and [rendering instructions](references/rendering.md) for the workflow and limitations.
