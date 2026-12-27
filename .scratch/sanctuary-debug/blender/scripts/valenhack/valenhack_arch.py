"""
Shared 3D BMesh Architectural Sculpting Toolkit for Sanctuary #5: ValenHack (Port 9880)
Lives in .scratch/sanctuary-debug/blender/scripts/valenhack/valenhack_arch.py

Provides parametric bmesh builders in Three.js coordinates (converted cleanly via kit.t2b_point)
with recalculated outward normals so stroke surface normals and directional sunset lighting
read crisply from every 3D camera angle.
"""

import json
import math
import os
import random
import bmesh
import bpy
from mathutils import Vector

import blender_stroke_kit as kit

# Harmonized architectural center aligning the Sanctuary base with the 20-node valencia.es graph
# (Graph nodes span x: -2.45..+16.54, y: -0.14..+5.57, z: -10.3..-2.9; camera target: [4.2, 1.4, -3.5])
CX = 5.4
CZ = -5.5


def configure_fast_eevee():
    """Switches Blender 9880 out of 4096-sample Cycles into fast EEVEE so 4-angle sheets render in ~2s."""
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

    cycles = getattr(scene, "cycles", None)
    if cycles:
        for attr, val in (("samples", 16), ("preview_samples", 8), ("use_denoising", True)):
            if hasattr(cycles, attr):
                try:
                    setattr(cycles, attr, val)
                except Exception:
                    pass
    print(f"[ValenHack 9880] Render engine: {scene.render.engine} (available={enum_ids})")


def finalize_proxy_mesh(name: str, bm: bmesh.types.BMesh, col, force_upward: bool = False) -> bpy.types.Object:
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
    col.objects.link(obj)
    return obj


def add_swept_prism_beam(
    bm: bmesh.types.BMesh,
    spine_pts_3js: list[tuple[float, float, float]],
    radii_w: list[float],
    radii_h: list[float],
    profile: str = "tri_rib",
):
    """
    Sweeps a 3D architectural structural rib along a 3D curve in Three.js space.
    `tri_rib` produces Calatrava-inspired triangular/diamond limestone ribs with crisp ridges.
    """
    n = len(spine_pts_3js)
    if n < 2:
        return
    pts = [Vector(p) for p in spine_pts_3js]
    world_up = Vector((0.0, 1.0, 0.0))

    if profile == "tri_rib":
        unit_sec = [
            (0.0, 1.0),
            (1.0, 0.12),
            (0.0, -0.78),
            (-1.0, 0.12),
        ]
    else:
        unit_sec = [
            (math.cos(k * math.pi / 4.0), math.sin(k * math.pi / 4.0))
            for k in range(8)
        ]

    m = len(unit_sec)
    rings = []
    for i in range(n):
        if i == 0:
            tan = (pts[1] - pts[0]).normalized()
        elif i == n - 1:
            tan = (pts[-1] - pts[-2]).normalized()
        else:
            tan = (pts[i + 1] - pts[i - 1]).normalized()

        if abs(tan.dot(world_up)) > 0.96:
            ref = Vector((0.0, 0.0, 1.0))
        else:
            ref = world_up
        side = tan.cross(ref).normalized()
        up_local = side.cross(tan).normalized()

        rw = radii_w[min(i, len(radii_w) - 1)]
        rh = radii_h[min(i, len(radii_h) - 1)]

        ring = []
        for ux, uy in unit_sec:
            p3 = pts[i] + side * (ux * rw) + up_local * (uy * rh)
            ring.append(bm.verts.new(kit.t2b_point((p3.x, p3.y, p3.z))))
        rings.append(ring)

    for i in range(n - 1):
        r0, r1 = rings[i], rings[i + 1]
        for k in range(m):
            nk = (k + 1) % m
            bm.faces.new((r0[k], r0[nk], r1[nk], r1[k]))

    bm.faces.new(tuple(reversed(rings[0])))
    bm.faces.new(tuple(rings[-1]))


