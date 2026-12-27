"""
Modular 3D Blender Geometry & Surface-Conforming Painterly Stroke Cloud Builder for Sanctuary 4 — DataHelper
("Floating Crystalline SQL Vault & Hybrid Knowledge Graph Observatory") — Ticket 03 Re-Bake
Curated Paint Style: palette-knife (crisp bevelled basalt facets, smooth curved dual-tone arches,
BVH Contact AO + soft sun shadow grounding, ZERO dry brushes, ZERO graph collisions).
Strictly lives in .scratch/sanctuary-debug/blender/scripts/datahelper/dh_arch_builder.py
"""

import importlib
import inspect
import json
import math
import os
import random
import sys
import bmesh
import bpy
from mathutils import Vector

REPO_ROOT = "/home/juan/Desktop/Programacion/Proyectos/Portfolio/paintbrushrework"
BLENDER_DIR = os.path.join(REPO_ROOT, ".scratch/sanctuary-debug/blender")
SCRIPTS_DIR = os.path.join(BLENDER_DIR, "scripts/datahelper")
OUT_JSON_PATH = os.path.join(REPO_ROOT, ".scratch/sanctuary-debug/sanctuaries/datahelper/strokes.json")
OUT_BLEND_PATH = os.path.join(BLENDER_DIR, "scenes/datahelper.blend")

for p in (BLENDER_DIR, SCRIPTS_DIR):
    if p not in sys.path:
        sys.path.insert(0, p)

import blender_stroke_kit as kit
importlib.reload(kit)

BASELINE_JSON = os.path.join(BLENDER_DIR, "baseline/datahelper.json")

# True center of the 20-node Hybrid Knowledge Graph + SQL Relational Deck stage in +Z diorama space
STAGE_CX = 4.6
STAGE_CZ = -1.8

# Curated Palette Knife solid-core brushes (ZERO dryFlat/dryRound!)
KNIFE_BRUSHES = ("knife", "knife2", "flat", "flat2")
KNIFE_ARCH_BRUSHES = ("knife", "knife2", "flat", "flat2", "round")
KNIFE_TOP_BRUSHES = ("knife", "knife2", "flat2", "round")


def configure_fast_eevee():
    """
    Dynamically discovers the Blender 4.x/5.x EEVEE engine identifier from RNA enum_items
    and configures crisp 16-sample TAA without raytracing (plus fast Cycles fallback).
    """
    scene = bpy.context.scene
    try:
        enum_ids = [
            item.identifier
            for item in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items
        ]
    except Exception:
        enum_ids = ["BLENDER_EEVEE_NEXT", "BLENDER_EEVEE", "CYCLES"]

    chosen = None
    for candidate in ("BLENDER_EEVEE_NEXT", "BLENDER_EEVEE"):
        if candidate in enum_ids:
            chosen = candidate
            break
    if chosen is None:
        for eid in enum_ids:
            if "EEVEE" in eid.upper():
                chosen = eid
                break
    if chosen is not None:
        try:
            scene.render.engine = chosen
        except Exception:
            pass

    if hasattr(scene, "eevee"):
        for attr, val in (
            ("taa_render_samples", 16),
            ("use_raytracing", False),
            ("use_gtao", True),
        ):
            if hasattr(scene.eevee, attr):
                try:
                    setattr(scene.eevee, attr, val)
                except Exception:
                    pass

    if hasattr(scene, "cycles"):
        for attr, val in (
            ("samples", 12),
            ("preview_samples", 8),
            ("max_bounces", 2),
            ("transparent_max_bounces", 4),
            ("use_denoising", False),
        ):
            if hasattr(scene.cycles, attr):
                try:
                    setattr(scene.cycles, attr, val)
                except Exception:
                    pass

    print(f"[RenderEngine] available={enum_ids} active={scene.render.engine}")


def load_baseline_graph_layers():
    """Loads ONLY the reference graph_* layers (with graphOffset=[3.4, 0.35, -1.6]) for spatial check."""
    with open(BASELINE_JSON, "r", encoding="utf-8") as f:
        data = json.load(f)
    graph_offset = tuple(data.get("graphOffset", [3.4, 0.35, -1.6]))
    layers = {}
    modes = {}
    offsets = {}
    for k, v in data.get("layers", {}).items():
        if k.startswith("graph_"):
            layers[k] = v
            is_add = any(tok in k.lower() for tok in ("additive", "halo", "edge", "grid", "bridge"))
            modes[k] = "additive" if is_add else "opaque"
            offsets[k] = graph_offset
    return layers, modes, offsets


def build_reference_card_proxies():
    """
    Builds lightweight reference stroke outlines for the 3 floating multimodal study cards
    (PDF, XLS, WAV) at their exact DebugDataHelperGraph coordinates ([1.4, 0.2, 0] + basePos)
    ONLY for with-graph verification renders (never exported into strokes.json).
    """
    cards = [
        ("pdf", (2.0, 9.1, -11.4), (5.6, 3.5), "#ff884d", "#ffead0", 0.22),
        ("xls", (15.8, 1.4, -10.4), (5.6, 3.5), "#ff884d", "#7bc6e6", -0.28),
        ("wav", (9.4, 10.0, -12.6), (5.5, 3.35), "#68bee6", "#fff0db", -0.08),
    ]
    ref_strokes = []
    for idx, (_, (cx, cy, cz), (w, h), acc, sec, yaw) in enumerate(cards):
        hw, hh = w * 0.5, h * 0.5
        cy_cos, cy_sin = math.cos(yaw), math.sin(yaw)

        def rot_pt(lx, ly):
            return [cx + lx * cy_cos, cy + ly, cz - lx * cy_sin]

        corners = [rot_pt(-hw, -hh), rot_pt(hw, -hh), rot_pt(hw, hh), rot_pt(-hw, hh)]
        kit.sample_curve_to_strokes(
            corners,
            ref_strokes,
            count=26,
            palette=[acc, sec],
            brushes=("liner", "flat"),
            length_scale=1.35,
            width=0.18,
            jitter_radius=0.02,
            facing=kit.STROKE_FACING["RIBBON"],
            emit=0.72,
            unlit=True,
            closed=True,
            seed=950 + idx * 31,
        )
    return ref_strokes


def _new_proxy_mesh(
    name: str,
    bm: bmesh.types.BMesh,
    proxy_col,
    closed: bool = True,
    expected_normal_3js=None,
):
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
                    if sum(f.normal.dot(exp_b) for f in bm.faces) < 0.0:
                        for f in bm.faces:
                            f.normal_flip()
    bm.normal_update()
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    proxy_col.objects.link(obj)
    return obj


def _add_prism_t(
    bm: bmesh.types.BMesh,
    center_t,
    rx: float,
    rz: float,
    y_bot: float,
    y_top: float,
    sides: int = 6,
    yaw: float = 0.0,
    taper_bot: float = 1.0,
    taper_top: float = 1.0,
    shift_top_xz=(0.0, 0.0),
):
    """Adds a vertical or slightly canted polygonal prism in Three.js coords via kit.t2b_point."""
    cx, _, cz = center_t
    bot_verts = []
    top_verts = []
    for i in range(sides):
        ang = yaw + (i / sides) * math.pi * 2.0
        ca, sa = math.cos(ang), math.sin(ang)
        vb = bm.verts.new(kit.t2b_point((cx + ca * rx * taper_bot, y_bot, cz + sa * rz * taper_bot)))
        vt = bm.verts.new(
            kit.t2b_point((
                cx + shift_top_xz[0] + ca * rx * taper_top,
                y_top,
                cz + shift_top_xz[1] + sa * rz * taper_top,
            ))
        )
        bot_verts.append(vb)
        top_verts.append(vt)
    for i in range(sides):
        ni = (i + 1) % sides
        bm.faces.new((bot_verts[i], bot_verts[ni], top_verts[ni], top_verts[i]))
    bm.faces.new(list(reversed(bot_verts)))
    bm.faces.new(top_verts)


