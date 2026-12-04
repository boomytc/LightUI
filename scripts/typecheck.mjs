import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { Worker } from "node:worker_threads";
import ts from "typescript";

const require = createRequire(import.meta.url);
const tsxCli = require.resolve("tsx/cli");

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const noCache = process.argv.includes("--no-cache") || process.argv.includes("--force");
const showTiming = process.argv.includes("--timing");

const cacheDir = path.join(repoRoot, ".cache", "typecheck");
const stateFile = path.join(cacheDir, "state.json");
const CACHE_VERSION = 3;

const SKIP_DIRS = new Set(["node_modules", "dist", ".cache", "references", ".git"]);
const SOURCE_EXTS = new Set([".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs", ".css", ".json"]);

const t0 = performance.now();

function statToken(relPath) {
  const abs = path.join(repoRoot, relPath);
  try {
    const st = fs.statSync(abs, { bigint: true });
    return `${relPath}:${st.size}:${st.mtimeNs}`;
  } catch {
    return `${relPath}:missing`;
  }
}

function collectFiles(relDirs, exts = SOURCE_EXTS) {
  const out = [];
  const walk = (absDir) => {
    let entries;
    try {
      entries = fs.readdirSync(absDir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.isDirectory()) {
        if (SKIP_DIRS.has(entry.name)) continue;
        walk(path.join(absDir, entry.name));
        continue;
      }
      if (exts && !exts.has(path.extname(entry.name))) continue;
      const abs = path.join(absDir, entry.name);
      out.push(path.relative(repoRoot, abs).split(path.sep).join("/"));
    }
  };
  for (const rel of relDirs) {
    const abs = path.join(repoRoot, rel);
    if (!fs.existsSync(abs)) continue;
    const st = fs.statSync(abs);
    if (st.isDirectory()) walk(abs);
    else out.push(rel);
  }
  out.sort();
  return out;
}

function hashTokens(tokens) {
  const hash = crypto.createHash("sha256");
  for (const token of tokens) {
    hash.update(token);
    hash.update("\n");
  }
  return hash.digest("hex");
}

function loadCache() {
  if (noCache) return null;
  try {
    const raw = JSON.parse(fs.readFileSync(stateFile, "utf8"));
    if (raw?.version !== CACHE_VERSION || raw?.tsVersion !== ts.version) return null;
    return raw;
  } catch {
    return null;
  }
}

function saveCache(state) {
  fs.mkdirSync(cacheDir, { recursive: true });
  fs.writeFileSync(stateFile, JSON.stringify(state));
}

function runNodeScript(scriptRel, args = []) {
  execFileSync(process.execPath, [path.join(repoRoot, scriptRel), ...args], {
    cwd: repoRoot,
    stdio: "inherit",
  });
}

function runTsxScript(scriptRel) {
  execFileSync(process.execPath, [tsxCli, path.join(repoRoot, scriptRel)], {
    cwd: repoRoot,
    stdio: "inherit",
  });
}

