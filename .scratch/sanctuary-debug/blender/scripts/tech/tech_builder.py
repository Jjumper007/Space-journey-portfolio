"""
Technical Journey Sanctuary — Surface-Conforming Brush Re-Bake Builder (Ticket 02)
Paint Style: palette-knife (Phyllotaxis astrolabe courtyard, scholar promenade,
Hero Crystal Portal & Plinth, Astronomical Armillary Sphere, Colonnade Pillars,
Developer Lectern, Syntax Steles, 4 Floating Terminal Slates, & Floating 3D Math/Code Sculptures).
"""

import importlib
import math
import os
import random
import sys
import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

REPO_ROOT = "/home/juan/Desktop/Programacion/Proyectos/Portfolio/paintbrushrework"
BLENDER_DIR = os.path.join(REPO_ROOT, ".scratch/sanctuary-debug/blender")
OUT_JSON_PATH = os.path.join(REPO_ROOT, ".scratch/sanctuary-debug/sanctuaries/tech/strokes.json")
OUT_BLEND_PATH = os.path.join(BLENDER_DIR, "scenes/tech.blend")

if BLENDER_DIR not in sys.path:
    sys.path.insert(0, BLENDER_DIR)

import blender_stroke_kit as kit
importlib.reload(kit)

GROUP_OFFSET = (0.0, -4.2, 0.0)
TECH_FRONT_ORIGIN = (0.4, 2.2, 0.2)
TECH_FRONT_RADIUS = 32.0
TECH_HERO_PORTAL_POS = (0.4, 4.9, 0.2)
TECH_HERO_PORTAL_ROT = (0.07, -0.14, -0.11)
TECH_HORIZON_SUN_POS = (13.8, 2.35, -22.0)

GOLDEN_ANGLE = math.pi * (3.0 - math.sqrt(5.0))


def smoothstep(e0: float, e1: float, x: float) -> float:
    if e0 == e1:
        return 0.0 if x < e0 else 1.0
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
    return t * t * (3.0 - 2.0 * t)


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def lerp_rgb(c1, c2, t: float):
    t = max(0.0, min(1.0, t))
    return [
        round(c1[0] + (c2[0] - c1[0]) * t, 4),
        round(c1[1] + (c2[1] - c1[1]) * t, 4),
        round(c1[2] + (c2[2] - c1[2]) * t, 4),
    ]


def configure_fast_blender_render():
    """Ensures Blender renders with EEVEE at 16 samples instead of slow Cycles CPU."""
    scene = bpy.context.scene
    enums = [e.identifier for e in scene.render.bl_rna.properties["engine"].enum_items]
    if "BLENDER_EEVEE_NEXT" in enums:
        scene.render.engine = "BLENDER_EEVEE_NEXT"
    elif "BLENDER_EEVEE" in enums:
        scene.render.engine = "BLENDER_EEVEE"

    if hasattr(scene, "eevee"):
        for k in ("taa_render_samples", "samples"):
            if hasattr(scene.eevee, k):
                try:
                    setattr(scene.eevee, k, 16)
                except Exception:
                    pass
        if hasattr(scene.eevee, "use_raytracing"):
            try:
                scene.eevee.use_raytracing = False
            except Exception:
                pass

    if hasattr(scene, "cycles"):
        try:
            scene.cycles.samples = 16
        except Exception:
            pass
    return scene.render.engine


# ---------------------------------------------------------------------------
# Continuous Ground Heightfield, Analytic Curvature & Multi-Stop Pigment Field
# ---------------------------------------------------------------------------
def ground_height(x: float, z: float) -> float:
    dx = x - 0.4
    dz = z - 0.2
    r = math.hypot(dx, dz)

    # Inner cambered stone plaza (R <= 10.8): serene, level architectural floor
    plaza_y = 0.22 - 0.13 * min(1.0, (r / 10.8) ** 2)

    # Smooth gentle outer sandstone plain (low-frequency rolling contour, zero holes)
    gentle_wave = (
        math.sin(x * 0.072 + 0.4) * math.cos(z * 0.065 - 0.2) * 0.22
        + math.sin(x * 0.042 - z * 0.050 + 0.9) * 0.16
    )
    horizon_lift = smoothstep(-8.0, -28.0, z) * (1.02 + math.sin(x * 0.08 + 0.7) * 0.25)
    front_ease = smoothstep(14.0, 30.0, z) * 0.28
    outer_y = -0.08 + gentle_wave + horizon_lift - front_ease

    blend = smoothstep(10.0, 12.6, r)
    return lerp(plaza_y, outer_y, blend)


def ground_normal(x: float, z: float):
    eps = 0.35
    hl = ground_height(x - eps, z)
    hr = ground_height(x + eps, z)
    hd = ground_height(x, z - eps)
    hu = ground_height(x, z + eps)
    return kit.norm3((hl - hr, 2.0 * eps, hd - hu), (0.0, 1.0, 0.0))


def ground_curvature(x: float, z: float, tan_dir, nrm, ln: float, wd: float) -> tuple[float, float]:
    """
    Analytic directional curvature [kappaAlong, kappaAcross] for the ground heightfield
    matching protoStrokeCloud.js sign convention (+1/R on convex dome, -1/R on concave basin).
    """
    n_v = Vector(nrm).normalized()
    t_v = Vector(tan_dir)
    t_v = t_v - n_v * t_v.dot(n_v)
    if t_v.length < 1e-5:
        t_v = Vector((1.0, 0.0, 0.0))
    else:
        t_v.normalize()
    s_v = n_v.cross(t_v)
    if s_v.length < 1e-5:
        s_v = Vector((0.0, 0.0, 1.0))
    else:
        s_v.normalize()

    eps = 0.45
    h0 = ground_height(x, z)
    ny = max(0.3, n_v.y)

    # Along tangent
    ht_p = ground_height(x + t_v.x * eps, z + t_v.z * eps)
    ht_m = ground_height(x - t_v.x * eps, z - t_v.z * eps)
    d2_t = (ht_p - 2.0 * h0 + ht_m) / (eps * eps)
    k_along = -d2_t * ny

    # Across side
    hs_p = ground_height(x + s_v.x * eps, z + s_v.z * eps)
    hs_m = ground_height(x - s_v.x * eps, z - s_v.z * eps)
    d2_s = (hs_p - 2.0 * h0 + hs_m) / (eps * eps)
    k_across = -d2_s * ny

    lim_a = min(1.6, 1.35 / max(0.08, ln))
    lim_s = min(1.6, 1.35 / max(0.08, wd))
    return (
        round(max(-lim_a, min(lim_a, k_along)), 4),
        round(max(-lim_s, min(lim_s, k_across)), 4),
    )


C_DEEP_TEAL = kit.hex_to_linear_rgb("#1a3742")
C_SLATE_TEAL = kit.hex_to_linear_rgb("#284e58")
C_COURTYARD_STONE = kit.hex_to_linear_rgb("#3e484e")
C_WARM_SANDSTONE = kit.hex_to_linear_rgb("#825436")
C_SUNSET_OCHRE = kit.hex_to_linear_rgb("#bc6732")
C_SUNSET_GOLD = kit.hex_to_linear_rgb("#e68a40")
C_PORTAL_CYAN = kit.hex_to_linear_rgb("#36b4a6")


def sample_ground_color(x: float, z: float, rng: random.Random, jitter_amp: float = 0.10):
    dx = x - 0.4
    dz = z - 0.2
    r = math.hypot(dx, dz)

    sun_coord = x * 0.75 - z * 0.52
    warm_t = smoothstep(-15.5, 16.5, sun_coord)

    if warm_t < 0.38:
        col = lerp_rgb(C_DEEP_TEAL, C_SLATE_TEAL, warm_t / 0.38)
    elif warm_t < 0.68:
        col = lerp_rgb(C_SLATE_TEAL, C_WARM_SANDSTONE, (warm_t - 0.38) / 0.30)
    else:
        col = lerp_rgb(C_WARM_SANDSTONE, C_SUNSET_OCHRE, (warm_t - 0.68) / 0.32)

    sun_corridor = smoothstep(1.5, 17.5, x) * smoothstep(4.5, -19.0, z)
    col = lerp_rgb(col, C_SUNSET_GOLD, sun_corridor * 0.56)

    plaza_mask = 1.0 - smoothstep(9.0, 11.4, r)
    plaza_stone = lerp_rgb(C_COURTYARD_STONE, C_WARM_SANDSTONE, warm_t * 0.72)
    col = lerp_rgb(col, plaza_stone, plaza_mask * 0.50)

    portal_glow = math.exp(-(dx * dx * 0.08 + dz * dz * 0.14))
    col = lerp_rgb(col, C_PORTAL_CYAN, portal_glow * 0.36)

    jitter = 1.0 + (rng.random() - 0.5) * jitter_amp
    return [round(max(0.0, c * jitter), 4) for c in col]


# ---------------------------------------------------------------------------
# BMesh Proxy Builders (Live in Guide_Proxies collection in Blender)
# ---------------------------------------------------------------------------
def finish_guide_bmesh(name: str, bm: bmesh.types.BMesh, guide_col, *, ensure_upward: bool = False):
    if not ensure_upward and len(bm.faces) > 0:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.normal_update()
    if ensure_upward and len(bm.faces) > 0:
        avg_nz = sum(f.normal.z for f in bm.faces) / len(bm.faces)
        if avg_nz < 0.0:
            for f in bm.faces:
                f.normal_flip()
            bm.normal_update()
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.hide_render = True
    obj.hide_viewport = True
    guide_col.objects.link(obj)
    return obj


def add_box_to_bmesh(bm: bmesh.types.BMesh, size_xyz, matrix_3js: Matrix):
    hx, hy, hz = size_xyz[0] * 0.5, size_xyz[1] * 0.5, size_xyz[2] * 0.5
    corners = [
        Vector((-hx, -hy, -hz)), Vector((hx, -hy, -hz)), Vector((hx, hy, -hz)), Vector((-hx, hy, -hz)),
        Vector((-hx, -hy, hz)),  Vector((hx, -hy, hz)),  Vector((hx, hy, hz)),  Vector((-hx, hy, hz)),
    ]
    bv = [bm.verts.new(kit.t2b_point(matrix_3js @ c)) for c in corners]
    for f_idx in ((0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (2, 3, 7, 6), (1, 2, 6, 5), (3, 0, 4, 7)):
        bm.faces.new(tuple(bv[k] for k in f_idx))


def add_cylinder_to_bmesh(bm: bmesh.types.BMesh, r_bot: float, r_top: float, height: float, segs: int, matrix_3js: Matrix):
    hy = height * 0.5
    bot_v = []
    top_v = []
    for i in range(segs):
        ang = (i / segs) * math.pi * 2.0
        ca, sa = math.cos(ang), math.sin(ang)
        bot_v.append(bm.verts.new(kit.t2b_point(matrix_3js @ Vector((ca * r_bot, -hy, sa * r_bot)))))
        top_v.append(bm.verts.new(kit.t2b_point(matrix_3js @ Vector((ca * r_top, hy, sa * r_top)))))
    bm.faces.new(tuple(bot_v))
    bm.faces.new(tuple(reversed(top_v)))
    for i in range(segs):
        nxt = (i + 1) % segs
        bm.faces.new((bot_v[nxt], bot_v[i], top_v[i], top_v[nxt]))


def add_torus_to_bmesh(bm: bmesh.types.BMesh, major_r: float, minor_r: float, maj_segs: int, min_segs: int, matrix_3js: Matrix):
    rings = []
    for i in range(maj_segs):
        u = (i / maj_segs) * math.pi * 2.0
        cu, su = math.cos(u), math.sin(u)
        ring = []
        for j in range(min_segs):
            v = (j / min_segs) * math.pi * 2.0
            cv, sv = math.cos(v), math.sin(v)
            r = major_r + minor_r * cv
            pt = Vector((r * cu, minor_r * sv, r * su))
            ring.append(bm.verts.new(kit.t2b_point(matrix_3js @ pt)))
        rings.append(ring)
    for i in range(maj_segs):
        inxt = (i + 1) % maj_segs
        for j in range(min_segs):
            jnxt = (j + 1) % min_segs
            bm.faces.new((rings[i][j], rings[inxt][j], rings[inxt][jnxt], rings[i][jnxt]))


def make_trs_3js(pos, rot_xyz=(0.0, 0.0, 0.0), scale_xyz=(1.0, 1.0, 1.0)) -> Matrix:
    t = Matrix.Translation(Vector(pos))
    r = Euler(rot_xyz, "XYZ").to_matrix().to_4x4()
    s = Matrix.Diagonal(Vector((scale_xyz[0], scale_xyz[1], scale_xyz[2], 1.0)))
    return t @ r @ s


def create_portal_frame_proxy(guide_col, name: str, outer_w: float, outer_h: float, border: float, depth: float, pos_3js, rot_3js):
    bm = bmesh.new()
    hw, hh = outer_w * 0.5, outer_h * 0.5
    ihw, ihh = hw - border, hh - border
    base_m = make_trs_3js(pos_3js, rot_3js)

    bars = [
        ((-hw - ihw) * 0.5, 0.0, border, outer_h),
        ((hw + ihw) * 0.5, 0.0, border, outer_h),
        (0.0, (hh + ihh) * 0.5, outer_w - 2.0 * border, border),
        (0.0, (-hh - ihh) * 0.5, outer_w - 2.0 * border, border),
    ]
    for cx, cy, bw, bh in bars:
        add_box_to_bmesh(bm, (bw, bh, depth), base_m @ Matrix.Translation(Vector((cx, cy, 0.0))))
    return finish_guide_bmesh(name, bm, guide_col)


def create_chiseled_boulder_world_proxy(
    guide_col,
    name: str,
    pos_3js,
    scale_3js,
    yaw: float,
    radius: float = 1.0,
    flatten_y: float = 0.62,
    seed_val: int = 77,
):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=radius)
    rng = random.Random(seed_val)
    planes = []
    for _ in range(8):
        th = rng.random() * math.pi * 2.0
        ph = math.acos(2.0 * rng.random() - 1.0)
        planes.append((
            Vector((math.sin(ph) * math.cos(th), math.cos(ph), math.sin(ph) * math.sin(th))),
            radius * rng.uniform(0.60, 0.84),
        ))
    for v in bm.verts:
        p = v.co.copy()
        for nrm, d in planes:
            proj = p.dot(nrm)
            if proj > d:
                p -= nrm * ((proj - d) * 0.88)
        p.z *= flatten_y
        v.co = p

    mat_b = (
        Matrix.Translation(kit.t2b_point(pos_3js))
        @ Euler((0.0, 0.0, -yaw), "XYZ").to_matrix().to_4x4()
        @ Matrix.Diagonal((scale_3js[0], scale_3js[2], scale_3js[1], 1.0))
    )
    bm.transform(mat_b)
    return finish_guide_bmesh(name, bm, guide_col)


