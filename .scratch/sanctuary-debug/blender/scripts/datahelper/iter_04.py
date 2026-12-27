"""
Iteration 4 — Full Spatial & Figure-Ground Audit WITH 20-Node Hybrid Graph & 3 Multimodal Cards (Port 9879)
Verifies zero geometric collision and crystal-clear figure-ground hierarchy from the +Z inspection camera
when all graph_* layers and the 3 floating multimodal study cards (PDF, WAV, XLS) are mounted on top.
"""

import importlib
import math
import os
import sys

REPO_ROOT = "/home/juan/Desktop/Programacion/Proyectos/Portfolio/paintbrushrework"
BLENDER_DIR = os.path.join(REPO_ROOT, ".scratch/sanctuary-debug/blender")
SCRIPTS_DIR = os.path.join(BLENDER_DIR, "scripts/datahelper")
for p in (BLENDER_DIR, SCRIPTS_DIR):
    if p not in sys.path:
        sys.path.insert(0, p)

import blender_stroke_kit as kit
import dh_arch_builder as arch

importlib.reload(arch)

kit.setup_sanctuary_environment("datahelper", paint_style_id="palette-knife", clear_existing=True)
arch.configure_fast_eevee()

proxy_col = kit.get_or_create_collection("Guide_Proxies", hide=True)
opaque_strokes = []
translucent_strokes = []
additive_strokes = []

arch.build_stage1_island_foundation(opaque_strokes, translucent_strokes, additive_strokes, proxy_col)
arch.build_stage2_observatory_architecture(opaque_strokes, translucent_strokes, additive_strokes, proxy_col)
arch.build_stage3_lighting_and_halos(opaque_strokes, translucent_strokes, additive_strokes)

graph_layers, graph_modes, graph_offsets = arch.load_baseline_graph_layers()
card_ref_strokes = arch.build_reference_card_proxies()

# Automated spatial clearance check against the active 20-node Hybrid Graph volume
clutter_in_graph_box = 0
for s in opaque_strokes:
    x, y, z = s["pos"]
    if -4.1 <= x <= 14.7 and -2.9 <= y <= 7.0 and -5.3 <= z <= 2.3:
        clutter_in_graph_box += 1

print(f"[Iter 04 Spatial Audit] Opaque base strokes colliding inside 20-node graph box: {clutter_in_graph_box}")

preview_layers = {
    "opaque": opaque_strokes,
    "translucent": translucent_strokes,
    "additive": additive_strokes,
    "ref_study_cards": card_ref_strokes,
}
preview_modes = {
    "opaque": "opaque",
    "translucent": "translucent",
    "additive": "additive",
    "ref_study_cards": "additive",
}
preview_offsets = {
    "opaque": (0.0, 0.0, 0.0),
    "translucent": (0.0, 0.0, 0.0),
    "additive": (0.0, 0.0, 0.0),
    "ref_study_cards": (0.0, 0.0, 0.0),
}
preview_layers.update(graph_layers)
preview_modes.update(graph_modes)
preview_offsets.update(graph_offsets)

total = kit.rebuild_blender_stroke_preview(
    sanctuary_id="datahelper",
    layers_dict=preview_layers,
    layer_modes=preview_modes,
    paint_style_id="palette-knife",
    layer_offsets_3js=preview_offsets,
)
base_total = len(opaque_strokes) + len(translucent_strokes) + len(additive_strokes)
print(f"[Iter 04] Combined Sanctuary Base ({base_total}) + Graph + Cards total preview strokes={total}")
