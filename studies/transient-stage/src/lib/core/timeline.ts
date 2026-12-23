export type StagePhase = "idle" | "enter" | "dwell" | "exit";

export type LayerProgresses = readonly [number, number, number];

export type LayerStaggerConfig = {
  readonly offsets: readonly [number, number, number];
  readonly span: number;
};

export type MaskSpan = {
  /** 归一化左边界（0..1，始终 <= end）。 */
  readonly start: number;
  /** 归一化右边界（0..1，始终 >= start）。 */
  readonly end: number;
  /** 窗口整体可见度（0..1）。 */
  readonly opacity: number;
};

export const DEFAULT_LAYER_STAGGER: LayerStaggerConfig = {
  offsets: [0, 0.14, 0.28],
  span: 0.72,
};

/** 将任意数值安全收敛到 [0, 1]，杜绝 NaN 向下游几何计算扩散。 */
export function clamp01(value: number): number {
  if (!Number.isFinite(value)) {
    return value === Number.POSITIVE_INFINITY ? 1 : 0;
  }
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

export function easeOutCubic(t: number): number {
  const u = clamp01(t);
  return 1 - (1 - u) ** 3;
}

export function easeInCubic(t: number): number {
  const u = clamp01(t);
  return u ** 3;
}

export function easeInOutCubic(t: number): number {
  const u = clamp01(t);
  return u < 0.5 ? 4 * u * u * u : 1 - ((-2 * u + 2) ** 3) / 2;
}

/** 计算三层景深（远景/中景/前景）的错时入场与反序退场进度。 */
export function sampleLayerProgresses(
  phase: StagePhase,
  phaseProgress: number,
  stagger: LayerStaggerConfig = DEFAULT_LAYER_STAGGER,
): LayerProgresses {
  const u = clamp01(phaseProgress);
  if (phase === "idle") return [0, 0, 0];
  if (phase === "dwell") return [1, 1, 1];

  const span = Number.isFinite(stagger.span) && stagger.span > 0 ? stagger.span : DEFAULT_LAYER_STAGGER.span;
  const [o0, o1, o2] = stagger.offsets;

  if (phase === "enter") {
    return [
      easeOutCubic((u - o0) / span),
      easeOutCubic((u - o1) / span),
      easeOutCubic((u - o2) / span),
    ];
  }

  // 退场按前景先退、远景后退的反序收敛，让轮廓干净归还留白。
  return [
    1 - easeInCubic((u - o2) / span),
    1 - easeInCubic((u - o1) / span),
    1 - easeInCubic((u - o0) / span),
  ];
}

/** 计算分割线轨道上的渐变遮罩窗口：入场展开、驻留满幅、退场向尾端收束。 */
export function sampleMaskSpan(phase: StagePhase, phaseProgress: number): MaskSpan {
  const u = clamp01(phaseProgress);
  if (phase === "idle") {
    return { start: 0, end: 0, opacity: 0 };
  }
  if (phase === "enter") {
    const end = easeOutCubic(u);
    return {
      start: 0,
      end,
      opacity: easeOutCubic(u),
    };
  }
  if (phase === "dwell") {
    return { start: 0, end: 1, opacity: 1 };
  }
  // exit: 从起始端向终止端柔和收拢，始终保持 start <= end。
  const start = easeInOutCubic(u);
  return {
    start,
    end: 1,
    opacity: clamp01(1 - easeInCubic(u)),
  };
}

/** 沿既有分割线移动的载具进度：混合线性与缓动，避免驻留阶段中途停滞。 */
export function sampleVehicleProgress(phase: StagePhase, totalProgress: number): number {
  if (phase === "idle") return 0;
  const u = clamp01(totalProgress);
  return clamp01(0.35 * u + 0.65 * easeInOutCubic(u));
}
