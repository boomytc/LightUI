type ListItem = {
  text: string;
  children: Block[];
};

export type Block =
  | { type: "h"; level: 1 | 2 | 3; text: string; id?: string }
  | { type: "p"; text: string }
  | { type: "hr" }
  | { type: "quote"; text: string }
  | { type: "ul"; items: ListItem[] }
  | { type: "ol"; start?: number; items: ListItem[] }
  | { type: "pre"; code: string; lang: string }
  | { type: "math"; expr: string }
  | { type: "table"; headers: string[]; rows: string[][] };

export type MathNode =
  | { kind: "text"; value: string }
  | { kind: "op"; value: string }
  | { kind: "sup"; children: MathNode[] }
  | { kind: "sub"; children: MathNode[] }
  | { kind: "frac"; num: MathNode[]; den: MathNode[] }
  | { kind: "sqrt"; children: MathNode[] }
  | { kind: "mathText"; value: string }
  | { kind: "tilde"; children: MathNode[] }
  | { kind: "fn"; value: string }
  | { kind: "num"; value: string }
  | { kind: "var"; value: string }
  | { kind: "punct"; value: string }
  | { kind: "slash" }
  | { kind: "group"; children: MathNode[] };

export type InlineNode =
  | { kind: "text"; value: string }
  | { kind: "br" }
  | { kind: "code"; value: string }
  | { kind: "math"; expr: string }
  | { kind: "link"; href: string; internal: boolean; children: InlineNode[] }
  | { kind: "strong"; children: InlineNode[] }
  | { kind: "del"; children: InlineNode[] }
  | { kind: "em"; children: InlineNode[] };

export type CodeToken = {
  kind: "plain" | "comment" | "string" | "keyword" | "number" | "func";
  value: string;
};

const DEF = /^\*\*(.+?)\*\*[：:]\s*(.*)$/;

export function asDefs(items: ListItem[]): { name: string; text: string }[] | null {
  if (items.length === 0 || items.some((item) => item.children.length > 0)) return null;
  const defs = items.map((item) => {
    const match = DEF.exec(item.text);
    return match?.[1] != null ? { name: match[1], text: match[2] ?? "" } : null;
  });
  if (defs.some((d) => !d)) return null;
  return defs as { name: string; text: string }[];
}

const MATH_SYMBOLS: Readonly<Record<string, string>> = {
  cdot: "·",
  times: "×",
  leftarrow: "←",
  to: "→",
  rightarrow: "→",
  le: "≤",
  leq: "≤",
  ge: "≥",
  geq: "≥",
  approx: "≈",
  ne: "≠",
  neq: "≠",
  pm: "±",
  infty: "∞",
  circ: "°",
  Delta: "Δ",
  zeta: "ζ",
  theta: "θ",
  sigma: "σ",
  lambda: "λ",
  pi: "π",
  alpha: "α",
  beta: "β",
  gamma: "γ",
  omega: "ω",
  "%": "%",
  "{": "{",
  "}": "}",
  ",": "\u2009",
  ";": "\u2004",
  " ": " ",
};

const SPACED_MATH_OPS = new Set([
  "cdot",
  "times",
  "leftarrow",
  "to",
  "rightarrow",
  "le",
  "leq",
  "ge",
  "geq",
  "approx",
  "ne",
  "neq",
]);

const MATH_FUNCTIONS = new Set([
  "ln",
  "log",
  "min",
  "max",
  "sin",
  "cos",
  "tan",
  "exp",
  "lim",
  "round",
]);

const BR_STICKY_RE = /<br\s*\/?>/iy;

