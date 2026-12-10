# 开球定位与球洞图

## 识别规则

**只用已经视觉核实为开球的原始视频定位球场、球洞。** 读取该原片的 GPS；同一开球画面中的洞牌可用于核对。不能用第二杆、攻果岭或推杆视频的位置补足证据，也不能把上一洞的果岭当作当前洞发球区。剪辑中的时间排序仍照常进行，但不用于推断真实洞号。

能明确识别球场、球洞且有可用地图轮廓时，直接制作球洞图和成片，不再次要求用户确认。定位缺失、相邻发球区难区分、地图与洞牌冲突、球洞资料不全或没有开球原片时，向用户确认球场/分场/洞号或索取球洞图。只问尚未确定的信息，并继续处理其他已识别的洞。不能静默跳过，也不能为了自动完成而猜洞号。

先用原片的 `com.apple.quicktime.location.ISO6709` 获取坐标，再获取覆盖附近发球区的地图数据。OpenStreetMap 的原始 API 可提供包含球场边界、`golf=hole`、`ref`、果岭、球道和障碍轮廓的 `.osm` XML；保存查询 URL、获取日期和原始响应到任务目录。使用 WGS84 原始数据，避免把其他坐标系的地图直接混用。联网查询只需地点，不上传原片。

## 本地匹配与示意图

`scripts/tee_hole_map.py` 只接受**一段开球原片**和一份本地 `.osm` 地图，不会读取其他击球视频，也不联网：

```bash
python3 "$SKILL_DIR/scripts/tee_hole_map.py" "$MEDIA_DIR/tee.mov" "$WORK_DIR/course.osm" "$WORK_DIR/tee-match.json" --work-dir "$WORK_DIR" --media-root "$MEDIA_DIR"
```

脚本匹配包含开球 GPS 的唯一具名球场和球洞线路的发球端。当前采用保守规则：最近发球起点在 60 米内，与下一候选至少相差 40 米（有精度数据时还需超过其两倍），设备报告的水平误差不超过 25 米；分场洞号不能重复或缺失，果岭与必要球道轮廓必须可用。这是地图匹配阈值，不是识别准确率保证。前移发球台、地图缺失/旧数据、复杂多边形球场边界等情况可能转为人工确认；先核对地图覆盖和开球画面，不能调大阈值强行得到结果。

- `status: identified`：`hole_map` 可用于渲染。保留 `tee_source`、定位数据、地图路径和候选距离作为识别依据；无需用户再次批准。
- `status: needs_confirmation`：按 `reason` 和 `candidates` 向用户核对，不把候选编号作为已识别结果上屏。用户确认后按确认的球洞和可靠地图生成轮廓，记录确认来源。
- 工具报错或网络地图暂不可用：不能声称已经识别。可使用另一份可靠地图；仍无法确定时向用户确认。

示意图按真实轮廓绘制，发球端在下、果岭在上；只显示球场、洞号、已知 Par、球道、果岭、发球区和附近障碍。GPS 是拍摄手机的位置，不能当成球位或落点。图上发球标记和旗帜表示地图上的发球端与果岭参考点，不代表所选 tee 或当日实际旗位。不从这份 GPS 画击球路线或估算击球距离。

## 叠加到视频

沿用用户选择的模板（默认 A）。把已识别报告的 `hole_map` 加到对应 `scorecards.json` 条目，时间区间沿用母版帧号；同一洞所有镜头复用同一份地图，下一洞切镜头时换图。只有地图、没有记分卡时，条目仅保留 `start_frame`、`end_frame_exclusive` 和 `hole_map`，不用编造杆数。

默认右上角，宽度为画面 24%，与左侧记分卡错开。`hole_map.corner: "left"` 可改左上；这时需要把记分卡移到另一侧。渲染器拒绝图形彼此重叠。逐镜头检查人物、球路和平台控件；每一洞内位置固定，必要时整洞换边。地图与记分卡一起使用时，洞号和 Par 必须一致。

`hole_map` 包含 `course`、`hole_label`、可空的 `par`、`attribution`、归一化的 `tee/green` 坐标和 `features`。每个 feature 有 `kind`（`fairway/green/tee/bunker/water`）与 0–1 范围的多边形 `points`；还可保留不渲染的 `source_url`。保留地图来源署名。OSM 数据使用 [ODbL](https://www.openstreetmap.org/copyright)，示意图标注 `© OpenStreetMap contributors`，交付记录附上来源链接。

继续按 [渲染说明](rendering.md) 合成 HLG 和原声。`render_c` 输出的 `Overlay regions:` 自动包括小地图；将实际覆盖矩形传入 `verify_export.py --exclude-regions`，检查解码、帧数、背景色彩和音画同步，并目视检查真实地图与画面遮挡。

## English

Locate a course/hole using only a visually verified **tee-shot original**: its embedded GPS and, when visible, its tee sign. Do not use locations or chronology from approach/putting videos to infer hole identity. A unique, supported match with usable map geometry proceeds directly to production. Missing GPS, ambiguous adjacent tees, conflicting signs/maps, incomplete geometry or missing tee footage require user confirmation of only the unresolved course/course section/hole; continue independent, identified holes.

The local `tee_hole_map.py` accepts one tee video and one authorized OSM XML file. It performs no network requests and has no fallback to later shots. Preserve its source record; only `identified` supplies a renderable `hole_map`. Conservative distance/accuracy gates may require confirmation even for a real course. Do not loosen them to force a match. The map is a factual course diagram, not measured ball positions, flight, shot distance or today's pin position.

Attach `hole_map` to each timed scorecard for that hole, or use a map-only interval without invented scoring fields. The default is top-right at 24% frame width; `corner: left` requires moving conflicting scorecards. Keep one corner throughout the hole, preserve source attribution, and verify native HLG color/audio plus visual clearance before delivery.
