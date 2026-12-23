# Transient stage

Expressive feedback on a state switch should borrow existing negative space, play in layered beats, and return to calm in ~2 seconds — never move in permanently or interrupt with a toast.

## The problem

Adding a brief sense of arrival when switching language, region, or workspace breaks in predictable ways: artwork stays pinned behind the menu and erodes text contrast; rapid clicks pile into a queue that replays stale transitions seconds late; stage coordinates hardcoded to physical `right` collide with Arabic `dir="rtl"` copy; or splitting labels into per-character `<span>` nodes breaks cursive Arabic shaping.

## The rule

Drive the stage with a single monotonic-generation state machine — `idle → enter → dwell → exit → idle` — borrowing only empty space that already exists and keeping box geometry frozen. The same machine drives either architectural silhouettes (`Scenic`) or a restrained coordinate grid and hairline accent (`Product`): what transfers is the state machine and whitespace discipline, not the illustration skin.

- **Borrow existing negative space**: stage layers live in the trailing margin and along the divider track; container size, padding, and fixed `min-inline-size` label slots never shift.
- **~2s budget returning to calm**: staggered enter (~360ms), brief dwell (~1240ms), and clean exit (~460ms) settle back to `idle` so the menu returns to reading clarity.
- **Latest-Wins preemption**: each switch increments a monotonic `generation` and immediately cancels the outgoing scene — zero backlog queue, zero double exposure.
- **Deterministic RTL & reduced-motion degradation**: scope `dir="rtl"` strictly to the menu container, mirror layout and paths via `inset-inline-end` and `mirrorX`, and keep each label a single intact text node so Arabic ligatures stay intact; `prefers-reduced-motion` skips the choreography and settles straight to `idle` while preserving the locale switch and `aria-live` announcement.

## Versus persisting, queuing, or hardcoding

| | Persist / queue / hardcode | Transient stage |
| --- | --- | --- |
| Space & box model | Expands the frame or competes with copy | Borrows trailing whitespace & divider; zero layout shift |
| Dwell budget | Stays mounted and degrades contrast | ~2s bounded cycle that clears back to `idle` |
| Rapid switching | Queues stale scenes and falls behind | Latest-Wins generation preemption; zero backlog |
| RTL direction | Hardcoded physical `right` covers copy | Logical insets + `mirrorX`; intact text nodes preserve shaping |
| Reduced motion | Keeps flashing or freezes mid-fade | Settles immediately to `idle`; semantic switch & `aria-live` intact |

## When not to use

Skip a transient stage for high-frequency repeated controls (like toggles or bulk checkboxes), where peripheral motion quickly turns into noise. Errors, permission blocks, and task confirmations that demand acknowledgement belong in `notify-taxonomy`, not an ambient whitespace stage.
