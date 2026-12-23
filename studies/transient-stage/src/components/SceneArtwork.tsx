import { useId } from "react";
import type { LayerProgresses, LocaleCode, MaskSpan, PayloadKind } from "../lib/machines";
import { mirrorX, type StageParticle } from "../lib/core/particles";
import { clamp01 } from "../lib/core/timeline";

export const BACKDROP_VIEWBOX = { width: 216, height: 132 } as const;
const TRACK_W = 336;
const TRACK_H = 18;

export interface SceneBackdropProps {
  locale: LocaleCode;
  payload: PayloadKind;
  layerProgresses: LayerProgresses;
  particles: readonly StageParticle[];
  sceneOpacity: number;
  stageMirrored: boolean;
  persisting?: boolean;
  coordinateTag?: string;
}

export interface DividerTrackProps {
  locale: LocaleCode;
  payload: PayloadKind;
  vehicleProgress: number;
  maskSpan: MaskSpan;
  sceneOpacity: number;
  stageMirrored: boolean;
}

interface LayerGroupStyle {
  transform: string;
  opacity: number;
}

function layerStyle(progress: number, liftPx: number, baseOpacity: number): LayerGroupStyle {
  const p = clamp01(progress);
  const dy = (1 - p) * liftPx;
  const opacity = p * baseOpacity;
  return {
    transform: `translate(0, ${dy.toFixed(2)})`,
    opacity: Number(opacity.toFixed(4)),
  };
}

