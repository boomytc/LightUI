import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const KEBAB_SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const VALID_CATEGORIES = new Set(["pointer", "layout", "controls", "feedback", "craft"]);
const VALID_STATUS = new Set(["active", "draft", "retired"]);
const VALID_VIEWPORTS = new Set(["mobile"]);
const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const NEIGHBOR_CENSUS_RE = /和另外\s*\d+\s*则/;
const ORDINAL_STUDY_REF_RE = /第[一二三四五六七八九十\d]+则/;
const PUBLIC_PRIVATE_REPO_RE = /\bLightAgent\b/;
const TRACKED_STILL_RE = /^studies\/[^/]+\/references\/.*\.(?:png|jpe?g|webp|mp4)$/i;
const REQUIRED_STUDY_FILES = [
  "idea.md",
  "study.json",
  "package.json",
  "tsconfig.json",
  "vite.config.ts",
  "index.html",
  "src/StudyView.tsx",
  "src/StageView.tsx",
  "src/main.tsx",
];
const SANDBOX_STUDIES = ["render-route", "sandbox-bridge"];

/** 校验真实公历 YYYY-MM-DD 日期，非法日期返回 undefined。 */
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

function parseFrontmatter(raw) {
  const cleaned = raw.replace(/^\uFEFF/, "");
  const match = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(cleaned);
  if (!match) return { data: {}, body: cleaned };
  const data = {};
  for (const line of match[1].split(/\r?\n/)) {
    const colon = line.indexOf(":");
    if (colon <= 0) continue;
    const key = line.slice(0, colon).trim();
    const value = line.slice(colon + 1).trim();
    if (key) data[key] = value.replace(/^["']|["']$/g, "");
  }
  return { data, body: cleaned.slice(match[0].length) };
}

function walkFiles(absDir, exts, skipDirs = new Set(["node_modules", "dist", ".cache", "references", ".git"])) {
  const out = [];
  if (!fs.existsSync(absDir)) return out;
  const visit = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (skipDirs.has(entry.name)) continue;
        visit(path.join(dir, entry.name));
        continue;
      }
      if (!exts || exts.has(path.extname(entry.name))) {
        out.push(path.join(dir, entry.name));
      }
    }
  };
  visit(absDir);
  out.sort();
  return out;
}