def _add_box_t(bm: bmesh.types.BMesh, center_t, size_xyz, yaw: float = 0.0, tilt_x: float = 0.0):
    """Adds an oriented 3D architectural block in Three.js coordinates."""
    cx, cy, cz = center_t
    hx, hy, hz = size_xyz[0] * 0.5, size_xyz[1] * 0.5, size_xyz[2] * 0.5
    cy_c, cy_s = math.cos(yaw), math.sin(yaw)
    tx_c, tx_s = math.cos(tilt_x), math.sin(tilt_x)

    local_corners = [
        (-hx, -hy, -hz), (hx, -hy, -hz), (hx, -hy, hz), (-hx, -hy, hz),
        (-hx, hy, -hz), (hx, hy, -hz), (hx, hy, hz), (-hx, hy, hz),
    ]
    verts = []
    for lx, ly, lz in local_corners:
        ty = ly * tx_c - lz * tx_s
        tz = ly * tx_s + lz * tx_c
        wx = cx + lx * cy_c + tz * cy_s
        wz = cz - lx * cy_s + tz * cy_c
        wy = cy + ty
        verts.append(bm.verts.new(kit.t2b_point((wx, wy, wz))))

    quads = [
        (0, 3, 2, 1), (4, 5, 6, 7),
        (0, 1, 5, 4), (1, 2, 6, 5),
        (2, 3, 7, 6), (3, 0, 4, 7),
    ]
    for q in quads:
        bm.faces.new([verts[idx] for idx in q])


def _add_continuous_arc_step_t(
    bm: bmesh.types.BMesh,
    cx: float,
    cz: float,
    irx: float,
    orx: float,
    irz: float,
    orz: float,
    yb: float,
    yt: float,
    a_start: float,
    a_end: float,
    arc_segs: int = 28,
):
    """
    Builds a single continuous welded curved step tier (shared vertices across segments)
    so smooth curvature wraps cleanly around the elliptical rim while tread/riser 90 deg
    edges remain crisp >35 deg architectural creases with ZERO internal seam artifacts.
    """
    bi, bo, ti, to = [], [], [], []
    for s in range(arc_segs + 1):
        ang = a_start + (s / arc_segs) * (a_end - a_start)
        ca, sa = math.cos(ang), math.sin(ang)
        bi.append(bm.verts.new(kit.t2b_point((cx + ca * irx, yb, cz + sa * irz))))
        bo.append(bm.verts.new(kit.t2b_point((cx + ca * orx, yb, cz + sa * orz))))
        ti.append(bm.verts.new(kit.t2b_point((cx + ca * irx, yt, cz + sa * irz))))
        to.append(bm.verts.new(kit.t2b_point((cx + ca * orx, yt, cz + sa * orz))))

    for s in range(arc_segs):
        bm.faces.new((ti[s], to[s], to[s + 1], ti[s + 1]))   # Top tread
        bm.faces.new((bo[s], bi[s], bi[s + 1], bo[s + 1]))   # Bottom
        bm.faces.new((bo[s], bo[s + 1], to[s + 1], to[s]))   # Outer riser
        bm.faces.new((bi[s + 1], bi[s], ti[s], ti[s + 1]))   # Inner riser

    # End caps strictly at the open start/end faces of the amphitheater arc
    bm.faces.new((bi[0], bo[0], to[0], ti[0]))
    bm.faces.new((bo[-1], bi[-1], ti[-1], to[-1]))


def _catmull_rom_chain(ctrl_pts: list, subdivisions: int = 8) -> list:
    """Evaluates a smooth 3D Catmull-Rom spline across control points in Three.js space."""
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


def _add_swept_rib_tube_t(bm: bmesh.types.BMesh, spine_pts_t: list, radii_xy: list, sides: int = 12):
    """
    Extrudes a smooth 3D architectural rib/arch mesh along a 3D Three.js spine.
    Default sides=12 (30 deg dihedral <= 35 deg) yields smooth vertex normals & curvature wrapping!
    """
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
            ang = (s / sides) * math.pi * 2.0 + math.pi / sides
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


