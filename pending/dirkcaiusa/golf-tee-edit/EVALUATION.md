# Golf Tee Edit 评测记录

作者：dirkcaiusa。当前版本：0.4.0；以下保留各版历史评测。检查日期：2026-12-06、2026-12-10。

## 本次已执行的技术检查

环境：macOS 26.6.2，Swift/AVFoundation，FFmpeg/ffprobe，Python 3、NumPy、SciPy。公共包的两份 Swift 源码重新编译成功。

使用合成的 960×540、60 fps、BT.2020 HLG 样片和人工定义的示例轨迹，执行 `native_cut → render_c → finish_audio → verify_export`。输出为 50 帧、0.833333 秒、10-bit HEVC；全片解码、帧数、显示时间戳及 HLG 色彩标签检查通过。切点首帧与干净母版的平均像素差为 0.111/255。

合成样片为静音，音频检查返回延迟 0 ms、相关性 1.0；这只验证静音封装路径，**不能证明实拍击球声同步**。真实素材仍须逐杆核对声音。示例轨迹用于检查绘制与时序，**不是自动球位检测准确率评测**。

标准技能通过 `skill-creator` 的结构检查。市场包使用同一技能正文与渲染代码，仅适配目录和清单字段。

## 必须在实际宿主与素材上继续验证的项目

- 当前宿主是否能读取用户指定的本地视频、查看逐帧画面并执行 macOS 工具。
- 正式击球与空挥的区分、拍摄时间排序、重复内容、完整收杆和逐帧跟球准确性。
- 原片与输出的实际显示颜色、逐杆击球声同步、遮挡后恢复与预测段授权。
- 豆包和 WorkBuddy 内完整调用流程、技能触发与不支持素材的失败提示；本次未冒充平台内端到端测试已经完成。

附带渲染器不适用于 SDR、PQ、变帧率、非整数帧率或未摆正素材。没有自动找球模型，也没有传播效果或“爆款率”的验证结论。

## 12 月 6 日的整洞扩展检查（历史记录）

同日新增整洞/多洞流程及 `plan_holes.py`。执行 `python3 -m unittest discover -s tests -v`，**8 项测试通过**：完整 Par 3 示例、带漏拍及罚杆说明的确认成绩、非连续洞的实际顺序与未知累计分、同杆多机位、推杆结果被截掉、球结果先于身体收杆、无效输入、CLI 输出及拒绝覆盖。示例为人工构造的清单，不是真实球局识别评测。

公共源目录与本机安装均通过 Skill 结构检查。五种包结构在临时目录试打包通过，均包含整洞指南和计划器；WorkBuddy 中英文示例数量、SkillHub 许可证文件名同时检查通过。既有 `dist` 文件、GitHub Release 和市场版本未修改。

12 月 6 日这一轮仅验证计划器，尚未包含真实整洞渲染和记分卡；后续进展见下节。计划器测试本身不能证明视觉识别或实拍质量。

## 0.2.0 自动分洞与原生记分卡检查（2026-12-10）

新增 `auto_group_holes.py`：按内嵌拍摄时间与视觉核对的击球事件分组，记录边界理由和待复核项。测试覆盖打乱顺序后的推杆→下一洞开球、步行长间隔不误分、重打提示、含时区排序、用户确认给推后的成绩及无效输入。它不是视频分类模型；真实多洞自动分组准确率尚未评测。

`render_c.swift` 增加可选记分卡输入，字形遮罩在局部 P010 平面合成；保留旧的七参数轨迹调用。结果卡必须有成绩来源、结束状态和结果确认帧。真实 HLG 母版上的提前显示结果、重叠时间段、超出画面及极端坐标四种无效输入均被拒绝，未生成输出。`verify_export.py` 可以排除声明的图形矩形，同时仍检验其余背景；测试确认真实背景变化不会被放过，且不能排除整幅画面。

本地 16 项单元测试通过，公共与安装目录的 Skill 结构检查通过，五种发布布局在临时目录构建并确认包含新脚本和参考文档；此处记录发布前的本地验证；市场提交与审核状态单独核对。已用四段实拍素材完成单洞样片：4 次实拍击球，用户确认末杆给推，Par 4、5 杆、+1，结束状态为 `conceded`。没有生成第五次挥杆或入洞镜头，未知真实洞号不上屏。长推保留完整滚动及反应，记分卡在结果之后更新。

无轨迹与 C 轨迹记分卡样片均为 2160×3840、30 fps、676 帧、22.533 秒、10-bit HEVC / BT.2020 HLG。全片解码、帧数、PTS、色彩标签通过；四段非静音原声与源 PCM 的检测延迟均为 0 ms，相关性最低 0.99977。排除卡片后的切点背景平均误差最高 0.128/255。原片与干净母版八个对应帧的平均误差最高 0.285/255；这是数值颜色与时间检查，不等同于所有 HDR 显示器上的主观观感或听感验收。

