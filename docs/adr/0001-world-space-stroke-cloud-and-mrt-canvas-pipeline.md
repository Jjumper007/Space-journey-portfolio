# World-Space 3D Stroke Cloud and Custom MRT Canvas Pipeline

Instead of applying a 2D screen-space painterly filter (such as Kuwahara or anisotropic blur) over the existing PBR meshes and `@react-three/postprocessing` stack, we represent the 3D scene directly as world-anchored instanced 3D brushstrokes (`Stroke Cloud`) writing into a dual-target WebGL2 framebuffer (`color` + `aux` height/depth/coverage) composited by a custom canvas-weave and impasto-relief pass. Screen-space oil filters swim during 3D flight and smear silhouettes, whereas world-space brush strips preserve true parallax, bristle direction along surface contours, wet-edge `Paint Front` reveals, and physical impasto lighting.

## Consequences

- Legacy PBR procedural textures (1024px Sobel mineral normal/roughness maps, leaf/pine cutout atlases), solid underlying biome meshes duplicated by strokes, stacked additive bokeh/mist planes, and the `@react-three/postprocessing` / `postprocessing` anamorphic lens pipeline are removed rather than layered underneath, preventing overdraw and visual mud.
- High-precision typography (20-node interactive graph labels and code tokens) flags `pass` in the auxiliary buffer so text remains crisp atop the painted scene without impasto normal distortion.