# ---------------------------------------------------------------------------
# STAGE 1: Uniform Ground Plain, Inlaid Polar Astrolabe Courtyard & Scholar Promenade
# ---------------------------------------------------------------------------
def build_uniform_ground_and_astrolabe(
    guide_col,
    solid: list,
    wash: list,
    rng: random.Random,
    n_inner: int = 4200,
    n_outer: int = 2100,
    astrolabe_boost: float = 1.0,
):
    # Create physical Blender bmesh ground disc in Guide_Proxies (CCW-from-above -> +Y up!)
    bm_g = bmesh.new()
    rings, segs, max_r = 26, 60, 31.5
    c_vert = bm_g.verts.new(kit.t2b_point((0.4, ground_height(0.4, 0.2), 0.2)))
    grid_v = []
    for ri in range(1, rings + 1):
        rad = max_r * ((ri / rings) ** 1.12)
        row = []
        for si in range(segs):
            ang = (si / segs) * math.pi * 2.0
            gx, gz = 0.4 + math.cos(ang) * rad, 0.2 + math.sin(ang) * rad
            row.append(bm_g.verts.new(kit.t2b_point((gx, ground_height(gx, gz), gz))))
        grid_v.append(row)
    for si in range(segs):
        sn = (si + 1) % segs
        bm_g.faces.new((c_vert, grid_v[0][sn], grid_v[0][si]))
    for ri in range(rings - 1):
        for si in range(segs):
            sn = (si + 1) % segs
            bm_g.faces.new((grid_v[ri][si], grid_v[ri][sn], grid_v[ri + 1][sn], grid_v[ri + 1][si]))
    finish_guide_bmesh("Guide_Tech_GroundPlain", bm_g, guide_col, ensure_upward=True)

    # A. Inner & Midground Courtyard + Terrace (Phyllotaxis spiral, ~2.2x finer Palette Knife shingles)
    r_inner = 17.5
    for i in range(n_inner):
        frac = (i + 0.5) / n_inner
        rad = r_inner * math.sqrt(frac)
        ang = i * GOLDEN_ANGLE
        x = 0.4 + math.cos(ang) * rad + (rng.random() - 0.5) * 0.14
        z = 0.2 + math.sin(ang) * rad + (rng.random() - 0.5) * 0.14
        y = ground_height(x, z)
        nrm = ground_normal(x, z)

        plaza_flow = 1.0 - smoothstep(8.5, 13.0, rad)
        tang_ang = ang + math.pi * 0.5
        sweep_ang = 0.22 + math.sin(x * 0.06 + z * 0.05) * 0.16
        dx_dir = lerp(math.cos(sweep_ang), math.cos(tang_ang), plaza_flow * 0.52)
        dz_dir = lerp(math.sin(sweep_ang), math.sin(tang_ang), plaza_flow * 0.52)
        dy_dir = -(dx_dir * nrm[0] + dz_dir * nrm[2]) / max(0.3, nrm[1])

        col = sample_ground_color(x, z, rng, jitter_amp=0.10)
        ln = lerp(0.84, 1.32, frac) * rng.uniform(0.92, 1.08)
        wd = ln * 0.52
        dly = kit.front_at((x, y, z), rng.random(), TECH_FRONT_ORIGIN, TECH_FRONT_RADIUS)
        curv = ground_curvature(x, z, (dx_dir, dy_dir, dz_dir), nrm, ln, wd)

        br = ("knife", "knife2", "flat2", "flat")[i % 4]
        kit.add_layered_stroke(
            solid,
            under=(i % 2 == 0),
            top=False,
            under_scale=1.38,
            under_brush="flat2",
            bed_lift=-0.025,
            pos=(x, y, z),
            dir_vec=(dx_dir, dy_dir, dz_dir),
            normal=nrm,
            length=ln,
            width=wd,
            color=col,
            emit=0.02,
            brush=br,
            facing=kit.STROKE_FACING["SURFACE"],
            portal_clip=True,
            bend=(rng.random() - 0.5) * 0.07,
            lift=0.0,
            ao=0.92,
            delay=dly,
            seed=rng.random(),
            curvature=curv,
        )

    # B. Outer Seamless Horizon Apron (R = 16.6 .. 31.5u — solid-core brushes only, ZERO dryFlat!)
    r_min_sq = 16.6 ** 2
    r_max_sq = 31.5 ** 2
    for i in range(n_outer):
        frac = (i + 0.5) / n_outer
        rad = math.sqrt(lerp(r_min_sq, r_max_sq, frac))
        ang = i * GOLDEN_ANGLE + 0.7
        x = 0.4 + math.cos(ang) * rad + (rng.random() - 0.5) * 0.28
        z = 0.2 + math.sin(ang) * rad + (rng.random() - 0.5) * 0.28
        y = ground_height(x, z)
        nrm = ground_normal(x, z)

        sweep_ang = 0.22 + math.sin(x * 0.05 + z * 0.04) * 0.18 + (rng.random() - 0.5) * 0.12
        dx_dir = math.cos(sweep_ang)
        dz_dir = math.sin(sweep_ang)
        dy_dir = -(dx_dir * nrm[0] + dz_dir * nrm[2]) / max(0.3, nrm[1])

        col = sample_ground_color(x, z, rng, jitter_amp=0.10)
        ln = lerp(1.75, 2.75, frac) * rng.uniform(0.92, 1.08)
        wd = ln * 0.54
        dly = kit.front_at((x, y, z), rng.random(), TECH_FRONT_ORIGIN, TECH_FRONT_RADIUS)
        curv = ground_curvature(x, z, (dx_dir, dy_dir, dz_dir), nrm, ln, wd)

        br = ("knife", "flat2", "flat")[i % 3]
        kit.add_layered_stroke(
            solid,
            under=(i % 3 == 0),
            top=False,
            under_scale=1.36,
            under_brush="flat2",
            bed_lift=-0.025,
            pos=(x, y, z),
            dir_vec=(dx_dir, dy_dir, dz_dir),
            normal=nrm,
            length=ln,
            width=wd,
            color=col,
            emit=0.01,
            brush=br,
            facing=kit.STROKE_FACING["SURFACE"],
            portal_clip=True,
            bend=(rng.random() - 0.5) * 0.08,
            lift=0.0,
            ao=0.90,
            delay=dly,
            seed=rng.random(),
            curvature=curv,
        )

    # C. Subtle Translucent Ground Glaze Washes
    for i in range(36):
        frac = (i + 0.5) / 36
        rad = 13.5 * math.sqrt(frac)
        ang = i * GOLDEN_ANGLE * 2.0
        x = 0.4 + math.cos(ang) * rad
        z = 0.2 + math.sin(ang) * rad
        y = ground_height(x, z) + 0.06
        col = sample_ground_color(x, z, rng, jitter_amp=0.05)
        wash.append(
            kit.make_stroke(
                pos=(x, y, z),
                dir_vec=(math.cos(0.24), 0.0, math.sin(0.24)),
                normal=ground_normal(x, z),
                length=2.4 + rng.random() * 1.1,
                width=1.4 + rng.random() * 0.7,
                color=col,
                emit=0.08,
                brush="wash",
                pressure=kit.compute_shingle_pressure(1, 1.5, 30000 + i),
                facing=kit.STROKE_FACING["SURFACE"],
                portal_clip=True,
                lift=0.02,
                delay=kit.front_at((x, y, z), rng.random(), TECH_FRONT_ORIGIN, TECH_FRONT_RADIUS),
                seed=rng.random(),
            )
        )

    # D. Raised Inlaid Polar Astrolabe Rings, Curb Rim, Meridians & Scholar Promenade
    # Strict monotonic elevation & pressure tiers so ZERO coplanar Z-fighting ever occurs!
    inlay_rank = 0

    # D1. Carved stone courtyard curb rim (r = 10.95, y + 0.055, emit <= 0.06 for BVH AO!)
    curb_r, curb_segs = 10.95, 112
    curb_len = (2.0 * math.pi * curb_r / curb_segs) * 1.06
    for s in range(curb_segs):
        inlay_rank += 1
        ang = (s / curb_segs) * math.pi * 2.0
        x = 0.4 + math.cos(ang) * curb_r
        z = 0.2 + math.sin(ang) * curb_r
        y = ground_height(x, z) + 0.055
        nrm = ground_normal(x, z)
        tx, tz = -math.sin(ang), math.cos(ang)
        ty = -(tx * nrm[0] + tz * nrm[2]) / max(0.3, nrm[1])
        curv = ground_curvature(x, z, (tx, ty, tz), nrm, curb_len, 0.44)
        solid.append(
            kit.make_stroke(
                pos=(x, y, z),
                dir_vec=(tx, ty, tz),
                normal=nrm,
                length=curb_len,
                width=0.44,
                color="#78533a" if s % 2 == 0 else "#8a6246",
                emit=0.04,
                brush="knife" if s % 2 == 0 else "knife2",
                pressure=kit.compute_shingle_pressure(1, 0.44, 40000 + inlay_rank, extra_bias=0.55),
                facing=kit.STROKE_FACING["SURFACE"],
                solid=True,
                portal_clip=True,
                lift=0.0,
                delay=kit.front_at((x, y, z), rng.random(), TECH_FRONT_ORIGIN, TECH_FRONT_RADIUS),
                seed=rng.random(),
                curvature=curv,
            )
        )

    # D2. Static Scholar Promenade stone tiles (moved into `solid` so they never bob through the floor!)
    for step_i, sz in enumerate([9.6, 8.0, 6.4, 4.8, 3.2]):
        sy = ground_height(0.4, sz) + 0.058
        for tile_i, dx in enumerate((-0.88, 0.0, 0.88)):
            inlay_rank += 1
            tx_pos = 0.4 + dx
            nrm = ground_normal(tx_pos, sz)
            ty_pos = ground_height(tx_pos, sz) + 0.058
            solid.append(
                kit.make_stroke(
                    pos=(tx_pos, ty_pos, sz),
                    dir_vec=(1.0, 0.0, 0.0),
                    normal=nrm,
                    length=0.80,
                    width=0.58,
                    color="#d98e4c" if (step_i + tile_i) % 2 == 0 else "#4a7380",
                    emit=0.06,
                    brush="knife" if tile_i != 1 else "knife2",
                    pressure=kit.compute_shingle_pressure(1, 0.58, 41000 + inlay_rank, extra_bias=0.62),
                    facing=kit.STROKE_FACING["SURFACE"],
                    solid=True,
                    portal_clip=True,
                    lift=0.0,
                    delay=kit.front_at((tx_pos, ty_pos, sz), rng.random(), TECH_FRONT_ORIGIN, TECH_FRONT_RADIUS),
                    seed=rng.random(),
                )
            )
        # Flanking luminous cyan/gold guide dashes along the static promenade edges
        for side_s, scol in [(-1.62, "#4be6d2"), (1.62, "#ffbf62")]:
            inlay_rank += 1
            gx = 0.4 + side_s
            gy = ground_height(gx, sz) + 0.095
            solid.append(
                kit.make_stroke(
                    pos=(gx, gy, sz),
                    dir_vec=(0.0, 0.0, 1.0),
                    normal=ground_normal(gx, sz),
                    length=0.86,
                    width=0.11,
                    color=scol,
                    emit=0.88,
                    unlit=True,
                    brush="liner",
                    pressure=kit.compute_shingle_pressure(2, 0.11, 41500 + inlay_rank, extra_bias=1.35),
                    facing=kit.STROKE_FACING["SURFACE"],
                    portal_clip=True,
                    lift=0.018,
                    delay=kit.front_at((gx, gy, sz), rng.random(), TECH_FRONT_ORIGIN, TECH_FRONT_RADIUS),
                    seed=rng.random(),
                )
            )

    # D3. Concentric Luminous Polar Astrolabe Rings (y + 0.085, distinct per-ring pressure bias)
    ring_specs = [
        (2.3, 42, "#6ee8dc", 0.44 * astrolabe_boost, 0.15, kit.STROKE_BODY["STANDARD"]),
        (4.6, 68, "#f5b258", 0.42 * astrolabe_boost, 0.17, kit.STROKE_BODY["GOLD_LEAF"]),
        (7.4, 96, "#3fd4c2", 0.38 * astrolabe_boost, 0.17, kit.STROKE_BODY["STANDARD"]),
        (10.3, 124, "#e89848", 0.34 * astrolabe_boost, 0.19, kit.STROKE_BODY["GOLD_LEAF"]),
    ]
    for r_idx, (rad, segs_r, col_hex, emit_val, wid_val, body_mode) in enumerate(ring_specs):
        circ = 2.0 * math.pi * rad
        seg_len = (circ / segs_r) * 1.06
        for s in range(segs_r):
            inlay_rank += 1
            ang = (s / segs_r) * math.pi * 2.0
            x = 0.4 + math.cos(ang) * rad
            z = 0.2 + math.sin(ang) * rad
            y = ground_height(x, z) + 0.085
            nrm = ground_normal(x, z)
            tx, tz = -math.sin(ang), math.cos(ang)
            ty = -(tx * nrm[0] + tz * nrm[2]) / max(0.3, nrm[1])
            solid.append(
                kit.make_stroke(
                    pos=(x, y, z),
                    dir_vec=(tx, ty, tz),
                    normal=nrm,
                    length=seg_len,
                    width=wid_val,
                    color=col_hex,
                    emit=emit_val,
                    brush="liner",
                    pressure=kit.compute_shingle_pressure(1, wid_val, 42000 + inlay_rank, extra_bias=0.80 + r_idx * 0.22),
                    facing=kit.STROKE_FACING["SURFACE"],
                    body=body_mode,
                    portal_clip=True,
                    lift=0.015,
                    delay=kit.front_at((x, y, z), rng.random(), TECH_FRONT_ORIGIN, TECH_FRONT_RADIUS),
                    seed=rng.random(),
                )
            )

    # D4. Radial Polar Meridian Lines & Degree Graduations (y + 0.110 -> cleanly above concentric rings!)
    for deg in range(0, 360, 10):
        ang = math.radians(deg)
        ca, sa = math.cos(ang), math.sin(ang)
        if deg % 45 == 0:
            is_cardinal = (deg % 90 == 0)
            for step in range(11):
                inlay_rank += 1
                r_mid = 2.50 + step * 0.76
                x = 0.4 + ca * r_mid
                z = 0.2 + sa * r_mid
                y = ground_height(x, z) + 0.110
                nrm = ground_normal(x, z)
                dy = -(ca * nrm[0] + sa * nrm[2]) / max(0.3, nrm[1])
                wid = 0.15 if is_cardinal else 0.12
                solid.append(
                    kit.make_stroke(
                        pos=(x, y, z),
                        dir_vec=(ca, dy, sa),
                        normal=nrm,
                        length=0.72,
                        width=wid,
                        color="#ffbe64" if is_cardinal else "#48d8c6",
                        emit=(0.42 if is_cardinal else 0.32) * astrolabe_boost,
                        brush="liner",
                        pressure=kit.compute_shingle_pressure(2, wid, 44000 + inlay_rank, extra_bias=1.60),
                        facing=kit.STROKE_FACING["SURFACE"],
                        body=kit.STROKE_BODY["GOLD_LEAF"] if is_cardinal else kit.STROKE_BODY["STANDARD"],
                        portal_clip=True,
                        lift=0.020,
                        delay=kit.front_at((x, y, z), rng.random(), TECH_FRONT_ORIGIN, TECH_FRONT_RADIUS),
                        seed=rng.random(),
                    )
                )
        else:
            for r_tick in (4.6, 7.4, 10.3):
                inlay_rank += 1
                x = 0.4 + ca * r_tick
                z = 0.2 + sa * r_tick
                y = ground_height(x, z) + 0.110
                nrm = ground_normal(x, z)
                dy = -(ca * nrm[0] + sa * nrm[2]) / max(0.3, nrm[1])
                solid.append(
                    kit.make_stroke(
                        pos=(x, y, z),
                        dir_vec=(ca, dy, sa),
                        normal=nrm,
                        length=0.46,
                        width=0.10,
                        color="#f0a24c" if r_tick != 7.4 else "#4ad4c4",
                        emit=0.30 * astrolabe_boost,
                        brush="liner",
                        pressure=kit.compute_shingle_pressure(2, 0.10, 45000 + inlay_rank, extra_bias=1.75),
                        facing=kit.STROKE_FACING["SURFACE"],
                        portal_clip=True,
                        lift=0.020,
                        delay=kit.front_at((x, y, z), rng.random(), TECH_FRONT_ORIGIN, TECH_FRONT_RADIUS),
                        seed=rng.random(),
                    )
                )


