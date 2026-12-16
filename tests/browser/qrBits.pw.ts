import type { Page } from "@playwright/test"
import { expect, test } from "./fixtures"

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 900 })
  await page.goto("/tests/browser/?scenario=qr-bits")
})

const el = (page: Page, name: string) => page.locator(`[data-test=${name}]`)

test("draws a crisp SVG of the asked size with an accessible name", async ({ page }) => {
  const svg = el(page, "qr").locator("svg[data-part=code]")
  await expect(svg).toHaveAttribute("role", "img")
  await expect(svg).toHaveAttribute("aria-label", "QR code: https://leavepulse.dev/invite/nevery")
  await expect(svg).toHaveAttribute("shape-rendering", "crispEdges")
  const box = (await svg.boundingBox())!
  expect(box.width).toBeCloseTo(200, 0)
  expect(box.height).toBeCloseTo(200, 0)
  const view = await svg.getAttribute("viewBox")
  const version = Number(await svg.getAttribute("data-version"))
  expect(view).toBe(`0 0 ${version * 4 + 17 + 8} ${version * 4 + 17 + 8}`)
  expect((await svg.locator("[data-part=modules]").getAttribute("d"))!.length).toBeGreaterThan(100)
})

for (const theme of ["", "dark", "light", "graphite", "graphiteLight", "paper", "paperDark"]) {
  test(`auto palette under ${theme || "the default tokens"}: dark modules on a light ground`, async ({ page }) => {
    const lum = (c: string) => {
      const m = c.match(/[\d.]+/g)!.map(Number)
      return 0.2126 * m[0]! + 0.7152 * m[1]! + 0.0722 * m[2]!
    }
    await page.goto(`/tests/browser/?scenario=qr-bits&theme=${theme}`)
    const svg = el(page, "qr").locator("svg[data-part=code]")
    const dark = await svg.locator("[data-part=modules]").evaluate((n) => getComputedStyle(n).fill)
    const light = await svg.locator("rect").evaluate((n) => getComputedStyle(n).fill)
    expect(lum(light) - lum(dark), "modules clearly darker than the ground").toBeGreaterThan(100)
  })
}

test("paper palette is black on white", async ({ page }) => {
  const svg = el(page, "qr-paper").locator("svg[data-part=code]")
  expect(await svg.locator("[data-part=modules]").evaluate((n) => getComputedStyle(n).fill)).toBe("rgb(0, 0, 0)")
  expect(await svg.locator("rect").evaluate((n) => getComputedStyle(n).fill)).toBe("rgb(255, 255, 255)")
  await expect(svg).toHaveAttribute("viewBox", /^0 0 (\d+) \1$/)
})

test("a logo sits centred on a cleared square and the level rises to H", async ({ page }) => {
  const host = el(page, "qr-logo")
  const svg = host.locator("svg[data-part=code]")
  await expect(svg).toHaveAttribute("data-ecc", "H")
  const logo = host.locator("[data-part=logo]")
  await expect(logo.locator("svg")).toBeVisible({ timeout: 15_000 })
  const a = (await svg.boundingBox())!
  const b = (await logo.boundingBox())!
  expect(Math.abs(a.x + a.width / 2 - (b.x + b.width / 2))).toBeLessThan(1)
  expect(Math.abs(a.y + a.height / 2 - (b.y + b.height / 2))).toBeLessThan(1)
  expect(b.width / a.width).toBeGreaterThan(0.12)
  expect(b.width / a.width).toBeLessThan(0.25)
})

test("text too long for a code shows why instead of a broken picture", async ({ page }) => {
  const host = el(page, "qr-long")
  await expect(host.locator("svg")).toHaveCount(0)
  await expect(host.locator("[data-part=error]")).toHaveText("Too long for a QR code")
})

test("a new value redraws the code; Download saves an SVG", async ({ page }) => {
  const path = el(page, "qr").locator("[data-part=modules]")
  const before = await path.getAttribute("d")
  await el(page, "change").click()
  await expect(path).not.toHaveAttribute("d", before!)
  const [download] = await Promise.all([page.waitForEvent("download"), el(page, "qr").getByRole("button", { name: "Download" }).click()])
  expect(download.suggestedFilename()).toBe("qr-code.svg")
})

for (const name of ["qr", "qr-logo", "qr-paper"]) {
  test(`${name}: what LpQrCode draws, the kit's reader reads back (also turned and scaled)`, async ({ page }) => {
    await expect(el(page, name).locator("svg[data-part=code]")).toBeVisible()
    await expect(el(page, name).locator("[data-part=logo] svg")).toHaveCount(name === "qr-logo" ? 1 : 0, { timeout: 15_000 })
    const read = await page.evaluate(async (test) => {
      const host = document.querySelector(`[data-test=${test}]`)!
      const frame = host.querySelector("[data-part=frame]") as HTMLElement
      const svg = frame.querySelector("svg[data-part=code]") as SVGSVGElement
      // Bake the theme's colours into a copy, so it draws the same outside the page.
      const copy = svg.cloneNode(true) as SVGSVGElement
      copy.setAttribute("xmlns", "http://www.w3.org/2000/svg")
      copy.querySelector("rect")!.setAttribute("style", `fill:${getComputedStyle(svg.querySelector("rect")!).fill}`)
      copy.querySelector("path")!.setAttribute("style", `fill:${getComputedStyle(svg.querySelector("path")!).fill}`)
      const img = new Image()
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`
      await img.decode()
      // The dev server serves the kit's source by its path; a non-literal keeps tsc from resolving it on disk.
      const kit = "/src/index.ts"
      const { decodeQrImage } = (await import(kit)) as typeof import("../../src")
      const out: string[] = []
      for (const [turn, side] of [[0, 260], [0.35, 300], [-1.2, 420]] as const) {
        const canvas = document.createElement("canvas")
        canvas.width = canvas.height = 480
        const ctx = canvas.getContext("2d")!
        ctx.fillStyle = "#777"
        ctx.fillRect(0, 0, 480, 480)
        ctx.translate(240, 240)
        ctx.rotate(turn)
        ctx.drawImage(img, -side / 2, -side / 2, side, side)
        // The logo is HTML over the code: paint a plain square where it sits.
        const logo = host.querySelector("[data-part=logo]") as HTMLElement | null
        if (logo) {
          const k = side / frame.clientWidth
          ctx.fillStyle = "#fff"
          ctx.fillRect((-logo.offsetWidth / 2) * k, (-logo.offsetHeight / 2) * k, logo.offsetWidth * k, logo.offsetHeight * k)
        }
        out.push(decodeQrImage(ctx.getImageData(0, 0, 480, 480))?.text ?? "")
      }
      return out
    }, name)
    expect(read).toEqual(Array(3).fill("https://leavepulse.dev/invite/nevery"))
  })
}
