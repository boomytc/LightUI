import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_TIMING,
  LOCALES,
  LOCALE_CODES,
  MAX_CROSSFADE_MS,
  STAGE_MODES,
  STRESS_SWITCH_INTERVAL_MS,
  STRESS_SWITCH_SEQUENCE,
  advanceStage,
  buildSnippet,
  createParkedState,
  createStageState,
  resetStage,
  resolveTimingConfig,
  sampleStage,
  setReducedMotion,
  setStageMode,
  totalDurationMs,
  triggerLocaleSwitch,
  type LocaleCode,
  type StageMode,
  type StageTimingConfig,
} from "../studies/transient-stage/src/lib/machines";
import { mirrorX, sampleParticles } from "../studies/transient-stage/src/lib/core/particles";
import {
  clamp01,
  easeInCubic,
  easeInOutCubic,
  easeOutCubic,
  sampleLayerProgresses,
  sampleMaskSpan,
  sampleVehicleProgress,
} from "../studies/transient-stage/src/lib/core/timeline";
import {
  DEFAULT_STAGE_QUERY,
  parseStageQuery,
} from "../studies/transient-stage/src/lib/stage-query";
import { arb, assertProperty, type Arbitrary } from "./pbt";

const localeArb = arb.constantFrom<LocaleCode>(...LOCALE_CODES);
const modeArb = arb.constantFrom<StageMode>(...STAGE_MODES);

const timingArb = arb.record<StageTimingConfig>({
  enterMs: arb.int(20, 800),
  dwellMs: arb.int(0, 2000),
  exitMs: arb.int(20, 800),
  crossfadeMs: arb.int(0, 120),
});

type StageEvent =
  | { kind: "switch"; locale: LocaleCode; dtMs: number }
  | { kind: "advance"; dtMs: number }
  | { kind: "mode"; mode: StageMode; dtMs: number }
  | { kind: "reduced"; reduced: boolean; dtMs: number }
  | { kind: "reset"; dtMs: number };

const asStageEvent = <T extends StageEvent>(source: Arbitrary<T>): Arbitrary<StageEvent> =>
  arb.map(source, (value): StageEvent => value);

const stageEventArb = arb.oneOf<StageEvent>(
  asStageEvent(
    arb.record({
      kind: arb.constant("switch" as const),
      locale: localeArb,
      dtMs: arb.int(0, 2600),
    }),
  ),
  asStageEvent(
    arb.record({
      kind: arb.constant("advance" as const),
      dtMs: arb.int(0, 3000),
    }),
  ),
  asStageEvent(
    arb.record({
      kind: arb.constant("mode" as const),
      mode: modeArb,
      dtMs: arb.int(0, 500),
    }),
  ),
  asStageEvent(
    arb.record({
      kind: arb.constant("reduced" as const),
      reduced: arb.bool(),
      dtMs: arb.int(0, 500),
    }),
  ),
  asStageEvent(
    arb.record({
      kind: arb.constant("reset" as const),
      dtMs: arb.int(0, 500),
    }),
  ),
);

function assertUnitInterval(value: number, label: string): void {
  assert.ok(Number.isFinite(value), `${label} 必须为有限数，实际为 ${value}`);
  assert.ok(value >= 0 && value <= 1, `${label} 必须位于 [0, 1]，实际为 ${value}`);
}

