# -*- coding: utf-8 -*-
import sys
try:
    reload(sys)
    sys.setdefaultencoding('utf-8')
except (NameError, AttributeError):
    pass

from varmain.primitiv import *
from varmain.var_basic import *
from varmain.custom import *

@activate(
    Group="Actuator",
    Ports="1",
    TooltipShort=u"JB/T 93 阀门手柄",
    TooltipLong=u"JB/T 93-202X 阀门零部件 A型方孔/B型键槽圆孔T形手柄参数化构件(原点为轮毂底面中心，阀杆轴向+Z，握杆沿X轴对称延伸)",
    LengthUnit="mm"
)
@group("MainDimensions", TooltipLong=u"JB/T 93-202X 表2 手柄主要结构尺寸")
@param(L=LENGTH, TooltipShort=u"手柄总长 L", TooltipLong=u"T形手柄左右两端总长度 L (mm)")
@param(D1=LENGTH, TooltipShort=u"握杆直径 d1", TooltipLong=u"左右圆杆直径 d1 (mm)")
@param(H=LENGTH, TooltipShort=u"轮毂高度 H", TooltipLong=u"A型轮毂高度 H 或 B型轮毂高度 H1 (mm)")
@param(SR=LENGTH, TooltipShort=u"轮毂半径 SR", TooltipLong=u"A型外球面半径 SR 或 B型外球面半径 SR1 (mm)")
@param(S=LENGTH0, TooltipShort=u"A型方孔 S", TooltipLong=u"A型方孔边长 S，B型时填0 (mm)")
@param(D_BORE=LENGTH0, TooltipShort=u"B型圆孔 d", TooltipLong=u"B型中心圆孔直径 d，A型时填0 (mm)")
@param(KEY_B=LENGTH0, TooltipShort=u"键槽宽度 B", TooltipLong=u"B型键槽宽度 B，A型时填0 (mm)")
@param(KEY_T=LENGTH0, TooltipShort=u"键槽总深 t", TooltipLong=u"B型孔底至键槽顶距离 t，A型时填0 (mm)")
@param(TYPE=ENUM, TooltipShort=u"结构型式", TooltipLong=u"0为A型(方孔)，1为B型(圆孔带键槽)")
@enum(0, u"A型-方孔手柄")
@enum(1, u"B型-键槽圆孔手柄")
@param(COLOR_ACI=INT, TooltipShort=u"ACI颜色索引", TooltipLong=u"AutoCAD ACI颜色号，0表示不设色使用默认灰")
@param(AS_COMPONENT=INT, TooltipShort=u"子组件模式", TooltipLong=u"0为独立构件(注册端口)，1为被阀门脚本调用(不注册端口)")
def JBT93_HANDLE(s, L=300.0, D1=18.0, H=22.0, SR=20.0, S=14.0, D_BORE=0.0, KEY_B=0.0, KEY_T=0.0, TYPE=0, COLOR_ACI=0, AS_COMPONENT=0, ID=u'JBT93_HANDLE', **kw):
    L = max(float(L), 60.0)
    D1 = max(float(D1), 6.0)
    H = max(float(H), D1)
    SR = max(float(SR), D1 * 0.65)
    S = max(float(S), 0.0)
    D_BORE = max(float(D_BORE), 0.0)
    KEY_B = max(float(KEY_B), 0.0)
    KEY_T = max(float(KEY_T), 0.0)
    t_code = int(TYPE)
    aci = int(COLOR_ACI)
    as_comp = int(AS_COMPONENT)

    if t_code == 0:
        r_hub = max(SR, S * 0.72 + 2.0)
    else:
        r_hub = max(SR, D_BORE * 0.5 + 3.0)

    # 1. 轴对齐中心轮毂根体
    o_root = CYLINDER(s, R=r_hub, H=H, O=0.0)

    # 2. 对称双侧握杆 (沿 X 轴 [-L/2, +L/2], 中心在 Z=H/2)
    r_bar = D1 * 0.5
    bar_len = max(L - D1, 10.0)
    o_bar = CYLINDER(s, R=r_bar, H=bar_len, O=0.0).rotateY(90.0).translate((-bar_len * 0.5, 0.0, H * 0.5))
    o_root.uniteWith(o_bar)
    o_bar.erase()

    # 两端球形倒圆端头
    o_cap_l = SPHERE(s, R=r_bar).translate((-bar_len * 0.5, 0.0, H * 0.5))
    o_root.uniteWith(o_cap_l)
    o_cap_l.erase()

    o_cap_r = SPHERE(s, R=r_bar).translate((bar_len * 0.5, 0.0, H * 0.5))
    o_root.uniteWith(o_cap_r)
    o_cap_r.erase()

    # 3. 临时刀具: 中心安装孔
    if t_code == 0 and S > 0.5:
        o_hole = BOX(s, L=S, W=H + 2.0, H=S).translate((0.0, 0.0, H * 0.5))
        o_root.subtractFrom(o_hole)
        o_hole.erase()
    elif t_code == 1 and D_BORE > 0.5:
        r_bore = min(D_BORE * 0.5, r_hub - 1.5)
        o_hole = CYLINDER(s, R=r_bore, H=H + 2.0, O=0.0).translate((0.0, 0.0, -1.0))
        if KEY_B > 0.5 and KEY_T > D_BORE:
            key_depth = KEY_T - D_BORE * 0.5
            # 键槽沿 +Y 方向切出 (BOX: H->X, L->Y, W->Z)
            o_key = BOX(s, L=key_depth + 2.0, W=H + 2.0, H=KEY_B).translate((0.0, (key_depth - 2.0) * 0.5 + 1.0, H * 0.5))
            o_hole.uniteWith(o_key)
            o_key.erase()
        o_root.subtractFrom(o_hole)
        o_hole.erase()

    if aci > 0:
        o_root.setColor(aci)

    if as_comp == 0:
        s.setPoint((0.0, 0.0, 0.0), (0.0, 0.0, -1.0))

    return o_root
