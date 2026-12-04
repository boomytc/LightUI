import ts from "typescript";

export type SourceFile = {
  path: string;
  source: string;
};

export type BoundaryViolation = {
  path: string;
  specifier: string;
  reason: string;
};

const PUBLIC_GENUI_ENTRY = "@lightui/genui";
const PUBLIC_STUDY_KIT_ENTRY = "@lightui/study-kit";

const GENUI_IMPORT =
  "products/genui must not import studies/*, products/lab, or shared/study-kit";
const DEEP_IMPORT =
  "import @lightui/genui only; deep or relative imports into products/genui are not allowed";
const DEEP_STUDY_KIT_IMPORT =
  "import @lightui/study-kit only; deep or relative imports into shared/study-kit are not allowed";
const STUDY_KIT_IMPORT =
  "shared/study-kit must not import studies/* or products/lab";
const CONTRACT_IMPORT =
  "read products/genui/contract as files; do not import it";
const STUDY_TO_STUDY_IMPORT =
  "studies stay independent and must not import another study";
const STUDY_TO_LAB_IMPORT =
  "studies must not import products/lab";
const STUDY_ALIAS_IMPORT =
  "studies must use relative imports, not @/ aliases";
const PURE_MACHINE_REACT_IMPORT =
  "pure study machine modules must not import react or react-dom";
const PURE_STUDY_LOGIC_RE =
  /^studies\/[^/]+\/src\/lib\/(?:machines|geometry|morph-machine)\.ts$|^studies\/[^/]+\/src\/lib\/(?:bm25|core)\/.*\.ts$/;
const REACT_PKG_RE = /^react(?:-dom)?(?:\/|$)/;
const STUDY_ENTRY_CSS_RULES =
  "studies/*/src/styles.css must contain only @import statements and comments; move study rules into a CSS file imported by StudyView or StageView";
const STUDY_ENTRY_CSS_RE = /^studies\/[^/]+\/src\/styles\.css$/;
const GLOBAL_ANCESTOR_CLASSES = new Set(["dark"]);
const CSS_IDENT_RE = /^[A-Za-z_-][A-Za-z0-9_-]*$/;
const TS_SPECIFIER_HINT_RE = /\b(?:import|export|require)\b/;
const MODULE_EXTENSIONS = [
  "",
  ".ts",
  ".tsx",
  ".mts",
  ".cts",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  "/index.ts",
  "/index.tsx",
  "/index.js",
  "/index.jsx",
];

type CssScanState = { paren: number; bracket: number; inQuote: boolean; escaped: boolean };
type CssScanAction = (ch: string, index: number, state: CssScanState) => boolean | void;

/** 统一词法扫描器：处理 CSS 字符串引号与引号内外反斜杠转义、圆括号/方括号嵌套深度，消除重复状态机。 */
function scanCssTopLevel(source: string, onChar: CssScanAction, startIndex = 0): void {
  let quote: "'" | '"' | null = null;
  const state: CssScanState = { paren: 0, bracket: 0, inQuote: false, escaped: false };
  for (let i = startIndex; i < source.length; i += 1) {
    const ch = source[i]!;
    if (quote) {
      state.inQuote = true;
      if (ch === "\\" && i + 1 < source.length) {
        if (onChar(ch, i, state) === false) return;
        i += 1;
        state.escaped = true;
        const nextRes = onChar(source[i]!, i, state);
        state.escaped = false;
        if (nextRes === false) return;
        continue;
      }
      if (onChar(ch, i, state) === false) return;
      if (ch === quote) {
        quote = null;
        state.inQuote = false;
      }
      continue;
    }
    if (ch === "\\" && i + 1 < source.length) {
      if (onChar(ch, i, state) === false) return;
      i += 1;
      state.escaped = true;
      const nextRes = onChar(source[i]!, i, state);
      state.escaped = false;
      if (nextRes === false) return;
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      state.inQuote = true;
      if (onChar(ch, i, state) === false) return;
      continue;
    }
    if (ch === "(") {
      state.paren += 1;
      if (onChar(ch, i, state) === false) return;
      continue;
    }
    if (ch === ")") {
      state.paren = Math.max(0, state.paren - 1);
      if (onChar(ch, i, state) === false) return;
      continue;
    }
    if (ch === "[") {
      state.bracket += 1;
      if (onChar(ch, i, state) === false) return;
      continue;
    }
    if (ch === "]") {
      state.bracket = Math.max(0, state.bracket - 1);
      if (onChar(ch, i, state) === false) return;
      continue;
    }
    if (onChar(ch, i, state) === false) return;
  }
}

