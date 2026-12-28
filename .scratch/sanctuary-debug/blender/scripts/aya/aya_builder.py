"""
AYA Project Sanctuary (Junction 2026 · Tieto Challenge) — Cold Nordic Concentric Timber Sanctuary
& Kinetic Old-Code Arbiter Balance Builder (Surface-Conforming V2 + SCB1 Articulated Layers).

Architectural References:
- Reference #4 (PRIMARY STRUCTURE ONLY): 3 nested concentric sloped elliptical rings of rhythmic
  vertical wooden slats crowned by smooth inclined coping rails, with the outermost slat wall
  sweeping forward into a pointed triangular wooden prow deck & semi-circular stepped entry stairs.
- References #1 & #2 (Sverre Fehn Nordic Pavilion): Pale living silver-birch tree rising cleanly
  through cantilevered Nordic timber louver ribs bridging the outer rings.
- Reference #3 (Curved Timber Cloister): Circular dark glacial reflecting water basin inside the
  inner sanctum plus a delicate shimmering vertical water veil falling from a rear curved eave.
- STRICTLY COLD NORDIC PALETTE: Dark Scandinavian granite & basaltic slate faceted floating-island
  keel, frost-kissed dark slate/arctic-lichen plateau, dark boreal spruce conifers, weathered
  Nordic ash/driftwood timber catching Gold Leaf (#ffd28a) & aurora (#4ce0b3) highlights.
  ZERO warm summer green lawn grass. ZERO 3D node-link graphs.

Curated Auto Best Paint Style: gold-leaf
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
SCRIPTS_DIR = os.path.join(BLENDER_DIR, "scripts/aya")
OUT_JSON_PATH = os.path.join(REPO_ROOT, ".scratch/sanctuary-debug/sanctuaries/aya/strokes.json")
OUT_BLEND_PATH = os.path.join(BLENDER_DIR, "scenes/aya.blend")

for p in (BLENDER_DIR, SCRIPTS_DIR):
    if p not in sys.path:
        sys.path.insert(0, p)

import blender_stroke_kit as kit
importlib.reload(kit)

# ---------------------------------------------------------------------------
# Sanctuary Coordinate Constants & Rigid-Body Articulation Contract
# ---------------------------------------------------------------------------
GROUP_OFFSET = (0.0, 0.0, 0.0)
ISLAND_R = 14.2
DECK_Y = 0.56
BASIN_Y = 0.44
FRONT_ORIGIN = (0.0, 2.2, 0.0)
FRONT_RADIUS = 26.0

# Kinetic Arbiter Balance exact rigid-body pivots (Three.js Y-up, +Z front)
BEAM_PIVOT = (0.0, 5.20, -0.40)
ARM_HALF_SPAN = 3.40
PAN_DROP = 2.30
OLD_PAN_PIVOT = (BEAM_PIVOT[0] - ARM_HALF_SPAN, BEAM_PIVOT[1] - PAN_DROP, BEAM_PIVOT[2])
NEW_PAN_PIVOT = (BEAM_PIVOT[0] + ARM_HALF_SPAN, BEAM_PIVOT[1] - PAN_DROP, BEAM_PIVOT[2])
SWEEP_CROWN_CENTER = (0.0, BEAM_PIVOT[1] + 2.40, BEAM_PIVOT[2])

# Human Sign-Off Stone / Architectural Ledger Lectern on frontal triangular wooden prow deck
SIGNOFF_STONE_ANCHOR = (-1.60, DECK_Y, 8.50)
SIGNOFF_STONE_YAW = 0.34  # Angled subtly toward Act 3 viewer (+X, +Z)

# Pointed triangular prow tip (matching Ref #4 geometry, angled slightly toward -X)
PROW_TIP_XZ = (-1.90, 10.45)

# 6 Carved Dark Nordic Slate Tier Monoliths in a rear stepped semicircular crescent
# Descending clearly in height from Tier 1 (tallest, left-rear) to Tier 6 (shortest, right-rear)
# Center of crescent = (0.0, DECK_Y, -0.70), rx = 5.05, rz = 4.05
TIER_SPECS = [
    {"tier": 1, "ang_deg": 152.0, "height": 6.15, "w": 0.62, "d": 0.36},
    {"tier": 2, "ang_deg": 128.0, "height": 5.55, "w": 0.58, "d": 0.34},
    {"tier": 3, "ang_deg": 104.0, "height": 5.00, "w": 0.55, "d": 0.33},
    {"tier": 4, "ang_deg": 76.0,  "height": 4.45, "w": 0.53, "d": 0.32},
    {"tier": 5, "ang_deg": 52.0,  "height": 3.95, "w": 0.50, "d": 0.31},
    {"tier": 6, "ang_deg": 28.0,  "height": 3.45, "w": 0.48, "d": 0.30},
]

# Integrated Living Nordic Silver-Birch Tree (Refs #1 & #2 homage) framed between Ring 2 & Ring 3
BIRCH_TREE_SPEC = {
    "pos": (-7.15, 0.25, -4.65),
    "height": 9.4,
    "crown_r": 2.45,
    "lean": (-0.55, -0.35),
    "seed": 9401,
}

# 5 Dark Boreal Nordic Spruce Conifers flanking the rear & outer granite cliffs (front +Z 100% open!)
CONIFER_SPECS = [
    {"pos": (-11.0, 0.0, -3.2),  "h": 6.8, "r": 1.65, "seed": 9501},
    {"pos": (-8.4,  0.0, -9.4),  "h": 7.6, "r": 1.85, "seed": 9502},
    {"pos": (1.4,   0.0, -11.0), "h": 7.2, "r": 1.75, "seed": 9503},
    {"pos": (9.4,   0.0, -8.5),  "h": 7.4, "r": 1.80, "seed": 9504},
    {"pos": (10.9,  0.0, -2.2),  "h": 6.4, "r": 1.55, "seed": 9505},
]

# Surface-safe painterly brush sets (ZERO dryFlat/dryRound!)
STONE_BRUSHES = ("flat", "flat2", "knife", "knife2", "round2")
STONE_TOP_BRUSHES = ("knife2", "dab", "flat2", "round2")
TIMBER_BRUSHES = ("flat", "flat2", "knife", "round2")
TIMBER_TOP_BRUSHES = ("flat2", "dab", "knife2")
METAL_BRUSHES = ("flat2", "round2", "knife", "dab")


def configure_fast_eevee():
    scene = bpy.context.scene
    try:
        enums = [e.identifier for e in scene.render.bl_rna.properties["engine"].enum_items]
    except Exception:
        enums = ["BLENDER_EEVEE_NEXT", "BLENDER_EEVEE", "CYCLES"]
    for cand in ("BLENDER_EEVEE_NEXT", "BLENDER_EEVEE"):
        if cand in enums:
            try:
                scene.render.engine = cand
            except Exception:
                pass
            break
    if hasattr(scene, "eevee"):
        for attr, val in (("taa_render_samples", 16), ("samples", 16), ("use_raytracing", False), ("use_gtao", True)):
            if hasattr(scene.eevee, attr):
                try:
                    setattr(scene.eevee, attr, val)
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
    """
    Floating Scandinavian granite promontory outline in (x = r*cos(a), z = r*sin(a)).
    Extended gently toward front-left prow (ang ≈ 1.74 rad -> x ≈ -1.9, z ≈ +10.4) so the
    triangular stepped wooden prow deck sits solidly atop sculpted dark granite cliffs.
    """
    prow_ang = math.atan2(PROW_TIP_XZ[1], PROW_TIP_XZ[0])  # ~1.75 rad
    prow_bulge = 0.14 * math.exp(-((wrap_angle(ang - prow_ang) / 0.42) ** 2))
    rear_mass = 0.06 * math.exp(-((wrap_angle(ang + math.pi * 0.5) / 0.72) ** 2))
    wings = 0.06 * math.cos(ang * 2.0)
    facets = 0.055 * math.sin(ang * 5.0 + 0.4) + 0.032 * math.cos(ang * 7.0 - 0.9)
    crag = 0.020 * math.sin(ang * 13.0 + 1.1)
    return ISLAND_R * (0.94 + prow_bulge + rear_mass + wings + facets + crag)


def plateau_height_at(x: float, z: float) -> float:
    """
    Flat-crowned cold Nordic slate plateau under the timber pavilion (y ≈ 0.05..0.18),
    gently rolling down toward the rugged cliff rim (y ≈ -0.45).
    """
    r = math.hypot(x, z)
    ang = math.atan2(z, x)
    rmax = max(0.5, rim_radius_at(ang))
    rn = min(1.15, r / rmax)

    # Keep central footprint flat underneath timber deck & prow
    flat_mask = min(1.0, max(0.0, (rn - 0.62) / 0.24))
    undul = (
        0.14 * math.sin(x * 0.34 + 0.6) * math.cos(z * 0.31 - 0.4)
        + 0.08 * math.cos(x * 0.62 - z * 0.52)
    ) * flat_mask
    rim_drop = -0.52 * max(0.0, (rn - 0.78) / 0.22) ** 1.55
    return 0.16 + undul + rim_drop


def _link_bmesh(
    bm: bmesh.types.BMesh,
    name: str,
    collection,
    *,
    recalc: bool = True,
    ensure_upward: bool = False,
    ensure_outward_from: Vector | None = None,
    expected_normal_3js=None,
):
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
    elif expected_normal_3js is not None and len(bm.faces) > 0:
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


def _add_octagonal_frustum(
    bm: bmesh.types.BMesh,
    y0: float,
    y1: float,
    rx0: float,
    rz0: float,
    rx1: float,
    rz1: float,
    bevel: float = 0.28,
    offset_xz=(0.0, 0.0),
    yaw: float = 0.0,
):
    ox, oz = offset_xz
    cy, sy = math.cos(yaw), math.sin(yaw)

    def make_ring(y, rx, rz):
        c = bevel
        pts = [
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
        for px, pz in pts:
            rxp = px * cy - pz * sy + ox
            rzp = px * sy + pz * cy + oz
            ring.append(bm.verts.new(kit.t2b_point((rxp, y, rzp))))
        return ring

    rb = make_ring(y0, rx0, rz0)
    rt = make_ring(y1, rx1, rz1)
    for i in range(8):
        ni = (i + 1) % 8
        bm.faces.new((rb[ni], rb[i], rt[i], rt[ni]))
    bm.faces.new(list(reversed(rt)))
    bm.faces.new(rb)


def _add_oriented_box(
    bm: bmesh.types.BMesh,
    center_t: tuple[float, float, float],
    size_xyz: tuple[float, float, float],
    yaw: float = 0.0,
    pitch: float = 0.0,
    roll: float = 0.0,
):
    """Creates a clean closed box in Three.js space with Euler (pitch X, yaw Y, roll Z)."""
    sx, sy, sz = size_xyz[0] * 0.5, size_xyz[1] * 0.5, size_xyz[2] * 0.5
    corners_local = [
        Vector((-sx, -sy, -sz)),
        Vector((sx, -sy, -sz)),
        Vector((sx, -sy, sz)),
        Vector((-sx, -sy, sz)),
        Vector((-sx, sy, -sz)),
        Vector((sx, sy, -sz)),
        Vector((sx, sy, sz)),
        Vector((-sx, sy, sz)),
    ]
    # Three.js rotation: Y (yaw) -> X (pitch) -> Z (roll)
    rot_t = Euler((pitch, yaw, roll), "YXZ").to_matrix()
    ctr = Vector(center_t)
    verts = [bm.verts.new(kit.t2b_point(ctr + rot_t @ c)) for c in corners_local]
    faces_idx = [
        (0, 1, 2, 3),  # bottom (-Y)
        (7, 6, 5, 4),  # top (+Y)
        (0, 4, 5, 1),  # back (-Z)
        (2, 6, 7, 3),  # front (+Z)
        (1, 5, 6, 2),  # right (+X)
        (3, 7, 4, 0),  # left (-X)
    ]
    for fi in faces_idx:
        bm.faces.new([verts[k] for k in fi])


def _add_vertical_slat(
    bm: bmesh.types.BMesh,
    x: float,
    z: float,
    y_bot: float,
    y_top: float,
    tangent_xz: tuple[float, float],
    width_along: float = 0.21,
    depth_radial: float = 0.26,
):
    """Adds a single vertical rectangular wooden batten oriented tangent/radial to its ring."""
    h = max(0.18, y_top - y_bot)
    tx, tz = tangent_xz
    ln = math.hypot(tx, tz)
    if ln < 1e-6:
        tx, tz = 1.0, 0.0
    else:
        tx, tz = tx / ln, tz / ln
    # Radial outward perpendicular in XZ
    nx, nz = tz, -tx
    hw = width_along * 0.5
    hd = depth_radial * 0.5
    base_pts = [
        (x - tx * hw - nx * hd, z - tz * hw - nz * hd),
        (x + tx * hw - nx * hd, z + tz * hw - nz * hd),
        (x + tx * hw + nx * hd, z + tz * hw + nz * hd),
        (x - tx * hw + nx * hd, z - tz * hw + nz * hd),
    ]
    vb = [bm.verts.new(kit.t2b_point((px, y_bot, pz))) for px, pz in base_pts]
    vt = [bm.verts.new(kit.t2b_point((px, y_top, pz))) for px, pz in base_pts]
    for i in range(4):
        ni = (i + 1) % 4
        bm.faces.new((vb[i], vb[ni], vt[ni], vt[i]))
    bm.faces.new(list(reversed(vt)))
    bm.faces.new(vb)


def _add_ribbon_band(
    bm: bmesh.types.BMesh,
    pts_top_3js: list[tuple[float, float, float]],
    radial_normals_xz: list[tuple[float, float]],
    half_width: float = 0.26,
    thickness: float = 0.24,
    closed: bool = True,
):
    """Sweeps a smooth wide timber coping rail or curb band along a 3D ring path."""
    n = len(pts_top_3js)
    if n < 2:
        return
    rings = []
    for i in range(n):
        x, y, z = pts_top_3js[i]
        nx, nz = radial_normals_xz[i]
        ln = math.hypot(nx, nz)
        if ln < 1e-6:
            nx, nz = 1.0, 0.0
        else:
            nx, nz = nx / ln, nz / ln
        # 4 corners: inner-bot, outer-bot, outer-top, inner-top
        v0 = bm.verts.new(kit.t2b_point((x - nx * half_width, y - thickness, z - nz * half_width)))
        v1 = bm.verts.new(kit.t2b_point((x + nx * half_width, y - thickness, z + nz * half_width)))
        v2 = bm.verts.new(kit.t2b_point((x + nx * half_width, y, z + nz * half_width)))
        v3 = bm.verts.new(kit.t2b_point((x - nx * half_width, y, z - nz * half_width)))
        rings.append((v0, v1, v2, v3))

    seg_count = n if closed else (n - 1)
    for i in range(seg_count):
        ni = (i + 1) % n
        r0, r1 = rings[i], rings[ni]
        for k in range(4):
            nk = (k + 1) % 4
            bm.faces.new((r0[k], r0[nk], r1[nk], r1[k]))
    if not closed:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])


def _cubic_bezier_2d(p0, p1, p2, p3, t: float) -> tuple[float, float]:
    u = 1.0 - t
    x = u**3 * p0[0] + 3 * u**2 * t * p1[0] + 3 * u * t**2 * p2[0] + t**3 * p3[0]
    z = u**3 * p0[1] + 3 * u**2 * t * p1[1] + 3 * u * t**2 * p2[1] + t**3 * p3[1]
    return x, z


def _add_swept_tube(bm: bmesh.types.BMesh, pts_3js: list, radii: list[float], sides: int = 12):
    n = len(pts_3js)
    if n < 2:
        return
    rings = []
    up = Vector((0.0, 1.0, 0.0))
    for i, pt in enumerate(pts_3js):
        p = Vector(pt)
        if i == 0:
            tan = (Vector(pts_3js[1]) - p).normalized()
        elif i == n - 1:
            tan = (p - Vector(pts_3js[n - 2])).normalized()
        else:
            tan = (Vector(pts_3js[i + 1]) - Vector(pts_3js[i - 1])).normalized()
        side = tan.cross(up)
        if side.length < 1e-4:
            side = Vector((1.0, 0.0, 0.0))
        side.normalize()
        nrm = side.cross(tan).normalized()
        r = radii[min(i, len(radii) - 1)]
        ring = []
        for s in range(sides):
            a = (s / sides) * math.pi * 2.0
            wp = p + side * (math.cos(a) * r) + nrm * (math.sin(a) * r)
            ring.append(bm.verts.new(kit.t2b_point((wp.x, wp.y, wp.z))))
        rings.append(ring)
    for i in range(n - 1):
        r0, r1 = rings[i], rings[i + 1]
        for s in range(sides):
            ns = (s + 1) % sides
            bm.faces.new((r0[s], r0[ns], r1[ns], r1[s]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])


# ---------------------------------------------------------------------------
# Ring & Prow Path Generators (Faithful to Reference #4)
# ---------------------------------------------------------------------------
def _outer_ring_curve_points():
    """
    Generates the signature Reference #4 outer perimeter:
    - Rear & flank ellipse centered at (0.0, -1.2), rx=9.6, rz=7.8
      from theta = -0.56 (front-right tangent) CCW around -Z rear to theta = pi + 0.14 (front-left)
    - Smooth cubic Bezier sweeping from front-left tangent directly down to PROW_TIP_XZ (-1.90, 10.45)
    Returns list of dicts: {x, z, y_top, tx, tz, nx, nz, is_prow_fin}
    """
    cx, cz = 0.0, -1.20
    rx, rz = 9.60, 7.80
    th_start = -0.52       # front-right tangent: x≈+8.33, z≈+2.68
    th_end = math.pi + 0.14  # front-left tangent: x≈-9.51, z≈-0.11

    pts = []
    n_arc = 52
    for i in range(n_arc):
        u = i / (n_arc - 1)
        th = th_start + u * (th_end - th_start)
        x = cx + rx * math.cos(th)
        z = cz - rz * math.sin(th)
        # Sloped plane: tallest at rear-left (th ≈ 1.85 -> y ≈ 7.95), lower at front-right (y ≈ 3.1) & front-left (y ≈ 4.35)
        y_top = 4.95 + 2.85 * math.sin(th - 0.18) - 0.45 * math.cos(th)
        # Tangent along increasing theta: dx = -rx*sin(th), dz = -rz*cos(th)
        tx = -rx * math.sin(th)
        tz = -rz * math.cos(th)
        tl = math.hypot(tx, tz) or 1.0
        tx, tz = tx / tl, tz / tl
        # Outward radial normal for ellipse
        nx = math.cos(th) / rx
        nz = -math.sin(th) / rz
        nl = math.hypot(nx, nz) or 1.0
        nx, nz = nx / nl, nz / nl
        pts.append({
            "x": x, "z": z, "y_top": max(DECK_Y + 0.35, y_top),
            "tx": tx, "tz": tz, "nx": nx, "nz": nz, "is_prow_fin": False,
        })

    # Sweeping left-prow fin Bezier from front-left ellipse tangent down to PROW_TIP_XZ
    p0 = (pts[-1]["x"], pts[-1]["z"])
    p3 = PROW_TIP_XZ
    p1 = (p0[0] + 0.55, p0[1] + 4.20)
    p2 = (p3[0] - 3.60, p3[1] - 2.90)
    y_start = pts[-1]["y_top"]
    y_end = DECK_Y + 0.24

    n_fin = 18
    for i in range(1, n_fin + 1):
        t = i / n_fin
        x, z = _cubic_bezier_2d(p0, p1, p2, p3, t)
        dt = 0.005
        x_a, z_a = _cubic_bezier_2d(p0, p1, p2, p3, max(0.0, t - dt))
        x_b, z_b = _cubic_bezier_2d(p0, p1, p2, p3, min(1.0, t + dt))
        tx, tz = x_b - x_a, z_b - z_a
        tl = math.hypot(tx, tz) or 1.0
        tx, tz = tx / tl, tz / tl
        # Outward normal points toward (-X, +Z) left-outside of the prow fin
        nx, nz = -tz, tx
        if nx > 0.2:
            nx, nz = -nx, -nz
        # Smooth architectural slope sweeping cleanly down into the prow deck tip (exact Ref #4 profile)
        y_top = y_start * ((1.0 - t) ** 1.18) + y_end * (1.0 - (1.0 - t) ** 1.18)
        pts.append({
            "x": x, "z": z, "y_top": max(DECK_Y + 0.24, y_top),
            "tx": tx, "tz": tz, "nx": nx, "nz": nz, "is_prow_fin": True,
        })

    return pts


def _closed_ellipse_ring_points(cx, cz, rx, rz, n_pts, y_base, y_amp, phase_shift):
    """Generates a closed concentric sloped vertical-slat elliptical ring."""
    pts = []
    for i in range(n_pts):
        th = (i / n_pts) * math.pi * 2.0
        x = cx + rx * math.cos(th)
        z = cz - rz * math.sin(th)
        # Tallest at rear (-Z, th ≈ pi/2), lowest at front (+Z, th ≈ -pi/2)
        y_top = y_base + y_amp * math.sin(th + phase_shift)
        tx = -rx * math.sin(th)
        tz = -rz * math.cos(th)
        tl = math.hypot(tx, tz) or 1.0
        tx, tz = tx / tl, tz / tl
        nx = math.cos(th) / rx
        nz = -math.sin(th) / rz
        nl = math.hypot(nx, nz) or 1.0
        nx, nz = nx / nl, nz / nl
        pts.append({
            "x": x, "z": z, "y_top": max(DECK_Y + 0.65, y_top),
            "tx": tx, "tz": tz, "nx": nx, "nz": nz,
        })
    return pts


# ---------------------------------------------------------------------------
# STAGE 1: Strictly Cold Nordic Floating Granite Promontory & Terrain Proxies
# ---------------------------------------------------------------------------
def build_island_proxies(proxy_col):
    created = {}

    # 1. Upper Cold Nordic Slate Plateau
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

    # 2. Faceted Dark Scandinavian Granite & Basaltic Slate Inverted Keel (y down to -14.6)
    keel_tiers = [
        (0.02,  1.00, 0.02, 0.00, (0.0, 0.0)),
        (-1.25, 1.03, 0.07, 0.02, (0.0, 0.0)),
        (-2.65, 0.88, 0.12, 0.05, (-0.05, 0.08)),
        (-4.15, 0.91, 0.14, 0.09, (-0.08, 0.12)),
        (-6.00, 0.65, 0.17, 0.14, (-0.12, 0.16)),
        (-7.85, 0.67, 0.19, 0.19, (-0.14, 0.18)),
        (-10.10, 0.40, 0.21, 0.25, (-0.16, 0.20)),
        (-12.50, 0.19, 0.18, 0.32, (-0.18, 0.22)),
        (-13.85, 0.07, 0.14, 0.38, (-0.18, 0.22)),
    ]
    keel_segs = 44
    bm_keel = bmesh.new()
    keel_rings = []
    for t_idx, (y_lvl, r_fac, flute_amp, twist, (ox, oz)) in enumerate(keel_tiers):
        ring = []
        for a_i in range(keel_segs):
            ang = (a_i / keel_segs) * math.pi * 2.0
            base_r = rim_radius_at(ang)
            rib_wave = abs(math.cos(ang * 5.0 + twist * 2.1)) ** 1.4
            facet_step = -0.10 * math.sin(ang * 11.0 - twist * 2.4)
            rad = max(0.24, base_r * r_fac * (1.0 + flute_amp * (rib_wave - 0.45) + facet_step * flute_amp))
            rim_x, rim_z = math.cos(ang) * base_r, math.sin(ang) * base_r
            top_y = plateau_height_at(rim_x, rim_z)
            if t_idx == 0:
                y = top_y - 0.03
            elif t_idx == 1:
                y = top_y - 1.25 - 0.24 * rib_wave
            else:
                y = y_lvl - 0.40 * flute_amp * rib_wave
            x = ox + math.cos(ang + twist * 0.20) * rad
            z = oz + math.sin(ang + twist * 0.20) * rad
            ring.append(bm_keel.verts.new(kit.t2b_point((x, y, z))))
        keel_rings.append(ring)

    apex_v = bm_keel.verts.new(kit.t2b_point((-0.20, -14.65, 0.24)))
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
        bm_keel, "Proxy_Island_Keel", proxy_col, recalc=False, ensure_outward_from=Vector((0.0, 0.0, -3.5))
    )

    # 3. 3 Flanking Basalt Stalactite Sub-Spires
    sub_spires_spec = [
        {"base": (-6.8, -2.1, 3.6), "tip": (-5.8, -10.8, 3.0), "rad": 3.2, "segs": 9, "seed": 201},
        {"base": (6.9,  -2.2, 2.2), "tip": (5.9,  -10.4, 1.8), "rad": 3.0, "segs": 9, "seed": 202},
        {"base": (-1.4, -2.8, -6.6), "tip": (-1.0, -11.2, -5.6), "rad": 3.1, "segs": 9, "seed": 203},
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
            cy = by + (ty - by) * (f ** 0.90)
            cx = bx + (tx - bx) * f
            cz = bz + (tz - bz) * f
            cr = sp["rad"] * ((1.0 - f) ** 0.78) * (1.08 if ti == 1 else 1.0)
            ring = []
            for ai in range(sp["segs"]):
                a = (ai / sp["segs"]) * math.pi * 2.0 + f * 0.22
                jr = cr * rng_s.uniform(0.82, 1.18)
                ring.append(bm_sp.verts.new(kit.t2b_point((
                    cx + math.cos(a) * jr,
                    cy + rng_s.uniform(-0.18, 0.18),
                    cz + math.sin(a) * jr,
                ))))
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

    # 4. Nordic Rim Granite Outcrop Boulders (keeping front prow & stairs clear)
    outcrop_objs = []
    prow_ang = math.atan2(PROW_TIP_XZ[1], PROW_TIP_XZ[0])
    for i in range(10):
        ang = (i / 10.0) * math.pi * 2.0 + 0.12
        if abs(wrap_angle(ang - prow_ang)) < 0.42:
            continue
        rng_o = random.Random(510 + i * 19)
        rr = rim_radius_at(ang) * rng_o.uniform(0.94, 1.01)
        cx, cz = math.cos(ang) * rr, math.sin(ang) * rr
        cy = plateau_height_at(cx * 0.90, cz * 0.90) - rng_o.uniform(0.35, 0.85)
        bm_o = bmesh.new()
        bmesh.ops.create_icosphere(bm_o, subdivisions=2, radius=1.0)
        planes = []
        for _ in range(8):
            th = rng_o.random() * math.pi * 2.0
            ph = rng_o.uniform(0.25, 2.85)
            no = Vector((math.sin(ph) * math.cos(th), math.sin(ph) * math.sin(th), math.cos(ph))).normalized()
            planes.append((no, rng_o.uniform(0.55, 0.78)))
        for v in bm_o.verts:
            for no, d_lim in planes:
                pr = v.co.dot(no)
                if pr > d_lim:
                    v.co -= no * ((pr - d_lim) * 0.94)
        sx, sy, sz = rng_o.uniform(1.7, 2.5), rng_o.uniform(1.0, 1.5), rng_o.uniform(1.3, 1.8)
        mat_b = (
            Matrix.Translation(kit.t2b_point((cx, cy, cz)))
            @ Euler((rng_o.uniform(-0.10, 0.10), rng_o.uniform(-0.10, 0.10), -ang + math.pi * 0.5), "XYZ").to_matrix().to_4x4()
            @ Matrix.Diagonal((sx, sz, sy, 1.0))
        )
        bm_o.transform(mat_b)
        outcrop_objs.append(_link_bmesh(bm_o, f"Proxy_RimOutcrop_{i}", proxy_col, recalc=True))
    created["outcrops"] = outcrop_objs

    # 5. 4 Floating Nordic Basalt Shards around keel
    shard_specs = [
        {"pos": (-11.2, -7.8, 4.4), "scale": (1.85, 3.05, 1.55), "rot": (0.12, 0.28, -0.15), "seed": 801},
        {"pos": (11.0,  -7.2, 3.8), "scale": (1.70, 2.80, 1.45), "rot": (-0.10, -0.36, 0.18), "seed": 802},
        {"pos": (-0.4, -16.2, 0.8), "scale": (1.05, 2.20, 1.05), "rot": (0.05, 0.20, 0.08), "seed": 803},
        {"pos": (-5.4, -12.6, -5.2), "scale": (1.35, 2.40, 1.25), "rot": (0.09, -0.25, 0.14), "seed": 804},
    ]
    shard_objs = []
    for idx, ks in enumerate(shard_specs):
        rng_k = random.Random(ks["seed"])
        bm_k = bmesh.new()
        bmesh.ops.create_cone(bm_k, cap_ends=True, cap_tris=True, segments=7, radius1=1.0, radius2=0.10, depth=2.0)
        bm_k.transform(Euler((math.pi, 0.0, 0.0), "XYZ").to_matrix().to_4x4())
        for v in bm_k.verts:
            if v.co.z > 0.5:
                v.co.z += rng_k.uniform(-0.18, 0.28)
            v.co.x *= rng_k.uniform(0.84, 1.16)
            v.co.y *= rng_k.uniform(0.84, 1.16)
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
# STAGE 2: Concentric Sloped Vertical-Slat Wooden Rings, Triangular Prow Deck,
#          Nordic Louver Tree Frame, Reflecting Basin, Fulcrum & 6 Tier Monoliths
# ---------------------------------------------------------------------------
def build_pavilion_and_sanctum_proxies(proxy_col):
    created = {}

    outer_pts = _outer_ring_curve_points()
    mid_pts = _closed_ellipse_ring_points(0.0, -1.00, 7.75, 6.25, 52, y_base=3.70, y_amp=2.45, phase_shift=0.18)
    inner_pts = _closed_ellipse_ring_points(0.0, -0.80, 5.95, 4.75, 44, y_base=3.05, y_amp=1.95, phase_shift=0.14)

    created["outer_pts"] = outer_pts
    created["mid_pts"] = mid_pts
    created["inner_pts"] = inner_pts

    # 1. Wooden Pavilion Deck + Pointed Triangular Prow Deck + Semi-Circular 2-Step Entry Stairs
    # Outer deck footprint follows outer_pts + straight tangent back from PROW_TIP_XZ to outer_pts[0]!
    bm_deck = bmesh.new()
    deck_outline_xz = [(p["x"] + p["nx"] * 0.22, p["z"] + p["nz"] * 0.22) for p in outer_pts]
    # Add intermediate points along the right-front prow edge from PROW_TIP_XZ back to outer_pts[0]
    p_tip = deck_outline_xz[-1]
    p_fr = deck_outline_xz[0]
    for k in range(1, 10):
        f = k / 10.0
        deck_outline_xz.append((p_tip[0] + (p_fr[0] - p_tip[0]) * f, p_tip[1] + (p_fr[1] - p_tip[1]) * f))

    # Build thick extruded timber deck slab (y = 0.08 .. DECK_Y = 0.42) with clean inner basin cutout!
    # We'll create the solid deck slab cleanly via fan from inner basin ellipse perimeter to outer deck perimeter,
    # plus solid prow triangle & steps.
    n_out = len(deck_outline_xz)
    top_v = [bm_deck.verts.new(kit.t2b_point((px, DECK_Y, pz))) for px, pz in deck_outline_xz]
    bot_v = [bm_deck.verts.new(kit.t2b_point((px, 0.06, pz))) for px, pz in deck_outline_xz]
    # Use triangulated top & bottom deck faces via bmesh.ops.contextual_create or fan with center
    # Notice outer deck footprint is star-shaped around (0.0, 0.8)! Verify: yes, all rays from (0.0, 0.8) intersect once!
    ctr_top = bm_deck.verts.new(kit.t2b_point((0.0, DECK_Y, 0.8)))
    ctr_bot = bm_deck.verts.new(kit.t2b_point((0.0, 0.06, 0.8)))
    for i in range(n_out):
        ni = (i + 1) % n_out
        bm_deck.faces.new((ctr_top, top_v[i], top_v[ni]))
        bm_deck.faces.new((ctr_bot, bot_v[ni], bot_v[i]))
        bm_deck.faces.new((bot_v[i], bot_v[ni], top_v[ni], top_v[i]))

    # Semi-circular 2-step wooden entry stairs tucked along the front-right prow edge (exact Ref #4 detail!)
    # Midpoint of prow front-right edge from (-1.9, 10.45) to (+8.5, +2.7)
    edge_dx = p_fr[0] - p_tip[0]
    edge_dz = p_fr[1] - p_tip[1]
    edge_len = math.hypot(edge_dx, edge_dz) or 1.0
    ex, ez = edge_dx / edge_len, edge_dz / edge_len
    # Outward normal perpendicular to front-right prow edge (pointing toward +X, +Z)
    enx, enz = ez, -ex
    if enx * 0.6 + enz * 0.8 < 0:
        enx, enz = -enx, -enz
    stair_cx = p_tip[0] + edge_dx * 0.36
    stair_cz = p_tip[1] + edge_dz * 0.36

    for rad_st, y_lo, y_hi in [(2.35, 0.02, 0.26), (1.62, 0.26, 0.44)]:
        segs_st = 16
        st_top = []
        st_bot = []
        c_st_top = bm_deck.verts.new(kit.t2b_point((stair_cx, y_hi, stair_cz)))
        c_st_bot = bm_deck.verts.new(kit.t2b_point((stair_cx, y_lo, stair_cz)))
        for si in range(segs_st + 1):
            a = -math.pi * 0.5 + (si / segs_st) * math.pi
            px = stair_cx + (ex * math.sin(a) + enx * math.cos(a)) * rad_st
            pz = stair_cz + (ez * math.sin(a) + enz * math.cos(a)) * rad_st
            st_top.append(bm_deck.verts.new(kit.t2b_point((px, y_hi, pz))))
            st_bot.append(bm_deck.verts.new(kit.t2b_point((px, y_lo, pz))))
        for si in range(segs_st):
            bm_deck.faces.new((c_st_top, st_top[si + 1], st_top[si]))
            bm_deck.faces.new((c_st_bot, st_bot[si], st_bot[si + 1]))
            bm_deck.faces.new((st_bot[si], st_bot[si + 1], st_top[si + 1], st_top[si]))

    created["timber_deck"] = _link_bmesh(bm_deck, "Proxy_Timber_Deck", proxy_col, recalc=True)

    # 2. Vertical Wooden Slats across all 3 Concentric Sloped Rings (Ref #4 signature rhythm!)
    bm_slats = bmesh.new()
    bx_birch, _, bz_birch = BIRCH_TREE_SPEC["pos"]

    # Outer Ring #3 slats (skip 2 slats right next to the silver-birch louver opening if overlapping)
    for idx, p in enumerate(outer_pts):
        if idx == len(outer_pts) - 1:
            continue  # Tip meets rail cleanly
        # Leave clean architectural clearance around the integrated living silver-birch trunk
        if math.hypot(p["x"] - bx_birch, p["z"] - bz_birch) < 1.05:
            continue
        _add_vertical_slat(
            bm_slats, p["x"], p["z"], DECK_Y, p["y_top"] - 0.16,
            (p["tx"], p["tz"]), width_along=0.22, depth_radial=0.26
        )

    # Middle Ring #2 slats
    for idx, p in enumerate(mid_pts):
        if math.hypot(p["x"] - bx_birch, p["z"] - bz_birch) < 1.05:
            continue
        _add_vertical_slat(
            bm_slats, p["x"], p["z"], DECK_Y, p["y_top"] - 0.15,
            (p["tx"], p["tz"]), width_along=0.21, depth_radial=0.24
        )

    # Inner Ring #1 slats (slightly wider spacing in front +Z so interior Balance reads crystal-clear!)
    for idx, p in enumerate(inner_pts):
        # Front-center subtle architectural breathing spacing (keep every second slat on very front +Z)
        if p["z"] > 2.4 and abs(p["x"]) < 3.4 and (idx % 2 == 1):
            continue
        _add_vertical_slat(
            bm_slats, p["x"], p["z"], DECK_Y, p["y_top"] - 0.14,
            (p["tx"], p["tz"]), width_along=0.20, depth_radial=0.23
        )

    created["timber_slats"] = _link_bmesh(bm_slats, "Proxy_Timber_Slats", proxy_col, recalc=True)

    # 3. Continuous Smooth Inclined Wooden Coping Rails + Rear Curved Cloister Eave (Ref #3)
    #    + Cantilevered Sverre Fehn Nordic Louver Frame around Living Birch Tree (Refs #1 & #2)
    bm_rails = bmesh.new()
    _add_ribbon_band(
        bm_rails,
        [(p["x"], p["y_top"], p["z"]) for p in outer_pts],
        [(p["nx"], p["nz"]) for p in outer_pts],
        half_width=0.32, thickness=0.26, closed=False,
    )
    _add_ribbon_band(
        bm_rails,
        [(p["x"], p["y_top"], p["z"]) for p in mid_pts],
        [(p["nx"], p["nz"]) for p in mid_pts],
        half_width=0.28, thickness=0.24, closed=True,
    )
    _add_ribbon_band(
        bm_rails,
        [(p["x"], p["y_top"], p["z"]) for p in inner_pts],
        [(p["nx"], p["nz"]) for p in inner_pts],
        half_width=0.26, thickness=0.22, closed=True,
    )

    # Base curb rings anchoring all 3 slat rings solidly onto the wooden deck
    _add_ribbon_band(
        bm_rails,
        [(p["x"], DECK_Y + 0.14, p["z"]) for p in outer_pts],
        [(p["nx"], p["nz"]) for p in outer_pts],
        half_width=0.28, thickness=0.16, closed=False,
    )
    _add_ribbon_band(
        bm_rails,
        [(p["x"], DECK_Y + 0.14, p["z"]) for p in mid_pts],
        [(p["nx"], p["nz"]) for p in mid_pts],
        half_width=0.25, thickness=0.15, closed=True,
    )
    _add_ribbon_band(
        bm_rails,
        [(p["x"], DECK_Y + 0.16, p["z"]) for p in inner_pts],
        [(p["nx"], p["nz"]) for p in inner_pts],
        half_width=0.26, thickness=0.18, closed=True,
    )

    # Rear Curved Timber Cloister Eave overhanging the inner reflecting basin (Ref #3 homage!)
    eave_pts = []
    eave_nrms = []
    n_eave = 22
    for i in range(n_eave):
        u = i / (n_eave - 1)
        th = 0.55 + u * (2.59 - 0.55)  # Rear semicircle (-Z)
        x = 5.55 * math.cos(th)
        z = -0.80 - 4.35 * math.sin(th)
        y_eave = 3.05 + 1.95 * math.sin(th + 0.14) - 0.12
        nx = math.cos(th) / 5.55
        nz = -math.sin(th) / 4.35
        nl = math.hypot(nx, nz) or 1.0
        eave_pts.append((x, y_eave, z))
        eave_nrms.append((nx / nl, nz / nl))
    _add_ribbon_band(bm_rails, eave_pts, eave_nrms, half_width=0.68, thickness=0.16, closed=False)
    created["eave_pts"] = eave_pts

    # Sverre Fehn Nordic Pavilion Cantilevered Louver Ribs framing the living Silver-Birch trunk (Refs #1 & #2)
    # 7 parallel architectural timber beams bridging Ring 2 & Ring 3 around (-7.15, -4.65), splitting around trunk!
    birch_y_louver = 5.45
    louver_yaw = 0.58
    for li in range(-3, 4):
        offset_along = li * 0.48
        # Skip central slot directly where trunk passes through, creating an authentic framed square cutout!
        if abs(li) == 0:
            continue
        lx = bx_birch + math.cos(louver_yaw) * offset_along
        lz = bz_birch + math.sin(louver_yaw) * offset_along
        _add_oriented_box(
            bm_rails,
            center_t=(lx, birch_y_louver, lz),
            size_xyz=(0.14, 0.42, 2.35),
            yaw=louver_yaw,
        )
    # Two transverse tie beams completing the architectural frame cutout around the birch trunk
    for side_s in (-1.0, 1.0):
        lx = bx_birch - math.sin(louver_yaw) * (side_s * 0.95)
        lz = bz_birch + math.cos(louver_yaw) * (side_s * 0.95)
        _add_oriented_box(
            bm_rails,
            center_t=(lx, birch_y_louver - 0.05, lz),
            size_xyz=(3.20, 0.28, 0.22),
            yaw=louver_yaw,
        )

    created["timber_rails"] = _link_bmesh(bm_rails, "Proxy_Timber_Rails", proxy_col, recalc=True)

    # 4. Circular Dark Glacial Reflecting Water Basin inside Ring 1 (y = BASIN_Y + raised granite curb)
    bm_curb = bmesh.new()
    # Dark granite basin curb ring + central stone plinth island under the Fulcrum Pillar
    curb_pts = []
    curb_nrms = []
    for i in range(44):
        th = (i / 44) * math.pi * 2.0
        curb_pts.append((5.45 * math.cos(th), DECK_Y + 0.14, -0.80 - 4.25 * math.sin(th)))
        curb_nrms.append((math.cos(th), -math.sin(th)))
    _add_ribbon_band(bm_curb, curb_pts, curb_nrms, half_width=0.22, thickness=0.28, closed=True)
    # Central granite fulcrum island dais rising out of the dark glacial basin
    _add_octagonal_frustum(bm_curb, 0.10, 0.72, 1.85, 1.55, 1.58, 1.32, bevel=0.32, offset_xz=(0.0, -0.40))
    _add_octagonal_frustum(bm_curb, 0.72, 1.18, 1.28, 1.08, 1.04, 0.90, bevel=0.30, offset_xz=(0.0, -0.40))
    created["basin_curb"] = _link_bmesh(bm_curb, "Proxy_Basin_Curb", proxy_col, recalc=True)

    # Water disc mesh (named Proxy_Glacial_Water so BVH occluder skips it while receiving curb & monolith AO!)
    bm_water = bmesh.new()
    w_segs = 44
    w_center = bm_water.verts.new(kit.t2b_point((0.0, BASIN_Y + 0.15, -0.80)))
    w_rings = []
    for fr in (0.34, 0.68, 0.98):
        ring = []
        for ai in range(w_segs):
            a = (ai / w_segs) * math.pi * 2.0
            ring.append(bm_water.verts.new(kit.t2b_point((
                math.cos(a) * 5.32 * fr,
                BASIN_Y + 0.15,
                -0.80 - math.sin(a) * 4.12 * fr,
            ))))
        w_rings.append(ring)
    for ai in range(w_segs):
        na = (ai + 1) % w_segs
        bm_water.faces.new((w_center, w_rings[0][na], w_rings[0][ai]))
    for ri in range(len(w_rings) - 1):
        r0, r1 = w_rings[ri], w_rings[ri + 1]
        for ai in range(w_segs):
            na = (ai + 1) % w_segs
            bm_water.faces.new((r0[ai], r0[na], r1[na], r1[ai]))
    created["water_basin"] = _link_bmesh(
        bm_water, "Proxy_Glacial_Water", proxy_col, recalc=False, ensure_upward=True
    )

    # 5. Central Graduated Bronze & Granite Arbiter Fulcrum Pillar (y = 1.18 .. BEAM_PIVOT[1] + 0.30)
    bm_fulc = bmesh.new()
    fx, fy_piv, fz = BEAM_PIVOT
    _add_octagonal_frustum(bm_fulc, 1.16, 1.95, 0.68, 0.62, 0.50, 0.46, bevel=0.30, offset_xz=(fx, fz))
    _add_octagonal_frustum(bm_fulc, 1.95, 4.45, 0.46, 0.42, 0.34, 0.32, bevel=0.30, offset_xz=(fx, fz))
    _add_octagonal_frustum(bm_fulc, 4.45, 4.92, 0.56, 0.48, 0.48, 0.42, bevel=0.28, offset_xz=(fx, fz))
    # Forked upper cradle cheeks holding the balance beam pin at y = 5.20
    for cheek_z in (-0.30, 0.30):
        _add_oriented_box(bm_fulc, (fx, fy_piv + 0.04, fz + cheek_z), (0.56, 0.72, 0.14))
    # Graduated arc index crest standing behind the beam needle (y = 5.35 .. 6.55)
    for arc_i in range(-4, 5):
        a = arc_i * 0.11
        ax = fx + math.sin(a) * 1.25
        ay = fy_piv + math.cos(a) * 1.25
        _add_oriented_box(bm_fulc, (ax, ay, fz - 0.24), (0.20, 0.12, 0.12), roll=-a)
    created["fulcrum"] = _link_bmesh(bm_fulc, "Proxy_Arbiter_Fulcrum", proxy_col, recalc=True)

    # 6. 6 Carved Dark Nordic Slate Tier Monoliths (Stepped Crescent behind Balance, Tier 1 tallest -> Tier 6 shortest)
    tier_objs = []
    tier_anchors = []
    tier_meta_list = []
    cres_cx, cres_cz = 0.0, -0.70
    cres_rx, cres_rz = 5.05, 4.05

    for spec in TIER_SPECS:
        t_num = spec["tier"]
        ang = math.radians(spec["ang_deg"])
        mx = cres_cx + cres_rx * math.cos(ang)
        mz = cres_cz - cres_rz * math.sin(ang)
        h = spec["height"]
        w = spec["w"]
        d = spec["d"]
        # Face radially inward toward the Balance / visitor (+Z front)
        yaw = math.atan2(-mx, 1.8 - mz)

        bm_m = bmesh.new()
        # Stepped granite plinth base rising from basin floor
        _add_octagonal_frustum(bm_m, 0.12, DECK_Y + 0.34, w * 1.24, d * 1.32, w * 1.08, d * 1.12, bevel=0.26, offset_xz=(mx, mz), yaw=yaw)
        # Main tapered carved slate stele shaft
        _add_octagonal_frustum(bm_m, DECK_Y + 0.34, DECK_Y + h * 0.84, w, d, w * 0.84, d * 0.86, bevel=0.26, offset_xz=(mx, mz), yaw=yaw)
        # Chiseled Nordic wedge crown
        _add_octagonal_frustum(bm_m, DECK_Y + h * 0.84, DECK_Y + h, w * 0.84, d * 0.86, w * 0.36, d * 0.34, bevel=0.30, offset_xz=(mx, mz), yaw=yaw)

        obj_m = _link_bmesh(bm_m, f"Proxy_TierMonolith_{t_num}", proxy_col, recalc=True)
        tier_objs.append(obj_m)
        top_y = round(DECK_Y + h, 4)
        tier_anchors.append([round(mx, 4), top_y, round(mz, 4)])
        tier_meta_list.append({
            "tier": t_num,
            "pos": (mx, DECK_Y, mz),
            "top_y": top_y,
            "height": h,
            "w": w,
            "d": d,
            "yaw": yaw,
        })

    created["tier_monoliths"] = tier_objs
    created["tier_anchors"] = tier_anchors
    created["tier_meta"] = tier_meta_list

    # 7. Carved Human Sign-Off Stone / Architectural Ledger Lectern on frontal wooden prow deck
    sx, sy, sz = SIGNOFF_STONE_ANCHOR
    syaw = SIGNOFF_STONE_YAW
    bm_sign = bmesh.new()
    # Grounded stepped granite plinth
    _add_octagonal_frustum(bm_sign, sy - 0.04, sy + 0.28, 1.18, 0.86, 1.02, 0.74, bevel=0.26, offset_xz=(sx, sz), yaw=syaw)
    # Sculpted monolith lectern pedestal
    _add_octagonal_frustum(bm_sign, sy + 0.28, sy + 1.48, 0.72, 0.52, 0.62, 0.44, bevel=0.26, offset_xz=(sx, sz), yaw=syaw)
    # Inclined reading ledger slab tilted toward visitor (+Z, slightly +X)
    _add_oriented_box(
        bm_sign,
        center_t=(sx, sy + 1.66, sz),
        size_xyz=(1.32, 0.24, 0.92),
        yaw=syaw,
        pitch=0.44,
    )
    # Raised Owner Seal Stone perched on the upper-left corner of the lectern
    rot_s = Euler((0.0, syaw, 0.0), "YXZ").to_matrix()
    seal_off = rot_s @ Vector((-0.38, 1.92, -0.22))
    _add_octagonal_frustum(
        bm_sign,
        sy + 1.78, sy + 2.12,
        0.22, 0.22, 0.16, 0.16,
        bevel=0.30,
        offset_xz=(sx + seal_off.x, sz + seal_off.z),
        yaw=syaw,
    )
    created["signoff_stone"] = _link_bmesh(bm_sign, "Proxy_SignOff_Stone", proxy_col, recalc=True)

    # 8. Conifer & Silver-Birch Tree Proxies (named Proxy_Conifer_* / Proxy_Birch_* for AO grounding)
    tree_proxies = []
    # Silver-birch trunk & canopy core
    bx, _, bz = BIRCH_TREE_SPEC["pos"]
    by = plateau_height_at(bx, bz) - 0.06
    bh = BIRCH_TREE_SPEC["height"]
    blx, blz = BIRCH_TREE_SPEC["lean"]
    bm_bt = bmesh.new()
    _add_octagonal_frustum(bm_bt, by, by + bh * 0.75, 0.30, 0.30, 0.16, 0.16, bevel=0.30, offset_xz=(bx + blx * 0.3, bz + blz * 0.3))
    tree_proxies.append(_link_bmesh(bm_bt, "Proxy_BirchTree_0", proxy_col, recalc=True))

    for idx, cs in enumerate(CONIFER_SPECS):
        cx, _, cz = cs["pos"]
        cy = plateau_height_at(cx, cz) - 0.08
        bm_cf = bmesh.new()
        bmesh.ops.create_cone(
            bm_cf, cap_ends=True, cap_tris=True, segments=8,
            radius1=cs["r"] * 0.78, radius2=0.14, depth=cs["h"] * 0.88,
            matrix=Matrix.Translation(kit.t2b_point((cx, cy + cs["h"] * 0.46, cz))),
        )
        tree_proxies.append(_link_bmesh(bm_cf, f"Proxy_Conifer_{idx}", proxy_col, recalc=True))
    created["tree_proxies"] = tree_proxies

    return created


# ---------------------------------------------------------------------------
# STAGE 3: Articulated Arbiter Balance Proxies (Local Pivot Coordinates!)
# ---------------------------------------------------------------------------
def build_articulated_balance_proxies(proxy_col):
    """
    Creates clean local-origin proxy meshes for:
      - `beam` (origin = BEAM_PIVOT)
      - `old_pan` (origin = OLD_PAN_PIVOT, suspension hook at [0, +PAN_DROP, 0])
      - `new_pan` (origin = NEW_PAN_PIVOT, suspension hook at [0, +PAN_DROP, 0])
    """
    proxies = {}

    # A. BEAM (relative to [0, 0, 0] = BEAM_PIVOT)
    bm_beam = bmesh.new()
    # Central fulcrum collar hub
    _add_oriented_box(bm_beam, (0.0, 0.0, 0.0), (0.68, 0.56, 0.44))
    # Tapered left & right graduated arms spanning -ARM_HALF_SPAN .. +ARM_HALF_SPAN
    for sgn in (-1.0, 1.0):
        # Inner sturdy beam segment
        _add_oriented_box(bm_beam, (sgn * 1.15, 0.04, 0.0), (1.72, 0.30, 0.24), roll=-sgn * 0.03)
        # Outer tapered beam segment
        _add_oriented_box(bm_beam, (sgn * 2.65, 0.02, 0.0), (1.52, 0.22, 0.20), roll=-sgn * 0.02)
        # Forged yoke finial & suspension saddle at +/- ARM_HALF_SPAN
        _add_oriented_box(bm_beam, (sgn * ARM_HALF_SPAN, 0.0, 0.0), (0.38, 0.36, 0.32))
        _add_oriented_box(bm_beam, (sgn * (ARM_HALF_SPAN + 0.26), 0.06, 0.0), (0.20, 0.16, 0.16))
    # Tall central vertical pointer needle rising to y = +1.42
    _add_octagonal_frustum(bm_beam, 0.26, 1.44, 0.12, 0.10, 0.035, 0.035, bevel=0.25)
    proxies["beam"] = _link_bmesh(bm_beam, "Proxy_Balance_Beam", proxy_col, recalc=True)

    # B & C. OLD_PAN & NEW_PAN (relative to [0, 0, 0] = pan bowl center, hook at [0, +PAN_DROP, 0])
    def build_pan_proxy(name: str, is_new: bool):
        bm_pan = bmesh.new()
        # Sculpted bronze/slate crucible dish bowl (y ∈ [-0.34, +0.26], r_outer = 1.18)
        pan_profile = [
            (-0.34, 0.36),
            (-0.24, 0.72),
            (-0.08, 1.02),
            (0.10,  1.16),
            (0.24,  1.18),
            (0.26,  1.06),
            (0.06,  0.92),
            (-0.14, 0.62),
        ]
        segs = 22
        rings = []
        for py, pr in pan_profile:
            ring = []
            for ai in range(segs):
                a = (ai / segs) * math.pi * 2.0
                ring.append(bm_pan.verts.new(kit.t2b_point((math.cos(a) * pr, py, math.sin(a) * pr))))
            rings.append(ring)
        bot_v = bm_pan.verts.new(kit.t2b_point((0.0, -0.36, 0.0)))
        in_v = bm_pan.verts.new(kit.t2b_point((0.0, -0.18, 0.0)))
        for ai in range(segs):
            na = (ai + 1) % segs
            bm_pan.faces.new((bot_v, rings[0][na], rings[0][ai]))
            bm_pan.faces.new((in_v, rings[-1][ai], rings[-1][na]))
        for ri in range(len(rings) - 1):
            r0, r1 = rings[ri], rings[ri + 1]
            for ai in range(segs):
                na = (ai + 1) % segs
                bm_pan.faces.new((r0[ai], r0[na], r1[na], r1[ai]))

        # Top suspension shackle ring collar at [0, +PAN_DROP, 0]
        _add_octagonal_frustum(bm_pan, PAN_DROP - 0.16, PAN_DROP + 0.10, 0.16, 0.16, 0.14, 0.14, bevel=0.28)

        # 3 Slender Forged Bronze Suspension Rods from [0, PAN_DROP, 0] to 3 rim lugs at y = +0.24, r = 1.08
        for ci in range(3):
            a = (ci / 3.0) * math.pi * 2.0 + math.pi * 0.16
            top_pt = (math.cos(a) * 0.09, PAN_DROP - 0.06, math.sin(a) * 0.09)
            bot_pt = (math.cos(a) * 1.08, 0.22, math.sin(a) * 1.08)
            _add_swept_tube(bm_pan, [top_pt, bot_pt], [0.045, 0.045], sides=8)

        # Seated Crystalline Arbiter Core inside the crucible bowl
        if not is_new:
            # Old Code Arbiter: calm faceted glacial octahedron/sphere core
            bmesh.ops.create_icosphere(
                bm_pan, subdivisions=2, radius=0.58,
                matrix=Matrix.Translation(kit.t2b_point((0.0, 0.34, 0.0))) @ Matrix.Diagonal((1.0, 1.0, 0.88, 1.0)),
            )
        else:
            # New AI Change: sharp faceted crystalline prism cluster
            bmesh.ops.create_icosphere(
                bm_pan, subdivisions=1, radius=0.60,
                matrix=Matrix.Translation(kit.t2b_point((0.0, 0.38, 0.0))) @ Matrix.Diagonal((0.92, 0.92, 1.15, 1.0)),
            )

        return _link_bmesh(bm_pan, name, proxy_col, recalc=True)

    proxies["old_pan"] = build_pan_proxy("Proxy_Balance_OldPan", is_new=False)
    proxies["new_pan"] = build_pan_proxy("Proxy_Balance_NewPan", is_new=True)
    return proxies


# ---------------------------------------------------------------------------
# Strictly Cold Nordic Painterly Color Functions (ZERO warm summer green!)
# ---------------------------------------------------------------------------
def nordic_cliff_color_fn(pos_t, n_t, rng):
    """Dark Scandinavian granite & basaltic slate faceted floating-island keel with frost rims."""
    x, y, z = pos_t
    nx, ny, nz = n_t
    key = -0.42 * nx + 0.62 * ny - 0.56 * nz
    front_cool = max(0.0, 0.18 * nx + 0.30 * ny + 0.85 * nz)

    if y > -1.35:
        if ny > 0.35 or front_cool > 0.38:
            return rng.choice(["#556780", "#657994", "#46566e", "#7f95b0"]), 0.02
        return rng.choice(["#313e52", "#283345", "#3b4a61"]), 0.01

    if ny < -0.58:
        return rng.choice(["#171e2b", "#1c2433", "#131924"]), 0.0

    if front_cool > 0.32 or key > 0.30:
        return rng.choice(["#3c4c63", "#495b75", "#313f54", "#586d8a"]), 0.02
    return rng.choice(["#1f2838", "#263145", "#19212e", "#2d394f"]), 0.01


def nordic_plateau_color_fn(pos_t, n_t, rng):
    """Frost-kissed dark Scandinavian slate, charcoal lichen & pale hoarfrost rim — ZERO summer lawn green!"""
    x, y, z = pos_t
    r = math.hypot(x, z)
    ang = math.atan2(z, x)
    rn = r / max(0.5, rim_radius_at(ang))
    frost_wave = math.sin(x * 0.48 + z * 0.35) * math.cos(x * 0.24 - z * 0.52)

    if rn > 0.84:
        return rng.choice(["#4b5c73", "#647a94", "#37465c", "#7f95b0"]), 0.02
    if frost_wave > 0.42 and rng.random() < 0.58:
        return rng.choice(["#7f95b0", "#95adc7", "#677d99", "#b4c9de"]), 0.03
    if frost_wave < -0.35:
        return rng.choice(["#1d2535", "#232d40", "#18202e"]), 0.01
    return rng.choice(["#263042", "#2e3b50", "#364459", "#1f293a"]), 0.01


def nordic_timber_color_fn(pos_t, n_t, rng):
    """
    Weathered cold-toned Scandinavian ash/cedar/driftwood with crisp gilt/aurora rim contrast
    tuned for Gold Leaf Paint Style, standing clearly apart from the cold blue-slate granite cliffs.
    """
    x, y, z = pos_t
    nx, ny, nz = n_t
    # Upper sunlit/aurora coping faces catch paler weathered Nordic cedar & ash
    if ny > 0.65:
        if y > 4.2:
            return rng.choice(["#bc9876", "#cca783", "#a68466", "#d6b38f"]), 0.06
        return rng.choice(["#9e7c5f", "#b08c6c", "#8c6d53", "#ba9674"]), 0.05
    # Front/outer sunlit vertical slats
    if nz > 0.25 or nx < -0.25:
        return rng.choice(["#8c6b51", "#9e7a5d", "#7a5d46", "#ab8667"]), 0.04
    # Shaded inner corridors in deep weathered Nordic cedar-driftwood
    return rng.choice(["#594335", "#694f3e", "#4b382d", "#735846"]), 0.02


def nordic_deck_color_fn(pos_t, n_t, rng):
    """Weathered Scandinavian planked wooden deck & pointed triangular prow."""
    x, y, z = pos_t
    nx, ny, nz = n_t
    plank_band = int(math.floor((x + z * 0.35) * 1.8)) % 3
    if ny > 0.65:
        if z > 4.2:  # Sunlit triangular prow deck & curved stairs
            if plank_band == 0:
                return rng.choice(["#ad8868", "#bc9674", "#9c795c"]), 0.05
            return rng.choice(["#947256", "#a37f61", "#85664d"]), 0.04
        if plank_band == 0:
            return rng.choice(["#87684f", "#967458", "#785c46"]), 0.04
        return rng.choice(["#6e5440", "#7d6049", "#614a39"]), 0.03
    return rng.choice(["#4e3b2f", "#5e4738", "#423228"]), 0.02


def dark_slate_stele_color_fn(pos_t, n_t, rng):
    """Carved dark Nordic basalt/slate for the 6 Tier Monoliths & Basin Curb."""
    nx, ny, nz = n_t
    if ny > 0.62:
        return rng.choice(["#62758f", "#778ba6", "#506178"]), 0.04
    if abs(nx) * abs(nz) > 0.25:
        return rng.choice(["#4f6078", "#61748f", "#445369"]), 0.04
    if nz > 0.45:
        return rng.choice(["#1f2838", "#273245", "#192130"]), 0.02
    return rng.choice(["#2a3548", "#344259", "#222b3b"]), 0.01


def bronze_gilt_color_fn(pos_t, n_t, rng):
    """Forged Nordic bronze & pale cold-gilt metal for Fulcrum Pillar, Beam & Crucible Bowls."""
    nx, ny, nz = n_t
    if ny > 0.58:
        return rng.choice(["#e0ba78", "#f0cb89", "#cca362"]), 0.08
    if nz > 0.35 or nx < -0.25:
        return rng.choice(["#b58d52", "#c79e60", "#9c7844"]), 0.05
    return rng.choice(["#6b5336", "#7d613f", "#59442d"]), 0.02


def glacial_water_color_fn(pos_t, n_t, rng):
    """Deep icy Nordic glacial reflecting basin."""
    r = math.hypot(pos_t[0], pos_t[2] + 0.80) / 5.32
    if r < 0.38:
        return rng.choice(["#214b63", "#2b5d78", "#3a7891"]), 0.08
    if r < 0.74:
        return rng.choice(["#163247", "#1c3f57", "#214b63"]), 0.06
    return rng.choice(["#102536", "#163247", "#0d1f2e"]), 0.04


# ---------------------------------------------------------------------------
# STAGE 4: Nordic Vegetation (Dark Boreal Conifers + Integrated Silver-Birch)
# ---------------------------------------------------------------------------
def add_nordic_trees(solid_list, rng):
    """
    Strictly COLD NORDIC trees:
    - 1 Pale Silver-Birch rising cleanly through the Sverre Fehn timber louver cutout (Refs #1 & #2)
    - 5 Dark Boreal Nordic Spruce Conifers flanking the rear granite cliffs
    ZERO warm summer green foliage!
    """
    fol_rank = 0

    # A. Integrated Living Silver-Birch Tree (pale frost-bark trunk + airy silver-frost/aurora canopy)
    bx, _, bz = BIRCH_TREE_SPEC["pos"]
    by = plateau_height_at(bx, bz) - 0.05
    bh = BIRCH_TREE_SPEC["height"]
    blx, blz = BIRCH_TREE_SPEC["lean"]
    r_b = random.Random(BIRCH_TREE_SPEC["seed"])

    trunk_pts = [
        (bx, by, bz),
        (bx + blx * 0.18, by + bh * 0.28, bz + blz * 0.18),
        (bx + blx * 0.36, by + bh * 0.58, bz + blz * 0.36),  # Passes cleanly through y = 5.45 louver cutout!
        (bx + blx * 0.68, by + bh * 0.82, bz + blz * 0.65),
        (bx + blx * 1.00, by + bh * 0.98, bz + blz * 0.95),
    ]
    kit.sample_curve_to_strokes(
        trunk_pts,
        solid_list,
        count=36,
        palette=["#c8d4de", "#dce6ee", "#9aaab8", "#6f7f8e", "#e6eff5"],
        brushes=("knife", "flat2"),
        length_scale=1.35,
        width=0.26,
        jitter_radius=0.05,
        facing=kit.STROKE_FACING["RIBBON"],
        front_origin=FRONT_ORIGIN,
        front_radius=FRONT_RADIUS,
        seed=9410,
    )
    # 3 forked upper silver-birch branches spreading above the louver roof
    branch_base = (bx + blx * 0.65, by + bh * 0.76, bz + blz * 0.62)
    for b_idx, (dx, dy, dz) in enumerate([(-1.35, 1.45, -0.55), (1.15, 1.65, -0.75), (-0.35, 1.85, 1.05)]):
        b_pts = [
            branch_base,
            (branch_base[0] + dx * 0.55, branch_base[1] + dy * 0.55, branch_base[2] + dz * 0.55),
            (branch_base[0] + dx, branch_base[1] + dy, branch_base[2] + dz),
        ]
        kit.sample_curve_to_strokes(
            b_pts,
            solid_list,
            count=12,
            palette=["#b6c6d4", "#cddae4", "#8a9cab"],
            brushes=("liner", "flat2"),
            length_scale=1.30,
            width=0.14,
            jitter_radius=0.03,
            facing=kit.STROKE_FACING["RIBBON"],
            front_origin=FRONT_ORIGIN,
            front_radius=FRONT_RADIUS,
            seed=9420 + b_idx * 7,
        )

    # Airy frost-silver & pale aurora-slate birch canopy puffs high above the timber louver opening
    cx, cy, cz = bx + blx * 0.85, by + bh * 0.95, bz + blz * 0.80
    cr = BIRCH_TREE_SPEC["crown_r"]
    puffs = [
        (cx, cy + 0.45, cz, cr * 0.95, cr * 0.58),
        (cx - cr * 0.52, cy - 0.05, cz + 0.32, cr * 0.72, cr * 0.46),
        (cx + cr * 0.48, cy + 0.12, cz - 0.35, cr * 0.68, cr * 0.44),
    ]
    for px, py, pz, rx, ry in puffs:
        for k in range(84):
            fol_rank += 1
            th = (k * 2.39996323 + r_b.uniform(-0.20, 0.20)) % (math.pi * 2.0)
            ph = r_b.uniform(-0.55, 1.30)
            rad = r_b.uniform(0.72, 1.08)
            dx = math.cos(th) * math.cos(ph) * rx * rad
            dy = math.sin(ph) * ry * rad
            dz = math.sin(th) * math.cos(ph) * rx * rad
            if dy > ry * 0.22:
                col = r_b.choice(["#b4cedb", "#c9e0ea", "#8faec2", "#9ec9cf"])
            elif dy > -ry * 0.18:
                col = r_b.choice(["#5c7c8c", "#476978", "#7094a3", "#3a5b6b"])
            else:
                col = r_b.choice(["#253c47", "#2e4854", "#1d313b"])
            ln = r_b.uniform(0.32, 0.58)
            wd = r_b.uniform(0.18, 0.32)
            k_curv = round(min(1.3, 0.72 / max(0.55, rx)), 4)
            solid_list.append(
                kit.make_stroke(
                    pos=(px + dx, py + dy, pz + dz),
                    dir_vec=(-math.sin(th), r_b.uniform(-0.22, 0.30), math.cos(th)),
                    normal=(dx, dy + 0.45, dz),
                    length=ln,
                    width=wd,
                    color=col,
                    brush=r_b.choice(["dab", "dab2", "flat2", "round2"]),
                    pressure=kit.compute_shingle_pressure(1, wd, 30000 + fol_rank),
                    facing=kit.STROKE_FACING["SURFACE"],
                    motion=kit.STROKE_MOTION["WIND"],
                    body=kit.STROKE_BODY["FOLIAGE"],
                    bend=r_b.uniform(-0.14, 0.14),
                    lift=0.0,
                    sway=0.32,
                    delay=kit.front_at((px + dx, py + dy, pz + dz), r_b.random(), FRONT_ORIGIN, FRONT_RADIUS),
                    seed=r_b.random(),
                    curvature=(k_curv, k_curv),
                )
            )

    # B. 5 Dark Nordic Boreal Spruce Conifers (deep cold spruce-slate #172a33..#2a4954 + frost tips)
    for cs in CONIFER_SPECS:
        r_c = random.Random(cs["seed"])
        tx, _, tz = cs["pos"]
        ty = plateau_height_at(tx, tz) - 0.08
        h = cs["h"]
        base_r = cs["r"]

        # Dark boreal spruce trunk
        kit.sample_curve_to_strokes(
            [(tx, ty, tz), (tx, ty + h * 0.85, tz)],
            solid_list,
            count=16,
            palette=["#322a27", "#3f3530", "#26201e"],
            brushes=("knife", "flat2"),
            length_scale=1.35,
            width=0.22,
            jitter_radius=0.04,
            facing=kit.STROKE_FACING["RIBBON"],
            front_origin=FRONT_ORIGIN,
            front_radius=FRONT_RADIUS,
            seed=cs["seed"] + 3,
        )

        # Tiered downward-sweeping Nordic spruce boughs (7 tiers)
        tiers = 7
        for ti in range(tiers):
            f = ti / (tiers - 1)
            tier_y = ty + h * (0.20 + f * 0.76)
            tier_r = base_r * (1.0 - f * 0.82)
            n_boughs = max(8, int(round(28 * (1.0 - f * 0.55))))
            for bi in range(n_boughs):
                fol_rank += 1
                ang = (bi / n_boughs) * math.pi * 2.0 + ti * 0.55 + r_c.uniform(-0.14, 0.14)
                rad = tier_r * r_c.uniform(0.45, 1.05)
                px = tx + math.cos(ang) * rad
                pz = tz + math.sin(ang) * rad
                py = tier_y - (rad / max(0.3, tier_r)) * 0.36 + r_c.uniform(-0.10, 0.12)
                # Cold Nordic spruce needles with occasional hoarfrost upper-outer tips
                if f > 0.62 and rad > tier_r * 0.65 and r_c.random() < 0.32:
                    col = r_c.choice(["#5c7c8c", "#7797a8", "#89a9ba"])
                elif rad > tier_r * 0.68:
                    col = r_c.choice(["#2a4954", "#1f3842", "#31535e"])
                else:
                    col = r_c.choice(["#172a33", "#1d323d", "#12222a"])
                ln = r_c.uniform(0.38, 0.72) * (1.0 - f * 0.35)
                wd = r_c.uniform(0.18, 0.30) * (1.0 - f * 0.25)
                solid_list.append(
                    kit.make_stroke(
                        pos=(px, py, pz),
                        dir_vec=(math.cos(ang), -0.38, math.sin(ang)),
                        normal=(math.cos(ang) * 0.55, 0.82, math.sin(ang) * 0.55),
                        length=ln,
                        width=wd,
                        color=col,
                        brush=r_c.choice(["dab", "dab2", "flat2", "knife"]),
                        pressure=kit.compute_shingle_pressure(1, wd, 34000 + fol_rank),
                        facing=kit.STROKE_FACING["SURFACE"],
                        motion=kit.STROKE_MOTION["WIND"],
                        body=kit.STROKE_BODY["FOLIAGE"],
                        bend=r_c.uniform(-0.12, 0.12),
                        lift=0.0,
                        sway=0.22,
                        delay=kit.front_at((px, py, pz), r_c.random(), FRONT_ORIGIN, FRONT_RADIUS),
                        seed=r_c.random(),
                        curvature=(0.35, 0.45),
                    )
                )


# ---------------------------------------------------------------------------
# STAGE 5: Water Veil, Ambient Glow, Sweep Stream, Sign-Off Inlays & Tier 1-6 Runes
# ---------------------------------------------------------------------------
def add_water_veil_and_ambient_glow(eave_pts, outer_pts, mid_pts, inner_pts, layers, rng):
    """
    Reference #3 homage: delicate translucent vertical water-veil curtain falling from the rear
    curved timber cloister eave straight into the dark glacial reflecting pool, plus cold aurora
    (#4ce0b3) & cold-gilt (#ffd28a) architectural rim highlights and basin ripples.
    """
    # 1. Rear Curved Water-Veil Curtain (`water` layer + sparkling `glow` ice-drop accents)
    n_curtains = 34
    for i in range(n_curtains):
        u = i / (n_curtains - 1)
        idx_f = u * (len(eave_pts) - 1)
        i0 = min(len(eave_pts) - 2, int(idx_f))
        frac = idx_f - i0
        p0, p1 = eave_pts[i0], eave_pts[i0 + 1]
        ex = p0[0] + (p1[0] - p0[0]) * frac
        ey = p0[1] + (p1[1] - p0[1]) * frac - 0.12
        ez = p0[2] + (p1[2] - p0[2]) * frac
        # Shift slightly inward toward basin center (0, -0.80) so water falls off the inner eave lip
        dx_in, dz_in = -ex, -0.80 - ez
        dl = math.hypot(dx_in, dz_in) or 1.0
        wx = ex + (dx_in / dl) * 0.56
        wz = ez + (dz_in / dl) * 0.56

        # Vertical translucent water-veil ribbons falling into basin (y = ey down to BASIN_Y + 0.18)
        n_segs = 11
        y_bot = BASIN_Y + 0.20
        for s in range(n_segs):
            fs = (s + 0.5) / n_segs
            wy = ey + (y_bot - ey) * fs
            seg_h = abs(ey - y_bot) / n_segs
            layers["water"].append(
                kit.make_stroke(
                    pos=(wx + rng.uniform(-0.04, 0.04), wy, wz + rng.uniform(-0.04, 0.04)),
                    dir_vec=(0.0, -1.0, 0.0),
                    normal=(dx_in / dl, 0.0, dz_in / dl),
                    length=seg_h * rng.uniform(1.18, 1.48),
                    width=rng.uniform(0.08, 0.15),
                    color=rng.choice(["#3a7891", "#5ba6bf", "#7cd8e8", "#2b5d78"]),
                    emit=0.18 if fs > 0.75 else 0.10,
                    brush=rng.choice(["liner", "round", "flat2"]),
                    facing=kit.STROKE_FACING["RIBBON"],
                    motion=kit.STROKE_MOTION["SWIRL"],
                    body=kit.STROKE_BODY["WATER"],
                    sway=0.18,
                    delay=kit.front_at((wx, wy, wz), rng.random(), FRONT_ORIGIN, FRONT_RADIUS),
                    seed=rng.random(),
                )
            )
            # Delicate ice-drop sparkle glint near top & splash line
            if s in (1, 5, n_segs - 1) and (i % 2 == 0):
                layers["glow"].append(
                    kit.make_stroke(
                        pos=(wx, wy, wz),
                        dir_vec=(0.0, -1.0, 0.0),
                        normal=(dx_in / dl, 0.0, dz_in / dl),
                        length=rng.uniform(0.28, 0.52),
                        width=rng.uniform(0.06, 0.11),
                        color=rng.choice(["#7cd8e8", "#4ce0b3", "#dffcf3"]),
                        emit=1.05,
                        unlit=True,
                        brush="liner",
                        facing=kit.STROKE_FACING["RIBBON"],
                        motion=kit.STROKE_MOTION["PULSE"],
                        body=kit.STROKE_BODY["WATER"],
                        sway=0.30,
                        delay=kit.front_at((wx, wy, wz), rng.random(), FRONT_ORIGIN, FRONT_RADIUS),
                        seed=rng.random(),
                    )
                )

    # 2. Concentric Glacial Basin Aurora & Cold-Gilt Ripple Rings (`glow`)
    for rad_x, rad_z, col, cnt in [
        (1.95, 1.60, "#4ce0b3", 26),
        (3.25, 2.58, "#7cd8e8", 34),
        (4.58, 3.58, "#ffd28a", 42),
    ]:
        pts = [
            (math.cos((i / cnt) * math.pi * 2.0) * rad_x, BASIN_Y + 0.20, -0.80 - math.sin((i / cnt) * math.pi * 2.0) * rad_z)
            for i in range(cnt)
        ]
        kit.sample_curve_to_strokes(
            pts,
            layers["glow"],
            count=cnt,
            palette=[col, "#dffcf3"],
            brushes=("liner",),
            length_scale=0.78,
            width=0.062,
            jitter_radius=0.015,
            facing=kit.STROKE_FACING["SURFACE"],
            emit=0.74,
            unlit=True,
            closed=True,
            body=kit.STROKE_BODY["WATER"],
            front_origin=FRONT_ORIGIN,
            front_radius=FRONT_RADIUS,
            seed=9600 + cnt,
        )

    # 3. Refined Cold-Gilt Architectural Rim Catch-Lights tracing the 3 Sloped Coping Rails (`glow`)
    for ring_pts, col_pal, count_g, closed_f, sd in [
        (outer_pts, ["#ffd28a", "#ffe6b8", "#c8b08a"], 52, False, 9630),
        (mid_pts,   ["#ffd28a", "#b8e8ff", "#ffe6b8"], 40, True,  9640),
        (inner_pts, ["#4ce0b3", "#ffd28a", "#dffcf3"], 32, True,  9650),
    ]:
        rail_curve = [(p["x"], p["y_top"] + 0.04, p["z"]) for p in ring_pts]
        kit.sample_curve_to_strokes(
            rail_curve,
            layers["glow"],
            count=count_g,
            palette=col_pal,
            brushes=("liner",),
            length_scale=0.86,
            width=0.052,
            jitter_radius=0.015,
            facing=kit.STROKE_FACING["RIBBON"],
            emit=0.68,
            unlit=True,
            closed=closed_f,
            body=kit.STROKE_BODY["GOLD_LEAF"],
            front_origin=FRONT_ORIGIN,
            front_radius=FRONT_RADIUS,
            seed=sd,
        )


def add_sweep_stream_layer(layers, rng):
    """
    `sweep_stream` (additive, Sanctuary root coords):
    Luminous rule-built syntax input halo hovering above the Arbiter Fulcrum at SWEEP_CROWN_CENTER,
    bifurcating symmetrically into twin flowing brushstroke streams feeding BOTH `old_pan` (-X)
    and `new_pan` (+X) simultaneously!
    """
    cx, cy, cz = SWEEP_CROWN_CENTER
    # 1. Elevated Crown Splitter Halo Ring
    kit.add_halo_ring(
        layers["sweep_stream"],
        center=(cx, cy, cz),
        radius=1.22,
        count=18,
        color="#4ce0b3",
        emit=1.35,
        brush="liner",
        width=0.14,
        arc_fill=0.68,
        speed=0.32,
        body=kit.STROKE_BODY["GOLD_LEAF"],
        bend=0.12,
        rng=rng,
    )
    kit.add_halo_ring(
        layers["sweep_stream"],
        center=(cx, cy, cz),
        radius=0.72,
        count=12,
        color="#ffd28a",
        emit=1.42,
        brush="round",
        width=0.11,
        arc_fill=0.58,
        speed=-0.42,
        body=kit.STROKE_BODY["GOLD_LEAF"],
        bend=0.10,
        rng=rng,
    )
    # Central luminous crown emitter knot
    layers["sweep_stream"].append(
        kit.make_stroke(
            pos=(cx, cy, cz),
            dir_vec=(1.0, 0.0, 0.0),
            normal=(0.0, 0.0, 1.0),
            length=0.52,
            width=0.52,
            color="#dffcf3",
            emit=1.65,
            unlit=True,
            brush="dot",
            facing=kit.STROKE_FACING["BILLBOARD"],
            motion=kit.STROKE_MOTION["PULSE"],
            sway=0.35,
            seed=rng.random(),
        )
    )

    # 2. Symmetrical Bifurcating Twin Curved Input Streams feeding Old Pan (-X) & New Pan (+X)
    for side_idx, (sgn, pal) in enumerate([
        (-1.0, ["#4ce0b3", "#88f7dc", "#b8f4ff"]),  # Left stream -> Old Code Arbiter
        (1.0,  ["#ffd28a", "#4ce0b3", "#ffe6b8"]),  # Right stream -> New AI Change
    ]):
        target_x = BEAM_PIVOT[0] + sgn * ARM_HALF_SPAN
        target_y = OLD_PAN_PIVOT[1] + 0.52
        target_z = BEAM_PIVOT[2]
        # 3 braided luminous strands per branch
        for strand in range(3):
            z_off = (strand - 1) * 0.16
            y_lift = (1 - abs(strand - 1)) * 0.22
            n_pts = 34
            pts = []
            for k in range(n_pts):
                u = k / (n_pts - 1)
                # Graceful S-curve out from crown splitter then pouring cleanly down into crucible bowl
                px = cx + (target_x - cx) * (1.0 - (1.0 - u) ** 1.65)
                py = cy + (target_y - cy) * (u ** 1.45) + math.sin(u * math.pi) * (0.48 + y_lift)
                pz = cz + z_off * math.sin(u * math.pi) + math.sin(u * math.pi * 3.0 + strand * 2.1) * 0.12
                pts.append((px, py, pz))

            for k in range(len(pts) - 1):
                u = k / max(1, len(pts) - 2)
                p0, p1 = Vector(pts[k]), Vector(pts[k + 1])
                mid = (p0 + p1) * 0.5
                d = (p1 - p0)
                seg_l = max(0.08, d.length)
                d.normalize()
                layers["sweep_stream"].append(
                    kit.make_stroke(
                        pos=[mid.x, mid.y, mid.z],
                        dir_vec=[d.x, d.y, d.z],
                        normal=[0.0, 0.0, 1.0],
                        length=seg_l * 1.48,
                        width=0.105 if strand == 1 else 0.075,
                        color=pal[(k + strand) % len(pal)],
                        emit=1.32 if strand == 1 else 1.15,
                        unlit=True,
                        brush="liner" if strand != 1 else "round",
                        facing=kit.STROKE_FACING["RIBBON"],
                        motion=kit.STROKE_MOTION["SWIRL"],
                        body=kit.STROKE_BODY["GOLD_LEAF"] if (sgn > 0 and strand == 1) else kit.STROKE_BODY["STANDARD"],
                        bend=math.sin(u * math.pi * 2.0) * 0.12,
                        sway=0.28,
                        aux=round(u, 4),
                        delay=round(0.08 + u * 0.72, 4),
                        seed=rng.random(),
                    )
                )

        # Crucible intake splash halo right above each pan core
        kit.add_halo_ring(
            layers["sweep_stream"],
            center=(target_x, target_y + 0.12, target_z),
            radius=0.68,
            count=10,
            color="#4ce0b3" if sgn < 0 else "#ffd28a",
            emit=1.28,
            brush="liner",
            width=0.09,
            arc_fill=0.58,
            speed=0.45 * (-sgn),
            body=kit.STROKE_BODY["GOLD_LEAF"] if sgn > 0 else kit.STROKE_BODY["STANDARD"],
            rng=rng,
        )


def add_signoff_stone_gold_inlays(signoff_list, rng):
    """
    Crisp GOLD_LEAF architectural ledger lines, sha256 header bar, and owner signature seal
    inlaid directly onto the inclined face of the Human Sign-Off Stone on the front prow deck.
    """
    sx, sy, sz = SIGNOFF_STONE_ANCHOR
    rot_m = Euler((0.44, SIGNOFF_STONE_YAW, 0.0), "YXZ").to_matrix()
    ctr = Vector((sx, sy + 1.66, sz))
    n_face = (rot_m @ Vector((0.0, 1.0, 0.0))).normalized()

    def to_world(lx, ly, lz):
        return ctr + rot_m @ Vector((lx, ly, lz))

    def add_inlay_seg(a_local, b_local, width=0.055, col="#ffd28a", emit=1.18):
        p0, p1 = to_world(*a_local), to_world(*b_local)
        mid = (p0 + p1) * 0.5
        d = p1 - p0
        ln = max(0.06, d.length)
        d.normalize()
        signoff_list.append(
            kit.make_stroke(
                pos=[mid.x, mid.y, mid.z],
                dir_vec=[d.x, d.y, d.z],
                normal=[n_face.x, n_face.y, n_face.z],
                length=ln * 1.08,
                width=width,
                color=col,
                emit=emit,
                unlit=True,
                brush="liner",
                pressure=0.85,
                facing=kit.STROKE_FACING["SURFACE"],
                body=kit.STROKE_BODY["GOLD_LEAF"],
                layer_pass=2,
                lift=0.036,
                delay=kit.front_at([mid.x, mid.y, mid.z], rng.random(), FRONT_ORIGIN, FRONT_RADIUS),
                seed=rng.random(),
            )
        )

    y_surf = 0.142  # Proud of inclined 0.24-thick slab top (+0.12)
    # Outer gilt ledger border frame
    add_inlay_seg((-0.54, y_surf, -0.34), (0.54, y_surf, -0.34), width=0.055)
    add_inlay_seg((-0.54, y_surf,  0.34), (0.54, y_surf,  0.34), width=0.055)
    add_inlay_seg((-0.54, y_surf, -0.34), (-0.54, y_surf, 0.34), width=0.055)
    add_inlay_seg(( 0.54, y_surf, -0.34), ( 0.54, y_surf, 0.34), width=0.055)

    # 4 carved evidence/tier ledger lines + bold human sign-off signature bar at bottom
    for z_row, x0, x1, col in [
        (-0.20, -0.38, 0.42, "#4ce0b3"),
        (-0.08, -0.38, 0.32, "#ffd28a"),
        ( 0.04, -0.38, 0.40, "#ffd28a"),
        ( 0.16, -0.38, 0.18, "#4ce0b3"),
        ( 0.26, -0.38, 0.44, "#ffe7b3"),  # Named Human Sign-Off signature line
    ]:
        add_inlay_seg((x0, y_surf, z_row), (x1, y_surf, z_row), width=0.048, col=col, emit=1.22)

    # Carved aurora-and-gilt signature seal glyph on the right end of the sign-off line
    seal_ctr = to_world(0.32, y_surf + 0.01, 0.16)
    for k in range(8):
        a0 = (k / 8.0) * math.pi * 2.0
        a1 = ((k + 1) / 8.0) * math.pi * 2.0
        add_inlay_seg(
            (0.32 + math.cos(a0) * 0.09, y_surf + 0.005, 0.16 + math.sin(a0) * 0.09),
            (0.32 + math.cos(a1) * 0.09, y_surf + 0.005, 0.16 + math.sin(a1) * 0.09),
            width=0.036,
            col="#4ce0b3",
            emit=1.35,
        )

    # Crown gilt halo ring around the raised owner seal stone
    rot_s = Euler((0.0, SIGNOFF_STONE_YAW, 0.0), "YXZ").to_matrix()
    seal_top = Vector((sx, sy + 2.13, sz)) + rot_s @ Vector((-0.38, 0.0, -0.22))
    seal_ring = [
        (seal_top.x + math.cos((i / 14.0) * math.pi * 2.0) * 0.18, seal_top.y, seal_top.z + math.sin((i / 14.0) * math.pi * 2.0) * 0.18)
        for i in range(14)
    ]
    kit.sample_curve_to_strokes(
        seal_ring,
        signoff_list,
        count=14,
        palette=["#ffd28a", "#ffe9bd"],
        brushes=("liner",),
        length_scale=1.35,
        width=0.055,
        jitter_radius=0.004,
        facing=kit.STROKE_FACING["RIBBON"],
        emit=1.25,
        unlit=True,
        closed=True,
        body=kit.STROKE_BODY["GOLD_LEAF"],
        front_origin=FRONT_ORIGIN,
        front_radius=FRONT_RADIUS,
        seed=9680,
    )


def add_tier_monolith_glow_layers(tier_meta_list, layers, rng):
    """
    Populates the 6 independent additive `tier_glow_1`..`tier_glow_6` layers:
    - Carved vertical rune rails framing the front face of each Tier Monolith
    - Exact `tier` horizontal carved Roman/bar notches (1 bar on Tier 1 .. 6 bars on Tier 6)
    - Luminous crown beacon crest perched on each stele's apex!
    """
    # Tier 1-2 carry cold-gilt/amber severity emphasis; Tier 3-6 transition through aurora-gilt to cold aurora-cyan
    tier_palettes = {
        1: ("#ffd28a", "#ffae66", "#fff0cf"),
        2: ("#ffd28a", "#f2bd74", "#ffebc2"),
        3: ("#7ce8cb", "#ffd28a", "#dffcf3"),
        4: ("#4ce0b3", "#b8e8ff", "#dffcf3"),
        5: ("#4ce0b3", "#7cd8e8", "#c8f6ff"),
        6: ("#62c8e8", "#4ce0b3", "#d4f5ff"),
    }

    for meta in tier_meta_list:
        t_num = meta["tier"]
        lname = f"tier_glow_{t_num}"
        glist = layers[lname]
        mx, y0, mz = meta["pos"]
        h = meta["height"]
        w = meta["w"]
        d = meta["d"]
        yaw = meta["yaw"]
        pal = tier_palettes[t_num]

        # Local forward (+Z_loc) points radially inward toward Balance/visitor
        cy, sy = math.cos(yaw), math.sin(yaw)

        def stele_pt(lx, ly, lz):
            wx = mx + lx * cy - lz * sy
            wz = mz + lx * sy + lz * cy
            return (wx, y0 + ly, wz)

        n_front = (-sy, 0.0, cy)

        def add_glow_seg(a_l, b_l, width=0.095, col=None, emit=1.32):
            p0, p1 = Vector(stele_pt(*a_l)), Vector(stele_pt(*b_l))
            mid = (p0 + p1) * 0.5
            dv = p1 - p0
            ln = max(0.06, dv.length)
            dv.normalize()
            c_use = col or pal[0]
            # Primary crisp inlaid rune bar
            glist.append(
                kit.make_stroke(
                    pos=[mid.x, mid.y, mid.z],
                    dir_vec=[dv.x, dv.y, dv.z],
                    normal=n_front,
                    length=ln * 1.12,
                    width=width,
                    color=c_use,
                    emit=emit,
                    unlit=True,
                    brush="liner",
                    pressure=0.88,
                    facing=kit.STROKE_FACING["SURFACE"],
                    body=kit.STROKE_BODY["GOLD_LEAF"],
                    layer_pass=2,
                    lift=0.042,
                    delay=kit.front_at([mid.x, mid.y, mid.z], rng.random(), FRONT_ORIGIN, FRONT_RADIUS),
                    seed=rng.random(),
                )
            )
            # Soft additive bloom partner
            glist.append(
                kit.make_stroke(
                    pos=[mid.x, mid.y, mid.z],
                    dir_vec=[dv.x, dv.y, dv.z],
                    normal=n_front,
                    length=ln * 1.18,
                    width=width * 1.75,
                    color=pal[1],
                    emit=emit * 0.72,
                    unlit=True,
                    brush="round",
                    pressure=0.95,
                    facing=kit.STROKE_FACING["SURFACE"],
                    body=kit.STROKE_BODY["GOLD_LEAF"],
                    layer_pass=2,
                    lift=0.062,
                    delay=kit.front_at([mid.x, mid.y, mid.z], rng.random(), FRONT_ORIGIN, FRONT_RADIUS),
                    seed=rng.random(),
                )
            )

        # 1. Twin vertical carved rune spine channels framing the front stele face (segmented for rich stroke count)
        y_lo = 0.65
        y_hi = h * 0.80
        n_vsegs = 6
        for x_side in (-w * 0.42, w * 0.42):
            for s in range(n_vsegs):
                f0 = s / n_vsegs
                f1 = (s + 1) / n_vsegs
                ya = y_lo + (y_hi - y_lo) * f0
                yb = y_lo + (y_hi - y_lo) * f1
                za = d * (1.0 - 0.14 * f0) + 0.045
                zb = d * (1.0 - 0.14 * f1) + 0.045
                add_glow_seg((x_side * (1.0 - 0.14 * f0), ya, za), (x_side * (1.0 - 0.14 * f1), yb, zb), width=0.072, col=pal[0], emit=1.28)

        # 2. Exact `t_num` horizontal carved tier bar notches (1 bar on Tier 1 .. 6 bars on Tier 6!)
        bar_span_y0 = h * 0.30
        bar_span_y1 = h * 0.74
        for bi in range(t_num):
            fb = 0.5 if t_num == 1 else (bi / (t_num - 1))
            yb = bar_span_y1 - fb * (bar_span_y1 - bar_span_y0)
            f_taper = (yb - 0.34) / max(0.5, h * 0.84 - 0.34)
            hw = w * (0.62 - 0.08 * f_taper)
            zf = d * (1.0 - 0.14 * max(0.0, f_taper)) + 0.055
            add_glow_seg((-hw, yb, zf), (hw, yb, zf), width=0.105, col=pal[2], emit=1.42)

        # 3. Carved crown chevron & luminous hovering apex beacon crest at top of monolith
        y_chev = h * 0.84
        z_chev = d * 0.86 + 0.05
        add_glow_seg((-w * 0.50, y_chev - 0.22, z_chev), (0.0, y_chev + 0.18, z_chev - 0.06), width=0.095, col=pal[2], emit=1.45)
        add_glow_seg(( w * 0.50, y_chev - 0.22, z_chev), (0.0, y_chev + 0.18, z_chev - 0.06), width=0.095, col=pal[2], emit=1.45)

        # Crown beacon halo & core orb perched right above stele apex
        apex_world = (mx, y0 + h + 0.26, mz)
        glist.append(
            kit.make_stroke(
                pos=apex_world,
                dir_vec=(0.0, 1.0, 0.0),
                normal=(0.0, 0.0, 1.0),
                length=0.58,
                width=0.42,
                color=pal[2],
                emit=1.62,
                unlit=True,
                brush="dot",
                facing=kit.STROKE_FACING["BILLBOARD"],
                motion=kit.STROKE_MOTION["PULSE"],
                body=kit.STROKE_BODY["GOLD_LEAF"],
                sway=0.35,
                delay=kit.front_at(apex_world, rng.random(), FRONT_ORIGIN, FRONT_RADIUS),
                seed=rng.random(),
            )
        )
        kit.add_halo_ring(
            glist,
            center=apex_world,
            radius=0.46,
            count=12,
            color=pal[0],
            emit=1.35,
            brush="liner",
            width=0.075,
            arc_fill=0.62,
            speed=0.28 * (1 if t_num % 2 == 1 else -1),
            body=kit.STROKE_BODY["GOLD_LEAF"],
            rng=rng,
        )


def add_beam_and_pan_details(layers, rng):
    """Adds crisp carved GOLD_LEAF graduation ticks along `beam` and luminous rim trims on `old_pan` & `new_pan`."""
    # Graduated cold-gilt ticks & pointer highlight on `beam` (beam-local coords!)
    for ti in range(-7, 8):
        if ti == 0:
            continue
        tx = ti * 0.42
        tick_h = 0.16 if (abs(ti) % 2 == 0) else 0.10
        for z_face in (0.145, -0.145):
            layers["beam"].append(
                kit.make_stroke(
                    pos=(tx, 0.03, z_face),
                    dir_vec=(0.0, 1.0, 0.0),
                    normal=(0.0, 0.0, 1.0 if z_face > 0 else -1.0),
                    length=tick_h,
                    width=0.055,
                    color="#ffd28a",
                    emit=0.95,
                    unlit=True,
                    brush="liner",
                    pressure=0.85,
                    facing=kit.STROKE_FACING["SURFACE"],
                    body=kit.STROKE_BODY["GOLD_LEAF"],
                    layer_pass=2,
                    lift=0.024,
                    seed=rng.random(),
                )
            )
    # Bright aurora-gilt needle tip on `beam`
    layers["beam"].append(
        kit.make_stroke(
            pos=(0.0, 1.46, 0.0),
            dir_vec=(0.0, 1.0, 0.0),
            normal=(0.0, 0.0, 1.0),
            length=0.26,
            width=0.22,
            color="#ffe8b8",
            emit=1.35,
            unlit=True,
            brush="dot",
            facing=kit.STROKE_FACING["BILLBOARD"],
            body=kit.STROKE_BODY["GOLD_LEAF"],
            seed=rng.random(),
        )
    )

    # Gold-leaf rim rings + bold forged bronze suspension chains on both crucible bowls (pan-local coords!)
    for pan_key, rim_pal, core_col, sd_base in [
        ("old_pan", ["#4ce0b3", "#8cf7db", "#ffd28a"], "#4ce0b3", 9710),
        ("new_pan", ["#ffd28a", "#ffb067", "#ffe8b8"], "#ffd28a", 9740),
    ]:
        # 3 Explicit Forged Bronze Suspension Chains connecting top yoke shackle [0, +PAN_DROP, 0] to pan rim lugs!
        for ci in range(3):
            a = (ci / 3.0) * math.pi * 2.0 + math.pi * 0.16
            chain_pts = [
                (math.cos(a) * 0.08, PAN_DROP - 0.02, math.sin(a) * 0.08),
                (math.cos(a) * 0.58, PAN_DROP * 0.52, math.sin(a) * 0.58),
                (math.cos(a) * 1.10, 0.24, math.sin(a) * 1.10),
            ]
            kit.sample_curve_to_strokes(
                chain_pts,
                layers[pan_key],
                count=18,
                palette=["#d4ad68", "#e8c582", "#b38a4d"],
                brushes=("liner", "flat2"),
                length_scale=1.35,
                width=0.082,
                jitter_radius=0.008,
                facing=kit.STROKE_FACING["RIBBON"],
                emit=0.22,
                unlit=False,
                body=kit.STROKE_BODY["GOLD_LEAF"],
                front_origin=(0.0, 0.0, 0.0),
                front_radius=3.5,
                seed=sd_base + ci * 7,
            )

        # Top suspension shackle ring collar right at the yoke pin [0, PAN_DROP, 0]
        shackle_pts = [
            (math.cos((i / 14.0) * math.pi * 2.0) * 0.18, PAN_DROP - 0.02 + math.sin((i / 14.0) * math.pi * 2.0) * 0.14, 0.0)
            for i in range(14)
        ]
        kit.sample_curve_to_strokes(
            shackle_pts,
            layers[pan_key],
            count=14,
            palette=["#ffd28a", "#d9b06a"],
            brushes=("liner",),
            length_scale=1.32,
            width=0.068,
            jitter_radius=0.004,
            facing=kit.STROKE_FACING["RIBBON"],
            emit=0.35,
            unlit=False,
            closed=True,
            body=kit.STROKE_BODY["GOLD_LEAF"],
            front_origin=(0.0, 0.0, 0.0),
            front_radius=3.5,
            seed=sd_base + 25,
        )

        rim_pts = [
            (math.cos((i / 28.0) * math.pi * 2.0) * 1.18, 0.25, math.sin((i / 28.0) * math.pi * 2.0) * 1.18)
            for i in range(28)
        ]
        kit.sample_curve_to_strokes(
            rim_pts,
            layers[pan_key],
            count=28,
            palette=rim_pal,
            brushes=("liner",),
            length_scale=1.32,
            width=0.072,
            jitter_radius=0.006,
            facing=kit.STROKE_FACING["RIBBON"],
            emit=0.88,
            unlit=True,
            closed=True,
            body=kit.STROKE_BODY["GOLD_LEAF"],
            front_origin=(0.0, 0.0, 0.0),
            front_radius=3.5,
            seed=sd_base + 28,
        )
        # Subtle luminous aura gem core highlight at bowl center
        layers[pan_key].append(
            kit.make_stroke(
                pos=(0.0, 0.42, 0.0),
                dir_vec=(1.0, 0.0, 0.0),
                normal=(0.0, 0.0, 1.0),
                length=0.46,
                width=0.46,
                color=core_col,
                emit=1.22,
                unlit=True,
                brush="dot",
                facing=kit.STROKE_FACING["BILLBOARD"],
                seed=rng.random(),
            )
        )


def _bake_bvh_safe(layers_dict, sanctuary_id: str, **kwargs):
    sig = inspect.signature(kit.bake_bvh_contact_ao_and_shadows)
    params = sig.parameters
    if any(p.kind == inspect.Parameter.VAR_KEYWORD for p in params.values()):
        filtered = kwargs
    else:
        filtered = {k: v for k, v in kwargs.items() if k in params}
    return kit.bake_bvh_contact_ao_and_shadows(layers_dict, sanctuary_id=sanctuary_id, **filtered)


# ---------------------------------------------------------------------------
# MAIN BUILDER ENTRYPOINT
# ---------------------------------------------------------------------------
def build_aya_scene(
    paint_style_id: str = "gold-leaf",
    bake_bvh_ao: bool = True,
    export_json: bool = False,
    save_blend: bool = False,
):
    kit.setup_sanctuary_environment("aya", paint_style_id=paint_style_id, clear_existing=True)
    configure_fast_eevee()
    proxy_col = kit.get_or_create_collection("Guide_Proxies", hide=True)

    rng = random.Random(2026)

    layers = {
        "solid": [],
        "water": [],
        "glow": [],
        "signoff_stone": [],
        "beam": [],
        "old_pan": [],
        "new_pan": [],
        "sweep_stream": [],
        "tier_glow_1": [],
        "tier_glow_2": [],
        "tier_glow_3": [],
        "tier_glow_4": [],
        "tier_glow_5": [],
        "tier_glow_6": [],
    }

    island = build_island_proxies(proxy_col)
    pavilion = build_pavilion_and_sanctum_proxies(proxy_col)
    balance_proxies = build_articulated_balance_proxies(proxy_col)
    bpy.context.view_layer.update()

    # -----------------------------------------------------------------------
    # SAMPLE STATIC ARCHITECTURE & TERRAIN -> `solid` & `water` & `signoff_stone`
    # -----------------------------------------------------------------------
    # 1. Floating Granite Keel + Sub-Spires + Rim Outcrops + Shards
    kit.sample_mesh_to_strokes(
        island["keel"], layers["solid"], count=2450,
        color_fn=nordic_cliff_color_fn, brushes=STONE_BRUSHES, top_brushes=STONE_TOP_BRUSHES,
        length_range=(0.82, 1.55), width_ratio=0.46, flow="strata",
        under=True, top=True, under_scale=1.34, top_scale=0.56, bed_ratio=0.60, top_ratio=0.22,
        recalc_normals=False, crease_angle_deg=35.0,
        front_origin=FRONT_ORIGIN, front_radius=FRONT_RADIUS, seed=2101,
    )
    for idx, sp_obj in enumerate(island["sub_spires"]):
        kit.sample_mesh_to_strokes(
            sp_obj, layers["solid"], count=240,
            color_fn=nordic_cliff_color_fn, brushes=STONE_BRUSHES,
            length_range=(0.68, 1.28), width_ratio=0.48, flow="upward",
            under=True, top=False, under_scale=1.30, bed_ratio=0.58,
            crease_angle_deg=35.0, front_origin=FRONT_ORIGIN, front_radius=FRONT_RADIUS, seed=2120 + idx * 11,
        )
    for idx, oc_obj in enumerate(island["outcrops"]):
        kit.sample_mesh_to_strokes(
            oc_obj, layers["solid"], count=72,
            color_fn=nordic_cliff_color_fn, brushes=STONE_BRUSHES,
            length_range=(0.52, 0.96), width_ratio=0.52, flow="contour",
            under=True, top=False, under_scale=1.28, bed_ratio=0.55,
            crease_angle_deg=35.0, front_origin=FRONT_ORIGIN, front_radius=FRONT_RADIUS, seed=2150 + idx * 7,
        )
    for idx, sh_obj in enumerate(island["keel_shards"]):
        kit.sample_mesh_to_strokes(
            sh_obj, layers["solid"], count=95,
            color_fn=nordic_cliff_color_fn, brushes=STONE_BRUSHES,
            length_range=(0.52, 1.05), width_ratio=0.48, flow="upward",
            under=True, top=False, under_scale=1.28, bed_ratio=0.55,
            crease_angle_deg=35.0, front_origin=FRONT_ORIGIN, front_radius=FRONT_RADIUS, seed=2190 + idx * 9,
        )

    # 2. Cold Nordic Slate/Frost Plateau Terrain (ZERO summer green!)
    kit.sample_mesh_to_strokes(
        island["plateau"], layers["solid"], count=1550,
        color_fn=nordic_plateau_color_fn, brushes=("flat", "flat2", "dab", "knife"), top_brushes=("dab", "dab2", "flat2"),
        length_range=(0.65, 1.25), width_ratio=0.52, flow="contour",
        under=True, top=True, under_scale=1.32, top_scale=0.54, bed_ratio=0.60, top_ratio=0.22,
        recalc_normals=False, crease_angle_deg=35.0,
        front_origin=FRONT_ORIGIN, front_radius=FRONT_RADIUS, seed=2210,
    )

    # 3. Weathered Scandinavian Wooden Deck, Triangular Prow & Semi-Circular Entry Stairs
    #    Skip unseen underside faces AND inner glacial basin cutout so 100% of strokes pack cleanly on visible wood!
    def deck_visible_filter(pos_t, n_t, r):
        if n_t[1] < -0.45:
            return False
        # Skip inner basin recess floor under the water disc
        if n_t[1] > 0.6 and ((pos_t[0] / 5.20) ** 2 + ((pos_t[2] + 0.80) / 4.02) ** 2) < 0.96:
            return False
        return True

    kit.sample_mesh_to_strokes(
        pavilion["timber_deck"], layers["solid"], count=2050,
        color_fn=nordic_deck_color_fn, brushes=TIMBER_BRUSHES, top_brushes=TIMBER_TOP_BRUSHES,
        length_range=(0.48, 0.96), width_ratio=0.52, flow="contour",
        under=True, top=True, under_scale=1.36, top_scale=0.54, bed_ratio=0.72, top_ratio=0.18,
        crease_angle_deg=35.0, solid_shingles=True, filter_fn=deck_visible_filter,
        front_origin=FRONT_ORIGIN, front_radius=FRONT_RADIUS, seed=2240,
    )

    # 4. 3 Concentric Sloped Vertical-Slat Wooden Rings (140+ crisp rhythmic timber battens!)
    kit.sample_mesh_to_strokes(
        pavilion["timber_slats"], layers["solid"], count=2950,
        color_fn=nordic_timber_color_fn, brushes=("flat", "flat2", "knife"),
        length_range=(0.52, 1.18), width_ratio=0.26, flow="upward",
        under=True, top=False, under_scale=1.22, bed_ratio=0.52,
        dir_jitter=0.06, crease_angle_deg=35.0, clamp_creases=True, align_creases=True,
        solid_shingles=True, front_origin=FRONT_ORIGIN, front_radius=FRONT_RADIUS, seed=2280,
    )

    # 5. Continuous Inclined Coping Rails + Rear Curved Cloister Eave + Sverre Fehn Louver Frame
    kit.sample_mesh_to_strokes(
        pavilion["timber_rails"], layers["solid"], count=1550,
        color_fn=nordic_timber_color_fn, brushes=TIMBER_BRUSHES, top_brushes=TIMBER_TOP_BRUSHES,
        length_range=(0.44, 0.92), width_ratio=0.42, flow="contour",
        under=True, top=True, under_scale=1.24, top_scale=0.54, bed_ratio=0.55, top_ratio=0.20,
        dir_jitter=0.10, crease_angle_deg=35.0, clamp_creases=True, align_creases=True,
        solid_shingles=True, front_origin=FRONT_ORIGIN, front_radius=FRONT_RADIUS, seed=2320,
    )

    # 6. Glacial Basin Granite Curb & Central Fulcrum Dais
    kit.sample_mesh_to_strokes(
        pavilion["basin_curb"], layers["solid"], count=620,
        color_fn=dark_slate_stele_color_fn, brushes=STONE_BRUSHES,
        length_range=(0.36, 0.72), width_ratio=0.48, flow="contour",
        under=True, top=False, under_scale=1.24, bed_ratio=0.55,
        crease_angle_deg=35.0, front_origin=FRONT_ORIGIN, front_radius=FRONT_RADIUS, seed=2360,
    )

    # 7. Central Graduated Bronze & Granite Arbiter Fulcrum Pillar
    def fulcrum_color_fn(pos_t, n_t, r):
        if pos_t[1] > 4.35:
            return bronze_gilt_color_fn(pos_t, n_t, r)
        if pos_t[1] < 1.95:
            return dark_slate_stele_color_fn(pos_t, n_t, r)
        return bronze_gilt_color_fn(pos_t, n_t, r)

    kit.sample_mesh_to_strokes(
        pavilion["fulcrum"], layers["solid"], count=640,
        color_fn=fulcrum_color_fn, brushes=METAL_BRUSHES, top_brushes=("dab", "flat2"),
        length_range=(0.24, 0.52), width_ratio=0.48, flow="upward",
        under=True, top=True, under_scale=1.24, top_scale=0.56, bed_ratio=0.60, top_ratio=0.20,
        body=kit.STROKE_BODY["GOLD_LEAF"], crease_angle_deg=35.0, solid_shingles=True,
        front_origin=FRONT_ORIGIN, front_radius=FRONT_RADIUS, seed=2400,
    )

    # 8. 6 Carved Dark Nordic Slate Tier Monoliths (Tier 1 tallest -> Tier 6 shortest)
    for idx, m_obj in enumerate(pavilion["tier_monoliths"]):
        cnt_m = max(145, 235 - idx * 14)
        kit.sample_mesh_to_strokes(
            m_obj, layers["solid"], count=cnt_m,
            color_fn=dark_slate_stele_color_fn, brushes=STONE_BRUSHES, top_brushes=STONE_TOP_BRUSHES,
            length_range=(0.30, 0.62), width_ratio=0.46, flow="upward",
            under=True, top=True, under_scale=1.22, top_scale=0.54, bed_ratio=0.56, top_ratio=0.18,
            dir_jitter=0.08, crease_angle_deg=35.0, solid_shingles=True,
            front_origin=FRONT_ORIGIN, front_radius=FRONT_RADIUS, seed=2440 + idx * 17,
        )

    # 9. Cold Nordic Living Silver-Birch (in louver cutout) + 5 Dark Boreal Conifers
    add_nordic_trees(layers["solid"], rng)

    # 10. Glacial Reflecting Water Basin (`water`)
    kit.sample_mesh_to_strokes(
        pavilion["water_basin"], layers["water"], count=640,
        color_fn=glacial_water_color_fn, brushes=("round2", "flat2", "dab2"),
        length_range=(0.44, 0.86), width_ratio=0.56, flow="contour",
        under=True, top=False, under_scale=1.26, bed_ratio=0.56,
        recalc_normals=False, motion=kit.STROKE_MOTION["SWIRL"], body=kit.STROKE_BODY["WATER"],
        sway=0.14, solid_shingles=True, front_origin=FRONT_ORIGIN, front_radius=FRONT_RADIUS, seed=2510,
    )

    # 11. Human Sign-Off Stone / Architectural Ledger Lectern (`signoff_stone`)
    def signoff_color_fn(pos_t, n_t, r):
        if pos_t[1] > DECK_Y + 1.76:
            return bronze_gilt_color_fn(pos_t, n_t, r)
        return dark_slate_stele_color_fn(pos_t, n_t, r)

    kit.sample_mesh_to_strokes(
        pavilion["signoff_stone"], layers["signoff_stone"], count=420,
        color_fn=signoff_color_fn, brushes=STONE_BRUSHES, top_brushes=("dab", "flat2"),
        length_range=(0.20, 0.42), width_ratio=0.52, flow="contour",
        under=True, top=True, under_scale=1.24, top_scale=0.55, bed_ratio=0.60, top_ratio=0.18,
        crease_angle_deg=35.0, solid_shingles=True,
        front_origin=FRONT_ORIGIN, front_radius=FRONT_RADIUS, seed=2540,
    )
    add_signoff_stone_gold_inlays(layers["signoff_stone"], rng)

    # -----------------------------------------------------------------------
    # SAMPLE ARTICULATED ARBITER BALANCE (`beam`, `old_pan`, `new_pan` IN LOCAL PIVOT COORDS!)
    # -----------------------------------------------------------------------
    kit.sample_mesh_to_strokes(
        balance_proxies["beam"], layers["beam"], count=460,
        color_fn=bronze_gilt_color_fn, brushes=METAL_BRUSHES, top_brushes=("dab", "flat2"),
        length_range=(0.20, 0.40), width_ratio=0.50, flow="contour",
        under=True, top=True, under_scale=1.24, top_scale=0.55, bed_ratio=0.62, top_ratio=0.18,
        body=kit.STROKE_BODY["GOLD_LEAF"], crease_angle_deg=35.0, solid_shingles=True,
        front_origin=(0.0, 0.0, 0.0), front_radius=4.5, seed=2601,
    )

    def old_pan_color_fn(pos_t, n_t, r):
        # Inner emerald-aurora core sphere seated above y = 0.02 inside r < 0.65
        if pos_t[1] > 0.02 and pos_t[1] < 1.05 and math.hypot(pos_t[0], pos_t[2]) < 0.68:
            return r.choice(["#4ce0b3", "#7df2d0", "#38bfa0", "#b0fae5"]), 0.42
        return bronze_gilt_color_fn(pos_t, n_t, r)

    def new_pan_color_fn(pos_t, n_t, r):
        # Inner cold-gilt / amber-copper crystalline prism core
        if pos_t[1] > 0.02 and pos_t[1] < 1.15 and math.hypot(pos_t[0], pos_t[2]) < 0.70:
            return r.choice(["#ffd28a", "#ffb067", "#ffe4b5", "#f09652"]), 0.42
        return bronze_gilt_color_fn(pos_t, n_t, r)

    kit.sample_mesh_to_strokes(
        balance_proxies["old_pan"], layers["old_pan"], count=520,
        color_fn=old_pan_color_fn, brushes=METAL_BRUSHES, top_brushes=("dab", "round2"),
        length_range=(0.18, 0.36), width_ratio=0.56, flow="contour",
        under=True, top=True, under_scale=1.26, top_scale=0.56, bed_ratio=0.64, top_ratio=0.18,
        body=kit.STROKE_BODY["GOLD_LEAF"], crease_angle_deg=35.0, solid_shingles=True,
        front_origin=(0.0, 0.0, 0.0), front_radius=3.8, seed=2620,
    )
    kit.sample_mesh_to_strokes(
        balance_proxies["new_pan"], layers["new_pan"], count=520,
        color_fn=new_pan_color_fn, brushes=METAL_BRUSHES, top_brushes=("dab", "round2"),
        length_range=(0.18, 0.36), width_ratio=0.56, flow="contour",
        under=True, top=True, under_scale=1.26, top_scale=0.56, bed_ratio=0.64, top_ratio=0.18,
        body=kit.STROKE_BODY["GOLD_LEAF"], crease_angle_deg=35.0, solid_shingles=True,
        front_origin=(0.0, 0.0, 0.0), front_radius=3.8, seed=2640,
    )
    add_beam_and_pan_details(layers, rng)

    # -----------------------------------------------------------------------
    # ADD WATER VEIL, AMBIENT GLOW, SWEEP STREAM & TIER 1..6 GLOW LAYERS
    # -----------------------------------------------------------------------
    add_water_veil_and_ambient_glow(
        pavilion["eave_pts"], pavilion["outer_pts"], pavilion["mid_pts"], pavilion["inner_pts"], layers, rng
    )
    add_sweep_stream_layer(layers, rng)
    add_tier_monolith_glow_layers(pavilion["tier_meta"], layers, rng)

    layer_modes = {
        "solid": "opaque",
        "water": "translucent",
        "glow": "additive",
        "signoff_stone": "opaque",
        "beam": "opaque",
        "old_pan": "opaque",
        "new_pan": "opaque",
        "sweep_stream": "additive",
        "tier_glow_1": "additive",
        "tier_glow_2": "additive",
        "tier_glow_3": "additive",
        "tier_glow_4": "additive",
        "tier_glow_5": "additive",
        "tier_glow_6": "additive",
    }

    layer_offsets_3js = {
        "solid": GROUP_OFFSET,
        "water": GROUP_OFFSET,
        "glow": GROUP_OFFSET,
        "signoff_stone": GROUP_OFFSET,
        "beam": BEAM_PIVOT,
        "old_pan": OLD_PAN_PIVOT,
        "new_pan": NEW_PAN_PIVOT,
        "sweep_stream": GROUP_OFFSET,
        "tier_glow_1": GROUP_OFFSET,
        "tier_glow_2": GROUP_OFFSET,
        "tier_glow_3": GROUP_OFFSET,
        "tier_glow_4": GROUP_OFFSET,
        "tier_glow_5": GROUP_OFFSET,
        "tier_glow_6": GROUP_OFFSET,
    }

    # -----------------------------------------------------------------------
    # COORDINATE-GUARDED DUAL-BVH CONTACT AO & DIRECTIONAL SUN VISIBILITY BAKING
    # 1. Static environment (`solid`, `water`, `signoff_stone`) uses world-space `env_proxies`
    #    (strictly excluding local-origin `balance_proxies` so zero phantom shadows fall at origin!)
    #    and passes posed `beam`/`old_pan`/`new_pan` at their exact world pivots via `extra_occluder_layers`.
    # 2. Articulated moving parts (`beam`, `old_pan`, `new_pan`) bake soft local self-AO separately
    #    and clamp `sunVis` gently (`0.55 + 0.45 * sunVis`) so dynamic per-frame rotation shades cleanly!
    # -----------------------------------------------------------------------
    ao_stats = {}
    if bake_bvh_ao:
        env_proxies = (
            [island["plateau"], island["keel"]]
            + island["sub_spires"]
            + island["outcrops"]
            + island["keel_shards"]
            + [
                pavilion["timber_deck"],
                pavilion["timber_slats"],
                pavilion["timber_rails"],
                pavilion["basin_curb"],
                pavilion["fulcrum"],
                pavilion["signoff_stone"],
            ]
            + pavilion["tier_monoliths"]
            + pavilion["tree_proxies"]
        )

        ao_stats["environment"] = _bake_bvh_safe(
            {
                "solid": layers["solid"],
                "water": layers["water"],
                "signoff_stone": layers["signoff_stone"],
            },
            sanctuary_id="aya",
            proxy_objects=env_proxies,
            layer_modes={"solid": "opaque", "water": "translucent", "signoff_stone": "opaque"},
            ao_rays=10,
            ao_radius=4.5,
            sun_rays=5,
            sun_distance=62.0,
            cone_tan=0.036,
            ao_min=0.22,
            emit_skip_threshold=0.12,
            color_grounding=0.14,
            include_stroke_occluders=True,
            extra_occluder_layers={
                "beam": layers["beam"],
                "old_pan": layers["old_pan"],
                "new_pan": layers["new_pan"],
            },
            extra_occluder_offsets_3js={
                "beam": BEAM_PIVOT,
                "old_pan": OLD_PAN_PIVOT,
                "new_pan": NEW_PAN_PIVOT,
            },
        )

        # Gentle local studio self-AO + soft sunVis clamp for articulated kinetic layers
        for part_key in ("beam", "old_pan", "new_pan"):
            ao_stats[part_key] = _bake_bvh_safe(
                {part_key: layers[part_key]},
                sanctuary_id="aya",
                proxy_objects=[balance_proxies[part_key]],
                layer_modes={part_key: "opaque"},
                sun_dir_3js=[-0.28, 0.84, 0.46],
                ao_rays=10,
                ao_radius=1.6,
                sun_rays=5,
                sun_distance=8.0,
                cone_tan=0.055,
                ao_min=0.45,
                emit_skip_threshold=0.12,
                color_grounding=0.10,
                include_stroke_occluders=False,
            )
            for s in layers[part_key]:
                s["sunVis"] = round(0.55 + 0.45 * float(s.get("sunVis", 1.0)), 4)

    total = kit.rebuild_blender_stroke_preview(
        "aya",
        layers,
        layer_modes,
        paint_style_id=paint_style_id,
        group_offset_3js=GROUP_OFFSET,
        layer_offsets_3js=layer_offsets_3js,
    )

    counts_str = ", ".join(f"{k}={len(v)}" for k, v in layers.items())
    print(f"[AYA style={paint_style_id}] total={total} ({counts_str})")

    extra_meta = {
        "groupOffset": list(GROUP_OFFSET),
        "beamPivot": list(BEAM_PIVOT),
        "oldPanPivot": list(OLD_PAN_PIVOT),
        "newPanPivot": list(NEW_PAN_PIVOT),
        "armHalfSpan": ARM_HALF_SPAN,
        "panDrop": PAN_DROP,
        "sweepCrownCenter": list(SWEEP_CROWN_CENTER),
        "signoffStoneAnchor": list(SIGNOFF_STONE_ANCHOR),
        "tierAnchors": pavilion["tier_anchors"],
        "surfaceConformingV2": True,
        "creaseAngleDeg": 35.0,
        "bvhAoStats": ao_stats,
    }

    if export_json:
        kit.export_sanctuary_strokes_json(
            OUT_JSON_PATH,
            sanctuary_id="aya",
            paint_style_id=paint_style_id,
            layers_dict=layers,
            extra_meta=extra_meta,
            blend_save_path=OUT_BLEND_PATH if save_blend else None,
        )
        print(f"[AYA Export] Saved {total} strokes -> {OUT_JSON_PATH}")
        if save_blend:
            print(f"[AYA Export] Saved Blender scene -> {OUT_BLEND_PATH}")

    return layers, layer_modes, extra_meta


if __name__ == "__main__":
    build_aya_scene(
        paint_style_id="gold-leaf",
        bake_bvh_ao=True,
        export_json=True,
        save_blend=True,
    )
