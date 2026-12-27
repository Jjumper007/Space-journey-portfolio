"""
Run & Audit script for Origins Surface-Conforming Re-Bake (Ticket 02).
Can be executed in live Blender 5.3 via MCP execute_blender_code or headless CLI.
"""

import importlib
import os
import statistics
import sys

REPO_ROOT = "/home/juan/Desktop/Programacion/Proyectos/Portfolio/paintbrushrework"
BLENDER_DIR = os.path.join(REPO_ROOT, ".scratch/sanctuary-debug/blender")
SCRIPTS_DIR = os.path.join(BLENDER_DIR, "scripts/origins")
for p in (BLENDER_DIR, SCRIPTS_DIR):
    if p not in sys.path:
        sys.path.insert(0, p)

import bpy
import blender_stroke_kit as kit
import origins_builder as ob

importlib.reload(kit)
importlib.reload(ob)


def run_and_audit():
    layers, layer_modes, frag_offsets = ob.build_origins_scene(
        paint_style_id="gold-leaf",
        bake_bvh_ao=True,
        export_json=True,
        save_blend=True,
    )

    # 1. Verify Proxy_* normal orientations in Three.js Y-up space
    proxy_col = bpy.data.collections.get("Guide_Proxies")
    if proxy_col:
        print("=== Origins Proxy Normal Audit (Three.js +Y up) ===")
        for obj in sorted(proxy_col.objects, key=lambda o: o.name):
            if obj.type != "MESH" or not obj.data.polygons:
                continue
            ys = [p.normal.z for p in obj.data.polygons]  # Blender Z -> Three.js Y
            print(f"  {obj.name}: faces={len(ys)}, mean_ny={sum(ys)/len(ys):.3f}, min_ny={min(ys):.3f}, max_ny={max(ys):.3f}")

    # 2. Verify required BlenderOriginsSanctuary layer keys
    required_keys = ["solid", "water", "glow", "orbit"] + [f"fragment_{i}" for i in range(8)]
    missing_keys = [k for k in required_keys if k not in layers]
    print(f"=== Origins Layer Compatibility Audit === missing={missing_keys}, fragOffsets={len(frag_offsets)}")

    # 3. Audit emitted strokes against Ticket 02 surface-conforming contract
    all_strokes = [s for arr in layers.values() for s in arr]
    opaque_strokes = list(layers["solid"])
    for i in range(8):
        opaque_strokes.extend(layers[f"fragment_{i}"])
    surf_strokes = [s for s in opaque_strokes if (int(s["flags"]) & 3) == 1]

    dry_all = [s for s in all_strokes if s["brush"] in ("dryFlat", "dryRound")]
    dry_surf = [s for s in surf_strokes if s["brush"] in ("dryFlat", "dryRound")]
    curv_nonzero = [s for s in surf_strokes if abs(s["curvature"][0]) > 1e-4 or abs(s["curvature"][1]) > 1e-4]
    k_alongs = [abs(s["curvature"][0]) for s in surf_strokes] or [0.0]
    k_across = [abs(s["curvature"][1]) for s in surf_strokes] or [0.0]
    aos = [s["ao"] for s in surf_strokes if float(s.get("emit", 0.0)) <= 0.10 and ((int(s["flags"]) >> 2) & 1) == 0]
    sun_vis_vals = [
        float(s.get("sunVis", 1.0))
        for s in surf_strokes
        if float(s.get("emit", 0.0)) <= 0.10 and ((int(s["flags"]) >> 2) & 1) == 0
    ]

    by_pass = {}
    for s in surf_strokes:
        by_pass.setdefault(s["layerPass"], []).append(s)

    frag_total = sum(len(layers[f"fragment_{i}"]) for i in range(8))
    print("=== Origins Stroke Contract Audit ===")
    print(
        f"  Total strokes: {len(all_strokes)} "
        f"(solid={len(layers['solid'])}, water={len(layers['water'])}, "
        f"glow={len(layers['glow'])}, orbit={len(layers['orbit'])}, fragments={frag_total})"
    )
    print(f"  Dry brushes: opaque_surface={len(dry_surf)}, total_all={len(dry_all)} (must be 0)")
    print(
        f"  Curvature non-zero: {len(curv_nonzero)}/{len(surf_strokes)} "
        f"({100.0 * len(curv_nonzero) / max(1, len(surf_strokes)):.1f}%) "
        f"| max |kAlong|={max(k_alongs):.3f}, max |kAcross|={max(k_across):.3f}"
    )
    if aos:
        aos_sorted = sorted(aos)
        p10 = aos_sorted[int(0.10 * len(aos_sorted))]
        p50 = aos_sorted[int(0.50 * len(aos_sorted))]
        p90 = aos_sorted[int(0.90 * len(aos_sorted))]
        print(f"  AO distribution (non-emissive opaque): min={aos_sorted[0]:.3f}, p10={p10:.3f}, p50={p50:.3f}, p90={p90:.3f}, max={aos_sorted[-1]:.3f}")
    if sun_vis_vals:
        sv_sorted = sorted(sun_vis_vals)
        sp10 = sv_sorted[int(0.10 * len(sv_sorted))]
        sp50 = sv_sorted[int(0.50 * len(sv_sorted))]
        sp90 = sv_sorted[int(0.90 * len(sv_sorted))]
        shad_pct = 100.0 * sum(1 for v in sv_sorted if v < 0.5) / len(sv_sorted)
        print(
            f"  sunVis distribution (non-emissive opaque): min={sv_sorted[0]:.3f}, p10={sp10:.3f}, "
            f"p50={sp50:.3f}, p90={sp90:.3f}, max={sv_sorted[-1]:.3f}, shadowed(<0.5)={shad_pct:.1f}%"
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

    sz_mb = os.path.getsize(ob.OUT_JSON_PATH) / (1024 * 1024)
    print(f"  Exported JSON: {ob.OUT_JSON_PATH} ({sz_mb:.2f} MB)")
    return layers


if __name__ == "__main__":
    run_and_audit()
