# Expressive Sanctuary Pages, Minimalist Intro & Mouse-Reactive Painted Sky

**Status:** done

## Problem Statement

After completing the HUD-less 3-act `Sanctuary Page` architecture, the 2D editorial layer still feels too flat and visually understated against the rich 3D painted universe:
1. Every `Sanctuary Page` sits in a narrow, uniform single-column block with modest typography, no bespoke graphic accents, and no display headings in Acts 2 and 3—making Acts 2 and 3 read like flat floating paragraphs rather than an authored editorial showcase.
2. `IntroScreen` still carries visual clutter (university header, GitHub link, role line, invitation paragraph, `Paint Style` chip bar, and keyboard shortcut legend) instead of letting the live `Entry Portal` and the visitor's name command the frame, and it does not dismiss smoothly when the visitor naturally starts scrolling.
3. Moving the cursor across the viewport produces no living spatial response from the painted universe or typographic depth planes, making the background and text feel static and glued flat to the screen.

## Solution

Transform the portfolio's editorial presentation and ambient pointer responsiveness across three cohesive upgrades while preserving the HUD-less, frameless ethos of `ADR 0003` and the WebGL2 dual-target MRT `Stroke Cloud` pipeline of `ADR 0001`:

1. **Minimalist, Scroll-Dismissible `IntroScreen`**: Strip `IntroScreen` down to only Juan López Garda's name poised monumentally above the untouched central `Entry Portal` sightline and two ultra-minimalist entry actions (`Enter with sound` as a delicate translucent pill and `Enter muted` as a quiet typographic action) below. Starting a wheel scroll or vertical touch swipe—as well as clicking either button or pressing `Enter`—triggers a smooth authored exit animation while immediately releasing pointer events into the `Entry Corridor`, with `P` and `1–5` `Paint Style` shortcuts continuing to work silently in the background.
2. **Sculptural, Multi-Plane 3-Act `Sanctuary Pages`**: Elevate `Schibsted Grotesk` (paired with `IBM Plex Mono` strictly for quantitative metrics, routes, and code) into a bold, non-flat editorial system blending monumental scale, dramatic word-scale contrast, and six bespoke thin-stroke (`1.5px`) geometric SVG emblems integrated inline inside Act 1 headlines—one tailored to each `Sanctuary`. Give Acts 2 and 3 concise sculptural display lead-ins, elevated contrast (multi-layer soft offset shadows plus a subtle atmospheric contrast boost in the 3D silhouette cushion behind active text zones), multi-plane cursor micro-parallax separating headline, emblem, and prose depth planes, and refined tactile pill styling for interactive links and controls (GitHub, `Companion Robot` prompts, and 20-node graph controls) with zero opaque cards, dark curtains, or `backdrop-filter`.
3. **Coordinated Mouse-Reactive 3D Background**: Introduce a smooth, damped pointer-response layer active across the `Entry Corridor`, `One Thread`, and `Sanctuary Pages`. Moving the mouse drives (a) gentle damped camera micro-parallax (`±1.8°` yaw / `±1.1°` pitch) and (b) a living painterly current and subtle wet-pigment gloss shimmer on the `Painted Sky Dome` brushstrokes around the cursor across all five `Paint Styles`. All pointer reactions pause cleanly during free-flight drag, deterministic camera overrides, coarse/touch pointers, and `prefers-reduced-motion`.

## User Stories

