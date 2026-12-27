# 02: Dual-Threshold Painted Sky Dome with Full Brushstroke Coverage Beyond Entry Portal

**What to build:** Transform the `Painted Sky Dome` into a threshold-aware dual celestial vault that preserves the current sparse brushwork over dark tinted canvas while in the `Entry Corridor`, previews a 100%-brushstroke-covered inner sky vault through the open `Entry Portal` iris like a dimensional window, and smoothly wraps the entire `360°` sky upon crossing into the inner universe—woven from `3x–4x` smaller coherent directional brushstrokes in rich nocturnal pigments with zero bare solid-color background gaps.

**Blocked by:** 01: Expanded Panoramic Sanctuary Fan and Scaled Flight Envelope

**Status:** done

- [x] While the visitor is on the `Entry Corridor` side of the `Entry Portal`, the surrounding exterior sky retains its current sparse brushstroke composition over dark canvas, while looking through the open circular aperture of the `Entry Portal` already reveals the dense inner `Painted Sky Dome` clipped cleanly to the portal iris without leaking outside the ring.
- [x] Upon crossing the `Entry Portal` threshold into the inner universe, the dense inner `Painted Sky Dome` wraps `360°` smoothly so looking in any direction—including back toward the portal—displays full brushstroke coverage with zero bare flat solid background gaps.
- [x] The inner `Painted Sky Dome` is woven from `3x–4x` smaller (`~1°–2°` angular scale) overlapping directional brushstrokes arranged in coherent low-turbulence flow currents (swirling gently around `Celestial Bodies` and sweeping cleanly across the horizon) so individual bristle marks remain crisp and legible.
- [x] The inner sky shifts from the muted charcoal pre-portal atmosphere into rich nocturnal chromatic pigments (deep cobalts, ultramarines, nocturnal teals, and violets that tint subtly toward the active `Sanctuary Palette`) while keeping sky luminance contained in a mid-dark range (`~12%–32%`) well below illuminated `Sanctuary` highlights.
- [x] The expanded, fully covered `Painted Sky Dome` renders via instanced draw calls at steady interactive frame rates across all five `Paint Styles`, with proper GPU resource disposal and automated unit coverage verifying stroke density, scale, and portal-aperture gating.

## Comments

- Implemented pure inner `Painted Sky Dome` builder and dual-threshold portal-aperture gating math in `src/paint/paintedSkyDomeBuilder.js` (2,800 Fibonacci gap-sealing under-weave dabs + 7,800 fine `1.08°–1.86°` coherent directional strokes swirling around both `Celestial Bodies` + 320 nocturnal nebula filaments + 190 stars / 24 concentric halo rings; 100% full-sphere coverage across 1,406 sampled directions including `+Z`; nocturnal pigments within `12%–32%` sRGB luminance).
- Added `uSkyPortalMode` (`0` normal, `1` exterior masked out inside open portal iris, `2` inner masked in strictly inside open portal iris when `uPortalCamZ > 0.25` and unclipped `360°` when `uPortalCamZ <= 0.25`) and luminance-preserving `uSkyPaletteTint` (`0.24`) to `src/paint/strokeCloud.js`, plus watercolour under-weave alpha preservation.
- Wired dual exterior/inner `PaintedSkyDome` instanced meshes, threshold visibility culling, 0-frame-lag portal uniform sync, and complete GPU resource disposal in `src/paint/PaintedSkyAndPortal.jsx`.
- Verified with `tests/paintedSkyDome.test.js` (6/6 passing), full test suite (`node --test tests/*.test.js`, 44/44 passing), and `npm run build`.
