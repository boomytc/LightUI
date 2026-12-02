import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Check, Copy } from "lucide-react";
import { messages } from "./i18n";
import {
  asDefs,
  parseInline,
  parseMarkdown,
  parseMathTokens,
  tokenizeCode,
  type Block,
  type CodeToken,
  type InlineNode,
  type MathNode,
} from "./markdown-parser";
import { navigate } from "./nav";
import type { Locale } from "./prefs";

function renderMathTree(nodes: readonly MathNode[], keyPrefix = "m"): ReactNode[] {
  return nodes.map((node, index) => {
    const key = `${keyPrefix}-${index}`;
    switch (node.kind) {
      case "text":
        return <span key={key}>{node.value}</span>;
      case "op":
        return (
          <span key={key} className="lab-math-op">
            {node.value}
          </span>
        );
      case "sup":
        return (
          <sup key={key} className="lab-math-sup">
            {renderMathTree(node.children, `${key}-sup`)}
          </sup>
        );
      case "sub":
        return (
          <sub key={key} className="lab-math-sub">
            {renderMathTree(node.children, `${key}-sub`)}
          </sub>
        );
      case "frac":
        return (
          <span key={key} className="lab-frac">
            <span className="lab-frac-num">{renderMathTree(node.num, `${key}-fn`)}</span>
            <span className="lab-frac-den">{renderMathTree(node.den, `${key}-fd`)}</span>
          </span>
        );
      case "sqrt":
        return (
          <span key={key} className="lab-sqrt">
            <span className="lab-sqrt-sign" aria-hidden="true">√</span>
            <span className="lab-sqrt-body">{renderMathTree(node.children, `${key}-sq`)}</span>
          </span>
        );
      case "mathText":
        return (
          <span key={key} className="lab-math-text">
            {node.value}
          </span>
        );
      case "tilde":
        return (
          <span key={key} className="lab-math-var">
            {renderMathTree(node.children, `${key}-tl`)}
            {"\u0303"}
          </span>
        );
      case "fn":
        return (
          <span key={key} className="lab-math-fn">
            {node.value}
          </span>
        );
      case "num":
        return (
          <span key={key} className="lab-math-num">
            {node.value}
          </span>
        );
      case "var":
        return (
          <var key={key} className="lab-math-var">
            {node.value}
          </var>
        );
      case "punct":
        return (
          <span key={key} className="mr-[0.18em]">
            {node.value}
          </span>
        );
      case "slash":
        return (
          <span key={key} className="mx-[0.1em]">
            /
          </span>
        );
      case "group":
        return <span key={key}>{renderMathTree(node.children, `${key}-g`)}</span>;
    }
  });
}

function MathExpr({ expr, block = false }: { expr: string; block?: boolean }) {
  const rendered = useMemo(() => renderMathTree(parseMathTokens(expr.trim())), [expr]);
  if (block) {
    return (
      <div className="lab-math-block overflow-x-auto rounded-xl border border-border/70 bg-surface-2/50 px-5 py-3.5 text-center text-[0.9375rem] text-fg">
        <span className="lab-math inline-flex items-center">{rendered}</span>
      </div>
    );
  }
  return <span className="lab-math">{rendered}</span>;
}

function renderInlineNodes(nodes: readonly InlineNode[], keyPrefix = "in"): ReactNode[] {
  return nodes.map((node, index) => {
    const key = `${keyPrefix}-${index}`;
    switch (node.kind) {
      case "text":
        return node.value;
      case "br":
        return <br key={key} />;
      case "code":
        return (
          <code
            key={key}
            className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[0.86em] text-fg"
          >
            {node.value}
          </code>
        );
      case "math":
        return <MathExpr key={key} expr={node.expr} />;
      case "link":
        return (
          <a
            key={key}
            href={node.href}
            className="font-medium text-accent underline-offset-2 hover:underline"
            onClick={
              node.internal
                ? (e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                    e.preventDefault();
                    navigate(node.href);
                  }
                : undefined
            }
          >
            {renderInlineNodes(node.children, `${key}-a`)}
          </a>
        );
      case "strong":
        return (
          <strong key={key} className="font-semibold text-fg">
            {renderInlineNodes(node.children, `${key}-b`)}
          </strong>
        );
      case "del":
        return (
          <del key={key} className="text-fg-subtle line-through">
            {renderInlineNodes(node.children, `${key}-s`)}
          </del>
        );
      case "em":
        return (
          <em key={key} className="italic text-fg">
            {renderInlineNodes(node.children, `${key}-i`)}
          </em>
        );
    }
  });
}

