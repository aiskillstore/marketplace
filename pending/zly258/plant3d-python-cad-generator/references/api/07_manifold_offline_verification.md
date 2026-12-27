# 07 · `plant3d_manifold` 离线核验链路（沙箱 / 判定 / 出图 / 打包）

本分册是**判定口径的唯一权威**。`skills/` 里的规范、模板、铁律都按这里的实现口径写；
文档与代码冲突时，以 `plant3d_manifold/` 的源码为准。

### 预览异常排查

- 先用同一规格对比拖动、静止和离屏着色图。仅拖动时出现明暗条纹，检查快速模式和法线缓存。轮廓平滑但内部有折纹，检查三角面角点法线和锐边分组。
- 若放大后外轮廓呈多边形，检查 `core/manifold_backend.py` 的 `adaptive_segments` 及具体造型函数的分段数。渲染器平滑法线无法修复轮廓。修改分段后复核外径、体积、孔及布尔结果。
- 用 `python -m pytest tests/test_smooth_normals.py tests/test_gui_and_render.py tests/test_primitives_geometry.py -q` 回归。发布前仍需在目标 Plant 3D 版本核验关键规格、端口和握点。

适用范围：**不需要 AutoCAD**。装了 `manifold3d` + `numpy` + `Pillow` 就能跑几何与校验；
装了 `PySide6` 才能跑 GUI（`main.py` 的界面）。

```
plant3d_manifold/
├── primitives/      原生体素 + var_basic 子函数（与 Plant 3D 对齐的语义层）
├── core/            ManifoldBody（链式 API）、ManifoldSession（端口/握点/尺寸）、布尔与有效性判定
├── runner/sandbox.py 脱离 AutoCAD 执行脚本（py2.7 兼容垫片）
├── catalog/model.py  脚本元数据解析（@activate/@group/@param、CSV、域分类）
├── catalog/validate.py 发布判定
├── catalog/preview.py  外形图 / 轴测标注图渲染
├── catalog/publish.py  .acat / .peqx 打包
└── renderer/        离屏查看器、HLR、多视图合成
```


---

## 一、沙箱执行

```python
from plant3d_manifold.runner.sandbox import run_script_in_sandbox

session, entry_name, shapes = run_script_in_sandbox(path, kwargs=None)
#   kwargs：覆盖脚本默认值的参数字典，如 {"D": 168.3, "H": 1200.0}
```

- 返回的 `shapes` 是 `ManifoldBody` 列表（不是裸 `TopoDS_Shape`）。取裸形状：`body.shape` 或 `session.get_final_shapes()`。
- 沙箱会做三件兼容处理，所以**同一份脚本能同时跑在 Plant 3D（Python 2.7）和这里的 Python 3**：
  1. `reload(sys)` / `sys.setdefaultencoding('utf-8')` 被安全改写为 no-op；
  2. `varmain.primitiv` / `varmain.custom` / `varmain.var_basic` / `varmain.divsub.*` / `aqa.math` / `pyvariant` 提供同名模块；
  3. `@activate` / `@group` / `@param` / `@enum` 的逆序栈语义被复刻，所以装饰器顺序与空行规则照旧生效。
- 脚本里出现未实现的系统模块时会抛 `ImportError`——这是**脚本依赖了本机没有的原厂子模块**的信号，不是几何错误。

`ManifoldSession` 上可直接读的核验数据：

| 属性 | 内容 |
| :--- | :--- |
| `session.ports` | `[{"point": (x,y,z), "dir": (x,y,z)}, ...]`，来自 `s.setPoint` |
| `session.grips` | `[{"name", "pt1", "pt2", "ext_dir"?, "style"?}, ...]`，来自 `s.setLinearDimension` |
| `session.get_final_shapes()` | 合并共面后的最终实体（已做 `ShapeUpgrade_UnifySameDomain`，且**只在结果有效时**才采用） |

---

## 二、发布判定 `catalog/validate.py`

```bash
python -m plant3d_manifold.catalog.validate <脚本或目录> [--params D=168.3 H=1200] [--json]
```

```python
from plant3d_manifold.catalog import validate
result = validate.validate_script(path)      # dict
result["ok"]        # bool：issues 为空才为 True
result["issues"]    # 致命问题（必须修）
result["warnings"]  # 提示（允许通过）
result["solids"]    # 实体个数
result["ports"]     # 端口个数
result["bbox"]      # [xmin, ymin, zmin, xmax, ymax, zmax]
result["entry"]     # 入口函数名
```

判定顺序（任一条不过即 `ok=False`，后面的检查不再有意义）：

