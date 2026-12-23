import {
  LOCALES,
  LOCALE_CODES,
  isLocaleCode,
  type LocaleCode,
  type TextDirection,
} from "./core/locales";
import {
  clamp01,
  easeInCubic,
  easeOutCubic,
  sampleLayerProgresses,
  sampleMaskSpan,
  sampleVehicleProgress,
  type LayerProgresses,
  type MaskSpan,
  type StagePhase,
} from "./core/timeline";

export { LOCALES, LOCALE_CODES, isLocaleCode };
export type {
  LayerProgresses,
  LocaleCode,
  MaskSpan,
  StagePhase,
  TextDirection,
};

export const PAYLOAD_KINDS = ["scenic", "product"] as const;
export type PayloadKind = (typeof PAYLOAD_KINDS)[number];

export const WRONG_MODES = ["persist", "queue", "broken-rtl"] as const;
export type WrongMode = (typeof WRONG_MODES)[number];

export const STAGE_MODES = ["right", ...WRONG_MODES] as const;
export type StageMode = (typeof STAGE_MODES)[number];

export type StageTimingConfig = {
  readonly enterMs: number;
  readonly dwellMs: number;
  readonly exitMs: number;
  /** 抢占时旧幕淡出时长，上限锁定 120ms，避免双场景重影。 */
  readonly crossfadeMs: number;
};

export const DEFAULT_TIMING: StageTimingConfig = {
  enterMs: 360,
  dwellMs: 1240,
  exitMs: 460,
  crossfadeMs: 110,
};

export const MAX_CROSSFADE_MS = 120;

/** 连切压测节拍：250ms × 4 次，对照 Latest-Wins 与 FIFO 队列积压。 */
export const STRESS_SWITCH_INTERVAL_MS = 250;
export const STRESS_SWITCH_SEQUENCE: readonly LocaleCode[] = [
  "en",
  "ja",
  "ar",
  "zh",
];

/** 活跃场景快照启动时的时序预算，确保途中改 dwellMs 不致时序裂脑。 */
export type ActiveScene = {
  readonly generation: number;
  readonly locale: LocaleCode;
  readonly startedAtMs: number;
  readonly endAtMs: number;
  readonly enterMs: number;
  readonly dwellMs: number;
  readonly exitMs: number;
};

export type OutgoingScene = {
  readonly generation: number;
  readonly locale: LocaleCode;
  readonly startedAtMs: number;
  readonly fadeEndAtMs: number;
};

export type QueuedSwitch = {
  readonly generation: number;
  readonly locale: LocaleCode;
};

export type StageState = {
  readonly mode: StageMode;
  readonly locale: LocaleCode;
  readonly generation: number;
  readonly reducedMotion: boolean;
  readonly active: ActiveScene | null;
  readonly outgoing: OutgoingScene | null;
  readonly queue: readonly QueuedSwitch[];
  readonly lastAnnouncement: string;
};

export type StageSample = {
  readonly phase: StagePhase;
  readonly progress: number;
  readonly phaseProgress: number;
  readonly elapsedMs: number;
  readonly totalMs: number;
  readonly sceneOpacity: number;
  readonly layerProgresses: LayerProgresses;
  readonly vehicleProgress: number;
  readonly maskSpan: MaskSpan;
  readonly particleProgress: number;
  readonly activeLocale: LocaleCode;
  readonly selectedLocale: LocaleCode;
  readonly outgoingLocale: LocaleCode | null;
  readonly outgoingOpacity: number;
  readonly generation: number;
  readonly activeSceneCount: 0 | 1;
  readonly isSettled: boolean;
  readonly pendingQueueDepth: number;
  readonly dir: TextDirection;
  readonly stageMirrored: boolean;
  readonly stageAlign: "right" | "left";
  readonly overlapsCopy: boolean;
};

export function isPayloadKind(value: string): value is PayloadKind {
  return (PAYLOAD_KINDS as readonly string[]).includes(value);
}