1. As a first-time visitor landing in the `Entry Corridor`, I want to see only the creator's name above the open `Entry Portal` and two minimalist audio-choice buttons below, so that the painted 3D portal commands my attention without HUD clutter.
2. As a visitor on `IntroScreen`, I want starting to scroll with my mouse wheel or swiping vertically on touch to smoothly animate the intro overlay away and launch me forward into the `Entry Portal`, so that exploration begins effortlessly without forcing a button click.
3. As a visitor who clicks `Enter with sound` or `Enter muted`, I want `IntroScreen` to play the same smooth exit animation and immediately hand control to the 3D scene with my chosen audio state, so that the transition feels seamless rather than an abrupt unmount.
4. As a keyboard visitor on `IntroScreen`, I want `Enter`, `P`, and `1–5` to keep working silently to enter or switch `Paint Styles`, so that power controls remain intact without cluttering the screen.
5. As a visitor inspecting any `Sanctuary`, I want Act 1 to greet me with a monumental, high-contrast display headline featuring dramatic word-scale contrast and a bespoke inline geometric SVG emblem unique to that `Sanctuary`, so that each world feels like an authored editorial cover rather than plain text.
6. As a visitor scrolling into Act 2 or Act 3 of any `Sanctuary Page`, I want each act to open with a concise sculptural display lead-in above the body prose and structured tabular metrics, so that no act ever reads like a flat, unanchored paragraph.
7. As a visitor reading a `Sanctuary Page` over bright or textured brushwork across all five `Paint Styles` (including `Watercolour`), I want enhanced luminance separation via multi-layer soft offset text shadows and a subtle atmospheric contrast boost in the 3D silhouette cushion, so that every word stays effortlessly legible (WCAG AA `>= 4.5:1` body, `>= 3:1` display) without opaque cards or dark scrim curtains.
8. As a visitor interacting with the GitHub link, `Companion Robot` dialogue prompts, or ValenHack/DataHelper 20-node graph selectors inside a `Sanctuary Page`, I want tactile translucent pill/hairline affordances with crisp hover and keyboard focus states, so that interactive elements feel clearly actionable while leaving surrounding 3D raycasting and drag unobstructed.
9. As a desktop visitor moving my mouse over the `Entry Corridor`, `One Thread`, or any `Sanctuary Page`, I want the 3D camera to respond with subtle, damped micro-parallax (`±1.8°` yaw / `±1.1°` pitch), so that the painted universe feels tangibly three-dimensional.
10. As a desktop visitor moving my mouse across the sky, I want the brushstrokes of the `Painted Sky Dome` near my cursor to subtly deflect into a living current and catch a delicate wet-pigment shimmer coherent with the active `Paint Style`, so that the painted canvas feels alive under my hand.
11. As a desktop visitor reading a `Sanctuary Page` or `IntroScreen`, I want the display headline, inline SVG emblem, and supporting prose/metrics to shift on slightly different micro-parallax depth planes (`±6px`, `±10px`, `±3px`), so that the typography feels spatially layered in front of the 3D world rather than flat.
12. As a visitor who drags the canvas to enter free `Glider` flight, I want all mouse-parallax and sky-wake offsets to smoothly yield and pause immediately, so that pointer reactivity never fights steering or triggers accidental interactions.
13. As a visitor with `prefers-reduced-motion: reduce` enabled or using a touch device, I want mouse-driven camera parallax, 2D typographic parallax, and sky-wake deflection to stay disabled (and transitions simplified), so that the experience remains comfortable and accessible.
14. As an automated verification harness using deterministic camera overrides, I want pointer offsets to zero out immediately whenever a camera override is active, so that deterministic framing remains rock-solid.

## Implementation Decisions

- **Canonical Vocabulary & ADRs**: Preserve `ADR 0001` (every 3D material writes to dual-target MRT `gAux`), `ADR 0002` (painterly figure-ground separation without Depth-of-Field blur), and `ADR 0003` (unified `Schibsted Grotesk` + `IBM Plex Mono` strictly for metrics/routes/code, HUD-less viewport, zero opaque cards, zero dark scrim curtains, zero kickers/eyebrows, zero `backdrop-filter`).
- **Shared Pointer-Reactivity State Module**: Introduce a focused, pure math/state seam for pointer reactivity (normalizing screen coordinates to `[-1, 1]`, computing damped target & velocity with exponential smoothing, enforcing zeroed output when dragging, reduced-motion, coarse pointer, or camera override is active, and computing both camera yaw/pitch parallax offsets and 2D CSS plane offsets). Store 60fps mutable pointer values in the existing shared mutable world reference so R3F `useFrame` loops and lightweight CSS custom-property updates consume them without triggering React re-renders.
- **Painted Sky Dome Pointer-Reactive Shader Uniforms**: Extend the `Stroke Cloud` shader uniform contract with pointer NDC and smoothed pointer velocity uniforms (defaulting to neutral/zero so non-sky `Stroke Cloud` worlds incur zero unintended drift). Inside the `Painted Sky Dome` vertex/fragment path (gated by the `dome` stroke flag and pointer influence), apply a localized, smooth-falloff tangential deflection and subtle wet-pigment specular/luminance lift around the projected cursor direction, harmonized across all five `Paint Styles`.
- **Camera Micro-Parallax Integration**: Apply the bounded, exponentially damped camera micro-parallax (`±1.8°` yaw / `±1.1°` pitch) inside the flight camera rig during `Entry Corridor` idle, `One Thread` cruise, and `Sanctuary` 3-act framing—yielding cleanly to free-flight drag, breakaway movement, and deterministic camera overrides.
- **Minimalist Scroll-Dismissible `IntroScreen`**: Keep `IntroScreen` mounted during its authored exit transition (~480ms exponential fade + upward drift with immediate `pointer-events: none`) rather than unmounting on the same frame as `started = true`, or coordinate an exiting state in the root shell so both button clicks and initial wheel/vertical-touch scroll trigger the smooth dismissal animation while advancing into the `Entry Corridor`. Remove the top metadata bar, role subtitle, invitation copy, `Paint Style` chip bar, and keyboard shortcut legend; keep only the monumental name above the open `Entry Portal` window and the minimalist `Enter with sound` pill + `Enter muted` text button below. Preserve silent `Enter`, `P`, and `1–5` keyboard handlers.
- **Sculptural 3-Act `Sanctuary Page` Data & Inline SVG Emblems**:
  - Extend the `Sanctuary Page` content model so every `Sanctuary` defines:
    - Act 1 structured headline segments supporting contrasting word scales (normal display vs quiet editorial connector) and inline geometric SVG emblem placement,
    - Concise display lead-in headings (`lead`) for Acts 2 and 3 across all six `Sanctuaries`,
    - Structured metric items so metrics render with crisp tabular rhythm rather than a raw flat string.
  - Author a dedicated vector emblem module exporting six minimal, uniform `1.5px`-stroke geometric SVG emblems (no emojis, no sketch/doodle filters, `aria-hidden="true"` inline inside headings): *Origins* (orbital wave), *Tech* (spatial wireframe prism), *Python & AI* (neural constellation), *DataHelper* (dual-plane graph/SQL), *ValenHack* (civic route compass), and *Data Science* (topographic wind contours).