| # | 判定 | 口径 | 不合格文案 |
| :--- | :--- | :--- | :--- |
| 1 | 可发布 | `model.inspect_script` 不报错、没有 `skip_reason`（最常见原因：**缺同名 CSV**、缺 `@activate`、缺 `Group`） | `不可发布：没有同名 CSV` |
| 2 | 能跑 | 沙箱不抛异常 | `运行失败：…` |
| 3 | 有实体 | `shapes` 非空、实体里至少 1 个 `TopoDS_SOLID` | `没有产出任何实体` / `实体里没有有效的 SOLID` |
| 4 | **无悬空** | 多实体时按包围盒间距判定：任一实体与其余**全部**实体间距 `> FLOATING_GAP(2.0 mm)` → 悬空（issue）；全部 `≤ 2 mm` → 相切焊合（warning） | `有 N 个实体悬空（与其余实体间距 > 2.0 mm…）` |
| 5 | 有端口 | `s.setPoint` 至少 1 个。这是几何端口，**不是** `PartPort` 行数；S1 不进 `PartPort`，见 `06_ports_and_interactive_grips.md` §2.0 | `没有注册端口（s.setPoint），Plant 3D 里接不上管道` |
| 6 | 包围盒可用 | 非空、有限、三个方向厚度 `> 0` | `包围盒为空` / `包围盒…退化（厚度为 0）` |
| 7 | 端口位置 | 管件/阀门/仪表：端口点必须在包围盒内（容差 `PORT_TOLERANCE = 1.0 mm`）；支吊架：只校验"别超过包围盒对角线" | `端口 N 在 (…) 落在包围盒…之外` |

> **不要用"实体数 = 1"当判据**。Manifold 会把面贴面件融成单壳，但纯边相切/零厚度接触仍可能
> 保留多壳（螺母端面贴钢板、衬板与管壁相切都属此类），这类焊合件外形正确，只出 warning。
> 真正的缺陷是**间距 > 2 mm 的悬空**。

---

## 三、外形与标注出图 `catalog/preview.py`

```bash
# 命令行
python -m plant3d_manifold --render-preview <脚本>
# stdout 输出 JSON：{"ok": true, "paths": {"640": "...", "200": "...", ...}}
```

```python
from plant3d_manifold.catalog import preview
from plant3d_manifold.catalog.model import inspect_script, needs_dimension_annotation

display = preview.open_offscreen_display()                  # 离屏 OpenGl 上下文
job = inspect_script(script_path)
paths = preview.render_custom_script_previews(               # 4 档: 640 HLR 标注 + 32/64/200 着色带边线
    display, shapes, out_dir, stem,
    session=session, params_meta=params_meta, call_values=call_values,
    annotate=True)
preview.render_exact_hlr_family_pngs(                        # 精确消隐线（HLRBRep_Algo）
    shapes, {1200: os.path.join(out_dir, stem + "_dim.png")},
    session=session, params_meta=params_meta, call_values=call_values)
preview.close_display(display)
```

| 输出 | 内容 | 用途 |
| :--- | :--- | :--- |
| `<stem>_640.png` | **640×640 HLR 消隐线 + 参数名标注**（白底黑线，2× 超采样） | 发布主图 / 尺寸核对 |
| `<stem>_200.png` | 200×200 **着色带边线**（白底、按实体 ACI 着色、未指定时灰面、黑边、RGB 无 alpha） | 元件库缩略图 |
| `<stem>_64.png` / `<stem>_32.png` | 64 / 32 着色带边线缩略图 | 发布缩略图 |

**四档命名是硬规范**：与脚本同目录、后缀就是尺寸（`_32/_64/_200/_640`），固定 4 张；
`_640` 是 HLR 标注图，`_32/_64/_200` 是着色带边线；**禁止**旧命名 `_iso.png` / `_hd.png`，**禁止** `previews/` 子目录；
全部 RGB（无透明）、2× 超采样 + LANCZOS（无锯齿）。批量/单张出图都走 `render_custom_script_previews(..., annotate=True)`。

**标注来源**（决定"标注完不完整"）：

1. 脚本自己注册的 `s.setLinearDimension(name, pt1, pt2)` —— 优先级最高，标签就是参数名；
2. 若没有注册 `D`/`D_VESSEL`/`D_CASE`，自动在 0 号端口处补一个管径尺寸；
3. 不再按包围盒合成 `总长`/`总宽`/`总高` 等概括尺寸；没有真实参数注册时不补标注。

`params_meta` / `call_values` 传 `model.inspect_script(path)` 的 `params_meta` 与 `sizes[0]["call"]`；
标注标签只显示真实参数名，不显示具体数值。**文字字体中文优先**（微软雅黑/黑体/宋体），
Arial 没有中文字形会把中文标签渲染成方框。

### 离屏出图检查

单件和批量统一使用项目软件渲染器。交付工具会校验四档像素、渲染模式和 640 的标注数量。仍须目视检查标注位置和遮挡。独立环境缺少项目渲染器时报告缺项，禁止以普通着色图代替消隐图。

---

## 四、CSV 尺寸表与元数据解析 `catalog/model.py`

```python
from plant3d_manifold.catalog.model import inspect_script
job = inspect_script(path)
```

