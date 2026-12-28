"""
Blender 5.3 Painterly Stroke Cloud Authoring & Bidirectional Sync Toolkit
Lives in .scratch/sanctuary-debug/blender/blender_stroke_kit.py

Upgraded for Surface-Conforming Brush Rework (Ticket 01+):
- Smooth split-aware vertex normals preserving sharp architectural creases (> 35 deg)
- Local surface curvature estimation (curvature: [kappaAlong, kappaAcross]) matching protoStrokeCloud.js
- Architectural crease clamping & curb/edge alignment (> 35 deg & open boundaries) — zero flat-card overhang
- Inward-inset quasi-random R2 solid bed pass + monotonic golden-ratio physical pressure/lift — zero Z-fighting
- Combined Blender BVHTree Contact AO & soft directional sun shadow baking across Sanctuary Proxy_* meshes
- Vectorized 6x2 (21-vert, 24-tri) curved strip preview generator in Blender EEVEE
"""

import bisect
import json
import math
import os
import random
import time
import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

BRUSH_NAMES = [
    "round", "round2", "flat", "flat2",
    "dryFlat", "dryRound", "dab", "dab2",
    "knife", "knife2", "liner", "blade",
    "fan", "splat", "wash", "dot",
]
BRUSH_INDEX = {name: i for i, name in enumerate(BRUSH_NAMES)}

DRY_BRUSH_REMAP = {
    "dryFlat": "flat2",
    "dryRound": "round2",
}
SURFACE_SAFE_BRUSHES = ("flat", "flat2", "round", "round2", "knife", "knife2", "dab", "dab2")

# Quasi-random R2 (plastic constant) & golden-ratio low-discrepancy constants
R2_ALPHA1 = 0.7548776662466927
R2_ALPHA2 = 0.5698402909980532
PHI_CONJ = 0.6180339887498949

STROKE_FACING = {"RIBBON": 0, "SURFACE": 1, "BILLBOARD": 2, "HALO": 3}
STROKE_MOTION = {"NONE": 0, "WIND": 1, "SWIRL": 2, "PULSE": 3}
STROKE_BODY = {"STANDARD": 0, "FOLIAGE": 1, "WATER": 2, "GOLD_LEAF": 3}

PAINT_STYLE_PRESETS = {
    "impasto": {"roughness": 0.34, "bump": 0.55, "metallic": 0.05, "emit_mul": 1.0, "coat": 0.35},
    "swirl": {"roughness": 0.36, "bump": 0.65, "metallic": 0.06, "emit_mul": 1.22, "coat": 0.30},
    "palette-knife": {"roughness": 0.44, "bump": 0.42, "metallic": 0.06, "emit_mul": 0.98, "coat": 0.18},
    "watercolour": {"roughness": 0.82, "bump": 0.16, "metallic": 0.0, "emit_mul": 0.85, "coat": 0.04},
    "gold-leaf": {"roughness": 0.42, "bump": 0.42, "metallic": 0.14, "emit_mul": 1.25, "coat": 0.25},
}

DEFAULT_PALETTES = {
    "origins": {
        "sunDir": [-0.48, 0.62, -0.62],
        "sunColor": "#ffbf76",
        "skyColor": "#202b44",
        "canvasGround": "#161822",
        "accent": "#ffb067",
        "secondary": "#ffe3b8",
    },
    "tech": {
        "sunDir": [0.52, 0.54, -0.66],
        "sunColor": "#ffb16b",
        "skyColor": "#183742",
        "canvasGround": "#122026",
        "accent": "#3cc8b4",
        "secondary": "#e87e3c",
    },
    "python-ai": {
        "sunDir": [0.46, 0.64, -0.61],
        "sunColor": "#9ed6ff",
        "skyColor": "#182b46",
        "canvasGround": "#121b28",
        "accent": "#5ab8e8",
        "secondary": "#f5e6d3",
    },
    "aya": {
        "sunDir": [-0.42, 0.62, -0.66],
        "sunColor": "#b8e8ff",
        "skyColor": "#16243d",
        "canvasGround": "#111624",
        "accent": "#4ce0b3",
        "secondary": "#ffd28a",
    },
    "datahelper": {
        "sunDir": [0.38, 0.66, -0.65],
        "sunColor": "#ffbd7c",
        "skyColor": "#26202b",
        "canvasGround": "#1a1412",
        "accent": "#ff884d",
        "secondary": "#ffead0",
    },
    "valenhack": {
        "sunDir": [-0.36, 0.68, -0.64],
        "sunColor": "#ff9c6e",
        "skyColor": "#261a26",
        "canvasGround": "#191216",
        "accent": "#ff5e3a",
        "secondary": "#ffd6ba",
    },
    "data-science": {
        "sunDir": [-0.55, 0.58, -0.60],
        "sunColor": "#ffd9a8",
        "skyColor": "#1a3340",
        "canvasGround": "#101c22",
        "accent": "#48b884",
        "secondary": "#e89b54",
    },
}

_GLOBAL_STROKE_RANK = 0


def reset_stroke_rank_counter(start: int = 0):
    global _GLOBAL_STROKE_RANK
    _GLOBAL_STROKE_RANK = int(start)


def _next_stroke_rank() -> int:
    global _GLOBAL_STROKE_RANK
    _GLOBAL_STROKE_RANK += 1
    return _GLOBAL_STROKE_RANK


# ---------------------------------------------------------------------------
# Color & Coordinate Math (Three.js Y-up, +Z front <-> Blender Z-up, -Y front)
# ---------------------------------------------------------------------------
def _srgb_channel_to_linear(c: float) -> float:
    c = max(0.0, min(1.0, c))
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_to_linear_rgb(color, value_shift: float = 0.0) -> list[float]:
    if isinstance(color, (list, tuple)):
        r, g, b = float(color[0]), float(color[1]), float(color[2])
    else:
        s = str(color or "#ffffff").strip().lstrip("#")
        if len(s) == 3:
            s = "".join(ch * 2 for ch in s)
        r = _srgb_channel_to_linear(int(s[0:2], 16) / 255.0)
        g = _srgb_channel_to_linear(int(s[2:4], 16) / 255.0)
        b = _srgb_channel_to_linear(int(s[4:6], 16) / 255.0)
    if value_shift != 0.0:
        k = max(0.05, 1.0 + value_shift)
        r, g, b = max(0.0, r * k), max(0.0, g * k), max(0.0, b * k)
    return [round(r, 4), round(g, 4), round(b, 4)]


def t2b_point(pt) -> Vector:
    """Three.js (x, y, z) -> Blender (x, -z, y)"""
    return Vector((float(pt[0]), -float(pt[2]), float(pt[1])))


def b2t_point(v) -> list[float]:
    """Blender (x, y, z) -> Three.js [x, z, -y]"""
    return [round(float(v[0]), 4), round(float(v[2]), 4), round(-float(v[1]), 4)]


def b2t_vec_raw(v) -> Vector:
    """Blender direction -> unrounded normalized Three.js Vector."""
    vt = Vector((float(v[0]), float(v[2]), -float(v[1])))
    if vt.length < 1e-7:
        return Vector((0.0, 1.0, 0.0))
    return vt.normalized()


def b2t_vec(v) -> list[float]:
    vx, vy, vz = float(v[0]), float(v[2]), -float(v[1])
    ln = math.sqrt(vx * vx + vy * vy + vz * vz)
    if ln < 1e-7:
        return [0.0, 1.0, 0.0]
    return [round(vx / ln, 4), round(vy / ln, 4), round(vz / ln, 4)]


def norm3(v, fallback=(1.0, 0.0, 0.0)) -> list[float]:
    vx, vy, vz = float(v[0]), float(v[1]), float(v[2])
    ln = math.sqrt(vx * vx + vy * vy + vz * vz)
    if ln < 1e-7:
        return [float(fallback[0]), float(fallback[1]), float(fallback[2])]
    return [round(vx / ln, 4), round(vy / ln, 4), round(vz / ln, 4)]


def sanitize_surface_brush(brush, allow_dry: bool = False) -> str:
    """Resolve brush name and ban porous dryFlat/dryRound on base surfaces unless explicitly allowed."""
    if isinstance(brush, int):
        b_name = BRUSH_NAMES[int(brush) % 16]
    elif isinstance(brush, str) and brush in BRUSH_INDEX:
        b_name = brush
    else:
        b_name = "flat"
    if not allow_dry and b_name in DRY_BRUSH_REMAP:
        return DRY_BRUSH_REMAP[b_name]
    return b_name


def compute_physical_lift(lift: float, pressure: float) -> float:
    """Shared physical relief contract matching protoStrokeCloud.js."""
    p_lift = (0.036 * pressure / (pressure + 0.22)) if pressure > 0.0 else 0.0
    return float(lift) + p_lift


def compute_shingle_pressure(
    pass_order: int,
    ref_wid: float,
    rank: int,
    extra_bias: float = 0.0,
) -> float:
    """
    Strictly monotonic per-pass, unique per-stroke physical stacking pressure using a
    golden-ratio low-discrepancy sequence so coplanar shingles never collide in height.
    """
    det_rand = (int(rank) * PHI_CONJ) % 1.0
    w = max(0.04, float(ref_wid))
    val = float(pass_order) * w * 0.6 + det_rand * w * 0.4 + float(extra_bias)
    return round(max(0.02, val), 4)


def pack_stroke_flags(
    facing: int = 0,
    unlit: bool = False,
    nofog: bool = False,
    motion: int = 0,
    body: int = 0,
    pop: bool = False,
    solid: bool = False,
    axial: bool = False,
    dome: bool = False,
    portal_clip: bool = False,
) -> int:
    bits = 0
    bits |= (int(facing) & 3) << 0
    bits |= (1 if unlit else 0) << 2
    bits |= (1 if nofog else 0) << 3
    bits |= (int(motion) & 3) << 4
    bits |= (int(body) & 3) << 6
    bits |= (1 if pop else 0) << 8
    bits |= (1 if solid else 0) << 9
    bits |= (1 if axial else 0) << 10
    bits |= (1 if dome else 0) << 11
    bits |= (1 if portal_clip else 0) << 12
    return bits


def front_at(pos, seed: float = 0.0, origin=(0.0, 0.0, 0.0), radius: float = 24.0) -> float:
    dx = pos[0] - origin[0]
    dy = pos[1] - origin[1]
    dz = pos[2] - origin[2]
    d = math.sqrt(dx * dx + dy * dy + dz * dz) / max(0.5, radius)
    jitter = (math.sin(seed * 91.7 + pos[0] * 1.7 + pos[2] * 2.3) * 0.5 + 0.5) * 0.08
    return round(max(0.02, min(0.95, 0.04 + d * 0.82 + jitter)), 4)


# ---------------------------------------------------------------------------
# Stroke Builders (Three.js Stroke Cloud schema)
# ---------------------------------------------------------------------------
def make_stroke(
    pos,
    dir_vec=(1.0, 0.0, 0.0),
    normal=(0.0, 1.0, 0.0),
    length: float = 1.0,
    width: float | None = None,
    color="#ffffff",
    value_shift: float = 0.0,
    emit: float = 0.0,
    brush="flat",
    pressure: float = 1.0,
    facing: int = 1,
    unlit: bool = False,
    nofog: bool = False,
    motion: int = 0,
    body: int = 0,
    pop: bool = False,
    solid: bool = False,
    axial: bool = False,
    dome: bool = False,
    portal_clip: bool = False,
    flags: int | None = None,
    delay: float = 0.08,
    grow: float = 0.18,
    ao: float = 1.0,
    sun_vis: float = 1.0,
    layer_pass: int = 1,
    bend: float = 0.0,
    lift: float = 0.0,
    sway: float = 0.0,
    aux: float = 0.0,
    part_id: int = 0,
    seed: float | None = None,
    curvature=(0.0, 0.0),
) -> dict:
    ln = max(0.015, float(length))
    wd = max(0.008, float(width if width is not None else ln * 0.34))
    b_name = brush if isinstance(brush, str) and brush in BRUSH_INDEX else (
        BRUSH_NAMES[int(brush) % 16] if isinstance(brush, int) else "flat"
    )
    b_idx = BRUSH_INDEX[b_name]
    rgb = (
        list(color)
        if (isinstance(color, list) and len(color) == 3 and isinstance(color[0], float) and value_shift == 0.0)
        else hex_to_linear_rgb(color, value_shift)
    )
    fl = int(flags) if flags is not None else pack_stroke_flags(
        facing=facing, unlit=unlit, nofog=nofog, motion=motion, body=body,
        pop=pop, solid=solid, axial=axial, dome=dome, portal_clip=portal_clip,
    )
    sd = round(float(seed if seed is not None else random.random()), 4)
    k_along = round(float(curvature[0]), 4) if curvature is not None else 0.0
    k_across = round(float(curvature[1]), 4) if curvature is not None else 0.0
    return {
        "pos": [round(float(pos[0]), 4), round(float(pos[1]), 4), round(float(pos[2]), 4)],
        "partId": int(part_id),
        "dir": norm3(dir_vec, (1.0, 0.0, 0.0)),
        "len": round(ln, 4),
        "normal": norm3(normal, (0.0, 1.0, 0.0)),
        "wid": round(wd, 4),
        "colorRgb": rgb,
        "emit": round(float(emit), 4),
        "seed": sd,
        "brush": b_name,
        "brushIdx": b_idx,
        "pressure": round(float(pressure), 4),
        "flags": fl,
        "delay": round(float(delay), 4),
        "grow": round(float(grow), 4),
        "ao": round(float(ao), 4),
        "sunVis": round(max(0.0, min(1.0, float(sun_vis))), 4),
        "layerPass": int(layer_pass),
        "bend": round(float(bend), 4),
        "lift": round(float(lift), 4),
        "sway": round(float(sway), 4),
        "aux": round(float(aux), 4),
        "curvature": [k_along, k_across],
    }