function inline(text: string): ReactNode[] {
  return renderInlineNodes(parseInline(text));
}

const PLAIN_CODE_LANGS = new Set(["text", "txt", "plain", "ascii", "markdown", "md"]);
const CODE_TOKEN_CLASS: Readonly<Record<Exclude<CodeToken["kind"], "plain">, string>> = {
  comment: "italic text-white/40",
  string: "text-emerald-400",
  keyword: "font-medium text-sky-300",
  number: "text-amber-300",
  func: "text-purple-300",
};

export function CodeBlock({
  code,
  filename,
  lang,
  locale,
  copyLabel,
  copiedLabel,
}: {
  code: string;
  filename?: string;
  lang?: string;
  locale?: Locale;
  copyLabel?: string;
  copiedLabel?: string;
}) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);
  const localizedCopy = locale ? messages(locale) : null;
  const resolvedCopyLabel = copyLabel ?? localizedCopy?.copyCode ?? "Copy";
  const resolvedCopiedLabel = copiedLabel ?? localizedCopy?.copiedCode ?? "Copied";
  const normalizedLang = (lang ?? "").trim().toLowerCase();
  const headerLabel = filename ?? (normalizedLang || (locale === "zh" ? "代码" : "code"));
  const shouldHighlight = !normalizedLang || !PLAIN_CODE_LANGS.has(normalizedLang);

  const highlighted = useMemo(
    () => (shouldHighlight ? tokenizeCode(code) : null),
    [code, shouldHighlight],
  );

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => {
        setCopied(false);
        timerRef.current = null;
      }, 1600);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="group relative overflow-hidden rounded-xl border border-border bg-[#12141a] p-4 text-[#e2e4ea] sm:p-5">
      <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-2.5">
        <span className="font-mono text-[0.8125rem] text-white/60">
          {headerLabel}
        </span>
        <button
          type="button"
          onClick={copy}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[0.8125rem] font-medium text-white/80 transition-colors duration-150 hover:bg-white/10 hover:text-white"
        >
          {copied ? <Check className="size-3.5 text-emerald-400" /> : <Copy className="size-3.5" />}
          <span>{copied ? resolvedCopiedLabel : resolvedCopyLabel}</span>
        </button>
      </div>
      <pre className="overflow-x-auto font-mono text-[0.8125rem] leading-[1.65] text-[#dcdfe6]">
        {highlighted
          ? highlighted.map((tok, idx) =>
              tok.kind === "plain" ? (
                tok.value
              ) : (
                <span key={idx} className={CODE_TOKEN_CLASS[tok.kind]}>
                  {tok.value}
                </span>
              ),
            )
          : code}
      </pre>
    </div>
  );
}