export function checkWorkspace(files: readonly SourceFile[]): BoundaryViolation[] {
  const specifiersByPath = new Map<string, string[]>();
  const getSpecifiers = (file: SourceFile): string[] => {
    const normalized = normalize(file.path);
    const cached = specifiersByPath.get(normalized);
    if (cached) return cached;
    const specs = extractSpecifiers(normalized, file.source);
    specifiersByPath.set(normalized, specs);
    return specs;
  };
  return [
    ...checkBoundariesWithCache(files, getSpecifiers),
    ...checkStudyStylesWithCache(files, getSpecifiers),
  ];
}

export function checkBoundaries(files: readonly SourceFile[]): BoundaryViolation[] {
  return checkBoundariesWithCache(files, (file) => extractSpecifiers(file.path, file.source));
}

export function checkStudyStyles(files: readonly SourceFile[]): BoundaryViolation[] {
  return checkStudyStylesWithCache(files, (file) => extractSpecifiers(file.path, file.source));
}

function checkBoundariesWithCache(
  files: readonly SourceFile[],
  getSpecifiers: (file: SourceFile) => string[],
): BoundaryViolation[] {
  const violations: BoundaryViolation[] = [];
  for (const file of files) {
    for (const specifier of getSpecifiers(file)) {
      const reason = violationReason(file.path, specifier);
      if (reason) violations.push({ path: file.path, specifier, reason });
    }
  }
  return violations;
}

function checkStudyStylesWithCache(
  files: readonly SourceFile[],
  getSpecifiers: (file: SourceFile) => string[],
): BoundaryViolation[] {
  const violations: BoundaryViolation[] = [];
  const fileByPath = new Map<string, SourceFile>();
  const studySlugs = new Set<string>();

  for (const file of files) {
    const normalized = normalize(file.path);
    fileByPath.set(normalized, { path: normalized, source: file.source });
    const slug = studySlugOf(normalized);
    if (slug) studySlugs.add(slug);
    if (STUDY_ENTRY_CSS_RE.test(normalized) && !hasOnlyCssImports(file.source)) {
      violations.push({
        path: normalized,
        specifier: "src/styles.css",
        reason: STUDY_ENTRY_CSS_RULES,
      });
    }
  }

  const classOwners = new Map<string, Map<string, string>>();
  const keyframeOwners = new Map<string, Map<string, string>>();

  for (const slug of [...studySlugs].sort()) {
    const importedCss = collectImportedStudyCss(slug, fileByPath, getSpecifiers);
    for (const cssPath of importedCss) {
      const cssFile = fileByPath.get(cssPath);
      if (!cssFile) continue;
      const symbols = extractCssSymbols(cssFile.source);
      for (const className of symbols.classes) {
        recordSymbolOwner(classOwners, className, slug, cssPath);
      }
      for (const keyframeName of symbols.keyframes) {
        recordSymbolOwner(keyframeOwners, keyframeName, slug, cssPath);
      }
    }
  }

  appendSymbolCollisions(
    violations,
    classOwners,
    (name) => `.${name}`,
    "duplicate top-level CSS class across studies",
  );
  appendSymbolCollisions(
    violations,
    keyframeOwners,
    (name) => `@keyframes ${name}`,
    "duplicate @keyframes across studies",
  );

  return violations;
}

export function extractSpecifiers(filePath: string, source: string): string[] {
  if (filePath.endsWith(".css")) return extractCssImports(source);
  return extractTsSpecifiers(filePath, source);
}

