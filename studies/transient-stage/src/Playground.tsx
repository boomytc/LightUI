import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, Copy, RotateCcw, Zap } from "lucide-react";
import { cn, pick, useLocale, useReducedMotion, type Locale } from "@lightui/study-kit";
import { MenuSurface } from "./components/MenuSurface";
import { LOCALE_CODES, getLocale } from "./lib/core/locales";
import {
  DEFAULT_TIMING,
  STRESS_SWITCH_INTERVAL_MS,
  STRESS_SWITCH_SEQUENCE,
  WRONG_MODES,
  advanceStage,
  createParkedState,
  createStageState,
  sampleStage,
  setReducedMotion,
  setStageMode,
  totalDurationMs,
  triggerLocaleSwitch,
  type LocaleCode,
  type PayloadKind,
  type StageSample,
  type StageState,
  type StageTimingConfig,
  type WrongMode,
} from "./lib/machines";
import "./stage.css";

const SPEC_COPY = {
  zh: "状态切换时借行尾留白与分隔线演出 ~2s 后归零；连切用单调 generation 抢占不排队，RTL 逻辑镜像不拆字，降动效直落 idle 并保留 aria-live。",
  en: "Borrow trailing whitespace and the divider track for ~2s, then clear to idle — Latest-Wins preemption, logical RTL with intact text nodes, instant reduced-motion settle.",
};

const WRONG_META: Record<
  WrongMode,
  {
    badge: { zh: string; en: string };
    title: { zh: string; en: string };
    oneLiner: { zh: string; en: string };
    tells: { zh: string; en: string };
    rules: readonly { zh: string; en: string }[];
  }
> = {
  persist: {
    badge: { zh: "常驻装饰", en: "Persist" },
    title: { zh: "演出永不退场（常驻）", en: "Never exits (persistent skin)" },
    oneLiner: {
      zh: "插画留在菜单背景里不归零，长期抢文字对比度。",
      en: "Artwork stays pinned behind the menu and competes with label contrast.",
    },
    tells: {
      zh: "切完 2 秒后对比左右：左边归还干净纸面，右边始终叠着高存在感底图。",
      en: "Watch 2 seconds after switching: the left clears back to paper while the right keeps visual noise behind every row.",
    },
    rules: [
      { zh: "无退场预算", en: "No exit budget" },
      { zh: "持续干扰对比度", en: "Erodes text contrast" },
    ],
  },
  queue: {
    badge: { zh: "队列阻塞", en: "Queue" },
    title: { zh: "连切逐幕排队（滞后堆积）", en: "FIFO backlog queue (stale lag)" },
    oneLiner: {
      zh: "把每次点击塞进队列依次播完，快点四次画面滞后八秒。",
      en: "Every rapid click queues behind the previous scene, replaying stale locales seconds late.",
    },
    tells: {
      zh: "点上方「连切压测 4×250ms」：左边始终紧跟最新语言，右边积压旧幕、画面与选中项脱节。",
      en: "Hit Stress 4×250ms above: the left snaps to the newest locale while the right lags through stale queued scenes.",
    },
    rules: [
      { zh: "FIFO 排队堆积", en: "FIFO backlog" },
      { zh: "画面滞后于当前语种", en: "Visual lags selection" },
    ],
  },
  "broken-rtl": {
    badge: { zh: "物理 right", en: "Hardcoded right" },
    title: { zh: "硬编码物理 right（阿语压字）", en: "Hardcoded physical right (RTL collision)" },
    oneLiner: {
      zh: "切到阿拉伯语 dir=\"rtl\" 时，舞台仍锁在物理右侧，直接盖住导航文案。",
      en: "In Arabic dir=\"rtl\", the menu flips right while the stage stays pinned to physical right: 0 over the text.",
    },
    tells: {
      zh: "切到 العربية 观察顶栏：左边按 inset-inline-end 自动镜像到左侧留白，右边直接压在文字上。",
      en: "Switch to العربية: the left mirrors via inset-inline-end into trailing whitespace; the right collides with Arabic copy.",
    },
    rules: [
      { zh: "硬编码 right: 0", en: "Hardcoded right: 0" },
      { zh: "RTL 下遮挡文案", en: "Covers RTL copy" },
    ],
  },
};

