# 06: Painted Flagship Project Sanctuaries and Pass-Through 3D Graph Typography

**What to build:** Rebuild the 3-stage interactive 3D project landscapes (`ValenHack` and `DataHelper`) in `Stroke Cloud`—replacing legacy 64k particle-dust waves and glass PBR spheres with sweeping brushstroke dune seas, painted node dabs, brushstroke connection filaments, and painterly document planes—while keeping all 20-node interactive labels razor-sharp via the auxiliary `pass` flag and warm gallery pill styling.

**Blocked by:** 04: Painted Origins and Technical Journey Sanctuaries with Paint Front Reveal

**Status:** done

- [x] The undulating topography beneath `ValenHack` and `DataHelper` renders as layered contour-following `Stroke Cloud` waves (eliminating legacy 64,000-point stardust bloat) with dormant `Underpainting` and wet `Paint Front` awakening.
- [x] All 20 graph nodes, directed edges, shortest-path route highlights (`ValenHack`), and upper Knowledge Graph / lower Relational SQL deck + vertical tether filaments + traveling data packets (`DataHelper`) render as luminous painted dabs and fine-liner brushstrokes with full hover/click interactivity and 3-stage camera/scroll progression intact.
- [x] Floating multimodal document cards (`PDF`, `XLS`, `WAV`) in `DataHelper` render as painterly wash/gouache planes harmonized with its `Sanctuary Palette`.
- [x] All 20-node billboard text labels use warm gallery editorial typography and write the `pass` bypass flag into the auxiliary buffer so text remains 100% crisp and legible at every stage without impasto relief distortion or bloom washout.

## Comments

- Built deterministic `Stroke Cloud` builders in `src/paint/worlds/projectGraphsStrokes.js`:
  - Replaced legacy 72k (`ValenHack`) and 64k (`DataHelper`) stardust `<points>` buffers and duplicate 256×208 wave meshes with layered contour-following `Stroke Cloud` dune/wave seas (`1,098` strokes for `ValenHack`, `1,086` strokes for `DataHelper`; `0` point allocations) featuring `under`/`contour`/`crest` passes, tasteful airborne firefly dabs, dormant `Underpainting`, wet `Paint Front` reveal delays (`frontAt`), and `Entry Portal` aperture clip (`portalClip: true`).
  - Rebuilt `ValenHack`'s 20-node directed municipal graph, 25 curved edges, 4 shortest-path routes (`tributos`, `mudanza`, `certificado`, `ora`), Tier-0 grounding threads, 16 dynamic traveling route pulses, sculpted miniature Bat Guide, and Stage 2 `Alt+G` voice harmonic `Halo` rings purely in `Stroke Cloud`.
  - Rebuilt `DataHelper`'s 20-node dual-layer architecture (12 Upper Knowledge Graph + 8 Lower Relational SQL), 15 KG edges, 9 SQL edges, painted gouache + calligraphic liner SQL deck, 7 curved vertical bridge tether filaments, 3 painted community halos, 26 dynamic traveling data packets, and Stage 2 Hybrid Router convergence `Halo` rings purely in `Stroke Cloud`.
  - Replaced legacy frosted-crystal slabs with painterly wash/gouache brushstroke planes (`buildPaintedCardStrokes`) + sharp gallery study-plate illustrations (`createPainterlyCardCanvasTexture`) for `DataHelper`'s multimodal `PDF`, `XLS`, `WAV` document cards and `ValenHack`'s 3 telemetry plates.
  - Styled all 20-node billboard labels with warm gallery `Georgia` serif cream ink (`#f4ecd8`) over warm dark gallery pill backing, patched with `createPassTextMaterial` (`mrtMaterialPatch.js`, `gAux.b = -1.0`) so text stays razor-sharp with zero impasto relief distortion or bloom washout.
- Wired `src/paint/worlds/PaintedProjectSanctuaries.jsx` into `src/scene/ProjectSanctuaryBasesSlot.jsx` (aligned to `getSanctuaryDioramaYaw` inside `SectorShell` with `getEffectivePortalApertureRadius()` + `isSealedBehindEntryPortal`) and wired `src/paint/worlds/PaintedSpatialGraphs3D.jsx` into `src/scene/SpatialGraphs3D.jsx` (removing 3,157 lines of legacy stardust/glass-sphere code).
- Verified: `node --test tests/*.test.js` (`32/32` passing, including `tests/ticket06Graphs.test.js`) and `npm run build` clean (`1761 modules`, `2.22s`, 0 errors).
