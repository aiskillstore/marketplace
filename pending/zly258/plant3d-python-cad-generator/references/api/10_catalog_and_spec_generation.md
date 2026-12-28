# 10 · 元件库（`.pcat`）与等级库（`.pspc/.pspx`）生成规范、字段字典与踩坑

> 本分册补齐"如何生成一个可用的 Plant 3D 元件库/等级库"所需的完整口径：
> 文件角色、SQLite 表与关键字段、`_PNP` 视图、CSV 规格表 Schema、发布门禁与真机踩坑。
> 代码实现以 `plant3d_manifold/catalog/store.py`、`publish.py`、`manager.py` 为准。

---

## 1. 文件角色与仓库位置

| 文件 | 角色 | 说明 |
| :--- | :--- | :--- |
| `.pcat` / `.acat` | 元件库（Catalog） | SQLite；定义零件族、尺寸、端口、几何模板（`ContentGeometryTemplate` 指向脚本名） |
| `.pspc` | 等级库（Spec） | SQLite；与元件库同构但多 `CatalogId` 列，通过 `CatalogId` + `CatalogPartFamilyId` 引用 `.pcat` |
| `.pspx` | 等级库规格包（OPC/ZIP） | 内含 `_rels/.rels` 等；关系 `PlantSpecContent` 以外部目标指向同名 `.pspc` |
| `*.manifest.json` | 库清单 | 记录 `scripts_count`、`total_spec_rows`、文件 SHA256、`catalog_spec_verification` |

**唯一源头**：仓库内全部库文件（`.pcat/.acat/.pspc/.pspx`、同名缩略图目录 `32/64/200/640`、manifest）统一放在 **`pyscripts/_libs/`**（`.gitignore` 忽略，不入 git）。
`installer/output/catalog|specs` 只是打包时的临时暂存目录，由 `Build-P3dPyPad.ps1` / `Publish-PluginExe.ps1` 从 `pyscripts/_libs/` 复制生成，**不要手工维护第二份**。

### 1.1 交付范围与命名规范（按需附加交付）

- **触发条件**：默认仅交付每件构件 6 件套（`NAME.py`、`NAME.csv`、`NAME_32.png`、`NAME_64.png`、`NAME_200.png`、`NAME_640.png`）。仅当用户**明确要求**交付元件库或等级库时，才在 6 件套之外一并生成并交付库产物；一旦明确要求，不得漏交下列任何一项：
  1. **元件库**：`<LibName>.pcat`（明确指定时可用 `.acat`）+ 同名四档缩略图目录 `<LibName>/{32,64,200,640}/<image_prefix>_<family_guid>_<size>.png`（覆盖全部 `PartFamilyId`，零孤立图）+ `<LibName>.manifest.json`；
  2. **等级库**：`<LibName>.pspc` + 标准 OPC ZIP `<LibName>.pspx`（`PK\x03\x04` 头、`_rels/.rels` 指向同名 `<LibName>.pspc`）+ `<LibName>.manifest.json`（及所引用的 `<CatalogName>.pcat` 与随库脚本 6 件套）；
  3. **命名与一致性约束**：库名 `<LibName>` 使用清晰规范的命名（禁用旧名 `ChemicalPlant170`、`P3dPyPadCustom`）；脚本主名 `NAME` 满足 `^[A-Za-z][A-Za-z0-9_]*$` 并与入口函数一致；禁用 `_iso.png`/`_hd.png` 或 `previews/` 子目录；仓库内新增脚本同步登记 `CATALOG_INDEX.csv`；
  4. **验收门禁**：交付前通过 `PRAGMA integrity_check = ok`、`validate_spec_catalog_links()`、全部 `<Class>_PNP` 视图存在性检查、`python tools/audit_libraries.py --repo .` 与 `python tools/verify_catalog.py --strict --strict-defaults`，未通过项或缺失项必须如实报告。

---

## 2. SQLite 表与字段字典

### 2.1 `RepositoryDescriptor`（库身份）

