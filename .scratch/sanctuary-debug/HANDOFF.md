# Handoff · Sanctuary Debug Prototype Mode

> Isolated 3D prototype studio for inspecting and iterating on all 6 Sanctuaries in a straight row with `OrbitControls`, live Paint Styles, Paint Front replay, and full WebGL2 MRT rendering.

## 1. Current State & Entry Point

- **Command**: `npm run sanctuary-debug`
- **URL**: `http://127.0.0.1:5174/` (intentionally separate from `npm run dev` on `:5173` so both can run side by side).
- **Hard constraint**: All prototype files live strictly inside `.scratch/sanctuary-debug/`. The only modified file outside this directory is `package.json` (single `"sanctuary-debug"` script entry). **`src/` has zero modifications.**
- **Verified status**:
  - Vite bundle build succeeds cleanly (`631 modules transformed`).
  - All 6 Sanctuaries sculpted & iterated inside live Blender 5.3 via MCP, exported to `.scratch/sanctuary-debug/sanctuaries/<id>/strokes.json` and `.scratch/sanctuary-debug/blender/scenes/<id>.blend`, and wired into `SanctuaryDebugScene.jsx` via `sanctuaries/BlenderSanctuaries.jsx` (`Blender v2 [B]` toggle + `Auto Best` per-Sanctuary Paint Styles).
  - Visually verified in Chrome DevTools with full `PaintedCanvasComposer` MRT pipeline across all 6 Sanctuaries: `0` console errors / warnings / WebGL issues.
  - Main project test suite passes: `node --test tests/*.test.js` -> **93/93 pass**.

### Blender-Sculpted Sanctuaries & Curated Paint Styles

| # | Sanctuary | Chosen Paint Style | Blender Scene & Stroke Export | Key Improvements |
|---|---|---|---|---|
| 1 | **Origins** (`origins`) | `gold-leaf` | `blender/scenes/origins.blend` / `sanctuaries/origins/strokes.json` | Monumental chamfered slate-obsidian monolith with levitating split pyramid capstone, carved gold-leaf runes, 3-tier travertine dais & front promenade, sanctuary olive trees, unobstructed solar halo, and deep faceted floating-island keel with side waterfalls & shards. |
| 2 | **Technical Journey** (`tech`) | `palette-knife` | `blender/scenes/tech.blend` / `sanctuaries/tech/strokes.json` | Uniform seamless phyllotaxis ground plain with inlaid polar astrolabe courtyard & scholar promenade, armillary sphere, colonnade, developer lectern, syntax steles, 4 floating syntax-highlighted code terminal slates, and 3D floating math & code elements (Golden Spiral, Icosahedron, Octahedron, Trefoil Knot, Lorenz Attractor, Double Helix, Tensor Matrix Lattice, Basis Triad, `π`, `∫`, `∑`, `λ`, `∇`, `∞`, `{ }`, `</>`, `=>`). |
| 3 | **Python & AI** (`python-ai`) | `impasto` | `blender/scenes/python-ai.blend` / `sanctuaries/python-ai/strokes.json` | Airtight dual-pass sculpted porcelain-and-cobalt Companion Robot (zero gaps 360°) with glossy obsidian visor, expressive eyes, cobalt ear-pods with gold trim, neural antenna beacon, AI chest core, and sculpted arms over a stepped sapphire neural reflection pool & rear synaptic pillar arches. |
| 4 | **DataHelper** (`datahelper`) | `palette-knife` | `blender/scenes/datahelper.blend` / `sanctuaries/datahelper/strokes.json` | Sculpted Knowledge-Graph & SQL Observatory Base with columnar basalt floating keel, sunken SQL astrolabe courtyard, dual-tone copper-amber/cerulean arch, and sleek counter-rotating astrolabe halos with 0 collisions against the 20-node Hybrid Graph. |
| 5 | **ValenHack** (`valenhack`) | `swirl` | `blender/scenes/valenhack.blend` / `sanctuaries/valenhack/strokes.json` | Mediterranean Floating Civic Citadel & Turia Agora Amphitheater with reflecting canal & basin, Calatrava pointed trencadis limestone arch ribs, twin Torres de Serranos bastions, gilded Rat Penat crest finial, and twilight cypresses framing the 20-node `valencia.es` graph. |
| 6 | **Data Science** (`data-science`) | `impasto` | `blender/scenes/data-science.blend` / `sanctuaries/data-science/strokes.json` | Snow-capped twin-peak Alpine Mountain massif with fixed golden-hour Alpenglow Sanctuary Palette (`sanctuaries/data-science/palette.js`), 88 multi-species tiered conifers (spruce, pine, golden autumn larch), wildflowers, gleaming turquoise glacial tarn lake, meltwater cascade & cliff waterfall, subtle topographic contours, and smooth Catmull-Rom alpine wind ribbons. |