export function SceneBackdropSvg({
  locale,
  payload,
  layerProgresses,
  particles,
  sceneOpacity,
  stageMirrored,
  persisting = false,
  coordinateTag,
}: SceneBackdropProps) {
  const rawId = useId();
  const uid = rawId.replace(/:/g, "");
  const fadeGradId = `tstg-fade-grad-${uid}`;
  const fadeMaskId = `tstg-fade-mask-${uid}`;
  const skyGlowId = `tstg-sky-glow-${uid}`;
  const gridFadeId = `tstg-grid-fade-${uid}`;

  const masterOpacity = clamp01(sceneOpacity);
  const { width, height } = BACKDROP_VIEWBOX;

  const aspectRatio = persisting
    ? stageMirrored
      ? "xMinYMax meet"
      : "xMaxYMax meet"
    : stageMirrored
      ? "xMinYMax slice"
      : "xMaxYMax slice";

  if (masterOpacity <= 0.002) {
    return (
      <svg
        className="tstg-stage-svg"
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio={aspectRatio}
        aria-hidden="true"
        focusable="false"
      />
    );
  }

  const [pFar, pMid, pNear] = layerProgresses;
  const far = layerStyle(pFar, 12, persisting ? 0.92 : 0.72);
  const mid = layerStyle(pMid, 16, persisting ? 0.96 : 0.84);
  const near = layerStyle(pNear, 20, persisting ? 1 : 0.94);

  const maskStart = persisting ? "0%" : "6%";
  const maskSolid = persisting ? "8%" : "36%";

  return (
    <svg
      className="tstg-stage-svg"
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio={aspectRatio}
      aria-hidden="true"
      focusable="false"
      style={{ opacity: Number(masterOpacity.toFixed(4)) }}
    >
      <defs>
        <linearGradient
          id={fadeGradId}
          x1={stageMirrored ? "100%" : "0%"}
          y1="0%"
          x2={stageMirrored ? "0%" : "100%"}
          y2="0%"
        >
          <stop offset={maskStart} stopColor="#ffffff" stopOpacity={persisting ? 0.86 : 0} />
          <stop offset={maskSolid} stopColor="#ffffff" stopOpacity={1} />
          <stop offset="100%" stopColor="#ffffff" stopOpacity={1} />
        </linearGradient>
        <mask id={fadeMaskId}>
          <rect x="0" y="0" width={width} height={height} fill={`url(#${fadeGradId})`} />
        </mask>
        <radialGradient id={skyGlowId} cx="78%" cy="28%" r="48%">
          <stop offset="0%" stopColor="var(--tstg-tint-glow)" stopOpacity="1" />
          <stop offset="100%" stopColor="var(--tstg-tint-glow)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={gridFadeId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="var(--tstg-tint-accent)" stopOpacity="0.18" />
          <stop offset="100%" stopColor="var(--tstg-tint-accent)" stopOpacity="0.02" />
        </linearGradient>
      </defs>

      <g mask={`url(#${fadeMaskId})`}>
        {/* Architectural / drafting layers mirrored cleanly in logical RTL */}
        <g transform={stageMirrored ? `translate(${width} 0) scale(-1 1)` : undefined}>
          <rect
            x="0"
            y="0"
            width={width}
            height={height}
            fill={`url(#${skyGlowId})`}
            opacity={persisting ? 1 : 0.85}
          />

          {payload === "product" ? (
            <ProductSceneLayers far={far} mid={mid} near={near} gridFadeId={gridFadeId} />
          ) : (
            <ScenicSceneLayers locale={locale} far={far} mid={mid} near={near} />
          )}
        </g>

        {/* Deterministic SVG particles already positioned & mirrored via core/particles.ts */}
        <g opacity={Number(clamp01(pMid * 0.95).toFixed(4))}>
          {particles.map((pt) => {
            const op = clamp01(pt.opacity);
            if (op <= 0.01) return null;
            const radiusScale = Math.max(0.65, Math.min(1.45, pt.radius / 2.15));
            const s = Math.max(0.45, Math.min(1.8, pt.scale * radiusScale));
            return (
              <g
                key={pt.id}
                transform={`translate(${pt.x.toFixed(1)} ${pt.y.toFixed(1)}) rotate(${pt.rotationDeg.toFixed(1)}) scale(${s.toFixed(2)})`}
                opacity={Number(op.toFixed(3))}
              >
                <ParticleGlyph locale={locale} payload={payload} radius={pt.radius} />
              </g>
            );
          })}
        </g>
      </g>

      {/* Upright monospace coordinate tag for Product payload (never reversed in RTL) */}
      {payload === "product" && coordinateTag ? (
        <text
          x={stageMirrored ? 12 : width - 12}
          y={20}
          direction="ltr"
          unicodeBidi="isolate"
          textAnchor={stageMirrored ? "start" : "end"}
          fill="var(--color-fg-subtle)"
          fontFamily="var(--font-mono)"
          fontSize="8.5"
          letterSpacing="0.06em"
          opacity={Number(clamp01(pNear * 0.78).toFixed(3))}
          style={{ direction: "ltr", unicodeBidi: "isolate" }}
        >
          {coordinateTag}
        </text>
      ) : null}
    </svg>
  );
}