| 字段 | `.pcat` | `.pspc` | 说明 |
| :--- | :--- | :--- | :--- |
| `Name` | 必填 | 必填 | 库名；`.pspc` 的 `CatalogId` 必须等于同名 `.pcat` 的 `Name` |
| `RepositoryID` | GUID | GUID | 每个库唯一；`_stamp()` 生成 |
| `Type` | `Autodesk.ProcessPower.PartsRepository.Catalog.PipePartCatalog` | `...Specification.PipePartSpecification` | |
| `ContentType` | `Standard` | `Standard` | 必须为 `Standard` |
| `Description` | 中文说明 | 中文说明 | 建议标明"(元件库)/(等级库)" |

### 2.2 `PnPBase` 与子类物理表

- `PnPBase(PnPID, PnPClassName)`：每个零件行都有一条；`PnPClassName` 决定它在哪个子类表里也有一行。
- 子类表只有 `PnPID`（如 `Nipple(PnPID)`），部分带尺寸列（```Elbow(PnPID, Length)`、`Tee(PnPID, Length)`、`Coupling(PnPID, Length)`、`Reducer(PnPID, Length)`、`Valve(PnPID, Length, ValveAlignment, ...)`）。
- `Elbow/Tee/Cross/Coupling/Reducer` 等通过 `PnPTables`/`PnPProperties`/`PnPRowRelations` 与 `PipeRunComponent` 关联；`Port`、`PartPort` 独立计数。
- **`Valve` 表列数差异**：`.pcat` 为 **17 列**（`_VALVE_CATALOG_SQL`），`.pspc` 为 **23 列**（`_VALVE_SQL`，多 `ValveCode/Normally/Failure/EndConnections/Number/Code`）。必须按当前库 `PnPProperties` 是否有 `ValveCode` 选择对应建表 SQL，否则 Spec Editor 会隐藏整类 Valve。

### 2.3 `EngineeringItems`（核心业务行，最常查/最常错）

常用必填/关键列：

| 列 | 说明 |
| :--- | :--- |
| `PnPID` | 主键（同时写 `PnPBase` 与子类表） |
| `PartFamilyId` / `CatalogPartFamilyId` | 零件族 GUID；`.pspc` 引用的族必须在同包 `.pcat` 的 `PartFamilyId` 集合中 |
| `PartFamilyLongDesc` / `ShortDescription` | 长/短描述 |
| `PartSizeLongDesc` / `ShortDescription` | 规格描述 |
| `ItemCode` | 规格代号 |
| `ContentGeometryTemplate` | **脚本名（stem）**，必须能在 `CustomScripts` 找到同名 `.py` |
| `ContentGeometryParamDefinition` | 参数串，如 `DN=20,L=22`；**只允许数值/布尔/枚举，禁止 `STRING` 参数** |
| `ContentIsoSymbolDefinition` | ISO 符号串，如 `TYPE=PIPE,SKEY=COSW`；必须命中官方 `IsoSkeyAcadBlockMap.xml` 白名单 |
| `ContentDomain` | 多数为 `P3D` |
| `PartCategory` | `Fittings` / `Valves` / `Supports` 等；**不是** `PnPClassName` 的同义词，但 `Nipple` 等类在工厂库中也置于 `Fittings` |
| `CatalogId` | 仅 `.pspc` 有；必须等于对应 `.pcat` 的 `RepositoryDescriptor.Name` |
| `ConnectionPortCount` / `PortName` / `NominalDiameter` / `NominalUnit` / `EndType` / `EndType2` | 主端口 S1 信息（见 06 分册：没有 S0，S1 不写入 `PartPort`） |
| `PartStatus` / `Status` / `PartVersion` | 常见默认 `New` / `0` / `1` |

### 2.4 `Port` / `PartPort` / `PnPRowRelations`

- `Port`：端口拓扑行（`PnPID`, `SizeRecordId`, ...）。
- `PartPort`：零件与端口关系，**从 S2 开始**（`Part`, `Port`, `SizeRecordId`...）；单口零件没有 `PartPort`。
- `PnPRowRelations`：`RelationshipTypeName='PartPort'` 的关联行；删除模板时需同步清理，否则 `SizeRecordId` 唯一约束会阻止重新发布。
- 物理计数表 `PnPSys_PnPBase_PnPID`、`PnPSystem_RelationshipSystem_PnPID` 需随写入更新（`_IdAllocator.flush`）。

