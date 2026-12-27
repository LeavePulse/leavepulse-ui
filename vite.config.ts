import tailwind from "@tailwindcss/vite"
import { kitSfc } from "./scripts/kitSfc"
import { existsSync } from "node:fs"
import { defineConfig, type PluginOption } from "vite"

/*
 * Dev-server helpers a machine keeps for itself in preview/local/ (out of git
 * there), such as the review page saving its ticks to a file: loaded when the
 * file exists, nothing otherwise.
 */
const localPlugin = new URL("./preview/local/vite-plugin.ts", import.meta.url).pathname
const local: PluginOption[] = existsSync(localPlugin) ? [(await import(localPlugin)).default()] : []

export default defineConfig({
  plugins: [...kitSfc(), tailwind(), ...local],
  // Preview output goes to its own dir so a `vite build` of the demo never
  // clobbers the library's dist (which is built by vite.lib.config.ts).
  build: { outDir: "dist-preview" },
  resolve: {
    alias: {
      // Preview needs the runtime template compiler for the live playground.
      // The kit package itself never depends on this build.
      vue: "vue/dist/vue.esm-bundler.js",
      // Resolve the bridge's bare import to our local kit source.
      "@leavepulse/ui": new URL("./src/index.ts", import.meta.url).pathname,
    },
  },
  server: {
    host: "127.0.0.1",
    port: 4500,
    strictPort: true,
    // Agents' worktrees live under .claude/; a file written there must not reload the preview.
    watch: { ignored: ["**/.claude/**"] },
    allowedHosts: ["2.tcp.eu.ngrok.io"],
  },
})
