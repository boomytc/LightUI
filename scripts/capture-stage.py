#!/usr/bin/env python3
"""Capture fixture stills from this repo's stage."""

from __future__ import annotations

import argparse
import os
import sys
import tempfile
from pathlib import Path
from urllib.parse import urlencode

try:
    from playwright.sync_api import Error as PlaywrightError
    from playwright.sync_api import sync_playwright
except ImportError as exc:
    raise SystemExit(
        "playwright is not installed. Run `pip install playwright && playwright install chromium`."
    ) from exc

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_LAB = "http://127.0.0.1:5173"

SHOTS: dict[str, list[tuple[str, str, str]]] = {
    "event-timeline": [("history", state, f"{state}.png") for state in ("start", "mid", "all")],
    "overflow-trace": [("all", state, f"{state}.png") for state in ("bug", "hide", "fix")],
    "dropdown-taxonomy": [
        *(
            (kind, state, f"{kind}-{state}.png")
            for kind in ("select", "multi", "grouped", "cascader", "split", "mega", "date")
            for state in ("closed", "open")
        )
    ],
    "intent-cascade": [
        ("status", "open", "status.png"),
        ("diagonal", "open", "diagonal.png"),
        ("project", "open", "project.png"),
        ("third", "open", "third.png"),
    ],
    "sidebar-taxonomy": [
        ("floating", "closed", "floating.png"),
        ("wheel", "closed", "wheel.png"),
        ("multilevel", "closed", "multilevel.png"),
        ("collapsible", "closed", "collapsible.png"),
        ("offcanvas", "open", "offcanvas-open.png"),
    ],
    "nav-taxonomy": [
        ("floating", "closed", "floating.png"),
        ("sidebar", "closed", "sidebar.png"),
        ("breadcrumb", "closed", "breadcrumb.png"),
        ("dropdown", "open", "dropdown-open.png"),
        ("mega", "open", "mega-open.png"),
        ("drawer", "open", "drawer-open.png"),
        ("overlay", "open", "overlay-open.png"),
        ("scrollspy", "closed", "scrollspy.png"),
        ("shrink", "closed", "shrink.png"),
        ("bottom", "closed", "bottom.png"),
    ],
    "inverted-notch": [
        ("shape", "closed", "shape-closed.png"),
        ("shape", "open", "shape-open.png"),
        ("shape", "exploded", "shape-exploded.png"),
        ("path", "closed", "path-closed.png"),
        ("scoop", "closed", "scoop-closed.png"),
    ],
    "glyph-sweep": [
        ("classic", "run", "classic-run.png"),
        ("classic", "park", "classic-park.png"),
        ("aurora", "run", "aurora-run.png"),
        ("flame", "run", "flame-run.png"),
    ],
    "look-quantize": [
        ("center", "locked", "center.png"),
        ("left", "locked", "left.png"),
        ("right", "locked", "right.png"),
        ("up", "locked", "up.png"),
        ("blink", "locked", "blink.png"),
    ],
    "tab-taxonomy": [
        ("linear", "files", "linear-files.png"),
        ("card", "invites", "card-invites.png"),
        ("chevron", "pay", "chevron-pay.png"),
        ("segmented", "today", "segmented-today.png"),
        ("folder", "req", "folder-req.png"),
        ("image", "living", "image-living.png"),
    ],
    "control-taxonomy": [
        ("text-field", "error", "text-field-error.png"),
        ("textarea", "filled", "textarea-filled.png"),
        ("select", "open", "select-open.png"),
        ("combobox", "open", "combobox-open.png"),
        ("radio", "express", "radio-express.png"),
        ("checkbox", "max", "checkbox-max.png"),
    ],
    "overlay-taxonomy": [
        ("modal", "open", "modal-open.png"),
        ("drawer", "open", "drawer-open.png"),
        ("popover", "open", "popover-open.png"),
        ("tooltip", "open", "tooltip-open.png"),
        ("sheet", "open", "sheet-open.png"),
    ],
    "notify-taxonomy": [
        ("badge", "3", "badge-count.png"),
        ("toast", "on", "toast-on.png"),
        ("snackbar", "on", "snackbar-on.png"),
        ("alert", "on", "alert-on.png"),
        ("banner", "on", "banner-on.png"),
    ],
    "validation-taxonomy": [
        ("blur", "error", "blur-error.png"),
        ("inline", "error", "inline-error.png"),
        ("submit", "error", "submit-error.png"),
    ],
    "progress-taxonomy": [
        ("fill", "mid", "fill-mid.png"),
        ("steps", "done", "steps-done.png"),
        ("circular", "mid", "circular-mid.png"),
        ("spin", "loop", "spin-loop.png"),
        ("dots", "loop", "dots-loop.png"),
        ("button", "loop", "button-loop.png"),
    ],
    "chart-taxonomy": [
        ("change", "primary", "change-line.png"),
        ("compare", "alt", "compare-bar.png"),
        ("share", "primary", "share-pie.png"),
        ("flow", "primary", "flow-funnel.png"),
    ],
    "carousel-taxonomy": [
        ("classic", "1", "classic-1.png"),
        ("fade", "1", "fade-1.png"),
        ("coverflow", "1", "coverflow-1.png"),
        ("stack", "0", "stack-0.png"),
        ("spin", "1", "spin-1.png"),
    ],
    "layout-taxonomy": [
        ("single", "default", "single.png"),
        ("masonry", "default", "masonry.png"),
        ("splitter", "default", "splitter.png"),
        ("dashboard", "default", "dashboard.png"),
    ],
    "button-taxonomy": [
        ("solid", "ok", "solid-ok.png"),
        ("solid", "wrong", "solid-wrong.png"),
        ("outline", "ok", "outline-ok.png"),
        ("text", "ok", "text-ok.png"),
    ],
    "hero-taxonomy": [
        ("product", "default", "product.png"),
        ("event", "default", "event.png"),
        ("commerce", "default", "commerce.png"),
        ("media", "default", "media.png"),
    ],
    "login-taxonomy": [
        ("centered", "default", "centered.png"),
        ("split", "default", "split.png"),
        ("roles", "default", "roles.png"),
        ("steps", "2", "steps-2.png"),
    ],
    "align-craft": [
        ("baseline", "wrong", "baseline-wrong.png"),
        ("baseline", "right", "baseline-right.png"),
        ("cover", "right", "cover-right.png"),
        ("optical", "right", "optical-right.png"),
        ("numeric", "right", "numeric-right.png"),
        ("between", "right", "between-right.png"),
        ("reading", "right", "reading-right.png"),
        ("center", "right", "center-right.png"),
    ],
    "dashboard-layers": [
        ("layered", "kpi", "layered-kpi.png"),
        ("layered", "dim", "layered-dim.png"),
        ("platter", "all", "platter-all.png"),
    ],
    "assistant-chrome": [
        ("chat", "default", "chat.png"),
        ("panel", "default", "panel.png"),
        ("plugin", "open", "plugin-open.png"),
        ("invisible", "default", "invisible.png"),
    ],
    "pending-taxonomy": [
        ("skeleton", "loading", "skeleton-loading.png"),
        ("skeleton", "ready", "skeleton-ready.png"),
        ("empty", "empty", "empty.png"),
        ("page", "loading", "page-loading.png"),
    ],
    "empty-taxonomy": [
        ("first-use", "empty", "first-use-empty.png"),
        ("search", "miss", "search-miss.png"),
        ("filter", "miss", "filter-miss.png"),
        ("error", "banner", "error-banner.png"),
        ("done", "clear", "done-clear.png"),
    ],
    "picker-taxonomy": [
        ("ruler", "snap", "ruler-snap.png"),
        ("range", "span", "range-span.png"),
        ("stepper", "floor", "stepper-floor.png"),
        ("cascader", "path", "cascader-path.png"),
        ("dates", "span", "dates-span.png"),
    ],
    "table-taxonomy": [
        ("filter", "open", "filter-open.png"),
        ("sort", "desc", "sort-desc.png"),
        ("sticky", "scrolled", "sticky-scrolled.png"),
        ("actions", "open", "actions-open.png"),
        ("columns", "open", "columns-open.png"),
        ("bulk", "selected", "bulk-selected.png"),
        ("chips", "applied", "chips-applied.png"),
    ],
    "border-beam": [
        ("beam", "run", "beam-run.png"),
        ("beam", "park", "beam-park.png"),
        ("fill", "run", "fill-run.png"),
    ],
    "timer-taxonomy": [
        ("stopwatch", "running", "stopwatch-running.png"),
        ("focus", "running", "focus-running.png"),
        ("focus", "done", "focus-done.png"),
    ],
    "recall-grade": [
        ("deck", "question", "question.png"),
        ("deck", "answer", "answer.png"),
        ("deck", "empty", "empty.png"),
    ],
    "scroll-chrome": [
        ("native", "mid", "native-mid.png"),
        ("cue", "start", "cue-start.png"),
        ("track", "mid", "track-mid.png"),
        ("track", "fit", "track-fit.png"),
    ],
    "bm25-explain": [
        ("compare", "default", "compare.png"),
        ("score", "default", "score.png"),
    ],
    "container-morph": [
        ("circle-pill", "expanded", "circle-pill-expanded.png"),
        ("reverse", "dot", "reverse-dot.png"),
    ],
    "drag-commit": [
        ("reorder", "idle", "reorder-idle.png"),
        ("snapback", "lift", "snapback-lift.png"),
    ],
    "guide-interrupt": [
        ("spotlight", "mid", "spotlight-mid.png"),
        ("tour", "step1", "tour-step1.png"),
    ],
    "chart-read": [
        ("brush", "frozen", "brush-frozen.png"),
        ("drill", "l2", "drill-l2.png"),
    ],
    "expand-inflow": [
        ("accordion", "a", "accordion-a.png"),
        ("row", "open", "row-open.png"),
    ],
    "page-append": [
        ("page", "page2", "page-page2.png"),
        ("append", "exhausted", "append-exhausted.png"),
    ],
    "fill-taxonomy": [
        ("label", "naive", "label-naive.png"),
        ("required", "clear", "required-clear.png"),
        ("helper", "clear", "helper-clear.png"),
        ("group", "naive", "group-naive.png"),
        ("hint", "clear", "hint-clear.png"),
        ("repair", "clear", "repair-clear.png"),
        ("done", "clear", "done-clear.png"),
    ],
    "optimistic-rollback": [
        ("bookmark", "syncing", "bookmark-syncing.png"),
        ("bookmark", "synced", "bookmark-synced.png"),
        ("bookmark", "error", "bookmark-error.png"),
    ],
    "press-select": [
        ("selecting", "2", "selecting-2.png"),
        ("normal", "0", "normal-0.png"),
    ],
    "pull-refresh": [
        ("pull", "pulling", "pulling.png"),
        ("ready", "ready", "ready.png"),
        ("refreshing", "refreshing", "refreshing.png"),
    ],
    "slide-confirm": [
        ("destroy", "idle", "destroy-idle.png"),
        ("destroy", "committed", "destroy-committed.png"),
        ("transfer", "idle", "transfer-idle.png"),
    ],
    "cursor-spring": [
        ("soft", "16", "soft-16.png"),
        ("jelly", "8", "jelly-8.png"),
        ("follow", "30", "follow-30.png"),
    ],
    "cone-reveal": [
        ("cone", "peek", "cone-peek.png"),
        ("cone", "asleep", "cone-asleep.png"),
        ("toggle", "peek", "toggle-peek.png"),
    ],
    "sling-throw": [
        ("sling", "pull", "sling-pull.png"),
        ("sling", "idle", "sling-idle.png"),
        ("clamp", "pull", "clamp-pull.png"),
    ],
    "transcript-stream": [
        ("live", "default", "live-default.png"),
        ("live", "overlap", "live-overlap.png"),
        ("prep", "default", "prep-default.png"),
        ("summary", "default", "summary-default.png"),
    ],
    "render-route": [
        ("compare", "text", "compare-text.png"),
        ("compare", "native", "compare-native.png"),
        ("compare", "iframe", "compare-iframe.png"),
        ("error", "unknown", "error-unknown.png"),
        ("error", "props", "error-props.png"),
        ("error", "partial", "error-partial.png"),
    ],
    "sandbox-bridge": [
        ("stream", "placeholder", "stream-placeholder.png"),
        ("stream", "preview", "stream-preview.png"),
        ("stream", "final", "stream-final.png"),
        ("bridge", "rejected", "bridge-rejected.png"),
    ],
}

