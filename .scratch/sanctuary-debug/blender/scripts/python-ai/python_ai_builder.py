"""
Python & AI Sanctuary + Solid Articulated Companion Robot — Surface-Conforming Re-Bake Builder (Ticket 03)
Focus: Watertight 360-degree creamy porcelain-and-cobalt Companion Robot (all articulated parts using
curvature-conforming 6x2 strips over smooth vertex normals with >35 deg crease clamping & monotonic lift)
hovering over an elevated Python & AI Neural Reflection Sanctuary Terrace with concentric curbs,
rear synaptic pillar arches, and BVH-baked contact AO + soft sun shadows.
Curated Paint Style: impasto
Preserves exact layer keys, local pivots, and ROBOT_SCALE = 1.48 for BlenderPythonAiSanctuary.
"""

import importlib
import inspect
import math
import os
import random
import sys
import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

REPO_ROOT = "/home/juan/Desktop/Programacion/Proyectos/Portfolio/paintbrushrework"
BLENDER_DIR = os.path.join(REPO_ROOT, ".scratch/sanctuary-debug/blender")
SCRIPTS_DIR = os.path.join(BLENDER_DIR, "scripts/python-ai")
OUT_JSON_PATH = os.path.join(REPO_ROOT, ".scratch/sanctuary-debug/sanctuaries/python-ai/strokes.json")
OUT_BLEND_PATH = os.path.join(BLENDER_DIR, "scenes/python-ai.blend")

for p in (BLENDER_DIR, SCRIPTS_DIR):
    if p not in sys.path:
        sys.path.insert(0, p)

import blender_stroke_kit as kit
importlib.reload(kit)

GROUP_OFFSET = (0.0, -3.55, 0.0)
ROBOT_SCALE = 1.48
ROBOT_ROOT_Y = 0.95
FRONT_ORIGIN = (0.0, 1.0, 0.0)
FRONT_RADIUS = 19.0

# Creamy solid-core oil brushes for Impasto (ZERO dryFlat/dryRound!)
ROBOT_BRUSHES = ("flat2", "round2", "round", "flat", "dab", "dab2")
ROBOT_TOP_BRUSHES = ("round", "dab", "dab2", "flat2")
TERRACE_BRUSHES = ("flat", "flat2", "round2", "dab", "knife")
TERRACE_TOP_BRUSHES = ("dab", "dab2", "flat2", "round2")


def configure_fast_eevee():
    scene = bpy.context.scene
    try:
        enum_ids = [
            item.identifier
            for item in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items
        ]
    except Exception:
        enum_ids = ["BLENDER_EEVEE_NEXT", "BLENDER_EEVEE", "CYCLES"]

    for candidate in ("BLENDER_EEVEE_NEXT", "BLENDER_EEVEE"):
        if candidate in enum_ids:
            try:
                scene.render.engine = candidate
            except Exception:
                pass
            break

    if hasattr(scene, "eevee"):
        for attr, val in (("taa_render_samples", 16), ("use_raytracing", False), ("use_gtao", True)):
            if hasattr(scene.eevee, attr):
                try:
                    setattr(scene.eevee, attr, val)
                except Exception:
                    pass


def _link_bmesh(bm, name: str, collection, closed: bool = True, expected_normal_3js=None):
    """
    Converts bmesh to a Blender object linked into `collection` with verified outward normals.
    For open surfaces (e.g. visor patch, water pool disc), aligns predominant face normal with
    `expected_normal_3js` so sampling never flips inside-out.
    """
    if len(bm.faces) > 0:
        if closed:
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        else:
            bm.normal_update()
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
            bm.normal_update()
            if expected_normal_3js is not None:
                exp_b = Vector((
                    float(expected_normal_3js[0]),
                    -float(expected_normal_3js[2]),
                    float(expected_normal_3js[1]),
                ))
                if exp_b.length > 1e-6:
                    exp_b.normalize()
                    dot_sum = sum(f.normal.dot(exp_b) for f in bm.faces)
                    if dot_sum < 0.0:
                        for f in bm.faces:
                            f.normal_flip()
    bm.normal_update()
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    collection.objects.link(obj)
    return obj


def _catmull_rom_chain(ctrl_pts: list, subdivisions: int = 10) -> list:
    pts = [Vector(p) for p in ctrl_pts]
    if len(pts) < 2:
        return ctrl_pts
    ext = [pts[0] * 2.0 - pts[1]] + pts + [pts[-1] * 2.0 - pts[-2]]
    out = []
    for i in range(len(pts) - 1):
        p0, p1, p2, p3 = ext[i], ext[i + 1], ext[i + 2], ext[i + 3]
        steps = subdivisions if i < len(pts) - 2 else subdivisions + 1
        for s in range(steps):
            t = s / subdivisions
            t2 = t * t
            t3 = t2 * t
            v = 0.5 * (
                (2.0 * p1)
                + (-p0 + p2) * t
                + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2
                + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3
            )
            out.append([v.x, v.y, v.z])
    return out


def _add_swept_tube_t(bm: bmesh.types.BMesh, spine_pts_t: list, radii_xy: list, sides: int = 12):
    """Sweeps a smooth closed architectural rib tube (sides >= 12 -> 30 deg <= 35 deg smooth wrap)."""
    rings = []
    n = len(spine_pts_t)
    up = Vector((0.0, 1.0, 0.0))
    for i, pt in enumerate(spine_pts_t):
        p = Vector(pt)
        if i == 0:
            tan = (Vector(spine_pts_t[1]) - p).normalized()
        elif i == n - 1:
            tan = (p - Vector(spine_pts_t[n - 2])).normalized()
        else:
            tan = (Vector(spine_pts_t[i + 1]) - Vector(spine_pts_t[i - 1])).normalized()
        side = tan.cross(up)
        if side.length < 1e-4:
            side = Vector((1.0, 0.0, 0.0))
        side.normalize()
        nrm = side.cross(tan).normalized()
        rw, rh = radii_xy[min(i, len(radii_xy) - 1)]
        ring = []
        for s in range(sides):
            ang = (s / sides) * math.pi * 2.0
            off = side * (math.cos(ang) * rw) + nrm * (math.sin(ang) * rh)
            wp = p + off
            ring.append(bm.verts.new(kit.t2b_point((wp.x, wp.y, wp.z))))
        rings.append(ring)

    for i in range(n - 1):
        r0, r1 = rings[i], rings[i + 1]
        for s in range(sides):
            ns = (s + 1) % sides
            bm.faces.new((r0[s], r0[ns], r1[ns], r1[s]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])


def _add_annular_curb_t(
    bm: bmesh.types.BMesh,
    r_inner: float,
    r_outer: float,
    y_bot: float,
    y_top: float,
    segs: int = 48,
):
    """Adds a continuous welded circular curb ring with smooth radial walls and crisp 90 deg step edges."""
    bi, bo, ti, to = [], [], [], []
    for i in range(segs):
        a = (i / segs) * math.pi * 2.0
        ca, sa = math.cos(a), math.sin(a)
        bi.append(bm.verts.new(kit.t2b_point((ca * r_inner, y_bot, sa * r_inner))))
        bo.append(bm.verts.new(kit.t2b_point((ca * r_outer, y_bot, sa * r_outer))))
        ti.append(bm.verts.new(kit.t2b_point((ca * r_inner, y_top, sa * r_inner))))
        to.append(bm.verts.new(kit.t2b_point((ca * r_outer, y_top, sa * r_outer))))

    for i in range(segs):
        ni = (i + 1) % segs
        bm.faces.new((ti[i], to[i], to[ni], ti[ni]))  # Top tread (+Y)
        bm.faces.new((bo[i], bi[i], bi[ni], bo[ni]))  # Bottom (-Y)
        bm.faces.new((bo[i], bo[ni], to[ni], to[i]))  # Outer riser
        bm.faces.new((bi[ni], bi[i], ti[i], ti[ni]))  # Inner riser


# ---------------------------------------------------------------------------
# Color Shaders for Solid Ceramic-and-Cobalt Companion Robot (emit <= 0.08 on base surfaces!)
# ---------------------------------------------------------------------------
def robot_porcelain_color(pos_t, n_t, rng):
    """Creamy studio-lit warm porcelain ivory -> soft sky-periwinkle shadow underside."""
    nx, ny, nz = n_t
    key = 0.42 * nx + 0.62 * ny + 0.66 * nz
    if key > 0.48:
        return rng.choice(["#f7f4ee", "#f0ede6", "#ffffff", "#ece9e2"]), 0.06
    if key > 0.12:
        return rng.choice(["#dde4ee", "#d4dde8", "#e4e8ef"]), 0.04
    if key > -0.22:
        return rng.choice(["#aebfd4", "#9eb2ca", "#bac9dc"]), 0.02
    return rng.choice(["#768ca8", "#657d9c", "#849ab5"]), 0.01


