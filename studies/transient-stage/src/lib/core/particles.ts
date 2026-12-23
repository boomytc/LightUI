import { clamp01 } from "./timeline";

export type ParticleBounds = {
  readonly width: number;
  readonly height: number;
  readonly insetX?: number;
  readonly insetY?: number;
  /** 可选顶部安全内边距（例如 Product 模式下避让顶部坐标角标）。 */
  readonly insetTop?: number;
};

export type StageParticle = {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly opacity: number;
  readonly rotationDeg: number;
  readonly scale: number;
};

const MAX_PARTICLE_COUNT = 64;

/** 确定性 Mulberry32 伪随机数生成器，保证静帧与重放帧坐标完全可复现。 */
export function createMulberry32(seed: number): () => number {
  let state = (Number.isFinite(seed) ? Math.trunc(seed) : 0) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** RTL 逻辑水平镜像：在 rtl=true 时将横坐标对宽度做严格对合翻转。 */
export function mirrorX(x: number, width: number, rtl: boolean): number {
  if (!Number.isFinite(x) || !Number.isFinite(width)) return 0;
  return rtl ? width - x : x;
}

function clampRange(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  if (max <= min) return min;
  if (value <= min) return min;
  if (value >= max) return max;
  return value;
}

/** 生成纯 SVG 声明式微粒坐标（零 Canvas 依赖，保证有界且无 NaN）。 */
export function sampleParticles(
  seed: number,
  t: number,
  bounds: ParticleBounds,
  rtl: boolean,
  count = 12,
): StageParticle[] {
  const safeCount = Number.isFinite(count)
    ? Math.max(0, Math.min(MAX_PARTICLE_COUNT, Math.floor(count)))
    : 12;
  const width = Number.isFinite(bounds.width) && bounds.width > 0 ? bounds.width : 0;
  const height = Number.isFinite(bounds.height) && bounds.height > 0 ? bounds.height : 0;

  if (safeCount === 0 || width === 0 || height === 0) {
    return [];
  }

  const rawInsetX = Number.isFinite(bounds.insetX ?? 0) ? Math.max(0, bounds.insetX ?? 0) : 0;
  const rawInsetY = Number.isFinite(bounds.insetY ?? 0) ? Math.max(0, bounds.insetY ?? 0) : 0;
  const rawInsetTop =
    bounds.insetTop !== undefined && Number.isFinite(bounds.insetTop)
      ? Math.max(rawInsetY, bounds.insetTop)
      : rawInsetY;

  const insetX = Math.min(rawInsetX, width / 2);
  const insetBottom = Math.min(rawInsetY, height / 2);
  const insetTop = Math.min(rawInsetTop, height - insetBottom);
  const innerWidth = Math.max(0, width - insetX * 2);
  const innerHeight = Math.max(0, height - insetTop - insetBottom);

  const u = clamp01(t);
  const rng = createMulberry32(seed);
  const particles: StageParticle[] = [];

  for (let i = 0; i < safeCount; i += 1) {
    const xRatio = rng();
    const yRatio = rng();
    const driftXRatio = (rng() - 0.5) * 0.24;
    const driftYRatio = -0.06 - rng() * 0.16;
    const radius = 1.2 + rng() * 1.9;
    const delay = rng() * 0.22;
    const activeWindow = 0.58 + rng() * 0.2;
    const baseRotation = rng() * 360;
    const spin = (rng() - 0.5) * 90;

    const localT = clamp01((u - delay) / activeWindow);
    const envelope = u <= 0 || u >= 1 ? 0 : Math.sin(Math.PI * localT);

    const rawX = clampRange(
      insetX + (xRatio + driftXRatio * localT) * innerWidth,
      insetX,
      width - insetX,
    );
    const y = clampRange(
      insetTop + (yRatio + driftYRatio * localT) * innerHeight,
      insetTop,
      height - insetBottom,
    );
    const x = clampRange(mirrorX(rawX, width, rtl), insetX, width - insetX);

    particles.push({
      id: i,
      x,
      y,
      radius,
      opacity: clamp01(envelope * 0.78),
      rotationDeg: baseRotation + spin * localT,
      scale: 0.72 + 0.36 * envelope,
    });
  }

  return particles;
}