---

## 2. File Map

### Prototype files (`.scratch/sanctuary-debug/`)

| File | Responsibility |
| --- | --- |
| `vite.config.js` | Standalone Vite config (`root: __dirname`, `publicDir: ../../public`, `server.fs.allow: [repoRoot]`, port `5174`). |
| `index.html` | HTML entry point preloading `Schibsted Grotesk` and `IBM Plex Mono` from `/fonts/*`. |
| `main.jsx` | Mounts React root and imports `../../src/styles/tokens.css` + `./debug.css`. |
| `sanctuaryRowLayout.js` | Pure spatial layout placing all 6 Sanctuaries along X at `y = 0, z = -320` (`DEFAULT_ROW_SPACING = 82`), plus per-Sanctuary `inspectCameraPos` / `inspectTarget` and `getOverviewCameraFraming()`. |
| `SanctuaryDebugApp.jsx` | Top-level `<Canvas>` + floating top navigation bar (`0 All Row`, `1`–`6`), collapsible right-hand `Inspector` drawer (starts collapsed), keyboard shortcuts (`0`/`R`, `1`–`6`, `[`/`]`, `P`, `G`, `H`), and bottom-left OrbitControls hint. |
| `SanctuaryDebugScene.jsx` | R3F scene: `DebugRuntimeDriver`, `OrbitCameraRig`, `AtmosphereController`, `RowReferenceFloor`, `SanctuaryPedestalMarker`, distance-scaled `SanctuaryFloorLabel`, all 6 Sanctuaries, `PaintedCompanionRobot`, `PaintedCanvasComposer`, and `DebugShaderPrecompiler`. |
| `DebugProjectGraphs.jsx` | Row-positioned 20-node painted 3D graphs, study plates, bat guide / data packets, and toggleable wave sea for `ValenHack` and `DataHelper`, reusing exported builders from `src/paint/worlds/projectGraphsStrokes.js` and texture factories from `src/paint/worlds/PaintedSpatialGraphs3D.jsx`. |
| `debug.css` | Styling for the top bar, collapsible inspector drawer, and clean-canvas restore button using project CSS tokens from `src/styles/tokens.css`. |

### Modified outside `.scratch/sanctuary-debug/`

- `package.json`: Added `"sanctuary-debug": "vite --config .scratch/sanctuary-debug/vite.config.js --host 127.0.0.1 --port 5174"`.

### Reused project modules (read-only imports from `src/`)

- `src/data/portfolioData.js` (`NODES`, `PALETTE`, `VALENHACK_GRAPH`, `DATAHELPER_GRAPH`)
- `src/state/gameState.js` (`worldRef`)
- `src/paint/paintStyleStore.js` (`PAINT_STYLES`, `PAINT_STYLE_IDS`, `paintRuntimeRef`, `paintStyleActions`, `usePaintStyle`, `SANCTUARY_PALETTES`)
- `src/paint/PaintedCanvasComposer.jsx`, `src/paint/atmosphereController.jsx`, `src/paint/mrtMaterialPatch.js`, `src/paint/strokeCloud.js`, `src/paint/sanctuaryFanMath.js`, `src/paint/SanctuarySilhouetteCushion.jsx`
- `src/paint/worlds/`: `OriginsSanctuary.jsx`, `TechJourneySanctuary.jsx`, `PythonAiSanctuary.jsx`, `DataScienceSanctuary.jsx`, `PaintedProjectSanctuaries.jsx`, `projectGraphsStrokes.js`, `PaintedSpatialGraphs3D.jsx`
- `src/paint/actors/PaintedCompanionRobot.jsx`

---

## 3. Critical Technical Invariants & Gotchas

Read these before changing layout, camera, materials, or scene mounting:

1. **Why the row sits at `ROW_Z = -320` (`sanctuaryRowLayout.js`)**:
   - Several core modules check `camera.position.z` against Entry Portal thresholds (`cz > -6` blends `entry-portal` crimson atmosphere in `computeSanctuaryWeights`; `camZ > 0.25` triggers portal checks; `camZ > 2.0` changes sun shaft projection in `PaintedCanvasComposer`).
   - Placing the row at `z = -320` keeps `camera.position.z < -6` even at wide overview distances, so Entry Corridor rules never contaminate lighting or clip geometry.

2. **Portal aperture & time driving (`DebugRuntimeDriver` in `SanctuaryDebugScene.jsx`)**:
   - Every Sanctuary checks `worldRef.portalAperture` / `worldRef.portalApertureWorldRadius`, reads `worldRef.time`, and steps awakening from `worldRef.nodeAwakening[nodeId]`.
   - `DebugRuntimeDriver` MUST remain mounted **first** in `SanctuaryDebugScene` (priority `0` `useFrame`) so it updates `worldRef.time`, forces `portalAperture = 1` / `portalApertureWorldRadius = 9999`, copies `camera.position` to `worldRef.shipPosition` (making the Companion Robot track the orbit camera), syncs `worldRef.nodeAwakening`, and zeroes `paintRuntimeRef.fogDensity` when Scene Fog is off — all **before** Sanctuaries call `syncStrokeMaterialUniforms` and before `PaintedCanvasComposer` renders at priority `1`.