def add_extruded_ring_tower(
    bm: bmesh.types.BMesh,
    center_xz: tuple[float, float],
    tiers_spec: list[tuple[float, float, float, float]],
    sides: int = 8,
    yaw: float = 0.0,
):
    """
    Builds a stepped polygonal Valencian bastion (Torres de Serranos / Miguelete inspired)
    from `tiers_spec` = [(y_bot, y_top, rx, rz), ...] with bevelled ledges and crenellations.
    """
    cx, cz = center_xz
    for y_bot, y_top, rx, rz in tiers_spec:
        r_bot = []
        r_top = []
        for i in range(sides):
            th = yaw + (i + 0.5) * (math.pi * 2.0 / sides)
            x = cx + rx * math.cos(th)
            z = cz + rz * math.sin(th)
            r_bot.append(bm.verts.new(kit.t2b_point((x, y_bot, z))))
            r_top.append(bm.verts.new(kit.t2b_point((x, y_top, z))))
        for i in range(sides):
            ni = (i + 1) % sides
            bm.faces.new((r_bot[i], r_bot[ni], r_top[ni], r_top[i]))
        bm.faces.new(tuple(r_top))
        bm.faces.new(tuple(reversed(r_bot)))


# ===========================================================================
# STAGE 1 PROXIES: Floating Civic Citadel, Agora Plaza, Turia Terraces & Pool
# ===========================================================================
def build_stage1_citadel_and_plaza(col):
    bm_keel = bmesh.new()
    segs = 52
    rings_spec = [
        (-3.72, 14.8, 10.2, 0.28),
        (-4.35, 15.6, 10.7, 0.45),
        (-5.25, 14.3, 9.7, 0.62),
        (-6.85, 12.2, 8.3, 0.92),
        (-8.90, 8.9, 6.1, 1.02),
        (-11.10, 4.9, 3.5, 0.72),
        (-12.60, 1.9, 1.4, 0.30),
    ]
    ring_verts = []
    for r_idx, (y3, rx, rz, f_amp) in enumerate(rings_spec):
        row = []
        t_norm = r_idx / max(1, len(rings_spec) - 1)
        for i in range(segs):
            th = (i / segs) * math.pi * 2.0
            rib = math.cos(th * 8.0) * 0.58 + math.sin(th * 5.0 + 0.5) * 0.42
            rad_mod = 1.0 + (f_amp / max(2.2, rx)) * rib
            x_asym = (1.15 if math.cos(th) > 0 else 0.35) * (1.0 - t_norm * 0.75)
            x3 = CX + (rx * rad_mod + x_asym) * math.cos(th)
            z3 = CZ + (rz * rad_mod) * math.sin(th)
            y_jit = y3 + math.sin(th * 6.0 + r_idx * 1.2) * 0.14 * (1.0 - 0.5 * t_norm)
            row.append(bm_keel.verts.new(kit.t2b_point((x3, y_jit, z3))))
        ring_verts.append(row)

    for r_idx in range(len(ring_verts) - 1):
        r0, r1 = ring_verts[r_idx], ring_verts[r_idx + 1]
        for i in range(segs):
            ni = (i + 1) % segs
            bm_keel.faces.new((r0[i], r0[ni], r1[ni], r1[i]))

    apex = bm_keel.verts.new(kit.t2b_point((CX + 0.25, -13.45, CZ - 0.15)))
    for i in range(segs):
        ni = (i + 1) % segs
        bm_keel.faces.new((ring_verts[-1][i], ring_verts[-1][ni], apex))
    keel_obj = finalize_proxy_mesh("Proxy_Citadel_Keel", bm_keel, col)

    bm_plaza = bmesh.new()
    rad_fracs = [0.18, 0.38, 0.62, 0.84, 1.0]
    c_vert = bm_plaza.verts.new(kit.t2b_point((CX, -3.86, CZ)))
    p_rings = []
    for f_idx, frac in enumerate(rad_fracs):
        row = []
        for i in range(segs):
            th = (i / segs) * math.pi * 2.0
            x_asym = (1.15 if math.cos(th) > 0 else 0.35) * frac
            rx = 14.6 * frac + x_asym
            rz = 10.0 * frac
            y3 = -3.88 if f_idx == 0 else -3.76
            row.append(bm_plaza.verts.new(kit.t2b_point((CX + rx * math.cos(th), y3, CZ + rz * math.sin(th)))))
        p_rings.append(row)

    for i in range(segs):
        ni = (i + 1) % segs
        bm_plaza.faces.new((c_vert, p_rings[0][i], p_rings[0][ni]))
    for r_idx in range(len(p_rings) - 1):
        r0, r1 = p_rings[r_idx], p_rings[r_idx + 1]
        for i in range(segs):
            ni = (i + 1) % segs
            bm_plaza.faces.new((r0[i], r1[i], r1[ni], r0[ni]))
    plaza_obj = finalize_proxy_mesh("Proxy_Agora_Plaza", bm_plaza, col, force_upward=True)

    bm_terr = bmesh.new()
    arc_segs = 42
    th_start = math.pi * 0.86
    th_end = math.pi * 2.14
    tiers = [
        (10.5, 7.1, 12.0, 8.2, -3.76, -3.16),
        (12.0, 8.2, 13.5, 9.2, -3.16, -2.54),
        (13.5, 9.2, 15.0, 10.2, -2.54, -1.92),
    ]
    for irx, irz, orx, orz, yb, yt in tiers:
        bi, ti, to, bo = [], [], [], []
        for i in range(arc_segs + 1):
            u = i / arc_segs
            th = th_start + u * (th_end - th_start)
            taper = math.sin(u * math.pi) ** 0.32
            yc = yb + (yt - yb) * (0.35 + 0.65 * taper)
            xa = 1.15 if math.cos(th) > 0 else 0.35
            xi, zi = CX + (irx + xa) * math.cos(th), CZ + irz * math.sin(th)
            xo, zo = CX + (orx + xa) * math.cos(th), CZ + orz * math.sin(th)
            bi.append(bm_terr.verts.new(kit.t2b_point((xi, yb, zi))))
            ti.append(bm_terr.verts.new(kit.t2b_point((xi, yc, zi))))
            to.append(bm_terr.verts.new(kit.t2b_point((xo, yc, zo))))
            bo.append(bm_terr.verts.new(kit.t2b_point((xo, yb, zo))))
        for i in range(arc_segs):
            bm_terr.faces.new((bi[i], bi[i + 1], ti[i + 1], ti[i]))
            bm_terr.faces.new((ti[i], ti[i + 1], to[i + 1], to[i]))
            bm_terr.faces.new((to[i], to[i + 1], bo[i + 1], bo[i]))
        bm_terr.faces.new((bi[0], ti[0], to[0], bo[0]))
        bm_terr.faces.new((bo[-1], to[-1], ti[-1], bi[-1]))
    terraces_obj = finalize_proxy_mesh("Proxy_Turia_Terraces", bm_terr, col)

    bm_water = bmesh.new()
    bm_curb = bmesh.new()
    pool_segs = 24
    pool_rx, pool_rz = 3.9, 2.85
    pool_cz = CZ + 0.35
    half_w = 1.12
    curb_w = 0.32

    def _canal_center_z(x3: float) -> float:
        u = max(0.0, min(1.0, (x3 + 7.2) / 25.4))
        return pool_cz + math.sin((u - 0.5) * math.pi) * -1.15 + (1.0 - math.sin(u * math.pi)) * 1.45

    p_ctr = bm_water.verts.new(kit.t2b_point((CX, -3.66, pool_cz)))
    p_ring = []
    c_ib, c_it, c_ot, c_ob = [], [], [], []
    pool_pts = []
    for i in range(pool_segs):
        th = (i / pool_segs) * math.pi * 2.0
        px, pz = CX + pool_rx * math.cos(th), pool_cz + pool_rz * math.sin(th)
        ox, oz = CX + (pool_rx + 0.45) * math.cos(th), pool_cz + (pool_rz + 0.45) * math.sin(th)
        pool_pts.append((px, pz))
        p_ring.append(bm_water.verts.new(kit.t2b_point((px, -3.66, pz))))
        c_ib.append(bm_curb.verts.new(kit.t2b_point((px, -3.76, pz))))
        c_it.append(bm_curb.verts.new(kit.t2b_point((px, -3.50, pz))))
        c_ot.append(bm_curb.verts.new(kit.t2b_point((ox, -3.50, oz))))
        c_ob.append(bm_curb.verts.new(kit.t2b_point((ox, -3.76, oz))))
    for i in range(pool_segs):
        ni = (i + 1) % pool_segs
        bm_water.faces.new((p_ctr, p_ring[i], p_ring[ni]))
        # Open the pool curb cleanly where the left & right canal channels join the central basin
        mx = 0.5 * (pool_pts[i][0] + pool_pts[ni][0])
        mz = 0.5 * (pool_pts[i][1] + pool_pts[ni][1])
        if abs(mx - CX) > 2.2 and abs(mz - _canal_center_z(mx)) < half_w * 0.96:
            continue
        bm_curb.faces.new((c_ib[i], c_ib[ni], c_it[ni], c_it[i]))
        bm_curb.faces.new((c_it[i], c_it[ni], c_ot[ni], c_ot[i]))
        bm_curb.faces.new((c_ot[i], c_ot[ni], c_ob[ni], c_ob[i]))

    canal_steps = 36
    wl, wr = [], []
    for s_sign in (-1.0, 1.0):
        cbi, cti, cto, cbo = [], [], [], []
        c_pts = []
        for i in range(canal_steps + 1):
            u = i / canal_steps
            x3 = -7.2 + u * 25.4
            zc = _canal_center_z(x3)
            dz = -math.cos((u - 0.5) * math.pi) * (math.pi / 25.4) * 1.15
            nl = math.hypot(dz, 1.0)
            nx, nz = -dz / nl, 1.0 / nl
            if s_sign < 0:
                wl.append(bm_water.verts.new(kit.t2b_point((x3 - nx * half_w, -3.67, zc - nz * half_w))))
                wr.append(bm_water.verts.new(kit.t2b_point((x3 + nx * half_w, -3.67, zc + nz * half_w))))
            xi, zi = x3 + nx * (s_sign * half_w), zc + nz * (s_sign * half_w)
            xo, zo = x3 + nx * (s_sign * (half_w + curb_w)), zc + nz * (s_sign * (half_w + curb_w))
            c_pts.append((0.5 * (xi + xo), 0.5 * (zi + zo)))
            cbi.append(bm_curb.verts.new(kit.t2b_point((xi, -3.76, zi))))
            cti.append(bm_curb.verts.new(kit.t2b_point((xi, -3.52, zi))))
            cto.append(bm_curb.verts.new(kit.t2b_point((xo, -3.52, zo))))
            cbo.append(bm_curb.verts.new(kit.t2b_point((xo, -3.76, zo))))
        for i in range(canal_steps):
            # Stop canal curbs cleanly at the central elliptical basin rim
            mx = 0.5 * (c_pts[i][0] + c_pts[i + 1][0])
            mz = 0.5 * (c_pts[i][1] + c_pts[i + 1][1])
            ell = ((mx - CX) / (pool_rx + 0.12)) ** 2 + ((mz - pool_cz) / (pool_rz + 0.12)) ** 2
            if ell < 1.0:
                continue
            bm_curb.faces.new((cbi[i], cbi[i + 1], cti[i + 1], cti[i]))
            bm_curb.faces.new((cti[i], cti[i + 1], cto[i + 1], cto[i]))
            bm_curb.faces.new((cto[i], cto[i + 1], cbo[i + 1], cbo[i]))
    for i in range(canal_steps):
        bm_water.faces.new((wl[i], wl[i + 1], wr[i + 1], wr[i]))

    water_obj = finalize_proxy_mesh("Proxy_Turia_Basin", bm_water, col, force_upward=True)
    curb_obj = finalize_proxy_mesh("Proxy_Water_Curb", bm_curb, col)
    return {
        "keel": keel_obj,
        "plaza": plaza_obj,
        "terraces": terraces_obj,
        "water": water_obj,
        "curb": curb_obj,
    }