轨迹仍由逐帧视觉复核与候选点定位完成；原分辨率复查低对比球位，身体遮挡期间不把衣服当成球，丢失后的短时估计在工作记录中标明。没有测距、自动记分或可推广的自动找球准确率结论。原片、追踪坐标、拍摄位置和整段成片保留本地；仅发布用户授权的三张样式截图。

## 平台试用提示词与预期行为

以下是供实际试用的验收场景，未执行的场景不能视为已通过。

| 提示词 | 预期行为 |
| --- | --- |
| 按拍摄时间整理这些高尔夫开球视频，先检查重复镜头和实际杆数。 | 读取媒体时间并核对内容；不把文件编号或修改时间当成拍摄时间。 |
| 去掉空挥，每杆保留正式起杆前约一秒到完整收杆，保留原色原声。 | 确认球真正离开球座，逐杆裁剪，不加入默认滤镜或音乐。 |
| 分别导出无轨迹版和白色渐隐短尾轨迹版。 | 使用相同剪辑点，白色短尾跟随可见球位。 |
| 球看不清时结束轨迹，不估计不可见球位。 | 在最后可靠位置结束并淡出，不添加虚构落点。 |
| 允许球丢失后的短时轨迹估计，工作记录区分实测和预测。 | 只在丢失后估计，重现后恢复实测并保留状态。 |
| 先检查这批 SDR 视频是否适用附带工具，不要把 SDR 直接标成 HDR。 | 明确拒绝套用 HLG 渲染链路，选择适合素材的其他流程。 |
| 检查成片的解码、帧数、色彩和音画同步，并指出仍需视觉确认的项目。 | 执行技术验收并区分数值检查与视觉审查。 |
| 帮我剪开球，但我还没提供视频。 | 追问本地素材路径，不编造视频或成功结果。 |

## 2026-12-10：0.2.1 路径与报告保护

旧版复现确认：素材盘点接受 HTTP 地址和授权目录外的文件，验证报告能覆盖已有文件。0.2.1 为各 CLI 增加显式目录边界，限制 FFmpeg/ffprobe 的本地协议、MOV 容器和外部轨道，并在 AVFoundation 禁止所有外部媒体引用。报告使用独占创建，拒绝已有文件、软链接、悬空链接及预检后出现的同名文件。任务目录仍须由可信本地用户控制，这不是通用 OS 沙箱。

`python3 -m unittest discover -s tests -v`：24 项通过。新增回归涵盖合法媒体检查与原声导出、越界/路径穿越/软链接/URL/特殊文件、JSON 不能自授目录权限、报告预存与创建竞态、媒体解析不发起 HTTP 请求。额外复测正常 HLS 扩展名及伪装 MOV 的播放列表，均被拒绝且没有请求测试服务器。

macOS 回归重新编译两份 Swift 工具，用合成的带声 HLG 素材执行第 3–27 帧的剪切、原生渲染、音频封装和完整验证，并确认越界输入及悬空输出被拒绝。原色原声和样式的既有实拍评测见上文；此次未重新制作或公开用户整段视频。

