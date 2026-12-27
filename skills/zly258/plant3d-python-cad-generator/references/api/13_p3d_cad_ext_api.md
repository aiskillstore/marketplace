# AutoCAD Plant 3D 纯 Python 增强造型库 (`p3d_cad_ext`) 接口与实战案例字典

> **适用范围**：需要 **100% 兼容 Plant 3D 原生参数化机制**（`PLANTREGISTERCUSTOMSCRIPTS`、Spec Editor 实时驱动、免装插件分发）且希望突破原生 `pyvariant` 繁琐写法的参数化构件脚本。
>
> **源码位置**：`pyscripts/custom_scripts/p3d_cad_ext/`
> **部署位置**：`<CPak Common>\CustomScripts\p3d_cad_ext\`（随 `PYDEPLOY` 自动拷贝，无需改动部署服务）
> **离线工作台支持**：`plant3d_manifold`（pygui）已在 `runner/sandbox.py` 中自动挂载 `pyscripts/custom_scripts` 至 `sys.path`，并在 `core/body.py` 补齐 `extents()`、在 `primitives/extended.py` 升级 `ELLIPSE` + `LOFT` 精确双截面 `batch_hull()` 放样。

---

## 一、为什么这样放能被 Plant 3D 正确使用

1. Plant 3D 启动 Python 时自动执行：`sys.path.append(sys.PnP3dNativeContentCustomScriptsPath)`，任何自定义构件脚本均可直接 `from p3d_cad_ext import ...`。
2. 包内所有 `.py` 文件均**不含 `@activate` 装饰器和 `Tooltip=`**，因此 `PLANTREGISTERCUSTOMSCRIPTS` 与 `OneClickDeployService` 预检会自动跳过它，不会污染 `variants.map` / `ScriptGroup.xml`。
3. 严禁放在 `pyscripts/_libs/` 下（该目录仅存放 `.pcat`/`.pspc` 元件库，不会被加入 Python `sys.path`）。
4. 全包严格兼容 **Python 2.7（Plant 3D 2019–2021）** 与 **Python 3.x（Plant 3D 2022–2027）** 及 `plant3d_manifold`。

---

## 二、真实明亮工程材质 ACI 色板（避免暗灰 / 死黑）

为保证轴测预览、Plant 3D 视口和模型区分度清晰，**禁止使用大面积暗灰、深褐或死黑（如 `250`/`251`/`8`）作为主体材质色**，推荐优先使用以下接近真实工业材质的明亮 ACI 色号：

| ACI 色号 | 近似 RGB | 视觉质感 | 推荐适用部件 |
| :--- | :--- | :--- | :--- |
| **`254`** | `(214, 214, 214)` | 浅银白 / 喷砂铝 | 展台底板、外壳罩、洁净管道 |
| **`9`** | `(192, 192, 192)` | 亮不锈钢银灰 | 不锈钢板材、连接板、管夹、卡箍 |
| **`253`** | `(173, 173, 173)` | 镀锌亮灰 / 机加工钢 | 箱体、支座、结构钢、机加工件 |
| **`152`** | `(0, 102, 204)` | 工业天蓝 | 阀门主体、法兰、泵体 |
| **`150`** | `(0, 128, 255)` | 亮工程蓝 | 风管过渡件、执行器外壳 |
| **`144`** | `(0, 115, 153)` | 浅海蓝 / 蓝灰 | 放样过渡段、换热器壳体 |
| **`142`** | `(0, 153, 204)` | 亮青蓝 | 仪表罩、冷却水系统 |
| **`40`** | `(255, 191, 0)` | 亮黄铜 / 铜合金 | 回转体套筒、阀杆螺母、加强筋、铭牌 |
| **`42`** | `(204, 153, 0)` | 青铜 / 暗金 | 六角螺栓/螺母、密封圈、黄铜接头 |
| **`30`** | `(255, 128, 0)` | 安全亮橙 | 弯管扫掠演示、警示件、手柄 |
| **`92`** | `(0, 204, 0)` | 工业草绿 | 螺旋弹簧、安全标识、环保管线 |

---

## 三、三层完整 API 清单（35 个导出符号）

### 第 1 层：内存、布尔、阵列与包围盒对齐 (`csg_core.py`)

| 函数 | 签名 / 作用 |
| :--- | :--- |
| `should_ignore_wall_thickness()` | 检测 `sys.PnP3dACPAdapterIgnoreWallThickness`，开启时跳过内部挖孔差集提升性能 |
| `make_seed(s, size=0.01)` | 创建微小种子体素，用于子组件合并前绑定主句柄 `s` |
| `erase_all(bodies)` | 安全销毁体素列表 |
| `unite_all(bodies, erase_merged=True)` | 链式并集并自动 `.erase()` 已并入子体 |
| `cut_all(target, cutters, erase_cutters=True)` | **先并后减**：把所有刀具合并为一个整体刀具后一次 `subtractFrom` 并自动 `.erase()` |
| `clip_with(target, bound, erase_bound=True)` | 交集裁切并自动 `.erase()` 裁切体 |
| `linear_array(s, builder, count, step_vec, unite=True)` | 无 `.clone()` 线性阵列（传入工厂函数 `builder(s)`） |
| `polar_array(s, builder, count, radius=0, start_deg=0, sweep_deg=360, axis='Z', include_end=False, unite=True)` | 无 `.clone()` 圆周阵列 |
| `mirror_sym(s, builder, axis='X', offset=0, unite=True)` | 基于 180° 旋转的对称重建辅助器 |
| `extents_box(body)` | 读取原生 `extents()` 返回 `((xmin,ymin,zmin), (xmax,ymax,zmax))` |
| `get_size(body)` | 返回包围盒尺寸 `(dx, dy, dz)` |
| `align_min_z(body, z=0)` / `align_max_z(body, z=0)` | 精确对齐底面 / 顶面 Z 坐标 |
| `align_to(body, axis='Z', mode='min', value=0)` | 任意轴 `min` / `max` / `center` 对齐 |
| `center_to(body, target_pt=(0,0,0))` | 将实体几何中心平移至目标点 |
| `orient_z_to_vector(body, direction)` | 将 `+Z` 生长实体旋转对齐至任意 3D 方向向量 |

### 第 2 层：标准右手系基础件与高频特征 (`primitives_ext.py`)

| 函数 | 签名 / 作用 |
| :--- | :--- |
| `box_xyz(s, dx, dy, dz, anchor='center')` | 严格右手系 `dx→X, dy→Y, dz→Z`，屏蔽原厂 `BOX(L,W,H)` 错位；支持 `'center'` / `'min'` / `'bottom'` |
| `hollow_cylinder(s, od, id=0, h=100, ignore_wall=None)` | 空心圆筒，自动响应壁厚忽略标志 |
| `rod_between(s, p0, p1, r, r_inner=0)` | 任意两点 `p0 -> p1` 生成圆柱/圆管 |
| `rounded_box(s, dx, dy, dz, r, anchor='bottom')` | XY 平面四角精确圆角矩形（纯并集实现，零差集开销） |
| `chamfered_box(s, dx, dy, dz, c, anchor='bottom')` | XY 平面四角 45° 倒角矩形 |
| `rounded_slot_cutter(s, slot_len, slot_w, height, extra=1.0)` | 跑道形长圆槽刀具 |
| `rounded_slot_plate(s, dx, dy, t, slot_len, slot_w, corner_r=0, slot_offset=(0,0), slot_angle_deg=0)` | 圆角 + 腰形长圆孔连接板 |
| `chamfered_cylinder(s, r, h, c_bot=0, c_top=0, r_inner=0)` | 底/顶倒角圆柱（`CONE`+`CYLINDER` 纯并集，无差集） |
| `flange_ring(s, od, id=0, t=20, pcd=0, bolt_d=0, bolt_n=0, rf_od=0, rf_h=0, chamfer=0, start_deg=None)` | 带外圆倒角、RF 凸面、均布螺栓孔的一体法兰盘 |
| `rib_plate(s, length, height, thickness, cut_x=None, cut_z=None)` | 直角三角形/斜切加强筋板（默认满对角线三角形） |
| `hex_prism(s, across_flats, h, anchor='bottom')` | 精确正六棱柱（螺母/螺栓头，三盒 60° 交集） |

### 第 3 层：高阶“准 CAD”造型 (`advanced_shapes.py`)

| 函数 | 签名 / 作用 |
| :--- | :--- |
| `pipe_sweep(s, points, od, bend_r=0, id=0, elbow_segments=0)` | 3D 折线圆管 + 拐角圆弧过渡扫掠（支持空心管） |
| `revolve_profile(s, rz_points, r_inner=0)` | 由 `[(r, z), ...]` 母线自动叠拼光滑回转体（零差集） |
| `loft_chain(s, sections)` | 封装原生 `ELLIPSE` + `LOFT` 的双/多截面链式放样 |
| `poly_extrude(s, pts_2d, height, anchor='bottom')` | 简单 2D 多边形耳切三角剖分拉伸 |
| `transition_box_round(s, L, W, H, R, ecc=0, wall_t=0)` | 天圆地方偏心/空心过渡件（基于 `ROUNDRECT`） |
| `frustum_rect(s, L1, W1, H, L2, W2, wall_t=0)` | 矩形四棱台偏心/空心过渡件（基于 `PYRAMID`） |
| `helical_sweep_approx(s, major_r, pitch, turns, tube_d, segs_per_turn=16)` | 螺旋管/弹簧近似扫掠 |

---

## 四、综合案例与验证脚本

仓库内已内置完整综合展示脚本（置于独立测试目录，不随 `PYDEPLOY` 混入正式元件库）：
- 脚本：`pyscripts/test_scripts/P3D_EXT_SHOWCASE.py`
- 规格表：`pyscripts/test_scripts/P3D_EXT_SHOWCASE.csv`

一次演示全部 11 种高级外形（圆角展台 + 8 孔倒角法兰 + 腰形孔板 + 4 块加强筋阵列 + 3D 折线圆弧弯管 + `(r, z)` 回转体 + 倒角箱体 + 六角螺母 + `ELLIPSE`+`LOFT` 链式放样 + 天圆地方 + 矩形四棱台 + 螺旋弹簧），并采用明亮真实的工程 ACI 配色。

### 典型用法模板

```python
from aqa.math import *
from varmain.primitiv import *
from varmain.custom import *

