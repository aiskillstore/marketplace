# 用设计语法制作新卡

先读原文和原图。区分持卡人姓名、角色名、主要立绘和联系方式。半身截断的方向、脸的位置、需要保留的道具由看图确认。准备 UTF-8 的 `profile.json`，字段遵循 [App 约定](json-contract.md)。Windows 终端或重定向需要 UTF-8 时用 `python -X utf8`。用户给出的姓名、正文、联系方式和社交资料应在成图上逐项核对。联系方式较多时，把正面留给人物和署名。

`grammars` 的 `styles` 列出可组合语法。`printLayouts` 另列[单图印刷构图](print-studio.md)，用 `print-card` 制作。

从 Skill 目录运行以下命令。素材路径相对于输入资料，`--out` 指定新目录。以下用包内示例即可运行。

```bash
python scripts/card_studio.py grammars
python scripts/card_studio.py compose --style hero_typography --profile assets/examples/profile.json --out card-result
```

| 用户想做的卡 | 语法 ID | 可观察的设计特征 |
| --- | --- | --- |
| 人物大字报 | hero_typography | 姓名大字位于立绘下方的图层，持卡人署名单独排版 |
| 日系杂志 | japanese_editorial | 刊头双线、侧题签和非对称分栏 |
| 甜美洛丽塔 | kawaii_lace | 蕾丝边、蝴蝶结和珍珠点列 |
| 偶像应援 | idol_stage | 放射线、星群和舞台光色 |
| 拼贴手账 | scrapbook | 相纸边、纸胶带和针脚线 |
| 双人 CP | dual_character | 独立的两个人物图层、分区色块和共享标题 |
| Neo-Y2K | neo_y2k | 银紫镀铬光环、果冻渐变贴片与轻盈的角色题签 |
| Digital Maximalism | digital_maximalism | 叠放浏览器窗、像素贴纸、高饱和撞色和重复角色字 |
| Cybercore | cybercore | 深石墨底、青绿终端网格、直角扫描框和紧凑信息区 |
| Acid Graphics | acid_graphics | 酸性荧光底、黑色环线、斜纹警示和粗体标题 |

四套数字风格都支持横竖版，从 `grammars --style acid_graphics` 等命令查看可用构图。用 `--density rich` 看完整装饰，用 `--density sparse` 评估人物和文案较密时的版式。角色字、窗框、扫描线、渐变和贴纸图形都可独立编辑。

**输入与构图**

- 立绘使用 `frontImageUrl`，头像可用 `avatar`。`--partner path/to/second.png` 指定第二个人物，背面配图用 `backImageUrl`。没有立绘时可制作文字卡。远程图片先通过 `assetMap` 提供本地副本。编译器把实际使用的图片复制到交付目录，去除透明空边，并在 IR 中记录原尺寸和裁边范围。
- `--character-name "角色名"` 给装饰字指定内容。持卡人姓名仍从 `name` 读取；与署名不同的角色全名也进入背面信息层。双人设计可提供共享标题。
- 用 `--orientation portrait` 生成竖卡。`--composition left_anchor` 可锁定当前语法支持的构图，`--subject-scale 0.85` 按可用人物框缩放。`--density sparse|medium|rich` 控制装饰组数量。`--typography` 和 `--back-layout` 接受 `grammars` 列出的 ID。
- `--subject-anchor auto` 根据透明立绘下缘的连续实色横切口判断贴底。用 `bottom` 明确要求贴底，用 `frame` 采用构图框原有位置。模板中的内嵌头像也保留其构图框。打开预览确认人物姿态与检测结果一致。
- 源图的 `sourceFraming` 记录疑似已截断的边和透明裁边坐标。要选用完整立绘时，先打开源图检查头顶、手脚和配件，再用 `--reject-source-cuts` 拦截边缘有连续实色的透明正面人物图。实底图的边界需要肉眼核对。改变取景或贴底只能摆放已有像素。
- 自动配色先采用语法的明暗结构，再用角色代表色调整强调色和装饰区域。双人卡分别用两个角色的颜色调整左右分区。`fit-report.json` 对应的 `design-ir.json` 记录实际渲染色值，`palette` 记录匹配到的色库编号。指定 `--palette P037` 时直接使用该色板。二维码按需加 `--qr`，资料需提供真实的 `qrValue` 或 `shareUrl`。验收时用 OpenCV 从 340 像素宽的完整背面和高清缩略图解码并比对原值。