# ===========================================================================
# STAGE 1: Floating Archive Island, Columnar Basalt & Sunken SQL Vault Courtyard
# ===========================================================================
def build_stage1_island_foundation(
    opaque_strokes: list,
    translucent_strokes: list,
    additive_strokes: list,
    proxy_col,
    density_mul: float = 1.0,
):
    """
    Models & paints the sculptural 3D Floating Archive Island & Crystalline SQL Vault Foundation:
      1. Faceted basalt-and-bronze floating keel (y = -4.22 tapering down to -14.35) + 2 flanking sub-keels
      2. 26 geometric hexagonal Columnar Basalt & SQL Schema Strata pillars (crisp 60/90 deg facets)
      3. Sunken Obsidian-Cerulean SQL Vault Courtyard Basin (y = -4.32) + continuous 3-tier Stepped SQL Rim
      4. Smooth Obsidian-Water Courtyard Glaze (Proxy_VaultGlazePool -> translucent_strokes, zero Z-fighting)
    """
    bm_keel = bmesh.new()
    ring_specs = [
        (-4.22, 15.8, 9.5, 0.08, 0.00),
        (-5.15, 16.4, 9.8, 0.14, 0.08),
        (-6.65, 13.8, 8.2, 0.19, 0.17),
        (-8.60, 9.6, 5.8, 0.22, 0.28),
        (-10.85, 5.2, 3.3, 0.24, 0.39),
        (-12.75, 2.1, 1.4, 0.18, 0.52),
    ]
    seg_n = 18
    keel_rings = []
    rng_geo = random.Random(4101)
    for r_idx, (yt, rx, rz, crag, twist) in enumerate(ring_specs):
        ring_v = []
        for s in range(seg_n):
            ang = twist + (s / seg_n) * math.pi * 2.0
            facet_mod = 1.0 + crag * math.cos(ang * 5.0 + r_idx * 1.1) + (rng_geo.random() - 0.5) * crag * 0.65
            z_bias = 0.88 if math.sin(ang) > 0.25 else 1.08
            px = STAGE_CX + math.cos(ang) * rx * facet_mod
            pz = STAGE_CZ + math.sin(ang) * rz * facet_mod * z_bias
            py = yt + (rng_geo.random() - 0.5) * 0.22
            ring_v.append(bm_keel.verts.new(kit.t2b_point((px, py, pz))))
        keel_rings.append(ring_v)

    for r_idx in range(len(keel_rings) - 1):
        r0, r1 = keel_rings[r_idx], keel_rings[r_idx + 1]
        for s in range(seg_n):
            ns = (s + 1) % seg_n
            bm_keel.faces.new((r0[s], r1[s], r1[ns], r0[ns]))

    bm_keel.faces.new(keel_rings[0])
    apex_v = bm_keel.verts.new(kit.t2b_point((STAGE_CX + 0.2, -14.35, STAGE_CZ - 0.3)))
    bot_ring = keel_rings[-1]
    for s in range(seg_n):
        ns = (s + 1) % seg_n
        bm_keel.faces.new((bot_ring[s], apex_v, bot_ring[ns]))

    _add_prism_t(bm_keel, (-5.4, 0.0, -2.8), 2.9, 2.3, -11.8, -5.4, sides=6, yaw=0.35, taper_bot=0.12, taper_top=1.0)
    _add_prism_t(bm_keel, (15.2, 0.0, -3.0), 3.2, 2.5, -12.3, -5.3, sides=6, yaw=-0.28, taper_bot=0.12, taper_top=1.0)

    keel_obj = _new_proxy_mesh("Proxy_IslandKeel", bm_keel, proxy_col, closed=True)

    # 2. Geometric Hexagonal Columnar Basalt & SQL Strata Clusters around cliff rim
    bm_cols = bmesh.new()
    col_rng = random.Random(4207)
    num_pillars = 26
    for i in range(num_pillars):
        ang = (i / num_pillars) * math.pi * 2.0 + col_rng.uniform(-0.05, 0.05)
        sa = math.sin(ang)
        is_front_center = sa > 0.38 and abs(math.cos(ang)) < 0.74
        rad_mul = col_rng.uniform(0.93, 1.07)
        cx = STAGE_CX + math.cos(ang) * 15.7 * rad_mul
        cz = STAGE_CZ + sa * (8.5 if sa > 0 else 9.9) * rad_mul
        y_top = -4.18 - col_rng.uniform(0.0, 0.45) if is_front_center else -3.48 + col_rng.uniform(-0.35, 0.28)
        y_bot = -8.5 - col_rng.uniform(0.6, 3.3)
        pr = col_rng.uniform(0.86, 1.50)
        _add_prism_t(bm_cols, (cx, 0.0, cz), pr, pr * 0.92, y_bot, y_top, sides=6, yaw=ang * 0.5, taper_bot=0.60, taper_top=0.96)
        if i % 2 == 0:
            cx2 = cx + math.cos(ang + 0.24) * pr * 1.18
            cz2 = cz + math.sin(ang + 0.24) * pr * 1.12
            _add_prism_t(
                bm_cols,
                (cx2, 0.0, cz2),
                pr * 0.74,
                pr * 0.70,
                y_bot + 1.1,
                y_top - 0.55,
                sides=6,
                yaw=ang,
                taper_bot=0.66,
                taper_top=0.96,
            )

    cols_obj = _new_proxy_mesh("Proxy_ColumnarBasaltStrata", bm_cols, proxy_col, closed=True)

    # 3. Sunken Obsidian-Cerulean SQL Vault Basin + Continuous Welded 3-Tier Stepped SQL Amphitheater
    bm_vault = bmesh.new()
    _add_prism_t(bm_vault, (STAGE_CX, 0.0, STAGE_CZ), 12.6, 7.1, -4.65, -4.32, sides=24, yaw=math.pi / 24.0)

    tier_defs = [
        (11.6, 13.4, 6.4, 7.6, -4.35, -3.98),
        (13.1, 14.9, 7.3, 8.6, -4.02, -3.66),
        (14.5, 16.5, 8.3, 9.7, -3.70, -3.36),
    ]
    for irx, orx, irz, orz, yb, yt in tier_defs:
        _add_continuous_arc_step_t(
            bm_vault,
            STAGE_CX,
            STAGE_CZ,
            irx,
            orx,
            irz,
            orz,
            yb,
            yt,
            a_start=0.84 * math.pi,
            a_end=2.16 * math.pi,
            arc_segs=28,
        )

    vault_obj = _new_proxy_mesh("Proxy_VaultCourtyardAndSteps", bm_vault, proxy_col, closed=True)

    # 4. Sunken Courtyard Obsidian-Water Glaze Surface (Proxy_VaultGlazePool -> excluded from BVH occluders)
    bm_glaze = bmesh.new()
    g_segs = 32
    g_center = bm_glaze.verts.new(kit.t2b_point((STAGE_CX, -4.28, STAGE_CZ)))
    g_rings = []
    for frac in (0.35, 0.68, 0.94):
        ring = []
        for s in range(g_segs):
            ang = (s / g_segs) * math.pi * 2.0
            ring.append(bm_glaze.verts.new(kit.t2b_point((STAGE_CX + math.cos(ang) * 11.4 * frac, -4.28, STAGE_CZ + math.sin(ang) * 6.25 * frac))))
        g_rings.append(ring)
    for s in range(g_segs):
        ns = (s + 1) % g_segs
        bm_glaze.faces.new((g_center, g_rings[0][ns], g_rings[0][s]))
    for ri in range(len(g_rings) - 1):
        r0, r1 = g_rings[ri], g_rings[ri + 1]
        for s in range(g_segs):
            ns = (s + 1) % g_segs
            bm_glaze.faces.new((r0[s], r1[s], r1[ns], r0[ns]))
    glaze_obj = _new_proxy_mesh("Proxy_VaultGlazePool", bm_glaze, proxy_col, closed=False, expected_normal_3js=(0.0, 1.0, 0.0))

    # --- Painterly Surface Sampling for Stage 1 (all stone/basalt emit <= 0.08 for rich BVH AO!) ---
    def keel_color_fn(pos, nrm, rng):
        y = pos[1]
        sun_facing = max(0.0, nrm[0] * 0.38 + nrm[1] * 0.55 - nrm[2] * 0.45)
        strata_band = math.sin(y * 2.35 + pos[0] * 0.18)
        if y < -10.2:
            if rng.random() < 0.12:
                return ("#3b6982", 0.07)
            return (rng.choice(["#141112", "#1c1615", "#261d1a"]), 0.02)
        if strata_band > 0.56 and y > -8.7:
            if rng.random() < 0.44:
                return (rng.choice(["#2d5369", "#3b6982", "#5c99b8"]), 0.07)
            return (rng.choice(["#8a5838", "#b87344", "#d98a4e"]), 0.07)
        if sun_facing > 0.30:
            return (rng.choice(["#4d3629", "#6e4933", "#8a5838", "#a86b42"]), 0.05)
        return (rng.choice(["#191514", "#231c19", "#30241f", "#3d2d25"]), 0.02)

    kit.sample_mesh_to_strokes(
        keel_obj,
        opaque_strokes,
        count=int(4200 * density_mul),
        color_fn=keel_color_fn,
        brushes=KNIFE_BRUSHES,
        top_brushes=KNIFE_TOP_BRUSHES,
        length_range=(0.56, 1.10),
        width_ratio=0.48,
        flow="strata",
        under=True,
        top=True,
        under_scale=1.34,
        top_scale=0.54,
        bed_ratio=0.65,
        top_ratio=0.28,
        lift=0.0,
        dir_jitter=0.16,
        bend_range=(-0.10, 0.10),
        crease_angle_deg=35.0,
        front_origin=(STAGE_CX, -4.0, STAGE_CZ),
        front_radius=24.0,
        seed=4301,
    )

    def columnar_color_fn(pos, nrm, rng):
        is_top_cap = nrm[1] > 0.65
        is_right_cool = pos[0] > STAGE_CX + 3.5
        if is_top_cap:
            if rng.random() < (0.54 if is_right_cool else 0.32):
                return (rng.choice(["#3b6982", "#5c9ab8", "#7bc6e6"]), 0.08)
            return (rng.choice(["#b57142", "#d98a4e", "#f0ae73"]), 0.08)
        if nrm[0] * 0.4 - nrm[2] * 0.3 > 0.12:
            return (rng.choice(["#7d543c", "#a36b48", "#c48054", "#46758f"]), 0.06)
        return (rng.choice(["#463a38", "#574640", "#3a4f61", "#684d3f"]), 0.03)

    kit.sample_mesh_to_strokes(
        cols_obj,
        opaque_strokes,
        count=int(3000 * density_mul),
        color_fn=columnar_color_fn,
        brushes=KNIFE_BRUSHES,
        top_brushes=KNIFE_TOP_BRUSHES,
        length_range=(0.42, 0.84),
        width_ratio=0.44,
        flow="upward",
        under=True,
        top=True,
        under_scale=1.28,
        top_scale=0.54,
        bed_ratio=0.65,
        top_ratio=0.28,
        lift=0.0,
        dir_jitter=0.12,
        body=kit.STROKE_BODY["STANDARD"],
        bend_range=(-0.05, 0.05),
        crease_angle_deg=35.0,
        front_origin=(STAGE_CX, -4.0, STAGE_CZ),
        front_radius=24.0,
        seed=4409,
    )

    def vault_color_fn(pos, nrm, rng):
        dx = (pos[0] - STAGE_CX) / 11.5
        dz = (pos[2] - STAGE_CZ) / 6.4
        r2 = dx * dx + dz * dz
        if pos[1] < -4.18 and r2 < 0.92:
            if rng.random() < 0.24:
                return (rng.choice(["#1f3647", "#2b4b61", "#3a6580"]), 0.06)
            return (rng.choice(["#141820", "#1a212b", "#222834", "#261f1d"]), 0.02)
        if nrm[1] > 0.65:
            return (rng.choice(["#6e4832", "#9c6540", "#d98a4e", "#3b6982"]), 0.07)
        return (rng.choice(["#2a221f", "#453328", "#273f52", "#8a5838"]), 0.05)

    kit.sample_mesh_to_strokes(
        vault_obj,
        opaque_strokes,
        count=int(2700 * density_mul),
        color_fn=vault_color_fn,
        brushes=KNIFE_BRUSHES,
        top_brushes=KNIFE_TOP_BRUSHES,
        length_range=(0.44, 0.86),
        width_ratio=0.50,
        flow="contour",
        under=True,
        top=True,
        under_scale=1.30,
        top_scale=0.54,
        bed_ratio=0.65,
        top_ratio=0.24,
        lift=0.0,
        dir_jitter=0.14,
        bend_range=(-0.07, 0.07),
        crease_angle_deg=35.0,
        front_origin=(STAGE_CX, -4.0, STAGE_CZ),
        front_radius=22.0,
        seed=4517,
    )

    # Sunken Obsidian-Cerulean Translucent Glaze (surface-conforming with monotonic pressure, ZERO Z-fighting!)
    def glaze_color_fn(pos, nrm, rng):
        return rng.choice(["#1f3c4f", "#2d5873", "#3b6982", "#4b3528"]), 0.08

    kit.sample_mesh_to_strokes(
        glaze_obj,
        translucent_strokes,
        count=int(950 * density_mul),
        color_fn=glaze_color_fn,
        brushes=("flat2", "round", "knife2"),
        length_range=(0.46, 0.88),
        width_ratio=0.52,
        flow="contour",
        under=True,
        top=False,
        under_scale=1.24,
        bed_ratio=0.55,
        lift=0.04,
        dir_jitter=0.16,
        recalc_normals=False,
        body=kit.STROKE_BODY["WATER"],
        front_origin=(STAGE_CX, -4.0, STAGE_CZ),
        front_radius=22.0,
        seed=4603,
    )

    # Stepped SQL Ledger Rim Accent Arcs (lifted cleanly above step treads as RIBBONs to avoid coplanar fights)
    for t_idx, (irx, iy, col_pair) in enumerate([
        (11.65, -3.95, ["#7bc6e6", "#3b6982"]),
        (13.15, -3.63, ["#d98a4e", "#ffbd7c"]),
        (14.55, -3.33, ["#7bc6e6", "#ffead0"]),
    ]):
        irz = 6.45 + t_idx * 0.92
        arc_pts = []
        for s in range(32):
            ang = 0.84 * math.pi + (s / 31) * (1.32 * math.pi)
            arc_pts.append([STAGE_CX + math.cos(ang) * irx, iy, STAGE_CZ + math.sin(ang) * irz])
        kit.sample_curve_to_strokes(
            arc_pts,
            opaque_strokes,
            count=46,
            palette=col_pair,
            brushes=("knife", "liner"),
            length_scale=1.32,
            width=0.18,
            jitter_radius=0.015,
            facing=kit.STROKE_FACING["RIBBON"],
            emit=0.36,
            body=kit.STROKE_BODY["GOLD_LEAF"] if t_idx == 1 else kit.STROKE_BODY["STANDARD"],
            front_origin=(STAGE_CX, -4.0, STAGE_CZ),
            front_radius=24.0,
            seed=4700 + t_idx * 29,
        )

    front_sill_pts = []
    for s in range(21):
        ang = 0.18 * math.pi + (s / 20) * (0.64 * math.pi)
        front_sill_pts.append([STAGE_CX + math.cos(ang) * 11.9, -4.16, STAGE_CZ + math.sin(ang) * 6.5])
    kit.sample_curve_to_strokes(
        front_sill_pts,
        opaque_strokes,
        count=34,
        palette=["#8a5838", "#d98a4e", "#3b6982"],
        brushes=("knife", "flat"),
        length_scale=1.35,
        width=0.24,
        jitter_radius=0.02,
        facing=kit.STROKE_FACING["RIBBON"],
        emit=0.20,
        front_origin=(STAGE_CX, -4.0, STAGE_CZ),
        front_radius=24.0,
        seed=4799,
    )

    return {"keel": keel_obj, "columns": cols_obj, "vault": vault_obj, "glaze": glaze_obj}


