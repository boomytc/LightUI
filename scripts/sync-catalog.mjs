import { existsSync } from "node:fs";
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const studiesDir = path.join(root, "studies");
const catalogFile = path.join(root, "docs/catalog.md");
const readmeFile = path.join(root, "README.md");
const check = process.argv.includes("--check");

const CATEGORIES = [
  { id: "pointer", nameZh: "指针与手势", nameEn: "Pointer & Gesture" },
  { id: "layout", nameZh: "结构与导览", nameEn: "Layout & Navigation" },
  { id: "controls", nameZh: "表单与控件", nameEn: "Controls & Forms" },
  { id: "feedback", nameZh: "反馈与打断", nameEn: "Feedback & Interruption" },
  { id: "craft", nameZh: "工程与几何", nameEn: "Craft & Geometry" },
];
const VALID_CATEGORIES = new Set(CATEGORIES.map((c) => c.id));
const VALID_STATUS = new Set(["active", "draft", "retired"]);
const VALID_VIEWPORTS = new Set(["mobile"]);
const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** 校验真实公历 YYYY-MM-DD 日期（含闰年与各月天数），非法日期返回 undefined。 */
function parseDay(value) {
  if (typeof value !== "string") return undefined;
  const match = DAY_RE.exec(value);
  if (!match) return undefined;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return undefined;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return undefined;
  }
  return value;
}

function compareText(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

function fail(message) {
  console.error(message);
  process.exitCode = 1;
}

function normalizeEol(value) {
  return String(value).replace(/\r\n/g, "\n");
}

function cell(value) {
  return String(value ?? "")
    .replace(/\r?\n/g, " ")
    .replace(/\|/g, "\\|");
}

function trimOuterNewlines(value) {
  return String(value).replace(/^\n+/, "").replace(/\n+$/, "");
}

function replaceMarker(source, name, body) {
  const start = `<!-- catalog:${name} -->`;
  const end = `<!-- /catalog:${name} -->`;
  const startAt = source.indexOf(start);
  const endAt = source.indexOf(end, startAt + start.length);
  if (startAt === -1 || endAt === -1) {
    fail(`missing README marker <!-- catalog:${name} --> … <!-- /catalog:${name} -->`);
    return null;
  }
  if (source.indexOf(start, startAt + start.length) !== -1) {
    fail(`duplicate README marker catalog:${name}`);
    return null;
  }
  const lineStart = source.lastIndexOf("\n", endAt - 1) + 1;
  const prefix = source.slice(lineStart, endAt);
  const indent = /^[ \t]*$/.test(prefix) ? prefix : "";
  return (
    source.slice(0, startAt + start.length) +
    "\n" +
    trimOuterNewlines(body) +
    "\n" +
    indent +
    source.slice(endAt)
  );
}

function firstDiff(actual, expected) {
  const a = actual.split("\n");
  const b = expected.split("\n");
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) {
    if (a[i] !== b[i]) {
      const clip = (line) => {
        if (line === undefined) return "(missing)";
        if (line.length === 0) return "(blank)";
        return line.slice(0, 180);
      };
      return `line ${i + 1}\n  have: ${clip(a[i])}\n  want: ${clip(b[i])}`;
    }
  }
  return "contents differ";
}

const slugs = (await readdir(studiesDir, { withFileTypes: true }))
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort(compareText);

