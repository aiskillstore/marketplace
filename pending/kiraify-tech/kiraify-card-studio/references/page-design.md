# Kiraify 整页设计

连接 Kiraify MCP 后，调用 `get_design_directions` 读取当前账号的 `has_plus` 和双面样张。将设计提交为私有草稿，交给用户在 Kiraify 预览并确认。账号有剩余名片额度时可以保存为新名片。有主名片时也可选择覆盖其设计，沿用该名片的链接、资料和模块内容。两个选项都可用时默认选新建。

## 免费导入

免费账号可以提交可编辑的双面卡面。详情页使用默认列表样式，可指定列表底色和页面纯色背景。其他列表外观由默认样式提供。

新设计调用 `compose_card_design`。已有成稿时按 `get_design_schema` 把双面 JSON 放进 `card.theme_config.cardDesign`，用 `compose_page_design` 调配色。仅当用户需要自定颜色时传入 `page`，例如米白列表和浅灰页面。

```json
{
  "list_surface_hex": "#FFF8EE",
  "background": {"type": "color", "value": "0xFFF1F3F5"}
}
```

`compose_page_design` 返回的 `patch` 可应用到设计或通过 `update_design_draft` 更新草稿。用 `validate_design` 检查设计，再调用 `create_design_draft` 获取 Kiraify 私有预览链接。

## Plus 整页导入

Plus 账号的 `get_design_directions` 还提供手机整页样张。书页题签适合有自述和作品图的作者页。月相观测适合竖版角色卡与夜色画廊。套色海报适合作品优先的页面。

新设计用 `compose_card_design`，把用户提供的下方模块放进 `profile.modules`，沿用原有 ID 与内容。页面默认从同一方向选取底图、列表样式和配色。有明确偏好时，可传 `page` 覆盖样式。页面背景使用 `page.background`，卡面底图使用 `background_asset`。正反面已有离线成稿时，按 `get_design_schema` 把它放进 `card.theme_config.cardDesign`，再为这个 `card` 调用 `compose_page_design`。

- 页面背景支持 `color`、`gradient`、`texture` 和 `image`。使用 `get_design_schema` 所示的原生配置。图片使用已暂存的 `asset_ref`。需要新底图时，`create_design_background` 的 `target: "page"` 生成较低对比的竖幅图。
- 列表样式支持 `paper`、`gallery`、`clean` 和 `legacy`。在前三种样式上可用 `list_surface_hex` 和 `list_accent_hex`，为受支持的模块共用底色和强调色。模块已有的底色优先。
- 用 `module_variants` 指定模块 ID 和变体。正文可用 `paragraph`、`quote` 或 `letter`。单图可用 `full`、`caption` 或 `polaroid`。属性、标签和社交模块可用 `compact`。用 `module_order` 把给定 ID 按顺序移到列表前方，其余模块保持相对顺序。

修改已有草稿时，用 `get_design_draft` 读取 `card` 和 `revision`，把 `card`、可选方向与具体 `page` 改动交给 `compose_page_design`。例如，用以下设置把作品图移到首位并改为带图注的单图。

```json
{
  "list_style": "gallery",
  "list_accent_hex": "#8C619E",
  "module_order": ["portfolio-image"],
  "module_variants": {"portfolio-image": "caption"}
}
```

样例中的 ID 应替换为草稿里实际的模块 ID。检查 `review.findings` 的图层和模块提示。用户要求保存修改时，把返回的 `patch` 和当前版本传给 `update_design_draft`。沿用草稿预览链接，让用户在手机宽度下切换正反面，并检查背景裁切、列表首项和文字。未连接 MCP 时，便携渲染器可照常交付正反面。