function isAsciiLetter(code: number): boolean {
  return (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
}

function isAsciiDigit(code: number): boolean {
  return code >= 48 && code <= 57;
}

function readLatexCommand(src: string, start: number): { cmd: string; end: number } {
  if (start + 1 >= src.length) return { cmd: "", end: start + 1 };
  let j = start + 1;
  if (isAsciiLetter(src.charCodeAt(j))) {
    while (j < src.length && isAsciiLetter(src.charCodeAt(j))) j += 1;
    return { cmd: src.slice(start + 1, j), end: j };
  }
  return { cmd: src[j]!, end: j + 1 };
}

/** 读取 LaTeX 花括号或单记号参数；未闭合花括号保留至末尾，不再截断最后字符。 */
export function readBraced(src: string, start: number): { content: string; next: number } {
  let i = start;
  while (i < src.length && src[i] === " ") i += 1;
  if (src[i] === "{") {
    let depth = 1;
    let j = i + 1;
    while (j < src.length && depth > 0) {
      if (src[j] === "\\" && j + 1 < src.length) {
        j += 2;
        continue;
      }
      if (src[j] === "{") depth += 1;
      else if (src[j] === "}") depth -= 1;
      j += 1;
    }
    const contentEnd = depth === 0 ? Math.max(i + 1, j - 1) : j;
    return { content: src.slice(i + 1, contentEnd), next: j };
  }
  if (src[i] === "\\") {
    const { end } = readLatexCommand(src, i);
    return { content: src.slice(i, end), next: end };
  }
  return { content: src[i] ?? "", next: Math.min(src.length, i + 1) };
}

export function parseMathTokens(expr: string): MathNode[] {
  const nodes: MathNode[] = [];
  let i = 0;
  let prevWasOpOrStart = true;

  const pushSpacedOp = (symbol: string) => {
    nodes.push({ kind: "op", value: symbol });
    prevWasOpOrStart = true;
  };

  while (i < expr.length) {
    const ch = expr[i]!;

    if (ch === " " || ch === "\t" || ch === "\n") {
      i += 1;
      continue;
    }

    if (ch === "^" || ch === "_") {
      const isSup = ch === "^";
      const { content, next } = readBraced(expr, i + 1);
      i = next;
      if (isSup && content.trim() === "\\circ") {
        nodes.push({ kind: "text", value: "°" });
      } else if (isSup) {
        nodes.push({ kind: "sup", children: parseMathTokens(content) });
      } else {
        nodes.push({ kind: "sub", children: parseMathTokens(content) });
      }
      prevWasOpOrStart = false;
      continue;
    }

    if (ch === "\\") {
      const { cmd, end } = readLatexCommand(expr, i);
      i = end;

      if (cmd === "frac") {
        const num = readBraced(expr, i);
        const den = readBraced(expr, num.next);
        i = den.next;
        nodes.push({
          kind: "frac",
          num: parseMathTokens(num.content),
          den: parseMathTokens(den.content),
        });
        prevWasOpOrStart = false;
        continue;
      }

      if (cmd === "sqrt") {
        const arg = readBraced(expr, i);
        i = arg.next;
        nodes.push({ kind: "sqrt", children: parseMathTokens(arg.content) });
        prevWasOpOrStart = false;
        continue;
      }

      if (cmd === "text" || cmd === "mathrm" || cmd === "operatorname") {
        const arg = readBraced(expr, i);
        i = arg.next;
        nodes.push({ kind: "mathText", value: arg.content });
        prevWasOpOrStart = false;
        continue;
      }

      if (cmd === "tilde") {
        const arg = readBraced(expr, i);
        i = arg.next;
        nodes.push({ kind: "tilde", children: parseMathTokens(arg.content) });
        prevWasOpOrStart = false;
        continue;
      }

      if (MATH_FUNCTIONS.has(cmd)) {
        nodes.push({ kind: "fn", value: cmd });
        prevWasOpOrStart = false;
        continue;
      }

      // 必须使用 Object.hasOwn 防止 \toString / \constructor 命中 Object.prototype
      if (Object.hasOwn(MATH_SYMBOLS, cmd)) {
        const sym = MATH_SYMBOLS[cmd]!;
        if (SPACED_MATH_OPS.has(cmd)) {
          pushSpacedOp(sym);
        } else {
          nodes.push({ kind: "text", value: sym });
          prevWasOpOrStart = false;
        }
        continue;
      }

      nodes.push({ kind: "text", value: cmd });
      prevWasOpOrStart = false;
      continue;
    }

    if (ch === "{") {
      const group = readBraced(expr, i);
      i = group.next;
      nodes.push({ kind: "group", children: parseMathTokens(group.content) });
      prevWasOpOrStart = false;
      continue;
    }

    if (ch === "=" || ch === "+" || ch === "<" || ch === ">") {
      pushSpacedOp(ch);
      i += 1;
      continue;
    }

    if (ch === "-") {
      if (prevWasOpOrStart) {
        nodes.push({ kind: "text", value: "−" });
      } else {
        pushSpacedOp("−");
      }
      i += 1;
      continue;
    }

    if (ch === "(" || ch === "[" || ch === "|") {
      nodes.push({ kind: "text", value: ch });
      prevWasOpOrStart = ch !== "|";
      i += 1;
      continue;
    }

    if (ch === ")" || ch === "]") {
      nodes.push({ kind: "text", value: ch });
      prevWasOpOrStart = false;
      i += 1;
      continue;
    }

    if (ch === "," || ch === ":") {
      nodes.push({ kind: "punct", value: ch });
      prevWasOpOrStart = true;
      i += 1;
      continue;
    }

    if (ch === "/") {
      nodes.push({ kind: "slash" });
      prevWasOpOrStart = true;
      i += 1;
      continue;
    }

    const code = expr.charCodeAt(i);
    if (isAsciiDigit(code)) {
      let j = i + 1;
      while (j < expr.length && isAsciiDigit(expr.charCodeAt(j))) j += 1;
      if (j + 1 < expr.length && expr.charCodeAt(j) === 46 && isAsciiDigit(expr.charCodeAt(j + 1))) {
        j += 2;
        while (j < expr.length && isAsciiDigit(expr.charCodeAt(j))) j += 1;
      }
      nodes.push({ kind: "num", value: expr.slice(i, j) });
      i = j;
      prevWasOpOrStart = false;
      continue;
    }

    if (isAsciiLetter(code)) {
      let j = i + 1;
      while (j < expr.length && isAsciiLetter(expr.charCodeAt(j))) j += 1;
      nodes.push({ kind: "var", value: expr.slice(i, j) });
      i = j;
      prevWasOpOrStart = false;
      continue;
    }

    nodes.push({ kind: "text", value: ch });
    i += 1;
    prevWasOpOrStart = false;
  }

  return nodes;
}

/** 仅允许站内相对路径与安全协议（http/https/mailto），拦截 javascript:/data:/vbscript:。 */
export function sanitizeHref(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  // 移除控制字符后再做协议判定，防止 "java\tscript:" 绕过
  const normalized = trimmed.replace(/[\u0000-\u001f\u007f]+/g, "");
  if (!normalized) return null;
  // 禁止协议相对 URL（//evil.com、/\evil.com、\\evil.com）被误判为站内路径
  if (/^[/\\]{2}/.test(normalized)) return null;
  if (
    normalized.startsWith("/") ||
    normalized.startsWith("#") ||
    normalized.startsWith("?") ||
    normalized.startsWith("./") ||
    normalized.startsWith("../")
  ) {
    return normalized;
  }
  const schemeMatch = /^([A-Za-z][A-Za-z0-9+.-]*):/.exec(normalized);
  if (!schemeMatch) return normalized;
  const scheme = schemeMatch[1]!.toLowerCase();
  if (scheme === "http" || scheme === "https" || scheme === "mailto") {
    return normalized;
  }
  return null;
}

function findMathClose(text: string, start: number): number {
  if (start >= text.length || text[start] === " ") return -1;
  for (let i = start; i < text.length; i += 1) {
    if (text[i] === "\\" && i + 1 < text.length) {
      i += 1;
      continue;
    }
    if (text[i] === "$") {
      if (i > start && text[i - 1] !== " ") return i;
      return -1;
    }
  }
  return -1;
}

function findInlineClose(text: string, start: number, marker: string): number {
  let i = start;
  while (i < text.length) {
    if (text[i] === "`") {
      const endCode = text.indexOf("`", i + 1);
      if (endCode !== -1) {
        i = endCode + 1;
        continue;
      }
    }
    if (text[i] === "$" && text[i + 1] !== "$") {
      const endMath = findMathClose(text, i + 1);
      if (endMath !== -1) {
        i = endMath + 1;
        continue;
      }
    }
    if (text.startsWith(marker, i)) {
      if (marker === "*" && text[i + 1] === "*") {
        i += 2;
        continue;
      }
      if (marker === "*" && text[i - 1] === " ") {
        i += 1;
        continue;
      }
      return i;
    }
    i += 1;
  }
  return -1;
}

function findLinkEnd(text: string, start: number): { label: string; href: string; next: number } | null {
  let i = start + 1;
  let bracketDepth = 1;
  while (i < text.length && bracketDepth > 0) {
    if (text[i] === "`") {
      const endCode = text.indexOf("`", i + 1);
      if (endCode !== -1) {
        i = endCode + 1;
        continue;
      }
    }
    if (text[i] === "[") bracketDepth += 1;
    else if (text[i] === "]") bracketDepth -= 1;
    i += 1;
  }
  if (bracketDepth !== 0 || text[i] !== "(") return null;
  const label = text.slice(start + 1, i - 1);
  let j = i + 1;
  let parenDepth = 1;
  while (j < text.length && parenDepth > 0) {
    if (text[j] === "(") parenDepth += 1;
    else if (text[j] === ")") parenDepth -= 1;
    j += 1;
  }
  if (parenDepth !== 0) return null;
  const href = text.slice(i + 1, j - 1).trim();
  if (!href) return null;
  return { label, href, next: j };
}

export function parseInline(text: string): InlineNode[] {
  const parts: InlineNode[] = [];
  let plainStart = 0;
  let i = 0;

  const flushPlain = (end: number) => {
    if (end > plainStart) {
      parts.push({ kind: "text", value: text.slice(plainStart, end) });
    }
  };

  while (i < text.length) {
    if (text[i] === "<") {
      BR_STICKY_RE.lastIndex = i;
      const brMatch = BR_STICKY_RE.exec(text);
      if (brMatch) {
        flushPlain(i);
        parts.push({ kind: "br" });
        i += brMatch[0].length;
        plainStart = i;
        continue;
      }
    }

    if (text[i] === "`") {
      const end = text.indexOf("`", i + 1);
      if (end > i + 1) {
        flushPlain(i);
        parts.push({ kind: "code", value: text.slice(i + 1, end) });
        i = end + 1;
        plainStart = i;
        continue;
      }
    }

    if (text[i] === "$" && text[i + 1] !== "$") {
      const end = findMathClose(text, i + 1);
      if (end > i + 1) {
        flushPlain(i);
        parts.push({ kind: "math", expr: text.slice(i + 1, end) });
        i = end + 1;
        plainStart = i;
        continue;
      }
    }

    if (text[i] === "[") {
      const link = findLinkEnd(text, i);
      if (link) {
        flushPlain(i);
        const safeHref = sanitizeHref(link.href);
        if (safeHref !== null) {
          parts.push({
            kind: "link",
            href: safeHref,
            internal: safeHref.startsWith("/"),
            children: parseInline(link.label),
          });
        } else {
          parts.push(...parseInline(link.label));
        }
        i = link.next;
        plainStart = i;
        continue;
      }
    }

    if (text.startsWith("**", i)) {
      const end = findInlineClose(text, i + 2, "**");
      if (end > i + 2) {
        flushPlain(i);
        parts.push({ kind: "strong", children: parseInline(text.slice(i + 2, end)) });
        i = end + 2;
        plainStart = i;
        continue;
      }
    }

    if (text.startsWith("~~", i)) {
      const end = findInlineClose(text, i + 2, "~~");
      if (end > i + 2) {
        flushPlain(i);
        parts.push({ kind: "del", children: parseInline(text.slice(i + 2, end)) });
        i = end + 2;
        plainStart = i;
        continue;
      }
    }

    if (text[i] === "*" && text[i + 1] !== "*" && text[i + 1] !== " ") {
      const end = findInlineClose(text, i + 1, "*");
      if (end > i + 1) {
        flushPlain(i);
        parts.push({ kind: "em", children: parseInline(text.slice(i + 1, end)) });
        i = end + 1;
        plainStart = i;
        continue;
      }
    }

    i += 1;
  }

  flushPlain(text.length);
  return parts;
}

const CODE_HIGHLIGHT_RE =
  /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)|(\b(?:function|return|const|let|var|if|else|switch|case|break|for|while|import|export|from|type|interface|as|true|false|null|undefined|boolean|string|number|void)\b)|(\b\d+(?:\.\d+)?(?:ms|px|rem|ch|%)?\b)|(\b[A-Za-z_$][A-Za-z0-9_$]*(?=\s*\())/g;

export function tokenizeCode(code: string): CodeToken[] {
  const tokens: CodeToken[] = [];
  CODE_HIGHLIGHT_RE.lastIndex = 0;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = CODE_HIGHLIGHT_RE.exec(code)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ kind: "plain", value: code.slice(lastIndex, match.index) });
    }
    const [token, comment, str, keyword, num, func] = match;
    if (comment) tokens.push({ kind: "comment", value: comment });
    else if (str) tokens.push({ kind: "string", value: str });
    else if (keyword) tokens.push({ kind: "keyword", value: keyword });
    else if (num) tokens.push({ kind: "number", value: num });
    else if (func) tokens.push({ kind: "func", value: func });
    else tokens.push({ kind: "plain", value: token });
    lastIndex = match.index + token.length;
  }

  if (lastIndex < code.length) {
    tokens.push({ kind: "plain", value: code.slice(lastIndex) });
  }
  return tokens;
}