def add_layered_stroke(
    layer_list: list,
    under: bool = True,
    top: bool = False,
    under_scale: float = 1.45,
    top_scale: float = 0.56,
    under_brush: str = "flat2",
    top_brush: str = "dab",
    allow_dry: bool = False,
    stroke_rank: int | None = None,
    bed_lift: float = -0.025,
    bed_lift_jitter: float = 0.007,
    extra_pressure_bias: float = 0.0,
    **kwargs,
):
    base_len = float(kwargs.get("length", 1.0))
    base_wid = float(kwargs.get("width") or base_len * 0.34)
    base_vs = float(kwargs.get("value_shift", 0.0))
    base_lift = float(kwargs.get("lift", 0.0))
    base_delay = float(kwargs.get("delay", 0.08))
    facing = int(kwargs.get("facing", STROKE_FACING["SURFACE"]))
    is_surface = (facing == STROKE_FACING["SURFACE"])
    rank = _next_stroke_rank() if stroke_rank is None else int(stroke_rank)

    if is_surface:
        kwargs["brush"] = sanitize_surface_brush(kwargs.get("brush", "flat"), allow_dry=allow_dry)
        under_brush = sanitize_surface_brush(under_brush, allow_dry=allow_dry)
        top_brush = sanitize_surface_brush(top_brush, allow_dry=allow_dry)

    if under:
        r2_jit = (rank * R2_ALPHA2) % 1.0
        ukw = dict(kwargs)
        ukw.update({
            "length": base_len * under_scale,
            "width": base_wid * under_scale,
            "value_shift": base_vs - 0.05,
            "lift": round(base_lift + bed_lift + bed_lift_jitter * r2_jit, 4) if is_surface else (base_lift - 0.018),
            "pressure": 0.0 if is_surface else float(kwargs.get("pressure", 1.0)),
            "bend": round((r2_jit - 0.5) * 0.08, 4) if is_surface else float(kwargs.get("bend", 0.0)),
            "delay": max(0.01, base_delay - 0.04),
            "layer_pass": 0,
            "brush": under_brush,
            "solid": True,
        })
        layer_list.append(make_stroke(**ukw))

    mkw = dict(kwargs)
    mkw["layer_pass"] = 1
    if is_surface:
        mkw["lift"] = base_lift
        mkw["pressure"] = compute_shingle_pressure(1, base_wid, rank, extra_pressure_bias)
    layer_list.append(make_stroke(**mkw))

    if top:
        tkw = dict(kwargs)
        tkw.update({
            "length": base_len * top_scale,
            "width": base_wid * top_scale * 1.12,
            "value_shift": base_vs + 0.13,
            "lift": base_lift if is_surface else (base_lift + 0.028),
            "pressure": compute_shingle_pressure(2, base_wid, rank + 17, extra_pressure_bias) if is_surface else float(kwargs.get("pressure", 1.0)),
            "delay": min(0.96, base_delay + 0.05),
            "layer_pass": 2,
            "brush": top_brush,
            "pop": True,
        })
        layer_list.append(make_stroke(**tkw))


def add_halo_ring(
    layer_list: list,
    center,
    radius: float = 2.0,
    count: int = 14,
    color="#ffd9a0",
    emit: float = 0.85,
    brush: str = "round",
    width: float = 0.28,
    arc_fill: float = 0.62,
    speed: float = 0.16,
    body: int = 0,
    bend: float = 0.14,
    phase_offset: float = 0.0,
    rng: random.Random | None = None,
):
    r = rng or random
    n = max(3, int(count))
    circ = math.pi * 2.0 * max(0.05, radius)
    dash_len = (circ / n) * arc_fill
    for i in range(n):
        ang = phase_offset + (i / n) * math.pi * 2.0
        layer_list.append(
            make_stroke(
                pos=center,
                dir_vec=(1.0, 0.0, 0.0),
                normal=(0.0, 0.0, 1.0),
                length=dash_len,
                width=width,
                color=color,
                emit=emit,
                brush=brush,
                facing=STROKE_FACING["HALO"],
                unlit=True,
                body=body,
                bend=bend,
                lift=radius,
                sway=speed,
                aux=ang,
                delay=0.12 + (i / n) * 0.25,
                seed=r.random(),
            )
        )


# ---------------------------------------------------------------------------
# Smooth Split-Aware Normals, Curvature & Sharp-Crease Spatial Index
# ---------------------------------------------------------------------------
class MeshSurfaceData:
    """
    Preprocessed triangulated Blender mesh in world space containing:
    - Split-aware smooth per-corner normals (averaging across edges with dihedral <= crease_angle_deg)
    - Precomputed Three.js-space triangle Gram matrices for exact O(1) local curvature [kappaAlong, kappaAcross]
    - 3D spatial hash grid of sharp dihedral (> crease_angle_deg) and open boundary edges for overhang clamping
    """

    def __init__(self, tris, cum_areas, total_area, sharp_edges, edge_grid, cell_size):
        self.tris = tris
        self.cum_areas = cum_areas
        self.total_area = total_area
        self.sharp_edges = sharp_edges
        self.edge_grid = edge_grid
        self.cell_size = cell_size


def _corner_angle(v_prev: Vector, v_curr: Vector, v_next: Vector) -> float:
    e0 = v_prev - v_curr
    e1 = v_next - v_curr
    l0 = e0.length
    l1 = e1.length
    if l0 < 1e-8 or l1 < 1e-8:
        return 0.01
    c = max(-1.0, min(1.0, e0.dot(e1) / (l0 * l1)))
    return max(0.01, math.acos(c))


def prepare_mesh_surface(
    obj,
    crease_angle_deg: float = 35.0,
    recalc_normals: bool = True,
    cell_size: float = 1.0,
) -> MeshSurfaceData | None:
    """
    Evaluates `obj` (with modifiers), transforms into world space, detects sharp creases (> 35 deg)
    and boundary edges, computes split-aware smooth corner normals, and builds a spatial grid of creases.
    """
    depsgraph = bpy.context.evaluated_depsgraph_get()
    eval_obj = obj.evaluated_get(depsgraph)
    mesh = eval_obj.to_mesh()

    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.transform(obj.matrix_world)

    if recalc_normals and len(bm.faces) > 0:
        is_closed = all(len(e.link_faces) == 2 for e in bm.edges)
        if is_closed:
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        else:
            # For open meshes (e.g. flat plaza, water surface, open keel), preserve existing consistent
            # orientation if normals already had a clear predominant direction after unifying winding.
            bm.normal_update()
            prev_normals = [f.normal.copy() for f in bm.faces]
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
            bm.normal_update()
            if prev_normals:
                dot_sum = sum(pn.dot(f.normal) for pn, f in zip(prev_normals, bm.faces))
                if dot_sum < -0.5 * len(prev_normals):
                    for f in bm.faces:
                        f.normal_flip()
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bm.normal_update()
    bm.verts.ensure_lookup_table()
    bm.edges.ensure_lookup_table()
    bm.faces.ensure_lookup_table()

    crease_rad = math.radians(float(crease_angle_deg))

    # 1. Mark sharp edges (open boundary OR dihedral angle > crease_rad)
    sharp_edge_indices = set()
    sharp_edges = []
    for e in bm.edges:
        lf = e.link_faces
        is_sharp = False
        if len(lf) != 2:
            is_sharp = True
        else:
            n0 = lf[0].normal
            n1 = lf[1].normal
            cos_a = max(-1.0, min(1.0, n0.dot(n1)))
            if math.acos(cos_a) > crease_rad:
                is_sharp = True
        if is_sharp:
            sharp_edge_indices.add(e.index)
            a_b = e.verts[0].co.copy()
            b_b = e.verts[1].co.copy()
            ab_b = b_b - a_b
            ab_len_sq = ab_b.length_squared
            if ab_len_sq > 1e-10:
                ab_dir_b = ab_b / math.sqrt(ab_len_sq)
                sharp_edges.append((a_b, b_b, ab_b, ab_len_sq, ab_dir_b))

    # 2. Compute smooth split-aware per-corner normals via BFS over non-sharp edges at each vertex
    corner_normals = {}  # (face_index, vert_index) -> Vector (Blender space)
    for v in bm.verts:
        v_faces = list(v.link_faces)
        if not v_faces:
            continue
        # Map face -> incident non-sharp edges at vertex v
        v_edges = [e for e in v.link_edges if e.index not in sharp_edge_indices and len(e.link_faces) == 2]
        adj = {f.index: [] for f in v_faces}
        for e in v_edges:
            fa, fb = e.link_faces[0].index, e.link_faces[1].index
            if fa in adj and fb in adj:
                adj[fa].append(fb)
                adj[fb].append(fa)

        face_by_idx = {f.index: f for f in v_faces}
        visited = set()
        for f in v_faces:
            if f.index in visited:
                continue
            comp = []
            stack = [f.index]
            visited.add(f.index)
            while stack:
                cur = stack.pop()
                comp.append(face_by_idx[cur])
                for nxt in adj[cur]:
                    if nxt not in visited:
                        visited.add(nxt)
                        stack.append(nxt)

            acc = Vector((0.0, 0.0, 0.0))
            for cf in comp:
                # Angle-weighted average normal around vertex v
                vs = cf.verts
                if vs[0] == v:
                    ang = _corner_angle(vs[2].co, vs[0].co, vs[1].co)
                elif vs[1] == v:
                    ang = _corner_angle(vs[0].co, vs[1].co, vs[2].co)
                else:
                    ang = _corner_angle(vs[1].co, vs[2].co, vs[0].co)
                acc += cf.normal * ang

            if acc.length > 1e-7:
                acc.normalize()
            else:
                acc = f.normal.copy()
                if acc.length > 1e-7:
                    acc.normalize()
                else:
                    acc = Vector((0.0, 0.0, 1.0))

            for cf in comp:
                corner_normals[(cf.index, v.index)] = acc

    # 3. Build triangle table with precomputed Three.js coordinates & curvature Gram matrices
    tris = []
    cum_areas = []
    total_area = 0.0
    for f in bm.faces:
        a = f.calc_area()
        if a <= 1e-7:
            continue
        v0, v1, v2 = f.verts[0], f.verts[1], f.verts[2]
        p0_b = v0.co.copy()
        p1_b = v1.co.copy()
        p2_b = v2.co.copy()
        fn_b = f.normal.copy()
        if fn_b.length > 1e-7:
            fn_b.normalize()
        else:
            fn_b = Vector((0.0, 0.0, 1.0))

        n0_b = corner_normals.get((f.index, v0.index), fn_b)
        n1_b = corner_normals.get((f.index, v1.index), fn_b)
        n2_b = corner_normals.get((f.index, v2.index), fn_b)

        # Three.js world coordinates (exact float vectors)
        p0_t = Vector((p0_b.x, p0_b.z, -p0_b.y))
        p1_t = Vector((p1_b.x, p1_b.z, -p1_b.y))
        p2_t = Vector((p2_b.x, p2_b.z, -p2_b.y))
        n0_t = Vector((n0_b.x, n0_b.z, -n0_b.y))
        n1_t = Vector((n1_b.x, n1_b.z, -n1_b.y))
        n2_t = Vector((n2_b.x, n2_b.z, -n2_b.y))

        e1_t = p1_t - p0_t
        e2_t = p2_t - p0_t
        dn1_t = n1_t - n0_t
        dn2_t = n2_t - n0_t
        g11 = e1_t.dot(e1_t)
        g12 = e1_t.dot(e2_t)
        g22 = e2_t.dot(e2_t)
        det = g11 * g22 - g12 * g12

        total_area += a
        tris.append((
            p0_b, p1_b, p2_b,
            n0_b, n1_b, n2_b,
            fn_b, a,
            e1_t, e2_t, dn1_t, dn2_t, g11, g12, g22, det,
        ))
        cum_areas.append(total_area)

    bm.free()
    eval_obj.to_mesh_clear()

    if not tris or total_area <= 1e-7:
        return None

    # 4. Build 3D spatial hash grid for sharp edge segments
    cs = max(0.35, float(cell_size))
    inv_cs = 1.0 / cs
    edge_grid = {}
    for e_idx, (a_b, b_b, _ab, _lsq, _dir) in enumerate(sharp_edges):
        ix0 = int(math.floor(min(a_b.x, b_b.x) * inv_cs))
        ix1 = int(math.floor(max(a_b.x, b_b.x) * inv_cs))
        iy0 = int(math.floor(min(a_b.y, b_b.y) * inv_cs))
        iy1 = int(math.floor(max(a_b.y, b_b.y) * inv_cs))
        iz0 = int(math.floor(min(a_b.z, b_b.z) * inv_cs))
        iz1 = int(math.floor(max(a_b.z, b_b.z) * inv_cs))
        # Cap excessive grid insertion on giant degenerate edges
        if (ix1 - ix0 + 1) * (iy1 - iy0 + 1) * (iz1 - iz0 + 1) > 4096:
            mx = int(math.floor((a_b.x + b_b.x) * 0.5 * inv_cs))
            my = int(math.floor((a_b.y + b_b.y) * 0.5 * inv_cs))
            mz = int(math.floor((a_b.z + b_b.z) * 0.5 * inv_cs))
            edge_grid.setdefault((mx, my, mz), []).append(e_idx)
        else:
            for ix in range(ix0, ix1 + 1):
                for iy in range(iy0, iy1 + 1):
                    for iz in range(iz0, iz1 + 1):
                        edge_grid.setdefault((ix, iy, iz), []).append(e_idx)

    return MeshSurfaceData(tris, cum_areas, total_area, sharp_edges, edge_grid, cs)