const RIGHT_RULES: readonly { zh: string; en: string }[] = [
  { zh: "借行尾留白 · 零抖动", en: "Borrow whitespace · zero shift" },
  { zh: "~2s 有界归零", en: "~2s bounded return" },
  { zh: "Latest-Wins 抢占", en: "Latest-Wins preemption" },
  { zh: "逻辑属性 + mirrorX", en: "Logical insets + mirrorX" },
];

export function Playground() {
  const uiLocale = useLocale();
  const systemReduced = useReducedMotion();

  const [payload, setPayload] = useState<PayloadKind>("scenic");
  const [wrongMode, setWrongMode] = useState<WrongMode>("persist");
  const [dwellMs, setDwellMs] = useState<number>(DEFAULT_TIMING.dwellMs);
  const [simReduced, setSimReduced] = useState(false);
  const [park, setPark] = useState(false);
  const [scrubT, setScrubT] = useState(0.45);
  const [stressActive, setStressActive] = useState(false);

  const effectiveReduced = systemReduced || simReduced;

  const timing: StageTimingConfig = useMemo(
    () => ({
      ...DEFAULT_TIMING,
      dwellMs,
    }),
    [dwellMs],
  );

  const [nowMs, setNowMs] = useState<number>(0);
  const [rightState, setRightState] = useState<StageState>(() =>
    createStageState({ locale: "ja", mode: "right", reducedMotion: effectiveReduced }),
  );
  const [wrongState, setWrongState] = useState<StageState>(() =>
    createStageState({ locale: "ja", mode: "persist", reducedMotion: effectiveReduced }),
  );

  const compareRef = useRef<HTMLDivElement | null>(null);
  const stressTimersRef = useRef<number[]>([]);
  const rafRef = useRef<number | null>(null);
  const introPlayedRef = useRef(false);
  const timingRef = useRef(timing);
  const lastCommittedDwellRef = useRef(DEFAULT_TIMING.dwellMs);

  timingRef.current = timing;

  const clearStressTimers = useCallback(() => {
    for (const id of stressTimersRef.current) {
      window.clearTimeout(id);
    }
    stressTimersRef.current = [];
    setStressActive(false);
  }, []);

  // Trigger the opening beat once `.tstg-compare` enters the viewport (with safe fallback)
  useEffect(() => {
    if (introPlayedRef.current) return;

    const triggerIntro = () => {
      if (introPlayedRef.current) return;
      introPlayedRef.current = true;
      const t0 = performance.now();
      setNowMs(t0);
      setRightState((prev) => triggerLocaleSwitch(prev, prev.locale, t0, timingRef.current));
      setWrongState((prev) => triggerLocaleSwitch(prev, prev.locale, t0, timingRef.current));
    };

    const target = compareRef.current;
    if (typeof IntersectionObserver === "undefined" || !target) {
      triggerIntro();
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          triggerIntro();
          observer.disconnect();
        }
      },
      { threshold: 0.2 },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, []);

  // Sync reducedMotion changes cleanly into both machines
  useEffect(() => {
    if (effectiveReduced) {
      clearStressTimers();
    }
    setRightState((prev) => setReducedMotion(prev, effectiveReduced));
    setWrongState((prev) => setReducedMotion(prev, effectiveReduced));
  }, [effectiveReduced, clearStressTimers]);

  // Cleanup stress timers on unmount
  useEffect(() => clearStressTimers, [clearStressTimers]);

  const handleSelectLocale = useCallback(
    (nextLocale: LocaleCode) => {
      introPlayedRef.current = true;
      clearStressTimers();
      const t = performance.now();
      setNowMs(t);
      setRightState((prev) => triggerLocaleSwitch(prev, nextLocale, t, timing));
      setWrongState((prev) => triggerLocaleSwitch(prev, nextLocale, t, timing));
    },
    [clearStressTimers, timing],
  );

  const handleReplay = useCallback(() => {
    if (effectiveReduced) return;
    setPark(false);
    handleSelectLocale(rightState.locale);
  }, [effectiveReduced, handleSelectLocale, rightState.locale]);

  const handleChangeWrongMode = useCallback(
    (nextMode: WrongMode) => {
      introPlayedRef.current = true;
      clearStressTimers();
      const t = performance.now();
      const targetLocale: LocaleCode =
        nextMode === "broken-rtl" ? "ar" : rightState.locale;

      setWrongMode(nextMode);
      setNowMs(t);
      setRightState((prev) => triggerLocaleSwitch(prev, targetLocale, t, timing));
      setWrongState((prev) => {
        const switched = setStageMode(prev, nextMode);
        return triggerLocaleSwitch(switched, targetLocale, t, timing);
      });
    },
    [clearStressTimers, rightState.locale, timing],
  );

  const handleRunStressTest = useCallback(() => {
    if (effectiveReduced) return;
    introPlayedRef.current = true;
    clearStressTimers();
    setPark(false);
    setStressActive(true);

    // Ensure the Wrong panel demonstrates FIFO backlog queue during the 4x250ms burst
    const startAt = performance.now();
    setWrongMode("queue");
    setNowMs(startAt);

    const first = STRESS_SWITCH_SEQUENCE[0]!;
    setRightState((prev) => triggerLocaleSwitch(prev, first, startAt, timing));
    setWrongState((prev) => {
      const queued = setStageMode(prev, "queue");
      return triggerLocaleSwitch(queued, first, startAt, timing);
    });

    STRESS_SWITCH_SEQUENCE.slice(1).forEach((loc, idx) => {
      const delay = (idx + 1) * STRESS_SWITCH_INTERVAL_MS;
      const timerId = window.setTimeout(() => {
        const tick = performance.now();
        setNowMs(tick);
        setRightState((prev) => triggerLocaleSwitch(prev, loc, tick, timing));
        setWrongState((prev) => triggerLocaleSwitch(prev, loc, tick, timing));
        if (idx === STRESS_SWITCH_SEQUENCE.length - 2) {
          setStressActive(false);
        }
      }, delay);
      stressTimersRef.current.push(timerId);
    });
  }, [clearStressTimers, effectiveReduced, timing]);

  // Determine whether live RAF needs to run (zero idle RAF when settled or parked!)
  const rightLiveSample = useMemo(
    () => sampleStage(rightState, nowMs, timing),
    [rightState, nowMs, timing],
  );
  const wrongLiveSample = useMemo(
    () => sampleStage(wrongState, nowMs, timing),
    [wrongState, nowMs, timing],
  );

  const handleCommitDwell = useCallback(() => {
    if (lastCommittedDwellRef.current === dwellMs) return;
    lastCommittedDwellRef.current = dwellMs;
    if (park || effectiveReduced || !rightLiveSample.isSettled) return;
    handleSelectLocale(rightState.locale);
  }, [
    dwellMs,
    park,
    effectiveReduced,
    rightLiveSample.isSettled,
    handleSelectLocale,
    rightState.locale,
  ]);

  const wrongNeedsFrames =
    !wrongLiveSample.isSettled &&
    !(
      wrongMode === "persist" &&
      wrongLiveSample.phase === "dwell" &&
      wrongLiveSample.outgoingOpacity === 0
    );
  const needsAnimation =
    !park && !effectiveReduced && (!rightLiveSample.isSettled || wrongNeedsFrames);

  useEffect(() => {
    if (!needsAnimation) {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      return;
    }

    // Use performance.now() monotonically (never mix vsync RAF ts with click timestamps)
    const step = () => {
      const now = performance.now();
      setNowMs(now);
      setRightState((prev) => advanceStage(prev, now, timing));
      setWrongState((prev) => advanceStage(prev, now, timing));
      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [needsAnimation, timing]);

  // Parked deterministic samples when scrubbing t: 0..1
  const { rightSample, wrongSample } = useMemo(() => {
    if (!park) {
      return { rightSample: rightLiveSample, wrongSample: wrongLiveSample };
    }
    const parkedRight = createParkedState({
      locale: rightState.locale,
      mode: "right",
      reducedMotion: effectiveReduced,
      t: scrubT,
      config: timing,
    });
    const parkedWrong = createParkedState({
      locale: rightState.locale,
      mode: wrongMode,
      reducedMotion: effectiveReduced,
      t: scrubT,
      config: timing,
    });
    return {
      rightSample: sampleStage(parkedRight.state, parkedRight.nowMs, timing),
      wrongSample: sampleStage(parkedWrong.state, parkedWrong.nowMs, timing),
    };
  }, [
    park,
    rightLiveSample,
    wrongLiveSample,
    rightState.locale,
    effectiveReduced,
    scrubT,
    timing,
    wrongMode,
  ]);

  const wrongMeta = WRONG_META[wrongMode];
  const cycleMs = totalDurationMs(timing);
  const currentDef = getLocale(rightSample.selectedLocale);

  return (
    <div className="min-w-0">
      <section className="min-w-0">
        {/* Header bar */}
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="font-mono text-[12px] tabular-nums text-accent">01 / 02</p>
            <h2 className="mt-1 text-[1.6rem] font-semibold tracking-tight">
              {uiLocale === "en" ? "Transient stage vs anti-patterns" : "瞬态留白舞台 | 反模式（错）"}
            </h2>
            <p className="mt-1 text-[14px] text-fg-muted">
              {uiLocale === "en"
                ? "Same popover menu and locale switches. Compare bounded whitespace discipline against three real production bugs."
                : "同一个工作区菜单与语言切换。对照「借留白且归零」与三种常见生产反模式。"}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={effectiveReduced}
              onClick={handleReplay}
              title={
                effectiveReduced
                  ? uiLocale === "en"
                    ? "Skipped in reduced-motion mode"
                    : "降动效模式下已跳过"
                  : undefined
              }
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 text-[12px] font-medium text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg",
                "disabled:cursor-not-allowed disabled:opacity-45",
              )}
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              {uiLocale === "en" ? "Replay" : "重播"}
            </button>

            <button
              type="button"
              disabled={effectiveReduced}
              onClick={handleRunStressTest}
              title={
                effectiveReduced
                  ? uiLocale === "en"
                    ? "Skipped in reduced-motion mode"
                    : "降动效模式下已跳过"
                  : undefined
              }
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-medium transition-colors",
                "disabled:cursor-not-allowed disabled:opacity-45",
                stressActive && !effectiveReduced
                  ? "border-accent bg-accent text-accent-fg"
                  : "border-border-strong bg-surface text-fg hover:bg-surface-2",
              )}
            >
              <Zap className="size-3.5" aria-hidden="true" />
              {uiLocale === "en"
                ? effectiveReduced
                  ? "Stress 4×250ms (skipped)"
                  : "Stress 4×250ms"
                : effectiveReduced
                  ? "连切压测（降动效跳过）"
                  : "连切压测 4×250ms"}
            </button>

            <div className="inline-flex rounded-full border border-border bg-surface p-0.5">
              {(["run", "park"] as const).map((id) => {
                const on = id === "park" ? park : !park;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => {
                      if (id === "park") {
                        clearStressTimers();
                        setScrubT(
                          rightLiveSample.isSettled
                            ? 0.45
                            : Number(rightLiveSample.progress.toFixed(2)),
                        );
                        setPark(true);
                      } else {
                        setPark(false);
                        handleSelectLocale(rightState.locale);
                      }
                    }}
                    className={cn(
                      "rounded-full px-3 py-1.5 text-[12px] font-medium transition-colors",
                      on ? "bg-fg text-surface" : "text-fg-muted hover:text-fg",
                    )}
                  >
                    {id === "park"
                      ? uiLocale === "en"
                        ? "Park"
                        : "停住"
                      : uiLocale === "en"
                        ? "Run"
                        : "实演"}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <SpecCard text={pick(SPEC_COPY, uiLocale)} locale={uiLocale} />

        {/* Control strip */}
        <div className="tstg-controls mb-5">
          {/* 1. Locale triggers */}
          <fieldset className="tstg-control-card">
            <legend className="px-1 text-[11px] font-medium text-fg-subtle">
              {uiLocale === "en" ? "Trigger locale switch (both)" : "联动切换语种（左右同步）"}
            </legend>
            <div className="mt-1 flex flex-wrap gap-1">
              {LOCALE_CODES.map((code) => {
                const def = getLocale(code);
                const selected = code === rightSample.selectedLocale;
                return (
                  <button
                    key={code}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => handleSelectLocale(code)}
                    className={cn(
                      "rounded-full px-2.5 py-1 text-[12px] font-medium transition-colors",
                      selected
                        ? "bg-fg text-surface"
                        : "text-fg-muted hover:bg-surface-2 hover:text-fg",
                    )}
                  >
                    {def.nativeLabel}
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* 2. Payload toggle */}
          <fieldset className="tstg-control-card">
            <legend className="px-1 text-[11px] font-medium text-fg-subtle">
              {uiLocale === "en" ? "Visual payload (same engine)" : "视觉负载（同一状态机）"}
            </legend>
            <div className="mt-1 flex flex-wrap gap-1">
              {(["scenic", "product"] as const).map((kind) => {
                const on = payload === kind;
                return (
                  <button
                    key={kind}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setPayload(kind)}
                    className={cn(
                      "rounded-full px-2.5 py-1 text-[12px] font-medium transition-colors",
                      on ? "bg-fg text-surface" : "text-fg-muted hover:bg-surface-2 hover:text-fg",
                    )}
                  >
                    {kind === "scenic"
                      ? uiLocale === "en"
                        ? "Scenic"
                        : "Scenic · 建筑剪影"
                      : uiLocale === "en"
                        ? "Product"
                        : "Product · SaaS 克制"}
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* 3. Wrong anti-pattern switcher */}
          <fieldset className="tstg-control-card">
            <legend className="px-1 text-[11px] font-medium text-fg-subtle">
              {uiLocale === "en" ? "Wrong panel anti-pattern" : "右侧反模式切换"}
            </legend>
            <div className="mt-1 flex flex-wrap gap-1">
              {WRONG_MODES.map((m) => {
                const on = wrongMode === m;
                return (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={on}
                    onClick={() => handleChangeWrongMode(m)}
                    className={cn(
                      "rounded-full px-2.5 py-1 text-[12px] font-medium transition-colors",
                      on
                        ? "bg-wrong text-wrong-fg"
                        : "text-fg-muted hover:bg-surface-2 hover:text-fg",
                    )}
                  >
                    {pick(WRONG_META[m].badge, uiLocale)}
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* 4. Timing / Scrubber / Reduced Motion */}
          <div className="tstg-control-card flex flex-col justify-between gap-2">
            {park ? (
              <label className="block text-[12px] text-fg-muted">
                <span className="flex items-baseline justify-between gap-2">
                  <span>{uiLocale === "en" ? "Phase scrubber" : "相位拖条"}</span>
                  <span className="font-mono text-[11px] tabular-nums text-fg-subtle">
                    t={scrubT.toFixed(2)} · {rightSample.isSettled ? "idle" : rightSample.phase}
                  </span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={scrubT}
                  onChange={(e) => setScrubT(Number(e.target.value))}
                  className="mt-1.5 w-full accent-accent"
                />
              </label>
            ) : (
              <label className="block text-[12px] text-fg-muted">
                <span className="flex items-baseline justify-between gap-2">
                  <span>{uiLocale === "en" ? "Dwell duration" : "驻留时长"}</span>
                  <span className="font-mono text-[11px] tabular-nums text-fg-subtle">
                    {dwellMs}ms (total {(cycleMs / 1000).toFixed(2)}s)
                  </span>
                </span>
                <input
                  type="range"
                  min={600}
                  max={2400}
                  step={100}
                  value={dwellMs}
                  onChange={(e) => setDwellMs(Number(e.target.value))}
                  onPointerUp={handleCommitDwell}
                  onKeyUp={handleCommitDwell}
                  className="mt-1.5 w-full accent-accent"
                />
              </label>
            )}

            <label className="inline-flex cursor-pointer items-center justify-between gap-2 text-[11px] text-fg-muted">
              <span>
                {uiLocale === "en" ? "Simulate reduced motion" : "模拟降动效（reduced-motion）"}
              </span>
              <input
                type="checkbox"
                checked={effectiveReduced}
                disabled={systemReduced}
                onChange={(e) => setSimReduced(e.target.checked)}
                className="accent-accent"
              />
            </label>
          </div>
        </div>

        {effectiveReduced ? (
          <p className="mb-4 rounded-xl border border-border bg-surface px-3.5 py-2.5 text-[12px] leading-relaxed text-fg-muted">
            {uiLocale === "en"
              ? `Reduced motion active: stage choreography settles immediately to idle while semantic locale switching stays instant. aria-live: "${currentDef.ariaAnnouncement}"`
              : `已启用降动效：舞台演出直接归零落回 idle，语义切换照常即时生效。aria-live 播报：「${currentDef.ariaAnnouncement}」`}
          </p>
        ) : null}

        {/* Side-by-side Right vs Wrong comparison */}
        <div ref={compareRef} className="tstg-compare" data-layout="compare">
          {/* LEFT: Right column */}
          <article className="tstg-column" data-column="right">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-mono text-[12px] tabular-nums text-accent">01</p>
              <span className="rounded-full bg-intent-soft px-2 py-0.5 text-[10px] font-semibold tracking-wide text-intent">
                {uiLocale === "en" ? "Right · Calm return" : "借留白且归零"}
              </span>
            </div>
            <h3 className="mt-1 text-[1.15rem] font-semibold tracking-tight">
              {uiLocale === "en" ? "Transient stage" : "瞬态留白舞台"}
            </h3>
            <p className="mt-1 text-[13px] text-fg-muted">
              {uiLocale === "en"
                ? "Borrows trailing whitespace for ~2s, preempts rapid switches via Latest-Wins, and mirrors logically in RTL."
                : "仅借行尾留白与分隔线演出 ~2 秒后归零；连切立即抢占，阿语自动逻辑镜像。"}
            </p>

            <div className="tstg-well" data-tone="right">
              <MenuSurface
                sample={rightSample}
                payload={payload}
                mode="right"
                onSelectLocale={handleSelectLocale}
                announce
                announcementText={rightState.lastAnnouncement}
              />
              <TelemetryStrip sample={rightSample} mode="right" uiLocale={uiLocale} />
            </div>

            <p className="mt-3 text-[12px] leading-relaxed text-fg-subtle">
              {uiLocale === "en"
                ? "Notice the menu box never resizes, labels stay single intact text nodes, and opacity settles to 0.00."
                : "注意容器盒模型全程静止，文案保持单文本节点不拆字，演出结束透明度严格归零。"}
            </p>
            <ul className="mt-3 flex flex-wrap gap-1.5">
              {RIGHT_RULES.map((rule) => (
                <li
                  key={rule.zh}
                  className="rounded-full border border-border bg-surface px-2.5 py-1 text-[11px] text-fg-muted"
                >
                  {pick(rule, uiLocale)}
                </li>
              ))}
            </ul>
          </article>

          {/* RIGHT: Wrong column */}
          <article className="tstg-column" data-column={wrongMode}>
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-mono text-[12px] tabular-nums text-fg-subtle">
                02{uiLocale === "en" ? " · wrong" : " · 错"}
              </p>
              <span className="rounded-full bg-wrong-soft px-2 py-0.5 text-[10px] font-semibold tracking-wide text-wrong">
                {pick(wrongMeta.badge, uiLocale)}
              </span>
            </div>
            <h3 className="mt-1 text-[1.15rem] font-semibold tracking-tight">
              {pick(wrongMeta.title, uiLocale)}
            </h3>
            <p className="mt-1 text-[13px] text-fg-muted">{pick(wrongMeta.oneLiner, uiLocale)}</p>

            <div className="tstg-well" data-tone="wrong">
              <MenuSurface
                sample={wrongSample}
                payload={payload}
                mode={wrongMode}
                onSelectLocale={handleSelectLocale}
              />
              <TelemetryStrip sample={wrongSample} mode={wrongMode} uiLocale={uiLocale} />
            </div>

            <p className="mt-3 text-[12px] leading-relaxed text-fg-subtle">
              {pick(wrongMeta.tells, uiLocale)}
            </p>
            <ul className="mt-3 flex flex-wrap gap-1.5">
              {wrongMeta.rules.map((rule) => (
                <li
                  key={rule.zh}
                  className="rounded-full border border-border bg-surface px-2.5 py-1 text-[11px] text-fg-muted"
                >
                  {pick(rule, uiLocale)}
                </li>
              ))}
            </ul>
          </article>
        </div>
      </section>
    </div>
  );
}

function TelemetryStrip({
  sample,
  mode,
  uiLocale,
}: {
  sample: StageSample;
  mode: "right" | WrongMode;
  uiLocale: Locale;
}) {
  const isWrong = mode !== "right";
  const phaseText = sample.isSettled ? "idle" : sample.phase;
  const fillRatio = sample.isSettled ? 0 : sample.progress;

  let warningDetail: string | null = null;
  if (mode === "persist" && !sample.isSettled) {
    warningDetail = uiLocale === "en" ? "never exits" : "永不退场";
  } else if (mode === "queue" && sample.pendingQueueDepth > 0) {
    const activeCode = sample.activeLocale.toUpperCase();
    warningDetail =
      uiLocale === "en"
        ? `queue +${sample.pendingQueueDepth} (${activeCode})`
        : `积压 +${sample.pendingQueueDepth} (${activeCode})`;
  } else if (mode === "broken-rtl" && sample.overlapsCopy) {
    warningDetail = uiLocale === "en" ? "right: 0 overlaps" : "物理 right 压字";
  }

  return (
    <div className="tstg-timeline-strip">
      <div className="tstg-timeline-track">
        <div
          className="tstg-timeline-fill"
          data-tone={isWrong ? "wrong" : "right"}
          style={{ width: `${(fillRatio * 100).toFixed(1)}%` }}
        />
      </div>
      <div className="tstg-timeline-meta">
        <span>
          {phaseText} · t={sample.progress.toFixed(2)} · op={sample.sceneOpacity.toFixed(2)}
        </span>
        <span className={warningDetail ? "font-medium text-wrong" : undefined}>
          {warningDetail ??
            `gen #${sample.generation} · q=${sample.pendingQueueDepth} · ${sample.dir.toUpperCase()}`}
        </span>
      </div>
    </div>
  );
}

function SpecCard({ text, locale }: { text: string; locale: Locale }) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        setCopied(false);
      }, 1600);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="mb-5 rounded-2xl border border-fg bg-fg px-4 py-3.5 text-surface">
      <div className="flex items-start justify-between gap-3">
        <p className="text-[11px] font-medium tracking-wide text-surface/45">
          {locale === "en" ? "Say it this way" : "说清楚"}
        </p>
        <button
          type="button"
          onClick={copy}
          className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] text-surface/45 transition-colors hover:text-surface"
        >
          {copied ? <Check className="size-3" /> : <Copy className="size-3" />}
          {copied ? (locale === "en" ? "Copied" : "已复制") : locale === "en" ? "Copy" : "复制"}
        </button>
      </div>
      <p className="mt-1.5 text-[14px] leading-relaxed text-surface/90">{text}</p>
    </div>
  );
}