function discoverProjects() {
  const projects = [
    {
      id: "@lightui/genui",
      configPath: path.join(repoRoot, "products/genui/tsconfig.json"),
      watchDirs: ["products/genui/src"],
      extraFiles: ["products/genui/tsconfig.json", "products/genui/package.json"],
      allowReuse: false,
    },
    {
      id: "@lightui/genui:checks",
      configPath: path.join(repoRoot, "products/genui/tsconfig.checks.json"),
      watchDirs: ["products/genui/src"],
      extraFiles: [
        "products/genui/tsconfig.json",
        "products/genui/tsconfig.checks.json",
        "scripts/run-genui-checks.ts",
      ],
      allowReuse: false,
    },
    {
      id: "@lightui/lab",
      configPath: path.join(repoRoot, "products/lab/tsconfig.json"),
      watchDirs: ["products/lab/src", "shared/study-kit"],
      extraFiles: ["products/lab/tsconfig.json", "products/lab/vite.config.ts", "products/lab/package.json"],
      allowReuse: false,
    },
  ];

  const testsConfig = path.join(repoRoot, "tsconfig.tests.json");
  if (fs.existsSync(testsConfig)) {
    projects.push({
      id: "@lightui/tests",
      configPath: testsConfig,
      watchDirs: ["tests"],
      extraFiles: ["tsconfig.tests.json"],
      allowReuse: false,
    });
  }

  const studiesDir = path.join(repoRoot, "studies");
  const slugs = fs
    .readdirSync(studiesDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();

  for (const slug of slugs) {
    const relStudy = `studies/${slug}`;
    const extraFiles = [`${relStudy}/tsconfig.json`, `${relStudy}/vite.config.ts`, "tsconfig.study.json", "scripts/study-vite.d.mts"];
    const watchDirs = [`${relStudy}/src`];
    if (fs.existsSync(path.join(repoRoot, relStudy, "scripts"))) {
      watchDirs.push(`${relStudy}/scripts`);
    }
    projects.push({
      id: `@lightui/${slug}`,
      configPath: path.join(repoRoot, relStudy, "tsconfig.json"),
      watchDirs,
      extraFiles,
      allowReuse: true,
    });
  }

  return projects;
}

const prevCache = loadCache();
const lockToken = statToken("package-lock.json");
const rootPkgToken = statToken("package.json");
const typecheckScriptToken = statToken("scripts/typecheck.mjs");
const typecheckWorkerToken = statToken("scripts/typecheck-worker.mjs");
const globalToolTokens = [typecheckScriptToken, typecheckWorkerToken];

// 1. 目录校验（检测 studies 一级目录名 / study.json / catalog.md / README.md / sync-catalog.mjs）
const tCatalogStart = performance.now();
const studyDirNames = fs
  .readdirSync(path.join(repoRoot, "studies"), { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort();
const studyJsonFiles = collectFiles(["studies"], new Set([".json"])).filter((p) =>
  /^studies\/[^/]+\/study\.json$/.test(p),
);
const docsMdFiles = collectFiles(["docs"], new Set([".md"]));
const hasSkillsDir =
  fs.existsSync(path.join(repoRoot, "skills")) &&
  fs.readdirSync(path.join(repoRoot, "skills")).length > 0;
const catalogFingerprint = hashTokens([
  ...globalToolTokens,
  ...studyDirNames.map((name) => `study-dir:${name}`),
  ...studyJsonFiles.map(statToken),
  ...docsMdFiles.map((name) => `doc-file:${name}`),
  `has-skills:${hasSkillsDir}`,
  statToken("docs/catalog.md"),
  statToken("README.md"),
  statToken("scripts/sync-catalog.mjs"),
]);
let catalogRan = false;
if (noCache || prevCache?.catalogFingerprint !== catalogFingerprint) {
  runNodeScript("scripts/sync-catalog.mjs", ["--check"]);
  catalogRan = true;
}
const catalogMs = performance.now() - tCatalogStart;

// 1.5. 工作区结构、课题契约、端口、capture-stage、笔记与公开面不变量守卫
const tInvStart = performance.now();
const invariantWatchFiles = [
  ...collectFiles(["studies"], new Set([".json", ".ts", ".tsx", ".md", ".html"])),
  ...collectFiles(["products/lab/src"], new Set([".ts", ".tsx", ".css"])),
  ...collectFiles(["writing/notes"], new Set([".md"])),
  ...collectFiles(["docs"], new Set([".md"])),
  "scripts/check-workspace-invariants.mjs",
  "scripts/capture-stage.py",
  "products/lab/vite.config.ts",
  "README.md",
  "AGENTS.md",
  "products/genui/README.md",
  "products/genui/AGENTS.md",
  "products/lab/README.md",
  "products/lab/AGENTS.md",
];
const rootEntries = fs
  .readdirSync(repoRoot, { withFileTypes: true })
  .map((e) => `root:${e.isDirectory() ? "d" : "f"}:${e.name}`)
  .sort();
const invariantsFingerprint = hashTokens([
  ...globalToolTokens,
  ...rootEntries,
  ...studyDirNames.map((name) => `study-dir:${name}`),
  ...invariantWatchFiles.map(statToken),
]);
let invariantsRan = false;
if (noCache || prevCache?.invariantsFingerprint !== invariantsFingerprint) {
  runNodeScript("scripts/check-workspace-invariants.mjs");
  invariantsRan = true;
}
const invariantsMs = performance.now() - tInvStart;

// 2. 工作区依赖边界 + GenUI 契约校验（单遍扫描，输入指纹命中时跳过）
const tGenuiStart = performance.now();
const workspaceSourceFiles = collectFiles(
  ["products/genui", "products/lab", "studies", "shared"],
  new Set([".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs", ".css"]),
);
const contractFiles = collectFiles(["products/genui/contract"], new Set([".json"]));
const genuiChecksFingerprint = hashTokens([
  ...globalToolTokens,
  ...workspaceSourceFiles.map(statToken),
  ...contractFiles.map(statToken),
  statToken("design/tokens.css"),
  statToken("products/genui/package.json"),
  statToken("scripts/run-genui-checks.ts"),
]);
let genuiChecksRan = false;
if (noCache || prevCache?.genuiChecksFingerprint !== genuiChecksFingerprint) {
  runTsxScript("scripts/run-genui-checks.ts");
  genuiChecksRan = true;
}
const genuiChecksMs = performance.now() - tGenuiStart;

// 3. TypeScript 全工作区并行增量检查
const tTscStart = performance.now();
const projects = discoverProjects();
const activeProjectIds = new Set(projects.map((p) => p.id));
// 仅保留仍存在的项目缓存键，自动清理已删除项目的陈旧缓存
const nextProjectsState = Object.fromEntries(
  Object.entries(prevCache?.projects ?? {}).filter(([id]) => activeProjectIds.has(id)),
);
const pending = [];
let cacheHits = 0;

function computeProjectFingerprint(project, recordedDeps) {
  const dirFiles = collectFiles(project.watchDirs, new Set([".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".json"]));
  const allPaths = new Set([...dirFiles, ...project.extraFiles, ...recordedDeps]);
  const tokens = [lockToken, rootPkgToken, ...globalToolTokens, ...[...allPaths].sort().map(statToken)];
  return hashTokens(tokens);
}

for (const project of projects) {
  const cached = !noCache ? nextProjectsState[project.id] : undefined;
  if (cached && Array.isArray(cached.deps)) {
    const fp = computeProjectFingerprint(project, cached.deps);
    if (fp === cached.fingerprint) {
      cacheHits += 1;
      continue;
    }
  }
  pending.push(project);
}

let hasErrors = false;
if (pending.length > 0) {
  const workerCount = Math.min(Math.max(1, os.cpus().length), 8, pending.length);
  const buckets = Array.from({ length: workerCount }, () => []);
  // 将大项目（lab / genui）优先均衡分配到不同 worker
  pending.forEach((project, idx) => {
    buckets[idx % workerCount].push({
      id: project.id,
      configPath: project.configPath,
      allowReuse: project.allowReuse,
    });
  });

  const workerScript = path.join(repoRoot, "scripts/typecheck-worker.mjs");
  const allResults = (
    await Promise.all(
      buckets
        .filter((b) => b.length > 0)
        .map(
          (bucket) =>
            new Promise((resolve, reject) => {
              const worker = new Worker(workerScript, {
                workerData: { repoRoot, projects: bucket },
              });
              let payload = null;
              worker.on("message", (msg) => {
                payload = msg;
              });
              worker.on("error", reject);
              worker.on("exit", (code) => {
                if (code !== 0) reject(new Error(`typecheck worker exited with code ${code}`));
                else resolve(payload ?? []);
              });
            }),
        ),
    )
  ).flat();

  const projectById = new Map(projects.map((p) => [p.id, p]));
  for (const res of allResults) {
    if (!res.ok) {
      hasErrors = true;
      console.error(`\n[${res.id}] typecheck failed:`);
      for (const line of res.diagnostics) console.error(line.trimEnd());
      delete nextProjectsState[res.id];
    } else {
      const project = projectById.get(res.id);
      const fp = computeProjectFingerprint(project, res.deps);
      nextProjectsState[res.id] = { fingerprint: fp, deps: res.deps };
    }
  }
}

const tscMs = performance.now() - tTscStart;

saveCache({
  version: CACHE_VERSION,
  tsVersion: ts.version,
  catalogFingerprint,
  invariantsFingerprint,
  genuiChecksFingerprint,
  projects: nextProjectsState,
});

if (hasErrors) {
  process.exit(1);
}

const totalMs = performance.now() - t0;
const summary = `typecheck ok (${projects.length} projects, ${cacheHits} cached, ${pending.length} checked, ${(totalMs / 1000).toFixed(2)}s)`;
console.log(summary);
if (showTiming) {
  console.log(
    `  catalog=${catalogMs.toFixed(0)}ms(${catalogRan ? "ran" : "cached"}) ` +
      `invariants=${invariantsMs.toFixed(0)}ms(${invariantsRan ? "ran" : "cached"}) ` +
      `genui-checks=${genuiChecksMs.toFixed(0)}ms(${genuiChecksRan ? "ran" : "cached"}) ` +
      `tsc=${tscMs.toFixed(0)}ms`,
  );
}
