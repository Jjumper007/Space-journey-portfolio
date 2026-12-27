"""
Iteration 1 — Mediterranean Floating Civic Citadel & Turia Agora Amphitheater
Sanctuary #5: ValenHack (Blender Port 9880)

Sculpts real 3D bmesh architectural proxies in `Guide_Proxies` via `valenhack_arch.py`:
- Proxy_Citadel_Keel: Multi-strata floating cliff & chiseled keel (y: -3.72 down to -13.45)
  centered around (5.4, -5.5) to anchor the entire 20-node valencia.es graph envelope.
- Proxy_Agora_Plaza: Elliptical civic travertine forum deck (y: -3.76).
- Proxy_Turia_Terraces: 3 curved stepped amphitheater tiers open toward +Z front camera
  (y: -3.76 up to -1.92), framing the sunken civic plaza without obstructing graph nodes.
- Proxy_Water_Curb & Proxy_Turia_Basin: Shallow Mediterranean reflecting canal & central
  octagonal civic basin running across the plaza floor (translucent water reflection layer).
"""

import math
import os
import random
import sys
import bpy

REPO_ROOT = "/home/juan/Desktop/Programacion/Proyectos/Portfolio/paintbrushrework"
BLENDER_DIR = os.path.join(REPO_ROOT, ".scratch/sanctuary-debug/blender")
SCRIPTS_DIR = os.path.join(BLENDER_DIR, "scripts/valenhack")
for p in (BLENDER_DIR, SCRIPTS_DIR):
    if p not in sys.path:
        sys.path.insert(0, p)

import importlib
import blender_stroke_kit as kit
import valenhack_arch as arch
importlib.reload(arch)

CX, CZ = arch.CX, arch.CZ
FRONT_ORIGIN = (CX, -2.5, CZ)
FRONT_RADIUS = 25.0

kit.setup_sanctuary_environment("valenhack", paint_style_id="impasto", clear_existing=True)
arch.configure_fast_eevee()

proxy_col = kit.get_or_create_collection("Guide_Proxies", hide=False)
stage1 = arch.build_stage1_citadel_and_plaza(proxy_col)
bpy.context.view_layer.update()

opaque_strokes = []
translucent_strokes = []
additive_strokes = []


def citadel_keel_color(pos, nrm, rng):
    y = pos[1]
    sun_dot = max(0.0, -0.36 * nrm[0] + 0.68 * nrm[1] - 0.64 * nrm[2])
    if y > -4.60:
        cols = ["#ffd6ba", "#f0c8a8", "#e2b694", "#d6a482"] if sun_dot > 0.22 else ["#b58468", "#91624f", "#cfa080"]
        return rng.choice(cols), 0.07
    elif y > -7.05:
        cols = ["#ff5e3a", "#e24f30", "#c8462c", "#ee7b54"] if sun_dot > 0.18 else ["#8f3123", "#6b221d", "#a83a28"]
        return rng.choice(cols), 0.05
    elif y > -9.80:
        cols = ["#6c2b2e", "#52222c", "#7a342c", "#3b232e"]
        return rng.choice(cols), 0.02
    else:
        cols = ["#261a26", "#311e2b", "#201521", "#3b232e"]
        return rng.choice(cols), 0.01


def plaza_floor_color(pos, nrm, rng):
    dx = pos[0] - CX
    dz = pos[2] - (CZ + 0.35)
    r = math.hypot(dx * 0.74, dz)
    band = int(r * 0.85) % 3
    if band == 0:
        return rng.choice(["#ffd6ba", "#ecc1a1", "#e2b694"]), 0.08
    elif band == 1:
        return rng.choice(["#d9a786", "#c79272", "#e2b694"]), 0.05
    else:
        return rng.choice(["#b57c60", "#8f5948", "#d49b7b"]), 0.04


def terrace_color(pos, nrm, rng):
    if nrm[1] > 0.62:
        return rng.choice(["#ffe4cf", "#ffd6ba", "#e6bc9c"]), 0.11
    return rng.choice(["#ff5e3a", "#d94b2e", "#b53a25", "#8c2c22"]), 0.08


def curb_color(pos, nrm, rng):
    if nrm[1] > 0.58:
        return rng.choice(["#fff0e2", "#ffe4cf", "#ffd6ba"]), 0.15
    return rng.choice(["#d99e7e", "#b8785c", "#ff7a52"]), 0.08


