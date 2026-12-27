# 04: Keyboard-Only Clean Canvas UI Toggle

**What to build:** Provide a provisional keyboard-only toggle (`H`) that hides and restores the entire 2D editorial interface so the visitor or reviewer can inspect and fly through the 3D painted universe on a completely unobstructed canvas with zero on-screen UI chrome.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] Pressing `H` after entering the experience toggles the entire 2D interface on and off, completely hiding both the main HUD chrome and any open docked `Sanctuary` narrative overlay when hidden, and restoring them cleanly when pressed again.
- [x] Zero new buttons, floating icons, or watermarks are added to the screen in either the visible or hidden state—the toggle operates exclusively via the `H` keyboard shortcut.
- [x] Pressing `H` while focus is inside an editable text field or input element does not trigger the UI toggle.
- [x] While the interface is hidden, `Glider` flight controls, `One Thread` scrolling, 3D interactive graph node picking, and live `Paint Style` keyboard shortcuts (`P` and `1`–`5`) remain fully functional.
- [x] Automated UI tests verify the `H` toggle state transitions, zero extra button rendering, and input-focus guard behavior.

## Comments

- Added `uiHidden: false` to `uiState` along with `gameActions.toggleUiHidden()` and `gameActions.setUiHidden(hidden)` in `src/state/gameState.js` (resetting `uiHidden: false` in `startExperience()`).
- Created `src/ui/globalShortcuts.js` with `isEditableElement`, `createGlobalShortcutHandler`, and `attachGlobalShortcuts` handling `H`/`h` (Clean Canvas UI toggle) and hoisted `P`/`1`–`5` (`Paint Style` switching) with editable-element, modifier-key (`Ctrl`/`Meta`/`Alt`), repeat, and `started` guards plus proper `keydown` cleanup.
- Mounted `attachGlobalShortcuts(window)` in `src/App.jsx` when `state.started` is true and gated both `<GameHUD />` and `<SpatialNarrative />` on `!state.uiHidden` with zero added buttons, icons, or watermarks.
- Removed the duplicate `P`/`1`–`5` keydown listener from `src/ui/GameHUD.jsx` while preserving the live Paint Style toast on `styleId` updates when HUD is visible.
- Added `tests/cleanCanvasToggle.test.js` (6 tests) and updated `tests/ticket07Ui.test.js` (5 tests) for the hoisted shortcut handler; all 11 tests and `npm run build` pass.
