# 05: Painted Python & AI, Data Science, Fine-Brush Glider, and Companion Robot

**What to build:** Complete the painterly conversion of the remaining discipline `Sanctuaries` (`Python & AI` and `Data Science`) using `Stroke Cloud`, dormant `Underpainting`, and wet `Paint Front` awakening, and sculpt both the `Companion Robot` and the visitor's `Glider` (including its slipstream trails and harmonic pulse) out of fine-scale form-following brushstrokes so every hero craft and character belongs natively to the painting.

**Blocked by:** 04: Painted Origins and Technical Journey Sanctuaries with Paint Front Reveal

**Status:** done

- [x] `Python & AI` (floating stone terrace, concentric ripple pool with water reflections/glints, and stepped pedestals) renders purely as a `Stroke Cloud` world with dormant `Underpainting`, `Paint Front` awakening, and its `Sanctuary Palette`.
- [x] `Data Science` (asymmetric alpine wildfire massif, dual-weight topographic contour strokes, nocturnal conifers and shrubs, mossy outcrops, and terrain-deflected aerodynamic wind ribbons) renders purely as a `Stroke Cloud` world with dormant `Underpainting`, `Paint Front` awakening, and its `Sanctuary Palette`.
- [x] The `Companion Robot` in `Python & AI` preserves all hover, head-tracking, arm-gesture, and conversational Q&A reaction animations while rendered with fine-brush sculptural strokes (`liner`, `flat`, and `dab` over an underpainted core) and painted ripple rings rather than untextured PBR plastic.
- [x] The `Glider` preserves 3rd-person/1st-person camera modes, banking physics, thruster ribbons, `Entry Portal` crossing surge, and harmonic pulse ripple while rendered with fine-brush sculptural strokes and painterly brushstroke trails.

## Comments

- Replaced all transitional PBR meshes in `src/scene/DisciplineSanctuariesSlot.jsx` (~2,480 lines removed) with pure `Stroke Cloud` `<PythonAiSanctuary />` (`src/paint/worlds/pythonAiStrokes.js`, `PythonAiSanctuary.jsx`) and `<DataScienceSanctuary />` (`src/paint/worlds/dataScienceStrokes.js`, `DataScienceSanctuary.jsx`), aligned to `getSanctuaryDioramaYaw`, dormant `Underpainting` → wet `Paint Front` awakening, and `+Z` `Entry Portal` aperture clipping/sealing.
- Replaced `src/scene/CompanionDrone.jsx` (~650 lines of legacy PBR ceramic/plastic meshes removed) with `<PaintedCompanionRobot />` (`src/paint/actors/companionRobotStrokes.js`, `PaintedCompanionRobot.jsx`), sculpting articulated `head`, `torso`, `leftArm`, `rightArm`, 3 squircle hover ripple rings, and expanding Q&A reaction ring from fine-scale `flat`, `liner`, and `dab` brushstrokes while preserving all hover, gaze-tracking, arm-wave, Q&A reaction, and pointer-picking interactions.
- Replaced `src/scene/PlayerShip.jsx` (~2,200 lines of legacy PBR/GLSL1 meshes removed) with `<PaintedGlider />` (`src/paint/actors/gliderStrokes.js`, `PaintedGlider.jsx`), sculpting the teardrop fuselage, crescent gull-wings, optical canopy specular glints, dorsal fin, seam inlays, warm diffuser core, dynamic world-space painterly thruster/wingtip trails, 6-stream `Entry Portal` crossing plasma brushstrokes, ambient flight motes, and concentric harmonic pulse ripple rings.
- Aligned local `paintRuntimeRef.pointLightPos` enrichment cleanly (`Python & AI` / `Companion Robot` → slot `3`, `Data Science` thermal summit → slot `6`, `Glider` tail/pulse → slot `7` yielding to `tech` portal glow when docked near `tech`).
- Verified via `node --test tests/*.test.js` and `npm run build` with zero errors (`withCook2` untouched).
