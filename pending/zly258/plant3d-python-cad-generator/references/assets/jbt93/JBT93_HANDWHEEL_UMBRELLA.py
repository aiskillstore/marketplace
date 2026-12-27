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
    TooltipShort=u"JB/T 93 伞形手轮",
    TooltipLong=u"JB/T 93-202X 阀门零部件 A型/B型伞形手轮参数化构件(原点为轮毂底面中心，阀杆轴向+Z，轮缘顶面位于Z=H1)",
    LengthUnit="mm"
)
@group("MainDimensions", TooltipLong=u"JB/T 93-202X 表3 伞形手轮主要结构尺寸")
@param(D=LENGTH, TooltipShort=u"手轮外径 D", TooltipLong=u"伞形手轮轮缘最大外径 D (mm)")
@param(H1=LENGTH, TooltipShort=u"手轮总高 H1", TooltipLong=u"轮毂底面至轮缘顶面总高度 H1 (mm)")
@param(H=LENGTH, TooltipShort=u"轮毂高度 H", TooltipLong=u"中心轮毂高度 H (mm)")
@param(D1=LENGTH, TooltipShort=u"轮毂上径 d1", TooltipLong=u"轮毂上端外径 d1 (mm)")
@param(D2=LENGTH, TooltipShort=u"轮毂下径 d2", TooltipLong=u"轮毂下端外径 d2 (mm)")
@param(S_HOLE=LENGTH, TooltipShort=u"方孔尺寸 S", TooltipLong=u"轮毂安装方孔边长 S1 或 S (mm)")
@param(N_SPOKE=INT, TooltipShort=u"轮辐根数", TooltipLong=u"轮辐数量，通常为3或5")
@param(B2=LENGTH, TooltipShort=u"轮辐根宽 b2", TooltipLong=u"轮辐近轮毂端宽度 b2 (mm)")
@param(H2=LENGTH, TooltipShort=u"轮辐根厚 h2", TooltipLong=u"轮辐近轮毂端厚度 h2 (mm)")
@param(B3=LENGTH, TooltipShort=u"轮辐端宽 b3", TooltipLong=u"轮辐近轮缘端宽度 b3 (mm)")
@param(H3=LENGTH, TooltipShort=u"轮辐端厚 h3", TooltipLong=u"轮辐近轮缘端厚度 h3 (mm)")
@param(H_RIM=LENGTH, TooltipShort=u"轮缘高度 h", TooltipLong=u"轮缘截面高度 h (mm)")
@param(B_RIM=LENGTH, TooltipShort=u"轮缘宽度 b", TooltipLong=u"轮缘截面径向宽度 b (mm)")
@param(TYPE=ENUM, TooltipShort=u"结构型式", TooltipLong=u"0为A型(标准伞形手轮)，1为B型(直方孔伞形手轮)")
@enum(0, u"A型-标准伞形手轮")
@enum(1, u"B型-直方孔伞形手轮")
@param(COLOR_ACI=INT, TooltipShort=u"ACI颜色索引", TooltipLong=u"AutoCAD ACI颜色号，0表示不设色使用默认灰")
@param(AS_COMPONENT=INT, TooltipShort=u"子组件模式", TooltipLong=u"0为独立构件(注册端口)，1为被阀门脚本调用(不注册端口)")
def JBT93_HANDWHEEL_UMBRELLA(s, D=200.0, H1=46.0, H=22.0, D1=34.0, D2=40.0, S_HOLE=14.0, N_SPOKE=3, B2=26.0, H2=13.0, B3=20.0, H3=10.0, H_RIM=22.0, B_RIM=26.0, TYPE=0, COLOR_ACI=0, AS_COMPONENT=0, ID=u'JBT93_HANDWHEEL_UMBRELLA', **kw):
    D = max(float(D), 30.0)
    H1 = max(float(H1), 10.0)
    H = max(float(H), 6.0)
    D1 = max(float(D1), 10.0)
    D2 = max(float(D2), 10.0)
    S_HOLE = max(float(S_HOLE), 3.0)
    n_sp = max(int(N_SPOKE), 3)
    B2 = max(float(B2), 4.0)
    H2 = max(float(H2), 3.0)
    B3 = max(float(B3), 4.0)
    H3 = max(float(H3), 3.0)
    H_RIM = max(float(H_RIM), 4.0)
    B_RIM = max(float(B_RIM), 4.0)
    aci = int(COLOR_ACI)
    as_comp = int(AS_COMPONENT)

    r_bot = max(D2 * 0.5, S_HOLE * 0.72 + 1.5)
    r_top = max(D1 * 0.5, S_HOLE * 0.72 + 1.5)

    # 1. 轴对齐中心轮毂根体 (圆台或圆柱)
    if abs(r_bot - r_top) < 0.05:
        o_root = CYLINDER(s, R=r_bot, H=H, O=0.0)
    else:
        o_root = CONE(s, R1=r_bot, R2=r_top, H=H, E=0.0)

    # 2. 伞形轮缘 (TORUS, 顶面位于 Z = H1)
    r_tube = min(B_RIM, H_RIM) * 0.5
    r_major = max(D * 0.5 - r_tube, r_tube + 2.0)
    z_rim = max(H1 - r_tube, H * 0.5)
    o_rim = TORUS(s, R1=r_major, R2=r_tube).translate((0.0, 0.0, z_rim))
    o_root.uniteWith(o_rim)
    o_rim.erase()

    # 3. 倾斜轮辐圆周阵列
    r_start = min(r_bot, r_top) * 0.65
    z_start = H * 0.5
    r_end = r_major
    z_end = z_rim
    dr = max(r_end - r_start, 2.0)
    dz = z_end - z_start
    spoke_len = math.hypot(dr, dz) + 2.0
    pitch_deg = math.degrees(math.atan2(dz, dr))
    w_sp = 0.5 * (B2 + B3)
    t_sp = 0.5 * (H2 + H3)
    r_mid = 0.5 * (r_start + r_end)
    z_mid = 0.5 * (z_start + z_end)

    for i in range(n_sp):
        ang_z = 360.0 * float(i) / float(n_sp)
        o_sp = BOX(s, L=w_sp, W=t_sp, H=spoke_len).rotateY(-pitch_deg).translate((r_mid, 0.0, z_mid)).rotateZ(ang_z)
        o_root.uniteWith(o_sp)
        o_sp.erase()

    # 4. 临时刀具: 轮毂中心方孔
    o_hole = BOX(s, L=S_HOLE, W=H + 2.0, H=S_HOLE).translate((0.0, 0.0, H * 0.5))
    o_root.subtractFrom(o_hole)
    o_hole.erase()

    if aci > 0:
        o_root.setColor(aci)

    if as_comp == 0:
        s.setPoint((0.0, 0.0, 0.0), (0.0, 0.0, -1.0))

    return o_root
