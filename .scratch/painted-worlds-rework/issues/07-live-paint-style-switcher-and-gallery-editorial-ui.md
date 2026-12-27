# 07: Live Paint Style Switcher and Gallery Editorial UI Rework

**What to build:** Restyle the entire user interface (`IntroScreen`, `GameHUD`, and `SpatialNarrative`) into the warm gallery editorial aesthetic of *Painted Worlds* (classic serif display typography, warm parchment ink `#f4ecd8` over deep gallery charcoal `#0b0a10`, clean tactile framing, zero sci-fi glassmorphism clutter, and no photo-capture/album feature), and add a live `Paint Style` selector in the HUD that switches the entire 3D universe in real time across five curated *Painted Worlds* mediums.

**Blocked by:** 03: End-to-End 3D Stroke Cloud and MRT Canvas Pipeline on Sky Dome and Entry Portal

**Status:** done

- [x] `IntroScreen`, `GameHUD` (wayfinding compass, vertical journey timeline, `Sanctuary Fan` minimap, discovery log, flight controls, and sound toggle), and `SpatialNarrative` (split display titles, 3-stage project tabs/route selectors, and `Companion Robot` Q&A panel) are restyled in the warm gallery serif & parchment aesthetic (`Georgia` / editorial serif + `#f4ecd8` cream ink on `#0b0a10` deep gallery ground) while preserving 100% of keyboard, mouse-wheel, click, and touch accessibility.
- [x] A compact live `Paint Style` selector in the HUD switches the 3D rendering pipeline seamlessly across five curated mediums: `Impasto` (default thick oil relief), `Swirl` (expressive flowing Van Gogh brushwork), `Palette Knife` (bold flat-faceted planar marks with high two-tone streak), `Watercolour` (translucent pigment washes with edge pooling, granulation, soft bleed, and warm paper ground), and `Gold Leaf` (specular metallic gilt highlights on monoliths, stars, and luminous accents).
- [x] Switching `Paint Style` updates stroke uniforms, relief height, bristle strength, canvas/paper weave & ground tone, wash/bleed, and specular behavior live at 60fps without rebuilding scene geometry or losing flight state.
- [x] No photo-capture, shutter flash, or personal painting album UI/storage is included.

## Comments

- **Gallery Editorial Restyle (`index.html`, `src/styles/tokens.css`, `src/styles/intro.css`, `src/styles/hud.css`, `src/styles/narrative.css`)**:
  - Replaced legacy blue-slate sci-fi frosted glassmorphism (`backdrop-filter`) with deep gallery charcoal (`#0b0a10`) tactile matte plaques, warm parchment cream ink (`#f4ecd8`), and muted gallery brass/ochre rules (`#d4a662`, `#c88547`, `#d96b43`).
  - Introduced classic serif display hierarchy (`--font-display: 'Iowan Old Style', 'Palatino Linotype', 'Book Antiqua', Georgia, 'Times New Roman', serif`) across landing titles, split narrative display headlines, HUD identity, Discovery Log, Companion Robot heading, and Paint Style menu titles paired with readable body typography (`Schibsted Grotesk`) and mono keycaps/code (`IBM Plex Mono`).
  - Added tactile pigment swatches (`.paint-swatch[data-style=...]`) for all five mediums.
- **Live 5-Medium `Paint Style` Switcher (`src/ui/GameHUD.jsx`, `src/ui/IntroScreen.jsx`)**:
  - Wired reactively to `src/paint/paintStyleStore.js` (`PAINT_STYLE_IDS`, `PAINT_STYLES`, `usePaintStyle`, `paintStyleActions`, `getPaintStyleState`).
  - Added an always-accessible top-right `Paint Style` selector in `GameHUD` (trigger pill + expandable WAI-ARIA `radiogroup` gallery menu with swatches, descriptions, and `1`–`5` shortcuts, plus calm non-blocking toast plaque on keyboard switch and bottom-left `P` cycle action) and a compact 5-medium preview strip on `IntroScreen`.
  - Non-conflicting shortcuts: `P` cycles mediums and `1`–`5` select directly without interfering with `WASD`/Arrows/`Space`/`Shift`/`V`/`M`/`E`/`Escape`; `Escape` closes open menus cleanly in capture phase without undocking `SpatialNarrative`.
- **Canonical Glossary & Exclusions (`src/ui/IntroScreen.jsx`, `src/ui/GameHUD.jsx`, `src/ui/SpatialNarrative.jsx`)**:
  - Aligned user-facing copy and `aria-label`s to `GLOSSARY.md` (`Entry Portal`, `Origins`, `Sanctuary`, `Sanctuary Fan`, `One Thread`, `Glider`, `Companion Robot`, `Paint Style`, `Underpainting`).
  - Preserved 100% of Ticket 02 `#21` forward `-Z` `Sanctuary Fan` minimap projection (`projectFanToMinimap`, `buildMinimapBranchPath`), wayfinding compass, vertical timeline, discovery log, 3-stage project tabs/routes, and `Companion Robot` Q&A.
  - Explicitly excluded all photo-capture, shutter flash, and painting album UI/storage.
- **Verification**:
  - `node --test tests/ticket07Ui.test.js`: 5/5 passing.
  - `npm run build`: clean production build (`1758 modules`, `0` errors).