function ProductSceneLayers({
  far,
  mid,
  near,
  gridFadeId,
}: {
  far: LayerGroupStyle;
  mid: LayerGroupStyle;
  near: LayerGroupStyle;
  gridFadeId: string;
}) {
  return (
    <>
      <g transform={far.transform} opacity={far.opacity}>
        <g stroke="var(--tstg-tint-line)" strokeWidth="0.7" fill="none">
          {[48, 76, 104, 132, 160, 188].map((x) => (
            <line key={`v-${x}`} x1={x} y1={14} x2={x} y2={132} />
          ))}
          {[32, 56, 80, 104].map((y) => (
            <line key={`h-${y}`} x1={32} y1={y} x2={216} y2={y} />
          ))}
        </g>
        <rect x="104" y="32" width="112" height="100" fill={`url(#${gridFadeId})`} />
      </g>

      <g transform={mid.transform} opacity={mid.opacity} fill="none">
        <circle
          cx="176"
          cy="108"
          r="76"
          stroke="var(--tstg-tint-line)"
          strokeWidth="0.9"
          strokeDasharray="3 3"
        />
        <circle cx="176" cy="108" r="52" stroke="var(--tstg-tint-accent)" strokeWidth="1" opacity="0.45" />
        <ellipse
          cx="176"
          cy="108"
          rx="26"
          ry="52"
          stroke="var(--tstg-tint-line)"
          strokeWidth="0.85"
        />
        <path
          d="M 102 108 Q 140 82 216 96"
          stroke="var(--tstg-tint-accent)"
          strokeWidth="1.15"
          opacity="0.65"
        />
      </g>

      <g transform={near.transform} opacity={near.opacity}>
        <circle
          cx="176"
          cy="108"
          r="16"
          fill="var(--tstg-tint-glow)"
          stroke="var(--tstg-tint-accent)"
          strokeWidth="1.2"
        />
        <circle cx="176" cy="108" r="3.2" fill="var(--tstg-tint-accent)" />
        <path
          d="M 176 86 V 92 M 176 124 V 130 M 154 108 H 160 M 192 108 H 198"
          stroke="var(--tstg-tint-accent)"
          strokeWidth="1"
          strokeLinecap="round"
        />
        <circle cx="132" cy="80" r="2.1" fill="var(--tstg-tint-accent)" opacity="0.72" />
        <circle cx="160" cy="56" r="1.8" fill="var(--tstg-tint-accent)" opacity="0.58" />
      </g>
    </>
  );
}