export function isWrongMode(value: string): value is WrongMode {
  return (WRONG_MODES as readonly string[]).includes(value);
}

export function isStageMode(value: string): value is StageMode {
  return (STAGE_MODES as readonly string[]).includes(value);
}

/** 归一化时序配置，确保所有时长有限且非退化。 */
export function resolveTimingConfig(
  config?: Partial<StageTimingConfig>,
): StageTimingConfig {
  const enterMs =
    config?.enterMs !== undefined &&
    Number.isFinite(config.enterMs) &&
    config.enterMs >= 1
      ? config.enterMs
      : DEFAULT_TIMING.enterMs;
  const dwellMs =
    config?.dwellMs !== undefined &&
    Number.isFinite(config.dwellMs) &&
    config.dwellMs >= 0
      ? config.dwellMs
      : DEFAULT_TIMING.dwellMs;
  const exitMs =
    config?.exitMs !== undefined &&
    Number.isFinite(config.exitMs) &&
    config.exitMs >= 1
      ? config.exitMs
      : DEFAULT_TIMING.exitMs;
  const rawCrossfade =
    config?.crossfadeMs !== undefined && Number.isFinite(config.crossfadeMs)
      ? config.crossfadeMs
      : DEFAULT_TIMING.crossfadeMs;
  const crossfadeMs = Math.max(0, Math.min(MAX_CROSSFADE_MS, rawCrossfade));

  return { enterMs, dwellMs, exitMs, crossfadeMs };
}

export function totalDurationMs(config?: Partial<StageTimingConfig>): number {
  const cfg = resolveTimingConfig(config);
  return cfg.enterMs + cfg.dwellMs + cfg.exitMs;
}

function makeActiveScene(
  generation: number,
  locale: LocaleCode,
  startedAtMs: number,
  cfg: StageTimingConfig,
  persisting: boolean,
): ActiveScene {
  const totalMs = cfg.enterMs + cfg.dwellMs + cfg.exitMs;
  return {
    generation,
    locale,
    startedAtMs,
    endAtMs: persisting ? Number.POSITIVE_INFINITY : startedAtMs + totalMs,
    enterMs: cfg.enterMs,
    dwellMs: cfg.dwellMs,
    exitMs: cfg.exitMs,
  };
}

export function createStageState(options?: {
  locale?: LocaleCode;
  mode?: StageMode;
  reducedMotion?: boolean;
}): StageState {
  const locale = options?.locale ?? "ja";
  const mode = options?.mode ?? "right";
  const reducedMotion = options?.reducedMotion ?? false;
  return {
    mode,
    locale,
    generation: 0,
    reducedMotion,
    active: null,
    outgoing: null,
    queue: [],
    lastAnnouncement: LOCALES[locale].ariaAnnouncement,
  };
}

/** 构造停泊在归一化时刻 t 的状态，供 StageView 静帧与进度条拖动复用。 */
export function createParkedState(options: {
  locale: LocaleCode;
  mode?: StageMode;
  reducedMotion?: boolean;
  t?: number;
  nowMs?: number;
  config?: Partial<StageTimingConfig>;
}): { state: StageState; nowMs: number } {
  const cfg = resolveTimingConfig(options.config);
  const totalMs = cfg.enterMs + cfg.dwellMs + cfg.exitMs;
  const t = clamp01(options.t ?? 0.45);
  const rawNow = options.nowMs ?? 0;
  const baseNow = Number.isFinite(rawNow) ? rawNow : 0;

  const initial = createStageState({
    locale: options.locale,
    mode: options.mode ?? "right",
    reducedMotion: options.reducedMotion ?? false,
  });
  const triggered = triggerLocaleSwitch(initial, options.locale, baseNow, cfg);
  const sampledAt = baseNow + t * totalMs;
  return {
    state: advanceStage(triggered, sampledAt, cfg),
    nowMs: sampledAt,
  };
}

