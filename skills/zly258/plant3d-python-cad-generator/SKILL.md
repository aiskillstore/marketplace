---
name: plant3d-python-cad-generator
description: AutoCAD Plant 3D 参数化自定义构件（支吊架、管件、阀门、执行机构、非标设备组件）Python 脚本生成与分析专家技能。当用户需要根据 DXF 图纸、标准图集截图、尺寸表、CSV 规格表或自然语言需求编写 AutoCAD Plant 3D 自定义脚本（基于 PnP3dACPAdapter.arx / varmain.primitiv / varmain.var_basic / aqa.math）、规范交付同名脚本/CSV/四档图片（以及在用户明确要求时一并交付规范命名的元件库 .pcat/.acat 与等级库 .pspc/.pspx）、调试 PLANTREGISTERCUSTOMSCRIPTS / TESTACPSCRIPT 报错、或排查 DEV_PROXY 热重载注入导致的 SyntaxError 时使用。
license: GPL-3.0
---

## 执行安全边界

生成脚本与执行脚本必须分离。Plant 3D 和 Manifold 兼容环境会执行实际 Python，不是操作系统沙箱；在用户亲自审阅源代码、导入依赖及插件来源并明确授权前，只能做静态审查。离线预览/交付工具要求 `--reviewed-script`，真机批量工具要求 `--reviewed-scripts`，Agent 不得把这些确认参数当成默认自动步骤。外部插件需独立核对来源、签名及 SHA256；不改变 CAD 的安全策略，不自动批准对话框，不关闭已有 CAD 或伪造保存状态。

# AutoCAD Plant 3D 参数化 Python 脚本开发与架构师指南

> **【V3 置顶硬规则 — 真机兼容性与几何完整性门禁】**
> **执行成功、有效实体、Manifold 全通过、包围盒一致均不是几何完整性的充分条件。模型必须具有真实产品的全部必要功能部件，连接面和占位尺寸与原始数据一致，真机几何及截图检查通过后才能称为已验证。**
>
> 1. **白名单原生 API 唯一**：只准使用目标 Plant 3D 版本有原厂源码及原生实测证据的接口、参数组合及变换语义（严禁 `.scaleXYZ()`/`.clone()`/`.copy()`/`.scale()` 及 `ELLIPSOIDSEGMENT` 的 `RX<RY` 反序组合）。禁止把模拟器扩展接口写入交付脚本。
> 2. **禁止永久零件当布尔刀具**：所有临时布尔刀具必须独立构造、使用一次、正确释放（`.erase()`）；**禁止把需要保留的最终零件（如主阀体 `core`）直接作为另一零件的布尔操作数**（如 `bonnet.subtractFrom(core)`，真机 327 项实测已出现 20 例残缺：15 个调节阀丢阀体/法兰、5 个疏水阀只剩阀盖且 `Zmin=0`）。禁止重复使用已被布尔消耗或 `erase` 的对象。
> 3. **角色与装配完整性**：每个关键实体必须有角色、预期位置及体积/截面/端面检查；保留真实装配关系、材质颜色及独立零件，不得为使拓扑验收通过而随意 `uniteWith`。
> 4. **官方数据优先**：DN 与实际 OD、法兰外径/节圆/通径不得混淆。严格保留型号、脚本入口、参数名、默认值和源表规格。未知参数只能标记为参考/外观近似，不得伪造厂家数据。
> 5. **主几何可靠优先**：先做几何/尺寸/连接正确的简单可靠外形，再增加对外廓和辨识有价值的细节，禁止装饰性细节造成错误、重叠、残缺。
> 6. **离线/真机状态严格分级**：全量有效规格离线验证与真机代表规格验证分开报告；未经真机几何+视觉验证的结果只能标为 `OFFLINE_PASS` / `NATIVE_GEOMETRY_UNVERIFIED`，不得写成原生验收通过。`CreatedIds.Count == 1` 不代表内部实体完整。

本技能基于 **AutoCAD Plant 3D 官方技术白皮书（PD4214-L & PD1746）** 与 **Plant 3D 参数化脚本规范** 蒸馏构建，覆盖 `PnP3dACPAdapter.arx` 的 ACIS 建模绑定、公共造型函数库、装饰器/端口/握点规范，以及 6 大工程类别的典范源码母版。


## 新建或修改构件时的交付要求

### 1. 默认必交产物（每件 6 件套，严格规范命名）