# ---------------------------------------------------------------------------
# STAGE 2A: Hero Crystal Portal, Plinth Dais & Sunset Horizon
# ---------------------------------------------------------------------------
def build_hero_portal_and_horizon(
    guide_col,
    solid: list,
    wash: list,
    glow: list,
    rng: random.Random,
):
    # Stepped Carved-Basalt Portal Dais / Plinth anchoring the Hero Portal flush to the courtyard
    bm_plinth = bmesh.new()
    p_rot = (0.0, TECH_HERO_PORTAL_ROT[1], 0.0)
    base_y = ground_height(0.4, 0.2)
    add_box_to_bmesh(bm_plinth, (7.8, 0.34, 2.5), make_trs_3js((0.4, base_y + 0.14, 0.2), p_rot))
    add_box_to_bmesh(bm_plinth, (6.9, 0.30, 1.85), make_trs_3js((0.4, base_y + 0.42, 0.2), p_rot))
    for px in (-2.95, 2.95):
        off = Euler(p_rot, "XYZ").to_matrix() @ Vector((px, 0.0, 0.0))
        add_box_to_bmesh(bm_plinth, (1.18, 1.15, 1.28), make_trs_3js((0.4 + off.x, base_y + 0.72, 0.2 + off.z), p_rot))
    plinth_obj = finish_guide_bmesh("Guide_HeroPortalPlinth", bm_plinth, guide_col)

    kit.sample_mesh_to_strokes(
        plinth_obj,
        solid,
        count=780,
        color_fn=lambda p, n, r: (
            ("#eb9448", 0.04)
            if (n[0] * 0.6 - n[2] * 0.6 > 0.25 and r.random() < 0.62)
            else (("#486472", 0.02) if r.random() > 0.45 else ("#6b594e", 0.02))
        ),
        brushes=("knife", "knife2", "flat", "flat2"),
        length_range=(0.26, 0.52),
        width_ratio=0.48,
        flow="strata",
        under=True,
        top=True,
        under_scale=1.24,
        top_scale=0.52,
        bed_ratio=0.62,
        top_ratio=0.24,
        lift=0.0,
        dir_jitter=0.12,
        front_origin=TECH_FRONT_ORIGIN,
        front_radius=TECH_FRONT_RADIUS,
        seed=2410,
    )

    # Outer Carved Basalt-Sandstone Portal Casing + Capstone Crown
    portal_casing = create_portal_frame_proxy(
        guide_col, "Guide_HeroPortalCasing", 6.35, 9.9, 0.50, 0.76, TECH_HERO_PORTAL_POS, TECH_HERO_PORTAL_ROT
    )
    bm_crown = bmesh.new()
    crown_m = make_trs_3js(TECH_HERO_PORTAL_POS, TECH_HERO_PORTAL_ROT)
    add_box_to_bmesh(bm_crown, (7.15, 0.44, 1.02), crown_m @ Matrix.Translation(Vector((0.0, 5.12, 0.0))))
    add_box_to_bmesh(bm_crown, (1.45, 0.78, 1.14), crown_m @ Matrix.Translation(Vector((0.0, 5.26, 0.0))))
    crown_obj = finish_guide_bmesh("Guide_HeroPortalCrown", bm_crown, guide_col)

    def portal_casing_color(pos_t, n_t, r):
        low_warm = 1.0 - smoothstep(0.0, 5.4, pos_t[1])
        right_bezel = smoothstep(-0.2, 3.3, pos_t[0])
        if (low_warm > 0.44 or right_bezel > 0.56) and r.random() < 0.66:
            return ("#f09648" if r.random() > 0.45 else "#cf6e32"), 0.05
        if n_t[0] < -0.25 and pos_t[1] > 3.2 and r.random() < 0.60:
            return "#4ad4c6", 0.06
        return ("#3d5866" if r.random() > 0.5 else "#526d7a"), 0.02

    kit.sample_mesh_to_strokes(
        portal_casing,
        solid,
        count=1900,
        color_fn=portal_casing_color,
        brushes=("knife", "knife2", "flat", "flat2"),
        length_range=(0.28, 0.56),
        width_ratio=0.46,
        flow="upward",
        under=True,
        top=True,
        under_scale=1.24,
        top_scale=0.52,
        bed_ratio=0.64,
        top_ratio=0.28,
        lift=0.0,
        dir_jitter=0.12,
        front_origin=TECH_FRONT_ORIGIN,
        front_radius=TECH_FRONT_RADIUS,
        seed=2500,
    )
    kit.sample_mesh_to_strokes(
        crown_obj,
        solid,
        count=420,
        color_fn=lambda p, n, r: ("#f2a64c", 0.07) if r.random() < 0.45 else ("#283c46", 0.02),
        brushes=("knife", "knife2", "flat2"),
        length_range=(0.24, 0.48),
        width_ratio=0.44,
        flow="strata",
        under=True,
        top=True,
        under_scale=1.22,
        top_scale=0.52,
        bed_ratio=0.60,
        top_ratio=0.26,
        lift=0.0,
        dir_jitter=0.12,
        body=kit.STROKE_BODY["GOLD_LEAF"],
        front_origin=TECH_FRONT_ORIGIN,
        front_radius=TECH_FRONT_RADIUS,
        seed=2560,
    )

    # Inner Gold-Leaf & Smoked-Quartz Bevel Liner (luminous emit=0.56 -> skipped by BVH AO)
    portal_bevel = create_portal_frame_proxy(
        guide_col, "Guide_HeroPortalBevel", 5.38, 8.95, 0.17, 0.58, TECH_HERO_PORTAL_POS, TECH_HERO_PORTAL_ROT
    )
    kit.sample_mesh_to_strokes(
        portal_bevel,
        solid,
        count=680,
        color_fn=lambda p, n, r: ("#ffd47e" if r.random() > 0.4 else "#f29e44") if (p[1] < 5.2 or p[0] > 0.8) else "#74f0e4",
        brushes=("liner", "knife", "flat2"),
        length_range=(0.24, 0.48),
        width_ratio=0.34,
        flow="upward",
        under=True,
        top=False,
        under_scale=1.18,
        bed_ratio=0.45,
        emit=0.56,
        lift=0.0,
        dir_jitter=0.10,
        body=kit.STROKE_BODY["GOLD_LEAF"],
        front_origin=TECH_FRONT_ORIGIN,
        front_radius=TECH_FRONT_RADIUS,
        seed=2650,
    )

    # Inner Portal Optical Window Washes
    rot_m = Euler(TECH_HERO_PORTAL_ROT, "XYZ").to_matrix()
    win_n = rot_m @ Vector((0.0, 0.0, 1.0))
    win_d = rot_m @ Vector((1.0, 0.0, 0.0))
    for i in range(72):
        ux = (rng.random() - 0.5) * 4.6
        uy = (rng.random() - 0.5) * 8.1
        wp = Vector(TECH_HERO_PORTAL_POS) + rot_m @ Vector((ux, uy, (rng.random() - 0.5) * 0.12))
        warm_prox = math.exp(-((ux - 0.9) ** 2 * 0.25 + (uy + 2.4) ** 2 * 0.14))
        col = ("#ffa44a" if rng.random() > 0.45 else "#e06e28") if warm_prox > 0.32 else ("#4ec9c4" if rng.random() > 0.45 else "#2c8a8e")
        wd = 0.58 + rng.random() * 0.65
        wash.append(
            kit.make_stroke(
                pos=(wp.x, wp.y, wp.z),
                dir_vec=(win_d.x, win_d.y + (rng.random() - 0.5) * 0.35, win_d.z),
                normal=(win_n.x, win_n.y, win_n.z),
                length=0.95 + rng.random() * 1.05,
                width=wd,
                color=col,
                emit=0.34 + warm_prox * 0.46,
                brush="wash" if i % 2 == 0 else "fan",
                pressure=kit.compute_shingle_pressure(1, wd, 31000 + i),
                facing=kit.STROKE_FACING["SURFACE"],
                motion=kit.STROKE_MOTION["SWIRL"],
                portal_clip=True,
                sway=0.22,
                delay=kit.front_at((wp.x, wp.y, wp.z), rng.random(), TECH_FRONT_ORIGIN, TECH_FRONT_RADIUS),
                seed=rng.random(),
            )
        )

    # Low-Horizon Sunset Disc + Concentric Solar Halos + Sweeping Horizon Atmospheric Washes
    glow.append(
        kit.make_stroke(
            pos=TECH_HORIZON_SUN_POS,
            dir_vec=(1.0, 0.0, 0.0),
            normal=(0.0, 0.0, 1.0),
            length=7.4,
            width=7.4,
            color="#ffbe68",
            emit=1.45,
            brush="dab",
            facing=kit.STROKE_FACING["BILLBOARD"],
            unlit=True,
            body=kit.STROKE_BODY["GOLD_LEAF"],
            portal_clip=True,
            delay=0.12,
            seed=0.15,
        )
    )
    kit.add_halo_ring(glow, TECH_HORIZON_SUN_POS, radius=5.6, count=32, color="#ff9242", emit=1.02, brush="liner", width=0.46, arc_fill=0.72, body=kit.STROKE_BODY["GOLD_LEAF"], rng=rng)
    kit.add_halo_ring(glow, TECH_HORIZON_SUN_POS, radius=9.2, count=42, color="#e05824", emit=0.58, brush="liner", width=0.56, arc_fill=0.68, speed=-0.05, rng=rng)

    for i in range(48):
        hx = -25.0 + (i / 47) * 50.0 + (rng.random() - 0.5) * 2.2
        hy = 1.6 + rng.random() * 6.2
        hz = -17.0 - rng.random() * 6.5
        warm_t = smoothstep(-5.0, 17.0, hx)
        col = ("#e8782c" if rng.random() > 0.45 else "#c44a1c") if warm_t > 0.52 else ("#24585c" if rng.random() > 0.5 else "#163d44")
        wash.append(
            kit.make_stroke(
                pos=(hx, hy, hz),
                dir_vec=(1.0, (rng.random() - 0.5) * 0.14, 0.0),
                normal=(0.0, 0.0, 1.0),
                length=6.2 + rng.random() * 6.8,
                width=1.8 + rng.random() * 2.2,
                color=col,
                emit=0.18 + warm_t * 0.36,
                brush="wash" if i % 2 == 0 else "fan",
                facing=kit.STROKE_FACING["BILLBOARD"],
                motion=kit.STROKE_MOTION["SWIRL"],
                portal_clip=True,
                sway=0.14,
                delay=kit.front_at((hx, hy, hz), rng.random(), TECH_FRONT_ORIGIN, TECH_FRONT_RADIUS),
                seed=rng.random(),
            )
        )

    # Portal threshold warm amber hearth glow
    for i in range(20):
        tx = 0.4 + (rng.random() - 0.5) * 5.6
        ty = 1.0 + rng.random() * 2.1
        tz = -1.1 + (rng.random() - 0.5) * 1.2
        glow.append(
            kit.make_stroke(
                pos=(tx, ty, tz),
                dir_vec=(1.0, 0.12, 0.0),
                normal=(0.0, 0.0, 1.0),
                length=1.9 + rng.random() * 1.6,
                width=0.8 + rng.random() * 0.85,
                color="#ff8e34" if i % 2 == 0 else "#d94c16",
                emit=0.56,
                brush="wash",
                facing=kit.STROKE_FACING["BILLBOARD"],
                unlit=True,
                motion=kit.STROKE_MOTION["SWIRL"],
                portal_clip=True,
                sway=0.22,
                delay=kit.front_at((tx, ty, tz), rng.random(), TECH_FRONT_ORIGIN, TECH_FRONT_RADIUS),
                seed=rng.random(),
            )
        )


