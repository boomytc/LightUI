import { useLocale } from "@lightui/study-kit";
import { Playground } from "./Playground";
import { buildSnippet } from "./lib/machines";

const RULES = [
  {
    n: "1",
    title: { zh: "只借既有留白，不撑盒模型", en: "Borrow whitespace, freeze box geometry" },
    body: {
      zh: "舞台落在行尾空白与分隔线轨上；容器尺寸与固定 min-inline-size 文案槽位全程静止。",
      en: "Stage layers occupy existing trailing whitespace and the divider track; container geometry and label slots never shift.",
    },
  },
  {
    n: "2",
    title: { zh: "约 2 秒归还净空，连切 Latest-Wins", en: "~2s calm return, Latest-Wins preemption" },
    body: {
      zh: "enter → dwell → exit → idle 严格有界；每次连切递增单调 generation 立即抢占，零队列积压。",
      en: "A bounded enter → dwell → exit → idle cycle always settles to 0; rapid switches increment generation and preempt cleanly.",
    },
  },
  {
    n: "3",
    title: { zh: "确定性 RTL 与降动效降级", en: "Logical RTL & reduced-motion degradation" },
    body: {
      zh: "dir=\"rtl\" 只加在菜单容器，用逻辑属性 + mirrorX 镜像且不拆字；降动效直落 idle，播报照常。",
      en: "Scope dir=\"rtl\" to the menu, mirror via logical insets + mirrorX with intact text nodes; reduced motion settles straight to idle.",
    },
  },
];

export function StudyView() {
  const locale = useLocale();
  const snippet = buildSnippet();

  return (
    <div className="page-width min-w-0 overflow-x-hidden pb-20">
      <section className="grid gap-8 pb-10 pt-4 lg:grid-cols-[1.15fr_0.85fr] lg:items-end lg:gap-16 lg:pb-12 lg:pt-8">
        <div className="min-w-0">
          <h1 className="text-[2rem] font-semibold leading-[1.15] tracking-tight text-fg sm:text-[2.6rem]">
            {locale === "en"
              ? "Borrow the whitespace, then give it back."
              : "借既有留白演两秒，然后把净空还回去。"}
          </h1>
          <p className="mt-4 max-w-lg text-[15px] leading-relaxed text-fg-muted">
            {locale === "en"
              ? "State-switch delight should stage briefly in existing negative space, preempt rapid clicks cleanly, mirror in RTL, and settle back to calm."
              : "状态切换的情感反馈不该常驻占底，也不该弹窗打断：只在行尾留白与分隔线上分层瞬现，约两秒归零。"}
          </p>
          <ul className="mt-5 flex flex-wrap gap-2">
            {(locale === "en"
              ? ["Zero layout shift", "~2s bounded return", "Latest-Wins preemption", "Scenic & Product payloads"]
              : ["盒模型零抖动", "约 2 秒归还净空", "Latest-Wins 抢占", "Scenic / Product 同核"]
            ).map((item) => (
              <li
                key={item}
                className="rounded-full border border-border bg-surface px-2.5 py-1 text-[11px] text-fg-muted"
              >
                {item}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-[13px] leading-relaxed text-fg-subtle">
          {locale === "en"
            ? "Switch Scenic ↔ Product to see the same state machine drive either architectural silhouettes or a restrained SaaS coordinate grid."
            : "切一下 Scenic ↔ Product：同一套状态机既能驱动建筑剪影，也能驱动无插画的 SaaS 经纬网格。"}
        </p>
      </section>

      <Playground />

      <section className="mt-8 grid gap-3 sm:grid-cols-3">
        {RULES.map((item) => (
          <div key={item.n} className="rounded-2xl border border-border bg-surface px-4 py-4 shadow-card">
            <span className="inline-grid size-6 place-items-center rounded-md bg-fg text-[11px] font-semibold text-surface">
              {item.n}
            </span>
            <h2 className="mt-3 text-[15px] font-semibold">
              {locale === "en" ? item.title.en : item.title.zh}
            </h2>
            <p className="mt-1 text-[13px] text-fg-muted">
              {locale === "en" ? item.body.en : item.body.zh}
            </p>
          </div>
        ))}
      </section>

      <section className="mt-14 grid min-w-0 gap-10 lg:grid-cols-2">
        <article className="min-w-0">
          <h2 className="text-[1.35rem] font-semibold tracking-tight">
            {locale === "en" ? "How it decides" : "怎么判"}
          </h2>
          <ol className="mt-5 space-y-4 text-[14px] leading-relaxed text-fg-muted">
            <li>
              <span className="font-medium text-fg">
                {locale === "en"
                  ? "1. Borrow trailing space — never expand the box"
                  : "1. 借既有留白，不扩盒模型"}
              </span>
              <br />
              {locale === "en"
                ? "Menu links sit in fixed min-inline-size slots on inline-start; stage layers occupy trailing negative space and the divider rail with pointer-events: none."
                : "导航文案固定在行首 min-inline-size 槽位里，舞台只借行尾留白和分隔线轨，且完全不拦截指针事件。"}
            </li>
            <li>
              <span className="font-medium text-fg">
                {locale === "en"
                  ? "2. Bounded dwell and Latest-Wins preemption"
                  : "2. 有界归零与 Latest-Wins 抢占"}
              </span>
              <br />
              {locale === "en"
                ? "A single monotonic generation counter cancels stale scenes on rapid clicks instead of queuing them. Once nowMs >= endAtMs, opacity drops to exact 0."
                : "单调递增的 generation 让快速连切立即接管新幕、不排 FIFO 长队；超过结束时刻后透明度严格清零回到 idle。"}
            </li>
            <li>
              <span className="font-medium text-fg">
                {locale === "en"
                  ? "3. Intact Arabic shaping and calm reduced-motion fallback"
                  : "3. 完整单节点保连写，降动效直接静稳"}
              </span>
              <br />
              {locale === "en"
                ? "Never split text into per-character spans (which breaks cursive Arabic ligatures). Under prefers-reduced-motion, skip the stage and announce the switch via aria-live."
                : "绝不把标签按字符拆成独立 span（会切断阿拉伯语连写）；降动效时跳过舞台演出，保留语言切换与 aria-live 语义播报。"}
            </li>
          </ol>
        </article>
        <article className="min-w-0 overflow-hidden rounded-2xl border border-border bg-fg px-5 py-5 text-surface shadow-card sm:px-6">
          <p className="text-[12px] font-medium uppercase tracking-[0.12em] text-surface/45">
            transient-stage
          </p>
          <pre className="mt-3 whitespace-pre-wrap break-words font-mono text-[12px] leading-relaxed text-surface/85">
            {snippet}
          </pre>
        </article>
      </section>
    </div>
  );
}
