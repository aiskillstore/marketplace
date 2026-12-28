## 三、防错铁律

### 铁律 1：`BOX` 轴向映射与 `CORNERBOX` 优先
- 原生 `BOX(s,L,W,H)` 中心在原点，未旋转时 `H→X`、`L→Y`、`W→Z`（各 `[-/2,+/2]`）。
- 要 `L→X, W→Y, H→+Z`：优先 `CORNERBOX(s, L=dx, W=dy, H=dz)`（角点在原点，内部已 `.rotateX(-90).rotateY(-90).translate((L/2,W/2,H/2))`）；或对原生 `BOX` 显式 `.rotateX(-90).rotateY(-90)`（中心仍在原点）。

### 铁律 2：布尔后紧跟 `.erase()`
`uniteWith/subtractFrom/intersectWith` 的下一行必须 `sub.erase()` / `cutter.erase()` / `bound.erase()`。漏写会残留切刀堵孔并泄漏 ACIS 内存。

### 铁律 3：装饰器与 `def` 之间零空行、零注释，`@activate` 置顶
`@activate` 必须最顶层（自下而上执行，最后 `reverse()` 翻正参数顺序并绑定默认值）。所有业务参数必须有默认值；函数名与文件名（去扩展名）大小写一致；文件 UTF-8 无 BOM。

### 铁律 4：禁止 `from __future__ import ...`，一律显式浮点
- 本项目 `DEV_PROXY.py` 热重载会在 `dev_core.pyinc` 顶部拼接代码，`__future__` 不在首行会直接 `SyntaxError`。**禁止**在脚本里写 `from __future__ import division/print_function/...`。
- 统一在每个函数入口对数值参数执行 `float(...)`，常数一律写浮点字面量（`/ 2.0`、`0.0`、`90.0`）。
- 壁厚减法、净高、圆锥/弯头半径必须加下限保护（`if R <= 0.0: R = 0.1`），防止 ACIS 崩溃。

### 铁律 5：空心圆管用 `CYLINDER(s, R, H, O=r_inner)`
`O` 是内孔半径（不是壁厚、不是内径），`0 < O < R-1e-4` 才挖孔，`O<=0` 或 `O>=R` 为实心；原厂 `O=-1` 就是实心写法。不要再用 `O=0` + 内圆柱差集重复布尔。

### 铁律 6：`ARC3D/ARC3D2` 的 `D` 是半径
`ARC3D(s, D=D/2.0, ...)`、`ARC3D2(s, D=D1/2.0, D2=D2/2.0, ...)`。弯曲半径必须 `R > D/2.0`，否则内侧自交：
```python
if R <= (D / 2.0):
    R = (D / 2.0) + 0.0001
```

### 铁律 7：多通件"先并外壳、再并内芯、最后一次差集"
三通/四通/带支座弯头/带接管容器：①全部外表面实心体并成 `outer_body`；②全部流道内芯并成 `inner_core`（两端外延 `0.1 mm` 避免共面奇异）；③`outer_body.subtractFrom(inner_core); inner_core.erase()`。禁止用空心管直接并外壳，主管壁会封住支管口。

### 铁律 8：子脚本装配用种子体 `oTMP` 绑定根句柄
第一步就是调用封装子脚本（`CSGC000/CSTE_I/CPVA003000` 等）时，先建极小隐藏种子体 `oTMP = CYLINDER(s, R=0.01, H=0.01, O=0.0)`（置于实体内部），再 `oTMP.uniteWith(part); part.erase()`。

### 铁律 9：端口外法向朝外，握点距离等于参数值
`s.setPoint((px,py,pz),(vx,vy,vz))` 的向量是指向构件外部的单位法向（左端 `(-1,0,0)`、右端 `(1,0,0)`）。`s.setLinearDimension` 的参数必须 `Ask4Dist=True`，且 `|pt2-pt1|` 等于参数当前值。

### 铁律 10：先在原点自转，再平移就位
`.rotate*()` 绕**全局原点**而非物体质心。定位顺序必须 `Primitive(...) -> .rotate*(...) -> .translate(...)`；整体翻转只允许在总成拼装完成后做一次。

