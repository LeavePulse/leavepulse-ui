import type { Page } from "@playwright/test"
import { expect, test } from "./fixtures"

const open = async (page: Page, query = "") => {
  await page.goto(`/tests/browser/?scenario=lyrics&${query}`)
  await page.locator("[data-part=line]").first().waitFor()
}
const at = async (page: Page, time: number) => {
  await page.evaluate((seconds) => void ((window as never as { lyrics: { time: number } }).lyrics.time = seconds), time)
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
}
const word = (page: Page, text: string) => page.locator("[data-word]", { hasText: text }).first()
const sung = (page: Page, text: string) => word(page, text).evaluate((el) => Number(el.style.getPropertyValue("--lp-lyric-sung")))
const lit = (page: Page) => page.locator("[data-part=line][aria-current=true]")

test("a word fills with the clock, forward and back, and only the one being sung", async ({ page }) => {
  await open(page)
  await at(page, 1.2)
  await expect(word(page, "Short")).toHaveAttribute("data-word", "now")
  expect(await sung(page, "Short")).toBeCloseTo(0.5, 1)
  await at(page, 3.3)
  await expect(word(page, "Short")).toHaveAttribute("data-word", "sung")
  expect(await sung(page, "looong")).toBeCloseTo(0.5, 1)
  await expect(word(page, "behind")).toHaveAttribute("data-word", "now")
  await at(page, 1.1)
  await expect(word(page, "looong")).toHaveAttribute("data-word", "ahead")
  expect(await sung(page, "Short")).toBeCloseTo(0.25, 1)
  await expect(page.locator("[data-word=now]")).toHaveCount(1)
})

test("the letters of a held word swell over their own places; nothing changes its size", async ({ page }) => {
  await open(page)
  await at(page, 0)
  const sizes = () => page.locator("[data-word]:not([data-part=backing] *), [data-part=line]").evaluateAll((els) => els.map((el) => [(el as HTMLElement).offsetLeft, (el as HTMLElement).offsetTop, (el as HTMLElement).offsetWidth, (el as HTMLElement).offsetHeight].join()))
  const before = await sizes()
  await at(page, 3.3)
  await expect(word(page, "looong").locator("[data-letter]")).toHaveCount(6)
  expect(await sizes()).toEqual(before)
  // The letters are drawn, not written: a copy and a reader get the word once.
  expect(await word(page, "looong").evaluate((el) => el.textContent)).toBe("looong")
  await expect(lit(page)).toHaveText(/Short and looong\s*behind/)
  await at(page, 5.6)
  await expect(page.locator("[data-letter]")).toHaveCount(0)
  await at(page, 6.2)
  await expect(word(page, "office")).toHaveAttribute("data-word", "now")
  await expect(page.locator("[data-letter]")).toHaveCount(0)
})

test("a line that knows only its own time is not cut into words, unless an estimate is asked for", async ({ page }) => {
  await open(page)
  await at(page, 8.5)
  await expect(lit(page)).toHaveText("Whole line")
  await expect(lit(page).locator("[data-word]")).toHaveCount(0)
  await open(page, "estimate")
  await expect(page.locator("[data-part=line]", { hasText: "Whole line" }).locator("[data-word]")).toHaveCount(2)
})

test("two voices are lit at once, on their own sides", async ({ page }) => {
  await open(page, "words=duet")
  await at(page, 18)
  await expect(lit(page)).toHaveCount(2)
  const aligns = await lit(page).evaluateAll((els) => els.map((el) => getComputedStyle(el).textAlign))
  expect(aligns).toEqual(["left", "right"])
})

for (const low of ["", "&low"]) {
  test(`a backing that outlasts its line keeps both in sight in the middle of a song${low && ", in a low box too"}`, async ({ page }) => {
    await open(page, `words=harbour${low}`)
    await at(page, 40)
    // "Every name" is sung on while "If the tide" has begun.
    await at(page, 46)
    await expect(lit(page)).toHaveCount(2)
    const inside = () =>
      lit(page).evaluateAll((els) => {
        const box = document.querySelector("[data-lp-lyrics]")!.getBoundingClientRect()
        return els.map((el) => el.getBoundingClientRect()).map((rect) => rect.top >= box.top && rect.bottom <= box.bottom)
      })
    await expect.poll(inside).toEqual([true, true])
  })
}