# ---------------------------------------------------------------------------
# STAGE 2B: Flanking Architectural Structures (Armillary, Colonnade, Lectern, Steles, Boulders, Bollards, Reeds)
# ---------------------------------------------------------------------------
def build_flanking_architecture(
    guide_col,
    solid: list,
    wash: list,
    glow: list,
    rng: random.Random,
):
    inlay_rank = 0

    # 1. LEFT WING: Sculpted Astronomical Armillary Sphere / Parametric Gyroscope Pedestal
    arm_x, arm_z = -6.2, -1.1
    arm_base_y = ground_height(arm_x, arm_z)

    bm_ped = bmesh.new()
    add_cylinder_to_bmesh(bm_ped, 1.95, 1.72, 0.46, 10, make_trs_3js((arm_x, arm_base_y + 0.23, arm_z)))
    add_cylinder_to_bmesh(bm_ped, 1.38, 1.18, 1.38, 10, make_trs_3js((arm_x, arm_base_y + 1.12, arm_z)))
    add_cylinder_to_bmesh(bm_ped, 1.52, 1.65, 0.34, 10, make_trs_3js((arm_x, arm_base_y + 1.96, arm_z)))
    add_torus_to_bmesh(bm_ped, 2.22, 0.14, 40, 10, make_trs_3js((arm_x, arm_base_y + 4.15, arm_z), (0.0, 0.35, 0.0)))
    ped_obj = finish_guide_bmesh("Guide_ArmillaryPedestal", bm_ped, guide_col)

    kit.sample_mesh_to_strokes(
        ped_obj,
        solid,
        count=960,
        color_fn=lambda p, n, r: (
            ("#ea9448", 0.04)
            if (n[0] > 0.28 and r.random() < 0.62)
            else (("#456474", 0.02) if r.random() > 0.45 else ("#5c7a88", 0.02))
        ),
        brushes=("knife", "knife2", "flat", "flat2"),
        length_range=(0.24, 0.48),
        width_ratio=0.48,
        flow="contour",
        under=True,
        top=True,
        under_scale=1.22,
        top_scale=0.52,
        bed_ratio=0.62,
        top_ratio=0.24,
        lift=0.0,
        dir_jitter=0.14,
        front_origin=TECH_FRONT_ORIGIN,
        front_radius=TECH_FRONT_RADIUS,
        seed=3110,
    )

    # 3 Intersecting Gimbal Rings + Celestial Axis Spindle of the Armillary Sphere
    sphere_c = (arm_x, arm_base_y + 4.15, arm_z)
    bm_gilt_ring = bmesh.new()
    add_torus_to_bmesh(bm_gilt_ring, 1.86, 0.12, 42, 10, make_trs_3js(sphere_c, (0.62, 0.28, -0.42)))
    add_cylinder_to_bmesh(bm_gilt_ring, 0.07, 0.07, 4.65, 10, make_trs_3js(sphere_c, (0.32, 0.15, -0.48)))
    gilt_ring_obj = finish_guide_bmesh("Guide_ArmillaryGiltRing", bm_gilt_ring, guide_col)

    kit.sample_mesh_to_strokes(
        gilt_ring_obj,
        solid,
        count=580,
        color_fn=lambda p, n, r: "#ffd884" if r.random() > 0.45 else "#f09c3e",
        brushes=("liner", "knife", "flat2"),
        length_range=(0.20, 0.42),
        width_ratio=0.36,
        flow="contour",
        under=True,
        top=False,
        under_scale=1.18,
        bed_ratio=0.45,
        emit=0.48,
        lift=0.0,
        dir_jitter=0.10,
        body=kit.STROKE_BODY["GOLD_LEAF"],
        front_origin=TECH_FRONT_ORIGIN,
        front_radius=TECH_FRONT_RADIUS,
        seed=3150,
    )

    bm_cyan_ring = bmesh.new()
    add_torus_to_bmesh(bm_cyan_ring, 1.48, 0.105, 38, 10, make_trs_3js(sphere_c, (-0.72, -0.34, 0.52)))
    add_torus_to_bmesh(bm_cyan_ring, 1.05, 0.085, 32, 10, make_trs_3js(sphere_c, (0.18, 0.85, 0.64)))
    cyan_ring_obj = finish_guide_bmesh("Guide_ArmillaryCyanRing", bm_cyan_ring, guide_col)

    kit.sample_mesh_to_strokes(
        cyan_ring_obj,
        solid,
        count=520,
        color_fn=lambda p, n, r: "#96faf0" if r.random() > 0.5 else "#3cc8b4",
        brushes=("liner", "round", "round2"),
        length_range=(0.18, 0.38),
        width_ratio=0.36,
        flow="contour",
        under=True,
        top=False,
        under_scale=1.18,
        bed_ratio=0.45,
        emit=0.65,
        lift=0.0,
        dir_jitter=0.10,
        front_origin=TECH_FRONT_ORIGIN,
        front_radius=TECH_FRONT_RADIUS,
        seed=3180,
    )

    # Radiant Armillary Core Sun/Planetoid + Halo
    glow.append(
        kit.make_stroke(
            pos=sphere_c,
            dir_vec=(1.0, 0.0, 0.0),
            normal=(0.0, 0.0, 1.0),
            length=1.15,
            width=1.15,
            color="#98fff2",
            emit=1.35,
            brush="dab",
            facing=kit.STROKE_FACING["BILLBOARD"],
            unlit=True,
            portal_clip=True,
            delay=0.18,
            seed=rng.random(),
        )
    )
    kit.add_halo_ring(glow, sphere_c, radius=0.82, count=12, color="#ffd078", emit=0.92, brush="liner", width=0.16, body=kit.STROKE_BODY["GOLD_LEAF"], rng=rng)

    # 2. LEFT PERIMETER: Stepped Colonnade Ruin Pillars + Carved Architrave Lintel
    left_pillars = [
        (-9.4, -4.6, 4.4, 0.28),
        (-10.2, -1.2, 5.7, 0.08),
        (-9.1, 2.2, 3.5, -0.22),
    ]
    bm_col = bmesh.new()
    for px, pz, ph, pyaw in left_pillars:
        py = ground_height(px, pz)
        add_box_to_bmesh(bm_col, (1.36, 0.42, 1.36), make_trs_3js((px, py + 0.21, pz), (0.0, pyaw, 0.0)))
        add_box_to_bmesh(bm_col, (0.94, ph, 0.94), make_trs_3js((px, py + 0.42 + ph * 0.5, pz), (0.0, pyaw, 0.0)))
        add_box_to_bmesh(bm_col, (1.28, 0.36, 1.28), make_trs_3js((px, py + 0.42 + ph + 0.18, pz), (0.0, pyaw, 0.0)))
    p0y = ground_height(-9.4, -4.6) + 4.8
    p1y = ground_height(-10.2, -1.2) + 5.9
    mid_lintel = ((-9.4 - 10.2) * 0.5, (p0y + p1y) * 0.5, (-4.6 - 1.2) * 0.5)
    add_box_to_bmesh(bm_col, (0.88, 0.62, 4.1), make_trs_3js(mid_lintel, (-0.28, -0.22, 0.0)))
    colonnade_obj = finish_guide_bmesh("Guide_LeftColonnade", bm_col, guide_col)

    kit.sample_mesh_to_strokes(
        colonnade_obj,
        solid,
        count=1550,
        color_fn=lambda p, n, r: (
            ("#e89246", 0.04)
            if (n[0] > 0.30 and r.random() < 0.62)
            else (("#40606e", 0.02) if r.random() > 0.45 else ("#567885", 0.02))
        ),
        brushes=("knife", "knife2", "flat", "flat2"),
        length_range=(0.26, 0.54),
        width_ratio=0.48,
        flow="upward",
        under=True,
        top=True,
        under_scale=1.22,
        top_scale=0.52,
        bed_ratio=0.62,
        top_ratio=0.26,
        lift=0.0,
        dir_jitter=0.12,
        front_origin=TECH_FRONT_ORIGIN,
        front_radius=TECH_FRONT_RADIUS,
        seed=3250,
    )
    # Inlaid luminous cyan flutes accurately aligned to each rotated pillar's inward +X face
    for px, pz, ph, pyaw in left_pillars:
        py = ground_height(px, pz) + 0.62
        rot_p = Euler((0.0, pyaw, 0.0), "XYZ").to_matrix()
        face_n = rot_p @ Vector((1.0, 0.0, 0.0))
        steps = max(4, int(ph / 0.62))
        for s in range(steps):
            inlay_rank += 1
            fy = py + s * 0.60
            if fy > ground_height(px, pz) + ph + 0.15:
                break
            fp = Vector((px, fy, pz)) + face_n * 0.505
            solid.append(
                kit.make_stroke(
                    pos=(fp.x, fp.y, fp.z),
                    dir_vec=(0.0, 1.0, 0.0),
                    normal=(face_n.x, face_n.y, face_n.z),
                    length=0.54,
                    width=0.11,
                    color="#48d8c6",
                    emit=0.52,
                    unlit=True,
                    brush="liner",
                    pressure=kit.compute_shingle_pressure(2, 0.11, 46000 + inlay_rank, extra_bias=0.75),
                    facing=kit.STROKE_FACING["SURFACE"],
                    portal_clip=True,
                    lift=0.032,
                    delay=kit.front_at((fp.x, fp.y, fp.z), rng.random(), TECH_FRONT_ORIGIN, TECH_FRONT_RADIUS),
                    seed=rng.random(),
                )
            )

    # 3. RIGHT WING: Chiseled Developer Lectern / Monolith Workstation
    lec_x, lec_z = 6.8, -0.9
    lec_y = ground_height(lec_x, lec_z)
    lec_yaw = -0.46

    bm_lec = bmesh.new()
    add_box_to_bmesh(bm_lec, (2.75, 0.36, 1.95), make_trs_3js((lec_x, lec_y + 0.18, lec_z), (0.0, lec_yaw, 0.0)))
    add_box_to_bmesh(bm_lec, (2.15, 1.85, 1.28), make_trs_3js((lec_x, lec_y + 1.22, lec_z), (0.0, lec_yaw, 0.0)))
    desk_m = make_trs_3js((lec_x, lec_y + 2.24, lec_z), (0.48, lec_yaw, 0.0))
    add_box_to_bmesh(bm_lec, (2.65, 0.24, 1.72), desk_m)
    lectern_obj = finish_guide_bmesh("Guide_DeveloperLectern", bm_lec, guide_col)

    kit.sample_mesh_to_strokes(
        lectern_obj,
        solid,
        count=1150,
        color_fn=lambda p, n, r: (
            ("#f09648", 0.04)
            if (n[0] * 0.5 - n[2] * 0.6 > 0.22 and r.random() < 0.64)
            else (("#425f6e", 0.02) if r.random() > 0.45 else ("#5c6c75", 0.02))
        ),
        brushes=("knife", "knife2", "flat", "flat2"),
        length_range=(0.24, 0.48),
        width_ratio=0.48,
        flow="strata",
        under=True,
        top=True,
        under_scale=1.22,
        top_scale=0.52,
        bed_ratio=0.62,
        top_ratio=0.26,
        lift=0.0,
        dir_jitter=0.12,
        front_origin=TECH_FRONT_ORIGIN,
        front_radius=TECH_FRONT_RADIUS,
        seed=3350,
    )

    # Tactile illuminated syntax / key-matrix rows inlaid cleanly above the slanted Developer Lectern top
    desk_rot = Euler((0.48, lec_yaw, 0.0), "XYZ").to_matrix()
    desk_n = desk_rot @ Vector((0.0, 1.0, 0.0))
    desk_right = desk_rot @ Vector((1.0, 0.0, 0.0))
    for row_i in range(4):
        rz_loc = -0.52 + row_i * 0.34
        for col_i in range(5):
            inlay_rank += 1
            rx_loc = -0.92 + col_i * 0.46
            kp = Vector((lec_x, lec_y + 2.24, lec_z)) + desk_rot @ Vector((rx_loc, 0.148, rz_loc))
            k_col = "#ffd074" if (row_i == 0 or col_i == 0) else ("#48e0cc" if (col_i + row_i) % 2 == 0 else "#ff8e48")
            solid.append(
                kit.make_stroke(
                    pos=(kp.x, kp.y, kp.z),
                    dir_vec=(desk_right.x, desk_right.y, desk_right.z),
                    normal=(desk_n.x, desk_n.y, desk_n.z),
                    length=0.34,
                    width=0.13,
                    color=k_col,
                    emit=0.72,
                    unlit=True,
                    brush="liner",
                    pressure=kit.compute_shingle_pressure(2, 0.13, 47000 + inlay_rank, extra_bias=0.80),
                    facing=kit.STROKE_FACING["SURFACE"],
                    body=kit.STROKE_BODY["GOLD_LEAF"] if row_i == 0 else kit.STROKE_BODY["STANDARD"],
                    portal_clip=True,
                    lift=0.032,
                    delay=kit.front_at((kp.x, kp.y, kp.z), rng.random(), TECH_FRONT_ORIGIN, TECH_FRONT_RADIUS),
                    seed=rng.random(),
                )
            )

    # 4. RIGHT PERIMETER: Tiered Syntax Tablets & Carved Basalt Monolith Steles
    right_steles = [
        (9.6, -4.4, 1.65, 4.8, 0.46, -0.32),
        (10.6, -0.9, 1.95, 6.1, 0.52, -0.14),
        (9.4, 2.3, 1.55, 3.8, 0.44, 0.24),
    ]
    bm_steles = bmesh.new()
    for sx, sz, sw, sh, sd, syaw in right_steles:
        sy = ground_height(sx, sz)
        add_box_to_bmesh(bm_steles, (sw + 0.4, 0.38, sd + 0.4), make_trs_3js((sx, sy + 0.19, sz), (0.0, syaw, 0.0)))
        add_box_to_bmesh(bm_steles, (sw, sh, sd), make_trs_3js((sx, sy + 0.38 + sh * 0.5, sz), (0.0, syaw, 0.02)))
    steles_obj = finish_guide_bmesh("Guide_RightSyntaxSteles", bm_steles, guide_col)

    kit.sample_mesh_to_strokes(
        steles_obj,
        solid,
        count=1500,
        color_fn=lambda p, n, r: (
            ("#f09648", 0.04)
            if (n[0] * 0.3 - n[2] * 0.7 > 0.18 and r.random() < 0.66)
            else (("#435e6c", 0.02) if r.random() > 0.45 else ("#695a52", 0.02))
        ),
        brushes=("knife", "knife2", "flat", "flat2"),
        length_range=(0.26, 0.54),
        width_ratio=0.48,
        flow="upward",
        under=True,
        top=True,
        under_scale=1.22,
        top_scale=0.52,
        bed_ratio=0.62,
        top_ratio=0.26,
        lift=0.0,
        dir_jitter=0.12,
        front_origin=TECH_FRONT_ORIGIN,
        front_radius=TECH_FRONT_RADIUS,
        seed=3450,
    )

    # Etched glowing horizontal code-register lines across the inward faces of the 3 Syntax Steles
    for sx, sz, sw, sh, sd, syaw in right_steles:
        sy_base = ground_height(sx, sz)
        sy = sy_base + 0.95
        s_rot = Euler((0.0, syaw, 0.02), "XYZ").to_matrix()
        in_n = s_rot @ Vector((0.0, 0.0, 1.0))
        in_r = s_rot @ Vector((1.0, 0.0, 0.0))
        n_lines = int(sh * 1.45)
        for li in range(n_lines):
            ly = sy + li * 0.56
            if ly > sy_base + sh + 0.1:
                break
            inlay_rank += 1
            indent = -sw * 0.34 + (li % 3) * 0.16
            line_len = rng.uniform(0.45, sw * 0.66)
            lp = Vector((sx, ly, sz)) + in_n * (sd * 0.5 + 0.036) + in_r * (indent + line_len * 0.3)
            l_col = "#4ce8d6" if li % 3 == 0 else ("#ffb65c" if li % 3 == 1 else "#d8f8f2")
            solid.append(
                kit.make_stroke(
                    pos=(lp.x, lp.y, lp.z),
                    dir_vec=(in_r.x, in_r.y, in_r.z),
                    normal=(in_n.x, in_n.y, in_n.z),
                    length=line_len,
                    width=0.10,
                    color=l_col,
                    emit=0.62,
                    unlit=True,
                    brush="liner",
                    pressure=kit.compute_shingle_pressure(2, 0.10, 48000 + inlay_rank, extra_bias=0.78),
                    facing=kit.STROKE_FACING["SURFACE"],
                    portal_clip=True,
                    lift=0.032,
                    delay=kit.front_at((lp.x, lp.y, lp.z), rng.random(), TECH_FRONT_ORIGIN, TECH_FRONT_RADIUS),
                    seed=rng.random(),
                )
            )

    # 5. Recessed Far-Background Architectural Monument Frames (solid-core brushes only — ZERO dryFlat!)
    for idx, (fx, fy, fz, fw, fh, fyaw) in enumerate([
        (-13.8, 3.1, -13.2, 3.8, 6.0, 0.34),
        (13.4, 2.8, -11.6, 3.5, 5.4, -0.38),
    ]):
        f_obj = create_portal_frame_proxy(
            guide_col, f"Guide_FarStele_{idx}", fw, fh, 0.32, 0.48, (fx, fy, fz), (0.02, fyaw, 0.04 if idx == 0 else -0.04)
        )
        kit.sample_mesh_to_strokes(
            f_obj,
            solid,
            count=420,
            color_fn=lambda p, n, r, ii=idx: (
                (("#284b52", 0.01) if r.random() > 0.5 else ("#1c363e", 0.01))
                if ii == 0
                else (("#6c442c", 0.02) if r.random() > 0.45 else ("#343b40", 0.01))
            ),
            brushes=("knife", "flat2", "flat"),
            length_range=(0.28, 0.58),
            width_ratio=0.46,
            flow="upward",
            under=True,
            top=False,
            under_scale=1.24,
            bed_ratio=0.50,
            lift=0.0,
            dir_jitter=0.14,
            front_origin=TECH_FRONT_ORIGIN,
            front_radius=TECH_FRONT_RADIUS,
            seed=3550 + idx * 70,
        )

    # 6. 10 Real World-Space Perimeter Sandstone-Basalt Boulders (each stays in world space for real BVH AO!)
    boulder_specs = [
        (-11.8, 4.6, (1.85, 0.95, 1.45), 0.6),
        (-7.8, 6.8, (1.35, 0.72, 1.12), 1.9),
        (8.2, 6.6, (1.52, 0.82, 1.25), 2.4),
        (12.4, 4.2, (1.75, 0.92, 1.42), 0.9),
        (-14.2, -3.6, (1.95, 0.96, 1.55), 2.1),
        (14.8, -3.8, (1.85, 0.90, 1.48), 1.6),
        (-12.2, -8.5, (1.65, 0.85, 1.32), 0.4),
        (11.6, -8.2, (1.58, 0.82, 1.28), 2.7),
        (-4.8, 9.8, (1.08, 0.56, 0.92), 1.2),
        (5.6, 9.6, (1.14, 0.58, 0.96), 2.0),
    ]
    for bi, (bx, bz, bscl, byaw) in enumerate(boulder_specs):
        by = ground_height(bx, bz) - 0.14
        b_obj = create_chiseled_boulder_world_proxy(
            guide_col,
            f"Proxy_Tech_Boulder_{bi}",
            pos_3js=(bx, by, bz),
            scale_3js=bscl,
            yaw=byaw,
            radius=1.0,
            flatten_y=0.62,
            seed_val=77 + bi * 13,
        )
        kit.sample_mesh_to_strokes(
            b_obj,
            solid,
            count=135,
            color_fn=lambda p, n, r: (
                (("#dc7b36", 0.03) if r.random() > 0.45 else ("#a85226", 0.02))
                if (n[0] * 0.58 - n[2] * 0.72 > 0.32 and r.random() < 0.72)
                else (("#233038", 0.01) if r.random() > 0.5 else ("#382e2a", 0.01))
            ),
            brushes=("knife", "knife2", "flat2"),
            length_range=(0.28, 0.56),
            width_ratio=0.50,
            flow="contour",
            under=True,
            top=False,
            under_scale=1.24,
            bed_ratio=0.62,
            lift=0.0,
            dir_jitter=0.16,
            front_origin=TECH_FRONT_ORIGIN,
            front_radius=TECH_FRONT_RADIUS,
            seed=3700 + bi * 29,
        )

    # 7. 2 Foreground Courtyard Stone Lantern Bollards (in `solid` so they stay grounded & cast BVH AO!)
    for b_idx, (bx, bz, bcol) in enumerate([(-6.8, 5.8, "#54f0dc"), (7.2, 5.6, "#ffc262")]):
        by = ground_height(bx, bz)
        bm_bol = bmesh.new()
        add_box_to_bmesh(bm_bol, (1.15, 0.36, 1.15), make_trs_3js((bx, by + 0.18, bz)))
        add_box_to_bmesh(bm_bol, (0.76, 1.65, 0.76), make_trs_3js((bx, by + 1.18, bz)))
        bol_obj = finish_guide_bmesh(f"Guide_FrontBollard_{b_idx}", bm_bol, guide_col)
        kit.sample_mesh_to_strokes(
            bol_obj,
            solid,
            count=260,
            color_fn=lambda p, n, r: ("#f09c50", 0.04) if n[1] > 0.45 else ("#4e6d7d", 0.02),
            brushes=("knife", "knife2", "flat", "flat2"),
            length_range=(0.20, 0.42),
            width_ratio=0.48,
            flow="upward",
            under=True,
            top=True,
            under_scale=1.20,
            top_scale=0.52,
            bed_ratio=0.60,
            top_ratio=0.22,
            lift=0.0,
            dir_jitter=0.12,
            front_origin=TECH_FRONT_ORIGIN,
            front_radius=TECH_FRONT_RADIUS,
            seed=7820 + b_idx * 31,
        )
        glow.append(
            kit.make_stroke(
                pos=(bx, by + 2.38, bz),
                dir_vec=(0.0, 1.0, 0.0),
                normal=(0.0, 0.0, 1.0),
                length=0.68,
                width=0.68,
                color=bcol,
                emit=1.40,
                brush="dab",
                facing=kit.STROKE_FACING["BILLBOARD"],
                unlit=True,
                portal_clip=True,
                delay=0.32,
                seed=rng.random(),
            )
        )

    # 8. Framing Clumped Backlit Painted Reeds (finer blades framing portal footings & wing pedestals)
    reed_clusters = [
        (-3.6, 1.2, 1.35, 115),
        (4.2, 1.1, 1.35, 115),
        (-7.8, 1.2, 1.65, 105),
        (8.4, 1.3, 1.65, 105),
        (-8.6, -3.2, 1.55, 85),
        (8.8, -3.0, 1.55, 85),
        (-0.8, -1.8, 1.45, 90),
        (1.6, -1.8, 1.45, 90),
    ]
    for cx, cz, crad, r_cnt in reed_clusters:
        for _ in range(r_cnt):
            ang = rng.random() * math.pi * 2.0
            rr = (rng.random() ** 0.72) * crad
            rx = cx + math.cos(ang) * rr
            rz = cz + math.sin(ang) * rr
            if abs(rx - 0.4) < 2.6 and rz > 0.6:
                continue
            ry = ground_height(rx, rz) - 0.04
            rh = rng.uniform(0.95, 2.25)
            dist_p = math.hypot((rx - 0.4) * 0.85, rz - 0.2)
            warm_w = min(1.0, math.exp(-(dist_p * dist_p) / 18.0) * 0.85 + smoothstep(1.0, 8.0, rx) * 0.45)
            is_dark = rng.random() < 0.38

            if is_dark:
                col, em = ("#16282a" if rx < 0.0 else "#261914"), 0.0
            elif warm_w > 0.40:
                col = "#ff9234" if rng.random() > 0.45 else "#d9561c"
                em = 0.20 + warm_w * 0.28
            else:
                col, em = ("#2e6a64" if rx < 0.0 else "#7a4022"), 0.05

            lean_a = 0.32 + (rng.random() - 0.5) * 1.0
            lean_m = 0.24 + rng.random() * 0.36
            solid.append(
                kit.make_stroke(
                    pos=(rx, ry + rh * 0.48, rz),
                    dir_vec=(math.cos(lean_a) * lean_m, 1.0, math.sin(lean_a) * lean_m),
                    normal=(0.0, 0.0, 1.0),
                    length=rh,
                    width=0.08 + rng.random() * 0.08,
                    color=col,
                    emit=em,
                    brush="blade",
                    facing=kit.STROKE_FACING["RIBBON"],
                    motion=kit.STROKE_MOTION["WIND"],
                    body=kit.STROKE_BODY["FOLIAGE"],
                    portal_clip=True,
                    bend=0.24 + rng.random() * 0.30,
                    sway=0.50 + rng.random() * 0.48,
                    ao=0.72 if is_dark else 0.96,
                    delay=kit.front_at((rx, ry + rh * 0.5, rz), rng.random(), TECH_FRONT_ORIGIN, TECH_FRONT_RADIUS),
                    seed=rng.random(),
                )
            )


