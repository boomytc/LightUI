import { execFileSync } from "node:child_process";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { register } from "tsx/esm/api";

const unregister = register();
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const { checkBoundaries, checkStudyStyles, checkWorkspace } = await import(
  "../products/genui/src/boundaries.ts"
);
const { readWorkspaceSources } = await import("../products/genui/src/read-sources.ts");
const { createJsonObjectStream, readClosedJsonObject } = await import(
  "../products/genui/src/render-route.ts"
);
const { afterEdges, lineageOf } = await import("../products/lab/src/lib/graph.ts");
const { parseMarkdown, parseMathTokens } = await import(
  "../products/lab/src/lib/markdown-parser.ts"
);

function measure(fn, iterations = 1, warmup = 1) {
  for (let i = 0; i < warmup; i += 1) fn();
  const start = performance.now();
  for (let i = 0; i < iterations; i += 1) fn();
  return (performance.now() - start) / iterations;
}

function fmtSpeedup(beforeMs, afterMs) {
  if (afterMs <= 0) return "∞×";
  return `${(beforeMs / afterMs).toFixed(1)}×`;
}

// 1. 工具链：当前机器冷全量并行 vs 温增量缓存实测（历史优化前单机串行 tsc 基线：49,860ms，仅作参考）
const coldTypecheckMs = measure(
  () => {
    execFileSync(process.execPath, [path.join(repoRoot, "scripts/typecheck.mjs"), "--no-cache"], {
      cwd: repoRoot,
      stdio: "pipe",
    });
  },
  1,
  0,
);
const warmTypecheckMs = measure(
  () => {
    execFileSync(process.execPath, [path.join(repoRoot, "scripts/typecheck.mjs")], {
      cwd: repoRoot,
      stdio: "pipe",
    });
  },
  3,
  1,
);

// 2. 静态检查：check-contract 扫描范围（全仓 1,100+ 文件 vs 仅 products/genui）
//    & check-boundaries（双遍 AST vs 单遍缓存）
const fullReadMs = measure(() => readWorkspaceSources(repoRoot), 3, 1);
const genuiReadMs = measure(() => readWorkspaceSources(repoRoot, ["products/genui"]), 20, 2);

const allSources = readWorkspaceSources(repoRoot);
const doublePassBoundaryMs = measure(
  () => {
    checkBoundaries(allSources);
    checkStudyStyles(allSources);
  },
  3,
  1,
);
const singlePassBoundaryMs = measure(
  () => {
    checkWorkspace(allSources);
  },
  3,
  1,
);

// 3. GenUI 流式解析：O(N^2) 逐块全量重扫 vs O(N) createJsonObjectStream（64KB JSON / 16B 分块）
const bigPayload = JSON.stringify({
  surface: "native",
  component: "Text",
  props: {
    content: Array.from({ length: 1800 }, (_, i) => `segment-${i}-{"escaped":\\"val\\"}`).join(" "),
  },
});
const chunks = [];
for (let i = 0; i < bigPayload.length; i += 16) {
  chunks.push(bigPayload.slice(i, i + 16));
}
const quadraticStreamMs = measure(
  () => {
    let acc = "";
    for (const c of chunks) {
      acc += c;
      readClosedJsonObject(acc);
    }
  },
  1,
  1,
);
const linearStreamMs = measure(
  () => {
    const stream = createJsonObjectStream();
    for (const c of chunks) stream.push(c);
  },
  10,
  2,
);

// 4. Lab 知识图谱：O(V * E) 全边线性扫描基线 vs O(V + E) 邻接表 lineageOf（500 节点 / 5000 边 DAG）
const N = 500;
const dagStudies = Array.from({ length: N }, (_, i) => {
  const links = [];
  for (let step = 1; step <= 10 && i + step < N; step += 1) {
    links.push({ slug: `n${String(i + step).padStart(4, "0")}`, rel: "after" });
  }
  return {
    slug: `n${String(i).padStart(4, "0")}`,
    category: "craft",
    title: `Node ${i}`,
    summary: `Summary ${i}`,
    asks: `Ask ${i}`,
    status: "active",
    tags: [],
    links,
  };
});

/** 复现优化前 O(V * E) 的 Kahn + BFS 线性扫边基线用于直接对比 */
function legacyLineageOf(slug, studies) {
  const edges1 = afterEdges(studies);
  const edges2 = afterEdges(studies);
  const connected = new Set(studies.map((s) => s.slug));
  const indeg = new Map([...connected].map((s) => [s, 0]));
  for (const e of edges2) indeg.set(e.to, (indeg.get(e.to) ?? 0) + 1);
  const ready = [...connected].filter((s) => indeg.get(s) === 0).sort();
  const layers = [];
  while (ready.length) {
    const level = ready.splice(0, ready.length);
    layers.push(level);
    for (const s of level) {
      for (const e of edges2) {
        if (e.from !== s) continue;
        const next = indeg.get(e.to) - 1;
        indeg.set(e.to, next);
        if (next === 0) ready.push(e.to);
      }
    }
    ready.sort();
  }
  const directBefore = edges1.filter((e) => e.to === slug).map((e) => e.from);
  const directAfter = edges1.filter((e) => e.from === slug).map((e) => e.to);
  const anc = new Set();
  const aq = [...directBefore];
  while (aq.length) {
    const cur = aq.shift();
    if (!anc.has(cur)) {
      anc.add(cur);
      for (const e of edges1) if (e.to === cur && !anc.has(e.from)) aq.push(e.from);
    }
  }
  const desc = new Set();
  const dq = [...directAfter];
  while (dq.length) {
    const cur = dq.shift();
    if (!desc.has(cur)) {
      desc.add(cur);
      for (const e of edges1) if (e.from === cur && !desc.has(e.to)) dq.push(e.to);
    }
  }
  return { anc, desc, layers };
}