def water_color(pos, nrm, rng):
    if rng.random() < 0.32:
        return rng.choice(["#ff9c6e", "#ffd6ba", "#ff6b45"]), 0.34
    return rng.choice(["#2c384e", "#3a4b66", "#50445e", "#614858"]), 0.15


kit.sample_mesh_to_strokes(
    stage1["keel"],
    opaque_strokes,
    count=960,
    color_fn=citadel_keel_color,
    brushes=("knife", "flat2", "dryFlat"),
    length_range=(1.15, 2.35),
    width_ratio=0.46,
    flow="strata",
    under=True,
    top=True,
    under_scale=1.65,
    front_origin=FRONT_ORIGIN,
    front_radius=FRONT_RADIUS,
    seed=1101,
)

kit.sample_mesh_to_strokes(
    stage1["plaza"],
    opaque_strokes,
    count=620,
    color_fn=plaza_floor_color,
    brushes=("flat", "flat2", "dab"),
    length_range=(0.95, 1.85),
    width_ratio=0.50,
    flow="contour",
    under=True,
    top=False,
    under_scale=1.58,
    front_origin=FRONT_ORIGIN,
    front_radius=FRONT_RADIUS,
    seed=1202,
)

kit.sample_mesh_to_strokes(
    stage1["terraces"],
    opaque_strokes,
    count=540,
    color_fn=terrace_color,
    brushes=("knife", "flat", "dab"),
    length_range=(0.85, 1.65),
    width_ratio=0.45,
    flow="contour",
    under=True,
    top=True,
    under_scale=1.52,
    front_origin=FRONT_ORIGIN,
    front_radius=FRONT_RADIUS,
    seed=1303,
)

kit.sample_mesh_to_strokes(
    stage1["curb"],
    opaque_strokes,
    count=240,
    color_fn=curb_color,
    brushes=("knife", "flat"),
    length_range=(0.55, 1.05),
    width_ratio=0.42,
    flow="contour",
    under=False,
    top=True,
    front_origin=FRONT_ORIGIN,
    front_radius=FRONT_RADIUS,
    seed=1404,
)

kit.sample_mesh_to_strokes(
    stage1["water"],
    translucent_strokes,
    count=360,
    color_fn=water_color,
    brushes=("wash", "round2", "flat2"),
    length_range=(0.80, 1.65),
    width_ratio=0.48,
    flow="contour",
    under=False,
    top=True,
    motion=kit.STROKE_MOTION["SWIRL"],
    body=kit.STROKE_BODY["WATER"],
    sway=0.18,
    front_origin=FRONT_ORIGIN,
    front_radius=FRONT_RADIUS,
    seed=1505,
)

rng_h = random.Random(1606)
kit.add_halo_ring(
    additive_strokes,
    center=(CX, -3.45, CZ + 0.35),
    radius=2.2,
    count=12,
    color="#ffd6ba",
    emit=0.68,
    brush="round",
    width=0.22,
    arc_fill=0.52,
    speed=0.18,
    rng=rng_h,
)

g_layers, g_modes, g_offsets = arch.load_baseline_graph_layers(BLENDER_DIR)
preview_layers = {
    "opaque": opaque_strokes,
    "translucent": translucent_strokes,
    "additive": additive_strokes,
    **g_layers,
}
layer_modes = {
    "opaque": "opaque",
    "translucent": "translucent",
    "additive": "additive",
    **g_modes,
}
layer_offsets = {
    "opaque": (0.0, 0.0, 0.0),
    "translucent": (0.0, 0.0, 0.0),
    "additive": (0.0, 0.0, 0.0),
    **g_offsets,
}

total_base = len(opaque_strokes) + len(translucent_strokes) + len(additive_strokes)
total_all = kit.rebuild_blender_stroke_preview(
    "valenhack",
    preview_layers,
    layer_modes,
    paint_style_id="impasto",
    layer_offsets_3js=layer_offsets,
)
print(
    f"[Iter 01] Base strokes={total_base} (opaque={len(opaque_strokes)}, "
    f"translucent={len(translucent_strokes)}, additive={len(additive_strokes)}) | total_with_graph={total_all}"
)
