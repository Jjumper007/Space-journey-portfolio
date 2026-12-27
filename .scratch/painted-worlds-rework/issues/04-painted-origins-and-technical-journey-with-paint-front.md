# 04: Painted Origins and Technical Journey Sanctuaries with Paint Front Reveal

**What to build:** Rebuild the `Origins` and Recommended `Technical Journey` `Sanctuaries` purely as volumetric 3D `Stroke Cloud` worlds (removing underlying duplicate PBR meshes), introducing the dormant `Underpainting` sketch state, the live wet-bristle `Paint Front` awakening sweep, and smooth per-`Sanctuary Palette` atmospheric transitions as the `Glider` flies between `Sanctuaries`.

**Blocked by:** 03: End-to-End 3D Stroke Cloud and MRT Canvas Pipeline on Sky Dome and Entry Portal

**Status:** done

- [x] `Origins` (floating rock mass, mossy terrace, stepped rune monolith, upward light beam, orbital ribbons, cascading waterfalls, hanging roots, and bioluminescent flora) is constructed entirely from layered `Stroke Cloud` passes (`knife` rock planes, `impasto`/`dab` moss and flora, animated water/glow strokes) with strict `Entry Portal` aperture masking before crossing.
- [x] `Technical Journey` (continuous sunset dune plain, boulders, architectural crystal portal frame and recessed steles, wind-swaying reeds, and flowing 3D code stream) is constructed from `Stroke Cloud` passes, while its 3D code glyph tokens use the auxiliary `pass` flag so code characters remain legible without impasto smear.
- [x] Dormant `Sanctuaries` appear from afar in muted earthy/charcoal `Underpainting` over the canvas ground rather than popping in from empty air or showing full saturation prematurely.
- [x] Crossing the `Entry Portal` into `Origins` or awakening a `Sanctuary` via proximity/orbit/harmonic pulse triggers a spatial `Paint Front` wave that draws the full-color strokes from base to bristle tip with a glistening wet-paint specular edge that dries smoothly over ~2.5 seconds.
- [x] Atmospheric light, fog pigment, sky tint, and canvas ground smoothly interpolate toward the nearest/focused `Sanctuary Palette` during flight.

## Comments

- Rebuilt `Origins` as pure volumetric 3D `Stroke Cloud` passes in `src/paint/worlds/originsStrokes.js` and `src/paint/worlds/OriginsSanctuary.jsx`: `knife` planar rock strata (`under`/`main`/`top` passes), `dab`/`blade` mossy terrace and wind-swaying grass, stepped rune monolith and companion stele with `body == 3` Gold Leaf runes and spiral volutes, upward light beam and `Halo` flares, 4 rotating orbital brushstroke ribbons, 8 drifting veined mineral fragments, 4 animated cascading waterfall ribbons + void vapor washes, hanging roots, underside turquoise crystals, bioluminescent flora, 100% `portalClip` + sealed aperture culling, and zero underlying PBR island/Ringed World meshes.
- Rebuilt `Technical Journey` as pure volumetric 3D `Stroke Cloud` passes in `src/paint/worlds/techJourneyStrokes.js` and `src/paint/worlds/TechJourneySanctuary.jsx` aligned to `getSanctuaryDioramaYaw('tech')`: continuous sunset dune plain (`under`/`main`/`top`), 46 sculpted sandstone-basalt boulders, architectural crystal portal frame with Gold Leaf quartz bevels and optical caustic washes, 2 misty recessed background steles, low-horizon sunset sun `Halo` rings, wind-swaying backlit painted reeds, and 5 S-curve code stream filaments + 105 crisp 3D code glyph cards patched via `mrtMaterialPatch.js` (`mode: 'pass'`, `gAux.b = -1.0`).
- Implemented live dormant `Underpainting` → spatial `Paint Front` awakening wave (`createPaintFrontController` / `stepPaintFrontController`, `frontAt`, glistening wet leading edge drying over ~2.5s via `wet = exp(-age / 2.5)`).
- Added `src/paint/atmosphereController.jsx` and wired `OriginsSanctuary`, `TechJourneySanctuary`, `AtmosphereController`, `DisciplineSanctuariesSlot.jsx` (extracted transitional `python-ai` + `data-science`), and `ProjectSanctuaryBasesSlot.jsx` (clean slot for Ticket 06) inside `src/scene/SectorNodes.jsx`.
- Verified: `node --test tests/*.test.js` (`27/27` passing, including `tests/ticket04Worlds.test.js` `4/4`) and `npm run build` clean (`1758 modules`, `2.20s`, 0 errors).