### 2.5 `<ClassName>_PNP` 视图（必查！本次踩坑根因）

Plant 3D 的 `PartRepository.SelectParts("<Class>", ...)`、Spec Editor 与规格查看器实际查询的是 **`<ClassName>_PNP` 视图**，不是直接查物理表。

- 每一个出现在 `PnPBase.PnPClassName` 的类都必须有 `<Class>_PNP` 视图（例如 `Nipple_PNP`、`Coupling_PNP`、`Elbow_PNP`、`Tee_PNP`、`Valve_PNP`、`Support_PNP` ...）。
- 视图由 `store.py::_ensure_pnp_view(con, table)` 根据 `PnPTables.BaseTable` 与 `<BaseTable>_PNP` 自动生成，例如：

```sql
-- 工厂库 Nipple_PNP 形态（以 PipeRunComponent_PNP 为基）
CREATE VIEW "Nipple_PNP" as
  select "PipeRunComponent_PNP".* from "Nipple", "PipeRunComponent_PNP"
  where "PipeRunComponent_PNP"."PnPID" = "Nipple"."PnPID";
```

- **缺视图时的典型症状**：表里有行、工具选项板也能看到零件，但 `SelectParts("Nipple")` 返回空（不抛异常），命令报"未找到 Nipple 类别零件"。
  `P3dPyPadCableTray` 就因缺 `Nipple_PNP` 与 `Coupling_PNP` 导致 `PYTRAYCONV` 两次误判。
- 检查 SQL（发布前/库校验必跑）：

```sql
-- 列出应有但缺失的 <Class>_PNP 视图
SELECT DISTINCT p.PnPClassName
FROM PnPBase p
WHERE p.PnPClassName NOT IN ('RepositoryDescriptor')
  AND NOT EXISTS (SELECT 1 FROM sqlite_master v
                  WHERE v.type='view' AND v.name = p.PnPClassName || '_PNP');
```

- 修复：`PYTHONPATH=. python -c "from plant3d_manifold.catalog.store import _ensure_pnp_view; ..."`，对每个缺失类调用 `_ensure_pnp_view(con, cls, force_recreate=True)`，然后 `PRAGMA integrity_check`。

### 2.6 `.pspx` 规格包（OPC/ZIP）

- 必须是 ZIP：`PK\x03\x04` 头，内部固定含 `_rels/.rels`、`[Content_Types].xml`、`content/branchtable.xml`、`content/PartUsePriorities.xml`、`content/SpecNotes.xml`、`content/SpecSheetSettings.xml`。
- `_rels/.rels` 中 `PlantSpecContent` 关系必须指向同名 `.pspc`：
  `<Relationship Type="Plant/Specification/Data" Target="<name>.pspc" TargetMode="External" Id="PlantSpecContent" />`
- **不要用 SQLite 文件头规则去校验 `.pspx`**；插件优先读取 `.pspx`，仅在全部目录都没有可用 `.pspx` 时才回退 `.pspc`。

---

## 3. CSV 规格表 Schema（与库同源）

所有 `pyscripts/custom_scripts/<分类>/<stem>.csv` 必须满足 `tools/verify_catalog.py --strict --strict-defaults`：

- **UTF-8 无 BOM**（`EF BB BF` 会被判错）
- **首列固定 `PartNumber`**（旧写法 `预设名` 已废弃；`model.py`/`PresetReader` 仍兼容读取，但门禁按新规范）
- **必须存在 `DataSource` 列**（每行有非空值；单行白名单表需含 `工程参考（单规格）`）
- 其余列名与 `@param` 参数名逐一对应；`DN` 递增、`D > 0`、无 `D_FL < D` 倒挂、首行与 `def` 默认值一致
- 新增库（SHXI、电缆桥架、PE/FRP）也必须遵守同一规范；根 `CATALOG_INDEX.csv` 必须逐脚本登记（`ScriptFile/CatalogCSV/Plant3DGroup/Ports/SpecRows` 全部与磁盘一致）

---

