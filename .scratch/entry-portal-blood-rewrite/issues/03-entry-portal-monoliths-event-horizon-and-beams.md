# 03: Entry Portal Architecture — Anchor Monoliths, Event Horizon, Plasma, and Alignment Beams

**What to build:** Ahead of the `Entry Corridor` at `z = 0`, the full `Entry Portal` comes alive purely as world-space `Stroke Clouds`: eight carved volcanic `Anchor Monoliths` inscribed with glowing runic motifs, a swirling fiery `Event Horizon` vortex whose iris dilates and closes reversibly as the visitor crosses, perimeter electric plasma arcs and sparks linking the monolith ring, and collimated vertical and horizontal `Alignment Beams` that part cleanly on approach.

**Blocked by:** 02: Reversible First-Person Threshold Flight and Entry Corridor

**Status:** resolved

- [x] Eight faceted volcanic `Anchor Monoliths` ring the `Entry Portal` (`ringRadius ~ 13.6`) with layered knife/flat surface `Stroke Clouds`, warm crimson-amber inward bounce pigment, and carved gold-leaf plus additive molten runic polyline motifs on their front tablets.
- [x] The `Event Horizon` renders layered indigo cosmic pockets, logarithmic crimson-vermilion-amber spiral vortex arms (`SWIRL` motion), and star specks whose inner iris dilates smoothly with the reversible portal aperture radius and fades out once fully open, rotating subtly over time.
- [x] Closed Catmull-Rom perimeter electric plasma arcs (`PULSE` motion) and jumping paint sparks link all eight `Anchor Monoliths`, while vertical and horizontal collimated `Alignment Beams` plus concentric diffraction halo rings span the threshold and retract outward cleanly as the visitor approaches within the corridor gate.
- [x] Dynamic fiery core point lighting from the `Entry Portal` illuminates nearby `Anchor Monoliths` and `Entry Corridor` stone facets in proportion to iris progress and distance fade.
- [x] Native `blood test` suites verify deterministic `Stroke Cloud` generation for all `Entry Portal` batches, monolith ring clearance, runic stroke placement, and batch visibility/iris/retraction uniforms across approach, crossing, and reverse retreat.

## Comments

### 2026-12-29 — Ticket 03 Integrated & Verified

- Integrated `entry_portal.blood` and `entry_portal_tests.blood` into `painted_ignition` and wired all 5 Entry Portal draw batches (`monolith_solid`, `vortex_solid`, `vortex_additive`, `rim_plasma_additive`, `alignment_beams_additive`) plus dynamic fiery core point lighting (`compute_entry_portal_point_light`) into `wasm_abi.blood` and `wasm_abi_tests.blood`.
- Embedded `EntryPortalBatchSlots` (`@repr(C) @derive(Copy)`) in `EngineState` (`436` bytes total, zero heap pointers) and emitted portal batches after `Entry Corridor` solid marker stones and before `Entry Corridor` additive wisps.
- Final verification:
  - `blood test`: **53/53 passed** (`failed=0, skipped=0, refused=0`), including `@budget(max_heap_allocs: 0)` directly on `write_entry_portal_batches` and on `@export ignition_frame` across 90 mixed frames.
  - `blood check`: **ok**; `blood lint`: **0 errors, 0 warnings**.
  - `./scripts/build-wasm.sh`: `web/painted_ignition.wasm` (**209,465 bytes**, **0 JS imports**).
  - Node.js WASM smoke test confirmed `Entry Portal` `iris_radius` (`0 -> 7.4 -> 13.49 -> faded -> 0`), `Alignment Beams` `retract_radius` (`0 -> 13.33 -> culled at z=0 -> 0`), and dynamic fiery core point light (`2.26 -> 2.57 -> 2.74 -> 2.87 -> 2.07`) across `z = 46 -> 12 -> 0 -> -20.5 -> 46` with zero linear-memory growth.
