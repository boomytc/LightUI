# How to add a study

One folder per idea. Do not start a second implementation of the same idea
in another folder unless the first one is retired.

Read `docs/study-contract.md` together with this file.

## Name

Use a short kebab-case slug that names the *behavior*, not the product it
came from.

Good: `intent-cascade`, `magnetic-snap`, `undo-stack-ime`.
Bad: `amazon-menu`, `grok-demo`, `new-study`.

## Kind or new study

Same **question**, a new skin → add a kind to the existing study.
A new **question you must answer first** → open `studies/<slug>/`, set
`asks`, and hang `links` (`after` / `contrast`) on the graph.

The first question is not only “which widget machine is this.” It may be:

| Kind of question | What the user hits | Example |
| --- | --- | --- |
| Machine / taxonomy | Looks the same, commits / occupies / opens differently | 下拉框、导航栏、侧边栏、页签、控件 |
| Construction | Naive assembly shows a seam | 内凹角：挖孔还是缝回去 |
| Motion-follow | The motion is tied to the wrong property or unit | 扫光跟字走还是跟块走 |
| Continuous → discrete | Pointer / scroll maps onto the wrong grain | 视线落到格子；斜向穿越该不该换项 |
| Physics reconstruction | Sparse samples or a throw rebuilt as continuous motion | 协作光标的弹簧积分 |

A later idea is another `studies/<slug>/`. It does not need a new top-level
lab tab (效果 / 几何 / 游戏). Deliverable generative-UI components live only
in `products/genui/`. Do not start a component library anywhere else.

| Looks like | Still the same question | Different question |
| --- | --- | --- |
| Another mega panel | Site IA columns in `nav-taxonomy` | What the panel **commits** → `dropdown-taxonomy` |
| Another left rail | Occupancy / expand in `sidebar-taxonomy` | Whether vertical is the primary nav at all → `nav-taxonomy` |
| Another slide-in | Off-canvas occupancy in `sidebar-taxonomy` | Small-screen hamburger from the edge → `nav-taxonomy` |
| Another inverted corner | Cut vs stitch in `inverted-notch` | A different hole (not a card chip) → new study |
| Another text shine | Glyph-follow in `glyph-sweep` | A box-level sheen → new study |
| Another look-at-pointer face | Quantize in `look-quantize` | A mascot / game product → leave it; cone / flashlight revealing hidden glyphs → `cone-reveal` |
| Another in-page tab row | Selection model in `tab-taxonomy` | Site nav placement → `nav-taxonomy` |
| Another form field | Fill vs pick in `control-taxonomy` | What a downward panel **commits** → `dropdown-taxonomy` |
| Another tidy form | What to disclose in `fill-taxonomy` | When to speak → `validation-taxonomy`; fill vs pick → `control-taxonomy` |
| Another centered dialog | Interrupt / attach in `overlay-taxonomy` | Small-screen hamburger → `nav-taxonomy`; off-canvas rail → `sidebar-taxonomy` |
| Another toast | Notice weight in `notify-taxonomy` | A blocking dialog → `overlay-taxonomy` |
| Another error message | When to speak in `validation-taxonomy` | Fill vs pick → `control-taxonomy`; what to disclose → `fill-taxonomy` |
| Another spinner | Measurable or not in `progress-taxonomy` | A result toast → `notify-taxonomy` |
| Another chart | What the data is for in `chart-taxonomy` | Dashboard drill → `dashboard-layers` |
| Another banner slider | How frames advance in `carousel-taxonomy` | A notice marquee → `notify-taxonomy` |
| Another page grid | Page skeleton in `layout-taxonomy` | Rail occupancy → `sidebar-taxonomy` |
| Another CTA | Action weight in `button-taxonomy` | Fill vs pick → `control-taxonomy` |
| Another hero block | First-glance job in `hero-taxonomy` | Login staging → `login-taxonomy` |
| Another login page | Staging in `login-taxonomy` | Page skeleton → `layout-taxonomy` |
| Another alignment tweak | Baseline vs box in `align-craft` | Page skeleton → `layout-taxonomy` |
| Another dashboard | Drill vs platter in `dashboard-layers` | Chart intent → `chart-taxonomy` |
| Another AI chat shell | Where the assistant lives in `assistant-chrome` | Page skeleton → `layout-taxonomy` |
| Another loading spinner | Layout placeholder in `pending-taxonomy` | Measurable wait → `progress-taxonomy` |
| Another card glow | Border path in `border-beam` | Glyph-follow → `glyph-sweep` |
| Another study timer | Count-up vs count-down in `timer-taxonomy` | Measurable work → `progress-taxonomy` |
| Another flashcard | Recall grade after flip in `recall-grade` | Advancing frames → `carousel-taxonomy` |
| Another cooler scrollbar | Cue vs track in `scroll-chrome` | Work progress → `progress-taxonomy`; section spy → `nav-taxonomy` |
| Another time/number picker | Baseline snap & depth in `wheel-picker` | Form field choice → `control-taxonomy`; a horizontal ruler / dual-end / stepper → `picker-taxonomy`; timer session → `timer-taxonomy` |
| Another row gesture | Disambiguation & commit in `swipe-action` | Safety confirm → `confirm-taxonomy`; batch select → `press-select` |
| Another context menu | Touch disambiguation & flip in `touch-context` | Batch mode → `press-select`; click popover → `overlay-taxonomy` |
| Another presence cursor | Sparse-sample spring in `cursor-spring` | Local hover with no sampling grain → leave it |
| Another confirm slider | 1-D displacement gate in `slide-confirm` | Off-track ballistic throw → `sling-throw` |
| Another empty state | Occupancy while waiting in `pending-taxonomy` | Why it is empty and what to ask → `empty-taxonomy` |
| Another scale, range, stepper, or mobile path/dates | Fill vs pick in `control-taxonomy`; downward commit in `dropdown-taxonomy`; wheel snap in `wheel-picker` | Which picker: one tick, two ends, a stepped count, a sequential path, or a calendar span → `picker-taxonomy` |
| Another record table | Where find, see, and act live in `table-taxonomy` | Paging drops the previous page → `page-append`; a filtered zero → `empty-taxonomy`; a metric drill → `dashboard-layers` |

