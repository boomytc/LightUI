import {
  isLocaleCode,
  isPayloadKind,
  isStageMode,
  isWrongMode,
  type LocaleCode,
  type PayloadKind,
  type StageMode,
  type WrongMode,
} from "./machines";
import { clamp01 } from "./core/timeline";

export type StageThemeParam = "light" | "dark" | null;

export interface StageQueryParams {
  readonly locale: LocaleCode;
  readonly t: number;
  readonly payload: PayloadKind;
  readonly mode: StageMode;
  readonly wrong: WrongMode;
  readonly reducedMotion: boolean;
  readonly theme: StageThemeParam;
}

export const DEFAULT_STAGE_QUERY: StageQueryParams = {
  locale: "ja",
  t: 0.45,
  payload: "scenic",
  mode: "right",
  wrong: "persist",
  reducedMotion: false,
  theme: null,
};

/** 纯函数解析 query 参数，保证无 query 时稳定停泊在 ja 驻留峰值帧。 */
export function parseStageQuery(search: string | URLSearchParams): StageQueryParams {
  const query = typeof search === "string" ? new URLSearchParams(search) : search;

  const rawLocale = query.get("locale");
  const locale: LocaleCode =
    rawLocale && isLocaleCode(rawLocale) ? rawLocale : DEFAULT_STAGE_QUERY.locale;

  const rawT = query.get("t");
  const parsedT = rawT !== null && rawT.trim() !== "" ? Number.parseFloat(rawT) : Number.NaN;
  const t = Number.isFinite(parsedT) ? clamp01(parsedT) : DEFAULT_STAGE_QUERY.t;

  const rawPayload = query.get("payload");
  const payload: PayloadKind =
    rawPayload && isPayloadKind(rawPayload) ? rawPayload : DEFAULT_STAGE_QUERY.payload;

  const rawWrong = query.get("wrong");
  let wrong: WrongMode =
    rawWrong && isWrongMode(rawWrong) ? rawWrong : DEFAULT_STAGE_QUERY.wrong;

  const rawMode = query.get("mode");
  let mode: StageMode = DEFAULT_STAGE_QUERY.mode;
  if (rawMode === "wrong") {
    mode = wrong;
  } else if (rawMode && isStageMode(rawMode)) {
    mode = rawMode;
    if (isWrongMode(rawMode)) {
      wrong = rawMode;
    }
  }

  const rawMotion = query.get("motion")?.toLowerCase();
  const reducedMotion =
    rawMotion === "reduce" || rawMotion === "reduced" || rawMotion === "1" || rawMotion === "true";

  const rawTheme = query.get("theme");
  const theme: StageThemeParam =
    rawTheme === "light" || rawTheme === "dark" ? rawTheme : DEFAULT_STAGE_QUERY.theme;

  return {
    locale,
    t,
    payload,
    mode,
    wrong,
    reducedMotion,
    theme,
  };
}

export function readStageQuery(search?: string): StageQueryParams {
  if (search !== undefined) {
    return parseStageQuery(search);
  }
  if (typeof window === "undefined") {
    return DEFAULT_STAGE_QUERY;
  }
  return parseStageQuery(window.location.search);
}