关键字段：

| 字段 | 说明 |
| :--- | :--- |
| `stem` / `group` / `domain` | 脚本名、`@activate(Group=)`、域（`piping` / `support` / `instrumentation` / `equipment`） |
| `tooltip_short` / `tooltip_long` | `@activate` 里的短名与长描述（**peqx 的 DisplayName 取这里**） |
| `ports` / `length_unit` / `first_port_endtypes` | 端口数、单位、首端口端部类型 |
| `params` / `params_meta` | 参数表与带 `tooltip`/`tooltip_long`/`ask4dist`/`group` 的元数据，供属性面板与 `s.setLinearDimension` 对齐 |
| `sizes` | CSV 规格行：`[{"name": "DN100_…", "call": {...}}, ...]` |
| `csv_path` / `skip_reason` | 同名 CSV 路径；缺 CSV 时 `skip_reason` 为 `没有同名 CSV` |

**同名 CSV 规范**：`<脚本名>.csv`，UTF-8（无 BOM），首行表头，**首列固定 `预设名`**，
其余列名与脚本参数名逐一对应；额外列（如 `DN`）会被当作透传参数，脚本用 `**kw` 吞掉即可。

### IsoSymbol / SKEY 白名单与端型后缀（源自 `88d54c5` & `model.py::normalize_iso_symbol`）

- **操作顺序**：**先查 Plant 3D 2026 官方 `IsoSkeyAcadBlockMap.xml`**（本仓库同步维护在 `model.py` 的 `_OFFICIAL_EXACT_SKEYS` 与 `_OFFICIAL_PREFIX2_SKEYS`）→ 确定合法 `TYPE` 与类别前缀 → 按端型拼两字母后缀 → 交由 `normalize_iso_symbol(pnp_class, iso, skey, stem, end_type)` 归一化。不在白名单中的 SKEY 在 ISO 轴测图中一律渲染为通用方块。
- **端型后缀映射（`_END_TO_SKEY_SUFFIX`）**：`BV / BW / PL → BW`、`SW → SW`、`TH / THDM / THDF / SC → SC`、`FL / WF → FL`、`CL / GR → CL`（未命中默认 `BW`）。
- **白名单构成**：
  - **精确 SKEY（无通配）**：`KABW/KASC/KASW/KAGL/KAPF/KACL/KAGF`、`WTBW/SKSW`、`FLWN/FLSO/FLSW/FLBL/FLSE/FLSC/FLCL/FLFL/FLGM`、`GASK`、`COSC`、`OP/PR/PL/SB`、`IDFL/ITFL`、`SUPP/01HG/ANCH/GUID/SPRG/CLVT/CLMP/DUCK/HANG/SKID/PSIG` 等；
  - **两字母前缀通配（4 字符 `XX??`）**：`EL/EB/ER/PB/BE/MI/EU/BU`、`TE/TY/BT/CR`、`RC/RE/CS/RB`、`CO/UN/LA/NI/TH`、`FI/FA/TI/EX`、`V3/V4/AV/VB/VY/CK/VC/VD/VT/VV/CV/VS/VG/VN/VP/VR/RV`、`ID/II` 等；
  - **历史错误与杜撰黑名单（必出通用方块）**：`TYPE=BEND,SKEY=BEBW`（用于弯头，应为 `TYPE=ELBOW,SKEY=ELBW`）、`TYPE=REDUCER-CONCENTRIC,SKEY=REBW`（应为 `SKEY=RCBW`）、`TYPE=CAP,SKEY=CPBW`（应为 `SKEY=KABW`）、`TYPE=INSTRUMENT,SKEY=INST`（应为 `SKEY=IIFL` 等），以及杜撰 SKEY `INST/SPCL/WOBW/CPSW/FLLJ/FLTH/PLTH/ACTU`。

