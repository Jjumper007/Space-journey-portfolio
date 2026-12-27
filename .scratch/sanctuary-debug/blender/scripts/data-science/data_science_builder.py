"""
Data Science Sanctuary — Surface-Conforming Re-Bake Builder (Ticket 04)
Focus: Cohesive snow-capped twin-peak Alpine Mountain massif with smooth terrain/arête
normals & 6x2 curvature wrapping, crisp rocky floating under-keel, 14 mossy alpine boulders,
88 grounded multi-species tiered conifers (spruce, pine, golden autumn larch) with BVH
proxy occluders casting contact AO & golden-hour Alpenglow sun shadows onto meadows & slopes,
Z-fight-free turquoise glacial tarn lake, meltwater cascade & cliff waterfall, alpine
wildflowers, subtle topographic contours, and silky Catmull-Rom thermal wind ribbons.
Paint Style: impasto + Harmonized Alpenglow Sanctuary Palette.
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
OUT_JSON_PATH = os.path.join(REPO_ROOT, ".scratch/sanctuary-debug/sanctuaries/data-science/strokes.json")
OUT_BLEND_PATH = os.path.join(KIT_DIR, "scenes/data-science.blend")

if KIT_DIR not in sys.path:
    sys.path.insert(0, KIT_DIR)

import blender_stroke_kit as kit
importlib.reload(kit)

GROUP_OFFSET = (0.0, -2.4, 0.0)
ISLAND_R = 16.4
FRONT_ORIGIN = (-1.5, 4.0, -1.0)
FRONT_RADIUS = 26.5

ALPENGLOW_PALETTE = {
    "sunDir": [-0.58, 0.56, -0.59],
    "sunColor": "#ffd49e",
    "skyColor": "#1b354a",
    "groundColor": "#161f24",
    "canvasGround": "#111c24",
    "accent": "#56cfe1",
    "secondary": "#ee7b44",
}

# Gleaming Glacial Turquoise Alpine Tarn Lake nestled prominently in front-right meadow valley
LAKE_CX, LAKE_CZ = 2.6, 7.6
LAKE_RX, LAKE_RZ = 4.0, 2.75
LAKE_Y = 2.28


def _configure_fast_eevee():
    scene = bpy.context.scene
    enum_ids = [
        it.identifier
        for it in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items
    ]
    for eng in ("BLENDER_EEVEE_NEXT", "BLENDER_EEVEE", "BLENDER_WORKBENCH"):
        if eng in enum_ids:
            scene.render.engine = eng
            break
    eevee = getattr(scene, "eevee", None)
    if eevee:
        for attr, val in (
            ("taa_render_samples", 16),
            ("taa_samples", 8),
            ("use_raytracing", False),
            ("use_shadows", True),
        ):
            if hasattr(eevee, attr):
                try:
                    setattr(eevee, attr, val)
                except Exception:
                    pass


def _link_bmesh(bm, name: str, collection, force_upward: bool = False):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.normal_update()
    if force_upward:
        for f in bm.faces:
            if f.normal.z < 0.0:
                f.normal_flip()
        bm.normal_update()
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    collection.objects.link(obj)
    return obj


def catmull_rom_spline(ctrl_pts: list, samples_per_seg: int = 12, closed: bool = False) -> list:
    """Generates silky-smooth 3D Catmull-Rom curve points (zero sharp polygon elbows)."""
    pts = [Vector(p) for p in ctrl_pts]
    n = len(pts)
    if n < 2:
        return ctrl_pts
    out = []
    segs = n if closed else (n - 1)
    for i in range(segs):
        p0 = pts[(i - 1) % n] if closed else pts[max(0, i - 1)]
        p1 = pts[i % n]
        p2 = pts[(i + 1) % n]
        p3 = pts[(i + 2) % n] if closed else pts[min(n - 1, i + 2)]
        for s in range(samples_per_seg):
            t = s / float(samples_per_seg)
            t2 = t * t
            t3 = t2 * t
            v = 0.5 * (
                (2.0 * p1)
                + (-p0 + p2) * t
                + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2
                + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3
            )
            out.append((v.x, v.y, v.z))
    if not closed:
        out.append((pts[-1].x, pts[-1].y, pts[-1].z))
    return out


def rim_radius_at(ang: float) -> float:
    return ISLAND_R * (
        0.96
        + 0.09 * math.cos(ang * 2.0 - 0.4)
        + 0.06 * math.sin(ang * 3.0 + 0.8)
        + 0.04 * math.cos(ang * 5.0 - 1.1)
    )


def lake_norm_r2(x: float, z: float) -> float:
    lx = (x - LAKE_CX) / LAKE_RX
    lz = (z - LAKE_CZ) / LAKE_RZ
    return lx * lx + lz * lz


def mountain_height_at(x: float, z: float) -> float:
    r = math.hypot(x, z)
    ang = math.atan2(z, x)
    rmax = max(1.0, rim_radius_at(ang))
    rn = min(1.2, r / rmax)

    # 1. Hero Matterhorn-like Main Peak (-2.0, -2.8) soaring to y = +15.2 with 3 crisp arêtes
    dx1, dz1 = x - (-2.0), z - (-2.8)
    d1 = math.hypot(dx1, dz1)
    a1 = math.atan2(dz1, dx1)
    arete1 = 1.0 + 0.25 * (abs(math.cos(1.5 * (a1 - 0.35))) ** 1.35)
    peak1 = 15.0 * math.exp(-((d1 / (7.6 * arete1)) ** 1.30))

    # 2. Secondary East Shoulder Peak (+7.6, -3.8) rising to y = +9.6
    dx2, dz2 = x - 7.6, z - (-3.8)
    d2 = math.hypot(dx2, dz2)
    a2 = math.atan2(dz2, dx2)
    arete2 = 1.0 + 0.22 * (abs(math.cos(1.5 * (a2 + 0.5))) ** 1.4)
    peak2 = 9.5 * math.exp(-((d2 / (5.8 * arete2)) ** 1.35))

    # 3. West Forested Ridge Spur (-8.6, +2.0) rising to y = +5.8
    dx3, dz3 = x - (-8.6), z - 2.0
    d3 = math.hypot(dx3, dz3)
    peak3 = 5.6 * math.exp(-((d3 / 5.4) ** 1.5))

    # 4. High alpine saddle linking Main Peak & Secondary Peak
    t_s = max(0.0, min(1.0, ((x + 2.0) * 9.6 + (z + 2.8) * (-1.0)) / (9.6 * 9.6 + 1.0)))
    sx = -2.0 + 9.6 * t_s
    sz = -2.8 - 1.0 * t_s
    ds = math.hypot(x - sx, z - sz)
    saddle = 4.8 * math.exp(-((ds / 3.4) ** 1.6)) * math.sin(t_s * math.pi)

    h = max(peak1, peak2, peak3) + 0.28 * saddle + 0.16 * min(peak1, peak2)

    crag = (
        0.38 * math.sin(x * 0.55 + z * 0.38) * math.cos(x * 0.28 - z * 0.62)
        + 0.18 * math.sin(x * 1.15 - z * 0.92)
    ) * min(1.0, h / 5.0)

    foothill = 1.95 * (1.0 - max(0.0, (rn - 0.74) / 0.26) ** 1.6)
    y = foothill + h + crag

    # Carve clean saucer basin around (LAKE_CX, LAKE_CZ) well below LAKE_Y so turquoise water never Z-fights
    lr2 = lake_norm_r2(x, z)
    if lr2 < 1.90:
        basin_mask = math.exp(-lr2 * 1.50)
        y = y * (1.0 - basin_mask * 0.92) + (LAKE_Y - 0.58) * (basin_mask * 0.92)

    # Carve outlet channel from lake out to front-right waterfall lip (x~6.8, z~14.4)
    t_w = max(0.0, min(1.0, ((x - 4.4) * 2.4 + (z - 9.0) * 5.4) / (2.4 * 2.4 + 5.4 * 5.4)))
    wx = 4.4 + 2.4 * t_w
    wz = 9.0 + 5.4 * t_w
    dw = math.hypot(x - wx, z - wz)
    if dw < 1.8 and z > 8.6:
        y -= 0.72 * math.exp(-((dw / 0.95) ** 2))

    if rn > 0.86:
        edge_drop = ((rn - 0.86) / 0.14) ** 1.5
        y = y * (1.0 - 0.55 * edge_drop) + 0.20 * edge_drop

    return y


def _add_faceted_boulder(bm: bmesh.types.BMesh, center_3js, scale_3js, rot_xyz, rng: random.Random):
    """Adds a sculpted alpine granite boulder into `bm` with natural cleavage planes."""
    tmp = bmesh.new()
    bmesh.ops.create_icosphere(tmp, subdivisions=2, radius=1.0)
    planes = []
    for _ in range(7):
        th = rng.random() * math.pi * 2.0
        ph = rng.uniform(0.25, 2.85)
        no = Vector((math.sin(ph) * math.cos(th), math.sin(ph) * math.sin(th), math.cos(ph))).normalized()
        planes.append((no, rng.uniform(0.62, 0.84)))
    for v in tmp.verts:
        for no, d_lim in planes:
            pr = v.co.dot(no)
            if pr > d_lim:
                v.co -= no * ((pr - d_lim) * 0.88)
        # Gently flatten boulder underside so it seats firmly into the meadow
        if v.co.z < -0.35:
            v.co.z = -0.35 + (v.co.z + 0.35) * 0.45

    sx, sy, sz = scale_3js
    mat_b = (
        Matrix.Translation(kit.t2b_point(center_3js))
        @ Euler(rot_xyz, "XYZ").to_matrix().to_4x4()
        @ Matrix.Diagonal((sx, sz, sy, 1.0))
    )
    tmp.transform(mat_b)
    bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces[:])

    vert_map = {}
    for v in tmp.verts:
        vert_map[v.index] = bm.verts.new(v.co.copy())
    for f in tmp.faces:
        bm.faces.new(tuple(vert_map[v.index] for v in f.verts))
    tmp.free()


def build_mountain_proxies(proxy_col):
    created = {}

    # 1. Higher-resolution Sculpted Alpine Mountain Massif (smooth arêtes & slopes, zero faceted polygon slicing!)
    bm_mtn = bmesh.new()
    rad_rings = 40
    ang_segs = 108
    center_v = bm_mtn.verts.new(kit.t2b_point((0.0, mountain_height_at(0.0, 0.0), 0.0)))
    grid = []
    for ri in range(1, rad_rings + 1):
        fr = (ri / rad_rings) ** 0.94
        ring = []
        for ai in range(ang_segs):
            ang = (ai / ang_segs) * math.pi * 2.0
            rad = fr * rim_radius_at(ang)
            px, pz = math.cos(ang) * rad, math.sin(ang) * rad
            py = mountain_height_at(px, pz)
            ring.append(bm_mtn.verts.new(kit.t2b_point((px, py, pz))))
        grid.append(ring)

    for ai in range(ang_segs):
        na = (ai + 1) % ang_segs
        bm_mtn.faces.new((center_v, grid[0][ai], grid[0][na]))
    for ri in range(len(grid) - 1):
        r0, r1 = grid[ri], grid[ri + 1]
        for ai in range(ang_segs):
            na = (ai + 1) % ang_segs
            bm_mtn.faces.new((r0[ai], r1[ai], r1[na], r0[na]))
    created["mountain"] = _link_bmesh(bm_mtn, "Proxy_Alpine_Mountain", proxy_col, force_upward=True)

    # 2. Crisp Faceted Floating Rocky Under-Keel
    bm_keel = bmesh.new()
    keel_tiers = [
        (0.20, 1.00, 0.02),
        (-1.25, 1.02, 0.05),
        (-3.00, 0.86, 0.09),
        (-5.20, 0.62, 0.14),
        (-7.60, 0.34, 0.16),
        (-9.55, 0.12, 0.12),
    ]
    k_segs = 48
    k_rings = []
    for ti, (y_lvl, r_fac, crag) in enumerate(keel_tiers):
        ring = []
        for ai in range(k_segs):
            ang = (ai / k_segs) * math.pi * 2.0
            base_r = rim_radius_at(ang)
            rib = abs(math.cos(ang * 5.0 + ti * 0.3)) ** 1.3
            rad = max(0.3, base_r * r_fac * (1.0 + crag * (rib - 0.45)))
            rx, rz = math.cos(ang) * base_r, math.sin(ang) * base_r
            y = mountain_height_at(rx, rz) - 0.05 if ti == 0 else (y_lvl - 0.35 * rib)
            ring.append(bm_keel.verts.new(kit.t2b_point((math.cos(ang) * rad, y, math.sin(ang) * rad))))
        k_rings.append(ring)
    apex_v = bm_keel.verts.new(kit.t2b_point((-0.4, -10.8, -0.3)))
    for ti in range(len(k_rings) - 1):
        r0, r1 = k_rings[ti], k_rings[ti + 1]
        for ai in range(k_segs):
            na = (ai + 1) % k_segs
            bm_keel.faces.new((r0[ai], r0[na], r1[na], r1[ai]))
    for ai in range(k_segs):
        na = (ai + 1) % k_segs
        bm_keel.faces.new((k_rings[-1][ai], k_rings[-1][na], apex_v))
    created["keel"] = _link_bmesh(bm_keel, "Proxy_Mountain_Keel", proxy_col)

    # 3. 14 Sculpted Mossy Alpine Granite Boulders around lake shoreline, foothills & waterfall lip
    # (Included in Guide_Proxies so they cast real BVH contact AO & soft Alpenglow shadows!)
    boulder_specs = [
        (-1.4, 8.2, (1.15, 0.72, 0.95), (0.08, -0.10, 0.4)),
        (-0.5, 9.6, (0.78, 0.52, 0.68), (-0.06, 0.12, 1.2)),
        (6.4, 7.2, (1.22, 0.78, 1.00), (0.05, 0.09, -0.6)),
        (7.1, 8.4, (0.74, 0.50, 0.66), (-0.08, -0.05, 0.9)),
        (3.8, 10.6, (0.92, 0.58, 0.76), (0.10, 0.06, 1.8)),
        (5.8, 13.4, (1.05, 0.68, 0.85), (-0.05, 0.14, 0.2)),
        (7.8, 13.0, (0.96, 0.62, 0.82), (0.06, -0.08, 2.3)),
        (-5.8, 7.8, (1.28, 0.84, 1.08), (-0.10, 0.05, 0.7)),
        (-9.4, 6.2, (1.10, 0.74, 0.92), (0.07, -0.12, 1.5)),
        (-10.8, -1.8, (1.18, 0.80, 0.98), (-0.08, 0.08, 2.1)),
        (10.4, 3.6, (1.25, 0.82, 1.02), (0.09, 0.04, -1.1)),
        (11.6, -0.4, (1.04, 0.70, 0.88), (-0.06, -0.10, 0.5)),
        (0.6, 4.4, (0.86, 0.56, 0.72), (0.04, 0.10, -0.4)),
        (-3.2, 4.2, (1.08, 0.72, 0.90), (-0.09, -0.06, 1.7)),
    ]
    bm_boulders = bmesh.new()
    b_rng = random.Random(9512)
    for bx, bz, bscale, brot in boulder_specs:
        by = mountain_height_at(bx, bz) + bscale[1] * 0.24
        _add_faceted_boulder(bm_boulders, (bx, by, bz), bscale, brot, b_rng)
    created["boulders"] = _link_bmesh(bm_boulders, "Proxy_Alpine_Boulders", proxy_col)
    created["boulder_centers"] = [(bx, bz) for (bx, bz, _s, _r) in boulder_specs]

    # 4. Smooth Glacial Turquoise Tarn Lake Surface Proxy (excluded from BVH occluders via "Water" in name)
    bm_water = bmesh.new()
    w_rings = 10
    w_segs = 44
    w_ctr = bm_water.verts.new(kit.t2b_point((LAKE_CX, LAKE_Y + 0.08, LAKE_CZ)))
    w_grid = []
    for ri in range(1, w_rings + 1):
        fr = (ri / float(w_rings)) * 0.98
        row = []
        for ai in range(w_segs):
            th = (ai / float(w_segs)) * math.pi * 2.0
            wx = LAKE_CX + math.cos(th) * LAKE_RX * fr
            wz = LAKE_CZ + math.sin(th) * LAKE_RZ * fr
            # Subtle water surface sitting cleanly proud over carved saucer basin
            wy = max(LAKE_Y + 0.08, mountain_height_at(wx, wz) + 0.16)
            row.append(bm_water.verts.new(kit.t2b_point((wx, wy, wz))))
        w_grid.append(row)
    for ai in range(w_segs):
        na = (ai + 1) % w_segs
        bm_water.faces.new((w_ctr, w_grid[0][ai], w_grid[0][na]))
    for ri in range(len(w_grid) - 1):
        r0, r1 = w_grid[ri], w_grid[ri + 1]
        for ai in range(w_segs):
            na = (ai + 1) % w_segs
            bm_water.faces.new((r0[ai], r1[ai], r1[na], r0[na]))
    created["water"] = _link_bmesh(bm_water, "Proxy_Tarn_Water", proxy_col, force_upward=True)

    return created


def mountain_terrain_color(pos_t, n_t, rng):
    """Alpenglow alpine terrain pigments with emit <= 0.08 so 100% of slopes receive BVH AO & sun shadows."""
    x, y, z = pos_t
    nx, ny, nz = n_t

    alpenglow = max(0.0, -0.58 * nx + 0.52 * ny + 0.48 * nz)
    cool_shade = max(0.0, 0.65 * nx + 0.18 * ny - 0.35 * nz)
    steepness = 1.0 - max(0.0, ny)

    # Pale granite-pebble glacial shoreline ring around tarn lake
    lr2 = lake_norm_r2(x, z)
    if 0.88 < lr2 < 1.40 and y < LAKE_Y + 0.78:
        return rng.choice(["#9ea8a6", "#b8b6a8", "#7d8d91", "#c7bc9e"]), 0.04

    # 1. Snow-capped summit & alpenglow snowfields
    snow_line = 7.35 + 1.40 * steepness + 0.62 * math.sin(x * 0.45 + z * 0.35)
    if y > snow_line:
        if alpenglow > 0.34:
            return rng.choice(["#fff5ea", "#ffe4c8", "#ffeedc", "#ffd7b2"]), 0.08
        if cool_shade > 0.24:
            return rng.choice(["#7c9cc4", "#94b3d8", "#6989b5", "#aac4e4"]), 0.05
        return rng.choice(["#dae6f4", "#e8eff8", "#c6d8ec"]), 0.06

    # 2. Exposed alpine granite crags & scree
    if y > 4.65 or (steepness > 0.48 and y > 2.2):
        if alpenglow > 0.32:
            return rng.choice(["#ba9c7e", "#a48c78", "#c9a885", "#91837c"]), 0.04
        if cool_shade > 0.22:
            return rng.choice(["#4e6075", "#5f7288", "#415266"]), 0.02
        return rng.choice(["#737c88", "#85888e", "#616d7a", "#8f877f"]), 0.03

    # 3. Sub-alpine golden-green meadows & mossy foothills
    if y > 2.90:
        if alpenglow > 0.30:
            return rng.choice(["#80a85a", "#9ab85e", "#c2b35c", "#68944f"]), 0.04
        return rng.choice(["#41704b", "#518256", "#315b40"]), 0.02

    if alpenglow > 0.28:
        return rng.choice(["#598c49", "#70a050", "#89ad55", "#4c7c41"]), 0.04
    return rng.choice(["#2e5940", "#3c6b49", "#244a36"]), 0.02


def boulder_color(pos_t, n_t, rng):
    """Moss-capped sunlit alpine granite boulders with cool slate crevices (emit <= 0.05 for full BVH AO)."""
    nx, ny, nz = n_t
    alpenglow = max(0.0, -0.58 * nx + 0.56 * ny + 0.40 * nz)
    if ny > 0.62 and rng.random() < 0.62:
        return rng.choice(["#68914f", "#7ca35a", "#527842", "#94ad5c"]), 0.03
    if alpenglow > 0.34:
        return rng.choice(["#aba094", "#988e84", "#bda992", "#888480"]), 0.04
    if ny < 0.15:
        return rng.choice(["#384654", "#465564", "#2d3947"]), 0.01
    return rng.choice(["#656f7a", "#777e86", "#54606d"]), 0.02


def tarn_water_color(pos_t, n_t, rng):
    """Deep glacial teal core transitioning to bright turquoise shallows & sunlit sky glints."""
    fr = math.sqrt(max(0.0, lake_norm_r2(pos_t[0], pos_t[2])))
    if fr < 0.42:
        return rng.choice(["#1a7c9c", "#2496b8", "#146684", "#228cad"]), 0.36
    elif fr < 0.78:
        return rng.choice(["#38bcd8", "#56d4e8", "#2daac6", "#4ac8e0"]), 0.30
    return rng.choice(["#84e6f4", "#baf2fb", "#5ad4e8", "#74deef"]), 0.28


def keel_cliff_color(pos_t, n_t, rng):
    nx, ny, nz = n_t
    warm = max(0.0, -0.45 * nx + 0.30 * ny + 0.72 * nz)
    if pos_t[1] > -1.4:
        return (rng.choice(["#948474", "#7d7570", "#a8917a"]) if warm > 0.28 else rng.choice(["#526070", "#627180"])), 0.03
    if warm > 0.32:
        return rng.choice(["#756c66", "#87776c", "#626166"]), 0.02
    return rng.choice(["#344357", "#3f5066", "#2b384a", "#4b5c73"]), 0.01


def _add_conifer_occluder_cone(bm: bmesh.types.BMesh, x: float, base_y: float, z: float, height: float, base_rad: float):
    """
    Adds a slim tapered inner canopy cone + trunk to `Proxy_Conifers` so every conifer casts
    genuine BVH contact AO and soft golden-hour Alpenglow sun shadows onto the meadow and snow,
    while staying slightly inside the outer foliage boughs so crowns never blacken themselves.
    """
    segs = 7
    r_cone = max(0.18, base_rad * 0.62)
    y_bot = base_y + height * 0.16
    y_top = base_y + height * 0.90

    # Inner foliage shadow cone
    bot_ring = []
    for i in range(segs):
        ang = (i / float(segs)) * math.pi * 2.0
        bot_ring.append(bm.verts.new(kit.t2b_point((x + math.cos(ang) * r_cone, y_bot, z + math.sin(ang) * r_cone))))
    tip_v = bm.verts.new(kit.t2b_point((x, y_top, z)))
    for i in range(segs):
        ni = (i + 1) % segs
        bm.faces.new((bot_ring[i], bot_ring[ni], tip_v))
    bm.faces.new(tuple(reversed(bot_ring)))


def add_sculpted_conifer_tree(
    foliage_list,
    terrain_list,
    bm_conifers: bmesh.types.BMesh,
    x: float,
    z: float,
    height: float,
    species: str,
    rng: random.Random,
    tree_idx: int,
):
    base_y = mountain_height_at(x, z) - 0.14
    base_rad = height * 0.37

    # Add lightweight BVH occluder cone for real tree contact AO & soft Alpenglow shadows
    _add_conifer_occluder_cone(bm_conifers, x, base_y, z, height, base_rad)

    trunk_pts = [
        (x, base_y, z),
        (x + rng.uniform(-0.06, 0.06), base_y + height * 0.76, z + rng.uniform(-0.06, 0.06)),
    ]
    kit.sample_curve_to_strokes(
        trunk_pts,
        terrain_list,
        count=4,
        palette=["#6b4c36", "#805c42", "#543b2b"],
        brushes=("knife", "flat"),
        length_scale=1.35,
        width=0.18 * (height / 3.0),
        jitter_radius=0.02,
        facing=kit.STROKE_FACING["RIBBON"],
        front_origin=FRONT_ORIGIN,
        front_radius=FRONT_RADIUS,
        seed=int(abs(x * 131 + z * 97)) + 11,
    )

    if species == "larch":
        lit_cols = ["#f2b85c", "#f8d072", "#e3a65e", "#db8a40"]
        shad_cols = ["#a66836", "#c27c42", "#8f552e"]
    elif species == "pine":
        lit_cols = ["#529156", "#6aa85e", "#407c4b", "#7eb562"]
        shad_cols = ["#26523b", "#306244", "#1e4230"]
    else:
        lit_cols = ["#387550", "#4b8c5c", "#2e6446", "#5e9e64"]
        shad_cols = ["#1a4032", "#22503c", "#153328"]

    # 5 lush overlapping conifer tiers with finer curved creamy dabs & monotonic pressure
    n_tiers = 5
    local_rank = tree_idx * 47
    for ti in range(n_tiers):
        f = ti / float(n_tiers - 1)
        ty = base_y + height * (0.22 + 0.68 * f)
        rad = base_rad * (1.0 - 0.74 * f)
        n_boughs = max(4, int(8 - ti * 1.1))
        for bi in range(n_boughs):
            local_rank += 1
            ang = (bi / float(n_boughs)) * math.pi * 2.0 + ti * 0.68 + rng.uniform(-0.18, 0.18)
            bx = x + math.cos(ang) * rad * 0.68
            bz = z + math.sin(ang) * rad * 0.68
            is_lit = (-0.58 * math.cos(ang) - 0.59 * math.sin(ang) + f * 0.42) > 0.02
            col = rng.choice(lit_cols if is_lit else shad_cols)
            ln = max(0.28, rad * 0.92) * rng.uniform(0.88, 1.14)
            wd = max(0.18, rad * 0.56) * rng.uniform(0.88, 1.12)
            k_arch = round(min(1.8, 0.42 / max(0.25, rad)), 4)
            foliage_list.append(
                kit.make_stroke(
                    pos=(bx, ty, bz),
                    dir_vec=(math.cos(ang) * 0.78, -0.38, math.sin(ang) * 0.78),
                    normal=(math.cos(ang) * 0.52, 0.85, math.sin(ang) * 0.52),
                    length=ln,
                    width=wd,
                    color=col,
                    emit=0.0,
                    brush=rng.choice(["dab", "dab2", "flat2", "round2"]),
                    pressure=kit.compute_shingle_pressure(1, wd, local_rank),
                    facing=kit.STROKE_FACING["SURFACE"],
                    motion=kit.STROKE_MOTION["WIND"],
                    body=kit.STROKE_BODY["FOLIAGE"],
                    bend=rng.uniform(-0.12, 0.12),
                    lift=0.0,
                    sway=0.26,
                    delay=kit.front_at((bx, ty, bz), rng.random(), FRONT_ORIGIN, FRONT_RADIUS),
                    seed=rng.random(),
                    curvature=(k_arch, round(k_arch * 0.6, 4)),
                )
            )

    # Crisp upright conifer spire tip
    foliage_list.append(
        kit.make_stroke(
            pos=(x, base_y + height * 0.96, z),
            dir_vec=(0.0, 1.0, 0.0),
            normal=(0.0, 0.25, 1.0),
            length=height * 0.24,
            width=height * 0.12,
            color=rng.choice(lit_cols),
            emit=0.0,
            brush="blade",
            facing=kit.STROKE_FACING["RIBBON"],
            motion=kit.STROKE_MOTION["WIND"],
            body=kit.STROKE_BODY["FOLIAGE"],
            sway=0.32,
            delay=kit.front_at((x, base_y + height, z), rng.random(), FRONT_ORIGIN, FRONT_RADIUS),
            seed=rng.random(),
        )
    )


def add_alpine_forest_meadow_and_streams(
    proxy_col,
    boulder_centers: list,
    terrain_list: list,
    foliage_list: list,
    wind_list: list,
    rng: random.Random,
):
    # 1. 88 Multi-Species Tiered Alpine Conifers (Spruces, Pines & Golden Autumn Larches) + BVH Proxy Cones
    bm_conifers = bmesh.new()
    tree_rng = random.Random(9142)
    placed = []
    attempts = 0
    while len(placed) < 88 and attempts < 8000:
        attempts += 1
        ang = tree_rng.random() * math.pi * 2.0
        rmax = rim_radius_at(ang) * 0.91
        rad = math.sqrt(tree_rng.random()) * rmax
        tx, tz = math.cos(ang) * rad, math.sin(ang) * rad
        ty = mountain_height_at(tx, tz)

        max_ty = 5.55 if attempts < 3500 else 6.10
        if ty < 1.05 or ty > max_ty:
            continue
        # Keep gleaming turquoise tarn lake & front lakeside view clear
        if lake_norm_r2(tx, tz) < 1.32:
            continue
        if tz > 7.6 and 2.8 < tx < 8.2:
            continue
        # Avoid intersecting boulder centers directly
        boulder_min_d = 1.25 if attempts < 3500 else 1.05
        if any(math.hypot(tx - bx, tz - bz) < boulder_min_d for (bx, bz) in boulder_centers):
            continue
        tree_min_d = 1.12 if attempts < 3500 else 0.92
        if any(math.hypot(tx - px, tz - pz) < tree_min_d for (px, pz) in placed):
            continue
        placed.append((tx, tz))

        h_mul = max(0.62, 1.22 - (ty - 1.2) * 0.11)
        th = tree_rng.uniform(2.0, 3.6) * h_mul
        roll = tree_rng.random()
        species = "larch" if roll < 0.26 else ("pine" if roll < 0.62 else "spruce")
        add_sculpted_conifer_tree(
            foliage_list, terrain_list, bm_conifers, tx, tz, th, species, tree_rng, len(placed)
        )

    conifer_proxy_obj = _link_bmesh(bm_conifers, "Proxy_Conifers", proxy_col)
    print(f"[Data Science Conifers] Placed {len(placed)} conifers with BVH proxy '{conifer_proxy_obj.name}'")

    # 2. Lush Finer Meadow Grasses & Alpine Wildflowers along sunlit lakeside & foothills
    wf_rng = random.Random(9288)
    for _ in range(720):
        ang = wf_rng.random() * math.pi * 2.0
        rad = wf_rng.uniform(1.8, rim_radius_at(ang) * 0.87)
        gx, gz = math.cos(ang) * rad, math.sin(ang) * rad
        gy = mountain_height_at(gx, gz)
        if gy < 1.15 or gy > 4.4:
            continue
        if lake_norm_r2(gx, gz) < 1.10:
            continue
        is_flower = wf_rng.random() < 0.24
        col = (
            wf_rng.choice(["#f7d66e", "#ee9658", "#9cc8f7", "#fff2db"])
            if is_flower
            else wf_rng.choice(["#5d9448", "#7cad54", "#487c40", "#a2ba5a"])
        )
        foliage_list.append(
            kit.make_stroke(
                pos=(gx, gy + 0.16, gz),
                dir_vec=(wf_rng.uniform(-0.25, 0.25), 1.0, wf_rng.uniform(-0.25, 0.25)),
                normal=(0.0, 0.35, 0.94),
                length=wf_rng.uniform(0.22, 0.38) if is_flower else wf_rng.uniform(0.32, 0.58),
                width=wf_rng.uniform(0.12, 0.20) if is_flower else wf_rng.uniform(0.08, 0.13),
                color=col,
                emit=0.0,
                brush="dab" if is_flower else "blade",
                facing=kit.STROKE_FACING["RIBBON"],
                motion=kit.STROKE_MOTION["WIND"],
                body=kit.STROKE_BODY["FOLIAGE"],
                sway=0.32,
                delay=kit.front_at((gx, gy, gz), wf_rng.random(), FRONT_ORIGIN, FRONT_RADIUS),
                seed=wf_rng.random(),
            )
        )

    # 3. Shoreline Snowmelt Foam Rim framing the Glacial Tarn cleanly (lift proud over water edge)
    shore_pts = []
    for i in range(48):
        th = (i / 48.0) * math.pi * 2.0
        sx = LAKE_CX + math.cos(th) * LAKE_RX * 0.95
        sz = LAKE_CZ + math.sin(th) * LAKE_RZ * 0.95
        sy = max(LAKE_Y + 0.14, mountain_height_at(sx, sz) + 0.22)
        shore_pts.append((sx, sy, sz))
    kit.sample_curve_to_strokes(
        shore_pts,
        terrain_list,
        count=64,
        palette=["#bceffc", "#e4fbff", "#7ee2f2"],
        brushes=("wash", "flat2", "round2"),
        length_scale=1.12,
        width=0.16,
        jitter_radius=0.05,
        facing=kit.STROKE_FACING["SURFACE"],
        emit=0.30,
        closed=True,
        body=kit.STROKE_BODY["WATER"],
        seed=9380,
    )

    # 4. Upper Glacier Meltwater Cascade trickling down from mountain cirque into the Glacial Tarn Lake
    inflow_ctrl = [
        (-0.8, mountain_height_at(-0.8, 1.0) + 0.18, 1.0),
        (0.4, mountain_height_at(0.4, 2.8) + 0.17, 2.8),
        (1.4, mountain_height_at(1.4, 4.4) + 0.16, 4.4),
        (2.0, LAKE_Y + 0.12, 5.2),
    ]
    inflow_pts = catmull_rom_spline(inflow_ctrl, samples_per_seg=10)
    kit.sample_curve_to_strokes(
        inflow_pts,
        terrain_list,
        count=58,
        palette=["#64d8ec", "#b4f2fc", "#e6fbff", "#3eb5d1"],
        brushes=("wash", "round2", "flat2"),
        length_scale=1.35,
        width=0.28,
        jitter_radius=0.07,
        facing=kit.STROKE_FACING["SURFACE"],
        emit=0.34,
        body=kit.STROKE_BODY["WATER"],
        seed=9395,
    )

    # 5. Outlet Mountain Stream & Cascading Cliff Waterfall spilling off front-right lip
    outflow_ctrl = [
        (4.0, LAKE_Y + 0.11, 9.0),
        (5.0, max(1.10, mountain_height_at(5.0, 10.8) + 0.18), 10.8),
        (6.0, max(0.75, mountain_height_at(6.0, 12.6) + 0.18), 12.6),
        (6.8, max(0.35, mountain_height_at(6.8, 14.5) + 0.16), 14.5),
    ]
    stream_pts = catmull_rom_spline(outflow_ctrl, samples_per_seg=10)
    kit.sample_curve_to_strokes(
        stream_pts,
        terrain_list,
        count=72,
        palette=["#5cd4e8", "#94ecfa", "#e0fafe", "#38acc9"],
        brushes=("wash", "flat2", "round2"),
        length_scale=1.38,
        width=0.42,
        jitter_radius=0.09,
        facing=kit.STROKE_FACING["SURFACE"],
        emit=0.32,
        motion=kit.STROKE_MOTION["SWIRL"],
        body=kit.STROKE_BODY["WATER"],
        sway=0.22,
        front_origin=FRONT_ORIGIN,
        front_radius=FRONT_RADIUS,
        seed=9410,
    )

    lip_x, lip_y, lip_z = stream_pts[-1]
    for ci in range(4):
        lat = (ci - 1.5) * 0.26
        wf_pts = []
        for k in range(14):
            f = k / 13.0
            wf_pts.append((lip_x + lat + f * 0.45, lip_y - (f ** 1.38) * 9.8, lip_z + 0.28 + f * 1.45))
        kit.sample_curve_to_strokes(
            wf_pts,
            wind_list,
            count=26,
            palette=["#84e8f8", "#cef8fe", "#edfdff", "#52c4dc"],
            brushes=("wash", "liner"),
            length_scale=1.55,
            width=0.30 if ci in (1, 2) else 0.20,
            jitter_radius=0.05,
            facing=kit.STROKE_FACING["RIBBON"],
            emit=0.56,
            unlit=True,
            motion=kit.STROKE_MOTION["WIND"],
            body=kit.STROKE_BODY["WATER"],
            sway=0.32,
            front_origin=FRONT_ORIGIN,
            front_radius=FRONT_RADIUS,
            seed=9450 + ci * 19,
        )

    return conifer_proxy_obj


def add_topographic_contours_and_alpine_winds(terrain_list, wind_list, packet_list, rng):
    """
    Silky-smooth Catmull-Rom alpine wind streams + subtle golden topographic contour rings + telemetry packets.
    """
    # 1. Two crisp, delicate golden-hour topographic elevation rings hovering proud around Hero Peak
    for c_idx, (iso_y, col_c) in enumerate([(5.6, "#8ec4a6"), (8.8, "#ffd69e")]):
        raw_pts = []
        n_ang = 56
        for i in range(n_ang):
            ang = (i / float(n_ang)) * math.pi * 2.0
            lo, hi = 0.2, 13.0
            for _ in range(10):
                mid = 0.5 * (lo + hi)
                h = mountain_height_at(-2.0 + math.cos(ang) * mid, -2.8 + math.sin(ang) * mid)
                if h > iso_y:
                    lo = mid
                else:
                    hi = mid
            r_found = 0.5 * (lo + hi) + 0.34
            if r_found < 12.8:
                raw_pts.append((-2.0 + math.cos(ang) * r_found, iso_y + 0.16, -2.8 + math.sin(ang) * r_found))
        if len(raw_pts) > 16:
            smooth_iso = catmull_rom_spline(raw_pts, samples_per_seg=2, closed=True)
            kit.sample_curve_to_strokes(
                smooth_iso,
                terrain_list,
                count=68 - c_idx * 14,
                palette=[col_c, "#ffeac8"],
                brushes=("liner",),
                length_scale=0.82,
                width=0.095,
                jitter_radius=0.012,
                facing=kit.STROKE_FACING["RIBBON"],
                emit=0.82,
                unlit=True,
                closed=True,
                body=kit.STROKE_BODY["GOLD_LEAF"] if c_idx == 1 else kit.STROKE_BODY["STANDARD"],
                front_origin=FRONT_ORIGIN,
                front_radius=FRONT_RADIUS,
                seed=9600 + c_idx * 31,
            )

    # 2. 3 Silky-Smooth Catmull-Rom Sweeping Alpine Wind & Thermal Streamlines soaring around the peaks
    wind_ctrl_sets = [
        [
            (-14.5, 4.8, 5.8),
            (-10.2, 8.8, 2.5),
            (-5.4, 14.6, -0.5),
            (0.8, 17.8, -2.6),
            (7.8, 15.6, -2.8),
            (13.8, 11.4, 0.2),
        ],
        [
            (-8.5, 3.2, 10.6),
            (-1.8, 2.6, 8.8),
            (3.6, 3.0, 5.8),
            (9.2, 6.8, 1.4),
            (12.2, 11.8, -3.4),
            (7.4, 14.2, -7.2),
        ],
        [
            (
                -2.0 + math.cos((k / 8.0) * math.pi * 2.0) * 4.6,
                15.85 + math.sin((k / 8.0) * math.pi * 2.0) * 0.55,
                -2.8 + math.sin((k / 8.0) * math.pi * 2.0) * 4.6,
            )
            for k in range(8)
        ],
    ]
    for wi, ctrl in enumerate(wind_ctrl_sets):
        is_closed = (wi == 2)
        smooth_pts = catmull_rom_spline(ctrl, samples_per_seg=14, closed=is_closed)
        is_gold = (wi == 0)
        kit.sample_curve_to_strokes(
            smooth_pts,
            wind_list,
            count=64 if wi < 2 else 48,
            palette=["#ffd69e", "#ffefd4", "#f09454"] if is_gold else ["#84e6f7", "#cdf8ff", "#56cfe1"],
            brushes=("liner", "wash"),
            length_scale=1.50,
            width=0.14 if wi < 2 else 0.11,
            jitter_radius=0.05,
            facing=kit.STROKE_FACING["RIBBON"],
            emit=0.92,
            unlit=True,
            closed=is_closed,
            motion=kit.STROKE_MOTION["SWIRL"],
            sway=0.32,
            front_origin=FRONT_ORIGIN,
            front_radius=FRONT_RADIUS,
            seed=9700 + wi * 43,
        )
        n_pk = 16
        for pk in range(n_pk):
            idx = int(((pk + 0.5) / float(n_pk)) * (len(smooth_pts) - 2))
            p0 = Vector(smooth_pts[idx])
            p1 = Vector(smooth_pts[idx + 1])
            tan = (p1 - p0).normalized()
            packet_list.append(
                kit.make_stroke(
                    pos=(p0.x, p0.y, p0.z),
                    dir_vec=(tan.x, tan.y, tan.z),
                    normal=(0.0, 1.0, 0.0),
                    length=0.44,
                    width=0.18,
                    color="#ffe5ad" if is_gold else "#b2f6ff",
                    emit=1.45,
                    unlit=True,
                    brush="round",
                    facing=kit.STROKE_FACING["RIBBON"],
                    motion=kit.STROKE_MOTION["SWIRL"],
                    sway=0.24,
                    delay=0.35 + (pk / float(n_pk)) * 0.45,
                    seed=rng.random(),
                )
            )


def build_data_science_scene(
    paint_style_id: str = "impasto",
    bake_bvh_ao: bool = True,
    export_json: bool = False,
    save_blend: bool = False,
):
    kit.setup_sanctuary_environment(
        "data-science",
        paint_style_id=paint_style_id,
        palette_override=ALPENGLOW_PALETTE,
        clear_existing=True,
    )
    _configure_fast_eevee()
    proxy_col = kit.get_or_create_collection("Guide_Proxies", hide=True)
    proxies = build_mountain_proxies(proxy_col)
    bpy.context.view_layer.update()

    rng = random.Random(9101)
    layers = {"terrain": [], "foliage": [], "wind": [], "packets": []}

    # 1. Sculpted Alpine Mountain Massif (smooth contour wrapping over peaks & arêtes, zero diagonal cards!)
    # Use crease_angle_deg=52.0 so steep organic alpine arêtes interpolate smoothly while open island rim clamps cleanly.
    kit.sample_mesh_to_strokes(
        proxies["mountain"],
        layers["terrain"],
        count=11500,
        color_fn=mountain_terrain_color,
        brushes=("round", "round2", "flat", "flat2", "dab", "knife"),
        length_range=(0.44, 0.86),
        width_ratio=0.54,
        flow="contour",
        under=True,
        top=True,
        under_scale=1.34,
        top_scale=0.55,
        bed_ratio=0.65,
        top_ratio=0.30,
        lift=0.0,
        dir_jitter=0.18,
        crease_angle_deg=52.0,
        recalc_normals=False,
        front_origin=FRONT_ORIGIN,
        front_radius=FRONT_RADIUS,
        seed=9101,
        filter_fn=lambda p, n, r: not (lake_norm_r2(p[0], p[2]) < 0.96 and p[1] < LAKE_Y + 0.14),
    )

    # 2. Faceted Floating Mountain Underside Keel (crisp > 35 deg cliff facet transitions preserved!)
    kit.sample_mesh_to_strokes(
        proxies["keel"],
        layers["terrain"],
        count=3600,
        color_fn=keel_cliff_color,
        brushes=("knife", "knife2", "flat", "flat2"),
        length_range=(0.56, 1.06),
        width_ratio=0.52,
        flow="strata",
        under=True,
        top=True,
        under_scale=1.34,
        top_scale=0.54,
        bed_ratio=0.65,
        top_ratio=0.25,
        lift=0.0,
        dir_jitter=0.18,
        crease_angle_deg=35.0,
        front_origin=FRONT_ORIGIN,
        front_radius=FRONT_RADIUS,
        seed=9180,
    )

    # 3. 14 Mossy Alpine Granite Boulders (watertight rounded curvature-hugging shells at macro zoom!)
    kit.sample_mesh_to_strokes(
        proxies["boulders"],
        layers["terrain"],
        count=2100,
        color_fn=boulder_color,
        brushes=("flat", "flat2", "round2", "dab", "knife"),
        length_range=(0.28, 0.50),
        width_ratio=0.66,
        flow="contour",
        under=True,
        top=True,
        under_scale=1.44,
        top_scale=0.54,
        bed_ratio=0.80,
        top_ratio=0.22,
        lift=0.0,
        dir_jitter=0.16,
        crease_angle_deg=55.0,
        solid_shingles=True,
        front_origin=FRONT_ORIGIN,
        front_radius=FRONT_RADIUS,
        seed=9215,
    )

    # 4. Gleaming Turquoise Glacial Tarn Lake (dedicated smooth mesh with R2 bed + monotonic pressure -> zero Z-fighting!)
    kit.sample_mesh_to_strokes(
        proxies["water"],
        layers["terrain"],
        count=950,
        color_fn=tarn_water_color,
        brushes=("flat2", "round2", "wash"),
        length_range=(0.42, 0.80),
        width_ratio=0.56,
        flow="contour",
        under=True,
        top=True,
        under_scale=1.26,
        top_scale=0.54,
        bed_ratio=0.60,
        top_ratio=0.28,
        lift=0.04,
        dir_jitter=0.20,
        recalc_normals=False,
        motion=kit.STROKE_MOTION["SWIRL"],
        body=kit.STROKE_BODY["WATER"],
        sway=0.16,
        front_origin=FRONT_ORIGIN,
        front_radius=FRONT_RADIUS,
        seed=9250,
    )

    # 5. Living Nature: 88 Tiered Alpine Conifers (+ Proxy_Conifers BVH occluders!), Wildflowers & Streams/Waterfall
    add_alpine_forest_meadow_and_streams(
        proxy_col, proxies["boulder_centers"], layers["terrain"], layers["foliage"], layers["wind"], rng
    )
    bpy.context.view_layer.update()

    # 6. Tasteful Data Science Layer: Smooth Catmull-Rom Alpine Wind Ribbons, Contours & Telemetry Packets
    add_topographic_contours_and_alpine_winds(layers["terrain"], layers["wind"], layers["packets"], rng)

    layer_modes = {"terrain": "opaque", "foliage": "opaque", "wind": "additive", "packets": "additive"}

    # 7. Dual-BVH Contact AO & Stroke-Accurate Golden-Hour Alpenglow Directional Sun Shadow Baking
    # Casts rays against Proxy_* meshes AND all 88 conifers' 5-tier bough strokes + terrain strokes
    # (automatically excludes Proxy_Tarn_Water so lake doesn't darken shoreline!).
    ao_stats = {}
    if bake_bvh_ao:
        ao_stats = kit.bake_bvh_contact_ao_and_shadows(
            layers,
            sanctuary_id="data-science",
            layer_modes=layer_modes,
            palette_override=ALPENGLOW_PALETTE,
            sun_dir_3js=ALPENGLOW_PALETTE["sunDir"],
            ao_rays=10,
            ao_radius=4.5,
            sun_rays=5,
            sun_distance=62.0,
            cone_tan=0.036,
            ao_min=0.20,
            emit_skip_threshold=0.10,
            color_grounding=0.14,
            skip_layers=("wind", "packets"),
            include_stroke_occluders=True,
        )

    total = kit.rebuild_blender_stroke_preview(
        "data-science",
        layers,
        layer_modes,
        paint_style_id=paint_style_id,
        group_offset_3js=GROUP_OFFSET,
    )
    print(
        f"[Data Science V2 style={paint_style_id}] total={total} "
        f"(terrain={len(layers['terrain'])}, foliage={len(layers['foliage'])}, "
        f"wind={len(layers['wind'])}, packets={len(layers['packets'])})"
    )

    if export_json:
        kit.export_sanctuary_strokes_json(
            OUT_JSON_PATH,
            sanctuary_id="data-science",
            paint_style_id=paint_style_id,
            layers_dict=layers,
            extra_meta={
                "groupOffset": list(GROUP_OFFSET),
                "surfaceConformingV2": True,
                "mountainCreaseAngleDeg": 52.0,
                "keelCreaseAngleDeg": 35.0,
                "bvhAoStats": ao_stats,
            },
            blend_save_path=OUT_BLEND_PATH if save_blend else None,
        )
        print(f"[Data Science Export] Saved {total} strokes -> {OUT_JSON_PATH}")
        if save_blend:
            print(f"[Data Science Export] Saved Blender scene -> {OUT_BLEND_PATH}")

    return layers, layer_modes


if __name__ == "__main__":
    build_data_science_scene(
        paint_style_id="impasto",
        bake_bvh_ao=True,
        export_json=True,
        save_blend=True,
    )
