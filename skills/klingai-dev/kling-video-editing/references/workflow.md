# 视频剪辑与素材补制 · 业务参考

本页保留原组件的业务方法、示例或宿主操作。宿主工具按本机实际注册情况使用；可灵媒体请求统一使用本包入口和本次确认单。

## 时间线字段最容易混淆的地方

| 操作 | 正确字段与含义 |
| --- | --- |
| 添加片段 | add-clip 用 track；position 是插入到第几个片段的位置，不是时间线秒数 |
| 裁剪 | trim 用 track_index、clip_index、in/out；in/out 是源素材内时间码，不是总片位置 |
| 切割 | split 用 track_index、clip_index、at，at 是源素材内切点（不是相对片段开头）；切完重查索引 |
| 移动 | move-clip 用 from_track、clip_index、to_track、to_position；to_position 仍为片段序号 |
| 空隙 | add-blank 用 track_index、length 时间码，不能用 add-clip.position 表示任意秒数偏移 |
| 删除片段 | remove-clip 默认会让后续前移；no_ripple=true 保留空隙，先考虑总时长与字幕受影响范围 |
| 音轨静音 | mute 用 track_index，unmute=true 才是取消静音；hide（unhide=true恢复）处理画面可见性，不等同音量 |

规划的时间线可记录“轨道、源入/出点、时间线起止、用途”。执行时转换为上述真实操作；若工具无法表达目标插入点或联动变化，说明限制，不将计划表冒充已编辑工程。出点边界与帧率可能产生帧级时长差，以工程和导出探测为准。

## 字幕与音轨

- 旁白与 BGM 各建 type=audio 轨道，以真实文件作为 resource。无音频来源就说明未配乐；无音轨的视频不引用不存在的流。
- 只有用户明确要求字幕时才制作，不因有旁白、对白或营销场景自动添加。优先复用用户提供且对应当前成片的 SRT/ASS 或已确认文本及时间码，不重复转写；用户只要外挂字幕文件时不烧录视频。
- 自动字幕流程：从最终视频提取音轨 → ASR 取得文本和逐句起止时间 → 生成 SRT/ASS → 用宿主 FFmpeg 叠加字幕并保留原声音轨。当前 `transcribe_audio` 只返回文本、音频总时长和 .md 文件，没有逐句/逐词时间戳，也不直接接受视频；缺真实时间轴时说明无法自动对齐，请用户提供带时间码的字幕，不按总时长均分、不把脚本时长或估计时间当 ASR 结果。
- `shotcut_manage_filters({request:{action:"list-available",category:"video"/"audio"}})` 查询候选，再在 request 内用 action=info 读取 filter_name 的真实参数。不能将字幕文件路径放入普通文本字段就声称完成烧录。
- 添加滤镜用 action=add、filter_name、params；params 的值是字符串。track+clip 定位单片段，只传 track 作用整轨，两者省略是全局；字幕不要误加到整片所有轨。
- 调整音量根据真实音频滤镜的单位和参数定义，不能把 0～1 的透明度当音量；需要分时压低 BGM 时确认实际滤镜是否支持时间控制，不能假称自动闪避。
- 修改/删除现有滤镜先 action=list 取 filter_index，随后 set/remove；filter_index、clip_index、track 不能互换。

## 原成片配方中的检查要点

- 记录每段的宽高、fps、时长；配音总时长。不能仅凭素材来源认定它是 24fps。工程规格以真实 profile 或 new 自定义尺寸/帧率及素材探测为准。
- 中文字幕应选本机实际可用字体并留足对比、描边和安全区；`PingFang SC` 是原 macOS 配方的字体例，不是跨设备保证，不填不存在的字体名。
- producer/entry 的 `out` 是**闭区间最后一帧**，用 `时长 - 1 帧` 表示。该说明用于理解原 MLT 工程和核对边界，不要求手写 XML；不同工具字段仍按其实际时间码语义。
- 渲染出黑片/无声时，先用 project 的 info/xml 与素材 check 核对轨道、引用、遮挡、静音和混音，不因任务成功返回就忽略黑片。原配方的 tractor/qtblend/mix 是 MLT 结构，不是任意可调用的 action。
- 优先在关键时点检查已有预览或用 thumbnail 取得输入/导出素材缩略图，避免反复渲染整片；thumbnail 不等于未渲染时间线的合成预览。没有可用预览工具时明确限制，不恢复外部渲染命令。
- 当前剪辑工具不保留跨调用的 undo/redo。删除片段/轨道、覆盖用户已有工程或输出前先确认，并保留必要备份。
- 本机编辑和渲染不按收费生成提交处理；如果流程需要新的图片、视频或配音，分别使用相应能力并遵守其生成确认和停止规则。
