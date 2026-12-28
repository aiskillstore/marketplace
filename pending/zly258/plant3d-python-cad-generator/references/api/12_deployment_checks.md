# 发布、注册和等级库专项检查

仅在用户要求部署或制作等级库时使用。

### 铁律 24：等级库 `BoltSet` 必须同步且 `IsLugSet` 与连接方式一致（源自 `adb3ff4` / `efd4d7f`）
- **错误症状**：在 Plant 3D 中布管连接法兰或对夹阀门时报错找不到 `BoltSet`（螺栓组），或在 Spec Editor 中螺栓组挂错类别/被过滤隐藏。
- **根因**：`BoltSet` 的 `ContentGeometryTemplate` 为空，按模板同步等级库时会漏抄；源库 `BoltSet.IsLugSet` 为 `NULL` 或缺少 `IsLugSet=1` 的对夹/双头螺柱组；`NumberInSet` 带 `.0` 或残留 `ComponentDesignation='Custom'`。
- **正确写法**：构建 `.pspc` 时须同步源元件库全部 `BoltSet`，并将 `IsLugSet` 显式规范为整数——**法兰连接（`FL`）用 `IsLugSet=0`，对夹/对焊耳阀门（`WF`/`LUG`）配对补齐 `IsLugSet=1`**；同时设 `PartCategory='Fasteners'`、`ComponentDesignation=NULL`、`NumberInSet` 为纯整数字符串（去 `.0`）。

### 铁律 25：脚本副本、注册表与库数据必须一致，修复必须进源码和发布包（2026-12-20 反复出错复盘）

**反复出错的原因**：同一批脚本和库存在多份副本；各版本部署布局不同；修复只落在某一个部署目录；目录库重建、一键部署、GUI 发布、Repair() 互相覆盖；阀门库字段漏写；体检只看根目录。结果是“修好了，重新部署或换版本又错”。

1. **多副本同步（脚本）**
   - 副本至少有：仓库 pyscripts、%LOCALAPPDATA%\P3dPyPad\pyscripts、每个已安装版本的 C:\AutoCAD Plant 3D <年份> Content\CPak Common\CustomScripts，以及当前发布目录 dist\P3dPyPad-CustomCatalog-Plant3D2026-v<当前版本>\CPak Common\CustomScripts。
   - 修完任何一个脚本、CSV、缩略图后，必须同步到以上全部副本，并**逐文件比对 SHA256**。只比数量不算通过。
   - 新增脚本必须同时进入仓库 pyscripts、CATALOG_INDEX.csv 和各部署目录。例：VALVE_SAFETY_HG20592_PN16_B 曾只存在于 2026 的 CustomScripts，仓库和 2019 都没有，库里 38 行引用它却找不到脚本。
   - sitecustomize.py、DEV_PROXY.py 不是构件脚本：体检和几何批跑要把它们排除或单独说明，不能算构件失败；DEV_PROXY.py 存在时，variants.map 必须保留 DEV_PROXY=DEV_PROXY，否则插件热更新测试找不到它。

2. **部署布局一致**
   - 2019、2026 以及发布目录的 CustomScripts 必须是同一布局：全部纯英文 ASCII 分类子目录（`p3d_flanges`/`p3d_fittings`/`p3d_valves`/`p3d_instruments`/`p3d_supports`/`p3d_equipment`/`p3d_specials`/`p3d_shxi_lok`/`p3d_cable_tray`/`p3d_pe_sf`/`p3d_pe_rk`/`p3d_frp`），每个脚本旁边放 `<stem>.xml` 和 `_32/_64/_200/_640.png`。禁止中文子目录名（Plant 3D 2026 Python 3 `dumpAll()` 在中文 Windows 下以 GBK 写 `variants.map` 会导致乱码）。
   - 根目录必须有 ScriptGroup.xml、variants.map、variants.xml，三者都要覆盖**全部分类**里的可注册脚本，包括支吊架（supports 来源）和新增脚本。
   - 不允许留下根目录平铺副本或旧的 custom_scripts、supports 嵌套目录，否则同名脚本重复注册。清理前先备份，移出而不是直接删除。
   - variants.map 的官方格式由 PLANTREGISTERCUSTOMSCRIPTS（varmain.custom.dumpAll，用 os.walk 递归子目录）生成：根目录脚本写 STEM=STEM，子目录脚本写 STEM=分类\STEM。Repair() 补写时必须用同一格式。
   - variants.xml 中每个脚本都要有 <stem>_L 文案 id，文案取脚本 @activate 的 TooltipLong/TooltipShort，不要只写脚本名。
   - 官方注册命令在 2019 出现过执行后三个注册表都没生成的情况。部署流程在注册后必须回读校验，失败时按磁盘脚本补齐注册表，再复查。
   - 注册表改动后必须**完全退出并重开 Plant 3D**，只关 Spec Editor 无效。__pycache__ 里早于 .py 的陈旧 .pyc 要清掉。

