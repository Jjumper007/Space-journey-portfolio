"""
ValenHack Sanctuary — Surface-Conforming Re-Bake Builder (Ticket 01)
Mediterranean Floating Civic Citadel, Turia Agora Amphitheater, Reflecting Canal,
Calatrava Structural Pointed Arch Ribs, Twin Torres de Serranos Bastions,
Valencian Rat Penat Heraldic Bat Crest Finial, & Twilight Mediterranean Framing Beacons.
Paint Style: swirl (Sorolla/Van Gogh Mediterranean sunset energy & flowing water/sky rhythm)
"""

import importlib
import inspect
import math
import os
import random
import sys
import bpy

REPO_ROOT = "/home/juan/Desktop/Programacion/Proyectos/Portfolio/paintbrushrework"
BLENDER_DIR = os.path.join(REPO_ROOT, ".scratch/sanctuary-debug/blender")
SCRIPTS_DIR = os.path.join(BLENDER_DIR, "scripts/valenhack")
OUT_JSON_PATH = os.path.join(REPO_ROOT, ".scratch/sanctuary-debug/sanctuaries/valenhack/strokes.json")
OUT_BLEND_PATH = os.path.join(BLENDER_DIR, "scenes/valenhack.blend")

for p in (BLENDER_DIR, SCRIPTS_DIR):
    if p not in sys.path:
        sys.path.insert(0, p)

import blender_stroke_kit as kit
import valenhack_arch as arch
importlib.reload(kit)
importlib.reload(arch)

CX, CZ = arch.CX, arch.CZ
FRONT_ORIGIN = (CX, -1.8, CZ)
FRONT_RADIUS = 27.0


def citadel_keel_color(pos, nrm, rng):
    y = pos[1]
    sun_dot = max(0.0, -0.36 * nrm[0] + 0.68 * nrm[1] - 0.64 * nrm[2])
    front_warm = max(0.0, 0.20 * nrm[0] + 0.30 * nrm[1] + 0.85 * nrm[2])
    if y > -4.60:
        cols = ["#ffe0c4", "#f5cba8", "#e8ba96", "#dba884"] if (sun_dot > 0.20 or front_warm > 0.35) else ["#c28f72", "#a06d58", "#d6a686"]
        return rng.choice(cols), 0.05
    elif y > -7.25:
        cols = ["#ff6c45", "#e85836", "#d24d30", "#f5855c"] if (sun_dot > 0.16 or front_warm > 0.35) else ["#9e3a2b", "#7c2a24", "#b54430"]
        return rng.choice(cols), 0.04
    elif y > -10.10:
        cols = ["#7d363c", "#632b38", "#8e4038", "#4e2e3d"]
        return rng.choice(cols), 0.02
    else:
        cols = ["#3f2b3d", "#4d3247", "#352336", "#59384a"]
        return rng.choice(cols), 0.01


def plaza_floor_color(pos, nrm, rng):
    dx = pos[0] - CX
    dz = pos[2] - (CZ + 0.35)
    r = math.hypot(dx * 0.74, dz)
    band = int(r * 0.85) % 3
    if band == 0:
        return rng.choice(["#ffdec2", "#f0c7a8", "#e6ba98"]), 0.06
    elif band == 1:
        return rng.choice(["#dfa988", "#ce9576", "#e6ba98"]), 0.04
    else:
        return rng.choice(["#bd8264", "#99604d", "#da9f7e"]), 0.03


def terrace_color(pos, nrm, rng):
    if nrm[1] > 0.60:
        return rng.choice(["#ffe8d4", "#ffdbc0", "#ecc1a0"]), 0.07
    return rng.choice(["#ff643e", "#e05032", "#bd3e28", "#963126"]), 0.05


def curb_color(pos, nrm, rng):
    if nrm[1] > 0.56:
        return rng.choice(["#fff3e6", "#ffe8d4", "#ffd9bc"]), 0.08
    return rng.choice(["#dfa282", "#c28062", "#ff7f56"]), 0.05


