# 鸟群视频所选动作

来自用户确认的《几万只鸟为什么能够一起转弯》preview-v8 工程（4K v8 成片所用），2026 年 12 月 3 日明确选择纳入。共 13 条候选、17 个片段：3 个新条目（闪光转向波、群鸟避鹰、三泳道对照）与 12 个挂到已有条目的示例。逐字时间与来源校验值见[来源记录](SOURCE.json)。

保留原工程的鸟形几何、运动公式、固定种子、缓动与逐格节奏。大体积的预计算轨迹不整份搬：由[烘焙脚本](../../../../state 记录见 verify)按片段窗口从只读源工程抽出需要的 30Hz 帧差分，打包成 `catalog/effects/intake-20261203-boids-field-data.js`（整群轨迹切片）与 `…-boids-research-data.js`（半径研究录制帧）；绘制代码按原公式由当前秒直接求值。编译后的入口是 `catalog/effects/intake-20261203-boids.js`。组件的 `speed=1` 沿用成片节奏（成片秒与播放秒 1:1）。

- 成片秒 → 源时间轴：`src/film-clock.js` 的分段锚点；开场片段另乘 `src/film-field.js` 的开场画面时钟（先快后慢落回源时间轴）。
- 三泳道对照的鸟群是真实 2D Boids 仿真复刻（固定种子 7，mulberry32），三条泳道同一初始群、只差规则开关；飞出泳道的鸟按原设计不再回来。
- 鹰穿群与放大镜共用同一份研究烘焙帧；按确认范围去掉固定半径圈、「N 个邻居」读数与镜头外的鹰。
- 双机位视锥片段与文献划线片段按确认范围不含罗马椋鸟论文照片（见下）。
- 肖像裂解片段使用用户自己的黑帽形象原画；三连图标与告别文字不收（库内已有同类条目）。
- 不含旁白、字幕、音效与安全区标记。

文字与数据为固定示例，在 `catalog/remotion/intake-20261203/boids/` 各绘制模块中编辑；画板按主体取景框等比缩放。按原 1080×1440 画布绘制，超出原像素尺寸的大幅放大没有额外清晰度保证。

## 素材与许可

| 素材 | 来源与许可 | 说明 |
| --- | --- | --- |
| `sunset-ocean.webp` | Sebastian Voortman 摄，[Pexels #189349](https://www.pexels.com/photo/body-of-water-during-golden-hour-189349/)，Pexels 许可（免费使用，无需署名；本条为致谢） | 开场夕阳海面。原工程做竖幅裁切与调色；出处记录在源工程 `refs/field-sources.md`。许可文本见 [Pexels-license.txt](Pexels-license.txt)。 |
| `wise-outro.webp` | 用户本人形象（原画） | 用户素材；示例保留，实际使用请替换为自己的形象。 |
| `rome-camera-atlas.webp` | 用户自己的 Blender 工程生成（源工程 `tools/build-research-camera.py`） | 双机位贴图，随绘制代码按 Apache-2.0 提供。 |
| `agent-relay/*.webp` | 用户自己的 Blender 工程生成（源工程 `tools/build-agent-relay.py`） | 设备四层贴图（底座/转盘/上盖/工具），随绘制代码按 Apache-2.0 提供。 |
| 得意黑 Smiley Sans | OFL | 不随本目录重复分发；引用库内 `catalog/assets/knowledge-video/SmileySans-Oblique.otf` 及其许可文本（SHA-256 相同：`139b5dcb…`）。 |
| 烘焙轨迹数据 | 源工程预计算轨迹的片段切片 | 数据文件见上；生成脚本与窗口记录在验收目录（state 记录），不进入库内运行时。 |

未收录的第三方素材：罗马椋鸟论文照片（`rome-stereo-2008.webp`，Ballerini 等 2008 年论文图 1）与 1987 年 SIGGRAPH 论文页截图（`reynolds-*.webp`）许可未核实，涉及片段按确认范围未使用或已裁去。椋鸟照片 `starling.webp` 不在本批片段画面内。工笔鹰不是图片，是用户工程里的纯代码绘制。

绘制代码 Apache-2.0。
