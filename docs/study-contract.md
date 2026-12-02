# Study contract

Machine-readable unit: `studies/<slug>/study.json`.
Human write-up: `studies/<slug>/idea.md`.
Mount surface: `studies/<slug>/src/StudyView.tsx` exporting `StudyView`.
Stage: `studies/<slug>/src/StageView.tsx` exporting `StageView`.
Generated stills are not part of the contract.

Generative UI components are not part of this contract. They live in
`products/genui/`.

The lab (`products/lab`) discovers studies with `import.meta.glob`.
Adding a study does not require editing a catalog array. The lab
category chip reads `category` on `study.json`
(`pointer` | `layout` | `controls` | `feedback` | `craft`).
`make catalog` rewrites `docs/catalog.md` and the README catalog
markers from those files. `make catalog-check` fails when they drift.
After-add files: `docs/conventions.md`.

## `study.json`

```json
{
  "slug": "intent-cascade",
  "category": "pointer",
  "title": "多级菜单",
  "eyebrow": "Cursor intent · Safe triangle",
  "summary": "One or two sentences. The transferable rule, not the demo skin.",
  "asks": "斜向穿越该不该换项？",
  "asksEn": "Should a diagonal crossing switch the item?",
  "links": [
    { "slug": "other-slug", "rel": "after", "when": "若改成 hover 跟手", "whenEn": "if it became hover-tracking" }
  ],
  "status": "active",
  "created": "2026-08-15",
  "updated": "2026-08-15",
  "tags": ["pointer", "menu", "geometry"]
}
```

| Field | Rule |
| --- | --- |
| `slug` | Matches the folder name. Kebab-case. Names the behavior. |
| `category` | Lab domain: `pointer` \| `layout` \| `controls` \| `feedback` \| `craft`. Required. Not a behavior tag. |
| `title` | Short Chinese or English title for the catalog card. |
| `eyebrow` | Optional kicker above the title. |
| `summary` | What the user should remember. |
| `asks` | The question this study answers. The node in the judgment graph. |
| `links` | Outbound edges. `after` is the next question; `contrast` is a mix-up. `when` is the condition. |
| `status` | `active` \| `draft` \| `retired` |
| `viewport` | Optional stage viewport hint: `"mobile"` wraps the lab Stage tab in a toggleable mobile device frame. Omit for default full-width stage. |
| `created` | First day the study existed. `YYYY-MM-DD`. |
| `updated` | Last day the idea or playground changed. Bump it when you edit. `YYYY-MM-DD`. |
| `tags` | Lowercase behavior tags, not product names. |

Do not keep a neighbor census in `idea.md` (“和另外 N 则”). The lab assembles the graph from `asks` + `links`. An edge names the next question, not a headcount.

Same question, new skin → add a kind. New question → new study, then `links`.
Do not fold nav / sidebar / dropdown / notch / sweep / look / tab / control /
overlay / notify / validation / fill / progress / chart / carousel / layout / button /
hero / login / align / dashboard-layers / assistant / pending / beam / timer /
recall / scroll / table into one catalog because the fixtures look alike.

A study’s first question may be a machine (taxonomy), a construction
(cut vs stitch), a motion that follows type or scroll, continuous
input quantized to discrete state, or sparse samples rebuilt as
continuous motion. `StudyView` follows that question; it is not
required to be a kind switcher.

The lab sorts `active` first, then `updated` descending, then `created`, then slug. Use the local calendar day of the extract or edit (`date +%Y-%m-%d`), not a clock time and not a previous study's stamp.

## `StudyView`

```tsx
export function StudyView() {
  // self-contained teaching surface: playground + the controls it needs
}
```

- Use relative imports (`../lib/...`) for study-local modules, and import
  shared workspace helpers only through the public entries
  `@lightui/study-kit` (`shared/study-kit/index.ts`, providing `mountStudy`,
  `StudyShell`, locale, reduced-motion, and `cn`) and `@lightui/genui`
  (`products/genui/src/index.ts`). The lab compiles `StudyView` and
  `StageView` from outside the study root, so study-local `@/` aliases and
  deep internal paths will not resolve or will fail boundary checks.
- Do not mount a second site header. The lab and the standalone shell
  (`src/main.tsx` calling `mountStudy` from `@lightui/study-kit`) each
  provide chrome.
- Standalone build/typecheck configs inherit the workspace defaults:
  `vite.config.ts` uses `scripts/study-vite.mjs` (bound to `127.0.0.1`) and
  `tsconfig.json` extends `../../tsconfig.study.json`.

## `StageView`

```tsx
export function StageView() {
  // one kind, one locked state, no lab chrome
}
```

The stage is how this repo presents a fixture: one kind, one complete
state, no site header, no「说清楚」, no sibling modules. Lab mounts it at
`/s/<slug>/stage` with that study’s query and does not put that URL
in the site nav. Standalone playgrounds use `?stage=1` with the same
query. Stills are captured from this URL (`make stills`), not from the
teaching page.

Lock is per-study. Taxonomy widgets often use `kind` + `state=closed|open`.
A construction may lock `exploded`. A sweep may lock a parked beam. A look
map may lock a cell. Do not freeze the global contract to `closed|open`.

`src/lib/stage-query.ts` is a small helper copied into each study that
reads query params. Do not import it across studies. If you change a
study’s own query, update that copy and `scripts/capture-stage.py`.

When a study sets `"viewport": "mobile"` and its standalone `StageView`
draws its own phone bezel or hardware chrome, mark those elements with
semantic stage attributes so the lab’s `DeviceFrame` unwraps them cleanly
without reaching into study-private class names:

- `data-stage-bezel` — outer phone shell/bezel (border, shadow, background, and bezel padding removed inside `DeviceFrame`)
- `data-stage-screen` — nested inner screen wrapper (border, shadow, background, and margin removed inside `DeviceFrame`)
- `data-stage-notch` — standalone notch, speaker pill, or home indicator hidden inside `DeviceFrame`

## Discovery paths (from `products/lab/src/lib/catalog.ts`)

```
../../../../studies/*/study.json
../../../../studies/*/idea.md
../../../../studies/*/src/StudyView.tsx
../../../../studies/*/src/StageView.tsx
```
