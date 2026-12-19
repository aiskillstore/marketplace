# 检查排版

查看 `render-report.json` 中每张卡的 `layoutReview.findings`。报告给出 `face`、`elementId` 和问题代码。

| 问题 | 报告数据 |
| --- | --- |
| `text_overflow` / `text_too_wide` | 所需行数、可见行数、首个被截断的行、文字和框的宽高，或单个字形超出的宽度。 |
| `missing_glyphs` | 字体名、缺失字符和 Unicode 码位。 |
| `content_overlap` | 后绘制的图层 ID 及其与文字或二维码实绘像素重叠的比例。 |
| `low_contrast` | 在文字实际落点采样得到的前景和背景对比度。 |
| `subject_overlap` | 受保护的角色图层与压到该区域的文字或二维码 ID。 |
| `qr_quiet_zone_overlap` / `qr_symbol_overlap` | 涉及的二维码及侵入图层 ID。即使只有一个可见像素，也会检查；卡边或边框用 `$cardEdge` 标记。 |
| `qr_transparent_background` / `qr_low_contrast` | 码底透明、码点透明或明暗对比不足。 |
| `qr_busy_background` | 底板关闭时，码下卡面出现透明像素或颜色变化过大。 |
| `qr_scan_failed` | 在尝试的紧凑尺寸内，手机原图或高清缩略图仍读不出指定内容。报告给出二维码 ID。 |

检查结果对应所选分辨率的便携预览。低对比提示使用 4.5:1 作为阈值，描边字与透明底面需要目视查看。透明装饰、有意叠印、图片主体取景和原生字形仍要在预览中确认。若有现成 Flutter 环境，可按[原生渲染](native-rendering.md)检查真实 App 框内换行、相对位置和裁切。

## 相关

- 缺字时换字体：[字体选择](typography.md)
- 溢出与遮挡的自动修正：[自动排版规则](editing.md#自动排版规则)
- 扫码失败时调尺寸与底板：[二维码样式](qr.md)
