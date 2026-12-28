# 08 · 真机 AutoCAD Plant 3D 批量验收

> 安全边界：构件 Python 会执行实际代码。仅运行用户已审阅的脚本、依赖及已安装/受信任的插件。工具不修改全局安全系统变量或注册表，不批准未签名 DLL、不关用户已有 CAD、不伪造已保存状态。

## 一、入口

```bash
python <skill_dir>/scripts/unattended_runner.py \
  --reviewed-scripts --scripts-dir pyscripts/custom_scripts \
  --output-dir test_output/native-new-run --close-after
```

项目入口 `tools/autocad_runner/unattended_runner.py` 或 `tools/unattended_plant3d_runner.py` 同样适用。必须由操作者完成源代码与依赖审阅，不能由 Agent 自动填确认参数。外部 DLL 路径需独立核对文件 SHA256，再明确传入 `--plugin-dll` / `--plugin-sha256`；默认使用正常安装并经 CAD 自身安全流程加载的插件。使用 CAD_EXE_PATH 覆盖安装程序路径时还需 `--cad-exe-sha256`。

## 二、自动化与隔离

1. 启动新的 CAD 实例；若已有 CAD 进程，工具停止，先由用户保存和退出。输出须使用新的目录，不覆盖旧报告。
2. 只读模态监视器仅查看本次启动 PID 的对话框标题，提示操作者处理；不发送按键、点击或自动签署/关闭安全和保存提示。
3. 仅向新进程下发 `PYBATCH_RUN`，输入输出通过进程环境变量传递，等待完成标志与有效报告。CAD 仍遵循现有安全策略，遇安全提示由用户核实来源、签名和文件后亲自决定，不建议降低安全设置。
4. `--close-after` 请求正常 QUIT；插件与调度器不会伪造保存，也不强制终止进程。超时、失败、保存提示未确认时留给用户检查。
5. 不可信脚本不能在生产 CAD、含敏感数据的账户或工作区执行；Manifold 兼容执行环境也不是操作系统沙箱。离线预览及交付入口同样要求审阅脚本及依赖。

## 三、输出

| 文件 | 内容 |
| :--- | :--- |
| `batch_report.json` | 每个脚本的 `ok/failed`、耗时、实体数、异常堆栈、输出图路径 |
| `<stem>_640.png` 等 | 真机渲染结果（ShadedWithEdges） |
| `dev_reload.log` | 插件热重载日志（异常定位依据） |

## 四、常见故障

| 现象 | 原因 | 处理 |
| :--- | :--- | :--- |
| 启动弹安全框 | CAD 正常安全策略 | 用户核实签名/文件来源并亲自决定，不能关闭策略或自动批准 |
| 命令无响应 | 安全、保存、恢复或其他模态窗口 | 查看监控提示/宿主窗口，由操作者决定，超时不终止进程 |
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