function hasNamedExport(filePath, source, exportName) {
  const kind = filePath.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(filePath, source, ts.ScriptTarget.Latest, false, kind);
  let found = false;
  const hasExportModifier = (node) =>
    Boolean(node.modifiers?.some((mod) => mod.kind === ts.SyntaxKind.ExportKeyword));

  const visit = (node) => {
    if (found) return;
    if (
      (ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node)) &&
      hasExportModifier(node) &&
      node.name?.text === exportName
    ) {
      found = true;
      return;
    }
    if (ts.isVariableStatement(node) && hasExportModifier(node)) {
      for (const decl of node.declarationList.declarations) {
        if (ts.isIdentifier(decl.name) && decl.name.text === exportName) {
          found = true;
          return;
        }
      }
    }
    if (ts.isExportDeclaration(node) && node.exportClause && ts.isNamedExports(node.exportClause)) {
      for (const spec of node.exportClause.elements) {
        if (spec.name.text === exportName) {
          found = true;
          return;
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return found;
}

function checkMountStudyUsage(filePath, source) {
  const kind = filePath.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(filePath, source, ts.ScriptTarget.Latest, false, kind);
  const localNames = new Set();
  let callsMountStudy = false;

  const visit = (node) => {
    if (
      ts.isImportDeclaration(node) &&
      ts.isStringLiteral(node.moduleSpecifier) &&
      node.moduleSpecifier.text === "@lightui/study-kit" &&
      node.importClause?.namedBindings &&
      ts.isNamedImports(node.importClause.namedBindings)
    ) {
      for (const spec of node.importClause.namedBindings.elements) {
        const imported = spec.propertyName?.text ?? spec.name.text;
        if (imported === "mountStudy") {
          localNames.add(spec.name.text);
        }
      }
    }
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      localNames.has(node.expression.text)
    ) {
      callsMountStudy = true;
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return localNames.size > 0 && callsMountStudy;
}

function hasInsecureIframeSandbox(filePath, source) {
  const kind = filePath.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(filePath, source, ts.ScriptTarget.Latest, false, kind);
  let insecure = false;

  const inspectAttrs = (attrs) => {
    for (const prop of attrs.properties) {
      if (!ts.isJsxAttribute(prop) || prop.name.getText(sf) !== "sandbox") continue;
      const init = prop.initializer;
      if (init && ts.isStringLiteral(init) && /\ballow-same-origin\b/i.test(init.text)) {
        insecure = true;
      } else if (init && ts.isJsxExpression(init) && init.expression) {
        const exprText = init.expression.getText(sf);
        if (/\ballow-same-origin\b/i.test(exprText)) {
          insecure = true;
        }
      }
    }
  };

  const visit = (node) => {
    if (insecure) return;
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      if (node.tagName.getText(sf) === "iframe") {
        inspectAttrs(node.attributes);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return insecure;
}

function stripFencedCodeBlocks(markdown) {
  return markdown.replace(/^```[\s\S]*?^```/gm, "");
}

function extractRelativeMarkdownLinks(markdown) {
  const stripped = stripFencedCodeBlocks(markdown);
  const targets = [];
  const mdLinkRe = /!?\[[^\]]*\]\(([^)\s]+)(?:\s+["'][^"']*["'])?\)/g;
  for (const match of stripped.matchAll(mdLinkRe)) {
    if (match[1]) targets.push(match[1]);
  }
  const hrefRe = /\bhref=["']([^"']+)["']/g;
  for (const match of stripped.matchAll(hrefRe)) {
    if (match[1]) targets.push(match[1]);
  }
  return targets.filter((raw) => {
    const clean = raw.split("#")[0].split("?")[0];
    if (!clean) return false;
    if (/^(?:https?:|mailto:|tel:|data:|javascript:|#)/i.test(raw)) return false;
    if (clean.startsWith("/")) return false;
    if (/[<>]/.test(clean) || clean.includes("*")) return false;
    return true;
  });
}

function parseCaptureStageSlugs(source) {
  const slugs = new Set();
  for (const match of source.matchAll(/^\s{4}"([a-z0-9-]+)":\s*\[/gm)) {
    if (match[1]) slugs.add(match[1]);
  }
  return slugs;
}

function readGitTrackedFiles(repoRoot) {
  try {
    const inside = execFileSync("git", ["rev-parse", "--is-inside-work-tree"], {
      cwd: repoRoot,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    if (inside !== "true") return null;
    const raw = execFileSync("git", ["ls-files", "-z"], {
      cwd: repoRoot,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    return raw.split("\0").filter(Boolean);
  } catch {
    return null;
  }
}

/** 收集工作区结构、课题契约、Lab 配置、笔记元数据与公开面卫生等机械不变量违规。 */
export function collectWorkspaceInvariantErrors(repoRoot) {
  const errors = [];

  // 1. 仓库根目录布局守卫
  if (fs.existsSync(path.join(repoRoot, "src"))) {
    errors.push("src/: repository root is a workspace orchestrator; do not put app src/ at root");
  }
  if (fs.existsSync(path.join(repoRoot, ".grok"))) {
    errors.push(".grok/: do not put agent skills or sandbox metadata under .grok/");
  }

  const tracked = readGitTrackedFiles(repoRoot);
  if (tracked) {
    for (const rel of tracked) {
      if (TRACKED_STILL_RE.test(rel)) {
        errors.push(`${rel}: generated stage stills must not be committed to git`);
      }
    }
  }

  // 2. studies/* 结构、端口、元数据、AST 导出、capture-stage 对齐与沙盒安全
  const studiesDir = path.join(repoRoot, "studies");
  const studySlugs = fs.existsSync(studiesDir)
    ? fs
        .readdirSync(studiesDir, { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .map((d) => d.name)
        .sort()
    : [];

  const studySlugSet = new Set(studySlugs);
  const usedPorts = new Map();
  let maxPort = 5173;
  const portEntries = [];

  for (const slug of studySlugs) {
    const studyAbs = path.join(studiesDir, slug);
    const studyRel = `studies/${slug}`;

    if (!KEBAB_SLUG_RE.test(slug)) {
      errors.push(`${studyRel}: study folder slug must be lowercase kebab-case`);
    }
    const entries = fs.readdirSync(studyAbs);
    if (entries.length === 0) {
      errors.push(`${studyRel}: do not create empty study folders`);
      continue;
    }
    if (fs.existsSync(path.join(studyAbs, ".grok"))) {
      errors.push(`${studyRel}/.grok: do not copy sandbox .grok/ metadata into studies`);
    }
    if (fs.existsSync(path.join(studyAbs, "src", "App.tsx"))) {
      errors.push(`${studyRel}/src/App.tsx: do not add per-study App.tsx; use mountStudy in src/main.tsx`);
    }

    for (const reqFile of REQUIRED_STUDY_FILES) {
      if (!fs.existsSync(path.join(studyAbs, reqFile))) {
        errors.push(`${studyRel}/${reqFile}: missing required study contract file`);
      }
    }

    // package.json 校验
    const pkgPath = path.join(studyAbs, "package.json");
    if (fs.existsSync(pkgPath)) {
      try {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
        if (pkg?.name !== `@lightui/${slug}`) {
          errors.push(`${studyRel}/package.json: name must be "@lightui/${slug}" (got ${JSON.stringify(pkg?.name)})`);
        }
      } catch (err) {
        errors.push(`${studyRel}/package.json: invalid JSON (${err instanceof Error ? err.message : String(err)})`);
      }
    }

    // tsconfig.json 校验
    const tsPath = path.join(studyAbs, "tsconfig.json");
    if (fs.existsSync(tsPath)) {
      try {
        const tsCfg = JSON.parse(fs.readFileSync(tsPath, "utf8"));
        if (tsCfg?.extends !== "../../tsconfig.study.json") {
          errors.push(
            `${studyRel}/tsconfig.json: extends must be "../../tsconfig.study.json" (got ${JSON.stringify(tsCfg?.extends)})`,
          );
        }
      } catch (err) {
        errors.push(`${studyRel}/tsconfig.json: invalid JSON (${err instanceof Error ? err.message : String(err)})`);
      }
    }

    // vite.config.ts 端口收集
    const vitePath = path.join(studyAbs, "vite.config.ts");
    if (fs.existsSync(vitePath)) {
      const viteSrc = fs.readFileSync(vitePath, "utf8");
      const portMatch = /createStudyConfig\(import\.meta\.url,\s*(\d+)\)/.exec(viteSrc);
      if (!portMatch) {
        portEntries.push({ slug, port: null });
      } else {
        const port = Number(portMatch[1]);
        if (port > maxPort) maxPort = port;
        portEntries.push({ slug, port });
      }
    }

    // src/main.tsx mountStudy 校验
    const mainPath = path.join(studyAbs, "src", "main.tsx");
    if (fs.existsSync(mainPath)) {
      const mainSrc = fs.readFileSync(mainPath, "utf8");
      if (!checkMountStudyUsage(`${studyRel}/src/main.tsx`, mainSrc)) {
        errors.push(`${studyRel}/src/main.tsx: must import and call mountStudy from "@lightui/study-kit"`);
      }
    }

    // src/StudyView.tsx 与 src/StageView.tsx AST 命名导出校验
    const studyViewPath = path.join(studyAbs, "src", "StudyView.tsx");
    if (fs.existsSync(studyViewPath)) {
      const src = fs.readFileSync(studyViewPath, "utf8");
      if (!hasNamedExport(`${studyRel}/src/StudyView.tsx`, src, "StudyView")) {
        errors.push(`${studyRel}/src/StudyView.tsx: must export StudyView`);
      }
    }
    const stageViewPath = path.join(studyAbs, "src", "StageView.tsx");
    if (fs.existsSync(stageViewPath)) {
      const src = fs.readFileSync(stageViewPath, "utf8");
      if (!hasNamedExport(`${studyRel}/src/StageView.tsx`, src, "StageView")) {
        errors.push(`${studyRel}/src/StageView.tsx: must export StageView`);
      }
      if (!/(?:stage-query|URLSearchParams|location\.search)/.test(src)) {
        errors.push(`${studyRel}/src/StageView.tsx: must read stage query params (e.g. stage-query / URLSearchParams) instead of hardcoding a single static state`);
      }
    }

    // 每个课题必须在 src/lib/ 下保留至少一个不依赖 React 的纯逻辑 .ts 模块
    const libTsFiles = walkFiles(path.join(studyAbs, "src", "lib"), new Set([".ts"])).filter(
      (absFile) => path.basename(absFile) !== "stage-query.ts",
    );
    const hasPureLibModule = libTsFiles.some(
      (absFile) => !/from\s+["']react(?:-dom)?(?:\/|["'])/.test(fs.readFileSync(absFile, "utf8")),
    );
    if (!hasPureLibModule) {
      errors.push(`${studyRel}/src/lib/: must provide at least one pure (non-React) .ts logic module`);
    }

    // data-stage="fixture" 校验
    const studySrcFiles = walkFiles(path.join(studyAbs, "src"), new Set([".ts", ".tsx"]));
    const hasStageFixture = studySrcFiles.some((absFile) => {
      const text = fs.readFileSync(absFile, "utf8");
      return /data-stage\s*=\s*["']fixture["']|["']data-stage["']\s*:\s*["']fixture["']/.test(text);
    });
    if (!hasStageFixture) {
      errors.push(`${studyRel}/src/StageView.tsx: stage fixture must mark data-stage="fixture"`);
    }

    // study.json 完整字段校验
    const metaPath = path.join(studyAbs, "study.json");
    if (fs.existsSync(metaPath)) {
      try {
        const meta = JSON.parse(fs.readFileSync(metaPath, "utf8"));
        if (meta?.slug !== slug) {
          errors.push(`${studyRel}/study.json: slug must match folder "${slug}"`);
        }
        for (const field of ["title", "summary", "asks"]) {
          if (typeof meta?.[field] !== "string" || meta[field].trim().length === 0) {
            errors.push(`${studyRel}/study.json: missing non-empty string field "${field}"`);
          }
        }
        if (!VALID_CATEGORIES.has(meta?.category)) {
          errors.push(`${studyRel}/study.json: invalid category ${JSON.stringify(meta?.category)}`);
        }
        if (!VALID_STATUS.has(meta?.status)) {
          errors.push(`${studyRel}/study.json: invalid status ${JSON.stringify(meta?.status)}`);
        }
        if (meta?.viewport !== undefined && !VALID_VIEWPORTS.has(meta.viewport)) {
          errors.push(`${studyRel}/study.json: invalid viewport ${JSON.stringify(meta.viewport)}`);
        }
        const created = parseDay(meta?.created);
        const updated = parseDay(meta?.updated);
        if (!created || !updated) {
          errors.push(`${studyRel}/study.json: created/updated must be valid YYYY-MM-DD calendar dates`);
        } else if (updated < created) {
          errors.push(`${studyRel}/study.json: updated (${updated}) must not precede created (${created})`);
        }
        if (
          !Array.isArray(meta?.tags) ||
          meta.tags.length === 0 ||
          !meta.tags.every((t) => typeof t === "string" && t.trim().length > 0 && t === t.toLowerCase())
        ) {
          errors.push(`${studyRel}/study.json: tags must be a non-empty array of lowercase strings`);
        }
      } catch (err) {
        errors.push(`${studyRel}/study.json: invalid JSON (${err instanceof Error ? err.message : String(err)})`);
      }
    }

    // idea.md / idea.en.md 校验
    for (const ideaName of ["idea.md", "idea.en.md"]) {
      const ideaPath = path.join(studyAbs, ideaName);
      if (!fs.existsSync(ideaPath)) continue;
      const ideaText = fs.readFileSync(ideaPath, "utf8");
      if (ideaText.trim().length === 0) {
        errors.push(`${studyRel}/${ideaName}: must not be empty`);
      }
      if (NEIGHBOR_CENSUS_RE.test(ideaText)) {
        errors.push(`${studyRel}/${ideaName}: do not include neighbor headcount census ("和另外 N 则")`);
      }
      if (PUBLIC_PRIVATE_REPO_RE.test(ideaText)) {
        errors.push(`${studyRel}/${ideaName}: must not mention sibling private repository LightAgent`);
      }
    }

    // 沙盒研究禁止 iframe sandbox="... allow-same-origin ..."
    if (SANDBOX_STUDIES.includes(slug)) {
      for (const absFile of studySrcFiles) {
        const rel = path.relative(repoRoot, absFile).split(path.sep).join("/");
        const src = fs.readFileSync(absFile, "utf8");
        if (hasInsecureIframeSandbox(rel, src)) {
          errors.push(`${rel}: sandboxed iframe must not combine allow-same-origin`);
        }
      }
    }
  }

  // 端口唯一性与范围检查（附带可用端口提示）
  const nextFreePort = maxPort + 1;
  for (const { slug, port } of portEntries) {
    if (port === null) {
      errors.push(
        `studies/${slug}/vite.config.ts: must configure port via createStudyConfig(import.meta.url, <port>) (next free: ${nextFreePort})`,
      );
      continue;
    }
    if (port < 5174 || port > 5999) {
      errors.push(`studies/${slug}/vite.config.ts: port ${port} out of range 5174..5999 (next free: ${nextFreePort})`);
      continue;
    }
    if (usedPorts.has(port)) {
      errors.push(
        `studies/${slug}/vite.config.ts: duplicate port ${port} (already used by ${usedPorts.get(port)}; next free: ${nextFreePort})`,
      );
    } else {
      usedPorts.set(port, slug);
    }
  }

  // scripts/capture-stage.py 双向对齐校验
  const captureStagePath = path.join(repoRoot, "scripts", "capture-stage.py");
  if (fs.existsSync(captureStagePath)) {
    const capSlugs = parseCaptureStageSlugs(fs.readFileSync(captureStagePath, "utf8"));
    for (const slug of studySlugs) {
      if (!capSlugs.has(slug)) {
        errors.push(`scripts/capture-stage.py: missing SHOTS or QUERY_SHOTS entry for study "${slug}"`);
      }
    }
    for (const slug of [...capSlugs].sort()) {
      if (!studySlugSet.has(slug)) {
        errors.push(`scripts/capture-stage.py: orphan entry "${slug}" has no matching studies/${slug}/`);
      }
    }
  }

  // 3. Lab 站点配置与导航不变量
  const labVitePath = path.join(repoRoot, "products", "lab", "vite.config.ts");
  if (fs.existsSync(labVitePath)) {
    const labVite = fs.readFileSync(labVitePath, "utf8");
    const hasServerHost = /server\s*:\s*\{[\s\S]*?host\s*:\s*["']127\.0\.0\.1["'][\s\S]*?port\s*:\s*5173\b/.test(
      labVite,
    );
    const hasPreviewHost = /preview\s*:\s*\{[\s\S]*?host\s*:\s*["']127\.0\.0\.1["']/.test(labVite);
    if (!hasServerHost || !hasPreviewHost) {
      errors.push("products/lab/vite.config.ts: server (port 5173) and preview must bind to 127.0.0.1");
    }
  }

  const labStylesPath = path.join(repoRoot, "products", "lab", "src", "styles.css");
  if (fs.existsSync(labStylesPath)) {
    const labCss = fs.readFileSync(labStylesPath, "utf8");
    if (!/@import\s+["']\.\.\/\.\.\/\.\.\/design\/tokens\.css["'];/.test(labCss)) {
      errors.push('products/lab/src/styles.css: must import "../../../design/tokens.css"');
    }
    if (!/@source\s+["']\.\.\/\.\.\/\.\.\/studies["'];/.test(labCss)) {
      errors.push('products/lab/src/styles.css: must declare @source "../../../studies"');
    }
  }

  const labShellPath = path.join(repoRoot, "products", "lab", "src", "components", "Shell.tsx");
  if (fs.existsSync(labShellPath)) {
    const shellSrc = fs.readFileSync(labShellPath, "utf8");
    if (/\/stage\b/.test(shellSrc)) {
      errors.push("products/lab/src/components/Shell.tsx: do not add /s/<slug>/stage to the site navigation");
    }
  }

  for (const absFile of walkFiles(path.join(repoRoot, "products", "lab", "src"), new Set([".ts", ".tsx", ".css"]))) {
    const rel = path.relative(repoRoot, absFile).split(path.sep).join("/");
    if (PUBLIC_PRIVATE_REPO_RE.test(fs.readFileSync(absFile, "utf8"))) {
      errors.push(`${rel}: must not mention sibling private repository LightAgent in public lab UI`);
    }
  }

  // 4. writing/notes/*.md 不变量
  const notesDir = path.join(repoRoot, "writing", "notes");
  if (fs.existsSync(notesDir)) {
    const noteFiles = fs
      .readdirSync(notesDir, { withFileTypes: true })
      .filter((d) => d.isFile() && d.name.endsWith(".md"))
      .map((d) => d.name)
      .sort();

    for (const file of noteFiles) {
      const rel = `writing/notes/${file}`;
      const raw = fs.readFileSync(path.join(notesDir, file), "utf8");
      const { data, body } = parseFrontmatter(raw);
      if (!data.title || data.title.trim().length === 0) {
        errors.push(`${rel}: missing frontmatter title`);
      }
      const date = parseDay(data.date);
      if (!date) {
        errors.push(`${rel}: invalid or missing frontmatter date (YYYY-MM-DD)`);
      }
      if (data.updated !== undefined) {
        const updated = parseDay(data.updated);
        if (!updated) {
          errors.push(`${rel}: invalid frontmatter updated date (YYYY-MM-DD)`);
        } else if (date && updated < date) {
          errors.push(`${rel}: updated (${updated}) must not precede date (${date})`);
        } else if (date && updated === date) {
          errors.push(`${rel}: omit frontmatter updated when it matches date (${date})`);
        }
      }
      if (body.trim().length === 0) {
        errors.push(`${rel}: note body must not be empty`);
      }
      if (ORDINAL_STUDY_REF_RE.test(body)) {
        errors.push(`${rel}: do not number studies ordinally ("第一则" etc.); link by name instead`);
      }
      if (PUBLIC_PRIVATE_REPO_RE.test(raw)) {
        errors.push(`${rel}: must not mention sibling private repository LightAgent`);
      }
      if (data.related) {
        for (const relSlug of data.related.split(",").map((s) => s.trim()).filter(Boolean)) {
          if (!studySlugSet.has(relSlug)) {
            errors.push(`${rel}: frontmatter related references unknown study "${relSlug}"`);
          }
        }
      }
    }
  }

  // 5. 公开 README 卫生与核心 Markdown 相对链接完整性
  const readmePath = path.join(repoRoot, "README.md");
  if (fs.existsSync(readmePath)) {
    if (PUBLIC_PRIVATE_REPO_RE.test(fs.readFileSync(readmePath, "utf8"))) {
      errors.push("README.md: must not mention sibling private repository LightAgent");
    }
  }

  const linkCheckFiles = [
    "README.md",
    "AGENTS.md",
    "products/genui/README.md",
    "products/genui/AGENTS.md",
    "products/lab/README.md",
    "products/lab/AGENTS.md",
  ];
  const docsDir = path.join(repoRoot, "docs");
  if (fs.existsSync(docsDir)) {
    for (const entry of fs.readdirSync(docsDir, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.endsWith(".md")) {
        linkCheckFiles.push(`docs/${entry.name}`);
      }
    }
  }
  for (const rel of linkCheckFiles) {
    const abs = path.join(repoRoot, rel);
    if (!fs.existsSync(abs)) continue;
    const text = fs.readFileSync(abs, "utf8");
    const baseDir = path.dirname(abs);
    for (const target of extractRelativeMarkdownLinks(text)) {
      const clean = target.split("#")[0].split("?")[0];
      const resolved = path.resolve(baseDir, clean);
      if (!fs.existsSync(resolved)) {
        errors.push(`${rel}: broken relative link "${target}"`);
      }
    }
  }

  return errors;
}

const isEntry =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isEntry) {
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const errors = collectWorkspaceInvariantErrors(repoRoot);
  for (const error of errors) {
    console.error(error);
  }
  if (errors.length > 0) {
    process.exit(1);
  }
}