**组合自己的语法**

从 [人物大字报](../grammar/styles/hero_typography.json) 复制一份 JSON，用 `--grammar my-style.json` 代替 `--style`。同一份资料可以换构图、密度或色板，输出到不同目录比较。也可以自行调整下列八个维度。

| 维度 | 可编辑的规则 |
| --- | --- |
| 构图 | `composition` 按偏好列出候选，格线分割随人物宽高和实测文字改变 |
| 层级 | `hierarchy` 为实际人物轮廓占比、标题字号和视觉重心评分。不同风格的重心与留白偏好见 [visuals.json](../grammar/visuals.json) |
| 字体 | `typography` 指定标题与正文的字族、字重、字阶和字距 |
| 配色 | `color` 指定缺少角色主题色时采用的色板 |
| 装饰 | `decoration.motif` 是两面共享的必选原语，`optional` 按优先级添加，`maxGroups` 限制密度 |
| 材质 | `material` 在两面复用同一份纸纹、网点或光色 |
| 内容 | `content.frontFields` 控制正面字段，`backLayout` 给背面分配身份与详情的阅读顺序 |
| 约束 | `constraints` 定义安全边距、间隔和正文最低对比度 |

语法文件按 [schema](../grammar/schema.json) 校验。[模块目录](../grammar/modules.json) 提供构图、字体、材质和背面布局。[原语目录](../grammar/primitives.json) 用局部框、重复步长和色板角色生成独立的 App 图层。`requires` 指定先出现的依赖，`excludes` 声明互斥组合。

在 `decoration.parameters` 中可单独调原语。例如 `{"oversized_name":{"opacity":0.8,"scale":1.08},"index_bars":{"count":3}}` 会调整背景姓名的透明度与占幅，并将条码装饰缩减为三条。两面共享必选图案的参数。

**核对结果**

打开 `output/` 中的正反面与并排预览。`design.json` 用于 App 导入，`profile.json` 保存绑定资料，`design-ir.json` 保存共享风格、场景分组、可见轮廓贴底锚点、双栏首行基线、图层角色与碰撞策略。`fit-report.json` 列出候选参数、分数、淘汰原因和选中结果。候选的 `compositionReview` 给出人物与文字占幅、重心和剩余空间的估计值，方便比较同一份素材的不同构图。超长文案放不下时，优先扩大信息区、切换横竖方向或调整背面布局。需删改用户原文时由用户决定。

修改完成后重新运行像素检查。装饰字允许被人物覆盖，绑定姓名、正文、二维码和人脸受到保护。编译时按实际字形覆盖选择字族。需要额外日文字形回退的字段会列在 `fit-report.json` 的 `deviceFontReview`，请在目标设备核对。通过脚本后仍要看一遍实际图像，人工核对神态、平衡、图案和角色特征，再更新 `manifest.json` 的 `visualReview`。

```bash
python scripts/card_studio.py render card-result/design.json --profile card-result/profile.json --ir card-result/design-ir.json --strict --width 340 --out card-result/review
```

按报告中的元素 ID 查看问题。 `subject_not_bottom` 是可见下缘与卡底的距离偏差，`subject_clipped` 和 `face_clipped` 对应取景或卡面轮廓裁切，`content_overlap` 可定位累积遮字的半透明图层，`alignment_drift` 给出基线或用户对齐规则的偏差。检测不到脸时，可在 `--rules` 的对应面用 `regions` 补充脸和发饰的归一化坐标。带 IR 的 `arrange` 可重新定位贴底立绘、校正双栏基线。因素材或文案变化超出可用区域时重新求解版式。
