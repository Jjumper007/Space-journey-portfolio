"""
Run & Audit script for ValenHack Surface-Conforming Re-Bake (Ticket 01).
Can be executed in live Blender 5.3 via MCP execute_blender_code or headless CLI.
"""

import importlib
import json
import os
import statistics
import sys

REPO_ROOT = "/home/juan/Desktop/Programacion/Proyectos/Portfolio/paintbrushrework"
BLENDER_DIR = os.path.join(REPO_ROOT, ".scratch/sanctuary-debug/blender")
SCRIPTS_DIR = os.path.join(BLENDER_DIR, "scripts/valenhack")
for p in (BLENDER_DIR, SCRIPTS_DIR):
    if p not in sys.path:
        sys.path.insert(0, p)

import bpy
import blender_stroke_kit as kit
import valenhack_arch as arch
import valenhack_builder as vb

importlib.reload(kit)
importlib.reload(arch)
importlib.reload(vb)


def run_and_audit(include_graph_preview: bool = False):
    base_layers, layer_modes = vb.build_valenhack_scene(
        paint_style_id="swirl",
        include_graph_preview=include_graph_preview,
        bake_bvh_ao=True,
        export_json=True,
        save_blend=True,
    )

    # 1. Verify Proxy_* normal orientations in Three.js Y-up space
    proxy_col = bpy.data.collections.get("Guide_Proxies")
    if proxy_col:
        print("=== Proxy Normal Audit (Three.js +Y up) ===")
        for obj in sorted(proxy_col.objects, key=lambda o: o.name):
            if obj.type != "MESH" or not obj.data.polygons:
                continue
            ys = [p.normal.z for p in obj.data.polygons]  # Blender Z -> Three.js Y
            print(f"  {obj.name}: faces={len(ys)}, mean_ny={sum(ys)/len(ys):.3f}, min_ny={min(ys):.3f}, max_ny={max(ys):.3f}")

    # 2. Audit emitted strokes against Ticket 01 contract
    all_base = base_layers["opaque"] + base_layers["translucent"] + base_layers["additive"]
    surf_strokes = [s for s in base_layers["opaque"] if (int(s["flags"]) & 3) == 1]

    dry_surf = [s for s in surf_strokes if s["brush"] in ("dryFlat", "dryRound")]
    curv_nonzero = [s for s in surf_strokes if abs(s["curvature"][0]) > 1e-4 or abs(s["curvature"][1]) > 1e-4]
    k_alongs = [abs(s["curvature"][0]) for s in surf_strokes]
    k_across = [abs(s["curvature"][1]) for s in surf_strokes]
    aos = [s["ao"] for s in surf_strokes]
    sun_vis = sorted(float(s.get("sunVis", 1.0)) for s in surf_strokes)

    by_pass = {}
    for s in surf_strokes:
        lp = s["layerPass"]
        by_pass.setdefault(lp, []).append(s)

    print("=== ValenHack Stroke Contract Audit ===")
    print(f"  Total base strokes: {len(all_base)} (opaque={len(base_layers['opaque'])}, translucent={len(base_layers['translucent'])}, additive={len(base_layers['additive'])})")
    print(f"  Dry brushes on opaque surfaces: {len(dry_surf)} (must be 0)")
    print(f"  Curvature non-zero: {len(curv_nonzero)}/{len(surf_strokes)} ({100.0*len(curv_nonzero)/max(1,len(surf_strokes)):.1f}%) | max |kAlong|={max(k_alongs):.3f}, max |kAcross|={max(k_across):.3f}")
    if aos:
        aos_sorted = sorted(aos)
        p10 = aos_sorted[int(0.10 * len(aos_sorted))]
        p50 = aos_sorted[int(0.50 * len(aos_sorted))]
        p90 = aos_sorted[int(0.90 * len(aos_sorted))]
        print(f"  AO distribution: min={aos_sorted[0]:.3f}, p10={p10:.3f}, p50={p50:.3f}, p90={p90:.3f}, max={aos_sorted[-1]:.3f}")
    if sun_vis:
        sv_p10 = sun_vis[int(0.10 * len(sun_vis))]
        sv_p50 = sun_vis[int(0.50 * len(sun_vis))]
        sv_p90 = sun_vis[int(0.90 * len(sun_vis))]
        sv_shad_pct = 100.0 * sum(1 for v in sun_vis if v < 0.5) / max(1, len(sun_vis))
        print(
            f"  sunVis distribution: min={sun_vis[0]:.3f}, p10={sv_p10:.3f}, "
            f"p50={sv_p50:.3f}, p90={sv_p90:.3f}, max={sun_vis[-1]:.3f} "
            f"| shadowed (<0.5): {sv_shad_pct:.1f}%"
        )
    for lp in sorted(by_pass):
        arr = by_pass[lp]
        lifts = [s["lift"] for s in arr]
        press = [s["pressure"] for s in arr]
        lens = [s["len"] for s in arr]
        wids = [s["wid"] for s in arr]
        print(
            f"  Pass {lp}: n={len(arr)} | lift=[{min(lifts):.4f}, {max(lifts):.4f}] "
            f"| pressure=[{min(press):.4f}, {max(press):.4f}] "
            f"| len_med={statistics.median(lens):.3f}, wid_med={statistics.median(wids):.3f}"
        )

    # Verify JSON readable & exact file size
    sz_mb = os.path.getsize(vb.OUT_JSON_PATH) / (1024 * 1024)
    print(f"  Exported JSON: {vb.OUT_JSON_PATH} ({sz_mb:.2f} MB)")
    return base_layers


if __name__ == "__main__":
    run_and_audit(include_graph_preview=False)