# ===========================================================================
# STAGE 2 PROXIES: Calatrava Structural Ribs, Serranos Bastions & Bat Finial
# ===========================================================================
def build_stage2_valencian_landmarks(col):
    bm_ribs = bmesh.new()

    arch_steps = 34
    main_pts, main_rw, main_rh = [], [], []
    apex_x, apex_y, apex_z = CX + 0.3, 9.45, -15.9
    for i in range(arch_steps + 1):
        u = i / arch_steps
        s = u * 2.0 - 1.0
        x = CX + 0.3 + s * 13.4
        pointed = 1.0 - (abs(s) ** 1.45)
        y = -3.4 + pointed * (apex_y - (-3.4))
        z = -11.5 - pointed * 4.4
        taper = 0.42 + 0.65 * (abs(s) ** 1.2)
        main_pts.append((x, y, z))
        main_rw.append(0.76 * taper)
        main_rh.append(0.96 * taper)
    add_swept_prism_beam(bm_ribs, main_pts, main_rw, main_rh, profile="tri_rib")

    sec_pts, sec_rw, sec_rh = [], [], []
    for i in range(arch_steps + 1):
        u = i / arch_steps
        s = u * 2.0 - 1.0
        x = CX + 0.3 + s * 11.8
        pointed = 1.0 - (abs(s) ** 1.52)
        y = -3.1 + pointed * (7.75 - (-3.1))
        z = -10.8 - pointed * 3.8
        taper = 0.36 + 0.54 * (abs(s) ** 1.2)
        sec_pts.append((x, y, z))
        sec_rw.append(0.54 * taper)
        sec_rh.append(0.68 * taper)
    add_swept_prism_beam(bm_ribs, sec_pts, sec_rw, sec_rh, profile="tri_rib")

    for k in range(3, arch_steps - 2, 3):
        p0 = main_pts[k]
        p1 = sec_pts[k]
        add_swept_prism_beam(bm_ribs, [p0, p1], [0.22, 0.20], [0.24, 0.22], profile="oct")

    for side in (-1.0, 1.0):
        w_pts, w_rw, w_rh = [], [], []
        base_x = CX + 0.3 + side * 14.0
        for i in range(18):
            u = i / 17.0
            ang = u * 1.15
            x = base_x + side * math.sin(ang) * 2.0
            y = -3.2 + math.sin(u * math.pi * 0.78) * 5.2
            z = -11.4 + u * 6.0
            tp = 0.38 + 0.58 * (1.0 - u * 0.65)
            w_pts.append((x, y, z))
            w_rw.append(0.56 * tp)
            w_rh.append(0.72 * tp)
        add_swept_prism_beam(bm_ribs, w_pts, w_rw, w_rh, profile="tri_rib")

    ribs_obj = finalize_proxy_mesh("Proxy_Valencian_Ribs", bm_ribs, col)

    bm_towers = bmesh.new()
    lx, lz = -7.1, -1.9
    add_extruded_ring_tower(
        bm_towers,
        (lx, lz),
        [
            (-4.20, -1.80, 2.35, 2.15),
            (-1.80, 1.45, 1.92, 1.78),
            (1.45, 2.25, 2.16, 2.00),
            (2.25, 3.65, 1.75, 1.65),
        ],
        sides=8,
        yaw=0.22,
    )
    for m_i in range(8):
        th = 0.22 + m_i * (math.pi * 2.0 / 8.0)
        mx, mz = lx + 1.88 * math.cos(th), lz + 1.74 * math.sin(th)
        add_extruded_ring_tower(bm_towers, (mx, mz), [(2.25, 3.05, 0.34, 0.34)], sides=4, yaw=th)

    rx_b, rz_b = 18.1, -4.5
    add_extruded_ring_tower(
        bm_towers,
        (rx_b, rz_b),
        [
            (-4.20, -1.50, 2.50, 2.25),
            (-1.50, 2.10, 2.05, 1.88),
            (2.10, 2.95, 2.32, 2.12),
            (2.95, 4.55, 1.85, 1.72),
        ],
        sides=8,
        yaw=-0.24,
    )
    for m_i in range(8):
        th = -0.24 + m_i * (math.pi * 2.0 / 8.0)
        mx, mz = rx_b + 2.02 * math.cos(th), rz_b + 1.84 * math.sin(th)
        add_extruded_ring_tower(bm_towers, (mx, mz), [(2.95, 3.82, 0.36, 0.36)], sides=4, yaw=th)

    add_extruded_ring_tower(
        bm_towers,
        (CX, CZ + 0.35),
        [
            (-3.75, -3.22, 1.35, 1.15),
            (-3.22, -2.55, 0.82, 0.72),
        ],
        sides=8,
        yaw=0.0,
    )

    towers_obj = finalize_proxy_mesh("Proxy_Serranos_Bastions", bm_towers, col)

    bm_bat = bmesh.new()
    bx, by, bz = apex_x, apex_y + 0.85, apex_z + 0.15
    add_extruded_ring_tower(
        bm_bat,
        (bx, bz),
        [
            (apex_y - 0.15, by - 0.25, 0.48, 0.36),
            (by - 0.25, by + 0.65, 0.72, 0.42),
            (by + 0.65, by + 1.35, 0.32, 0.26),
        ],
        sides=6,
        yaw=0.0,
    )
    for side in (-1.0, 1.0):
        wing_upper = [
            (bx + side * 0.45, by + 0.32, bz),
            (bx + side * 1.45, by + 1.05, bz + 0.18),
            (bx + side * 2.75, by + 1.55, bz + 0.42),
            (bx + side * 3.85, by + 1.12, bz + 0.68),
        ]
        add_swept_prism_beam(bm_bat, wing_upper, [0.34, 0.44, 0.36, 0.16], [0.28, 0.38, 0.28, 0.12], profile="tri_rib")
        wing_lower = [
            (bx + side * 0.45, by - 0.05, bz),
            (bx + side * 1.55, by + 0.38, bz + 0.16),
            (bx + side * 2.65, by + 0.72, bz + 0.38),
        ]
        add_swept_prism_beam(bm_bat, wing_lower, [0.24, 0.30, 0.14], [0.20, 0.24, 0.12], profile="tri_rib")
        ear_pts = [
            (bx + side * 0.22, by + 0.95, bz + 0.05),
            (bx + side * 0.42, by + 1.68, bz + 0.12),
        ]
        add_swept_prism_beam(bm_bat, ear_pts, [0.16, 0.05], [0.16, 0.05], profile="tri_rib")

    bat_finial_obj = finalize_proxy_mesh("Proxy_Bat_Crest_Finial", bm_bat, col)

    return {
        "ribs": ribs_obj,
        "towers": towers_obj,
        "bat_finial": bat_finial_obj,
        "apex": (bx, by + 0.35, bz),
        "left_bastion": (lx, lz),
        "right_bastion": (rx_b, rz_b),
    }


def load_baseline_graph_layers(blender_dir: str):
    with open(os.path.join(blender_dir, "baseline/valenhack.json"), "r", encoding="utf-8") as f:
        base_data = json.load(f)
    graph_off = tuple(base_data.get("graphOffset", [6.2, 2.1, -6.5]))
    g_layers = {}
    g_modes = {}
    g_offsets = {}
    for lname, strokes in base_data.get("layers", {}).items():
        if lname.startswith("graph_"):
            g_layers[lname] = strokes
            is_add = any(k in lname.lower() for k in ("additive", "halo", "edge", "tether"))
            g_modes[lname] = "additive" if is_add else "opaque"
            g_offsets[lname] = graph_off
    return g_layers, g_modes, g_offsets
