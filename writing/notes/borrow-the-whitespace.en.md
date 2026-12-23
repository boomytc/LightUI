---
title: Delight borrows whitespace, never moves in
date: 2026-12-23
summary: Expressive feedback on a state switch should borrow existing negative space and return to calm in ~2s — preempting rapid switches, mirroring in RTL, and settling immediately under reduced motion.
related: transient-stage
---

Low-frequency state switches like changing language or workspace invite a brief touch of warmth, yet usually fail in two ways: pinning permanent artwork that erodes text contrast, or popping an alert that interrupts reading. Treating a language switch as a brief trip works only when the stage visits and leaves.

What transfers is not the illustration skin, but four constraints.

- **Borrow existing negative space**: stage the motion in the trailing margin and divider track already present; container geometry and label slots stay frozen.
- **Return to calm in ~2s**: a bounded `idle → enter → dwell → exit → idle` loop clears completely after a short dwell, giving the surface back to copy.
- **Latest-Wins preemption**: rapid switches increment a monotonic `generation` and cancel the outgoing scene — no backlog queue, no double exposure.
- **Deterministic RTL & reduced motion**: scope `dir="rtl"` to the menu, mirror logically while keeping intact text nodes for Arabic shaping, and settle straight to `idle` under `prefers-reduced-motion` while keeping the switch and `aria-live` intact.

Swap the architectural silhouettes for a hairline coordinate grid and the same state machine holds. For functional interruption see [Notifications](/s/notify-taxonomy); for a persistent edge accent see [Border beam](/s/border-beam); how the questions chain is on the [map](/graph).
