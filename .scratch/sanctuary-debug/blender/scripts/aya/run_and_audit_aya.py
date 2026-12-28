"""
Run & Audit script for AYA Project Sanctuary (Junction 2026 · Tieto Challenge).
Executes `aya_builder.build_aya_scene`, audits all 14 articulated layers, verifies 0 dry brushes
on opaque surfaces, curvature coverage, dual-BVH AO/sunVis distributions, proxy normals & bounds,
and prints exact rigid-body pivot/anchor metadata.
"""

import importlib
import os
import statistics
import sys

REPO_ROOT = "/home/juan/Desktop/Programacion/Proyectos/Portfolio/paintbrushrework"
BLENDER_DIR = os.path.join(REPO_ROOT, ".scratch/sanctuary-debug/blender")
SCRIPTS_DIR = os.path.join(BLENDER_DIR, "scripts/aya")
for p in (BLENDER_DIR, SCRIPTS_DIR):
    if p not in sys.path:
        sys.path.insert(0, p)

import bpy
import blender_stroke_kit as kit
import aya_builder as ab

importlib.reload(kit)
importlib.reload(ab)

EXPECTED_LAYERS = (
    "solid",
    "water",
    "glow",
    "signoff_stone",
    "beam",
    "old_pan",
    "new_pan",
    "sweep_stream",
    "tier_glow_1",
    "tier_glow_2",
    "tier_glow_3",
    "tier_glow_4",
    "tier_glow_5",
    "tier_glow_6",
)


def _audit_surface_group(label: str, strokes: list[dict]):
    surf = [s for s in strokes if (int(s["flags"]) & 3) == 1]
    dry = [s for s in surf if s["brush"] in ("dryFlat", "dryRound")]
    curv_nz = [s for s in surf if abs(s["curvature"][0]) > 1e-4 or abs(s["curvature"][1]) > 1e-4]
    k_a = [abs(s["curvature"][0]) for s in surf] or [0.0]
    k_c = [abs(s["curvature"][1]) for s in surf] or [0.0]
    aos = sorted(s["ao"] for s in surf)
    sun_vis = sorted(float(s.get("sunVis", 1.0)) for s in surf)

    print(f"=== {label} Stroke Audit ===")
    print(f"  Total={len(strokes)} (SURFACE={len(surf)}) | Dry brushes={len(dry)} (must be 0)")
    print(
        f"  Curvature non-zero: {len(curv_nz)}/{len(surf)} "
        f"({100.0 * len(curv_nz) / max(1, len(surf)):.1f}%) "
        f"| max |kAlong|={max(k_a):.3f}, max |kAcross|={max(k_c):.3f}"
    )
    if aos:
        p10 = aos[int(0.10 * len(aos))]
        p50 = aos[int(0.50 * len(aos))]
        p90 = aos[int(0.90 * len(aos))]
        print(f"  AO: min={aos[0]:.3f}, p10={p10:.3f}, p50={p50:.3f}, p90={p90:.3f}, max={aos[-1]:.3f}")
    if sun_vis:
        sv_p10 = sun_vis[int(0.10 * len(sun_vis))]
        sv_p50 = sun_vis[int(0.50 * len(sun_vis))]
        sv_p90 = sun_vis[int(0.90 * len(sun_vis))]
        sv_shad_pct = 100.0 * sum(1 for v in sun_vis if v < 0.5) / max(1, len(sun_vis))
        print(
            f"  sunVis: min={sun_vis[0]:.3f}, p10={sv_p10:.3f}, p50={sv_p50:.3f}, p90={sv_p90:.3f}, max={sun_vis[-1]:.3f} "
            f"| shadowed(<0.5)={sv_shad_pct:.1f}%"
        )

    by_pass = {}
    for s in surf:
        by_pass.setdefault(s["layerPass"], []).append(s)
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


def run_and_audit():
    layers, _modes, meta = ab.build_aya_scene(
        paint_style_id="gold-leaf",
        bake_bvh_ao=True,
        export_json=True,
        save_blend=True,
    )

    missing = [k for k in EXPECTED_LAYERS if k not in layers]
    extra = [k for k in layers if k not in EXPECTED_LAYERS]
    empty = [k for k in EXPECTED_LAYERS if len(layers.get(k, [])) == 0]
    print(f"=== Layer Contract Audit === missing={missing} extra={extra} empty={empty}")

    total_all = sum(len(v) for v in layers.values())
    print(f"=== AYA Grand Total === {total_all} strokes (target 22k-34k)")
    for k in EXPECTED_LAYERS:
        print(f"  layer {k:14s}: {len(layers[k]):6d} strokes")

    _audit_surface_group("Static Architecture + Sign-Off Stone (solid + signoff_stone)", layers["solid"] + layers["signoff_stone"])
    _audit_surface_group("Glacial Water (water)", layers["water"])
    _audit_surface_group("Articulated Arbiter Balance (beam + old_pan + new_pan)", layers["beam"] + layers["old_pan"] + layers["new_pan"])

    # Structured proxy & bounds audit (blender-motion-state-inspection)
    proxy_col = bpy.data.collections.get("Guide_Proxies")
    if proxy_col:
        print("=== Proxy Bounds & Normal Orientation (Three.js Y-up, +Z front) ===")
        for obj in sorted(proxy_col.objects, key=lambda o: o.name):
            if obj.type != "MESH" or not obj.data.polygons:
                continue
            ys = [p.normal.z for p in obj.data.polygons]
            xs = [v.co.x for v in obj.data.vertices]
            vys = [v.co.z for v in obj.data.vertices]
            vzs = [-v.co.y for v in obj.data.vertices]
            if obj.name.startswith(("Proxy_Island_", "Proxy_Timber_", "Proxy_Balance_", "Proxy_Arbiter_", "Proxy_SignOff_", "Proxy_TierMonolith_", "Proxy_Glacial_")):
                print(
                    f"  {obj.name:24s}: faces={len(ys):4d}, mean_ny={sum(ys)/len(ys):+.3f} "
                    f"| x=[{min(xs):+.2f},{max(xs):+.2f}] y=[{min(vys):+.2f},{max(vys):+.2f}] z=[{min(vzs):+.2f},{max(vzs):+.2f}]"
                )

    print("=== Articulated Rigid-Body Pivots & Anchors ===")
    for k in ("beamPivot", "oldPanPivot", "newPanPivot", "armHalfSpan", "panDrop", "signoffStoneAnchor", "tierAnchors"):
        print(f"  meta.{k} = {meta.get(k)}")

    sz_mb = os.path.getsize(ab.OUT_JSON_PATH) / (1024 * 1024)
    print(f"  Exported JSON: {ab.OUT_JSON_PATH} ({sz_mb:.2f} MB)")
    return layers, meta


if __name__ == "__main__":
    run_and_audit()
