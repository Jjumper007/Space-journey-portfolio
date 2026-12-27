import json
import os
import sys
import bpy

ROOT = "/home/juan/Desktop/Programacion/Proyectos/Portfolio/paintbrushrework"
KIT_DIR = os.path.join(ROOT, ".scratch/sanctuary-debug/blender")
if KIT_DIR not in sys.path:
    sys.path.insert(0, KIT_DIR)

import blender_stroke_kit as kit

BASELINE_JSON = os.path.join(KIT_DIR, "baseline/python-ai.json")
with open(BASELINE_JSON, "r", encoding="utf-8") as f:
    data = json.load(f)

layers = data.get("layers", {})
print("=== BASELINE PYTHON-AI JSON SUMMARY ===")
print("Top keys:", [k for k in data.keys() if k != "layers"])
for k, v in layers.items():
    if v:
        xs = [s["pos"][0] for s in v]
        ys = [s["pos"][1] for s in v]
        zs = [s["pos"][2] for s in v]
        print(
            f"  {k:<22}: {len(v):>5} strokes | "
            f"x=[{min(xs):.2f}, {max(xs):.2f}] y=[{min(ys):.2f}, {max(ys):.2f}] z=[{min(zs):.2f}, {max(zs):.2f}]"
        )
    else:
        print(f"  {k:<22}: 0 strokes")

kit.setup_sanctuary_environment("python-ai", paint_style_id="impasto", clear_existing=True)

ROBOT_SCALE = 1.48
ROBOT_ROOT_Y = 0.95

layer_modes = {
    "terrace_solid": "opaque",
    "pool_water": "opaque",
    "pool_glint": "additive",
    "pool_react_wave": "additive",
    "robot_head_solid": "opaque",
    "robot_head_glow": "additive",
    "robot_torso_solid": "opaque",
    "robot_torso_glow": "additive",
    "robot_left_arm": "opaque",
    "robot_right_arm": "opaque",
    "robot_hover_wave_0": "additive",
    "robot_hover_wave_1": "additive",
    "robot_hover_wave_2": "additive",
    "robot_hover_waves": "additive",
}

layer_offsets_3js = {
    "terrace_solid": (0.0, -3.55, 0.0),
    "pool_water": (0.0, -3.55, 0.0),
    "pool_glint": (0.0, -3.55, 0.0),
    "pool_react_wave": (0.0, -3.55, 0.0),
    "robot_torso_solid": (0.0, ROBOT_ROOT_Y, 0.0),
    "robot_torso_glow": (0.0, ROBOT_ROOT_Y, 0.0),
    "robot_head_solid": (0.0, ROBOT_ROOT_Y + 1.62 * ROBOT_SCALE, 0.0),
    "robot_head_glow": (0.0, ROBOT_ROOT_Y + 1.62 * ROBOT_SCALE, 0.0),
    "robot_left_arm": (-1.36 * ROBOT_SCALE, ROBOT_ROOT_Y + 0.12 * ROBOT_SCALE, 0.08 * ROBOT_SCALE),
    "robot_right_arm": (1.36 * ROBOT_SCALE, ROBOT_ROOT_Y + 0.12 * ROBOT_SCALE, 0.08 * ROBOT_SCALE),
    "robot_hover_wave_0": (0.0, ROBOT_ROOT_Y - 1.56 * ROBOT_SCALE, 0.0),
    "robot_hover_wave_1": (0.0, ROBOT_ROOT_Y - 1.92 * ROBOT_SCALE, 0.0),
    "robot_hover_wave_2": (0.0, ROBOT_ROOT_Y - 2.28 * ROBOT_SCALE, 0.0),
}

layer_scales = {
    k: (ROBOT_SCALE if k.startswith("robot_") else 1.0)
    for k in layers.keys()
}

# Exclude hidden Q&A reaction wave from static preview
preview_layers = {k: v for k, v in layers.items() if "react_wave" not in k}

total = kit.rebuild_blender_stroke_preview(
    "python-ai",
    preview_layers,
    layer_modes,
    paint_style_id="impasto",
    group_offset_3js=(0.0, -3.55, 0.0),
    layer_offsets_3js=layer_offsets_3js,
    layer_scales=layer_scales,
)

# Apply exact resting Euler rotations (0.06, ±0.12, ∓0.24) to left & right arms around their pivots
import mathutils
for arm_key, rx, ry, rz, piv in [
    ("Strokes_robot_left_arm", 0.06, 0.12, -0.24, layer_offsets_3js["robot_left_arm"]),
    ("Strokes_robot_right_arm", 0.06, -0.12, 0.24, layer_offsets_3js["robot_right_arm"]),
]:
    obj = bpy.data.objects.get(arm_key)
    if obj is not None:
        # Rotate vertices around pivot in Blender space: Three.js (rx, ry, rz) -> Blender (rx, -rz, ry)
        piv_b = kit.t2b_point(piv)
        rot_b = mathutils.Euler((rx, -rz, ry), "XYZ").to_matrix().to_4x4()
        mat = mathutils.Matrix.Translation(piv_b) @ rot_b @ mathutils.Matrix.Translation(-piv_b)
        obj.data.transform(mat)
        obj.data.update()

print(f"Rebuilt baseline preview with {total} strokes.")