# ---------------------------------------------------------------------------
# STAGE 3: Floating 3D Mathematical Sculptures & Surface-Conforming Terminal Slates
# ---------------------------------------------------------------------------
def add_3d_segment_strokes(
    layer: list,
    p0,
    p1,
    steps: int,
    color,
    width: float = 0.14,
    emit: float = 0.85,
    brush: str = "liner",
    body: int = 0,
    unlit: bool = True,
    rng: random.Random | None = None,
):
    r = rng or random
    v0, v1 = Vector(p0), Vector(p1)
    seg = v1 - v0
    total_len = seg.length
    if total_len < 1e-5:
        return
    tan = seg.normalized()
    step_l = (total_len / max(1, steps)) * 1.20
    for i in range(steps):
        t = (i + 0.5) / steps
        p = v0.lerp(v1, t)
        layer.append(
            kit.make_stroke(
                pos=(p.x, p.y, p.z),
                dir_vec=(tan.x, tan.y, tan.z),
                normal=(0.0, 0.0, 1.0),
                length=step_l,
                width=width,
                color=color,
                emit=emit,
                brush=brush,
                facing=kit.STROKE_FACING["RIBBON"],
                unlit=unlit,
                body=body,
                portal_clip=True,
                delay=kit.front_at((p.x, p.y, p.z), r.random(), TECH_FRONT_ORIGIN, TECH_FRONT_RADIUS),
                seed=r.random(),
            )
        )


