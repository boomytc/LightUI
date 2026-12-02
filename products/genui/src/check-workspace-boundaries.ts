import { collectBoundaryErrors } from "./check-runners";
import { repoRootFrom } from "./read-sources";

const errors = collectBoundaryErrors(repoRootFrom(import.meta.url));
for (const error of errors) console.error(error);
process.exitCode = errors.length === 0 ? 0 : 1;
