import { MenuSurface } from "./components/MenuSurface";
import { createParkedState, sampleStage } from "./lib/machines";
import { readStageQuery } from "./lib/stage-query";
import "./stage.css";

/**
 * Deterministic, zero-RAF static stage preview for Lab cards and stills.
 * Defaults park cleanly at ja peak dwell (t = 0.45, scenic, right).
 */
export function StageView() {
  const query = readStageQuery();
  const { state, nowMs } = createParkedState({
    locale: query.locale,
    mode: query.mode,
    reducedMotion: query.reducedMotion,
    t: query.t,
  });
  const sample = sampleStage(state, nowMs);
  const isWrong = query.mode !== "right";
  const phaseLabel = sample.isSettled ? "settled" : sample.phase;
  const rootClass = [
    "grid min-h-dvh place-items-center overflow-x-hidden",
    "bg-bg px-4 py-8 sm:px-8",
    query.theme === "dark" ? "dark" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div data-stage="root" className={rootClass}>
      <div data-stage="fixture" className="tstg-stage-fixture">
        <MenuSurface
          sample={sample}
          payload={query.payload}
          mode={query.mode}
        />
        <div
          className="tstg-phase-badge"
          data-tone={isWrong ? "wrong" : "right"}
        >
          <span
            className="tstg-phase-dot"
            data-active={!isWrong && !sample.isSettled ? "true" : "false"}
            data-warn={isWrong ? "true" : "false"}
          />
          <span>
            {phaseLabel} · t={query.t.toFixed(2)}
            {query.payload === "product" ? " · product" : ""}
            {isWrong ? ` · ${query.mode}` : ""}
            {sample.dir === "rtl" ? " · rtl" : ""}
          </span>
        </div>
      </div>
    </div>
  );
}
