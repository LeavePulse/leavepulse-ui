import { expect, test } from "./fixtures"

/*
 * A reveal paints a frame or more after it was asked for. Themes switched
 * faster than that must still end on the last one asked for, and the page, the
 * attribute and what is stored must agree on which that is.
 */
for (const order of [["Light", "Dark"], ["Light", "Dark", "Light"], ["Light", "Nord", "Dark"]] as const) {
  test(`the last of ${order.length} quick switches stays: ${order.join(", ")}`, async ({ page }) => {
    await page.goto("/tests/browser/?scenario=nav-names")
    await page.evaluate(async (names) => {
      const kit = await import(/* @vite-ignore */ "/src/index.ts" as string)
      const { setTheme, apply } = kit.useTheme()
      const themes = Object.values(kit.presets) as { name: string }[]
      const named = (name: string) => themes.find((theme) => theme.name === name)!
      apply(named("Dark"))
      await new Promise((resolve) => requestAnimationFrame(resolve))
      for (const name of names) setTheme(named(name))
    }, order as readonly string[])
    // Past the reveal, whose update a browser may run late.
    await page.waitForTimeout(900)
    const ended = await page.evaluate(async () => {
      const kit = await import(/* @vite-ignore */ "/src/index.ts" as string)
      const root = document.documentElement
      const themes = Object.values(kit.presets) as { name: string; mode: string; colors: { surface: string } }[]
      const worn = themes.find((theme) => theme.colors.surface === root.style.getPropertyValue("--color-surface").trim())
      const stored = Object.values(localStorage).flatMap((raw) => {
        try {
          return [(JSON.parse(raw) as { name?: string }).name]
        } catch {
          return []
        }
      })
      return { worn: worn?.name, mode: root.dataset.themeMode, wornMode: worn?.mode, stored: stored.find((name) => themes.some((theme) => theme.name === name)), current: kit.useTheme().currentName.value }
    })
    const last = order.at(-1)
    expect(ended).toEqual({ worn: last, mode: ended.wornMode, wornMode: ended.wornMode, stored: last, current: last })
  })
}

// Following the OS, the first click must show the other look, not repeat this one.
for (const studio of ["0", "1"]) {
  for (const scheme of ["dark", "light"] as const) {
    test(`a first visit follows a ${scheme} system and one click changes the look, studio ${studio}`, async ({ page }) => {
      const other = scheme === "dark" ? "light" : "dark"
      const mode = () => page.evaluate(() => document.documentElement.dataset.themeMode)
      await page.emulateMedia({ colorScheme: scheme })
      await page.goto(`/tests/browser/?scenario=theme-start&studio=${studio}`)
      await expect.poll(mode).toBe(scheme)
      await page.emulateMedia({ colorScheme: other })
      await expect.poll(mode).toBe(other)
      await page.emulateMedia({ colorScheme: scheme })
      await expect.poll(mode).toBe(scheme)
      await page.locator("[data-lp-theme-trigger]").click()
      await expect.poll(mode).toBe(other)
      await page.waitForTimeout(700)
      await page.reload()
      await expect.poll(mode).toBe(other)
    })
  }
}
