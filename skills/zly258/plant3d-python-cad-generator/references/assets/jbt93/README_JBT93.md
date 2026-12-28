# JB/T 93-202X 阀门操作件可复用组件库（扳手、手柄、伞形手轮、平形手轮）

> **标准来源**：`JB/T 93—202X《阀门零部件 扳手、手柄和手轮》`（代替 `JB/T 93-2008`），覆盖表 1–表 5 全部 89 项标准规格。
> **随包源码与规格表位置**：`assets/jbt93/`（含 4 个 `.py` 脚本与 4 个同名 `.csv` 规格表）。

---

## 一、统一装配坐标与子组件调用约定（阀门脚本必读）

4 个组件均遵循**完全一致的局部坐标系与调用协议**，可直接独立注册为 `Group="Actuator"` 构件，也可被任何阀门脚本（球阀、闸阀、截止阀、蝶阀、旋塞阀等）直接 `import` 作为顶部操作机构子组件调用：

1. **坐标原点 `(0.0, 0.0, 0.0)`**：轮毂底面中心（阀杆插入端面中心）。
2. **阀杆轴向**：**`+Z` 轴向上**（与 Plant 3D 阀门阀杆默认方向一致）。
3. **独立模式 vs 子组件模式（`AS_COMPONENT`）**：
   - `AS_COMPONENT=0`（默认）：独立运行，注册单端口 `s.setPoint((0.0, 0.0, 0.0), (0.0, 0.0, -1.0))`。
   - **`AS_COMPONENT=1`（阀门调用必传）**：**不注册端口**（避免污染主阀 `S1`/`S2` 管口表），直接返回轴对齐根实体句柄 `o_root`，方便主阀做 `.rotateZ(...)` / `.translate((0.0, 0.0, z_stem_top))`。
4. **独立上色（`COLOR_ACI`）**：默认 `0` 不设色；传 `1`~`255`（如红色手轮 `COLOR_ACI=1`、黑色手柄 `COLOR_ACI=250`）自动在独立实体上调用 `setColor`。遵循 V3 铁律，**异色手轮/扳手保持独立实体，不要与阀体 `uniteWith`**。

### 阀门脚本调用范例

```python
from JBT93_HANDWHEEL_UMBRELLA import JBT93_HANDWHEEL_UMBRELLA
from JBT93_HANDWHEEL_FLAT import JBT93_HANDWHEEL_FLAT
from JBT93_SPANNER import JBT93_SPANNER
from JBT93_HANDLE import JBT93_HANDLE

# 例 1：闸阀/截止阀顶部装配 D=200 伞形手轮（红色 ACI=1，不注册端口）
o_hw = JBT93_HANDWHEEL_UMBRELLA(
    s, D=200.0, H1=46.0, H=22.0, D1=34.0, D2=40.0, S_HOLE=14.0,
    N_SPOKE=3, B2=26.0, H2=13.0, B3=20.0, H3=10.0, H_RIM=22.0, B_RIM=26.0,
    TYPE=0, COLOR_ACI=1, AS_COMPONENT=1
).translate((0.0, 0.0, z_stem_top))

# 例 2：球阀顶部装配 S=14 A型扳手（沿管道 +X 方向开启状态，ACI=1）
o_lever = JBT93_SPANNER(
    s, S=14.0, L=250.0, H=16.0, SR=22.0, H1=35.0, B=30.0, B1=10.0, H2=8.0,
    END_D=8.0, TYPE=0, COLOR_ACI=1, AS_COMPONENT=1
).translate((0.0, 0.0, z_stem_top))
```

---

## 二、4 个组件清单与核心参数速查

| 组件脚本名 | 对应标准章节 | 结构型式 (`TYPE`) | 规格范围（同名 CSV 行数） | 核心关键参数 |
| :--- | :--- | :--- | :--- | :--- |
| **`JBT93_SPANNER`** | 3.1 扳手（表1） | `0`=A型(方孔平行手柄)<br>`1`=B型(方孔转45°) | `S=8~24`（A型9档 + B型7档 = 16 项） | `S, L, H, SR, H1, B, B1, H2, END_D` |
| **`JBT93_HANDLE`** | 3.2 手柄（表2） | `0`=A型(方孔)<br>`1`=B型(键槽圆孔) | `L=200~600`（A型7档 + B型6档 = 13 项） | `L, D1, H, SR, S, D_BORE, KEY_B, KEY_T` |
| **`JBT93_HANDWHEEL_UMBRELLA`** | 3.3 伞形手轮（表3） | `0`=A型(标准伞形)<br>`1`=B型(直方孔) | `D=50~400`（14 项） | `D, H1, H, D1, D2, S_HOLE, N_SPOKE, B2, H2, B3, H3, H_RIM, B_RIM` |
| **`JBT93_HANDWHEEL_FLAT`** | 3.4 平形手轮（表4+表5） | `0`=A型(圆孔键槽)<br>`1`=B型(锥方孔)<br>`2`=C型(螺纹沉孔)<br>`3`=D型(重型深轮缘方孔) | 表4 `D=120~1000` (A17+B9+C10)<br>表5 `D=250~650` (D10) = 46 项 | `D, H, D1, D2, N_SPOKE, B1, H1_SP, B2, H2_SP, H_RIM, B_RIM, D_BORE, KEY_B, KEY_T, S_HOLE, D5, H3` |

---

## 三、标准数据勘误与建模说明

1. **表 4 `D=200` B 型勘误**：JB/T 93—202X 征求意见稿表 4 中 `D=200` B 型方孔列 `S1` 印为 `44`（而同轮毂外径 `d3=34`、`d4=40`，不可能容纳 44 mm 方孔；对照表 3 `D=200` 同尺寸轮毂 `d1=34/d2=40` 对应 `S1=14`）。`JBT93_HANDWHEEL_FLAT.csv` 中 `JBT93_FLAT_B_D200` 已校正 `S_HOLE=14` 并在 `DataSource` 注明溯源。
2. **表 5 D 型空白行**：原表 5 中 `D=200` 与 `D=450` 两行未给出有效轮毂/轮辐参数，CSV 仅收录全部 7 档有效直径（10 种方孔组合），不编造空缺规格。
3. **V3 门禁合规**：4 个脚本均仅使用原生白名单体素（`CYLINDER`/`CONE`/`BOX`/`TORUS`/`SPHERE`），根体严格轴对齐，所有孔洞刀具均为一次性临时对象并立即 `.erase()`，绝不将永久实体用作布尔刀具。
4. **本地出图与真机验收**：在已安装 `plant3d_manifold` 的本地项目中，运行 `python skills/plant3d-python-cad-generator/scripts/deliver.py --reviewed-script <路径>/JBT93_*.py` 生成四档交付图（`_32/_64/_200/_640.png`）并完成真机 G4–G6 验收。