| 构件类别 | 合法 `TYPE` | 合法 `SKEY`（`<端>` 取上表后缀） | 关键归一化规则与易错点 |
| :--- | :--- | :--- | :--- |
| 弯头 / 弯管 | `ELBOW` / `BEND` | `EL<端>`、`ER<端>`（变径）、`EU<端>`（180°）、`MI<端>`（虾米腰）；仅 `BEND_*` 用 `TYPE=BEND,SKEY=BE<端>` | 弯头不得误写 `TYPE=BEND,SKEY=BEBW` |
| 三通 / 四通 | `TEE` / `CROSS` | `TE<端>` / `CR<端>` | 随端型自动补 `BW/SW/SC/FL` |
| 大小头 / 异径短节 | `REDUCER-CONCENTRIC` / `REDUCER-ECCENTRIC` | 同心 `RC<端>`、偏心 `RE<端>`、异径短节 `CS<端>` | 同心大小头禁止写 `REBW` |
| 管帽 / 丝堵 / 翻边 | `CAP` / `PLUG` / `FLANGE` | 管帽 `KABW/KASW/KASC/KACL`；丝堵 `TYPE=PLUG,SKEY=PL`；翻边短节 `TYPE=FLANGE,SKEY=FLSE` | 管帽禁止写 `CPBW`；丝堵禁止写 `PLTH` |
| 法兰 | `FLANGE` | `FLWN`（对焊）、`FLSO`（平焊）、`FLSW`（承插）、`FLSE`（松套/翻边）、`FLSC`（螺纹）、`FLCL`（卡箍） | 禁止杜撰 `FLLJ` / `FLTH` |
| 盲板 | `FLANGE-BLIND` | `FLBL`；8 字盲板（`SPECTACLE`/`FIG8`）用 `SB` | `TYPE` 必须为 `FLANGE-BLIND` |
| 支管座（Olet） | `OLET` | `WTBW`、`SKSW`、`THSC`；斜支管座 `LA<端>`、短节支管座 `NI<端>` | 禁止杜撰 `WOBW/EOBW/NOBW/SWBW/BOST` |
| 管箍 / 活接头 / 沟槽卡箍 | `COUPLING` / `CLAMP` | 管箍 `CO<端>`（螺纹 `COSC`）、活接头 `UN<端>`；沟槽卡箍 `TYPE=CLAMP,SKEY=CLMP` | 禁止杜撰 `CPSW` |
| 垫片 | `GASKET` | `GASK` | 严禁挂在 `TYPE=FLANGE` 下 |
| 螺栓组 | `BOLT` | **无 `SKEY`**（仅 `TYPE=BOLT`） | 不可误把含 `BOLT` 的支吊架归入此类 |
| 支吊架 | `SUPPORT` | `SPRG`（弹簧）、`HANG`（吊架）、`GUID`（导向）、`ANCH`（固定/限位/`UBOLT`/`CLAMP`）、`DUCK`（耳轴/假管腿）、`SKID`（默认滑动管托） | **必须优先独立分类**：防止 `UBOLT` 因含 `BOLT` 字样被误判成紧固件 |
| 仪表 / 在线特殊件 / 阀门 | `INSTRUMENT` / `INSTRUMENT-DIAL` / `FILTER` / `TRAP` / `MISC-COMPONENT` / `VALVE` | 在线仪表 `II<端>`、表盘/变送器 `IDFL`/`IDSC`；过滤器 `FI<端>`、疏水阀 `TI<端>`、膨胀节 `EX<端>`、孔板 `OP`、爆破片 `PR`；阀门 `VY/VC/VB/VD/VN/VG/VT/V3/V4/RV/VV` + `<端>` | 禁止写 `INST`/`SPCL`/`ACTU`；执行机构归 `TYPE=VALVE,SKEY=VVFL` |

### CSV 与等级库数据完整性体检（源自 `6d03db4` / `1675977` / `e98c65b` / `72fb1ff` / `88d54c5`）

发布前逐项核对以下 6 项，避免“脚本能跑但入库/出图数据残缺”：

| # | 检查项 | 判定标准 / 执行口径 | 缺失后果 |
| :--- | :--- | :--- | :--- |
| 1 | **列名对齐脚本参数** | 首列固定 **`PartNumber`** 且必须有 **`DataSource`** 列（UTF-8 无 BOM）；所有必填 `@param`（`LENGTH/LENGTH0/ANGLE/INT/BOOL/ENUM`）均在表头存在；额外元数据列靠脚本 `**kw` 透传 | `inspect_script` 拒发（`CSV 缺少参数: ...`），或 `verify_catalog --strict` 报 `[2-Schema]` / `[2-BOM]` |
| 2 | **逐列非空率与首行默认** | 每个必填参数列非空率 100%（禁止整列空白）；首行默认预设与脚本 `def` 默认值一致 | 单行空值被 `_build_size` 抛 `参数 X 为空` 跳过；整列空白或退化使所有规格行落回同一硬编码默认 |
| 3 | **表头合法与尺寸单调** | 通过 `_validate_csv_table`：无空列名、无重复列、`DN` 递增、`D > 0` 且无 `D_FL < D` 尺寸倒挂 | 写盘校验报错，或生成法兰/管体尺寸倒挂穿模 |
| 4 | **边界行与基准端口回归** | 首行、末行、最小与最大边界行均能生成有效实体；设备脚本不可 `Ports="0"` 且至少注册 1 个 `s.setPoint`（`72fb1ff` 补齐 5 个设备基准端口） | 极端管径退化崩溃，或设备因 0 端口在发布/接管时失败 |
| 5 | **`varmain` / `math` 导入完整** | 调用六角螺母/型钢/数学函数时显式导入 `from varmain.divsub.cnut6_001 import *`、`cste_l`、`cste_u`、`import math`（`e98c65b` 修复 7 个脚本） | `PLANTREGISTERCUSTOMSCRIPTS` 注册或沙箱执行直接报 `NameError` |
| 6 | **donor 表与全员 `_PNP` 视图存在性** | 新建 `.pspc` 优先从公制标准模板构建；**`PnPBase.PnPClassName` 中每一个类**（含 `Valve`/`Support`/`Nipple`/`Coupling`/`Elbow`/`Tee`/`Cross`/`Reducer`/`Pipe`）都必须存在对应 `<Class>_PNP` 视图，缺失时调 `_ensure_pnp_view(con, cls, force_recreate=True)` 补齐；并用 `validate_spec_catalog_links()` 核对 `CatalogId`/`CatalogPartFamilyId` | 缺视图时 Spec Editor 报 `no such table`、整类零件不显示；更隐蔽的是 `PartRepository.SelectParts("<Class>")` **静默返回空**（不抛异常），表里有行也查不到（如 `P3dPyPadCableTray` 缺 `Nipple_PNP`/`Coupling_PNP` 导致 `PYTRAYCONV` 报"未找到 Nipple"） |

