# AutoCAD Plant 3D 原厂典范源码母版 —— 类别五：阀门与执行机构总成类（`CPVA003513` + `CPVX513`, `CPVI013000`）

> **所属分册**：`references/templates/05_valves_and_actuators.md`（检索自 `references/templates/00_templates_index.md`）

---

## 类别五：阀门与执行机构总成类（`varmain/valvsub/`）

### 典范 18：`CPVA003513` + `CPVX513` —— 带气动薄膜执行机构与侧装手轮的三通/角阀总成
- **原厂路径**：`varmain/valvsub/cpva003sub/cpva003513sub/cpva003513.pyc` & `varmain/valvsub/cpvxsub/cpvx513.pyc`
- **工程亮点**：
  1. **封头高度自省**：`CPVX513` 创建 `oTH = ELLIPSOIDHEAD(s, R=D/2.0)` 后，调用 `vTH = oTH.parameters()['H']` 动态读取 C++ 内核计算出的标准椭球封头高度！
  2. **多级子件拼装与端口继承**：`CPVA003513` 调用阀体子脚本 `oV = CPVA003000(...)` 与执行机构子脚本 `oA = CPVX513(...)`，直接通过 `s.setPoint(oV.pointAt(0), oV.directionAt(0), vC[40])` 继承阀体端口，再用 `oTMP` 种子圆柱将阀体与执行机构合并，最后调用 `CPVA003000_Drill` 贯穿挖出阀体内流道。

#### 参考示例源码与逐行几何注释
```python
# --- 子部件 1：气动薄膜执行机构 + 侧装手轮 CPVX513 ---
def CPVX513(s, D=225.0, L=345.0, HD=225.0, HL=150.0, HP=300.0, HA1=0.0, HA2=0.0, ID='CPVX513', **kw):
    # 1. 创建顶部薄膜室椭球封头 oTH，并通过 .parameters()['H'] 内省获取封头高度 vTH
    oTH = ELLIPSOIDHEAD(s, R=(D / 2.0))
    vT = oTH.parameters()
    vTH = vT['H']
    oTH.translate((0, 0, (L - vTH)))

    # 2. 创建下部倒锥形支架体 oC1 与侧装手轮子件 oC2 (CPVX002)
    oC1 = CONE(s, R1=(D / 2.0), R2=0.0, H=(L - vTH)).rotateY(180).translate((0, 0, (L - vTH)))
    if (HD <= 0.0): HD = D
    if (HL <= 0.0): HL = (D * 0.75)
    if (HP <= 0.0): HP = (L * 0.75)
    oC2 = CPVX002(s, D=HD, L=HL).rotateY(90.0).rotateY((-HA2)).rotateZ((90.0 - HA1)).translate((0.0, 0.0, HP))

    oTH.uniteWith(oC1); oC1.erase()
    oTH.uniteWith(oC2); oC2.erase()

# --- 主部件 2：角阀/三通阀体 + 执行机构总成 CPVA003513 ---
def CPVA003513(s, D1=114.3, D2=0.0, L1=175.0, L2=0.0, H1=220.0, H2=0.0,
               W1=0.0, W2=0.0, HB=220.0, WB=240.0, LB=260.0, A=0.0, OF=-1.0,
               B1=22.0, B2=0.0, DA=225.0, HA=345.0, A1=90.0, A2=90.0, P=0,
               HD=225.0, HL=150.0, HP=300.0, HA1=0.0, HA2=0.0, ID='CPVA003513', **kw):
    vC = CPVA003CORRV(D1=D1, D2=D2, L1=L1, L2=L2, H1=H1, H2=H2, B1=B1, B2=B2,
                      W1=W1, W2=W2, LB=LB, WB=WB, HB=HB, A=A, OF=OF, L3=0.0, L4=0.0, I1=None, I2=None)
    aC = CPVA003CORRA(A=vC[11], P=P, L=vC[33], W=vC[34], H=vC[35], M=0)

    # 1. 实例化阀体 oV 与顶部执行机构 oA
    oV = CPVA003000(s, D1=vC[0], D2=vC[1], L1=vC[8], L2=vC[9], LB=vC[33], WB=vC[34], HB=vC[35],
                    H1=vC[4], H2=vC[5], B1=vC[29], B2=vC[30], W1=vC[38], W2=vC[39], A=vC[11], OF=vC[18])
    oA = CPVX513(s, D=DA, L=(HA - aC[2]), HD=HD, HL=HL, HP=(HP - aC[2]), HA1=HA1, HA2=HA2).rotateX((90.0 - A2)).rotateY((90.0 - A1))
    oA.translate((0, 0, aC[2])).rotateX(aC[0]).rotateZ(aC[1])

    # 2. 直接内省继承 oV 阀体的两个法兰端口坐标与法向向量
    s.setPoint(oV.pointAt(0), oV.directionAt(0), vC[40])
    s.setPoint(oV.pointAt(1), oV.directionAt(1), vC[41])

    # 3. 种子圆柱 oTMP 合并阀体与执行机构，最后减去阀体内流道 oC7
    oTMP = CYLINDER(s, R=0.01, H=0.01, O=0.0)
    oTMP.uniteWith(oV); oV.erase()
    oTMP.uniteWith(oA); oA.erase()
    if (vC[18] > 0.0):
        oC7 = CPVA003000_Drill(s, D1=vC[0], D2=vC[1], OF=vC[18], L1=vC[2], L2=vC[3], A=vC[10])
        oTMP.subtractFrom(oC7); oC7.erase()
```