def estimate_triangle_curvature(
    tri_data,
    tangent_t: Vector,
    side_t: Vector,
    length: float,
    width: float,
    curvature_scale: float = 1.0,
) -> tuple[float, float]:
    """
    Computes local normal curvature [kappaAlong, kappaAcross] along the orthonormal
    Three.js surface basis (tangent_t, side_t, norm_t) with exact sign contract:
    +1/R on convex spheres/cylinders, 0 on flat planes, -1/R on concave basins.
    """
    e1_t, e2_t, dn1_t, dn2_t, g11, g12, g22, det = tri_data[8:16]
    if det <= 1e-10:
        return 0.0, 0.0

    inv_det = 1.0 / det
    sc = max(1e-4, float(curvature_scale))

    # Along tangent_t
    r1 = tangent_t.dot(e1_t)
    r2 = tangent_t.dot(e2_t)
    a = (g22 * r1 - g12 * r2) * inv_det
    b = (g11 * r2 - g12 * r1) * inv_det
    dn_dt = dn1_t * a + dn2_t * b
    k_along = dn_dt.dot(tangent_t) / sc

    # Across side_t
    r1s = side_t.dot(e1_t)
    r2s = side_t.dot(e2_t)
    as_ = (g22 * r1s - g12 * r2s) * inv_det
    bs_ = (g11 * r2s - g12 * r1s) * inv_det
    dn_ds = dn1_t * as_ + dn2_t * bs_
    k_across = dn_ds.dot(side_t) / sc

    lim_along = min(3.0, 1.35 / max(0.05, float(length)))
    lim_across = min(3.0, 1.35 / max(0.05, float(width)))
    k_along = max(-lim_along, min(lim_along, k_along))
    k_across = max(-lim_across, min(lim_across, k_across))
    return round(k_along, 4), round(k_across, 4)


def _query_nearby_sharp_edges(surf: MeshSurfaceData, p_b: Vector, radius: float):
    if not surf.sharp_edges:
        return ()
    inv_cs = 1.0 / surf.cell_size
    r = float(radius)
    ix0 = int(math.floor((p_b.x - r) * inv_cs))
    ix1 = int(math.floor((p_b.x + r) * inv_cs))
    iy0 = int(math.floor((p_b.y - r) * inv_cs))
    iy1 = int(math.floor((p_b.y + r) * inv_cs))
    iz0 = int(math.floor((p_b.z - r) * inv_cs))
    iz1 = int(math.floor((p_b.z + r) * inv_cs))
    seen = set()
    out = []
    grid = surf.edge_grid
    edges = surf.sharp_edges
    for ix in range(ix0, ix1 + 1):
        for iy in range(iy0, iy1 + 1):
            for iz in range(iz0, iz1 + 1):
                bucket = grid.get((ix, iy, iz))
                if not bucket:
                    continue
                for e_idx in bucket:
                    if e_idx not in seen:
                        seen.add(e_idx)
                        out.append(edges[e_idx])
    return out


def _project_point_to_triangle_clamped(p: Vector, v0: Vector, v1: Vector, v2: Vector, margin: float = 0.04) -> Vector:
    """Projects `p` onto triangle (v0, v1, v2) and clamps barycentric coords >= margin."""
    e1 = v1 - v0
    e2 = v2 - v0
    vp = p - v0
    g11 = e1.dot(e1)
    g12 = e1.dot(e2)
    g22 = e2.dot(e2)
    det = g11 * g22 - g12 * g12
    if det <= 1e-10:
        return (v0 + v1 + v2) * (1.0 / 3.0)
    r1 = vp.dot(e1)
    r2 = vp.dot(e2)
    u = (g22 * r1 - g12 * r2) / det
    v = (g11 * r2 - g12 * r1) / det
    w = 1.0 - u - v

    m = min(0.25, max(0.0, float(margin)))
    u = max(m, u)
    v = max(m, v)
    w = max(m, w)
    s = u + v + w
    u /= s
    v /= s
    w /= s
    return v0 * w + v1 * u + v2 * v


def clamp_stroke_to_creases(
    surf: MeshSurfaceData,
    p_b: Vector,
    tri_verts_b: tuple[Vector, Vector, Vector],
    n_b: Vector,
    t_b: Vector,
    s_b: Vector,
    ln: float,
    wd: float,
    align_to_edge: bool = True,
    retract: bool = True,
) -> tuple[Vector, Vector, Vector, float, float, float]:
    """
    Prevents flat-card overhang over > 35 deg sharp creases & boundary edges:
    1. Aligns stroke tangent parallel to very nearby curbs/step edges when close.
    2. Retracts the anchor gently inward on its triangle when landing right on a sharp edge.
    3. Clamps elliptical half-extents (hl, hw) strictly within nearby sharp-edge clearances.
    Returns (p_b, t_b, s_b, clamped_len, clamped_wid, min_edge_dist).
    """
    hl = 0.5 * ln
    hw = 0.5 * wd
    search_r = max(hl, hw) * 1.15 + 0.14
    candidates = _query_nearby_sharp_edges(surf, p_b, search_r)
    if not candidates:
        return p_b, t_b, s_b, ln, wd, 1e9

    plane_tol = max(0.08, 0.26 * max(hl, hw))
    near_edges = []
    min_d = 1e9
    nearest = None

    for a_b, b_b, ab_b, ab_len_sq, ab_dir_b in candidates:
        t_param = max(0.0, min(1.0, (p_b - a_b).dot(ab_b) / ab_len_sq))
        q = a_b + ab_b * t_param
        v = q - p_b
        dn = abs(v.dot(n_b))
        if dn > plane_tol:
            continue
        v_tan = v - n_b * v.dot(n_b)
        d_edge = v_tan.length
        if d_edge > search_r:
            continue
        near_edges.append((a_b, b_b, ab_b, ab_len_sq, ab_dir_b, q, v_tan, d_edge))
        if d_edge < min_d:
            min_d = d_edge
            nearest = (ab_dir_b, v_tan, d_edge)

    if not near_edges:
        return p_b, t_b, s_b, ln, wd, 1e9

    # Step 1: Align stroke direction parallel to nearby architectural curb/step/bevel edge
    if align_to_edge and nearest is not None:
        e_dir_b, _v_tan, d_near = nearest
        if d_near < 0.52 * ln:
            e_tan = e_dir_b - n_b * e_dir_b.dot(n_b)
            if e_tan.length > 1e-5:
                e_tan.normalize()
                if e_tan.dot(t_b) < 0.0:
                    e_tan = -e_tan
                if d_near <= 0.34 * ln:
                    blend = 1.0
                else:
                    blend = 1.0 - (d_near - 0.34 * ln) / max(1e-5, 0.18 * ln)
                t_new = t_b * (1.0 - blend) + e_tan * blend
                if t_new.length > 1e-5:
                    t_b = t_new.normalized()
                    s_cand = n_b.cross(t_b)
                    if s_cand.length > 1e-5:
                        s_b = s_cand.normalized()

    # Step 2: Gentle inward retraction onto the triangle interior when too close to a crease
    if retract and nearest is not None:
        _e_dir, v_tan, d_near = nearest
        desired_clear = min(hw * 0.92, 0.18 * ln)
        if 1e-5 < d_near < desired_clear:
            push = min(desired_clear - d_near, 0.16 * ln)
            u_out = v_tan / d_near
            p_cand = _project_point_to_triangle_clamped(
                p_b - u_out * push, tri_verts_b[0], tri_verts_b[1], tri_verts_b[2], margin=0.04
            )
            # Accept retraction only if it actually improves minimum clearance without worsening another crease
            cand_min = 1e9
            for a_b, b_b, ab_b, ab_len_sq, _dir, _q, _vt, _de in near_edges:
                tp = max(0.0, min(1.0, (p_cand - a_b).dot(ab_b) / ab_len_sq))
                qc = a_b + ab_b * tp
                vc = qc - p_cand
                vtc = vc - n_b * vc.dot(n_b)
                dc = vtc.length
                if dc < cand_min:
                    cand_min = dc
            if cand_min > min_d + 1e-4:
                p_b = p_cand
                min_d = cand_min

    # Step 3: Exact elliptical brush-tip support clamping against all nearby sharp edges
    min_hl = 0.03
    min_hw = 0.02
    final_min_d = 1e9
    for a_b, b_b, ab_b, ab_len_sq, _dir, _q, _vt, _de in near_edges:
        tp = max(0.0, min(1.0, (p_b - a_b).dot(ab_b) / ab_len_sq))
        q = a_b + ab_b * tp
        v = q - p_b
        if abs(v.dot(n_b)) > plane_tol:
            continue
        v_tan = v - n_b * v.dot(n_b)
        d_edge = v_tan.length
        if d_edge < final_min_d:
            final_min_d = d_edge
        if d_edge < 1e-6:
            hl = min(hl, min_hl)
            hw = min(hw, min_hw)
            continue

        u = v_tan / d_edge
        proj_t = abs(t_b.dot(u))
        proj_s = abs(s_b.dot(u))
        allowed = max(0.022, d_edge * 0.96)
        sup = math.hypot(hl * proj_t, hw * proj_s)
        if sup > allowed:
            # First shrink the axis facing the crease most directly
            if proj_t >= proj_s and proj_t > 0.15:
                rem_sq = allowed * allowed - (hw * proj_s) ** 2
                if rem_sq > 0.0:
                    hl = min(hl, max(min_hl, math.sqrt(rem_sq) / proj_t))
                else:
                    hl = min(hl, max(min_hl, allowed / max(proj_t, 0.25)))
            elif proj_s > 0.15:
                rem_sq = allowed * allowed - (hl * proj_t) ** 2
                if rem_sq > 0.0:
                    hw = min(hw, max(min_hw, math.sqrt(rem_sq) / proj_s))
                else:
                    hw = min(hw, max(min_hw, allowed / max(proj_s, 0.25)))

            # Re-check elliptical support and apply uniform scale if still exceeding
            sup2 = math.hypot(hl * proj_t, hw * proj_s)
            if sup2 > allowed:
                k = allowed / max(sup2, 1e-6)
                hl = max(min_hl, hl * k)
                hw = max(min_hw, hw * k)

    return p_b, t_b, s_b, 2.0 * hl, 2.0 * hw, final_min_d


# ---------------------------------------------------------------------------
# Surface & Curve Stroke Sampling Directly from Live Blender 3D Objects
# ---------------------------------------------------------------------------
def _compute_flow_tangent_3js(flow: str, pos_t: list[float], n_t: Vector, rng: random.Random) -> Vector:
    up_t = Vector((0.0, 1.0, 0.0))
    if flow == "upward":
        tangent = up_t - n_t * up_t.dot(n_t)
        if tangent.length < 1e-4:
            tangent = Vector((1.0, 0.0, 0.0))
        return tangent.normalized()
    if flow == "radial":
        rad = Vector((pos_t[0], 0.0, pos_t[2]))
        if rad.length < 1e-4:
            rad = Vector((1.0, 0.0, 0.0))
        rad.normalize()
        tangent = rad - n_t * rad.dot(n_t)
        if tangent.length < 1e-4:
            tangent = Vector((0.0, 1.0, 0.0))
        return tangent.normalized()
    if flow == "strata":
        horiz = up_t.cross(n_t)
        if horiz.length < 1e-4:
            horiz = Vector((1.0, 0.0, 0.0))
        horiz.normalize()
        t_raw = horiz + Vector((0.0, (rng.random() - 0.5) * 0.14, 0.0))
        t_proj = t_raw - n_t * t_raw.dot(n_t)
        if t_proj.length < 1e-4:
            return horiz
        return t_proj.normalized()
    # 'contour' default
    horiz = up_t.cross(n_t)
    if horiz.length < 1e-4:
        ang = rng.random() * math.pi * 2.0
        horiz = Vector((math.cos(ang), 0.0, math.sin(ang)))
        horiz = horiz - n_t * horiz.dot(n_t)
        if horiz.length < 1e-4:
            horiz = Vector((1.0, 0.0, 0.0))
    return horiz.normalized()


