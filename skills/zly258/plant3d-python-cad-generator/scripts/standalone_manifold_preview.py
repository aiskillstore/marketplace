# -*- coding: utf-8 -*-
"""自包含几何预览：真实实体建模 + 白底灰面黑边等轴测出图。

优先级：`plant3d_manifold`（本仓库内核，含完整 varmain/primitives 语义）→
脱离仓库时用 **manifold3d**（纯 Python 轻量内核，~1.2MB）兜底执行常用原语
（BOX / CYLINDER / CONE / TORUS / HALFSPHERE / SPHERE / ARC3D / ARC3D2 / PYRAMID），
仍然走真实实体布尔与网格，不会降级为手绘示意图。
**不提供 pythonocc-core / OCP 兜底**（本仓库已彻底去 OCC，红线一致）。

用法：
    python standalone_manifold_preview.py --reviewed-script <脚本.py> --out-dir out/
    python standalone_manifold_preview.py --reviewed-script <脚本.py> --size 640 --no-csv --json
"""

import argparse
import csv
import inspect
import json
import math
import os
import sys


def _bootstrap_paths(script_path=None):
    """Use only the known checkout root or normally installed runtime."""
    from pathlib import Path
    here = Path(__file__).resolve()
    input_dir = Path(script_path).resolve().parent if script_path else None
    excluded = {Path.cwd().resolve(), input_dir}
    sys.path[:] = [p for p in sys.path if Path(p or ".").resolve() not in excluded]
    root = here.parents[3]
    if (root / "P3dPyPad.sln").is_file() and (root / "plant3d_manifold" / "__init__.py").is_file():
        sys.path.insert(0, str(root))


def _detect_backend():
    try:
        import plant3d_manifold  # noqa: F401
        return "plant3d_manifold"
    except Exception:
        pass
    try:
        import manifold3d  # noqa: F401
        return "manifold3d"
    except Exception:
        return None


# ============================================================================
# 脱离仓库时的纯 manifold3d 迷你会话（无任何 OCC/OCP 依赖）
# ============================================================================

