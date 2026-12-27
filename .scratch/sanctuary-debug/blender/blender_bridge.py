#!/usr/bin/env python3
"""
Local TCP bridge for the 6 live Blender MCP addon instances (127.0.0.1:9876..9881).
Uses serialized fcntl file locking + fast GPUOffScreen.draw_view3d 4-angle rendering
so 6 concurrent subagents never deadlock Blender 5.3's GPU/timer context!

Usage (keep command shapes simple and prefix-matchable — no quotes, no &&, no $VAR):
  python3 .scratch/sanctuary-debug/blender/blender_bridge.py status
  python3 .scratch/sanctuary-debug/blender/blender_bridge.py info <port>
  python3 .scratch/sanctuary-debug/blender/blender_bridge.py exec <port> <python_script_path>
  python3 .scratch/sanctuary-debug/blender/blender_bridge.py look <port> <output_png_path> [distance]
  python3 .scratch/sanctuary-debug/blender/blender_bridge.py run <port> <python_script_path> <output_png_path> [distance]
  python3 .scratch/sanctuary-debug/blender/blender_bridge.py shot <port> <output_png_path> [max_size]
"""

import fcntl
import json
import os
import socket
import sys
from contextlib import contextmanager
from pathlib import Path

SANCTUARY_PORTS = [
    (9876, "origins", "1 · Origins"),
    (9877, "tech", "2 · Technical Journey"),
    (9878, "python-ai", "3 · Python & AI (+ Companion Robot)"),
    (9879, "datahelper", "4 · DataHelper"),
    (9880, "valenhack", "5 · ValenHack"),
    (9881, "data-science", "6 · Data Science"),
]

RENDER_LOCK_PATH = "/tmp/sanctuary_blender_gpu_render.lock"


@contextmanager
def gpu_render_lock():
    os.makedirs(os.path.dirname(RENDER_LOCK_PATH), exist_ok=True)
    with open(RENDER_LOCK_PATH, "w") as lf:
        fcntl.flock(lf.fileno(), fcntl.LOCK_EX)
        try:
            yield
        finally:
            fcntl.flock(lf.fileno(), fcntl.LOCK_UN)


def send_blender_command(port: int, cmd_type: str, params: dict | None = None, timeout: float = 90.0) -> dict:
    payload = json.dumps({"type": cmd_type, "params": params or {}}).encode("utf-8")
    with socket.create_connection(("127.0.0.1", int(port)), timeout=6.0) as sock:
        sock.settimeout(timeout)
        sock.sendall(payload)
        chunks = []
        while True:
            chunk = sock.recv(65536)
            if not chunk:
                break
            chunks.append(chunk)
            raw = b"".join(chunks)
            try:
                return json.loads(raw.decode("utf-8"))
            except (json.JSONDecodeError, UnicodeDecodeError):
                continue
    raw = b"".join(chunks)
    if not raw:
        raise RuntimeError(f"Empty response from Blender on 127.0.0.1:{port}")
    return json.loads(raw.decode("utf-8"))