from p3d_cad_ext import (
    align_min_z, flange_ring, loft_chain,
    pipe_sweep, polar_array, revolve_profile, rib_plate,
)

def MY_ASSEMBLY(s, OD=190.0, ID=90.0, T=22.0, PCD=150.0, **kw):
    # 1. 带倒角、RF 凸面、8 孔螺栓孔法兰（工业天蓝）
    flg = flange_ring(s, od=OD, id=ID, t=T, pcd=PCD, bolt_d=18.0, bolt_n=8,
                      rf_od=ID + 38.0, rf_h=4.0, chamfer=2.5)
    flg.setColor(152)

    # 2. 4 块加强筋圆周阵列（亮黄铜）
    ribs = polar_array(
        s,
        lambda h: rib_plate(h, length=48.0, height=56.0, thickness=10.0),
        count=4, radius=ID * 0.5, start_deg=45.0, axis="Z",
    )
    ribs.translate((0.0, 0.0, T))
    ribs.setColor(40)

    # 3. 3D 折线圆管扫掠（安全亮橙）
    sw = pipe_sweep(s, [(0, 0, 0), (0, 80, 0), (0, 80, 120)], od=34.0, bend_r=30.0, id=24.0)
    align_min_z(sw, T)
    sw.setColor(30)

    # 注意：异色独立实体不要跨颜色 uniteWith，保持各自 setColor()
    s.setPoint((0.0, 0.0, 0.0), (0.0, 0.0, -1.0))
