# 01: Workspace Isolation and Legacy Bloatware Prefactor

**What to build:** Establish an isolated, runnable copy of the original 3D portfolio inside this rework workspace while leaving the sibling original directory completely untouched, and strip out legacy photographic post-processing, heavy procedural PBR surface maps, and stacked additive mist/bokeh bloatware so the scene boots, builds, and flies cleanly on a lean baseline ready for painterly replacement.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] The original sibling project directory remains 100% unmodified (zero files added, edited, or deleted outside this rework workspace).
- [x] The rework workspace builds and launches independently with all existing flight modes (`Entry Corridor`, `One Thread` scroll glide, free flight, docking, and 3-stage project inspection) working end-to-end.
- [x] Legacy photographic/anamorphic post-processing dependencies and passes (chromatic dispersion lens, barrel warp, film grain, and single-buffer composer) are removed cleanly without runtime errors.
- [x] Redundant heavy procedural PBR texture generators (multi-layer mineral normal/roughness maps and botanical alpha-cutout atlases) and overlapping foreground camera-lens bokeh/mist layers are stripped so no dead visual bloatware remains underneath upcoming painterly rendering.

## Comments

### Implementation Summary (Ticket 01 — `@prefactor`)
- **Workspace Isolation & Git Init**: Selectively copied `package.json`, `vite.config.js`, `index.html`, `public/`, and `withCook2/src/{App.jsx,main.jsx,audio,data,scene,state,styles,ui}` into `/home/juan/Desktop/Programacion/Proyectos/Portfolio/paintbrushrework` without touching `withCook2`, `GLOSSARY.md`, `docs/`, `.scratch/`, `src/paint/`, or `tests/`. Initialized local git repository with `.gitignore` excluding `node_modules/` and `dist/`.
- **Dependency Cleanup**: Removed `@react-three/postprocessing` and `postprocessing` from `package.json` and ran `npm install` cleanly (`128` packages installed, `0` vulnerabilities).
- **Post-Processing Prefactor (`src/scene/PostFX.jsx`, `src/App.jsx`)**: Stripped `YogiAnamorphicLensEffect`, chromatic dispersion, barrel warp, bokeh blur, film grain, and `EffectComposer`, leaving a zero-error no-op `PostFX()` placeholder ready for Ticket 03 `PaintedCanvasComposer`. Enabled native `antialias: true` on `<Canvas>` and removed the obsolete `EffectComposer` HalfFloat warmup render target in `ShaderPrecompiler`.
- **Heavy Procedural PBR Generators Stripped**:
  - `src/scene/SectorNodes.jsx`: Removed 1024px Sobel `mineralNormalMap` + `mineralRoughnessMap` and 512px botanical alpha-cutout `woodlandLeafAtlas` + `pineBoughAtlas` from `createSanctuaryTextures()`, updating all Sanctuary shaders (`OriginsDiorama`, `TechDiorama`, `PythonAIDiorama`, `DataScienceDiorama`, `createTriplanarBoulderMaterial`, `createOrganicFoliageMaterial`) to lightweight geometric normals / vertex colors / flat roughness.
  - `src/scene/AsteroidField.jsx`: Removed 1024px Sobel volcanic basalt `createMineralStoneTextures()` (`albedo`, `normal`, `roughness` canvases) and switched monolith/boulder materials to lightweight vertex-colored `MeshStandardMaterial`.
  - `src/scene/PlayerShip.jsx`: Removed 1024px 5-canvas Sobel `createCeramicMaps()` aerospace atlas and switched glider hull/wing/collar/fin materials to clean flat ceramic-white & obsidian-graphite `meshPhysicalMaterial` props.
- **Foreground Bokeh & Stacked Mist Bloatware Stripped**:
  - `src/scene/SpaceBackdrop.jsx`: Removed Layer 5 `lensBokehOrbs` (`LENS_BOKEH_*`), Layer 4 `sanctuaryBokeh`, and the 12 stacked per-Sanctuary billboard `biomeMist`/`biomeBloom` planes (`BIOME_MIST_*`, `BIOME_BLOOM_*`), preserving per-Sanctuary `pointLight` anchors.
  - `src/scene/SectorNodes.jsx`: Removed `SectorShell`'s ground mist plane (`mistMat`), `TechDiorama`'s horizon haze plane (`hazeMat`) and foreground DOF bokeh orbs (`bokehGeo`/`bokehMat`), and `DataScienceDiorama`'s 5 stacked volumetric mist ribbons (`vMistMats`) and foreground DOF bokeh spores (`emberGeo`/`emberMat`).
- **Verification**: `npm run build` passed cleanly in ~2.2s (`1743 modules transformed`, zero errors) and `node --test tests/*.test.js` passed `14/14`.
