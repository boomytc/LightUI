import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { parseDay } from "../products/lab/src/lib/dates";
import { parseFrontmatter } from "../products/lab/src/lib/frontmatter";
import { afterLeftover } from "../products/lab/src/lib/graph";
import type { StudyMeta } from "../products/lab/src/lib/study";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

type Rgb = [number, number, number];

function parseColor(value: string, backdrop: Rgb): Rgb {
  const trimmed = value.trim();
  if (trimmed.startsWith("#")) {
    const hex = trimmed.slice(1);
    return [
      parseInt(hex.slice(0, 2), 16),
      parseInt(hex.slice(2, 4), 16),
      parseInt(hex.slice(4, 6), 16),
    ];
  }
  const rgba = /^rgb\(\s*(\d+)\s+(\d+)\s+(\d+)\s*\/\s*([\d.]+)\s*\)$/.exec(trimmed);
  if (rgba) {
    const alpha = Number(rgba[4]);
    return [
      Math.round(Number(rgba[1]) * alpha + backdrop[0] * (1 - alpha)),
      Math.round(Number(rgba[2]) * alpha + backdrop[1] * (1 - alpha)),
      Math.round(Number(rgba[3]) * alpha + backdrop[2] * (1 - alpha)),
    ];
  }
  throw new Error(`无法解析颜色令牌: ${value}`);
}

function relativeLuminance([r, g, b]: Rgb): number {
  const linear = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * linear[0]! + 0.7152 * linear[1]! + 0.0722 * linear[2]!;
}

function contrastRatio(a: Rgb, b: Rgb): number {
  const l1 = relativeLuminance(a);
  const l2 = relativeLuminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function parseTokenBlock(block: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of block.matchAll(/(--color-[a-z0-9-]+)\s*:\s*([^;]+);/g)) {
    out[m[1]!] = m[2]!.trim();
  }
  return out;
}

