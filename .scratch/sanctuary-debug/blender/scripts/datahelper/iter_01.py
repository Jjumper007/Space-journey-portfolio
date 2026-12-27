"""
Iteration 1 — Floating Archive Island & Crystalline SQL Vault Foundation (Blender port 9879)
Models the faceted basalt-and-bronze floating keel, 26 hexagonal columnar basalt & SQL strata pillars,
sunken obsidian-cerulean vault basin, and 3-tier stepped SQL ledger amphitheater beneath the 20-node graph.
"""

import importlib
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

# Include reference graph_* layers to verify vertical & horizontal cradle alignment
graph_layers, graph_modes, graph_offsets = arch.load_baseline_graph_layers()

preview_layers = {
    "opaque": opaque_strokes,
    "translucent": translucent_strokes,
    "additive": additive_strokes,
}
preview_modes = {
    "opaque": "opaque",
    "translucent": "translucent",
    "additive": "additive",
}
preview_offsets = {
    "opaque": (0.0, 0.0, 0.0),
    "translucent": (0.0, 0.0, 0.0),
    "additive": (0.0, 0.0, 0.0),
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
base_cnt = len(opaque_strokes) + len(translucent_strokes) + len(additive_strokes)
print(f"[Iter 01] Stage 1 Island Foundation strokes={base_cnt} (with ref graph total={total})")