const rows = [];
const seenSlugs = new Set();
for (const slug of slugs) {
  const file = path.join(studiesDir, slug, "study.json");
  const raw = await readFile(file, "utf8").catch(() => null);
  if (!raw) {
    fail(`missing study.json: ${slug}`);
    continue;
  }
  let meta;
  try {
    meta = JSON.parse(raw);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    fail(`invalid JSON in studies/${slug}/study.json: ${message}`);
    continue;
  }
  let validForGraph = true;
  if (meta.slug !== slug) {
    fail(`slug mismatch: folder=${slug} study.json=${meta.slug}`);
    validForGraph = false;
  } else if (seenSlugs.has(meta.slug)) {
    fail(`duplicate slug: ${meta.slug}`);
    validForGraph = false;
  }
  if (!parseDay(meta.created) || !parseDay(meta.updated)) {
    fail(`missing or invalid created/updated (YYYY-MM-DD): ${slug}`);
  }
  if (!VALID_CATEGORIES.has(meta.category)) {
    fail(`invalid or missing category: ${slug} -> ${meta.category ?? "(missing)"}`);
  }
  if (!VALID_STATUS.has(meta.status)) {
    fail(`invalid or missing status: ${slug} -> ${meta.status ?? "(missing)"}`);
  }
  if (meta.viewport !== undefined && !VALID_VIEWPORTS.has(meta.viewport)) {
    fail(`invalid viewport: ${slug} -> ${String(meta.viewport)}`);
  }
  if (validForGraph) {
    seenSlugs.add(meta.slug);
    rows.push(meta);
  }
}

const known = new Set(rows.map((m) => m.slug));
const outEdges = new Map(rows.map((m) => [m.slug, []]));
const inDegree = new Map(rows.map((m) => [m.slug, 0]));
for (const m of rows) {
  const seenEdges = new Set();
  for (const link of Array.isArray(m.links) ? m.links : []) {
    if (!link || typeof link !== "object" || typeof link.slug !== "string" || link.slug.trim().length === 0) {
      fail(`malformed link missing slug on ${m.slug}`);
      continue;
    }
    if (link.slug === m.slug) {
      fail(`self link on ${m.slug}`);
    }
    if (!known.has(link.slug)) {
      fail(`broken link: ${m.slug} -> ${link.slug}`);
    }
    if (link.rel !== "after" && link.rel !== "contrast") {
      fail(`missing or bad rel on ${m.slug} -> ${link.slug}: ${link.rel ?? "(missing)"}`);
    }
    const edgeKey = `${link.rel}:${link.slug}`;
    if (seenEdges.has(edgeKey)) {
      fail(`duplicate link on ${m.slug}: ${link.rel} -> ${link.slug}`);
    }
    seenEdges.add(edgeKey);
    if (link.rel === "after" && known.has(link.slug) && link.slug !== m.slug) {
      outEdges.get(m.slug).push(link.slug);
      inDegree.set(link.slug, inDegree.get(link.slug) + 1);
    }
  }
}

// 校验 after 决策图满足有向无环（DAG）不变量
const queue = [...inDegree.entries()].filter(([, deg]) => deg === 0).map(([slug]) => slug);
let visitedCount = 0;
for (let head = 0; head < queue.length; head += 1) {
  const curr = queue[head];
  visitedCount += 1;
  for (const next of outEdges.get(curr) ?? []) {
    const deg = inDegree.get(next) - 1;
    inDegree.set(next, deg);
    if (deg === 0) queue.push(next);
  }
}
if (visitedCount !== rows.length) {
  const cycleNodes = [...inDegree.entries()]
    .filter(([, deg]) => deg > 0)
    .map(([slug]) => slug)
    .sort(compareText);
  fail(`after graph contains a cycle involving: ${cycleNodes.join(", ")}`);
}

if (process.exitCode) process.exit(process.exitCode);

rows.sort((a, b) => {
  const rank = { active: 0, draft: 1, retired: 2 };
  const byStatus = (rank[a.status] ?? 9) - (rank[b.status] ?? 9);
  if (byStatus !== 0) return byStatus;
  const byUpdated = compareText(String(b.updated ?? ""), String(a.updated ?? ""));
  if (byUpdated !== 0) return byUpdated;
  const byCreated = compareText(String(b.created ?? ""), String(a.created ?? ""));
  if (byCreated !== 0) return byCreated;
  return compareText(String(a.slug), String(b.slug));
});

const table = [
  "| Slug | Category | Idea | Status | Created | Updated |",
  "| --- | --- | --- | --- | --- | --- |",
  ...rows.map((m) => {
    const idea = cell(m.summary);
    return `| [${m.slug}](../studies/${m.slug}/) | ${m.category} | ${idea} | ${m.status} | ${m.created} | ${m.updated} |`;
  }),
].join("\n");