describe("瞬态留白舞台 (transient-stage) 状态机与几何属性测试", () => {
  it("不变量：任意事件序列下 generation 单调不减、同时至多 1 个主活跃场景、残影窗 <= 120ms", () => {
    assertProperty(
      arb.tuple3(
        arb.tuple(localeArb, modeArb),
        timingArb,
        arb.array(stageEventArb, { minLength: 1, maxLength: 24 }),
      ),
      ([[initLocale, initMode], config, events]) => {
        let state = createStageState({ locale: initLocale, mode: initMode });
        let nowMs = 1000;

        for (const ev of events) {
          nowMs += ev.dtMs;
          const prevGeneration = state.generation;

          switch (ev.kind) {
            case "switch":
              state = triggerLocaleSwitch(state, ev.locale, nowMs, config);
              assert.equal(
                state.generation,
                prevGeneration + 1,
                "每次切换事件必须严格递增 generation",
              );
              break;
            case "advance":
              state = advanceStage(state, nowMs, config);
              assert.equal(state.generation, prevGeneration);
              break;
            case "mode":
              state = setStageMode(state, ev.mode);
              assert.equal(state.generation, prevGeneration);
              break;
            case "reduced":
              state = setReducedMotion(state, ev.reduced);
              assert.equal(state.generation, prevGeneration);
              break;
            case "reset":
              state = resetStage(state);
              assert.equal(state.generation, prevGeneration);
              break;
          }

          if (state.outgoing !== null) {
            const fadeSpan = state.outgoing.fadeEndAtMs - state.outgoing.startedAtMs;
            assert.ok(
              fadeSpan >= 0 && fadeSpan <= MAX_CROSSFADE_MS,
              `抢占残影窗口超出上限 ${MAX_CROSSFADE_MS}ms: ${fadeSpan}`,
            );
          }

          const sample = sampleStage(state, nowMs, config);
          assert.ok(
            sample.activeSceneCount === 0 || sample.activeSceneCount === 1,
            `主活跃场景数只能为 0 或 1，实际为 ${sample.activeSceneCount}`,
          );
          if (state.mode !== "queue") {
            assert.equal(sample.pendingQueueDepth, 0, `${state.mode} 模式不得产生队列积压`);
          }
        }
      },
    );
  });

  it("不变量：right 与 broken-rtl 在 nowMs >= endAtMs 时必有界归零至 idle，而 persist 永不自动退场", () => {
    assertProperty(
      arb.tuple3(
        arb.tuple(localeArb, arb.constantFrom<StageMode>("right", "broken-rtl")),
        timingArb,
        arb.tuple(arb.int(0, 50_000), arb.int(0, 20_000)),
      ),
      ([[locale, boundedMode], config, [t0, extraMs]]) => {
        const duration = totalDurationMs(config);

        const boundedInitial = createStageState({ locale, mode: boundedMode });
        const boundedTriggered = triggerLocaleSwitch(boundedInitial, locale, t0, config);
        assert.ok(boundedTriggered.active !== null);
        assert.equal(boundedTriggered.active.endAtMs, t0 + duration);

        const settledSample = sampleStage(boundedTriggered, t0 + duration + extraMs, config);
        assert.equal(settledSample.phase, "idle");
        assert.equal(settledSample.sceneOpacity, 0);
        assert.deepEqual(settledSample.layerProgresses, [0, 0, 0]);
        assert.equal(settledSample.vehicleProgress, 0);
        assert.deepEqual(settledSample.maskSpan, { start: 0, end: 0, opacity: 0 });
        assert.equal(settledSample.particleProgress, 0);
        assert.equal(settledSample.activeSceneCount, 0);
        assert.equal(settledSample.pendingQueueDepth, 0);
        assert.equal(settledSample.isSettled, true);

        const persistInitial = createStageState({ locale, mode: "persist" });
        const persistTriggered = triggerLocaleSwitch(persistInitial, locale, t0, config);
        const persistSample = sampleStage(
          persistTriggered,
          t0 + config.enterMs + duration + extraMs,
          config,
        );
        assert.equal(persistSample.phase, "dwell");
        assert.equal(persistSample.sceneOpacity, 1);
        assert.equal(persistSample.activeSceneCount, 1);
        assert.equal(persistSample.isSettled, false);
      },
    );
  });

  it("不变量：播放途中修改 config.dwellMs 时 advanceStage 与 sampleStage 时序严格一致、不跳过 exit 且不滞留 RAF", () => {
    assertProperty(
      arb.tuple3(
        arb.tuple(localeArb, arb.constantFrom<StageMode>("right", "broken-rtl")),
        timingArb,
        arb.tuple(arb.int(0, 2400), arb.int(0, 10_000)),
      ),
      ([[locale, mode], initialCfg, [nextDwellMs, extraMs]]) => {
        const t0 = 1000;
        const triggered = triggerLocaleSwitch(
          createStageState({ locale, mode }),
          locale,
          t0,
          initialCfg,
        );
        assert.ok(triggered.active !== null);
        const active = triggered.active;
        const mutatedCfg: StageTimingConfig = { ...initialCfg, dwellMs: nextDwellMs };

        const enterMid = t0 + initialCfg.enterMs * 0.5;
        const exitMid = t0 + initialCfg.enterMs + initialCfg.dwellMs + initialCfg.exitMs * 0.5;
        const checkpoints = [enterMid, exitMid, active.endAtMs - 0.5, active.endAtMs, active.endAtMs + extraMs];

        for (const tNow of checkpoints) {
          const advanced = advanceStage(triggered, tNow, mutatedCfg);
          const sampled = sampleStage(triggered, tNow, mutatedCfg);
          const isLive = advanced.active !== null;
          assert.equal(sampled.activeSceneCount, isLive ? 1 : 0);
          assert.equal(sampled.isSettled, !isLive);
        }

        // 途中改动 dwellMs 后，当前幕仍完整走过 exit 阶段并在 endAtMs 精准归零
        const exitSample = sampleStage(triggered, exitMid, mutatedCfg);
        assert.equal(exitSample.phase, "exit");
        assert.ok(
          exitSample.sceneOpacity > 0 && exitSample.sceneOpacity < 1,
          `exit 中点透明度应在 (0, 1)，实际为 ${exitSample.sceneOpacity}`,
        );

        const doneSample = sampleStage(triggered, active.endAtMs + extraMs, mutatedCfg);
        assert.equal(doneSample.phase, "idle");
        assert.equal(doneSample.sceneOpacity, 0);
        assert.equal(doneSample.isSettled, true);
      },
    );
  });

  it("不变量：异语种抢占在 crossfadeMs 窗内保持 outgoingOpacity > 0，同语种重触 outgoingLocale === null", () => {
    assertProperty(
      arb.tuple3(
        arb.tuple(localeArb, localeArb),
        arb.record<StageTimingConfig>({
          enterMs: arb.int(50, 600),
          dwellMs: arb.int(100, 1600),
          exitMs: arb.int(50, 600),
          crossfadeMs: arb.int(10, MAX_CROSSFADE_MS),
        }),
        arb.tuple(arb.float(0.05, 0.85), arb.float(0, 0.95)),
      ),
      ([[localeA, localeB], config, [preemptRatio, fadeRatio]]) => {
        const t0 = 500;
        const duration = totalDurationMs(config);
        const first = triggerLocaleSwitch(
          createStageState({ locale: localeA, mode: "right" }),
          localeA,
          t0,
          config,
        );

        const tPreempt = t0 + Math.floor(preemptRatio * (duration - 1));
        const second = triggerLocaleSwitch(first, localeB, tPreempt, config);

        if (localeB !== localeA) {
          assert.ok(second.outgoing !== null);
          assert.equal(second.outgoing.locale, localeA);

          const dtInside = fadeRatio * config.crossfadeMs;
          const midFade = sampleStage(second, tPreempt + dtInside, config);
          assert.equal(midFade.outgoingLocale, localeA);
          assert.ok(midFade.outgoingOpacity > 0, "抢占残影窗内 outgoingOpacity 必须 > 0");

          const afterFade = sampleStage(second, tPreempt + config.crossfadeMs, config);
          assert.equal(afterFade.outgoingLocale, null);
          assert.equal(afterFade.outgoingOpacity, 0);
        } else {
          assert.equal(second.outgoing, null);
          const retriggered = sampleStage(second, tPreempt + 1, config);
          assert.equal(retriggered.outgoingLocale, null);
          assert.equal(retriggered.outgoingOpacity, 0);
        }
      },
    );
  });

  it("不变量：sampleLayerProgresses 满足入场正序 (far >= mid >= near) 与退场反序 (near <= mid <= far) 及单调性", () => {
    assertProperty(
      arb.tuple(arb.float(0, 1), arb.float(0, 1)),
      ([a, b]) => {
        const uLow = Math.min(a, b);
        const uHigh = Math.max(a, b);

        const enterLow = sampleLayerProgresses("enter", uLow);
        const enterHigh = sampleLayerProgresses("enter", uHigh);
        assert.ok(enterLow[0] >= enterLow[1] - 1e-12 && enterLow[1] >= enterLow[2] - 1e-12);
        assert.ok(enterHigh[0] >= enterHigh[1] - 1e-12 && enterHigh[1] >= enterHigh[2] - 1e-12);

        const exitLow = sampleLayerProgresses("exit", uLow);
        const exitHigh = sampleLayerProgresses("exit", uHigh);
        assert.ok(exitLow[2] <= exitLow[1] + 1e-12 && exitLow[1] <= exitLow[0] + 1e-12);
        assert.ok(exitHigh[2] <= exitHigh[1] + 1e-12 && exitHigh[1] <= exitHigh[0] + 1e-12);

        for (let i = 0; i < 3; i += 1) {
          assert.ok(enterHigh[i]! >= enterLow[i]! - 1e-12, "enter 阶段各层必须单调递增");
          assert.ok(exitHigh[i]! <= exitLow[i]! + 1e-12, "exit 阶段各层必须单调递减");
        }
      },
    );
  });

  it("不变量：sampleStage、时间曲线与 sampleParticles 在任意输入下无 NaN 且坐标严格有界", () => {
    assertProperty(
      arb.tuple3(
        arb.tuple(localeArb, modeArb),
        arb.tuple(arb.float(-5000, 15_000), arb.float(-2, 3)),
        arb.record({
          seed: arb.int(-1_000_000, 1_000_000),
          width: arb.float(1, 600),
          height: arb.float(1, 320),
          insetX: arb.float(0, 120),
          insetY: arb.float(0, 80),
          rtl: arb.bool(),
          count: arb.int(0, 32),
        }),
      ),
      ([[locale, mode], [sampleNow, rawT], pArgs]) => {
        const state = triggerLocaleSwitch(
          createStageState({ locale, mode }),
          locale,
          100,
          DEFAULT_TIMING,
        );

        for (const tNow of [sampleNow, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
          const sample = sampleStage(state, tNow);
          assertUnitInterval(sample.progress, "sample.progress");
          assertUnitInterval(sample.phaseProgress, "sample.phaseProgress");
          assertUnitInterval(sample.sceneOpacity, "sample.sceneOpacity");
          assertUnitInterval(sample.vehicleProgress, "sample.vehicleProgress");
          assertUnitInterval(sample.particleProgress, "sample.particleProgress");
          assertUnitInterval(sample.outgoingOpacity, "sample.outgoingOpacity");
          assertUnitInterval(sample.maskSpan.start, "maskSpan.start");
          assertUnitInterval(sample.maskSpan.end, "maskSpan.end");
          assertUnitInterval(sample.maskSpan.opacity, "maskSpan.opacity");
          assert.ok(sample.maskSpan.start <= sample.maskSpan.end);
          for (let i = 0; i < 3; i += 1) {
            assertUnitInterval(sample.layerProgresses[i]!, `layerProgresses[${i}]`);
          }
        }

        // 时间曲线工具同样对越界与 NaN 输入免疫
        for (const bad of [rawT, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
          assertUnitInterval(clamp01(bad), "clamp01");
          assertUnitInterval(easeOutCubic(bad), "easeOutCubic");
          assertUnitInterval(easeInCubic(bad), "easeInCubic");
          assertUnitInterval(easeInOutCubic(bad), "easeInOutCubic");
          assertUnitInterval(sampleVehicleProgress("dwell", bad), "sampleVehicleProgress");
          const layers = sampleLayerProgresses("enter", bad);
          layers.forEach((v, idx) => assertUnitInterval(v, `layers[${idx}]`));
          const span = sampleMaskSpan("exit", bad);
          assertUnitInterval(span.start, "span.start");
          assertUnitInterval(span.end, "span.end");
          assertUnitInterval(span.opacity, "span.opacity");
          assert.ok(span.start <= span.end);
        }

        const bounds = {
          width: pArgs.width,
          height: pArgs.height,
          insetX: pArgs.insetX,
          insetY: pArgs.insetY,
        };
        const particlesA = sampleParticles(pArgs.seed, rawT, bounds, pArgs.rtl, pArgs.count);
        const particlesB = sampleParticles(pArgs.seed, rawT, bounds, pArgs.rtl, pArgs.count);
        assert.deepEqual(particlesA, particlesB, "同种子与同参数必须产生确定性粒子坐标");
        assert.equal(particlesA.length, pArgs.count);

        const effInsetX = Math.min(bounds.insetX, bounds.width / 2);
        const effInsetY = Math.min(bounds.insetY, bounds.height / 2);

        for (const p of particlesA) {
          assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
          assert.ok(Number.isFinite(p.radius) && p.radius > 0);
          assert.ok(Number.isFinite(p.rotationDeg) && Number.isFinite(p.scale) && p.scale > 0);
          assertUnitInterval(p.opacity, "particle.opacity");
          assert.ok(
            p.x >= effInsetX - 1e-9 && p.x <= bounds.width - effInsetX + 1e-9,
            `粒子 x=${p.x} 超出 [${effInsetX}, ${bounds.width - effInsetX}]`,
          );
          assert.ok(
            p.y >= effInsetY - 1e-9 && p.y <= bounds.height - effInsetY + 1e-9,
            `粒子 y=${p.y} 超出 [${effInsetY}, ${bounds.height - effInsetY}]`,
          );
        }

        // 边界时刻 t=0 与 t=1 粒子透明度必须归零
        for (const p of sampleParticles(pArgs.seed, 0, bounds, pArgs.rtl, pArgs.count)) {
          assert.equal(p.opacity, 0);
        }
        for (const p of sampleParticles(pArgs.seed, 1, bounds, pArgs.rtl, pArgs.count)) {
          assert.equal(p.opacity, 0);
        }
      },
    );

    // Product 负载设置 insetTop=32 时，所有粒子必须避让顶部坐标角标 (y >= 30)
    for (const code of LOCALE_CODES) {
      const pts = sampleParticles(
        LOCALES[code].scene.seed,
        0.45,
        { width: 216, height: 132, insetX: 22, insetY: 16, insetTop: 32 },
        LOCALES[code].dir === "rtl",
        12,
      );
      for (const pt of pts) {
        assert.ok(pt.y >= 30, `Product 粒子 y=${pt.y} 侵入了顶部坐标角标区`);
      }
    }
  });

  it("不变量：mirrorX 满足严格对合性且 RTL 粒子与舞台对齐方向与 LTR 对称", () => {
    assertProperty(
      arb.tuple3(arb.int(-10_000, 10_000), arb.int(1, 10_000), arb.float(0.05, 0.95)),
      ([intX, intW, t]) => {
        // 整数坐标精确对合
        assert.equal(mirrorX(mirrorX(intX, intW, true), intW, true), intX);
        assert.equal(mirrorX(intX, intW, false), intX);

        // 粒子在 rtl=true 与 rtl=false 之间关于 width 镜像对称
        const bounds = { width: intW, height: 180, insetX: 8, insetY: 8 };
        const ltr = sampleParticles(202604, t, bounds, false, 12);
        const rtl = sampleParticles(202604, t, bounds, true, 12);
        assert.equal(ltr.length, rtl.length);
        for (let i = 0; i < ltr.length; i += 1) {
          assert.ok(
            Math.abs(rtl[i]!.x - (intW - ltr[i]!.x)) < 1e-9,
            `RTL 粒子 ${i} 未精确镜像`,
          );
          assert.equal(rtl[i]!.y, ltr[i]!.y);
          assert.equal(rtl[i]!.opacity, ltr[i]!.opacity);
        }
      },
    );

    // 阿拉伯语 RTL 对齐规则：right 镜像到物理左侧（不压字），broken-rtl 固守右侧（压字）
    const rightAr = createParkedState({ locale: "ar", mode: "right", t: 0.45 });
    const rightArSample = sampleStage(rightAr.state, rightAr.nowMs);
    assert.equal(rightArSample.dir, "rtl");
    assert.equal(rightArSample.stageMirrored, true);
    assert.equal(rightArSample.stageAlign, "left");
    assert.equal(rightArSample.overlapsCopy, false);

    const brokenAr = createParkedState({ locale: "ar", mode: "broken-rtl", t: 0.45 });
    const brokenArSample = sampleStage(brokenAr.state, brokenAr.nowMs);
    assert.equal(brokenArSample.dir, "rtl");
    assert.equal(brokenArSample.stageMirrored, false);
    assert.equal(brokenArSample.stageAlign, "right");
    assert.equal(brokenArSample.overlapsCopy, true);
  });

  it("不变量：reducedMotion 下立即归零至 idle，同时完整保留语义语言切换与 aria-live 播报", () => {
    assertProperty(
      arb.tuple(modeArb, arb.array(localeArb, { minLength: 1, maxLength: 16 })),
      ([mode, sequence]) => {
        let state = createStageState({ locale: "zh", mode, reducedMotion: true });
        let nowMs = 0;

        for (const nextLocale of sequence) {
          nowMs += 180;
          const prevGen = state.generation;
          state = triggerLocaleSwitch(state, nextLocale, nowMs);
          assert.equal(state.generation, prevGen + 1);
          assert.equal(state.locale, nextLocale);
          assert.equal(state.lastAnnouncement, LOCALES[nextLocale].ariaAnnouncement);

          const sample = sampleStage(state, nowMs);
          assert.equal(sample.phase, "idle");
          assert.equal(sample.sceneOpacity, 0);
          assert.equal(sample.outgoingOpacity, 0);
          assert.equal(sample.activeSceneCount, 0);
          assert.equal(sample.pendingQueueDepth, 0);
          assert.equal(sample.isSettled, true);
          assert.equal(sample.selectedLocale, nextLocale);
        }

        // 播放中途开启 reducedMotion 也必须立刻归零
        const midFlight = triggerLocaleSwitch(
          createStageState({ locale: "en", mode: "right", reducedMotion: false }),
          "ja",
          500,
        );
        const muted = setReducedMotion(midFlight, true);
        const mutedSample = sampleStage(muted, 900);
        assert.equal(mutedSample.phase, "idle");
        assert.equal(mutedSample.sceneOpacity, 0);
        assert.equal(mutedSample.isSettled, true);
      },
    );
  });

  it("不变量：快切压测下 queue 积压线性增长并滞后，right 零积压且 Latest-Wins 立即跟进", () => {
    assertProperty(
      arb.tuple(
        arb.array(localeArb, { minLength: 2, maxLength: 8 }),
        arb.int(50, 350),
      ),
      ([burst, intervalMs]) => {
        const duration = totalDurationMs(DEFAULT_TIMING);
        let rightState = createStageState({ locale: "zh", mode: "right" });
        let queueState = createStageState({ locale: "zh", mode: "queue" });

        let nowMs = 0;
        for (let i = 0; i < burst.length; i += 1) {
          const target = burst[i]!;
          rightState = triggerLocaleSwitch(rightState, target, nowMs);
          queueState = triggerLocaleSwitch(queueState, target, nowMs);

          const rightSample = sampleStage(rightState, nowMs);
          const queueSample = sampleStage(queueState, nowMs);

          assert.equal(rightSample.pendingQueueDepth, 0);
          assert.equal(rightSample.activeLocale, target);
          assert.equal(rightSample.selectedLocale, target);

          // 在首个场景未结束前，所有后续点击都会在 queue 模式中积压
          if (nowMs < duration) {
            assert.equal(queueSample.pendingQueueDepth, i);
            assert.equal(queueSample.activeLocale, burst[0]);
            assert.equal(queueSample.selectedLocale, target);
          }
          nowMs += intervalMs;
        }

        const lastClickAt = (burst.length - 1) * intervalMs;
        // right 在最后一次点击后 1 个周期内归零
        const rightDone = sampleStage(rightState, lastClickAt + duration + 1);
        assert.equal(rightDone.phase, "idle");
        assert.equal(rightDone.isSettled, true);

        // queue 需要跑完所有 N 个场景才会最终清空
        const queueMid = sampleStage(queueState, lastClickAt + duration + 1);
        if (burst.length >= 2 && lastClickAt + duration + 1 < burst.length * duration) {
          assert.equal(queueMid.isSettled, false);
        }
        const queueAdvanced = advanceStage(queueState, burst.length * duration + 1);
        const queueDrained = sampleStage(queueAdvanced, burst.length * duration + 1);
        assert.equal(queueDrained.phase, "idle");
        assert.equal(queueDrained.pendingQueueDepth, 0);
        assert.equal(queueDrained.isSettled, true);
      },
    );

    // 显式验证 250ms × 4 标准压测序列
    let right = createStageState({ locale: "zh", mode: "right" });
    let queued = createStageState({ locale: "zh", mode: "queue" });
    STRESS_SWITCH_SEQUENCE.forEach((loc, idx) => {
      const t = idx * STRESS_SWITCH_INTERVAL_MS;
      right = triggerLocaleSwitch(right, loc, t);
      queued = triggerLocaleSwitch(queued, loc, t);
    });
    const checkAt = (STRESS_SWITCH_SEQUENCE.length - 1) * STRESS_SWITCH_INTERVAL_MS + 10;
    assert.equal(sampleStage(right, checkAt).pendingQueueDepth, 0);
    assert.equal(sampleStage(right, checkAt).activeLocale, STRESS_SWITCH_SEQUENCE.at(-1));
    assert.equal(sampleStage(queued, checkAt).pendingQueueDepth, 3);
    assert.equal(sampleStage(queued, checkAt).activeLocale, STRESS_SWITCH_SEQUENCE[0]);
  });

  it("不变量：stage-query 默认停泊 ja 驻留帧、元数据一致且代码卡每行 <= 48 字符", () => {
    assert.deepEqual(parseStageQuery(""), DEFAULT_STAGE_QUERY);
    assert.deepEqual(parseStageQuery("?mode=wrong&wrong=broken-rtl&locale=ar&t=0.45"), {
      locale: "ar",
      t: 0.45,
      payload: "scenic",
      mode: "broken-rtl",
      wrong: "broken-rtl",
      reducedMotion: false,
      theme: null,
    });
    assert.deepEqual(parseStageQuery("?mode=persist&payload=product&motion=reduce&theme=dark&t=2.5"), {
      locale: "ja",
      t: 1,
      payload: "product",
      mode: "persist",
      wrong: "persist",
      reducedMotion: true,
      theme: "dark",
    });

    assertProperty(arb.string({ maxLength: 48 }), (raw) => {
      const parsed = parseStageQuery(raw);
      assert.ok((LOCALE_CODES as readonly string[]).includes(parsed.locale));
      assertUnitInterval(parsed.t, "parsed.t");
      assert.ok(parsed.payload === "scenic" || parsed.payload === "product");
      assert.ok((STAGE_MODES as readonly string[]).includes(parsed.mode));
      assert.ok(parsed.theme === null || parsed.theme === "light" || parsed.theme === "dark");
      assert.equal(typeof parsed.reducedMotion, "boolean");
    });

    // resolveTimingConfig 对非法时序回落到安全正值
    const safeCfg = resolveTimingConfig({
      enterMs: -10,
      dwellMs: Number.NaN,
      exitMs: 0,
      crossfadeMs: 999,
    });
    assert.equal(safeCfg.enterMs, DEFAULT_TIMING.enterMs);
    assert.equal(safeCfg.dwellMs, DEFAULT_TIMING.dwellMs);
    assert.equal(safeCfg.exitMs, DEFAULT_TIMING.exitMs);
    assert.equal(safeCfg.crossfadeMs, MAX_CROSSFADE_MS);

    // en 坐标角标与纽约曼哈顿画作一致
    assert.equal(LOCALES.en.scene.productTag, "EN · LTR · UTC-5");

    // StudyView 代码卡每行严格 <= 48 字符，杜绝桌面与移动端横向内滚轮
    const snippetLines = buildSnippet().split("\n");
    assert.ok(snippetLines.length > 0);
    for (const line of snippetLines) {
      assert.ok(
        line.length <= 48,
        `buildSnippet 行超长 (${line.length}ch > 48ch): ${line}`,
      );
    }
  });
});
