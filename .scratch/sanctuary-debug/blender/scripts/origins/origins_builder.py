"""
Origins Sanctuary — Surface-Conforming Brush Re-Bake Builder (Ticket 02)
Paint Style: gold-leaf (Monumental obsidian-and-slate Monolith with levitating split pyramid
capstone, carved Gold Leaf runes, 3-tier travertine dais, front promenade, Mediterranean
olive trees, side waterfalls, and faceted floating-island keel).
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
OUT_JSON_PATH = os.path.join(REPO_ROOT, ".scratch/sanctuary-debug/sanctuaries/origins/strokes.json")
OUT_BLEND_PATH = os.path.join(BLENDER_DIR, "scenes/origins.blend")

if BLENDER_DIR not in sys.path:
    sys.path.insert(0, BLENDER_DIR)

import blender_stroke_kit as kit
importlib.reload(kit)

ISLAND_R = 13.8
FRONT_ORIGIN = (0.0, 2.5, 0.0)
FRONT_RADIUS = 26.0

# 2 clean side waterfalls (right & left flanks) keeping the +Z front cliff prow & promenade 100% open
WATERFALL_NOTCHES = [
    {"ang": 0.28, "width_ang": 0.14, "depth": 0.46, "drop": 12.6},
    {"ang": 2.84, "width_ang": 0.14, "depth": 0.44, "drop": 12.2},
]

# Monolith shaft vertical profile sections: (y, rx, rz, bevel_ratio)
MONOLITH_SECTIONS = [
    (2.85, 2.08, 1.38, 0.28),   # Plinth anchor collar
    (3.60, 1.90, 1.24, 0.26),   # Lower waist
    (6.55, 1.78, 1.16, 0.26),   # Mid shaft
    (7.15, 1.56, 1.04, 0.26),   # Bold stepped architectural shoulder
    (10.75, 1.44, 0.96, 0.26),  # Upper shaft
    (11.55, 1.24, 0.84, 0.28),  # Sharp beveled upper crown ledge
]

# 3 sculpted Mediterranean olive trees on plateau flanks
OLIVE_TREE_SPECS = [
    {"pos": (-8.4, 0.72, 2.2), "h": 3.8, "crown_r": 2.1, "lean": (-0.35, 0.25), "seed": 8101},
    {"pos": (8.6, 0.72, 1.8), "h": 3.4, "crown_r": 1.85, "lean": (0.30, 0.18), "seed": 8102},
    {"pos": (-6.8, 0.78, -6.2), "h": 4.2, "crown_r": 2.2, "lean": (-0.22, -0.25), "seed": 8103},
]


def configure_fast_eevee():
    scene = bpy.context.scene
    enums = [e.identifier for e in scene.render.bl_rna.properties["engine"].enum_items]
    if "BLENDER_EEVEE_NEXT" in enums:
        scene.render.engine = "BLENDER_EEVEE_NEXT"
    elif "BLENDER_EEVEE" in enums:
        scene.render.engine = "BLENDER_EEVEE"
    if hasattr(scene, "eevee"):
        for attr in ("taa_render_samples", "samples"):
            if hasattr(scene.eevee, attr):
                try:
                    setattr(scene.eevee, attr, 16)
                except Exception:
                    pass
        if hasattr(scene.eevee, "use_raytracing"):
            try:
                scene.eevee.use_raytracing = False
            except Exception:
                pass
    return scene.render.engine


def wrap_angle(a: float) -> float:
    while a > math.pi:
        a -= math.pi * 2.0
    while a < -math.pi:
        a += math.pi * 2.0
    return a


def rim_radius_at(ang: float) -> float:
    prow = 0.11 * math.exp(-((wrap_angle(ang - math.pi * 0.5) / 0.44) ** 2))
    wings = 0.10 * math.cos(ang * 2.0)
    lobes = 0.068 * math.sin(ang * 5.0 + 0.55) + 0.04 * math.cos(ang * 7.0 - 0.8)
    crag = 0.025 * math.sin(ang * 13.0 + 1.4)
    notch_cut = 0.0
    for wn in WATERFALL_NOTCHES:
        da = wrap_angle(ang - wn["ang"])
        notch_cut += 0.058 * math.exp(-((da / wn["width_ang"]) ** 2))
    return ISLAND_R * (0.95 + prow + wings + lobes + crag - notch_cut)


def plateau_height_at(x: float, z: float) -> float:
    r = math.hypot(x, z)
    ang = math.atan2(z, x)
    rmax = max(0.5, rim_radius_at(ang))
    rn = min(1.15, r / rmax)

    mound = 1.12 * math.exp(-((max(0.0, rn - 0.16)) ** 2) / 0.28)
    undulation = (
        0.16 * math.sin(x * 0.32 + 0.5) * math.cos(z * 0.29 - 0.3)
        + 0.09 * math.cos(x * 0.58 - z * 0.50)
    ) * (1.0 - 0.65 * min(1.0, rn)) * min(1.0, max(0.0, (rn - 0.26) / 0.24))
    rim_roll = -0.34 * max(0.0, (rn - 0.82) / 0.18) ** 1.65

    stream_cut = 0.0
    for wn in WATERFALL_NOTCHES:
        da = wrap_angle(ang - wn["ang"])
        mask_r = max(0.0, min(1.0, (rn - 0.40) / 0.52))
        stream_cut += wn["depth"] * mask_r * math.exp(-((da / (wn["width_ang"] * 0.9)) ** 2))

    return 0.18 + mound + undulation + rim_roll - stream_cut


def monolith_rz_at(y: float) -> float:
    """Exact piecewise linear front/back Z half-thickness of the monolith shaft at height y."""
    if y <= MONOLITH_SECTIONS[0][0]:
        return MONOLITH_SECTIONS[0][2]
    for i in range(len(MONOLITH_SECTIONS) - 1):
        y0, _rx0, rz0, _c0 = MONOLITH_SECTIONS[i]
        y1, _rx1, rz1, _c1 = MONOLITH_SECTIONS[i + 1]
        if y <= y1:
            t = (y - y0) / max(1e-5, y1 - y0)
            return rz0 + (rz1 - rz0) * t
    return MONOLITH_SECTIONS[-1][2]


def _link_bmesh(
    bm,
    name: str,
    collection,
    *,
    recalc: bool = True,
    ensure_upward: bool = False,
    ensure_outward_from: Vector | None = None,
):
    """
    Finalizes a procedural BMesh with guaranteed outward face normals before linking to Blender.
    """
    if recalc and len(bm.faces) > 0:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.normal_update()

    if ensure_upward and len(bm.faces) > 0:
        avg_nz = sum(f.normal.z for f in bm.faces) / len(bm.faces)
        if avg_nz < 0.0:
            for f in bm.faces:
                f.normal_flip()
            bm.normal_update()
    elif ensure_outward_from is not None and len(bm.faces) > 0:
        dot_sum = sum((f.calc_center_median() - ensure_outward_from).dot(f.normal) for f in bm.faces)
        if dot_sum < 0.0:
            for f in bm.faces:
                f.normal_flip()
            bm.normal_update()

    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    collection.objects.link(obj)
    return obj


def _create_octagonal_tier(
    bm,
    y0: float,
    y1: float,
    rx0: float,
    rz0: float,
    rx1: float,
    rz1: float,
    bevel_ratio: float = 0.28,
    offset_xz=(0.0, 0.0),
):
    ox, oz = offset_xz

    def oct_ring(y, rx, rz):
        c = bevel_ratio
        pts_2d = [
            (rx, rz * (1.0 - c)),
            (rx * (1.0 - c), rz),
            (-rx * (1.0 - c), rz),
            (-rx, rz * (1.0 - c)),
            (-rx, -rz * (1.0 - c)),
            (-rx * (1.0 - c), -rz),
            (rx * (1.0 - c), -rz),
            (rx, -rz * (1.0 - c)),
        ]
        return [bm.verts.new(kit.t2b_point((px + ox, y, pz + oz))) for (px, pz) in pts_2d]

    r_bot = oct_ring(y0, rx0, rz0)
    r_top = oct_ring(y1, rx1, rz1)
    n = len(r_bot)
    for i in range(n):
        ni = (i + 1) % n
        bm.faces.new((r_bot[ni], r_bot[i], r_top[i], r_top[ni]))
    bm.faces.new(list(reversed(r_top)))
    bm.faces.new(r_bot)


# ---------------------------------------------------------------------------
# STAGE 1: Sculpted 3D Floating Island Proxies
# ---------------------------------------------------------------------------
def build_island_proxies(proxy_col):
    created = {}

    # 1. Upper plateau (explicit CCW-from-above winding in Blender XY -> +Z / Three.js +Y up)
    bm_top = bmesh.new()
    radial_rings = 18
    ang_segs = 72
    grid_verts = []
    center_v = bm_top.verts.new(kit.t2b_point((0.0, plateau_height_at(0.0, 0.0), 0.0)))
    for r_i in range(1, radial_rings + 1):
        fr = (r_i / radial_rings) ** 0.92
        ring = []
        for a_i in range(ang_segs):
            ang = (a_i / ang_segs) * math.pi * 2.0
            rad = fr * rim_radius_at(ang)
            x, z = math.cos(ang) * rad, math.sin(ang) * rad
            y = plateau_height_at(x, z)
            ring.append(bm_top.verts.new(kit.t2b_point((x, y, z))))
        grid_verts.append(ring)

    first_ring = grid_verts[0]
    for a_i in range(ang_segs):
        na = (a_i + 1) % ang_segs
        bm_top.faces.new((center_v, first_ring[na], first_ring[a_i]))
    for r_i in range(len(grid_verts) - 1):
        r0, r1 = grid_verts[r_i], grid_verts[r_i + 1]
        for a_i in range(ang_segs):
            na = (a_i + 1) % ang_segs
            bm_top.faces.new((r0[a_i], r0[na], r1[na], r1[a_i]))
    created["plateau"] = _link_bmesh(bm_top, "Proxy_Island_Plateau", proxy_col, recalc=False, ensure_upward=True)

    # 2. Deep stepped faceted inverted floating-island rock spire (y = +0.1 down to -15.35)
    keel_tiers = [
        (0.05, 1.00, 0.02, 0.00, (0.0, 0.0)),
        (-1.15, 1.04, 0.06, 0.02, (0.0, 0.0)),
        (-2.45, 0.89, 0.11, 0.06, (0.0, 0.04)),
        (-3.80, 0.93, 0.13, 0.09, (0.04, 0.07)),
        (-5.65, 0.66, 0.16, 0.14, (0.10, 0.10)),
        (-7.35, 0.69, 0.18, 0.19, (0.14, 0.12)),
        (-9.75, 0.42, 0.21, 0.26, (0.18, 0.14)),
        (-12.40, 0.21, 0.20, 0.34, (0.22, 0.16)),
        (-14.20, 0.08, 0.15, 0.42, (0.24, 0.17)),
    ]
    keel_segs = 44
    bm_keel = bmesh.new()
    keel_rings = []
    ridge_lines_3js = [[] for _ in range(11)]

    for t_idx, (y_lvl, r_fac, flute_amp, twist, (ox, oz)) in enumerate(keel_tiers):
        ring = []
        for a_i in range(keel_segs):
            ang = (a_i / keel_segs) * math.pi * 2.0
            base_r = rim_radius_at(ang)
            rib_wave = abs(math.cos(ang * 5.5 + twist * 2.0)) ** 1.45
            facet_step = -0.09 * math.sin(ang * 11.0 - twist * 2.8)
            rad = max(0.22, base_r * r_fac * (1.0 + flute_amp * (rib_wave - 0.45) + facet_step * flute_amp))

            rim_x, rim_z = math.cos(ang) * base_r, math.sin(ang) * base_r
            top_y = plateau_height_at(rim_x, rim_z)
            if t_idx == 0:
                y = top_y - 0.03
            elif t_idx == 1:
                y = top_y - 1.15 - 0.26 * rib_wave
            else:
                y = y_lvl - 0.42 * flute_amp * rib_wave

            x = ox + math.cos(ang + twist * 0.22) * rad
            z = oz + math.sin(ang + twist * 0.22) * rad
            ring.append(bm_keel.verts.new(kit.t2b_point((x, y, z))))
            if a_i % 4 == 0 and (a_i // 4) < len(ridge_lines_3js):
                ridge_lines_3js[a_i // 4].append((x, y, z))
        keel_rings.append(ring)

    apex_pt = (0.26, -15.35, 0.18)
    apex_v = bm_keel.verts.new(kit.t2b_point(apex_pt))
    for rl in ridge_lines_3js:
        rl.append(apex_pt)

    for t_idx in range(len(keel_rings) - 1):
        r0, r1 = keel_rings[t_idx], keel_rings[t_idx + 1]
        for a_i in range(keel_segs):
            na = (a_i + 1) % keel_segs
            bm_keel.faces.new((r0[a_i], r0[na], r1[na], r1[a_i]))
    last_ring = keel_rings[-1]
    for a_i in range(keel_segs):
        na = (a_i + 1) % keel_segs
        bm_keel.faces.new((last_ring[a_i], last_ring[na], apex_v))

    created["keel"] = _link_bmesh(
        bm_keel,
        "Proxy_Island_Keel",
        proxy_col,
        recalc=False,
        ensure_outward_from=Vector((0.0, 0.0, -3.5)),
    )
    created["ridge_lines_3js"] = ridge_lines_3js

    # 3. 3 Secondary flanking stalactite sub-spires beneath wings
    sub_spires_spec = [
        {"base": (-6.4, -2.2, 3.0), "tip": (-5.5, -11.2, 2.5), "rad": 3.3, "segs": 9, "seed": 11},
        {"base": (6.6, -2.1, 2.6), "tip": (5.6, -10.5, 2.1), "rad": 3.0, "segs": 9, "seed": 23},
        {"base": (-1.6, -2.9, -6.0), "tip": (-1.2, -11.4, -5.0), "rad": 3.0, "segs": 9, "seed": 37},
    ]
    sub_spire_objs = []
    for idx, sp in enumerate(sub_spires_spec):
        rng_s = random.Random(sp["seed"])
        bm_sp = bmesh.new()
        tiers = 5
        rings_sp = []
        bx, by, bz = sp["base"]
        tx, ty, tz = sp["tip"]
        for ti in range(tiers):
            f = ti / tiers
            cy = by + (ty - by) * (f ** 0.92)
            cx = bx + (tx - bx) * f
            cz = bz + (tz - bz) * f
            cr = sp["rad"] * ((1.0 - f) ** 0.78) * (1.08 if ti == 1 else 1.0)
            ring = []
            for ai in range(sp["segs"]):
                a = (ai / sp["segs"]) * math.pi * 2.0 + f * 0.25
                jr = cr * rng_s.uniform(0.80, 1.20)
                px = cx + math.cos(a) * jr
                pz = cz + math.sin(a) * jr
                py = cy + rng_s.uniform(-0.20, 0.20)
                ring.append(bm_sp.verts.new(kit.t2b_point((px, py, pz))))
            rings_sp.append(ring)
        tip_v = bm_sp.verts.new(kit.t2b_point((tx, ty, tz)))
        bm_sp.faces.new(list(reversed(rings_sp[0])))
        for ti in range(tiers - 1):
            r0, r1 = rings_sp[ti], rings_sp[ti + 1]
            for ai in range(sp["segs"]):
                na = (ai + 1) % sp["segs"]
                bm_sp.faces.new((r0[ai], r0[na], r1[na], r1[ai]))
        for ai in range(sp["segs"]):
            na = (ai + 1) % sp["segs"]
            bm_sp.faces.new((rings_sp[-1][ai], rings_sp[-1][na], tip_v))
        sub_spire_objs.append(_link_bmesh(bm_sp, f"Proxy_SubSpire_{idx}", proxy_col, recalc=True))
    created["sub_spires"] = sub_spire_objs

    # 4. Rim outcrop cliff boulders
    outcrop_objs = []
    for i in range(10):
        ang = (i / 10.0) * math.pi * 2.0 + 0.16
        if any(abs(wrap_angle(ang - wn["ang"])) < 0.22 for wn in WATERFALL_NOTCHES):
            continue
        if abs(wrap_angle(ang - math.pi * 0.5)) < 0.20:
            continue  # Keep +Z promenade prow clean!
        rng_o = random.Random(410 + i * 17)
        rr = rim_radius_at(ang) * rng_o.uniform(0.95, 1.02)
        cx, cz = math.cos(ang) * rr, math.sin(ang) * rr
        cy = plateau_height_at(cx * 0.92, cz * 0.92) - rng_o.uniform(0.45, 1.0)

        bm_o = bmesh.new()
        bmesh.ops.create_icosphere(bm_o, subdivisions=2, radius=1.0)
        planes = []
        for _ in range(8):
            th = rng_o.random() * math.pi * 2.0
            ph = rng_o.uniform(0.25, 2.85)
            no = Vector((math.sin(ph) * math.cos(th), math.sin(ph) * math.sin(th), math.cos(ph))).normalized()
            planes.append((no, rng_o.uniform(0.56, 0.80)))
        for v in bm_o.verts:
            for no, d_lim in planes:
                pr = v.co.dot(no)
                if pr > d_lim:
                    v.co -= no * ((pr - d_lim) * 0.94)
        sx, sy, sz = rng_o.uniform(1.8, 2.5), rng_o.uniform(1.1, 1.55), rng_o.uniform(1.3, 1.85)
        rot_z = -ang + math.pi * 0.5
        mat_b = (
            Matrix.Translation(kit.t2b_point((cx, cy, cz)))
            @ Euler((rng_o.uniform(-0.10, 0.10), rng_o.uniform(-0.10, 0.10), rot_z), "XYZ").to_matrix().to_4x4()
            @ Matrix.Diagonal((sx, sz, sy, 1.0))
        )
        bm_o.transform(mat_b)
        outcrop_objs.append(_link_bmesh(bm_o, f"Proxy_RimOutcrop_{i}", proxy_col, recalc=True))
    created["outcrops"] = outcrop_objs

    # 5. 4 Detached floating rock shards suspended beside & beneath the keel
    keel_shards_spec = [
        {"pos": (-10.6, -8.2, 4.6), "scale": (1.90, 3.15, 1.65), "rot": (0.14, 0.32, -0.18), "seed": 701},
        {"pos": (10.8, -7.5, 4.0), "scale": (1.75, 2.85, 1.50), "rot": (-0.12, -0.42, 0.20), "seed": 702},
        {"pos": (1.0, -16.9, 0.9), "scale": (1.10, 2.30, 1.10), "rot": (0.06, 0.22, 0.10), "seed": 703},
        {"pos": (-5.8, -13.2, -4.8), "scale": (1.40, 2.45, 1.30), "rot": (0.10, -0.28, 0.16), "seed": 704},
    ]
    shard_objs = []
    for idx, ks in enumerate(keel_shards_spec):
        rng_k = random.Random(ks["seed"])
        bm_k = bmesh.new()
        bmesh.ops.create_cone(
            bm_k, cap_ends=True, cap_tris=True, segments=7, radius1=1.0, radius2=0.10, depth=2.0
        )
        bm_k.transform(Euler((math.pi, 0.0, 0.0), "XYZ").to_matrix().to_4x4())
        for v in bm_k.verts:
            if v.co.z > 0.5:
                v.co.z += rng_k.uniform(-0.20, 0.30)
            v.co.x *= rng_k.uniform(0.84, 1.18)
            v.co.y *= rng_k.uniform(0.84, 1.18)
        sx, sy, sz = ks["scale"]
        mat_b = (
            Matrix.Translation(kit.t2b_point(ks["pos"]))
            @ Euler(ks["rot"], "XYZ").to_matrix().to_4x4()
            @ Matrix.Diagonal((sx, sz, sy, 1.0))
        )
        bm_k.transform(mat_b)
        shard_objs.append(_link_bmesh(bm_k, f"Proxy_KeelShard_{idx}", proxy_col, recalc=True))
    created["keel_shards"] = shard_objs

    return created


# ---------------------------------------------------------------------------
# STAGE 2: Monumental Stepped Dais + Front Promenade + Sculpted Monolith + Capstone + Menhirs + Olive Tree Proxies
# ---------------------------------------------------------------------------
def build_monolith_proxies(proxy_col):
    created = {}

    # 1. 3-tier Grand Stepped Travertine Sanctuary Dais
    bm_dais = bmesh.new()
    _create_octagonal_tier(bm_dais, 0.90, 1.62, 5.55, 5.05, 5.20, 4.72, 0.34)
    _create_octagonal_tier(bm_dais, 1.62, 2.28, 4.10, 3.60, 3.85, 3.36, 0.34)
    _create_octagonal_tier(bm_dais, 2.28, 2.90, 2.90, 2.38, 2.70, 2.20, 0.32)
    created["dais"] = _link_bmesh(bm_dais, "Proxy_Monolith_Dais", proxy_col, recalc=True)

    # 2. Carved Leading Stone Promenade leading from +Z prow (z = 11.6) up to Dais (z = 5.3)
    bm_path = bmesh.new()
    step_zs = [11.6, 10.0, 8.4, 6.8, 5.3]
    for s_i, sz in enumerate(step_zs):
        sy = plateau_height_at(0.0, sz)
        w = 1.95 - s_i * 0.05
        d = 0.78
        h = 0.34 + s_i * 0.08
        _create_octagonal_tier(bm_path, sy - 0.14, sy + h, w, d, w * 0.94, d * 0.92, 0.18, offset_xz=(0.0, sz))
    created["promenade"] = _link_bmesh(bm_path, "Proxy_Promenade", proxy_col, recalc=True)

    # 3. Heroic Monumental Monolith Shaft (y = 2.85 .. 11.55)
    bm_mono = bmesh.new()
    rings = []
    chamfer_edges_3js = [[] for _ in range(8)]
    for y, rx, rz, c in MONOLITH_SECTIONS:
        pts_2d = [
            (rx, rz * (1.0 - c)),
            (rx * (1.0 - c), rz),
            (-rx * (1.0 - c), rz),
            (-rx, rz * (1.0 - c)),
            (-rx, -rz * (1.0 - c)),
            (-rx * (1.0 - c), -rz),
            (rx * (1.0 - c), -rz),
            (rx, -rz * (1.0 - c)),
        ]
        ring = []
        for idx, (px, pz) in enumerate(pts_2d):
            ring.append(bm_mono.verts.new(kit.t2b_point((px, y, pz))))
            chamfer_edges_3js[idx].append((px, y, pz))
        rings.append(ring)

    for s_i in range(len(rings) - 1):
        r0, r1 = rings[s_i], rings[s_i + 1]
        for i in range(8):
            ni = (i + 1) % 8
            bm_mono.faces.new((r0[ni], r0[i], r1[i], r1[ni]))
    bm_mono.faces.new(list(reversed(rings[-1])))
    bm_mono.faces.new(rings[0])
    created["monolith"] = _link_bmesh(bm_mono, "Proxy_Monolith_Body", proxy_col, recalc=True)
    created["monolith_edges"] = chamfer_edges_3js

    # 4. Levitating Split Capstone Crown hovering cleanly above 1.50u golden cleft (y = 13.05 .. 16.05)
    bm_cap = bmesh.new()
    cap_base = [
        (1.22, 0.62), (0.88, 0.84), (-0.88, 0.84), (-1.22, 0.62),
        (-1.22, -0.62), (-0.88, -0.84), (0.88, -0.84), (1.22, -0.62),
    ]
    r_bot = [bm_cap.verts.new(kit.t2b_point((px, 13.05, pz))) for (px, pz) in cap_base]
    r_mid = [bm_cap.verts.new(kit.t2b_point((px * 0.90, 13.90, pz * 0.90))) for (px, pz) in cap_base]
    apex = bm_cap.verts.new(kit.t2b_point((0.0, 16.05, 0.0)))
    for i in range(8):
        ni = (i + 1) % 8
        bm_cap.faces.new((r_bot[ni], r_bot[i], r_mid[i], r_mid[ni]))
        bm_cap.faces.new((r_mid[ni], r_mid[i], apex))
    bm_cap.faces.new(r_bot)
    created["capstone"] = _link_bmesh(bm_cap, "Proxy_Monolith_Capstone", proxy_col, recalc=True)

    # 5. 4 Standing Sanctuary Menhirs flanking the back semicircle
    menhir_specs = [
        {"pos": (-7.2, 0.82, -2.6), "h": 4.7, "w": 0.96, "d": 0.60, "yaw": 0.45, "tilt": 0.08},
        {"pos": (7.4, 0.82, -2.4), "h": 4.4, "w": 0.92, "d": 0.58, "yaw": -0.48, "tilt": -0.07},
        {"pos": (-4.8, 0.90, -7.0), "h": 3.8, "w": 0.82, "d": 0.54, "yaw": 0.24, "tilt": 0.05},
        {"pos": (4.9, 0.90, -6.8), "h": 4.0, "w": 0.85, "d": 0.54, "yaw": -0.22, "tilt": -0.06},
    ]
    menhir_objs = []
    for idx, ms in enumerate(menhir_specs):
        bm_m = bmesh.new()
        w, d, h = ms["w"], ms["d"], ms["h"]
        _create_octagonal_tier(bm_m, 0.0, h * 0.78, w, d, w * 0.75, d * 0.75, 0.28)
        _create_octagonal_tier(bm_m, h * 0.78, h, w * 0.75, d * 0.75, w * 0.24, d * 0.22, 0.30)
        mat_b = (
            Matrix.Translation(kit.t2b_point(ms["pos"]))
            @ Euler((0.0, ms["tilt"], ms["yaw"]), "XYZ").to_matrix().to_4x4()
        )
        bm_m.transform(mat_b)
        menhir_objs.append(_link_bmesh(bm_m, f"Proxy_Menhir_{idx}", proxy_col, recalc=True))
    created["menhirs"] = menhir_objs
    created["menhir_specs"] = menhir_specs

    # 6. Lightweight Olive Tree BVH Occluders (trunk + inner canopy puffs) so trees cast real
    # contact AO & soft sun shadows onto the plateau turf and dais!
    tree_proxies = []
    for idx, ts in enumerate(OLIVE_TREE_SPECS):
        bx, _, bz = ts["pos"]
        by = plateau_height_at(bx, bz) - 0.05
        lx, lz = ts["lean"]
        h = ts["h"]
        cr = ts["crown_r"]
        bm_tr = bmesh.new()

        # Tapered trunk proxy
        _create_octagonal_tier(bm_tr, by, by + h * 0.90, 0.32, 0.32, 0.18, 0.18, 0.25, offset_xz=(bx + lx * 0.45, bz + lz * 0.45))

        # Inner canopy puff cores (0.76x radius so outer foliage strokes stay cleanly outside while casting rich ground shadows)
        cx, cy, cz = bx + lx, by + h * 0.95, bz + lz
        puffs = [
            (cx, cy + 0.45, cz, cr * 0.74, cr * 0.50),
            (cx - cr * 0.55, cy + 0.05, cz + 0.35, cr * 0.56, cr * 0.40),
            (cx + cr * 0.52, cy + 0.12, cz - 0.25, cr * 0.52, cr * 0.38),
        ]
        for px, py, pz, rx, ry in puffs:
            mat_p = (
                Matrix.Translation(kit.t2b_point((px, py, pz)))
                @ Matrix.Diagonal((rx, rx, ry, 1.0))
            )
            bmesh.ops.create_icosphere(bm_tr, subdivisions=1, radius=1.0, matrix=mat_p)
        tree_proxies.append(_link_bmesh(bm_tr, f"Proxy_OliveTree_{idx}", proxy_col, recalc=True))
    created["tree_proxies"] = tree_proxies

    return created


# ---------------------------------------------------------------------------
# Painterly Value & Color Functions (emit <= 0.08 on stone/terrain for rich BVH AO!)
# ---------------------------------------------------------------------------
def cliff_rock_color_fn(pos_t, n_t, rng):
    """High-readability warm sunlit sandstone-ochre vs cool twilight slate-indigo facets."""
    x, y, z = pos_t
    nx, ny, nz = n_t
    sun_dot = max(0.0, -0.45 * nx + 0.55 * ny - 0.45 * nz)
    front_warm = max(0.0, 0.25 * nx + 0.28 * ny + 0.84 * nz)
    cool_sky = max(0.0, 0.58 * nx + 0.32 * ny - 0.38 * nz)

    if y > -1.55:
        if front_warm > 0.28 or sun_dot > 0.26:
            return rng.choice(["#d9ae7e", "#c79968", "#e6be8c", "#b5865a"]), 0.03
        return rng.choice(["#947458", "#80654f", "#a68262"]), 0.02

    if ny < -0.60 and rng.random() < 0.68:
        return rng.choice(["#465678", "#504b6b", "#3d4c6e"]), 0.0

    if y < -9.2:
        if front_warm > 0.30:
            return rng.choice(["#b58d6b", "#9e7a5f", "#c99f78"]), 0.02
        return rng.choice(["#6278a6", "#728ab8", "#546791"]), 0.01

    if front_warm > 0.34 or sun_dot > 0.32:
        return rng.choice(["#c49870", "#ae8460", "#d6aa7e", "#997558"]), 0.03
    if cool_sky > 0.30:
        return rng.choice(["#6e84b3", "#7e95c4", "#5d729e"]), 0.01
    return rng.choice(["#596b91", "#6b617a", "#4e5e82", "#7a6868"]), 0.01


def plateau_turf_color_fn(pos_t, n_t, rng):
    x, y, z = pos_t
    r = math.hypot(x, z)
    ang = math.atan2(z, x)
    rmax = max(0.5, rim_radius_at(ang))
    rn = r / rmax

    for wn in WATERFALL_NOTCHES:
        da = wrap_angle(ang - wn["ang"])
        if rn > 0.42 and abs(da) < wn["width_ang"] * 0.72:
            return rng.choice(["#4c778c", "#6294ab", "#3b5f73"]), 0.04

    if rn > 0.88:
        return rng.choice(["#9e845f", "#667c3b", "#b2946a", "#536931"]), 0.02
    if rn < 0.46:
        return rng.choice(["#b5b64e", "#ceb954", "#8fa040", "#dec860"]), 0.03
    return rng.choice(["#558236", "#6b963e", "#436b2c", "#82a043", "#98a647"]), 0.02


def dais_stone_color_fn(pos_t, n_t, rng):
    """Bright warm travertine-limestone temple steps contrasting strongly with grass & dark monolith."""
    nx, ny, nz = n_t
    if ny > 0.65:
        return rng.choice(["#ecd7b4", "#dfc49a", "#f5e3c4", "#cfa97e"]), 0.05
    if nz > 0.30 or nx < -0.25:
        return rng.choice(["#cca87f", "#b8936c", "#dbb78c"]), 0.03
    return rng.choice(["#867164", "#726058", "#967e6d"]), 0.01


def monolith_body_color_fn(pos_t, n_t, rng):
    """Sculptural chiseled slate-obsidian with readable sunlit bevels & rich dark recessed face."""
    nx, ny, nz = n_t
    front = max(0.0, nz)
    bevel = abs(nx) * abs(nz)
    if ny > 0.65:
        return rng.choice(["#7380a1", "#8a94b0", "#b39d82"]), 0.04
    if bevel > 0.30:
        return rng.choice(["#6e7b9e", "#877c86", "#9c8772", "#5c6a8c"]), 0.04
    if front > 0.68:
        return rng.choice(["#2a334d", "#333d59", "#3c4461", "#242c42"]), 0.02
    if nx < -0.42:
        return rng.choice(["#5c6078", "#6e6878", "#7d7174", "#4f5670"]), 0.02
    return rng.choice(["#384463", "#465275", "#2f3954"]), 0.01


def menhir_color_fn(pos_t, n_t, rng):
    nx, ny, nz = n_t
    if ny > 0.55:
        return rng.choice(["#b59e84", "#c7ae90", "#968575"]), 0.03
    if nz > 0.30 or nx < -0.25:
        return rng.choice(["#697494", "#7c8099", "#8c7f82"]), 0.02
    return rng.choice(["#46516e", "#546080", "#3b4561"]), 0.01


# ---------------------------------------------------------------------------
# Carved Gold-Leaf Runes + Sanctuary Olive Trees for Scale
# ---------------------------------------------------------------------------
def add_carved_monolith_runes(solid_list, glow_list, rng):
    rune_rank = 0

    def rune_segment(p0, p1, face_sign, width=0.11, emit_s=1.18):
        nonlocal rune_rank
        rune_rank += 1
        v0, v1 = Vector(p0), Vector(p1)
        mid = (v0 + v1) * 0.5
        d = v1 - v0
        ln = max(0.08, d.length)
        d.normalize()
        # Surface normal of front/back monolith face (including subtle slope along Y)
        p_press = kit.compute_shingle_pressure(2, width, 9000 + rune_rank, extra_bias=0.65)
        solid_list.append(
            kit.make_stroke(
                pos=[mid.x, mid.y, mid.z],
                dir_vec=[d.x, d.y, d.z],
                normal=[0.0, 0.0, float(face_sign)],
                length=ln * 1.10,
                width=width,
                color=rng.choice(["#ffde8c", "#ffc45e", "#ffefc0"]),
                emit=emit_s,
                unlit=True,
                brush="liner",
                pressure=p_press,
                facing=kit.STROKE_FACING["SURFACE"],
                body=kit.STROKE_BODY["GOLD_LEAF"],
                layer_pass=2,
                lift=0.048,
                delay=kit.front_at([mid.x, mid.y, mid.z], rng.random(), FRONT_ORIGIN, FRONT_RADIUS),
                seed=rng.random(),
            )
        )
        glow_list.append(
            kit.make_stroke(
                pos=[mid.x, mid.y, mid.z],
                dir_vec=[d.x, d.y, d.z],
                normal=[0.0, 0.0, float(face_sign)],
                length=ln * 1.16,
                width=width * 1.65,
                color="#ffb852",
                emit=0.78,
                unlit=True,
                brush="round",
                pressure=p_press + 0.15,
                facing=kit.STROKE_FACING["SURFACE"],
                body=kit.STROKE_BODY["GOLD_LEAF"],
                layer_pass=2,
                lift=0.068,
                delay=kit.front_at([mid.x, mid.y, mid.z], rng.random(), FRONT_ORIGIN, FRONT_RADIUS),
                seed=rng.random(),
            )
        )

    for face_sign in (1.0, -1.0):
        def z_at(y):
            # Exact monolith front/back surface Z + crisp 0.028u clearance above stone shingles
            return face_sign * (monolith_rz_at(y) + 0.028)

        for seg_y0, seg_y1 in [(3.65, 4.50), (5.75, 6.45), (7.50, 8.10), (9.50, 9.95)]:
            rune_segment((0.0, seg_y0, z_at(seg_y0)), (0.0, seg_y1, z_at(seg_y1)), face_sign, width=0.095, emit_s=1.08)

        # 1) Upper Crown Diamond (y = 10.0 .. 11.15)
        yc = 10.55
        pts_d = [
            (0.0, yc + 0.54, z_at(yc + 0.54)),
            (0.46, yc, z_at(yc)),
            (0.0, yc - 0.54, z_at(yc - 0.54)),
            (-0.46, yc, z_at(yc)),
        ]
        for i in range(4):
            rune_segment(pts_d[i], pts_d[(i + 1) % 4], face_sign, width=0.115, emit_s=1.30)

        # 2) Mid Sanctuary Emblem (y = 8.25 .. 9.55)
        ym = 8.85
        rune_segment((-0.58, ym - 0.25, z_at(ym - 0.25)), (0.0, ym + 0.48, z_at(ym + 0.48)), face_sign, width=0.115, emit_s=1.24)
        rune_segment((0.58, ym - 0.25, z_at(ym - 0.25)), (0.0, ym + 0.48, z_at(ym + 0.48)), face_sign, width=0.115, emit_s=1.24)
        rune_segment((-0.50, ym - 0.44, z_at(ym - 0.44)), (0.50, ym - 0.44, z_at(ym - 0.44)), face_sign, width=0.105, emit_s=1.16)

        # 3) Lower Origin Gate Seal (y = 4.6 .. 5.65)
        yl = 5.10
        rune_segment((-0.52, yl - 0.50, z_at(yl - 0.50)), (-0.52, yl + 0.42, z_at(yl + 0.42)), face_sign, width=0.105, emit_s=1.18)
        rune_segment((0.52, yl - 0.50, z_at(yl - 0.50)), (0.52, yl + 0.42, z_at(yl + 0.42)), face_sign, width=0.105, emit_s=1.18)
        rune_segment((-0.56, yl + 0.42, z_at(yl + 0.42)), (0.56, yl + 0.42, z_at(yl + 0.42)), face_sign, width=0.105, emit_s=1.18)
        rune_segment((-0.26, yl - 0.04, z_at(yl - 0.04)), (0.26, yl - 0.04, z_at(yl - 0.04)), face_sign, width=0.092, emit_s=1.08)


def add_sanctuary_trees(solid_list, rng):
    """3 sculpted painterly Mediterranean olive trees with finer solid-core foliage dabs & monotonic pressure."""
    fol_rank = 0
    for ts in OLIVE_TREE_SPECS:
        r_t = random.Random(ts["seed"])
        bx, _, bz = ts["pos"]
        by = plateau_height_at(bx, bz) - 0.05
        lx, lz = ts["lean"]
        h = ts["h"]

        # Twisted warm bark trunk
        trunk_pts = [
            (bx, by, bz),
            (bx + lx * 0.35, by + h * 0.35, bz + lz * 0.35),
            (bx + lx * 0.75, by + h * 0.68, bz + lz * 0.70),
            (bx + lx * 0.95, by + h * 0.92, bz + lz * 0.90),
        ]
        kit.sample_curve_to_strokes(
            trunk_pts,
            solid_list,
            count=24,
            palette=["#785a42", "#8e6c4f", "#5e4635", "#a17d5d"],
            brushes=("knife", "flat2"),
            length_scale=1.32,
            width=0.22,
            jitter_radius=0.05,
            facing=kit.STROKE_FACING["RIBBON"],
            front_origin=FRONT_ORIGIN,
            front_radius=FRONT_RADIUS,
            seed=ts["seed"] + 5,
        )

        # Layered sunlit painterly foliage canopy puffs (outer shell sits outside inner 0.74x BVH proxy core)
        cx, cy, cz = bx + lx, by + h * 0.95, bz + lz
        cr = ts["crown_r"]
        puffs = [
            (cx, cy + 0.45, cz, cr * 0.95, cr * 0.65),
            (cx - cr * 0.55, cy + 0.05, cz + 0.35, cr * 0.72, cr * 0.52),
            (cx + cr * 0.52, cy + 0.12, cz - 0.25, cr * 0.68, cr * 0.48),
        ]
        for px, py, pz, rx, ry in puffs:
            for k in range(86):
                fol_rank += 1
                th = (k * 2.39996323 + r_t.uniform(-0.18, 0.18)) % (math.pi * 2.0)
                ph = r_t.uniform(-0.62, 1.32)
                rad = r_t.uniform(0.76, 1.06)
                dx = math.cos(th) * math.cos(ph) * rx * rad
                dy = math.sin(ph) * ry * rad
                dz = math.sin(th) * math.cos(ph) * rx * rad
                if dy > ry * 0.25:
                    col = r_t.choice(["#b8ba4c", "#d2c858", "#8ea340", "#9cb046"])
                elif dy > -ry * 0.15:
                    col = r_t.choice(["#558638", "#6b9940", "#45702e", "#7ba142"])
                else:
                    col = r_t.choice(["#315428", "#3d632e", "#284522"])
                ln = r_t.uniform(0.36, 0.68)
                wd = r_t.uniform(0.22, 0.38)
                # Gentle convex puff curvature so leaves wrap organically around canopy
                k_curv = round(min(1.4, 0.75 / max(0.55, rx)), 4)
                solid_list.append(
                    kit.make_stroke(
                        pos=(px + dx, py + dy, pz + dz),
                        dir_vec=(-math.sin(th), r_t.uniform(-0.22, 0.30), math.cos(th)),
                        normal=(dx, dy + 0.45, dz),
                        length=ln,
                        width=wd,
                        color=col,
                        brush=r_t.choice(["dab", "dab2", "flat2", "round2"]),
                        pressure=kit.compute_shingle_pressure(1, wd, 20000 + fol_rank),
                        facing=kit.STROKE_FACING["SURFACE"],
                        motion=kit.STROKE_MOTION["WIND"],
                        body=kit.STROKE_BODY["FOLIAGE"],
                        bend=r_t.uniform(-0.14, 0.14),
                        lift=0.0,
                        sway=0.35,
                        delay=kit.front_at((px + dx, py + dy, pz + dz), r_t.random(), FRONT_ORIGIN, FRONT_RADIUS),
                        seed=r_t.random(),
                        curvature=(k_curv, k_curv),
                    )
                )


def add_waterfalls_and_mist(water_list, rng):
    for w_idx, wn in enumerate(WATERFALL_NOTCHES):
        ang = wn["ang"]
        rr = rim_radius_at(ang)
        sx, sz = math.cos(ang) * (rr * 0.96), math.sin(ang) * (rr * 0.96)
        sy = plateau_height_at(sx * 0.90, sz * 0.90) - 0.04
        out_x, out_z = math.cos(ang), math.sin(ang)
        tan_x, tan_z = -out_z, out_x

        # Organic gently-curving stream fed from near the dais out to the cliff notch
        stream_pts = []
        for s in range(13):
            f = s / 12.0
            r_cur = rr * (0.44 + 0.54 * f)
            wiggle = math.sin(f * math.pi) * 0.14 * (1 if w_idx == 0 else -1)
            a_cur = ang + wiggle
            px = math.cos(a_cur) * r_cur
            pz = math.sin(a_cur) * r_cur
            py = plateau_height_at(px, pz) + 0.11
            stream_pts.append((px, py, pz))
        kit.sample_curve_to_strokes(
            stream_pts,
            water_list,
            count=58,
            palette=["#6cb6d9", "#9be2f5", "#ccf3ff", "#5298bd"],
            brushes=("wash", "flat2", "round2"),
            length_scale=1.45,
            width=0.38,
            jitter_radius=0.10,
            facing=kit.STROKE_FACING["SURFACE"],
            emit=0.22,
            motion=kit.STROKE_MOTION["SWIRL"],
            body=kit.STROKE_BODY["WATER"],
            sway=0.22,
            front_origin=FRONT_ORIGIN,
            front_radius=FRONT_RADIUS,
            seed=5100 + w_idx * 41,
        )

        # Wide luminous painterly cascade curtain (finer multi-ribbon flow)
        drop = wn["drop"]
        for col_i in range(5):
            lateral = (col_i - 2.0) * 0.27
            fall_pts = []
            for k in range(16):
                f = k / 15.0
                fx = sx + out_x * (0.25 + f * 1.55) + tan_x * lateral
                fz = sz + out_z * (0.25 + f * 1.55) + tan_z * lateral
                fy = sy - (f ** 1.38) * drop
                fall_pts.append((fx, fy, fz))
            kit.sample_curve_to_strokes(
                fall_pts,
                water_list,
                count=36,
                palette=["#88cfee", "#c0ecfc", "#e8f9ff", "#64aad0"],
                brushes=("wash", "flat2", "liner"),
                length_scale=1.55,
                width=0.30 if col_i in (1, 2, 3) else 0.20,
                jitter_radius=0.07,
                facing=kit.STROKE_FACING["RIBBON"],
                emit=0.26,
                motion=kit.STROKE_MOTION["WIND"],
                body=kit.STROKE_BODY["WATER"],
                sway=0.35,
                front_origin=FRONT_ORIGIN,
                front_radius=FRONT_RADIUS,
                seed=5200 + w_idx * 100 + col_i * 17,
            )

        # Airy dispersing mist veil at cascade bottom
        mx = sx + out_x * 1.75
        mz = sz + out_z * 1.75
        my = sy - drop + 0.8
        for _ in range(22):
            water_list.append(
                kit.make_stroke(
                    pos=(mx + rng.uniform(-1.5, 1.5), my + rng.uniform(-0.7, 1.5), mz + rng.uniform(-1.5, 1.5)),
                    dir_vec=(rng.uniform(-1, 1), rng.uniform(-0.2, 0.3), rng.uniform(-1, 1)),
                    normal=(out_x, 0.25, out_z),
                    length=rng.uniform(0.95, 1.75),
                    width=rng.uniform(0.55, 1.05),
                    color=rng.choice(["#9ad0e8", "#cfeef9", "#80b6d1"]),
                    emit=0.14,
                    brush="wash",
                    facing=kit.STROKE_FACING["BILLBOARD"],
                    motion=kit.STROKE_MOTION["SWIRL"],
                    body=kit.STROKE_BODY["WATER"],
                    sway=0.25,
                    delay=0.72,
                    seed=rng.random(),
                )
            )


def add_framing_orbits_and_crown_glow(orbit_list, glow_list, rng):
    """
    Clean unobstructed framing:
    - 1 grand sacred astrolabe ring behind/framing the monolith crown & shoulders
    - 1 lower equatorial buoyancy ring encircling the floating keel waist
    - 1 luminous golden levitation core nestled inside the split capstone rift (y = 12.30)
    - Radiant 4-point golden star-diamond hovering above the pyramid apex (y = 16.95)
    """
    rot1 = Euler((1.40, 0.0, 0.10), "XYZ").to_matrix()
    pts1 = []
    for i in range(96):
        a = (i / 96.0) * math.pi * 2.0
        v = rot1 @ Vector((math.cos(a) * 7.35, 0.0, math.sin(a) * 7.35))
        pts1.append((v.x, 10.35 + v.y, v.z - 2.1))
    kit.sample_curve_to_strokes(
        pts1,
        orbit_list,
        count=148,
        palette=["#ffda88", "#ffedc0", "#f5a84e"],
        brushes=("liner", "round"),
        length_scale=1.30,
        width=0.17,
        jitter_radius=0.04,
        facing=kit.STROKE_FACING["RIBBON"],
        emit=1.22,
        unlit=True,
        body=kit.STROKE_BODY["GOLD_LEAF"],
        closed=True,
        front_origin=FRONT_ORIGIN,
        front_radius=FRONT_RADIUS,
        seed=6101,
    )

    rot2 = Euler((0.08, 0.0, -0.06), "XYZ").to_matrix()
    pts2 = []
    for i in range(96):
        a = (i / 96.0) * math.pi * 2.0
        v = rot2 @ Vector((math.cos(a) * 12.6, 0.0, math.sin(a) * 12.6))
        pts2.append((v.x, -5.4 + v.y, v.z))
    kit.sample_curve_to_strokes(
        pts2,
        orbit_list,
        count=120,
        palette=["#f2a852", "#ffdd96", "#88cceb"],
        brushes=("liner",),
        length_scale=0.95,
        width=0.12,
        jitter_radius=0.05,
        facing=kit.STROKE_FACING["RIBBON"],
        emit=0.90,
        unlit=True,
        body=kit.STROKE_BODY["GOLD_LEAF"],
        closed=True,
        front_origin=FRONT_ORIGIN,
        front_radius=FRONT_RADIUS,
        seed=6188,
    )

    # Compact luminous golden levitation core nestled inside the clean 1.50u split capstone rift
    for _ in range(16):
        th = rng.random() * math.pi * 2.0
        ph = rng.uniform(-0.65, 0.65)
        rad = rng.uniform(0.08, 0.36)
        glow_list.append(
            kit.make_stroke(
                pos=(math.cos(th) * rad, 12.30 + math.sin(ph) * 0.22, math.sin(th) * rad),
                dir_vec=(-math.sin(th), 0.15, math.cos(th)),
                normal=(0.0, 0.0, 1.0),
                length=rng.uniform(0.38, 0.72),
                width=rng.uniform(0.20, 0.36),
                color=rng.choice(["#fff6d6", "#ffde88", "#ffc05c"]),
                emit=1.55,
                unlit=True,
                brush="round",
                facing=kit.STROKE_FACING["BILLBOARD"],
                body=kit.STROKE_BODY["GOLD_LEAF"],
                delay=0.35,
                seed=rng.random(),
            )
        )
    for cx_s, cz_s in [(0.75, 0.50), (-0.75, 0.50), (0.75, -0.50), (-0.75, -0.50)]:
        kit.sample_curve_to_strokes(
            [(cx_s, 11.65, cz_s), (cx_s * 0.72, 12.30, cz_s * 0.72), (cx_s, 12.95, cz_s)],
            glow_list,
            count=6,
            palette=["#ffebb3", "#ffc864"],
            brushes=("liner",),
            length_scale=1.28,
            width=0.08,
            jitter_radius=0.025,
            facing=kit.STROKE_FACING["RIBBON"],
            emit=1.25,
            unlit=True,
            body=kit.STROKE_BODY["GOLD_LEAF"],
            front_origin=FRONT_ORIGIN,
            front_radius=FRONT_RADIUS,
            seed=6255 + int(cx_s * 10 + cz_s * 20),
        )

    # Radiant golden 4-point star-diamond hovering cleanly above the pyramid apex (y = 16.95)
    star_y = 16.95
    for d_vec, ln, wd in [
        ((0.0, 1.0, 0.0), 1.45, 0.16),
        ((1.0, 0.0, 0.0), 0.95, 0.14),
        ((0.0, 0.0, 1.0), 0.95, 0.14),
    ]:
        glow_list.append(
            kit.make_stroke(
                pos=(0.0, star_y, 0.0),
                dir_vec=d_vec,
                normal=(0.0, 0.0, 1.0),
                length=ln,
                width=wd,
                color="#fff3cc",
                emit=1.55,
                unlit=True,
                brush="liner",
                facing=kit.STROKE_FACING["RIBBON"],
                body=kit.STROKE_BODY["GOLD_LEAF"],
                delay=0.45,
                seed=rng.random(),
            )
        )
    kit.add_halo_ring(
        glow_list,
        center=(0.0, star_y, 0.0),
        radius=0.85,
        count=12,
        color="#ffd984",
        emit=1.15,
        brush="round",
        width=0.11,
        arc_fill=0.46,
        speed=0.28,
        body=kit.STROKE_BODY["GOLD_LEAF"],
        rng=rng,
    )

    # Sparse tasteful golden fireflies drifting near the monolith & trees
    for _ in range(42):
        a = rng.random() * math.pi * 2.0
        rad = rng.uniform(4.2, 11.2)
        y = rng.uniform(2.0, 14.2)
        glow_list.append(
            kit.make_stroke(
                pos=(math.cos(a) * rad, y, math.sin(a) * rad),
                dir_vec=(0.0, 1.0, 0.0),
                normal=(0.0, 0.0, 1.0),
                length=rng.uniform(0.16, 0.28),
                width=rng.uniform(0.12, 0.22),
                color=rng.choice(["#ffe5ac", "#ffc16a", "#bceeff"]),
                emit=1.18,
                unlit=True,
                brush="dot",
                facing=kit.STROKE_FACING["BILLBOARD"],
                motion=kit.STROKE_MOTION["SWIRL"],
                body=kit.STROKE_BODY["GOLD_LEAF"],
                sway=0.35,
                delay=0.55,
                seed=rng.random(),
            )
        )


def build_hover_fragments(proxy_col, layers, bake_self_ao: bool = True):
    """
    Builds 8 animated hovering rock shard layers (`fragment_0`..`fragment_7`) in local (0,0,0)
    coordinates matching BlenderOriginsSanctuary's fragOffsets animation groups.
    Bakes local self-AO per fragment so local (0,0,0) proxies never pollute the island BVH!
    """
    frag_preview_offsets = [
        [-14.6, 1.6, 5.2],
        [14.8, 2.4, 4.4],
        [-13.2, -3.2, -6.5],
        [13.6, -2.6, -5.8],
        [-8.2, 6.2, -10.2],
        [8.8, 5.8, -9.6],
        [-11.2, -5.8, 6.8],
        [11.4, -5.2, 6.2],
    ]
    frag_proxies = []
    for idx in range(8):
        rng_f = random.Random(7100 + idx * 37)
        bm_f = bmesh.new()
        bmesh.ops.create_cone(
            bm_f, cap_ends=True, cap_tris=True, segments=7, radius1=1.10, radius2=0.14, depth=2.2
        )
        bm_f.transform(Euler((math.pi, 0.0, 0.0), "XYZ").to_matrix().to_4x4())
        for v in bm_f.verts:
            v.co.x *= rng_f.uniform(0.80, 1.20)
            v.co.y *= rng_f.uniform(0.80, 1.20)
        sc = rng_f.uniform(0.82, 1.30)
        bm_f.transform(Matrix.Diagonal((sc, sc * 0.9, sc * 1.15, 1.0)))
        obj_f = _link_bmesh(bm_f, f"Proxy_HoverFragment_{idx}", proxy_col, recalc=True)
        frag_proxies.append(obj_f)

        frag_strokes = []
        kit.sample_mesh_to_strokes(
            obj_f,
            frag_strokes,
            count=115,
            color_fn=lambda p, n, r: (
                (r.choice(["#c4a26c", "#839644", "#d6b078"]), 0.03)
                if n[1] > 0.50
                else (r.choice(["#62759e", "#4b5a7d", "#9e7c5c"]), 0.01)
            ),
            brushes=("knife", "knife2", "flat", "flat2"),
            length_range=(0.26, 0.50),
            width_ratio=0.50,
            flow="contour",
            under=True,
            top=True,
            under_scale=1.28,
            top_scale=0.54,
            bed_ratio=0.60,
            top_ratio=0.22,
            lift=0.0,
            dir_jitter=0.14,
            front_origin=(0.0, 0.0, 0.0),
            front_radius=3.5,
            seed=7200 + idx * 29,
        )
        if bake_self_ao:
            kit.bake_bvh_contact_ao_and_shadows(
                {f"fragment_{idx}": frag_strokes},
                sanctuary_id="origins",
                proxy_objects=[obj_f],
                layer_modes={f"fragment_{idx}": "opaque"},
                ao_rays=8,
                ao_radius=2.8,
                sun_rays=5,
                sun_distance=10.0,
                cone_tan=0.036,
                ao_min=0.26,
                emit_skip_threshold=0.10,
                color_grounding=0.14,
                include_stroke_occluders=True,
            )
        layers[f"fragment_{idx}"] = frag_strokes
    return frag_preview_offsets, frag_proxies


def build_origins_scene(
    paint_style_id: str = "gold-leaf",
    bake_bvh_ao: bool = True,
    export_json: bool = False,
    save_blend: bool = False,
):
    kit.setup_sanctuary_environment("origins", paint_style_id=paint_style_id, clear_existing=True)
    configure_fast_eevee()
    proxy_col = kit.get_or_create_collection("Guide_Proxies", hide=True)

    island_proxies = build_island_proxies(proxy_col)
    monolith_proxies = build_monolith_proxies(proxy_col)
    bpy.context.view_layer.update()

    # Collect ONLY static world-space proxies for shared island BVH (excluding local-origin hover fragments!)
    static_world_proxies = [
        island_proxies["plateau"],
        island_proxies["keel"],
        *island_proxies["sub_spires"],
        *island_proxies["outcrops"],
        *island_proxies["keel_shards"],
        monolith_proxies["dais"],
        monolith_proxies["promenade"],
        monolith_proxies["monolith"],
        monolith_proxies["capstone"],
        *monolith_proxies["menhirs"],
        *monolith_proxies["tree_proxies"],
    ]

    rng = random.Random(41093)
    layers = {"solid": [], "water": [], "glow": [], "orbit": []}
    for i in range(8):
        layers[f"fragment_{i}"] = []

    # --- 1. FLOATING ISLAND KEEL, SUB-SPIRES, OUTCROPS & PLATEAU ---
    kit.sample_mesh_to_strokes(
        island_proxies["keel"],
        layers["solid"],
        count=4600,
        color_fn=cliff_rock_color_fn,
        brushes=("knife", "knife2", "flat", "flat2"),
        length_range=(0.62, 1.15),
        width_ratio=0.50,
        flow="strata",
        under=True,
        top=True,
        under_scale=1.34,
        top_scale=0.56,
        bed_ratio=0.65,
        top_ratio=0.28,
        lift=0.0,
        dir_jitter=0.18,
        recalc_normals=False,
        front_origin=FRONT_ORIGIN,
        front_radius=FRONT_RADIUS,
        seed=1101,
    )

    for r_idx, r_pts in enumerate(island_proxies["ridge_lines_3js"]):
        kit.sample_curve_to_strokes(
            r_pts,
            layers["solid"],
            count=26,
            palette=["#c2986e", "#d8af82", "#7589b8", "#9c7b60"],
            brushes=("knife", "knife2"),
            length_scale=1.38,
            width=0.28,
            jitter_radius=0.05,
            facing=kit.STROKE_FACING["RIBBON"],
            front_origin=FRONT_ORIGIN,
            front_radius=FRONT_RADIUS,
            seed=1200 + r_idx * 13,
        )

    for idx, sp_obj in enumerate(island_proxies["sub_spires"]):
        kit.sample_mesh_to_strokes(
            sp_obj,
            layers["solid"],
            count=420,
            color_fn=cliff_rock_color_fn,
            brushes=("knife", "knife2", "flat2"),
            length_range=(0.48, 0.90),
            width_ratio=0.49,
            flow="upward",
            under=True,
            top=True,
            under_scale=1.30,
            top_scale=0.54,
            bed_ratio=0.65,
            top_ratio=0.25,
            lift=0.0,
            dir_jitter=0.16,
            front_origin=FRONT_ORIGIN,
            front_radius=FRONT_RADIUS,
            seed=1300 + idx * 29,
        )

    for idx, oc_obj in enumerate(island_proxies["outcrops"]):
        kit.sample_mesh_to_strokes(
            oc_obj,
            layers["solid"],
            count=160,
            color_fn=cliff_rock_color_fn,
            brushes=("knife", "flat", "flat2"),
            length_range=(0.38, 0.72),
            width_ratio=0.52,
            flow="contour",
            under=True,
            top=True,
            under_scale=1.28,
            top_scale=0.54,
            bed_ratio=0.60,
            top_ratio=0.25,
            lift=0.0,
            dir_jitter=0.16,
            front_origin=FRONT_ORIGIN,
            front_radius=FRONT_RADIUS,
            seed=1400 + idx * 19,
        )

    for idx, sh_obj in enumerate(island_proxies["keel_shards"]):
        kit.sample_mesh_to_strokes(
            sh_obj,
            layers["solid"],
            count=220,
            color_fn=cliff_rock_color_fn,
            brushes=("knife", "knife2", "flat2"),
            length_range=(0.36, 0.68),
            width_ratio=0.50,
            flow="upward",
            under=True,
            top=True,
            under_scale=1.28,
            top_scale=0.52,
            bed_ratio=0.60,
            top_ratio=0.25,
            lift=0.0,
            dir_jitter=0.15,
            front_origin=FRONT_ORIGIN,
            front_radius=FRONT_RADIUS,
            seed=1500 + idx * 31,
        )

    # Warm sunlit stone rim crown separating plateau from cliff underside
    rim_pts = []
    for i in range(120):
        ang = (i / 120.0) * math.pi * 2.0
        rr = rim_radius_at(ang) * 0.99
        rx, rz = math.cos(ang) * rr, math.sin(ang) * rr
        ry = plateau_height_at(rx, rz) - 0.05
        rim_pts.append((rx, ry, rz))
    kit.sample_curve_to_strokes(
        rim_pts,
        layers["solid"],
        count=260,
        palette=["#d6aa7a", "#e6bf8d", "#b58b62", "#967658"],
        brushes=("knife", "flat2"),
        length_scale=1.35,
        width=0.34,
        jitter_radius=0.05,
        facing=kit.STROKE_FACING["SURFACE"],
        closed=True,
        front_origin=FRONT_ORIGIN,
        front_radius=FRONT_RADIUS,
        seed=1605,
    )

    # Upper plateau turf + fine grass blades (leaving dais & front promenade stone clear)
    kit.sample_mesh_to_strokes(
        island_proxies["plateau"],
        layers["solid"],
        count=2900,
        color_fn=plateau_turf_color_fn,
        brushes=("dab", "dab2", "flat2", "round2"),
        length_range=(0.44, 0.82),
        width_ratio=0.56,
        flow="contour",
        under=True,
        top=True,
        under_scale=1.34,
        top_scale=0.55,
        bed_ratio=0.65,
        top_ratio=0.28,
        body=kit.STROKE_BODY["FOLIAGE"],
        lift=0.0,
        dir_jitter=0.20,
        recalc_normals=False,
        front_origin=FRONT_ORIGIN,
        front_radius=FRONT_RADIUS,
        seed=1701,
        filter_fn=lambda p, n, r: (math.hypot(p[0], p[2]) > 4.6) and not (p[2] > 4.2 and abs(p[0]) < 1.8),
    )

    rng_g = random.Random(1801)
    for _ in range(620):
        ang = rng_g.random() * math.pi * 2.0
        rmax = rim_radius_at(ang) * 0.89
        rad = 5.4 + math.sqrt(rng_g.random()) * max(1.0, rmax - 5.4)
        if any(abs(wrap_angle(ang - wn["ang"])) < wn["width_ang"] * 0.85 for wn in WATERFALL_NOTCHES):
            continue
        gx, gz = math.cos(ang) * rad, math.sin(ang) * rad
        if gz > 4.2 and abs(gx) < 2.0:
            continue
        gy = plateau_height_at(gx, gz) + 0.18
        col = rng_g.choice(["#c4b54e", "#dcc95c", "#99a640"]) if rad < 8.2 else rng_g.choice(["#558236", "#6b963e", "#436b2c"])
        lean_a = ang + rng_g.uniform(-0.7, 0.7)
        layers["solid"].append(
            kit.make_stroke(
                pos=(gx, gy, gz),
                dir_vec=(math.cos(lean_a) * 0.25, 1.0, math.sin(lean_a) * 0.25),
                normal=(math.sin(lean_a), 0.25, -math.cos(lean_a)),
                length=rng_g.uniform(0.38, 0.66),
                width=rng_g.uniform(0.09, 0.15),
                color=col,
                brush="blade",
                facing=kit.STROKE_FACING["RIBBON"],
                motion=kit.STROKE_MOTION["WIND"],
                body=kit.STROKE_BODY["FOLIAGE"],
                bend=rng_g.uniform(0.14, 0.28),
                sway=rng_g.uniform(0.30, 0.60),
                delay=kit.front_at((gx, gy, gz), rng_g.random(), FRONT_ORIGIN, FRONT_RADIUS),
                seed=rng_g.random(),
            )
        )

    # Gold-leaf tectonic veins on deep basalt keel
    for f_i, rib_idx in enumerate([1, 4, 8]):
        pts = island_proxies["ridge_lines_3js"][rib_idx][2:8]
        kit.sample_curve_to_strokes(
            pts,
            layers["solid"],
            count=22,
            palette=["#f09c3c", "#ffd06c", "#db8028"],
            brushes=("liner",),
            length_scale=1.32,
            width=0.14,
            jitter_radius=0.03,
            facing=kit.STROKE_FACING["RIBBON"],
            emit=1.02,
            unlit=True,
            body=kit.STROKE_BODY["GOLD_LEAF"],
            front_origin=FRONT_ORIGIN,
            front_radius=FRONT_RADIUS,
            seed=1900 + f_i * 23,
        )

    # Hanging roots along outer cliff overhang (solid-core brushes only — zero dryRound!)
    rng_rt = random.Random(1988)
    for i in range(12):
        ang = (i / 12.0) * math.pi * 2.0 + 0.14
        if any(abs(wrap_angle(ang - wn["ang"])) < 0.22 for wn in WATERFALL_NOTCHES):
            continue
        rr = rim_radius_at(ang) * 0.96
        rx, rz = math.cos(ang) * rr, math.sin(ang) * rr
        ry = plateau_height_at(rx * 0.92, rz * 0.92) - 1.2
        drop = rng_rt.uniform(3.0, 5.8)
        pts = [(rx + math.sin(k * 0.7) * 0.22, ry - (k / 5.0) * drop, rz + math.cos(k * 0.7) * 0.22) for k in range(6)]
        kit.sample_curve_to_strokes(
            pts,
            layers["solid"],
            count=10,
            palette=["#755942", "#8c6b4f", "#594333"],
            brushes=("liner", "round2"),
            length_scale=1.28,
            width=0.12,
            jitter_radius=0.04,
            facing=kit.STROKE_FACING["RIBBON"],
            motion=kit.STROKE_MOTION["WIND"],
            sway=0.35,
            front_origin=FRONT_ORIGIN,
            front_radius=FRONT_RADIUS,
            seed=2050 + i * 11,
        )

    # --- 2. MONUMENTAL STEPPED DAIS, PROMENADE, MONOLITH, CAPSTONE, MENHIRS & TREES ---
    kit.sample_mesh_to_strokes(
        monolith_proxies["dais"],
        layers["solid"],
        count=1450,
        color_fn=dais_stone_color_fn,
        brushes=("knife", "knife2", "flat", "flat2"),
        length_range=(0.32, 0.60),
        width_ratio=0.50,
        flow="contour",
        under=True,
        top=True,
        under_scale=1.26,
        top_scale=0.52,
        bed_ratio=0.65,
        top_ratio=0.28,
        lift=0.0,
        dir_jitter=0.14,
        front_origin=FRONT_ORIGIN,
        front_radius=FRONT_RADIUS,
        seed=2201,
    )

    kit.sample_mesh_to_strokes(
        monolith_proxies["promenade"],
        layers["solid"],
        count=440,
        color_fn=dais_stone_color_fn,
        brushes=("knife", "flat", "flat2"),
        length_range=(0.24, 0.46),
        width_ratio=0.52,
        flow="contour",
        under=True,
        top=True,
        under_scale=1.22,
        top_scale=0.52,
        bed_ratio=0.60,
        top_ratio=0.24,
        lift=0.0,
        dir_jitter=0.12,
        front_origin=FRONT_ORIGIN,
        front_radius=FRONT_RADIUS,
        seed=2260,
    )

    # Solid sculptural monolith shaft
    kit.sample_mesh_to_strokes(
        monolith_proxies["monolith"],
        layers["solid"],
        count=2200,
        color_fn=monolith_body_color_fn,
        brushes=("knife", "knife2", "flat", "flat2"),
        length_range=(0.34, 0.64),
        width_ratio=0.50,
        flow="upward",
        under=True,
        top=True,
        under_scale=1.26,
        top_scale=0.50,
        bed_ratio=0.65,
        top_ratio=0.28,
        lift=0.0,
        dir_jitter=0.12,
        front_origin=FRONT_ORIGIN,
        front_radius=FRONT_RADIUS,
        seed=2301,
    )

    # Gold-leaf chamfer bevel outlines
    for e_idx, edge_pts in enumerate(monolith_proxies["monolith_edges"]):
        is_front = edge_pts[0][2] > 0.0
        kit.sample_curve_to_strokes(
            edge_pts,
            layers["solid"],
            count=30,
            palette=["#ffdc88", "#ffc058", "#ffefc0"] if is_front else ["#d69c4e", "#e8b25e"],
            brushes=("liner", "knife"),
            length_scale=1.28,
            width=0.12 if is_front else 0.09,
            jitter_radius=0.015,
            facing=kit.STROKE_FACING["RIBBON"],
            emit=0.78 if is_front else 0.40,
            unlit=is_front,
            body=kit.STROKE_BODY["GOLD_LEAF"],
            front_origin=FRONT_ORIGIN,
            front_radius=FRONT_RADIUS,
            seed=2400 + e_idx * 17,
        )

    # Horizontal gold trim bands at shoulder (y = 7.15) & upper ledge (y = 11.55)
    for trim_y, rx, rz in [(7.15, 1.59, 1.07), (11.55, 1.27, 0.87)]:
        c = 0.26
        pts = [
            (rx, trim_y, rz * (1 - c)), (rx * (1 - c), trim_y, rz),
            (-rx * (1 - c), trim_y, rz), (-rx, trim_y, rz * (1 - c)),
            (-rx, trim_y, -rz * (1 - c)), (-rx * (1 - c), trim_y, -rz),
            (rx * (1 - c), trim_y, -rz), (rx, trim_y, -rz * (1 - c)),
        ]
        kit.sample_curve_to_strokes(
            pts,
            layers["solid"],
            count=42,
            palette=["#ffdf8c", "#ffc25c", "#fff0c4"],
            brushes=("liner",),
            length_scale=1.30,
            width=0.13,
            jitter_radius=0.015,
            facing=kit.STROKE_FACING["RIBBON"],
            emit=0.92,
            unlit=True,
            closed=True,
            body=kit.STROKE_BODY["GOLD_LEAF"],
            front_origin=FRONT_ORIGIN,
            front_radius=FRONT_RADIUS,
            seed=2550 + int(trim_y * 10),
        )

    # Levitating split capstone crown (y = 13.05 .. 16.05) + gleaming gold pyramid ridges
    kit.sample_mesh_to_strokes(
        monolith_proxies["capstone"],
        layers["solid"],
        count=620,
        color_fn=monolith_body_color_fn,
        brushes=("knife", "knife2", "flat", "flat2"),
        length_range=(0.24, 0.46),
        width_ratio=0.50,
        flow="upward",
        under=True,
        top=True,
        under_scale=1.24,
        top_scale=0.50,
        bed_ratio=0.62,
        top_ratio=0.26,
        lift=0.0,
        dir_jitter=0.12,
        front_origin=FRONT_ORIGIN,
        front_radius=FRONT_RADIUS,
        seed=2601,
    )
    cap_rim = [
        (1.22, 13.05, 0.62), (0.88, 13.05, 0.84), (-0.88, 13.05, 0.84), (-1.22, 13.05, 0.62),
        (-1.22, 13.05, -0.62), (-0.88, 13.05, -0.84), (0.88, 13.05, -0.84), (1.22, 13.05, -0.62),
    ]
    kit.sample_curve_to_strokes(
        cap_rim,
        layers["solid"],
        count=36,
        palette=["#ffe5a2", "#ffc25a", "#fff3cc"],
        brushes=("liner",),
        length_scale=1.30,
        width=0.14,
        jitter_radius=0.015,
        facing=kit.STROKE_FACING["RIBBON"],
        emit=1.20,
        unlit=True,
        closed=True,
        body=kit.STROKE_BODY["GOLD_LEAF"],
        front_origin=FRONT_ORIGIN,
        front_radius=FRONT_RADIUS,
        seed=2680,
    )
    for r_i, (rx, rz) in enumerate([(0.88, 0.84), (-0.88, 0.84), (0.88, -0.84), (-0.88, -0.84)]):
        kit.sample_curve_to_strokes(
            [(rx, 13.05, rz), (rx * 0.90, 13.90, rz * 0.90), (0.0, 16.05, 0.0)],
            layers["solid"],
            count=14,
            palette=["#ffdf8c", "#ffbf56", "#fff1c6"],
            brushes=("liner",),
            length_scale=1.30,
            width=0.10,
            jitter_radius=0.015,
            facing=kit.STROKE_FACING["RIBBON"],
            emit=0.88,
            unlit=True,
            body=kit.STROKE_BODY["GOLD_LEAF"],
            front_origin=FRONT_ORIGIN,
            front_radius=FRONT_RADIUS,
            seed=2690 + r_i * 7,
        )

    add_carved_monolith_runes(layers["solid"], layers["glow"], rng)

    # Standing Menhirs with subtle vertical gold rune accent on each
    for idx, m_obj in enumerate(monolith_proxies["menhirs"]):
        kit.sample_mesh_to_strokes(
            m_obj,
            layers["solid"],
            count=300,
            color_fn=menhir_color_fn,
            brushes=("knife", "knife2", "flat", "flat2"),
            length_range=(0.26, 0.50),
            width_ratio=0.50,
            flow="upward",
            under=True,
            top=True,
            under_scale=1.24,
            top_scale=0.52,
            bed_ratio=0.62,
            top_ratio=0.24,
            lift=0.0,
            dir_jitter=0.13,
            front_origin=FRONT_ORIGIN,
            front_radius=FRONT_RADIUS,
            seed=2700 + idx * 23,
        )
        ms = monolith_proxies["menhir_specs"][idx]
        mx, my, mz = ms["pos"]
        mh = ms["h"]
        kit.sample_curve_to_strokes(
            [(mx, my + 0.8, mz + 0.52), (mx, my + mh * 0.72, mz + 0.44)],
            layers["solid"],
            count=10,
            palette=["#ffda84", "#ffbe58"],
            brushes=("liner",),
            length_scale=1.28,
            width=0.09,
            jitter_radius=0.015,
            facing=kit.STROKE_FACING["RIBBON"],
            emit=0.95,
            unlit=True,
            body=kit.STROKE_BODY["GOLD_LEAF"],
            front_origin=FRONT_ORIGIN,
            front_radius=FRONT_RADIUS,
            seed=2790 + idx * 11,
        )

    # 3 Sculpted Mediterranean Olive Trees for natural island atmosphere & monumental scale
    add_sanctuary_trees(layers["solid"], rng)

    # --- 3. WATERFALLS, UNOBSTRUCTED FRAMING ORBITS, CROWN GLOW & FRAGMENTS ---
    add_waterfalls_and_mist(layers["water"], rng)
    add_framing_orbits_and_crown_glow(layers["orbit"], layers["glow"], rng)
    frag_offsets, _frag_proxies = build_hover_fragments(proxy_col, layers, bake_self_ao=bake_bvh_ao)

    layer_modes = {"solid": "opaque", "water": "translucent", "glow": "additive", "orbit": "additive"}
    layer_offsets = {"solid": (0.0, 0.0, 0.0), "water": (0.0, 0.0, 0.0), "glow": (0.0, 0.0, 0.0), "orbit": (0.0, 0.0, 0.0)}
    for i in range(8):
        layer_modes[f"fragment_{i}"] = "opaque"
        layer_offsets[f"fragment_{i}"] = tuple(frag_offsets[i])

    # --- 4. Dual-BVH Contact AO & Stroke-Accurate Sun Shadow Baking (Static World Proxies + Hover Fragments) ---
    ao_stats = {}
    if bake_bvh_ao:
        frag_occluders = {f"fragment_{i}": layers[f"fragment_{i}"] for i in range(8)}
        frag_occluder_offsets = {f"fragment_{i}": tuple(frag_offsets[i]) for i in range(8)}
        ao_stats = kit.bake_bvh_contact_ao_and_shadows(
            {"solid": layers["solid"], "water": layers["water"]},
            sanctuary_id="origins",
            proxy_objects=static_world_proxies,
            layer_modes={"solid": "opaque", "water": "translucent"},
            ao_rays=10,
            ao_radius=4.6,
            sun_rays=5,
            sun_distance=62.0,
            cone_tan=0.036,
            ao_min=0.20,
            emit_skip_threshold=0.10,
            color_grounding=0.14,
            include_stroke_occluders=True,
            extra_occluder_layers=frag_occluders,
            extra_occluder_offsets_3js=frag_occluder_offsets,
        )

    total = kit.rebuild_blender_stroke_preview(
        "origins",
        layers,
        layer_modes,
        paint_style_id=paint_style_id,
        layer_offsets_3js=layer_offsets,
    )
    frag_total = sum(len(layers[f"fragment_{i}"]) for i in range(8))
    print(
        f"[Origins V2 style={paint_style_id}] total={total} "
        f"(solid={len(layers['solid'])}, water={len(layers['water'])}, "
        f"glow={len(layers['glow'])}, orbit={len(layers['orbit'])}, fragments={frag_total})"
    )

    if export_json:
        kit.export_sanctuary_strokes_json(
            OUT_JSON_PATH,
            sanctuary_id="origins",
            paint_style_id=paint_style_id,
            layers_dict=layers,
            extra_meta={
                "groupOffset": [0.0, 0.0, 0.0],
                "fragmentOffsets": frag_offsets,
                "recommendedStyle": "gold-leaf",
                "surfaceConformingV2": True,
                "creaseAngleDeg": 35.0,
                "bvhAoStats": ao_stats,
                "notes": (
                    "Surface-conforming V2 monumental chamfered slate-obsidian monolith with "
                    "levitating split capstone, carved gold-leaf runes, 3-tier travertine dais "
                    "& promenade, olive sanctuary trees, side waterfalls, and faceted floating-island keel."
                ),
            },
            blend_save_path=OUT_BLEND_PATH if save_blend else None,
        )
        print(f"[Origins Export] Saved {total} strokes -> {OUT_JSON_PATH}")
        if save_blend:
            print(f"[Origins Export] Saved Blender scene -> {OUT_BLEND_PATH}")

    return layers, layer_modes, frag_offsets


if __name__ == "__main__":
    build_origins_scene(
        paint_style_id="gold-leaf",
        bake_bvh_ao=True,
        export_json=True,
        save_blend=True,
    )
