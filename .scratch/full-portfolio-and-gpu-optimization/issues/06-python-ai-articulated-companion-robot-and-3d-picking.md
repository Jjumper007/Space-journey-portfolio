# 06: Articulated Companion Robot Kinematics, Gaze Tracking, and 3D Raycast Picking

**What to build:** Visiting the `Python & AI` `Discipline Sanctuary` brings the articulated porcelain-and-cobalt `Companion Robot` to life above its reflecting pool—tracking the visitor's gaze smoothly, breathing with three glowing hover-wave rings, responding to 3D pointer hover and click raycast picking across `Sanctuaries` and actors, and performing its cheerful hop, double-nod, right-arm wave, and expanding pool ripple choreography when clicked in 3D or triggered by Q&A prompt selection.

**Blocked by:** 04: Pre-Interleaved Sanctuary Asset Packer, Progressive Worker Streaming, and Prefix LOD

**Status:** ready-for-agent

- [ ] Blood unprojects pointer NDC coordinates against the active camera matrices to perform allocation-free 3D ray-sphere / bounding-volume hover and click hit-testing across `Sanctuaries` and interactive 3D actors, exposing hovered target state in `FramePlan` (so the thin host updates pointer cursor affordances) and dispatching 3D click focus/interaction actions without any JavaScript raycaster.
- [ ] Blood computes articulated hierarchical `model_matrix` transforms for all `Companion Robot` layers (`robot_head_solid`, `robot_head_glow`, `robot_torso_solid`, `robot_torso_glow`, `robot_left_arm`, `robot_right_arm`, and `robot_hover_wave_0..2`) plus a procedural expanding reaction ripple ring in the `Python & AI` reflecting pool.
- [ ] During idle and inspection, the `Companion Robot` smoothly yaws/pitches its head toward the visitor camera within natural joint limits and modulates hover-wave phase and pool glint intensity; clicking the robot in 3D or selecting any Q&A prompt triggers the 1.6-second reaction envelope (hop, double-nod, right-arm wave, and expanding pool ripple ring) and focuses `Python & AI` if not already inspected.
- [ ] Native `blood test` suites verify 3D raycast hit/miss precision, `Companion Robot` joint-angle clamping, deterministic reaction choreography envelopes, and `@budget(max_heap_allocs: 0)`.
