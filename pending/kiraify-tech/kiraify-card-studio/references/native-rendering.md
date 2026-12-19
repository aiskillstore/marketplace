# 使用 App 的真实 Flutter 渲染器

仅适用于本地已有 Kiraify 项目、Flutter SDK 和项目依赖的环境。ChatGPT 便携工作流不需要这一步。

```bash
python scripts/render_native.py /path/to/design.json --profile /path/to/profile.json --project /path/to/kiraify --out /path/to/native-output
```

`--project` 可省略：当 Skill 源文件位于 Kiraify 仓库中时，会自动向上定位。安装或移动后的独立包需要指定项目。它分配一个唯一临时 Flutter 测试入口，结束后只删除该入口，不改动 App 源码、不上传文件、不连接后端。

入口验证：`JsonCardDesign.tryParse` → 编辑器导入/导出元素 ID → `CardPreviewImageService.captureFace` → 生产 `BaseCardWidget`。渲染使用原始设计，编辑器检查只验证元素 ID，不能据此声称所有样式都能无损来回保存。

输出正反面 PNG 及 `native-report.json`。App 的联系字段通过真正的 contact 模块注入。分享链接/二维码依照 App 的卡片 ID 生成，与便携 profile 中任意 qrValue 可能不同。复杂 socialLinks 等数据请在真实 App 资料中核对，当前入口不构造这些扩展模块。

两条路径使用相同 JSON 数据和各自的渲染算法。便携图片用来在 ChatGPT 中看图修改，原生图片用来检查 App 的渲染路径。Flutter 测试入口预载的是 App 字库。便携版的日文字形回退只作用于便携渲染，App 的显示还受平台字库影响。涉及日文、生僻字或表情时，查看原生图并在发布目标设备复核缺字情况。
