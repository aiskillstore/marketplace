# 08 · 真机 AutoCAD Plant 3D 无人值守验收

> ⚠️ **安全边界**：`unattended_runner.py` 会写入当前用户的 AutoCAD 注册表（`SECURELOAD=0`，并把 `ApplicationPlugins` 与工程目录注入 `TRUSTEDPATHS`），仅用于本地无人值守测试。共享机器、生产机器或受管终端请先征得同意，测试后按需恢复。

## 一、入口

```bash
python <skill_dir>/scripts/unattended_runner.py \
  --scripts-dir pyscripts/custom_scripts \
  --output-dir pyscripts/cad_renders --close-after

# 项目内等价入口
python tools/autocad_runner/unattended_runner.py ...
python tools/unattended_plant3d_runner.py ...
```

`find_repo_root()` 会自底向上寻找包含 `plant3d_manifold/` 或 `pyscripts/` 的目录，因此从任意子目录启动都能定位工程根。

## 二、自动化机制

1. **注册表安全绕行**：扫描各版本 AutoCAD 配置，`SECURELOAD=0` + `TRUSTEDPATHS` 注入，消除「安全性 - 未签名的可执行文件 / 是否加载此插件」模态框。
2. **模态看门狗（`ModalWatchdog`）**：Win32 API + TaskDialog/DirectUI 轮询；
   - 安全弹窗 → `Alt+A` / `CommandLink-1001`「始终加载」；
   - 「发生未处理异常」→「继续」；
   - 「图形修复管理器 / 代理信息 / 缺失字体」→「关闭 / 确定 / 忽略」。
3. **批处理下发**：发送 `PYBATCH_RUN`，逐个加载脚本、应用 `ShadedWithEdges`、全屏自适应，每个构件输出一张轴测图或四视图拼图。
4. **异常回传**：脚本失败时从 `dev_reload.log` 抓取出错文件、函数、行号与堆栈，写入 `batch_report.json`。

## 三、输出

| 文件 | 内容 |
| :--- | :--- |
| `batch_report.json` | 每个脚本的 `ok/failed`、耗时、实体数、异常堆栈、输出图路径 |
| `<stem>_640.png` 等 | 真机渲染结果（ShadedWithEdges） |
| `dev_reload.log` | 插件热重载日志（异常定位依据） |

## 四、常见故障

| 现象 | 原因 | 处理 |
| :--- | :--- | :--- |
| 启动即弹安全框 | `SECURELOAD` 未生效或被组策略覆盖 | 手工确认一次，或检查 `TRUSTEDPATHS` 写入的注册表根 |
| 命令无响应 | 模态框未被看门狗识别 | 查看运行日志末尾的窗口标题，补充 `ModalWatchdog` 规则 |
| 脚本报 `SyntaxError: from __future__` | 热重载拼接把 `__future__` 挤到非首行 | 删除脚本中的 `from __future__ import ...`（见铁律 4） |
| 报「使用给定的参数无法生成几何图元」 | 脚本没跑起来或运行崩溃 | 看 `dev_reload.log` 堆栈，不是端口问题 |
| 报「找不到表示指定的零件的符号」 | 几何失败后的块符号回退 | 先修几何 |


---

## 五、V3 真机批测升级规范：禁止把 `CreatedIds.Count == 1` 当几何完整

2026-12-25 327 件真机批测证实：`BatchRunner` 仅统计 `EntityCount = runRes.CreatedIds.Count`（全部为 1）和 `0 异常`，无法发现 15 个调节阀丢阀体和 5 个疏水阀丢下部主体的严重残缺。

### 5.1 块内真实实体递归提取（G5 门禁）
- 真机批测必须递归遍历生成 `BlockReference` 对应的 `BlockTableRecord`，对嵌套块累计应用变换矩阵，提取实际 `Solid3d`，分别计算并输出：
  - `top_level_entity_count`（顶层块引用数）
  - `native_solid_count` / `native_shell_count`（实际三维实体/壳体数）
  - `native_actual_bbox_mm`（实际实体的六向包围盒，不以顶层 `BlockReference.GeometricExtents` 为唯一事实）
  - `native_actual_volume_mm3`（实际实体体积）
  - `ports_expected` / `ports_measured` 与关键截面/功能角色检查
- 无法获取的字段必须标为 `null`/`unavailable` 或 `NATIVE_GEOMETRY_UNVERIFIED`，严禁填 `0` 或伪造数据。

### 5.2 分级状态 Schema 与多视图抽检（G4–G6）
- 批测报告必须拆分为独立状态字段：`status: { runtime, geometry, visual, catalog }`（如 `PASS` / `FAIL` / `REVIEW_REQUIRED` / `UNVERIFIED`），不再只用单一 `success=true`。
- 覆盖范围：每个型号默认规格 + 最小/最大/比例极值 + 压力等级/连接类型/条件支路代表规格；核心差异族扩展至全量。
- 图像对照：除 ISO 轴测外，高风险族应补齐正交三视图与关键截面，与离线同参数图和源手册参考图对照；仅提供 ISO 时不得宣称三视图通过。

### 5.3 最小真机探针矩阵（P01–P08）与黄金模型
在全库批测前先跑可算预期值的最小探针（按 Plant 3D 版本缓存证据）：
- **P01/P02**：`BOX` 三轴区分与体积（20×20×20=8000）；`CYLINDER` `rotateY(90)` 沿 +X 生长与端面/体积。
- **P03/P04**：两 10mm 立方体重叠 5mm 的并/差/交体积（1500/500/500）与刀具存活；分离/相切/全覆盖/近共面退化边界。
- **P05**：诊断探针复现 `cover.subtractFrom(body)`（保留成品作刀具）与独立临时刀具版本的实体存活/体积/截图对比。
- **P06**：`ELLIPSOIDSEGMENT` 合法/等轴/反序组合与椭圆 `CYLINDER` 交集轮廓。
- **P07/P08**：管托+宿主管接触验证（宿主管不混入成品）；分色/孔洞/薄壁/旋转后实际 solid bbox 与 `fit` 视框对照。
- **黄金回归样本**：问题族优先锁定 `VALVE_REGULATING_ZAZN`/`ZDLM`/`ZMA`、`VALVE_TRAP_CS16H`/`CS19H`/`CS11H_B`/`CS41Y`；正常对照 `Q41F`/`Q44F`/`D341F`/`J24H`。
