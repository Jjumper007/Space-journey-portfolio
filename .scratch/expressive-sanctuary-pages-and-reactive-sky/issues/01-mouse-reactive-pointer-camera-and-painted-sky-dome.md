# 01: Mouse-Reactive Pointer State, Camera Micro-Parallax & Painted Sky Dome Current

**What to build:** Make the 3D painted universe respond organically to the desktop cursor across the `Entry Corridor`, `One Thread`, and every `Sanctuary Page`. Moving the mouse drives (1) a smooth, bounded camera micro-parallax (`±1.8°` yaw / `±1.1°` pitch) and (2) a localized painterly current and subtle wet-pigment gloss shimmer on the `Painted Sky Dome` brushstrokes around the pointer, harmonized across all five `Paint Styles`. Expose the same smoothed pointer state so downstream 2D editorial layers can consume multi-plane micro-parallax without triggering React re-renders. All pointer reactions pause cleanly during free-flight pointer drag, deterministic camera overrides, coarse/touch pointers, and `prefers-reduced-motion`.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] A pure pointer-reactivity module normalizes screen coordinates to `[-1, 1]`, applies exponential damping and velocity decay, computes bounded camera yaw/pitch parallax (`±1.8°` / `±1.1°`) and multi-plane 2D offsets (`±6px` headline, `±10px` emblem, `±3px` body/metrics), and zeros all outputs immediately when dragging, under a camera override, on coarse/touch pointers, or under `prefers-reduced-motion`.
- [x] The shared 60fps mutable world state tracks live smoothed pointer coordinates, velocity, and influence without causing React re-renders.
- [x] The flight camera rig applies the damped camera micro-parallax during `Entry Corridor` idle, `One Thread` cruise, and `Sanctuary` 3-act framing, yielding immediately to free-flight drag, breakaway movement keys, and deterministic camera overrides.
- [x] The `Stroke Cloud` shader contract exposes pointer NDC and velocity uniforms with safe zero defaults, preserves dual-target WebGL2 MRT `gAux` output, and deflects `Painted Sky Dome` brushstrokes with a localized current and subtle wet-pigment shimmer coherent across all five `Paint Styles`.
- [x] Automated tests cover the pure pointer-reactivity seam (bounds, damping, velocity decay, safety zeroing) and the `Painted Sky Dome` shader uniform/MRT contract, and the full test suite + production build pass.