---

### 典范 19：`CPVI013000` —— `ELLIPSOIDSEGMENT` 鼓形阀体与双端 `CPFBO` 法兰拼装阀
- **原厂路径**：`varmain/valvsub/cpvi013sub/cpvi013000sub/cpvi013000.pyc`
- **工程亮点**：使用 `ELLIPSOIDSEGMENT(s, RX=..., RY=..., A1=360.0, A2=0.0, A3=0.0, A4=180.0)` 构建全周完整的橄榄形/椭球形流线阀腔 `oC1`，两端合并 `CPFBO` 法兰盘 `oF1, oF2`，最后用 `CPVI013000_Drill` 挖穿流道。

#### 参考示例源码与逐行几何注释
```python
def CPVI013000(s, D1=114.3, D2=0.0, L=350.0, LS=0.0, H1=220.0, H2=0.0,
               W1=0.0, W2=0.0, OF=-1.0, B1=22.0, B2=0.0, ID='CPVI013000', **kw):
    vC = CPVI013CORRV(D1=D1, D2=D2, L=L, LS=LS, H1=H1, H2=H2, B1=B1, B2=B2,
                      W1=W1, W2=W2, OF=OF, L1=0.0, L2=0.0, I1=None, I2=None)
    # 1. 左右两端法兰盘 CPFBO
    oF1 = CPFBO(s, L=vC[30], D=vC[36], W=vC[37]).rotateX(vC[34]) if (vC[30] > 0.0) else None
    oF2 = CPFBO(s, L=vC[31], D=vC[38], W=vC[39]).rotateX(vC[35]).translate((((vC[3] + vC[4]) + vC[30]), 0, 0)) if (vC[31] > 0.0) else None

    # 2. 中部完整椭球阀体 (A1=360°, A3=0°~A4=180°)
    oC1 = ELLIPSOIDSEGMENT(s, RX=(vC[42] / 2.0), RY=vC[41], A1=360.0, A2=0.0, A3=0.0, A4=180.0).translate(((vC[30] + (vC[42] / 2.0)), 0.0, 0.0))
    if oF1:
        oC1.uniteWith(oF1); oF1.erase()
    if oF2:
        oC1.uniteWith(oF2); oF2.erase()

    # 3. 减去阀体内部锥形过渡流道
    if (vC[17] > 0.0):
        oC5 = CPVI013000_Drill(s, D1=vC[0], D2=vC[1], L1=vC[3], L2=vC[4], H1=vC[36], H2=vC[38], OF=vC[17]).translate((vC[30], 0.0, 0.0))
        oC1.subtractFrom(oC5); oC5.erase()

    s.setPoint(vC[11], vC[12], vC[34])
    s.setPoint(vC[13], vC[14], vC[35])
```

---

## 阀门写库要求（见 SKILL.md 铁律 25）

