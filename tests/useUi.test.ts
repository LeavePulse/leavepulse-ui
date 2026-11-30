import { describe, expect, test } from "bun:test"
import { createSSRApp, defineComponent, h } from "vue"
import { renderToString } from "vue/server-renderer"
import { lpConfig } from "../src/composables/useLpConfig"
import { mergeUiConfig, useUi } from "../src/composables/useUi"

async function resolve(configUi: Record<string, Record<string, string>> | undefined, lookUi: Record<string, Record<string, string>> | undefined, mine?: Record<string, string>) {
  let out: Record<string, string> = {}
  const Probe = defineComponent({
    setup() {
      const ui = useUi("modal", () => ({ header: "p-5 pb-3 text-lg", footer: "flex justify-end p-5" }), () => mine)
      out = ui.value
      return () => h("div")
    },
  })
  const app = createSSRApp(Probe)
  app.use(lpConfig({ ui: configUi, look: lookUi ? { name: "test", ui: lookUi } : undefined }))
  await renderToString(app)
  return out
}

describe("useUi", () => {
  test("the kit's own classes stand when nothing overrides them", async () => {
    expect(await resolve(undefined, undefined)).toEqual({ header: "p-5 pb-3 text-lg", footer: "flex justify-end p-5" })
  })

  test("look, then config, then the instance, each winning where they conflict", async () => {
    const ui = await resolve({ modal: { header: "p-4 border-b" } }, { modal: { header: "p-2 text-sm" } }, { header: "p-3" })
    // Padding: kit p-5 pb-3 → look p-2 → config p-4 → instance p-3 (a later p-* takes pb-* with it);
    // text-sm from the look beats text-lg; border-b, which nothing else says, is simply added.
    expect(ui.header.split(" ").sort()).toEqual(["border-b", "p-3", "text-sm"].sort())
    expect(ui.footer).toBe("flex justify-end p-5")
  })

  test("nested configs refine per part instead of replacing the component", () => {
    expect(mergeUiConfig({ modal: { header: "p-4", footer: "gap-2" } }, { modal: { header: "p-2" }, table: { row: "h-9" } })).toEqual({
      modal: { header: "p-2", footer: "gap-2" },
      table: { row: "h-9" },
    })
  })
})