## 4. 发布/校验门禁（必须全部通过）

```bash
python tools/verify_catalog.py --strict --strict-defaults     # 0 errors / 0 warnings
python -m pytest -q                                           # 全量回归
```

发布前额外核对：

1. 逐库 `PRAGMA integrity_check = ok`；
2. `validate_spec_catalog_links()`：`.pspc` 中每个 `CatalogId` 在同包有同名 `.pcat`，且 `CatalogPartFamilyId` 全部可在对应 `.pcat` 的 `PartFamilyId` 命中；
3. 所有 `PnPBase` 类都有 `<Class>_PNP` 视图（见 §2.5 SQL）；
4. `.pspc` 的 `CatalogId` 全量统一，不存在旧库名（`ChemicalPlant170`、`P3dPyPadCustom`）；
5. 副本一致：`pyscripts/_libs/` 同步到 `CPak Common`（2019/2026）、`%LOCALAPPDATA%\P3dPyPad\catalog|specs`、插件 Bundle 与项目 `等级库工作表`；
6. 真机验证：`CREATE NEW COMPONENT` 列表、Spec Editor 打开、工具选项板显示、`PYTRAYCONV` 等入口命令能按类查询到零件。

---

## 5. 真机发布踩坑清单（含 2026-12-24 新增）

| 症状 | 根因 | 正确写法 |
| :--- | :--- | :--- |
| `PYTRAYCONV` 报未找到 Nipple（表里明明有 30 行） | 缺 `Nipple_PNP`（及 `Coupling_PNP`）视图，`SelectParts` 静默返回空 | §2.5 全类补齐 `<Class>_PNP` 并跑检查 SQL |
| 打开 `.pspx` 报 `PartRepositoryException: 储存库不存在` | 把 `.pspx` 当 SQLite 校验/跳过，回退去开 `.pspc` | `.pspx` 按 ZIP 头校验并优先打开；`.pspc` 才按 SQLite 头校验 |
| 等级库查到 0 字节文件、命令报类别空 | 多副本同步中断或旧残留覆盖 | 同步后核对文件大小/头；`IsUsableSpecFile` 跳过 0 字节与坏头 |
| Spec Editor 整类阀门消失 / 工具面板只剩 Pipe | 缺 `Valve_PNP`/`Support_PNP` 视图，或 donor 为无 `Valve` 表模板 | 新库从公制标准模板构建；建表后 `_ensure_pnp_view`；`validate_spec_catalog_links` |
| `.pcat` 打开后 Valve 族全部隐藏 | `.pcat` 误用 23 列 `Valve` 表（应与 `PnPProperties` 的 17 列一致） | `_ensure_chain` 按 `_pnp_properties` 选择 17/23 列 SQL |
| 自建库加 `STRING` 参数后 Spec Editor 崩溃 | 把 `ID=STRING` 写成裸标识符进 `ContentGeometryParamDefinition` | `_build_size` 跳过 `STRING`，只保留函数默认值 |
| 零件点击后尺寸特性全空 | `CatalogId` 仍指旧单库 / 缺同名 `.pcat` / `CatalogPartFamilyId` 断链 | 拆库后用 `validate_spec_catalog_links()` 做阻断门禁 |
| `verify_catalog` 报 CSV Schema/BOM/索引漏登 | 新库沿用旧 `预设名` 列或带 BOM、未登记根索引 | 统一 `PartNumber` + `DataSource`、UTF-8 无 BOM、补根 `CATALOG_INDEX.csv`（384/384） |
| 垂直弯通"上弯"实际朝下 | 脚本几何与端口把 UP/DOWN 写反；`UP` 变体必须 +Z、`DOWN` 变体 -Z | 每个 UP/DOWN 变体执行后校验 bbox Z 符号与 2 号端口 Z 分量；桥架同系列 TEE/CROSS 需同样审计 |
| 清单里库里字体/端口说法矛盾 | Tooltip 描述与实际几何一起复制错位 | 变体命名、Tooltip、端口方向、包围盒四者一致性自查 |
| 升级后重新部署又把旧库/旧脚本带回 | 多副本只改了一处、或发布包未重打 | 改 `pyscripts/_libs` 唯一源头；重打安装包；同步所有运行时副本并逐副本比对 |
---