# Studies whose stage locks on its own query parameters instead of kind/state.
# Entries are (query, file name). Keep in sync with each study's StageView.
QUERY_SHOTS: dict[str, list[tuple[dict[str, str], str]]] = {
    "confirm-taxonomy": [
        ({"kind": kind, "state": "default"}, f"{kind}.png")
        for kind in ("undo", "hold", "swipe", "pop", "modal", "type", "select")
    ],
    "locator-taxonomy": [
        ({"kind": kind, "state": "default"}, f"{kind}.png")
        for kind in (
            "progress",
            "back-to-top",
            "anchor",
            "stepper",
            "accordion",
            "search",
            "status-filter",
        )
    ],
    "group-taxonomy": [
        ({"kind": kind, "mode": "grouped"}, f"{kind}.png")
        for kind in ("cards", "whitespace", "form", "list", "bands", "compare")
    ]
    + [
        ({"kind": "whitespace", "mode": "cards"}, "whitespace-cards.png"),
    ],
    "path-morph": [
        ({"preset": preset, "t": "0.5", "mode": "polar"}, f"{preset}-mid.png")
        for preset in (
            "menu-x",
            "arrow-turn",
            "play-pause",
            "plus-x",
            "square-diamond",
            "check-x",
            "sun-moon",
            "zap-bolt",
        )
    ]
    + [
        ({"preset": "arrow-turn", "t": "0", "mode": "polar"}, "arrow-turn-start.png"),
        ({"preset": "arrow-turn", "t": "1", "mode": "polar"}, "arrow-turn-end.png"),
        ({"preset": "arrow-turn", "t": "0.5", "mode": "linear"}, "arrow-turn-linear.png"),
        (
            {"preset": "arrow-turn", "t": "0.5", "mode": "polar", "points": "1"},
            "arrow-turn-points.png",
        ),
    ],
    "sheet-snap": [
        ({"snap": snap}, f"{snap}.png") for snap in ("peek", "half", "full")
    ],
    "swipe-action": [
        (
            {"row": row, "overswipe": over},
            f"row{row}{'-overswipe' if over == '1' else ''}.png",
        )
        for row, over in (("1", "0"), ("2", "0"), ("3", "1"), ("4", "0"))
    ],
    "touch-context": [
        ({"id": ident}, f"{ident}.png") for ident in ("c1", "c2", "c3")
    ],
    "transient-stage": [
        ({"locale": "ja", "t": "0.45", "payload": "scenic", "mode": "right"}, "scenic-ja.png"),
        ({"locale": "ar", "t": "0.45", "payload": "scenic", "mode": "right"}, "scenic-ar-rtl.png"),
        ({"locale": "en", "t": "1", "payload": "scenic", "mode": "right"}, "settled.png"),
        ({"locale": "ja", "t": "0.45", "payload": "product", "mode": "right"}, "product-ja.png"),
        (
            {"locale": "ja", "t": "0.45", "payload": "scenic", "mode": "wrong", "wrong": "persist"},
            "wrong-persist.png",
        ),
    ],
    "wheel-picker": [
        ({"hour": hour, "minute": minute}, f"{hour}-{minute}.png")
        for hour, minute in (("8", "30"), ("0", "0"), ("23", "59"))
    ],
}