def water_color(pos, nrm, rng):
    if rng.random() < 0.34:
        return rng.choice(["#ffaa76", "#ffe2c6", "#ff784c", "#78c8eb"]), 0.40
    return rng.choice(["#25486e", "#34628f", "#455c82", "#595478"]), 0.22


def calatrava_rib_color(pos, nrm, rng):
    """Gleaming sunlit ivory-trencadis limestone ribs (Ciudad de las Artes) catching sunset peach & gold."""
    nx, ny, nz = nrm
    warm_catch = max(0.0, -0.35 * nx + 0.62 * ny + 0.68 * nz)
    if warm_catch > 0.42:
        return rng.choice(["#fff4e8", "#ffe6cf", "#ffd5b5", "#fff9f2"]), 0.08
    if ny > 0.15:
        return rng.choice(["#f0ccb0", "#e2b596", "#ffdcc2"]), 0.06
    return rng.choice(["#b57e68", "#966358", "#c78e74"]), 0.03


def bastion_stone_color(pos, nrm, rng):
    """Warm Valencian golden-ochre sandstone (Torres de Serranos) with terracotta shadow alcoves."""
    nx, ny, nz = nrm
    y = pos[1]
    if ny > 0.62:
        return rng.choice(["#ffe8d2", "#f5cfa8", "#ffd8b8"]), 0.07
    if nz > 0.32 or nx < -0.25:
        if y > 1.5:
            return rng.choice(["#f2be94", "#e6ab7e", "#ffd3ad"]), 0.06
        return rng.choice(["#db986c", "#c9835b", "#e8a87b"]), 0.05
    return rng.choice(["#8a4c42", "#703c39", "#9c594a", "#5c3336"]), 0.02


def bat_finial_color(pos, nrm, rng):
    """Luminous gilded-bronze & vermilion-gold Rat Penat Valencian Crest crowning the arch apex."""
    if nrm[1] > 0.30 or nrm[2] > 0.40:
        return rng.choice(["#ffd67c", "#ffba58", "#ffe9ad", "#ff844b"]), 0.46
    return rng.choice(["#d96c38", "#b84e28", "#e88a48"]), 0.24


