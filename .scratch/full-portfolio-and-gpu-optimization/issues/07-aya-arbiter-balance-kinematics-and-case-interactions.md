# 07: AYA Old-Code Arbiter Rigid-Body Kinematics and Four-Case Audit Interactions

**What to build:** Visiting the `AYA` `Project Sanctuary` animates the Old-Code Arbiter Balance, its vertically suspended old-code and new-code pans, its sweep crown stream, its signoff stone, and its six review-tier monoliths with physical damped spring-suspension kinematics in Blood, letting the visitor switch live across all four audit cases (`ju26-issue-2297`, `ju26-issue-2283`, `ju26-issue-2234`, `ju26-issue-2129`) via 3D picking or case-selection actions while dynamic lighting shifts smoothly between alarm vermilion and equilibrium emerald.

**Blocked by:** 04: Pre-Interleaved Sanctuary Asset Packer, Progressive Worker Streaming, and Prefix LOD

**Status:** done

- [x] Blood implements deterministic rigid-body suspension kinematics for `AYA` using the baked pivot anchors (`beam`, `old_pan`, `new_pan`, `sweep_stream`, `signoff_stone`, and `tier_glow_1..6`), keeping both pans hanging vertically under gravity as the balance beam tilts and settles with damped oscillation across case transitions.
- [x] Selecting any of the four audit cases (`ju26-issue-2297`, `ju26-issue-2283`, `ju26-issue-2234`, `ju26-issue-2129`)—either through `FrameInput` selection actions or 3D click/hover on the `AYA` monoliths/pans—smoothly transitions beam tilt angle, individual six-tier monolith glow opacities, sweep-crown speed, and the `AYA` dynamic point light between alarm state and balanced equilibrium state.
- [x] Native `blood test` suites verify beam tilt convergence, vertical pan suspension invariants, per-case tier activation targets across all four cases, and `@budget(max_heap_allocs: 0)` during continuous kinematic stepping.

## Comments

- Implemented Copy-only `@repr(C) @derive(Copy)` `AyaArbiterState`, sub-stepped spring-damper rigid-body balance kinematics (`k = 42.0`, `c = 10.8`, case impulse `±0.26`, `sub_dt <= 0.025s`), vertically suspended pans (`up == [0, 1, 0]`), crown-anchored sweep stream pulsing, Act 3 signoff glow accentuation, six-tier monolith opacity damping with active shimmer, dynamic Point Light Slot 4 (`#ff6e48` alarm vermilion <-> `#4ce0b3` equilibrium emerald <-> `#ffd28a` Act 3 gilt), and allocation-free 3D raycast picking (`HOVER_TARGET_AYA_OLD_PAN..TIER_6 = 20..27`, `ACTION_POINTER_CLICK_3D = 10`) in `aya_arbiter.blood`.
- Wired `AYA` sub-layer transforms/opacities and Point Light Slot 4 in `sanctuary_world.blood`, integrated bidirectional editorial sync and 3D picking in `wasm_abi.blood`, and added minimal `< 6px` drag-threshold 3D click dispatch + `canvas.dataset.hoveredTarget` reflection in `web/host.js` (leaving `abi_types.blood` byte-identical and shaders untouched).
- Verified with `blood check`, `blood test` (90/90 passed including 5 new suites in `aya_arbiter_tests.blood` confirming tilt convergence, vertical pan suspension invariants, per-case tier/light targets, 3D raycast picking, and `0` heap allocations), `blood lint`, `./scripts/build-wasm.sh` (`400,206` bytes, `0` JS imports), and headless Chrome verification across all 4 cases + live 3D hover/click (`0` console/page/WebGL errors, `0` steady-state `vertexAttribPointer` calls).