def _sample_single_surface_pass(
    surf: MeshSurfaceData,
    layer_list: list,
    target_count: int,
    color_fn,
    brushes,
    length_range: tuple[float, float],
    width_ratio: float,
    flow: str,
    facing: int,
    layer_pass: int,
    size_scale: float,
    width_extra_mul: float,
    value_shift: float,
    emit: float,
    motion: int,
    body: int,
    lift: float,
    bend_range: tuple[float, float],
    sway: float,
    part_id: int,
    front_origin,
    front_radius: float,
    offset_3js,
    filter_fn,
    rng: random.Random,
    *,
    is_bed_pass: bool = False,
    bed_lift: float = -0.025,
    bed_lift_jitter: float = 0.007,
    is_top_pass: bool = False,
    dir_jitter: float = 0.24,
    clamp_creases: bool = True,
    align_creases: bool = True,
    allow_dry: bool = False,
    curvature_scale: float = 1.0,
    extra_pressure_bias: float = 0.0,
    use_r2_sampling: bool = True,
    r2_offset: int = 0,
    solid_flag: bool = False,
):
    if target_count <= 0:
        return 0

    tris = surf.tris
    cum_areas = surf.cum_areas
    total_area = surf.total_area
    is_surface = (facing == STROKE_FACING["SURFACE"])
    ref_base_wid = 0.5 * (length_range[0] + length_range[1]) * width_ratio

    # Sanitize brush list for surface passes
    if isinstance(brushes, (list, tuple)):
        safe_brushes = tuple(
            sanitize_surface_brush(b, allow_dry=(allow_dry or not is_surface))
            for b in brushes
        )
    else:
        safe_brushes = (sanitize_surface_brush(brushes, allow_dry=(allow_dry or not is_surface)),)

    attempts = 0
    added = 0
    max_attempts = max(target_count * 6, target_count + 200)
    ox, oy, oz = float(offset_3js[0]), float(offset_3js[1]), float(offset_3js[2])

    while added < target_count and attempts < max_attempts:
        seq_i = r2_offset + attempts
        attempts += 1

        if use_r2_sampling:
            u_area = ((seq_i + 1) * R2_ALPHA1 + 0.137 * (r2_offset % 13)) % 1.0
            r_a = ((seq_i + 1) * R2_ALPHA2 + 0.293 * (r2_offset % 11)) % 1.0
            r_b = ((seq_i + 1) * PHI_CONJ + 0.419 * (r2_offset % 7)) % 1.0
            if r_a + r_b > 1.0:
                r_a = 1.0 - r_a
                r_b = 1.0 - r_b
            w0 = 1.0 - r_a - r_b
            w1 = r_a
            w2 = r_b
        else:
            u_area = rng.random()
            r1 = math.sqrt(rng.random())
            r2 = rng.random()
            w0 = 1.0 - r1
            w1 = r1 * (1.0 - r2)
            w2 = r1 * r2

        idx = bisect.bisect_left(cum_areas, u_area * total_area)
        if idx >= len(tris):
            idx = len(tris) - 1
        tri = tris[idx]
        p0_b, p1_b, p2_b, n0_b, n1_b, n2_b, fn_b = tri[0:7]

        # Barycentrically interpolated point & smooth split-aware normal (Blender space)
        p_b = p0_b * w0 + p1_b * w1 + p2_b * w2
        n_b = n0_b * w0 + n1_b * w1 + n2_b * w2
        if n_b.length > 1e-6:
            n_b.normalize()
        else:
            n_b = fn_b.copy()

        pos_t_raw = [p_b.x + ox, p_b.z + oy, -p_b.y + oz]
        n_t_vec = b2t_vec_raw(n_b)
        n_t_list = [round(n_t_vec.x, 4), round(n_t_vec.y, 4), round(n_t_vec.z, 4)]

        if filter_fn is not None and not filter_fn(pos_t_raw, n_t_list, rng):
            continue

        # Compute base flow tangent in Three.js space + subtle directional jitter
        tangent_t = _compute_flow_tangent_3js(flow, pos_t_raw, n_t_vec, rng)
        side_t = n_t_vec.cross(tangent_t)
        if side_t.length > 1e-5:
            side_t.normalize()
            jit_ang = (rng.random() - 0.5) * 2.0 * dir_jitter
            tangent_t = (tangent_t * math.cos(jit_ang) + side_t * math.sin(jit_ang)).normalized()
            side_t = n_t_vec.cross(tangent_t).normalized()
        else:
            side_t = Vector((1.0, 0.0, 0.0))

        # Initial stroke dimensions
        raw_ln = rng.uniform(length_range[0], length_range[1]) * size_scale
        raw_wd = raw_ln * width_ratio * width_extra_mul * rng.uniform(0.86, 1.14)

        # Architectural crease clamping (> 35 deg & boundaries) in Blender space
        if is_surface and clamp_creases and surf.sharp_edges:
            t_b = Vector((tangent_t.x, -tangent_t.z, tangent_t.y)).normalized()
            s_b = n_b.cross(t_b)
            if s_b.length > 1e-5:
                s_b.normalize()
            else:
                s_b = Vector((1.0, 0.0, 0.0))

            p_b, t_b, s_b, ln, wd, min_d = clamp_stroke_to_creases(
                surf,
                p_b,
                (p0_b, p1_b, p2_b),
                n_b,
                t_b,
                s_b,
                raw_ln,
                raw_wd,
                align_to_edge=align_creases,
                retract=True,
            )
            # Skip razor-edge slivers when ample retry budget remains
            if min_d < 0.014 and attempts < max_attempts - (target_count - added) * 2:
                continue

            # Re-evaluate smooth normal at retracted position if moved
            pos_t_raw = [p_b.x + ox, p_b.z + oy, -p_b.y + oz]
            tangent_t = b2t_vec_raw(t_b)
            # Re-orthogonalize tangent_t against n_t_vec
            t_proj = tangent_t - n_t_vec * tangent_t.dot(n_t_vec)
            if t_proj.length > 1e-5:
                tangent_t = t_proj.normalized()
            side_t = n_t_vec.cross(tangent_t)
            if side_t.length > 1e-5:
                side_t.normalize()
        else:
            ln, wd = raw_ln, raw_wd

        # Local surface curvature [kappaAlong, kappaAcross] along (tangent_t, side_t)
        if is_surface:
            curv = estimate_triangle_curvature(tri, tangent_t, side_t, ln, wd, curvature_scale=curvature_scale)
        else:
            curv = (0.0, 0.0)

        col_res = color_fn(pos_t_raw, n_t_list, rng) if callable(color_fn) else color_fn
        if isinstance(col_res, tuple) and len(col_res) == 2:
            col_val, extra_emit = col_res
        else:
            col_val, extra_emit = col_res, emit

        rank = _next_stroke_rank()
        r2_jit = ((rank * R2_ALPHA2) % 1.0)
        ao_val = max(0.35, min(1.0, 0.72 + 0.28 * max(-0.4, n_t_list[1])))
        dly = front_at(pos_t_raw, rng.random(), front_origin, front_radius)

        if is_bed_pass:
            st_lift = round(lift + bed_lift + bed_lift_jitter * r2_jit, 4)
            st_press = 0.0
            st_bend = round((r2_jit - 0.5) * 0.08, 4)
            st_dly = max(0.01, dly - 0.04)
            st_emit = extra_emit * 0.75
            br = "flat2"
        elif is_top_pass:
            st_lift = lift
            st_press = compute_shingle_pressure(2, ref_base_wid, rank, extra_pressure_bias) if is_surface else 1.0
            st_bend = rng.uniform(bend_range[0], bend_range[1])
            st_dly = min(0.96, dly + 0.05)
            st_emit = extra_emit
            br = rng.choice(safe_brushes)
        else:
            st_lift = lift
            st_press = compute_shingle_pressure(1, ref_base_wid, rank, extra_pressure_bias) if is_surface else 1.0
            st_bend = rng.uniform(bend_range[0], bend_range[1])
            st_dly = dly
            st_emit = extra_emit
            br = rng.choice(safe_brushes)

        layer_list.append(
            make_stroke(
                pos=pos_t_raw,
                dir_vec=[tangent_t.x, tangent_t.y, tangent_t.z],
                normal=n_t_list,
                length=ln,
                width=wd,
                color=col_val,
                value_shift=value_shift,
                emit=st_emit,
                brush=br,
                pressure=st_press,
                facing=facing,
                motion=motion,
                body=body,
                pop=is_top_pass,
                solid=(True if is_bed_pass else solid_flag),
                ao=ao_val,
                layer_pass=layer_pass,
                delay=st_dly,
                bend=st_bend,
                lift=st_lift,
                sway=sway,
                part_id=part_id,
                seed=rng.random(),
                curvature=curv,
            )
        )
        added += 1

    return added


def sample_mesh_to_strokes(
    obj,
    layer_list: list,
    count: int,
    color_fn,
    brushes=("flat", "knife", "dab"),
    length_range=(0.55, 1.15),
    width_ratio: float = 0.44,
    flow: str = "contour",
    facing: int = 1,
    under: bool = True,
    top: bool = False,
    under_scale: float = 1.38,
    top_scale: float = 0.54,
    emit: float = 0.0,
    motion: int = 0,
    body: int = 0,
    lift: float = 0.0,
    bend_range=(-0.10, 0.10),
    sway: float = 0.0,
    part_id: int = 0,
    front_origin=(0.0, 1.0, 0.0),
    front_radius: float = 24.0,
    seed: int = 101,
    offset_3js=(0.0, 0.0, 0.0),
    filter_fn=None,
    # Surface-conforming upgrades (Ticket 01+)
    crease_angle_deg: float = 35.0,
    recalc_normals: bool = True,
    clamp_creases: bool = True,
    align_creases: bool = True,
    bed_ratio: float = 0.65,
    top_ratio: float = 0.32,
    bed_lift: float = -0.025,
    bed_lift_jitter: float = 0.007,
    dir_jitter: float = 0.22,
    allow_dry: bool = False,
    curvature_scale: float = 1.0,
    extra_pressure_bias: float = 0.0,
    use_r2_sampling: bool = True,
    solid_shingles: bool = False,
    top_brushes=("dab", "flat2", "round2"),
):
    """
    Evaluates a Blender mesh object (with modifiers), computes split-aware smooth normals (> 35 deg
    creases preserved), local surface curvature [kappaAlong, kappaAcross], and sharp-edge overhang
    clamping, then emits:
      - Pass 0 (when under=True on SURFACE): inward-inset uniform R2 solid bed pass (lift ~ -0.025, pressure=0.0)
      - Pass 1: primary surface shingle pass (lift=0.0, unique golden-ratio monotonic pressure)
      - Pass 2 (when top=True): impasto accent pop pass (strictly above Pass 1 in pressure)
    """
    max_extent = max(length_range[1] * (under_scale if under else 1.0), 0.5)
    surf = prepare_mesh_surface(
        obj,
        crease_angle_deg=crease_angle_deg,
        recalc_normals=recalc_normals,
        cell_size=max(0.55, max_extent * 0.85),
    )
    if surf is None:
        return 0

    rng = random.Random(seed)
    total_added = 0
    is_surface = (facing == STROKE_FACING["SURFACE"])

    # Pass 0: Inward-inset uniform R2 solid bed pass to seal silhouettes cleanly with zero gaps
    if under and is_surface:
        bed_count = max(1, int(round(count * max(0.15, float(bed_ratio)))))
        total_added += _sample_single_surface_pass(
            surf,
            layer_list,
            bed_count,
            color_fn,
            ("flat2",),
            length_range,
            width_ratio,
            flow,
            facing,
            layer_pass=0,
            size_scale=under_scale,
            width_extra_mul=1.08,
            value_shift=-0.05,
            emit=emit,
            motion=motion,
            body=body,
            lift=lift,
            bend_range=(-0.04, 0.04),
            sway=sway,
            part_id=part_id,
            front_origin=front_origin,
            front_radius=front_radius,
            offset_3js=offset_3js,
            filter_fn=filter_fn,
            rng=rng,
            is_bed_pass=True,
            bed_lift=bed_lift,
            bed_lift_jitter=bed_lift_jitter,
            dir_jitter=0.10,
            clamp_creases=clamp_creases,
            align_creases=align_creases,
            allow_dry=False,
            curvature_scale=curvature_scale,
            extra_pressure_bias=0.0,
            use_r2_sampling=True,
            r2_offset=int(seed) * 17,
            solid_flag=True,
        )

    # Pass 1: Primary surface shingle pass
    total_added += _sample_single_surface_pass(
        surf,
        layer_list,
        count,
        color_fn,
        brushes,
        length_range,
        width_ratio,
        flow,
        facing,
        layer_pass=1,
        size_scale=1.0,
        width_extra_mul=1.0,
        value_shift=0.0,
        emit=emit,
        motion=motion,
        body=body,
        lift=lift,
        bend_range=bend_range,
        sway=sway,
        part_id=part_id,
        front_origin=front_origin,
        front_radius=front_radius,
        offset_3js=offset_3js,
        filter_fn=filter_fn,
        rng=rng,
        is_bed_pass=False,
        is_top_pass=False,
        dir_jitter=dir_jitter,
        clamp_creases=clamp_creases,
        align_creases=align_creases,
        allow_dry=allow_dry,
        curvature_scale=curvature_scale,
        extra_pressure_bias=extra_pressure_bias,
        use_r2_sampling=use_r2_sampling,
        r2_offset=int(seed) * 31 + 1009,
        solid_flag=solid_shingles,
    )

    # Pass 2: Top accent / impasto highlight pass
    if top:
        top_count = max(1, int(round(count * max(0.08, float(top_ratio)))))
        total_added += _sample_single_surface_pass(
            surf,
            layer_list,
            top_count,
            color_fn,
            top_brushes,
            length_range,
            width_ratio,
            flow,
            facing,
            layer_pass=2,
            size_scale=top_scale,
            width_extra_mul=1.12,
            value_shift=0.12,
            emit=emit,
            motion=motion,
            body=body,
            lift=lift,
            bend_range=bend_range,
            sway=sway,
            part_id=part_id,
            front_origin=front_origin,
            front_radius=front_radius,
            offset_3js=offset_3js,
            filter_fn=filter_fn,
            rng=rng,
            is_bed_pass=False,
            is_top_pass=True,
            dir_jitter=dir_jitter * 1.15,
            clamp_creases=clamp_creases,
            align_creases=align_creases,
            allow_dry=allow_dry,
            curvature_scale=curvature_scale,
            extra_pressure_bias=extra_pressure_bias,
            use_r2_sampling=use_r2_sampling,
            r2_offset=int(seed) * 53 + 4099,
            solid_flag=False,
        )

    return total_added


def sample_solid_shell_conforming(
    obj,
    layer_list: list,
    color_fn,
    target_density: float = 16.0,
    min_count: int = 120,
    max_count: int = 4000,
    length_range=(0.18, 0.34),
    width_ratio: float = 0.72,
    brushes=("flat2", "round2", "dab"),
    under_scale: float = 1.38,
    flow: str = "contour",
    body: int = 0,
    part_id: int = 0,
    seed: int = 500,
    front_origin=(0.0, 0.0, 0.0),
    front_radius: float = 4.0,
    curvature_scale: float = 1.0,
    crease_angle_deg: float = 35.0,
    clamp_creases: bool = True,
    filter_fn=None,
):
    """
    Airtight curved-shell sampler for small hero forms (e.g., Companion Robot head/torso/arms,
    sculpted domes, shrines) with smooth split-aware normals, local curvature wrapping,
    inward-inset R2 solid bed pass, and monotonic physical pressure.
    """
    surf = prepare_mesh_surface(obj, crease_angle_deg=crease_angle_deg, recalc_normals=True, cell_size=0.45)
    if surf is None:
        return 0
    auto_count = int(round(surf.total_area * float(target_density)))
    count = max(int(min_count), min(int(max_count), auto_count))
    return sample_mesh_to_strokes(
        obj,
        layer_list,
        count=count,
        color_fn=color_fn,
        brushes=brushes,
        length_range=length_range,
        width_ratio=width_ratio,
        flow=flow,
        facing=STROKE_FACING["SURFACE"],
        under=True,
        top=False,
        under_scale=under_scale,
        bed_ratio=0.80,
        body=body,
        lift=0.0,
        bend_range=(-0.05, 0.05),
        dir_jitter=0.14,
        part_id=part_id,
        front_origin=front_origin,
        front_radius=front_radius,
        seed=seed,
        filter_fn=filter_fn,
        crease_angle_deg=crease_angle_deg,
        clamp_creases=clamp_creases,
        curvature_scale=curvature_scale,
        solid_shingles=True,
    )