### 铁律 11：`CYLINDER` 的 `O` 在 Plant 3D 与离线 Manifold 沙箱语义一致
两套内核都把 `O` 当内孔半径。仅当 `0 < O < R-1e-4` 挖孔；`O>=R` 或 `O<=0` 为实心。壁厚 `t` 用 `O = R - t` 反算。只有喂给**非本仓库**的其他解析器时，才退回 `O=0.0` + 内圆柱差集。

### 铁律 12：同形构件去重 + CSV 预设驱动与数据完整性防御
图集中外形一致、只因材质/温度/附件差异而多代号的构件，合并为 1 个 `.py` + 1 个同名 `.csv`（首列 **`PartNumber`** 含代号，如 `ZD_80030_10`；必须含 **`DataSource`** 列，UTF-8 无 BOM），并附 `DEDUP_INDEX.csv` 映射。旧文件里的 `预设名` 列读取端仍兼容，但新/改 CSV 与 `verify_catalog.py --strict` 一律按 `PartNumber` 口径。
- **数据完整性防御**（体检清单见 `references/api/07_manifold_offline_verification.md`）：
  - **错误症状**：发布后多规格行退化为同一尺寸、部分规格行被静默跳过、缺少必填列被 `inspect_script` 拒发，或脚本在注册/运行时因缺 `varmain.divsub.*`/`math` 导入报 `NameError`。
  - **根因**：CSV 列名与 `@param` 参数名不一致、参数列整列空白、首行预设与脚本签名默认值脱节、额外列未靠 `**kw` 透传，或遗漏 `varmain.divsub.*`/`import math` 导入（见 `e98c65b`）。
  - **正确写法**：首列固定 `PartNumber`，并保留/补充 `DataSource` 列（可追溯标准/样册来源，单行白名单表须含 `工程参考（单规格）`）；首行作为默认预设与脚本默认值严格一致；所有必填参数（`LENGTH/LENGTH0/ANGLE/INT/BOOL/ENUM`）列名与参数名逐一对应且**禁止整列空白**（空值会被 `_build_size` 抛 `参数 X 为空` 跳过或退化为硬编码默认）；额外元数据列靠脚本 `**kw` 透传；`EndType` 必须使用官方枚举（`PL/SW/TH/THDM/THDF/WF/FL/BV/BW/CL/GR/EF` 等），严禁写未定义的 `WAF`/`WAFER`（如对夹阀 `VALVE_BUTTERFLY_WAFER`/`VALVE_BUTTERFLY_PNEU`/`VALVE_CHECK_WAFER` 已由 `WAF` 修正为 `WF`，并在 `model.py::_end_type` 通过 `_END_TYPE_ALIASES = {"WAF": "WF", "WAFER": "WF"}` 兜底归一化）；DN 递增且无 `D_FL < D` 尺寸倒挂；发布前必跑首行/末行/最小/最大边界行全量规格回归与 `python tools/verify_catalog.py --strict --strict-defaults`。

### 铁律 13：图集与 Manifold 实体 1:1 对照核验
图集诊断时在临时目录输出 `<ID>_atlas.png` 与真实 Manifold 渲染 `<ID>_render.png`，拼成 `<ID>_compare.png` 同屏对照。
- **允许**多实体但两两包围盒间距 `≤ 2 mm`（螺母贴板、衬板相切的焊合件；Manifold 会把面贴面件融成单壳，纯边相切仍可能保留多壳）。
- **禁止**任一实体与其余实体间距 `> 2 mm`（悬空浮件）。判定依据是实体间距，不是"实体数必须为 1"。

### 铁律 14：Python 2.7 / Python 3 双版本兼容
- **Plant 3D 2019–2024** 内嵌 Python 2.7（默认 `ascii`）；**Plant 3D 2025–2026** 升级为 Python 3。脚本必须两端都能跑。
- 所有中文（装饰器、默认值、提示、格式化串）**强制 `u"..."`**；第 1 行 `# -*- coding: utf-8 -*-`；文件 UTF-8 无 BOM。
- 统一注入兼容头（Python 3 下静默跳过）：
  ```python
  # -*- coding: utf-8 -*-
  import sys
  try:
      reload(sys)
      sys.setdefaultencoding('utf-8')
  except (NameError, AttributeError):
      pass
  ```
- 英文结构标识符（`Group/LengthUnit/Ports/D=LENGTH`）保持纯 ASCII。`u"..."` 与 `try: reload(sys)` 在 2.7/3.x 都安全。