除非用户另有明确要求，每个构件必须在**同一目录**实际交付以下六个文件。主名 `NAME` 与入口函数 `def NAME(...)` **完全一致**，仅使用 ASCII 字母、数字和下划线且首字符为字母（`^[A-Za-z][A-Za-z0-9_]*$`），禁止中文、空格、连字符、子目录 `previews/` 或 `_iso.png`/`_hd.png`/`_preview.png` 等旧命名或自造命名。不得只给代码、出图命令或效果描述。

| 文件 | 必须满足 |
|---|---|
| `NAME.py` | 可运行脚本，入口函数名与文件主名一致，参数名与默认规格和 CSV 一致；**阀门脚本必须直写标准型号**（见下方铁律 28，禁止泛化功能名如 `VALVE_BALL_3WAY`） |
| `NAME.csv` | UTF-8 无 BOM 非空规格表；首列固定 `PartNumber`，必须含 `DataSource` 列，其余列名与 `@param` 一致 |
| `NAME_32.png`、`NAME_64.png`、`NAME_200.png` | 对应像素正方形、RGB 无 alpha、白底、同一轴测方向、着色实体带轮廓线，按脚本 ACI `setColor` 着色（未设色用默认灰） |
| `NAME_640.png` | 640×640、RGB 无 alpha、白底黑线 HLR 消隐图，含尺寸线、箭头和真实参数名，禁止用具体数值替代参数名 |

先读 `references/api/07_manifold_offline_verification.md`。在项目根目录执行 `python skills/plant3d-python-cad-generator/scripts/deliver.py --reviewed-script 路径/NAME.py`。只用项目渲染器，禁止手绘、AI 代画、同图缩放冒充 HLR、漏图或用批测截图充数。打开 `NAME_200.png` 和 `NAME_640.png` 核对颜色、朝向、标注与遮挡。

### 2. 按需必交产物（仅当用户明确要求交付元件库或等级库时）

用户**未明确要求**时，不擅自生成或改动 `.pcat/.acat/.pspc/.pspx` 二进制库；一旦用户**明确要求**交付元件库（Catalog）或等级库（Spec），除随库每个构件完整的 6 件套外，还**必须**同时实际交付以下规范命名产物并通过对应门禁，不得只交付散脚本。细节与字段字典见 `references/api/10_catalog_and_spec_generation.md` 与 `references/api/12_deployment_checks.md`。

| 交付类型 | 必须交付的文件与规范命名 | 必须满足 |
|---|---|---|
| 元件库（Catalog） | `<LibName>.pcat`（明确指定时可用 `.acat`）、同名四档缩略图目录 `<LibName>/{32,64,200,640}/<image_prefix>_<family_guid>_<size>.png`、`<LibName>.manifest.json` | 仓库内统一置于 `pyscripts/_libs/`；`LibName` 规范命名（ASCII、禁止旧名 `ChemicalPlant170`/`P3dPyPadCustom`）；缩略图覆盖全部 `PartFamilyId` 且零孤立图；`RepositoryDescriptor.Type` 为标准 `PipePartCatalog`、`ContentType='Standard'` |
| 等级库（Spec） | `<LibName>.pspc`、标准 OPC ZIP `<LibName>.pspx`、`<LibName>.manifest.json`（及所引用的配套 `<CatalogName>.pcat` 与脚本 6 件套） | `.pspc` 为 `SQLite format 3\0`、`.pspx` 为 `PK\x03\x04` ZIP 且 `_rels/.rels` 中 `PlantSpecContent` 指向同名 `<LibName>.pspc`；`CatalogId` 严格等于对应 `.pcat` 的 `RepositoryDescriptor.Name` 且 `CatalogPartFamilyId` 全量命中；`PnPBase` 全部类具备 `<Class>_PNP` 视图 |

通用验收与汇报：库产物交付前须通过 `PRAGMA integrity_check = ok`、`validate_spec_catalog_links()`、`python tools/audit_libraries.py --repo .` 与 `python tools/verify_catalog.py --strict --strict-defaults`（仓库内新增脚本同步登记 `CATALOG_INDEX.csv`）。最终回复逐一列出实际交付的六个文件（以及用户明确要求的元件库/等级库全部文件）或提供完整压缩包。缺少依赖、参数资料、任何一件文件或任一门禁未通过时明确报告缺项，不能宣称完成。

## 工作流程与 G0–G7 质量门禁

