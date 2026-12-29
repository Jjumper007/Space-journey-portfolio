# World-Space 3D Stroke Cloud and Custom MRT Canvas Pipeline

Instead of applying a 2D screen-space painterly filter (such as Kuwahara or anisotropic blur) over standard PBR meshes, we represent the 3D scene directly as world-anchored instanced 3D brushstrokes (`Stroke Cloud`) writing into a dual-target WebGL2 framebuffer (`color` + `aux` height/depth/coverage) composited by a custom canvas-weave and impasto-relief pass. Screen-space oil filters swim during 3D flight and smear silhouettes, whereas world-space brush strips preserve true parallax, bristle direction along surface contours, wet-edge `Paint Front` reveals, and physical impasto lighting.

## Consequences

- Underlying solid biome meshes, procedural PBR normal/roughness maps, and stacked additive mist planes are omitted rather than layered underneath, preventing overdraw and visual mud.
- High-precision 3D typography flags pass-through in the auxiliary buffer so text remains crisp atop the painted scene without impasto normal distortion.