### 铁律 15：`s.setLinearDimension` 只用 3 个位置参数 + 必须声明 `Ask4Dist=True`
`s.setLinearDimension('ParamName', pt1, pt2)`。严禁关键字参数（宿主 `METH_VARARGS` 会抛 `TypeError: takes no keyword arguments`）。`pt1/pt2` 为三维元组，几何距离等于参数值。
- **凡调用 `s.setLinearDimension` 的脚本，其对应尺寸参数的 `@param(...)` 必须写 `Ask4Dist=True`**（如 `@param(L=LENGTH, ..., Ask4Dist=True)`）；`verify_catalog.py` 缺少时会报 `[7-Ask4Dist]` 阻断。PE/FRP 34 个脚本曾因漏写被门禁拦下。

### 铁律 16：发布元数据五件套完整

| 项 | 要求 | 缺失后果 |
| :--- | :--- | :--- |
| `@activate` | 含 `Group/TooltipShort/TooltipLong/LengthUnit="mm"/Ports` | 没有 `Group` 会被 GUI 过滤，不进发布列表 |
| `@group` | `@group("MainDimensions", TooltipLong="…")`，`TooltipLong` 不可省 | 参数分组说明为空 |
| `@param` | 每个参数都有 `TooltipShort` **和** `TooltipLong` | 属性面板空白，`.peqx` 描述退化为脚本名 |
| 同名 CSV | `<脚本名>.csv`（UTF-8 无 BOM），首列 **`PartNumber`**、含 **`DataSource`** 列，其余列与参数名逐一对应 | 校验拒绝：`不可发布：没有同名 CSV`；`verify_catalog` 报 `[2-Schema]` / `[2-BOM]` |
| 端口 | 至少 1 个 `s.setPoint(...)` | 校验拒绝：`没有注册端口` |

`TooltipShort/TooltipLong` 允许括号（按引号状态扫描，不会截断）。设备另有 `PartType/PartSubType` 与 `.peqx` 约束，见 `07_manifold_offline_verification.md`。参数默认值应与 CSV 首行一致；`STRING` 参数（如 `@param(ID=STRING)`）在 `.peqx` 中无对应类型会被跳过，**且严禁写入元件库/等级库的 `ContentGeometryParamDefinition`**（写成未加引号的裸标识符如 `ID=BUTTERFLY_VALVE_HANDLE` 会导致 Spec Editor 解析失败、零件/尺寸特性全空并点击崩溃），只保留在脚本参数默认值里生效（`model.py::_build_size` 已跳过 `STRING`）。

### 铁律 17：设备 `.peqx` 三条红线（细则见 `07_manifold_offline_verification.md`）
- `EquipmentType/@Name` 必须纯 ASCII 且等于脚本名；中文只写进 `<DisplayName>`/`<Tooltip>`。根节点必须 `SubType="H"`（卧式）或 `"V"`（立式），否则 `_PLANTEQUIPMENTMODIFY` 报"选择无效"。
- `Type="C"` 的 `<Nozzles>` 必须非空且**禁止 `Name="LOC"`**；空容器同样会报"选择无效"或抛 `NullReferenceException`。按官方 SumpPump 风格生成 `NozzleInfo`。
- `PartType/PartSubType` 只能取官方已注册组合；`variants.map` 不带 `.py`；根目录脚本写 `STEM=STEM`，放在分类子目录的脚本按官方 `dumpAll` 格式写相对路径 `STEM=分类\STEM`（见铁律 25），修复时不要把子目录脚本改写成 `STEM=STEM`。

