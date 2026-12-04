import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { collectWorkspaceInvariantErrors } from "../scripts/check-workspace-invariants.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function writeFixtureFile(root: string, rel: string, content: string): void {
  const abs = path.join(root, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, content, "utf8");
}

function createValidMinimalRepo(): string {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "lightui-inv-"));
  writeFixtureFile(tmp, "README.md", "# LightUI\n\nSee [Catalog](docs/catalog.md).\n");
  writeFixtureFile(tmp, "docs/catalog.md", "# Catalog\n");
  writeFixtureFile(
    tmp,
    "products/lab/vite.config.ts",
    `export default { server: { host: "127.0.0.1", port: 5173 }, preview: { host: "127.0.0.1", port: 4173 } };\n`,
  );
  writeFixtureFile(
    tmp,
    "products/lab/src/styles.css",
    `@import "../../../design/tokens.css";\n@source "../../../studies";\n`,
  );
  writeFixtureFile(tmp, "products/lab/src/components/Shell.tsx", `export function Shell() { return <nav><a href="/studies">Studies</a></nav>; }\n`);
  writeFixtureFile(
    tmp,
    "scripts/capture-stage.py",
    `SHOTS = {\n    "demo-study": [("a", "b", "a.png")],\n}\nQUERY_SHOTS = {}\n`,
  );
  writeFixtureFile(tmp, "studies/demo-study/idea.md", "# Demo\n\nProblem, rule, naive alternative.\n");
  writeFixtureFile(
    tmp,
    "studies/demo-study/study.json",
    JSON.stringify({
      slug: "demo-study",
      category: "pointer",
      title: "示例",
      summary: "规则说明",
      asks: "示例回答什么问题？",
      status: "active",
      created: "2026-08-15",
      updated: "2026-08-15",
      tags: ["pointer"],
    }),
  );
  writeFixtureFile(tmp, "studies/demo-study/package.json", JSON.stringify({ name: "@lightui/demo-study" }));
  writeFixtureFile(tmp, "studies/demo-study/tsconfig.json", JSON.stringify({ extends: "../../tsconfig.study.json" }));
  writeFixtureFile(
    tmp,
    "studies/demo-study/vite.config.ts",
    `import { createStudyConfig } from "../../scripts/study-vite.mjs";\nexport default createStudyConfig(import.meta.url, 5174);\n`,
  );
  writeFixtureFile(tmp, "studies/demo-study/index.html", `<!doctype html><html><body><div id="root"></div></body></html>\n`);
  writeFixtureFile(tmp, "studies/demo-study/src/StudyView.tsx", `export function StudyView() { return <div />; }\n`);
  writeFixtureFile(tmp, "studies/demo-study/src/StageView.tsx", `export function StageView() { const q = new URLSearchParams(window.location.search); return <div data-stage="fixture" data-q={q.get("state") ?? ""} />; }\n`);
  writeFixtureFile(tmp, "studies/demo-study/src/lib/machines.ts", `export function step(x: number) { return x + 1; }\n`);
  writeFixtureFile(
    tmp,
    "studies/demo-study/src/main.tsx",
    `import { mountStudy } from "@lightui/study-kit";\nimport { StageView } from "./StageView";\nimport { StudyView } from "./StudyView";\nmountStudy("demo-study", StudyView, StageView);\n`,
  );
  writeFixtureFile(
    tmp,
    "writing/notes/demo-note.md",
    `---\ntitle: 示例笔记\ndate: 2026-08-15\nrelated: demo-study\n---\n\n正文内容。\n`,
  );
  return tmp;
}