function renderBlocks(blocks: Block[], locale?: Locale, nested = false): ReactNode {
  return blocks.map((block, i) => {
    if (block.type === "h") {
      const cls =
        block.level === 1
          ? "text-[1.5rem] font-semibold leading-tight tracking-[-0.025em] text-fg"
          : block.level === 2
            ? "pt-6 text-[1.125rem] font-semibold leading-snug tracking-[-0.02em] text-fg"
            : "pt-3 text-[0.9375rem] font-semibold leading-snug text-fg";
      const Tag = `h${block.level}` as const;
      return (
        <Tag key={i} id={block.id} className={cls}>
          {inline(block.text)}
        </Tag>
      );
    }
    if (block.type === "p") {
      return (
        <p key={i} className="text-[0.9375rem] leading-[1.8] text-fg">
          {inline(block.text)}
        </p>
      );
    }
    if (block.type === "hr") {
      return <hr key={i} className="my-2 border-0 border-t border-border" />;
    }
    if (block.type === "math") {
      return <MathExpr key={i} expr={block.expr} block />;
    }
    if (block.type === "quote") {
      return (
        <blockquote
          key={i}
          className="border-l-2 border-accent pl-4 text-[0.9375rem] leading-[1.8] text-fg-muted"
        >
          {inline(block.text)}
        </blockquote>
      );
    }
    if (block.type === "ul") {
      const defs = !nested ? asDefs(block.items) : null;
      if (defs) {
        return (
          <dl
            key={i}
            className="grid grid-cols-[auto_1fr] items-baseline gap-x-3 gap-y-2 text-[0.9375rem] leading-[1.8] text-fg"
          >
            {defs.map((def, idx) => (
              <div key={`${def.name}-${idx}`} className="contents">
                <dt className="font-semibold text-fg">{inline(def.name)}</dt>
                <dd className="min-w-0 text-fg-muted">{inline(def.text)}</dd>
              </div>
            ))}
          </dl>
        );
      }
      return (
        <ul
          key={i}
          className={
            nested
              ? "list-[circle] space-y-1.5 pl-5 text-[0.9375rem] leading-[1.8] text-fg-muted"
              : "list-disc space-y-1.5 pl-5 text-[0.9375rem] leading-[1.8] text-fg"
          }
        >
          {block.items.map((item, j) => (
            <li key={j}>
              {inline(item.text)}
              {item.children.length > 0 ? (
                <div className="mt-2 space-y-2">{renderBlocks(item.children, locale, true)}</div>
              ) : null}
            </li>
          ))}
        </ul>
      );
    }
    if (block.type === "ol") {
      return (
        <ol
          key={i}
          start={block.start && block.start !== 1 ? block.start : undefined}
          className={
            nested
              ? "list-decimal space-y-1.5 pl-5 text-[0.9375rem] leading-[1.8] text-fg-muted"
              : "list-decimal space-y-2 pl-5 text-[0.9375rem] leading-[1.8] text-fg"
          }
        >
          {block.items.map((item, j) => (
            <li key={j}>
              {inline(item.text)}
              {item.children.length > 0 ? (
                <div className="mt-2 space-y-2">{renderBlocks(item.children, locale, true)}</div>
              ) : null}
            </li>
          ))}
        </ol>
      );
    }
    if (block.type === "pre") {
      return <CodeBlock key={i} code={block.code} lang={block.lang} locale={locale} />;
    }
    return (
      <div key={i} className="overflow-x-auto rounded-xl border border-border bg-surface">
        <table className="w-full min-w-md border-collapse text-left text-[0.8125rem]">
          <thead>
            <tr className="border-b border-border bg-surface-2/60">
              {block.headers.map((h, hi) => (
                <th key={hi} scope="col" className="px-4 py-2.5 font-semibold text-fg">
                  {inline(h)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {block.rows.map((row, ri) => (
              <tr key={ri} className="transition-colors duration-150 hover:bg-surface-2/40">
                {row.map((cell, ci) => (
                  <td key={ci} className="px-4 py-2.5 text-fg-muted">
                    {inline(cell)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  });
}

export function Markdown({ source, locale }: { source: string; locale?: Locale }) {
  const blocks = useMemo(() => parseMarkdown(source), [source]);
  const rendered = useMemo(() => renderBlocks(blocks, locale), [blocks, locale]);

  return <div className="space-y-6 [&>:first-child]:pt-0">{rendered}</div>;
}