const questions = rows
  .filter((m) => m.asks)
  .map((m) => `- **${m.title}** (\`${m.slug}\`) — ${m.asks}`)
  .join("\n");

const edges = [];
for (const m of rows) {
  for (const link of Array.isArray(m.links) ? m.links : []) {
    if (!link?.slug || !link.rel) continue;
    const when = link.when ? ` — ${link.when}` : "";
    edges.push(`- \`${m.slug}\` ${link.rel} \`${link.slug}\`${when}`);
  }
}

const catalog = `# Study Catalog

Generated from \`studies/*/study.json\`. Edit the JSON, then run \`make catalog\`.
\`make catalog-check\` fails when this file or the README catalog markers drift.

The lab at \`products/lab\` discovers the same files with \`import.meta.glob\`.
Category chips read \`category\` on each study. Do not keep a second registry.

${table}

## Questions

Each study answers one question (\`asks\`). Edges live on the study as \`links\`.

${questions || "_No questions yet._"}

## Edges

${edges.join("\n") || "_No edges yet._"}

## How to read a row

- **Category** is \`pointer\` | \`layout\` | \`controls\` | \`feedback\` | \`craft\`.
- **Idea** is the transferable rule, not the demo skin.
- **Updated** is the day to bump when the study changes. The lab sorts by it.
- Do not keep a neighbor census in \`idea.md\`. The graph is \`asks\` + \`links\`.
`;

const total = rows.length;
const active = rows.filter((m) => m.status === "active").length;
const draft = rows.filter((m) => m.status === "draft").length;
const retired = rows.filter((m) => m.status === "retired").length;
const statusParts = [`${active}_Active`];
if (draft > 0) statusParts.push(`${draft}_Draft`);
if (retired > 0) statusParts.push(`${retired}_Retired`);
const badgeLabel =
  active === total ? `${total}_Active` : `${total}_(${statusParts.join("_%C2%B7_")})`;

const badge = `  <a href="docs/catalog.md"><img src="https://img.shields.io/badge/Studies-${badgeLabel}-10B981?style=flat-square" alt="Studies" /></a>`;

const byCategory = new Map(CATEGORIES.map((c) => [c.id, []]));
for (const row of [...rows].sort((a, b) => compareText(String(a.slug), String(b.slug)))) {
  byCategory.get(row.category)?.push(row);
}

const featuredSections = CATEGORIES.filter((c) => byCategory.get(c.id).length > 0).map((c) => {
  const lines = [
    `| 课题 (Study) | 核心规则 |`,
    `| :--- | :--- |`,
    ...byCategory.get(c.id).map((m) => `| **[${m.slug}](studies/${m.slug}/)** ${cell(m.title)} | ${cell(m.summary)} |`),
  ];
  return `### ${c.nameZh} (${c.nameEn})\n\n${lines.join("\n")}`;
});

const breakdown =
  active === total
    ? ""
    : `（${active} 个 Active${draft > 0 ? `，${draft} 个 Draft` : ""}${retired > 0 ? `，${retired} 个 Retired` : ""}）`;

const featured = [
  `LightUI 目前收录了 **${total} 个经过深思与实战检验的交互课题**${breakdown}（完整列表见 [docs/catalog.md](docs/catalog.md)）：`,
  "",
  "下表按每个 `study.json` 的 `category` 与 `summary` 生成。改课题后运行 `make catalog`，不要手改表。",
  "",
  featuredSections.join("\n\n"),
].join("\n");

const DOC_DESCRIPTIONS = {
  "catalog.md": "由 study.json 自动汇总生成的完整索引",
  "conventions.md": "如何新增 Study 与设计规范",
  "protocol-v0.md": "GenUI v0 协议说明（呈现路由与沙盒桥）",
  "study-contract.md": "Study 契约接口定义",
  "writing.md": "设计笔记写作约定",
};