def robot_cobalt_color(pos_t, n_t, rng):
    """Rich satin cobalt-sapphire armor accents & ear pods."""
    nx, ny, nz = n_t
    key = 0.40 * nx + 0.58 * ny + 0.65 * nz
    if key > 0.35:
        return rng.choice(["#4f96d4", "#62a8e6", "#3f84c2"]), 0.07
    if key > -0.15:
        return rng.choice(["#2f669e", "#3872ad", "#27588c"]), 0.04
    return rng.choice(["#1d426b", "#244d7a", "#173659"]), 0.02


def robot_visor_color(pos_t, n_t, rng):
    """Sleek solid dark-sapphire obsidian visor glass with subtle upper sky reflection."""
    nx, ny, nz = n_t
    if ny > 0.25 and nz > 0.5:
        return rng.choice(["#182d47", "#1e3756", "#14263d"]), 0.05
    return rng.choice(["#0c1626", "#101e33", "#091220"]), 0.02


def robot_gold_trim_color(pos_t, n_t, rng):
    return rng.choice(["#f5cb78", "#ffd98c", "#e3b25a"]), 0.24


# ---------------------------------------------------------------------------
# PART 1: Solid Sculpted Articulated Companion Robot
# All coords in Robot-part local space (exact pivots & ROBOT_SCALE=1.48 for BlenderPythonAiSanctuary).
# Note: protoStrokeCloud.js scales anchorW by ROBOT_SCALE while len/wid/curvDrop are in world space,
# so curvature_scale = ROBOT_SCALE matches world-space sphere/cylinder sagitta to 4 decimal places!
# ---------------------------------------------------------------------------
def build_solid_companion_robot(proxy_col, layers, rng):
    robot_proxies = {
        "head": [],
        "torso": [],
        "left_arm": [],
        "right_arm": [],
    }

    # =========================================================================
    # A. ROBOT HEAD (local origin = headRef center at [0, 1.62, 0] in chassis space)
    # =========================================================================
    # 1. Sculpted rounded porcelain helmet shell (28x18 smooth superellipsoid -> <18 deg dihedral)
    bm_head = bmesh.new()
    bmesh.ops.create_uvsphere(bm_head, u_segments=28, v_segments=18, radius=1.0)
    for v in bm_head.verts:
        x = v.co.x * 1.18
        y_t = v.co.z * 0.90  # Blender Z -> Three.js Y
        z_t = -v.co.y * 0.96  # Blender -Y -> Three.js Z
        sx = math.copysign(abs(x / 1.18) ** 0.88, x) * 1.18
        sy = math.copysign(abs(y_t / 0.90) ** 0.90, y_t) * 0.90
        sz = math.copysign(abs(z_t / 0.96) ** 0.88, z_t) * 0.96
        if sy < -0.55:
            sy = -0.55 + (sy + 0.55) * 0.55
        v.co = kit.t2b_point((sx, sy, sz))
    obj_head = _link_bmesh(bm_head, "Proxy_Robot_Head", proxy_col, closed=True)
    robot_proxies["head"].append(obj_head)

    def head_shell_color(pos_t, n_t, r):
        x, y, z = pos_t
        if abs(x) < 0.20 and y > 0.60 and z < 0.48:
            return robot_cobalt_color(pos_t, n_t, r)
        return robot_porcelain_color(pos_t, n_t, r)

    kit.sample_mesh_to_strokes(
        obj_head,
        layers["robot_head_solid"],
        count=1600,
        color_fn=head_shell_color,
        brushes=ROBOT_BRUSHES,
        top_brushes=ROBOT_TOP_BRUSHES,
        length_range=(0.20, 0.34),
        width_ratio=0.72,
        flow="contour",
        under=True,
        top=True,
        under_scale=1.34,
        top_scale=0.58,
        bed_ratio=0.80,
        top_ratio=0.22,
        bed_lift=-0.018,
        bed_lift_jitter=0.005,
        lift=0.0,
        bend_range=(-0.05, 0.05),
        dir_jitter=0.14,
        curvature_scale=ROBOT_SCALE,
        crease_angle_deg=35.0,
        solid_shingles=True,
        front_origin=(0.0, 0.0, 0.0),
        front_radius=3.2,
        seed=7301,
    )

    # 2. Smooth Curved Solid Glossy Obsidian Visor Screen (sitting cleanly proud on +Z front face)
    # Open patch -> outer rim is automatically detected as sharp boundary edges for crisp crease clamping!
    bm_vis = bmesh.new()
    u_n, v_n = 18, 12
    v_grid = []
    for iv in range(v_n + 1):
        fv = (iv / v_n) * 2.0 - 1.0
        row = []
        for iu in range(u_n + 1):
            fu = (iu / u_n) * 2.0 - 1.0
            ang_u = fu * 0.66
            vx = math.sin(ang_u) * 1.16
            vy = fv * 0.34 * math.sqrt(max(0.18, 1.0 - 0.30 * fu * fu)) - 0.02
            vz = math.cos(ang_u) * 0.99 - 0.07 * (fv * fv) + 0.055
            row.append(bm_vis.verts.new(kit.t2b_point((vx, vy, vz))))
        v_grid.append(row)
    for iv in range(v_n):
        for iu in range(u_n):
            bm_vis.faces.new((v_grid[iv][iu], v_grid[iv][iu + 1], v_grid[iv + 1][iu + 1], v_grid[iv + 1][iu]))
    obj_vis = _link_bmesh(bm_vis, "Proxy_Robot_Visor", proxy_col, closed=False, expected_normal_3js=(0.0, 0.0, 1.0))
    robot_proxies["head"].append(obj_vis)

    kit.sample_mesh_to_strokes(
        obj_vis,
        layers["robot_head_solid"],
        count=480,
        color_fn=robot_visor_color,
        brushes=("flat2", "round2", "flat", "round"),
        length_range=(0.14, 0.24),
        width_ratio=0.74,
        flow="contour",
        under=True,
        top=False,
        under_scale=1.28,
        bed_ratio=0.80,
        bed_lift=-0.008,
        bed_lift_jitter=0.003,
        lift=0.010,
        bend_range=(-0.03, 0.03),
        dir_jitter=0.10,
        recalc_normals=False,
        curvature_scale=ROBOT_SCALE,
        crease_angle_deg=35.0,
        solid_shingles=True,
        front_origin=(0.0, 0.0, 0.0),
        front_radius=2.6,
        seed=7310,
    )

    # Crisp glowing sky-cyan visor bezel outline framing the glossy obsidian screen
    bezel_pts = []
    for i in range(44):
        a = (i / 44.0) * math.pi * 2.0
        fu = math.cos(a)
        fv = math.sin(a)
        ang_u = fu * 0.69
        bx = math.sin(ang_u) * 1.20
        by = fv * 0.38 * math.sqrt(max(0.24, 1.0 - 0.26 * fu * fu)) - 0.02
        bz = math.cos(ang_u) * 1.00 - 0.07 * (fv * fv) + 0.068
        bezel_pts.append((bx, by, bz))
    kit.sample_curve_to_strokes(
        bezel_pts,
        layers["robot_head_solid"],
        count=44,
        palette=["#64d2ff", "#96e6ff", "#48b6f0"],
        brushes=("liner",),
        length_scale=1.35,
        width=0.070,
        jitter_radius=0.006,
        facing=kit.STROKE_FACING["RIBBON"],
        emit=0.95,
        unlit=True,
        closed=True,
        front_origin=(0.0, 0.0, 0.0),
        front_radius=2.5,
        seed=7318,
    )

    # 3. Expressive Luminous Friendly Eyes + Warm Cheek Dots + Gentle Smile Arc
    for ex_sign in (-1.0, 1.0):
        ex = ex_sign * 0.36
        ey = 0.06
        ez = 1.022
        eye_nrm = (ex_sign * 0.22, 0.02, 0.975)
        for k in range(3):
            layers["robot_head_solid"].append(
                kit.make_stroke(
                    pos=(ex, ey + (k - 1) * 0.068, ez),
                    dir_vec=(0.0, 1.0, 0.0),
                    normal=eye_nrm,
                    length=0.20,
                    width=0.135,
                    color="#e6fbff",
                    emit=1.55,
                    unlit=True,
                    brush="round",
                    pressure=0.45 + k * 0.14,
                    facing=kit.STROKE_FACING["SURFACE"],
                    solid=True,
                    layer_pass=2,
                    lift=0.038 + k * 0.003,
                    curvature=(0.55, 0.60),
                    seed=rng.random(),
                )
            )
        layers["robot_head_glow"].append(
            kit.make_stroke(
                pos=(ex, ey, ez + 0.032),
                dir_vec=(0.0, 1.0, 0.0),
                normal=eye_nrm,
                length=0.36,
                width=0.26,
                color="#76d8ff",
                emit=1.40,
                unlit=True,
                brush="round",
                pressure=0.80,
                facing=kit.STROKE_FACING["SURFACE"],
                layer_pass=2,
                lift=0.048,
                curvature=(0.55, 0.60),
                seed=rng.random(),
            )
        )
        # Subtle warm coral-gold cheek indicator dot
        layers["robot_head_glow"].append(
            kit.make_stroke(
                pos=(ex_sign * 0.62, -0.14, 0.915),
                dir_vec=(1.0, 0.0, 0.0),
                normal=(ex_sign * 0.42, -0.04, 0.90),
                length=0.12,
                width=0.09,
                color="#ffbe78",
                emit=1.05,
                unlit=True,
                brush="dot",
                pressure=0.72,
                facing=kit.STROKE_FACING["SURFACE"],
                layer_pass=2,
                lift=0.042,
                curvature=(0.60, 0.60),
                seed=rng.random(),
            )
        )

    smile_pts = []
    for k in range(9):
        f = (k / 8.0) * 2.0 - 1.0
        smile_pts.append((f * 0.22, -0.16 + 0.05 * (f * f), 1.045 - 0.03 * (f * f)))
    kit.sample_curve_to_strokes(
        smile_pts,
        layers["robot_head_glow"],
        count=10,
        palette=["#88e6ff", "#c4f6ff"],
        brushes=("liner",),
        length_scale=1.32,
        width=0.062,
        jitter_radius=0.004,
        facing=kit.STROKE_FACING["RIBBON"],
        emit=1.25,
        unlit=True,
        front_origin=(0.0, 0.0, 0.0),
        front_radius=2.0,
        seed=7325,
    )

    # 4. Sculpted Cobalt & Gold Ear-Pods (smooth 18x10 dome pods with curved conforming shingles)
    for side in (-1.0, 1.0):
        bm_ear = bmesh.new()
        bmesh.ops.create_uvsphere(bm_ear, u_segments=18, v_segments=10, radius=1.0)
        for v in bm_ear.verts:
            ex = side * 1.14 + v.co.x * 0.21
            ey = -0.02 + v.co.z * 0.38
            ez = 0.02 - v.co.y * 0.38
            v.co = kit.t2b_point((ex, ey, ez))
        obj_ear = _link_bmesh(bm_ear, f"Proxy_Robot_Ear_{'L' if side < 0 else 'R'}", proxy_col, closed=True)
        robot_proxies["head"].append(obj_ear)

        kit.sample_mesh_to_strokes(
            obj_ear,
            layers["robot_head_solid"],
            count=360,
            color_fn=robot_cobalt_color,
            brushes=ROBOT_BRUSHES,
            top_brushes=ROBOT_TOP_BRUSHES,
            length_range=(0.12, 0.20),
            width_ratio=0.74,
            flow="contour",
            under=True,
            top=True,
            under_scale=1.30,
            top_scale=0.58,
            bed_ratio=0.80,
            top_ratio=0.20,
            bed_lift=-0.012,
            bed_lift_jitter=0.003,
            lift=0.0,
            bend_range=(-0.04, 0.04),
            dir_jitter=0.12,
            curvature_scale=ROBOT_SCALE,
            crease_angle_deg=35.0,
            solid_shingles=True,
            front_origin=(0.0, 0.0, 0.0),
            front_radius=2.6,
            seed=7330 + (10 if side > 0 else 0),
        )

        # Gold trim ring around each ear pod
        ear_ring = [
            (
                side * 1.335,
                -0.02 + math.cos((i / 22.0) * math.pi * 2.0) * 0.28,
                0.02 + math.sin((i / 22.0) * math.pi * 2.0) * 0.28,
            )
            for i in range(22)
        ]
        kit.sample_curve_to_strokes(
            ear_ring,
            layers["robot_head_solid"],
            count=22,
            palette=["#f7ce7a", "#ffe4a3"],
            brushes=("liner",),
            length_scale=1.35,
            width=0.062,
            jitter_radius=0.006,
            facing=kit.STROKE_FACING["RIBBON"],
            emit=0.75,
            unlit=True,
            closed=True,
            body=kit.STROKE_BODY["GOLD_LEAF"],
            seed=7345 + (5 if side > 0 else 0),
        )

    # 5. Sleek Sculpted Central Neural Antenna Fin + Base Collar + Glowing Beacon Orb on Head Crown
    bm_ant = bmesh.new()
    ant_profile = [
        (0.84, 0.14, 0.14, -0.03),
        (0.92, 0.11, 0.12, -0.04),
        (1.06, 0.065, 0.09, -0.06),
        (1.22, 0.050, 0.07, -0.08),
        (1.36, 0.036, 0.045, -0.10),
    ]
    ant_segs = 12
    ant_rings = []
    for ay, arx, arz, azc in ant_profile:
        ring = []
        for ai in range(ant_segs):
            a = (ai / ant_segs) * math.pi * 2.0
            ring.append(bm_ant.verts.new(kit.t2b_point((math.cos(a) * arx, ay, azc + math.sin(a) * arz))))
        ant_rings.append(ring)
    ant_bot = bm_ant.verts.new(kit.t2b_point((0.0, 0.82, -0.03)))
    ant_top = bm_ant.verts.new(kit.t2b_point((0.0, 1.39, -0.10)))
    for ai in range(ant_segs):
        na = (ai + 1) % ant_segs
        bm_ant.faces.new((ant_bot, ant_rings[0][na], ant_rings[0][ai]))
        bm_ant.faces.new((ant_top, ant_rings[-1][ai], ant_rings[-1][na]))
    for ri in range(len(ant_rings) - 1):
        r0, r1 = ant_rings[ri], ant_rings[ri + 1]
        for ai in range(ant_segs):
            na = (ai + 1) % ant_segs
            bm_ant.faces.new((r0[ai], r0[na], r1[na], r1[ai]))
    obj_ant = _link_bmesh(bm_ant, "Proxy_Robot_Antenna", proxy_col, closed=True)
    robot_proxies["head"].append(obj_ant)

    def antenna_color(pos_t, n_t, r):
        if pos_t[1] < 0.94:
            return robot_gold_trim_color(pos_t, n_t, r)
        return robot_cobalt_color(pos_t, n_t, r)

    kit.sample_mesh_to_strokes(
        obj_ant,
        layers["robot_head_solid"],
        count=130,
        color_fn=antenna_color,
        brushes=("round2", "flat2", "round"),
        length_range=(0.08, 0.14),
        width_ratio=0.70,
        flow="upward",
        under=True,
        top=False,
        under_scale=1.26,
        bed_ratio=0.75,
        bed_lift=-0.007,
        bed_lift_jitter=0.002,
        lift=0.0,
        bend_range=(-0.03, 0.03),
        dir_jitter=0.10,
        curvature_scale=ROBOT_SCALE,
        crease_angle_deg=35.0,
        solid_shingles=True,
        front_origin=(0.0, 0.0, 0.0),
        front_radius=2.5,
        seed=7355,
    )

    layers["robot_head_glow"].append(
        kit.make_stroke(
            pos=(0.0, 1.43, -0.10),
            dir_vec=(1.0, 0.0, 0.0),
            normal=(0.0, 0.0, 1.0),
            length=0.28,
            width=0.28,
            color="#88e8ff",
            emit=1.65,
            unlit=True,
            brush="dot",
            facing=kit.STROKE_FACING["BILLBOARD"],
            seed=rng.random(),
        )
    )
    kit.add_halo_ring(
        layers["robot_head_glow"],
        center=(0.0, 1.43, -0.10),
        radius=0.28,
        count=8,
        color="#ffd480",
        emit=1.15,
        brush="liner",
        width=0.055,
        arc_fill=0.55,
        speed=0.45,
        body=kit.STROKE_BODY["GOLD_LEAF"],
        rng=rng,
    )

    # =========================================================================
    # B. ROBOT TORSO & HOVER COWL (local origin = chassisRef center; head at y = +1.62)
    # =========================================================================
    bm_torso = bmesh.new()
    profile = [
        (-1.24, 0.20, 0.20),  # Thruster nozzle base
        (-1.14, 0.42, 0.40),  # Lower hover cowl lip
        (-0.98, 0.58, 0.54),  # Mid hover cowl
        (-0.78, 0.72, 0.66),  # Pelvis taper
        (-0.54, 0.84, 0.76),  # Lower waist
        (-0.26, 0.94, 0.84),  # Upper waist
        (0.06, 1.02, 0.89),   # Mid chest
        (0.34, 1.05, 0.91),   # Broad sculpted chestplate
        (0.56, 0.98, 0.86),   # Smooth shoulder curve
        (0.74, 0.82, 0.73),   # Upper collar slope
        (0.86, 0.66, 0.60),   # Collar rim bevel
        (0.93, 0.55, 0.51),   # Neck socket rim
    ]
    t_segs = 28
    t_rings = []
    for py, rx, rz in profile:
        ring = []
        for ai in range(t_segs):
            a = (ai / t_segs) * math.pi * 2.0
            cx = math.cos(a) * rx
            cz = math.sin(a) * rz
            if cz > 0 and -0.2 < py < 0.65:
                cz *= 1.08
            ring.append(bm_torso.verts.new(kit.t2b_point((cx, py, cz))))
        t_rings.append(ring)

    bot_c = bm_torso.verts.new(kit.t2b_point((0.0, -1.28, 0.0)))
    top_c = bm_torso.verts.new(kit.t2b_point((0.0, 0.95, 0.0)))
    for ai in range(t_segs):
        na = (ai + 1) % t_segs
        bm_torso.faces.new((bot_c, t_rings[0][na], t_rings[0][ai]))
        bm_torso.faces.new((top_c, t_rings[-1][ai], t_rings[-1][na]))
    for ri in range(len(t_rings) - 1):
        r0, r1 = t_rings[ri], t_rings[ri + 1]
        for ai in range(t_segs):
            na = (ai + 1) % t_segs
            bm_torso.faces.new((r0[ai], r0[na], r1[na], r1[ai]))
    obj_torso = _link_bmesh(bm_torso, "Proxy_Robot_Torso", proxy_col, closed=True)
    robot_proxies["torso"].append(obj_torso)

    def torso_armor_color(pos_t, n_t, r):
        x, y, z = pos_t
        if y < -0.74:
            return robot_cobalt_color(pos_t, n_t, r)
        if -0.44 < y < -0.24:
            return robot_cobalt_color(pos_t, n_t, r)
        if abs(x) > 0.78 and y > -0.25:
            return robot_cobalt_color(pos_t, n_t, r)
        return robot_porcelain_color(pos_t, n_t, r)

    kit.sample_mesh_to_strokes(
        obj_torso,
        layers["robot_torso_solid"],
        count=1550,
        color_fn=torso_armor_color,
        brushes=ROBOT_BRUSHES,
        top_brushes=ROBOT_TOP_BRUSHES,
        length_range=(0.20, 0.34),
        width_ratio=0.72,
        flow="contour",
        under=True,
        top=True,
        under_scale=1.34,
        top_scale=0.58,
        bed_ratio=0.80,
        top_ratio=0.22,
        bed_lift=-0.018,
        bed_lift_jitter=0.005,
        lift=0.0,
        bend_range=(-0.05, 0.05),
        dir_jitter=0.14,
        curvature_scale=ROBOT_SCALE,
        crease_angle_deg=35.0,
        solid_shingles=True,
        front_origin=(0.0, 0.0, 0.0),
        front_radius=3.2,
        seed=7401,
    )

    # 2. Glowing Cyan Neck Collar Ring (y = +0.88) & Waist Gold Accent Trim (y = -0.34)
    neck_ring = [
        (math.cos((i / 28.0) * math.pi * 2.0) * 0.58, 0.89, math.sin((i / 28.0) * math.pi * 2.0) * 0.54)
        for i in range(28)
    ]
    kit.sample_curve_to_strokes(
        neck_ring,
        layers["robot_torso_glow"],
        count=28,
        palette=["#64d8ff", "#a4eeff", "#48b6f0"],
        brushes=("liner",),
        length_scale=1.40,
        width=0.095,
        jitter_radius=0.008,
        facing=kit.STROKE_FACING["RIBBON"],
        emit=1.25,
        unlit=True,
        closed=True,
        seed=7420,
    )

    waist_ring = [
        (math.cos((i / 32.0) * math.pi * 2.0) * 0.91, -0.34, math.sin((i / 32.0) * math.pi * 2.0) * 0.84)
        for i in range(32)
    ]
    kit.sample_curve_to_strokes(
        waist_ring,
        layers["robot_torso_solid"],
        count=32,
        palette=["#f5cc78", "#ffe29e", "#e0ad52"],
        brushes=("liner",),
        length_scale=1.35,
        width=0.072,
        jitter_radius=0.008,
        facing=kit.STROKE_FACING["RIBBON"],
        emit=0.72,
        unlit=True,
        closed=True,
        body=kit.STROKE_BODY["GOLD_LEAF"],
        seed=7435,
    )

    # 3. Sculpted Glowing Python-AI Chest Core Medallion cleanly proud of front chest (+Z)
    core_ring = [
        (
            math.cos((i / 22.0) * math.pi * 2.0) * 0.28,
            0.18 + math.sin((i / 22.0) * math.pi * 2.0) * 0.28,
            1.005 - 0.16 * (math.cos((i / 22.0) * math.pi * 2.0) * 0.28) ** 2,
        )
        for i in range(22)
    ]
    kit.sample_curve_to_strokes(
        core_ring,
        layers["robot_torso_solid"],
        count=22,
        palette=["#f7ce7a", "#ffe39e"],
        brushes=("liner",),
        length_scale=1.35,
        width=0.072,
        jitter_radius=0.005,
        facing=kit.STROKE_FACING["RIBBON"],
        emit=0.95,
        unlit=True,
        closed=True,
        body=kit.STROKE_BODY["GOLD_LEAF"],
        seed=7445,
    )
    layers["robot_torso_glow"].append(
        kit.make_stroke(
            pos=(0.0, 0.18, 1.015),
            dir_vec=(1.0, 0.0, 0.0),
            normal=(0.0, 0.0, 1.0),
            length=0.35,
            width=0.35,
            color="#7ce4ff",
            emit=1.55,
            unlit=True,
            brush="dot",
            pressure=0.65,
            facing=kit.STROKE_FACING["SURFACE"],
            layer_pass=2,
            lift=0.032,
            curvature=(0.55, 0.55),
            seed=rng.random(),
        )
    )
    # Glowing hover thruster underside emitter at y = -1.30
    layers["robot_torso_glow"].append(
        kit.make_stroke(
            pos=(0.0, -1.30, 0.0),
            dir_vec=(1.0, 0.0, 0.0),
            normal=(0.0, -1.0, 0.0),
            length=0.55,
            width=0.55,
            color="#72dcff",
            emit=1.45,
            unlit=True,
            brush="dot",
            facing=kit.STROKE_FACING["BILLBOARD"],
            seed=rng.random(),
        )
    )

    # =========================================================================
    # C. SOLID SCULPTED ARTICULATED ARMS (robot_left_arm & robot_right_arm around shoulder pivot)
    # =========================================================================
    for arm_name, proxy_key, side in [
        ("robot_left_arm", "left_arm", -1.0),
        ("robot_right_arm", "right_arm", 1.0),
    ]:
        bm_arm = bmesh.new()
        arm_profile = [
            (0.42, 0.16, 0.16),   # Shoulder top cap
            (0.35, 0.25, 0.24),   # Upper shoulder dome
            (0.26, 0.29, 0.27),   # Cobalt shoulder ball joint
            (0.14, 0.27, 0.25),   # Upper bicep
            (-0.04, 0.27, 0.25),  # Mid bicep
            (-0.22, 0.28, 0.26),  # Armored forearm bell
            (-0.38, 0.26, 0.24),  # Lower forearm
            (-0.52, 0.24, 0.22),  # Wrist cuff
            (-0.66, 0.21, 0.19),  # Rounded hand mitt
            (-0.76, 0.16, 0.15),  # Lower mitt taper
            (-0.82, 0.10, 0.09),  # Fingertip cap
        ]
        a_segs = 22
        a_rings = []
        for py, rx, rz in arm_profile:
            ring = []
            for ai in range(a_segs):
                a = (ai / a_segs) * math.pi * 2.0
                ring.append(bm_arm.verts.new(kit.t2b_point((math.cos(a) * rx, py, math.sin(a) * rz))))
            a_rings.append(ring)
        top_v = bm_arm.verts.new(kit.t2b_point((0.0, 0.455, 0.0)))
        bot_v = bm_arm.verts.new(kit.t2b_point((0.0, -0.845, 0.0)))
        for ai in range(a_segs):
            na = (ai + 1) % a_segs
            bm_arm.faces.new((top_v, a_rings[0][ai], a_rings[0][na]))
            bm_arm.faces.new((bot_v, a_rings[-1][na], a_rings[-1][ai]))
        for ri in range(len(a_rings) - 1):
            r0, r1 = a_rings[ri], a_rings[ri + 1]
            for ai in range(a_segs):
                na = (ai + 1) % a_segs
                bm_arm.faces.new((r0[ai], r0[na], r1[na], r1[ai]))
        obj_arm = _link_bmesh(bm_arm, f"Proxy_{arm_name}", proxy_col, closed=True)
        robot_proxies[proxy_key].append(obj_arm)

        def arm_color(pos_t, n_t, r):
            y = pos_t[1]
            if y > 0.14:
                return robot_cobalt_color(pos_t, n_t, r)
            if -0.52 < y < -0.40:
                return robot_gold_trim_color(pos_t, n_t, r)
            if y < -0.52:
                return robot_cobalt_color(pos_t, n_t, r)
            return robot_porcelain_color(pos_t, n_t, r)

        kit.sample_mesh_to_strokes(
            obj_arm,
            layers[arm_name],
            count=560,
            color_fn=arm_color,
            brushes=ROBOT_BRUSHES,
            top_brushes=ROBOT_TOP_BRUSHES,
            length_range=(0.13, 0.22),
            width_ratio=0.74,
            flow="contour",
            under=True,
            top=True,
            under_scale=1.32,
            top_scale=0.58,
            bed_ratio=0.80,
            top_ratio=0.20,
            bed_lift=-0.012,
            bed_lift_jitter=0.003,
            lift=0.0,
            bend_range=(-0.04, 0.04),
            dir_jitter=0.12,
            curvature_scale=ROBOT_SCALE,
            crease_angle_deg=35.0,
            solid_shingles=True,
            front_origin=(0.0, 0.0, 0.0),
            front_radius=2.6,
            seed=7500 + (50 if side > 0 else 0),
        )

    # =========================================================================
    # D. HOVER ENERGY WAVES (3 clean luminous rings below thruster)
    # =========================================================================
    for wi, (rad, col) in enumerate([(0.72, "#7ce4ff"), (1.02, "#54b8f0"), (1.32, "#ffd682")]):
        w_pts = [
            (math.cos((i / 28.0) * math.pi * 2.0) * rad, 0.0, math.sin((i / 28.0) * math.pi * 2.0) * rad)
            for i in range(28)
        ]
        kit.sample_curve_to_strokes(
            w_pts,
            layers[f"robot_hover_wave_{wi}"],
            count=24,
            palette=[col, "#c4f4ff"],
            brushes=("liner",),
            length_scale=1.22,
            width=0.075,
            jitter_radius=0.008,
            facing=kit.STROKE_FACING["RIBBON"],
            emit=1.25,
            unlit=True,
            closed=True,
            seed=7600 + wi * 17,
        )

    return robot_proxies


