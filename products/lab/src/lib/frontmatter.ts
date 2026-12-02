function unquoteYaml(value: string): string {
  if (value.length < 2) return value;
  const quote = value[0];
  if ((quote !== '"' && quote !== "'") || value[value.length - 1] !== quote) {
    return value;
  }
  const inner = value.slice(1, -1);
  if (quote === "'") {
    // YAML 单引号标量内不允许孤立单引号（仅支持 '' 转义），避免破坏 'a' + 'b'
    for (let i = 0; i < inner.length; i += 1) {
      if (inner[i] === "'") {
        if (inner[i + 1] === "'") {
          i += 1;
          continue;
        }
        return value;
      }
    }
    return inner.replaceAll("''", "'");
  }
  // YAML 双引号标量内不允许未转义双引号，末尾孤立反斜杠表示闭引号被转义且未闭合，均原样保留
  for (let i = 0; i < inner.length; i += 1) {
    if (inner[i] === "\\") {
      if (i + 1 >= inner.length) return value;
      i += 1;
      continue;
    }
    if (inner[i] === '"') return value;
  }
  return inner.replace(/\\(["\\])/g, "$1");
}

export function parseFrontmatter(raw: string): { data: Record<string, string>; body: string } {
  // 剥离前导 BOM，确保有无 frontmatter 时正文均不残留 BOM 字符。
  const text = raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw;
  // 强制结束围栏 --- 独占一行，避免属性值中的行内 --- 提前截断 frontmatter。
  const match = text.match(/^---[ \t]*\r?\n(?:([\s\S]*?)\r?\n)?---[ \t]*(?:\r?\n|$)([\s\S]*)$/);
  if (!match) return { data: {}, body: text };

  const data: Record<string, string> = {};
  for (const line of (match[1] ?? "").split(/\r?\n/)) {
    const cut = line.indexOf(":");
    if (cut < 1) continue;
    const key = line.slice(0, cut).trim();
    const value = unquoteYaml(line.slice(cut + 1).trim());
    if (key) data[key] = value;
  }

  return { data, body: (match[2] ?? "").replace(/^\r?\n/, "") };
}