def sample_curve_to_strokes(
    points_3js: list,
    layer_list: list,
    count: int,
    palette,
    brushes=("round", "flat", "liner"),
    length_scale: float = 1.4,
    width: float = 0.36,
    jitter_radius: float = 0.14,
    facing: int = 0,
    emit: float = 0.0,
    unlit: bool = False,
    motion: int = 0,
    body: int = 0,
    bend_amp: float = 0.14,
    sway: float = 0.0,
    under: bool = False,
    top: bool = False,
    closed: bool = False,
    front_origin=(0.0, 1.0, 0.0),
    front_radius: float = 24.0,
    seed: int = 202,
):
    if len(points_3js) < 2 or count <= 0:
        return
    rng = random.Random(seed)
    pts = [Vector((float(p[0]), float(p[1]), float(p[2]))) for p in points_3js]
    if closed:
        pts = pts + [pts[0]]

    seg_lens = []
    cum = [0.0]
    total = 0.0
    for i in range(len(pts) - 1):
        sl = (pts[i + 1] - pts[i]).length
        seg_lens.append(sl)
        total += sl
        cum.append(total)
    if total < 1e-6:
        return

    step_len = total / max(1, count)
    for i in range(count):
        u = ((i + rng.uniform(0.15, 0.85)) / count) * total
        s_idx = min(len(seg_lens) - 1, max(0, bisect.bisect_right(cum, u) - 1))
        local_t = (u - cum[s_idx]) / max(1e-6, seg_lens[s_idx])
        p = pts[s_idx].lerp(pts[s_idx + 1], local_t)
        tan = pts[s_idx + 1] - pts[s_idx]
        if tan.length < 1e-6:
            tan = Vector((1.0, 0.0, 0.0))
        tan.normalize()

        up = Vector((0.0, 1.0, 0.0))
        side = tan.cross(up)
        if side.length < 1e-4:
            side = Vector((1.0, 0.0, 0.0))
        side.normalize()
        nrm = side.cross(tan).normalized()

        ang = rng.random() * math.pi * 2.0
        jr = rng.random() * jitter_radius
        p_jit = p + side * (math.cos(ang) * jr) + nrm * (math.sin(ang) * jr)

        col = palette(i / max(1, count), rng) if callable(palette) else rng.choice(palette)
        br = rng.choice(brushes) if isinstance(brushes, (list, tuple)) else brushes
        ln = max(0.14, step_len * length_scale * rng.uniform(0.85, 1.25))
        wd = width * rng.uniform(0.82, 1.18)

        add_layered_stroke(
            layer_list,
            under=under,
            top=top,
            pos=[p_jit.x, p_jit.y, p_jit.z],
            dir_vec=[tan.x, tan.y, tan.z],
            normal=[nrm.x, nrm.y, nrm.z],
            length=ln,
            width=wd,
            color=col,
            emit=emit,
            brush=br,
            facing=facing,
            unlit=unlit,
            motion=motion,
            body=body,
            bend=(rng.random() - 0.5) * 2.0 * bend_amp,
            sway=sway,
            delay=front_at([p_jit.x, p_jit.y, p_jit.z], rng.random(), front_origin, front_radius),
            seed=rng.random(),
        )


# ---------------------------------------------------------------------------
# Combined Dual-BVH Contact AO & Stroke-Accurate Directional Sun Shadow Baking
# ---------------------------------------------------------------------------
_STROKE_OCCLUDER_SKIP_SUBSTRINGS = (
    "water", "pool", "wash", "glow", "orbit", "wind", "packets", "additive",
)


def _smoothstep(edge0: float, edge1: float, x: float) -> float:
    if edge1 == edge0:
        return 0.0 if x < edge0 else 1.0
    t = max(0.0, min(1.0, (x - edge0) / (edge1 - edge0)))
    return t * t * (3.0 - 2.0 * t)


def _generate_fibonacci_hemisphere(n_rays: int) -> list[tuple[float, float, float]]:
    """Cosine-weighted Fibonacci hemisphere directions with z >= 0.22 to prevent grazing self-hits."""
    dirs = []
    golden_angle = math.pi * (3.0 - math.sqrt(5.0))
    for i in range(max(1, int(n_rays))):
        # Spread z across [0.22, 0.98] for rich contact occlusion without self-shadowing flat surfaces
        u = (i + 0.5) / float(n_rays)
        z = math.sqrt(0.05 + 0.91 * u)
        r = math.sqrt(max(0.0, 1.0 - z * z))
        theta = i * golden_angle
        dirs.append((math.cos(theta) * r, math.sin(theta) * r, z))
    return dirs


def _generate_sun_cone_offsets(n_rays: int, cone_tan: float = 0.036) -> list[tuple[float, float]]:
    """Deterministic disk offsets around sun direction for crisp EEVEE-like penumbra."""
    if n_rays <= 1:
        return [(0.0, 0.0)]
    pts = [(0.0, 0.0)]
    rem = n_rays - 1
    for i in range(rem):
        ang = (i / float(rem)) * math.pi * 2.0 + 0.4
        pts.append((math.cos(ang) * cone_tan, math.sin(ang) * cone_tan))
    return pts


def _generate_sun_ray_weights(n_rays: int) -> list[float]:
    """Center-weighted sun ray kernel: for 5 rays -> [0.36, 0.16, 0.16, 0.16, 0.16]."""
    if n_rays <= 1:
        return [1.0]
    w_center = 0.36 if n_rays >= 3 else 0.50
    w_perim = (1.0 - w_center) / float(n_rays - 1)
    return [w_center] + [w_perim] * (n_rays - 1)


def _is_shadow_casting_layer(lname: str, layer_modes: dict[str, str] | None) -> bool:
    mode = (layer_modes or {}).get(lname, "opaque")
    if mode in ("additive", "translucent"):
        return False
    low = lname.lower()
    if any(sub in low for sub in _STROKE_OCCLUDER_SKIP_SUBSTRINGS):
        return False
    return True


def build_stroke_shadow_bvh(
    layers_dict: dict[str, list[dict]],
    sun_b: Vector,
    *,
    layer_modes: dict[str, str] | None = None,
    layer_offsets_3js: dict | None = None,
    layer_scales: dict | None = None,
    extra_occluder_layers: dict[str, list[dict]] | None = None,
    extra_occluder_offsets_3js: dict | None = None,
    extra_occluder_scales: dict | None = None,
) -> tuple[BVHTree | None, int]:
    """
    Constructs a fast world-space BVHTree of oriented 4-vertex / 2-triangle 3D quads
    from all opaque shadow-casting strokes in `layers_dict` PLUS `extra_occluder_layers`.
    `RIBBON` and `BILLBOARD` strokes are oriented toward `sun_b` so foliage dabs, tree
    trunks, conifer spires, and 3D math sculptures cast crisp EEVEE-accurate silhouettes.
    """
    sun_np = np.array([sun_b.x, sun_b.y, sun_b.z], dtype=np.float32)
    s_len = float(np.linalg.norm(sun_np))
    if s_len > 1e-6:
        sun_np /= s_len
    else:
        sun_np = np.array([-0.4, 0.6, 0.65], dtype=np.float32)
        sun_np /= float(np.linalg.norm(sun_np))

    ref_s = np.array([0.0, 0.0, 1.0], dtype=np.float32) if abs(float(sun_np[2])) < 0.92 else np.array([1.0, 0.0, 0.0], dtype=np.float32)
    sun_u_np = np.cross(sun_np, ref_s)
    sun_u_np /= max(1e-6, float(np.linalg.norm(sun_u_np)))
    front_fallback = np.array([0.0, -1.0, 0.3], dtype=np.float32)
    front_fallback /= float(np.linalg.norm(front_fallback))

    # Collect (strokes, offset_3js, scale, include_all_surface) deduplicated by list object id.
    # - Main `layers_dict`: include only RIBBON/BILLBOARD strokes OR SURFACE strokes with body==FOLIAGE
    #   (all solid STANDARD surface architecture/terrain is represented cleanly without card corners in proxy_bvh!).
    # - `extra_occluder_layers` (e.g. Origins hover fragments, Tech code/math, Python & AI posed Companion Robot):
    #   include ALL non-HALO opaque strokes (SURFACE, RIBBON, BILLBOARD) since their local proxies aren't in world proxy_bvh!
    source_entries = []
    seen_ids = set()

    if extra_occluder_layers:
        for lname, strokes in extra_occluder_layers.items():
            if not strokes or id(strokes) in seen_ids:
                continue
            if not _is_shadow_casting_layer(lname, layer_modes):
                continue
            seen_ids.add(id(strokes))
            off = (extra_occluder_offsets_3js or {}).get(
                lname, (layer_offsets_3js or {}).get(lname, (0.0, 0.0, 0.0))
            )
            sc = float(
                (extra_occluder_scales or {}).get(
                    lname, (layer_scales or {}).get(lname, 1.0)
                )
            )
            source_entries.append((strokes, off, sc, True))

    for lname, strokes in (layers_dict or {}).items():
        if not strokes or id(strokes) in seen_ids or not _is_shadow_casting_layer(lname, layer_modes):
            continue
        seen_ids.add(id(strokes))
        off = (layer_offsets_3js or {}).get(lname, (0.0, 0.0, 0.0))
        sc = float((layer_scales or {}).get(lname, 1.0))
        source_entries.append((strokes, off, sc, False))

    if not source_entries:
        return None, 0

    vert_blocks = []
    total_quads = 0
    f_halo = STROKE_FACING["HALO"]
    f_surf = STROKE_FACING["SURFACE"]
    b_fol = STROKE_BODY["FOLIAGE"]

    for strokes, off, sc, include_all_surface in source_entries:
        ox, oy, oz = float(off[0]), float(off[1]), float(off[2])
        if include_all_surface:
            filtered = [s for s in strokes if (int(s.get("flags", 0)) & 3) != f_halo]
        else:
            filtered = []
            for s in strokes:
                fl = int(s.get("flags", 0))
                fc = fl & 3
                if fc == f_halo:
                    continue
                if fc != f_surf or ((fl >> 6) & 3) == b_fol:
                    filtered.append(s)
        m = len(filtered)
        if m == 0:
            continue

        pos_a = np.empty((m, 3), dtype=np.float32)
        dir_a = np.empty((m, 3), dtype=np.float32)
        nrm_a = np.empty((m, 3), dtype=np.float32)
        len_a = np.empty(m, dtype=np.float32)
        wid_a = np.empty(m, dtype=np.float32)
        lift_a = np.empty(m, dtype=np.float32)
        press_a = np.empty(m, dtype=np.float32)
        facing_a = np.empty(m, dtype=np.int32)

        for i, s in enumerate(filtered):
            p = s["pos"]
            d = s.get("dir", (1.0, 0.0, 0.0))
            nm = s.get("normal", (0.0, 1.0, 0.0))
            pos_a[i, 0] = p[0] * sc + ox
            pos_a[i, 1] = -(p[2] * sc + oz)
            pos_a[i, 2] = p[1] * sc + oy
            dir_a[i, 0] = d[0]
            dir_a[i, 1] = -d[2]
            dir_a[i, 2] = d[1]
            nrm_a[i, 0] = nm[0]
            nrm_a[i, 1] = -nm[2]
            nrm_a[i, 2] = nm[1]
            len_a[i] = max(0.015, float(s.get("len", 0.8)) * sc)
            wid_a[i] = max(0.008, float(s.get("wid", 0.28)) * sc)
            lift_a[i] = float(s.get("lift", 0.0)) * sc
            press_a[i] = float(s.get("pressure", 1.0))
            facing_a[i] = int(s.get("flags", 0)) & 3

        d_norm = np.linalg.norm(dir_a, axis=1, keepdims=True)
        dir_a = np.where(d_norm > 1e-6, dir_a / np.maximum(d_norm, 1e-6), np.array([1.0, 0.0, 0.0], dtype=np.float32))

        n_norm = np.linalg.norm(nrm_a, axis=1, keepdims=True)
        nrm_a = np.where(n_norm > 1e-6, nrm_a / np.maximum(n_norm, 1e-6), np.array([0.0, 0.0, 1.0], dtype=np.float32))

        is_surf = facing_a == STROKE_FACING["SURFACE"]
        is_bill = facing_a == STROKE_FACING["BILLBOARD"]

        # RIBBON basis: orient width perpendicular to both dir and sun_b so full silhouette casts shadow
        side_rib = np.cross(dir_a, sun_np[None, :])
        sr_norm = np.linalg.norm(side_rib, axis=1, keepdims=True)
        side_rib_fb = np.cross(dir_a, front_fallback[None, :])
        srf_norm = np.linalg.norm(side_rib_fb, axis=1, keepdims=True)
        side_rib_fb = np.where(srf_norm > 1e-5, side_rib_fb / np.maximum(srf_norm, 1e-5), np.array([1.0, 0.0, 0.0], dtype=np.float32))
        side_rib = np.where(sr_norm > 1e-5, side_rib / np.maximum(sr_norm, 1e-5), side_rib_fb)
        eff_nrm_rib = np.cross(dir_a, side_rib)
        enr_norm = np.linalg.norm(eff_nrm_rib, axis=1, keepdims=True)
        eff_nrm_rib = np.where(enr_norm > 1e-5, eff_nrm_rib / np.maximum(enr_norm, 1e-5), nrm_a)

        # BILLBOARD basis: orient quad directly facing sun_b for full dappled shadow silhouette
        d_dot_sun = np.sum(dir_a * sun_np[None, :], axis=1, keepdims=True)
        d_proj = dir_a - d_dot_sun * sun_np[None, :]
        dp_norm = np.linalg.norm(d_proj, axis=1, keepdims=True)
        tan_bill = np.where(dp_norm > 1e-5, d_proj / np.maximum(dp_norm, 1e-5), sun_u_np[None, :])
        side_bill = np.cross(sun_np[None, :], tan_bill)
        sb_norm = np.linalg.norm(side_bill, axis=1, keepdims=True)
        side_bill = np.where(sb_norm > 1e-5, side_bill / np.maximum(sb_norm, 1e-5), side_rib)
        eff_nrm_bill = np.broadcast_to(sun_np[None, :], (m, 3))

        # SURFACE basis: exact match to protoStrokeCloud.js / build_stroke_layer_mesh
        side_surf = np.cross(nrm_a, dir_a)
        ss_norm = np.linalg.norm(side_surf, axis=1, keepdims=True)
        side_surf = np.where(ss_norm > 1e-5, side_surf / np.maximum(ss_norm, 1e-5), side_rib)
        tan_surf = np.cross(side_surf, nrm_a)
        ts_norm = np.linalg.norm(tan_surf, axis=1, keepdims=True)
        tan_surf = np.where(ts_norm > 1e-5, tan_surf / np.maximum(ts_norm, 1e-5), dir_a)

        tan_a = np.where(is_surf[:, None], tan_surf, np.where(is_bill[:, None], tan_bill, dir_a))
        side_a = np.where(is_surf[:, None], side_surf, np.where(is_bill[:, None], side_bill, side_rib))
        eff_nrm = np.where(is_surf[:, None], nrm_a, np.where(is_bill[:, None], eff_nrm_bill, eff_nrm_rib))

        p_lift = np.where(is_surf & (press_a > 0.0), (0.036 * press_a / (press_a + 0.22)) * sc, 0.0).astype(np.float32)
        total_lift = lift_a + p_lift

        center = pos_a + eff_nrm * total_lift[:, None]
        hl = (0.48 * len_a)[:, None] * tan_a
        hw = (0.45 * wid_a)[:, None] * side_a

        quads = np.empty((m, 4, 3), dtype=np.float32)
        quads[:, 0, :] = center - hl - hw
        quads[:, 1, :] = center + hl - hw
        quads[:, 2, :] = center + hl + hw
        quads[:, 3, :] = center - hl + hw
        vert_blocks.append(quads.reshape((-1, 3)))
        total_quads += m

    if total_quads == 0:
        return None, 0

    all_verts = np.concatenate(vert_blocks, axis=0) if len(vert_blocks) > 1 else vert_blocks[0]
    verts_list = all_verts.tolist()
    polys = []
    polys_append = polys.append
    for b in range(0, total_quads * 4, 4):
        polys_append((b, b + 1, b + 2))
        polys_append((b, b + 2, b + 3))

    return BVHTree.FromPolygons(verts_list, polys), total_quads * 2


