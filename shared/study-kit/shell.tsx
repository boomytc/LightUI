import { StrictMode, type ComponentType } from "react";
import { createRoot } from "react-dom/client";

export type StudyShellProps = {
  slug: string;
  StudyView: ComponentType;
  StageView: ComponentType;
};

/** 独立运行课题时的统一壳层：?stage / ?stage=1 渲染舞台，其余渲染教学演示页。 */
export function StudyShell({ slug, StudyView, StageView }: StudyShellProps) {
  if (typeof window !== "undefined") {
    const params = new URLSearchParams(window.location.search);
    const stageParam = params.get("stage")?.trim().toLowerCase();
    if (params.has("stage") && stageParam !== "0" && stageParam !== "false") {
      return <StageView />;
    }
  }

  return (
    <div
      style={{
        minHeight: "100dvh",
        minWidth: 0,
        overflowX: "clip",
        background: "var(--color-bg)",
        color: "var(--color-fg)",
      }}
    >
      <header
        className="page-width"
        style={{ display: "flex", alignItems: "center", gap: "0.75rem", paddingBlock: "1rem" }}
      >
        <span
          aria-hidden="true"
          style={{
            display: "grid",
            placeItems: "center",
            width: "2rem",
            height: "2rem",
            borderRadius: "var(--radius-sm)",
            background: "var(--color-fg)",
            color: "var(--color-surface)",
            flexShrink: 0,
          }}
        >
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none">
            <path
              d="M5 19 19 5v14Z"
              fill="currentColor"
              fillOpacity="0.35"
              stroke="currentColor"
              strokeWidth="1.4"
            />
          </svg>
        </span>
        <div style={{ minWidth: 0 }}>
          <p style={{ margin: 0, fontSize: "15px", fontWeight: 600, letterSpacing: "-0.01em" }}>
            {slug}
          </p>
          <p style={{ margin: 0, fontSize: "12px", color: "var(--color-fg-subtle)" }}>
            LightUI · standalone playground
          </p>
        </div>
      </header>
      <StudyView />
    </div>
  );
}

export function mountStudy(
  slug: string,
  StudyView: ComponentType,
  StageView: ComponentType,
): void {
  const el = document.getElementById("root");
  if (!el) throw new Error("missing #root");
  createRoot(el).render(
    <StrictMode>
      <StudyShell slug={slug} StudyView={StudyView} StageView={StageView} />
    </StrictMode>,
  );
}