# ===========================================================================
# STAGE 2: Hybrid RAG Observatory Architecture, Dual-Tone Arches & 3 Plinths
# ===========================================================================
def build_stage2_observatory_architecture(
    opaque_strokes: list,
    translucent_strokes: list,
    additive_strokes: list,
    proxy_col,
    density_mul: float = 1.0,
):
    """
    Models & paints the Bespoke Hybrid RAG Observatory Architecture framing the 20-node graph:
      1. Left Asymmetric Library Colonnade Buttress & Codex Alcove Pier (x ~ -8.4, z ~ -4.8)
      2. Right Asymmetric Relational Spire Buttress & Schema Fin Tower (x ~ +18.8, z ~ -6.2)
      3. Smooth 12-sided Sweeping Dual-Tone Copper-Amber / Cerulean Observatory Arches
         (z ~ -12..-15.6, crowning at y ~ 13.85 — 100% clear of 20-node graph & study cards!)
      4. Low Rear Apse Archive Parapet (separate proxy for crisp 90/60 deg facets)
      5. 3 Multimodal Ingestion Plinths / Monolith Pedestals (PDF, WAV, XLS) + luminous conduits
    """
    # 1. Left Library Colonnade Buttress & Codex Pier
    bm_left = bmesh.new()
    _add_box_t(bm_left, (-8.3, -2.6, -4.6), (3.4, 2.2, 4.8), yaw=0.26)
    _add_prism_t(bm_left, (-8.8, 0.0, -3.2), 1.05, 1.05, -1.6, 7.6, sides=8, yaw=0.22, taper_top=0.82)
    _add_prism_t(bm_left, (-7.7, 0.0, -6.1), 1.15, 1.15, -1.6, 8.9, sides=8, yaw=0.22, taper_top=0.78)
    for ly in (0.6, 3.4, 6.2):
        _add_box_t(bm_left, (-8.25, ly, -4.65), (1.75, 0.55, 3.6), yaw=0.26)
    _add_box_t(bm_left, (-8.1, 8.15, -5.0), (2.4, 0.85, 3.8), yaw=0.26)
    _add_prism_t(bm_left, (-10.1, 0.0, -4.8), 1.25, 1.55, -3.6, 3.8, sides=6, yaw=0.26, taper_top=0.45, shift_top_xz=(1.1, 0.0))
    left_obj = _new_proxy_mesh("Proxy_LeftLibraryButtress", bm_left, proxy_col, closed=True)

    # 2. Right Relational Spire Buttress & Schema Fin Tower
    bm_right = bmesh.new()
    _add_box_t(bm_right, (18.8, -2.5, -6.0), (3.5, 2.4, 5.0), yaw=-0.30)
    _add_prism_t(bm_right, (19.2, 0.0, -4.4), 1.05, 1.05, -1.5, 8.4, sides=6, yaw=-0.30, taper_top=0.76)
    _add_prism_t(bm_right, (18.3, 0.0, -7.5), 1.22, 1.22, -1.5, 10.2, sides=6, yaw=-0.30, taper_top=0.72)
    for idx_f, fy in enumerate((0.2, 2.7, 5.2, 7.7)):
        fin_w = 2.3 - idx_f * 0.22
        _add_box_t(bm_right, (18.75, fy, -5.95), (fin_w, 0.48, 3.8), yaw=-0.30)
    _add_prism_t(bm_right, (20.6, 0.0, -6.2), 1.35, 1.65, -3.5, 4.8, sides=6, yaw=-0.30, taper_top=0.42, shift_top_xz=(-1.2, 0.0))
    right_obj = _new_proxy_mesh("Proxy_RightRelationalButtress", bm_right, proxy_col, closed=True)

    # 3A. Smooth 12-Sided Sweeping Dual-Tone Copper-Amber / Cerulean Observatory Arches
    bm_arches = bmesh.new()
    primary_arch_ctrl = [
        (-7.7, 8.4, -5.6),
        (-5.2, 11.4, -9.8),
        (-0.8, 13.2, -13.4),
        (5.6, 13.85, -14.5),
        (12.2, 13.1, -13.5),
        (16.4, 11.4, -10.4),
        (18.3, 9.6, -7.3),
    ]
    primary_arch_pts = _catmull_rom_chain(primary_arch_ctrl, subdivisions=8)
    primary_radii = [
        (0.58 - 0.16 * math.sin((i / max(1, len(primary_arch_pts) - 1)) * math.pi), 0.44)
        for i in range(len(primary_arch_pts))
    ]
    _add_swept_rib_tube_t(bm_arches, primary_arch_pts, primary_radii, sides=12)

    secondary_arch_ctrl = [
        (-8.6, 5.6, -4.2),
        (-6.8, 9.5, -9.6),
        (-2.2, 12.1, -14.4),
        (5.6, 12.75, -15.6),
        (13.4, 12.0, -14.5),
        (17.6, 9.4, -10.6),
        (19.1, 6.2, -5.4),
    ]
    secondary_arch_pts = _catmull_rom_chain(secondary_arch_ctrl, subdivisions=8)
    secondary_radii = [(0.40, 0.34) for _ in range(len(secondary_arch_pts))]
    _add_swept_rib_tube_t(bm_arches, secondary_arch_pts, secondary_radii, sides=12)

    arches_obj = _new_proxy_mesh("Proxy_ObservatoryArches", bm_arches, proxy_col, closed=True)

    # 3B. Low Rear Apse Archive Parapet & Hexagonal Pilasters (separate proxy for crisp >35 deg facets)
    bm_parapet = bmesh.new()
    parapet_segs = 14
    for s in range(parapet_segs):
        t0 = 1.14 * math.pi + (s / parapet_segs) * (0.72 * math.pi)
        t1 = 1.14 * math.pi + ((s + 1) / parapet_segs) * (0.72 * math.pi)
        tm = 0.5 * (t0 + t1)
        px = STAGE_CX + math.cos(tm) * 14.2
        pz = STAGE_CZ + math.sin(tm) * 8.4
        yaw_seg = -tm + math.pi * 0.5
        _add_box_t(bm_parapet, (px, -2.55, pz), (2.25, 1.85, 0.92), yaw=yaw_seg)
        if s % 2 == 0:
            _add_prism_t(bm_parapet, (px, 0.0, pz), 0.52, 0.52, -3.5, -1.15, sides=6, yaw=tm)
    parapet_obj = _new_proxy_mesh("Proxy_RearApseParapet", bm_parapet, proxy_col, closed=True)

    # 4. Three Multimodal Ingestion Plinths / Monolith Pedestals (PDF, WAV, XLS)
    bm_plinths = bmesh.new()
    _add_prism_t(bm_plinths, (-6.9, 0.0, 1.7), 1.45, 1.45, -3.95, -2.55, sides=8, yaw=0.2, taper_top=0.84)
    _add_box_t(bm_plinths, (-6.9, -1.05, 1.7), (1.45, 2.75, 0.44), yaw=0.42, tilt_x=-0.12)

    _add_prism_t(bm_plinths, (-6.2, 0.0, -7.2), 1.40, 1.40, -3.65, -2.25, sides=8, yaw=0.4, taper_top=0.84)
    _add_prism_t(bm_plinths, (-6.2, 0.0, -7.2), 0.48, 0.48, -2.25, 1.35, sides=6, yaw=0.3, taper_top=0.55)
    _add_prism_t(bm_plinths, (-6.85, 0.0, -6.75), 0.32, 0.32, -2.25, 0.45, sides=6, yaw=0.3, taper_top=0.60)
    _add_prism_t(bm_plinths, (-5.55, 0.0, -7.65), 0.32, 0.32, -2.25, 0.55, sides=6, yaw=0.3, taper_top=0.60)

    _add_prism_t(bm_plinths, (16.5, 0.0, 2.1), 1.55, 1.55, -3.95, -2.50, sides=8, yaw=-0.25, taper_top=0.84)
    _add_box_t(bm_plinths, (16.5, -1.15, 2.1), (1.62, 2.55, 0.62), yaw=-0.46, tilt_x=-0.08)
    _add_box_t(bm_plinths, (16.5, 0.32, 2.1), (1.10, 0.45, 0.48), yaw=-0.46)
    plinths_obj = _new_proxy_mesh("Proxy_IngestionPedestals", bm_plinths, proxy_col, closed=True)

    # --- Painterly Surface Sampling for Stage 2 (emit <= 0.08 so BVH AO & sun shadows bake richly!) ---
    def left_buttress_color(pos, nrm, rng):
        shelf_band = any(abs(pos[1] - sy) < 0.34 for sy in (0.6, 3.4, 6.2, 8.15))
        if shelf_band:
            return (rng.choice(["#d98a4e", "#f2b476", "#ffead0"]), 0.08)
        if nrm[0] > 0.25 or nrm[2] > 0.25:
            return (rng.choice(["#5e402d", "#8a5838", "#b57445", "#c98b5b"]), 0.06)
        return (rng.choice(["#211a18", "#332620", "#473328", "#2b3844"]), 0.03)

    kit.sample_mesh_to_strokes(
        left_obj,
        opaque_strokes,
        count=int(1950 * density_mul),
        color_fn=left_buttress_color,
        brushes=KNIFE_ARCH_BRUSHES,
        top_brushes=KNIFE_TOP_BRUSHES,
        length_range=(0.34, 0.68),
        width_ratio=0.44,
        flow="upward",
        under=True,
        top=True,
        under_scale=1.26,
        top_scale=0.54,
        bed_ratio=0.65,
        top_ratio=0.26,
        lift=0.0,
        dir_jitter=0.12,
        bend_range=(-0.06, 0.06),
        crease_angle_deg=35.0,
        front_origin=(STAGE_CX, 1.0, STAGE_CZ),
        front_radius=26.0,
        seed=5101,
    )

    def right_buttress_color(pos, nrm, rng):
        fin_band = any(abs(pos[1] - fy) < 0.30 for fy in (0.2, 2.7, 5.2, 7.7))
        if fin_band:
            if rng.random() < 0.58:
                return (rng.choice(["#4e8ead", "#7bc6e6", "#bce8fa"]), 0.08)
            return (rng.choice(["#d98a4e", "#ffbd7c"]), 0.08)
        if nrm[0] < -0.20 or nrm[2] > 0.25:
            return (rng.choice(["#2d5066", "#3b6982", "#6e4b34", "#9c6641"]), 0.06)
        return (rng.choice(["#1a222b", "#23313f", "#2d2320", "#382b24"]), 0.03)

    kit.sample_mesh_to_strokes(
        right_obj,
        opaque_strokes,
        count=int(2050 * density_mul),
        color_fn=right_buttress_color,
        brushes=KNIFE_BRUSHES,
        top_brushes=KNIFE_TOP_BRUSHES,
        length_range=(0.34, 0.70),
        width_ratio=0.42,
        flow="upward",
        under=True,
        top=True,
        under_scale=1.26,
        top_scale=0.54,
        bed_ratio=0.65,
        top_ratio=0.26,
        lift=0.0,
        dir_jitter=0.12,
        bend_range=(-0.06, 0.06),
        crease_angle_deg=35.0,
        front_origin=(STAGE_CX, 1.0, STAGE_CZ),
        front_radius=26.0,
        seed=5209,
    )

    def arches_color(pos, nrm, rng):
        u_x = max(0.0, min(1.0, (pos[0] + 8.0) / 26.5))
        if abs(u_x - 0.5) < 0.18 and nrm[1] > -0.2:
            return (rng.choice(["#d98a4e", "#ffbd7c", "#ffead0"]), 0.08)
        if u_x > 0.62:
            return (rng.choice(["#2f556b", "#49829e", "#7bc6e6", "#9e6640"]), 0.07)
        return (rng.choice(["#593b2a", "#8a5838", "#c77c46", "#edb078"]), 0.07)

    kit.sample_mesh_to_strokes(
        arches_obj,
        opaque_strokes,
        count=int(2100 * density_mul),
        color_fn=arches_color,
        brushes=KNIFE_ARCH_BRUSHES,
        top_brushes=KNIFE_TOP_BRUSHES,
        length_range=(0.36, 0.72),
        width_ratio=0.44,
        flow="contour",
        under=True,
        top=True,
        under_scale=1.26,
        top_scale=0.52,
        bed_ratio=0.65,
        top_ratio=0.28,
        lift=0.0,
        dir_jitter=0.12,
        bend_range=(-0.08, 0.08),
        crease_angle_deg=35.0,
        front_origin=(STAGE_CX, 2.0, STAGE_CZ),
        front_radius=28.0,
        seed=5317,
    )

    def parapet_color(pos, nrm, rng):
        if nrm[1] > 0.6:
            return (rng.choice(["#5c3e2c", "#8a5838", "#32566b"]), 0.06)
        return (rng.choice(["#181518", "#221d1c", "#2c2320", "#1d2a36"]), 0.03)

    kit.sample_mesh_to_strokes(
        parapet_obj,
        opaque_strokes,
        count=int(950 * density_mul),
        color_fn=parapet_color,
        brushes=KNIFE_BRUSHES,
        top_brushes=KNIFE_TOP_BRUSHES,
        length_range=(0.32, 0.64),
        width_ratio=0.46,
        flow="contour",
        under=True,
        top=True,
        under_scale=1.24,
        top_scale=0.52,
        bed_ratio=0.65,
        top_ratio=0.24,
        lift=0.0,
        dir_jitter=0.12,
        bend_range=(-0.05, 0.05),
        crease_angle_deg=35.0,
        front_origin=(STAGE_CX, -1.5, STAGE_CZ),
        front_radius=26.0,
        seed=5349,
    )

    # 9 Observatory Rib Truss Cross-Struts connecting Primary & Secondary Cathedral Arches
    n_arch = min(len(primary_arch_pts), len(secondary_arch_pts))
    for k in range(1, 10):
        idx_a = int((k / 10.0) * (n_arch - 1))
        strut_pts = [primary_arch_pts[idx_a], secondary_arch_pts[idx_a]]
        kit.sample_curve_to_strokes(
            strut_pts,
            opaque_strokes,
            count=8,
            palette=["#8a5838", "#ffbd7c", "#7bc6e6"],
            brushes=("knife", "liner"),
            length_scale=1.35,
            width=0.18,
            jitter_radius=0.015,
            facing=kit.STROKE_FACING["RIBBON"],
            emit=0.28,
            body=kit.STROKE_BODY["GOLD_LEAF"] if k in (4, 5, 6) else kit.STROKE_BODY["STANDARD"],
            seed=5380 + k * 13,
        )

    # Gilt Calligraphic Intrados Highlight Spine along the underside of the Primary Semantic Arch
    kit.sample_curve_to_strokes(
        primary_arch_pts,
        opaque_strokes,
        count=72,
        palette=lambda u, rng: rng.choice(["#ffead0", "#ff9d5c"]) if u < 0.55 else rng.choice(["#ffead0", "#7bc6e6"]),
        brushes=("liner", "knife"),
        length_scale=1.38,
        width=0.16,
        jitter_radius=0.02,
        facing=kit.STROKE_FACING["RIBBON"],
        emit=0.48,
        body=kit.STROKE_BODY["GOLD_LEAF"],
        front_origin=(STAGE_CX, 3.0, STAGE_CZ),
        front_radius=28.0,
        seed=5411,
    )

    def plinth_color(pos, nrm, rng):
        if pos[1] < -2.35:
            return (rng.choice(["#2a211d", "#4a3529", "#754e35"]), 0.05)
        if pos[0] > 8.0:  # XLS Tabular Obelisk
            return (rng.choice(["#2f566e", "#5fa7c7", "#7bc6e6", "#d98a4e"]), 0.08)
        if pos[2] < -2.0:  # WAV Acoustic Prism
            return (rng.choice(["#3d7896", "#68bee6", "#b8ebff", "#fff0db"]), 0.08)
        return (rng.choice(["#8a4e2d", "#d97843", "#ff9858", "#ffead0"]), 0.08)

    kit.sample_mesh_to_strokes(
        plinths_obj,
        opaque_strokes,
        count=int(1100 * density_mul),
        color_fn=plinth_color,
        brushes=KNIFE_ARCH_BRUSHES,
        top_brushes=KNIFE_TOP_BRUSHES,
        length_range=(0.24, 0.48),
        width_ratio=0.44,
        flow="upward",
        under=True,
        top=True,
        under_scale=1.24,
        top_scale=0.52,
        bed_ratio=0.65,
        top_ratio=0.26,
        lift=0.0,
        dir_jitter=0.10,
        body=kit.STROKE_BODY["GOLD_LEAF"],
        bend_range=(-0.04, 0.04),
        crease_angle_deg=35.0,
        front_origin=(STAGE_CX, -1.0, STAGE_CZ),
        front_radius=24.0,
        seed=5503,
    )

    # 3 Luminous Multimodal Ingestion Filament Conduits arching from Plinths into KG & SQL layers
    conduits = [
        (
            [(-6.8, 0.45, 1.65), (-6.3, 2.3, 1.1), (-5.3, 3.6, 0.4), (-4.05, 4.05, -0.20)],
            ["#ff884d", "#ffbd7c", "#fff0db"],
            5601,
        ),
        (
            [(-6.2, 1.45, -7.15), (-5.4, 3.2, -5.8), (-3.8, 4.5, -4.3), (-1.4, 5.0, -3.3)],
            ["#68bee6", "#a8e4ff", "#fff0db"],
            5637,
        ),
        (
            [(16.4, 0.55, 2.05), (16.0, -0.4, 1.45), (15.2, -1.35, 0.85), (14.25, -1.92, 0.35)],
            ["#7bc6e6", "#ffbd7c", "#fff0db"],
            5673,
        ),
    ]
    for ctrl, pal_c, c_seed in conduits:
        c_pts = _catmull_rom_chain(ctrl, subdivisions=7)
        kit.sample_curve_to_strokes(
            c_pts,
            additive_strokes,
            count=28,
            palette=pal_c,
            brushes=("liner", "round"),
            length_scale=1.48,
            width=0.13,
            jitter_radius=0.02,
            facing=kit.STROKE_FACING["RIBBON"],
            emit=0.92,
            unlit=True,
            motion=kit.STROKE_MOTION["SWIRL"],
            body=kit.STROKE_BODY["GOLD_LEAF"],
            sway=0.18,
            front_origin=(STAGE_CX, 0.0, STAGE_CZ),
            front_radius=24.0,
            seed=c_seed,
        )

    return {
        "left": left_obj,
        "right": right_obj,
        "arches": arches_obj,
        "parapet": parapet_obj,
        "plinths": plinths_obj,
    }