## 6. `_libs` 唯一源头清理、重建与严格审计（`rebuild_libraries.py` / `audit_libraries.py`）

### 6.1 唯一源头与部署源优先级
- `pyscripts/_libs/` 是全部 `.pcat/.acat/.pspc/.pspx` 与同名缩略图目录的**唯一真源**（不进 git，二进制在本地生成后随安装包分发）。
- C# `OneClickDeployService` 的 `ResolveCatalogSourceDir` / `ResolveSpecSourceDir` **优先读取 `<srcScripts>/_libs`**（安装后为 `%LOCALAPPDATA%\P3dPyPad\pyscripts\_libs`），其次才回退到 `%LOCALAPPDATA%\P3dPyPad\catalog|specs`、Bundle 目录与同级目录。
- 一键部署（`PYDEPLOY`）自动复制源目录下全部 `.pcat/.acat`、全部同名缩略图目录（含带空格目录名如 `P3dPyPad Pipes and Fittings Catalog/`）、全部 `.pspc/.pspx` 到 `CPak Common` 与当前项目 `Spec Sheets` 并自动挂载；所有写入文件与缩略图子目录均登记到 `DeploySnapshotStore` 以支持 `PYROLLBACK` 完整回滚。

### 6.2 重建与审计命令
```bash
# 1. 只读规划（默认 dry-run，不修改 _libs）
python tools/rebuild_libraries.py --repo . --plant "C:/AutoCAD Plant 3D 2026 Content"

# 2. 实际重建：先备份现有 _libs 到 .tmp/gemini_libs/backup_<时间戳>/，再重建并输出 rebuild_report.json
python tools/rebuild_libraries.py --repo . --plant "C:/AutoCAD Plant 3D 2026 Content" --apply

# 3. 严格审计：0 错误才退出 0，输出 .tmp/gemini_libs/audit_report.json
python tools/audit_libraries.py --repo .
```

### 6.3 强制规范与旧格式禁令
1. **标准类型与 Schema**：`.pcat` 的 `RepositoryDescriptor.Type` 必须为 `Autodesk.ProcessPower.PartsRepository.Catalog.PipePartCatalog`，`.pspc` 必须为 `Autodesk.ProcessPower.PartsRepository.Specification.PipePartSpecification`，`ContentType` 统一为 `Standard`；禁止旧格式 `Catalog/Spec + Piping`（如旧 YOULI 库）。
2. **禁止旧 CatalogId / 旧模板 / 空模板行**：禁止出现 `ChemicalPlant170`、`P3dPyPadCustom`、`CustomParts Metric Catalog`、`CPP`、`CPMGP` 或空 `ContentGeometryTemplate` 行（例如旧 YOULI 库中的 21 行无脚本螺栓）。
3. **跨库链接与 `_PNP` 视图**：`.pspc` 的 `CatalogId` 必须命中同包 `.pcat` 的 `RepositoryDescriptor.Name`，`CatalogPartFamilyId` 必须命中该 `.pcat` 的 `PartFamilyId`；`PnPBase` 中每个 `PnPClassName` 均须存在 `<Class>_PNP` 视图。
4. **标准 OPC ZIP `.pspx`**：全部 `.pspx` 必须是合法 OPC ZIP（禁止旧纯文本 XML），包含 `_rels/.rels` 且指向同名 `.pspc`。
5. **四档缩略图命名与零孤立图**：每个 `.pcat` 均须有同名目录 `<catalog_stem>/{32,64,200,640}/<image_prefix>_<family_guid>_<size>.png`（取自脚本四档图），覆盖该库全部 `PartFamilyId` 且 0 孤立图；待替换或多余旧图先移入备份目录。
6. **无 DN 豁免清单**：仅 `SHXI_CV`、`SHXI_FL`、`SHXI_FLT` 允许 `NominalDiameter <= 0`；其余脚本的 Port 1/2+ 必须具有正值通径。
7. **GF / Hershey 保护**：`rebuild_libraries.py` 不修改/不破坏 GF 与 Hershey 库，由 `audit_libraries.py` 统一校验（`GF_BallValve_Pneumatic_PPA` 为已知单行白名单豁免）。