const existingDocs = (await readdir(path.join(root, "docs"), { withFileTypes: true }).catch(() => []))
  .filter((d) => d.isFile() && d.name.endsWith(".md"))
  .map((d) => d.name)
  .sort(compareText);
const docsTreeLines = existingDocs.map((name, idx) => {
  const branch = idx === existingDocs.length - 1 ? "└──" : "├──";
  const desc = DOC_DESCRIPTIONS[name] ?? "项目文档";
  return `│   ${branch} ${name.padEnd(20)}  #   ${desc}`;
});

const hasSkills =
  existsSync(path.join(root, "skills")) &&
  (await readdir(path.join(root, "skills"), { withFileTypes: true }).catch(() => [])).some(
    (d) => d.isDirectory() || d.isFile(),
  );

const treeLines = [
  "```",
  "LightUI/",
  "├── design/                   # 🎨 设计代币源：色板、字体、圆角（tokens.css, base.css）",
  "├── docs/                     # 📚 索引与项目文档",
  ...docsTreeLines,
  "├── products/                 # 📦 产品目录",
  "│   ├── lab/                  #   🔬 Lab 综合站点（首页 / 作品列表 / 知识图谱 / 思考笔记）",
  "│   └── genui/                #   🧩 生成式 UI 组件、注册表与 v0 契约",
  "├── shared/                   # 🧰 跨课题与 Lab 共享原语",
  "│   └── study-kit/            #   课题独立运行壳层、语种、动效降级与类名工具",
  `├── studies/                  # 🧪 ${total} 个独立的交互研究课题目录`,
  "│   ├── intent-cascade/",
  "│   ├── path-morph/",
  "│   ├── confirm-taxonomy/",
  "│   └── ...",
  "├── tests/                    # ✅ 属性测试与不变量回归套件",
  "├── writing/                  # ✍️ 公开设计与交互工程笔记（中英双语）",
  ...(hasSkills ? ["├── skills/                   # 🤖 仓库 Agent 规范与工作流技能"] : []),
  "├── scripts/                  # 🛠️ 自动化同步、校验、基准与清理脚本",
  "│   ├── sync-catalog.mjs      #   自动扫描 study.json 并生成 catalog.md 与 README 标记块",
  "│   ├── check-workspace-invariants.mjs #   工作区结构、课题契约、端口与笔记不变量守卫",
  "│   ├── typecheck.mjs         #   全工作区并行增量类型检查与守卫入口",
  "│   ├── study-vite.mjs        #   独立课题共享 Vite 配置工厂",
  "│   ├── bench.mjs             #   工具链与运行时热路径性能基准",
  "│   ├── capture-stage.py      #   自动化 Playwright 舞台静帧导出",
  "│   └── clean.mjs             #   跨平台清理构建缓存与系统残留文件",
  "├── package.json              # 根目录 npm workspace 编排配置",
  "└── Makefile                  # 统一工作流命令入口",
  "```",
];
const tree = treeLines.join("\n");

const readmeRaw = normalizeEol(await readFile(readmeFile, "utf8"));
let readme = readmeRaw;
for (const [name, body] of [
  ["badge", badge],
  ["featured", featured],
  ["tree", tree],
]) {
  const next = replaceMarker(readme, name, body);
  if (!next) process.exit(process.exitCode || 1);
  readme = next;
}

if (check) {
  const existingCatalog = normalizeEol(await readFile(catalogFile, "utf8").catch(() => ""));
  let stale = false;
  if (existingCatalog !== catalog) {
    stale = true;
    console.error(`docs/catalog.md is out of date\n${firstDiff(existingCatalog, catalog)}`);
  }
  if (readme !== readmeRaw) {
    stale = true;
    console.error(`README.md catalog markers are out of date\n${firstDiff(readmeRaw, readme)}`);
  }
  if (stale) {
    console.error("Run make catalog.");
    process.exit(1);
  }
  console.log(`catalog check ok (${total} studies)`);
} else {
  await writeFile(catalogFile, catalog);
  await writeFile(readmeFile, readme);
  console.log(`wrote docs/catalog.md and README markers (${total} studies)`);
}
