# 08: DataHelper and ValenHack 3D Spatial Graphs, Traveling Pulses, and Pass-Through Study Plates

**What to build:** Visiting the `DataHelper` and `ValenHack` `Project Sanctuaries` reveals their full interactive 3D demonstrations generated and simulated natively in Blood: painted 3D node-link spatial graphs hovering above harmonized wave-sea brushstroke topographies, live data pulses traveling along active graph edges, crisp `gAux.b = -1.0` pass-through billboard labels for all 20 nodes plus floating study plates, and 3D node/mode/route picking that highlights knowledge communities and multi-hop civic accessibility routes in real time.

**Blocked by:** 05: Origins Levitating Fragments, Tech Sculptures, and Pass-Through Code Glyph Streams, 06: Articulated Companion Robot Kinematics, Gaze Tracking, and 3D Raycast Picking

**Status:** done

- [x] Blood deterministically generates the static procedural `Stroke Clouds` for both `DataHelper` and `ValenHack`: 20-node 3D graph clusters and curved edge filaments, bounded wave-sea brushstroke topographies (`<= 4,000` topography strokes), distant horizon halo beacons, and painterly gouache backing cards for the floating study plates.
- [x] Each frame when `DataHelper` or `ValenHack` is visible, Blood updates traveling edge data pulses and expanding selection pulse rings inside the pre-allocated dynamic stroke slice and emits crisp `gAux.b = -1.0` `PassThroughQuad` instances for the 20 billboard node labels and floating study plates (choreographed per act `0..2`), rasterized cleanly onto the Canvas2D typography/diagram atlas.
- [x] Hovering or clicking 3D graph nodes or selecting `DataHelper` analysis modes / `ValenHack` civic routes via `FrameInput` updates active node/edge highlight emphasis, pulse routing, and label backing contrast in Blood with zero heap allocations.
- [x] Native `blood test` suites verify topography stroke budget caps, valid 20-node graph connectivity and route/mode transitions, 3D node raycast picking, finite `PassThroughQuad` transforms, and `@budget(max_heap_allocs: 0)`.

## Comments

- Implemented `spatial_graphs.blood` + `spatial_graphs_tests.blood`, expanded `EngineState.static_slice_firsts` to `[u32; 64]` (53 total registered static slices, `29,658` total High-tier static strokes <= `96,000`, each wave-sea topography strictly `<= 4,000` strokes), kept `abi_types.blood` 100% byte-identical, added bottom-half rasterization for all 40 node pill labels and 6 floating study plates in `web/pass_through_atlas.js`, and pre-registered dynamic VAO offset `180` in `web/host.js`.
- Verified: `blood check`, `blood test` (`104/104` passed, `@budget(max_heap_allocs: 0)` verified), `blood lint`, `./scripts/build-wasm.sh` (`544,955` B, `0` JS imports), and headless Chrome WebGL2 verification on both `ValenHack` (`06`) and `DataHelper` (`07`) confirming `23` active `PassThroughQuad` instances each, `0` steady-state `vertexAttribPointer` calls, `0` console/WebGL errors, live Act-2 route/mode tab switching, and live 3D node hover/click picking (`123` -> route `2`, `102` -> mode `1`).