/** 推进时间：清理已完成场景与过期残影，并在 queue 模式下顺序出队下一幕。 */
export function advanceStage(
  state: StageState,
  nowMs: number,
  config?: Partial<StageTimingConfig>,
): StageState {
  const safeNow = Number.isFinite(nowMs) ? nowMs : 0;
  const cfg = resolveTimingConfig(config);
  const nextTotalMs = cfg.enterMs + cfg.dwellMs + cfg.exitMs;

  if (state.reducedMotion) {
    if (
      state.active === null &&
      state.outgoing === null &&
      state.queue.length === 0
    ) {
      return state;
    }
    return { ...state, active: null, outgoing: null, queue: [] };
  }

  let active = state.active;
  let outgoing = state.outgoing;
  let queue = state.queue;

  if (
    outgoing &&
    (safeNow >= outgoing.fadeEndAtMs || safeNow < outgoing.startedAtMs)
  ) {
    outgoing = null;
  }

  // persist 模式永不自动退场，维持常驻装饰反例。
  if (state.mode === "persist") {
    return outgoing === state.outgoing ? state : { ...state, outgoing };
  }

  if (active && safeNow >= active.endAtMs) {
    if (state.mode === "queue" && queue.length > 0) {
      let cursorStart = active.endAtMs;
      let idx = 0;
      let nextActive: ActiveScene | null = null;

      while (idx < queue.length) {
        const queued = queue[idx]!;
        const candidateEnd = cursorStart + nextTotalMs;
        idx += 1;
        if (safeNow < candidateEnd) {
          nextActive = makeActiveScene(
            queued.generation,
            queued.locale,
            cursorStart,
            cfg,
            false,
          );
          break;
        }
        cursorStart = candidateEnd;
      }

      active = nextActive;
      queue = queue.slice(idx);
    } else {
      active = null;
      queue = [];
    }
  }

  if (
    active === state.active &&
    outgoing === state.outgoing &&
    queue === state.queue
  ) {
    return state;
  }
  return {
    ...state,
    active,
    outgoing,
    queue,
  };
}

/** 触发语言切换：right/broken-rtl 执行抢占，queue 顺序积压，降动效直落 idle。 */
export function triggerLocaleSwitch(
  state: StageState,
  nextLocale: LocaleCode,
  nowMs: number,
  config?: Partial<StageTimingConfig>,
): StageState {
  const safeNow = Number.isFinite(nowMs) ? nowMs : 0;
  const cfg = resolveTimingConfig(config);
  const nextGeneration = state.generation + 1;
  const announcement = LOCALES[nextLocale].ariaAnnouncement;

  if (state.reducedMotion) {
    return {
      ...state,
      locale: nextLocale,
      generation: nextGeneration,
      active: null,
      outgoing: null,
      queue: [],
      lastAnnouncement: announcement,
    };
  }

  const settled = advanceStage(state, safeNow, cfg);

  if (settled.mode === "queue") {
    if (settled.active !== null && safeNow < settled.active.endAtMs) {
      return {
        ...settled,
        locale: nextLocale,
        generation: nextGeneration,
        queue: [
          ...settled.queue,
          { generation: nextGeneration, locale: nextLocale },
        ],
        lastAnnouncement: announcement,
      };
    }
    return {
      ...settled,
      locale: nextLocale,
      generation: nextGeneration,
      active: makeActiveScene(nextGeneration, nextLocale, safeNow, cfg, false),
      outgoing: null,
      queue: [],
      lastAnnouncement: announcement,
    };
  }

  const hasLiveActive =
    settled.active !== null && safeNow < settled.active.endAtMs;
  const outgoing: OutgoingScene | null =
    hasLiveActive &&
    cfg.crossfadeMs > 0 &&
    settled.active!.locale !== nextLocale
      ? {
          generation: settled.active!.generation,
          locale: settled.active!.locale,
          startedAtMs: safeNow,
          fadeEndAtMs: safeNow + cfg.crossfadeMs,
        }
      : null;

  return {
    ...settled,
    locale: nextLocale,
    generation: nextGeneration,
    active: makeActiveScene(
      nextGeneration,
      nextLocale,
      safeNow,
      cfg,
      settled.mode === "persist",
    ),
    outgoing,
    queue: [],
    lastAnnouncement: announcement,
  };
}

