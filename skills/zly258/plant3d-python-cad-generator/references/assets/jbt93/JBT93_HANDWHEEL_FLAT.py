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
    TooltipShort=u"JB/T 93 平形手轮",
    TooltipLong=u"JB/T 93-202X 阀门零部件 A/B/C/D型平形手轮参数化构件(原点为轮毂底面中心，阀杆轴向+Z)",
    LengthUnit="mm"
)
@group("MainDimensions", TooltipLong=u"JB/T 93-202X 表4与表5 平形手轮主要结构尺寸")
@param(D=LENGTH, TooltipShort=u"手轮外径 D", TooltipLong=u"平形手轮轮缘最大外径 D (mm)")
@param(H=LENGTH, TooltipShort=u"轮毂高度 H", TooltipLong=u"轮毂总高度 H 或 B型 H1 (mm)")
@param(D1=LENGTH, TooltipShort=u"轮毂上径 d1", TooltipLong=u"轮毂上端外径 d1 或 d3 (mm)")
@param(D2=LENGTH, TooltipShort=u"轮毂下径 d2", TooltipLong=u"轮毂下端外径 d2 或 d4 (mm)")
@param(N_SPOKE=INT, TooltipShort=u"轮辐根数", TooltipLong=u"轮辐数量，3、5、6或7")
@param(B1=LENGTH, TooltipShort=u"轮辐根宽 b1", TooltipLong=u"轮辐近轮毂端宽度 b1 (mm)")
@param(H1_SP=LENGTH, TooltipShort=u"轮辐根厚 h1", TooltipLong=u"轮辐近轮毂端厚度 h1 (mm)")
@param(B2=LENGTH, TooltipShort=u"轮辐端宽 b2", TooltipLong=u"轮辐近轮缘端宽度 b2 (mm)")
@param(H2_SP=LENGTH, TooltipShort=u"轮辐端厚 h2", TooltipLong=u"轮辐近轮缘端厚度 h2 (mm)")
@param(H_RIM=LENGTH, TooltipShort=u"轮缘高度 h", TooltipLong=u"轮缘截面高度 h 或 D型 L8 (mm)")
@param(B_RIM=LENGTH, TooltipShort=u"轮缘宽度 b", TooltipLong=u"轮缘截面径向宽度 b (mm)")
@param(D_BORE=LENGTH0, TooltipShort=u"圆孔或螺纹径", TooltipLong=u"A型圆孔直径 d 或 C型螺纹大径 M (mm)")
@param(KEY_B=LENGTH0, TooltipShort=u"键槽宽度 B", TooltipLong=u"A型键槽宽度 B (mm)")
@param(KEY_T=LENGTH0, TooltipShort=u"键槽总深 t", TooltipLong=u"A型孔底至键槽顶距离 t (mm)")
@param(S_HOLE=LENGTH0, TooltipShort=u"方孔尺寸 S", TooltipLong=u"B型 S1 或 D型 S 方孔边长 (mm)")
@param(D5=LENGTH0, TooltipShort=u"C型沉孔径 d5", TooltipLong=u"C型底部沉孔直径 d5 (mm)")
@param(H3=LENGTH0, TooltipShort=u"C型沉孔深 h3", TooltipLong=u"C型底部沉孔深度 h3 (mm)")
@param(TYPE=ENUM, TooltipShort=u"结构型式", TooltipLong=u"0为A型圆孔键槽，1为B型方孔，2为C型螺纹沉孔，3为D型重型平形手轮")
@enum(0, u"A型-圆孔键槽平形手轮")
@enum(1, u"B型-锥方孔平形手轮")
@enum(2, u"C型-螺纹沉孔平形手轮")
@enum(3, u"D型-重型深轮缘平形手轮")
@param(COLOR_ACI=INT, TooltipShort=u"ACI颜色索引", TooltipLong=u"AutoCAD ACI颜色号，0表示不设色使用默认灰")
@param(AS_COMPONENT=INT, TooltipShort=u"子组件模式", TooltipLong=u"0为独立构件(注册端口)，1为被阀门脚本调用(不注册端口)")
def JBT93_HANDWHEEL_FLAT(s, D=200.0, H=24.0, D1=55.0, D2=60.0, N_SPOKE=3, B1=24.0, H1_SP=12.0, B2=20.0, H2_SP=10.0, H_RIM=20.0, B_RIM=25.0, D_BORE=32.0, KEY_B=5.0, KEY_T=34.1, S_HOLE=0.0, D5=0.0, H3=0.0, TYPE=0, COLOR_ACI=0, AS_COMPONENT=0, ID=u'JBT93_HANDWHEEL_FLAT', **kw):
    D = max(float(D), 60.0)
    H = max(float(H), 10.0)
    D1 = max(float(D1), 16.0)
    D2 = max(float(D2), 16.0)
    n_sp = max(int(N_SPOKE), 3)
    B1 = max(float(B1), 6.0)
    H1_SP = max(float(H1_SP), 4.0)
    B2 = max(float(B2), 6.0)
    H2_SP = max(float(H2_SP), 4.0)
    H_RIM = max(float(H_RIM), 6.0)
    B_RIM = max(float(B_RIM), 6.0)
    D_BORE = max(float(D_BORE), 0.0)
    KEY_B = max(float(KEY_B), 0.0)
    KEY_T = max(float(KEY_T), 0.0)
    S_HOLE = max(float(S_HOLE), 0.0)
    D5 = max(float(D5), 0.0)
    H3 = max(float(H3), 0.0)
    t_code = int(TYPE)
    aci = int(COLOR_ACI)
    as_comp = int(AS_COMPONENT)

    r_bot = D2 * 0.5
    r_top = D1 * 0.5

    # 1. 轴对齐中心轮毂根体
    if abs(r_bot - r_top) < 0.05:
        o_root = CYLINDER(s, R=r_bot, H=H, O=0.0)
    else:
        o_root = CONE(s, R1=r_bot, R2=r_top, H=H, E=0.0)

    # 2. 轮缘构建
    if t_code == 3:
        # D型重型深轮缘: 顶部与轮毂总高 H 齐平
        r_outer = D * 0.5
        r_inner = max(r_outer - B_RIM, max(r_bot, r_top) + 6.0)
        z_rim_bot = max(H - H_RIM, 0.0)
        z_rim_mid = z_rim_bot + H_RIM * 0.5
        o_rim = CYLINDER(s, R=r_outer, H=H_RIM, O=r_inner).translate((0.0, 0.0, z_rim_bot))
        o_root.uniteWith(o_rim)
        o_rim.erase()
        r_sp_end = 0.5 * (r_outer + r_inner)
    else:
        # A/B/C型平形手轮: 轮缘中心与轮毂中面 Z=H/2 对齐
        r_tube = min(B_RIM, H_RIM) * 0.5
        r_major = max(D * 0.5 - r_tube, r_tube + 4.0)
        z_rim_mid = H * 0.5
        o_rim = TORUS(s, R1=r_major, R2=r_tube).translate((0.0, 0.0, z_rim_mid))
        o_root.uniteWith(o_rim)
        o_rim.erase()
        r_sp_end = r_major

    # 3. 径向轮辐圆周阵列
    r_sp_start = min(r_bot, r_top) * 0.65
    z_sp_start = H * 0.5
    dr = max(r_sp_end - r_sp_start, 4.0)
    dz = z_rim_mid - z_sp_start
    spoke_len = math.hypot(dr, dz) + 2.0
    pitch_deg = math.degrees(math.atan2(dz, dr))
    w_sp = 0.5 * (B1 + B2)
    t_sp = 0.5 * (H1_SP + H2_SP)
    r_mid = 0.5 * (r_sp_start + r_sp_end)
    z_mid = 0.5 * (z_sp_start + z_rim_mid)

    for i in range(n_sp):
        ang_z = 360.0 * float(i) / float(n_sp)
        o_sp = BOX(s, L=w_sp, W=t_sp, H=spoke_len).rotateY(-pitch_deg).translate((r_mid, 0.0, z_mid)).rotateZ(ang_z)
        o_root.uniteWith(o_sp)
        o_sp.erase()

    # 4. 临时刀具: 按型式切出中心孔
    if t_code == 0 and D_BORE > 0.5:
        r_bore = min(D_BORE * 0.5, min(r_bot, r_top) - 1.5)
        o_hole = CYLINDER(s, R=r_bore, H=H + 2.0, O=0.0).translate((0.0, 0.0, -1.0))
        if KEY_B > 0.5 and KEY_T > D_BORE:
            key_depth = KEY_T - D_BORE * 0.5
            o_key = BOX(s, L=key_depth + 2.0, W=H + 2.0, H=KEY_B).translate((0.0, (key_depth - 2.0) * 0.5 + 1.0, H * 0.5))
            o_hole.uniteWith(o_key)
            o_key.erase()
        o_root.subtractFrom(o_hole)
        o_hole.erase()
    elif (t_code == 1 or t_code == 3) and S_HOLE > 0.5:
        s_cut = min(S_HOLE, min(r_bot, r_top) * 1.35)
        o_hole = BOX(s, L=s_cut, W=H + 2.0, H=s_cut).translate((0.0, 0.0, H * 0.5))
        o_root.subtractFrom(o_hole)
        o_hole.erase()
    elif t_code == 2 and D_BORE > 0.5:
        r_bore = min(D_BORE * 0.5, min(r_bot, r_top) - 1.5)
        o_hole = CYLINDER(s, R=r_bore, H=H + 2.0, O=0.0).translate((0.0, 0.0, -1.0))
        if D5 > D_BORE and H3 > 0.5:
            r_cb = min(D5 * 0.5, r_bot - 1.0)
            o_cb = CYLINDER(s, R=r_cb, H=min(H3, H - 2.0) + 1.0, O=0.0).translate((0.0, 0.0, -1.0))
            o_hole.uniteWith(o_cb)
            o_cb.erase()
        o_root.subtractFrom(o_hole)
        o_hole.erase()

    if aci > 0:
        o_root.setColor(aci)

    if as_comp == 0:
        s.setPoint((0.0, 0.0, 0.0), (0.0, 0.0, -1.0))

    return o_root
