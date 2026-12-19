# 手绘名片复用和上架校验

## 选角色与构图

从 Skill 根目录执行。六位虚构示例角色由 ImageGen 生成，随包保留透明原稿、示例资料和取景参数。用 [角色目录](../assets/examples/sketchbook/catalog.json) 查看字标、取景框和素材署名。示例账号仅用于试排。

| 构图 | 示例人物 | 复核重点 |
| --- | --- | --- |
| `orange_soda` 橘子汽水 | 柑柑，汽水店主 | 头巾与手里的汽水瓶 |
| `tide_journal` 潮汐手记 | 洛潮，现代舞者 | 横向飘带、足尖和背面圆章中的脸 |
| `camellia_letter` 山茶花笺 | 椿夏，花艺设计师 | 发间山茶与前景花枝的距离 |
| `midnight_cat` 黑猫夜行 | 闻夜，深夜电台主播 | 眼镜、耳机和月光的明暗层次 |
| `skate_notes` 速写出逃 | 阿跃，滑板玩家 | 伸出的手、板轮与笑脸贴纸 |
| `bamboo_path` 竹影行旅 | 竹隐，行旅画师 | 发髻、卷轴与竹叶，脚下留白 |

```bash
python scripts/card_studio.py print-example --style tide_journal --out tide
python scripts/card_studio.py print-draft tide --out plan.json
```

第一条复现示例，第二条离线准备模板。换自己的角色时用 [print-card](print-studio.md) 和自己的资料，重新选取正面和背面裁框。六款手绘稿都可以接着用 `print-draft`。旧四款有各自的双图、镜像或特写处理，按各自原稿复核。

## 区分本地草稿和换图模板

- `design.json` 用于便携校样，`v2/card.kiraify` 用于本地分层编辑。V2 草稿中的人物图像已经处理过。
- `app-design.json` 保留完整的正反面、装饰及两处 `frontImageUrl`。用支持 `printEffect` 的 App 确认默认人物、换图和资料留空三种状态。上传带背景图片时，抠图由 App 的上传流程负责。
- `print-draft` 读取同一稿件的 App 设计和 V2 文件。它把可换图人物留在卡面底层，只把装饰提取成独立视差层。不要把旧人物扁平图叠回新图上。改过构图或人物后，用一致的输入重新生成整套稿件。
- `plan.json` 的 `assets` 按用途列出每款 6 个图层文件和 3 个预览位置。`frontPreview`、`backPreview`、`thumbnail` 分别使用 App 实际渲染的正面、背面及缩略图。预览内使用虚构资料，检查小图、倾斜和换图效果。上传前核对素材的公开使用范围。

## 已授权发布时

先核对目标账号与同名模板。素材上传后会产生外部可访问的地址。只要求准备时交付离线稿。使用项目已授权的发布渠道操作，账号配置留在使用环境中。

1. 将清单对应的文件按用途上传至 `POST /templates/me/assets`，生成 `urls.json`。键沿用 `plan.json` 的 `assets` 键名，值为每份素材实际返回的 HTTPS 地址。
2. 运行下方命令。输出是私有草稿请求体。脚本检查地址是否齐全，按最终文件名同步更新两面图层和 `element_schema` 的 `sampleFile`，防止示例图被重复处理。两条离线命令均不联网。
3. 核对模板标题、分类、标签、可见性和预览。新建用 `POST /templates/me`，保存返回的 `template_key`。更新既有模板按原发布者和原键操作。请求中断时先查询实际状态，避免重复创建。
4. 提交公开审核用 `PUT /templates/me/{template_key}`。分别核实审核结果、公开搜索、发布者、详情、双面预览与 App 导入。区分已提交、待审核和已公开。仅在确认公开可见后报告上线。

```bash
python scripts/card_studio.py print-draft tide --urls urls.json --out private-template.json
```
