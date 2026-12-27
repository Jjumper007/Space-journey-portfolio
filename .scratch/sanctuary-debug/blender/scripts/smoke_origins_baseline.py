import sys, json
kit_dir = "/home/juan/Desktop/Programacion/Proyectos/Portfolio/paintbrushrework/.scratch/sanctuary-debug/blender"
if kit_dir not in sys.path:
    sys.path.insert(0, kit_dir)

import importlib
import blender_stroke_kit as kit
importlib.reload(kit)

with open(f"{kit_dir}/baseline/origins.json", "r", encoding="utf-8") as f:
    data = json.load(f)

kit.setup_sanctuary_environment("origins", paint_style_id="impasto")
modes = {
    "solid": "opaque",
    "water": "translucent",
    "glow": "additive",
    "orbit": "additive",
}
for k in data["layers"]:
    if k.startswith("fragment_"):
        modes[k] = "opaque"

total = kit.rebuild_blender_stroke_preview("origins", data["layers"], modes, paint_style_id="impasto")
print(f"Smoke test loaded Origins baseline into Blender 9876: {total} strokes")