### 6.4 2026-12-28 新增踩坑：Nozzle / ManHandWay 与商业库元数据完整性
1. **人孔/手孔归属 `NOZZLE Catalog.acat`**：设备人孔/手孔（如 `HG/T 21515~21535-2005`）必须按 `Group="Nozzle"`、`PnPClassName="Nozzle"`、`chain=["PipeRunComponent", "Nozzle"]`、`PartSubType="ManHandWay"`、`EndType="BV"`、`PartCategory=None`、`ContentIsoSymbolDefinition=NULL`、`ConnectionPortCount=1` 发布；**严禁**写成 `Group="Support"` 或填 `TYPE=SUPPORT,SKEY=SKID`。原厂设备管嘴固定读 `CPak Common\NOZZLE Catalog.acat`（`ContentType='Equipment'`），项目常规 `.pspc` 等级库没有 `Nozzle` 表（如需独立 `.pspc` 供规格查看器测试，必须以 `NOZZLE Catalog.acat` 作为 `schema_donor` 以具备 `Nozzle` 表与 `Nozzle_PNP` 视图）。
2. **独立执行机构（`ACTUATOR_*`，`DN=0, OD=0`）**：若受库结构限制暂存于 `Valve` 表，须显式写 `PressureClass='N/A'` 与 `ComponentDesignation='ACTUATOR'`，避免与带通径阀门混淆或留空导致属性/BOM 缺失。
3. **非紧固件元数据非空门禁**：建库/审计时必须核查非 `BoltSet` / `Gasket` 行的 `CompatibleStandard`、`DesignStd`、`PressureClass` 与 `MatchingPipeOd` 全部非空（已实测踩坑：`P3dPyPadGF` 全量缺标准、`HG21526_2005` 缺 `MatchingPipeOd`、`P3dPyPadValves` 41 条执行机构缺 `PressureClass`）。

---

## 7. Plant 3D 2026 真机连接、紧固件与插件 API 避坑（2026-12-25 增补）

