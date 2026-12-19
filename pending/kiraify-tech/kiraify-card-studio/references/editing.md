# 修改与自动排版

## 修改已有名片

绑定字段的值从 profile 读取。若只改一个已有图层的属性，先读取当前元素 ID，再用 `patch` 输出新设计。样式按键合并，保留其他元素及原有 ID。

```json
[
  {"face": "back", "id": "back_description", "set": {"style": {"fontSize": 15, "maxLines": 4}}},
  {"face": "front", "id": "front_image", "set": {"style": {"cropAlignY": -0.3}}}
]
```

```bash
python scripts/card_studio.py patch work/design.json --changes work/changes.json --out work/revised.json
python scripts/card_studio.py render work/revised.json --profile work/profile.json --out work/revised-output
```

将新 JSON 保存在同一素材目录下，或者同步调整相对素材路径。可以修改位置、大小、旋转、透明度、层级、绑定、fallback、空值显示及 `style`。用 `binding: null` 和 `fallback` 可把该图层改为固定文案。

## 自动排版规则

`arrange` 接受一张完整名片。普通避让无需规则文件。它先确定码框和四周各四个模块的静区，再将文字移入剩余空间，必要时按实测字宽调整换行、文本框和字号。以 340 像素整卡宽度计算二维码的最小尺寸，同时修正透明底色、过低的码点对比度及覆盖码区的装饰。规则和识别数据保存在旁路报告中，App JSON 只写入原协议已有属性。原素材的相对路径仍以设计所在目录为基准。

```bash
python scripts/card_studio.py arrange work/design.json --profile work/profile.json --face front --rules work/layout-rules.json --out work/arranged.json --report work/layout.json
python scripts/card_studio.py render work/arranged.json --profile work/profile.json --rules work/layout-rules.json --width 340 --out work/mobile
```

规则里的 ID 取自当前名片。以下规则把昵称与标题左边对齐，并保护照片左上方的脸和发饰。

```json
{
  "front": {
    "groups": [{"mode": "left", "ids": ["front_name", "front_title"]}],
    "regions": {"front_image": [[0.12, 0.08, 0.58, 0.55]]},
    "margin": 8,
    "gap": 4
  }
}
```

支持 `left`、`center-x`、`center-y`、`baseline`、`space-x`、`space-y`。对齐使用组内首个 ID 作为基准；等距分布沿指定轴保留两端位置。基线对齐适用于未旋转的横排文字。避让时同组元素整体移动。边距和间距使用画布单位。

默认从原图检测真人或动画人脸，结合透明轮廓或前景细节估计主体。检测框投影到实际取景与旋转后的卡面。遮脸、多人画面、细小道具或高纹理背景可用 `regions` 指定保护范围，每个框是原图坐标归一化后的 `[左, 上, 右, 下]`；同一图层的多个框都受保护。`$background` 指卡面底图，空数组表示该图层是装饰纹理。人脸识别和主体边界均可用报告和成图复核。[动画人脸模型及许可](https://github.com/nagadomi/lbpcascade_animeface/blob/4433ab1ae1166ea75acfe99eb0f18709dac329a0/lbpcascade_animeface.xml)

成功时输出新 JSON 和变更 ID。没有合适的留白时返回非零退出码，报告列出 `no_clear_space` 及相关 ID，源稿可继续编辑。`render` 接受相同的保护区，便于在相同条件下审查精确复刻或已排好的稿件。

## 相关

- 排版结果的诊断码：[检查排版](layout-review.md)
- 二维码静区与底板：[二维码样式](qr.md)
- 换字体时的 patch 示例：[字体选择](typography.md)
