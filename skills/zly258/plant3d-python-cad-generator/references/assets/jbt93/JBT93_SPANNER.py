# -*- coding: utf-8 -*-
import math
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
    TooltipShort=u"JB/T 93 阀门扳手",
    TooltipLong=u"JB/T 93-202X 阀门零部件 A型/B型扳手参数化构件(可独立使用或作为阀门子组件调用，原点为轮毂底面中心，阀杆轴向+Z，手柄沿+X延伸)",
    LengthUnit="mm"
)
@group("MainDimensions", TooltipLong=u"JB/T 93-202X 表1 扳手主要结构尺寸")
@param(S=LENGTH, TooltipShort=u"方孔边长 S", TooltipLong=u"阀杆方头配合方孔边长 S (mm)")
@param(L=LENGTH, TooltipShort=u"扳手总长 L", TooltipLong=u"轮毂中心至手柄末端总长度 L (mm)")
@param(H=LENGTH, TooltipShort=u"头部高度 H", TooltipLong=u"扳手轮毂头部高度 H (mm)")
@param(SR=LENGTH, TooltipShort=u"头部半径 SR", TooltipLong=u"扳手轮毂外圆弧半径 SR (mm)")
@param(H1=LENGTH, TooltipShort=u"手柄总高 H1", TooltipLong=u"轮毂底面至手柄顶面总高度 H1 (mm)")
@param(B=LENGTH, TooltipShort=u"头部宽度 b", TooltipLong=u"扳手头部及颈部宽度 b (mm)")
@param(B1=LENGTH, TooltipShort=u"手柄宽度 b1", TooltipLong=u"手柄握持段截面宽度 b1 (mm)")
@param(H2=LENGTH, TooltipShort=u"手柄高度 H2", TooltipLong=u"手柄握持段截面高度 H2 (mm)")
@param(END_D=LENGTH0, TooltipShort=u"末端孔径 d", TooltipLong=u"手柄末端挂孔直径 d，0表示无挂孔 (mm)")
@param(TYPE=ENUM, TooltipShort=u"结构型式", TooltipLong=u"0为A型(方孔平行手柄轴线)，1为B型(方孔旋转45度)")
@enum(0, u"A型-方孔平行手柄")
@enum(1, u"B型-方孔旋转45度")
@param(COLOR_ACI=INT, TooltipShort=u"ACI颜色索引", TooltipLong=u"AutoCAD ACI颜色号，0表示不设色使用默认灰")
@param(AS_COMPONENT=INT, TooltipShort=u"子组件模式", TooltipLong=u"0为独立构件(注册端口)，1为被阀门脚本调用(不注册端口)")
def JBT93_SPANNER(s, S=14.0, L=250.0, H=16.0, SR=22.0, H1=35.0, B=30.0, B1=10.0, H2=8.0, END_D=8.0, TYPE=0, COLOR_ACI=0, AS_COMPONENT=0, ID=u'JBT93_SPANNER', **kw):
    S = max(float(S), 2.0)
    L = max(float(L), 40.0)
    H = max(float(H), 4.0)
    SR = max(float(SR), S * 0.72 + 2.0)
    H1 = max(float(H1), H)
    B = max(float(B), S + 4.0)
    B1 = max(float(B1), 4.0)
    H2 = max(float(H2), 2.0)
    END_D = max(float(END_D), 0.0)
    t_code = int(TYPE)
    aci = int(COLOR_ACI)
    as_comp = int(AS_COMPONENT)

    r_hub = max(SR, S * 0.72 + 2.0)
    r_end = max(B1 * 0.65, END_D * 0.5 + 2.5)
    z_arm_top = max(H1, H)
    z_arm_mid = max(z_arm_top - H2 * 0.5, H * 0.5)

    # 1. 轴对齐轮毂根体 (Origin = 轮毂底面中心, +Z 向上)
    o_root = CYLINDER(s, R=r_hub, H=H, O=0.0)

    # 2. 斜向过渡颈部 (从轮毂过渡至手柄水平段)
    x_neck_start = r_hub * 0.50
    dz_neck = z_arm_mid - H * 0.5
    x_neck_end = min(r_hub + max(abs(dz_neck) * 1.30, 10.0), L * 0.48)
    dx_neck = max(x_neck_end - x_neck_start, 6.0)
    neck_len = math.hypot(dx_neck, dz_neck) + 4.0
    pitch_deg = math.degrees(math.atan2(dz_neck, dx_neck))
    w_neck = min(B * 0.65, max(B1 * 1.25, 8.0))
    h_neck = max(H2, min(H * 0.55, 10.0))

    o_neck = BOX(s, L=w_neck, W=h_neck, H=neck_len).rotateY(-pitch_deg).translate((
        0.5 * (x_neck_start + x_neck_end),
        0.0,
        0.5 * (H * 0.5 + z_arm_mid)
    ))
    o_root.uniteWith(o_neck)
    o_neck.erase()

    # 3. 水平手柄主臂
    x_arm_end = max(L - r_end, x_neck_end + 4.0)
    arm_len = max(x_arm_end - (x_neck_end - 2.0), 4.0)
    o_arm = BOX(s, L=B1, W=H2, H=arm_len).translate((
        (x_neck_end - 2.0) + arm_len * 0.5,
        0.0,
        z_arm_mid
    ))
    o_root.uniteWith(o_arm)
    o_arm.erase()

    # 4. 末端圆头
    o_end = CYLINDER(s, R=r_end, H=H2, O=0.0).translate((x_arm_end, 0.0, z_arm_mid - H2 * 0.5))
    o_root.uniteWith(o_end)
    o_end.erase()

    # 5. 临时刀具: 轮毂方孔 (A型0度 / B型45度)
    o_hole = BOX(s, L=S, W=H + 2.0, H=S)
    if t_code == 1:
        o_hole.rotateZ(45.0)
    o_hole.translate((0.0, 0.0, H * 0.5))
    o_root.subtractFrom(o_hole)
    o_hole.erase()

    # 6. 临时刀具: 末端挂孔
    if END_D > 0.5 and (END_D * 0.5) < (r_end - 0.8):
        o_eh = CYLINDER(s, R=END_D * 0.5, H=H2 + 2.0, O=0.0).translate((x_arm_end, 0.0, z_arm_mid - H2 * 0.5 - 1.0))
        o_root.subtractFrom(o_eh)
        o_eh.erase()

    if aci > 0:
        o_root.setColor(aci)

    if as_comp == 0:
        s.setPoint((0.0, 0.0, 0.0), (0.0, 0.0, -1.0))

    return o_root
