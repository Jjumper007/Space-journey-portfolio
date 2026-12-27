"""
Iteration 0 — Baseline Diagnostic of Sanctuary #6 (Data Science) on Blender 9881.
Loads .scratch/sanctuary-debug/blender/baseline/data-science.json with the original
broken neon mint-green palette from src/paint/paintStyleStore.js (#a8f0c2 sunColor).
"""

import importlib
import json
import os
import sys

REPO_ROOT = "/home/juan/Desktop/Programacion/Proyectos/Portfolio/paintbrushrework"
KIT_DIR = os.path.join(REPO_ROOT, ".scratch/sanctuary-debug/blender")
if KIT_DIR not in sys.path:
    sys.path.insert(0, KIT_DIR)

import bpy
import blender_stroke_kit as kit
importlib.reload(kit)

scene = bpy.context.scene
try:
    scene.render.image_settings.media_type = "IMAGE"
except Exception:
    pass
scene.render.image_settings.file_format = "PNG"

BASELINE_JSON = os.path.join(KIT_DIR, "baseline/data-science.json")
with open(BASELINE_JSON, "r", encoding="utf-8") as f:
    baseline = json.load(f)

OLD_BROKEN_PALETTE = {
    "sunDir": [-0.55, 0.58, -0.60],
    "sunColor": "#a8f0c2",
    "skyColor": "#143229",
    "groundColor": "#141d17",
    "fogColor": "#0e241b",
    "canvasGround": "#0f1e18",
    "accent": "#2faf74",
    "secondary": "#ff8a4c",
}

kit.setup_sanctuary_environment(
    sanctuary_id="data-science",
    paint_style_id="impasto",
    palette_override=OLD_BROKEN_PALETTE,
    clear_existing=True,
)

layers = baseline.get("layers", {})
group_offset = tuple(baseline.get("groupOffset", [0.0, -2.4, 0.0]))

layer_modes = {
    "terrain": "opaque",
    "foliage": "opaque",
    "wind": "additive",
    "packets": "additive",
    "packet": "additive",
}

total = kit.rebuild_blender_stroke_preview(
    sanctuary_id="data-science",
    layers_dict=layers,
    layer_modes=layer_modes,
    paint_style_id="impasto",
    group_offset_3js=group_offset,
)

counts_str = ", ".join(f"{k}={len(v)}" for k, v in layers.items())
print(f"[Iter 00 Baseline] total={total} ({counts_str}) offset={group_offset}")