def add_mediterranean_cypress_and_lights(opaque_strokes, additive_strokes, stage2, rng):
    """
    Adds 4 sculpted Mediterranean cypress accents tucked neatly beside the outer bastions
    (well outside the 20-node graph) + warm sunset bastion lanterns + subtle heraldic apex halo.
    """
    # 1. Flanking Bastion Torch / Beacon Crowns on the Serranos Towers
    lx, lz = stage2["left_bastion"]
    rx_b, rz_b = stage2["right_bastion"]
    for bx, by_top, bz in [(lx, 4.15, lz), (rx_b, 5.05, rz_b)]:
        additive_strokes.append(
            kit.make_stroke(
                pos=(bx, by_top, bz),
                dir_vec=(0.0, 1.0, 0.0),
                normal=(0.0, 0.0, 1.0),
                length=1.10,
                width=1.10,
                color="#ffc278",
                emit=1.45,
                unlit=True,
                brush="dot",
                facing=kit.STROKE_FACING["BILLBOARD"],
                body=kit.STROKE_BODY["GOLD_LEAF"],
                seed=rng.random(),
            )
        )
        kit.add_halo_ring(
            additive_strokes,
            center=(bx, by_top, bz),
            radius=1.15,
            count=12,
            color="#ff8c52",
            emit=1.05,
            brush="liner",
            width=0.13,
            arc_fill=0.58,
            speed=0.22,
            body=kit.STROKE_BODY["GOLD_LEAF"],
            rng=rng,
        )

    # 2. Radiant Sunset Civic Halo framing behind the Calatrava Arch & Rat Penat Crest
    apex = stage2["apex"]
    kit.add_halo_ring(
        additive_strokes,
        center=(apex[0], apex[1] + 0.15, apex[2] - 0.8),
        radius=4.6,
        count=28,
        color="#ffaa62",
        emit=0.98,
        brush="liner",
        width=0.16,
        arc_fill=0.62,
        speed=0.14,
        body=kit.STROKE_BODY["GOLD_LEAF"],
        rng=rng,
    )
    kit.add_halo_ring(
        additive_strokes,
        center=(apex[0], apex[1] + 0.15, apex[2] - 1.2),
        radius=6.2,
        count=34,
        color="#ff6a42",
        emit=0.72,
        brush="liner",
        width=0.13,
        arc_fill=0.52,
        speed=-0.10,
        body=kit.STROKE_BODY["GOLD_LEAF"],
        rng=rng,
    )

    # 3. 4 Finer Sculpted Mediterranean Cypress Trees tucked behind outer bastions
    cypress_specs = [
        (-8.6, -3.55, -5.8, 4.4),
        (-6.8, -3.55, -7.8, 3.8),
        (19.2, -3.55, -7.8, 4.6),
        (17.2, -3.55, -9.6, 3.9),
    ]
    for ci, (cx, cy, cz, ch) in enumerate(cypress_specs):
        r_c = random.Random(9100 + ci * 31)
        # Grounded cypress trunk base
        kit.sample_curve_to_strokes(
            [(cx, cy - 0.08, cz), (cx, cy + 0.72, cz)],
            opaque_strokes,
            count=6,
            palette=["#543c32", "#66483b", "#3f2c26"],
            brushes=("flat2", "knife"),
            length_scale=1.25,
            width=0.14,
            jitter_radius=0.04,
            facing=kit.STROKE_FACING["RIBBON"],
            front_origin=FRONT_ORIGIN,
            front_radius=FRONT_RADIUS,
            seed=9300 + ci * 13,
        )
        # Lush fine upright tapered foliage strokes (108 per cypress)
        n_fol = 108
        for k in range(n_fol):
            f = k / float(n_fol - 1)
            y = cy + 0.35 + f * ch
            rad = (math.sin(f * math.pi) ** 0.72) * 0.74 * (1.0 - 0.28 * f)
            ang = k * 2.39996323
            r_mul = r_c.uniform(0.55, 1.02)
            px = cx + math.cos(ang) * rad * r_mul
            pz = cz + math.sin(ang) * rad * r_mul
            lit_side = (-0.36 * math.cos(ang) - 0.64 * math.sin(ang)) > -0.10
            if lit_side:
                col = r_c.choice(["#4b6e46", "#61824d", "#36563d", "#789254"])
            else:
                col = r_c.choice(["#253d32", "#345240", "#1d3129", "#2b4638"])
            opaque_strokes.append(
                kit.make_stroke(
                    pos=(px, y, pz),
                    dir_vec=(math.cos(ang) * 0.16, 1.0, math.sin(ang) * 0.16),
                    normal=(math.cos(ang), 0.25, math.sin(ang)),
                    length=r_c.uniform(0.34, 0.62),
                    width=r_c.uniform(0.14, 0.24),
                    color=col,
                    brush="dab" if k % 3 != 0 else "blade",
                    facing=kit.STROKE_FACING["RIBBON"],
                    motion=kit.STROKE_MOTION["WIND"],
                    body=kit.STROKE_BODY["FOLIAGE"],
                    sway=0.30,
                    delay=kit.front_at((px, y, pz), r_c.random(), FRONT_ORIGIN, FRONT_RADIUS),
                    seed=r_c.random(),
                )
            )

    # 4. Crisp Luminous Gold Trim along the Central Octagonal Civic Basin
    kit.add_halo_ring(
        additive_strokes,
        center=(CX, -3.45, CZ + 0.35),
        radius=2.3,
        count=18,
        color="#ffdec0",
        emit=0.78,
        brush="liner",
        width=0.14,
        arc_fill=0.60,
        speed=0.16,
        body=kit.STROKE_BODY["GOLD_LEAF"],
        rng=rng,
    )

    # 5. Subtle Warm Mediterranean Twilight Fireflies around the perimeter bastions & arch (outside graph box)
    for _ in range(38):
        ang = rng.uniform(0.0, math.pi * 2.0)
        rad = rng.uniform(13.2, 16.5)
        fx = CX + math.cos(ang) * rad
        fz = CZ + math.sin(ang) * (rad * 0.72)
        fy = rng.uniform(-1.5, 8.8)
        additive_strokes.append(
            kit.make_stroke(
                pos=(fx, fy, fz),
                dir_vec=(0.0, 1.0, 0.0),
                normal=(0.0, 0.0, 1.0),
                length=rng.uniform(0.18, 0.32),
                width=rng.uniform(0.14, 0.26),
                color=rng.choice(["#ffd69a", "#ff8d54", "#fff0db"]),
                emit=1.18,
                unlit=True,
                brush="dot",
                facing=kit.STROKE_FACING["BILLBOARD"],
                motion=kit.STROKE_MOTION["SWIRL"],
                body=kit.STROKE_BODY["GOLD_LEAF"],
                sway=0.30,
                delay=0.55,
                seed=rng.random(),
            )
        )