export function splitTableRow(line: string): string[] {
  const trimmed = line.trim();
  const inner = trimmed.startsWith("|") ? trimmed.slice(1) : trimmed;
  const content = inner.endsWith("|") ? inner.slice(0, -1) : inner;
  const cells: string[] = [];
  let buf = "";
  let inCode = false;
  let inMath = false;

  for (let i = 0; i < content.length; i += 1) {
    const ch = content[i]!;
    if (ch === "\\" && i + 1 < content.length && content[i + 1] === "|") {
      buf += "|";
      i += 1;
      continue;
    }
    if (ch === "`" && !inMath) {
      inCode = !inCode;
      buf += ch;
      continue;
    }
    if (ch === "$" && !inCode) {
      inMath = !inMath;
      buf += ch;
      continue;
    }
    if (ch === "|" && !inCode && !inMath) {
      cells.push(buf.trim());
      buf = "";
      continue;
    }
    buf += ch;
  }
  cells.push(buf.trim());
  return cells;
}

function slugifyHeading(text: string): string {
  const plain = text
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[`*_~$]/g, "")
    .trim()
    .toLowerCase();
  const slug = plain
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "section";
}

const HR_RE = /^\s*(?:-(?:\s*-){2,}|\*(?:\s*\*){2,}|_(?:\s*_){2,})\s*$/;
const UL_RE = /^([ \t]*)[-*]\s+(.*)$/;
const OL_RE = /^([ \t]*)(\d+)\.\s+(.*)$/;
const TABLE_SEP_RE = /^\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)*\|?\s*$/;
const BLOCK_START_RE = /^(#{1,3}\s+|\s*```|\s*\$\$|\||\s*[-*]\s+|\s*\d+\.\s+|\s*>\s+)/;

function lineIndent(line: string): number {
  let count = 0;
  for (let i = 0; i < line.length; i += 1) {
    if (line[i] === " ") count += 1;
    else if (line[i] === "\t") count += 2;
    else break;
  }
  return count;
}

function stripIndent(line: string, columns: number): string {
  let i = 0;
  let removed = 0;
  while (i < line.length && removed < columns) {
    if (line[i] === " ") {
      removed += 1;
      i += 1;
    } else if (line[i] === "\t") {
      removed += 2;
      i += 1;
    } else {
      break;
    }
  }
  return line.slice(i);
}

function dedentLines(lines: string[]): string[] {
  let minIndent = Infinity;
  for (const line of lines) {
    if (!line.trim()) continue;
    const indent = lineIndent(line);
    if (indent < minIndent) minIndent = indent;
  }
  if (!Number.isFinite(minIndent) || minIndent <= 0) return lines;
  return lines.map((line) => (line.trim() ? stripIndent(line, minIndent) : ""));
}

function matchListItem(
  line: string,
  kind: "ul" | "ol",
): { indent: number; number?: number; text: string } | null {
  if (HR_RE.test(line)) return null;
  if (kind === "ul") {
    const match = UL_RE.exec(line);
    if (!match) return null;
    return { indent: lineIndent(match[1] ?? ""), text: match[2] ?? "" };
  }
  const match = OL_RE.exec(line);
  if (!match) return null;
  return { indent: lineIndent(match[1] ?? ""), number: Number(match[2]), text: match[3] ?? "" };
}

function isNestedBlockStart(trimmed: string): boolean {
  return (
    HR_RE.test(trimmed) ||
    trimmed.startsWith("```") ||
    trimmed.startsWith("$$") ||
    trimmed.startsWith("> ") ||
    trimmed.startsWith("|") ||
    /^[-*]\s+/.test(trimmed) ||
    /^\d+\.\s+/.test(trimmed)
  );
}

function allocateHeadingId(base: string, headingCounts: Map<string, number>, usedIds: Set<string>): string {
  let seen = headingCounts.get(base) ?? 0;
  let candidate = seen === 0 ? base : `${base}-${seen + 1}`;
  while (usedIds.has(candidate)) {
    seen += 1;
    candidate = `${base}-${seen + 1}`;
  }
  headingCounts.set(base, seen + 1);
  usedIds.add(candidate);
  return candidate;
}

function parseList(
  lines: string[],
  startIndex: number,
  kind: "ul" | "ol",
  baseIndent: number,
  headingCounts: Map<string, number>,
  usedIds: Set<string>,
): { block: Extract<Block, { type: "ul" | "ol" }>; nextIndex: number } {
  const items: ListItem[] = [];
  let startNumber: number | undefined;
  let i = startIndex;

  while (i < lines.length) {
    const matched = matchListItem(lines[i] ?? "", kind);
    if (!matched || matched.indent !== baseIndent) break;
    if (kind === "ol" && startNumber === undefined) {
      startNumber = matched.number;
    }

    const textLines: string[] = [matched.text];
    const childLines: string[] = [];
    let hasChildBlocks = false;
    let inFence = false;
    let inMath = false;
    i += 1;

    while (i < lines.length) {
      const cur = lines[i] ?? "";
      const curTrimmed = cur.trim();

      if (inFence) {
        childLines.push(cur);
        if (curTrimmed.startsWith("```")) inFence = false;
        i += 1;
        continue;
      }
      if (inMath) {
        childLines.push(cur);
        if (curTrimmed.endsWith("$$")) inMath = false;
        i += 1;
        continue;
      }

      if (!curTrimmed) {
        let look = i + 1;
        while (look < lines.length && !(lines[look] ?? "").trim()) look += 1;
        const nextLine = lines[look];
        if (nextLine !== undefined && lineIndent(nextLine) > baseIndent) {
          hasChildBlocks = true;
          childLines.push("");
          i += 1;
          continue;
        }
        const sibling = nextLine !== undefined ? matchListItem(nextLine, kind) : null;
        if (sibling && sibling.indent === baseIndent) {
          i = look;
        }
        break;
      }

      const curIndent = lineIndent(cur);
      if (curIndent <= baseIndent) break;

      if (!hasChildBlocks && !isNestedBlockStart(curTrimmed)) {
        textLines.push(curTrimmed);
      } else {
        hasChildBlocks = true;
        childLines.push(cur);
        if (curTrimmed.startsWith("```")) {
          inFence = true;
        } else if (curTrimmed.startsWith("$$") && !(curTrimmed.length > 4 && curTrimmed.endsWith("$$"))) {
          inMath = true;
        }
      }
      i += 1;
    }

    const children =
      childLines.length > 0 ? parseLines(dedentLines(childLines), headingCounts, usedIds) : [];
    items.push({ text: textLines.join(" ").trim(), children });
  }

  if (kind === "ol") {
    return { block: { type: "ol", start: startNumber, items }, nextIndex: i };
  }
  return { block: { type: "ul", items }, nextIndex: i };
}

function parseLines(
  lines: string[],
  headingCounts: Map<string, number>,
  usedIds: Set<string>,
): Block[] {
  const blocks: Block[] = [];
  let i = 0;

  const flushPara = (buf: string[]) => {
    const text = buf.join(" ").trim();
    if (text) blocks.push({ type: "p", text });
    buf.length = 0;
  };

  while (i < lines.length) {
    const line = lines[i] ?? "";
    const trimmed = line.trim();

    if (trimmed.startsWith("```")) {
      const lang = trimmed.slice(3).trim().split(/\s+/)[0] ?? "";
      const buf: string[] = [];
      i += 1;
      while (i < lines.length && !(lines[i] ?? "").trim().startsWith("```")) {
        buf.push(lines[i] ?? "");
        i += 1;
      }
      i += 1;
      blocks.push({ type: "pre", code: buf.join("\n"), lang });
      continue;
    }

    if (trimmed.startsWith("$$")) {
      if (trimmed.length > 4 && trimmed.endsWith("$$")) {
        blocks.push({ type: "math", expr: trimmed.slice(2, -2).trim() });
        i += 1;
        continue;
      }
      const buf: string[] = [];
      const firstRest = trimmed.slice(2).trim();
      if (firstRest) buf.push(firstRest);
      i += 1;
      while (i < lines.length) {
        const cur = (lines[i] ?? "").trim();
        if (cur.endsWith("$$")) {
          const tail = cur.slice(0, -2).trim();
          if (tail) buf.push(tail);
          i += 1;
          break;
        }
        buf.push(lines[i] ?? "");
        i += 1;
      }
      blocks.push({ type: "math", expr: buf.join("\n").trim() });
      continue;
    }

    if (/^\s*>\s+/.test(line)) {
      const quotes: string[] = [];
      while (i < lines.length && /^\s*>\s+/.test(lines[i] ?? "")) {
        quotes.push((lines[i] ?? "").replace(/^\s*>\s+/, ""));
        i += 1;
      }
      blocks.push({ type: "quote", text: quotes.join(" ") });
      continue;
    }

    const heading = /^(#{1,3})\s+(.+)$/.exec(line);
    if (heading?.[1] && heading[2]) {
      const level = heading[1].length as 1 | 2 | 3;
      const id =
        level >= 2
          ? allocateHeadingId(slugifyHeading(heading[2]), headingCounts, usedIds)
          : undefined;
      blocks.push({ type: "h", level, text: heading[2], id });
      i += 1;
      continue;
    }

    if (line.startsWith("|") && TABLE_SEP_RE.test(lines[i + 1] ?? "")) {
      const headers = splitTableRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && (lines[i] ?? "").startsWith("|")) {
        rows.push(splitTableRow(lines[i] ?? ""));
        i += 1;
      }
      blocks.push({ type: "table", headers, rows });
      continue;
    }

    if (HR_RE.test(line)) {
      blocks.push({ type: "hr" });
      i += 1;
      continue;
    }

    const ulMatch = matchListItem(line, "ul");
    if (ulMatch) {
      const parsed = parseList(lines, i, "ul", ulMatch.indent, headingCounts, usedIds);
      blocks.push(parsed.block);
      i = parsed.nextIndex;
      continue;
    }

    const olMatch = matchListItem(line, "ol");
    if (olMatch) {
      const parsed = parseList(lines, i, "ol", olMatch.indent, headingCounts, usedIds);
      blocks.push(parsed.block);
      i = parsed.nextIndex;
      continue;
    }

    if (!trimmed) {
      i += 1;
      continue;
    }

    const para: string[] = [line];
    i += 1;
    while (
      i < lines.length &&
      (lines[i] ?? "").trim() &&
      !HR_RE.test(lines[i] ?? "") &&
      !BLOCK_START_RE.test(lines[i] ?? "")
    ) {
      para.push(lines[i] ?? "");
      i += 1;
    }
    flushPara(para);
  }

  return blocks;
}

export function parseMarkdown(md: string): Block[] {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  return parseLines(lines, new Map<string, number>(), new Set<string>());
}
