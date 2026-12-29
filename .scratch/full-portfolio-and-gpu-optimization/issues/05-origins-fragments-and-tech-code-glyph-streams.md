# 05: Origins Levitating Fragments, Tech Sculptures, and Pass-Through Code Glyph Streams

**What to build:** Visiting `Origins` and `Tech` brings their kinetic details and crisp typographic streams to life: `Origins`' eight mineral fragments and orbital ribbons levitate and revolve around its warm sanctuary core light, while `Tech`'s math and code sculptures float beside two warm/cyan sanctuary point lights and **105 crisp syntax code-glyph cards** flow along 3D stream curves using the `gAux.b = -1.0` pass-through MRT quad pipeline immune to impasto relief distortion and bloom washout.

**Blocked by:** 04: Pre-Interleaved Sanctuary Asset Packer, Progressive Worker Streaming, and Prefix LOD

**Status:** ready-for-agent

- [ ] The WebGL2 host adds the lightweight instanced `PassThroughQuad` MRT program writing `gAux.b = -1.0` (bypassing impasto slope embossing, charcoal contours, bloom extraction, and crepuscular rays per ADR-0001) backed by local `.woff2` *Schibsted Grotesk* and *IBM Plex Mono* fonts copied into the web assets and rasterized into a crisp Canvas2D glyph/label atlas, driven declaratively from Blood's fixed `PassThroughQuad` array in `FramePlan`.
- [ ] In `Origins`, Blood computes per-frame model matrices for all 8 levitating mineral fragment layers (`fragment_0..7`), gentle orbital rotation for the `orbit` ribbon layer, waterfall shimmer, and the warm core point light modulated by `Paint Front` awakening, distance fade, and harmonic pulse boost.
- [ ] In `Tech`, Blood animates the floating `math` sculptures and `code` terminal slates, positions the rotated world-space horizon sun and Hero Crystal Portal point lights, and evaluates the 3D stream curves for all 105 syntax code-glyph cards (smooth entry/exit scale envelopes, lateral spread, flow yaw/roll, and distance/awakening fade) into `FramePlan` pass-through quad instances.
- [ ] Native `blood test` suites verify finite transforms, portal-seal culling, point-light attenuation, and `@budget(max_heap_allocs: 0)` for `Origins` and `Tech` kinetic updates, and browser rendering confirms crisp un-embossed code glyphs atop painterly brushwork.
