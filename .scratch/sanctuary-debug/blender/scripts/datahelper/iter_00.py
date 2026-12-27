"""
Iteration 0 — Baseline inspection for Sanctuary 4: DataHelper (Blender port 9879)
Loads .scratch/sanctuary-debug/blender/baseline/datahelper.json (both base_* and graph_* layers)
and renders the 2x2 4-angle baseline sheet to map out exact bounding volumes.
"""

import json
import os
import sys

REPO_ROOT = "/home/juan/Desktop/Programacion/Proyectos/Portfolio/paintbrushrework"
BLENDER_DIR = os.path.join(REPO_ROOT, ".scratch/sanctuary-debug/blender")
if BLENDER_DIR not in sys.path:
    sys.path.insert(0, BLENDER_DIR)

import blender_stroke_kit as kit

BASELINE_JSON = os.path.join(BLENDER_DIR, "baseline/datahelper.json")

with open(BASELINE_JSON, "r", encoding="utf-8") as f:
    data = json.load(f)

kit.setup_sanctuary_environment("datahelper", paint_style_id="impasto", clear_existing=True)

layers = data.get("layers", {})
graph_offset = tuple(data.get("graphOffset", [3.4, 0.35, -1.6]))
group_offset = tuple(data.get("groupOffset", [0.0, 0.0, 0.0]))

layer_modes = {}
layer_offsets = {}

print("=== DATAHELPER BASELINE LAYERS ===")
for lname, strokes in layers.items():
    is_add = any(k in lname.lower() for k in ("additive", "halo", "edge", "grid", "bridge"))
    layer_modes[lname] = "additive" if is_add else "opaque"
    off = graph_offset if lname.startswith("graph_") else group_offset
    layer_offsets[lname] = off
    if strokes:
        xs = [s["pos"][0] + off[0] for s in strokes]
        ys = [s["pos"][1] + off[1] for s in strokes]
        zs = [s["pos"][2] + off[2] for s in strokes]
        print(
            f"  {lname:<26} count={len(strokes):>4} mode={layer_modes[lname]:<8} "
            f"x=[{min(xs):.2f}, {max(xs):.2f}] y=[{min(ys):.2f}, {max(ys):.2f}] z=[{min(zs):.2f}, {max(zs):.2f}]"
        )
    else:
        print(f"  {lname:<26} count=0")

total = kit.rebuild_blender_stroke_preview(
    sanctuary_id="datahelper",
    layers_dict=layers,
    layer_modes=layer_modes,
    paint_style_id="impasto",
    group_offset_3js=group_offset,
    layer_offsets_3js=layer_offsets,
)
print(f"Total baseline strokes loaded into Blender 9879: {total}")
