# 02: Forward Sanctuary Fan Layout and Sightline Alignment

**What to build:** Reorganize the spatial topology of the inner universe so that after crossing the `Entry Portal` into `Origins`, all five downstream `Sanctuaries` open ahead in a continuous panoramic `Sanctuary Fan` in the `-Z` hemisphere with unobstructed `Celestial Body` sightlines, front-facing arrival angles, non-crossing `One Thread` paths, distant horizon visibility from `Origins`, and synchronized HUD wayfinding.

**Blocked by:** 01: Workspace Isolation and Legacy Bloatware Prefactor

**Status:** done

- [x] `Entry Portal` remains the threshold between the `+Z` `Entry Corridor` and the `-Z` inner universe, with `Origins` positioned directly ahead on `-Z` as the root of the `Sanctuary Fan`.
- [x] All five downstream `Sanctuaries` (`Technical Journey` as Recommended first branch, `Python & AI`, `DataHelper`, `ValenHack`, and `Data Science`) are arranged in a continuous forward `-Z` panoramic fan radiating from `Origins`, with zero `Sanctuaries` left behind on `+Z`.
- [x] Distant `Celestial Bodies` (including the ringed world behind `Origins` and the distant banded giant) are positioned deep behind the `Sanctuary Fan` so no `Sanctuary` or `One Thread` branch occludes or collides with them.
- [x] Every `Sanctuary` diorama faces its natural approach direction from `Origins`, and both `One Thread` branches and the continuous guided tour spline sweep across the fan without self-intersections or overshooting waypoints.
- [x] From `Origins`, all five downstream `Sanctuaries` are visible as distant horizon silhouettes without an abrupt 88-unit pop-in cutoff, while remaining strictly sealed behind the `Entry Portal` aperture whenever the camera is on the `+Z` `Entry Corridor` side.
- [x] The HUD constellation minimap, timeline milestones, compass bearings, and deterministic camera shot presets reflect the new `Sanctuary Fan` coordinates and framing.

## Comments

Implemented the deterministic forward `-Z` `Sanctuary Fan` topology and sightline alignment across the scene, navigation, and HUD layers:

- **Canonical Spatial Module (`src/paint/sanctuaryFanMath.js`)**:
  - Preserved `Entry Portal` at `[0, 0, 0]` (`startPosition: [0, 1.4, 36]`, `introCameraPos: [0, 2.2, 46]`) and `Origins` at `[0, 0, -56]` (`arrivalPosition: [0, 1.2, -20.5]`).
  - Arranged all five downstream `Sanctuaries` in a continuous forward `-Z` panoramic fan radiating from `Origins` (`z <= -128`, zero `+Z` sanctuaries, monotonic azimuth sweep `+47.9°` to `-49.4°`, pairwise clearance `>= 53.9u`, all 5 framing cleanly within 16:9 FOV from `Origins` arrival):
    - `tech` (`Technical Journey`, Recommended first branch): `[82, -6, -130]` (`yaw = -0.836 rad`)
    - `python-ai` (`Python & AI`): `[48, 12, -168]` (`yaw = -0.405 rad`)
    - `datahelper` (`DataHelper`): `[0, -10, -184]` (`yaw = 0 rad`)
    - `valenhack` (`ValenHack`): `[-48, 8, -166]` (`yaw = +0.411 rad`)
    - `data-science` (`Data Science`): `[-84, -5, -128]` (`yaw = +0.862 rad`)
  - Positioned `Celestial Bodies` deep and high behind the fan on balanced opposite flanks: `Origins`' Ringed `Celestial Body` at `[-28, 64, -254]` (local `[-28, 68.4, -198]`, nebula pushed to local `[0, 26, -245]`) and `SpaceBackdrop`'s Banded Giant at `[178, 68, -264]`.
  - Computed front-facing `dioramaYaw` orientations and `Origins`-based arrival standoffs, non-overshooting & non-crossing `One Thread` branch waypoints, non-self-intersecting guided tour spline control points, deterministic shot presets (`S01`–`S05`), and `-Z` minimap projection/SVG branch path helpers.
- **Scene & HUD Integration**:
  - Wired `sanctuaryFanMath.js` into `src/data/portfolioData.js`, `src/state/gameState.js`, `src/scene/FlightController.jsx` (replacing legacy radial `center.negate()` standoffs and centering the soft orbital boundary on `Origins`), `src/scene/SectorNodes.jsx` (removing the 88u pop-in cutoff while enforcing strict `+Z` `Entry Portal` aperture sealing, updating Ringed Celestial Body placement & fan-wide visibility, applying front-facing diorama yaws), `src/scene/SpaceBackdrop.jsx` (repositioning & portal-sealing Banded Giant), `src/scene/SpatialGraphs3D.jsx` (removing 95u pop-in cutoff, enforcing `+Z` portal sealing, rotating `ValenHack`/`DataHelper` to face `Origins`), `src/scene/CompanionDrone.jsx` (portal sealing on `+Z`), and `src/ui/GameHUD.jsx` (constellation minimap projection + branch paths + synchronized `TOUR_STOP_ORDER`).
- **Verification**:
  - `node --test tests/sanctuaryFan.test.js`: 9/9 passing (all workspace tests: 27/27 passing).
  - `npm run build`: clean production bundle (`1744 modules`, `2.12s`, zero errors).