---

## 五、打包：`.acat`（构件）与 `.peqx`（设备）

```python
from plant3d_manifold.catalog.publish import publish_scripts
publish_scripts(paths, content_dir=…, validate=True, auto_generate_sizes=True,
                equipment_type=("Pump", "HorizontalCentrifugalPump"))   # 仅对设备生效
```

### 构件（`Group` 非 `Equipment`）→ `CustomScripts/`
| 产物 | 作用 |
| :--- | :--- |
| `<stem>.py`（+ `.pyc`） | 脚本本体，Plant 3D 编译后加载 |
| `<stem>.xml` | `ArrayOfScript` 参数声明（`LDesId`/`SDesId` 是**本地化键**，取值范围就是脚本名，显示文本来自脚本 `@activate`） |
| `<stem>_200/640.png` 等 | 缩略图与标注示意图 |
| `variants.map` | 脚本名 → `\CustomScripts\<stem>.py` 的注册表 |
| `ScriptGroup.xml` | 分组菜单归属 |

### 设备 `Group="Equipment"` → `CPak Common\equipment\<stem>.peqx`
`.peqx` 是 zip，内部固定结构：

```
[Content_Types].xml
_rels/.rels                          EquipmentType 关系 + 预览图关系
content/EquipmentType.xml            Name / Type=C / PartType / PartSubType / GUID
preview/<name>.png                   200×200 参数示意图（可缺）
```

硬约束（漏了 Plant 3D 设备菜单里就看不到）：

- `EquipmentType/@Name` **必须等于脚本名**（不含 `.py`）；
- `@Type="C"`（完全脚本定义）；
- `@GUID` 按脚本名做 `uuid5`，同脚本可重复生成且不变；
- `@PartType` / `@PartSubType` 必须取自自带模板出现过的组合。

`PartType / PartSubType` 合法组合（`catalog/equipment.py` 的 `EQUIPMENT_TYPES` / `EQUIPMENT_TYPE_CHOICES`）：

| 设备 | PartType | PartSubType |
| :--- | :--- | :--- |
| 通用设备 | `GlobalEquipment` | `GeneralVessel` |
| 容器 | `Vessel` | `GeneralVessel` |
| 储罐（立式/卧式） | `Tank` | `VerticalVessel` / `GeneralVessel` |
| 离心泵 | `Pump` | `HorizontalCentrifugalPump` |
| 立式管道泵 | `Pump` | `VerticalInlinePump` |
| 潜污泵 | `Pump` | `CentrifugalSumpPump` |
| 管壳式换热器 | `HeatExchanger` | `ShellTubeHeatExchanger` |
| 板式换热器 | `HeatExchanger` | `PlateAndFrameExchanger` |
| 加热炉 | `Heater` | `FiredHeater` |
| 过滤器 | `StrainerEquipment` | `General` |

参数类型映射：`LENGTH→d`、`LENGTH0→d0`、`ANGLE→a`、`INT→r`、`BOOL→b`、`STRING→跳过`（脚本内仍生效）。

### 元数据解析、设备包与等级库发布的八个防错坑（已修，勿回退）

1. **`@activate` 括号**：`TooltipShort="… (GB/T 151 BEM)"` 里的 `)` 曾让 `[^)]*` 正则提前截断，
   导致脚本发布名退化成脚本名。现行实现 `model.activate_body()` 按**引号状态**扫描括号，
   文本里带括号是合法的，不要删。
2. **`TooltipShort` / `TooltipLong` 缺一**：属性面板参数名旁会空白，`.peqx` 描述会退化成脚本名。
   两者都要写。
3. **Unicode `u"..."` 前缀解析**：Python 2.7 脚本中中文字符串通常带有 `u` 前缀（`TooltipShort=u"..."`）。
   元数据解析正则必须显式包含 `[uU]?["\']`，严禁只写 `["\']`，否则会导致整段中文短描述提取失败。
