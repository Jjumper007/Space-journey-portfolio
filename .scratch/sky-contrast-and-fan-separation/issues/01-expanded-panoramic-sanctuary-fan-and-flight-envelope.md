# 01: Expanded Panoramic Sanctuary Fan and Scaled Flight Envelope

**What to build:** Expand the downstream `Sanctuary Fan` radially (`~1.75x`) and open its horizontal panoramic arc (`~±52°`) so the five downstream `Sanctuaries` have wide physical and visual breathing room (`~115–130` units between neighbors) while keeping the initial `Entry Portal` to `Origins` crossing compact, scaling the surrounding celestial envelope, free-flight bounds, `Glider` cruise/boost speeds, HUD wayfinding, and deterministic camera presets in lockstep.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] The `Entry Portal` threshold and `Origins` root position remain compact so the initial `Entry Corridor` crossing pace is unchanged, while the five downstream `Sanctuaries` (`Technical Journey`, `Python & AI`, `DataHelper`, `ValenHack`, and `Data Science`) expand outward from `Origins` across a wider panoramic arc (`~±50°–54°`) with at least `110` units of 3D clearance between every pair of neighboring `Sanctuaries`.
- [x] Both `Celestial Bodies`, the `Painted Sky Dome` radius, and the camera far clipping plane scale outward beyond the expanded `Sanctuary Fan` so neither `Sanctuaries` nor `One Thread` branches occlude `Celestial Body` sightlines and zero sky geometry clips during flight across the outer flanks. *(Orchestrator wired `far: CAMERA_FAR_CLIP` in `src/App.jsx`.)*
- [x] Every `Sanctuary` faces its natural approach vector from `Origins`, and all `One Thread` branches plus the continuous guided tour spline reach the expanded arrival standoffs smoothly without self-intersections or overshooting.
- [x] Free-flight orbital bounds and `Glider` cruise/boost speeds scale proportionally so flying between widely separated `Sanctuaries` feels responsive and never hits premature invisible pull-back walls before reaching the outer flanks.
- [x] The HUD constellation minimap projection, compass bearings, deterministic camera shot presets, and automated spatial topology tests pass against the expanded `Sanctuary Fan` geometry.

## Comments

### Implementation Summary
- **Compact Entry Corridor & Origins preserved:** `Entry Portal` `[0, 0, 0]`, `startPosition` `[0, 1.4, 36]`, `Origins` `[0, 0, -56]`, `Origins` arrival `[0, 1.2, -20.5]`.
- **Expanded Downstream `Sanctuary Fan` (`~±52°` arc, `119.4–122.5 u` neighbor clearance):**
  - `tech` (`Technical Journey`): `[188, -12, -202]` — `R_Origins = 238.3 u`, `az = +52.2°`
  - `python-ai` (`Python & AI`): `[112, 22, -288]` — `R_Origins = 258.6 u`, `az = +25.8°`
  - `datahelper` (`DataHelper`): `[0, -16, -320]` — `R_Origins = 264.5 u`, `az = 0.0°`
  - `valenhack` (`ValenHack`): `[-112, 18, -286]` — `R_Origins = 256.5 u`, `az = -26.0°`
  - `data-science` (`Data Science`): `[-190, -10, -200]` — `R_Origins = 238.6 u`, `az = -52.8°`
  - Pairwise neighbor distances: `tech↔python-ai = 119.7 u`, `python-ai↔datahelper = 122.5 u`, `datahelper↔valenhack = 121.9 u`, `valenhack↔data-science = 119.4 u` (all `>= 110 u`, zero mutual silhouette occlusion).
- **Scaled Celestial Envelope & Sky Dome:**
  - `originsRingedWorld`: `[-52, 118, -456]`, `radius = 62`, `ringInnerRadius = 78`, `ringOuterRadius = 132` (outer ring edge `605.9 u` from origin)
  - `bandedGiant`: `[334, 148, -456]`, `radius = 58`, `coronaSize = 212` (outer edge `642.3 u` from origin)
  - `PAINTED_SKY_DOME_RADIUS = 720` (wired in `SpaceBackdrop.jsx` and defaulted in `PaintedSkyAndPortal.jsx`)
  - `FREE_FLIGHT_ORBIT_RADIUS = 420` (wired in `FlightController.jsx`)
  - `CAMERA_FAR_CLIP = 1600` (exported from `sanctuaryFanMath.js` & `portfolioData.js` for `App.jsx`)
- **Flight, Wayfinding & Atmosphere Scaling:**
  - `FlightController.jsx`: `FREE_FLIGHT_ORBIT_RADIUS = 420`, cruise `accel = 48` / `maxSpeed = 46`, boost `accel = 88` / `maxSpeed = 84`, autopilot max speed `68`, `MAX_PULSE_RADIUS = 168`, `PULSE_SPEED = 64`.
  - `sanctuaryFanMath.js`: updated tour spline departure around `Origins`, `projectFanToMinimap` bounds (`x ∈ [-224, 224]`, `z ∈ [-344, 52]`), and `S05` panoramic vista (`cameraPos: [0, 9.5, -16.0]`, `cameraTarget: [0, 6.0, -270.0]`, `fov: 62`).
  - `paintStyleStore.js`: scaled `computeSanctuaryWeights` proximity falloff from `42.0` to `64.0`.
- **Verification:**
  - `node --test tests/sanctuaryFan.test.js`: 9/9 passed.
  - `node --test tests/*.test.js`: 38/38 passed.
  - `npm run build`: clean production build (`dist/` generated in 2.38s).