def add_sculpted_symbol(
    layer: list,
    center,
    polylines_2d: list[list[tuple[float, float]]],
    scale: float = 1.0,
    yaw: float = 0.0,
    color: str = "#98fff2",
    emit: float = 1.05,
    width: float = 0.15,
    body: int = 0,
    rng: random.Random | None = None,
):
    """Renders 2D normalized symbol polylines [-1..1] as volumetric 3D floating brushstrokes."""
    r = rng or random
    rot = Euler((0.0, yaw, 0.0), "XYZ").to_matrix()
    c_vec = Vector(center)
    for poly in polylines_2d:
        pts_3d = [c_vec + rot @ Vector((px * scale, py * scale, 0.0)) for px, py in poly]
        for i in range(len(pts_3d) - 1):
            seg_l = (pts_3d[i + 1] - pts_3d[i]).length
            n_st = max(2, int(math.ceil(seg_l / 0.18)))
            add_3d_segment_strokes(
                layer, pts_3d[i], pts_3d[i + 1], n_st, color=color, width=width, emit=emit, brush="liner", body=body, unlit=True, rng=r
            )


def build_floating_math_and_code(
    guide_col,
    math_layer: list,
    code_layer: list,
    glow: list,
    wash: list,
    rng: random.Random,
    scale_boost: float = 1.0,
):
    # 1. 5 Braided S-Curve 3D Code Stream Filaments piercing the Hero Crystal Portal (ZERO dryRound!)
    base_stream = [
        Vector((-15.2, 4.95, -4.2)),
        Vector((-10.0, 5.30, -2.9)),
        Vector((-5.0, 5.65, -1.2)),
        Vector((0.4, 5.85, 0.2)),
        Vector((5.6, 5.50, -1.1)),
        Vector((10.6, 5.35, -2.6)),
        Vector((15.6, 5.95, -1.6)),
    ]
    offsets = [(0.0, 0.0, 0.20, 112), (0.34, -0.22, 0.13, 70), (-0.32, 0.22, 0.13, 70), (0.16, 0.26, 0.10, 56), (-0.16, -0.24, 0.10, 56)]
    for ci, (ody, odz, swid, scnt) in enumerate(offsets):
        pts = [
            (
                p.x,
                p.y + ody + math.sin(idx * (1.05 + ci * 0.12)) * 0.16,
                p.z + odz + math.cos(idx * (0.95 + ci * 0.1)) * 0.18,
            )
            for idx, p in enumerate(base_stream)
        ]
        kit.sample_curve_to_strokes(
            pts,
            glow,
            count=scnt,
            palette=["#38ccb8", "#9ef8ec", "#ffa448", "#ffd078", "#48e0cc"],
            brushes="liner" if ci == 0 else "round2",
            length_scale=1.65,
            width=swid,
            jitter_radius=0.04,
            facing=kit.STROKE_FACING["RIBBON"],
            emit=1.18 if ci == 0 else 0.78,
            unlit=True,
            motion=kit.STROKE_MOTION["SWIRL"],
            body=kit.STROKE_BODY["GOLD_LEAF"] if ci == 0 else kit.STROKE_BODY["STANDARD"],
            bend_amp=0.08,
            sway=0.40,
            front_origin=TECH_FRONT_ORIGIN,
            front_radius=TECH_FRONT_RADIUS,
            seed=6100 + ci * 43,
        )

    # 2. Luminous 3D Trefoil Torus Knot (p=2, q=3) Sculpture
    tk_center = Vector((-4.5, 8.35, -1.5))
    tk_scale = 1.15 * scale_boost
    tk_pts = []
    n_tk = 160
    for i in range(n_tk):
        t = (i / n_tk) * math.pi * 2.0
        r = 1.0 + 0.42 * math.cos(3.0 * t)
        x = r * math.cos(2.0 * t) * tk_scale
        y = r * math.sin(2.0 * t) * tk_scale
        z = -0.58 * math.sin(3.0 * t) * tk_scale
        p_rot = Euler((0.25, 0.32, 0.0), "XYZ").to_matrix() @ Vector((x, y, z))
        tk_pts.append((tk_center.x + p_rot.x, tk_center.y + p_rot.y, tk_center.z + p_rot.z))

    kit.sample_curve_to_strokes(
        tk_pts,
        math_layer,
        count=175,
        palette=lambda u, r: "#ffd47e" if (int(u * 6) % 2 == 1 and r.random() < 0.55) else ("#a2fff2" if r.random() > 0.45 else "#3cd4be"),
        brushes=("liner", "round"),
        length_scale=1.55,
        width=0.18 * scale_boost,
        jitter_radius=0.02,
        facing=kit.STROKE_FACING["RIBBON"],
        emit=0.95,
        unlit=True,
        motion=kit.STROKE_MOTION["PULSE"],
        body=kit.STROKE_BODY["GOLD_LEAF"],
        closed=True,
        front_origin=TECH_FRONT_ORIGIN,
        front_radius=TECH_FRONT_RADIUS,
        seed=7100,
    )

    # 3. Genuine 3D Lorenz Attractor Dual-Wing Phase Trajectory (ZERO dryRound!)
    lor_center = Vector((5.3, 8.25, -1.3))
    lx, ly, lz = 0.1, 0.0, 0.0
    dt = 0.0085
    raw_lor = []
    for step in range(920):
        dx = 10.0 * (ly - lx)
        dy = lx * (28.0 - lz) - ly
        dz = lx * ly - (8.0 / 3.0) * lz
        lx += dx * dt
        ly += dy * dt
        lz += dz * dt
        if step >= 140 and step % 3 == 0:
            raw_lor.append((lx, lz - 25.0, ly))

    lor_scale = 0.082 * scale_boost
    lor_rot = Euler((0.14, -0.38, 0.08), "XYZ").to_matrix()
    lor_pts = []
    for rx, ry, rz in raw_lor:
        v = lor_rot @ Vector((rx * lor_scale, ry * lor_scale, rz * lor_scale * 0.75))
        lor_pts.append((lor_center.x + v.x, lor_center.y + v.y, lor_center.z + v.z))

    kit.sample_curve_to_strokes(
        lor_pts,
        math_layer,
        count=210,
        palette=lambda u, r: "#ffae52" if u > 0.52 else ("#98fff2" if r.random() > 0.45 else "#3cc8b4"),
        brushes=("liner", "round2"),
        length_scale=1.48,
        width=0.15 * scale_boost,
        jitter_radius=0.018,
        facing=kit.STROKE_FACING["RIBBON"],
        emit=0.92,
        unlit=True,
        motion=kit.STROKE_MOTION["SWIRL"],
        front_origin=TECH_FRONT_ORIGIN,
        front_radius=TECH_FRONT_RADIUS,
        seed=7200,
    )

    # 4. 3D Fourier / Parametric Double Sine-Cosine Helix + Discrete Nyquist Sample Bars
    helix_a, helix_b = [], []
    n_hx = 54
    for i in range(n_hx):
        u = i / (n_hx - 1)
        ang = lerp(-0.85, 0.85, u)
        bx = 0.4 + math.sin(ang) * 10.5
        bz = -4.2 - math.cos(ang) * 2.2
        by = 8.9 + math.cos(u * math.pi - math.pi * 0.5) * 1.15
        phase = u * math.pi * 5.0
        amp = 0.52 * scale_boost
        pa = (bx, by + math.sin(phase) * amp, bz + math.cos(phase) * amp * 0.65)
        pb = (bx, by - math.sin(phase) * amp, bz - math.cos(phase) * amp * 0.65)
        helix_a.append(pa)
        helix_b.append(pb)
        if i % 3 == 0:
            add_3d_segment_strokes(
                math_layer, pa, pb, steps=3, color="#ffd27a", width=0.09, emit=0.78, brush="liner", body=kit.STROKE_BODY["GOLD_LEAF"], rng=rng
            )

    kit.sample_curve_to_strokes(
        helix_a, math_layer, count=92, palette=["#46e2ce", "#a8fff4"], brushes="liner",
        length_scale=1.40, width=0.13, jitter_radius=0.014, facing=kit.STROKE_FACING["RIBBON"],
        emit=0.88, unlit=True, front_origin=TECH_FRONT_ORIGIN, front_radius=TECH_FRONT_RADIUS, seed=7300,
    )
    kit.sample_curve_to_strokes(
        helix_b, math_layer, count=92, palette=["#ff9a44", "#ffd27e"], brushes="liner",
        length_scale=1.40, width=0.13, jitter_radius=0.014, facing=kit.STROKE_FACING["RIBBON"],
        emit=0.84, unlit=True, body=kit.STROKE_BODY["GOLD_LEAF"], front_origin=TECH_FRONT_ORIGIN, front_radius=TECH_FRONT_RADIUS, seed=7350,
    )

    # 5. Faceted 3D Wireframe-Stroke Polyhedra (Icosahedron left + Dual Octahedron right)
    for p_idx, (p_center, p_rad, sub_type, p_rot_e) in enumerate([
        ((-8.8, 7.5, 0.8), 1.28 * scale_boost, "ICO", (0.3, 0.5, 0.2)),
        ((9.2, 7.6, 1.0), 1.35 * scale_boost, "OCT", (-0.25, -0.45, 0.3)),
    ]):
        bm_poly = bmesh.new()
        if sub_type == "ICO":
            bmesh.ops.create_icosphere(bm_poly, subdivisions=1, radius=p_rad)
        else:
            oct_v = [
                bm_poly.verts.new(Vector((p_rad, 0, 0))),
                bm_poly.verts.new(Vector((-p_rad, 0, 0))),
                bm_poly.verts.new(Vector((0, p_rad, 0))),
                bm_poly.verts.new(Vector((0, -p_rad, 0))),
                bm_poly.verts.new(Vector((0, 0, p_rad * 1.22))),
                bm_poly.verts.new(Vector((0, 0, -p_rad * 1.22))),
            ]
            for top_i in (4, 5):
                for eq0, eq1 in ((0, 2), (2, 1), (1, 3), (3, 0)):
                    bm_poly.faces.new((oct_v[top_i], oct_v[eq0], oct_v[eq1]))

        rot_p = Euler(p_rot_e, "XYZ").to_matrix()
        c_p = Vector(p_center)
        verts_3js = [c_p + rot_p @ Vector((v.co.x, v.co.z, v.co.y)) for v in bm_poly.verts]
        edges_idx = [(e.verts[0].index, e.verts[1].index) for e in bm_poly.edges]
        bm_poly.free()

        edge_col = "#54ead8" if p_idx == 0 else "#ffb85c"
        for i0, i1 in edges_idx:
            add_3d_segment_strokes(
                math_layer, verts_3js[i0], verts_3js[i1], steps=3,
                color=edge_col, width=0.11, emit=0.88, brush="liner",
                body=kit.STROKE_BODY["GOLD_LEAF"] if p_idx == 1 else kit.STROKE_BODY["STANDARD"],
                rng=rng,
            )
        for vp in verts_3js:
            math_layer.append(
                kit.make_stroke(
                    pos=(vp.x, vp.y, vp.z),
                    dir_vec=(1.0, 0.0, 0.0),
                    normal=(0.0, 0.0, 1.0),
                    length=0.25,
                    width=0.25,
                    color="#ffd888" if p_idx == 0 else "#98fff2",
                    emit=1.15,
                    brush="dab",
                    facing=kit.STROKE_FACING["BILLBOARD"],
                    unlit=True,
                    body=kit.STROKE_BODY["GOLD_LEAF"],
                    portal_clip=True,
                    delay=kit.front_at((vp.x, vp.y, vp.z), rng.random(), TECH_FRONT_ORIGIN, TECH_FRONT_RADIUS),
                    seed=rng.random(),
                )
            )

    # 6. 3D Orthogonal Coordinate Basis Triad (e_x, e_y, e_z)
    tri_o = Vector((-3.1, 3.2, 2.9))
    tri_len = 1.55 * scale_boost
    axes = [
        (Vector((1.0, 0.0, 0.0)), "#ff7248"),
        (Vector((0.0, 1.0, 0.0)), "#4ce8b4"),
        (Vector((0.0, 0.0, 1.0)), "#5cc8ff"),
    ]
    for ax_dir, ax_col in axes:
        tip = tri_o + ax_dir * tri_len
        add_3d_segment_strokes(math_layer, tri_o, tip, steps=6, color=ax_col, width=0.13, emit=0.95, brush="liner", rng=rng)
        perp = Vector((0.0, 1.0, 0.0)) if abs(ax_dir.y) < 0.8 else Vector((1.0, 0.0, 0.0))
        add_3d_segment_strokes(math_layer, tip, tip - ax_dir * 0.34 + perp * 0.18, steps=2, color=ax_col, width=0.11, emit=1.0, rng=rng)
        add_3d_segment_strokes(math_layer, tip, tip - ax_dir * 0.34 - perp * 0.18, steps=2, color=ax_col, width=0.11, emit=1.0, rng=rng)

    math_layer.append(
        kit.make_stroke(
            pos=(tri_o.x, tri_o.y, tri_o.z), dir_vec=(1, 0, 0), normal=(0, 0, 1),
            length=0.30, width=0.30, color="#ffe094", emit=1.2, brush="dab",
            facing=kit.STROKE_FACING["BILLBOARD"], unlit=True, body=kit.STROKE_BODY["GOLD_LEAF"], portal_clip=True,
        )
    )

    # 7. Sculpted 3D Brushstroke Math & Code Symbols (∫, ∑, π, λ, ∇, { }, </>)
    add_sculpted_symbol(
        math_layer, (-2.85, 6.85, 1.05),
        [[(0.32, 0.88), (0.16, 0.96), (0.04, 0.78), (0.0, 0.0), (-0.04, -0.78), (-0.16, -0.96), (-0.32, -0.88)]],
        scale=0.92 * scale_boost, yaw=0.18, color="#9efff2", emit=1.15, width=0.16, rng=rng,
    )
    add_sculpted_symbol(
        math_layer, (3.65, 6.95, 1.05),
        [[(0.55, 0.75), (-0.52, 0.75), (0.12, 0.0), (-0.52, -0.75), (0.55, -0.75)]],
        scale=0.76 * scale_boost, yaw=-0.22, color="#ffd47c", emit=1.12, width=0.15, body=kit.STROKE_BODY["GOLD_LEAF"], rng=rng,
    )
    add_sculpted_symbol(
        math_layer, (0.4, 11.05, 0.2),
        [
            [(-0.72, 0.52), (0.72, 0.52)],
            [(-0.34, 0.52), (-0.42, -0.68)],
            [(0.34, 0.52), (0.34, -0.52), (0.54, -0.68)],
        ],
        scale=0.78 * scale_boost, yaw=-0.14, color="#ffd884", emit=1.22, width=0.16, body=kit.STROKE_BODY["GOLD_LEAF"], rng=rng,
    )
    add_sculpted_symbol(
        math_layer, (-6.2, 7.15, -1.1),
        [
            [(-0.46, 0.78), (0.46, -0.78)],
            [(0.02, -0.04), (-0.48, -0.78)],
        ],
        scale=0.76 * scale_boost, yaw=0.30, color="#8cfce8", emit=1.08, width=0.15, rng=rng,
    )
    add_sculpted_symbol(
        math_layer, (6.8, 6.85, -0.9),
        [[(-0.58, 0.62), (0.58, 0.62), (0.0, -0.68), (-0.58, 0.62)]],
        scale=0.74 * scale_boost, yaw=-0.34, color="#ffb65c", emit=1.08, width=0.15, body=kit.STROKE_BODY["GOLD_LEAF"], rng=rng,
    )
    add_sculpted_symbol(
        math_layer, (-3.95, 7.35, 1.55),
        [[(0.24, 0.85), (0.02, 0.72), (0.02, 0.16), (-0.22, 0.0), (0.02, -0.16), (0.02, -0.72), (0.24, -0.85)]],
        scale=0.92 * scale_boost, yaw=0.20, color="#58eedc", emit=1.12, width=0.15, rng=rng,
    )
    add_sculpted_symbol(
        math_layer, (4.75, 7.35, 1.55),
        [[(-0.24, 0.85), (-0.02, 0.72), (-0.02, 0.16), (0.22, 0.0), (-0.02, -0.16), (-0.02, -0.72), (-0.24, -0.85)]],
        scale=0.92 * scale_boost, yaw=-0.20, color="#ffbe68", emit=1.12, width=0.15, body=kit.STROKE_BODY["GOLD_LEAF"], rng=rng,
    )
    add_sculpted_symbol(
        math_layer, (6.8, 4.45, -0.85),
        [
            [(-0.42, 0.36), (-0.82, 0.0), (-0.42, -0.36)],
            [(-0.14, -0.48), (0.14, 0.48)],
            [(0.42, 0.36), (0.82, 0.0), (0.42, -0.36)],
        ],
        scale=0.86 * scale_boost, yaw=-0.46, color="#9efff2", emit=1.18, width=0.14, rng=rng,
    )

    # 8. 4 Floating Terminal Slates (`code` layer) — Surface-Conforming Backing + Cleanly Separated Syntax Face
    slate_specs = [
        ((-4.8, 2.85, 4.05), 2.75, 1.98, (-0.10, 0.34, 0.02), "#4ef0dc"),
        ((5.2, 2.95, 3.85), 2.85, 2.04, (-0.12, -0.36, -0.02), "#ffc064"),
        ((-8.4, 6.45, -2.55), 3.05, 2.15, (0.04, 0.42, -0.02), "#56f5e2"),
        ((8.6, 6.55, -2.35), 3.05, 2.15, (0.04, -0.44, 0.02), "#ffcb72"),
    ]
    syntax_palette = ["#54f5e2", "#ffc062", "#f0fffc", "#ff7f50", "#7cdbff"]
    slate_ui_rank = 0

    for si, (sc, sw, sh, srot, bcol) in enumerate(slate_specs):
        sw *= scale_boost
        sh *= scale_boost
        rm = Euler(srot, "XYZ").to_matrix()
        c_v = Vector(sc)
        n_v = rm @ Vector((0.0, 0.0, 1.0))
        r_v = rm @ Vector((1.0, 0.0, 0.0))
        u_v = rm @ Vector((0.0, 1.0, 0.0))

        # Thin 3D backing slab centered at -0.032 * n_v so its front face sits strictly at 0.0 * n_v
        bm_sl = bmesh.new()
        sl_center = c_v - n_v * 0.032
        add_box_to_bmesh(bm_sl, (sw, sh, 0.064), make_trs_3js((sl_center.x, sl_center.y, sl_center.z), srot))
        slate_obj = finish_guide_bmesh(f"Proxy_TerminalSlate_{si}", bm_sl, guide_col)

        kit.sample_mesh_to_strokes(
            slate_obj,
            code_layer,
            count=165,
            color_fn=lambda p, n, r: ("#183846", 0.14) if r.random() > 0.45 else ("#214858", 0.14),
            brushes=("knife", "flat2", "flat"),
            length_range=(0.24, 0.46),
            width_ratio=0.55,
            flow="strata",
            under=True,
            top=False,
            under_scale=1.18,
            bed_ratio=0.55,
            lift=0.0,
            dir_jitter=0.08,
            solid_shingles=True,
            front_origin=TECH_FRONT_ORIGIN,
            front_radius=TECH_FRONT_RADIUS,
            seed=7400 + si * 53,
        )

        # Bold luminous bezel frame around the code slate (+0.048 * n_v -> cleanly clear of backing!)
        hw, hh = sw * 0.5, sh * 0.5
        c00 = c_v - r_v * hw - u_v * hh + n_v * 0.048
        c10 = c_v + r_v * hw - u_v * hh + n_v * 0.048
        c11 = c_v + r_v * hw + u_v * hh + n_v * 0.048
        c01 = c_v - r_v * hw + u_v * hh + n_v * 0.048
        for e0, e1 in ((c00, c10), (c10, c11), (c11, c01), (c01, c00)):
            add_3d_segment_strokes(code_layer, e0, e1, steps=5, color=bcol, width=0.10, emit=1.02, brush="liner", rng=rng)

        # 3 Terminal Window Header Status Dots (+0.062 * n_v, lift=0.025, monotonic pressure)
        for di, dcol in enumerate(("#ff6b4a", "#ffc058", "#42e8c8")):
            slate_ui_rank += 1
            dp = c_v + r_v * (-hw + 0.24 + di * 0.22) + u_v * (hh - 0.18) + n_v * 0.062
            code_layer.append(
                kit.make_stroke(
                    pos=(dp.x, dp.y, dp.z),
                    dir_vec=(r_v.x, r_v.y, r_v.z),
                    normal=(n_v.x, n_v.y, n_v.z),
                    length=0.13,
                    width=0.13,
                    color=dcol,
                    emit=1.18,
                    brush="dot",
                    pressure=kit.compute_shingle_pressure(2, 0.13, 50000 + slate_ui_rank, extra_bias=0.65),
                    facing=kit.STROKE_FACING["SURFACE"],
                    unlit=True,
                    portal_clip=True,
                    layer_pass=2,
                    lift=0.025,
                    seed=rng.random(),
                )
            )

        # 7 Multi-token indented syntax-highlighted code lines cleanly floating in front (+0.062 * n_v)
        indents = [0, 1, 2, 2, 1, 2, 0]
        for line_i, ind in enumerate(indents):
            slate_ui_rank += 1
            ly = hh - 0.44 - line_i * ((sh - 0.60) / max(1, len(indents) - 1))
            gp = c_v + r_v * (-hw + 0.18) + u_v * ly + n_v * 0.062
            code_layer.append(
                kit.make_stroke(
                    pos=(gp.x, gp.y, gp.z),
                    dir_vec=(r_v.x, r_v.y, r_v.z),
                    normal=(n_v.x, n_v.y, n_v.z),
                    length=0.14,
                    width=0.075,
                    color="#62a2b0",
                    emit=0.58,
                    brush="liner",
                    pressure=kit.compute_shingle_pressure(2, 0.08, 50500 + slate_ui_rank, extra_bias=0.65),
                    facing=kit.STROKE_FACING["SURFACE"],
                    unlit=True,
                    portal_clip=True,
                    layer_pass=2,
                    lift=0.025,
                    seed=rng.random(),
                )
            )
            cursor_x = -hw + 0.40 + ind * 0.22
            n_toks = rng.randint(2, 4)
            for ti in range(n_toks):
                tok_len = rng.uniform(0.26, 0.56)
                if cursor_x + tok_len > hw - 0.16:
                    break
                slate_ui_rank += 1
                tp = c_v + r_v * (cursor_x + tok_len * 0.5) + u_v * ly + n_v * 0.065
                tcol = syntax_palette[(si + line_i + ti) % len(syntax_palette)]
                code_layer.append(
                    kit.make_stroke(
                        pos=(tp.x, tp.y, tp.z),
                        dir_vec=(r_v.x, r_v.y, r_v.z),
                        normal=(n_v.x, n_v.y, n_v.z),
                        length=tok_len,
                        width=0.092,
                        color=tcol,
                        emit=1.08,
                        brush="liner",
                        pressure=kit.compute_shingle_pressure(2, 0.09, 51000 + slate_ui_rank, extra_bias=0.72),
                        facing=kit.STROKE_FACING["SURFACE"],
                        unlit=True,
                        portal_clip=True,
                        layer_pass=2,
                        lift=0.028,
                        delay=kit.front_at((tp.x, tp.y, tp.z), rng.random(), TECH_FRONT_ORIGIN, TECH_FRONT_RADIUS),
                        seed=rng.random(),
                    )
                )
                cursor_x += tok_len + 0.11

    # 9. Golden Ratio Logarithmic Spiral (upper-left sky)
    phi_center = Vector((-8.2, 10.7, -1.8))
    phi_pts = []
    for i in range(72):
        u = i / 71.0
        th = u * math.pi * 3.8
        rad = 0.22 * math.exp(0.21 * th) * scale_boost
        px = math.cos(th) * rad
        py = math.sin(th) * rad
        pz = math.sin(th * 0.5) * 0.35
        v = Euler((0.12, 0.34, 0.0), "XYZ").to_matrix() @ Vector((px, py, pz))
        phi_pts.append((phi_center.x + v.x, phi_center.y + v.y, phi_center.z + v.z))
    kit.sample_curve_to_strokes(
        phi_pts,
        math_layer,
        count=92,
        palette=["#ffd984", "#ffac4c", "#ffeec0"],
        brushes=("liner", "round"),
        length_scale=1.40,
        width=0.14 * scale_boost,
        jitter_radius=0.018,
        facing=kit.STROKE_FACING["RIBBON"],
        emit=1.08,
        unlit=True,
        body=kit.STROKE_BODY["GOLD_LEAF"],
        front_origin=TECH_FRONT_ORIGIN,
        front_radius=TECH_FRONT_RADIUS,
        seed=7610,
    )

    # 10. 3D Floating Tensor / Matrix Lattice (upper-right sky)
    mat_c = Vector((8.6, 10.5, -1.6))
    mat_rot = Euler((0.28, -0.42, 0.18), "XYZ").to_matrix()
    sp = 0.85 * scale_boost
    grid_pts = {}
    for ix in (-1, 0, 1):
        for iy in (-1, 0, 1):
            for iz in (0, 1):
                p = mat_c + mat_rot @ Vector((ix * sp, iy * sp, (iz - 0.5) * sp))
                grid_pts[(ix, iy, iz)] = p
                math_layer.append(
                    kit.make_stroke(
                        pos=(p.x, p.y, p.z),
                        dir_vec=(1.0, 0.0, 0.0),
                        normal=(0.0, 0.0, 1.0),
                        length=0.20,
                        width=0.20,
                        color="#9efff2" if (ix + iy + iz) % 2 == 0 else "#ffd680",
                        emit=1.18,
                        brush="dot",
                        facing=kit.STROKE_FACING["BILLBOARD"],
                        unlit=True,
                        portal_clip=True,
                        delay=0.42,
                        seed=rng.random(),
                    )
                )
    for (ix, iy, iz), p0 in grid_pts.items():
        for dx, dy, dz in ((1, 0, 0), (0, 1, 0), (0, 0, 1)):
            nb = (ix + dx, iy + dy, iz + dz)
            if nb in grid_pts:
                add_3d_segment_strokes(
                    math_layer, p0, grid_pts[nb], steps=2,
                    color="#4ae6d2" if dz == 0 else "#ffbe62", width=0.075, emit=0.78, brush="liner", rng=rng
                )

    # 11. Floating Infinity ∞ & Arrow Function =>
    inf_c = Vector((-3.8, 10.85, -0.6))
    inf_pts = []
    for i in range(52):
        t = (i / 52.0) * math.pi * 2.0
        den = 1.0 + math.sin(t) ** 2
        ix = 1.15 * math.cos(t) / den * scale_boost
        iy = 0.95 * math.sin(t) * math.cos(t) / den * scale_boost
        v = Euler((0.08, 0.22, 0.0), "XYZ").to_matrix() @ Vector((ix, iy, 0.0))
        inf_pts.append((inf_c.x + v.x, inf_c.y + v.y, inf_c.z + v.z))
    kit.sample_curve_to_strokes(
        inf_pts,
        math_layer,
        count=60,
        palette=["#8cfce8", "#48e2ce", "#d8fff8"],
        brushes=("liner",),
        length_scale=1.35,
        width=0.13 * scale_boost,
        jitter_radius=0.014,
        facing=kit.STROKE_FACING["RIBBON"],
        emit=1.12,
        unlit=True,
        closed=True,
        front_origin=TECH_FRONT_ORIGIN,
        front_radius=TECH_FRONT_RADIUS,
        seed=7720,
    )

    add_sculpted_symbol(
        code_layer, (4.3, 10.65, -0.5),
        [
            [(-0.78, 0.18), (0.28, 0.18)],
            [(-0.78, -0.18), (0.28, -0.18)],
            [(0.06, 0.56), (0.72, 0.0), (0.06, -0.56)],
        ],
        scale=0.88 * scale_boost, yaw=-0.24, color="#ffd880", emit=1.22, width=0.14, body=kit.STROKE_BODY["GOLD_LEAF"], rng=rng,
    )


