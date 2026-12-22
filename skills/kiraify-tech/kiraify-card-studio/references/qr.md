# 二维码样式

`--qr` 默认沿用名片色板，从手机预览可读的紧凑尺寸开始排。横版默认直角，拍立得默认轻微圆角。可独立指定码点颜色、码底颜色、底板圆角、码点圆度和期望边长。例如给竖卡放一个小的紫色圆角码：

```bash
python scripts/card_templates.py instantiate polaroid --qr --qr-color '#4D316B' --qr-background '#FAF4FF' --qr-radius 10 --qr-roundness 0.85 --qr-size 54 --profile work/profile.json --out work/design.json --report work/fit.json
```

两种颜色用六位 RGB。只指定一种时，另一种自动匹配。深码浅底、浅码深底均可，配色检查采用 4.5∶1 的亮度对比阈值。显式指定的颜色组合低于阈值时，命令返回实测比值。浅码深底的扫码器需要支持反相识别。

默认 `--qr-plate auto`。脚本检查二维码和静区下方的实际卡面像素，并解码整卡及其缩略图。背景干净、对比度足且解码通过时仅绘制码点，否则使用实色底板。`--qr-plate on` 固定使用底板，单独指定 `--qr-background` 也会启用底板。`--qr-plate off` 要求直接使用卡面底色，遇到复杂背景或对比不足时返回诊断。旧稿可给 `arrange` 传 `{"back":{"qrPlate":"auto"}}` 切换，省略规则时沿用稿件的底板选择。

`--qr-radius` 和 `--qr-size` 以卡面逻辑单位计。`--qr-radius 0` 保留直角底板，`--qr-roundness 0` 使用方形码点，圆度可取 0 到 1。静区随实际码点数计算，每边留四个模块。圆角底板另留刚好容纳静区四角的距离。[DENSO WAVE 的静区说明](https://www.qrcode.com/en/howto/code.html)

旧稿的 `arrange` 默认保留已有的合格尺寸与配色。要把原来的大码缩小，可在规则文件中写 `{"back":{"qrSize":"compact"}}`，也可用数字指定期望边长。模板和旧稿均会实际检查 340 像素宽的完整卡面及高清图的 340 像素缩略图，只对读不出的码增加尺寸。 `qrScan.status` 记录 `passed`、`failed` 或 `unavailable`，其中 `unavailable` 表示本机缺少 OpenCV。最终尺寸以二维码图层的 `w`、`h` 为准。

## 相关

- 扫码失败等诊断码：[检查排版](layout-review.md)
- 自动避让与静区保护：[自动排版规则](editing.md#自动排版规则)