| 症状 | 根因 | 规范做法 |
| :--- | :--- | :--- |
| 插入 `Valve` 提示 `Missing ActuatorWidht or ActuatorHeight. Calculated the two values.`（官方拼写即 `Widht`） | `Valve` 表 `ActuatorHeight` / `ActuatorWidth` / `Length` 为 `NULL` 或 `<= 0`（或缺少 `ActuatorType` / `OperatorType`）；另注：`Instrument` 表原生不含此两列，Plant 3D 对在线仪表插入仍可能打印此提示，属于原厂行为 | 所有 `Valve` 族入库时必须调用 `store.derive_valve_actuator_fields` / `backfill_valve_actuator_fields` 写入正值 `Length`、`ActuatorHeight`、`ActuatorWidth`（mm）及非空 `ActuatorType`/`OperatorType`，并确认 `Valve_PNP` 视图包含上述列；`audit_libraries.py` 强校验 `bad_dim == 0` |
| `无法连接零件：配置文件中没有为端点类型 FL 和 BW 定义连接` | `DefaultConnectorsConfig.xml` 不含 `BW`/`EF`/`PE`/`THD`/`CL`；或旧图纸 `*.dwg` 中保留了修改前插入的旧 `BW` 管件；或 `CustomScripts` 下残留旧目录导致 `variants.map` 指向旧脚本 | `model.py` 统一归一化 `BW/EF → BV`、`PE → PL`、`THD → THDF`、`CL → TC`；重测时须清理 `CustomScripts` 下历史重复目录（如旧 `p3d_gf`/`p3d_shxi`）并重跑 `PLANTREGISTERCUSTOMSCRIPTS`，并在新建图纸或重插零件后验证 |
| `Flanged` / `Lug` / `Wafer*` 连接报找不到 `Gasket` 或 `BoltSet`（含 `Facing Is Null`） | `.pspc` 等级库未补齐与 `FL`/`LFL`/`WF`/`LUG` 端口 `(NominalDiameter, PressureClass, Facing)` 一一匹配的 `Gasket` 与 `BoltSet(IsLugSet=0/1)` | 等级库收尾阶段必须调用 `store.seed_flange_fasteners(con, spec_name, is_spec=True)`：用 SQLite `IS` 比较可空列 `PressureClass`/`Facing`（保留 SQL `NULL`），`Gasket` 使用 `PartCategory='Fasteners'`、`EndType='Undefined_ET'`、`ContentGeometryTemplate='CPMGP'` 且补齐同口径 `S2` 端口；`BoltSet` 同时写入 `IsLugSet=0` 与 `IsLugSet=1`（无 `PartPort` 行） |
| 承插/对夹/支耳管件或阀门出现 `S1=SW, S2=BV` 或 `S1=WF, S2=FL` 混端 | CSV 仅填 `EndType` 留空 `EndType2` 时，旧 `_end_type` 错误回退到类别默认端型 `spec["end"]`（如 `BV`/`FL`） | `_end_type` 留空时必须继承主端口 `S1.EndType`；仅在 CSV 显式填写 `EndType2..4` 时才允许异端 |
| 法兰/垫片/蝶阀出现 `S1.ND=15, S2.ND=65` 或 `S1.ND=50, S2.ND=125` | 把螺栓圆直径/环径参数 `D2` 误当作副端口 `S2` 外径及公称通径 | `Flange`/`BlindFlange`/`Gasket` 以及含 `N+DH`、`N_BOLT+D_BOLT` 或 `D1+D2+D3` 的等径件忽略 `D2` 作为端口径，统一继承 `S1.NominalDiameter` 与 `S1.MatchingPipeOd`；桥架 `CT_*` 等径件同理严禁把 `S1.MatchingPipeOd` 写入 `S2.NominalDiameter` |
| 自动布管 `PLANTPIPEADD` 在弯头处插入多余短管或无法起管 | 等级库缺 `Pipe` 行、或 `Pipe` 设了 `UseFixedLength=1`/`Length>0`、`ComponentDesignation='Custom'`、或 `Elbow` 缺 `PathAngle`/`CurveRadius` | 需要独立布管的等级库必须含变长 `Pipe`（`Length=0, UseFixedLength=0`, 非 `Custom`），端型与管件一致（如桥架统一 `BV`）；所有 `Elbow` 必填正值 `PathAngle`（度）与 `CurveRadius`（mm），对称弯通优先排在 `.pspx` `content/PartUsePriorities.xml` 前列 |
| AutoCAD Plant 3D 2026 (.NET 8) 插件调用 `PartSizeProperties.PropValue("...")` 直接闪退（`AccessViolationException`） | 原生 `AcPpValue.{ctor}` 拷贝构造在 .NET 8 下触发不可捕获 AV | 禁止调用 `PartSizeProperties.PropValue(string)`；属性查询优先走 `DataLinksManager.GetProperties` 纯托管接口，模板/类识别回退强类型 CLR 属性（如 `Name`、`SymbolId` 块名、`GetObjectClassname`） |
| 反射调用 `ConnectionManager.Disconnect(Pair, Pair)` 静默不生效 | `PnP3dObjectsMgd.dll` 中 `ConnectionManager.Disconnect` 实际仅有 `Disconnect(ObjectId, ObjectId)` 重载，无 `Pair` 重载 | 断连必须调用 `Disconnect(ObjectId part1ObjId, ObjectId part2ObjId)`；`NonSpecPart` 新增属性必须使用 `AddPropValue(name, value)` 而非 `SetPropValue` |
| 仪表/阀门渲染成两枚尖对尖默认圆锥且功能异常 | `CustomScripts` 存在同名旧副本（如 `p3d_gf\` 与 `p3d_gf_hershey\` 并存、`p3d_shxi\` 与 `p3d_shxi_lok\` 并存），`variants.map` 指向旧副本或旧脚本参数默认值不对齐 | 保持 `CustomScripts` 下每个脚本主名全盘唯一（禁止多目录同名），修改目录映射后清理旧目录并重新执行 `PLANTREGISTERCUSTOMSCRIPTS` |