Do not merge these into one encyclopedia because the fixtures look alike.
The graph keeps the questions apart. Isolated nodes are allowed; only add
`after` / `contrast` when the condition is real.

The teaching surface follows the question. A taxonomy may switch kinds. A
construction may be one object plus the wrong alternative. A single
behavior may be one playground with toggles. Do not require a seven-kind
switcher.

## Required files

```
studies/<slug>/
  AGENTS.md
  README.md
  idea.md
  idea.en.md            optional; lab falls back to idea.md
  study.json
  src/StudyView.tsx     export function StudyView
  src/StageView.tsx     export function StageView (fixture, no chrome)
  src/main.tsx          standalone shell only
```

Do not commit stills. `studies/<slug>/references/` is optional local
output and is gitignored. Capture from the stage with `make stills`.
The study itself is the idea, the machines, the playground, and the
stage.

`idea.md` is the human catalog unit. It should answer:

1. What breaks for the user if this idea is missing?
2. What is the actual rule (geometry, timing, state machine)?
3. Why is a naive alternative worse?

`study.json` is the machine catalog unit. The lab glob-loads it.
Set `category` to `pointer` | `layout` | `controls` | `feedback` | `craft`.
Set `created` and `updated` to the local calendar day of the change
(`date +%Y-%m-%d`). Do not copy a previous extract's stamp. A new
study gets both fields today; editing a neighbor's links only bumps
that neighbor's `updated`. Set `asks` (the question) and `links`
(next questions / mix-ups). Do not write “和另外 N 则” in `idea.md`.

## Generative UI

Agent-facing components, the registry, and the versioned contract live in
`products/genui/` (`@lightui/genui`). They are not studies.

- `products/genui` does not import `studies/*`, `products/lab`, or
  `shared/study-kit`.
- Studies and the lab import it only through `@lightui/genui`
  (`src/index.ts`). Deep paths are rejected by `npm run typecheck` and
  `npm run build`.
- External agents, including LightAgent, read `products/genui/contract/`
  (current version `v0`). That directory is the contract. Do not generate it
  from the implementation. Route errors and the sandbox activity are
  `docs/protocol-v0.md` plus `contract/v0/render-route.json` and
  `contract/v0/sandbox.json`.