3. **Facing direction (`dioramaYaw`)**:
   - `TechJourneySanctuary`, `PythonAiSanctuary`, `DataScienceSanctuary`, and `SanctuarySilhouetteCushion` accept `dioramaYaw={0}` directly so they face `+Z`.
   - `ValenHackSanctuaryBase` and `DataHelperSanctuaryBase` compute `getSanctuaryDioramaYaw(node.id)` internally and do not accept a `dioramaYaw` prop; `SanctuaryDebugScene` wraps them in `<group rotation={[0, -getSanctuaryDioramaYaw(node.id), 0]}>` to cancel that rotation cleanly.

4. **`PaintedCompanionRobot` mounting**:
   - `PaintedCompanionRobot` writes world coordinates directly from `anchorNode.position` into its root `<group>`. It MUST be mounted at the scene root (`<PaintedCompanionRobot node={pythonRowNode} />`), **not** inside `<group position={node.position}>`, otherwise its position doubles.

5. **WebGL2 Dual-Target MRT compatibility**:
   - `PaintedCanvasComposer` renders the main scene into a 2-attachment MRT (`gColor` + `gAux`).
   - Any new non-`StrokeCloud` helper geometry (lines, grids, gizmos, sprites, overlays) should tag `mat.userData.mrtMode = 'pass'` (or use `createGalleryLabelPassMaterial` / `createCardFacePassMaterial`) so `patchSceneMaterialsForMRT` patches it as crisp pass-through without impasto emboss, charcoal contours, or bloom bleed.

6. **Project 3D graphs duplication rationale (`DebugProjectGraphs.jsx`)**:
   - `PaintedValenHackLandscape` and `PaintedDataHelperLandscape` are not exported from `src/paint/worlds/PaintedSpatialGraphs3D.jsx` and read fixed Sanctuary Fan positions from `NODES` with a `78..118u` distance cull.
   - `DebugProjectGraphs.jsx` reconstructs both landscapes at row coordinates from the exported builders in `projectGraphsStrokes.js` without modifying `src/` and without distance culling. If `PaintedSpatialGraphs3D.jsx` changes its visual structure in `src/`, mirror relevant changes in `DebugProjectGraphs.jsx` (or export the subcomponents from `src/` if modifying `src/` becomes acceptable).

7. **OrbitControls transition handoff (`OrbitCameraRig`)**:
   - Focusing a Sanctuary (`0`–`6` or clicking a 3D label / topbar button) lerps `camera.position` and `controls.target` toward `cameraGoal`.
   - `OrbitControls`'s `onStart` immediately clears `activeGoalRef.current = null` so user drag/wheel input never fights an active transition.

---

## 4. Common Modification Recipes

- **Work on a Sanctuary's visual geometry/strokes**: Edit `src/paint/worlds/*.js` / `*.jsx` directly while `npm run sanctuary-debug` is running; Vite HMR updates the row live.
- **Adjust row order, spacing, or per-Sanctuary inspection camera**: Edit `SANCTUARY_ROW_ORDER`, `DEFAULT_ROW_SPACING`, `INSPECT_FRAMING`, or `getOverviewCameraFraming` in `.scratch/sanctuary-debug/sanctuaryRowLayout.js`.
- **Add inspector controls (e.g., light intensity, wireframe/bounds, per-sanctuary toggles, shader uniforms)**: Add state in `.scratch/sanctuary-debug/SanctuaryDebugApp.jsx` and pass down to `.scratch/sanctuary-debug/SanctuaryDebugScene.jsx`. Remember to give any new `<input>` / `<select>` an `id` and `name`.
- **Isolate a single Sanctuary**: You can add a "Solo" toggle in `SanctuaryDebugApp` that filters `rowNodes` (or toggles visibility on `debug-slot-*` groups) if GPU headroom is needed while iterating on dense Stroke Clouds.

---

## 5. Verification Checklist

Run these after modifying `.scratch/sanctuary-debug/` or any Sanctuary in `src/`:

```bash
# 1. Verify standalone debug bundle compiles cleanly (outputs outside repo)
npx vite build --config .scratch/sanctuary-debug/vite.config.js --outDir /tmp/sanctuary-debug-dist --emptyOutDir

# 2. Launch interactive debug studio and verify in browser (0 console/WebGL errors)
npm run sanctuary-debug

# 3. Verify main app tests remain green
node --test tests/*.test.js
```
