import { readFileSync } from "node:fs";
import { dirname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { compileFunction, createContext } from "node:vm";
import ts from "typescript";

export const frontend = fileURLToPath(new URL("../../", import.meta.url));
const src = resolve(frontend, "src");
const cache = new Map();
const context = createContext({}, { codeGeneration: { strings: false, wasm: false } });

export function readJson(file) {
  return JSON.parse(readFileSync(file, "utf8"));
}

function loadFromRoot(rootDir, relativePath) {
  const normalizedRoot = resolve(rootDir);
  const path = resolve(normalizedRoot, relativePath);
  if (!path.startsWith(normalizedRoot + sep)) throw new Error(`Source outside root: ${relativePath}`);
  if (cache.has(path)) return cache.get(path);
  if (path.endsWith(".json")) {
    const data = readJson(path);
    cache.set(path, data);
    return data;
  }
  if (!path.endsWith(".ts")) throw new Error(`Expected local TypeScript: ${path}`);
  const { outputText } = ts.transpileModule(readFileSync(path, "utf8"), {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      esModuleInterop: true,
    },
  });
  function localRequire(name) {
    if (!name.startsWith("./") && !name.startsWith("../") && !name.startsWith("@/")) {
      throw new Error(`Unsupported forecast data import: ${name}`);
    }
    const base = name.startsWith("@/") ? src : normalizedRoot;
    const resolved = name.startsWith("@/")
      ? resolve(src, name.slice(2))
      : resolve(dirname(path), name);
    const relative = resolved.startsWith(base + sep)
      ? resolved.slice(base.length + 1)
      : resolved.slice(normalizedRoot.length + 1);
    const effectiveBase = resolved.startsWith(base + sep) ? base : normalizedRoot;
    const target = relative.endsWith(".json") || relative.endsWith(".ts") ? relative : relative + ".ts";
    return loadFromRoot(effectiveBase, target);
  }
  const exports = {};
  compileFunction(outputText, ["exports", "require"], { filename: path, parsingContext: context })(
    exports,
    localRequire
  );
  cache.set(path, exports);
  return exports;
}

// Only the repository's local TS/JSON graph is needed. Erase types with the
// existing dev compiler and resolve app aliases without booting Next or its APIs.
export function loadSource(relativePath) {
  return loadFromRoot(src, relativePath);
}

export function loadFrontendModule(relativePath) {
  return loadFromRoot(frontend, relativePath);
}