for (const dir of ["ltr", "rtl"]) {
  test(`voices take their sides from the page, and an Arabic word fills from its right (${dir})`, async ({ page }) => {
    for (const words of ["arabic", "duet"]) {
      await open(page, `words=${words}&dir=${dir}`)
      await at(page, words === "arabic" ? 2.5 : 9)
      const sides = await page.locator("[data-line][data-side]").evaluateAll((els) =>
        els.slice(0, 2).map((el) => {
          const box = el.getBoundingClientRect()
          const range = document.createRange()
          range.selectNodeContents(el)
          const text = range.getBoundingClientRect()
          const word = el.querySelector("[data-word]")!.getBoundingClientRect()
          const last = [...el.querySelectorAll("[data-word]")].at(-1)!.getBoundingClientRect()
          const [left, right] = [Math.min(word.left, last.left) - box.left, box.right - Math.max(word.right, last.right)]
          return text.width && left < right ? "left" : "right"
        }),
      )
      expect(sides, words).toEqual(dir === "ltr" ? ["left", "right"] : ["right", "left"])
      if (words === "arabic") expect(await page.locator('[data-word="now"]').first().evaluate((el) => (el as HTMLElement).style.getPropertyValue("--lp-lyric-side"))).toBe("to left")
    }
  })
}

test("a press goes to the word, or to the line beside the words", async ({ page }) => {
  await open(page)
  await word(page, "and").click()
  await page.locator("[data-part=line]", { hasText: "Whole line" }).click()
  expect(await page.evaluate(() => [...(window as never as { lyrics: { pressed: number[] } }).lyrics.pressed])).toEqual([1.4, 8])
})

test("the languages button puts a translation under its line", async ({ page }) => {
  await open(page, "words=snow")
  await expect(page.locator("[data-part=beside]")).toHaveCount(0)
  await page.getByRole("button", { name: "Translations and pronunciation" }).click()
  await page.getByRole("menuitemcheckbox", { name: "German" }).click()
  await expect(page.locator("[data-part=beside]").first()).toHaveText("Eine Nacht, in der leise Schnee fällt")
})

test("nothing is drawn while the song is paused", async ({ page }) => {
  await open(page, "player")
  const frames = () =>
    page.evaluate(async () => {
      const el = document.querySelector("[data-lp-lyrics]")!
      let count = 0
      const watch = new MutationObserver((list) => (count += list.length))
      watch.observe(el, { attributes: true, childList: true, subtree: true })
      await new Promise((done) => setTimeout(done, 500))
      watch.disconnect()
      return count
    })
  await page.evaluate(() => (window as never as { player: { toggle(): void } }).player.toggle())
  expect(await frames()).toBeGreaterThan(5)
  await page.evaluate(() => (window as never as { player: { toggle(): void } }).player.toggle())
  await page.waitForTimeout(700)
  expect(await frames()).toBe(0)
})

test("a class for the current line colours its timed words, its letters and the dots of a pause", async ({ page }) => {
  await open(page, `ui=${encodeURIComponent(JSON.stringify({ lyrics: { current: "text-danger", line: "text-brand" } }))}`)
  await page.addStyleTag({ content: "body { --color-danger: rgb(200, 0, 0); --color-brand: rgb(0, 90, 0); --color-muted: rgb(1, 2, 3) }" })
  const colour = (of: ReturnType<Page["locator"]>) => of.evaluate((el) => getComputedStyle(el).color)
  await at(page, 1.6)
  await page.waitForTimeout(600)
  expect(await colour(word(page, "Short"))).toBe("rgb(200, 0, 0)")
  expect(await word(page, "and").evaluate((el) => getComputedStyle(el).backgroundImage)).toContain("rgb(200, 0, 0)")
  expect(await colour(word(page, "looong"))).toBe("rgb(1, 2, 3)")
  // A line that is not being sung has the line's own colour, words and all.
  expect(await colour(word(page, "office"))).toMatch(/^(rgb\(0, 90, 0\)|color\(srgb 0 0\.35\d* 0\))$/)
  await at(page, 4.7)
  expect(await page.locator("[data-letter]").first().evaluate((el) => getComputedStyle(el).webkitTextFillColor)).not.toContain("rgb(0, 0, 0)")
  await expect(page.locator("[data-letter]").first()).toHaveCSS("color", "rgb(200, 0, 0)")
  // An app's own rule for a word wins: the kit's are in a layer.
  await page.addStyleTag({ content: "[data-word] { color: rgb(9, 9, 9) }" })
  await expect(word(page, "Short")).toHaveCSS("color", "rgb(9, 9, 9)")
})

test("the dots of a pause take the current line's colour", async ({ page }) => {
  await open(page, `words=harbour&ui=${encodeURIComponent(JSON.stringify({ lyrics: { current: "text-danger" } }))}`)
  await page.addStyleTag({ content: "body { --color-danger: rgb(200, 0, 0) }" })
  await at(page, 3)
  await expect(page.locator("[data-part=line] .rounded-full").first()).toHaveCSS("background-color", "rgb(200, 0, 0)")
})

test.describe("reduced motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } })
  test("colour and nothing else", async ({ page }) => {
    await open(page)
    await at(page, 3.3)
    await expect(word(page, "looong")).toHaveAttribute("data-word", "now")
    await expect(page.locator("[data-letter]")).toHaveCount(0)
    expect(await word(page, "looong").evaluate((el) => getComputedStyle(el).translate)).toBe("none")
  })
})