function ScenicSceneLayers({
  locale,
  far,
  mid,
  near,
}: {
  locale: LocaleCode;
  far: LayerGroupStyle;
  mid: LayerGroupStyle;
  near: LayerGroupStyle;
}) {
  if (locale === "ja") {
    return (
      <>
        {/* Layer 0: Mt. Fuji silhouette + snowcap + rising sun disc */}
        <g transform={far.transform} opacity={far.opacity}>
          <circle cx="176" cy="36" r="14" fill="var(--tstg-tint-accent)" opacity="0.22" />
          <path
            d="M 18 132 L 82 68 Q 108 44 118 44 Q 128 44 154 68 L 216 132 Z"
            fill="var(--tstg-tint-far)"
          />
          <path
            d="M 99 54 Q 112 44 118 44 Q 124 44 137 54 L 130 59 L 124 54 L 118 60 L 112 54 L 106 59 Z"
            fill="var(--color-surface)"
            opacity="0.78"
          />
        </g>

        {/* Layer 1: Mist ridge + five-story pagoda */}
        <g transform={mid.transform} opacity={mid.opacity}>
          <path
            d="M 108 132 Q 154 104 216 112 L 216 132 Z"
            fill="var(--tstg-tint-mid)"
            opacity="0.55"
          />
          <g fill="var(--tstg-tint-mid)">
            <rect x="176.2" y="37" width="1.6" height="12" rx="0.8" />
            <path d="M 167 52 L 177 46 L 187 52 Z" />
            <rect x="171" y="52" width="12" height="5" />
            <path d="M 164 62 L 177 56 L 190 62 Z" />
            <rect x="170" y="62" width="14" height="6" />
            <path d="M 161 73 L 177 67 L 193 73 Z" />
            <rect x="168.5" y="73" width="17" height="7" />
            <path d="M 158 85 L 177 79 L 196 85 Z" />
            <rect x="167" y="85" width="20" height="8" />
            <path d="M 154 99 L 177 92 L 200 99 Z" />
            <rect x="165" y="99" width="24" height="33" />
          </g>
        </g>

        {/* Layer 2: Minimalist Torii gate */}
        <g transform={near.transform} opacity={near.opacity}>
          <path
            d="M 62 84 Q 88 89 114 84 L 112 89 Q 88 93 64 89 Z"
            fill="var(--tstg-tint-accent)"
          />
          <rect x="68" y="95" width="40" height="3.2" rx="1" fill="var(--tstg-tint-near)" />
          <rect x="86.2" y="89" width="3.6" height="6" fill="var(--tstg-tint-near)" />
          <path d="M 73 89 L 76.5 89 L 75 132 L 71 132 Z" fill="var(--tstg-tint-near)" />
          <path d="M 99.5 89 L 103 89 L 105 132 L 101 132 Z" fill="var(--tstg-tint-near)" />
          <path
            d="M 28 124 Q 82 118 148 126 T 216 122"
            fill="none"
            stroke="var(--tstg-tint-line)"
            strokeWidth="0.9"
          />
        </g>
      </>
    );
  }

  if (locale === "zh") {
    return (
      <>
        {/* Layer 0: Misty ink-wash ridges + moon halo */}
        <g transform={far.transform} opacity={far.opacity}>
          <circle cx="172" cy="34" r="13" fill="var(--tstg-tint-particle)" opacity="0.22" />
          <path
            d="M 16 132 C 46 92 78 76 112 92 C 144 106 168 68 202 80 L 216 88 L 216 132 Z"
            fill="var(--tstg-tint-far)"
          />
          <path
            d="M 52 132 C 88 98 118 92 152 106 C 178 116 196 96 216 102 L 216 132 Z"
            fill="var(--tstg-tint-mid)"
            opacity="0.4"
          />
        </g>

        {/* Layer 1: Triple-eave circular pavilion / Temple of Heaven silhouette */}
        <g transform={mid.transform} opacity={mid.opacity}>
          <g fill="var(--tstg-tint-mid)">
            <circle cx="158" cy="40" r="2.2" fill="var(--tstg-tint-accent)" />
            <rect x="157.2" y="42" width="1.6" height="5" />
            <path d="M 134 61 Q 158 53 158 46 Q 158 53 182 61 Q 158 58 134 61 Z" />
            <rect x="143" y="61" width="30" height="6" />
            <path d="M 126 75 Q 158 67 190 75 Q 158 72 126 75 Z" />
            <rect x="137" y="75" width="42" height="7" />
            <path d="M 118 91 Q 158 82 198 91 Q 158 87 118 91 Z" />
            <rect x="131" y="91" width="54" height="15" />
            <rect x="122" y="106" width="72" height="26" />
          </g>
          <rect x="137" y="92" width="42" height="2.2" fill="var(--tstg-tint-accent)" opacity="0.82" />
        </g>

        {/* Layer 2: Sweeping stone arch bridge + water ripples */}
        <g transform={near.transform} opacity={near.opacity}>
          <path
            d="M 28 132 L 28 119 Q 72 95 116 119 L 116 132 L 100 132 Q 72 108 44 132 Z"
            fill="var(--tstg-tint-near)"
          />
          <path
            d="M 38 117 Q 72 99 106 117"
            fill="none"
            stroke="var(--tstg-tint-accent)"
            strokeWidth="1.2"
            opacity="0.72"
          />
          <path
            d="M 18 128 H 134 M 54 124 H 90"
            stroke="var(--tstg-tint-line)"
            strokeWidth="0.9"
            strokeLinecap="round"
          />
        </g>
      </>
    );
  }

  if (locale === "en") {
    return (
      <>
        {/* Layer 0: Geometric Midtown skyline */}
        <g transform={far.transform} opacity={far.opacity}>
          <circle cx="170" cy="36" r="15" fill="var(--tstg-tint-particle)" opacity="0.18" />
          <path
            d="M 24 132 V 104 H 42 V 82 H 58 V 98 H 76 V 70 H 96 V 132 Z"
            fill="var(--tstg-tint-far)"
          />
          <path d="M 102 132 V 88 H 122 V 62 H 136 V 132 Z" fill="var(--tstg-tint-far)" />
          <path d="M 182 132 V 76 H 200 V 64 H 216 V 132 Z" fill="var(--tstg-tint-far)" />
        </g>

        {/* Layer 1: Art Deco stepped spire */}
        <g transform={mid.transform} opacity={mid.opacity}>
          <g fill="var(--tstg-tint-mid)">
            <rect x="155.2" y="24" width="1.6" height="17" rx="0.8" />
            <rect x="152" y="41" width="8" height="10" />
            <rect x="148" y="51" width="16" height="12" />
            <rect x="143" y="63" width="26" height="18" />
            <rect x="138" y="81" width="36" height="51" />
          </g>
          <path
            d="M 150 66 V 126 M 156 54 V 126 M 162 66 V 126"
            stroke="var(--color-surface)"
            strokeWidth="0.9"
            opacity="0.34"
          />
          <circle cx="156" cy="24" r="2" fill="var(--tstg-tint-accent)" />
        </g>

        {/* Layer 2: Harbor pier + minimalist Liberty torch silhouette */}
        <g transform={near.transform} opacity={near.opacity}>
          <g fill="var(--tstg-tint-near)">
            <rect x="64" y="114" width="22" height="18" />
            <rect x="68" y="106" width="14" height="8" />
            <path d="M 71 106 L 73 84 L 77 84 L 79 106 Z" />
            <circle cx="75" cy="81.5" r="2.3" />
            <path d="M 77 86 L 82 74 L 84 75 L 79 88 Z" />
          </g>
          <path
            d="M 83 68 C 85 70.5 85 73 83 74.5 C 81 73 81 70.5 83 68 Z"
            fill="var(--tstg-tint-accent)"
          />
          <path d="M 22 128 H 210" stroke="var(--tstg-tint-line)" strokeWidth="1" />
        </g>
      </>
    );
  }

  // ar: Desert dunes, crescent moon, minaret spire & pointed colonnade arches
  return (
    <>
      <g transform={far.transform} opacity={far.opacity}>
        <path
          d="M 176 26 A 9 9 0 1 0 185 38 A 7.2 7.2 0 1 1 176 26 Z"
          fill="var(--tstg-tint-particle)"
          opacity="0.72"
        />
        <path d="M 10 132 Q 62 88 124 104 T 216 90 L 216 132 Z" fill="var(--tstg-tint-far)" />
      </g>

      <g transform={mid.transform} opacity={mid.opacity}>
        <g fill="var(--tstg-tint-mid)">
          <rect x="169.3" y="34" width="1.4" height="9" />
          <path d="M 164 53 Q 170 40 176 53 Z" />
          <rect x="162" y="53" width="16" height="3" rx="1" />
          <rect x="165" y="56" width="10" height="76" />
          <path d="M 118 96 Q 138 66 158 96 Z" />
          <rect x="116" y="96" width="46" height="36" />
        </g>
        <circle cx="170" cy="34" r="1.8" fill="var(--tstg-tint-accent)" />
      </g>

      <g transform={near.transform} opacity={near.opacity}>
        <path
          d="M 42 132 V 92 H 126 V 132 H 116 V 110 Q 108 98 100 110 V 132 H 88 V 110 Q 80 98 72 110 V 132 H 60 V 110 Q 52 98 44 110 V 132 Z"
          fill="var(--tstg-tint-near)"
        />
        <line
          x1="42"
          y1="92"
          x2="126"
          y2="92"
          stroke="var(--tstg-tint-accent)"
          strokeWidth="1.4"
          opacity="0.75"
        />
      </g>
    </>
  );
}

