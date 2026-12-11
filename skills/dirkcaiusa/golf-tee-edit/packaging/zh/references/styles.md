# 实际渲染样式

默认 **A 雾白极简**，可选 **B 珊瑚竞技 / D 冰蓝数据**。每张图从左到右为逐杆信息、本洞结果、收尾汇总；均来自实际渲染器，不是生成的界面概念图。

| A（默认） | B | D |
| --- | --- | --- |
| ![A 雾白极简](https://raw.githubusercontent.com/dirkcaiusa/golf-tee-edit/v0.4.0/assets/template-a.jpg) | ![B 珊瑚竞技](https://raw.githubusercontent.com/dirkcaiusa/golf-tee-edit/v0.4.0/assets/template-b.jpg) | ![D 冰蓝数据](https://raw.githubusercontent.com/dirkcaiusa/golf-tee-edit/v0.4.0/assets/template-d.jpg) |

底片是真实高尔夫画面，成绩使用测试数据演示多个洞的组织方式，不代表原素材的真实多洞成绩。截图转为 SDR/sRGB 方便浏览，渲染视频保留 10-bit HLG。实际剪辑必须先确认洞号、Par、当前杆数和最终成绩；未知值保留未知。

- 上图为历史版本。当前球迹/杆头效果与计杆卡独立，非推杆双轨迹、加粗渐变及自定义配色见 [轨迹指南](trajectory-styles.md)；跟踪真实性和估计授权不随样式改变。
- 多洞直接硬切，随后更新本洞信息，不插入换洞画面或增加时长。
- 汇总采用 GolfCam 式顶部横表：洞号、Par、杆数三行，右侧总杆数和总差。最多九洞一组，完整 18 洞分上下两组。
- 结果只显示杆数和相对标准杆；结束方式留在内部记录，不生成入洞镜头。

> 把这些素材剪成完整几洞，保留原色原声和推杆完整滚动。默认用 A，也可指定 B 或 D。成绩按确认信息显示，多洞直接硬切，最后用紧凑横表汇总。

字段、调用与时机见 [模板说明](templates.md) 和 [分洞与记分卡](scorecards-and-grouping.md)。

0.4.0 的 [D 冰蓝球洞图实拍示例](https://raw.githubusercontent.com/dirkcaiusa/golf-tee-edit/v0.4.0/assets/hole-map-d.jpg) 展示仅用开球 GPS 匹配后叠加的静态简图。地图数据 © OpenStreetMap contributors，[ODbL](https://www.openstreetmap.org/copyright)；不代表实际球位、击球距离或当日旗位。完整样片保留先前允许的少量估计轨迹。流程见 [开球定位与球洞图](tee-location-and-maps.md)。