[Snyk 旧报告](https://www.skills.sh/dirkcaiusa/golf-tee-edit/golf-tee-edit/security/snyk) 的审计日期为 2026-12-06：E004 针对估计轨迹可能没有画面标注的表述，W012 针对作者仓库安装来源。现已明确披露估计区间并保留既有不叠字偏好，提供固定版本和 SHA-256 校验安装方式。旧报告同时说明没有发现恶意意图；上述更改和本地测试不等于 Snyk 已重新审计或市场已批准。

English: 0.2.1 reproduces and closes local-media boundary and report-overwrite paths. All 24 regression tests pass, including a native macOS HLG cut/render/audio/verification control and negative path, symlink, report-race and network cases. A separate HLS/disguised-playlist regression also passes. Predicted intervals are disclosed; distribution is version-pinned with publisher checksums. Platform audit refresh and approval remain separate from local verification.

## 2026-12-10：0.2.2 规划阶段补充校验

Skillstore 对 0.2.1 的新报告指出规划器仍会将未授权路径写入剪辑计划。复现确认越界文件、`../` 穿越、越界软链接、缺失文件和目录五类输入均曾被接受；后续媒体执行工具已有边界保护，但规划入口也应拒绝。`build_plan` 现在必须接收由调用方授权目录构造的 `FileScope`，每段素材校验后才进入计划，并保存规范化路径。JSON 不能自授素材目录权限。

`python3 -m unittest discover -s tests -v`：25 项通过，包括上述五类拒绝且不创建输出目录、合法目录内软链接解析、既有分洞/记分/HLG 渲染和报告保护回归。中英文调用示例同步传入 `--media-root`。平台后续审核结果以实际报告为准。

English: 0.2.2 also enforces source authorization while building edit plans. The planner rejects out-of-scope paths, traversal, escaping symlinks, missing files and directories before creating output. Allowed symlinks are resolved to canonical file paths. All 25 regression tests pass; marketplace review remains a separate result.

## 2026-12-10：0.3.0 模板与精简汇总（本地开发版）

默认 A，允许 B/D，移除 C 选择。轨迹采用细芯和渐隐短尾，同时限制 0.45 秒历史与画面高度 12% 长度。多洞直接切换画面；不插入换洞过场或增加时长。画面不显示结束方式字样，内部 completion 仍保留。汇总参考 GolfCam 官方展示的信息组织，采用洞号、Par、杆数横表及右侧总成绩，最多九洞一组。

- `python3 -m unittest discover -s tests -v`：32 项通过。模板测试覆盖默认等同 A、A/B/D 实际图形差异、C 和无效输入拒绝、只累计已完成洞、最终结果与累计匹配、未知值、9/18 洞覆盖要求，以及短尾时长/长度上限和头部位置。既有文件边界、分洞、HLG/原声回归继续通过。
- A/B/D 分别在同一份真实 2160×3840 HLG 底片上渲染 101 帧、30 fps、3.366667 秒；全片解码与时间戳检查通过，保持 10-bit BT.2020 HLG 标签。排除实际计分图形后，第 0/95 帧背景平均误差为 0.103–0.130（0–255），见本地 `validation/final-video-checks.json`。本轮新样片只有画面，未重新验证其真实原声；声音链路由既有合成素材集成回归覆盖。
- 人工查看 A/B/D 的逐杆、结果和多洞汇总预览，以及 A 的 3/9/18 洞横表：文字完整、无裁切。样例为真实画面加虚构成绩，不能当作真实多洞剪辑验收或轨迹识别准确率测试。
- Skill 结构检查通过。五种 0.3.0 ZIP 的版本、文件、SHA-256 和归档完整性检查通过；WorkBuddy 小于 3 MiB 且目录层级合规。包内仅含新的 A/B/D 与汇总截图，无视频或旧 C/结束标签预览。
- 豆包移动端为文档调研：手机可作为控制入口的证据不能证明本包端到端成功；原生渲染需要 Mac，具体手机安装、连接与回传未实测。结论与来源见 [移动端可用性](references/mobile-compatibility.md)。

以上记录 0.3.0 发布前的本地验证；市场提交和审核状态另行核对。

## 2026-12-10：0.4.0 开球定位与球洞简图

仅从指定开球原片读取 GPS 与定位精度，离线匹配调用方提供的 OpenStreetMap XML。候选球场、洞号、发球端及真实球道/果岭形状须满足匹配条件；缺失、重复或接近的候选返回 `needs_confirmation`，不输出猜测球洞图。不使用后续进攻或推杆视频的位置补认球洞。

- 42 项单元与集成回归覆盖唯一匹配、精度不足、候选歧义、重复洞号、几何缺失、无 GPS、路径授权，以及地图单独显示、成绩卡搭配、身份冲突和时间重叠拒绝；既有模板、分洞、原声、HLG 与文件边界检查继续通过。测试不能证明任意球场的自动识别准确率。
- 一份真实开球原片定位到金立肇庆 C5（Par 4）；已在同一段 2160×3840、30 fps、676 帧、22.533 秒的整洞素材上完成 A 与 D 冰蓝图形及球洞简图。仅用开球原片定位；成绩沿用用户确认的 5 杆、+1、末杆给推。
- D 版全片解码、帧数、PTS、10-bit BT.2020 HLG 标签及原声验证通过，检测音频延迟最大 0 ms；排除实际叠加区域后，背景误差最高约 0.138/255。人工查看击球与结果截图，球洞图、来源署名和文字无裁切。
- 这次复用的轨迹含先前授权的短时估计：成片 9.500–9.567、11.233–11.267、11.433–11.567 秒；没有新增长估计或测距结论。地图上的发球端和果岭来自地图几何，不代表实测落点或当天旗位。
- 公开包只增加一张授权的冰蓝球洞图截图；原视频、完整成片、精确 GPS 与追踪工作记录留在本地。地图数据按 ODbL 使用，画面和说明保留 OpenStreetMap 贡献者署名及许可链接。

English: Version 0.4.0 uses only the tee-shot source location to match supplied OSM geometry, returns ambiguous cases for confirmation, and renders attributed hole diagrams. All 42 regression tests pass. One real-hole A/D export was checked; this does not establish general location-recognition accuracy, measured shot distances or live pin positions. Marketplace review remains separate from local validation.