def _resolve_proxy_candidates(
    proxy_objects: list | None = None,
    collection_name: str = "Guide_Proxies",
) -> list:
    if proxy_objects is None:
        col = bpy.data.collections.get(collection_name)
        if col is not None:
            return [o for o in col.objects if o.type == "MESH"]
        return [o for o in bpy.data.objects if o.type == "MESH" and o.name.startswith("Proxy_")]
    return [o for o in proxy_objects if o is not None and o.type == "MESH"]


def build_combined_proxy_bvh(
    proxy_objects: list | None = None,
    collection_name: str = "Guide_Proxies",
    exclude_substrings: tuple[str, ...] = ("Water", "Basin", "Pool", "Stream", "Mist", "Holo"),
) -> BVHTree | None:
    """
    Constructs a single world-space mathutils.bvhtree.BVHTree combining all solid proxy meshes
    in the Sanctuary so contact AO and directional sun shadows bake across neighboring objects.
    """
    candidates = _resolve_proxy_candidates(proxy_objects=proxy_objects, collection_name=collection_name)

    objs = []
    for o in candidates:
        if any(sub.lower() in o.name.lower() for sub in exclude_substrings):
            continue
        objs.append(o)

    if not objs:
        return None

    depsgraph = bpy.context.evaluated_depsgraph_get()
    verts = []
    polys = []
    v_offset = 0

    for obj in objs:
        eval_obj = obj.evaluated_get(depsgraph)
        mesh = eval_obj.to_mesh()
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.triangulate(bm, faces=bm.faces[:])
        bm.transform(obj.matrix_world)
        bm.verts.ensure_lookup_table()
        for v in bm.verts:
            verts.append(v.co.copy())
        for f in bm.faces:
            polys.append((
                f.verts[0].index + v_offset,
                f.verts[1].index + v_offset,
                f.verts[2].index + v_offset,
            ))
        v_offset += len(bm.verts)
        bm.free()
        eval_obj.to_mesh_clear()

    if not verts or not polys:
        return None
    return BVHTree.FromPolygons(verts, polys)


def bake_bvh_contact_ao_and_shadows(
    layers_dict: dict[str, list[dict]],
    sanctuary_id: str | None = None,
    *,
    proxy_objects: list | None = None,
    layer_modes: dict[str, str] | None = None,
    palette_override: dict | None = None,
    sun_dir_3js=None,
    ao_rays: int = 10,
    ao_radius: float = 4.5,
    sun_rays: int = 5,
    sun_distance: float = 62.0,
    cone_tan: float = 0.036,
    ao_min: float = 0.20,
    emit_skip_threshold: float = 0.10,
    color_grounding: float = 0.14,
    layer_offsets_3js: dict | None = None,
    layer_scales: dict | None = None,
    exclude_proxy_substrings: tuple[str, ...] = ("Water", "Basin", "Pool", "Stream", "Mist", "Holo"),
    skip_layers: tuple[str, ...] = ("additive",),
    include_stroke_occluders: bool = True,
    extra_occluder_layers: dict[str, list[dict]] | None = None,
    extra_occluder_offsets_3js: dict | None = None,
    extra_occluder_scales: dict | None = None,
) -> dict:
    """
    Dual-BVH raytracer baking separate pure hemisphere Contact AO (`s["ao"]`) and crisp
    EEVEE-matched directional Sun Visibility (`s["sunVis"]` in [0.0..1.0]):
    - `proxy_bvh` (Guide_Proxies): smooth hemisphere contact AO + close architectural curb/wall sun shadows.
    - `stroke_shadow_bvh` (opaque brushstrokes + `extra_occluder_layers`): true dappled brushstroke
      silhouettes (olive leaves, conifer boughs, floating terminal slates, 3D math sculptures, arches,
      hovering fragments) with a self-shingle acne guard (`max(0.45, 0.82 * stroke_len_world)`).
    Skips unlit, emit > emit_skip_threshold, HALO, and additive layers (ensuring `sunVis = 1.0`).
    """
    t0 = time.perf_counter()
    pal = dict(DEFAULT_PALETTES.get(sanctuary_id or "origins", DEFAULT_PALETTES["origins"]))
    if palette_override:
        pal.update(palette_override)

    sd_t = sun_dir_3js if sun_dir_3js is not None else pal.get("sunDir", [-0.4, 0.65, -0.6])
    sun_b = Vector((float(sd_t[0]), -float(sd_t[2]), float(sd_t[1])))
    if sun_b.length < 1e-6:
        sun_b = Vector((-0.4, 0.6, 0.65))
    sun_b.normalize()

    ao_proxy_bvh = build_combined_proxy_bvh(proxy_objects=proxy_objects, exclude_substrings=exclude_proxy_substrings)
    # Exclude OliveTree / Conifer coarse core proxies from directional sun BVH so actual
    # FOLIAGE / RIBBON leaf strokes in `stroke_shadow_bvh` cast crisp dappled leafy shadows,
    # while keeping them in `ao_proxy_bvh` for rich trunk/meadow contact AO!
    foliage_proxy_exclusions = ("OliveTree", "Conifer")
    candidates = _resolve_proxy_candidates(proxy_objects=proxy_objects)
    has_foliage_proxy = any(
        (not any(sub.lower() in o.name.lower() for sub in exclude_proxy_substrings))
        and any(fsub.lower() in o.name.lower() for fsub in foliage_proxy_exclusions)
        for o in candidates
    )
    if has_foliage_proxy and include_stroke_occluders:
        sun_proxy_bvh = build_combined_proxy_bvh(
            proxy_objects=proxy_objects,
            exclude_substrings=tuple(exclude_proxy_substrings) + foliage_proxy_exclusions,
        )
    else:
        sun_proxy_bvh = ao_proxy_bvh

    stroke_bvh = None
    stroke_occ_tris = 0
    if include_stroke_occluders:
        stroke_bvh, stroke_occ_tris = build_stroke_shadow_bvh(
            layers_dict,
            sun_b,
            layer_modes=layer_modes,
            layer_offsets_3js=layer_offsets_3js,
            layer_scales=layer_scales,
            extra_occluder_layers=extra_occluder_layers,
            extra_occluder_offsets_3js=extra_occluder_offsets_3js,
            extra_occluder_scales=extra_occluder_scales,
        )

    if ao_proxy_bvh is None and sun_proxy_bvh is None and stroke_bvh is None:
        return {"baked": 0, "skipped": 0, "elapsed_s": 0.0, "stroke_occluder_tris": 0}

    # Tangent basis around sun direction for crisp EEVEE-like penumbra cone
    ref_s = Vector((0.0, 0.0, 1.0)) if abs(sun_b.z) < 0.92 else Vector((1.0, 0.0, 0.0))
    sun_u = sun_b.cross(ref_s).normalized()
    sun_v = sun_b.cross(sun_u).normalized()

    # Cool/deep ambient crevice tint derived from Sanctuary skyColor + canvasGround
    sky_rgb = hex_to_linear_rgb(pal.get("skyColor", "#202b44"))
    gnd_rgb = hex_to_linear_rgb(pal.get("canvasGround", "#161822"))
    amb_r = sky_rgb[0] * 0.65 + gnd_rgb[0] * 0.35
    amb_g = sky_rgb[1] * 0.65 + gnd_rgb[1] * 0.35
    amb_b = sky_rgb[2] * 0.65 + gnd_rgb[2] * 0.35

    hemi_dirs = _generate_fibonacci_hemisphere(ao_rays)
    sun_offsets = _generate_sun_cone_offsets(sun_rays, cone_tan=float(cone_tan))
    sun_weights = _generate_sun_ray_weights(len(sun_offsets))
    sun_kernel = list(zip(sun_offsets, sun_weights))
    inv_ao_r = 1.0 / max(0.25, float(ao_radius))
    inv_n_ao = 1.0 / max(1, len(hemi_dirs))

    baked = 0
    skipped = 0
    shadowed_count = 0
    ao_ray_cast = ao_proxy_bvh.ray_cast if ao_proxy_bvh is not None else None
    sun_proxy_ray_cast = sun_proxy_bvh.ray_cast if sun_proxy_bvh is not None else None
    stroke_ray_cast = stroke_bvh.ray_cast if stroke_bvh is not None else None
    ao_lo = max(0.18, float(ao_min))
    c_str = max(0.0, min(0.6, float(color_grounding)))
    sun_dist = float(sun_distance)

    for lname, strokes in layers_dict.items():
        if not strokes:
            continue
        mode = (layer_modes or {}).get(lname, "opaque")
        if mode == "additive" or lname in skip_layers or "additive" in lname.lower() or "glow" in lname.lower():
            for s in strokes:
                s.setdefault("sunVis", 1.0)
            skipped += len(strokes)
            continue

        ox, oy, oz = (layer_offsets_3js or {}).get(lname, (0.0, 0.0, 0.0))
        sc = float((layer_scales or {}).get(lname, 1.0))

        for idx, s in enumerate(strokes):
            fl = int(s.get("flags", 0))
            facing = fl & 3
            unlit = ((fl >> 2) & 1) == 1
            em = float(s.get("emit", 0.0))
            if unlit or em > emit_skip_threshold or facing == STROKE_FACING["HALO"]:
                s.setdefault("sunVis", 1.0)
                skipped += 1
                continue

            p = s["pos"]
            nm = s.get("normal", [0.0, 1.0, 0.0])
            wid = float(s.get("wid", 0.25)) * sc
            stroke_len_world = float(s.get("len", 0.6)) * sc
            lift_val = float(s.get("lift", 0.0)) * sc
            press_val = float(s.get("pressure", 1.0))
            p_lift = (0.036 * press_val / (press_val + 0.22)) * sc if (facing == STROKE_FACING["SURFACE"] and press_val > 0.0) else 0.0
            base_lift = max(0.0, lift_val + p_lift)

            # Three.js -> Blender world space
            px = p[0] * sc + ox
            py = -(p[2] * sc + oz)
            pz = p[1] * sc + oy
            p_b = Vector((px, py, pz))

            n_b = Vector((float(nm[0]), -float(nm[2]), float(nm[1])))
            if n_b.length < 1e-6:
                n_b = Vector((0.0, 0.0, 1.0))
            else:
                n_b.normalize()

            # Ray origins: smooth contact AO offset, tight proxy sun offset, stroke-BVH sun offset
            orig_ao = p_b + n_b * (0.07 + 0.35 * wid)
            orig_sun = p_b + n_b * (0.06 + 0.20 * wid) + sun_b * 0.04
            orig_stroke_sun = p_b + n_b * (0.09 + base_lift)

            # Per-stroke deterministic azimuth rotation of hemisphere & sun-cone frame
            ref = Vector((0.0, 0.0, 1.0)) if abs(n_b.z) < 0.92 else Vector((1.0, 0.0, 0.0))
            t1_base = n_b.cross(ref).normalized()
            t2_base = n_b.cross(t1_base).normalized()
            phi0 = (idx * 2.3999632297) % (math.pi * 2.0)
            cp = math.cos(phi0)
            sp = math.sin(phi0)
            t1 = t1_base * cp + t2_base * sp
            t2 = -t1_base * sp + t2_base * cp

            # 1. Pure Hemisphere Contact Ambient Occlusion (ao_proxy_bvh, includes tree proxies)
            if ao_ray_cast is not None:
                occ_sum = 0.0
                for lx, ly, lz in hemi_dirs:
                    d_ray = t1 * lx + t2 * ly + n_b * lz
                    hit_loc, _hn, _hi, hit_dist = ao_ray_cast(orig_ao, d_ray, ao_radius)
                    if hit_loc is not None:
                        # Short hits occlude much more strongly than distant hits -> crisp contact grounding
                        occ_sum += 1.0 - (hit_dist * inv_ao_r) ** 0.72
                hemi_ao = max(0.0, 1.0 - min(1.0, occ_sum * inv_n_ao * 1.18))
            else:
                hemi_ao = 1.0

            # 2. Dual-BVH Crisp Directional Sun Visibility (sun_proxy_bvh + stroke_shadow_bvh)
            ndotl = n_b.dot(sun_b)
            if ndotl > -0.05:
                self_guard = max(0.45, 0.82 * stroke_len_world)
                rem_stroke_dist = sun_dist - self_guard
                occ_w = 0.0
                for (su, sv), rw in sun_kernel:
                    if su == 0.0 and sv == 0.0:
                        s_ray = sun_b
                    else:
                        ru = su * cp - sv * sp
                        rv = su * sp + sv * cp
                        s_ray = (sun_b + sun_u * ru + sun_v * rv).normalized()

                    blocked = False
                    if sun_proxy_ray_cast is not None:
                        hit_loc, _hn, _hi, _hd = sun_proxy_ray_cast(orig_sun, s_ray, sun_dist)
                        if hit_loc is not None:
                            blocked = True
                    if not blocked and stroke_ray_cast is not None and rem_stroke_dist > 0.05:
                        # Advance start past self_guard so neighboring coplanar shingles neither
                        # self-shadow nor mask real occluders (leaves, slates, math, arches) behind them!
                        hit_loc, _hn, _hi, _hd = stroke_ray_cast(
                            orig_stroke_sun + s_ray * self_guard, s_ray, rem_stroke_dist
                        )
                        if hit_loc is not None:
                            blocked = True
                    if blocked:
                        occ_w += rw

                term = _smoothstep(-0.05, 0.08, ndotl)
                sun_vis = max(0.0, min(1.0, (1.0 - occ_w) * term))
            else:
                sun_vis = 0.0

            # Store pure Contact AO and pure directional Sun Visibility separately!
            s["ao"] = round(max(ao_lo, min(1.0, hemi_ao)), 4)
            s["sunVis"] = round(sun_vis, 4)
            if sun_vis < 0.5:
                shadowed_count += 1

            # Gentle crevice grounding + subtle cool ambient chroma shift in cast shadow
            # (keeps value darkening minimal so neither Blender EEVEE nor Three.js double-darkens!)
            if c_str > 0.001:
                occ_amt = 1.0 - hemi_ao
                cast_shad = (1.0 - sun_vis) * max(0.0, min(1.0, ndotl * 1.4))
                ground_amt = min(0.85, occ_amt * 0.68 + cast_shad * 0.50)
                if ground_amt > 0.02:
                    col = s.get("colorRgb")
                    if col and len(col) == 3:
                        r0, g0, b0 = float(col[0]), float(col[1]), float(col[2])
                        dark_mul = 1.0 - c_str * (0.70 * occ_amt + 0.14 * cast_shad)
                        tint_mix = min(0.24, c_str * ground_amt * 0.65)
                        lum = 0.299 * r0 + 0.587 * g0 + 0.114 * b0
                        amb_lum = max(0.04, 0.299 * amb_r + 0.587 * amb_g + 0.114 * amb_b)
                        amb_scale = min(1.4, max(0.35, (lum * 0.78) / amb_lum))
                        tr = amb_r * amb_scale
                        tg = amb_g * amb_scale
                        tb = amb_b * amb_scale
                        nr = max(0.0, r0 * dark_mul * (1.0 - tint_mix) + tr * tint_mix)
                        ng = max(0.0, g0 * dark_mul * (1.0 - tint_mix) + tg * tint_mix)
                        nb = max(0.0, b0 * dark_mul * (1.0 - tint_mix) + tb * tint_mix)
                        s["colorRgb"] = [round(nr, 4), round(ng, 4), round(nb, 4)]

            baked += 1

    elapsed = time.perf_counter() - t0
    shadowed_pct = 100.0 * shadowed_count / max(1, baked)
    print(
        f"[BVH Dual-BVH AO & Sun Shadow] baked={baked}, skipped={skipped}, "
        f"stroke_occ_tris={stroke_occ_tris}, shadowed(<0.5)={shadowed_pct:.1f}% "
        f"in {elapsed:.2f}s (ao_rays={ao_rays}, sun_rays={sun_rays}, cone_tan={cone_tan:.3f})"
    )
    return {
        "baked": baked,
        "skipped": skipped,
        "elapsed_s": round(elapsed, 3),
        "stroke_occluder_tris": stroke_occ_tris,
        "sun_vis_shadowed_pct": round(shadowed_pct, 1),
    }