def stage_url(base_url: str, slug: str, query: dict[str, str]) -> str:
    return f"{base_url}/s/{slug}/stage?{urlencode(query)}"


def union_clip(page):
    boxes = []
    for sel in ("[data-stage=fixture]", "[data-stage=popover]"):
        for el in page.locator(sel).all():
            box = el.bounding_box()
            if box and box["width"] > 1 and box["height"] > 1:
                boxes.append(box)
    if not boxes:
        return None
    pad = 20
    left = min(b["x"] for b in boxes) - pad
    top = min(b["y"] for b in boxes) - pad
    right = max(b["x"] + b["width"] for b in boxes) + pad
    bottom = max(b["y"] + b["height"] for b in boxes) + pad
    vp = page.viewport_size or {"width": 1440, "height": 1000}
    left = max(0, left)
    top = max(0, top)
    right = min(vp["width"], right)
    bottom = min(vp["height"], bottom)
    width = right - left
    height = bottom - top
    if width <= 1 or height <= 1:
        raise RuntimeError(
            f"fixture clip outside viewport ({left}, {top}, {width}x{height}) at {page.url}"
        )
    return {"x": left, "y": top, "width": width, "height": height}


def replace_pngs(staging_dir: Path, dest: Path) -> None:
    dest.mkdir(parents=True, exist_ok=True)
    new_names = {p.name for p in staging_dir.iterdir() if p.suffix.lower() == ".png"}
    for staged in staging_dir.iterdir():
        if staged.suffix.lower() == ".png":
            staged.replace(dest / staged.name)
    for existing in dest.iterdir():
        if existing.suffix.lower() == ".png" and existing.name not in new_names:
            existing.unlink()


