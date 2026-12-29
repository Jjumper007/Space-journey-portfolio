# 04: Dual-Threshold Painted Sky Dome and Celestial Bodies

**What to build:** Looking toward the `Entry Portal` from the `Entry Corridor` shows a sparse nocturnal exterior `Painted Sky Dome` with warm crimson-umber nebula wisps outside the portal ring while the dilating `Event Horizon` iris acts as a dimensional window into the dense 100%-brushstroke inner `Painted Sky Dome` and two distant painted `Celestial Bodies`; crossing `z <= 0.25` seamlessly envelops the visitor in the full 360-degree inner painted sky vault.

**Blocked by:** 02: Reversible First-Person Threshold Flight and Entry Corridor

**Status:** resolved

- [x] Blood generates the exterior `Painted Sky Dome` (`skyPortalMode = 1`) and `+Z` corridor nebula wisps: visible over dark tinted canvas in the `Entry Corridor`, cleanly masked out inside the open `Entry Portal` iris, and faded/culled once the visitor crosses into the inner universe (`z <= 0.25`).
- [x] Blood generates the dense inner `Painted Sky Dome` (`skyPortalMode = 2`): 100%-coverage Fibonacci under-weave, coherent low-turbulence directional sky current brushstrokes, painted nebula filaments, and concentric orbiting star halos, strictly clipped to the open `Entry Portal` iris while `z > 0.25` and surrounding the visitor 360 degrees after crossing.
- [x] Both distant `Celestial Bodies`—the backlit ringed world ahead-left (`[-64, 152, -488]`) with layered brushstroke planetary rings and gold-leaf halo, and the banded celestial giant on the right flank (`[338, 164, -488]`)—render purely as portal-clipped `Stroke Clouds` that remain sealed behind the closed portal and can be admired across the inner vault via post-crossing look-around.
- [x] Figure-ground separation adheres to ADR-0002: zero optical Depth-of-Field blur is applied to the inner `Painted Sky Dome` or `Celestial Bodies`, preserving crisp individual sky brushwork at infinity.
- [x] Native `blood test` suites verify dual-threshold sky visibility and opacity transitions across `z > 0.25` vs `z <= 0.25`, portal-seal culling when the aperture is closed, and deterministic stroke counts/bounds for both `Painted Sky Dome` vaults and `Celestial Bodies`.

## Comments

### 2026-12-29 — Ticket 04 Integrated & Verified

- Integrated `sky_dome.blood` and `sky_dome_tests.blood` into `painted_ignition` and wired all 7 sky & celestial draw batches (`exterior_solid`, `exterior_additive`, `corridor_wisps_additive`, `inner_solid`, `inner_additive`, `celestial_solid`, `celestial_additive`) into `wasm_abi.blood` and `wasm_abi_tests.blood`.
- Embedded `SkyDomeBatchSlots` (`@repr(C) @derive(Copy)`) in `EngineState` and added smooth threshold atmosphere palette interpolation (`SANCTUARY_PALETTES['entry-portal']` -> `SANCTUARY_PALETTES.origins` across `z in [+4.0, -8.0]`) so `Entry Corridor` and `Anchor Monoliths` are front-lit (`sunDir.z = +0.712`) while the inner vault and `Celestial Bodies` transition to nocturnal cobalt fill and `-Z` celestial sun (`sunDir.z = -0.620`).
- Final verification:
  - `blood test`: **53/53 passed** (`failed=0, skipped=0, refused=0`), including full `22,218`-stroke initialization across `14` static batches and `@budget(max_heap_allocs: 0)` on `@export ignition_frame`.
  - `blood check`: **ok**; `blood lint`: **0 errors, 0 warnings**.
  - `./scripts/build-wasm.sh`: `web/painted_ignition.wasm` (**209,465 bytes**, **0 JS imports**).
  - Node.js WASM smoke test confirmed dual-threshold sky modes (`[1]` at `z = 46`, `[1, 2]` with 2 `BATCH_FLAG_PORTAL_CLIP` celestial batches at `z = 12`, `[1, 2]` unclipped at `z = 0`, `[2]` only at `z = -20.5`, reversibly back to `[1]` at `z = 46`) with zero linear-memory growth (`18,022,400` bytes).