# ---------------------------------------------------------------------------
# Blender 5.3 Scene, Lighting, Materials & Fast Batched 6x2 Curved Strip Preview
# ---------------------------------------------------------------------------
def _find_node_by_type(nodes, node_type: str):
    return next((n for n in nodes if n.type == node_type), None)


def setup_sanctuary_environment(
    sanctuary_id: str,
    paint_style_id: str = "impasto",
    palette_override: dict | None = None,
    clear_existing: bool = True,
):
    reset_stroke_rank_counter(0)
    scene = bpy.context.scene
    if clear_existing:
        for obj in list(bpy.data.objects):
            bpy.data.objects.remove(obj, do_unlink=True)
        for m in list(bpy.data.meshes):
            if m.users == 0:
                bpy.data.meshes.remove(m)
        for mat in list(bpy.data.materials):
            if mat.users == 0:
                bpy.data.materials.remove(mat)

    try:
        scene.render.engine = "BLENDER_EEVEE"
    except TypeError:
        pass

    pal = dict(DEFAULT_PALETTES.get(sanctuary_id, DEFAULT_PALETTES["origins"]))
    if palette_override:
        pal.update(palette_override)

    world = scene.world or bpy.data.worlds.new("SanctuaryWorld")
    scene.world = world
    world.use_nodes = True
    bg = _find_node_by_type(world.node_tree.nodes, "BACKGROUND")
    if bg:
        cg = hex_to_linear_rgb(pal["canvasGround"])
        sk = hex_to_linear_rgb(pal["skyColor"])
        bg.inputs[0].default_value = (
            cg[0] * 0.65 + sk[0] * 0.35,
            cg[1] * 0.65 + sk[1] * 0.35,
            cg[2] * 0.65 + sk[2] * 0.35,
            1.0,
        )
        bg.inputs[1].default_value = 1.15

    env_col = bpy.data.collections.get("Sanctuary_Lighting")
    if not env_col:
        env_col = bpy.data.collections.new("Sanctuary_Lighting")
        scene.collection.children.link(env_col)

    sd = pal["sunDir"]
    sun_vec_b = Vector((float(sd[0]), -float(sd[2]), float(sd[1]))).normalized()
    sun_data = bpy.data.lights.new("Sanctuary_Sun", type="SUN")
    sun_rgb = hex_to_linear_rgb(pal["sunColor"])
    sun_data.color = (sun_rgb[0], sun_rgb[1], sun_rgb[2])
    sun_data.energy = 3.8
    sun_obj = bpy.data.objects.new("Sanctuary_Sun", sun_data)
    sun_obj.location = sun_vec_b * 35.0
    sun_obj.rotation_euler = (-sun_vec_b).to_track_quat("-Z", "Y").to_euler()
    env_col.objects.link(sun_obj)

    fill_data = bpy.data.lights.new("Sanctuary_SkyFill", type="SUN")
    sky_rgb = hex_to_linear_rgb(pal["skyColor"])
    fill_data.color = (
        min(1.0, sky_rgb[0] * 2.5 + 0.25),
        min(1.0, sky_rgb[1] * 2.5 + 0.28),
        min(1.0, sky_rgb[2] * 2.5 + 0.35),
    )
    fill_data.energy = 1.45
    fill_obj = bpy.data.objects.new("Sanctuary_SkyFill", fill_data)
    fill_dir = Vector((-sun_vec_b.x, -sun_vec_b.y * 0.5 - 0.5, 0.65)).normalized()
    fill_obj.location = fill_dir * 30.0
    fill_obj.rotation_euler = (-fill_dir).to_track_quat("-Z", "Y").to_euler()
    env_col.objects.link(fill_obj)

    pt_data = bpy.data.lights.new("Sanctuary_AccentLight", type="POINT")
    acc_rgb = hex_to_linear_rgb(pal["accent"])
    pt_data.color = (acc_rgb[0], acc_rgb[1], acc_rgb[2])
    pt_data.energy = 1400.0
    pt_data.shadow_soft_size = 2.5
    pt_obj = bpy.data.objects.new("Sanctuary_AccentLight", pt_data)
    pt_obj.location = t2b_point((4.0, 10.0, 8.0))
    env_col.objects.link(pt_obj)

    cam_data = bpy.data.cameras.new("Camera")
    cam_data.lens = 38.0
    cam_obj = bpy.data.objects.new("Camera", cam_data)
    cam_obj.location = Vector((12.0, -28.0, 10.0))
    cam_obj.rotation_euler = (Vector((0.0, 0.0, 2.0)) - cam_obj.location).normalized().to_track_quat("-Z", "Y").to_euler()
    env_col.objects.link(cam_obj)
    scene.camera = cam_obj

    return pal


def get_or_create_collection(name: str, hide: bool = False):
    col = bpy.data.collections.get(name)
    if col is None:
        col = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(col)
    col.hide_viewport = hide
    col.hide_render = hide
    return col