# ---------------------------------------------------------------------------
# PART 2: Elevated Python & AI Floating Neural Reflection Terrace
# (in local Sanctuary space; mounted at groupOffset = [0, -3.55, 0])
# ---------------------------------------------------------------------------
def build_python_ai_terrace(proxy_col, layers, rng):
    env_proxies = []

    # 1. Sculpted Stepped Floating Circular Sanctuary Terrace + Tapered Faceted Underside Keel
    bm_terr = bmesh.new()
    terr_tiers = [
        (0.24, 5.28, 5.28),    # Recessed pool shelf base
        (0.54, 5.42, 5.42),    # Inner pool rim lip
        (0.52, 8.65, 8.65),    # Main upper stone walkway deck
        (0.18, 9.55, 9.55),    # Stepped outer travertine-slate cornice
        (-0.85, 9.75, 9.75),   # Cliff overhang lip
        (-2.25, 8.20, 8.20),   # Undercut shelf
        (-4.10, 5.40, 5.40),   # Mid faceted keel
        (-6.20, 2.35, 2.35),   # Lower keel neck
    ]
    segs = 48
    rings = []
    for t_i, (ty, rx, rz) in enumerate(terr_tiers):
        ring = []
        for ai in range(segs):
            a = (ai / segs) * math.pi * 2.0
            flute = 1.0 + (0.045 * math.sin(a * 6.0) + 0.025 * math.cos(a * 12.0)) * (0.0 if t_i <= 2 else 1.0)
            px = math.cos(a) * rx * flute
            pz = math.sin(a) * rz * flute
            ring.append(bm_terr.verts.new(kit.t2b_point((px, ty, pz))))
        rings.append(ring)
    pool_center_v = bm_terr.verts.new(kit.t2b_point((0.0, 0.20, 0.0)))
    apex_v = bm_terr.verts.new(kit.t2b_point((0.0, -7.85, 0.0)))
    for ai in range(segs):
        na = (ai + 1) % segs
        bm_terr.faces.new((pool_center_v, rings[0][ai], rings[0][na]))
    for t_i in range(len(rings) - 1):
        r0, r1 = rings[t_i], rings[t_i + 1]
        for ai in range(segs):
            na = (ai + 1) % segs
            bm_terr.faces.new((r0[ai], r0[na], r1[na], r1[ai]))
    for ai in range(segs):
        na = (ai + 1) % segs
        bm_terr.faces.new((rings[-1][ai], rings[-1][na], apex_v))
    obj_terr = _link_bmesh(bm_terr, "Proxy_PyAI_Terrace", proxy_col, closed=True)
    env_proxies.append(obj_terr)

    def terrace_color(pos_t, n_t, r):
        x, y, z = pos_t
        ny = n_t[1]
        if ny > 0.65:
            rad = math.hypot(x, z)
            if rad < 5.35:
                return r.choice(["#1a3250", "#142842", "#223d5e"]), 0.02
            if rad < 6.1:
                return r.choice(["#d4dce8", "#c2d0e2", "#e2e6ee"]), 0.06
            return r.choice(["#8ea2bd", "#7c92b0", "#a6b7ce", "#9aa6b8"]), 0.04
        if y > -1.2:
            return r.choice(["#5d7698", "#4d6485", "#728aac"]), 0.03
        return r.choice(["#2f4260", "#3a5073", "#25344d", "#455a7d"]), 0.02

    def terrace_outside_pool_floor(pos_t, n_t, r):
        # Leave central sapphire pool basin floor (r < 5.29, y < 0.30) strictly to pool_water layer
        if 0.05 < pos_t[1] < 0.30 and n_t[1] > 0.7 and math.hypot(pos_t[0], pos_t[2]) < 5.29:
            return False
        return True

    kit.sample_mesh_to_strokes(
        obj_terr,
        layers["terrace_solid"],
        count=5600,
        color_fn=terrace_color,
        brushes=TERRACE_BRUSHES,
        top_brushes=TERRACE_TOP_BRUSHES,
        length_range=(0.40, 0.78),
        width_ratio=0.50,
        flow="contour",
        under=True,
        top=True,
        under_scale=1.32,
        top_scale=0.54,
        bed_ratio=0.68,
        top_ratio=0.28,
        lift=0.0,
        dir_jitter=0.16,
        crease_angle_deg=35.0,
        front_origin=FRONT_ORIGIN,
        front_radius=FRONT_RADIUS,
        seed=6301,
        filter_fn=terrace_outside_pool_floor,
    )

    # 2. Concentric Stepped Terrace Curbs (Inner Pool Coping, Mid Walkway Step, Outer Cornice Rim)
    bm_curbs = bmesh.new()
    _add_annular_curb_t(bm_curbs, 5.26, 5.72, 0.26, 0.64, segs=48)  # Inner sapphire pool coping curb
    _add_annular_curb_t(bm_curbs, 7.05, 7.36, 0.48, 0.60, segs=48)  # Concentric mid walkway rib
    _add_annular_curb_t(bm_curbs, 8.48, 8.92, 0.46, 0.68, segs=48)  # Outer sanctuary parapet curb
    obj_curbs = _link_bmesh(bm_curbs, "Proxy_PyAI_Curbs", proxy_col, closed=True)
    env_proxies.append(obj_curbs)

    def curb_color(pos_t, n_t, r):
        if n_t[1] > 0.60:
            return r.choice(["#e2eaf4", "#d2deec", "#edf2f8", "#c8d6e8"]), 0.06
        return r.choice(["#6e87a8", "#597396", "#8199b8", "#4a6385"]), 0.04

    kit.sample_mesh_to_strokes(
        obj_curbs,
        layers["terrace_solid"],
        count=1800,
        color_fn=curb_color,
        brushes=("flat", "flat2", "knife", "round2"),
        top_brushes=TERRACE_TOP_BRUSHES,
        length_range=(0.24, 0.46),
        width_ratio=0.48,
        flow="contour",
        under=True,
        top=True,
        under_scale=1.22,
        top_scale=0.54,
        bed_ratio=0.65,
        top_ratio=0.26,
        lift=0.0,
        dir_jitter=0.10,
        crease_angle_deg=35.0,
        front_origin=FRONT_ORIGIN,
        front_radius=FRONT_RADIUS,
        seed=6320,
    )

    # Gold-leaf inlaid rim ring crowning the inner pool coping curb at r = 5.49, y = 0.665
    pool_rim = [
        (math.cos((i / 56.0) * math.pi * 2.0) * 5.49, 0.665, math.sin((i / 56.0) * math.pi * 2.0) * 5.49)
        for i in range(56)
    ]
    kit.sample_curve_to_strokes(
        pool_rim,
        layers["terrace_solid"],
        count=72,
        palette=["#f7cf7c", "#ffe6a8", "#6bc8f5"],
        brushes=("liner", "knife"),
        length_scale=1.32,
        width=0.16,
        jitter_radius=0.015,
        facing=kit.STROKE_FACING["RIBBON"],
        emit=0.72,
        unlit=True,
        closed=True,
        body=kit.STROKE_BODY["GOLD_LEAF"],
        seed=6330,
    )

    # 3. 4 Sculpted Architectural Neural Conduit Pillars + Connecting Rear Synaptic Pillar Arches
    pillar_angles = [-2.52, -1.94, -1.20, -0.62]
    pillar_heights = [4.6, 6.4, 6.4, 4.6]
    pillar_tops = []

    for idx, (ang, ph) in enumerate(zip(pillar_angles, pillar_heights)):
        px = math.cos(ang) * 8.15
        pz = math.sin(ang) * 8.15
        bm_p = bmesh.new()
        # Stepped octagonal pedestal + tapered fluted shaft + sculpted capital (45 deg creases > 35 deg!)
        bmesh.ops.create_cone(bm_p, cap_ends=True, cap_tris=False, segments=8, radius1=0.95, radius2=0.78, depth=0.68)
        bm_p.transform(Matrix.Translation(kit.t2b_point((px, 0.86, pz))))

        for sub_r1, sub_r2, sub_d, sub_y in [
            (0.68, 0.45, ph, 1.16 + ph * 0.5),
            (0.56, 0.72, 0.42, 1.28 + ph),
        ]:
            bm_s = bmesh.new()
            bmesh.ops.create_cone(bm_s, cap_ends=True, cap_tris=False, segments=8, radius1=sub_r1, radius2=sub_r2, depth=sub_d)
            bm_s.transform(Matrix.Translation(kit.t2b_point((px, sub_y, pz))))
            m_tmp = bpy.data.meshes.new("_tmp_s")
            bm_s.to_mesh(m_tmp)
            bm_s.free()
            bm_p.from_mesh(m_tmp)
            bpy.data.meshes.remove(m_tmp)

        obj_p = _link_bmesh(bm_p, f"Proxy_PyAI_Pillar_{idx}", proxy_col, closed=True)
        env_proxies.append(obj_p)

        def pillar_color(pos_t, n_t, r):
            if n_t[1] > 0.65:
                return r.choice(["#e2eaf5", "#d4dfec", "#eef3fa"]), 0.06
            if n_t[2] > 0.30:
                return r.choice(["#c6d6e8", "#b4c7de", "#d8e3f0"]), 0.05
            return r.choice(["#3d5a80", "#4d6e99", "#2e486b", "#5c7ca6"]), 0.03

        kit.sample_mesh_to_strokes(
            obj_p,
            layers["terrace_solid"],
            count=580,
            color_fn=pillar_color,
            brushes=("flat", "flat2", "knife", "round2"),
            top_brushes=TERRACE_TOP_BRUSHES,
            length_range=(0.26, 0.50),
            width_ratio=0.48,
            flow="upward",
            under=True,
            top=True,
            under_scale=1.24,
            top_scale=0.54,
            bed_ratio=0.65,
            top_ratio=0.26,
            lift=0.0,
            dir_jitter=0.12,
            crease_angle_deg=35.0,
            front_origin=FRONT_ORIGIN,
            front_radius=FRONT_RADIUS,
            seed=6400 + idx * 29,
        )

        # Crisp luminous vertical neural fiber strip facing inward toward the Companion Robot
        in_x, in_z = -math.cos(ang), -math.sin(ang)
        strip_pts = [(px + in_x * 0.60, 1.45, pz + in_z * 0.60), (px + in_x * 0.48, 1.05 + ph, pz + in_z * 0.48)]
        kit.sample_curve_to_strokes(
            strip_pts,
            layers["terrace_solid"],
            count=14,
            palette=["#78e0ff", "#c4f4ff", "#ffd47e"] if idx % 2 == 0 else ["#ffd682", "#ffeec0", "#78e0ff"],
            brushes=("liner",),
            length_scale=1.35,
            width=0.12,
            jitter_radius=0.012,
            facing=kit.STROKE_FACING["RIBBON"],
            emit=1.22,
            unlit=True,
            seed=6500 + idx * 17,
        )
        pillar_tops.append((px, 1.32 + ph, pz))

        # Glowing beacon crown above each pillar
        layers["pool_glint"].append(
            kit.make_stroke(
                pos=(px, 1.72 + ph, pz),
                dir_vec=(0.0, 1.0, 0.0),
                normal=(0.0, 0.0, 1.0),
                length=0.52,
                width=0.52,
                color="#7ce4ff" if idx % 2 == 0 else "#ffd884",
                emit=1.38,
                unlit=True,
                brush="dot",
                facing=kit.STROKE_FACING["BILLBOARD"],
                seed=rng.random(),
            )
        )

    # Sculpted Rear Synaptic Pillar Arch Ribs connecting the 4 rear pillar capitals (smooth 12-sided ribs!)
    bm_arch = bmesh.new()
    arch_spans = [
        # Left span: Pillar 0 -> Pillar 1
        (-2.52, 5.88, -1.94, 7.68, 7.95, 0.24, 0.20),
        # Grand Central Synaptic Arch: Pillar 1 -> Pillar 2 (crowning gracefully above & behind robot)
        (-1.94, 7.68, -1.20, 7.68, 9.85, 0.30, 0.24),
        # Right span: Pillar 2 -> Pillar 3
        (-1.20, 7.68, -0.62, 5.88, 7.95, 0.24, 0.20),
    ]
    for a0, y0, a1, y1, y_peak, rw, rh in arch_spans:
        ctrl = []
        for k in range(7):
            u = k / 6.0
            a = a0 + (a1 - a0) * u
            y_base = y0 + (y1 - y0) * u
            y_cur = y_base + math.sin(u * math.pi) * (y_peak - y_base)
            rad_cur = 8.15 - math.sin(u * math.pi) * 0.12
            ctrl.append([math.cos(a) * rad_cur, y_cur, math.sin(a) * rad_cur])
        spine = _catmull_rom_chain(ctrl, subdivisions=6)
        radii = [
            (rw * (1.0 - 0.18 * math.sin((i / max(1, len(spine) - 1)) * math.pi)), rh)
            for i in range(len(spine))
        ]
        _add_swept_tube_t(bm_arch, spine, radii, sides=12)

    obj_arch = _link_bmesh(bm_arch, "Proxy_PyAI_ArchRibs", proxy_col, closed=True)
    env_proxies.append(obj_arch)

    def arch_rib_color(pos_t, n_t, r):
        if n_t[1] > 0.35 or n_t[2] > 0.45:
            return r.choice(["#dce6f2", "#c8d9ec", "#edf3fa"]), 0.06
        return r.choice(["#46668f", "#38557a", "#5c7ea8", "#2d4566"]), 0.04

    kit.sample_mesh_to_strokes(
        obj_arch,
        layers["terrace_solid"],
        count=1250,
        color_fn=arch_rib_color,
        brushes=("flat", "flat2", "round2", "knife"),
        top_brushes=TERRACE_TOP_BRUSHES,
        length_range=(0.24, 0.46),
        width_ratio=0.48,
        flow="contour",
        under=True,
        top=True,
        under_scale=1.24,
        top_scale=0.54,
        bed_ratio=0.65,
        top_ratio=0.26,
        lift=0.0,
        dir_jitter=0.12,
        crease_angle_deg=35.0,
        front_origin=FRONT_ORIGIN,
        front_radius=FRONT_RADIUS,
        seed=6560,
    )

    # Intertwined Python-Blue & Python-Gold Luminous Neural Synaptic Arcs tracing the rear arches
    for strand_i, (col_pair, phase_off) in enumerate([
        (["#5cc8ff", "#a4ecff", "#3ea8eb"], 0.0),
        (["#ffd47a", "#ffe8ad", "#f0a848"], math.pi),
    ]):
        arc_pts = []
        n_arc = 48
        for k in range(n_arc):
            u = k / (n_arc - 1)
            ang = -2.52 + u * (2.52 - 0.62)
            rad = 8.12 + math.sin(u * math.pi * 4.0 + phase_off) * 0.34
            arch_h = 6.10 + math.sin(u * math.pi) * 3.80 + math.cos(u * math.pi * 4.0 + phase_off) * 0.32
            arc_pts.append((math.cos(ang) * rad, arch_h, math.sin(ang) * rad))
        kit.sample_curve_to_strokes(
            arc_pts,
            layers["pool_glint"],
            count=74,
            palette=col_pair,
            brushes=("liner", "round"),
            length_scale=1.42,
            width=0.14,
            jitter_radius=0.03,
            facing=kit.STROKE_FACING["RIBBON"],
            emit=1.22,
            unlit=True,
            body=kit.STROKE_BODY["GOLD_LEAF"] if strand_i == 1 else kit.STROKE_BODY["STANDARD"],
            front_origin=FRONT_ORIGIN,
            front_radius=FRONT_RADIUS,
            seed=6600 + strand_i * 53,
        )

    # 4. Stepped Sapphire Neural Reflection Pool (y = 0.25, r = 5.26) via conforming mesh sampler!
    # Named Proxy_PyAI_Pool so BVH occluder builder skips it while pool_water receives curb/pillar contact AO.
    bm_pool = bmesh.new()
    p_segs = 48
    p_rings_r = [1.4, 2.8, 4.1, 5.24]
    p_center = bm_pool.verts.new(kit.t2b_point((0.0, 0.25, 0.0)))
    p_rings = []
    for rr in p_rings_r:
        ring = []
        for ai in range(p_segs):
            a = (ai / p_segs) * math.pi * 2.0
            ring.append(bm_pool.verts.new(kit.t2b_point((math.cos(a) * rr, 0.25, math.sin(a) * rr))))
        p_rings.append(ring)
    for ai in range(p_segs):
        na = (ai + 1) % p_segs
        bm_pool.faces.new((p_center, p_rings[0][na], p_rings[0][ai]))
    for ri in range(len(p_rings) - 1):
        r0, r1 = p_rings[ri], p_rings[ri + 1]
        for ai in range(p_segs):
            na = (ai + 1) % p_segs
            bm_pool.faces.new((r0[ai], r1[ai], r1[na], r0[na]))
    obj_pool = _link_bmesh(bm_pool, "Proxy_PyAI_Pool", proxy_col, closed=False, expected_normal_3js=(0.0, 1.0, 0.0))

    def pool_water_color(pos_t, n_t, r):
        rn = min(1.0, math.hypot(pos_t[0], pos_t[2]) / 5.24)
        # Outer rim stays emit <= 0.08 so curb contact AO grounds the pool edge richly!
        if rn < 0.35:
            return r.choice(["#245a8c", "#2d6ea8", "#1d4b78"]), 0.09
        if rn < 0.72:
            return r.choice(["#173e68", "#1e4d7d", "#133357"]), 0.07
        return r.choice(["#102b4a", "#16385e", "#0d223d"]), 0.05

    kit.sample_mesh_to_strokes(
        obj_pool,
        layers["pool_water"],
        count=1450,
        color_fn=pool_water_color,
        brushes=("round2", "flat2", "dab2"),
        top_brushes=("round", "dab2", "flat2"),
        length_range=(0.34, 0.66),
        width_ratio=0.54,
        flow="contour",
        under=True,
        top=True,
        under_scale=1.26,
        top_scale=0.54,
        bed_ratio=0.60,
        top_ratio=0.25,
        lift=0.0,
        dir_jitter=0.14,
        recalc_normals=False,
        motion=kit.STROKE_MOTION["SWIRL"],
        body=kit.STROKE_BODY["WATER"],
        sway=0.14,
        solid_shingles=True,
        front_origin=FRONT_ORIGIN,
        front_radius=FRONT_RADIUS,
        seed=6680,
    )

    # Concentric glowing neural ripple rings floating cleanly above the mirror water surface
    for r_idx, (rad, col, cnt) in enumerate([
        (1.35, "#88e6ff", 28),
        (2.55, "#58c4f5", 38),
        (3.85, "#ffd884", 48),
        (4.80, "#4caee8", 54),
    ]):
        pts = [
            (math.cos((i / cnt) * math.pi * 2.0) * rad, 0.315, math.sin((i / cnt) * math.pi * 2.0) * rad)
            for i in range(cnt)
        ]
        kit.sample_curve_to_strokes(
            pts,
            layers["pool_glint"],
            count=cnt,
            palette=[col, "#c8f4ff"],
            brushes=("liner",),
            length_scale=0.88,
            width=0.11,
            jitter_radius=0.02,
            facing=kit.STROKE_FACING["SURFACE"],
            emit=1.08,
            unlit=True,
            closed=True,
            body=kit.STROKE_BODY["WATER"],
            seed=6700 + r_idx * 23,
        )

    return env_proxies