### 铁律 18：等级库没有 S0，S1 不写进 `PartPort`（细则见 `06_ports_and_interactive_grips.md`）
- `EngineeringItems` 承载 S1（`PortName='S1'`）；`PartPort` 从 `S2` 起，行数 = `ConnectionPortCount - 1`；单口零件（支吊架/管帽/盲板）没有 `PartPort` 行。
- 禁止把 S1 补进 `PartPort`，否则双口弯头会被 Plant 当成 3 口。支吊架 `EndType='Undefined_ET'`、`PartCategory='Default'` 是原厂行为，不是符号丢失。
- 新建等级库（`.pspc`）若从无 `Valve` 表的纯管道 donor 抄来，加阀门或其他子类表后必须同步创建/重建 `<表名>_PNP` 视图（如 `Valve_PNP`、`Support_PNP`，见 `catalog/manager.py` 调用 `_ensure_pnp_view`），否则 Spec Editor / 工具选项板查 `<PnPClassName>_PNP` 报 `no such table`、整类零件不显示（只剩 Pipe）；且 `.pspc` 应从公制标准等级库模板构建并保持 `CatalogId`/`CatalogPartFamilyId` 与同包 `.pcat` 一致。
- **`_PNP` 视图必须覆盖全部 `PnPBase.PnPClassName`，不只 Valve/Support**：`Nipple_PNP`、`Coupling_PNP`、`Elbow_PNP`、`Tee_PNP`、`Cross_PNP`、`Reducer_PNP`、`Pipe_PNP` 等缺任意一个，`PartRepository.SelectParts("<Class>")` 会**静默返回空**（不抛异常）——桥架库 `P3dPyPadCableTray` 就是因缺 `Nipple_PNP`/`Coupling_PNP` 导致 `PYTRAYCONV` 反复误报"未找到 Nipple 类别零件"（表里实际有 30 行）。发布前跑 `10_catalog_and_spec_generation.md §2.5` 的检查 SQL，用 `_ensure_pnp_view(con, cls, force_recreate=True)` 补齐。
- **`.pcat` 与 `.pspc` 的 `Valve` 物理表列数不同**：原厂 `.pcat`（元件库）的 `Valve` 表为 **17 列**（`_VALVE_CATALOG_SQL`），`.pspc`（等级库）为 **23 列**（`_VALVE_SQL`，多出 `ValveCode/Normally/Failure/EndConnections/Number/Code` 6 个等级专有列）。物理表列必须与当前库 `PnPProperties` 完全对齐（`_ensure_chain` 通过 `_pnp_properties` 判定），在 `.pcat` 中建 23 列 `Valve` 表会导致 Spec Editor 隐藏全部 Valve 族（细则见 `references/api/07_manifold_offline_verification.md`）。

### 铁律 19：端口方向必须与被支撑件轴线及真实端面一致（对照见 `references/api/06_ports_and_interactive_grips.md` §2.3）
- **错误症状**：立管/耳轴/斜管支架在 Plant 3D 插入后相对母管转 90° 或歪斜 20°；弯头支座端口悬在肘部空处；设备接管端口埋入端面 5~30 mm、悬在罐外或被鞍座吞掉；管件实体超出端口 2 mm 导致接管过盈。
- **根因**：所有支架套用水平管默认 `(-1,0,0)` 未随被支撑件走向调整；耳轴类母管偏移未归零；设备端口坐标手算与接管拉伸终点不一致或与鞍座同位。
- **正确写法**（写 `s.setPoint` 前逐条核对「先问走向再定法向」检查清单）：
  1. 水平直管支架：原点在母管轴线，法向 `(-1.0, 0.0, 0.0)`；
  2. 竖直立管 / 竖直小支管支架（如 `HG_A20`、`HG_Q9`、`ZD_105` 等）：法向按受力方向取 `(0.0, 0.0, -1.0)` 或 `(0.0, 0.0, 1.0)`；耳轴类（`HG_L13`、`HG_T5`）须先整件平移 `o1.translate((0.0, -y_main, 0.0))` 让竖直母管轴线回到原点；
  3. 斜管支架（如 `HG_F19` 母管绕 Y 轴倾斜 20°）：法向取斜管轴线单位向量 `(-0.9397, 0.0, -0.3420)`；
  4. 弯头支座（如 `ZD_213`）：端口落在弯头真实端面 `(-R_bend, 0.0, 0.0)`、法向 `(-1.0, 0.0, 0.0)`，禁止留在肘部空处 `(0,0,0)`；
  5. 设备接管与管件端口：端口坐标严格等于接管/管段外端面坐标（起点 + 伸出长度），并避开鞍座等结构件（见 `0f9a9f3`、`1bddecf`）。

