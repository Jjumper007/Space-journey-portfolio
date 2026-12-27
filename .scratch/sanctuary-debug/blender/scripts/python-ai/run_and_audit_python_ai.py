"""
Run & Audit script for Python & AI + Articulated Companion Robot Surface-Conforming Re-Bake (Ticket 03).
Can be executed in live Blender 5.3 via MCP execute_blender_code or headless CLI.
"""

import importlib
import math
import os
import statistics
import sys

REPO_ROOT = "/home/juan/Desktop/Programacion/Proyectos/Portfolio/paintbrushrework"
BLENDER_DIR = os.path.join(REPO_ROOT, ".scratch/sanctuary-debug/blender")
SCRIPTS_DIR = os.path.join(BLENDER_DIR, "scripts/python-ai")
for p in (BLENDER_DIR, SCRIPTS_DIR):
    if p not in sys.path:
        sys.path.insert(0, p)

import bpy
import blender_stroke_kit as kit
import python_ai_builder as pb

importlib.reload(kit)
importlib.reload(pb)

EXPECTED_LAYERS = (
    "terrace_solid",
    "pool_water",
    "pool_glint",
    "robot_head_solid",
    "robot_head_glow",
    "robot_torso_solid",
    "robot_torso_glow",
    "robot_left_arm",
    "robot_right_arm",
    "robot_hover_wave_0",
    "robot_hover_wave_1",
    "robot_hover_wave_2",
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
    print(f"  Total strokes: {len(strokes)} (SURFACE={len(surf)}) | Dry brushes: {len(dry)} (must be 0)")
    print(
        f"  Curvature non-zero: {len(curv_nz)}/{len(surf)} "
        f"({100.0 * len(curv_nz) / max(1, len(surf)):.1f}%) "
        f"| max |kAlong|={max(k_a):.3f}, max |kAcross|={max(k_c):.3f}"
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
    layers, _modes = pb.build_python_ai_scene(
        paint_style_id="impasto",
        bake_bvh_ao=True,
        export_json=True,
        save_blend=True,
    )

    # 1. Verify exact layer contract expected by BlenderPythonAiSanctuary
    missing = [k for k in EXPECTED_LAYERS if k not in layers]
    extra = [k for k in layers if k not in EXPECTED_LAYERS]
    print(f"=== Layer Contract Audit === missing={missing} extra={extra}")

    # 2. Verify Proxy_* normals & local articulated Robot bounds (blender-motion-state-inspection)
    proxy_col = bpy.data.collections.get("Guide_Proxies")
    if proxy_col:
        print("=== Proxy Normal & Articulated Bounds Audit (Three.js Y-up, +Z front) ===")
        for obj in sorted(proxy_col.objects, key=lambda o: o.name):
            if obj.type != "MESH" or not obj.data.polygons:
                continue
            ys = [p.normal.z for p in obj.data.polygons]   # Blender Z -> Three.js Y
            zs = [-p.normal.y for p in obj.data.polygons]  # Blender -Y -> Three.js Z
            xs = [v.co.x for v in obj.data.vertices]
            vys = [v.co.z for v in obj.data.vertices]
            vzs = [-v.co.y for v in obj.data.vertices]
            print(
                f"  {obj.name}: faces={len(ys)}, mean_ny={sum(ys)/len(ys):.3f}, mean_nz={sum(zs)/len(zs):.3f} "
                f"| bounds_3js x=[{min(xs):.2f},{max(xs):.2f}] y=[{min(vys):.2f},{max(vys):.2f}] z=[{min(vzs):.2f},{max(vzs):.2f}]"
            )

    # 3. Audit Environment vs Articulated Robot groups separately
    env_strokes = layers["terrace_solid"] + layers["pool_water"]
    robot_solid_strokes = (
        layers["robot_head_solid"]
        + layers["robot_torso_solid"]
        + layers["robot_left_arm"]
        + layers["robot_right_arm"]
    )
    total_all = sum(len(v) for v in layers.values())
    print(f"=== Python & AI Grand Total === {total_all} strokes (target 28k-45k)")
    _audit_surface_group("Environment (terrace_solid + pool_water)", env_strokes)
    _audit_surface_group("Companion Robot (all solid articulated parts)", robot_solid_strokes)

    # 4. Phantom Shadow Guard Audit: center of sapphire pool (r < 2.2) MUST NOT be shadowed by local-origin robot!
    pool_center_ao = [
        s["ao"] for s in layers["pool_water"]
        if math.hypot(s["pos"][0], s["pos"][2]) < 2.2
    ]
    pool_rim_ao = [
        s["ao"] for s in layers["pool_water"]
        if math.hypot(s["pos"][0], s["pos"][2]) > 4.6
    ]
    if pool_center_ao and pool_rim_ao:
        pool_sv = [float(s.get("sunVis", 1.0)) for s in layers["pool_water"]]
        pool_shad_pct = 100.0 * sum(1 for v in pool_sv if v < 0.5) / max(1, len(pool_sv))
        print(
            f"=== BVH Phantom Shadow Guard & Pool Cast Shadow === "
            f"pool_center_mean_ao={sum(pool_center_ao)/len(pool_center_ao):.3f} (expect > 0.85) | "
            f"pool_rim_mean_ao={sum(pool_rim_ao)/len(pool_rim_ao):.3f} (curb contact grounding) | "
            f"pool_sunVis_shadowed (<0.5)={pool_shad_pct:.1f}%"
        )

    sz_mb = os.path.getsize(pb.OUT_JSON_PATH) / (1024 * 1024)
    print(f"  Exported JSON: {pb.OUT_JSON_PATH} ({sz_mb:.2f} MB)")
    return layers


if __name__ == "__main__":
    run_and_audit()