export function setStageMode(state: StageState, mode: StageMode): StageState {
  if (state.mode === mode) return state;
  return {
    ...state,
    mode,
    active: null,
    outgoing: null,
    queue: [],
  };
}

export function setReducedMotion(
  state: StageState,
  reducedMotion: boolean,
): StageState {
  if (state.reducedMotion === reducedMotion) return state;
  return {
    ...state,
    reducedMotion,
    active: reducedMotion ? null : state.active,
    outgoing: reducedMotion ? null : state.outgoing,
    queue: reducedMotion ? [] : state.queue,
  };
}

export function resetStage(state: StageState): StageState {
  return {
    ...state,
    active: null,
    outgoing: null,
    queue: [],
  };
}

/** 采样给定时刻的纯视觉与布局状态，供声明式 SVG 与诊断面板直接消费。 */
export function sampleStage(
  state: StageState,
  nowMs: number,
  config?: Partial<StageTimingConfig>,
): StageSample {
  const safeNow = Number.isFinite(nowMs) ? nowMs : 0;
  const cfg = resolveTimingConfig(config);
  const fallbackTotalMs = cfg.enterMs + cfg.dwellMs + cfg.exitMs;
  const effective = advanceStage(state, safeNow, cfg);

  const dir = LOCALES[effective.locale].dir;
  const stageMirrored = dir === "rtl" && effective.mode !== "broken-rtl";
  const stageAlign: "right" | "left" = stageMirrored ? "left" : "right";

  let outgoingLocale: LocaleCode | null = null;
  let outgoingOpacity = 0;
  if (effective.outgoing && !effective.reducedMotion) {
    const fadeDuration =
      effective.outgoing.fadeEndAtMs - effective.outgoing.startedAtMs;
    if (
      fadeDuration > 0 &&
      safeNow >= effective.outgoing.startedAtMs &&
      safeNow < effective.outgoing.fadeEndAtMs
    ) {
      const fadeT = clamp01(
        (safeNow - effective.outgoing.startedAtMs) / fadeDuration,
      );
      outgoingLocale = effective.outgoing.locale;
      outgoingOpacity = clamp01((1 - fadeT) * 0.55);
    }
  }

  if (effective.reducedMotion || effective.active === null) {
    return {
      phase: "idle",
      progress: 0,
      phaseProgress: 0,
      elapsedMs: 0,
      totalMs: fallbackTotalMs,
      sceneOpacity: 0,
      layerProgresses: [0, 0, 0],
      vehicleProgress: 0,
      maskSpan: { start: 0, end: 0, opacity: 0 },
      particleProgress: 0,
      activeLocale: effective.locale,
      selectedLocale: effective.locale,
      outgoingLocale,
      outgoingOpacity,
      generation: effective.generation,
      activeSceneCount: 0,
      isSettled: effective.queue.length === 0 && outgoingOpacity === 0,
      pendingQueueDepth: effective.queue.length,
      dir,
      stageMirrored,
      stageAlign,
      overlapsCopy: false,
    };
  }

  const active = effective.active;
  const sceneEnterMs = active.enterMs;
  const sceneDwellMs = active.dwellMs;
  const sceneExitMs = active.exitMs;
  const sceneTotalMs = sceneEnterMs + sceneDwellMs + sceneExitMs;
  const elapsedMs = Math.max(0, safeNow - active.startedAtMs);

  if (effective.mode === "persist") {
    const isEntering = elapsedMs < sceneEnterMs;
    const phase: StagePhase = isEntering ? "enter" : "dwell";
    const phaseProgress = isEntering ? clamp01(elapsedMs / sceneEnterMs) : 1;
    const dwellMid = clamp01(
      (sceneEnterMs + sceneDwellMs * 0.5) / sceneTotalMs,
    );
    const progress = isEntering ? clamp01(elapsedMs / sceneTotalMs) : dwellMid;
    const sceneOpacity = isEntering ? easeOutCubic(phaseProgress) : 1;

    return {
      phase,
      progress,
      phaseProgress,
      elapsedMs,
      totalMs: sceneTotalMs,
      sceneOpacity,
      layerProgresses: sampleLayerProgresses(phase, phaseProgress),
      vehicleProgress: sampleVehicleProgress(phase, progress),
      maskSpan: sampleMaskSpan(phase, phaseProgress),
      particleProgress: isEntering ? progress : 0.5,
      activeLocale: active.locale,
      selectedLocale: effective.locale,
      outgoingLocale,
      outgoingOpacity,
      generation: effective.generation,
      activeSceneCount: 1,
      isSettled: false,
      pendingQueueDepth: 0,
      dir,
      stageMirrored,
      stageAlign,
      overlapsCopy: false,
    };
  }

  let phase: StagePhase;
  let phaseProgress: number;
  let sceneOpacity: number;

  if (elapsedMs < sceneEnterMs) {
    phase = "enter";
    phaseProgress = clamp01(elapsedMs / sceneEnterMs);
    sceneOpacity = easeOutCubic(phaseProgress);
  } else if (elapsedMs < sceneEnterMs + sceneDwellMs) {
    phase = "dwell";
    phaseProgress =
      sceneDwellMs > 0 ? clamp01((elapsedMs - sceneEnterMs) / sceneDwellMs) : 1;
    sceneOpacity = 1;
  } else {
    phase = "exit";
    phaseProgress = clamp01(
      (elapsedMs - sceneEnterMs - sceneDwellMs) / sceneExitMs,
    );
    sceneOpacity = clamp01(1 - easeInCubic(phaseProgress));
  }

  const progress = clamp01(elapsedMs / sceneTotalMs);

  return {
    phase,
    progress,
    phaseProgress,
    elapsedMs,
    totalMs: sceneTotalMs,
    sceneOpacity,
    layerProgresses: sampleLayerProgresses(phase, phaseProgress),
    vehicleProgress: sampleVehicleProgress(phase, progress),
    maskSpan: sampleMaskSpan(phase, phaseProgress),
    particleProgress: progress,
    activeLocale: active.locale,
    selectedLocale: effective.locale,
    outgoingLocale,
    outgoingOpacity,
    generation: effective.generation,
    activeSceneCount: 1,
    isSettled: false,
    pendingQueueDepth: effective.queue.length,
    dir,
    stageMirrored,
    stageAlign,
    overlapsCopy:
      dir === "rtl" && effective.mode === "broken-rtl" && sceneOpacity > 0,
  };
}

/** 用于 StudyView 代码卡的紧凑伪代码（每行 <= 48ch，桌面与移动端零内滚轮）。 */
export function buildSnippet(): string {
  return `// Bounded transient stage (zero layout shift)
// idle -> enter -> dwell -> exit -> idle

onSwitch(state, next, now):
  if (state.reducedMotion)
    return idleState(state, next)

  gen = state.generation + 1 // Latest-Wins
  active = {
    gen, locale: next, start: now,
    enterMs: 360, dwellMs: 1240, exitMs: 460,
  }
  outgoing = fade(prev, <= 120) // zero queue

// Logical RTL without breaking Arabic shaping
menu.dir       = locale.dir   // scoped to menu
stage.insetEnd = 0            // logical inset
trackX         = mirrorX(x, w, rtl)
label          = singleTextNode(text)`;
}
