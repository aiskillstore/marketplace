# Shotcut 工程剪辑与补镜 · 业务参考

本页保留原组件的业务方法、示例或宿主操作。宿主工具按本机实际注册情况使用；可灵媒体请求统一使用本包入口和本次确认单。

## 例子

用户：“把已上传工程另存，再只调整第二片段”。以下路径/索引须替换为本次真实返回；按依赖顺序执行，不能忽略失败继续批处理。
```json
[
  {"tool":"shotcut_project","input":{"request":{"action":"info","project_path":"/session/input/source.mlt"}}},
  {"tool":"shotcut_project","input":{"request":{"action":"save","project_path":"/session/input/source.mlt","save_as":"revised.mlt"}}},
  {"tool":"shotcut_edit_timeline","input":{"request":{"action":"clips","project_path":"revised.mlt","track_index":1}}},
  {"tool":"shotcut_edit_timeline","input":{"request":{"action":"trim","project_path":"revised.mlt","track_index":1,"clip_index":1,"in":"00:00:01.000","out":"00:00:03.000"}}}
]
```
工程引用缺失时指出真实缺项并补素材，不宣称可在其他设备完整打开；.mlt文件不自动包含全部源素材。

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

## 合成方案到工程的交接记录

多轨、字幕和配音任务按需保留下表；简单裁切不必填完整表。表中“时间线起止”是计划，需要通过片段顺序、真实源入出点和空隙落实，不直接作为不存在的 API 字段。

| 顺序 | 真实素材与源入/出点 | 时间线起止 | 视频轨/位置 | 音频轨与用途 | 字幕文本与时间 | 叠加/转场 | 执行与核验状态 |
| --- | --- | --- | --- | --- | --- | --- | --- |

1. 先记录实际可用工程规格、目标格式、允许裁切范围；源素材参数与目标参数分别记录，不因缩放导出就声称完成竖版重构图。
2. 标明每段是否保留原声、旁白与配乐来源，旁白结束是否超出画面；字幕时间来自用户提供或已确认的时间码，不编造自动对齐结果。
3. 插入、删除或缩短片段后重新核对后续字幕、音频和转场位置；不要只检查视频轨而忽略其他轨道发生错位。
4. 先检查工程引用、轨道与时长，再检查真实导出文件和关键画面；需要听感、爆音或音画同步检查但没有实际观察时标待检，不以存在音轨证明声音正常。
5. 保存可继续编辑的工程时说明素材仍依赖原路径；交付 .mlt 不等于自动打包全部源素材。资源检查失败时指出缺失项，不宣称项目可在其他设备完整打开。