def _bake_bvh_safe(layers_dict, sanctuary_id: str, **kwargs):
    """Calls kit.bake_bvh_contact_ao_and_shadows passing only kwargs supported by its live signature."""
    sig = inspect.signature(kit.bake_bvh_contact_ao_and_shadows)
    params = sig.parameters
    if any(p.kind == inspect.Parameter.VAR_KEYWORD for p in params.values()):
        filtered = kwargs
    else:
        filtered = {k: v for k, v in kwargs.items() if k in params}
    return kit.bake_bvh_contact_ao_and_shadows(layers_dict, sanctuary_id=sanctuary_id, **filtered)


def build_python_ai_scene(
    paint_style_id: str = "impasto",
    bake_bvh_ao: bool = True,
    export_json: bool = False,
    save_blend: bool = False,
):
    kit.setup_sanctuary_environment("python-ai", paint_style_id=paint_style_id, clear_existing=True)
    configure_fast_eevee()
    proxy_col = kit.get_or_create_collection("Guide_Proxies", hide=True)

    rng = random.Random(6301)
    layers = {
        "terrace_solid": [],
        "pool_water": [],
        "pool_glint": [],
        "robot_head_solid": [],
        "robot_head_glow": [],
        "robot_torso_solid": [],
        "robot_torso_glow": [],
        "robot_left_arm": [],
        "robot_right_arm": [],
        "robot_hover_wave_0": [],
        "robot_hover_wave_1": [],
        "robot_hover_wave_2": [],
    }

    env_proxies = build_python_ai_terrace(proxy_col, layers, rng)
    robot_proxies = build_solid_companion_robot(proxy_col, layers, rng)
    bpy.context.view_layer.update()

    layer_modes = {
        "terrace_solid": "opaque",
        "pool_water": "opaque",
        "pool_glint": "additive",
        "robot_head_solid": "opaque",
        "robot_head_glow": "additive",
        "robot_torso_solid": "opaque",
        "robot_torso_glow": "additive",
        "robot_left_arm": "opaque",
        "robot_right_arm": "opaque",
        "robot_hover_wave_0": "additive",
        "robot_hover_wave_1": "additive",
        "robot_hover_wave_2": "additive",
    }

    layer_offsets_3js = {
        "terrace_solid": GROUP_OFFSET,
        "pool_water": GROUP_OFFSET,
        "pool_glint": GROUP_OFFSET,
        "robot_torso_solid": (0.0, ROBOT_ROOT_Y, 0.0),
        "robot_torso_glow": (0.0, ROBOT_ROOT_Y, 0.0),
        "robot_head_solid": (0.0, ROBOT_ROOT_Y + 1.62 * ROBOT_SCALE, 0.0),
        "robot_head_glow": (0.0, ROBOT_ROOT_Y + 1.62 * ROBOT_SCALE, 0.0),
        "robot_left_arm": (-1.36 * ROBOT_SCALE, ROBOT_ROOT_Y + 0.12 * ROBOT_SCALE, 0.08 * ROBOT_SCALE),
        "robot_right_arm": (1.36 * ROBOT_SCALE, ROBOT_ROOT_Y + 0.12 * ROBOT_SCALE, 0.08 * ROBOT_SCALE),
        "robot_hover_wave_0": (0.0, ROBOT_ROOT_Y - 1.56 * ROBOT_SCALE, 0.0),
        "robot_hover_wave_1": (0.0, ROBOT_ROOT_Y - 1.92 * ROBOT_SCALE, 0.0),
        "robot_hover_wave_2": (0.0, ROBOT_ROOT_Y - 2.28 * ROBOT_SCALE, 0.0),
    }
    layer_scales = {k: (ROBOT_SCALE if k.startswith("robot_") else 1.0) for k in layers.keys()}

    # --- SEPARATE BVH COORDINATE-GUARDED AO & EEVEE-MATCHED SUN SHADOW BAKING ---
    # 1. Environment layers (`terrace_solid`, `pool_water`) live in terrace-local coordinates (matching `env_proxies`).
    #    Pass the posed hovering Companion Robot solid layers in terrace-local coordinates (world offset - GROUP_OFFSET)
    #    at ROBOT_SCALE=1.48 via `extra_occluder_layers` so the hovering robot AND rear synaptic pillar arches cast
    #    crisp EEVEE-matching directional `sunVis` shadows onto the terrace & sapphire pool, while `env_proxies`
    #    keeps hemisphere contact `ao` free of any unposed local-origin phantom shadow!
    # 2. Each articulated robot part bakes soft local studio self-AO separately and clamps `sunVis` gently
    #    (0.55 + 0.45 * sunVis) so dynamic per-frame Three.js `ndl` drives smooth shading on rotating limbs.
    ao_stats = {}
    if bake_bvh_ao:
        gx, gy, gz = GROUP_OFFSET
        robot_solid_keys = (
            "robot_torso_solid",
            "robot_head_solid",
            "robot_left_arm",
            "robot_right_arm",
        )
        robot_occluder_layers = {k: layers[k] for k in robot_solid_keys}
        robot_occluder_offsets_3js = {
            k: (
                layer_offsets_3js[k][0] - gx,
                layer_offsets_3js[k][1] - gy,
                layer_offsets_3js[k][2] - gz,
            )
            for k in robot_solid_keys
        }
        robot_occluder_scales = {k: ROBOT_SCALE for k in robot_solid_keys}

        ao_stats["environment"] = _bake_bvh_safe(
            {
                "terrace_solid": layers["terrace_solid"],
                "pool_water": layers["pool_water"],
            },
            sanctuary_id="python-ai",
            proxy_objects=env_proxies,
            layer_modes={"terrace_solid": "opaque", "pool_water": "opaque"},
            ao_rays=10,
            ao_radius=4.2,
            sun_rays=5,
            sun_distance=62.0,
            cone_tan=0.036,
            ao_min=0.22,
            emit_skip_threshold=0.10,
            color_grounding=0.14,
            include_stroke_occluders=True,
            extra_occluder_layers=robot_occluder_layers,
            extra_occluder_offsets_3js=robot_occluder_offsets_3js,
            extra_occluder_scales=robot_occluder_scales,
        )

        robot_sun_key = [0.18, 0.92, 0.34]
        for stat_key, layer_key, p_objs in [
            ("robotHead", "robot_head_solid", robot_proxies["head"]),
            ("robotTorso", "robot_torso_solid", robot_proxies["torso"]),
            ("robotLeftArm", "robot_left_arm", robot_proxies["left_arm"]),
            ("robotRightArm", "robot_right_arm", robot_proxies["right_arm"]),
        ]:
            ao_stats[stat_key] = _bake_bvh_safe(
                {layer_key: layers[layer_key]},
                sanctuary_id="python-ai",
                proxy_objects=p_objs,
                layer_modes={layer_key: "opaque"},
                sun_dir_3js=robot_sun_key,
                ao_rays=10,
                ao_radius=1.35,
                sun_rays=5,
                sun_distance=6.0,
                cone_tan=0.06,
                ao_min=0.48,
                emit_skip_threshold=0.10,
                color_grounding=0.10,
                include_stroke_occluders=False,
            )
            # Keep sunVis gentle on articulated/rotating robot parts so dynamic per-frame ndl lighting
            # shades moving head/arms smoothly without frozen dark cast-shadow patches.
            for s in layers[layer_key]:
                s["sunVis"] = round(0.55 + 0.45 * float(s.get("sunVis", 1.0)), 4)

    total = kit.rebuild_blender_stroke_preview(
        "python-ai",
        layers,
        layer_modes,
        paint_style_id=paint_style_id,
        group_offset_3js=GROUP_OFFSET,
        layer_offsets_3js=layer_offsets_3js,
        layer_scales=layer_scales,
    )

    # Apply exact resting Euler rotations (0.06, +-0.12, -+0.24) to left & right arms in Blender preview
    for arm_key, rx, ry, rz, piv in [
        ("Strokes_robot_left_arm", 0.06, 0.12, -0.24, layer_offsets_3js["robot_left_arm"]),
        ("Strokes_robot_right_arm", 0.06, -0.12, 0.24, layer_offsets_3js["robot_right_arm"]),
    ]:
        obj = bpy.data.objects.get(arm_key)
        if obj is not None:
            piv_b = kit.t2b_point(piv)
            rot_b = Euler((rx, -rz, ry), "XYZ").to_matrix().to_4x4()
            mat = Matrix.Translation(piv_b) @ rot_b @ Matrix.Translation(-piv_b)
            obj.data.transform(mat)
            obj.data.update()

    robot_cnt = sum(len(v) for k, v in layers.items() if k.startswith("robot_"))
    print(
        f"[Python & AI style={paint_style_id}] total={total} "
        f"(robot={robot_cnt}, terrace={len(layers['terrace_solid'])}, "
        f"pool={len(layers['pool_water'])}, glint={len(layers['pool_glint'])})"
    )

    if export_json:
        kit.export_sanctuary_strokes_json(
            OUT_JSON_PATH,
            sanctuary_id="python-ai",
            paint_style_id=paint_style_id,
            layers_dict=layers,
            extra_meta={
                "groupOffset": list(GROUP_OFFSET),
                "robotScale": ROBOT_SCALE,
                "robotRootY": ROBOT_ROOT_Y,
                "surfaceConformingV2": True,
                "creaseAngleDeg": 35.0,
                "bvhAoStats": ao_stats,
            },
            blend_save_path=OUT_BLEND_PATH if save_blend else None,
        )
        print(f"[Python & AI Export] Saved {total} strokes -> {OUT_JSON_PATH}")
        if save_blend:
            print(f"[Python & AI Export] Saved Blender scene -> {OUT_BLEND_PATH}")

    return layers, layer_modes


if __name__ == "__main__":
    build_python_ai_scene(
        paint_style_id="impasto",
        bake_bvh_ao=True,
        export_json=True,
        save_blend=True,
    )