def shots_for(slug: str) -> list[tuple[dict[str, str], str]]:
    """Every capture in this study, as (query parameters, file name)."""
    if slug in QUERY_SHOTS:
        return QUERY_SHOTS[slug]
    return [
        ({"kind": kind, "state": state}, name)
        for kind, state, name in SHOTS[slug]
    ]


def capture_slug(page, base_url: str, slug: str) -> None:
    study_dir = ROOT / "studies" / slug
    dest = study_dir / "references"
    with tempfile.TemporaryDirectory(prefix=f".capture-{slug}-", dir=study_dir) as tmp:
        staging_dir = Path(tmp)
        for query, name in shots_for(slug):
            page.goto(stage_url(base_url, slug, query), wait_until="networkidle")
            fixture = page.locator("[data-stage=fixture]")
            try:
                fixture.first.wait_for(state="attached", timeout=8000)
            except PlaywrightError as exc:
                raise SystemExit(f"stage missing for {slug} {query}: {page.url}") from exc
            page.wait_for_timeout(350)
            if fixture.count() == 0:
                raise SystemExit(f"stage missing for {slug} {query}: {page.url}")
            clip = union_clip(page)
            page.screenshot(path=str(staging_dir / name), clip=clip, animations="disabled")
            print(f"  {(dest / name).relative_to(ROOT)}")
        replace_pngs(staging_dir, dest)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--project", default="")
    parser.add_argument(
        "--base-url",
        default=os.environ.get("LIGHTUI_LAB_URL", DEFAULT_LAB),
        help="Base URL of the running lab dev server (default: LIGHTUI_LAB_URL or http://127.0.0.1:5173)",
    )
    args = parser.parse_args()
    base_url = args.base_url.rstrip("/")
    all_slugs = [*SHOTS, *QUERY_SHOTS]
    slugs = [args.project] if args.project else all_slugs
    unknown = [s for s in slugs if s not in SHOTS and s not in QUERY_SHOTS]
    if unknown:
        print(f"unknown project: {', '.join(unknown)}", file=sys.stderr)
        return 2
    missing_dirs = [s for s in slugs if not (ROOT / "studies" / s).is_dir()]
    if missing_dirs:
        print(f"missing study directory: {', '.join(missing_dirs)}", file=sys.stderr)
        return 2

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        try:
            page = browser.new_page(viewport={"width": 1440, "height": 1000}, device_scale_factor=2)
            try:
                page.goto(f"{base_url}/", wait_until="domcontentloaded", timeout=8000)
            except PlaywrightError as exc:
                print(
                    f"failed to reach lab at {base_url} ({exc}) — start it with `make dev`",
                    file=sys.stderr,
                )
                return 1
            for slug in slugs:
                print(slug)
                capture_slug(page, base_url, slug)
        finally:
            browser.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