阀门写入元件库或等级库时，`Valve` 行必须同时写入 `ActuatorHeight`、`ActuatorWidth`、`ActuatorType` 和非空的 `Valve.Length`；角式阀（ISO `TYPE=VALVE-ANGLE`）的 `ValveAlignment` 写 `Angle`。尺寸取脚本参数中的操作机构尺寸，不凭空编数。自带执行机构几何的脚本不需要补 `ValveActuator` / `ValveActuatorMap`。

---

## JB/T 93—202X 阀门操作件子组件（`references/assets/jbt93/`）

随技能提供 4 套国标阀门操作件源码与规格表（表 1–表 5 共 89 项规格，详见 `references/assets/jbt93/README_JBT93.md`）。全部遵循**统一装配约定**：原点 `(0,0,0)` 在轮毂底面中心、阀杆轴向 **`+Z` 向上**；主阀调用时**必传 `AS_COMPONENT=1`**（不注册端口，避免污染 `S1/S2`），需要独立分色时传 `COLOR_ACI`（`1~255`）并保持独立实体，**不要与阀体 `uniteWith`**。

| 脚本名 | 适用阀型 | `TYPE` 型式 | 规格范围 |
| :--- | :--- | :--- | :--- |
| **`JBT93_SPANNER`** | 球阀、旋塞阀扳手 | `0`=A型(平行) / `1`=B型(45°) | `S=8~24`（16 项） |
| **`JBT93_HANDLE`** | 手柄 | `0`=A型(方孔) / `1`=B型(键槽圆孔) | `L=200~600`（13 项） |
| **`JBT93_HANDWHEEL_UMBRELLA`** | 闸阀、截止阀伞形手轮 | `0`=A型(标准) / `1`=B型(直方孔) | `D=50~400`（14 项） |
| **`JBT93_HANDWHEEL_FLAT`** | 平形手轮（含重型） | `0`=A圆孔 / `1`=B锥方孔 / `2`=C螺纹 / `3`=D深轮缘 | `D=120~1000`（46 项） |

```python
from JBT93_HANDWHEEL_UMBRELLA import JBT93_HANDWHEEL_UMBRELLA
o_hw = JBT93_HANDWHEEL_UMBRELLA(
    s, D=200.0, H1=46.0, H=22.0, D1=34.0, D2=40.0, S_HOLE=14.0,
    N_SPOKE=3, B2=26.0, H2=13.0, B3=20.0, H3=10.0, H_RIM=22.0, B_RIM=26.0,
    TYPE=0, COLOR_ACI=1, AS_COMPONENT=1
).translate((0.0, 0.0, z_stem_top))
```

## 其他常用可复用子组件速查

需要以下通用件时优先参考对应源码/目录，避免重复造轮子（原厂全量 680+ 子组件见 `references/api/04_reusable_components_catalog.md`）：

| 类别 | 可直接参考的脚本 / 函数 | 位置 |
| :--- | :--- | :--- |
| 电动/齿轮/气动执行机构 | `ACTUATOR_ELECTRIC_MULTI`、`ACTUATOR_GEAR_PNEU_MANUAL` | `pyscripts/custom_scripts/03_valves/` |
| 原厂手轮/扳手/执行器 | `CPVX001~008`(手柄/手轮)、`CPVX016~021`(齿轮箱)、`CPVX064~065`(电动)、`CPVX512~513`(气动薄膜) | `varmain.valvsub.cpvxsub.*` |
| 法兰、盲板与垫片 | `FLANGE_WN_HGT20592`、`FLANGE_BL_HGT20592`、`BLIND_FIGURE8_HGT21547`、`GASKET_SPIRAL_HGT20610` | `pyscripts/custom_scripts/01_flanges/` |
| 紧固件与型钢 | `CNUT6_001`（六角螺母）、`CBOLT_001`（螺栓）、`CSTE_*`（工字钢/角钢/槽钢） | `varmain.var_basic`（详见 `03_var_basic_and_math_api.md`） |
| 管卡与支吊架基础件 | `CSGC000`（U型螺栓）、`CSGC002`（双耳管卡）、`CSGB000`（T型滑托） | `varmain.supportssub.*` |
