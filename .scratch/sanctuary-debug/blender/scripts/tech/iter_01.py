"""
Iteration 1 — Uniform Ground Plain & Inlaid Polar Astrolabe Courtyard (Port 9877)
"""

import os
import random
import sys

REPO_ROOT = "/home/juan/Desktop/Programacion/Proyectos/Portfolio/paintbrushrework"
KIT_DIR = os.path.join(REPO_ROOT, ".scratch/sanctuary-debug/blender")
TECH_SCRIPTS_DIR = os.path.join(KIT_DIR, "scripts/tech")
for p in (KIT_DIR, TECH_SCRIPTS_DIR):
    if p not in sys.path:
        sys.path.insert(0, p)

import importlib
import blender_stroke_kit as kit
import tech_builder as tb

importlib.reload(tb)

kit.setup_sanctuary_environment("tech", paint_style_id="impasto", clear_existing=True)
tb.configure_fast_blender_render()
guide_col = kit.get_or_create_collection("Guide_Proxies", hide=True)

rng = random.Random(8831)
solid = []
wash = []
glow = []

# 1. Uniform golden-angle phyllotaxis overlapping ground plain + raised polar astrolabe courtyard
tb.build_uniform_ground_and_astrolabe(guide_col, solid, wash, rng, n_inner=1360, n_outer=680, astrolabe_boost=1.0)

# 2. Hero crystal portal, stepped plinth dais & low-horizon sunset sun
tb.build_hero_portal_and_horizon(guide_col, solid, wash, glow, rng)

# 3. Baseline S-curve code stream ribbon for comparison before Iteration 2 & 3 additions
stream_pts = [
    (-15.2, 4.95, -4.2),
    (-10.0, 5.30, -2.9),
    (-5.0, 5.65, -1.2),
    (0.4, 5.85, 0.2),
    (5.6, 5.50, -1.1),
    (10.6, 5.35, -2.6),
    (15.6, 5.95, -1.6),
]
kit.sample_curve_to_strokes(
    stream_pts,
    glow,
    count=120,
    palette=["#38ccb8", "#8cf2e4", "#ff9e42", "#46d8c4"],
    brushes=("liner", "dryRound"),
    length_scale=1.75,
    width=0.22,
    jitter_radius=0.10,
    facing=kit.STROKE_FACING["RIBBON"],
    emit=1.05,
    unlit=True,
    motion=kit.STROKE_MOTION["SWIRL"],
    front_origin=tb.TECH_FRONT_ORIGIN,
    front_radius=tb.TECH_FRONT_RADIUS,
    seed=6100,
)

layers = {"solid": solid, "wash": wash, "glow": glow}
layer_modes = {"solid": "opaque", "wash": "translucent", "glow": "additive"}

total = kit.rebuild_blender_stroke_preview(
    sanctuary_id="tech",
    layers_dict=layers,
    layer_modes=layer_modes,
    paint_style_id="impasto",
    group_offset_3js=tb.GROUP_OFFSET,
)
print(f"[Tech Iter 01 Uniform Ground] total={total} solid={len(solid)} wash={len(wash)} glow={len(glow)}")
