"""
Startup script executed inside Blender via:
  /usr/bin/blender -P .scratch/sanctuary-debug/blender/start_blender_instance.py -- <port>
Binds BlenderMCPServer directly to 127.0.0.1:<port> once Blender's UI timer starts.
"""
import sys
import bpy

port = 9876
if "--" in sys.argv:
    after = sys.argv[sys.argv.index("--") + 1:]
    if after:
        port = int(after[0])


def _bind_port():
    import blender_mcp

    scene = getattr(bpy.context, "scene", None)
    if scene is None:
        return 0.3

    existing = getattr(bpy.types, "blendermcp_server", None)
    if existing is not None:
        if existing.running and existing.port == port and existing.is_serving():
            scene.blendermcp_server_running = True
            return None
        try:
            existing.stop()
        except Exception:
            pass

    srv = blender_mcp.BlenderMCPServer(host="127.0.0.1", port=port)
    bpy.types.blendermcp_server = srv
    srv.start()
    scene.blendermcp_server_running = srv.running
    print(f"[SanctuaryStudio] Bound BlenderMCPServer on 127.0.0.1:{port} (running={srv.running})")
    return None if srv.running else 0.5


bpy.app.timers.register(_bind_port, first_interval=0.8, persistent=True)