function ParticleGlyph({
  locale,
  payload,
  radius,
}: {
  locale: LocaleCode;
  payload: PayloadKind;
  radius: number;
}) {
  if (payload === "product") {
    const coreR = Number(Math.max(1.05, Math.min(2.1, radius * 0.68)).toFixed(2));
    const ringR = Number((coreR * 2.15).toFixed(2));
    return (
      <>
        <circle cx="0" cy="0" r={coreR} fill="var(--tstg-tint-accent)" />
        <circle
          cx="0"
          cy="0"
          r={ringR}
          fill="none"
          stroke="var(--tstg-tint-accent)"
          strokeWidth="0.6"
          opacity="0.45"
        />
      </>
    );
  }

  if (locale === "ja") {
    return (
      <path
        d="M 0 -3.2 C 2.1 -2.0 2.2 1.0 0 3.0 C -2.2 1.0 -2.1 -2.0 0 -3.2 Z"
        fill="var(--tstg-tint-particle)"
      />
    );
  }

  if (locale === "zh") {
    return (
      <>
        <ellipse cx="0" cy="0" rx="2.1" ry="2.8" fill="var(--tstg-tint-particle)" />
        <line x1="-1.2" y1="2.9" x2="1.2" y2="2.9" stroke="var(--tstg-tint-accent)" strokeWidth="0.7" />
      </>
    );
  }

  if (locale === "en") {
    return <path d="M 0 -2.6 L 2.2 0 L 0 2.6 L -2.2 0 Z" fill="var(--tstg-tint-particle)" />;
  }

  return (
    <path
      d="M 0 -3.2 L 0.75 -0.75 L 3.2 0 L 0.75 0.75 L 0 3.2 L -0.75 0.75 L -3.2 0 L -0.75 -0.75 Z"
      fill="var(--tstg-tint-particle)"
    />
  );
}

