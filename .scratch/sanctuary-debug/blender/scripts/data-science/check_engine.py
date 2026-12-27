import bpy
s = bpy.context.scene
engines = [e.identifier for e in s.render.bl_rna.properties["engine"].enum_items]
print("Current engine:", s.render.engine, "Available:", engines)
if hasattr(s, "eevee"):
    print("eevee samples:", getattr(s.eevee, "taa_render_samples", "?"))
if hasattr(s, "cycles"):
    print("cycles samples:", getattr(s.cycles, "samples", "?"), "device:", getattr(s.cycles, "device", "?"))