function violationReason(filePath: string, specifier: string): string | null {
  const zone = zoneOf(filePath);
  if (!zone) return null;
  if (targetsContract(filePath, specifier)) return CONTRACT_IMPORT;
  if (zone === "genui") {
    return targetsStudiesOrLab(filePath, specifier) || targetsStudyKit(filePath, specifier)
      ? GENUI_IMPORT
      : null;
  }
  if (zone === "study-kit") {
    if (targetsStudiesOrLab(filePath, specifier)) return STUDY_KIT_IMPORT;
    if (targetsGenui(filePath, specifier) && !isPublicEntry(specifier, PUBLIC_GENUI_ENTRY)) {
      return DEEP_IMPORT;
    }
    return null;
  }
  if (targetsGenui(filePath, specifier) && !isPublicEntry(specifier, PUBLIC_GENUI_ENTRY)) {
    return DEEP_IMPORT;
  }
  if (targetsStudyKit(filePath, specifier) && !isPublicEntry(specifier, PUBLIC_STUDY_KIT_ENTRY)) {
    return DEEP_STUDY_KIT_IMPORT;
  }
  if (zone === "study") {
    if (specifier.startsWith("@/")) return STUDY_ALIAS_IMPORT;
    if (PURE_STUDY_LOGIC_RE.test(normalize(filePath)) && REACT_PKG_RE.test(splitSuffix(specifier).path)) {
      return PURE_MACHINE_REACT_IMPORT;
    }
    if (targetsLab(filePath, specifier)) return STUDY_TO_LAB_IMPORT;
    const ownSlug = studySlugOf(filePath);
    if (ownSlug && targetsOtherStudy(filePath, specifier, ownSlug)) {
      return STUDY_TO_STUDY_IMPORT;
    }
  }
  return null;
}

function zoneOf(filePath: string): "genui" | "lab" | "study" | "study-kit" | null {
  const normalized = normalize(filePath);
  if (isUnder(normalized, "products/genui")) return "genui";
  if (isUnder(normalized, "products/lab")) return "lab";
  if (isUnder(normalized, "studies")) return "study";
  if (isUnder(normalized, "shared/study-kit")) return "study-kit";
  return null;
}

function studySlugOf(filePath: string): string | null {
  const normalized = normalize(filePath);
  if (!normalized.startsWith("studies/")) return null;
  const slug = normalized.slice("studies/".length).split("/")[0];
  return slug || null;
}

function targetsStudiesOrLab(filePath: string, specifier: string): boolean {
  const pkg = lightuiPackage(specifier);
  if (pkg !== null) return pkg !== "genui" && pkg !== "study-kit";
  const resolved = resolveSpecifier(filePath, specifier);
  if (!resolved) return false;
  return isUnder(resolved, "studies") || isUnder(resolved, "products/lab");
}

function targetsLab(filePath: string, specifier: string): boolean {
  const pkg = lightuiPackage(specifier);
  if (pkg === "lab") return true;
  const resolved = resolveSpecifier(filePath, specifier);
  return resolved !== null && isUnder(resolved, "products/lab");
}

function targetsOtherStudy(filePath: string, specifier: string, ownSlug: string): boolean {
  const pkg = lightuiPackage(specifier);
  if (pkg !== null) {
    return pkg !== "genui" && pkg !== "lab" && pkg !== "study-kit" && pkg !== ownSlug;
  }
  const resolved = resolveSpecifier(filePath, specifier);
  if (!resolved || !isUnder(resolved, "studies")) return false;
  if (resolved === "studies") return true;
  const targetSlug = studySlugOf(resolved);
  return targetSlug !== null && targetSlug !== ownSlug;
}

function targetsGenui(filePath: string, specifier: string): boolean {
  const pkg = lightuiPackage(specifier);
  if (pkg === "genui") return true;
  const resolved = resolveSpecifier(filePath, specifier);
  return resolved !== null && isUnder(resolved, "products/genui");
}

function targetsStudyKit(filePath: string, specifier: string): boolean {
  const pkg = lightuiPackage(specifier);
  if (pkg === "study-kit") return true;
  const resolved = resolveSpecifier(filePath, specifier);
  return resolved !== null && isUnder(resolved, "shared/study-kit");
}

function targetsContract(filePath: string, specifier: string): boolean {
  const { path: specPath } = splitSuffix(specifier);
  if (specPath === PUBLIC_GENUI_ENTRY) return false;
  if (specPath.startsWith(`${PUBLIC_GENUI_ENTRY}/contract`) || specPath.includes("/contract/")) {
    const pkg = lightuiPackage(specifier);
    if (pkg === "genui" || specPath.includes("products/genui/contract")) return true;
  }
  const resolved = resolveSpecifier(filePath, specifier);
  return resolved !== null && isUnder(resolved, "products/genui/contract");
}