# ===========================================================================
# STAGE 3: Luminous Astrolabe Inlays, Counter-Rotating Halos & Prisms
# ===========================================================================
def build_stage3_lighting_and_halos(opaque_strokes: list, translucent_strokes: list, additive_strokes: list):
    """
    Adds museum-grade luminous details (`additive` layer):
      1. Sunken Courtyard Precision Astrolabe & Relational Join Ring Inlays (y = -4.19, cleanly above glaze!)
      2. Grand Framing Counter-Rotating Horizon Astrolabe Halos at (5.4, 3.6, -14.8)
      3. Vertical Data-Prism Light Shafts & Pedestal Halo Rings at the 3 Ingestion Monoliths
      4. Delicate Perimeter Archive Ember & Cyan Dust Motes (strictly outside central graph window!)
    """
    floor_y = -4.19
    ring_specs = [
        (3.8, 2.3, 34, ["#7bc6e6", "#bce8fa"], 0.11, 0.72),
        (7.2, 4.2, 50, ["#ff9654", "#ffead0"], 0.13, 0.78),
        (10.5, 6.0, 68, ["#3b6982", "#7bc6e6", "#d98a4e"], 0.15, 0.68),
    ]
    for r_idx, (rx, rz, cnt, pal_r, wid, em) in enumerate(ring_specs):
        pts = []
        segs = 48
        for s in range(segs):
            ang = (s / segs) * math.pi * 2.0
            pts.append([STAGE_CX + math.cos(ang) * rx, floor_y, STAGE_CZ + math.sin(ang) * rz])
        kit.sample_curve_to_strokes(
            pts,
            additive_strokes,
            count=cnt,
            palette=pal_r,
            brushes=("liner", "round"),
            length_scale=1.22,
            width=wid,
            jitter_radius=0.01,
            facing=kit.STROKE_FACING["SURFACE"],
            emit=em,
            unlit=True,
            closed=True,
            body=kit.STROKE_BODY["GOLD_LEAF"] if r_idx == 1 else kit.STROKE_BODY["STANDARD"],
            front_origin=(STAGE_CX, floor_y, STAGE_CZ),
            front_radius=20.0,
            seed=6100 + r_idx * 37,
        )

    for i in range(12):
        ang = (i / 12.0) * math.pi * 2.0
        ca, sa = math.cos(ang), math.sin(ang)
        p0 = [STAGE_CX + ca * 9.4, floor_y + 0.012, STAGE_CZ + sa * 5.35]
        p1 = [STAGE_CX + ca * 11.1, floor_y + 0.012, STAGE_CZ + sa * 6.30]
        kit.sample_curve_to_strokes(
            [p0, p1],
            additive_strokes,
            count=4,
            palette=["#ffbd7c", "#fff0db"] if i % 2 == 0 else ["#7bc6e6", "#dff4ff"],
            brushes="liner",
            length_scale=1.35,
            width=0.11,
            jitter_radius=0.006,
            facing=kit.STROKE_FACING["SURFACE"],
            emit=0.82,
            unlit=True,
            seed=6200 + i * 11,
        )

    for i in range(8):
        ang = (i / 8.0) * math.pi * 2.0 + math.pi / 8.0
        ca, sa = math.cos(ang), math.sin(ang)
        p0 = [STAGE_CX + ca * 2.2, floor_y + 0.012, STAGE_CZ + sa * 1.35]
        p1 = [STAGE_CX + ca * 7.1, floor_y + 0.012, STAGE_CZ + sa * 4.15]
        kit.sample_curve_to_strokes(
            [p0, p1],
            additive_strokes,
            count=6,
            palette=["#3b6982", "#7bc6e6"],
            brushes="liner",
            length_scale=1.30,
            width=0.08,
            jitter_radius=0.006,
            facing=kit.STROKE_FACING["SURFACE"],
            emit=0.58,
            unlit=True,
            seed=6300 + i * 17,
        )

    # 2. Grand Counter-Rotating Framing Horizon Astrolabe Halos
    halo_rng = random.Random(6407)
    halo_center = [5.4, 3.6, -14.8]
    kit.add_halo_ring(
        additive_strokes,
        center=halo_center,
        radius=13.8,
        count=40,
        color="#ffa25e",
        emit=0.92,
        brush="liner",
        width=0.22,
        arc_fill=0.64,
        speed=-0.11,
        body=kit.STROKE_BODY["GOLD_LEAF"],
        bend=0.08,
        rng=halo_rng,
    )
    kit.add_halo_ring(
        additive_strokes,
        center=halo_center,
        radius=15.4,
        count=46,
        color="#7ecbf0",
        emit=0.72,
        brush="liner",
        width=0.16,
        arc_fill=0.58,
        speed=0.08,
        body=kit.STROKE_BODY["STANDARD"],
        bend=-0.06,
        phase_offset=0.12,
        rng=halo_rng,
    )
    kit.add_halo_ring(
        additive_strokes,
        center=[5.6, 13.85, -14.5],
        radius=1.45,
        count=12,
        color="#ffead0",
        emit=0.95,
        brush="round",
        width=0.18,
        arc_fill=0.58,
        speed=0.20,
        body=kit.STROKE_BODY["GOLD_LEAF"],
        rng=halo_rng,
    )

    # 3. Vertical Data-Prism Light Shafts & Pedestal Halo Rings at the 3 Ingestion Monoliths
    prism_specs = [
        ((-6.9, 0.45, 1.7), 3.6, "#ff9654", "#ffead0", 1.15),
        ((-6.2, 1.35, -7.2), 4.2, "#68bee6", "#dff4ff", 1.10),
        ((16.5, 0.55, 2.1), 3.4, "#7bc6e6", "#ffbd7c", 1.20),
    ]
    for p_idx, ((px, py, pz), h_shaft, c_main, c_sec, h_rad) in enumerate(prism_specs):
        kit.add_halo_ring(
            additive_strokes,
            center=[px, py - 0.15, pz],
            radius=h_rad,
            count=10,
            color=c_main,
            emit=0.86,
            brush="round",
            width=0.15,
            arc_fill=0.58,
            speed=(1 if p_idx % 2 == 0 else -1) * 0.24,
            body=kit.STROKE_BODY["GOLD_LEAF"],
            rng=halo_rng,
        )
        for b in range(5):
            by = py + 0.45 + b * (h_shaft / 5.0)
            kit.add_layered_stroke(
                additive_strokes,
                under=False,
                top=False,
                pos=[px + (halo_rng.random() - 0.5) * 0.16, by, pz + (halo_rng.random() - 0.5) * 0.16],
                dir_vec=[0.0, 1.0, 0.0],
                normal=[0.0, 0.0, 1.0],
                length=1.15 + (4 - b) * 0.15,
                width=0.40 - b * 0.05,
                color=c_main if b % 2 == 0 else c_sec,
                emit=0.62 - b * 0.08,
                brush="flat2" if b > 1 else "round",
                facing=kit.STROKE_FACING["RIBBON"],
                unlit=True,
                motion=kit.STROKE_MOTION["PULSE"],
                sway=0.22,
                delay=0.14 + b * 0.05,
                seed=halo_rng.random(),
            )

    # 4. Perimeter Floating Archive Ember & Cerulean Data Motes (strictly outside central graph box!)
    mote_rng = random.Random(6551)
    added_motes = 0
    attempts = 0
    while added_motes < 54 and attempts < 400:
        attempts += 1
        ang = mote_rng.random() * math.pi * 2.0
        rad_x = mote_rng.uniform(13.2, 19.8)
        rad_z = mote_rng.uniform(7.6, 12.2)
        mx = STAGE_CX + math.cos(ang) * rad_x
        mz = STAGE_CZ + math.sin(ang) * rad_z
        my = mote_rng.uniform(-3.6, 11.2)
        if -4.8 <= mx <= 15.2 and -2.8 <= my <= 11.5 and mz > -12.0:
            continue
        sz = mote_rng.uniform(0.18, 0.38)
        is_cyan = mx > STAGE_CX + 2.0 or mote_rng.random() < 0.38
        kit.add_layered_stroke(
            additive_strokes,
            under=False,
            top=False,
            pos=[mx, my, mz],
            dir_vec=[1.0, 0.0, 0.0],
            normal=[0.0, 0.0, 1.0],
            length=sz,
            width=sz,
            color="#7bc6e6" if is_cyan else mote_rng.choice(["#ffbd7c", "#ffead0", "#ff884d"]),
            emit=0.88,
            brush="round" if added_motes % 3 == 0 else "dot",
            facing=kit.STROKE_FACING["BILLBOARD"],
            unlit=True,
            motion=kit.STROKE_MOTION["WIND"],
            body=kit.STROKE_BODY["GOLD_LEAF"] if not is_cyan else kit.STROKE_BODY["STANDARD"],
            sway=mote_rng.uniform(0.25, 0.55),
            delay=kit.front_at([mx, my, mz], mote_rng.random(), (STAGE_CX, 1.0, STAGE_CZ), 26.0),
            seed=mote_rng.random(),
        )
        added_motes += 1


