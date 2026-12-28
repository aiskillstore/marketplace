# 最小项目清单与局部续做

`project.py` 是离线项目记录工具，不自动编剧、选素材、生成、重做或计费。schema_version=1，project.json 记录资产和固定任务关联，原有时间线格式保持兼容。

## 工作方式

```bash
python3 scripts/project.py init ./my-drama --title "我的漫剧" --aspect-ratio 9:16
python3 scripts/project.py add-asset ./my-drama lead-v1 assets/lead.jpg --role character --state-id lead-base --approved
python3 scripts/project.py link-task ./my-drama --episode E01 --shot S01 --version v1 --stage video --state work/e01-s01-video-v1.json --asset lead-v1
python3 scripts/project.py verify ./my-drama
python3 scripts/project.py status ./my-drama
```

先由宿主准备 assets／prompts 等真实素材目录与文件；init 只创建项目清单，不预建一堆空文件。ID 为 1–80 位字母数字或 `._-`。文件只能位于项目根目录内，软链解析后越界也拒绝。不要登记外部文件，先在用户授权范围内导入项目。

资产记录含 file、sha256、role、state_id、approved；`--approved` 只能对应用户真实确认。新状态／新资产用新 ID；重复 ID 拒绝覆盖。批准资产内容改变时不能继续登记依赖它的新任务。

任务键是 `episode/shot/version/stage`，保存 state 和引用资产列表。任务 state 可在提交前不存在；重复键或同 state 复用到另一任务均拒绝。已有提交先收录原 state 再查询，不换路径发单。

status／verify 检查资产缺失／哈希变化、任务记录和已下载成果哈希；受影响任务标 stale，不自动收费重做。verify 有一致性问题返回非零，未开始的任务不构成错误；consistent 不等于整集已完成或人工验收通过。

**边界：** 登记表不是不可绕过的收费网关，studio 可以独立执行。宿主必须核对实际参考文件与登记资产、提示词和项目画幅一致。未实现多级资产依赖传播、完整导出、集数预算或自动复用选择。

## 原单续做与单镜新版本

1. 读 status 和原任务记录，确认已批准资产仍匹配哈希。
2. 原任务处理中／提交不明：只 collect，不新发。
3. 修改指定镜：保留旧素材与任务，给新版本注册新键、新 state、新预览。
4. 明确用户批准后生成，回收新镜，再重新合成受影响的集。
5. 不受影响的镜头继续引用已有文件；角色基础设定改变先列影响范围，不能自动重做全剧。

## 远端图片快照

```bash
python3 scripts/project.py snapshot https://example.org/immutable-lead.png my-drama/assets/lead-v1.png
```

URL 必须换为用户授权的真实地址，输出名未使用。snapshot 会联网下载，但不生成媒体；离线 dry-run 不会调用它。快照最大 30 MiB，支持 PNG/JPEG；固定内容后再生成预览。结果哈希用于内容追溯，不证明肖像／版权授权。
