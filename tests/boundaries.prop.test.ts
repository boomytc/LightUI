import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  checkBoundaries,
  checkStudyStyles,
  checkWorkspace,
  type SourceFile,
} from "../products/genui/src/boundaries";
import { arb, assertProperty } from "./pbt";

describe("依赖边界与跨课题 CSS 隔离属性测试 (9488c14 / e39b193 / 4b42b28)", () => {
  it("不变量：各 zone 依赖方向单向隔离，@lightui/study-kit 仅允许公开入口且双向隔离", () => {
    assertProperty(arb.tuple(arb.ident(2, 10), arb.ident(2, 10)), ([slugA, slugB]) => {
      if (slugA === slugB) return;
      const badFiles: SourceFile[] = [
        // genui 不能依赖 studies / lab / study-kit
        { path: "products/genui/src/a.ts", source: `import "@lightui/${slugA}";` },
        { path: "products/genui/src/b.ts", source: `import "../../lab/src/App";` },
        { path: "products/genui/src/c.ts", source: `import "@lightui/study-kit";` },
        // study 不能跨 study、不能依赖 lab、不能深引 genui 或 study-kit、不能 import contract
        { path: `studies/${slugA}/src/x.ts`, source: `import "../../${slugB}/src/StudyView";` },
        { path: `studies/${slugA}/src/y.ts`, source: `import "../../../products/lab/src/lib/nav";` },
        { path: `studies/${slugA}/src/z.ts`, source: `import "@lightui/genui/src/sandbox";` },
        { path: `studies/${slugA}/src/k.ts`, source: `import "../../../shared/study-kit/locale";` },
        { path: `studies/${slugA}/src/m.ts`, source: `import "../../../products/genui/contract/v0/sandbox.json";` },
        // study-kit 不能反向依赖 studies 或 lab
        { path: "shared/study-kit/bad.ts", source: `import "../../studies/${slugA}/src/StudyView";` },
      ];

      const violations = checkBoundaries(badFiles);
      assert.equal(violations.length, badFiles.length);
      const genuiStudyKitViolation = violations.find((v) => v.path === "products/genui/src/c.ts");
      assert.ok(genuiStudyKitViolation?.reason.includes("shared/study-kit"));

      const goodFiles: SourceFile[] = [
        { path: `studies/${slugA}/src/ok.ts`, source: `import { cn } from "@lightui/study-kit"; import { Text } from "@lightui/genui";` },
        { path: "products/lab/src/ok.ts", source: `import { useLocale } from "@lightui/study-kit"; import { registry } from "@lightui/genui"; import { x } from "@/lib/nav";` },
      ];
      assert.deepEqual(checkBoundaries(goodFiles), []);
    });
  });

  it("不变量：study 禁用 @/ 别名且纯逻辑模块禁止导入 react/react-dom，hook 模块不受误伤", () => {
    assertProperty(arb.ident(2, 10), (slug) => {
      const bad: SourceFile[] = [
        { path: `studies/${slug}/src/StudyView.tsx`, source: `import { x } from "@/lib/machines";` },
        { path: `studies/${slug}/src/lib/machines.ts`, source: `import { useState } from "react";` },
        { path: `studies/${slug}/src/lib/geometry.ts`, source: `import { createPortal } from "react-dom";` },
        { path: `studies/${slug}/src/lib/morph-machine.ts`, source: `import React from "react";` },
        { path: `studies/${slug}/src/lib/bm25/score.ts`, source: `import { useMemo } from "react";` },
        { path: `studies/${slug}/src/lib/core/plan.ts`, source: `import { flushSync } from "react-dom";` },
      ];
      const violations = checkBoundaries(bad);
      assert.equal(violations.length, bad.length);
      assert.ok(violations[0]!.reason.includes("@/"));
      assert.ok(violations.slice(1).every((v) => v.reason.includes("react")));

      const good: SourceFile[] = [
        { path: `studies/${slug}/src/StudyView.tsx`, source: `import { x } from "./lib/machines";` },
        { path: `studies/${slug}/src/lib/use-state.ts`, source: `import { useState } from "react";` },
        { path: `studies/${slug}/src/lib/machines.ts`, source: `export const step = (x: number) => x + 1;` },
      ];
      assert.deepEqual(checkBoundaries(good), []);
    });
  });

  it("不变量：跨课题带引号 @keyframes 与复合选择器顺序置换 (.a.b vs .b.a) 必被检出", () => {
    assertProperty(
      arb.tuple3(arb.ident(2, 8), arb.ident(2, 8), arb.ident(2, 8)),
      ([clsA, clsB, anim]) => {
        if (clsA === clsB || clsA === "dark" || clsB === "dark") return;
        const files: SourceFile[] = [
          { path: "studies/alpha/src/StudyView.tsx", source: `import "./a.css";` },
          { path: "studies/beta/src/StudyView.tsx", source: `import "./b.css";` },
          {
            path: "studies/alpha/src/a.css",
            source: `@keyframes "${anim}" { from { opacity: 0; } to { opacity: 1; } }\n.${clsA}.${clsB} { color: red; }`,
          },
          {
            path: "studies/beta/src/b.css",
            source: `@keyframes ${anim} { from { opacity: 0; } to { opacity: 1; } }\n.${clsB}.${clsA} { color: blue; }`,
          },
        ];

        const violations = checkStudyStyles(files);
        assert.ok(
          violations.some((v) => v.specifier === `@keyframes ${anim}`),
          `应检出带引号 @keyframes 冲突: ${anim}`,
        );
        const sortedCompound = `.${[clsA, clsB].sort().join(".")}`;
        assert.ok(
          violations.some((v) => v.specifier === sortedCompound),
          `应检出复合选择器置换冲突: ${sortedCompound}`,
        );
      },
    );
  });

  it("不变量：:is()/:where() 紧贴后缀、非前导写法及引号外 CSS 转义均不漏报跨课题冲突", () => {
    assertProperty(arb.tuple3(arb.ident(2, 8), arb.ident(2, 8), arb.ident(2, 8)), ([foo, bar, baz]) => {
      if (
        foo === bar ||
        foo === baz ||
        bar === baz ||
        foo === "dark" ||
        bar === "dark" ||
        baz === "dark"
      ) {
        return;
      }

      // 1. :is(.foo, .dark) .bar 后代写法
      const descendantFiles: SourceFile[] = [
        { path: "studies/alpha/src/StudyView.tsx", source: `import "./a.css";` },
        { path: "studies/beta/src/StudyView.tsx", source: `import "./b.css";` },
        { path: "studies/alpha/src/a.css", source: `:is(.${foo}, .dark) .${bar} { opacity: 1; }` },
        { path: "studies/beta/src/b.css", source: `.${bar} { opacity: 0.5; }` },
      ];
      assert.ok(
        checkStudyStyles(descendantFiles).some((v) => v.specifier === `.${bar}`),
        `应检出 :is(..., .dark) .${bar} 冲突`,
      );

      // 2. :is(.foo, .dark).bar 紧贴后缀写法
      const attachedFiles: SourceFile[] = [
        { path: "studies/alpha/src/StudyView.tsx", source: `import "./a.css";` },
        { path: "studies/beta/src/StudyView.tsx", source: `import "./b.css";` },
        { path: "studies/alpha/src/a.css", source: `:is(.${foo}, .dark).${bar} { opacity: 1; }` },
        { path: "studies/beta/src/b.css", source: `.${bar} { opacity: 0.5; }` },
      ];
      assert.ok(
        checkStudyStyles(attachedFiles).some((v) => v.specifier === `.${bar}`),
        `应检出 :is(..., .dark).${bar} 紧贴后缀冲突`,
      );

      // 3. div:is(.bar, .baz) 与 .dark:where(.baz) 非前导写法
      const nonLeadingFiles: SourceFile[] = [
        { path: "studies/alpha/src/StudyView.tsx", source: `import "./a.css";` },
        { path: "studies/beta/src/StudyView.tsx", source: `import "./b.css";` },
        {
          path: "studies/alpha/src/a.css",
          source: `div:is(.${bar}, .${baz}) { opacity: 1; }\n.dark:where(.${foo}) { opacity: 1; }`,
        },
        {
          path: "studies/beta/src/b.css",
          source: `.${bar} { opacity: 0.5; }\n.${baz} { opacity: 0.5; }\n.${foo} { opacity: 0.5; }`,
        },
      ];
      const nonLeadingViolations = checkStudyStyles(nonLeadingFiles);
      assert.ok(nonLeadingViolations.some((v) => v.specifier === `.${bar}`));
      assert.ok(nonLeadingViolations.some((v) => v.specifier === `.${baz}`));
      assert.ok(nonLeadingViolations.some((v) => v.specifier === `.${foo}`));

      // 4. 引号外反斜杠转义（\"、\(、\{ 及注释混合）不吞掉后续冲突
      const escapedFiles: SourceFile[] = [
        { path: "studies/alpha/src/StudyView.tsx", source: `import "./a.css";` },
        { path: "studies/beta/src/StudyView.tsx", source: `import "./b.css";` },
        {
          path: "studies/alpha/src/a.css",
          source: `.esc\\"q { color: red; }\n.esc\\(p { color: red; }\n.esc\\{b { color: red; }\n.esc\\"c /* comment */ .${bar} { color: red; }`,
        },
        { path: "studies/beta/src/b.css", source: `.${bar} { color: blue; }` },
      ];
      assert.ok(
        checkStudyStyles(escapedFiles).some((v) => v.specifier === `.${bar}`),
        `引号外反斜杠转义后的 .${bar} 冲突不得被吞掉`,
      );
    });
  });

  it("不变量：作用域状态修饰符 (.alpha.is-on vs .beta.is-on) 不误报，且单遍 checkWorkspace 与双遍结果等价", () => {
    assertProperty(arb.tuple(arb.ident(2, 8), arb.ident(2, 8)), ([a, b]) => {
      if (a === b || a === "dark" || b === "dark" || a.startsWith("is-") || b.startsWith("is-")) return;
      const files: SourceFile[] = [
        { path: "studies/alpha/src/styles.css", source: `/* ok */\n@import "../../../design/base.css";` },
        { path: "studies/alpha/src/StudyView.tsx", source: `import "./a.css";` },
        { path: "studies/alpha/src/a.css", source: `.${a}.is-on { opacity: 1; }` },
        { path: "studies/beta/src/styles.css", source: `.forbidden { color: red; }` },
        { path: "studies/beta/src/StudyView.tsx", source: `import "./b.css";` },
        { path: "studies/beta/src/b.css", source: `.${b}.is-on { opacity: 0.5; }` },
      ];
      const combined = checkWorkspace(files);
      const separate = [...checkBoundaries(files), ...checkStudyStyles(files)];
      assert.deepEqual(combined, separate);
      // 仅应报 beta/src/styles.css 非 @import 规则，不应误报 .is-on
      assert.equal(combined.length, 1);
      assert.equal(combined[0]!.path, "studies/beta/src/styles.css");
    });
  });
});