# ===========================================================================
# FULL BUILD, BVH AO BAKE, COLLISION AUDIT & EXPORT ENTRY POINT
# ===========================================================================
def _bake_bvh_safe(layers_dict, sanctuary_id: str, **kwargs):
    """Calls kit.bake_bvh_contact_ao_and_shadows passing only kwargs supported by its live signature."""
    sig = inspect.signature(kit.bake_bvh_contact_ao_and_shadows)
    params = sig.parameters
    if any(p.kind == inspect.Parameter.VAR_KEYWORD for p in params.values()):
        filtered = kwargs
    else:
        filtered = {k: v for k, v in kwargs.items() if k in params}
    return kit.bake_bvh_contact_ao_and_shadows(layers_dict, sanctuary_id=sanctuary_id, **filtered)


def build_datahelper_scene(
    paint_style_id: str = "palette-knife",
    include_graph_preview: bool = False,
    bake_bvh_ao: bool = True,
    export_json: bool = False,
    save_blend: bool = False,
    density_mul: float = 1.0,
):
    kit.setup_sanctuary_environment("datahelper", paint_style_id=paint_style_id, clear_existing=True)
    configure_fast_eevee()
    proxy_col = kit.get_or_create_collection("Guide_Proxies", hide=True)

    opaque_strokes = []
    translucent_strokes = []
    additive_strokes = []

    stage1 = build_stage1_island_foundation(
        opaque_strokes, translucent_strokes, additive_strokes, proxy_col, density_mul=density_mul
    )
    stage2 = build_stage2_observatory_architecture(
        opaque_strokes, translucent_strokes, additive_strokes, proxy_col, density_mul=density_mul
    )
    build_stage3_lighting_and_halos(opaque_strokes, translucent_strokes, additive_strokes)
    bpy.context.view_layer.update()

    base_layers = {
        "opaque": opaque_strokes,
        "translucent": translucent_strokes,
        "additive": additive_strokes,
    }
    layer_modes = {"opaque": "opaque", "translucent": "translucent", "additive": "additive"}

    # --- Combined Blender BVH Contact AO & Soft Directional Sun Shadow Baking ---
    # Proxy_VaultGlazePool is automatically excluded via "Pool" substring; pass solid proxies explicitly too!
    solid_proxies = [
        stage1["keel"],
        stage1["columns"],
        stage1["vault"],
        stage2["left"],
        stage2["right"],
        stage2["arches"],
        stage2["parapet"],
        stage2["plinths"],
    ]
    ao_stats = {}
    if bake_bvh_ao:
        ao_stats = _bake_bvh_safe(
            base_layers,
            sanctuary_id="datahelper",
            proxy_objects=solid_proxies,
            layer_modes=layer_modes,
            ao_rays=10,
            ao_radius=4.5,
            sun_rays=5,
            sun_distance=62.0,
            cone_tan=0.036,
            ao_min=0.20,
            emit_skip_threshold=0.10,
            color_grounding=0.14,
            include_stroke_occluders=True,
        )

    # Spatial collision audit against the 20-node interactive Hybrid Knowledge Graph envelope!
    # Active graph box: x in [-4.1..14.7], y in [-2.9..7.0], z in [-5.3..2.3]
    collisions = 0
    for s in opaque_strokes:
        x, y, z = s["pos"]
        if -4.1 <= x <= 14.7 and -2.9 <= y <= 7.0 and -5.3 <= z <= 2.3:
            collisions += 1
    print(f"[DataHelper Spatial Audit] Opaque base strokes colliding with 20-node Hybrid Graph box: {collisions}")

    preview_layers = dict(base_layers)
    preview_modes = dict(layer_modes)
    layer_offsets = {"opaque": (0.0, 0.0, 0.0), "translucent": (0.0, 0.0, 0.0), "additive": (0.0, 0.0, 0.0)}

    if include_graph_preview and os.path.exists(BASELINE_JSON):
        g_layers, g_modes, g_offsets = load_baseline_graph_layers()
        card_ref = build_reference_card_proxies()
        preview_layers["ref_study_cards"] = card_ref
        preview_modes["ref_study_cards"] = "additive"
        layer_offsets["ref_study_cards"] = (0.0, 0.0, 0.0)
        preview_layers.update(g_layers)
        preview_modes.update(g_modes)
        layer_offsets.update(g_offsets)

    total_all = kit.rebuild_blender_stroke_preview(
        "datahelper",
        preview_layers,
        preview_modes,
        paint_style_id=paint_style_id,
        layer_offsets_3js=layer_offsets,
    )
    base_total = len(opaque_strokes) + len(translucent_strokes) + len(additive_strokes)
    print(
        f"[DataHelper style={paint_style_id}] base={base_total} "
        f"(opaque={len(opaque_strokes)}, translucent={len(translucent_strokes)}, additive={len(additive_strokes)}) "
        f"| preview_total={total_all}"
    )

    if export_json:
        # Export ONLY Sanctuary Base layers (opaque, translucent, additive) expected by BlenderDataHelperBase!
        kit.export_sanctuary_strokes_json(
            OUT_JSON_PATH,
            sanctuary_id="datahelper",
            paint_style_id=paint_style_id,
            layers_dict=base_layers,
            extra_meta={
                "surfaceConformingV2": True,
                "creaseAngleDeg": 35.0,
                "bvhAoStats": ao_stats,
                "graphCollisions": collisions,
            },
            blend_save_path=OUT_BLEND_PATH if save_blend else None,
        )
        print(f"[DataHelper Export] Saved {base_total} base strokes -> {OUT_JSON_PATH}")
        if save_blend:
            print(f"[DataHelper Export] Saved Blender scene -> {OUT_BLEND_PATH}")

    return base_layers, layer_modes


if __name__ == "__main__":
    build_datahelper_scene(
        paint_style_id="palette-knife",
        include_graph_preview=False,
        bake_bvh_ao=True,
        export_json=True,
        save_blend=True,
    )
