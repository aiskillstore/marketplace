# 发布说明与 PR 描述模板

## CHANGELOG（Keep a Changelog）

```markdown
# Changelog

## [1.3.0] - 2026-12-26

> 一句话摘要：本次新增批量导出并修复了令牌刷新竞态；无数据库迁移。

### 升级影响
- 无破坏性变更 / 或：配置 `API_BASE_URL` 现已必填，升级前请在部署环境设置。

### 破坏性变更
- **api**: 移除 `GET /v1/users` 的 `include=password_hash` 参数，请改用 `/v1/users/me`（`a1b2c3d`）
  - 迁移步骤：...

### 新增
- **export**: 支持按时间区间批量导出 CSV（`e4f5a6b`）

### 修复
- **auth**: 修复并发刷新令牌导致的重复吊销（`c7d8e9f`）

### 性能优化
- ...
```

## PR 描述

```markdown
## 做了什么
一句话说明业务影响，而不是文件列表。

## 为什么
关联 issue / 背景约束 / 用户痛点。

## 如何验证
1. 复现步骤 / 测试命令：`pytest -q tests/test_auth.py`
2. 预期结果：...

## 影响面与回滚
- 影响接口 / 配置 / 数据表：
- 回滚方式：回滚到 `<commit/tag>` 并恢复配置项 X；已写入的数据需 ...

## 检查清单
- [ ] 已更新文档与 CHANGELOG
- [ ] 破坏性变更已标注迁移步骤
- [ ] 无新增敏感信息或密钥
```

## Conventional Commits 类型映射

| 提交前缀 | 分组 | 用户可见？ |
|---|---|---|
| `feat` | 新增 | 是 |
| `fix` | 修复 | 是 |
| `perf` | 性能优化 | 是 |
| `BREAKING CHANGE` / `type!:` | 破坏性变更 | 是（置顶） |
| `docs` | 文档 | 视发布渠道 |
| `refactor` | 重构与内部改进 | 一般不 |
| `build` / `chore` / `test` / `ci` | 维护 | 一般不 |
| 其他 / `Merge` / `Revert` | 未归类或忽略 | 人工确认 |