```

### 离线与真机校验边界（含 AutoCAD Plant 3D 2026 真机实测踩坑）
- **异色零件**：保持独立实体分别 `setColor(ACI整数)`，不要跨颜色 `uniteWith`。
- **真机兼容性**：`p3d_cad_ext` 仅使用白名单原生 API（`BOX`/`CYLINDER`/`CONE`/`ARC3D`/`SPHERE`/`PYRAMID`/`ROUNDRECT`/`ELLIPSE`+`LOFT` 与 `uniteWith`/`subtractFrom`/`intersectWith`/`erase`/`extents`），不包含 `.clone()`/`.copy()`/`.scale()`/`.scaleXYZ()`。
- **`pipe_sweep` 弯头**：拐角优先使用真机原生 `ARC3D`（ZYZ 欧拉角分解只调 `rotateZ`/`rotateY`/`translate`，规避 `setTransformationMatrix` 跨版本参数差异），实现零接缝真圆弧曲面。
- **`LOFT` 相位防拧**：AutoCAD `AcDbEllipse` 以长轴为起点基准。若从横椭圆 `(R1>R2)` 直接 `LOFT` 到纵椭圆 `(R1<R2)`，真机会拧成沙漏/双锥。务必保持相邻截面长轴同向（或显式 `.rotateZ()` 控相位）。
- **`flange_ring` 通孔**：默认 `ignore_wall=False`，确保即便全局开启壁厚忽略标志时，法兰中心通孔仍正常切出。
- **`chamfered_box` 刀具尺寸**：45° 斜切刀具边长需 `max(4*ch, x+y)` 以完整包住角部，避免残留小台阶。
- **螺旋管 / 弹簧选型规范**：`pyvariant` 无原生螺旋扫掠接口，`helical_sweep_approx` 属分段近似（默认 `segs_per_turn=28`），在带边着色和消隐图中接缝线过多、布尔开销大。**工程弹簧（如弹簧吊架、阀门复位弹簧、减震器）优先使用多个原生 `TORUS` 圆环垂直叠加（零接缝、真光滑、快 20 倍以上）**；`helical_sweep_approx` 仅保留用于确需表达真实螺旋升角的特写展示。
