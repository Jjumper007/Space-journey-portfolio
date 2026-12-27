# HUD-less Scrollytelling and Frameless Sanctuary Pages

Instead of overlaying a persistent flight HUD (`GameHUD` telemetry, minimap, compass, discovery log, and style dropdown) and locking the camera inside a modal sidebar overlay (`SpatialNarrative` with dark scrim curtains and boxed plaques) when inspecting a Sanctuary, we present the 3D painted universe with zero flight chrome—retaining only a transparent corner audio toggle—and turn every Sanctuary inspection into a frameless 3-act `Sanctuary Page` integrated directly into the 3D scene. Continuous scroll unifies travel along `One Thread` with the 3-act camera choreography and typographic beats of each `Sanctuary Page`, while keyboard and pointer flight inputs (`WASD`, mouse drag, or direct Sanctuary clicks) remain non-blocking so the visitor can break away into free flight at any instant without modal friction.

## Consequences

- `GameHUD` and all opaque plaques, dark gradient scrims (`narrative-feather`), brass box borders, and decorative frequency meters are removed so the painted 3D canvas commands the viewport at all times.
- Typography across `IntroScreen`, `Sanctuary Pages`, and 3D graph node labels unifies around clean editorial grotesk (`Schibsted Grotesk`) paired with `IBM Plex Mono` strictly for metrics, routes, and code, relying on asymmetric 3D camera framing over dark sky/cushion negative space for contrast rather than dark overlay boxes.
- Touch devices navigate the entire portfolio seamlessly via continuous vertical swipe along `One Thread` and through each `Sanctuary Page` without needing an on-screen touch button dock, while desktop power controls (`P` / `1-5` for `Paint Style`, `M` for audio, `Space` for ripple, `V` for view, `H` for clean canvas) remain available via keyboard shortcuts.
