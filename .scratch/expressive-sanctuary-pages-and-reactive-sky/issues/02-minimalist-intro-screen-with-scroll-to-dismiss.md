# 02: Minimalist IntroScreen with Scroll-to-Dismiss Animation & Depth Parallax

**What to build:** Distill `IntroScreen` down to a pure, uncluttered entrance over the untouched central `Entry Portal`: only Juan López Garda's name poised monumentally above the portal (with subtle pointer depth parallax from Ticket 01) and two ultra-minimalist entry actions below (`Enter with sound` as a delicate translucent pill and `Enter muted` as a quiet borderless typographic action). Remove the university/GitHub header, role subtitle, invitation paragraph, `Paint Style` chip bar, and keyboard shortcut legend. Starting a wheel scroll or vertical touch swipe—as well as clicking either button or pressing `Enter`—plays an authored exit animation (smooth fade and upward lift, immediately releasing pointer events) while transitioning cleanly into the `Entry Corridor`, and `P` / `1–5` `Paint Style` shortcuts continue working silently before entry.

**Blocked by:** 01: Mouse-Reactive Pointer State, Camera Micro-Parallax & Painted Sky Dome Current

**Status:** done

- [x] `IntroScreen` renders only the creator's name (`<h1>`) above the open central `Entry Portal` sightline and the two minimalist actions (`Enter with sound` pill and `Enter muted` typographic button) below, removing the legacy header, role subtitle, invitation paragraph, `Paint Style` chip bar, and keyboard shortcut footer.
- [x] The `Entry Portal` framing remains untouched and unobstructed between the name and the entry actions across desktop, mobile, and short viewports.
- [x] Triggering entry via wheel scroll, vertical touch swipe, clicking `Enter with sound` / `Enter muted`, or pressing `Enter` plays a smooth exit animation (`pointer-events: none` immediately on exit start) before unmounting the intro overlay, handing control smoothly to the `Entry Corridor` and `One Thread`.
- [x] Silent keyboard shortcuts (`Enter`, `P`, and `1–5`) continue to work while `IntroScreen` is active.
- [x] Subtle pointer depth parallax moves the intro title gently on desktop and disables cleanly under `prefers-reduced-motion` and coarse/touch pointers.
- [x] UI contract tests (including updated `IntroScreen` assertions) verify the minimalist DOM contract, scroll-to-dismiss behavior, `craft-floor` compliance, canonical `GLOSSARY.md` terms, and zero forbidden static-exclusion tokens, and the full test suite + production build pass.