export function DividerTrackSvg({
  locale,
  payload,
  vehicleProgress,
  maskSpan,
  sceneOpacity,
  stageMirrored,
}: DividerTrackProps) {
  const rawId = useId();
  const uid = rawId.replace(/:/g, "");
  const trackGradId = `tstg-track-grad-${uid}`;
  const trackMaskId = `tstg-track-mask-${uid}`;
  const sweepGradId = `tstg-sweep-grad-${uid}`;

  const effectiveOpacity = clamp01(sceneOpacity * maskSpan.opacity);
  if (effectiveOpacity <= 0.002) {
    return (
      <svg
        className="tstg-divider-svg"
        viewBox={`0 0 ${TRACK_W} ${TRACK_H}`}
        preserveAspectRatio="none"
        aria-hidden="true"
        focusable="false"
      />
    );
  }

  const p = clamp01(vehicleProgress);
  const rawX = p * (TRACK_W - 44) + 22;
  const travelX = mirrorX(rawX, TRACK_W, stageMirrored);

  const spanStart = clamp01(maskSpan.start);
  const spanEnd = Math.max(spanStart + 0.02, clamp01(maskSpan.end));
  const feather = 0.14;
  const s0 = Math.max(0, spanStart - feather);
  const s1 = Math.min(1, spanStart + feather * 0.45);
  const e0 = Math.max(s1, spanEnd - feather * 0.45);
  const e1 = Math.min(1, spanEnd + feather);

  return (
    <svg
      className="tstg-divider-svg"
      viewBox={`0 0 ${TRACK_W} ${TRACK_H}`}
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
      focusable="false"
      style={{ opacity: Number(effectiveOpacity.toFixed(4)) }}
    >
      <defs>
        <linearGradient
          id={trackGradId}
          x1={stageMirrored ? "100%" : "0%"}
          y1="0%"
          x2={stageMirrored ? "0%" : "100%"}
          y2="0%"
        >
          <stop offset={`${(s0 * 100).toFixed(1)}%`} stopColor="#ffffff" stopOpacity="0" />
          <stop offset={`${(s1 * 100).toFixed(1)}%`} stopColor="#ffffff" stopOpacity="1" />
          <stop offset={`${(e0 * 100).toFixed(1)}%`} stopColor="#ffffff" stopOpacity="1" />
          <stop offset={`${(e1 * 100).toFixed(1)}%`} stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
        <mask id={trackMaskId}>
          <rect x="0" y="0" width={TRACK_W} height={TRACK_H} fill={`url(#${trackGradId})`} />
        </mask>
        <linearGradient id={sweepGradId} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="var(--tstg-tint-accent)" stopOpacity="0" />
          <stop offset="72%" stopColor="var(--tstg-tint-accent)" stopOpacity="0.82" />
          <stop offset="100%" stopColor="var(--tstg-tint-accent)" stopOpacity="1" />
        </linearGradient>
      </defs>

      <g mask={`url(#${trackMaskId})`}>
        <line
          x1="12"
          y1="9"
          x2={TRACK_W - 12}
          y2="9"
          stroke="var(--tstg-tint-accent)"
          strokeWidth="1.2"
          opacity="0.32"
        />

        <g transform={`translate(${travelX.toFixed(2)} 9) scale(${stageMirrored ? -1 : 1} 1)`}>
          {payload === "product" ? (
            <>
              <rect x="-46" y="-1" width="46" height="2" rx="1" fill={`url(#${sweepGradId})`} />
              <circle cx="0" cy="0" r="2.3" fill="var(--tstg-tint-accent)" />
            </>
          ) : (
            <VehicleSilhouette locale={locale} sweepGradId={sweepGradId} />
          )}
        </g>
      </g>
    </svg>
  );
}

