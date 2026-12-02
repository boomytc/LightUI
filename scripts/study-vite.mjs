import path from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const workspace = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const studyKitEntry = path.join(workspace, "shared/study-kit/index.ts");

/** 生成独立课题的 Vite 配置，统一绑定 127.0.0.1 与 preview = port - 1000 约定。 */
export function createStudyConfig(metaUrl, port) {
  const root = path.dirname(fileURLToPath(metaUrl));
  return defineConfig({
    root,
    plugins: [react(), tailwindcss()],
    cacheDir: path.join(root, ".cache/vite"),
    resolve: {
      alias: {
        "@": path.join(root, "src"),
        "@lightui/study-kit": studyKitEntry,
      },
      dedupe: ["react", "react-dom"],
    },
    server: {
      host: "127.0.0.1",
      port,
      strictPort: true,
      fs: { allow: [root, workspace] },
    },
    preview: {
      host: "127.0.0.1",
      port: port - 1000,
      strictPort: true,
    },
    build: {
      outDir: path.join(root, "dist"),
      emptyOutDir: true,
      sourcemap: true,
      reportCompressedSize: false,
    },
  });
}