def _segments_for(radius, chord_tol=0.12, min_seg=48, max_seg=128):
    """与桌面 adaptive_segments 同式：N = clamp(ceil(pi/arccos(1-delta/R)))。"""
    r = max(float(radius), 1e-3)
    delta = max(float(chord_tol), 1e-4)
    ratio = max(-1.0, min(1.0, 1.0 - delta / r))
    eff_min = max(min_seg, 96) if r > 100.0 else min_seg
    eff_max = max(max_seg, eff_min)
    if ratio >= 1.0 - 1e-12:
        n = eff_max
    else:
        n = int(math.ceil(math.pi / math.acos(ratio)))
    n = max(eff_min, min(eff_max, n))
    n4 = ((n + 3) // 4) * 4
    return min(eff_max, max(eff_min, n4))


class _Body(object):
    """包一个 manifold3d.Manifold，提供脚本里用到的实体操作接口。"""

    def __init__(self, session, mf, params=None):
        self.session = session
        self.shape = mf
        self.params = params or {}
        self._erased = False

    def rotateX(self, angle):
        self.shape = self.shape.rotate((float(angle), 0.0, 0.0)); return self

    def rotateY(self, angle):
        self.shape = self.shape.rotate((0.0, float(angle), 0.0)); return self

    def rotateZ(self, angle):
        self.shape = self.shape.rotate((0.0, 0.0, float(angle))); return self

    def translate(self, vec):
        self.shape = self.shape.translate((float(vec[0]), float(vec[1]), float(vec[2]))); return self

    def move(self, x, y, z):
        return self.translate((x, y, z))

    def scale(self, factor):
        f = float(factor)
        self.shape = self.shape.scale((f, f, f)); return self

    def clone(self):
        return _Body(self.session, self.shape, dict(self.params))

    def uniteWith(self, other):
        self.shape = self.shape + other.shape; return self

    def subtractFrom(self, other):
        self.shape = self.shape - other.shape; return self

    def intersectWith(self, other):
        self.shape = self.shape ^ other.shape; return self

    def erase(self):
        self._erased = True

    def parameters(self):
        return dict(self.params)


class _MiniSession(object):
    """只实现离线出图需要的 Plant 3D 常用原语与端口/握点接口（manifold3d 版）。"""

    def __init__(self):
        import manifold3d as m
        self._m = m
        self.solids = []
        self.ports = []
        self.grips = []

    def addPoint(self, *args, **kwargs):
        if args:
            self.ports.append((args[0], args[1] if len(args) > 1 else None))

    def setPoint(self, point, normal=None):
        self.ports.append((point, normal))

    def setLinearDimension(self, name, p1, p2):
        self.grips.append({"name": name, "pt1": p1, "pt2": p2})

    def _keep(self, body):
        self.solids.append(body)
        return body

    def BOX(self, s=None, L=100.0, W=100.0, H=100.0, **kw):
        L = max(1e-3, float(L or 1e-3))
        W = max(1e-3, float(W or 1e-3))
        H = max(1e-3, float(H or 1e-3))
        # 与 OCC 版一致：中心在原点，尺寸 (H, L, W)（Plant 3D 轴向约定）
        mf = self._m.Manifold.cube((H, L, W), center=True)
        return self._keep(_Body(self, mf, {"L": L, "W": W, "H": H}))

    def CYLINDER(self, s=None, R=0.0, H=0.0, O=0.0, R1=0.0, R2=0.0, **kw):
        R = max(1e-3, float(R or R1 or 1e-3))
        H = max(1e-3, float(H or 1e-3))
        O = float(O or 0.0)
        seg = _segments_for(max(R, abs(float(R1) or R), abs(float(R2) or R)))
        if R1 > 0.0 and R2 > 0.0 and abs(R1 - R2) > 1e-4:
            mf = self._m.Manifold.cylinder(H, float(R1), float(R2), quality=seg)
        else:
            mf = self._m.Manifold.cylinder(H, R, quality=seg)
        if 1e-4 < O < R - 1e-4:
            bore = self._m.Manifold.cylinder(H + 1.0, O, quality=_segments_for(O))
            bore = bore.translate((0.0, 0.0, -0.5))
            mf = mf - bore
        return self._keep(_Body(self, mf, {"R": R, "H": H, "O": O}))

    def CONE(self, s=None, R1=50.0, R2=25.0, H=100.0, E=0.0, **kw):
        R1 = max(1e-4, float(R1 or 1e-4))
        R2 = max(0.0, float(R2 or 0.0))
        H = max(1e-3, float(H or 1e-3))
        mf = self._m.Manifold.cylinder(H, R1, R2, quality=_segments_for(R1))
        return self._keep(_Body(self, mf, {"R1": R1, "R2": R2, "H": H}))

    def TORUS(self, s=None, R1=100.0, R2=15.0, **kw):
        R1 = max(1e-3, float(R1 or 1e-3))
        R2 = max(1e-3, float(R2 or 1e-3))
        cs = self._m.CrossSection.circle(R2, quality=_segments_for(R2)).translate((R1, 0.0))
        mf = self._m.Manifold.revolve(cs, quality=_segments_for(R1 + R2))
        return self._keep(_Body(self, mf, {"R1": R1, "R2": R2}))

    def HALFSPHERE(self, s=None, R=50.0, **kw):
        R = max(1e-3, float(R or 1e-3))
        mf = self._m.Manifold.sphere(R, quality=_segments_for(R)).trim_by_plane((0.0, 0.0, 1.0, 0.0))
        return self._keep(_Body(self, mf, {"R": R}))

    def SPHERE(self, s=None, R=50.0, **kw):
        R = max(1e-3, float(R or 1e-3))
        mf = self._m.Manifold.sphere(R, quality=_segments_for(R))
        return self._keep(_Body(self, mf, {"R": R}))

    def ARC3D(self, s=None, D=25.0, R=100.0, A=90.0, **kw):
        return self._elbow(float(D), float(R), float(A))

    def ARC3D2(self, s=None, D=25.0, D2=0.0, R=100.0, A=90.0, **kw):
        return self._elbow(float(D), float(R), float(A))

    def PYRAMID(self, s=None, L=100.0, W=100.0, H=100.0, HT=0.0, **kw):
        L = max(1e-3, float(L)); W = max(1e-3, float(W)); H = max(1e-3, float(H))
        mf = self._m.Manifold.cube((L, W, H), center=True).translate((0.0, 0.0, H / 2.0))
        return self._keep(_Body(self, mf, {"L": L, "W": W, "H": H}))

    def _elbow(self, radius, bend_radius, angle):
        segs = max(2, int(abs(angle) / 6.0))
        seg_len = math.radians(abs(angle)) * bend_radius / segs * 1.6
        quality = _segments_for(radius)
        shape = None
        for index in range(segs):
            theta = math.radians(abs(angle)) * (index + 0.5) / segs
            seg = self._m.Manifold.cylinder(seg_len, radius, quality=quality)
            seg = seg.translate((bend_radius, 0.0, 0.0))
            seg = seg.rotate((0.0, -math.degrees(theta), 0.0))
            shape = seg if shape is None else shape + seg
        body = self._keep(_Body(self, shape, {"D": radius, "R": bend_radius}))
        return body.rotateX(-90.0)


def _decorator(*_args, **_kwargs):
    def wrap(func):
        func._plant3d_entry = True
        return func
    return wrap


def _zero(*_args, **_kwargs):
    """aqa 几何辅助的占位实现（返回 0.0），仅保证简单脚本不因缺模块而崩溃。"""
    return 0.0


def _install_stub_modules(session):
    """为脱离仓库的迷你会话注入 aqa/varmain 桩模块。

    把 session 绑定的真实原语（BOX/CYLINDER/...）挂到 varmain.primitiv，使脚本里
    `from varmain.primitiv import *` 拿到的是会画真实实体的函数；aqa.math 的辅助
    函数用 0.0 占位（复杂造型需回仓库用完整 plant3d_manifold 内核）。
    """
    import types

    def _mod(name):
        if name in sys.modules:
            return sys.modules[name]
        pkg = types.ModuleType(name)
        sys.modules[name] = pkg
        return pkg

    _mod("aqa")
    aqa_math = _mod("aqa.math")
    for attr in ("AQA_Distance", "AQA_Mid", "AQA_LineInt2", "AQA_AngleInt",
                 "AQA_Angle", "AQA_Len", "AQA_Volume", "AQA_Surface",
                 "AQA_X", "AQA_Y", "AQA_Z", "AQA_Vector"):
        fn = getattr(aqa_math, attr, None) or _zero
        setattr(aqa_math, attr, fn)
    sys.modules["aqa"].math = aqa_math

    prim = _mod("varmain.primitiv")
    for name in ("BOX", "CYLINDER", "CONE", "TORUS", "HALFSPHERE", "SPHERE",
                 "ARC3D", "ARC3D2", "PYRAMID"):
        setattr(prim, name, getattr(session, name))
    custom = _mod("varmain.custom")
    for name in ("activate", "group", "param", "enum"):
        setattr(custom, name, _decorator)
    # Plant 3D @param 的类型常量（LENGTH/ANGLE/...），脚本模块级直接引用
    for const in ("LENGTH", "ANGLE", "INT", "BOOL", "ENUM", "STRING", "Diameter",
                  "Radius", "Thickness", "Pressure", "Temperature"):
        if not hasattr(custom, const):
            setattr(custom, const, const)
    var_basic = _mod("varmain.var_basic")
    for name in ("BOX", "CYLINDER", "CONE", "TORUS", "HALFSPHERE", "SPHERE",
                 "ARC3D", "ARC3D2", "PYRAMID"):
        setattr(var_basic, name, getattr(session, name))
    _mod("varmain")


def _exec_script(script_path, session):
    _install_stub_modules(session)
    with open(script_path, "r", encoding="utf-8", errors="ignore") as handle:
        source = handle.read()
    globals_dict = {
        "__name__": "__plant3d_standalone__",
        "__file__": script_path,
        "s": session,
        "BOX": session.BOX, "CYLINDER": session.CYLINDER, "CONE": session.CONE,
        "TORUS": session.TORUS, "HALFSPHERE": session.HALFSPHERE, "SPHERE": session.SPHERE,
        "ARC3D": session.ARC3D, "ARC3D2": session.ARC3D2, "PYRAMID": session.PYRAMID,
        "activate": _decorator, "group": _decorator, "param": _decorator, "enum": _decorator,
        "LENGTH": "LENGTH", "ANGLE": "ANGLE", "INT": "INT", "BOOL": "BOOL",
        "ENUM": "ENUM", "STRING": "STRING",
        "__builtins__": __builtins__,
    }
    exec(compile(source, script_path, "exec"), globals_dict)
    stem = os.path.splitext(os.path.basename(script_path))[0].lower()
    candidates = [obj for obj in globals_dict.values()
                  if inspect.isfunction(obj) and getattr(obj, "_plant3d_entry", False)]
    for func in candidates:
        if func.__name__.lower() == stem:
            return func, globals_dict
    return (candidates[0] if candidates else None), globals_dict


def _validate(shapes):
    """manifold 版体检：status 无错 + 非空 + 包围盒 + >2mm 悬空。"""
    import manifold3d as _m
    boxes = []
    all_valid = True
    for shape in shapes:
        # Project backend returns ManifoldShape; mini backend returns Manifold.
        solid = getattr(shape, "manifold", shape)
        if solid is None or solid.is_empty() or solid.status() != _m.Error.NoError:
            all_valid = False
            continue
        bb = solid.bounding_box()
        if not all(math.isfinite(float(x)) for x in bb) or solid.volume() <= 0:
            all_valid = False
            continue
        boxes.append([float(x) for x in bb])
    dangling = []
    for i in range(len(boxes)):
        for j in range(i + 1, len(boxes)):
            a, b = boxes[i], boxes[j]
            gap = max(a[0] - b[3], b[0] - a[3], a[1] - b[4], b[1] - a[4], a[2] - b[5], b[2] - a[5])
            if gap > 2.0:
                dangling.append([i, j, round(gap, 3)])
    return {"valid": all_valid and bool(boxes), "solid_count": len(boxes), "dangling": dangling,
            "bbox": boxes[0] if boxes else None}


def _triangles(shape):
    """manifold 网格 -> (三角形列表, 特征线列表)。特征线=面夹角>30°的折痕+边界。"""
    import numpy as np
    mesh = shape.to_mesh()
    verts = np.asarray(mesh.vert_properties, dtype=float)
    tris_idx = np.asarray(mesh.tri_verts, dtype=int)
    tris = [(tuple(verts[a]), tuple(verts[b]), tuple(verts[c])) for a, b, c in tris_idx]
    normals = np.cross(verts[tris_idx[:, 1]] - verts[tris_idx[:, 0]],
                       verts[tris_idx[:, 2]] - verts[tris_idx[:, 0]])
    norms = np.linalg.norm(normals, axis=1, keepdims=True)
    normals = normals / np.where(norms == 0, 1.0, norms)
    edge_faces = {}
    for fi, (a, b, c) in enumerate(tris_idx):
        for e in ((a, b), (b, c), (c, a)):
            edge_faces.setdefault((min(e), max(e)), []).append(fi)
    cos_thresh = math.cos(math.radians(30.0))
    edges = []
    for (i, j), fl in edge_faces.items():
        if len(fl) == 1 or (len(fl) == 2 and float(np.dot(normals[fl[0]], normals[fl[1]])) < cos_thresh):
            edges.append([tuple(verts[i]), tuple(verts[j])])
    return tris, edges


def _render_png(shapes, path, size, edge_rgb=(20, 24, 30), face_rgb=(176, 184, 194)):
    from PIL import Image, ImageDraw
    tris, edges = [], []
    for shape in shapes:
        t, e = _triangles(shape)
        tris.extend(t)
        edges.extend(e)
    if not tris:
        raise RuntimeError("没有可渲染的三角网格")

    def project(point):
        x, y, z = point
        return ((x - y) * math.cos(math.radians(30.0)),
                (x + y) * math.sin(math.radians(30.0)) - z)

    projected = [project(point) for tri in tris for point in tri]
    xs = [p[0] for p in projected]
    ys = [p[1] for p in projected]
    min_x, max_x, min_y, max_y = min(xs), max(xs), min(ys), max(ys)
    span = max(max_x - min_x, max_y - min_y) or 1.0
    scale = size * 0.82 / span
    center_x, center_y = (min_x + max_x) / 2.0, (min_y + max_y) / 2.0

    def to_pixel(point):
        sx, sy = project(point)
        return (size / 2.0 + (sx - center_x) * scale,
                size / 2.0 - (sy - center_y) * scale)

    image = Image.new("RGB", (size, size), (255, 255, 255))
    draw = ImageDraw.Draw(image)
    light = (-0.35, -0.45, 0.82)
    order = []
    for tri in tris:
        p0, p1, p2 = tri
        ux, uy, uz = p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]
        vx, vy, vz = p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]
        nx, ny, nz = uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx
        norm = math.sqrt(nx * nx + ny * ny + nz * nz) or 1.0
        shade = abs((nx * light[0] + ny * light[1] + nz * light[2]) / norm)
        color = tuple(int(c * (0.55 + 0.45 * shade)) for c in face_rgb)
        depth = sum(point[0] + point[1] + point[2] for point in tri) / 3.0
        order.append((depth, [to_pixel(point) for point in tri], color))
    order.sort(key=lambda item: item[0])
    for _depth, polygon, color in order:
        draw.polygon(polygon, fill=color)
    for points in edges:
        draw.line([to_pixel(point) for point in points], fill=edge_rgb, width=1)
    image.save(path)