describe("工作区结构、课题契约、端口与公开面机械不变量守卫", () => {
  it("不变量：真实仓库零违规", () => {
    assert.deepEqual(collectWorkspaceInvariantErrors(repoRoot), []);
  });

  it("不变量：最小合法仓库夹具通过，各类结构与规则违规均被精确检出", () => {
    const tmp = createValidMinimalRepo();
    try {
      assert.deepEqual(collectWorkspaceInvariantErrors(tmp), []);

      // 注入各类违规：根目录 src/、.grok/、App.tsx、重复端口、错误包名/tsconfig、缺 mountStudy、缺导出、
      // 缺 data-stage="fixture"、邻域计数、capture-stage 缺项/孤立项、笔记违规、LightAgent 泄露、断链
      writeFixtureFile(tmp, "src/index.ts", "export {};\n");
      writeFixtureFile(tmp, ".grok/skills/bad/SKILL.md", "bad\n");
      writeFixtureFile(tmp, "studies/demo-study/src/App.tsx", "export function App() { return null; }\n");
      writeFixtureFile(tmp, "studies/demo-study/idea.md", "和另外 3 则研究不同。\n");
      writeFixtureFile(tmp, "studies/demo-study/package.json", JSON.stringify({ name: "wrong-name" }));
      writeFixtureFile(tmp, "studies/demo-study/tsconfig.json", JSON.stringify({ extends: "./other.json" }));
      writeFixtureFile(tmp, "studies/demo-study/src/main.tsx", "console.log('no mount');\n");
      writeFixtureFile(tmp, "studies/demo-study/src/StudyView.tsx", "export function Other() { return null; }\n");
      writeFixtureFile(tmp, "studies/demo-study/src/StageView.tsx", "export function OtherStage() { return <div />; }\n");

      // 新增一个重复端口且缺少 capture-stage 条目的课题
      writeFixtureFile(tmp, "studies/second-study/idea.md", "valid\n");
      writeFixtureFile(
        tmp,
        "studies/second-study/study.json",
        JSON.stringify({
          slug: "second-study",
          category: "craft",
          title: "二号",
          summary: "摘要",
          asks: "问题？",
          status: "active",
          created: "2026-08-15",
          updated: "2026-08-14",
          tags: ["BadCase"],
        }),
      );
      writeFixtureFile(tmp, "studies/second-study/package.json", JSON.stringify({ name: "@lightui/second-study" }));
      writeFixtureFile(tmp, "studies/second-study/tsconfig.json", JSON.stringify({ extends: "../../tsconfig.study.json" }));
      writeFixtureFile(
        tmp,
        "studies/second-study/vite.config.ts",
        `import { createStudyConfig } from "../../scripts/study-vite.mjs";\nexport default createStudyConfig(import.meta.url, 5174);\n`,
      );
      writeFixtureFile(tmp, "studies/second-study/index.html", "<html/>\n");
      writeFixtureFile(tmp, "studies/second-study/src/StudyView.tsx", "export const StudyView = () => null;\n");
      writeFixtureFile(tmp, "studies/second-study/src/StageView.tsx", `export const StageView = () => <div data-stage="fixture" />;\n`);
      writeFixtureFile(
        tmp,
        "studies/second-study/src/main.tsx",
        `import { mountStudy } from "@lightui/study-kit";\nimport { StageView } from "./StageView";\nimport { StudyView } from "./StudyView";\nmountStudy("second-study", StudyView, StageView);\n`,
      );

      // 沙盒不安全 iframe 违规
      writeFixtureFile(tmp, "studies/render-route/idea.md", "ok\n");
      writeFixtureFile(
        tmp,
        "studies/render-route/study.json",
        JSON.stringify({
          slug: "render-route",
          category: "feedback",
          title: "路由",
          summary: "摘要",
          asks: "问题？",
          status: "active",
          created: "2026-08-15",
          updated: "2026-08-15",
          tags: ["route"],
        }),
      );
      writeFixtureFile(tmp, "studies/render-route/package.json", JSON.stringify({ name: "@lightui/render-route" }));
      writeFixtureFile(tmp, "studies/render-route/tsconfig.json", JSON.stringify({ extends: "../../tsconfig.study.json" }));
      writeFixtureFile(
        tmp,
        "studies/render-route/vite.config.ts",
        `import { createStudyConfig } from "../../scripts/study-vite.mjs";\nexport default createStudyConfig(import.meta.url, 5175);\n`,
      );
      writeFixtureFile(tmp, "studies/render-route/index.html", "<html/>\n");
      writeFixtureFile(
        tmp,
        "studies/render-route/src/StudyView.tsx",
        `export function StudyView() { return <iframe sandbox="allow-scripts allow-same-origin" />; }\n`,
      );
      writeFixtureFile(tmp, "studies/render-route/src/StageView.tsx", `export function StageView() { const s = window.location.search; return <div data-stage="fixture" data-s={s} />; }\n`);
      writeFixtureFile(tmp, "studies/render-route/src/lib/machines.ts", `export const route = () => "ok";\n`);
      writeFixtureFile(
        tmp,
        "studies/render-route/src/main.tsx",
        `import { mountStudy } from "@lightui/study-kit";\nimport { StageView } from "./StageView";\nimport { StudyView } from "./StudyView";\nmountStudy("render-route", StudyView, StageView);\n`,
      );

      // 笔记违规 + README 泄露与断链 + Lab 导航违规
      writeFixtureFile(
        tmp,
        "writing/notes/demo-note.md",
        `---\ntitle: 示例\ndate: 2026-08-15\nupdated: 2026-08-15\nrelated: missing-slug\n---\n\n这是第一则研究。\n`,
      );
      writeFixtureFile(tmp, "README.md", "# LightUI\n\nLightAgent link [broken](docs/missing.md)\n");
      writeFixtureFile(tmp, "products/lab/src/components/Shell.tsx", `export function Shell() { return <a href="/s/demo/stage">Stage</a>; }\n`);

      const errors = collectWorkspaceInvariantErrors(tmp);
      const mustMatch = [
        "do not put app src/ at root",
        ".grok/",
        "do not add per-study App.tsx",
        "neighbor headcount census",
        'name must be "@lightui/demo-study"',
        'extends must be "../../tsconfig.study.json"',
        "mountStudy",
        "must export StudyView",
        "must export StageView",
        "must read stage query params",
        "at least one pure (non-React) .ts logic module",
        'data-stage="fixture"',
        "duplicate port 5174",
        "updated (2026-08-14) must not precede created",
        "lowercase strings",
        'missing SHOTS or QUERY_SHOTS entry for study "second-study"',
        "allow-same-origin",
        "omit frontmatter updated when it matches date",
        'unknown study "missing-slug"',
        "do not number studies ordinally",
        "LightAgent",
        'broken relative link "docs/missing.md"',
        "/s/<slug>/stage",
      ];
      for (const expected of mustMatch) {
        assert.ok(
          errors.some((err) => err.includes(expected)),
          `应检出 "${expected}"，实际错误：\n${errors.join("\n")}`,
        );
      }
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
