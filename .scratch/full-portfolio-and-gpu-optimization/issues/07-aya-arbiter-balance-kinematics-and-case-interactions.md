# 07: AYA Old-Code Arbiter Rigid-Body Kinematics and Four-Case Audit Interactions

**What to build:** Visiting the `AYA` `Project Sanctuary` animates the Old-Code Arbiter Balance, its vertically suspended old-code and new-code pans, its sweep crown stream, its signoff stone, and its six review-tier monoliths with physical damped spring-suspension kinematics in Blood, letting the visitor switch live across all four audit cases (`ju26-issue-2297`, `ju26-issue-2283`, `ju26-issue-2234`, `ju26-issue-2129`) via 3D picking or case-selection actions while dynamic lighting shifts smoothly between alarm vermilion and equilibrium emerald.

**Blocked by:** 04: Pre-Interleaved Sanctuary Asset Packer, Progressive Worker Streaming, and Prefix LOD

**Status:** ready-for-agent

- [ ] Blood implements deterministic rigid-body suspension kinematics for `AYA` using the baked pivot anchors (`beam`, `old_pan`, `new_pan`, `sweep_stream`, `signoff_stone`, and `tier_glow_1..6`), keeping both pans hanging vertically under gravity as the balance beam tilts and settles with damped oscillation across case transitions.
- [ ] Selecting any of the four audit cases (`ju26-issue-2297`, `ju26-issue-2283`, `ju26-issue-2234`, `ju26-issue-2129`)—either through `FrameInput` selection actions or 3D click/hover on the `AYA` monoliths/pans—smoothly transitions beam tilt angle, individual six-tier monolith glow opacities, sweep-crown speed, and the `AYA` dynamic point light between alarm state and balanced equilibrium state.
- [ ] Native `blood test` suites verify beam tilt convergence, vertical pan suspension invariants, per-case tier activation targets across all four cases, and `@budget(max_heap_allocs: 0)` during continuous kinematic stepping.
