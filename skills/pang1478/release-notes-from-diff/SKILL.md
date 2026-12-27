---
name: release-notes-from-diff
description: 从 git 提交历史或 diff 生成结构化发布说明、CHANGELOG（Keep a Changelog + Conventional Commits）和 PR 描述，自动按破坏性变更/新增/修复/性能/文档分组，并标出升级注意事项。当需要写 release notes、changelog、版本发布公告、PR 描述、总结某个区间改了什么，或提到 git log、diff、发布说明时使用。
license: MIT
compatibility: git（读取历史时使用）；Python 3.8+（运行附带解析脚本时）
metadata:
  author: skill-forge
  version: "1.0.0"
  language: zh-CN
---

# 从 Diff 生成发布说明

## 适用场景

- 发版前汇总 `v1.2.0..v1.3.0` 的变更并写 CHANGELOG
- 为 PR / MR 生成让 reviewer 30 秒看懂的摘要与自测清单
- 从混乱的提交历史中识别破坏性变更与迁移步骤

## 不适用场景

- 代码审查（逐行挑错，用 code review 类技能）
- 营销文案或对外新闻稿（本技能面向开发者与运维）

## 快速工作流

1. **确定区间与受众**：确认提交范围（tag / commit / 分支）和读者（内部团队 / 外部用户）。未经用户指定不擅自执行 push、tag 或改文件。
2. **提取原始提交**：
   ```bash
   git log --format='%h%x09%s%x09%b' <from>..<to>
   ```
   或用脚本直接解析 Conventional Commits 文本：
   ```bash
   python3 scripts/parse_commits.py --from-file commits.txt --version 1.3.0 --date 2026-12-26
   ```
   也支持管道：`git log --format='%h%x09%s' v1.2.0..HEAD | python3 scripts/parse_commits.py --version 1.3.0`
3. **核对 diff 而非只信提交信息**：对 `feat`/`fix` 与 `BREAKING CHANGE` 声明，用 `git diff --stat` 和关键文件 diff 验证；作者写错 type 的情况很常见。
4. **识别破坏性变更**：检查 `!` 后缀（如 `feat(api)!:`）、`BREAKING CHANGE:` 脚注、配置字段/环境变量/接口签名/数据库 schema 的增删。**任何破坏性变更必须单独置顶并给迁移步骤。**
5. **输出**：按 `references/template.md` 生成。先给"一句话摘要 + 升级影响"，再给分组条目；最后附"未归类提交"供人工确认，不要静默丢弃。

## 高信号规则

- **面向用户写"发生了什么"，不写"改了哪个文件"**：把 `refactor: extract parser` 归入内部改进，不塞进用户可见变更。
- **合并重复提交**：同一功能的 5 个 WIP 提交合并为 1 条用户可读条目。
- **每条变更一句话，动词开头**：新增 / 修复 / 优化 / 移除 / 变更。
- **区分 `fix` 与 `perf`**：性能改进单独列出，用户关心。
- **没有破坏性变更也要显式写**"无破坏性变更"，让升级者不必猜。
- **PR 描述必须包含自测方式与回滚方案**（至少一句）。

## 关键陷阱

- 不要直接把 `git log --oneline` 粘贴成发布说明：WIP、typo、merge 提交会直接损害可信度。
- 不要根据提交信息臆造影响面；涉及接口/配置/schema 改动时务必看 diff。
- 不要把 `BREAKING CHANGE` 淹没在 `Fixes` 列表里。
- 不要在发布说明里泄露内部密钥、私有仓库路径或客户数据。

## 延伸阅读

- `references/template.md`：CHANGELOG 与 PR 描述模板、Conventional Commits 类型映射表