### 铁律 20：几何接合等径、偏心锥旋转核对与内外同构（对照见 `references/templates/04_fittings_elbows_tees_reducers_olets.md`）
- **错误症状**：锻钢螺纹弯头两臂交界处出现一圈缩颈台阶（渲染呈穿模）；偏心异径短节小端直段与锥段错开 `2*ecc` 形成断开/穿模；偏心大小头小端内孔中心偏移 0.4~0.8 mm、壁厚一边薄一边厚。
- **根因**：中央过渡球半径小于直肩半径（`r_hub * 0.96`）；`CONE` 偏心 `E` 经 `.rotateY(90.0)` 换轴后传了反号 `-ecc`；内腔用单根贯穿全长的偏心锥去减，偏心量按总长 `H+4` 均摊而非与外形分段对齐。
- **正确写法**：
  1. **等径过渡**：过渡球半径不得小于两端直肩半径，写 `o_body = SPHERE(s, R=r_hub)`（见 `ELBOW_45_TH_GBT14383` / `ELBOW_90_TH_GBT14383`）；
  2. **偏心锥旋转后轴向核对口诀**：
     - `CONE` 原生偏心 `E` 沿 `+X`，绕 Y 转 `+90°` 后 `+Z→+X`、**`+X→-Z`**；
     - 小端直段在 `-Z`（底平）传 **`E=+ecc`**，在 `+Z`（顶平）才传 `E=-ecc`，内外锥符号必须一致（见 `SWAGE_NIPPLE_ECC`）；
  3. **内外同构**：含直段的偏心大小头，内腔必须与外形同构拆成「左直段 + 偏心锥段 + 右直段」并集后再一次性差集，禁止单根贯穿锥均摊偏心（见 `REDUCER_ECC_GBT12459`）。

### 铁律 21：禁止对 `ARC3D` 端面重复加端部切刀（细则见 `references/api/07_manifold_offline_verification.md`）
- **错误症状**：对焊弯头端口倒角处被啃掉一圈材料，或端口外侧残留多余实体（穿模），实体体积偏离解析值。
- **根因**：`ARC3D` 两端面本身就是垂直于轴线的平面；额外在 `p0`/`p1` 拼接延伸圆柱切刀（如 `o_ext0`/`o_ext1`）再做差集属于过度布尔，切刀轴向与端口法向微偏即会啃坏端面。
- **正确写法**：外壳 `ARC3D(s, D=r_out, R=R_BEND, A=90.0)` 直接减去内腔 `ARC3D(s, D=r_in, R=R_BEND, A=90.0)` 后 `o_in.erase()`，**严禁**附加端部延伸切刀（见 `ELBOW_90_LR_GBT12459`）。

### 铁律 22：`ELLIPSOIDHEAD` 只认 `H=`，不认 `A=`（细则见 `references/api/07_manifold_offline_verification.md`）
- **错误症状**：立式容器/双层低温储罐顶置接管全被封头吞进壳体，实测总高远超设计值（如 `EQ_TANK_CRYO_DOUBLE_WALL` 顶高 17650 意外涨到 18480）。
- **根因**：`ELLIPSOIDHEAD` 仅接受 `(s, R, H)`，传入 `A=H_DOME / r_v` 会被静默忽略，封头高度退回默认值 `R * 0.5`。
- **正确写法**：显式传封头高度 `H=`：`o_dome = ELLIPSOIDHEAD(s, R=r_v, H=H_DOME).translate((0.0, 0.0, H_WALL - 20.0))`；若使用无 `H` 的默认标准封头，须先用 `o_dome.parameters()['H']` 读取真实高度再定顶置接管坐标。

