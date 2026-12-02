import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { filterStudies, getStudyCategory, type CategoryId } from "../products/lab/src/lib/categories";
import { compareDayDesc, compareStudies, parseDay } from "../products/lab/src/lib/dates";
import { parseFrontmatter } from "../products/lab/src/lib/frontmatter";
import {
  afterEdges,
  afterLeftover,
  contrastPairs,
  graphLevels,
  lineageOf,
  neighborsOf,
} from "../products/lab/src/lib/graph";
import {
  asDefs,
  parseInline,
  parseMarkdown,
  parseMathTokens,
  readBraced,
  sanitizeHref,
  splitTableRow,
  tokenizeCode,
  type Block,
  type InlineNode,
  type MathNode,
} from "../products/lab/src/lib/markdown-parser";
import { backHref, canPopHistory, parseRoute, routePath } from "../products/lab/src/lib/nav";
import {
  LOCALE_KEY,
  THEME_KEY,
  readLocale,
  readTheme,
  resolveStorageLocale,
  resolveStorageTheme,
} from "../products/lab/src/lib/prefs";
import type { StudyLink, StudyMeta } from "../products/lab/src/lib/study";
import { arb, assertProperty, type Arbitrary } from "./pbt";

function collectHeadingIds(blocks: readonly Block[]): string[] {
  const ids: string[] = [];
  for (const b of blocks) {
    if (b.type === "h" && b.id !== undefined) ids.push(b.id);
    if (b.type === "ul" || b.type === "ol") {
      for (const item of b.items) ids.push(...collectHeadingIds(item.children));
    }
  }
  return ids;
}

function assertMathTreeStringsOnly(nodes: readonly MathNode[]): void {
  for (const n of nodes) {
    if ("value" in n) assert.equal(typeof n.value, "string");
    if ("children" in n) assertMathTreeStringsOnly(n.children);
    if (n.kind === "frac") {
      assertMathTreeStringsOnly(n.num);
      assertMathTreeStringsOnly(n.den);
    }
  }
}

function collectLinkHrefs(nodes: readonly InlineNode[]): string[] {
  const out: string[] = [];
  for (const n of nodes) {
    if (n.kind === "link") {
      out.push(n.href);
      out.push(...collectLinkHrefs(n.children));
    } else if ("children" in n) {
      out.push(...collectLinkHrefs(n.children));
    }
  }
  return out;
}

/** 生成随机有向无环图（所有 after 边满足 i < j） */
const randomDagStudies = arb.map(
  arb.tuple(
    arb.int(2, 12),
    arb.array(arb.tuple3(arb.nat(11), arb.nat(11), arb.constantFrom("after" as const, "contrast" as const)), {
      maxLength: 28,
    }),
  ),
  ([n, rawEdges]) => {
    const slugs = Array.from({ length: n }, (_, i) => `s${String(i).padStart(2, "0")}`);
    const linksByIdx: StudyLink[][] = Array.from({ length: n }, () => []);
    for (const [uRaw, vRaw, rel] of rawEdges) {
      const u = uRaw % n;
      const v = vRaw % n;
      if (u === v) continue;
      if (rel === "after") {
        const from = Math.min(u, v);
        const to = Math.max(u, v);
        linksByIdx[from]!.push({ slug: slugs[to]!, rel: "after" });
      } else {
        linksByIdx[u]!.push({ slug: slugs[v]!, rel: "contrast" });
      }
    }
    return slugs.map<StudyMeta>((slug, idx) => ({
      slug,
      category: "craft",
      title: slug,
      summary: slug,
      asks: `q-${slug}`,
      status: "active",
      tags: [],
      links: linksByIdx[idx],
    }));
  },
);