# Fast, zero-deadlock GPUOffScreen 4-angle contact sheet renderer (uses viewport GPUOffScreen.draw_view3d
# instead of bpy.ops.render.render, avoiding Blender 5.3 multi-instance EEVEE render deadlocks!)
LOOK_COMPOSITE_TEMPLATE = r'''
import bpy, gpu, math, os
import numpy as np
from mathutils import Matrix, Vector

out_path = __OUT_PATH__
custom_dist = __CUSTOM_DIST__
os.makedirs(os.path.dirname(out_path), exist_ok=True)

scene = bpy.context.scene
bpy.context.view_layer.update()

def compute_bounds(ignore_glow=True):
    min_v = Vector((1e9, 1e9, 1e9))
    max_v = Vector((-1e9, -1e9, -1e9))
    cnt = 0
    for obj in scene.objects:
        if obj.hide_get() or obj.hide_render:
            continue
        if obj.type in {'MESH', 'CURVE', 'SURFACE', 'FONT', 'META'}:
            nm = obj.name.lower()
            if ignore_glow and any(k in nm for k in ("glow", "beam", "wash", "wind", "packet", "halo", "bg_edge")):
                continue
            cnt += 1
            for corner in obj.bound_box:
                wc = obj.matrix_world @ Vector(corner)
                min_v.x = min(min_v.x, max(-28.0, wc.x))
                min_v.y = min(min_v.y, max(-28.0, wc.y))
                min_v.z = min(min_v.z, max(-20.0, wc.z))
                max_v.x = max(max_v.x, min(28.0, wc.x))
                max_v.y = max(max_v.y, min(28.0, wc.y))
                max_v.z = max(max_v.z, min(22.0, wc.z))
    return cnt, min_v, max_v

mesh_count, min_v, max_v = compute_bounds(ignore_glow=True)
if mesh_count == 0:
    mesh_count, min_v, max_v = compute_bounds(ignore_glow=False)

if mesh_count == 0:
    center = Vector((0.0, 0.0, 0.0))
    radius = 12.0
else:
    center = (min_v + max_v) * 0.5
    ext = max_v - min_v
    radius = max(5.0, max(ext.x, ext.y, ext.z) * 0.52)

dist = float(custom_dist) if custom_dist > 0 else radius * 1.95

# Locate 3D viewport for GPUOffScreen.draw_view3d
area = region = space = None
for a in bpy.context.screen.areas:
    if a.type == 'VIEW_3D':
        area = a
        space = a.spaces.active
        region = next((r for r in a.regions if r.type == 'WINDOW'), None)
        break

if not area or not space or not region:
    raise RuntimeError("No VIEW_3D found in Blender screen")

r3d = space.region_3d
prev_overlay = space.overlay.show_overlays
prev_shading = space.shading.type

# Use MATERIAL shading with real scene lights + scene world enabled: evaluates full shader
# node trees (Col, Emit, Bump, Roughness, Metallic) & real Sanctuary Sun/Point/World lighting
# in ~15ms via GPUOffScreen without triggering Blender 5.3 multi-instance EEVEE raytrace stalls!
space.shading.type = 'MATERIAL'
space.shading.use_scene_lights = True
space.shading.use_scene_world = True

space.overlay.show_overlays = False
r3d.view_perspective = 'PERSP'

angles = [
    ("front", Vector((0.0, -1.0, 0.22)).normalized()),
    ("three_quarter", Vector((0.66, -0.78, 0.34)).normalized()),
    ("left_three_quarter", Vector((-0.68, -0.74, 0.30)).normalized()),
    ("high_overview", Vector((0.20, -0.72, 0.74)).normalized()),
]

tile_w, tile_h = 640, 480

def make_persp_matrix(fov_y_rad, aspect, near, far):
    f = 1.0 / math.tan(fov_y_rad * 0.5)
    m = Matrix.Identity(4)
    m[0][0] = f / aspect
    m[1][1] = f
    m[2][2] = (far + near) / (near - far)
    m[2][3] = (2.0 * far * near) / (near - far)
    m[3][2] = -1.0
    m[3][3] = 0.0
    return m

win_mat = make_persp_matrix(math.radians(39.6), tile_w / tile_h, 0.2, 1500.0)

tiles = []
offscreen = gpu.types.GPUOffScreen(tile_w, tile_h)
try:
    for idx, (label, direction) in enumerate(angles):
        eye = center + direction * dist
        rot_quat = (center - eye).normalized().to_track_quat('-Z', 'Y')
        cam_mat = Matrix.Translation(eye) @ rot_quat.to_matrix().to_4x4()
        view_mat = cam_mat.inverted()

        offscreen.draw_view3d(
            scene,
            bpy.context.view_layer,
            space,
            region,
            view_mat,
            win_mat,
            do_color_management=True,
        )
        buf = offscreen.texture_color.read()
        buf.dimensions = tile_w * tile_h * 4
        px = np.asarray(buf, dtype=np.float32).reshape((tile_h, tile_w, 4)) / 255.0
        tiles.append(px)

    # Leave the live user viewport nicely framed on the hero 3/4 view!
    hero_eye = center + angles[1][1] * (dist * 0.95)
    r3d.view_location = center
    r3d.view_distance = dist * 0.95
    r3d.view_rotation = (center - hero_eye).normalized().to_track_quat('-Z', 'Y')
finally:
    offscreen.free()
    space.overlay.show_overlays = prev_overlay

top_row = np.concatenate([tiles[0], tiles[1]], axis=1)
bot_row = np.concatenate([tiles[2], tiles[3]], axis=1)
grid = np.concatenate([bot_row, top_row], axis=0)

out_img = bpy.data.images.new("__MCP_GridOut", tile_w * 2, tile_h * 2, alpha=True)
out_img.pixels.foreach_set(grid.ravel())
out_img.filepath_raw = out_path
out_img.file_format = 'PNG'
out_img.save()
bpy.data.images.remove(out_img)

print(f"Saved 2x2 4-angle sheet ({tile_w*2}x{tile_h*2}) -> {out_path} | center={tuple(round(v,2) for v in center)} dist={dist:.2f}")
'''