# ---------------------------------------------------------------------------
# Full Scene Entrypoint, BVH Contact AO Baking & JSON / .blend Export
# ---------------------------------------------------------------------------
def build_tech_scene(
    paint_style_id: str = "palette-knife",
    bake_bvh_ao: bool = True,
    export_json: bool = False,
    save_blend: bool = False,
):
    kit.setup_sanctuary_environment("tech", paint_style_id=paint_style_id, clear_existing=True)
    configure_fast_blender_render()
    guide_col = kit.get_or_create_collection("Guide_Proxies", hide=True)

    rng = random.Random(8831)
    solid = []
    wash = []
    glow = []
    math_layer = []
    code_layer = []

    build_uniform_ground_and_astrolabe(
        guide_col, solid, wash, rng, n_inner=4200, n_outer=2100, astrolabe_boost=1.0
    )
    build_hero_portal_and_horizon(guide_col, solid, wash, glow, rng)
    build_flanking_architecture(guide_col, solid, wash, glow, rng)
    build_floating_math_and_code(guide_col, math_layer, code_layer, glow, wash, rng, scale_boost=1.0)
    bpy.context.view_layer.update()

    layers = {
        "solid": solid,
        "wash": wash,
        "glow": glow,
        "math": math_layer,
        "code": code_layer,
    }
    layer_modes = {
        "solid": "opaque",
        "wash": "translucent",
        "glow": "additive",
        "math": "opaque",
        "code": "opaque",
    }

    # Dual-BVH Contact AO & Crisp Sunset Sun Shadow Baking across courtyard proxies + floating code/math sculptures
    # Includes Proxy_TerminalSlate_0..3 + code/math stroke occluders so slates, math rings, portal & pillars cast crisp long shadows!
    ao_stats = {}
    if bake_bvh_ao:
        ao_stats = kit.bake_bvh_contact_ao_and_shadows(
            {"solid": solid, "wash": wash},
            sanctuary_id="tech",
            layer_modes={"solid": "opaque", "wash": "translucent"},
            ao_rays=10,
            ao_radius=4.8,
            sun_rays=5,
            sun_distance=65.0,
            cone_tan=0.036,
            ao_min=0.20,
            emit_skip_threshold=0.10,
            color_grounding=0.14,
            exclude_proxy_substrings=("Water", "Basin", "Pool", "Stream", "Mist", "Holo"),
            include_stroke_occluders=True,
            extra_occluder_layers={"code": layers["code"], "math": layers["math"]},
        )

    total = kit.rebuild_blender_stroke_preview(
        sanctuary_id="tech",
        layers_dict=layers,
        layer_modes=layer_modes,
        paint_style_id=paint_style_id,
        group_offset_3js=GROUP_OFFSET,
    )
    print(
        f"[Tech V2 style={paint_style_id}] total={total} "
        f"(solid={len(solid)}, wash={len(wash)}, glow={len(glow)}, math={len(math_layer)}, code={len(code_layer)})"
    )

    if export_json:
        kit.export_sanctuary_strokes_json(
            OUT_JSON_PATH,
            sanctuary_id="tech",
            paint_style_id=paint_style_id,
            layers_dict=layers,
            extra_meta={
                "groupOffset": list(GROUP_OFFSET),
                "recommendedStyle": "palette-knife",
                "surfaceConformingV2": True,
                "creaseAngleDeg": 35.0,
                "bvhAoStats": ao_stats,
                "notes": (
                    "Surface-conforming V2 phyllotaxis astrolabe courtyard, scholar promenade, "
                    "Hero Crystal Portal & plinth, armillary sphere, colonnade pillars, developer lectern, "
                    "syntax steles, 4 floating syntax-highlighted code terminal slates, and 3D math/code sculptures."
                ),
            },
            blend_save_path=OUT_BLEND_PATH if save_blend else None,
        )
        print(f"[Tech Export] Saved {total} strokes -> {OUT_JSON_PATH}")
        if save_blend:
            print(f"[Tech Export] Saved Blender scene -> {OUT_BLEND_PATH}")

    return layers, layer_modes


if __name__ == "__main__":
    build_tech_scene(
        paint_style_id="palette-knife",
        bake_bvh_ao=True,
        export_json=True,
        save_blend=True,
    )
