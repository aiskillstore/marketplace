# prompt-match

按风格匹配已实测的**微缩 3D 场景**、**AI 编程视频** 与 **海报图像**（共 247 件作品 / 414 个版本，含 92 道图像题），返回各版本缩略图/封面与实测数据（模型、Agent、耗时、Token），支持原样获取完整提示词，以及按需导出微缩单文件 HTML 源码、视频成片与工程包。

## 目录结构

- `SKILL.md`：技能主流程与触发说明
- `scripts/catalog.js`：目录检索、指标展示、提示词提取与按需源码/成片/封面下载脚本（仅依赖 Node.js 标准库）
- `scripts/sync-catalog.js`：将仓库根目录的 `collection/collection.js`（含 `pending-works.js`）、`collection/videos.js` 与 `collection/images.js` 一键同步生成 `assets/catalog.json`
- `assets/catalog.json`：已实测作品目录元数据与完整提示词（`schemaVersion: 2`）
- `LICENSE.txt` / `NOTICE.txt`：MIT 许可范围、原创作品开源口径与第三方来源说明

## 常用命令

```sh
# 浏览全部作品（或按类型过滤）
node scripts/catalog.js index
node scripts/catalog.js index --kind video
node scripts/catalog.js grep 蓝晒 --kind image
node scripts/catalog.js show poster-08
node scripts/catalog.js prompt poster-08
node scripts/catalog.js code poster-08
node scripts/catalog.js index --kind miniature

# 按风格词检索（覆盖标题、分类、关键词与全部提示词）
node scripts/catalog.js grep 蒸汽朋克 夜景
node scripts/catalog.js grep 动效 --kind video

# 查看作品缩略图与实测指标
node scripts/catalog.js show steampunk-clock-tower --fetch-thumbs
node scripts/catalog.js show resonance --fetch-thumbs

# 原样获取完整提示词（多版本独立提示词支持 --variant 过滤）
node scripts/catalog.js prompt steampunk-clock-tower
node scripts/catalog.js prompt youguang

# 获取微缩单文件 HTML 或视频成片与工程包
node scripts/catalog.js code steampunk-clock-tower --out-dir ./demo
node scripts/catalog.js code resonance
node scripts/catalog.js code claude-showreel-2026 --out-dir ./demo

# 仓库维护：更新 collection/collection.js、collection/videos.js 或 collection/images.js 后同步 catalog.json
node scripts/sync-catalog.js
```

## 离线与权限说明

- 离线即可使用 `index`、`grep`、`show`（元数据表）与 `prompt`。
- 缩略图/封面（`show --fetch-thumbs`）、微缩单文件 HTML 源码、视频 `.mp4` 成片与 GitHub Releases 工程包（`code`）优先使用本地仓库文件；独立安装时按需通过只读 HTTPS 自动按序从 `cdn.jsdelivr.net` → `fastly.jsdelivr.net` → `raw.githubusercontent.com`（及公开 GitHub Releases）拉取，亦可用 `--base` 指定镜像。
- 本技能不要求任何账号登录、API Key、Cookie 或本地隐私数据访问。
