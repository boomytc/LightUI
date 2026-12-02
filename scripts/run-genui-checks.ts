import path from "node:path";
import { fileURLToPath } from "node:url";
import { collectBoundaryErrors, collectContractErrors } from "../products/genui/src/check-runners";
import { readWorkspaceSources } from "../products/genui/src/read-sources";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sources = readWorkspaceSources(repoRoot);
const errors = [
  ...collectBoundaryErrors(repoRoot, sources),
  ...collectContractErrors(repoRoot, sources),
];

for (const error of errors) console.error(error);
process.exitCode = errors.length === 0 ? 0 : 1;
