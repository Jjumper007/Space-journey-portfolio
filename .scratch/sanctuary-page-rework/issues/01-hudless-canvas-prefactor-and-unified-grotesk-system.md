# 01: HUD-less Canvas Prefactor, Minimal Audio Control, and Unified Grotesk Design System

**What to build:** Strip out the entire flight HUD—removing telemetry readouts, compass pills, vertical timeline, constellation minimap, discovery log drawer, flight keycap strips, mobile touch button dock, and floating `Paint Style` dropdown—so the painted 3D universe commands the full viewport with only a single transparent, unobtrusive corner audio toggle, while unifying the visual design system, `IntroScreen`, and 3D graph typography around clean `Schibsted Grotesk` editorial display/body type and `IBM Plex Mono` technical metadata.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] Once the visitor enters the experience, zero flight HUD chrome, plaques, compass bars, minimaps, timelines, discovery drawers, touch button docks, or floating `Paint Style` menus appear on screen during flight or inside a `Sanctuary Page`.
- [x] A single borderless, background-free fine-stroke SVG `Mute/Unmute` toggle sits in the top-right safe-area corner (`44×44px` accessible hit area, `~0.45` resting opacity rising to `1.0` on hover and keyboard focus), toggles procedural audio in sync with a global `M` keyboard shortcut, and hides completely alongside all other 2D UI when the visitor toggles clean-canvas mode (`H`).
- [x] Global non-conflicting keyboard shortcuts remain active after entry (`P` and `1–5` for live `Paint Style` switching, `M` for audio mute/unmute, `Space` for harmonic ripple, `V` for `Glider` camera view, `H` for clean-canvas UI hide) with input-focus and modifier-key guards intact.
- [x] The design token system, `IntroScreen`, and 20-item 3D graph billboard labels unify around `Schibsted Grotesk` (for display and editorial copy) and `IBM Plex Mono` (reserved strictly for code, metrics, routes, and keycaps) over crisp neutral light ink—replacing classic serif display stacks, brass box borders, and cream pill backgrounds while preserving `IntroScreen`'s sound/muted entry actions, initial `Paint Style` selector, and updated HUD-less control legend, as well as the auxiliary MRT pass-through flag that keeps 3D typography razor-sharp.
- [x] Automated tests and the production build pass cleanly with all removed flight HUD expectations replaced by coverage for the minimal corner audio toggle, `M` shortcut, unified `Schibsted Grotesk` / `IBM Plex Mono` design system, and `GLOSSARY.md` terminology.

## Comments

- **Verifier (`verifier`)**: Verified Ticket 01 across both parallel slices (`t01-ui-hud` and `t01-3d-type`).
  - `node --test tests/*.test.js`: 58/58 passing (0 failed).
  - `npm run build`: succeeded cleanly in 4.18s (`dist/index.html`, `dist/assets/index-*.css`, `dist/assets/index-*.js`).
  - Confirmed `GameHUD.jsx` and `hud.css` removed; `AudioToggle` mounted behind `state.started && !state.uiHidden` with borderless `44×44px` safe-area SVG (`0.45` -> `1.0` opacity); global shortcuts (`H`, `M`, `P`, `1–5`) in `globalShortcuts.js` with editable/modifier/repeat guards and zero conflict with `FlightController.jsx` (`Space`, `V`); unified `Schibsted Grotesk` + `IBM Plex Mono` + `#f4f6fa` neutral light ink across `index.html`, `tokens.css`, `intro.css`, `IntroScreen.jsx`, `projectGraphsStrokes.js`, and `PaintedSpatialGraphs3D.jsx` with MRT `gAux.b = -1.0` pass-through intact, zero legacy serif/brass/parchment/eyebrow/backdrop-filter regressions, and canonical `GLOSSARY.md` terminology throughout.
