"""
Origins Sanctuary — Iteration 1: Sculpted 3D Floating Island & Inverted Basalt Spire
Port: 9876 | Output: .scratch/sanctuary-debug/blender/renders/origins/iter_01_floating_island.png

Focus:
- True 3D bmesh floating island in Guide_Proxies with:
  1) Multi-lobed sunlit upper mossy-golden plateau (y = +0.15 .. +1.28) with carved waterfall notches
     (keeping front +Z prow clear).
  2) Crisp exposed stone rim lip & overhanging cliff buttresses (y = +0.25 .. -2.4).
  3) Deep 3-tier faceted inverted basalt spire/keel tapering down to y = -14.2, flanked by
     2 secondary stalactite spires for an unmistakable floating-island silhouette.
  4) 3 detached chiseled floating rock shards suspended beneath/beside the keel.
  5) Strong value & color hierarchy separating sunlit plateau, warm ochre-stone rim, slate-indigo
     & bronze-umber basalt facets, and deep overhang shadows from the dark void background.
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
KIT_DIR = os.path.join(REPO_ROOT, ".scratch/sanctuary-debug/blender")
SCRIPTS_DIR = os.path.join(KIT_DIR, "scripts/origins")
RENDERS_DIR = os.path.join(KIT_DIR, "renders/origins")

for p in (KIT_DIR, SCRIPTS_DIR):
    if p not in sys.path:
        sys.path.insert(0, p)

import blender_stroke_kit as kit
import render_sheet

importlib.reload(kit)
importlib.reload(render_sheet)

ISLAND_R = 13.8
FRONT_ORIGIN = (0.0, 2.2, 0.0)
FRONT_RADIUS = 25.0

# 3 curated waterfall notch angles (Three.js atan2(z, x)):
# Front-right (+X, +Z), Front-left (-X, +Z), and Back-left (-X, -Z)
# Notice ang = pi/2 (+Z exact front center) is kept as a proud rocky cliff prow!
WATERFALL_NOTCHES = [
    {"ang": 0.92, "width_ang": 0.16, "depth": 0.55},
    {"ang": 2.22, "width_ang": 0.15, "depth": 0.50},
    {"ang": -2.15, "width_ang": 0.17, "depth": 0.48},
]


def wrap_angle(a: float) -> float:
    while a > math.pi:
        a -= math.pi * 2.0
    while a < -math.pi:
        a += math.pi * 2.0
    return a


def rim_radius_at(ang: float) -> float:
    """Organic 5-lobed craggy cliff perimeter with a bold front (+Z, ang=pi/2) rocky prow."""
    prow = 0.11 * math.exp(-((wrap_angle(ang - math.pi * 0.5) / 0.42) ** 2))
    wings = 0.09 * math.cos(ang * 2.0)
    lobes = 0.075 * math.sin(ang * 5.0 + 0.6) + 0.045 * math.cos(ang * 8.0 - 0.9)
    crag = 0.032 * math.sin(ang * 13.0 + 1.7)
    notch_cut = 0.0
    for wn in WATERFALL_NOTCHES:
        da = wrap_angle(ang - wn["ang"])
        notch_cut += 0.065 * math.exp(-((da / wn["width_ang"]) ** 2))
    return ISLAND_R * (0.96 + prow + wings + lobes + crag - notch_cut)


def plateau_height_at(x: float, z: float) -> float:
    r = math.hypot(x, z)
    ang = math.atan2(z, x)
    rmax = max(0.5, rim_radius_at(ang))
    rn = min(1.15, r / rmax)

    # Gently crowned central sanctuary mound rising toward y = +1.28
    mound = 1.08 * math.exp(-(rn * rn) / 0.36)
    undulation = (
        0.22 * math.sin(x * 0.34 + 0.5) * math.cos(z * 0.31 - 0.3)
        + 0.14 * math.cos(x * 0.62 - z * 0.54)
    ) * (1.0 - 0.55 * min(1.0, rn))
    rim_roll = -0.38 * max(0.0, (rn - 0.80) / 0.20) ** 1.7

    # Carve recessed stream beds feeding the 3 waterfall notches
    stream_cut = 0.0
    for wn in WATERFALL_NOTCHES:
        da = wrap_angle(ang - wn["ang"])
        mask_r = max(0.0, min(1.0, (rn - 0.26) / 0.62))
        stream_cut += wn["depth"] * mask_r * math.exp(-((da / (wn["width_ang"] * 0.95)) ** 2))

    return 0.22 + mound + undulation + rim_roll - stream_cut


def build_floating_island_proxies(proxy_col):
    """Creates real 3D bmesh sculpted faceted meshes in Guide_Proxies."""
    created = {}

    # 1. UPPER PLATEAU MESH (Three.js coords converted via t2b_point)
    bm_top = bmesh.new()
    radial_rings = 16
    ang_segs = 72
    grid_verts = []

    center_v = bm_top.verts.new(kit.t2b_point((0.0, plateau_height_at(0.0, 0.0), 0.0)))
    for r_i in range(1, radial_rings + 1):
        fr = (r_i / radial_rings) ** 0.92
        ring = []
        for a_i in range(ang_segs):
            ang = (a_i / ang_segs) * math.pi * 2.0
            rad = fr * rim_radius_at(ang)
            x = math.cos(ang) * rad
            z = math.sin(ang) * rad
            y = plateau_height_at(x, z)
            ring.append(bm_top.verts.new(kit.t2b_point((x, y, z))))
        grid_verts.append(ring)

    # Triangle fan at center + quad rings outward
    first_ring = grid_verts[0]
    for a_i in range(ang_segs):
        na = (a_i + 1) % ang_segs
        bm_top.faces.new((center_v, first_ring[a_i], first_ring[na]))

    for r_i in range(len(grid_verts) - 1):
        r0 = grid_verts[r_i]
        r1 = grid_verts[r_i + 1]
        for a_i in range(ang_segs):
            na = (a_i + 1) % ang_segs
            bm_top.faces.new((r0[a_i], r1[a_i], r1[na], r0[na]))

    bm_top.normal_update()
    m_top = bpy.data.meshes.new("Proxy_Island_Plateau_Mesh")
    bm_top.to_mesh(m_top)
    bm_top.free()
    obj_top = bpy.data.objects.new("Proxy_Island_Plateau", m_top)
    proxy_col.objects.link(obj_top)
    created["plateau"] = obj_top

    # 2. STEPPED FACETED INVERTED BASALT SPIRE / KEEL (y = +0.05 down to -14.2)
    # Profile tiers: (y_level, radius_factor, flute_amp, twist_rad, offset_xz)
    keel_tiers = [
        (0.05, 1.00, 0.02, 0.00, (0.0, 0.0)),     # Upper rim lip
        (-1.15, 1.03, 0.06, 0.03, (0.0, 0.0)),    # Jutting cliff cornice overhang
        (-2.35, 0.91, 0.10, 0.06, (0.0, 0.05)),   # Overhang undercut shelf 1
        (-3.60, 0.94, 0.12, 0.10, (0.05, 0.08)),  # Stepped basalt ledge 2
        (-5.30, 0.68, 0.16, 0.16, (0.12, 0.12)),  # Concave inward carve
        (-6.80, 0.71, 0.17, 0.20, (0.16, 0.15)),  # Mid-keel rocky shelf 3
        (-8.90, 0.44, 0.20, 0.28, (0.22, 0.18)),  # Deep tapered basalt column
        (-11.40, 0.23, 0.22, 0.36, (0.28, 0.20)), # Lower spire neck
        (-13.20, 0.09, 0.16, 0.44, (0.32, 0.22)), # Spire point taper
    ]
    keel_segs = 44  # Coarse angular facets for crisp chiseled rock planes!
    bm_keel = bmesh.new()
    keel_rings = []
    ridge_lines_3js = [[] for _ in range(11)]

    for t_idx, (y_lvl, r_fac, flute_amp, twist, (ox, oz)) in enumerate(keel_tiers):
        ring = []
        for a_i in range(keel_segs):
            ang = (a_i / keel_segs) * math.pi * 2.0
            base_r = rim_radius_at(ang)
            # 11 bold chiseled basalt ribs running vertically down the spire
            rib_wave = abs(math.cos(ang * 5.5 + twist * 2.2)) ** 1.4
            facet_step = -0.08 * math.sin(ang * 11.0 - twist * 3.0)
            rad = max(0.25, base_r * r_fac * (1.0 + flute_amp * (rib_wave - 0.45) + facet_step * flute_amp))

            # Match top rim height cleanly on tier 0 & 1
            rim_x = math.cos(ang) * base_r
            rim_z = math.sin(ang) * base_r
            top_y = plateau_height_at(rim_x, rim_z)
            if t_idx == 0:
                y = top_y - 0.04
            elif t_idx == 1:
                y = top_y - 1.15 - 0.28 * rib_wave
            else:
                y = y_lvl - 0.42 * flute_amp * rib_wave

            x = ox + math.cos(ang + twist * 0.25) * rad
            z = oz + math.sin(ang + twist * 0.25) * rad
            ring.append(bm_keel.verts.new(kit.t2b_point((x, y, z))))

            if a_i % 4 == 0 and (a_i // 4) < len(ridge_lines_3js):
                ridge_lines_3js[a_i // 4].append((x, y, z))
        keel_rings.append(ring)

    apex_pt = (0.35, -14.25, 0.24)
    apex_v = bm_keel.verts.new(kit.t2b_point(apex_pt))
    for rl in ridge_lines_3js:
        rl.append(apex_pt)

    for t_idx in range(len(keel_rings) - 1):
        r0 = keel_rings[t_idx]
        r1 = keel_rings[t_idx + 1]
        for a_i in range(keel_segs):
            na = (a_i + 1) % keel_segs
            # Alternate triangulation diagonal slightly for natural rock facets
            bm_keel.faces.new((r0[a_i], r0[na], r1[na], r1[a_i]))

    last_ring = keel_rings[-1]
    for a_i in range(keel_segs):
        na = (a_i + 1) % keel_segs
        bm_keel.faces.new((last_ring[a_i], last_ring[na], apex_v))

    bm_keel.normal_update()
    m_keel = bpy.data.meshes.new("Proxy_Island_Keel_Mesh")
    bm_keel.to_mesh(m_keel)
    bm_keel.free()
    obj_keel = bpy.data.objects.new("Proxy_Island_Keel", m_keel)
    proxy_col.objects.link(obj_keel)
    created["keel"] = obj_keel
    created["ridge_lines_3js"] = ridge_lines_3js

    # 3. SECONDARY FLANKING STALACTITE SPIRES & RIM BUTTRESS BLOCKS
    # Give the floating island asymmetric, monumental rocky sub-spires beneath the wings
    sub_spires_spec = [
        {"base": (-5.4, -2.6, 3.2), "tip": (-4.6, -10.4, 2.7), "rad": 3.1, "segs": 9, "seed": 11},
        {"base": (5.8, -2.4, 2.4), "tip": (4.9, -9.6, 2.0), "rad": 2.8, "segs": 9, "seed": 23},
        {"base": (-1.8, -3.2, -5.8), "tip": (-1.3, -10.8, -4.9), "rad": 2.9, "segs": 9, "seed": 37},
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
                jr = cr * rng_s.uniform(0.78, 1.22)
                px = cx + math.cos(a) * jr
                pz = cz + math.sin(a) * jr
                py = cy + rng_s.uniform(-0.22, 0.22)
                ring.append(bm_sp.verts.new(kit.t2b_point((px, py, pz))))
            rings_sp.append(ring)
        tip_v = bm_sp.verts.new(kit.t2b_point((tx, ty, tz)))
        # Cap top
        bm_sp.faces.new(rings_sp[0])
        for ti in range(tiers - 1):
            r0, r1 = rings_sp[ti], rings_sp[ti + 1]
            for ai in range(sp["segs"]):
                na = (ai + 1) % sp["segs"]
                bm_sp.faces.new((r0[ai], r0[na], r1[na], r1[ai]))
        for ai in range(sp["segs"]):
            na = (ai + 1) % sp["segs"]
            bm_sp.faces.new((rings_sp[-1][ai], rings_sp[-1][na], tip_v))
        bm_sp.normal_update()
        m_sp = bpy.data.meshes.new(f"Proxy_SubSpire_{idx}_Mesh")
        bm_sp.to_mesh(m_sp)
        bm_sp.free()
        o_sp = bpy.data.objects.new(f"Proxy_SubSpire_{idx}", m_sp)
        proxy_col.objects.link(o_sp)
        sub_spire_objs.append(o_sp)
    created["sub_spires"] = sub_spire_objs

    # 4. 10 JUTTING RIM CLIFF OUTCROP BLOCKS (Chiseled bmesh rock shelves around perimeter)
    outcrop_objs = []
    for i in range(10):
        ang = (i / 10.0) * math.pi * 2.0 + 0.14
        # Skip right inside waterfall notches
        if any(abs(wrap_angle(ang - wn["ang"])) < 0.18 for wn in WATERFALL_NOTCHES):
            continue
        rng_o = random.Random(400 + i * 17)
        rr = rim_radius_at(ang) * rng_o.uniform(0.95, 1.03)
        cx = math.cos(ang) * rr
        cz = math.sin(ang) * rr
        cy = plateau_height_at(math.cos(ang) * rr * 0.92, math.sin(ang) * rr * 0.92) - rng_o.uniform(0.45, 1.15)

        bm_o = bmesh.new()
        bmesh.ops.create_icosphere(bm_o, subdivisions=2, radius=1.0)
        # Flatten with 8 random chiseled cleavage planes for crisp faceted stone blocks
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
        # Scale into tangential cliff shelf block & place in Blender space
        sx = rng_o.uniform(1.8, 2.7)
        sy = rng_o.uniform(1.1, 1.65)
        sz = rng_o.uniform(1.3, 2.0)
        rot_z = -ang + math.pi * 0.5
        mat_b = (
            Matrix.Translation(kit.t2b_point((cx, cy, cz)))
            @ Euler((rng_o.uniform(-0.12, 0.12), rng_o.uniform(-0.12, 0.12), rot_z), "XYZ").to_matrix().to_4x4()
            @ Matrix.Diagonal((sx, sz, sy, 1.0))
        )
        bm_o.transform(mat_b)
        bm_o.normal_update()
        m_o = bpy.data.meshes.new(f"Proxy_RimOutcrop_{i}_Mesh")
        bm_o.to_mesh(m_o)
        bm_o.free()
        o_o = bpy.data.objects.new(f"Proxy_RimOutcrop_{i}", m_o)
        proxy_col.objects.link(o_o)
        outcrop_objs.append(o_o)
    created["outcrops"] = outcrop_objs

    # 5. 3 DETACHED FLOATING KEEL ROCK SHARDS (Suspended beneath/beside the lower spire)
    keel_shards_spec = [
        {"pos": (-7.4, -8.8, 3.6), "scale": (1.45, 2.55, 1.35), "rot": (0.18, 0.4, -0.22), "seed": 701},
        {"pos": (7.6, -7.9, 2.9), "scale": (1.35, 2.25, 1.25), "rot": (-0.15, -0.5, 0.24), "seed": 702},
        {"pos": (1.3, -15.3, 0.9), "scale": (0.92, 1.85, 0.92), "rot": (0.08, 0.3, 0.12), "seed": 703},
    ]
    shard_objs = []
    for idx, ks in enumerate(keel_shards_spec):
        rng_k = random.Random(ks["seed"])
        bm_k = bmesh.new()
        bmesh.ops.create_cone(
            bm_k,
            cap_ends=True,
            cap_tris=True,
            segments=7,
            radius1=1.0,
            radius2=0.12,
            depth=2.0,
        )
        # Invert cone so flat craggy top is up and sharp spire points down (-Z in Blender)
        bm_k.transform(Euler((math.pi, 0.0, 0.0), "XYZ").to_matrix().to_4x4())
        for v in bm_k.verts:
            if v.co.z > 0.5:
                v.co.z += rng_k.uniform(-0.25, 0.35)
            v.co.x *= rng_k.uniform(0.82, 1.20)
            v.co.y *= rng_k.uniform(0.82, 1.20)
        sx, sy, sz = ks["scale"]
        mat_b = (
            Matrix.Translation(kit.t2b_point(ks["pos"]))
            @ Euler(ks["rot"], "XYZ").to_matrix().to_4x4()
            @ Matrix.Diagonal((sx, sz, sy, 1.0))
        )
        bm_k.transform(mat_b)
        bm_k.normal_update()
        m_k = bpy.data.meshes.new(f"Proxy_KeelShard_{idx}_Mesh")
        bm_k.to_mesh(m_k)
        bm_k.free()
        o_k = bpy.data.objects.new(f"Proxy_KeelShard_{idx}", m_k)
        proxy_col.objects.link(o_k)
        shard_objs.append(o_k)
    created["keel_shards"] = shard_objs

    bpy.context.view_layer.update()
    return created


def cliff_rock_color_fn(pos_t, n_t, rng):
    """
    Strong directional & elevation value contrast for chiseled basalt facets so the inverted
    floating-island spire reads unmistakably against the dark #161822 void!
    """
    x, y, z = pos_t
    nx, ny, nz = n_t

    # Key warm sunlight from (-0.48, 0.62, -0.62) + front-warm accent bounce (+0.35, +0.45, +0.75)
    sun_dot = max(0.0, -0.46 * nx + 0.55 * ny - 0.52 * nz)
    front_warm = max(0.0, 0.28 * nx + 0.25 * ny + 0.82 * nz)
    cool_sky = max(0.0, 0.52 * nx + 0.35 * ny - 0.45 * nz)

    # Upper stone cornice lip (y > -1.4): warm sunlit ochre-travertine / weathered bronze
    if y > -1.45:
        if front_warm > 0.35 or sun_dot > 0.32:
            return rng.choice(["#b38b60", "#9c7752", "#c89f70", "#876648"])
        return rng.choice(["#6e5847", "#5a4a42", "#7d6450"])

    # Deep overhang underside shelves (ny < -0.52): dark ambient-occluded Prussian umber
    if ny < -0.54 and rng.random() < 0.78:
        return rng.choice(["#1f2436", "#272332", "#1c2030"])

    # Lower spire tip accent (y < -9.5): cool indigo-slate catching subtle warm rim
    if y < -9.5:
        if front_warm > 0.42:
            return rng.choice(["#6d5647", "#584946", "#7e634e"])
        return rng.choice(["#313b54", "#3d4a68", "#283147"])

    # Mid-keel faceted basalt planes: crisp warm/cool planar split!
    if front_warm > 0.44 or sun_dot > 0.42:
        return rng.choice(["#8a6c52", "#755b47", "#9b7a5c", "#665142"])
    if cool_sky > 0.36:
        return rng.choice(["#465575", "#526387", "#3b4863"])
    return rng.choice(["#333d56", "#3e394a", "#2c344a", "#4a4146"])


def plateau_turf_color_fn(pos_t, n_t, rng):
    """Sun-warmed mossy-golden & emerald-olive upper plateau contrasting cleanly with basalt below."""
    x, y, z = pos_t
    r = math.hypot(x, z)
    ang = math.atan2(z, x)
    rmax = max(0.5, rim_radius_at(ang))
    rn = r / rmax

    # Stream bed wet slate pebbles
    for wn in WATERFALL_NOTCHES:
        da = wrap_angle(ang - wn["ang"])
        if rn > 0.28 and abs(da) < wn["width_ang"] * 0.72:
            return rng.choice(["#364b58", "#486472", "#2b3b46"])

    # Outer rocky rim transition
    if rn > 0.90:
        return rng.choice(["#7d674c", "#586b34", "#917756", "#46592b"])

    # Central sunlit golden-moss sanctuary clearing
    if rn < 0.46:
        return rng.choice(["#9ca042", "#b8aa48", "#7d8c38", "#cbb652", "#687a32"])

    # Mid-terrace lush olive & sunlit emerald impasto turf
    return rng.choice(["#49722e", "#5d8435", "#385c26", "#738f3a", "#88963e"])


def main():
    kit.setup_sanctuary_environment("origins", paint_style_id="impasto")
    proxy_col = kit.get_or_create_collection("Guide_Proxies", hide=False)

    proxies = build_floating_island_proxies(proxy_col)

    layers = {
        "solid": [],
        "water": [],
        "glow": [],
        "orbit": [],
    }
    for i in range(8):
        layers[f"fragment_{i}"] = []

    # 1. Sample Sculpted Basalt Keel Spire (bold palette-knife & flat chiseled rock planes)
    kit.sample_mesh_to_strokes(
        proxies["keel"],
        layers["solid"],
        count=1350,
        color_fn=cliff_rock_color_fn,
        brushes=("knife", "knife2", "flat"),
        length_range=(1.35, 2.55),
        width_ratio=0.48,
        flow="strata",
        under=True,
        top=True,
        under_scale=1.72,
        top_scale=0.56,
        body=kit.STROKE_BODY["STANDARD"],
        lift=0.04,
        front_origin=FRONT_ORIGIN,
        front_radius=FRONT_RADIUS,
        seed=1101,
    )

    # 2. Vertical Chiseled Ridge Highlight Strokes down the 11 Basalt Ribs -> Apex (-14.25)
    for r_idx, r_pts in enumerate(proxies["ridge_lines_3js"]):
        kit.sample_curve_to_strokes(
            r_pts,
            layers["solid"],
            count=15,
            palette=["#8e7054", "#a88563", "#5c6c8f", "#756050"],
            brushes=("knife", "knife2"),
            length_scale=1.45,
            width=0.52,
            jitter_radius=0.08,
            facing=kit.STROKE_FACING["RIBBON"],
            under=False,
            top=False,
            front_origin=FRONT_ORIGIN,
            front_radius=FRONT_RADIUS,
            seed=1200 + r_idx * 13,
        )

    # 3. Sample Secondary Flanking Stalactite Spires
    for idx, sp_obj in enumerate(proxies["sub_spires"]):
        kit.sample_mesh_to_strokes(
            sp_obj,
            layers["solid"],
            count=140,
            color_fn=cliff_rock_color_fn,
            brushes=("knife", "knife2"),
            length_range=(1.05, 1.95),
            width_ratio=0.46,
            flow="upward",
            under=True,
            top=False,
            under_scale=1.55,
            lift=0.03,
            front_origin=FRONT_ORIGIN,
            front_radius=FRONT_RADIUS,
            seed=1300 + idx * 29,
        )

    # 4. Sample Jutting Rim Cliff Outcrop Blocks
    for idx, oc_obj in enumerate(proxies["outcrops"]):
        kit.sample_mesh_to_strokes(
            oc_obj,
            layers["solid"],
            count=55,
            color_fn=cliff_rock_color_fn,
            brushes=("knife", "flat"),
            length_range=(0.85, 1.55),
            width_ratio=0.52,
            flow="contour",
            under=True,
            top=True,
            under_scale=1.5,
            top_scale=0.55,
            lift=0.03,
            front_origin=FRONT_ORIGIN,
            front_radius=FRONT_RADIUS,
            seed=1400 + idx * 19,
        )

    # 5. Sample 3 Detached Floating Keel Shards beneath/beside the spire
    for idx, sh_obj in enumerate(proxies["keel_shards"]):
        kit.sample_mesh_to_strokes(
            sh_obj,
            layers["solid"],
            count=75,
            color_fn=cliff_rock_color_fn,
            brushes=("knife", "knife2"),
            length_range=(0.75, 1.45),
            width_ratio=0.48,
            flow="upward",
            under=True,
            top=True,
            under_scale=1.5,
            top_scale=0.5,
            lift=0.03,
            front_origin=FRONT_ORIGIN,
            front_radius=FRONT_RADIUS,
            seed=1500 + idx * 31,
        )

    # 6. Crisp Sunlit Stone Rim Crown Curve separating Plateau from Cliff Underside
    rim_curve_pts = []
    for i in range(96):
        ang = (i / 96.0) * math.pi * 2.0
        rr = rim_radius_at(ang) * 0.99
        rx = math.cos(ang) * rr
        rz = math.sin(ang) * rr
        ry = plateau_height_at(rx, rz) - 0.08
        rim_curve_pts.append((rx, ry, rz))

    kit.sample_curve_to_strokes(
        rim_curve_pts,
        layers["solid"],
        count=130,
        palette=["#b99166", "#d1a878", "#977553", "#7e644b"],
        brushes=("knife", "flat2"),
        length_scale=1.45,
        width=0.56,
        jitter_radius=0.10,
        facing=kit.STROKE_FACING["SURFACE"],
        closed=True,
        under=False,
        top=False,
        front_origin=FRONT_ORIGIN,
        front_radius=FRONT_RADIUS,
        seed=1605,
    )

    # 7. Sample Upper Sun-Warmed Mossy-Golden Plateau Surface + Lush Grass Blades
    kit.sample_mesh_to_strokes(
        proxies["plateau"],
        layers["solid"],
        count=820,
        color_fn=plateau_turf_color_fn,
        brushes=("dab", "dab2", "flat2"),
        length_range=(0.85, 1.65),
        width_ratio=0.54,
        flow="contour",
        under=True,
        top=True,
        under_scale=1.70,
        top_scale=0.55,
        body=kit.STROKE_BODY["FOLIAGE"],
        lift=0.04,
        front_origin=FRONT_ORIGIN,
        front_radius=FRONT_RADIUS,
        seed=1701,
    )

    # Short directional sunlit turf grass blades on upper plateau (leaving stream beds & center plinth clear)
    rng_g = random.Random(1801)
    for i in range(380):
        ang = rng_g.random() * math.pi * 2.0
        rmax = rim_radius_at(ang) * 0.88
        rad = 3.2 + math.sqrt(rng_g.random()) * max(1.0, rmax - 3.2)
        if any(abs(wrap_angle(ang - wn["ang"])) < wn["width_ang"] * 0.85 for wn in WATERFALL_NOTCHES):
            continue
        gx = math.cos(ang) * rad
        gz = math.sin(ang) * rad
        gy = plateau_height_at(gx, gz) + 0.28
        col = (
            rng_g.choice(["#b9aa48", "#d4be56", "#8d993b"])
            if rad < 6.8
            else rng_g.choice(["#4c782f", "#638c38", "#3a6125"])
        )
        lean_a = ang + rng_g.uniform(-0.7, 0.7)
        layers["solid"].append(
            kit.make_stroke(
                pos=(gx, gy, gz),
                dir_vec=(math.cos(lean_a) * 0.28, 1.0, math.sin(lean_a) * 0.28),
                normal=(math.sin(lean_a), 0.25, -math.cos(lean_a)),
                length=rng_g.uniform(0.62, 1.05),
                width=rng_g.uniform(0.13, 0.22),
                color=col,
                brush="blade",
                facing=kit.STROKE_FACING["RIBBON"],
                motion=kit.STROKE_MOTION["WIND"],
                body=kit.STROKE_BODY["FOLIAGE"],
                portal_clip=True,
                bend=rng_g.uniform(0.14, 0.30),
                sway=rng_g.uniform(0.32, 0.65),
                delay=kit.front_at((gx, gy, gz), rng_g.random(), FRONT_ORIGIN, FRONT_RADIUS),
                seed=rng_g.random(),
            )
        )

    # 8. Subtle Molten Gold-Leaf Underside Fissures tracing down the deep keel
    fissure_ribs = [1, 4, 8]
    for f_i, rib_idx in enumerate(fissure_ribs):
        pts = proxies["ridge_lines_3js"][rib_idx][2:8]
        kit.sample_curve_to_strokes(
            pts,
            layers["solid"],
            count=12,
            palette=["#e89438", "#ffc864", "#d17624"],
            brushes=("liner",),
            length_scale=1.35,
            width=0.16,
            jitter_radius=0.05,
            facing=kit.STROKE_FACING["RIBBON"],
            emit=1.05,
            unlit=True,
            body=kit.STROKE_BODY["GOLD_LEAF"],
            front_origin=FRONT_ORIGIN,
            front_radius=FRONT_RADIUS,
            seed=1900 + f_i * 23,
        )

    modes = {
        "solid": "opaque",
        "water": "translucent",
        "glow": "additive",
        "orbit": "additive",
    }
    for i in range(8):
        modes[f"fragment_{i}"] = "opaque"

    total = kit.rebuild_blender_stroke_preview("origins", layers, modes, paint_style_id="impasto")
    print(f"[iter_01_floating_island] Built {total} strokes across Floating Island keel & plateau.")

    out_png = os.path.join(RENDERS_DIR, "iter_01_floating_island.png")
    render_sheet.render_4angle_sheet(out_png)


main()

