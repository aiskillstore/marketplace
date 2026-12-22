# 上传图片复刻

先把图片作为视觉输入打开，标记角色：待复刻正面、背面、风格参考、可用头像/Logo。用户上传多个文件但正背面关系不明时优先根据命名和内容判断，无法判断才询问；不要随意丢弃图片。

## 图片预处理

```bash
python scripts/card_studio.py inspect reference.jpg --out work/reference
python scripts/card_studio.py inspect reference.jpg --crop 100 80 1100 710 --out work/reference
```

`inspect` 自动纠正 EXIF 方向、导出 `reference.png` / `inspection.png` 和颜色分析 `image-analysis.json`。原图保持不变。带桌面背景、阴影、透视的实拍图先定位卡面，不把桌面当成卡片图层。

环境已有 OpenCV 时也会尝试解码一个二维码，结果写入 `qrDecode`；没有该可选库时标记 `not_available`。未检测到不等于图片没有二维码，不凭图案外观猜地址。

透视校正支持指定原图像素的四角，顺序为 **左上、右上、右下、左下**：

```bash
python scripts/card_studio.py inspect photo.jpg --quad 100 90 1000 130 980 700 70 660 --size 1360 858 --out work/reference
```

同时使用 crop 和 quad 时，quad 坐标相对于裁剪后的图片。脚本不自动定位四角；四角由模型看图判断。预处理后重新打开 `inspection.png` 检查方向、裁切和文字，不把透视拉伸错误当成设计细节。

## 语义解析与重建

把模型的判断保存在 `analysis.json`：

```json
{
  "sources": [{"file": "reference.png", "side": "front", "role": "reconstruction"}],
  "orientation": "landscape",
  "palette": {"paper": 4294967295, "text": 4278190080},
  "regions": [{"id": "front_name", "type": "text", "box": [24, 28, 180, 34], "text": "林星遥", "binding": "name", "confidence": 0.94}],
  "inferred": ["back"],
  "uncertainFields": []
}
```

confidence 是模型对自己识别的估计，不是外部 OCR 服务的测量。模糊的电话、姓名、二维码目的地址写入 uncertainFields；不要凭像素猜出可用联系方式。二维码无法实际解码时不能写为某个猜测地址。

先确定大色块、图片位置和版面轴线，再放入文字和装饰。把原图像素坐标按裁正后宽高比例换算为逻辑画布坐标。背景、文字、照片和图案分开；重要文本做真实 text 元素。Logo 能清晰提取时用裁剪素材；要求更换或重绘时使用生图能力。人像、Logo 不因为复刻布局就自动重画。

用户要求严格复刻但只有单面时，默认制作同风格背面并记录 inferred；若用户明确只要单面，则背面为空的同色场景，不自行补文案。要求整图保真而不要求编辑时才用 photoFace 模式。

## 看图验收

```bash
python scripts/card_studio.py compare work/reference/reference.png work/output/my_card-front.png --out work/comparison
```

对比前先裁成相同卡面比例。脚本生成 50% 叠图、增强差分、RGB MAE/RMSE；这些只用于发现位移和色差，不能证明内容识别正确。打开原图与新图检查每段正文、字号层级、图片剪裁、边距、主色和装饰方向，最多自动修正两轮。

文字可编辑、图片独立、看不清处明确标记、补全背面明确披露，才是可交付的复刻结果。