describe("Lab 核心库不变量与历史缺陷属性测试 (d1fbd46 / 2f761bd / 3359fff / 3d69b42 / cb34e39)", () => {
  it("不变量：compareStudies 满足严格弱序且绝不产出 NaN，包括原型链 status (d1fbd46)", () => {
    const statusArb = arb.constantFrom(
      "active",
      "draft",
      "retired",
      "unknown",
      "toString",
      "constructor",
      "valueOf",
      "__proto__",
    );
    const dayArb = arb.constantFrom<string | undefined>(
      undefined,
      "2026-01-01",
      "2026-02-28",
      "2024-02-29",
      "2026-02-30",
      "2026-99-99",
      "bad",
    );
    const studyArb: Arbitrary<StudyMeta> = arb.record<StudyMeta>({
      slug: arb.ident(1, 8),
      category: arb.constant<StudyMeta["category"]>("craft"),
      title: arb.constant("t"),
      summary: arb.constant("s"),
      status: statusArb as Arbitrary<StudyMeta["status"]>,
      tags: arb.constant([] as string[]),
      created: dayArb,
      updated: dayArb,
    });

    assertProperty(arb.tuple3(studyArb, studyArb, studyArb), ([a, b, c]) => {
      const ab = compareStudies(a, b);
      const ba = compareStudies(b, a);
      const aa = compareStudies(a, a);
      const bc = compareStudies(b, c);
      const ac = compareStudies(a, c);
      assert.ok(Number.isFinite(ab) && Number.isFinite(ba) && Number.isFinite(aa));
      // 自反性 / 反对称性 / 传递性
      assert.equal(aa, 0);
      assert.equal(Math.sign(ab), -Math.sign(ba));
      if (ab <= 0 && bc <= 0) assert.ok(ac <= 0);
      if (ab >= 0 && bc >= 0) assert.ok(ac >= 0);
    });

    // 显式正序断言：active < draft < retired < unknown/proto、updated 降序、created 回退与 slug 兜底
    const mkStudy = (patch: Partial<StudyMeta> & { slug: string }): StudyMeta => ({
      category: "craft",
      title: patch.slug,
      summary: patch.slug,
      status: "active",
      tags: [],
      ...patch,
    });
    assert.ok(compareStudies(mkStudy({ slug: "z", status: "active" }), mkStudy({ slug: "a", status: "draft" })) < 0);
    assert.ok(compareStudies(mkStudy({ slug: "z", status: "draft" }), mkStudy({ slug: "a", status: "retired" })) < 0);
    assert.ok(
      compareStudies(
        mkStudy({ slug: "z", status: "retired" }),
        mkStudy({ slug: "a", status: "toString" as StudyMeta["status"] }),
      ) < 0,
    );
    assert.ok(
      compareStudies(
        mkStudy({ slug: "b", updated: "2026-06-01", created: "2026-01-01" }),
        mkStudy({ slug: "a", updated: "2026-05-01", created: "2026-05-01" }),
      ) < 0,
    );
    // updated 缺失时回退到 created，并按 created 二级键降序、slug 兜底升序
    assert.ok(
      compareStudies(
        mkStudy({ slug: "b", created: "2026-05-10" }),
        mkStudy({ slug: "a", created: "2026-05-01" }),
      ) < 0,
    );
    assert.ok(
      compareStudies(
        mkStudy({ slug: "alpha", updated: "2026-05-10", created: "2026-05-01" }),
        mkStudy({ slug: "beta", updated: "2026-05-10", created: "2026-05-01" }),
      ) < 0,
    );

    // 真实公历日期校验（含世纪非闰年、400 年闰年、小月、00 月日与四位早期公元年）
    assert.equal(parseDay("2024-02-29"), "2024-02-29");
    assert.equal(parseDay("2000-02-29"), "2000-02-29");
    assert.equal(parseDay("1900-02-29"), undefined);
    assert.equal(parseDay("2025-02-29"), undefined);
    assert.equal(parseDay("2026-02-30"), undefined);
    assert.equal(parseDay("2026-04-31"), undefined);
    assert.equal(parseDay("2026-13-01"), undefined);
    assert.equal(parseDay("2026-00-10"), undefined);
    assert.equal(parseDay("2026-01-00"), undefined);
    assert.equal(parseDay("0050-06-15"), "0050-06-15");
    assert.equal(parseDay("0000-02-29"), "0000-02-29");
    assert.equal(parseDay("0001-02-29"), undefined);
    assert.equal(compareDayDesc("2026-05-01", "2026-04-01") < 0, true);
  });

  it("不变量：parseFrontmatter 剥离 BOM、支持 CRLF/空围栏、防末尾孤立转义与行内 --- 截断 (d1fbd46)", () => {
    assert.deepEqual(parseFrontmatter("\uFEFFplain body"), { data: {}, body: "plain body" });
    assert.deepEqual(parseFrontmatter("\uFEFF---\r\n---\r\nbody"), { data: {}, body: "body" });
    assert.deepEqual(parseFrontmatter("---\n---"), { data: {}, body: "" });
    assert.deepEqual(parseFrontmatter('---\ntitle: "\n---\nbody').data.title, '"');
    assert.deepEqual(parseFrontmatter('---\ntitle: "a" + "b"\n---\nbody').data.title, '"a" + "b"');
    assert.deepEqual(parseFrontmatter('---\ntitle: "quoted"\n---\nbody').data.title, "quoted");
    assert.deepEqual(parseFrontmatter('---\ntitle: "a\\"b\\\\c"\n---\nbody').data.title, 'a"b\\c');
    // 末尾孤立反斜杠表示闭引号被转义且未闭合，必须原样保留
    assert.equal(parseFrontmatter('---\ntitle: "abc\\"\n---\nbody').data.title, '"abc\\"');
    assert.equal(parseFrontmatter('---\ntitle: "\\"\n---\nbody').data.title, '"\\"');
    // 孤立单引号不剥离外层单引号
    assert.equal(parseFrontmatter("---\ntitle: 'a' + 'b'\n---\nbody").data.title, "'a' + 'b'");
    assert.deepEqual(parseFrontmatter("---\ntitle: 'single''q'\n---\nbody").data.title, "single'q");
    // 行内 --- 不得提前截断 frontmatter
    const inlineDash = parseFrontmatter("---\ntitle: foo---bar\ndate: 2026-05-01\n---\nline1\n---\nline2");
    assert.equal(inlineDash.data.title, "foo---bar");
    assert.equal(inlineDash.data.date, "2026-05-01");
    assert.equal(inlineDash.body, "line1\n---\nline2");

    assertProperty(
      arb.tuple3(
        arb.bool(),
        arb.constantFrom("\n", "\r\n"),
        arb.string({ maxLength: 48, alphabet: "abc123 _-.\n" }),
      ),
      ([withBom, eol, rawBody]) => {
        const prefix = withBom ? "\uFEFF" : "";
        const raw = `${prefix}---${eol}title: "Hello"${eol}date: 2026-08-15${eol}---${eol}${rawBody}`;
        const parsed = parseFrontmatter(raw);
        assert.equal(parsed.data.title, "Hello");
        assert.equal(parsed.data.date, "2026-08-15");
        assert.equal(parsed.body, rawBody.replace(/^\r?\n/, ""));
      },
    );
  });

  it("不变量：graph 在任意 DAG 上满足拓扑严格递增、因果锥正向边与 contrast 边完整、无旁路边高亮 (2f761bd)", () => {
    assertProperty(randomDagStudies, (studies) => {
      assert.deepEqual(afterLeftover(studies), []);
      const levels = graphLevels(studies);
      const levelOf = new Map<string, number>();
      levels.forEach((layer, idx) => {
        for (const s of layer) levelOf.set(s.slug, idx);
      });

      const edges = afterEdges(studies);
      for (const e of edges) {
        assert.notEqual(e.from, e.to);
        assert.ok((levelOf.get(e.from) ?? -1) < (levelOf.get(e.to) ?? -1));
      }

      const pairs = contrastPairs(studies);
      for (const p of pairs) {
        assert.ok(p.a < p.b, "contrast pair 必须规范化为 a < b");
      }

      const relRank = { before: 0, after: 1, contrast: 2 } as const;
      for (const s of studies) {
        const lin = lineageOf(s.slug, studies);
        assert.equal(lin.ancestors.has(s.slug), false);
        assert.equal(lin.descendants.has(s.slug), false);
        for (const anc of lin.ancestors) {
          assert.equal(lin.descendants.has(anc), false, "DAG 上祖先与后代必不相交");
        }
        const upCone = new Set<string>([s.slug, ...lin.ancestors]);
        const downCone = new Set<string>([s.slug, ...lin.descendants]);
        // 验证因果锥内的有向边必在 allActiveEdges，且绕过 self 的旁路边必不在集合内
        for (const e of edges) {
          const edgeKey = `after:${e.from}>${e.to}`;
          const inCausalCone =
            (upCone.has(e.from) && upCone.has(e.to)) || (downCone.has(e.from) && downCone.has(e.to));
          assert.equal(
            lin.allActiveEdges.has(edgeKey),
            inCausalCone,
            `边 ${edgeKey} 在 ${s.slug} 因果锥中的高亮状态应为 ${inCausalCone}`,
          );
        }
        // 验证与 self 相连的 contrast 边均存在于 allActiveEdges
        for (const p of pairs) {
          if (p.a === s.slug || p.b === s.slug) {
            assert.equal(
              lin.allActiveEdges.has(`contrast:${p.a}<>${p.b}`),
              true,
              `contrast:${p.a}<>${p.b} 必须在 ${s.slug} 的活跃边集合内`,
            );
          }
        }
        // neighborsOf 不含自身且严格按 before < after < contrast 及 slug 升序排序
        const nbrs = neighborsOf(s.slug, studies);
        for (let i = 0; i < nbrs.length; i += 1) {
          const cur = nbrs[i]!;
          assert.notEqual(cur.slug, s.slug);
          if (i > 0) {
            const prev = nbrs[i - 1]!;
            const rankDiff = relRank[prev.rel] - relRank[cur.rel];
            assert.ok(rankDiff < 0 || (rankDiff === 0 && prev.slug < cur.slug));
          }
        }
      }
    }, { runs: 150 });

    // 显式回归：环路图下 lineageOf 仍不将 self 放入 ancestors / descendants
    const cyclic: StudyMeta[] = [
      { slug: "a", category: "craft", title: "a", summary: "a", status: "active", tags: [], links: [{ slug: "b", rel: "after" }] },
      { slug: "b", category: "craft", title: "b", summary: "b", status: "active", tags: [], links: [{ slug: "a", rel: "after" }] },
    ];
    assert.deepEqual(afterLeftover(cyclic), ["a", "b"]);
    const cycLin = lineageOf("a", cyclic);
    assert.equal(cycLin.ancestors.has("a"), false);
    assert.equal(cycLin.descendants.has("a"), false);
  });

  it("不变量：Markdown 标题 ID 全局唯一、链接禁用危险协议与反斜杠绕过、公式无原型泄漏、代码高亮无损还原 (3359fff / 3d69b42)", () => {
    // 1. 标题 ID 唯一性（含 Foo / Foo / Foo 2 对抗样本与嵌套列表内标题）
    const headingTitlesArb = arb.array(
      arb.constantFrom("Foo", "Foo 2", "Foo 3", "Intro", "Intro-2", "中文标题", "!!!"),
      { minLength: 1, maxLength: 16 },
    );
    assertProperty(headingTitlesArb, (titles) => {
      const md = titles
        .map((t, idx) => (idx % 3 === 0 ? `- item\n\n  ## ${t}` : `## ${t}`))
        .join("\n\n");
      const ids = collectHeadingIds(parseMarkdown(md));
      assert.equal(ids.length, titles.length);
      assert.equal(new Set(ids).size, ids.length, `存在重复标题 ID: ${JSON.stringify(ids)}`);
    });

    // 2. 危险协议与协议相对 URL（含 /\evil.com 与 \\evil.com）拦截，且保留 label 文本
    for (const bad of [
      "javascript:alert(1)",
      "JAVASCRIPT:alert(1)",
      "java\tscript:alert(1)",
      "data:text/html,<script>1</script>",
      "vbscript:msgbox(1)",
      "//evil.com/phish",
      "/\\evil.com/phish",
      "\\\\evil.com/phish",
      "\\/evil.com/phish",
    ]) {
      assert.equal(sanitizeHref(bad), null);
      const parsed = parseInline(`[safe label](${bad})`);
      assert.deepEqual(collectLinkHrefs(parsed), []);
      assert.deepEqual(parsed, [{ kind: "text", value: "safe label" }]);
    }
    for (const good of ["/studies", "#sec", "./a", "../b", "https://example.com", "mailto:a@b.com"]) {
      assert.equal(sanitizeHref(good), good);
    }

    // 3. 数学公式不泄露 Object.prototype，且任意输入只产生字符串叶节点
    for (const protoCmd of ["\\toString", "\\constructor", "\\valueOf", "\\hasOwnProperty"]) {
      assertMathTreeStringsOnly(parseMathTokens(protoCmd));
    }
    assertProperty(arb.string({ maxLength: 40 }), (expr) => {
      assertMathTreeStringsOnly(parseMathTokens(expr));
    });

    // 4. readBraced 未闭合花括号不丢末尾字符
    assertProperty(arb.ident(1, 12), (word) => {
      assert.equal(readBraced(`{${word}`, 0).content, word);
      assert.equal(readBraced(`{${word}}`, 0).content, word);
    });

    // 5. tokenizeCode 对任意多行代码满足无损还原（拼接所有 token.value 严格等于源码）
    assertProperty(
      arb.string({
        maxLength: 96,
        alphabet: "abc0123 \t\n/'\"`/*()[]{}=+-;.,_function return const ",
      }),
      (code) => {
        const reconstructed = tokenizeCode(code)
          .map((t) => t.value)
          .join("");
        assert.equal(reconstructed, code);
      },
    );

    // 6. asDefs 定义列表识别与嵌套列表排除
    assert.deepEqual(
      asDefs([
        { text: "**Term**: description", children: [] },
        { text: "**中文**：说明", children: [] },
      ]),
      [
        { name: "Term", text: "description" },
        { name: "中文", text: "说明" },
      ],
    );
    assert.equal(
      asDefs([{ text: "**Term**: description", children: [{ type: "p", text: "nested" }] }]),
      null,
    );
    assert.equal(asDefs([{ text: "plain item", children: [] }]), null);

    // 7. 表格管道转义/公式与严格分隔行、多行 Markdown 嵌套列表与终止性
    assert.deepEqual(splitTableRow("| a \\| b | $x | y$ | `c | d` |"), ["a | b", "$x | y$", "`c | d`"]);
    const notTable = parseMarkdown("| a | b |\nfoo---bar\n| 1 | 2 |");
    assert.equal(notTable.some((b) => b.type === "table"), false);
    const realTable = parseMarkdown("| a | b |\n| --- | :---: |\n| 1 | 2 |");
    assert.equal(realTable[0]?.type, "table");

    const nestedList = parseMarkdown("- parent\n  - child\n  1. ordered");
    assert.equal(nestedList[0]?.type, "ul");
    if (nestedList[0]?.type === "ul") {
      assert.ok(nestedList[0].items[0]!.children.length >= 2);
    }

    assertProperty(
      arb.string({ maxLength: 120, alphabet: "ab12 \t\n\r|#-*`$>[]()~_:\\." }),
      (doc) => {
        const blocks = parseMarkdown(doc);
        assert.ok(Array.isArray(blocks));
        const ids = collectHeadingIds(blocks);
        assert.equal(new Set(ids).size, ids.length);
      },
    );
  });

  it("不变量：nav 路由编解码安全、filterStudies 单调收敛、prefs 读取容错与大小写无关 (cb34e39 / b6c8141)", () => {
    assertProperty(arb.string({ maxLength: 32 }), (rawPath) => {
      const norm = rawPath.startsWith("/") ? rawPath : `/${rawPath}`;
      const canonical = routePath(norm);
      const route = parseRoute(canonical);
      assert.ok(route.name);
      assert.equal(typeof canonical, "string");
      // 自引用路径（from === current）永远不能 pop history
      assert.equal(canPopHistory(norm, "/studies", norm), false);
      assert.equal(backHref(norm, "/studies"), route.name === "missing" ? "/studies" : norm);
    });
    // 非法百分号编码不抛错
    assert.deepEqual(parseRoute("/s/%E0%A4%A"), { name: "study", slug: "%E0%A4%A" });

    // filterStudies 单调性：叠加分类、搜索词、selectedTag 结果恒为子集
    const sampleStudies: Array<{ meta: StudyMeta }> = [
      {
        meta: {
          slug: "a",
          category: "pointer",
          title: "Pointer Lab",
          summary: "safe triangle",
          status: "active",
          tags: ["menu", "hover"],
        },
      },
      {
        meta: {
          slug: "b",
          category: "layout",
          title: "Grid Layout",
          summary: "columns",
          status: "active",
          tags: ["grid"],
        },
      },
    ];
    assertProperty(
      arb.tuple3(
        arb.constantFrom<CategoryId>("all", "pointer", "layout"),
        arb.constantFrom("", "a", "lab", "zzz"),
        arb.constantFrom<string | undefined>(undefined, "menu", "grid", "none"),
      ),
      ([cat, q, selectedTag]) => {
        const broader = filterStudies(sampleStudies, "", "all");
        const narrower = filterStudies(sampleStudies, q, cat, selectedTag);
        assert.ok(narrower.length <= broader.length);
        for (const item of narrower) {
          assert.ok(broader.includes(item));
          if (cat !== "all") assert.equal(getStudyCategory(item.meta), cat);
          if (selectedTag) assert.ok(item.meta.tags.includes(selectedTag));
        }
      },
    );

    // prefs：readLocale 与 readTheme 存储优先、异常处理、大小写无关 lang 匹配，且 finally 精确还原缺失全局键
    const hadStorage = Object.hasOwn(globalThis, "localStorage");
    const hadDoc = Object.hasOwn(globalThis, "document");
    const hadWindow = Object.hasOwn(globalThis, "window");
    const prevStorageDesc = hadStorage ? Object.getOwnPropertyDescriptor(globalThis, "localStorage") : undefined;
    const prevDocDesc = hadDoc ? Object.getOwnPropertyDescriptor(globalThis, "document") : undefined;
    const prevWinDesc = hadWindow ? Object.getOwnPropertyDescriptor(globalThis, "window") : undefined;
    try {
      const store = new Map<string, string>();
      const setEnv = (opts: {
        stored?: Record<string, string>;
        throwOnStorage?: boolean;
        lang?: string;
        hasDarkClass?: boolean;
        prefersDark?: boolean;
      }) => {
        store.clear();
        for (const [k, v] of Object.entries(opts.stored ?? {})) store.set(k, v);
        Object.defineProperty(globalThis, "localStorage", {
          configurable: true,
          value: {
            getItem: (k: string) => {
              if (opts.throwOnStorage) throw new Error("storage blocked");
              return store.get(k) ?? null;
            },
          },
        });
        Object.defineProperty(globalThis, "document", {
          configurable: true,
          value: {
            documentElement: {
              lang: opts.lang ?? "",
              classList: { contains: (cls: string) => cls === "dark" && Boolean(opts.hasDarkClass) },
            },
          },
        });
        Object.defineProperty(globalThis, "window", {
          configurable: true,
          value: {
            matchMedia: () => ({ matches: Boolean(opts.prefersDark) }),
          },
        });
      };

      // 显式保存 "zh" 时不得被 <html lang="en"> 覆盖
      setEnv({ stored: { [LOCALE_KEY]: "zh" }, lang: "en" });
      assert.equal(readLocale(), "zh");

      // localStorage 抛异常或存非法值时安全回退到 <html lang>（且大小写无关，与 study-kit 对齐）
      setEnv({ throwOnStorage: true, lang: "EN-US" });
      assert.equal(readLocale(), "en");
      setEnv({ stored: { [LOCALE_KEY]: "fr" }, lang: "  En " });
      assert.equal(readLocale(), "en");
      setEnv({ stored: { [LOCALE_KEY]: "invalid" }, lang: "zh-CN" });
      assert.equal(readLocale(), "zh");

      // readTheme 对称性：显式存储优先 > DOM .dark > matchMedia > light
      setEnv({ stored: { [THEME_KEY]: "light" }, hasDarkClass: true, prefersDark: true });
      assert.equal(readTheme(), "light");
      setEnv({ throwOnStorage: true, hasDarkClass: true, prefersDark: false });
      assert.equal(readTheme(), "dark");
      setEnv({ stored: { [THEME_KEY]: "bogus" }, hasDarkClass: false, prefersDark: true });
      assert.equal(readTheme(), "dark");
      setEnv({ hasDarkClass: false, prefersDark: false });
      assert.equal(readTheme(), "light");

      // 跨标签清空 storage 时必须按系统配色 / 默认 zh 复位，忽略 DOM 残留的旧 .dark 与 lang="en"
      setEnv({ hasDarkClass: true, lang: "en", prefersDark: false });
      assert.equal(resolveStorageTheme(false), "light");
      assert.equal(resolveStorageTheme(true), "dark");
      assert.equal(resolveStorageLocale(), "zh");
      setEnv({ stored: { [THEME_KEY]: "dark", [LOCALE_KEY]: "en" }, hasDarkClass: false, lang: "zh-CN" });
      assert.equal(resolveStorageTheme(false), "dark");
      assert.equal(resolveStorageLocale(), "en");

      // pbt 边界回归：arb.ident(0, ...) 允许空串，shrinkInt 负数向 0 收缩
      const shrunkNeg = [...arb.int(-100, 100).shrink!(-50)];
      assert.equal(shrunkNeg[0], 0);
      assert.ok(shrunkNeg.every((n) => n >= -50 && n <= 0 && Math.abs(n) < 50));
      let sawEmptyIdent = false;
      assertProperty(arb.ident(0, 2), (id) => {
        if (id === "") sawEmptyIdent = true;
      }, { runs: 100 });
      assert.equal(sawEmptyIdent, true);
    } finally {
      if (prevStorageDesc) Object.defineProperty(globalThis, "localStorage", prevStorageDesc);
      else delete (globalThis as Record<string, unknown>).localStorage;
      if (prevDocDesc) Object.defineProperty(globalThis, "document", prevDocDesc);
      else delete (globalThis as Record<string, unknown>).document;
      if (prevWinDesc) Object.defineProperty(globalThis, "window", prevWinDesc);
      else delete (globalThis as Record<string, unknown>).window;
    }
  });
});