| Gate | 强制检查项 | 不通过状态 |
|---|---|---|
| **G0 数据** | 厂家型号与样本参数、CSV 对齐、单位、默认值及 `DataSource` 溯源 | `DATA_FAIL` |
| **G1 静态** | AST 扫描导入/禁用 API（API001–API008）、生命周期（禁止 FINAL 零件作 tool、use-after-erase）、`@activate`/`@param`/端口与命名 | `STATIC_FAIL` |
| **G2 原语** | 原生最小探针矩阵（P01–P08：轴向、体积、布尔存活、椭球半轴、分色、块内实测）按 Plant 3D 版本缓存证据 | `API_FAIL` / `NATIVE_UNTESTED` |
| **G3 Manifold** | 全量去重规格 + 默认 + 分支严格模式检查（体积、六向实际 bbox、功能角色、端口、孔洞、接触、禁止静默吞错/保留旧体） | `OFFLINE_GEOMETRY_FAIL` |
| **G4 原生执行** | 默认规格 + 最小/最大/极值 + 压力等级/连接类型/分支代表规格在真实 Plant 3D 中执行 | `NATIVE_RUNTIME_FAIL` / `NATIVE_UNTESTED` |
| **G5 原生几何** | 递归遍历嵌套 `BlockTableRecord` 应用累计变换提取真实 `Solid3d`（实际体积/六向 bbox/壳体数/端口/截面），禁止用顶层 `CreatedIds.Count` 或顶层 bbox 替代 | `NATIVE_GEOMETRY_FAIL` / `NATIVE_GEOMETRY_UNVERIFIED` |
| **G6 视觉** | 真机轴测 + 正交视图/关键截面与离线同参数及源手册对照，检查主阀体/端口/悬空/形态异常 | `VISUAL_FAIL` / `REVIEW_REQUIRED` |
| **G7 发布** | 6 件套真实出图、数据哈希、分级状态报告；明确要求库时核查 `ActuatorWidth`（非 `ActuatorWidht`）/PCAT 导入放置 | `DELIVERY_FAIL` / `CATALOG_UNVERIFIED` |

> G0–G7 必须**分开输出状态**，禁止只用统一 `success=true`。仅当适用门禁与声称范围全部通过时才标 `RELEASE_PASS`。

执行步骤：
1. 从图纸和规格表确定坐标、尺寸、端口、单位与最小几何合同（见 `references/api/11_modeling_rules.md`），查下方对应分册和模板。不得编造厂家规格。
2. 保留异色零件为独立实体，分别调用 `body.setColor(ACI整数)`。不要跨颜色做 `uniteWith`，不要吞掉上色异常；需要裁切时仅构造独立临时刀具并立即 `.erase()`，绝不用保留部件作刀具。未设色的实体使用默认灰色。HLR 保持线稿。
3. 弯头先验算 `ARC3D(s, D=外径/2, R=中心线半径, A=角度)`，常规圆弯要求 R > D 参数。原点是切线交点。核对两个切点与端口外法线，禁止以圆心为原点重复平移。桥架还要核对开口方向和端面宽高。
   - **导入与 ACIS 避坑**：`SPHERE` 等扩展函数位于 `varmain.var_basic` 而非 `varmain.primitiv`，用到时必须 `from varmain.var_basic import *`；禁止 `.scaleXYZ()`/`.clone()`/`.copy()`/`.scale()`、`ELLIPSOIDSEGMENT` 的 `RX<RY` 组合、`CYLINDER` 出现 `R<=0`、`O>=R` 或极薄空心圆柱（`O>0` 且 `H<=3.5`）、`tuple(o.pointAt(...))`（真机 `Point3d`/`Vector3d` 不可迭代）；多体 `uniteWith` 优先以轴对齐实体为根体（详见 `01_primitives_and_transforms.md`、`02_csg_memory_and_introspection.md`、`11_modeling_rules.md`）。
4. 运行 `python -m plant3d_manifold.catalog.validate 路径/NAME.py` 并回归 CSV 全量去重规格，核查实体、连通、功能角色、端口及握点，完成上面的六件交付；未完成真机 G4–G6 时只能标为 `OFFLINE_PASS`。
5. 仅在用户明确要求交付元件库/等级库或发布部署时读 `references/api/10_catalog_and_spec_generation.md` 和 `references/api/12_deployment_checks.md`，并按上文第 2 节完整交付及验收。真机批测与块内实体提取参见第 08 分册，批测目录中的 `_iso.png` 是诊断截图，不能替代任何交付图。

## 一、知识库按需加载路由表

**不要一次性读完所有文件**，按当前子任务只读对应分册。

### 1. 底层 API 与语法（`references/api/`）