- **Multi-Plane Typographic Depth & Figure-Ground Contrast**:
  - Widen the focal editorial composition slightly where needed for monumental Act 1 display headlines while keeping the opposing 3D `Sanctuary` completely unobstructed and preserving `pointer-events: none` on all layout wrappers (with `pointer-events: auto; width: fit-content` on interactive controls).
  - Drive subtle CSS custom properties (`--px`, `--py`) on the active `Sanctuary Page` and `IntroScreen` containers from the shared pointer state so headline (`±6px`), inline emblem (`±10px`), and prose/metrics (`±3px`) sit on distinct parallax depth planes (zeroed under `prefers-reduced-motion` and coarse pointers).
  - Strengthen legibility across all five `Paint Styles` (especially `watercolour`) using multi-layer soft offset shadows (never zero-offset colored halos) and a modest opacity/contrast lift in the 3D silhouette cushion when a `Sanctuary` is focused.
  - Style interactive controls (GitHub link, `Companion Robot` prompts, ValenHack routes, DataHelper modes) with refined translucent hairline pill affordances and clear active/hover/focus-visible states while preserving `data-sanctuary-interactive="true"` and keyboard arrow-key isolation.

## Testing Decisions

Good tests verify observable external behavior and design contracts at high-leverage seams rather than internal implementation details:
1. **Pointer-Reactivity Seam**: Pure-function unit tests verifying pointer NDC clamping, exponential damping, velocity decay, camera yaw/pitch bounds (`±1.8°` / `±1.1°`), 2D parallax plane offsets (`±6px` / `±10px` / `±3px`), and strict zeroing under dragging, `cameraOverride`, touch/coarse input, and `prefers-reduced-motion`.
2. **Painted Sky Dome Shader & MRT Seam**: Verify the `Stroke Cloud` material exposes the pointer uniforms with safe zero defaults, preserves dual-target MRT `gAux` output, and keeps sky/cushion luminance contracts green across all five `Paint Styles`.
3. **Minimalist `IntroScreen` & Scroll-Dismissal Seam**: Update and extend UI contract tests to verify `IntroScreen` renders only the creator's name + `Enter with sound` / `Enter muted` actions (with legacy header, role, invitation, paint chip bar, and shortcut footer removed), supports wheel/touch scroll dismissal with an exit animation state, and retains silent `Enter`/`P`/`1–5` shortcuts.
4. **Sculptural 3-Act `Sanctuary Page` & Accessibility Seam**: Extend existing Sanctuary Page tests to verify all 6 `Sanctuaries` expose structured Act 1 inline emblems + word-scale tokens, Acts 2 and 3 display lead-ins, WCAG AA contrast ratios (`>= 4.5:1` body, `>= 3:1` display) across all 5 `Paint Styles`, zero `craft-floor` bans (no kickers, no opaque cards, no `backdrop-filter`, no static-exclusion forbidden tokens), and intact 20-node graph / `Companion Robot` keyboard & pointer-events contracts.
5. **Production Build & Full Regression Suite**: `node --test tests/*.test.js` and `npm run build` must both pass with zero errors or warnings.

## Out of Scope

- Replacing `Schibsted Grotesk` with a serif typeface or amending `ADR 0003`.
- Redesigning the 3D `Entry Portal` geometry, `One Thread` spline path, or the six 3D `Sanctuary` dioramas themselves.
- Adding persistent on-screen HUD elements, minimaps, or opaque modal cards.
- Modifying audio synthesis logic beyond connecting `IntroScreen` entry actions to existing audio start/mute hooks.

## Further Notes

- Static exclusion regex in existing UI tests forbids words such as `snapshot`, `album`, `localStorage`, etc. anywhere in UI JSX or CSS files (including comments and variable names); avoid them strictly.
- All interactive 3D click handlers continue to respect the `>6px` pointer-drag guard so mouse-parallax or free-flight drags never misfire clicks.