4. **设备包 `.peqx` 的 SubType 与 Nozzles 约束**：
   - 根节点必须包含 `SubType="H"` 或 `SubType="V"`，否则 `_PLANTEQUIPMENTMODIFY` 报“选择无效”；
   - `Type="C"` 的 `<Nozzles>` 必须**非空且无 LOC**：带 `Name="LOC"`（Type="List"）会因脚本设备没有基本体列表而抛 `NullReferenceException`；完全空的 `<Nozzles/>`（仅 Type=F 模板合法）会让 MODIFY 选择校验失败报“选择无效”。正确做法是按脚本 `Ports` 数量生成官方 SumpPump 风格的 `NozzleInfo`（`PortName="SN"` + `PortIndex="N"` + 引用脚本直径参数的 `.` 前缀只读参数 + `.SizeRecordId`），严禁 LOC；
   - `EquipmentType/@Name` 保持纯 ASCII，而 `<DisplayName>` 与 `<Tooltip>` 全面支持 UTF-8 中文显示。
5. **`STRING` 参数严禁写入 `ContentGeometryParamDefinition`（源自 `1260845`）**：
   - **错误症状**：自建元件库发布后，在 Spec Editor 中点击含 `@param(ID=STRING)` 的阀门族即崩溃，且零件特性/尺寸特性全空。
   - **根因**：`ContentGeometryParamDefinition` 只接受数值/布尔/枚举；若把 `STRING` 参数写成未加引号的裸标识符（如 `ID=BUTTERFLY_VALVE_HANDLE`），Spec Editor 解析即失败。
   - **正确写法**：`plant3d_manifold/catalog/model.py::_build_size` 跳过 `typ == "STRING"`，不写入参数串，仅保留脚本函数签名里的默认值生效。
6. **新建等级库必须补 `<表名>_PNP` 视图并校验 `CatalogId`（源自 `1675977` & `6d03db4`）**：
   - **错误症状**：新建 `.pspc` 等级库加入阀门后，Plant 3D 工具选项板与 Spec Editor 仅显示 Pipe，整类阀门消失。
   - **根因**：`create_project_spec` 所抄 donor 可能是无 `Valve` 表的纯管道等级（如 `100HC01.pspc`）；只建 `Valve` 物理表而不建 `Valve_PNP` 视图，PnPDataAccess 查询 `<PnPClassName>_PNP` 会报 `no such table`。
   - **正确写法**：`add_catalog_item_to_spec` 建表或加列后必须调用 `_ensure_pnp_view(spec_con, tbl_name, force_recreate=created_tbl)`；从公制标准等级库模板构建 `.pspc` 并在打包前跑 `validate_spec_catalog_links()` 确认 `CatalogId`/`CatalogPartFamilyId` 与同包 `.pcat` 一致。
7. **`.pcat`（17 列）与 `.pspc`（23 列）的 `Valve` 表列数差异（源自 `adb3ff4`）**：
   - **错误症状**：在 Plant 3D 2026 Spec Editor 中打开自建 `.pcat` 元件库时，全部 Valve 族被隐藏（仅能看到少量仪表调节阀）。
   - **根因**：原厂 `.pcat` 的 `Valve` 表只有 **17 列**（`_VALVE_CATALOG_SQL`），而 `.pspc` 有 **23 列**（`_VALVE_SQL`，多出 `ValveCode/Normally/Failure/EndConnections/Number/Code` 6 个等级专有列）；若按 23 列在 `.pcat` 建表，物理表列与该库 `PnPProperties` 不一致，Spec Editor 会静默过滤。
   - **正确写法**：`store.py::_ensure_chain` 建表/加列前先查 `_pnp_properties(con, "Valve")`，按当前库是否声明 `"ValveCode"` 选择 `_VALVE_SQL` 或 `_VALVE_CATALOG_SQL`；且 `RepositoryDescriptor` 的 `ContentType` 设为 `"Standard"`、清理 `ComponentDesignation='Custom'`。
8. **`CatalogId` 链接门禁与拆库一致性（源自 `1260845`）**：
   - **错误症状**：Spec Editor 打开等级库时整类阀门消失，或点击零件后零件特性/尺寸特性全空。
   - **根因**：除 `STRING` 参数写入 `ContentGeometryParamDefinition` 外，拆库（如拆分为管道管件库 + 阀门库）后等级库的 `CatalogId` 仍指向旧单库或缺失 `.pcat`，导致 `CatalogPartFamilyId` 链接断裂。
   - **正确写法**：打包前强制执行 `validate_spec_catalog_links()` 门禁，校验 `.pspc` 中每个 `CatalogId` 在同包 `CPak Common` 均存在同名 `.pcat` 且每个 `CatalogPartFamilyId` 能在对应 `.pcat` 的 `PartFamilyId` 中命中，不通过则中止打包。