| 分册 | 查询内容 |
| :--- | :--- |
| `01_primitives_and_transforms.md` | 15 个原生体素与扩展体素（`BOX/CYLINDER/CONE/ARC3D/ARC3D2/TORUS/HALFSPHERE/SPHERESEGMENT/ELLIPSOIDHEAD/ELLIPSOIDSEGMENT/TORISPHERICHEAD/PYRAMID/ROUNDRECT/EXTRUSION/ROTATIONBODY`）的签名、基准点、生长轴向 |
| `02_csg_memory_and_introspection.md` | `.translate/.rotateX/Y/Z`、`.uniteWith/.subtractFrom/.intersectWith`、`.erase()` 释放铁律、种子体 `oTMP` 模式、`.parameters()/.pointAt()/.directionAt()`（**禁止 `.clone()` / `.scale()`**） |
| `03_var_basic_and_math_api.md` | `varmain/var_basic.py` 的 33 个公共造型与马鞍口迭代裁切函数、型钢/紧固件子函数（`CSTE_*`、`CNUT6_001`、`CBOLT_001`）、`aqa.math` 与 Inline 改写源码 |
| `04_reusable_components_catalog.md` | `variants.zip` 22 个子包 680+ 原厂可复用组件的功能、参数与物理含义（`CSG*/CPB*/CPT*/CPJR*/CPF*/CPV*/EQ*`） |
| `05_decorators_and_metadata.md` | `@activate/@group/@param/@enum` 语法、`varmain/custom.py` 逆序栈机理、合法 `Group` 枚举、参数类型映射、解析器死线规则 |
| `06_ports_and_interactive_grips.md` | `s.setPoint` 单/双/三端口与外法向、`Ask4Dist=True` + `s.setLinearDimension` 握点规范；**等级库没有 S0，S1 在 `EngineeringItems` 上，`PartPort` 从 S2 起，单口零件没有 `PartPort` 行** |
| `07_manifold_offline_verification.md` | `plant3d_manifold` 离线沙箱（`run_script_in_sandbox`）、`validate.validate_script` 五条判定与"悬空/焊合"口径、预览与 HLR 渲染、CSV 与 `.acat/.peqx` 元数据、`.peqx` 设备包细则 |
| `08_unattended_cad_runner.md` | 真机 AutoCAD 隔离批量验收：现有安全策略、只读模态监视、`PYBATCH_RUN`、异常堆栈回传 |
| `10_catalog_and_spec_generation.md` | **元件库 `.pcat` / 等级库 `.pspc/.pspx` 完整生成规范**：文件角色、SQLite 表与字段字典（`RepositoryDescriptor/PnPBase/EngineeringItems/Port/PartPort/PnPRowRelations`）、全员 `<Class>_PNP` 视图检查、CSV Schema（`PartNumber`+`DataSource`）、发布门禁与 2026-12-24 新增踩坑（`Nipple_PNP` 缺失、`setColor`、桥架 UP/DOWN 方向） |
| `13_p3d_cad_ext_api.md` | **`p3d_cad_ext` 纯 Python 增强造型库（35 个导出符号）**：部署位置规范、三层接口字典（`csg_core` / `primitives_ext` / `advanced_shapes`）、明亮真实工程材质 ACI 色板、`P3D_EXT_SHOWCASE` 综合案例与双端（Plant 3D + pygui）兼容性说明 |

### 2. 20 个原厂典范母版（`references/templates/`）

| 分册 | 类别与母版 |
| :--- | :--- |
| `00_templates_index.md` | 总目录与几何特征选型矩阵 |
| `01_structural_frames_and_guides.md` | 型钢支吊架框架与多向导向架（`CSGE001/CSGE002/CSGT001/CSGB012`） |
| `02_shoes_clamps_and_rollers.md` | 滑动管托、鞍座、管卡与滚轮架（`CSGB001/CSGB004/CSGC000/CSGC004/CSGR005`） |
| `03_spring_hangers_and_trunnions.md` | 弹簧吊架与假管耳轴支座（`CSGH001/CSGH002/CSGF001`） |
| `04_fittings_elbows_tees_reducers_olets.md` | 复杂管件（`CPBD/CPTS/CPTY/CPJREL/CPNO`） |
| `05_valves_and_actuators.md` | 阀门与执行机构总成（`CPVA003513+CPVX513/CPVI013000`） |
| `06_equipment_lugs_and_transitions.md` | 非标设备组件与天圆地方（`EQLUG/CSGP/CADAPT_SQ2RO`） |
