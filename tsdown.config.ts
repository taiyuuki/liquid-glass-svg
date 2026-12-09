import { defineConfig } from "tsdown";

export default defineConfig({
  entry: ["src/index.ts", "src/auto.ts", "src/element.ts", "src/vue.ts"],
  format: "esm",
  platform: "browser",
  target: "es2020",
  dts: true,
  clean: true,
});