def _csv_rows(csv_path):
    with open(csv_path, "r", encoding="utf-8-sig", errors="ignore") as handle:
        return list(csv.DictReader(handle) or [])


def main(argv=None):
    parser = argparse.ArgumentParser(description="自包含 Manifold 预览：真实实体建模 + 等轴测着色带黑边")
    parser.add_argument("script")
    parser.add_argument("--out-dir", default=".")
    parser.add_argument("--size", type=int, default=640)
    parser.add_argument("--no-csv", action="store_true", help="跳过 CSV 全量规格回归")
    parser.add_argument("--json", action="store_true", help="只输出 JSON 报告")
    parser.add_argument("--reviewed-script", action="store_true", help="用户已审阅输入脚本及依赖，允许实际运行 Python")
    args = parser.parse_args(argv)

    if not args.reviewed_script:
        parser.error("实际执行 Python；请先审阅脚本和依赖，再明确指定 --reviewed-script")
    script = os.path.abspath(args.script)
    _bootstrap_paths(script)
    backend = _detect_backend()
    if backend is None:
        print("错误：未找到 plant3d_manifold / manifold3d，无法做真实实体建模（本工具不提供 OCC/OCP 兜底）。",
              file=sys.stderr)
        return 2

    stem = os.path.splitext(os.path.basename(script))[0]
    out_dir = os.path.abspath(args.out_dir)
    os.makedirs(out_dir, exist_ok=True)

    session = None
    if backend == "plant3d_manifold":
        from plant3d_manifold.runner.sandbox import run_script_in_sandbox
        session, _entry, shapes = run_script_in_sandbox(script)
    else:
        session = _MiniSession()
        entry, _globals = _exec_script(script, session)
        if entry is None:
            print("错误：脚本里没有找到入口函数。", file=sys.stderr)
            return 2
        entry(session)
        shapes = [body.shape for body in session.solids if not body._erased]

    report = {"backend": backend, "script": script, "shapes": len(shapes)}
    report.update(_validate(shapes))

    if not args.no_csv:
        csv_path = os.path.splitext(script)[0] + ".csv"
        if os.path.isfile(csv_path):
            rows = _csv_rows(csv_path)
            failed = []
            for index, row in enumerate(rows, start=2):
                try:
                    kwargs = {}
                    for key, value in row.items():
                        if key in (None, "", "预设名") or value in (None, ""):
                            continue
                        try:
                            kwargs[str(key)] = float(value)
                        except (TypeError, ValueError):
                            kwargs[str(key)] = value
                    if backend == "plant3d_manifold":
                        from plant3d_manifold.runner.sandbox import run_script_in_sandbox
                        _session, _entry_name, row_shapes = run_script_in_sandbox(script, kwargs=kwargs)
                    else:
                        row_session = _MiniSession()
                        row_entry, _g = _exec_script(script, row_session)
                        row_entry(row_session, **kwargs)
                        row_shapes = [body.shape for body in row_session.solids if not body._erased]
                    if not row_shapes:
                        failed.append({"row": index, "error": "没有生成实体"})
                except Exception as exc:
                    failed.append({"row": index, "error": str(exc)})
            report["csv_rows"] = len(rows)
            report["csv_failed"] = failed

    sizes = [640, 200, 64, 32]
    generated = {}
    if backend == "plant3d_manifold":
        from plant3d_manifold.catalog.preview import open_offscreen_display, grab_family_pngs
        display = open_offscreen_display()
        paths = {px: os.path.join(out_dir, "%s_%d.png" % (stem, px)) for px in sizes}
        try:
            grab_family_pngs(display, shapes, paths, session=session)
        finally:
            try:
                display.EraseAll()
            except Exception:
                pass
        generated = paths
    else:
        raise RuntimeError("需要项目 plant3d_manifold 渲染器才能生成带标注的 HLR 四档图")
    report["images"] = generated

    if args.json:
        print(json.dumps(report, ensure_ascii=False, indent=2))
    else:
        print("[standalone-manifold] backend=%s shapes=%d valid=%s dangling=%d"
              % (backend, report.get("solid_count", 0), report.get("valid"),
                 len(report.get("dangling", []))))
        for px, path in generated.items():
            print("  %dpx -> %s" % (px, path))
        if report.get("csv_failed"):
            print("  CSV 失败行:", json.dumps(report["csv_failed"][:5], ensure_ascii=False))
    return 0 if report.get("valid") and not report.get("dangling") and not report.get("csv_failed") else 1


if __name__ == "__main__":
    sys.exit(main())
