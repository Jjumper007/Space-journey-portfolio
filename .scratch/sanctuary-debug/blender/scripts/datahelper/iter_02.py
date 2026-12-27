"""
Iteration 2 — Bespoke Hybrid RAG Observatory Architecture (Blender port 9879)
Adds Left Library Colonnade Buttress, Right Relational Spire Buttress, Sweeping Semantic Cathedral
Bridge Arches, Low Rear Apse Archive Parapet, and 3 Multimodal Ingestion Plinths (PDF, WAV, XLS)
with rising filament conduits feeding the Knowledge Graph & SQL layers.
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
arch.build_stage2_observatory_architecture(opaque_strokes, translucent_strokes, additive_strokes, proxy_col)

# Render pure Sanctuary architecture + conduits in Iter 02 to inspect architectural silhouette cleanly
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

total = kit.rebuild_blender_stroke_preview(
    sanctuary_id="datahelper",
    layers_dict=preview_layers,
    layer_modes=preview_modes,
    paint_style_id="palette-knife",
)
print(
    f"[Iter 02] Stage 1+2 Observatory Architecture: opaque={len(opaque_strokes)} "
    f"translucent={len(translucent_strokes)} additive={len(additive_strokes)} total={total}"
)
