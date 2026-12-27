# 02: Continuous Scroll & Touch-Swipe Navigation Across One Thread and 3-Act Sanctuary Pages

**What to build:** Unify guided scroll/touch-swipe travel along `One Thread` with 3-act `Sanctuary Page` camera choreography and non-blocking free-flight controls (`WASD` and pointer drag), so scrolling or swiping vertically flows seamlessly through `One Thread → Act 1 → Act 2 → Act 3 → Next Sanctuary` (and rewinds in reverse), while keyboard and pointer inputs remain free to pilot the `Glider` at any moment without modal camera hijacking.

**Blocked by:** 01: HUD-less Canvas Prefactor, Minimal Audio Control, and Unified Grotesk Design System

**Status:** done

- [x] Scrolling with a wheel/trackpad or swiping vertically on a touch screen advances smoothly from the `Entry Corridor` through the `Entry Portal` into `Origins`, steps sequentially through Acts `1 → 2 → 3` of `Origins`'s `Sanctuary Page`, and upon scrolling past Act 3 glides continuously along `One Thread` into the next `Sanctuary` across the entire `Sanctuary Fan` (with upward scroll/swipe rewinding cleanly through acts and `One Thread` segments in reverse).
- [x] Each of the 3 acts in every `Sanctuary` drives a distinct, smooth 3D camera composition that shifts the luminous `Sanctuary` body asymmetrically aside so the opposing viewport zone frames calm, low-luminance `Painted Sky Dome` and atmospheric silhouette-cushion negative space ready for frameless typography.
- [x] Active free-flight maneuvers (`WASD`, arrow keys, `Q`/`C`, `Shift` dash, or pointer drag) never get hijacked when flying past a `Sanctuary`: passing close awakens its `Paint Front` without stealing the camera, and in free flight a `Sanctuary Page` opens at Act 1 only when the visitor releases flight controls and settles inside the `Sanctuary`'s arrival envelope (`~0.6s` calm dwell) or clicks/taps the `Sanctuary` directly.
- [x] At any instant while inside any act of a `Sanctuary Page`, pressing flight movement keys or dragging the pointer immediately hands control back to free `Glider` flight and dismisses the `Sanctuary Page` smoothly without requiring `Escape` or a back button (`Escape` also exits to calm hovering flight).
- [x] During `Sanctuary Page` acts, the `Glider` glides smoothly to an unobtrusive peripheral/behind-camera berth so it never blocks the `Sanctuary` diorama or 3D graphs, re-entering the frame naturally on departure, while `One Thread` and `Entry Portal` attenuate smoothly rather than popping on/off abruptly; deterministic camera shot presets continue to work and automated navigation tests pass.

## Comments

- **Verifier (`verifier`)**: Verified Ticket 02 across both parallel slices (`t02-choreo` and `t02-flight`, including follow-up modifier-key guard fix in `FlightController.jsx` `onKeyDown`).
  - `node --test tests/*.test.js`: 69/69 passing (0 failed).
  - `npm run build`: succeeded cleanly in 2.36s (1774 modules transformed).
  - Confirmed pure monotonic 1D timeline (`scrollTimelineMath.js`) across `Entry Corridor -> Entry Portal -> Origins (Acts 1..3) -> One Thread -> Sanctuary Fan` with symmetric reverse rewind and `±0.02` act hysteresis in `gameState.js`; 18 distinct asymmetric 3-act camera compositions (`sanctuaryCameraChoreography.js`) verified via 16:9 `THREE.PerspectiveCamera` NDC projections including `python-ai` Act 3 `Companion Robot` close-up; continuous wheel + single-touch vertical swipe with damped release inertia in `FlightController.jsx`; non-hijacking free flight + `0.6s` calm post-release dwell / direct click entry + instant movement-key (with modifier-key & interactive-control guards) and `>6px` pointer-drag breakaway + `Escape` calm hover exit; behind-camera `Glider` berth (`dot = -11.5 < 0`) with trail/mote attenuation in `PaintedGlider.jsx`; smooth exponential opacity damping replacing `!focusedNodeId` boolean pops in `PaintedSkyAndPortal.jsx` and `CoreLaserCross.jsx`; and deterministic `SHOT_PRESETS` / `cameraOverride` bypass intact.
