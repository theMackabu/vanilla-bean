import { transformAsync } from "@babel/core";
import { compilerPlugins, needsTransform } from "../babel/scan.ts";
import type { Ctx } from "./index.ts";

export function jsxPlugin(ctx: Ctx): any {
  return {
    name: "framework:jsx",
    enforce: "pre",
    async transform(code: string, id: string, opts: any) {
      const file = id.split("?")[0];
      if (!needsTransform(file, code)) return null;

      const browser = !ctx.ssrBuild && !opts?.ssr;

      if (browser && /\/src\/middleware\.[jt]s$/.test(file)) return { code: "export default null", map: null };
      const result = await transformAsync(code, {
        filename: id,
        sourceMaps: true,
        babelrc: false,
        configFile: false,
        plugins: compilerPlugins(file, browser ? "b" : "s"),
      });

      return { code: result!.code, map: result!.map };
    },
  };
}