### 铁律 23：`IsoSymbol` / `SKEY` 必须命中官方白名单并与 `TYPE`、端型匹配（对照表见 `references/api/07_manifold_offline_verification.md`）
- **错误症状**：Plant 3D 出 ISO 轴测图时，构件被渲染成**通用方块**，或类别符号错乱（如 U 型螺栓被误判为紧固件、垫片挂在法兰下）。
- **根因**：`SKEY` 不在 Plant 3D 2026 官方 `IsoSkeyAcadBlockMap.xml` 精确白名单或 `XX??` 两字母前缀通配内；`TYPE` 与 `SKEY` 错配（如 `TYPE=BEND,SKEY=BEBW` 用于弯头、`TYPE=REDUCER-CONCENTRIC,SKEY=REBW`、`TYPE=CAP,SKEY=CPBW`、`TYPE=INSTRUMENT,SKEY=INST`）；或杜撰无效 SKEY（`INST/SPCL/WOBW/CPSW/FLLJ/FLTH/PLTH/ACTU`）。
- **正确写法**（权威实现见 `plant3d_manifold/catalog/model.py::normalize_iso_symbol()`）：
  1. **白名单准入**：只用官方精确 SKEY（如 `KABW/FLBL/FLWN/FLSO/FLSE/FLSC/WTBW/SKSW/GASK/SPRG/HANG/GUID/ANCH/DUCK/SKID`）或 4 字符 `XX??` 前缀（如 `EL/RC/RE/TE/CR/CO/UN/VB/VT/VG/VC/VY/RV/II/ID`）；
  2. **端型决定后缀**（`_END_TO_SKEY_SUFFIX`）：`BV/BW/PL → BW`、`SW → SW`、`TH/THDM/THDF/SC → SC`、`FL/WF → FL`、`CL/GR → CL`（默认 `BW`）；
  3. **类别归一化口诀**：支吊架优先独立分类（`SPRG/HANG/GUID/ANCH/DUCK/SKID`，`UBOLT/CLAMP` 归 `ANCH`，防止含 `BOLT` 字样误判为紧固件）；垫片用 `TYPE=GASKET,SKEY=GASK`，螺栓组用 `TYPE=BOLT`（无 SKEY）；弯头用 `TYPE=ELBOW,SKEY=EL<端型>`，同心大小头用 `RC<端型>`，管帽用 `KA<端型>`，盲板用 `TYPE=FLANGE-BLIND,SKEY=FLBL`，支管座用 `TYPE=OLET` 配 `WTBW/SKSW/THSC`。

### 铁律 26：装饰器文案（`TooltipShort`/`TooltipLong`）严禁出现 XML 非法字符 `<`、`>`、`&`（2026-12-21 复盘）

