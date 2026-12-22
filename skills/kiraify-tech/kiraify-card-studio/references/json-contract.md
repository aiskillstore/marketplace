# App JSON 与便携渲染约定

从 Kiraify 当前 `lib/models/kiracard/json_card_design.dart`、`business_card_widget.dart` 和 `card_design_engine.py` 提取。App 格式是最终依据；便携渲染支持其中的明确子集。

## 根对象与场景

```json
{
  "version": "json_card_v1",
  "renderer": "json_card_scene",
  "templateId": "my_card",
  "variables": {"aiCustom": true, "showQr": false},
  "front": {
    "canvasWidth": 340,
    "canvasHeight": 214.4065420561,
    "backgroundColor": 4294967295,
    "backgroundGradientColors": [],
    "backgroundImageUrl": null,
    "elements": []
  },
  "back": {
    "canvasWidth": 340,
    "canvasHeight": 214.4065420561,
    "backgroundColor": 4294967295,
    "elements": []
  }
}
```

颜色用十进制无符号 ARGB 整数（`0xAARRGGBB` 转十进制），JSON 中不能写 `0x`。全透明为 `0`，白色为 `4294967295`，黑色为 `4278190080`。坐标是逻辑单位，导出时统一缩放，旋转单位为度，正值顺时针。按 `zIndex` 从低到高绘制，同值保持数组顺序。

App ID-1 比例为 `85.60 / 53.98`。保留已有模板的 `340 × 214` 或 `340 × 214.1`，不要强行改动旧稿。核心内容通常距边缘至少 12 逻辑单位；装饰可出血，便携渲染会报告画布外元素。

可选场景键：`borderColor`、`borderWidth`、`borderStyle`、`borderGradientColors`、`craftOverlay`、`photoFace`、`containBackground`。便携版仅实现实色实线边框，不实现工艺和渐变边框。`photoFace: true` 必须没有叠加元素，用于原图卡，背景不再额外叠字。

## 元素

```json
{
  "id": "front_name",
  "type": "text",
  "x": 24, "y": 28, "w": 190, "h": 34,
  "rotation": 0, "opacity": 1, "zIndex": 5,
  "binding": "name", "fallback": "你的姓名",
  "hideWhenEmpty": false,
  "style": {"color": 4278190080, "fontSize": 26, "fontWeight": 700, "fontFamily": "Noto Sans SC", "maxLines": 1, "height": 1.2}
}
```

`id` 同一面内唯一，修改时保持稳定。`x/y/w/h` 必须是有限数值，宽高大于零，`opacity` 为 0..1。

支持数据绑定：`name/title/company/description/avatar/phone/email/website/address/frontImageUrl/backImageUrl/shareUrl/qrValue/socialLinks.length`，以及 `socialLinks[n].identifier/url/displayName/customIcon`。**没有 `socialLinks[n].title`**，旧参考中的该字段不符合当前解析器。

App 的 phone/email/address 来源于联系人模块，`qrValue/shareUrl` 来源于实际名片分享链接。便携 `profile.json` 使用扁平字段模拟绑定，不负责创建 App 模块。为空时 App 先解析 `fallback`，再判断 `hideWhenEmpty`，因此可选字段应省略 fallback 或设为空。

## 便携渲染支持的样式

| 类型 | 样式键与语义 |
| --- | --- |
| `text` | `color,fontSize,fontFamily,fontWeight,italic,letterSpacing,height,maxLines,align,strokeWidth,strokeColor,writingMode,columnLength`。`align` 为 left/center/right，`writingMode` 可为 vertical。默认一行，溢出省略并报告。便携版支持随包字体和[本地下载的上游字体](typography.md#上游字体下载)，日文字形不足时使用随包回退字体。`fontFamily` 使用字体家族 ID。 |
| `image` | `shape` 为 rounded/circle/rect，`fit` 为 cover/contain。用 `cropAlignX,cropAlignY` 调整图片在框内的位置，范围 −1 到 1，对应左到右、上到下。支持 `radius,borderColor,borderWidth,transparentBackground`。图片来自绑定或 fallback 本地路径。 |
| `shape` | `color,radius,strokeColor,strokeWidth`，使用 App 支持的传统简单形状格式。 |
| `line` | `color`；沿盒子的长轴绘制 1.2 逻辑单位的线。 |
| `gradient_rect` | `kind` 为 linear/radial；`colors,stops,begin,end,center,gradientRadius,radius,strokeColor,strokeWidth`。位置用 topLeft/topCenter/topRight/centerLeft/center/centerRight/bottomLeft/bottomCenter/bottomRight。 |
| `pattern_rect` | `kind` 支持 dots/grid/hatch/diagonal/crossHatch/checker/bars；`baseColor,lineColor,accentColor,drawBase,tileSize,spacing,opacity,lineWidth,angle,radius,strokeColor,borderWidth`。图案是便携近似，精确复刻复杂纹理宜用独立纹理图。 |
| `circle` / `glow_circle` | `color,blur`；在盒子内绘制椭圆，glow 做高斯模糊。 |
| `polygon` | `sides,isStar,starRatio,turn,color,colors,strokeColor,strokeWidth`；规则多边形或星形。 |
| `qr` | `color` 和 `backgroundColor` 分别设置码点与底板。设 `backgroundColor: 0` 可直接用卡面底色。`fitQuietZone: true` 根据实际码点数缩紧到四模块静区，旧版 App 使用 `padding`。手动设置 `padding` 时可设 `fitQuietZone: false`。`radius` 设置底板圆角。`roundFactor` 为 0–1 的码点圆度，省略时可用 `roundEdges` 开关。默认无二维码，用户要求时绑定真实内容。 |

App 还支持 `craft`、统一 `shape.geometry/fill/border`、图像缩放裁切、更多 pattern 和文字效果。高级样式使用原生渲染核对，保持文字可编辑。

## 资料与素材

`profile.json` 示例：

```json
{
  "name": "林星遥",
  "title": "视觉设计师",
  "company": "星屿设计",
  "email": "hello@example.com",
  "avatar": "assets/portrait.png",
  "assetMap": {"https://example.com/background.png": "assets/background.png"}
}
```

路径相对于 `design.json`，支持本地绝对路径供执行时使用，但交付应改成相对路径。渲染器不联网抓图，不会把不存在的 URL 当作成功图片。

图片显示值写 `profile.json` 或元素 `fallback`，不要在样式里发明 `url/src`。不要把整张参考卡作为底图后又叠加一遍同样的姓名和联系方式。

多张模板可用 `{ "batchId": "...", "items": [{"templateKey": "...", "design": { ... }}] }`，渲染器支持逐项输出。此包装用于批次交付，导入单卡时取内部完整 design 对象。平台模板上传流程沿用项目原有 `business-card-image-template-parser`，不默认发布。

## V2 与可换图模板

`design.json` 保留 `json_card_v1` 的完整正反面。用 [layers](layered-design.md) 导出 `.kiraify`，在视差校样中核对移动图层和固定文字。只有生成本地 V2 文件时，才将已经处理的人物作为独立移动图层烘焙进草稿。

手绘模板另有 `app-design.json`。正反面各有一个绑定 `frontImageUrl` 的人物层，`style.printEffect` 按面指定取景和效果。用 [print-draft](print-release.md) 生成模板时，人物保留在可换图底层，装饰按原景深独立移动。上传后的示例文件名必须同时写入图层和 `element_schema` 的 `sampleFile`。