describe("设计令牌对比度、真实目录与样式守卫不变量 (a2d77ee / 66ace76 / 78a23c4 / 4b42b28)", () => {
  it("不变量：design/tokens.css 亮/暗双模式全部前景-背景组合满足 WCAG AA >= 4.5:1", () => {
    const css = fs.readFileSync(path.join(repoRoot, "design/tokens.css"), "utf8");
    const lightBlock = /@theme(?:\s+static)?\s*\{([\s\S]*?)\}/.exec(css)?.[1];
    const darkBlock = /\.dark\s*\{([\s\S]*?)\}/.exec(css)?.[1];
    assert.ok(lightBlock && darkBlock, "design/tokens.css 必须同时定义 @theme 与 .dark");

    const pairs: ReadonlyArray<[string, string]> = [
      ["--color-fg", "--color-bg"],
      ["--color-fg", "--color-surface"],
      ["--color-fg", "--color-surface-2"],
      ["--color-fg-muted", "--color-bg"],
      ["--color-fg-muted", "--color-surface"],
      ["--color-fg-muted", "--color-surface-2"],
      ["--color-fg-subtle", "--color-bg"],
      ["--color-fg-subtle", "--color-surface"],
      ["--color-fg-subtle", "--color-surface-2"],
      ["--color-accent-fg", "--color-accent"],
      ["--color-intent-fg", "--color-intent"],
      ["--color-wrong-fg", "--color-wrong"],
      ["--color-accent", "--color-accent-soft"],
      ["--color-intent", "--color-intent-soft"],
      ["--color-wrong", "--color-wrong-soft"],
      ["--color-accent", "--color-surface"],
      ["--color-intent", "--color-surface"],
      ["--color-wrong", "--color-surface"],
    ];

    for (const [mode, block] of [["light", lightBlock], ["dark", darkBlock]] as const) {
      const tokens = parseTokenBlock(block);
      const baseSurface = parseColor(tokens["--color-surface"]!, [0, 0, 0]);
      for (const [fgKey, bgKey] of pairs) {
        assert.ok(tokens[fgKey], `${mode} 缺失令牌 ${fgKey}`);
        assert.ok(tokens[bgKey], `${mode} 缺失令牌 ${bgKey}`);
        const bgRgb = parseColor(tokens[bgKey]!, baseSurface);
        const fgRgb = parseColor(tokens[fgKey]!, bgRgb);
        const cr = contrastRatio(fgRgb, bgRgb);
        assert.ok(
          cr >= 4.5,
          `${mode} 模式 ${fgKey} 在 ${bgKey} 上对比度不足 WCAG AA 4.5:1（实测 ${cr.toFixed(2)}）`,
        );
      }
    }
  });

  it("不变量：全仓 58 个 study 元数据无环、日期合法、端口全局唯一且符合 study-vite 约定", () => {
    const studiesDir = path.join(repoRoot, "studies");
    const slugs = fs
      .readdirSync(studiesDir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort();

    assert.ok(slugs.length > 0);
    const metas: StudyMeta[] = [];
    const ports = new Map<number, string>();

    for (const slug of slugs) {
      const meta = JSON.parse(
        fs.readFileSync(path.join(studiesDir, slug, "study.json"), "utf8"),
      ) as StudyMeta;
      assert.equal(meta.slug, slug);
      const created = parseDay(meta.created);
      const updated = parseDay(meta.updated);
      assert.ok(created, `${slug} created 非合法公历日期: ${meta.created}`);
      assert.ok(updated, `${slug} updated 非合法公历日期: ${meta.updated}`);
      assert.ok(updated >= created, `${slug} updated (${updated}) 早于 created (${created})`);
      metas.push(meta);

      const viteCfg = fs.readFileSync(path.join(studiesDir, slug, "vite.config.ts"), "utf8");
      const portMatch = /createStudyConfig\(import\.meta\.url,\s*(\d+)\)/.exec(viteCfg);
      assert.ok(portMatch, `${slug}/vite.config.ts 必须通过 createStudyConfig 声明端口`);
      const port = Number(portMatch[1]);
      assert.ok(port >= 5174 && port <= 5999, `${slug} 端口越界: ${port}`);
      assert.equal(ports.has(port), false, `端口 ${port} 冲突: ${ports.get(port)} 与 ${slug}`);
      ports.set(port, slug);
    }

    assert.deepEqual(afterLeftover(metas), [], "真实课题目录 after 决策图不得包含环路");
  });

  it("不变量：writing/notes/*.md 全部笔记 frontmatter 完整、日期合法且 updated >= date", () => {
    const notesDir = path.join(repoRoot, "writing/notes");
    const files = fs
      .readdirSync(notesDir, { withFileTypes: true })
      .filter((d) => d.isFile() && d.name.endsWith(".md"))
      .map((d) => d.name)
      .sort();

    assert.ok(files.length > 0);
    for (const file of files) {
      const raw = fs.readFileSync(path.join(notesDir, file), "utf8");
      const { data, body } = parseFrontmatter(raw);
      assert.ok(data.title && data.title.trim().length > 0, `${file} 缺少 title`);
      const date = parseDay(data.date);
      assert.ok(date, `${file} date 非合法公历日期: ${data.date}`);
      if (data.updated) {
        const updated = parseDay(data.updated);
        assert.ok(updated, `${file} updated 非合法公历日期: ${data.updated}`);
        assert.ok(updated >= date, `${file} updated (${updated}) 早于 date (${date})`);
      }
      assert.ok(body.trim().length > 0, `${file} 正文不能为空`);
    }
  });

  it("不变量：Lab 全部 .study-play 规则使用 overflow-x: clip 且禁用 overflow-x: hidden (78a23c4)", () => {
    const labCss = fs.readFileSync(path.join(repoRoot, "products/lab/src/styles.css"), "utf8");
    const stripped = labCss.replace(/\/\*[\s\S]*?\*\//g, "");
    const blocks = [...stripped.matchAll(/\.study-play\s*\{([^}]*)\}/g)].map((m) => m[1] ?? "");
    assert.ok(blocks.length > 0, "products/lab/src/styles.css 应定义 .study-play 规则");
    assert.ok(
      blocks.some((b) => /overflow-x\s*:\s*clip\b/.test(b)),
      ".study-play 至少应有一处声明 overflow-x: clip",
    );
    for (const block of blocks) {
      assert.doesNotMatch(block, /overflow-x\s*:\s*hidden\b/);
    }
  });
});