- Styles reference `design/tokens.css`. Do not add a second theme.

## Runtime

- Each study owns its own `package.json` (workspace package `@lightui/<slug>`).
- Bind playgrounds to `127.0.0.1` and give each Vite study a unique port.
  Lab is `5173`. Taken: `5174` intent-cascade, `5175` dropdown-taxonomy,
  `5176` sidebar-taxonomy, `5177` nav-taxonomy, `5178` inverted-notch,
  `5179` glyph-sweep, `5180` look-quantize, `5181` tab-taxonomy,
  `5182` control-taxonomy, `5183` overlay-taxonomy, `5184` notify-taxonomy,
  `5185` validation-taxonomy, `5186` progress-taxonomy, `5187` chart-taxonomy,
  `5188` carousel-taxonomy, `5189` layout-taxonomy, `5190` button-taxonomy,
  `5191` hero-taxonomy, `5192` login-taxonomy, `5193` align-craft,
  `5194` dashboard-layers, `5195` assistant-chrome, `5196` pending-taxonomy,
  `5197` border-beam, `5198` timer-taxonomy, `5199` recall-grade,
  `5200` scroll-chrome, `5201` bm25-explain,
  `5202` container-morph, `5203` drag-commit, `5204` guide-interrupt,
  `5205` chart-read, `5206` expand-inflow, `5207` page-append,
  `5208` fill-taxonomy, `5209` optimistic-rollback,
  `5210` press-select, `5211` pull-refresh,
  `5212` locator-taxonomy, `5213` confirm-taxonomy,
  `5214` path-morph, `5215` group-taxonomy,
  `5216` sheet-snap, `5217` wheel-picker,
  `5218` swipe-action, `5219` touch-context,
  `5220` slide-confirm, `5226` cursor-spring,
  `5227` cone-reveal, `5228` sling-throw, `5229` empty-taxonomy,
  `5230` picker-taxonomy, `5231` table-taxonomy,
  `5232` transcript-stream,
  `5233` render-route,
  `5234` sandbox-bridge,
  `5235` overflow-trace,
  `5236` event-timeline.
  Next free: `5237`.
- Use **relative imports** for study-local files, and import shared
  workspace helpers only through `@lightui/study-kit` (shell, locale,
  reduced-motion, `cn`) and `@lightui/genui` when needed. The lab compiles
  `StudyView` and `StageView` from outside the study root, so study-local
  `@/` aliases and deep workspace paths are disallowed.
- Configure `vite.config.ts` via `scripts/study-vite.mjs` (bound to
  `127.0.0.1`), extend `../../tsconfig.study.json` in `tsconfig.json`, and
  mount standalone mode in `src/main.tsx` with `mountStudy` from
  `@lightui/study-kit` (do not add a per-study `src/App.tsx`).
- Import visual tokens from `design/tokens.css`. Do not fork the palette.
- Keep demo fixtures next to the playground. Do not import another study.
- A shared generative-UI component belongs in `products/genui/`. Any other
  primitive shared by two studies is extracted only when that sharing is
  real — do not start a second component library.

## After adding

Same change also updates:

- This file’s port list (take **Next free**; do not skip)
- `category` on `study.json` (`pointer` | `layout` | `controls` | `feedback` | `craft`)
- `scripts/capture-stage.py` `SHOTS` — tuples are `(kind, state, file)`;
  those studies read `?kind=&state=`, so the study’s
  `src/lib/stage-query.ts` must alias those params. A study that locks
  on other params (`snap`, `preset`/`t`, `hour`/`minute`, …) goes in
  `QUERY_SHOTS` as `(query, file)` instead. Every study needs one entry
  in one of the two tables.

Then:

```bash
make catalog
make typecheck     # includes catalog-check, DAG, boundaries, and GenUI contract checks
make test          # property-based and invariant regression tests
make build
make dev
```

Confirm the new card on `/studies` (correct category chip) and the live
view on `/s/<slug>`.

Public essays about a study belong in `writing/notes/`, not inside the
study folder. See `docs/writing.md`.