9. **任意子类的 `<Class>_PNP` 缺失会让 `SelectParts` 静默返回空（2026-12-24 实测）**：
   - **错误症状**：`PYTRAYCONV` 报 `P3dPyPadCableTray.pspc 中未找到 Nipple 类别零件`，但 `Nipple` 表实际有 30 行、工具选项板也能看到。
   - **根因**：Plant 3D 的 `PartRepository.SelectParts("Nipple", ...)` 查询 `Nipple_PNP` 视图；库中缺 `Nipple_PNP` 与 `Coupling_PNP` 时不抛异常、只返回空列表。
   - **正确写法**：对 `SELECT DISTINCT PnPClassName FROM PnPBase` 的每个类检查 `sqlite_master` 是否有 `<Class>_PNP`，用 `_ensure_pnp_view` 补齐；已有库修复后需同步全部运行时副本并重启 Plant 3D。
10. **`.pspx` 不能用 SQLite 头判断可用性（2026-12-24 实测）**：
   - **错误症状**：`PYTRAYCONV` 报 `PartRepositoryException: 储存库不存在`。
   - **根因**：校验逻辑把 `.pspx`（OPC/ZIP，`PK` 文件头）误判为坏文件而跳过，退而打开 `.pspc`。
   - **正确写法**：`.pspx` 按 `PK\x03\x04` 校验并优先作为 `OpenSpecification` 入参；`.pspc` 才按 `SQLite format 3\0` 校验；全目录无可用 `.pspx` 才回退 `.pspc`。
11. **垂直变体 UP/DOWN 方向与名称/端口不一致（2026-12-24 实测）**：
   - **错误症状**：选"左上/右上弯通"实际生成朝下的桥架弯头。
   - **根因**：`CT_ELBOW_VL_UP`/`CT_ELBOW_VR_UP` 的几何与 2 号端口法向实际为 `-Z`，而 `DOWN` 变体为 `+Z`（上下写反）；同批生成的垂直三通/四通（`CT_TEE_V_*`、`CT_TEE_VS_*`、`CT_TEE_VC_*`、`CT_CROSS_V_UP`）也存在同类反转待审计。
   - **正确写法**：对每个 `UP`/`DOWN` 变体在沙箱执行后断言 `bbox.zmax > 0`（UP）/ `bbox.zmin < 0`（DOWN）且对应端口 `dir.z` 符号一致；重出四档预览图与元件库缩略图。

---

## 六、核验工具（仓库内，可直接对任意脚本库跑）

```bash
python tools/shape_verify/verify_primitives.py     # 19 条原语契约自检（BOX 轴向、O、D 半径…）
python tools/shape_verify/verify_shapes.py --root <脚本目录> --json   # 全库外形体检
```

`verify_primitives.py` 覆盖的契约（全部应 PASS，任何一条 FAIL 说明语义层被改坏）：
`BOX` 轴向映射（H→X, L→Y, W→Z）、`CYLINDER` 的 `O` 内孔、椭圆重载、`CONE` 偏心 `E`、
`TORUS`、`HALFSPHERE`、`ELLIPSOIDHEAD/SEGMENT`、`PYRAMID/ROUNDRECT/SPHERESEGMENT` 生长方向、
`ARC3D` 的 `D` 是**半径**、`translate/rotateX/rotateY` 顺序、`subtractFrom/uniteWith` 结果有效性。

### 几何核验高频陷阱（真实修复沉淀）

1. **`ELLIPSOIDHEAD` 参数陷阱（只认 `H=`，不认 `A=`；源自 `0f9a9f3`）**
   - **错误症状**：立式容器/双层低温储罐顶置接管被封头完全吞没，包围盒顶高远超设计值（`EQ_TANK_CRYO_DOUBLE_WALL` 实测顶高由 `17650` 意外涨到 `18480`）。
   - **根因**：`ELLIPSOIDHEAD` 只认 `(s, R, H)`，传 `A=H_DOME / r_v` 会被静默忽略，封头高退回默认 `R * 0.5`（如 `4500` 而非 `H_DOME=3200`）。
   - **正确写法**：
     ```python
     # ❌ 错误写法：A= 被静默忽略，封头高退回 R*0.5 吞掉顶置接管
     o_dome = ELLIPSOIDHEAD(s, R=r_v, A=H_DOME / r_v).translate((0.0, 0.0, H_WALL - 20.0))

     # ✅ 正确写法：显式传 H= 控高（不传 H 时须用 o_dome.parameters()['H'] 回读实际高）
     o_dome = ELLIPSOIDHEAD(s, R=r_v, H=H_DOME).translate((0.0, 0.0, H_WALL - 20.0))
     ```

