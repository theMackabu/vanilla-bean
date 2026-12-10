import fs from "node:fs";
import { transformSync } from "@babel/core";
import jsxTransformPkg from "@babel/plugin-transform-react-jsx";
import tsTransformPkg from "@babel/plugin-transform-typescript";
import signals from "./signals.ts";
import props from "./props.ts";
import jsxMap from "./jsx-map.ts";
import thunkPlugin from "./jsx-thunk.ts";
import className from "./class-name.ts";
import directives from "./directives.ts";
import autoJsxRuntime from "./auto-runtime.ts";
import ctxThread from "./ctx.ts";
import { setScanner, recordExports } from "./manifest.ts";

const jsxTransform = (jsxTransformPkg as any).default ?? jsxTransformPkg;
const tsTransform = (tsTransformPkg as any).default ?? tsTransformPkg;

const DIRECTIVE = /^\s*(?:\/\/[^\n]*\n|\/\*[\s\S]*?\*\/\s*)*["']use (?:server|client|static)["']/;
export function needsTransform(file: string, code: string): boolean {
  if (/\.[jt]sx$/.test(file)) return true;
  if (!/\.[jt]s$/.test(file) || file.includes("/node_modules/")) return false;
  return DIRECTIVE.test(code) || /\/src\/(?:pages\/.*|middleware|layout|not-found|error-page)\.[jt]s$/.test(file) ||
    (/\/src\//.test(file) && /from\s*["']vanilla-bean(?:\/jotai)?["']/.test(code));
}

const EMPTY = {
  ctx: new Set<string>(),
  known: new Set<string>(),
  actions: new Set<string>(),
  defaultCtx: false,
  defaultKnown: false,
};

export function compilerPlugins(absFile: string, mode: string, scan = false): any[] {
  const ts = /\.tsx?$/.test(absFile);
  const browser = mode === "b";
  const plugins: any[] = [
    signals,
    props,
    jsxMap,
    thunkPlugin,
    className,
    [directives, { server: !browser, browser }],
    [jsxTransform, { runtime: "classic", pragma: "h", pragmaFrag: "Fragment" }],
    [autoJsxRuntime, { source: "vanilla-bean" }],
    [ctxThread, { scan, mode }],
  ];
  if (ts) plugins.unshift([tsTransform, { isTSX: /\.tsx$/.test(absFile), allowDeclareFields: true }]);
  return plugins;
}

function scanFile(absFile: string, mode: string): void {
  const code = fs.readFileSync(absFile, "utf8");
  if (!needsTransform(absFile, code)) {
    recordExports(mode, absFile, EMPTY);
    return;
  }
  transformSync(code, { filename: absFile, babelrc: false, configFile: false, plugins: compilerPlugins(absFile, mode, true) });
}

setScanner(scanFile);