const legacyGraphMs = measure(() => legacyLineageOf("n0250", dagStudies), 3, 1);
const fastGraphMs = measure(() => lineageOf("n0250", dagStudies), 10, 2);

// 5. Lab Markdown 数学公式同口径解析：旧版逐字符 expr.slice(i) 完整递归 vs 新版零正则 charCode 游标
const longMath = Array.from(
  { length: 1500 },
  (_, i) => `\\frac{alpha_${i} + 12.5}{\\sqrt{beta_${i}}} \\le \\Delta`,
).join(" + ");

function legacyReadBraced(src, start) {
  let i = start;
  while (i < src.length && src[i] === " ") i += 1;
  if (src[i] === "{") {
    let depth = 1;
    let j = i + 1;
    while (j < src.length && depth > 0) {
      if (src[j] === "\\" && j + 1 < src.length) { j += 2; continue; }
      if (src[j] === "{") depth += 1;
      else if (src[j] === "}") depth -= 1;
      j += 1;
    }
    return { content: src.slice(i + 1, Math.max(i + 1, j - 1)), next: j };
  }
  if (src[i] === "\\") {
    const m = /^\\([A-Za-z]+|.)/.exec(src.slice(i));
    if (m) return { content: m[0], next: i + m[0].length };
  }
  return { content: src[i] ?? "", next: Math.min(src.length, i + 1) };
}

function legacyParseMath(expr) {
  const nodes = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (ch === " " || ch === "\t" || ch === "\n") { i += 1; continue; }
    if (ch === "^" || ch === "_") {
      const arg = legacyReadBraced(expr, i + 1);
      i = arg.next;
      nodes.push({ kind: ch === "^" ? "sup" : "sub", children: legacyParseMath(arg.content) });
      continue;
    }
    if (ch === "\\") {
      const m = /^\\([A-Za-z]+|.)/.exec(expr.slice(i));
      const cmd = m?.[1] ?? "";
      i += m ? m[0].length : 1;
      if (cmd === "frac") {
        const num = legacyReadBraced(expr, i);
        const den = legacyReadBraced(expr, num.next);
        i = den.next;
        nodes.push({ kind: "frac", num: legacyParseMath(num.content), den: legacyParseMath(den.content) });
        continue;
      }
      if (cmd === "sqrt") {
        const arg = legacyReadBraced(expr, i);
        i = arg.next;
        nodes.push({ kind: "sqrt", children: legacyParseMath(arg.content) });
        continue;
      }
      nodes.push({ kind: "text", value: cmd });
      continue;
    }
    const nm = /^\d+(?:\.\d+)?/.exec(expr.slice(i));
    if (nm) { nodes.push({ kind: "num", value: nm[0] }); i += nm[0].length; continue; }
    const wm = /^[A-Za-z]+/.exec(expr.slice(i));
    if (wm) { nodes.push({ kind: "var", value: wm[0] }); i += wm[0].length; continue; }
    nodes.push({ kind: "text", value: ch });
    i += 1;
  }
  return nodes;
}

const legacyMathMs = measure(() => legacyParseMath(longMath), 5, 1);
const fastMathMs = measure(() => parseMathTokens(longMath), 5, 1);

// 6. 大文档 Markdown 单次完整解析绝对延迟（200 节含行内加粗、数学公式、链接与列表）
const bigMd = Array.from(
  { length: 200 },
  (_, i) => `## Section ${i}\n\nParagraph with **bold** and $x_${i} + \\alpha$ and [link](/s/demo).\n\n- **Key ${i}**: value ${i}\n`,
).join("\n");
const singleMdParseMs = measure(() => parseMarkdown(bigMd), 10, 2);

unregister();

const rows = [
  ["工作区 typecheck（本机冷全量并行 vs 温增量缓存）", coldTypecheckMs, warmTypecheckMs],
  ["check-contract 磁盘扫描（全仓 vs 仅 products/genui）", fullReadMs, genuiReadMs],
  ["check-boundaries AST 检查（双遍 vs 单遍合并）", doublePassBoundaryMs, singlePassBoundaryMs],
  [`GenUI 流式 JSON（${(bigPayload.length / 1024).toFixed(1)}KB / 16B 分块）`, quadraticStreamMs, linearStreamMs],
  ["Lab 图谱 lineageOf（500 节点 / 5000 边 DAG）", legacyGraphMs, fastGraphMs],
  ["Lab 数学公式完整解析（slice(i) vs charCode 游标）", legacyMathMs, fastMathMs],
];

console.log("\nLightUI 性能基准对比（同机实测，含 JIT 预热）");
console.log("=".repeat(86));
for (const [label, before, after] of rows) {
  console.log(
    `${label.padEnd(48)} | 基线: ${before.toFixed(2).padStart(9)}ms | 现实现: ${after.toFixed(2).padStart(8)}ms | 加速: ${fmtSpeedup(before, after)}`,
  );
}
console.log("-".repeat(86));
console.log(
  `${"Lab Markdown 大文档单次解析（200 节，无模拟循环）".padEnd(48)} | 平均延迟: ${singleMdParseMs.toFixed(2).padStart(7)}ms (${(bigMd.length / 1024).toFixed(1)}KB)`,
);
console.log(
  `口径说明：typecheck 对比为当前机器冷全量并行 (${coldTypecheckMs.toFixed(0)}ms) 与温增量缓存 (${warmTypecheckMs.toFixed(0)}ms) 实测；历史串行 tsc 基线仅供参考，不参与跨机加速比计算。`,
);
console.log("=".repeat(86));