2. **端面切刀冗余检查（`ARC3D` 禁止重复端面切割；源自 `ff2993f`）**
   - **错误症状**：对焊弯头端口倒角处被啃掉一圈材料，或端口外侧多出残留实体（穿模），体积偏离解析值。
   - **根因**：`ARC3D` 两端面本身已是垂直于轴线的平面；再额外在 `p0`/`p1` 并入延伸圆柱切刀（`o_ext0`/`o_ext1`）做差集属于多余布尔，一旦切刀轴向与端口法向不一致就会啃坏端面。
   - **正确写法**（摘自 `ELBOW_90_LR_GBT12459.py`）：
     ```python
     # ❌ 错误写法：在 ARC3D 两端额外拼接延伸切刀 o_ext0 / o_ext1
     o_out = ARC3D(s, D=r_out, R=R_BEND, A=90.0)
     o_in = ARC3D(s, D=r_in, R=R_BEND, A=90.0)
     o_ext0 = CYLINDER(s, R=r_in, H=8.0, O=0.0).rotateY(90.0).translate((p0.x() - 3.0, p0.y(), p0.z()))
     o_ext1 = CYLINDER(s, R=r_in, H=8.0, O=0.0).rotateX(-90.0).translate((p1.x(), p1.y() - 3.0, p1.z()))
     o_in.uniteWith(o_ext0); o_ext0.erase()
     o_in.uniteWith(o_ext1); o_ext1.erase()
     o_out.subtractFrom(o_in); o_in.erase()

     # ✅ 正确写法：外壳 ARC3D 直接减去内腔 ARC3D，不加任何端部切刀
     o_out = ARC3D(s, D=r_out, R=R_BEND, A=90.0)
     o_in = ARC3D(s, D=r_in, R=R_BEND, A=90.0)
     o_out.subtractFrom(o_in); o_in.erase()
     ```

---

## 七、已知内核限制（不是脚本 bug，不要"修"）

| 现象 | 原因 | 处理 |
| :--- | :--- | :--- |
| 相切面并集后仍是 2 个 SOLID | 纯边相切（零厚度接触）Manifold 仍可能保留多壳 | 允许；`validate` 只给 warning |
| 某些装配体布尔返回空几何 | 退化拓扑上布尔可能返回"有效但为空"的复合体 | 引擎已加包围盒非空判定并保留上一步结果；不要去改脚本凑几何 |
| 共面/相切布尔退化 | 网格布尔在零厚度接触处可能产出退化壳 | 引擎按"精确→校验→重试→取最后有效"处理；Manifold 保证 2-流形输出 |
| `ShapeUpgrade_UnifySameDomain` 把输入改坏 | 该 API **原地改写**拓扑 | 引擎在副本上合并，且只在结果有效时采用 |

### 装配连通与构造完整性门禁

不要求支吊架总是一个实心体。分别登记真实组成件，根据设计定义需要接触的件对和允许间隙的件对，再用实际 Manifold 分量、最小距离、相交体积及代表管道外廓检验。每个焊接端按实际端点、端面、相贯曲面生成，不靠强制并集或补块代替位置修复。紧固件单独建模，孔轴线对应，管道检查体不输出。对规格表逐条遍历并输出独立多件的接触关系。


---

## 八、V3 离线验证严格口径与 `native_strict` QA 要求

> **重要边界**：离线 Manifold 全通过、包围盒 6 向一致，**均不是真机几何完整的充分条件**（2026-12-25 实测中 15 个调节阀离线完整且 6 向 bbox 与真机一致，但真机主阀体与法兰缺失）。未经真机 G4–G6 验证的结果只能标为 `OFFLINE_PASS`。

1. **禁止宽容模式掩盖布尔失败**：`plant3d_manifold/core/body.py` 现有宽容逻辑在 `subtractFrom`/`intersectWith` 产生空几何或非法刀具时会保留原形状且 `uniteWith` 延迟合并，导致离线静默通过而真机失效。QA 验收必须采用严格校验语义：
   - 仅开放目标 Plant 3D 版本白名单 API（禁止离线扩展如 `.clone()`）。
   - 每次布尔运算立即求值并校验前后体积/bbox/有效性变化，不允许静默保留旧体；预期挖孔无变化、局部裁切吞掉主体一律判 `OFFLINE_GEOMETRY_FAIL`。
   - 追踪对象生命周期，拦截 `FINAL` 零件充当布尔刀具、use-after-erase、临时刀具残留。
2. **全量去重规格 + 功能角色检查**：对 CSV 全部去重有效规格、默认规格及条件分支回归，逐角色检查主阀体、端面/法兰、阀盖、执行机构、端口密封面与非预期正体积穿透；严禁通过自动全量 `uniteWith`、删除小实体或静默改参数凑过门禁。
3. **对拍阈值与失败判定**：
   - 真机与离线六向 bbox 初始对拍阈值 `0.1mm`（超过须逐项排查，如 `VALVE_TRAP_CS11H_B` `114mm`、`CS19H` `65.88mm`、`VALVE_CONTROL_100X_PISTON` `31.185mm`）。
   - 合同要求的必要部件缺失、端口偏离连接面、半个主体消失、部件悬空或朝向错误，即使整体 bbox 吻合，一律 `FAIL`。
