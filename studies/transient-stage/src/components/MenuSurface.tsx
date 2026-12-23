import { BookOpen, Globe, MessageSquare, SlidersHorizontal, Sparkles, SunMoon } from "lucide-react";
import { LOCALE_CODES, getLocale, type LocaleMenuItemId } from "../lib/core/locales";
import { sampleParticles } from "../lib/core/particles";
import type { LocaleCode, PayloadKind, StageMode, StageSample } from "../lib/machines";
import { BACKDROP_VIEWBOX, DividerTrackSvg, SceneBackdropSvg } from "./SceneArtwork";

export interface MenuSurfaceProps {
  sample: StageSample;
  payload: PayloadKind;
  mode: StageMode;
  onSelectLocale?: (nextLocale: LocaleCode) => void;
  announce?: boolean;
  announcementText?: string;
}

const COMPACT_PILL_LABELS: Readonly<Record<LocaleCode, string>> = {
  zh: "中文",
  en: "EN",
  ja: "日本語",
  ar: "العربية",
};

function NavIcon({ id }: { id: LocaleMenuItemId }) {
  if (id === "docs") return <BookOpen className="size-3.5" aria-hidden="true" />;
  if (id === "feedback") return <MessageSquare className="size-3.5" aria-hidden="true" />;
  return <Sparkles className="size-3.5" aria-hidden="true" />;
}

export function MenuSurface({
  sample,
  payload,
  mode,
  onSelectLocale,
  announce = false,
  announcementText,
}: MenuSurfaceProps) {
  const selectedDef = getLocale(sample.selectedLocale);
  const activeDef = getLocale(sample.activeLocale);
  const outgoingDef = sample.outgoingLocale ? getLocale(sample.outgoingLocale) : null;

  const isBrokenRtl = mode === "broken-rtl";
  const isPersisting = mode === "persist";

  const navItems = selectedDef.menuItems.filter(
    (item) => item.id === "docs" || item.id === "feedback" || item.id === "follow",
  );
  const themeItem = selectedDef.menuItems.find((item) => item.id === "theme");
  const densityItem = selectedDef.menuItems.find((item) => item.id === "density");
  const languageItem = selectedDef.menuItems.find((item) => item.id === "language");

  const particles =
    sample.sceneOpacity > 0.002
      ? sampleParticles(
          activeDef.scene.seed,
          sample.particleProgress,
          {
            width: BACKDROP_VIEWBOX.width,
            height: BACKDROP_VIEWBOX.height,
            insetX: 22,
            insetY: 16,
            insetTop: payload === "product" ? 32 : 16,
          },
          sample.stageMirrored,
          12,
        )
      : [];

  const stageSlotClass = [
    "tstg-stage-slot",
    isBrokenRtl ? "is-broken-rtl" : "",
    isPersisting ? "is-persisting" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <section
      className="tstg-menu"
      data-stage="popover"
      dir={sample.dir}
      data-scene-locale={sample.activeLocale}
      data-selected-locale={sample.selectedLocale}
      data-payload={payload}
      data-phase={sample.phase}
      data-mode={mode}
      aria-label={selectedDef.headerTitle}
    >
      {/* Top navigation block with inline-end negative space borrowed by the transient stage */}
      <div className="tstg-menu-top">
        <div className={stageSlotClass} aria-hidden="true">
          {outgoingDef && sample.outgoingOpacity > 0.01 ? (
            <div style={{ position: "absolute", inset: 0 }}>
              <SceneBackdropSvg
                locale={outgoingDef.code}
                payload={payload}
                layerProgresses={[1, 1, 1]}
                particles={[]}
                sceneOpacity={sample.outgoingOpacity}
                stageMirrored={sample.stageMirrored}
                persisting={isPersisting}
                coordinateTag={outgoingDef.scene.productTag}
              />
            </div>
          ) : null}

          <SceneBackdropSvg
            locale={sample.activeLocale}
            payload={payload}
            layerProgresses={sample.layerProgresses}
            particles={particles}
            sceneOpacity={sample.sceneOpacity}
            stageMirrored={sample.stageMirrored}
            persisting={isPersisting}
            coordinateTag={activeDef.scene.productTag}
          />
        </div>

        <ul className="tstg-nav-list">
          {navItems.map((item) => (
            <li key={item.id}>
              <button type="button" className="tstg-nav-item" tabIndex={onSelectLocale ? 0 : -1}>
                <span className="tstg-nav-icon">
                  <NavIcon id={item.id} />
                </span>
                {/* Single intact text node preserves Arabic cursive ligatures */}
                <span className="tstg-nav-label">{item.label}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      {/* Hairline divider hosting the soft-masked gliding vehicle or brand accent sweep */}
      <div className="tstg-divider-track" aria-hidden="true">
        <span className="tstg-divider-line" />
        <DividerTrackSvg
          locale={sample.activeLocale}
          payload={payload}
          vehicleProgress={sample.vehicleProgress}
          maskSpan={sample.maskSpan}
          sceneOpacity={sample.sceneOpacity}
          stageMirrored={sample.stageMirrored}
        />
      </div>

      {/* Bottom preference rows */}
      <div className="tstg-menu-prefs">
        {themeItem ? (
          <div className="tstg-pref-row">
            <span className="tstg-pref-label">{themeItem.label}</span>
            <span className="tstg-pref-value">
              <SunMoon className="size-3" aria-hidden="true" />
              <span>{themeItem.hint}</span>
            </span>
          </div>
        ) : null}

        {densityItem ? (
          <div className="tstg-pref-row">
            <span className="tstg-pref-label">{densityItem.label}</span>
            <span className="tstg-pref-value">
              <SlidersHorizontal className="size-3" aria-hidden="true" />
              <span>{densityItem.hint}</span>
            </span>
          </div>
        ) : null}

        {languageItem ? (
          <div className="tstg-pref-row">
            <span className="inline-flex items-center gap-1.5 tstg-pref-label">
              <Globe className="size-3 text-fg-subtle" aria-hidden="true" />
              <span>{languageItem.label}</span>
            </span>
            <div className="tstg-lang-group" role="group" aria-label={languageItem.label}>
              {LOCALE_CODES.map((code) => {
                const active = code === sample.selectedLocale;
                return (
                  <button
                    key={code}
                    type="button"
                    className="tstg-lang-pill"
                    aria-pressed={active}
                    tabIndex={onSelectLocale ? 0 : -1}
                    onClick={onSelectLocale ? () => onSelectLocale(code) : undefined}
                  >
                    {COMPACT_PILL_LABELS[code]}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>

      {announce ? (
        <span className="tstg-sr-only" role="status" aria-live="polite" aria-atomic="true">
          {announcementText ?? selectedDef.ariaAnnouncement}
        </span>
      ) : null}
    </section>
  );
}