def _bake_bvh_safe(layers_dict, sanctuary_id: str, **kwargs):
    """Calls kit.bake_bvh_contact_ao_and_shadows passing only kwargs supported by its live signature."""
    sig = inspect.signature(kit.bake_bvh_contact_ao_and_shadows)
    params = sig.parameters
    if any(p.kind == inspect.Parameter.VAR_KEYWORD for p in params.values()):
        filtered = kwargs
    else:
        filtered = {k: v for k, v in kwargs.items() if k in params}
    return kit.bake_bvh_contact_ao_and_shadows(layers_dict, sanctuary_id=sanctuary_id, **filtered)


def build_valenhack_scene(
    paint_style_id: str = "swirl",
    include_graph_preview: bool = False,
    bake_bvh_ao: bool = True,
    export_json: bool = False,
    save_blend: bool = False,
):
    kit.setup_sanctuary_environment("valenhack", paint_style_id=paint_style_id, clear_existing=True)
    arch.configure_fast_eevee()
    proxy_col = kit.get_or_create_collection("Guide_Proxies", hide=True)

    stage1 = arch.build_stage1_citadel_and_plaza(proxy_col)
    stage2 = arch.build_stage2_valencian_landmarks(proxy_col)
    bpy.context.view_layer.update()

    rng = random.Random(7701)
    opaque_strokes = []
    translucent_strokes = []
    additive_strokes = []

    # --- STAGE 1: Floating Citadel Keel, Agora Plaza, Turia Amphitheater & Reflecting Canal ---
    # Finer (~2.0-2.5x smaller) surface-conforming shingles targeting ~35k-38k total strokes
    kit.sample_mesh_to_strokes(
        stage1["keel"],
        opaque_strokes,
        count=3600,
        color_fn=citadel_keel_color,
        brushes=("knife", "flat2", "flat", "round2"),
        length_range=(0.56, 1.05),
        width_ratio=0.50,
        flow="strata",
        under=True,
        top=True,
        under_scale=1.36,
        top_scale=0.56,
        bed_ratio=0.65,
        top_ratio=0.30,
        lift=0.0,
        dir_jitter=0.20,
        front_origin=FRONT_ORIGIN,
        front_radius=FRONT_RADIUS,
        seed=1101,
    )

    def plaza_outside_water(pos, nrm, r):
        dx = (pos[0] - CX) / 3.85
        dz = (pos[2] - (CZ + 0.35)) / 2.80
        if dx * dx + dz * dz < 1.0:
            return False
        u = max(0.0, min(1.0, (pos[0] + 7.2) / 25.4))
        zc = (CZ + 0.35) + math.sin((u - 0.5) * math.pi) * -1.15 + (1.0 - math.sin(u * math.pi)) * 1.45
        if -7.4 <= pos[0] <= 18.4 and abs(pos[2] - zc) < 1.08:
            return False
        return True

    kit.sample_mesh_to_strokes(
        stage1["plaza"],
        opaque_strokes,
        count=2600,
        color_fn=plaza_floor_color,
        brushes=("flat", "flat2", "dab", "round2"),
        length_range=(0.44, 0.84),
        width_ratio=0.54,
        flow="contour",
        under=True,
        top=True,
        under_scale=1.34,
        top_scale=0.55,
        bed_ratio=0.65,
        top_ratio=0.28,
        lift=0.0,
        dir_jitter=0.18,
        recalc_normals=False,
        front_origin=FRONT_ORIGIN,
        front_radius=FRONT_RADIUS,
        seed=1202,
        filter_fn=plaza_outside_water,
    )

    kit.sample_mesh_to_strokes(
        stage1["terraces"],
        opaque_strokes,
        count=2500,
        color_fn=terrace_color,
        brushes=("knife", "flat", "flat2", "dab"),
        length_range=(0.38, 0.72),
        width_ratio=0.48,
        flow="contour",
        under=True,
        top=True,
        under_scale=1.28,
        top_scale=0.54,
        bed_ratio=0.65,
        top_ratio=0.30,
        lift=0.0,
        dir_jitter=0.16,
        front_origin=FRONT_ORIGIN,
        front_radius=FRONT_RADIUS,
        seed=1303,
    )

    kit.sample_mesh_to_strokes(
        stage1["curb"],
        opaque_strokes,
        count=1600,
        color_fn=curb_color,
        brushes=("knife", "flat", "flat2"),
        length_range=(0.24, 0.46),
        width_ratio=0.48,
        flow="contour",
        under=True,
        top=True,
        under_scale=1.20,
        top_scale=0.54,
        bed_ratio=0.60,
        top_ratio=0.28,
        lift=0.0,
        dir_jitter=0.12,
        front_origin=FRONT_ORIGIN,
        front_radius=FRONT_RADIUS,
        seed=1404,
    )

    kit.sample_mesh_to_strokes(
        stage1["water"],
        translucent_strokes,
        count=1350,
        color_fn=water_color,
        brushes=("wash", "round2", "flat2"),
        length_range=(0.40, 0.78),
        width_ratio=0.54,
        flow="contour",
        under=True,
        top=True,
        under_scale=1.26,
        top_scale=0.54,
        bed_ratio=0.55,
        top_ratio=0.30,
        lift=0.045,
        dir_jitter=0.20,
        recalc_normals=False,
        motion=kit.STROKE_MOTION["SWIRL"],
        body=kit.STROKE_BODY["WATER"],
        sway=0.22,
        front_origin=FRONT_ORIGIN,
        front_radius=FRONT_RADIUS,
        seed=1505,
    )

    # --- STAGE 2: Calatrava Pointed Arch Ribs, Twin Serranos Bastions & Rat Penat Bat Finial ---
    kit.sample_mesh_to_strokes(
        stage2["ribs"],
        opaque_strokes,
        count=2900,
        color_fn=calatrava_rib_color,
        brushes=("knife", "flat", "flat2", "round2"),
        length_range=(0.34, 0.66),
        width_ratio=0.48,
        flow="contour",
        under=True,
        top=True,
        under_scale=1.26,
        top_scale=0.52,
        bed_ratio=0.65,
        top_ratio=0.30,
        lift=0.0,
        dir_jitter=0.16,
        front_origin=FRONT_ORIGIN,
        front_radius=FRONT_RADIUS,
        seed=2101,
    )

    kit.sample_mesh_to_strokes(
        stage2["towers"],
        opaque_strokes,
        count=2700,
        color_fn=bastion_stone_color,
        brushes=("knife", "flat", "flat2", "dab"),
        length_range=(0.30, 0.58),
        width_ratio=0.50,
        flow="upward",
        under=True,
        top=True,
        under_scale=1.24,
        top_scale=0.52,
        bed_ratio=0.65,
        top_ratio=0.28,
        lift=0.0,
        dir_jitter=0.14,
        front_origin=FRONT_ORIGIN,
        front_radius=FRONT_RADIUS,
        seed=2202,
    )

    kit.sample_mesh_to_strokes(
        stage2["bat_finial"],
        opaque_strokes,
        count=850,
        color_fn=bat_finial_color,
        brushes=("knife", "flat2", "round", "dab2"),
        length_range=(0.20, 0.40),
        width_ratio=0.46,
        flow="contour",
        under=True,
        top=True,
        under_scale=1.20,
        top_scale=0.54,
        bed_ratio=0.60,
        top_ratio=0.25,
        lift=0.0,
        dir_jitter=0.14,
        body=kit.STROKE_BODY["GOLD_LEAF"],
        front_origin=FRONT_ORIGIN,
        front_radius=FRONT_RADIUS,
        seed=2303,
    )

    # --- STAGE 3: Mediterranean Cypresses, Bastion Beacons, Heraldic Halo & Twilight Glow ---
    add_mediterranean_cypress_and_lights(opaque_strokes, additive_strokes, stage2, rng)

    base_layers = {
        "opaque": opaque_strokes,
        "translucent": translucent_strokes,
        "additive": additive_strokes,
    }
    layer_modes = {"opaque": "opaque", "translucent": "translucent", "additive": "additive"}

    # --- STAGE 4: Combined Blender BVH Contact AO & EEVEE-Matched Sun Shadow Baking ---
    ao_stats = {}
    if bake_bvh_ao:
        ao_stats = _bake_bvh_safe(
            base_layers,
            sanctuary_id="valenhack",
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

    # Spatial collision audit against the 20-node valencia.es graph bounding envelope!
    # Graph nodes span x: -2.45..+16.54, y: -0.14..+5.57, z: -10.3..-2.9
    collisions = 0
    for s in opaque_strokes:
        x, y, z = s["pos"]
        if -2.6 <= x <= 16.6 and -0.4 <= y <= 5.8 and -10.4 <= z <= -2.7:
            collisions += 1
    print(f"[ValenHack Spatial Audit] Opaque strokes colliding with 20-node graph box: {collisions}")

    preview_layers = dict(base_layers)
    preview_modes = dict(layer_modes)
    layer_offsets = {"opaque": (0.0, 0.0, 0.0), "translucent": (0.0, 0.0, 0.0), "additive": (0.0, 0.0, 0.0)}

    if include_graph_preview:
        g_layers, g_modes, g_offsets = arch.load_baseline_graph_layers(BLENDER_DIR)
        preview_layers.update(g_layers)
        preview_modes.update(g_modes)
        layer_offsets.update(g_offsets)

    total_all = kit.rebuild_blender_stroke_preview(
        "valenhack",
        preview_layers,
        preview_modes,
        paint_style_id=paint_style_id,
        layer_offsets_3js=layer_offsets,
    )
    base_total = len(opaque_strokes) + len(translucent_strokes) + len(additive_strokes)
    print(
        f"[ValenHack style={paint_style_id}] base={base_total} "
        f"(opaque={len(opaque_strokes)}, translucent={len(translucent_strokes)}, additive={len(additive_strokes)}) "
        f"| preview_total={total_all}"
    )

    if export_json:
        kit.export_sanctuary_strokes_json(
            OUT_JSON_PATH,
            sanctuary_id="valenhack",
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
        print(f"[ValenHack Export] Saved {base_total} strokes -> {OUT_JSON_PATH}")
        if save_blend:
            print(f"[ValenHack Export] Saved Blender scene -> {OUT_BLEND_PATH}")

    return base_layers, layer_modes


if __name__ == "__main__":
    build_valenhack_scene(
        paint_style_id="swirl",
        include_graph_preview=False,
        bake_bvh_ao=True,
        export_json=True,
        save_blend=True,
    )