function VehicleSilhouette({
  locale,
  sweepGradId,
}: {
  locale: LocaleCode;
  sweepGradId: string;
}) {
  if (locale === "ja") {
    return (
      <>
        <rect x="-56" y="-0.6" width="22" height="1.2" fill={`url(#${sweepGradId})`} opacity="0.6" />
        <path
          d="M -34 0 L -34 -5.4 L 6 -5.4 C 12 -5.4 17 -2.6 20 0 Z"
          fill="var(--tstg-tint-near)"
        />
        <rect x="-31" y="-3.8" width="32" height="1.3" rx="0.6" fill="var(--color-surface)" opacity="0.72" />
        <line x1="-34" y1="-1.2" x2="17" y2="-1.2" stroke="var(--tstg-tint-accent)" strokeWidth="1.1" />
      </>
    );
  }

  if (locale === "zh") {
    return (
      <>
        <path
          d="M -42 0.2 Q -30 -0.8 -18 0.2"
          fill="none"
          stroke={`url(#${sweepGradId})`}
          strokeWidth="1.1"
        />
        <path
          d="M -18 -2.8 Q -2 -1.2 14 -2.8 L 10 0.4 L -14 0.4 Z"
          fill="var(--tstg-tint-near)"
        />
        <path d="M -7 -2.4 Q -1 -6.2 5 -2.4 Z" fill="var(--tstg-tint-mid)" />
        <circle cx="9.5" cy="-4.4" r="1.4" fill="var(--tstg-tint-accent)" />
      </>
    );
  }

  if (locale === "en") {
    return (
      <>
        <rect x="-38" y="-0.6" width="16" height="1.2" fill={`url(#${sweepGradId})`} opacity="0.5" />
        <path
          d="M -16 0 V -3.2 L -11 -3.5 L -8 -6.4 H 3 L 7 -3.5 L 14 -3.1 V 0 Z"
          fill="var(--tstg-tint-accent)"
        />
        <rect x="-6.5" y="-5.5" width="4.5" height="2" rx="0.4" fill="var(--color-surface)" opacity="0.75" />
        <rect x="-0.8" y="-5.5" width="4.8" height="2" rx="0.4" fill="var(--color-surface)" opacity="0.75" />
        <rect x="-2.5" y="-7.5" width="3.2" height="1.1" rx="0.4" fill="var(--tstg-tint-near)" />
        <circle cx="-10" cy="0" r="1.6" fill="var(--tstg-tint-near)" />
        <circle cx="8" cy="0" r="1.6" fill="var(--tstg-tint-near)" />
      </>
    );
  }

  return (
    <>
      <rect x="-46" y="-0.6" width="26" height="1.2" fill={`url(#${sweepGradId})`} opacity="0.7" />
      <path d="M -18 -0.8 Q -4 -6.6 14 -0.8 L 10 0.5 L -15 0.5 Z" fill="var(--tstg-tint-near)" />
      <circle cx="14" cy="-1.2" r="1.7" fill="var(--tstg-tint-accent)" />
    </>
  );
}