def cmd_status() -> int:
    ok_all = True
    for port, sid, label in SANCTUARY_PORTS:
        try:
            send_blender_command(port, "ping", timeout=4.0)
            info = send_blender_command(port, "get_scene_info", timeout=6.0)
            res = info.get("result", {})
            print(
                f"[OK]   127.0.0.1:{port} | {label:<36} | "
                f"scene='{res.get('name', '?')}' objects={res.get('object_count', '?')} mats={res.get('materials_count', '?')}"
            )
        except Exception as exc:
            ok_all = False
            print(f"[FAIL] 127.0.0.1:{port} | {label:<36} | {exc}")
    return 0 if ok_all else 1


def cmd_info(port: int) -> int:
    resp = send_blender_command(port, "get_scene_info", timeout=15.0)
    print(json.dumps(resp, indent=2))
    return 0 if resp.get("status") == "success" else 1


def cmd_exec(port: int, script_path: str) -> int:
    p = Path(script_path)
    if not p.is_file():
        print(f"Script not found: {script_path}", file=sys.stderr)
        return 2
    code = p.read_text(encoding="utf-8")
    with gpu_render_lock():
        resp = send_blender_command(port, "execute_code", {"code": code}, timeout=120.0)
    if resp.get("status") == "success":
        res = resp.get("result", {})
        out = res.get("result", "") if isinstance(res, dict) else str(res)
        if out:
            print(out, end="" if out.endswith("\n") else "\n")
        return 0
    print(f"Blender error on port {port}: {resp.get('message')}", file=sys.stderr)
    return 1


def cmd_look(port: int, out_path: str, distance: float = 0.0) -> int:
    abs_out = str(Path(out_path).resolve())
    code = (
        LOOK_COMPOSITE_TEMPLATE
        .replace("__OUT_PATH__", repr(abs_out))
        .replace("__CUSTOM_DIST__", repr(float(distance)))
    )
    with gpu_render_lock():
        resp = send_blender_command(port, "execute_code", {"code": code}, timeout=60.0)
    if resp.get("status") == "success":
        res = resp.get("result", {})
        out = res.get("result", "") if isinstance(res, dict) else str(res)
        print(out.strip())
        return 0
    print(f"Blender look error on port {port}: {resp.get('message')}", file=sys.stderr)
    return 1


def cmd_run(port: int, script_path: str, out_path: str, distance: float = 0.0) -> int:
    rc = cmd_exec(port, script_path)
    if rc != 0:
        return rc
    return cmd_look(port, out_path, distance)


def cmd_shot(port: int, out_path: str, max_size: int = 960) -> int:
    abs_out = str(Path(out_path).resolve())
    os.makedirs(os.path.dirname(abs_out), exist_ok=True)
    with gpu_render_lock():
        resp = send_blender_command(
            port,
            "get_viewport_screenshot",
            {"filepath": abs_out, "max_size": int(max_size), "format": "png"},
            timeout=45.0,
        )
    print(json.dumps(resp, indent=2))
    return 0 if resp.get("status") == "success" else 1


def main() -> int:
    if len(sys.argv) < 2:
        print(__doc__)
        return 1
    action = sys.argv[1]
    if action == "status":
        return cmd_status()
    if action == "info" and len(sys.argv) >= 3:
        return cmd_info(int(sys.argv[2]))
    if action == "exec" and len(sys.argv) >= 4:
        return cmd_exec(int(sys.argv[2]), sys.argv[3])
    if action == "look" and len(sys.argv) >= 4:
        dist = float(sys.argv[4]) if len(sys.argv) >= 5 else 0.0
        return cmd_look(int(sys.argv[2]), sys.argv[3], dist)
    if action == "run" and len(sys.argv) >= 5:
        dist = float(sys.argv[5]) if len(sys.argv) >= 6 else 0.0
        return cmd_run(int(sys.argv[2]), sys.argv[3], sys.argv[4], dist)
    if action == "shot" and len(sys.argv) >= 4:
        ms = int(sys.argv[4]) if len(sys.argv) >= 5 else 960
        return cmd_shot(int(sys.argv[2]), sys.argv[3], ms)
    print(__doc__, file=sys.stderr)
    return 1


if __name__ == "__main__":
    sys.exit(main())
