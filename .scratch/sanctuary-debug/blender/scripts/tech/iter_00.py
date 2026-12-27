"""
Iteration 0 — Baseline Diagnostic Load for Technical Journey Sanctuary (Port 9877)
Loads .scratch/sanctuary-debug/blender/baseline/tech.json via blender_stroke_kit.py.
"""

import json
import os
import sys

REPO_ROOT = "/home/juan/Desktop/Programacion/Proyectos/Portfolio/paintbrushrework"
KIT_DIR = os.path.join(REPO_ROOT, ".scratch/sanctuary-debug/blender")
if KIT_DIR not in sys.path:
    sys.path.insert(0, KIT_DIR)

import blender_stroke_kit as kit

BASELINE_PATH = os.path.join(KIT_DIR, "baseline/tech.json")
with open(BASELINE_PATH, "r", encoding="utf-8") as f:
    baseline = json.load(f)

group_offset = tuple(baseline.get("groupOffset", [0.0, -4.2, 0.0]))
layers = baseline.get("layers", {})

kit.setup_sanctuary_environment("tech", paint_style_id="impasto", clear_existing=True)

layer_modes = {
    "solid": "opaque",
    "wash": "translucent",
    "glow": "additive",
}

total = kit.rebuild_blender_stroke_preview(
    sanctuary_id="tech",
    layers_dict=layers,
    layer_modes=layer_modes,
    paint_style_id="impasto",
    group_offset_3js=group_offset,
)

counts = {k: len(v) for k, v in layers.items()}
print(f"[Tech Iter 00 Baseline] groupOffset={group_offset} total={total} layers={counts}")
