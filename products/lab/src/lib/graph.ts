import type { StudyLink, StudyMeta, StudyRel } from "./study";

export type NeighborRel = "before" | "after" | "contrast";

export type Neighbor = {
  slug: string;
  rel: NeighborRel;
  when?: string;
  whenEn?: string;
};

export type AfterEdge = {
  from: string;
  to: string;
  when?: string;
  whenEn?: string;
};

export type ContrastPair = {
  a: string;
  b: string;
  when?: string;
  whenEn?: string;
};

function compareSlug(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function isStudyRel(value: unknown): value is StudyRel {
  return value === "after" || value === "contrast";
}

function normalizeLinks(raw: unknown): StudyLink[] {
  if (!Array.isArray(raw)) return [];
  const out: StudyLink[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    if (typeof rec.slug !== "string" || !rec.slug) continue;
    if (!isStudyRel(rec.rel)) continue;
    const key = `${rec.rel}|${rec.slug}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      slug: rec.slug,
      rel: rec.rel,
      when: typeof rec.when === "string" ? rec.when : undefined,
      whenEn: typeof rec.whenEn === "string" ? rec.whenEn : undefined,
    });
  }
  return out;
}

function known(studies: readonly StudyMeta[]): Map<string, StudyMeta> {
  return new Map(studies.map((study) => [study.slug, study]));
}

function addNeighbor(
  into: Neighbor[],
  seen: Set<string>,
  neighbor: Neighbor,
  self: string,
  slugs: Map<string, StudyMeta>,
) {
  if (neighbor.slug === self || !slugs.has(neighbor.slug)) return;
  const key = `${neighbor.rel}|${neighbor.slug}`;
  if (seen.has(key)) return;
  seen.add(key);
  into.push(neighbor);
}

export function neighborsOf(slug: string, studies: readonly StudyMeta[]): Neighbor[] {
  const slugs = known(studies);
  const self = slugs.get(slug);
  const out: Neighbor[] = [];
  const seen = new Set<string>();

  for (const link of normalizeLinks(self?.links)) {
    if (link.rel === "after") {
      addNeighbor(out, seen, { slug: link.slug, rel: "after", when: link.when, whenEn: link.whenEn }, slug, slugs);
    }
    if (link.rel === "contrast") {
      addNeighbor(out, seen, { slug: link.slug, rel: "contrast", when: link.when, whenEn: link.whenEn }, slug, slugs);
    }
  }

  for (const other of studies) {
    if (other.slug === slug) continue;
    for (const link of normalizeLinks(other.links)) {
      if (link.slug !== slug) continue;
      if (link.rel === "after") {
        addNeighbor(out, seen, { slug: other.slug, rel: "before", when: link.when, whenEn: link.whenEn }, slug, slugs);
      }
      if (link.rel === "contrast") {
        addNeighbor(out, seen, { slug: other.slug, rel: "contrast", when: link.when, whenEn: link.whenEn }, slug, slugs);
      }
    }
  }

  const rank: Record<NeighborRel, number> = { before: 0, after: 1, contrast: 2 };
  return out.sort((a, b) => rank[a.rel] - rank[b.rel] || compareSlug(a.slug, b.slug));
}

export function afterEdges(studies: readonly StudyMeta[]): AfterEdge[] {
  const slugs = known(studies);
  const edges: AfterEdge[] = [];
  const seen = new Set<string>();
  for (const study of studies) {
    for (const link of normalizeLinks(study.links)) {
      if (link.rel !== "after" || !slugs.has(link.slug) || link.slug === study.slug) continue;
      const key = `${study.slug}>${link.slug}`;
      if (seen.has(key)) continue;
      seen.add(key);
      edges.push({ from: study.slug, to: link.slug, when: link.when, whenEn: link.whenEn });
    }
  }
  return edges.sort((a, b) => compareSlug(a.from, b.from) || compareSlug(a.to, b.to));
}

export function contrastPairs(studies: readonly StudyMeta[]): ContrastPair[] {
  const slugs = known(studies);
  const pairs: ContrastPair[] = [];
  const seen = new Set<string>();
  for (const study of studies) {
    for (const link of normalizeLinks(study.links)) {
      if (link.rel !== "contrast" || !slugs.has(link.slug) || link.slug === study.slug) continue;
      const [a, b] = compareSlug(study.slug, link.slug) <= 0
        ? [study.slug, link.slug]
        : [link.slug, study.slug];
      const key = `${a}|${b}`;
      if (seen.has(key)) continue;
      seen.add(key);
      pairs.push({ a, b, when: link.when, whenEn: link.whenEn });
    }
  }
  return pairs.sort((a, b) => compareSlug(a.a, b.a) || compareSlug(a.b, b.b));
}

type Adjacency = {
  outMap: Map<string, string[]>;
  inMap: Map<string, string[]>;
};

function buildAdjacency(edges: readonly AfterEdge[]): Adjacency {
  const outMap = new Map<string, string[]>();
  const inMap = new Map<string, string[]>();
  for (const edge of edges) {
    let outs = outMap.get(edge.from);
    if (!outs) {
      outs = [];
      outMap.set(edge.from, outs);
    }
    outs.push(edge.to);

    let ins = inMap.get(edge.to);
    if (!ins) {
      ins = [];
      inMap.set(edge.to, ins);
    }
    ins.push(edge.from);
  }
  return { outMap, inMap };
}

function afterKahnWithEdges(
  studies: readonly StudyMeta[],
  edges: readonly AfterEdge[],
  outMap: ReadonlyMap<string, readonly string[]>,
): { layers: string[][]; leftover: string[] } {
  const connected = new Set<string>();
  for (const study of studies) {
    if (study.asks || (study.links && study.links.length > 0)) connected.add(study.slug);
  }
  for (const edge of edges) {
    connected.add(edge.from);
    connected.add(edge.to);
  }

  const indeg = new Map<string, number>();
  for (const slug of connected) indeg.set(slug, 0);
  for (const edge of edges) {
    if (!connected.has(edge.from) || !connected.has(edge.to)) continue;
    indeg.set(edge.to, (indeg.get(edge.to) ?? 0) + 1);
  }

  let ready = [...connected].filter((slug) => (indeg.get(slug) ?? 0) === 0).sort(compareSlug);
  const seen = new Set<string>();
  const layers: string[][] = [];
  while (ready.length > 0) {
    layers.push(ready);
    const nextReady: string[] = [];
    for (const slug of ready) {
      seen.add(slug);
      const targets = outMap.get(slug);
      if (!targets) continue;
      for (const to of targets) {
        if (!connected.has(to)) continue;
        const next = (indeg.get(to) ?? 0) - 1;
        indeg.set(to, next);
        if (next === 0) nextReady.push(to);
      }
    }
    ready = nextReady.sort(compareSlug);
  }
  const leftover = [...connected].filter((slug) => !seen.has(slug)).sort(compareSlug);
  return { layers, leftover };
}

function afterKahn(studies: readonly StudyMeta[]): { layers: string[][]; leftover: string[] } {
  const edges = afterEdges(studies);
  const { outMap } = buildAdjacency(edges);
  return afterKahnWithEdges(studies, edges, outMap);
}

/** Nodes Kahn could not place — an `after` cycle. Empty on a DAG. */
export function afterLeftover(studies: readonly StudyMeta[]): string[] {
  return afterKahn(studies).leftover;
}

/** Layers of the after-DAG: earlier questions on the left / top. */
export function graphLevels(studies: readonly StudyMeta[]): StudyMeta[][] {
  const { layers, leftover } = afterKahn(studies);
  if (leftover.length) layers.push(leftover);

  const bySlug = known(studies);
  return layers
    .map((level) => level.map((slug) => bySlug.get(slug)).filter((meta): meta is StudyMeta => Boolean(meta)))
    .filter((level) => level.length > 0);
}

export type Lineage = {
  self: string;
  ancestors: Set<string>;
  descendants: Set<string>;
  ancestorLayers: string[][];
  descendantLayers: string[][];
  contrasts: string[];
  allActiveNodes: Set<string>;
  allActiveEdges: Set<string>;
};

function groupByLayer(slugs: Iterable<string>, levelOf: Map<string, number>): string[][] {
  const buckets = new Map<number, string[]>();
  for (const slug of slugs) {
    const level = levelOf.get(slug) ?? 0;
    const list = buckets.get(level);
    if (list) list.push(slug);
    else buckets.set(level, [slug]);
  }
  return [...buckets.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, list]) => list.sort(compareSlug));
}

function collectReachable(
  seeds: readonly string[],
  exclude: string,
  adjacency: ReadonlyMap<string, readonly string[]>,
): Set<string> {
  const visited = new Set<string>();
  const queue: string[] = [];
  for (const seed of seeds) {
    if (seed !== exclude && !visited.has(seed)) {
      visited.add(seed);
      queue.push(seed);
    }
  }
  for (let head = 0; head < queue.length; head += 1) {
    const curr = queue[head]!;
    const nexts = adjacency.get(curr);
    if (!nexts) continue;
    for (const next of nexts) {
      if (next !== exclude && !visited.has(next)) {
        visited.add(next);
        queue.push(next);
      }
    }
  }
  return visited;
}

export function lineageOf(slug: string, studies: readonly StudyMeta[]): Lineage {
  const edges = afterEdges(studies);
  const { outMap, inMap } = buildAdjacency(edges);
  const { layers, leftover } = afterKahnWithEdges(studies, edges, outMap);
  const levelOf = new Map<string, number>();
  layers.forEach((layer, idx) => {
    for (const item of layer) levelOf.set(item, idx);
  });
  for (const item of leftover) levelOf.set(item, layers.length);

  const contrasts = contrastPairs(studies)
    .filter((p) => p.a === slug || p.b === slug)
    .map((p) => (p.a === slug ? p.b : p.a));

  const rawAncestors = collectReachable(inMap.get(slug) ?? [], slug, inMap);
  const rawDescendants = collectReachable(outMap.get(slug) ?? [], slug, outMap);

  // 按拓扑层正序组织祖先与后代
  const ancestorLayers = groupByLayer(rawAncestors, levelOf);
  const descendantLayers = groupByLayer(rawDescendants, levelOf);
  const ancestors = new Set<string>(ancestorLayers.flat());
  const descendants = new Set<string>(descendantLayers.flat());

  const upCone = new Set<string>([slug, ...ancestors]);
  const downCone = new Set<string>([slug, ...descendants]);
  const allActiveNodes = new Set<string>([
    slug,
    ...ancestors,
    ...descendants,
    ...contrasts,
  ]);

  // 仅高亮位于经过 slug 的有向因果路径上的边（祖先锥内或后代锥内），排除绕过 slug 的旁路边
  const allActiveEdges = new Set<string>();
  for (const e of edges) {
    if ((upCone.has(e.from) && upCone.has(e.to)) || (downCone.has(e.from) && downCone.has(e.to))) {
      allActiveEdges.add(`after:${e.from}>${e.to}`);
    }
  }
  for (const c of contrasts) {
    const [a, b] = compareSlug(slug, c) <= 0 ? [slug, c] : [c, slug];
    allActiveEdges.add(`contrast:${a}<>${b}`);
  }

  return {
    self: slug,
    ancestors,
    descendants,
    ancestorLayers,
    descendantLayers,
    contrasts,
    allActiveNodes,
    allActiveEdges,
  };
}
