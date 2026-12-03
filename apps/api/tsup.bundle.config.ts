import { defineConfig } from "tsup";

/** Windows paketi için: tüm bağımlılıklar tek dosyaya gömülür (PGlite hariç; wasm dosyalarıyla ayrı kopyalanır). */
export default defineConfig({
  entry: { server: "src/server.ts" },
  format: ["esm"],
  target: "node22",
  outDir: "dist-bundle",
  clean: true,
  splitting: false,
  noExternal: [/^(?!@electric-sql\/pglite)/],
  external: ["@electric-sql/pglite", "pg-native"],
  banner: { js: 'import { createRequire as __cr } from "node:module"; const require = __cr(import.meta.url);' },
});