3. **修复必须进源码和发布包**
   - 只改部署目录不算修复：下次一键部署、重建目录库或重新安装会把旧逻辑带回来。
   - 修复要同时落到：源码（生成库、部署、发布、注册表修复的代码）、仓库 `pyscripts/_libs/`（**唯一库文件源头**，全部 `.pcat/.pspc/.pspx`、缩略图与 manifest 都在此）、仓库 pyscripts 脚本；打包时由脚本暂存到 `installer/output/catalog|specs`，旧版本发布目录（v1.5/v1.6.x）不动。
   - 已发布的 zip/exe/便携包不会自动更新，必须重新打包后才包含修复；汇报时要说明哪些发布包仍是旧数据。
   - 修改任何 Plant 内容目录、库文件或 skill 之前，先做带时间戳的备份。
   - 运行时副本至少包括：`CPak Common`（2019 与 2026）、`%LOCALAPPDATA%\P3dPyPad\catalog|specs`、插件 Bundle `Contents\catalog|specs`、当前项目 `等级库工作表`；改库（尤其补 `_PNP` 视图）后需全部同步并重启 Plant 3D。

4. **多条写入路径不能互相覆盖**
   - 目录库重建（build_custom_catalog_bundle.py）、一键部署（OneClickDeployService）、GUI 发布（publish.py）、静默 Repair() 都会写脚本、缩略图和注册表。任何一条路径的落盘规则（分类目录、四档缩略图、<stem>.xml 位置、注册表格式）改了，其余路径必须同步改。
   - 部署会先删除三个注册表再调用官方注册命令；回退修复只能在校验失败后补齐，不能在注册前写一份又被删掉。
   - 改完后至少跑一次“重建/回填”流程到临时副本，确认结果与部署目录一致。

5. **体检规则**
   - 缩略图、<stem>.xml 要在**分类子目录**里找，不能只看根目录，否则会误报大量缺失。
   - 体检只报告，不因为警告自动修复并写回。需要修复时先备份，再显式执行，并复查。
   - 注册表 XML 里可能有未转义的 &（如 “Double Block & Bleed”），用 XML 解析器校验前先转义，或用正则提取 id。

6. **阀门库和等级库的执行机构字段**
   - Valve 表每一行都必须写 ActuatorHeight、ActuatorWidth、ActuatorType，并且 Valve.Length 不能为空或 0。为空或 ≤0 时命令行报 Missing ActuatorWidht or ActuatorHeight. Calculated the two values.，放置后外形异常。
   - 生成代码（store.py 新建行、manager.py 同步到等级库、--fix-valves 回填）都必须写这些值；只回填现有库、不改生成代码，重建后会再次变空。
   - 尺寸来源：优先取脚本参数中的实际操作机构尺寸（手轮 D_HW、手柄 L_LEVER、气动 L_ACT/D_ACT、顶部高度 H_OPEN/H_TOP/H_LEVER/H_TOTAL），没有独立操作机构时取阀体/法兰包络。不要凭空编数，并在汇报中写明依据。
   - ValveActuator / ValveActuatorMap 是 ASME 库用来关联**独立执行机构零件**的表。P3dPyPad 阀门脚本自带手轮/手柄/气动头几何，Plant 放置时读取的是 Valve 行上的 ActuatorHeight/ActuatorWidth，因此不需要补这两张表；但 Valve 行上的值必须齐全。
   - 角式阀（ISO 符号 TYPE=VALVE-ANGLE：角式截止阀、安全阀）的 ValveAlignment 应为 Angle。
   - 项目里的等级库也要更新，例如 D:\zTEMP\TestProject2026\等级库工作表\P3dPyPadCustom.pspc 和单独的安全阀等级库。

7. **模板引用完整性**
   - 每个 .pcat/.pspc 的每个 EngineeringItems.ContentGeometryTemplate 都必须能在部署的 CustomScripts（含子目录）里找到同名 .py。
   - Plant 内置模板要单独识别，不算缺失：垫片 CPMGP（PLNT3D\ContentScripts\metadata\varmain\gasketsub\cpmgp.xml）、管子 CPP。BoltSet 的模板为空是正常的。
   - ContentGeometryParamDefinition 里的参数名必须是脚本 @param 声明过的参数。

8. **缩略图完整**
   - 每个分类的每个脚本都要有 _32/_64/_200/_640.png，支吊架也不能例外。部署时四档都要复制到分类目录。

9. **验收清单**
   - 离线可验证：全部 .py 执行 py_compile；离线 Manifold 跑全部部署脚本；按库参数逐行跑库中引用的脚本；tools/check_script_registry.py <CustomScripts> 和注册表逐分类核对（map / ScriptGroup / _L / xml / _200.png）；逐库 pragma integrity_check、阀门字段空值计数、模板引用与参数核对；各副本 SHA256 比对；tools/verify_catalog.py --strict；dotnet build；pytest。
   - 只能在 Plant 3D 界面验证：「创建新元件 → Plant 3D 参数化图形」是否列出全部自定义脚本及缩略图、放置到管线后的外形、Spec Editor 能否编辑、等级库插入、2019 的注册命令。离线通过不能写成这些项已通过。