def create_painterly_stroke_material(name: str, paint_style_id: str = "impasto", mode: str = "opaque"):
    style = PAINT_STYLE_PRESETS.get(paint_style_id, PAINT_STYLE_PRESETS["impasto"])
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.use_backface_culling = False
    nt = mat.node_tree
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    out_node = nodes.new("ShaderNodeOutputMaterial")
    out_node.location = (620, 0)

    attr_col = nodes.new("ShaderNodeAttribute")
    attr_col.attribute_name = "Col"
    attr_col.location = (-560, 140)

    attr_emit = nodes.new("ShaderNodeAttribute")
    attr_emit.attribute_name = "Emit"
    attr_emit.location = (-560, -140)

    if mode == "additive":
        emis = nodes.new("ShaderNodeEmission")
        emis.location = (180, 120)
        emis.inputs[1].default_value = 2.4 * style["emit_mul"]
        links.new(attr_col.outputs["Color"], emis.inputs[0])

        transp = nodes.new("ShaderNodeBsdfTransparent")
        transp.location = (180, -60)

        mix_sh = nodes.new("ShaderNodeMixShader")
        mix_sh.location = (410, 40)
        mix_sh.inputs[0].default_value = 0.72
        links.new(transp.outputs[0], mix_sh.inputs[1])
        links.new(emis.outputs[0], mix_sh.inputs[2])
        links.new(mix_sh.outputs[0], out_node.inputs["Surface"])
        try:
            mat.surface_render_method = "BLENDED"
        except Exception:
            pass
        return mat

    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (220, 80)

    tex_coord = nodes.new("ShaderNodeTexCoord")
    tex_coord.location = (-760, -340)

    mapping = nodes.new("ShaderNodeMapping")
    mapping.location = (-560, -340)
    mapping.inputs["Scale"].default_value = (2.5, 18.0, 2.5)
    links.new(tex_coord.outputs["UV"], mapping.inputs["Vector"])

    noise = nodes.new("ShaderNodeTexNoise")
    noise.location = (-340, -340)
    noise.inputs["Scale"].default_value = 6.5
    noise.inputs["Detail"].default_value = 5.0
    noise.inputs["Roughness"].default_value = 0.62
    links.new(mapping.outputs["Vector"], noise.inputs["Vector"])

    bump = nodes.new("ShaderNodeBump")
    bump.location = (-60, -300)
    bump.inputs["Strength"].default_value = style["bump"]
    bump.inputs["Distance"].default_value = 0.08
    links.new(noise.outputs["Fac"], bump.inputs["Height"])

    links.new(attr_col.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = style["roughness"]
    bsdf.inputs["Metallic"].default_value = style["metallic"]
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = style["coat"]
    if "Emission Color" in bsdf.inputs:
        links.new(attr_col.outputs["Color"], bsdf.inputs["Emission Color"])
    if "Emission Strength" in bsdf.inputs:
        math_mul = nodes.new("ShaderNodeMath")
        math_mul.operation = "MULTIPLY"
        math_mul.location = (-120, -120)
        math_mul.inputs[1].default_value = 1.35 * style["emit_mul"]
        links.new(attr_emit.outputs["Fac"], math_mul.inputs[0])
        links.new(math_mul.outputs["Value"], bsdf.inputs["Emission Strength"])

    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    if mode == "translucent":
        bsdf.inputs["Alpha"].default_value = 0.72
        try:
            mat.surface_render_method = "BLENDED"
        except Exception:
            pass

    links.new(bsdf.outputs["BSDF"], out_node.inputs["Surface"])
    return mat


def build_stroke_layer_mesh(
    obj_name: str,
    strokes: list[dict],
    material,
    collection,
    group_offset_3js=(0.0, 0.0, 0.0),
    scale_mul: float = 1.0,
):
    """
    Fast NumPy-vectorized 6x2 (7x3 = 21-vert, 24-tri) surface-conforming curved brushstroke
    strip generator matching protoStrokeCloud.js's exact curvature drop and physical lift
    contract, with per-corner `Col` (modulated by baked `ao`) and `Emit` attributes.
    """
    n = len(strokes)
    if n == 0:
        return None

    pos_a = np.zeros((n, 3), dtype=np.float32)
    dir_a = np.zeros((n, 3), dtype=np.float32)
    nrm_a = np.zeros((n, 3), dtype=np.float32)
    len_a = np.zeros(n, dtype=np.float32)
    wid_a = np.zeros(n, dtype=np.float32)
    col_a = np.zeros((n, 3), dtype=np.float32)
    emit_a = np.zeros(n, dtype=np.float32)
    bend_a = np.zeros(n, dtype=np.float32)
    lift_a = np.zeros(n, dtype=np.float32)
    press_a = np.zeros(n, dtype=np.float32)
    facing_a = np.zeros(n, dtype=np.int32)
    curv_a = np.zeros((n, 2), dtype=np.float32)

    ox, oy, oz = float(group_offset_3js[0]), float(group_offset_3js[1]), float(group_offset_3js[2])
    inv_sc = 1.0 / max(1e-4, float(scale_mul))

    for i, s in enumerate(strokes):
        p = s["pos"]
        px = p[0] * scale_mul + ox
        py = p[1] * scale_mul + oy
        pz = p[2] * scale_mul + oz

        d = s.get("dir", [1.0, 0.0, 0.0])
        nm = s.get("normal", [0.0, 1.0, 0.0])
        fl = int(s.get("flags", 0))
        facing = fl & 3

        if facing == 3:  # HALO
            rad = max(0.15, abs(float(s.get("lift", 1.5)))) * scale_mul
            ang = float(s.get("aux", 0.0))
            px += math.cos(ang) * rad
            py += math.sin(ang) * rad
            d = [-math.sin(ang), math.cos(ang), 0.0]
            nm = [0.0, 0.0, 1.0]
            lift_val = 0.0
            press_val = 0.0
        else:
            lift_val = float(s.get("lift", 0.0)) * scale_mul
            press_val = float(s.get("pressure", 1.0))

        pos_a[i] = (px, -pz, py)
        dir_a[i] = (d[0], -d[2], d[1])
        nrm_a[i] = (nm[0], -nm[2], nm[1])
        len_a[i] = max(0.015, float(s.get("len", 0.8)) * scale_mul)
        wid_a[i] = max(0.008, float(s.get("wid", 0.28)) * scale_mul)

        # Modulate preview Col softly by baked AO so Blender EEVEE reflects contact AO accurately
        c = s.get("colorRgb", [0.8, 0.8, 0.8])
        ao_v = max(0.18, min(1.0, float(s.get("ao", 1.0))))
        ao_preview = 0.42 + 0.58 * ao_v
        col_a[i] = (c[0] * ao_preview, c[1] * ao_preview, c[2] * ao_preview)

        emit_a[i] = max(0.0, float(s.get("emit", 0.0)))
        bend_a[i] = float(s.get("bend", 0.0))
        lift_a[i] = lift_val
        press_a[i] = press_val
        facing_a[i] = facing
        cv = s.get("curvature")
        if cv and len(cv) >= 2:
            curv_a[i] = (float(cv[0]) * inv_sc, float(cv[1]) * inv_sc)

    # Normalize dir & normal
    d_norm = np.linalg.norm(dir_a, axis=1, keepdims=True)
    dir_a = np.where(d_norm > 1e-6, dir_a / np.maximum(d_norm, 1e-6), np.array([1.0, 0.0, 0.0], dtype=np.float32))

    n_norm = np.linalg.norm(nrm_a, axis=1, keepdims=True)
    nrm_a = np.where(n_norm > 1e-6, nrm_a / np.maximum(n_norm, 1e-6), np.array([0.0, 0.0, 1.0], dtype=np.float32))

    front_view = np.array([[0.0, -1.0, 0.3]], dtype=np.float32)
    front_view /= np.linalg.norm(front_view)
    is_rib = (facing_a == 0) | (facing_a == 2)
    is_surf = (facing_a == 1)

    side_rib = np.cross(dir_a, front_view)
    sr_norm = np.linalg.norm(side_rib, axis=1, keepdims=True)
    side_rib = np.where(sr_norm > 1e-5, side_rib / np.maximum(sr_norm, 1e-5), np.array([1.0, 0.0, 0.0], dtype=np.float32))

    # Exact protoStrokeCloud.js basis on SURFACE: sideW = normalize(cross(normW, dirW)), tangentW = normalize(cross(sideW, normW))
    side_surf = np.cross(nrm_a, dir_a)
    ss_norm = np.linalg.norm(side_surf, axis=1, keepdims=True)
    side_surf = np.where(ss_norm > 1e-5, side_surf / np.maximum(ss_norm, 1e-5), side_rib)

    tan_surf = np.cross(side_surf, nrm_a)
    ts_norm = np.linalg.norm(tan_surf, axis=1, keepdims=True)
    tan_surf = np.where(ts_norm > 1e-5, tan_surf / np.maximum(ts_norm, 1e-5), dir_a)

    side_a = np.where(is_rib[:, None], side_rib, side_surf)
    tan_a = np.where(is_rib[:, None], dir_a, tan_surf)
    eff_nrm = np.where(is_surf[:, None], nrm_a, np.cross(tan_a, side_a))
    en_norm = np.linalg.norm(eff_nrm, axis=1, keepdims=True)
    eff_nrm = np.where(en_norm > 1e-5, eff_nrm / np.maximum(en_norm, 1e-5), nrm_a)

    # Shared physical lift contract on SURFACE
    p_lift = np.where(is_surf & (press_a > 0.0), (0.036 * press_a / (press_a + 0.22)) * scale_mul, 0.0).astype(np.float32)
    total_lift = lift_a + p_lift

    # Clamp curvature identically to protoStrokeCloud.js
    lim_along = 1.35 / np.maximum(len_a, 0.05)
    lim_across = 1.35 / np.maximum(wid_a, 0.05)
    k_along = np.where(is_surf, np.clip(curv_a[:, 0], -lim_along, lim_along), 0.0).astype(np.float32)
    k_across = np.where(is_surf, np.clip(curv_a[:, 1], -lim_across, lim_across), 0.0).astype(np.float32)

    # 6x2 subdivided strip: 7 columns (u in [-0.5 .. +0.5]) x 3 rows (v in [-0.5, 0.0, +0.5]) = 21 verts, 24 tris
    u_vals = np.linspace(-0.5, 0.5, 7, dtype=np.float32)
    v_vals = np.array([-0.5, 0.0, 0.5], dtype=np.float32)
    taper = np.array([0.46, 0.86, 0.98, 1.0, 0.98, 0.86, 0.46], dtype=np.float32)

    verts = np.zeros((n, 21, 3), dtype=np.float32)
    for r_idx in range(3):
        v = v_vals[r_idx]
        v_crown = 1.0 - 4.0 * v * v
        for c_idx in range(7):
            u = u_vals[c_idx]
            tp = taper[c_idx]
            arch = 1.0 - 4.0 * u * u
            x_along = u * len_a
            curve_off = bend_a * arch * len_a * 0.22
            y_across = v * tp * wid_a + curve_off
            curv_drop = -0.5 * (k_along * x_along * x_along + k_across * y_across * y_across)
            crown = arch * v_crown * wid_a * 0.024
            n_off = total_lift + curv_drop + crown
            verts[:, r_idx * 7 + c_idx, :] = (
                pos_a
                + eff_nrm * n_off[:, None]
                + tan_a * x_along[:, None]
                + side_a * y_across[:, None]
            )

    verts_flat = verts.reshape((-1, 3))

    # Build 24 triangles per stroke (6 cols x 2 rows x 2 tris)
    tri_list = []
    for r in range(2):
        for c in range(6):
            i00 = r * 7 + c
            i10 = i00 + 1
            i01 = (r + 1) * 7 + c
            i11 = i01 + 1
            tri_list.append([i00, i10, i11])
            tri_list.append([i00, i11, i01])
    base_tris = np.array(tri_list, dtype=np.int32)  # (24, 3)

    offsets = (np.arange(n, dtype=np.int32) * 21)[:, None, None]
    tris = (offsets + base_tris[None, :, :]).reshape((-1, 3))

    # UVs for 21 vertices
    vert_uv_lut = np.zeros((21, 2), dtype=np.float32)
    for r_idx in range(3):
        for c_idx in range(7):
            vert_uv_lut[r_idx * 7 + c_idx] = [c_idx / 6.0, r_idx / 2.0]
    tri_uv = vert_uv_lut[base_tris]  # (24, 3, 2)
    uvs = np.broadcast_to(tri_uv[None, :, :, :], (n, 24, 3, 2)).copy()
    uvs_flat = uvs.reshape((-1, 2))

    mesh = bpy.data.meshes.new(obj_name + "_Mesh")
    mesh.vertices.add(n * 21)
    mesh.vertices.foreach_set("co", verts_flat.ravel())

    num_tris = n * 24
    mesh.loops.add(num_tris * 3)
    mesh.loops.foreach_set("vertex_index", tris.ravel())

    mesh.polygons.add(num_tris)
    mesh.polygons.foreach_set("loop_start", np.arange(0, num_tris * 3, 3, dtype=np.int32))
    mesh.polygons.foreach_set("loop_total", np.full(num_tris, 3, dtype=np.int32))

    uv_layer = mesh.uv_layers.new(name="UVMap")
    uv_layer.data.foreach_set("uv", uvs_flat.ravel())

    # Per-corner color attribute `Col` (72 corners per stroke)
    col_rgba = np.ones((n, 72, 4), dtype=np.float32)
    col_rgba[:, :, 0:3] = col_a[:, None, :]
    col_attr = mesh.color_attributes.new(name="Col", type="FLOAT_COLOR", domain="CORNER")
    col_attr.data.foreach_set("color", col_rgba.ravel())

    emit_rgba = np.ones((n, 72, 4), dtype=np.float32)
    emit_rgba[:, :, 0] = emit_a[:, None]
    emit_rgba[:, :, 1] = emit_a[:, None]
    emit_rgba[:, :, 2] = emit_a[:, None]
    emit_attr = mesh.color_attributes.new(name="Emit", type="FLOAT_COLOR", domain="CORNER")
    emit_attr.data.foreach_set("color", emit_rgba.ravel())

    mesh.update()
    mesh.validate()

    obj = bpy.data.objects.new(obj_name, mesh)
    if material:
        obj.data.materials.append(material)
    collection.objects.link(obj)
    return obj


def rebuild_blender_stroke_preview(
    sanctuary_id: str,
    layers_dict: dict[str, list[dict]],
    layer_modes: dict[str, str],
    paint_style_id: str = "impasto",
    group_offset_3js=(0.0, 0.0, 0.0),
    layer_offsets_3js: dict | None = None,
    layer_scales: dict | None = None,
):
    col = get_or_create_collection("Sanctuary_Strokes", hide=False)
    for obj in list(col.objects):
        m = obj.data
        bpy.data.objects.remove(obj, do_unlink=True)
        if m and m.users == 0:
            bpy.data.meshes.remove(m)

    if "Guide_Proxies" in bpy.data.collections:
        bpy.data.collections["Guide_Proxies"].hide_viewport = True
        bpy.data.collections["Guide_Proxies"].hide_render = True

    mat_cache = {}
    total_strokes = 0
    for layer_name, strokes in layers_dict.items():
        if not strokes:
            continue
        mode = layer_modes.get(layer_name, "opaque")
        mat_key = f"Mat_{sanctuary_id}_{paint_style_id}_{mode}"
        if mat_key not in mat_cache:
            mat_cache[mat_key] = create_painterly_stroke_material(mat_key, paint_style_id, mode)
        off = (layer_offsets_3js or {}).get(layer_name, group_offset_3js)
        sc = float((layer_scales or {}).get(layer_name, 1.0))
        build_stroke_layer_mesh(
            f"Strokes_{layer_name}",
            strokes,
            mat_cache[mat_key],
            col,
            group_offset_3js=off,
            scale_mul=sc,
        )
        total_strokes += len(strokes)

    bpy.context.view_layer.update()
    return total_strokes


def export_sanctuary_strokes_json(
    out_json_path: str,
    sanctuary_id: str,
    paint_style_id: str,
    layers_dict: dict[str, list[dict]],
    extra_meta: dict | None = None,
    blend_save_path: str | None = None,
):
    os.makedirs(os.path.dirname(out_json_path), exist_ok=True)
    total = sum(len(v) for v in layers_dict.values())
    payload = {
        "id": sanctuary_id,
        "paintStyleId": paint_style_id,
        "totalStrokes": total,
        "meta": extra_meta or {},
        "layers": layers_dict,
    }
    with open(out_json_path, "w", encoding="utf-8") as f:
        json.dump(payload, f, separators=(",", ":"))

    if blend_save_path:
        os.makedirs(os.path.dirname(blend_save_path), exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=blend_save_path)

    return total
