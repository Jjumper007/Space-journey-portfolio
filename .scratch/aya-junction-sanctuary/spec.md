# Spec: AYA Project Sanctuary (Junction 2026 · Tieto Challenge)

## 1. Purpose & Source Project

Add **`AYA`** (`id: 'aya'`) as the 7th `Sanctuary` in the `Painted Ignition Portfolio`, representing the project at `/home/juan/Desktop/Programacion/Proyectos/ValenTech-Junction` (`https://github.com/Jjumper007/ValenTech-Junction`).

- **Junction 2026 Protagonism**: `AYA` was built at **Junction 2026** (Europe's flagship hackathon in Finland) for the **Tieto Challenge**: *"How can AI review code made by AI so that humans can trust it?"* Junction 2026 and the Tieto Challenge must take center stage across the `Sanctuary Page` headline/subline, 3-act editorial narrative, metrics, and `Companion Robot` Q&A.
- **Core Thesis of AYA**: *"Trust is earned by the measurement, not by the model that proposes it."* A second AI reading AI-written code asks to be believed; `AYA` runs **Old Code vs. New Code** on the same C# / Roslyn compiler, lets **the old code be the arbiter**, filters out model false alarms (15 discarded automatically), sweeps 2,500+ rule-built syntax inputs (zero chosen by a model), undoes changes part by part (`--mutate`), keeps proven regression tests (`K*.cs`) forever, orders every touched unit into **6 fixed tiers** backed by a `sha256`-hashed `evidence.json`, and **never auto-approves** — ending with a sign-off block for a named human owner.

## 2. Universe Topology, `Sanctuary Fan` & `One Thread` Order

- **7 Sanctuaries total**: `Origins` + **6 downstream Sanctuaries** in the forward `-Z` `Sanctuary Fan`.
- **Exact downstream order (`SANCTUARY_FAN_ORDER` & `One Thread` scroll tour)** — sweeping monotonically right (`+X`) to left (`-X`), with `DataHelper` and `Data Science` swapped so the two largest completed flagship works (`AYA` and `Data Science` Wildfire Prediction) appear immediately after the introductory chapters:
  1. `tech` (`Technical Journey` — Recommended first branch)
  2. `python-ai` (`Python & AI` — `Companion Robot` updated with an `AYA` / Junction 2026 prompt)
  3. **`aya`** (**`AYA`** — `Project Sanctuary`, Junction 2026 · Tieto Challenge)
  4. `data-science` (`Data Science` — `Discipline Sanctuary`, Wildfire Spread Prediction)
  5. `valenhack` (`ValenHack` — `Project Sanctuary`, Civic Shortest-Path Graph)
  6. `datahelper` (`DataHelper` — `Project Sanctuary`, Dual-Plane Knowledge Graph + SQL, final stop on `One Thread`)
- **Spatial Invariants**:
  - Expand the 6-stop `Sanctuary Fan` arc cleanly (`~±54°`, radial distance `~295–312u` from `Origins [0, 0, -56]`, alternating subtle `Y` elevations) so pairwise 3D clearance stays `>= 110u` (`~117u`), all 6 silhouettes fit inside the 16:9 panoramic arrival view from `Origins`, `One Thread` branches never cross in XZ, and neither `Celestial Body` sightline cone is occluded from `Entry Portal` or `Origins`.
  - Derive the end-of-scroll cue suppression dynamically from the final stop of `One Thread` (`datahelper` Act 3) rather than hardcoding `data-science`.

## 3. Strict Architectural & Visual Direction (Cold Nordic + Reference #4 Structure)

> **MANDATORY FOR THE IMPLEMENTING AGENT & BLENDER SUBAGENT**: Before sculpting or writing any Blender script, view all 4 reference images stored in `.scratch/aya-junction-sanctuary/references/`:
> 1. `.scratch/aya-junction-sanctuary/references/01-nordic-pavilion-louvers-and-tree.jpg` (Sverre Fehn Nordic Pavilion roof louvers & integrated living tree)
> 2. `.scratch/aya-junction-sanctuary/references/02-nordic-pavilion-cantilever-tree.jpg` (Nordic Pavilion beam ribs framing living tree trunk)
> 3. `.scratch/aya-junction-sanctuary/references/03-curved-timber-cloister-water-veil.jpg` (Curved wooden ring eave with delicate inner water curtain/basin)
> 4. `.scratch/aya-junction-sanctuary/references/04-PRIMARY-concentric-sloped-wooden-slat-rings.jpg` (**PRIMARY ARCHITECTURAL REFERENCE**)

### Hard Visual Rules

1. **NO GRAPHS ANYWHERE IN `AYA`**: Zero node-and-edge networks, zero floating spheres/tubes, zero 20-node billboard constellations. (`ValenHack` and `DataHelper` already use 3D graphs; `AYA` is a physical, kinetic sculptural `Project Sanctuary`.)
2. **FROM REFERENCE #4, TAKE ONLY THE CONCENTRIC WOODEN STRUCTURE — KEEP PALETTE & TERRAIN STRICTLY COLD NORDIC**:
   - **Adopted from Reference #4**: The **3 nested concentric, sloped elliptical rings of vertical wooden slats/battens** with an inclined open-top profile (lowest rim oriented toward `+Z` front camera so the interior sanctum is unobstructed) and a **stepped triangular wooden prow deck** projecting forward. Add subtle Nordic touches from References #1–#3 (a living boreal tree integrated cleanly through an outer timber opening and an icy circular water rim/basin).
   - **Rejected from Reference #4**: **Do NOT use warm summer green lawn grass or warm summer foliage.** The floating island promontory, terrain, vegetation, and atmosphere must remain **strictly COLD NORDIC** — dark Scandinavian granite/slate faceted keel, frost-kissed cold slate/boreal moss ground, dark Nordic pines/spruces, weathered cold-toned Nordic timber catching crisp metallic gilt/aurora rim light, and glacial dark reflective water.
3. **`Sanctuary Palette` (*Nordic Aurora & Cold Gilt*) & `Paint Style`**:
   - Cold glacial/aurora cyan-emerald accent (`#4ce0b3`), pale cold-gilt / ice-amber & indigo-violet highlights (`#ffd28a` / `#9d8cff`), cold directional moonlight/aurora sun over deep Arctic midnight-indigo mist (`#151929`), preserving `ADR-0002` painterly figure-ground separation via `SanctuarySilhouetteCushion`.
   - Curated *Auto Best* `Paint Style`: **`gold-leaf`** (giving `AYA` unique metallic gilt specular catch-lights among all downstream `Sanctuaries`).
   - **`SanctuaryEmblem` SVG (`36×36`, `1.5px` non-scaling stroke)**: Geometric Arbiter Balance Fulcrum (twin pans balanced on a central graduated axis).

## 4. Blender `SCB1` Bake Contract (`aya.blend` → `strokes.json` → `public/sanctuaries/aya.bin`)

- Must be sculpted in Blender (`.scratch/sanctuary-debug/blender/scenes/aya.blend`), sampled with `surfaceConformingV2: true` and `100% portalClip` (`1 << 12`) into `.scratch/sanctuary-debug/sanctuaries/aya/strokes.json`, and packed losslessly via `scripts/pack-sanctuaries.mjs` into `public/sanctuaries/aya.bin` (`SCB1` Float32).
- Also mount `aya` inside `.scratch/sanctuary-debug/` (expanding the debug studio row to all 7 `Sanctuaries`) for isolated `OrbitControls` & `Paint Front` inspection.
- **Articulated `SCB1` Binary Layers** (enabling 60fps rigid-body & additive responses in Three.js without graphs):
  - Static environment layers: `solid` (dark granite island keel, frost terrain, concentric sloped wooden-slat pavilion, prow deck, Balance fulcrum pillar, dark boreal conifers), `water` (glacial reflecting basin / water veil), `glow` (ambient aurora & cold-gilt rim accents), `signoff_stone` (carved Human Sign-Off Lectern / Ledger Stone on the front wooden prow deck).
  - Kinetic Arbiter Balance layers (centered inside the innermost sloped wooden ring):
    - `beam`: pivoting bronze-and-gilt balance arm rotating smoothly around its fulcrum axis.
    - `old_pan`: left suspended crucible (*Old Code Arbiter*, steady cold aurora-emerald core).
    - `new_pan`: right suspended crucible (*New AI Change*, shifts vertically with `beam` tilt and flares amber-crimson on regression).
    - `sweep_stream`: flowing brushstroke stream pouring rule-built test inputs simultaneously through both *Old* and *New* crucibles.
  - Semicircular **6 Tier Monoliths** (6 carved dark Nordic slate/granite steles stepped in descending height along the basin crescent, representing AYA's 6 fixed priority tiers):
    - `stele_1`..`stele_6` (or consolidated `steles_solid` + independent additive rune/crest layers `tier_glow_1`..`tier_glow_6` so individual tiers ignite cleanly per selected PR).

## 5. Graph-Free Interactive 3D Experience & 3-Act Choreography

### Three-Act Camera Choreography & Editorial Flow

1. **Act 1 (`actIndex = 0`, `textZone: 'left'`) — Hero Vista & Junction 2026 Thesis**:
   - Wide asymmetric shot framing the cold Nordic concentric-slat wooden pavilion, dark granite promontory, boreal pines, and gleaming `gold-leaf` Arbiter Balance on the right half of the viewport; calm dark sky/cushion negative space on the left.
   - Editorial focus: **`AYA` · `Junction 2026`** (`Junction 2026 · Tieto Challenge` · `Old-Code Arbiter for AI-Written PRs`), explaining how `AYA` executes Old Code vs. New Code on C#/Roslyn to earn human trust, plus metrics (`Junction 2026 · 3/4 green PRs broken · 2,500+ rule sweep · 15 false alarms dropped`) and external GitHub link (`https://github.com/Jjumper007/ValenTech-Junction`).

2. **Act 2 (`actIndex = 1`, `textZone: 'left'`) — Interactive Old-Code Arbiter Bench (4 Real Junction PRs)**:
   - Medium-close front framing looking over the low front lip of the concentric sloped wooden rings directly onto the **Kinetic Arbiter Balance (*Old* vs *New*)** and the **6 Tier Monoliths** on the right.
   - Frameless accessible vertical tablist (`ArrowUp`/`ArrowDown`/`Home`/`End`, hover/click, plus optional direct 3D raycast click on the Balance pans/monoliths) selecting among the **4 real AI-written PRs from `junction26-messagepack-csharp`** (all 4 passed ~1,250 existing tests):
     1. **`ju26-issue-2297` · Coverage Attribute (`237 files`)**:
        - *3D physical response*: `sweep_stream` surges; 1,811 harmless self-diffs dissipate; `new_pan` drops heavily tilting `beam` to **`-14°`** with crimson-amber alarm glow; **Tier 1 Monolith** blazes (`Old Pass → New Fail`).
        - *Mono readout*: `TIER 1 · 2,995 SWEEP INPUTS · 1,811 SELF-DIFFS FILTERED · 3 USER BUILDS FAIL (CS0579)`
     2. **`ju26-issue-2283` · Referenced Assembly Crash (`4 files`)**:
        - *3D physical response*: undo-part-by-part (`--mutate` revert) pulse; `beam` tilts **`-10°`**; **Tier 1 & Tier 3 Monoliths** ignite.
        - *Mono readout*: `TIERS 1 & 3 · 2,542 SWEEP · REFERENCED-TYPE ERRORS DROPPED · FILTER NEEDED BY 1 AGENT TEST`
     3. **`ju26-issue-2234` · Analyzer & Suppress Gen (`4 files`)**:
        - *3D physical response*: 34-operator syntax sweep triggers 49 divergences; `beam` tilts **`-12°`**; **Tier 1 & Tier 2 Monoliths** ignite.
        - *Mono readout*: `TIERS 1 & 2 · 2,542 SWEEP (49 DIFFS) · LOST DIAGNOSTIC & REPEATED-KEY COMPILE BREAK · 4 UNNEEDED LINES`
     4. **`ju26-issue-2129` · Cross-Assembly Formatters (`28 files · New Feature`)**:
        - *3D physical response*: all 2,542 sweep inputs match; **`beam` locks dead-level (`0°`)** in cold aurora-emerald equilibrium (refusing to raise a false regression!) while **Tier 3 & Tier 4 Monoliths** glow in pale amber (*old code cannot arbitrate brand-new features → open questions for a human*).
        - *Mono readout*: `TIERS 3 & 4 · 0 REGRESSIONS (2,542 SWEEP) · 0/5 REQ ITEMS PROVEN · 65 LINES UNEXECUTED → HUMAN REVIEW`

3. **Act 3 (`actIndex = 2`, `textZone: 'right'`) — Independent Audit & Named Human Sign-Off**:
   - Close architectural counter-angle framing the **Human Sign-Off Stone** on the pointed wooden prow deck on the left half of the viewport (with the concentric wooden slats and glowing Arbiter Balance receding behind it), leaving calm dark negative space on the right.
   - Editorial focus: Putting `AYA` next to **4 independent reviewers** at Junction (51 reviewer tests handed to `AYA`'s arbiter → 16 turned into permanent `K*.cs` regression checks, 8 pre-existing bugs separated out, `evidence.json` locked by `sha256`, and **zero auto-approvals**: a named human decides how far down the 6 tiers to read and signs).
