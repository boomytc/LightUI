import { parentPort, workerData } from "node:worker_threads";
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const { repoRoot, projects } = workerData;

const formatHost = {
  getCanonicalFileName: (f) => f,
  getCurrentDirectory: () => repoRoot,
  getNewLine: () => "\n",
};

// 同一 worker 内仅为完全一致的 compilerOptions 复用 oldProgram（如全部 study 项目），
// 避免重复解析 lib.*.d.ts 与 @types/react，同时杜绝跨配置状态串扰。
const programByOptionsKey = new Map();
const results = [];

for (const project of projects) {
  const configPath = project.configPath;
  const readResult = ts.readConfigFile(configPath, ts.sys.readFile);
  if (readResult.error) {
    results.push({
      id: project.id,
      ok: false,
      diagnostics: [ts.formatDiagnostic(readResult.error, formatHost)],
      deps: [],
    });
    continue;
  }

  const parsed = ts.parseJsonConfigFileContent(
    readResult.config,
    ts.sys,
    path.dirname(configPath),
    { noEmit: true, pretty: false },
    configPath,
  );

  if (parsed.errors.length > 0) {
    results.push({
      id: project.id,
      ok: false,
      diagnostics: parsed.errors.map((d) => ts.formatDiagnostic(d, formatHost)),
      deps: [],
    });
    continue;
  }

  const optionsKey = JSON.stringify({
    ...parsed.options,
    configFilePath: undefined,
  });

  const host = ts.createCompilerHost(parsed.options, true);
  const prevProgram = project.allowReuse ? programByOptionsKey.get(optionsKey) : undefined;
  const program = ts.createProgram({
    rootNames: parsed.fileNames,
    options: parsed.options,
    host,
    oldProgram: prevProgram,
  });

  if (project.allowReuse) {
    programByOptionsKey.set(optionsKey, program);
  }

  const diagnostics = ts.getPreEmitDiagnostics(program);
  if (diagnostics.length > 0) {
    results.push({
      id: project.id,
      ok: false,
      diagnostics: diagnostics.map((d) => ts.formatDiagnostic(d, formatHost)),
      deps: [],
    });
    continue;
  }

  // 记录非 node_modules 的精确依赖文件集合，供温缓存指纹校验使用
  const deps = [];
  const seen = new Set();
  for (const sf of program.getSourceFiles()) {
    const abs = path.resolve(sf.fileName);
    if (abs.includes(`${path.sep}node_modules${path.sep}`)) continue;
    if (!seen.has(abs) && fs.existsSync(abs)) {
      seen.add(abs);
      deps.push(path.relative(repoRoot, abs).split(path.sep).join("/"));
    }
  }
  deps.sort();

  results.push({
    id: project.id,
    ok: true,
    diagnostics: [],
    deps,
  });
}

parentPort.postMessage(results);