- **错误症状**：执行 `PLANTREGISTERCUSTOMSCRIPTS` 后，Spec Editor「创建新元件 → Plant 3D 参数化图形」**看不到任何自定义脚本**，Plant 3D 2026 插入自定义零件**全部报「找不到表示指定的零件的符号。」**；用 `xml.etree.ElementTree.parse` 校验 `variants.xml` 报 `not well-formed (invalid token): line 2268, column 62`。
- **根因**：Plant 3D 自带的 `PLANTREGISTERCUSTOMSCRIPTS`（`varmain.custom.dumpAll()`）往 `variants.xml` 写 `<Data id="...">...</Data>` 时**不做 XML 转义**，脚本 `@activate` / `@group` / `@param` 的 `TooltipShort`/`TooltipLong` 里的 `<`、`>`、`&` 会原样写进 XML，导致整份 `variants.xml` 解析失败；同时 Plant 3D 2026（Python 3）在中文 Windows 下默认以 `cp936`（GBK）写 `variants.map`，其中文子目录路径（`仪表\`、`管件\` 等）按 UTF-8 读取时会乱码。
  - **2026-12-21 实测命中的 10 处非法字符**：`<=0为FF`、`<=0表示仅垫片`、`<=0 表示无筋直凸台`、`<=0 表示按管径推导标准内径`（4 处 `<`），`>0=支耳式 LUG`（1 处 `>`），`Double Block & Bleed`、`OS&Y`（3 处）、`F&T`（共 5 处 `&`）。
- **正确写法（新建/修改脚本强制遵守）**：
  1. `@activate`、`@group`、`@param`、`@enum` 的 `TooltipShort`/`TooltipLong` **严禁**出现裸 `<`、`>`、`&`（以及控制字符）；
  2. 比较与连接词一律改写为安全中文或英文：`<=0` → `小于等于0` / `不大于0`、`>0` → `大于0`、`&` → `与` / `及` / `and`（如 `OS and Y` 或 `明杆支架式`、`Double Block and Bleed`、`浮球热静力式(F/T)`）；
  3. **部署子目录强制纯 ASCII（`p3d_*`）**：从 `v1.7.2` 起，部署目录统一改为纯英文 `p3d_flanges`/`p3d_fittings`/`p3d_valves`/`p3d_instruments`/`p3d_supports`/`p3d_equipment`/`p3d_specials`/`p3d_shxi_lok`，使 `variants.map` 全文件纯 ASCII（GBK 与 UTF-8 字节完全一致），即使客户手动执行 `PLANTREGISTERCUSTOMSCRIPTS` 也不会再写坏。`OneClickDeployService` 与 `CustomScriptRegistry.Repair()` 会自动无损迁移旧中文目录，绝不触碰用户自建目录与已有元件库/等级库。

### 铁律 27：导入边界、`CYLINDER` ACIS 退化、`Point3d` 不可迭代与 `uniteWith` 根体轴对齐（2026-12-24 650 件真机对拍复盘）

- **导入边界（`primitiv` vs `var_basic`）**：Plant 3D 官方 `varmain.primitiv` 仅导出 15 个原生体素（`BOX`/`CYLINDER`/`CONE`/`TORUS`/`HALFSPHERE`/`ARC3D`/`ARC3D2`/`SPHERESEGMENT`/`ELLIPSOIDHEAD`/`ELLIPSOIDSEGMENT`/`TORISPHERICHEAD`/`PYRAMID`/`ROUNDRECT`/`EXTRUSION`/`ROTATIONBODY`）。`SPHERE`、`ARC3DS`、`ELLIPSE`、`LOFT` 与数学工具位于 `varmain.var_basic`，脚本用到 `SPHERE` 等函数时必须显式 `from varmain.var_basic import *`，否则真机与离线沙箱均报 `NameError`。
- **ACIS 圆柱参数与极薄空心环限制**：传给 `CYLINDER(s, R, H, O)` 时必须保证 `R > 0`、`H > 0`、`0 <= O < R`（含最小规格 CSV 行，如活套/垫片小口径 `DF == D` 时须做下限保护）；当 `O > 0` 且 `H <= 3.5`（如 2~3 mm 垫片/薄法兰环）时，ACIS 偶发 `RuntimeError: eInvalidInput`，应改用实心 `CYLINDER(s, R=r_out, H=h, O=0.0)` 再 `subtractFrom` 同轴内孔圆柱。`plant3d_manifold.catalog.validate` 已内置上述静态/运行期拦截规则。
- **`Point3d` / `Vector3d` 不可迭代**：真机 `aqa.math.Point3d`/`Vector3d` 不支持 `tuple(o.pointAt(0))` 或 `list(o.directionAt(0))`，严禁套用 `tuple(...)`/`list(...)` 转换，应直接传入 `s.setPoint(o.pointAt(0), ...)` 或访问 `.x()/.y()/.z()`。
- **`uniteWith` 根体保持轴对齐**：Plant 3D 2026 的 `AcDb3dSolid.GeometricExtents` 会按并集根实体（`o1`）的局部坐标系计算包围盒再经根体旋转矩阵变换回世界系；若根体带非 90° 旋转（如 20°/25°/45°），2026 外包围盒会相对 2019/Manifold 明显膨胀。编写多体并集脚本时，优先选轴对齐底座/法兰板/内埋正交核作为 `uniteWith` 根体，确保 2019、2026 与 Manifold 三端几何及包围盒严格一致。

### 铁律 28：阀门脚本命名强制直写标准型号，禁止泛化功能名

- **适用范围**：全部阀门及带驱动执行机构的成套阀门脚本（`Group="Valve"`，包含手动、蜗轮、气动、电动等各类球阀/闸阀/截止阀/蝶阀/止回阀/隔膜阀/调节阀）。
- **命名格式**：统一采用 **`VALVE_<TYPE>_<MODEL>[_<STRUCT>]`**（仅 ASCII 大写字母、数字与下划线，严格符合 `^[A-Za-z][A-Za-z0-9_]*$`；6 件套同名一致）。
- **核心原因**：同一类结构阀门（例如三通球阀）在工程中存在手动（`Q44`/`Q45`）、蜗轮（`Q344`/`Q345`）、气动（`Q644`/`Q645`）、电动（`Q944`/`Q945`）等多种驱动与连接形式；如果直接命名为泛化功能/外形名（如反例 `VALVE_BALL_3WAY`、`VALVE_ANGLE_GLOBE`、`VALVE_GATE`、`VALVE_BALL_MANUAL`），会直接导致同名冲突、无法区分驱动与连接方式，后续扩展与选型全部混乱。
- **推荐标准示例（优先采用 JB/T 308 国标阀门型号，进口/品牌产品直接写品牌+系列型号）**：
  - 球阀：`VALVE_BALL_Q11_1PC`、`VALVE_BALL_Q11_2PC`、`VALVE_BALL_Q11_3PC`、`VALVE_BALL_Q41`、`VALVE_BALL_Q45`、`VALVE_BALL_Q345`、`VALVE_BALL_Q347`、`VALVE_BALL_Q641`、`VALVE_BALL_Q645`、`VALVE_BALL_Q941`、`VALVE_BALL_SQ72`、`VALVE_BALL_SQ672`
  - 闸阀：`VALVE_GATE_Z11H`、`VALVE_GATE_Z11Y`、`VALVE_GATE_Z15T`、`VALVE_GATE_Z15W`、`VALVE_GATE_Z40H`、`VALVE_GATE_Z40Y`、`VALVE_GATE_Z40W`、`VALVE_GATE_Z40X`、`VALVE_GATE_Z41H`、`VALVE_GATE_DZ40Y`、`VALVE_GATE_DZ940Y`、`VALVE_GATE_JZ40H`、`VALVE_GATE_SZ40H`、`VALVE_GATE_WZ40H`
  - 其它阀类：`VALVE_GLOBE_J41H`、`VALVE_BUTTERFLY_D371X`、`VALVE_CHECK_H44H`、`VALVE_DIAPHRAGM_G41F`；进口系列如 `GF_BallValve_546Pro_Manual`、`GF_BallValve_3Way_543Pro`、`GF_ButterflyValve_565`
- **CSV 归并边界**：仅在**外形与驱动/连接完全一致**、只差密封面材质或压力等级（如 `Z11H` 与 `Z11Y`、`Z15W-16R` 与 `Z15W-16P`）时，才可合并为同一型号主脚本并在同名 CSV 的 `PartNumber` 列区分完整规格型号；只要驱动方式、通径结构（如单片/两片/三片）、连接端型或阀体形式不同，必须按各自型号拆分为独立脚本。



### 铁律 29：最小「几何合同」与类别形态断言（V3 真机质量门禁）

每个型号或同类几何家族在开发前必须建立独立于渲染器的最小几何合同（禁止由生成后的残缺实体反推合同），明确：来源手册/页号/表行、单位、主轴、端口预期坐标/法向/端型/DN、`required_features`（如承压阀体、进出口端面、阀盖、执行机构、阀杆连接）及关键尺寸（`L`/`H`/`D`/`D1` 按各自手册真实定义，不可机械套用）。

| 类别 | 强制几何/装配断言 |
|---|---|
| **两通/三通阀** | 管口数量、方向、面间距/中心距准确；承压主阀体、接管或法兰、阀盖、匹配本型号的执行机构、阀杆完整；三通第三口实际连到主体。 |
| **调节阀/截止阀/闸阀** | 阀体→阀盖/支架→执行机构存在真实机械连接；开式支架允许开孔，但严禁出现阀体/法兰丢失、仅剩悬空上部或悬空小圆片（2026-12-25 真机 15 例调节阀教训）。 |
| **止回阀/蝶阀** | 阀体外廓、连接面、阀瓣/蝶板位置及旋转轴准确；按明确建模状态核对截面，不强制所有阀门内部贯通。 |
| **疏水阀/过滤器** | 入口、出口、腔体、下部支管/排污盖或阀盖均须完整；Y 支管方向与最低点真实，严禁只剩阀盖且 `Zmin=0`（2026-12-25 真机 5 例疏水阀教训）。 |
| **管件** | 轴线、口数、管口 OD/ID、壁厚、端面和真实弯曲半径准确；严禁三圆柱简单交叉堵塞内腔。 |
| **支吊架** | 宿主管按实际 OD 沿 X 放置仅作验证对象，绝不混入成品；夹持位置、夹环中心和接触/净距正确、无非预期穿透，立柱方向独立于管轴。 |
| **元件库** | 型号唯一；DN 与匹配外径一致；阀门 `Length`/`ActuatorWidth`/`ActuatorHeight`（注意拼写为 `ActuatorWidth`，非 `ActuatorWidht`）与端口字段有溯源并通过真机放置验证。 |

- **永久实体绝不可当布尔刀具**：详见 `02_csg_memory_and_introspection.md §6`。
- **主几何可靠优先**：先做几何/尺寸/连接正确的简单可靠外形，再增加有辨识价值的细节；禁止装饰性细节引发真机残缺、重叠或悬空。
- **历史失败证据不可抹除**：旧批测的 `success=327` 仅保留为历史运行记录，几何状态须如实标为 `FAIL`/`REVIEW_REQUIRED`，严禁覆盖抹除失败记录。
