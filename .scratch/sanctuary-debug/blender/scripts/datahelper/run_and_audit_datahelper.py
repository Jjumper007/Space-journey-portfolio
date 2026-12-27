"""
Run & Audit script for DataHelper Sanctuary Base Surface-Conforming Re-Bake (Ticket 03).
Can be executed in live Blender 5.3 via MCP execute_blender_code or headless CLI.
"""

import importlib
import os
import statistics
import sys

REPO_ROOT = "/home/juan/Desktop/Programacion/Proyectos/Portfolio/paintbrushrework"
BLENDER_DIR = os.path.join(REPO_ROOT, ".scratch/sanctuary-debug/blender")
SCRIPTS_DIR = os.path.join(BLENDER_DIR, "scripts/datahelper")
for p in (BLENDER_DIR, SCRIPTS_DIR):
    if p not in sys.path:
        sys.path.insert(0, p)

import bpy
import blender_stroke_kit as kit
import dh_arch_builder as dh

importlib.reload(kit)
importlib.reload(dh)

EXPECTED_BASE_LAYERS = ("opaque", "translucent", "additive")


def run_and_audit(include_graph_preview: bool = False):
    base_layers, _modes = dh.build_datahelper_scene(
        paint_style_id="palette-knife",
        include_graph_preview=include_graph_preview,
        bake_bvh_ao=True,
        export_json=True,
        save_blend=True,
    )

    # 1. Verify exact Sanctuary Base layer keys expected by BlenderDataHelperBase
    missing = [k for k in EXPECTED_BASE_LAYERS if k not in base_layers]
    extra = [k for k in base_layers if k not in EXPECTED_BASE_LAYERS]
    print(f"=== Layer Contract Audit === missing={missing} extra={extra} (must export base layers ONLY)")

    # 2. Verify Proxy_* normal orientations in Three.js Y-up space
    proxy_col = bpy.data.collections.get("Guide_Proxies")
    if proxy_col:
        print("=== Proxy Normal Audit (Three.js +Y up) ===")
        for obj in sorted(proxy_col.objects, key=lambda o: o.name):
            if obj.type != "MESH" or not obj.data.polygons:
                continue
            ys = [p.normal.z for p in obj.data.polygons]  # Blender Z -> Three.js Y
            print(
                f"  {obj.name}: faces={len(ys)}, mean_ny={sum(ys)/len(ys):.3f}, "
                f"min_ny={min(ys):.3f}, max_ny={max(ys):.3f}"
            )

    # 3. Audit emitted strokes against Ticket 03 contract
    all_base = base_layers["opaque"] + base_layers["translucent"] + base_layers["additive"]
    surf_strokes = [s for s in base_layers["opaque"] if (int(s["flags"]) & 3) == 1]

    dry_surf = [s for s in surf_strokes if s["brush"] in ("dryFlat", "dryRound")]
    curv_nonzero = [s for s in surf_strokes if abs(s["curvature"][0]) > 1e-4 or abs(s["curvature"][1]) > 1e-4]
    k_alongs = [abs(s["curvature"][0]) for s in surf_strokes] or [0.0]
    k_across = [abs(s["curvature"][1]) for s in surf_strokes] or [0.0]
    aos = sorted(s["ao"] for s in surf_strokes)
    sun_vis = sorted(float(s.get("sunVis", 1.0)) for s in surf_strokes)

    # Spatial collision check against 20-node Hybrid Knowledge Graph envelope
    collisions = sum(
        1
        for s in base_layers["opaque"]
        if -4.1 <= s["pos"][0] <= 14.7 and -2.9 <= s["pos"][1] <= 7.0 and -5.3 <= s["pos"][2] <= 2.3
    )

    by_pass = {}
    for s in surf_strokes:
        by_pass.setdefault(s["layerPass"], []).append(s)

    print("=== DataHelper Stroke Contract Audit ===")
    print(
        f"  Total base strokes: {len(all_base)} (target 25k-40k) "
        f"(opaque={len(base_layers['opaque'])}, translucent={len(base_layers['translucent'])}, additive={len(base_layers['additive'])})"
    )
    print(f"  20-node Hybrid Graph collisions: {collisions} (must be 0)")
    print(f"  Dry brushes on opaque surfaces: {len(dry_surf)} (must be 0)")
    print(
        f"  Curvature non-zero: {len(curv_nonzero)}/{len(surf_strokes)} "
        f"({100.0 * len(curv_nonzero) / max(1, len(surf_strokes)):.1f}%) "
        f"| max |kAlong|={max(k_alongs):.3f}, max |kAcross|={max(k_across):.3f}"
    )
    if aos:
        p10 = aos[int(0.10 * len(aos))]
        p50 = aos[int(0.50 * len(aos))]
        p90 = aos[int(0.90 * len(aos))]
        print(f"  AO distribution: min={aos[0]:.3f}, p10={p10:.3f}, p50={p50:.3f}, p90={p90:.3f}, max={aos[-1]:.3f}")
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

    sz_mb = os.path.getsize(dh.OUT_JSON_PATH) / (1024 * 1024)
    print(f"  Exported JSON: {dh.OUT_JSON_PATH} ({sz_mb:.2f} MB)")
    return base_layers


if __name__ == "__main__":
    run_and_audit(include_graph_preview=False)
