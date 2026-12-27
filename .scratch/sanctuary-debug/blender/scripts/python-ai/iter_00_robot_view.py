import bpy

for obj in bpy.data.objects:
    if obj.name.startswith("Strokes_") and not obj.name.startswith("Strokes_robot_"):
        obj.hide_viewport = True
        obj.hide_render = True
bpy.context.view_layer.update()
print("Isolated Companion Robot for close-up inspection.")