function isPublicEntry(specifier: string, entry: string): boolean {
  const { path: specPath, suffix } = splitSuffix(specifier);
  return !suffix && specPath === entry;
}

function lightuiPackage(specifier: string): string | null {
  const { path: specPath } = splitSuffix(specifier);
  if (!specPath.startsWith("@lightui/")) return null;
  const rest = specPath.slice("@lightui/".length);
  const name = rest.split("/")[0];
  return name || "";
}

function resolveSpecifier(filePath: string, specifier: string): string | null {
  const { path: specPath } = splitSuffix(specifier);
  const stripped = specPath.startsWith("!") ? specPath.slice(1) : specPath;
  if (stripped.startsWith(".")) return resolveRelative(filePath, stripped);
  if (
    stripped.startsWith("products/") ||
    stripped.startsWith("studies/") ||
    stripped.startsWith("shared/") ||
    stripped.startsWith("design/")
  ) {
    return normalize(stripped);
  }
  return null;
}

function resolveRelative(filePath: string, specifier: string): string {
  const stack = normalize(filePath).split("/").slice(0, -1);
  for (const part of specifier.split("/")) {
    if (part === "" || part === ".") continue;
    if (part === "..") stack.pop();
    else stack.push(part);
  }
  return stack.join("/");
}

function splitSuffix(specifier: string): { path: string; suffix: string } {
  const match = /^([^?#]*)(.*)$/.exec(specifier);
  return { path: match?.[1] ?? specifier, suffix: match?.[2] ?? "" };
}

function isUnder(resolved: string, prefix: string): boolean {
  return resolved === prefix || resolved.startsWith(`${prefix}/`);
}

function normalize(filePath: string): string {
  return filePath.replaceAll("\\", "/").replace(/^\.\//, "");
}

function extractCssImports(source: string): string[] {
  const stripped = stripCssComments(source);
  const specs: string[] = [];
  const re = /@import\s+(?:url\(\s*["']?([^"')\s]+)["']?\s*\)|["']([^"']+)["'])/g;
  for (const match of stripped.matchAll(re)) {
    const specifier = match[1] || match[2];
    if (specifier) specs.push(specifier);
  }
  return specs;
}

function stripCssComments(source: string): string {
  if (!source.includes("/*")) return source;
  let out = "";
  let inQuote: "'" | '"' | null = null;
  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i]!;
    if (inQuote) {
      out += ch;
      if (ch === "\\" && i + 1 < source.length) {
        i += 1;
        out += source[i]!;
      } else if (ch === inQuote) {
        inQuote = null;
      }
      continue;
    }
    if (ch === "\\" && i + 1 < source.length) {
      out += ch;
      i += 1;
      out += source[i]!;
      continue;
    }
    if (ch === "'" || ch === '"') {
      inQuote = ch;
      out += ch;
      continue;
    }
    if (ch === "/" && source[i + 1] === "*") {
      i += 2;
      while (i < source.length && !(source[i] === "*" && source[i + 1] === "/")) {
        i += 1;
      }
      i += 1;
      out += " ";
      continue;
    }
    out += ch;
  }
  return out;
}

function hasOnlyCssImports(source: string): boolean {
  const stripped = stripCssComments(source);
  let i = 0;
  const len = stripped.length;
  while (i < len) {
    while (i < len && /\s/.test(stripped[i]!)) i += 1;
    if (i >= len) return true;
    if (!/^@import(?:\s|["']|url\()/i.test(stripped.slice(i))) return false;
    let closedAt = -1;
    let invalid = false;
    scanCssTopLevel(
      stripped,
      (ch, idx, state) => {
        if (!state.inQuote && !state.escaped && state.paren === 0 && state.bracket === 0) {
          if (ch === "{" || ch === "}") {
            invalid = true;
            return false;
          }
          if (ch === ";") {
            closedAt = idx + 1;
            return false;
          }
        }
        return undefined;
      },
      i + "@import".length,
    );
    if (invalid || closedAt < 0) return false;
    i = closedAt;
  }
  return true;
}

function collectImportedStudyCss(
  slug: string,
  fileByPath: ReadonlyMap<string, SourceFile>,
  getSpecifiers: (file: SourceFile) => string[],
): string[] {
  const prefix = `studies/${slug}/`;
  const visited = new Set<string>();
  const cssFiles = new Set<string>();
  const queue = [`${prefix}src/StudyView.tsx`, `${prefix}src/StageView.tsx`];

  for (let head = 0; head < queue.length; head += 1) {
    const currentPath = queue[head]!;
    if (visited.has(currentPath)) continue;
    const file = fileByPath.get(currentPath);
    if (!file) continue;
    visited.add(currentPath);
    if (currentPath.endsWith(".css") && !STUDY_ENTRY_CSS_RE.test(currentPath)) {
      cssFiles.add(currentPath);
    }
    for (const specifier of getSpecifiers(file)) {
      const { path: specPath } = splitSuffix(specifier);
      if (!specPath.startsWith(".")) continue;
      const base = resolveRelative(currentPath, specPath);
      const resolved = resolveInWorkspace(base, fileByPath);
      if (resolved && resolved.startsWith(prefix)) {
        queue.push(resolved);
      }
    }
  }

  return [...cssFiles].sort();
}

function resolveInWorkspace(base: string, fileByPath: ReadonlyMap<string, SourceFile>): string | null {
  for (const ext of MODULE_EXTENSIONS) {
    const candidate = `${base}${ext}`;
    if (fileByPath.has(candidate)) return candidate;
  }
  return null;
}

function recordSymbolOwner(
  owners: Map<string, Map<string, string>>,
  symbol: string,
  slug: string,
  filePath: string,
): void {
  let bySlug = owners.get(symbol);
  if (!bySlug) {
    bySlug = new Map<string, string>();
    owners.set(symbol, bySlug);
  }
  if (!bySlug.has(slug)) bySlug.set(slug, filePath);
}

function appendSymbolCollisions(
  violations: BoundaryViolation[],
  owners: ReadonlyMap<string, ReadonlyMap<string, string>>,
  formatSpecifier: (name: string) => string,
  label: string,
): void {
  for (const symbol of [...owners.keys()].sort()) {
    const bySlug = owners.get(symbol);
    if (!bySlug || bySlug.size < 2) continue;
    const entries = [...bySlug.entries()].sort((a, b) => a[0].localeCompare(b[0]));
    for (let index = 1; index < entries.length; index += 1) {
      const [, filePath] = entries[index]!;
      const peers = entries
        .filter((_, peerIndex) => peerIndex !== index)
        .map(([, peerPath]) => peerPath)
        .join(", ");
      violations.push({
        path: filePath,
        specifier: formatSpecifier(symbol),
        reason: `${label} (also in ${peers})`,
      });
    }
  }
}

function extractCssSymbols(source: string): { classes: Set<string>; keyframes: Set<string> } {
  const stripped = stripCssComments(source);
  const classes = new Set<string>();
  const keyframes = new Set<string>();
  const blockStack: Array<"at" | "keyframes" | "rule"> = [];
  let keyframesDepth = 0;
  let ruleDepth = 0;
  let prelude = "";

  scanCssTopLevel(stripped, (ch, _idx, state) => {
    const atTop = !state.inQuote && !state.escaped && state.paren === 0 && state.bracket === 0;
    if (atTop && ch === "{") {
      if (ruleDepth > 0 || keyframesDepth > 0) {
        blockStack.push("rule");
        ruleDepth += 1;
        prelude = "";
        return;
      }
      const header = prelude.trim();
      prelude = "";
      const keyframeMatch =
        /^@(?:-webkit-)?keyframes\s+(?:"([^"]+)"|'([^']+)'|([A-Za-z_-][A-Za-z0-9_-]*))$/i.exec(
          header,
        );
      const keyframeName = keyframeMatch?.[1] || keyframeMatch?.[2] || keyframeMatch?.[3];
      if (keyframeName) {
        keyframes.add(keyframeName);
        blockStack.push("keyframes");
        keyframesDepth += 1;
      } else if (header.startsWith("@")) {
        blockStack.push("at");
      } else {
        if (header) extractTopLevelClasses(header, classes);
        blockStack.push("rule");
        ruleDepth += 1;
      }
      return;
    }
    if (atTop && ch === "}") {
      const popped = blockStack.pop();
      if (popped === "keyframes") keyframesDepth = Math.max(0, keyframesDepth - 1);
      else if (popped === "rule") ruleDepth = Math.max(0, ruleDepth - 1);
      prelude = "";
      return;
    }
    if (atTop && ch === ";" && ruleDepth === 0 && keyframesDepth === 0) {
      prelude = "";
      return;
    }
    if (ruleDepth === 0 && keyframesDepth === 0) {
      prelude += ch;
    }
  });

  return { classes, keyframes };
}

function extractTopLevelClasses(selectorList: string, out: Set<string>): void {
  for (const complex of splitTopLevel(selectorList, ",")) {
    extractClassesFromCompounds(splitCompounds(complex), 0, out);
  }
}

function extractClassesFromCompounds(
  compounds: string[],
  index: number,
  out: Set<string>,
  depth = 0,
): void {
  for (let i = index; i < compounds.length; i += 1) {
    const trimmed = compounds[i]!.trim();
    if (!trimmed) continue;

    const group = depth < 8 ? extractSelectorGroup(trimmed) : null;
    if (group !== null) {
      // 逐分支展开 compound 内首个顶层 :is(...) / :where(...)，保留前后缀并递归展开；
      // 若某分支展开后仅含全局祖先类（如 .dark），继续向后续 compound 推进。
      for (const branch of splitTopLevel(group.inner, ",")) {
        const branchCompounds = splitCompounds(branch);
        let expanded: string[];
        if (branchCompounds.length === 0) {
          const merged = `${group.prefix}${group.suffix}`.trim();
          expanded = merged ? [merged] : [];
        } else {
          expanded = [...branchCompounds];
          const lastIdx = expanded.length - 1;
          expanded[lastIdx] = `${group.prefix}${expanded[lastIdx]!}${group.suffix}`;
        }
        const branchClasses = new Set<string>();
        extractClassesFromCompounds(expanded, 0, branchClasses, depth + 1);
        if (branchClasses.size > 0) {
          for (const name of branchClasses) out.add(name);
        } else {
          extractClassesFromCompounds(compounds, i + 1, out, depth);
        }
      }
      return;
    }

    const found = extractPrimaryClassesFromCompound(trimmed);
    if (found.length > 0) {
      for (const name of found) out.add(name);
      return;
    }
  }
}

function extractPrimaryClassesFromCompound(trimmed: string): string[] {
  const stripped = stripSelectorGroupsAndAttrs(trimmed);
  const tokens = stripped.match(/\.[^\s.#:\[>+~]+/g);
  if (!tokens) return [];

  const valid: string[] = [];
  for (const token of tokens) {
    const rawName = token.slice(1);
    if (rawName.includes("\\") || !CSS_IDENT_RE.test(rawName)) continue;
    if (GLOBAL_ANCESTOR_CLASSES.has(rawName)) continue;
    valid.push(rawName);
  }
  if (valid.length === 0) return [];
  if (valid.length === 1) return valid;
  // 复合选择器（如 .chart-bar.is-on）：以首个非状态前缀类作为主命名空间，
  // 同时登记排序后的复合签名以捕获跨课题的 .a.b 与 .b.a 顺序置换冲突。
  const primary = valid.find((name) => !name.startsWith("is-")) ?? valid[0]!;
  const canonicalCompound = [...new Set(valid)].sort().join(".");
  return canonicalCompound === primary ? [primary] : [primary, canonicalCompound];
}

function extractSelectorGroup(
  compound: string,
): { prefix: string; inner: string; suffix: string } | null {
  let groupStart = -1;
  let openParen = -1;
  let innerStart = -1;
  scanCssTopLevel(compound, (ch, idx, state) => {
    if (!state.inQuote && !state.escaped && state.paren === 0 && state.bracket === 0 && ch === ":") {
      const match = /^:(?:is|where)\(/i.exec(compound.slice(idx));
      if (match) {
        groupStart = idx;
        openParen = idx + match[0].length - 1;
        innerStart = idx + match[0].length;
        return false;
      }
    }
    return undefined;
  });
  if (groupStart < 0) return null;
  let endIndex = -1;
  scanCssTopLevel(
    compound,
    (ch, idx, state) => {
      if (!state.inQuote && !state.escaped && ch === ")" && state.paren === 0) {
        endIndex = idx;
        return false;
      }
      return undefined;
    },
    openParen,
  );
  if (endIndex < 0) return null;
  return {
    prefix: compound.slice(0, groupStart),
    inner: compound.slice(innerStart, endIndex),
    suffix: compound.slice(endIndex + 1),
  };
}

function stripSelectorGroupsAndAttrs(compound: string): string {
  let out = "";
  scanCssTopLevel(compound, (ch, _idx, state) => {
    if (!state.inQuote && state.paren === 0 && state.bracket === 0 && (state.escaped || (ch !== ")" && ch !== "]"))) {
      out += ch;
    }
  });
  return out;
}

function splitTopLevel(input: string, delimiter: string): string[] {
  const parts: string[] = [];
  let start = 0;
  scanCssTopLevel(input, (ch, idx, state) => {
    if (!state.inQuote && !state.escaped && ch === delimiter && state.paren === 0 && state.bracket === 0) {
      parts.push(input.slice(start, idx));
      start = idx + 1;
    }
  });
  const tail = input.slice(start);
  if (tail) parts.push(tail);
  return parts;
}

function splitCompounds(selector: string): string[] {
  const parts: string[] = [];
  let start = 0;
  scanCssTopLevel(selector, (ch, idx, state) => {
    if (!state.inQuote && !state.escaped && state.paren === 0 && state.bracket === 0 && /[\s>+~]/.test(ch)) {
      const seg = selector.slice(start, idx).trim();
      if (seg) parts.push(seg);
      start = idx + 1;
    }
  });
  const tail = selector.slice(start).trim();
  if (tail) parts.push(tail);
  return parts;
}

function extractTsSpecifiers(filePath: string, source: string): string[] {
  if (!TS_SPECIFIER_HINT_RE.test(source)) return [];
  const kind = scriptKind(filePath);
  const sourceFile = ts.createSourceFile(filePath, source, ts.ScriptTarget.Latest, false, kind);
  const specs: string[] = [];
  const visit = (node: ts.Node) => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) {
      const value = readStaticString(node.moduleSpecifier);
      if (value !== null) specs.push(value);
    }
    if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
      const value = readStaticString(node.argument.literal);
      if (value !== null) specs.push(value);
    }
    if (
      ts.isImportEqualsDeclaration(node) &&
      ts.isExternalModuleReference(node.moduleReference) &&
      node.moduleReference.expression
    ) {
      const value = readStaticString(node.moduleReference.expression);
      if (value !== null) specs.push(value);
    }
    if (ts.isCallExpression(node)) {
      if (node.expression.kind === ts.SyntaxKind.ImportKeyword || isRequireCall(node)) {
        const value = node.arguments[0] ? readStaticString(node.arguments[0]) : null;
        if (value !== null) specs.push(value);
      }
      if (isImportMetaGlob(node)) {
        const arg = node.arguments[0];
        if (arg) collectGlobSpecifiers(arg, specs);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return specs;
}

function readStaticString(node: ts.Node): string | null {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
    return node.text;
  }
  return null;
}

function isRequireCall(node: ts.CallExpression): boolean {
  return ts.isIdentifier(node.expression) && node.expression.text === "require";
}

function collectGlobSpecifiers(arg: ts.Expression, specs: string[]): void {
  const single = readStaticString(arg);
  if (single !== null) {
    specs.push(single);
    return;
  }
  if (ts.isArrayLiteralExpression(arg)) {
    for (const element of arg.elements) {
      const value = readStaticString(element);
      if (value !== null) specs.push(value);
    }
  }
}

function isImportMetaGlob(node: ts.CallExpression): boolean {
  const expr = node.expression;
  if (!ts.isPropertyAccessExpression(expr) || expr.name.text !== "glob") return false;
  return ts.isMetaProperty(expr.expression) && expr.expression.keywordToken === ts.SyntaxKind.ImportKeyword;
}

function scriptKind(filePath: string): ts.ScriptKind {
  if (filePath.endsWith(".tsx")) return ts.ScriptKind.TSX;
  if (filePath.endsWith(".jsx")) return ts.ScriptKind.JSX;
  if (filePath.endsWith(".js") || filePath.endsWith(".mjs") || filePath.endsWith(".cjs")) {
    return ts.ScriptKind.JS;
  }
  return ts.ScriptKind.TS;
}
