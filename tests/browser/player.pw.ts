import AxeBuilder from "@axe-core/playwright"
import type { Locator, Page } from "@playwright/test"
import { expect, test } from "./fixtures"
import { cutGlow } from "./cutGlow"
import { fingers } from "./touch"

const open = async (page: Page, query: string, width = 1280, height = 800) => {
  await page.setViewportSize({ width, height })
  await page.goto(`/tests/browser/?scenario=player&${query}`)
}
const bar = (page: Page) => page.locator("[data-lp-player-bar]").first()
const sheet = (page: Page) => page.getByRole("dialog", { name: "Now playing" })
/** Nothing sticks out of the box it is in, sideways. */
const fits = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)

test("a wide bar plays, seeks by keys, and opens its queue beside the page", async ({ page }) => {
  await open(page, "part=bar")
  await bar(page).getByRole("button", { name: "Play", exact: true }).click()
  await expect(bar(page).getByRole("button", { name: "Pause", exact: true })).toBeVisible()
  const seek = bar(page).getByRole("slider", { name: "Seek" }).first()
  const at = Number(await seek.getAttribute("aria-valuenow"))
  await seek.focus()
  await page.keyboard.press("ArrowRight")
  await expect.poll(async () => Number(await seek.getAttribute("aria-valuenow"))).toBeGreaterThanOrEqual(at + 5)
  await bar(page).getByRole("button", { name: "Queue" }).click()
  await expect(page.getByRole("dialog", { name: "Queue" })).toBeVisible()
  await expect(sheet(page)).toHaveCount(0)
})

test("the mini player opens the full view, and Escape gives the focus back to it", async ({ page }) => {
  await open(page, "part=bar", 390, 780)
  const opener = bar(page).getByRole("button", { name: "Open player" })
  await opener.focus()
  await page.keyboard.press("Enter")
  await expect(sheet(page)).toBeVisible()
  await sheet(page).getByRole("button", { name: "Lyrics" }).click()
  await expect(sheet(page).locator("[data-lp-lyrics]")).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(sheet(page)).toHaveCount(0)
  await expect(opener).toBeFocused()
})

test("a press on the way turns the sheet round, and nothing is left behind", async ({ page }) => {
  await open(page, "part=bar", 390, 780)
  await bar(page).getByRole("button", { name: "Open player" }).click()
  await expect(sheet(page)).toHaveCount(1)
  await page.waitForTimeout(90)
  await page.keyboard.press("Escape")
  await expect(sheet(page)).toHaveCount(0)
  await bar(page).getByRole("button", { name: "Open player" }).click()
  await expect(sheet(page).getByRole("slider", { name: "Seek" })).toBeVisible()
  await expect.poll(() => sheet(page).evaluate((el) => el.getBoundingClientRect().top)).toBe(0)
})

test("with motion off the full view is simply there", async ({ page }) => {
  await open(page, "part=bar&motion=off", 390, 780)
  await bar(page).getByRole("button", { name: "Open player" }).click()
  await expect(sheet(page)).toBeVisible()
  expect(await sheet(page).evaluate((el) => el.getBoundingClientRect().top)).toBe(0)
})

test.describe("fingers", () => {
  test.use({ hasTouch: true })
  test("a finger pulls the player down; let go near the top it stays", async ({ page }) => {
    await open(page, "part=bar", 390, 780)
    await bar(page).getByRole("button", { name: "Open player" }).click()
    await expect(sheet(page)).toBeVisible()
    await page.waitForTimeout(700)
    const hand = await fingers(page)
    const pull = async (by: number) => {
      await hand.start([{ x: 195, y: 200 }])
      for (let i = 1; i <= 8; i++) {
        await hand.move([{ x: 195, y: 200 + (by * i) / 8 }])
        await page.waitForTimeout(30)
      }
      await page.waitForTimeout(120)
      await hand.end()
    }
    await pull(60)
    await page.waitForTimeout(600)
    await expect(sheet(page)).toBeVisible()
    await pull(520)
    await expect(sheet(page)).toHaveCount(0)
  })
  test("a tap opens the volume over the full view, with mute inside; a mouse on the same screen still mutes", async ({ page }) => {
    await open(page, "part=bar", 390, 780)
    await bar(page).getByRole("button", { name: "Open player" }).tap()
    await expect(sheet(page)).toBeVisible()
    await page.waitForTimeout(700)
    const button = sheet(page).locator("[data-action=volume] button").first()
    await button.tap()
    const panel = page.getByRole("dialog", { name: "Volume" })
    await expect(panel).toBeVisible()
    expect(await read(page, "muted")).toBe(false)
    // On top, not behind.
    expect(await panel.evaluate((el) => { const b = el.getBoundingClientRect(); return el.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)) })).toBe(true)
    await panel.getByRole("button", { name: "Mute" }).tap()
    expect(await read(page, "muted")).toBe(true)
    await page.keyboard.press("Escape")
    await expect(panel).toHaveCount(0)
    await expect(sheet(page)).toBeVisible()
    await button.click()
    expect(await read(page, "muted")).toBe(false)
  })
  test("a long press opens the menu a right click does", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "fingers are Chromium's")
    await open(page, "part=bar", 390, 780)
    const box = (await page.locator("li[data-track-index='2']").boundingBox())!
    const hand = await fingers(page)
    await hand.start([{ x: box.x + 120, y: box.y + 30 }])
    await expect(page.getByRole("menu")).toBeVisible({ timeout: 3000 })
    await hand.end()
    await expect(page.getByRole("menu").getByText("Play next", { exact: true })).toBeVisible()
  })
})

test("keys drive it, stay out of fields, and leave Space to a focused button", async ({ page }) => {
  await open(page, "part=bar&keys")
  const status = () => page.evaluate(() => (window as never as { player: { status: { value: string } } }).player.status.value)
  await page.keyboard.press("Space")
  await expect.poll(status).toBe("playing")
  await page.getByLabel("Field").fill("")
  await page.getByLabel("Field").press("Space")
  await expect(page.getByLabel("Field")).toHaveValue(" ")
  await page.getByRole("button", { name: "Before" }).focus()
  await page.keyboard.press("Space")
  expect(await status()).toBe("playing")
  await page.keyboard.press("t")
  await expect(sheet(page).locator("[data-lp-lyrics]")).toBeVisible()
  await page.keyboard.press("t")
  await expect(sheet(page).locator("[data-lp-lyrics]")).toHaveCount(0)
  // An open menu keeps the keys, and so does a modifier the browser may own.
  await page.keyboard.press("Escape")
  await expect(sheet(page)).toHaveCount(0)
  await page.keyboard.press("Control+s")
  expect(await read(page, "shuffle")).toBe(false)
  await bar(page).getByRole("button", { name: "Next track" }).locator("visible=true").click({ button: "right" })
  await expect(page.getByRole("menu")).toBeVisible()
  await page.keyboard.press("s")
  expect(await read(page, "shuffle")).toBe(false)
})

test("the buttons are the app's to choose, its own among them", async ({ page }) => {
  await open(page, "part=own")
  await expect(bar(page).getByRole("button", { name: "Next track" }).locator("visible=true")).toHaveCount(0)
  await bar(page).getByRole("button", { name: "Share" }).locator("visible=true").click()
  await expect(page.getByTestId("shared")).not.toBeEmpty()
  await page.setViewportSize({ width: 390, height: 780 })
  await expect(bar(page).getByRole("button", { name: "Share" }).locator("visible=true")).toHaveCount(1)
})

test("two players do not touch each other", async ({ page }) => {
  await open(page, "part=two")
  await page.getByTestId("second").getByRole("button", { name: "Play", exact: true }).click()
  await expect(page.getByTestId("second").getByRole("button", { name: "Pause", exact: true })).toBeVisible()
  await expect(bar(page).getByRole("button", { name: "Play", exact: true }).locator("visible=true")).toHaveCount(1)
})

test("a track moves by the keyboard", async ({ page }) => {
  await open(page, "part=list")
  const before = (await page.getByTestId("order").innerText()).split(" ")
  await page.getByRole("button", { name: /^Reorder / }).first().focus()
  await page.keyboard.press("Space")
  await page.keyboard.press("ArrowDown")
  await page.keyboard.press("Space")
  await expect(page.getByTestId("order")).toHaveText([before[1], before[0], ...before.slice(2)].join(" "))
})

test("chapters lead to their place, and 15 seconds are 15 seconds", async ({ page }) => {
  await open(page, "part=podcast", 390, 780)
  const seek = page.getByRole("slider", { name: "Seek" })
  await page.locator("[data-lp-chapter-list]").getByRole("button").nth(3).click()
  await expect.poll(async () => Number(await seek.getAttribute("aria-valuenow"))).toBeGreaterThanOrEqual(1290)
  const at = Number(await seek.getAttribute("aria-valuenow"))
  await page.getByRole("button", { name: "Back 15 seconds" }).click()
  await expect.poll(async () => Number(await seek.getAttribute("aria-valuenow"))).toBe(at - 15)
})

test("in the app shell it stands on the bottom navigation, and the page is told of both", async ({ page }) => {
  await open(page, "part=shell", 390, 780)
  const box = async (sel: string) => (await page.locator(sel).first().boundingBox())!
  const player = await box("[data-part=player]")
  const nav = await box("[data-lp-bottom-nav]")
  expect(Math.abs(player.y + player.height - nav.y)).toBeLessThanOrEqual(1)
  const covered = await page.evaluate(() => {
    const el = [...document.querySelectorAll<HTMLElement>("*")].find((one) => one.style.getPropertyValue("--lp-shell-bottom"))
    return Number.parseFloat(el?.style.getPropertyValue("--lp-shell-bottom") ?? "0")
  })
  expect(Math.abs(covered - player.height - nav.height)).toBeLessThanOrEqual(1)
})

const vol = (page: Page) => page.evaluate(() => (window as never as { player: { volume: { value: number } } }).player.volume.value)
const set = (page: Page, name: string, value: unknown) => page.evaluate(([n, v]) => (window as never as { player: Record<string, (v: unknown) => void> }).player[n as string]!(v), [name, value] as const)
const read = (page: Page, name: string) => page.evaluate((n) => (window as never as { player: Record<string, { value: unknown }> }).player[n]!.value, name)

test("the volume pops up over its button, moves nothing, and survives the way to it", async ({ page }) => {
  await open(page, "part=looks")
  await set(page, "setVolume", 0.5)
  const row = page.getByTestId("popover")
  const places = () => row.locator("button").evaluateAll((all) => all.map((el) => Math.round(el.getBoundingClientRect().left)))
  const before = await places()
  const button = row.locator("[data-action=volume] button")
  await button.hover()
  const panel = page.getByRole("dialog", { name: "Volume" })
  await expect(panel).toBeVisible()
  expect(await places()).toEqual(before)
  const box = (await panel.locator("[data-lp-slider]").boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height - 6, { steps: 12 })
  await page.waitForTimeout(400)
  await expect(panel).toBeVisible()
  await page.mouse.down()
  // Past the top end, so that the popup's own way in does not matter.
  await page.mouse.move(box.x + 300, box.y - 40, { steps: 6 })
  await page.waitForTimeout(400)
  await expect(panel).toBeVisible()
  expect(await vol(page)).toBeGreaterThan(0.95)
  await page.mouse.up()
  await page.keyboard.press("Escape")
  await expect(panel).toHaveCount(0)
  await page.mouse.move(5, 5)
  await button.click()
  expect(await read(page, "muted")).toBe(true)
})

test("the wheel turns the volume 5% a notch and 1% with Shift, and the page keeps a roll of its own", async ({ page }) => {
  await open(page, "part=looks", 1280, 400)
  await set(page, "setVolume", 0.5)
  await page.getByTestId("row").locator("[data-action=volume] button").hover()
  await page.mouse.wheel(0, -100)
  await expect.poll(() => vol(page)).toBeCloseTo(0.55)
  await page.keyboard.down("Shift")
  await page.mouse.wheel(0, 100)
  await page.keyboard.up("Shift")
  await expect.poll(() => vol(page)).toBeCloseTo(0.54)
  await page.waitForTimeout(300)
  // A roll that began on the page scrolls the controls under the pointer: they do not turn.
  const button = page.getByTestId("row").locator("[data-action=volume] button")
  const roll = (gap: number) => button.evaluate(async (el, gap) => {
    const turn = (at: Element) => at.dispatchEvent(new WheelEvent("wheel", { deltaY: -100, bubbles: true, cancelable: true, view: window }))
    turn(document.body)
    await new Promise((done) => setTimeout(done, gap))
    turn(el)
  }, gap)
  await roll(60)
  await page.waitForTimeout(150)
  expect(await vol(page)).toBeCloseTo(0.54)
  await page.waitForTimeout(300)
  // A pause between them, and it is a roll of the button's own.
  await roll(400)
  await expect.poll(() => vol(page)).toBeCloseTo(0.59)
})

test("a video takes the volume popup too: nothing in its controls moves", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=video-player&volume=popover")
  const player = page.locator("[data-lp-video-player]").first()
  await player.hover()
  const mute = player.getByRole("button", { name: "Mute" })
  await expect(mute).toBeEnabled()
  const widths = () => player.locator("[data-lp-player-controls] button").evaluateAll((all) => all.map((el) => Math.round(el.getBoundingClientRect().left)))
  const before = await widths()
  await mute.hover()
  const slider = page.getByRole("dialog", { name: "Volume" }).getByRole("slider")
  await expect(slider).toBeVisible()
  expect(await widths()).toEqual(before)
  await slider.focus()
  await page.keyboard.press("ArrowDown")
  expect(await player.locator("video").evaluate((el: HTMLVideoElement) => el.volume)).toBeLessThan(1)
})

test("the keyboard opens the volume, the arrows turn it, a menu sets it", async ({ page }) => {
  await open(page, "part=looks")
  await set(page, "setVolume", 0.5)
  const button = page.getByTestId("popover").locator("[data-action=volume] button")
  await page.getByTestId("popover").getByRole("button", { name: "Shuffle" }).focus()
  await page.keyboard.press("Tab")
  await expect(button).toBeFocused()
  await expect(page.getByRole("dialog", { name: "Volume" })).toBeVisible()
  await page.keyboard.press("ArrowUp")
  expect(await vol(page)).toBeCloseTo(0.55)
  await page.getByTestId("button").locator("[data-action=volume] button").click({ button: "right" })
  await page.getByRole("menuitemradio", { name: "25%" }).or(page.getByRole("menuitem", { name: "25%" })).click()
  expect(await vol(page)).toBeCloseTo(0.25)
})

test("the speed, repeat, queue and lyrics have their looks too", async ({ page }) => {
  await open(page, "part=looks")
  const row = page.getByTestId("others")
  // Both speed buttons: the looks other than the first come with code of their own.
  await expect(row.locator("[data-action=rate]")).toHaveCount(2)
  await row.locator("[data-action=rate]").first().click()
  expect(await read(page, "rate")).toBe(1.25)
  await row.locator("[data-action=queue]").click()
  await expect(page.getByRole("dialog", { name: "Queue" }).locator("[data-lp-track-list]")).toBeVisible()
  await page.keyboard.press("Escape")
  await row.locator("[data-action=lyrics]").click()
  await expect(page.getByRole("dialog", { name: "Lyrics" }).locator("[data-lp-lyrics]")).toBeVisible()
  await page.keyboard.press("Escape")
  await page.getByTestId("rows").getByRole("radio", { name: "1.5×" }).or(page.getByTestId("rows").getByRole("button", { name: "1.5×" })).click()
  expect(await read(page, "rate")).toBe(1.5)
})

/* Every slot of the document's table: it takes its part's place, what it is given is alive, and its actions work. */
const FULL = { controls: ["play"], tools: ["volume", "rate", "queue", "lyrics", "chapters"] }
const SLOTS: [of: string, slot: string, props?: object, scene?: string][] = [
  ...["wide", "start", "end", "cover", "cover-art", "title", "title-lines", "seek", "seek-rail", "actions"].map((one) => ["bar", one] as [string, string]),
  ["bar", "notice", {}, "offline"], ["bar", "live", {}, "playing&radio"], ["full", "live", FULL, "playing&radio"], ["full", "notice", FULL, "offline"],
  ...["previous", "play", "next", "shuffle", "repeat"].flatMap((one) => [["bar", one], ["bar", `${one}-icon`]] as [string, string][]),
  ...["rate", "volume", "lyrics", "queue", "chapters"].flatMap((one) => [["bar", one, { tools: [one] }], ["bar", `${one}-icon`, { tools: [one] }]] as [string, string, object][]),
  ...["default", "background", "top", "cover", "cover-art", "title", "title-lines", "actions", "seek", "seek-rail", "play", "volume-icon"].map((one) => ["full", one, FULL] as [string, string, object]),
  ["full", "pane", { ...FULL, view: "queue" }], ["full", "queue-panel", { ...FULL, view: "queue" }], ["full", "lyrics-panel", { ...FULL, view: "lyrics" }], ["full", "chapters-panel", { ...FULL, view: "chapters" }],
  ...["row", "leading", "title", "trailing"].map((one) => ["list", one] as [string, string]),
  ["list", "playing", { queue: true }], ["list", "loading", { loading: true }], ["list", "empty", { queue: true }, "empty"],
  ["lyrics", "line"], ["lyrics", "empty", { lyrics: "" }],
  ["chapters", "chapter", { chapters: [{ title: "One", start: 0 }] }], ["chapters", "trailing", { chapters: [{ title: "One", start: 0 }] }], ["chapters", "empty", { chapters: [] }],
  ["cover", "fallback"],
]
for (const [name, some] of [["the bar's regions", SLOTS.filter(([of], i) => of === "bar" && i < 22)], ["the bar's buttons", SLOTS.filter(([of], i) => of === "bar" && i >= 22)], ["the full view", SLOTS.filter(([of]) => of === "full")], ["the lists", SLOTS.filter(([of]) => of !== "bar" && of !== "full")]] as const)
test(`each slot takes its part's place with live data: ${name}`, async ({ page }) => {
  test.setTimeout(240_000)
  for (const [of, slot, props = {}, scene = "paused"] of some) {
    await open(page, `part=slot&of=${of}&slot=${slot}&scene=${scene}&props=${encodeURIComponent(JSON.stringify(props))}`)
    const mine = page.getByTestId("mine").locator("visible=true").first()
    await expect.soft(mine, `${of} #${slot}`).toBeVisible({ timeout: 4000 })
    if (["bar", "full"].includes(of) && (await mine.count())) {
      await set(page, "setVolume", 0.42)
      await expect.soft(mine, `${of} #${slot} is alive`).toContainText("42", { timeout: 2000 })
      await mine.evaluate((el) => (el as HTMLElement).click())
      await expect.soft.poll(() => vol(page), { message: `${of} #${slot} acts`, timeout: 2000 }).toBeCloseTo(0.25)
    }
  }
})
test("the mini player and the way back to the current line are slots too", async ({ page }) => {
  await open(page, "part=slot&of=bar&slot=mini", 390, 780)
  await expect(page.getByTestId("mine").locator("visible=true")).toContainText("Paper Moons")
  await open(page, "part=slot&of=lyrics&slot=return&scene=playing", 390, 420)
  await expect(page.getByTestId("mine")).toHaveCount(0)
  await page.locator("[data-lp-lyrics]").hover()
  await page.mouse.wheel(0, 200)
  await expect(page.getByTestId("mine")).toBeVisible()
})
test("a popup's own content comes with its opening and closing", async ({ page }) => {
  for (const item of ["volume", "rate", "queue"]) {
    await open(page, `part=slot&of=bar&slot=${item}-panel&props=${encodeURIComponent(JSON.stringify({ tools: [item] }))}`)
    const button = page.locator(`[data-action=${item}]`).locator("visible=true").first()
    if (item === "volume") await button.locator("button").hover()
    else await button.click()
    await expect(page.getByRole("dialog").getByTestId("mine")).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(page.getByTestId("mine")).toHaveCount(0)
  }
})

test("keys: with the focus inside always, by place on another layout, replaced and added to", async ({ page }) => {
  await open(page, "part=bar&mykeys")
  await set(page, "setVolume", 0.5)
  // The focus is outside and nobody asked for keys everywhere.
  await page.getByRole("button", { name: "Before" }).focus()
  await page.keyboard.press("s")
  expect(await read(page, "shuffle")).toBe(false)
  const play = bar(page).getByRole("button", { name: "Play", exact: true }).locator("visible=true")
  await play.focus()
  await page.keyboard.press("s")
  expect(await read(page, "shuffle")).toBe(true)
  await page.keyboard.press("m")
  expect(await read(page, "muted")).toBe(false)
  await page.keyboard.press("h")
  await expect(page.getByTestId("shared")).toHaveText("liked")
  await page.keyboard.press("ArrowUp")
  expect(await vol(page)).toBeCloseTo(0.55)
  // The S key of a Cyrillic layout.
  await page.evaluate(() => document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "\u0456", code: "KeyS", bubbles: true, cancelable: true })))
  expect(await read(page, "shuffle")).toBe(false)
  await page.keyboard.press("5")
  await expect.poll(async () => Math.round((((await read(page, "time")) as number) / ((await read(page, "duration")) as number)) * 10)).toBe(5)
  // The step of J and L is the one of the buttons.
  const at = (await read(page, "time")) as number
  await page.keyboard.press("j")
  await expect.poll(() => read(page, "time")).toBeCloseTo(at - 15)
  await page.keyboard.press("l")
  await expect.poll(() => read(page, "time")).toBeCloseTo(at)
  await page.keyboard.press("?")
  await expect(page.getByRole("dialog", { name: "Player keys" })).toBeVisible()
  await expect(page.getByRole("dialog").getByText("Forward 15 seconds")).toBeVisible()
})

test("the list: arrows from row to row, Enter plays, Delete takes out, the wheel's button queues", async ({ page, browserName }) => {
  await open(page, `part=slot&of=list&slot=none&props=${encodeURIComponent(JSON.stringify({ queue: true }))}`)
  const row = (i: number) => page.locator(`li[data-track-index="${i}"]`)
  await row(0).locator("button, [tabindex='0']").first().focus()
  await page.keyboard.press("ArrowDown")
  await expect.poll(() => row(1).evaluate((el) => el.contains(document.activeElement))).toBe(true)
  const count = ((await read(page, "entries")) as unknown[]).length
  await page.keyboard.press("Delete")
  expect(((await read(page, "entries")) as unknown[]).length).toBe(count - 1)
  await expect.poll(() => row(1).evaluate((el) => el.contains(document.activeElement))).toBe(true)
  // The list begins with the current track: its second row is the next one.
  const next = ((await read(page, "index")) as number) + 1
  await page.keyboard.press("Enter")
  await expect.poll(() => read(page, "index")).toBe(next)
  if (browserName === "webkit") return
  await open(page, "part=bar")
  const had = ((await read(page, "entries")) as unknown[]).length
  await page.locator("li[data-track-index='2']").click({ button: "middle" })
  await expect.poll(async () => ((await read(page, "entries")) as unknown[]).length).toBe(had + 1)
})

test("a right click: each part its own menu, the app's changes, the browser's for fields and Shift", async ({ page }) => {
  await open(page, "part=bar")
  const item = (name: string) => page.getByRole("menu").first().getByText(name, { exact: true })
  await bar(page).getByRole("button", { name: "Next track" }).locator("visible=true").click({ button: "right" })
  await expect(item("Sleep timer")).toBeVisible()
  await page.keyboard.press("Escape")
  await bar(page).getByRole("button", { name: "Open player" }).locator("visible=true").click({ button: "right" })
  await expect(item("Remove from queue")).toBeVisible()
  await page.keyboard.press("Escape")
  const seek = bar(page).getByRole("slider", { name: "Seek" }).locator("visible=true")
  await seek.click({ button: "right" })
  await expect(page.getByRole("menu").getByText(/^Go to \d/)).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(page.getByRole("menu")).toHaveCount(0)
  await seek.click({ button: "right", modifiers: ["Shift"] })
  await page.waitForTimeout(200)
  await expect(page.getByRole("menu")).toHaveCount(0)
  await open(page, "part=bar&menu")
  await bar(page).getByRole("slider", { name: "Seek" }).locator("visible=true").click({ button: "right" })
  await expect(item("Mine")).toBeVisible()
})

test("nothing in the player moves its neighbours: hover, press, a new speed, an error", async ({ page }) => {
  await open(page, "part=bar")
  const places = () => bar(page).locator("button, [role=slider]").locator("visible=true").evaluateAll((all) => all.map((el) => { const b = el.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.width)].join() }))
  const before = await places()
  for (const button of await bar(page).locator("button").locator("visible=true").all()) {
    await button.hover()
    expect(await places()).toEqual(before)
  }
  await page.mouse.move(5, 5)
  await set(page, "setMuted", true)
  await set(page, "setRepeat", "one")
  await set(page, "seek", 9)
  await page.waitForTimeout(400)
  expect(await places()).toEqual(before)
})

test("the screen turns while the player opens: it lands whole", async ({ page }) => {
  await open(page, "part=bar", 390, 780)
  await bar(page).getByRole("button", { name: "Open player" }).click()
  await page.waitForTimeout(100)
  await page.setViewportSize({ width: 780, height: 390 })
  await page.waitForTimeout(900)
  const box = await sheet(page).evaluate((el) => { const b = el.getBoundingClientRect(); return [b.left, b.top, b.width, b.height, getComputedStyle(el).transform].join() })
  expect(box).toBe("0,0,780,390,none")
})

test("reduced motion: the view is there at once, in the dark and right to left", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "dark" })
  await open(page, "part=bar&dir=rtl", 360, 740)
  await bar(page).getByRole("button", { name: "Open player" }).click()
  await expect(sheet(page)).toBeVisible()
  expect(await sheet(page).evaluate((el) => el.getBoundingClientRect().top)).toBe(0)
  const seek = sheet(page).getByRole("slider", { name: "Seek" })
  const at = Number(await seek.getAttribute("aria-valuenow"))
  await seek.focus()
  // Right to left, the left arrow goes on.
  await page.keyboard.press("ArrowLeft")
  await expect.poll(async () => Number(await seek.getAttribute("aria-valuenow"))).toBe(at + 5)
})

test("text at 200% on a phone, upright and on its side, and in a narrow column of a wide window", async ({ page }) => {
  for (const [width, height] of [[390, 844], [844, 390], [1440, 900]] as const) {
    await open(page, "part=full&view=cover", width, height)
    await page.addStyleTag({ content: `html { font-size: 200% } ${width === 1440 ? "#app { width: 420px }" : ""}` })
    await page.waitForTimeout(400)
    const cut = await page.evaluate(() => [...document.querySelectorAll("[data-lp-now-playing] [data-part=deck] button")].filter((el) => { const b = el.getBoundingClientRect(); const r = document.querySelector("[data-lp-now-playing]")!.getBoundingClientRect(); return b.left < r.left - 1 || b.right > r.right + 1 || (b.bottom > r.bottom + 1 && innerHeight > 400) }).map((el) => el.getAttribute("aria-label")))
    expect.soft(cut, `${width}x${height}`).toEqual([])
  }
})

const SIZES = [
  [300, 400], [320, 568], [360, 740], [390, 844], [430, 932], [600, 960], [640, 360], [768, 1024], [844, 390], [860, 600], [1024, 768], [1440, 900], [1920, 940], [2560, 1300],
] as const
for (const view of ["cover", "queue", "lyrics"]) {
  test(`the full view (${view}) shows every control at every size, with nothing cut or overlapping`, async ({ page }) => {
    await open(page, `part=full&view=${view}`)
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height })
      await page.waitForTimeout(550)
      const seen = await page.evaluate(() => {
        const root = document.querySelector("[data-lp-now-playing]")!
        const box = root.getBoundingClientRect()
        const out: string[] = []
        for (const el of root.querySelectorAll<HTMLElement>("[data-part=deck] button, [data-part=deck] [role=slider], .lp-now-art, .lp-now-title")) {
          const b = el.getBoundingClientRect()
          // A little window gives the cover and the title up for the list.
          if (!b.width && !el.closest("[data-part=deck]") && innerHeight < 480 && root.querySelector("[data-open]")) continue
          if (!b.width || b.left < box.left - 1 || b.right > box.right + 1 || b.top < box.top - 1 || b.bottom > box.bottom + 1) out.push(`${el.className.slice(0, 30)} ${el.getAttribute("aria-label")} ${[b.left, b.top, b.right, b.bottom].map(Math.round)}`)
        }
        const areas = [".lp-now-art", ".lp-now-title", ".lp-now-pane", ".lp-now-deck"].flatMap((sel) => { const el = root.querySelector(sel); return el ? [[sel, el.getBoundingClientRect()] as const] : [] })
        areas.forEach(([a, x], i) => areas.slice(i + 1).forEach(([b, y]) => {
          if (Math.min(x.right, y.right) - Math.max(x.left, y.left) > 1 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 1) out.push(`${a} over ${b}`)
        }))
        const pane = root.querySelector(".lp-now-pane")?.getBoundingClientRect()
        if (pane && pane.height < 60) out.push(`pane ${Math.round(pane.height)}px`)
        const art = root.querySelector(".lp-now-art")!.getBoundingClientRect()
        if (art.width && art.width < 48) out.push(`art ${Math.round(art.width)}px`)
        return out
      })
      expect.soft(seen, `${width}x${height}`).toEqual([])
      expect.soft(await fits(page), `${width}x${height} scrolls sideways`).toBe(true)
    }
  })
}

for (const dir of ["ltr", "rtl"]) {
  test(`the bar fits every width (${dir}), its cover and controls apart`, async ({ page }) => {
    await open(page, `part=bar&dir=${dir}&scene=error`)
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height })
      await page.waitForTimeout(80)
      expect.soft(await fits(page), `${width}`).toBe(true)
      await expect.soft(bar(page).getByRole("button", { name: "Try again" }).locator("visible=true"), `${width}`).toHaveCount(1)
    }
  })
}

for (const [part, width] of [["bar", 1280], ["bar", 390], ["full&view=queue", 1280], ["full&view=lyrics", 390], ["podcast", 390], ["list", 390]] as const) {
  test(`axe finds nothing wrong: ${part} at ${width}`, async ({ page }) => {
    await open(page, `part=${part}`, width, 800)
    await page.waitForTimeout(500)
    const { violations } = await new AxeBuilder({ page }).include("#app").disableRules(["region", "landmark-one-main", "page-has-heading-one"]).analyze()
    expect(violations.map((one) => `${one.id}: ${one.nodes.map((node) => node.html.slice(0, 140)).join(" | ")}`)).toEqual([])
  })
}

test("a player kept in data() or in reactive() works in every component", async ({ page }) => {
  const errors: string[] = []
  page.on("pageerror", (error) => errors.push(error.message))
  await open(page, "part=kept")
  for (const home of ["data", "reactive"]) {
    const side = page.getByTestId(home)
    await expect(side.locator("[data-lp-track-list] [role=listitem], [data-lp-track-list] li").first()).toBeVisible()
    await expect(side.locator("[data-lp-lyrics]").first()).toBeVisible()
    await side.getByRole("button", { name: "Next track", exact: true }).first().click()
    await expect(side.locator("[data-lp-player-bar]")).toBeVisible()
  }
  expect(errors).toEqual([])
})

const PAGES = ["component/now-playing", "component/player-bar", "component/player-controls", "component/player-seek", "component/player-button", "component/player-volume", "component/track-list", "component/lyrics", "component/chapter-list", "component/cover-art", "page/music"]
test("no page of the preview's music section shows an error in place of its example", async ({ page }) => {
  test.setTimeout(300_000)
  // An error thrown on the way fails the test by itself (fixtures.ts).
  for (const at of PAGES) {
    await page.goto(`/${at}`)
    await expect(page.locator("[data-lp-player-bar], [data-lp-now-playing], [data-lp-player-seek], [data-lp-player-volume], [data-lp-track-list], [data-lp-lyrics], [data-lp-chapter-list], [data-lp-cover-art], [data-action]").first()).toBeVisible({ timeout: 20_000 })
    await expect(page.locator(".text-danger.font-mono"), at).toHaveCount(0)
  }
})

test("a jump in the track moves the bar over, not in one frame, while a drag is right under the finger", async ({ page }) => {
  await open(page, "part=full&view=lyrics")
  const steps = await page.evaluate(async () => {
    const fill = document.querySelector<HTMLElement>("[data-lp-player-seek] [data-part=progress]")!
    const player = (window as never as { player: { seek: (at: number) => void; duration: { value: number } } }).player
    const from = Number.parseFloat(fill.style.width)
    player.seek(player.duration.value * 0.9)
    const out: number[] = []
    for (let i = 0; i < 60; i++) {
      await new Promise(requestAnimationFrame)
      out.push(Number.parseFloat(fill.style.width))
    }
    return { from, out, now: document.querySelector("[data-lp-player-seek] [role=slider]")!.getAttribute("aria-valuenow"), full: player.duration.value }
  })
  expect(steps.out.filter((at) => at > steps.from + 3 && at < 87).length).toBeGreaterThan(2)
  expect(steps.out.at(-1)).toBeCloseTo(90, 0)
  expect(Number(steps.now)).toBeCloseTo(steps.full * 0.9, -1)
  const seek = page.getByRole("slider", { name: "Seek" }).first()
  const box = (await seek.boundingBox())!
  // A mouse is pointer 1 in Chromium and 0 in Firefox.
  await page.evaluate(() => addEventListener("pointerdown", (event) => Object.assign(window, { heldBy: event.pointerId }), { capture: true, once: true }))
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.55, box.y + box.height / 2)
  await page.waitForTimeout(600)
  const lag = await seek.evaluate(async (el) => {
    const { left, width, top } = el.getBoundingClientRect()
    el.dispatchEvent(new PointerEvent("pointermove", { pointerId: (window as never as { heldBy: number }).heldBy, clientX: left + width * 0.2, clientY: top + 5, bubbles: true }))
    await new Promise(requestAnimationFrame)
    return Number.parseFloat(el.querySelector<HTMLElement>("[data-part=progress]")!.style.width)
  })
  expect(lag).toBeCloseTo(20, 0)
  await page.mouse.up()
})

for (const [name, width, height] of [["phone", 390, 780], ["desktop", 1440, 900]] as const)
test(`the lyrics go and the cover comes back in one move: ${name}`, async ({ page }) => {
  await open(page, "part=full&view=lyrics", width, height)
  await page.waitForTimeout(400)
  await page.getByRole("button", { name: "Lyrics" }).first().click()
  const far = await page.evaluate(async () => {
    const parts = ["[data-part=header]", "[data-part=deck]"].map((one) => document.querySelector(`[data-lp-now-playing] ${one}`)!)
    const widths = new Set<number>()
    for (let i = 0; i < 50; i++) {
      await new Promise(requestAnimationFrame)
      widths.add(Math.round(parts[1]!.getBoundingClientRect().width))
    }
    return widths.size
  })
  // One layout, and a journey on transforms: the width is the new one from the first frame.
  expect(far).toBe(1)
})

test("the clock never shows the old digits after the new second has come", async ({ page }) => {
  await open(page, "part=full")
  await page.evaluate(() => (window as never as { player: { seek: (at: number) => void } }).player.seek(8.2))
  // The far jump rolls its digits; the count starts once they have landed.
  const shown = () => page.evaluate(() => document.querySelector("[data-lp-player-seek] [data-part=time] [data-lp-rolling-text]")!.textContent!.replace(/\s/g, ""))
  await expect.poll(shown).toBe("0:08")
  const seen = await page.evaluate(async () => {
    const player = (window as never as { player: { seek: (at: number) => void } }).player
    const out = new Set<string>()
    for (let at = 8.4; at < 11; at += 0.2) {
      player.seek(at)
      await new Promise(requestAnimationFrame)
      out.add(document.querySelector("[data-lp-player-seek] [data-part=time] [data-lp-rolling-text]")!.textContent!.replace(/\s/g, ""))
    }
    return [...out]
  })
  expect(seen).toEqual(["0:08", "0:09", "0:10"])
})

test("the volume slides to where a key puts it, while the value is there at once", async ({ page }) => {
  await open(page, "part=looks")
  await set(page, "setVolume", 0.2)
  await page.getByTestId("popover").locator("[data-action=volume] button").hover()
  const panel = page.getByRole("dialog", { name: "Volume" })
  await expect(panel).toBeVisible()
  await page.waitForTimeout(500)
  const way = await panel.evaluate(async (el) => {
    const thumb = el.querySelector("[role=slider]")!
    const y = () => thumb.getBoundingClientRect().y
    const from = y()
    ;(window as never as { player: { setVolume: (to: number) => void } }).player.setVolume(0.9)
    const seen: number[] = []
    const start = performance.now()
    let told = ""
    while (performance.now() - start < 900) {
      await new Promise(requestAnimationFrame)
      told ||= thumb.getAttribute("aria-valuenow")!
      seen.push(y())
    }
    return { from, seen, told }
  })
  const end = way.seen.at(-1)!
  expect(way.told).toBe("90")
  expect(way.from - end).toBeGreaterThan(40)
  expect(way.seen.filter((at) => at < way.from - 3 && at > end + 3).length).toBeGreaterThan(1)
})

test("a notch and a home bar: the bar and the full view keep clear of them, their ground does not", async ({ page }) => {
  await open(page, "part=bar", 780, 360)
  await page.addStyleTag({ content: ":root { --lp-safe-left: 44px !important; --lp-safe-right: 44px !important; --lp-safe-bottom: 21px !important }" })
  const inside = (root: string) =>
    page.locator(root).evaluate((el) => {
      const own = el.getBoundingClientRect()
      const all = [...el.querySelectorAll("button")].map((one) => one.getBoundingClientRect()).filter((box) => box.width)
      return { ground: [own.left, own.right, own.bottom].map(Math.round), left: Math.min(...all.map((b) => b.left)), right: Math.max(...all.map((b) => b.right)), bottom: Math.max(...all.map((b) => b.bottom)) }
    })
  const clear = (seen: Awaited<ReturnType<typeof inside>>) => {
    expect(seen.ground).toEqual([0, 780, 360])
    expect(seen.left).toBeGreaterThanOrEqual(43)
    expect(seen.right).toBeLessThanOrEqual(737)
    expect(seen.bottom).toBeLessThanOrEqual(340)
  }
  clear(await inside("[data-lp-player-bar]"))
  await bar(page).getByRole("button", { name: "Open player" }).locator("visible=true").first().click()
  await page.waitForTimeout(900)
  clear(await inside("[data-lp-now-playing]"))
})

test("beside the words, the queue and the chapters the cover stays large wherever there is width for both", async ({ page }) => {
  for (const view of ["lyrics", "queue", "chapters"]) {
    await open(page, `part=full&view=${view}`)
    for (const [width, height] of [[860, 600], [1024, 640], [1280, 700], [1440, 900]] as const) {
      await page.setViewportSize({ width, height })
      await page.waitForTimeout(80)
      const [art, pane, title] = await page.evaluate(() => [".lp-now-art", ".lp-now-pane", ".lp-now-title"].map((one) => document.querySelector(one)!.getBoundingClientRect().toJSON() as DOMRect))
      expect.soft(art!.width, `${view} ${width}x${height}`).toBeGreaterThan(height / 4)
      expect.soft(art!.right, `${view} ${width}x${height}`).toBeLessThan(pane!.left)
      expect.soft(title!.top - art!.bottom, `${view} ${width}x${height}`).toBeLessThan(120)
    }
  }
})

test("the props playground gives the full view its height", async ({ page }) => {
  await page.goto("/component/now-playing")
  const box = page.locator("[data-playground] [data-lp-now-playing]")
  await expect(box).toBeVisible()
  const cut = await box.evaluate((el) => {
    const own = el.getBoundingClientRect()
    const low = Math.max(...[...el.querySelectorAll("[data-part=deck] button")].map((one) => one.getBoundingClientRect().bottom))
    return { height: own.height, left: own.bottom - low }
  })
  expect(cut.height).toBeGreaterThan(500)
  expect(cut.left).toBeGreaterThanOrEqual(0)
})

/** Every named part marked with a class of its own through the config, as an app would. */
const marked = (parts: Record<string, string[]>) => `ui=${encodeURIComponent(JSON.stringify(Object.fromEntries(Object.entries(parts).map(([key, names]) => [key, Object.fromEntries(names.map((name) => [name, `u-${name}`]))]))))}`
const named = async (page: Page, root: string, parts: string[]) => {
  for (const part of parts) await expect.soft(page.locator(`${root} [data-part="${part}"].u-${part}`).first(), `${root} ${part}`).toBeAttached()
}
const styled = (ui: Record<string, Record<string, string>>) => `ui=${encodeURIComponent(JSON.stringify(ui))}`

test("each part of the bar, the sheet and the full view has a name and takes a class", async ({ page }) => {
  const BAR = ["wide", "track", "cover", "veil", "title", "artist", "tools", "mini", "progress", "progressFill"]
  const VIEW = ["top", "playingFrom", "close", "body", "cover", "header", "title", "artist", "pane", "heading", "deck", "tools"]
  const query = marked({ playerBar: [...BAR, "notice", "live", "scrim", "sheet"], nowPlaying: VIEW })
  await open(page, `part=bar&${query}`)
  await named(page, "[data-lp-player-bar]", BAR)
  await bar(page).getByRole("button", { name: "Open player" }).first().click()
  await sheet(page).getByRole("button", { name: "Queue" }).click()
  await named(page, "[data-lp-now-playing]", VIEW)
  await expect(page.locator("[data-part=sheet].u-sheet")).toBeVisible()
  await expect(page.locator("[data-part=scrim].u-scrim")).toBeAttached()
  await open(page, `part=bar&radio&scene=playing&${query}`, 390, 780)
  await named(page, "[data-lp-player-bar]", ["live"])
  await open(page, `part=bar&scene=error&${query}`)
  await named(page, "[data-lp-player-bar]", ["notice"])
})

test("each part of a button, of what it opens and of a track has a name and takes a class", async ({ page }) => {
  const query = marked({ playerButton: ["icon", "ring", "dot", "row", "panel", "body", "heading"], playerVolume: ["button", "icon", "panel", "value", "slider"], trackList: ["item", "row", "cover", "veil", "title", "artist", "duration", "menu", "grip"] })
  await open(page, `part=looks&${query}`)
  await named(page, "[data-action=shuffle]", ["icon", "dot"])
  await expect(page.getByTestId("rows").locator(".u-row")).toHaveCount(2)
  await named(page, "[data-testid=popover]", ["button", "icon"])
  await page.getByTestId("popover").getByRole("button", { name: "Mute" }).hover()
  const volume = page.getByRole("dialog", { name: "Volume" })
  await expect(volume).toHaveClass(/u-panel/)
  await named(page, "[role=dialog]", ["value", "slider"])
  await page.mouse.move(5, 5)
  await page.getByTestId("others").getByRole("button", { name: "Queue" }).click()
  await expect(page.getByRole("dialog", { name: "Queue" })).toHaveClass(/u-panel/)
  await open(page, `part=bar&${query}`)
  await bar(page).getByRole("button", { name: "Lyrics" }).click()
  await open(page, `part=bar&scene=loading&${query}`)
  await named(page, "[data-lp-player-bar]", ["ring"])
  await open(page, `part=list&${query}`)
  await named(page, "[data-lp-track-list]", ["item", "cover", "veil", "title", "artist", "duration", "menu", "grip"])
  await expect(page.locator("[data-lp-track-list] .u-row").first()).toBeVisible()
})

test("the icon follows its button, and a class means the button itself, the volume's too", async ({ page }) => {
  await open(page, "part=flex")
  const size = (of: string) => page.getByTestId(of).evaluate((el) => (el.matches("button") ? el : el.querySelector("button"))!.getBoundingClientRect().width)
  const icon = (of: string) => page.getByTestId(of).locator("svg").first().evaluate((el) => el.getBoundingClientRect().width)
  expect(await size("big")).toBe(56)
  expect(await icon("big")).toBeGreaterThan(23)
  expect(await icon("small")).toBeLessThan(17)
  expect(await size("volume")).toBe(56)
  expect(await icon("volume")).toBeGreaterThan(20)
  expect(await bar(page).locator("[data-action=next] [data-part=icon]").first().evaluate((el) => el.getBoundingClientRect().width)).toBe(19)
})

test("a strip of speeds takes a class without the round button's own", async ({ page }) => {
  await open(page, `part=flex&${styled({ playerButton: { root: "size-14" } })}`)
  const strip = page.getByTestId("strip")
  await expect(strip).toHaveCSS("margin-top", "28px")
  expect((await strip.boundingBox())!.width).toBeGreaterThan(150)
})

test("a variant the action does not have gives way to its own", async ({ page }) => {
  await open(page, "part=flex")
  await page.getByTestId("not-volume").getByRole("button").hover()
  await expect(page.getByRole("dialog", { name: "Volume" })).toBeVisible()
  await page.mouse.move(700, 5)
  await expect(page.getByRole("dialog", { name: "Volume" })).toHaveCount(0)
  await page.getByTestId("not-rate").click()
  await expect(page.getByRole("menu")).toBeVisible()
  await page.keyboard.press("Escape")
  await page.getByTestId("not-repeat").click()
  await expect(page.getByTestId("not-repeat")).toHaveAttribute("aria-pressed", "true")
  await page.getByTestId("not-queue").click()
  await expect(page.getByRole("dialog", { name: "Queue" })).toBeVisible()
})

test("the bar round a part speaks before the part's default for the whole app", async ({ page }) => {
  await open(page, "part=flex")
  const roll = async (of: string) => {
    const box = (await page.getByTestId(of).getByRole("slider", { name: "Seek" }).first().boundingBox())!
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.waitForTimeout(250)
    await page.mouse.wheel(0, 40)
    await page.mouse.wheel(40, 0)
    await page.mouse.wheel(40, 0)
    await page.waitForTimeout(150)
  }
  const at = () => page.evaluate(() => (window as never as { player: { time: { value: number } } }).player.time.value)
  const before = await at()
  await roll("near")
  await expect(page.getByTestId("turned")).not.toHaveText("0")
  await roll("alone")
  expect(await at()).toBe(before)
})

test("the owner's name for a cover and a row of buttons stays on them", async ({ page }) => {
  await open(page, "part=bar")
  await expect(bar(page).locator("[data-lp-cover-art][data-part=cover]").first()).toBeVisible()
  await expect(bar(page).locator("[data-lp-player-controls][data-part=tools]").first()).toBeVisible()
  await expect(page.locator("[data-lp-track-list] [data-lp-cover-art][data-part=cover]").first()).toBeVisible()
  await open(page, "part=full")
  await expect(page.locator("[data-lp-now-playing] [data-lp-cover-art][data-part=cover]")).toBeVisible()
  await expect(page.locator("[data-lp-now-playing] [data-lp-player-controls][data-part=tools]")).toBeVisible()
})

test("a look for the seek bars leaves the mini player's line alone, which has a part of its own", async ({ page }) => {
  await open(page, `part=bar&${styled({ playerSeek: { rail: "h-2", bar: "h-14" }, playerBar: { progressFill: "bg-danger" } })}`, 390, 780)
  const line = bar(page).locator("[inert] > [data-part=progress]")
  expect((await line.boundingBox())!.height).toBe(2)
  const fill = line.locator("[data-part=progressFill]")
  const share = await fill.evaluate((el) => el.getBoundingClientRect().width / el.parentElement!.getBoundingClientRect().width)
  const told = await page.evaluate(() => { const { player } = window as never as { player: { time: { value: number }; duration: { value: number } } }; return player.time.value / player.duration.value })
  expect(Math.abs(share - told)).toBeLessThan(0.01)
  await expect(fill).toHaveClass(/bg-danger/)
})

test("a little window hides the cover and the title beside a queue, and a class brings them back", async ({ page }) => {
  await open(page, "part=full&view=queue", 320, 380)
  await expect(page.locator("[data-lp-now-playing] [data-part=header]")).toBeHidden()
  await open(page, `part=full&view=queue&${styled({ nowPlaying: { header: "flex" } })}`, 320, 380)
  await expect(page.locator("[data-lp-now-playing] [data-part=header]")).toBeVisible()
})

test("a long list stands where its rows are, whatever height they are given", async ({ page }) => {
  for (const [row, tall] of [["", 60], ["h-11 min-h-0", 44], ["h-20", 80]] as const) {
    await open(page, `part=list&many&${styled({ trackList: { row } })}`)
    const list = page.locator("[data-lp-track-list] ul")
    await expect.poll(() => list.evaluate((el) => el.getBoundingClientRect().height), { message: row }).toBe(300 * tall)
    expect(await page.locator("li[data-track-index]").count()).toBeLessThan(60)
    await page.evaluate((to) => scrollTo(0, to), 150 * tall)
    const row150 = page.locator('li[data-track-index="150"]')
    await expect(row150).toBeVisible()
    expect(await row150.evaluate((el) => el.getBoundingClientRect().top - el.parentElement!.getBoundingClientRect().top)).toBe(150 * tall)
    // By the keys to the end, and the last row is whole and in view.
    await row150.getByRole("button").first().focus()
    await page.keyboard.press("End")
    await expect(page.locator('li[data-track-index="299"]')).toBeInViewport({ ratio: 0.99 })
  }
})

/* What is painted outside a box (shadows, focus rings) is whole: nothing it stands in cuts it. */
const REACHED = "button:not(:disabled), a[href], [role=slider], [tabindex='0'], input"
for (const [width, height] of [[390, 780], [390, 560], [320, 380], [420, 380], [780, 360], [726, 640], [900, 560], [1280, 800]] as const)
  test(`shadows and focus rings of the full view are whole at ${width} by ${height}`, async ({ page }) => {
    test.setTimeout(90_000)
    for (const view of ["cover", "queue", "lyrics", "chapters"]) {
      await open(page, view === "chapters" ? "part=podcast" : `part=full&of=lyrics&view=${view}`, width, height)
      const full = page.locator("[data-lp-now-playing]")
      await expect(full.getByRole("button", { name: "Play", exact: true })).toBeVisible()
      // A notch and a home bar beside it, which the view keeps clear of and the shadows do not.
      if (width === 780) await full.evaluate((el) => ["left", "right", "bottom"].forEach((side) => el.style.setProperty(`--lp-now-safe-${side}`, "40px")))
      if (view === "lyrics" && height > 400) {
        await full.locator("[data-lp-lyrics]").hover()
        await page.mouse.wheel(0, 200)
        await expect(full.getByRole("button", { name: "Back to the current line" })).toBeVisible()
        await page.waitForTimeout(400)
      }
      expect(await cutGlow(full), view).toEqual([])
      expect(await cutGlow(full, { focus: REACHED }), view).toEqual([])
    }
  })

test("shadows and focus rings are whole in the bar, the lists, every look of a button and the popups", async ({ page }) => {
  test.setTimeout(90_000)
  for (const part of ["bar", "list", "looks", "flex"]) {
    await open(page, `part=${part}&of=lyrics`, 1280, 900)
    await page.locator("[data-part=root]").first().waitFor()
    expect(await cutGlow(page.locator("body")), part).toEqual([])
    expect(await cutGlow(page.locator("body"), { focus: REACHED }), part).toEqual([])
  }
  await open(page, "part=looks&of=lyrics", 1280, 900)
  await page.getByTestId("others").getByRole("button", { name: "Lyrics" }).click()
  const popup = page.locator("[data-lp-popover]")
  await popup.locator("[data-lp-lyrics]").hover()
  await page.mouse.wheel(0, 200)
  await expect(popup.getByRole("button", { name: "Back to the current line" })).toBeVisible()
  await page.waitForTimeout(400)
  expect(await cutGlow(popup)).toEqual([])
})

test("the check for cut shadows finds one", async ({ page }) => {
  await open(page, `part=full&of=lyrics&${styled({ nowPlaying: { body: "overflow-hidden!" } })}`, 1280, 800)
  await page.locator("[data-lp-now-playing] [data-part=cover]").waitFor()
  expect((await cutGlow(page.locator("[data-lp-now-playing]"))).join()).toContain("[cover]")
})

test("with text twice its size a low view scrolls to its last row, and the panes stay in their place", async ({ page }) => {
  await open(page, "part=full&of=lyrics&view=lyrics", 780, 360)
  await page.evaluate(() => (document.documentElement.style.fontSize = "200%"))
  const last = page.locator("[data-lp-now-playing] [data-part=tools]")
  await last.scrollIntoViewIfNeeded()
  await expect(last).toBeInViewport({ ratio: 0.99 })
  const pane = (await page.locator("[data-lp-now-playing] [data-part=pane]").boundingBox())!
  const deck = (await page.locator("[data-lp-now-playing] [data-part=deck]").boundingBox())!
  expect(pane.height).toBeGreaterThan(80)
  expect(pane.y + pane.height).toBeLessThanOrEqual(deck.y)
})

test("after the last track the button plays again", async ({ page }) => {
  await open(page, "part=full")
  await page.evaluate(() => {
    const { player } = window as never as { player: { play: () => void; jump: (key: string) => void; seek: (at: number) => void; entries: { value: { key: string }[] }; duration: { value: number }; track: { value: { duration: number } } } }
    player.jump(player.entries.value.at(-1)!.key)
    player.seek(player.track.value.duration - 0.5)
  })
  await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible()
  await expect(page.getByRole("button", { name: "Play", exact: true })).toBeVisible()
})

/* The rest of the kit, side by side. */
const contrastOf = (el: Locator) =>
  el.evaluate((node) => {
    const probe = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!
    const paint = (colors: string[]) => {
      probe.clearRect(0, 0, 1, 1)
      for (const color of colors) {
        probe.fillStyle = color
        probe.fillRect(0, 0, 1, 1)
      }
      const [r, g, b] = [...probe.getImageData(0, 0, 1, 1).data].map((n) => ((n /= 255) <= 0.03928 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4))
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
    }
    const grounds: string[] = []
    for (let up: Element | null = node; up; up = up.parentElement) grounds.unshift(getComputedStyle(up).backgroundColor)
    grounds.unshift(getComputedStyle(document.documentElement).getPropertyValue("--color-surface"))
    const [a, b] = [paint(grounds), paint([...grounds, getComputedStyle(node).color])].sort((x, y) => y - x)
    return (a! + 0.05) / (b! + 0.05)
  })

test("what is played is marked by a brand that reads, in every theme and with the app's own colour", async ({ page }) => {
  test.setTimeout(60_000)
  const themes = ["dark", "light", "lime", "rose", "amber", "violet", "nord", "paper", "paperDark", "graphite", "graphiteLight", "light+#ffe600", "dark+#22227a"]
  for (const part of ["list", "podcast"]) {
    await open(page, `part=${part}`, 1280, 800)
    const title = page.locator("[aria-current=true] [data-part=title]").first()
    await expect(title).toBeVisible()
    for (const name of themes) {
      await page.evaluate(async (name) => {
        const [preset, own] = name.split("+") as [string, string | undefined]
        const at = "/src/theme/"
        const { applyTheme } = await import(/* @vite-ignore */ `${at}useTheme.ts`)
        const { presets } = await import(/* @vite-ignore */ `${at}presets.ts`)
        const { withBrand } = await import(/* @vite-ignore */ `${at}define.ts`)
        applyTheme(own ? withBrand(presets[preset], own) : presets[preset])
        document.getAnimations().forEach((one) => one.finish())
      }, name)
      const words = part === "list" ? title.locator("span").last() : title
      // The mark of what plays is the brand itself, not the words' usual colour.
      const other = page.locator("[data-lp-track-list] li:not(:has([aria-current=true])) [data-part=title], [data-lp-chapter-list] [data-part=row]:not([aria-current]) [data-part=title]").first()
      const colour = (of: Locator) => of.evaluate((node) => getComputedStyle(node).color)
      expect(await colour(words), name).not.toBe(await colour(other))
      expect(await contrastOf(words), `${part} in ${name}`).toBeGreaterThanOrEqual(4.5)
    }
  }
})

test("a track taken out of the queue folds up, and the focus goes on", async ({ page }) => {
  await open(page, "part=full&view=queue", 1280, 800)
  const rows = page.locator("[data-lp-track-list] li[data-track-index]")
  const count = await rows.count()
  await rows.nth(1).getByRole("button").first().focus()
  const tops = await page.evaluate(async () => {
    const list = document.querySelector("[data-lp-track-list] ul")!
    const last = [...list.querySelectorAll("li[data-track-index]")].at(-1)!
    const seen: number[] = [last.getBoundingClientRect().top]
    document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Delete", bubbles: true, cancelable: true }))
    for (let i = 0; i < 40; i++) {
      await new Promise(requestAnimationFrame)
      seen.push(last.getBoundingClientRect().top)
    }
    return seen
  })
  const steps = tops.slice(1).map((top, i) => tops[i]! - top)
  expect(tops[0]! - tops.at(-1)!).toBeGreaterThan(50)
  expect(steps.filter((step) => step > 0.5).length).toBeGreaterThan(3)
  await expect(rows).toHaveCount(count - 1)
  await expect(rows.nth(1).getByRole("button").first()).toBeFocused()
})

test("a row moved by the keys says each step, and a playlist's menu has both ends", async ({ page }) => {
  await open(page, "part=list", 1280, 800)
  const says = page.locator("[data-lp-track-list] [aria-live=assertive]")
  const grip = page.locator("[data-lp-track-list] [data-part=grip]")
  const [box, cover] = [await grip.first().boundingBox(), await page.locator("[data-lp-track-list] [data-part=cover]").first().boundingBox()]
  expect(box!.width).toBe(24)
  expect(box!.x + box!.width).toBeLessThanOrEqual(cover!.x)
  await grip.first().focus()
  await page.keyboard.press("Space")
  await expect(says).toContainText("picked up, position 1")
  await page.keyboard.press("ArrowDown")
  await expect(says).toContainText("moved to 2")
  await page.keyboard.press("Escape")
  await expect(says).toContainText("Move cancelled")
  await page.keyboard.press("Space")
  await page.keyboard.press("End")
  await page.keyboard.press("Space")
  await expect(says).toContainText("dropped at 6")
  await page.locator("[data-lp-track-list] li[data-track-index]").nth(2).click({ button: "right" })
  await page.getByRole("menuitem", { name: "Move to top" }).click()
  await expect(says).toContainText("moved to 1")
})

test("the keys go from chapter to chapter", async ({ page }) => {
  await open(page, "part=podcast", 1280, 800)
  const rows = page.locator("[data-lp-chapter-list] button")
  await rows.first().focus()
  await page.keyboard.press("ArrowDown")
  await expect(rows.nth(1)).toBeFocused()
  await page.keyboard.press("End")
  await expect(rows.last()).toBeFocused()
  await page.keyboard.press("Home")
  await expect(rows.first()).toBeFocused()
})

test("a removal is taken back by the toast and by Ctrl+Z, and what plays goes on", async ({ page }) => {
  await open(page, "part=full&view=queue&scene=playing", 1280, 800)
  const rows = page.locator("[data-lp-track-list] li[data-track-index]")
  const titles = () => rows.locator("[data-part=title]").allInnerTexts()
  const whole = await titles()
  const undo = page.getByRole("button", { name: "Undo", exact: true })
  await rows.nth(2).getByRole("button").first().focus()
  await page.keyboard.press("Delete")
  await expect(undo).toBeVisible()
  await expect(rows).toHaveCount(whole.length - 1)
  await expect(rows.nth(2).getByRole("button").first()).toBeFocused()
  await page.keyboard.press("Control+z")
  await expect(rows).toHaveCount(whole.length)
  expect(await titles()).toEqual(whole)
  await expect(rows.nth(2).getByRole("button").first()).toBeFocused()
  await expect(undo).toHaveCount(0)

  await rows.nth(1).click({ button: "right" })
  await page.getByRole("menuitem", { name: "Remove from queue" }).click()
  await expect(rows).toHaveCount(whole.length - 1)
  // The menu has closed on a row that is gone: the focus is on the one in its place.
  await expect(rows.nth(1).getByRole("button").first()).toBeFocused()
  await undo.click()
  expect(await titles()).toEqual(whole)

  await rows.nth(1).click({ button: "right" })
  await page.getByRole("menuitem", { name: "Clear the queue" }).click()
  await expect(rows).toHaveCount(0)
  await undo.click()
  expect(await titles()).toEqual(whole)
  await expect(page.locator("body").getByRole("button", { name: "Pause", exact: true }).first()).toBeVisible()
})

test("without undo nothing is offered, and Ctrl+Z stays the page's", async ({ page }) => {
  await open(page, `part=full&view=queue&props=${encodeURIComponent('{"undo":false}')}`, 1280, 800)
  const rows = page.locator("[data-lp-track-list] li[data-track-index]")
  const count = await rows.count()
  await rows.nth(1).getByRole("button").first().focus()
  await page.keyboard.press("Delete")
  await expect(rows).toHaveCount(count - 1)
  await page.evaluate(() => addEventListener("keydown", (event) => event.key === "z" && ((window as { left?: boolean }).left = !event.defaultPrevented)))
  await page.keyboard.press("Control+z")
  expect(await page.evaluate(() => (window as { left?: boolean }).left)).toBe(true)
  await expect(rows).toHaveCount(count - 1)
  await expect(page.getByRole("button", { name: "Undo", exact: true })).toHaveCount(0)
})

test("a frame lost while a removed row folds does not skip the fold", async ({ page }) => {
  await open(page, "part=full&view=queue", 1280, 800)
  await page.locator("[data-lp-track-list] li[data-track-index]").nth(1).getByRole("button").first().focus()
  const { after, end } = await page.evaluate(async () => {
    const last = [...document.querySelectorAll("[data-lp-track-list] ul li[data-track-index]")].at(-1)!
    const top = () => last.getBoundingClientRect().top
    const from = top()
    document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Delete", bubbles: true, cancelable: true }))
    while (top() === from) await new Promise(requestAnimationFrame)
    const busy = performance.now()
    while (performance.now() - busy < 150);
    await new Promise(requestAnimationFrame)
    const after = top()
    while (document.querySelector("[data-lp-track-list] ul li:not([data-track-index])")) await new Promise(requestAnimationFrame)
    return { after, end: top() }
  })
  // With what it had moved before, all but the whole fold: on the clock alone the rows would stand by now.
  expect(after - end).toBeGreaterThan(4)
})

test("where every frame is slow the fold does not drag on", async ({ page }) => {
  await open(page, "part=full&view=queue", 1280, 800)
  await page.locator("[data-lp-track-list] li[data-track-index]").nth(1).getByRole("button").first().focus()
  const took = await page.evaluate(async () => {
    const leaving = () => document.querySelector("[data-lp-track-list] ul li:not([data-track-index])")
    document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Delete", bubbles: true, cancelable: true }))
    while (!leaving()) await new Promise(requestAnimationFrame)
    const start = performance.now()
    while (leaving()) {
      await new Promise(requestAnimationFrame)
      const busy = performance.now()
      while (performance.now() - busy < 200);
    }
    return performance.now() - start
  })
  // Twice its 220 ms and the frame it ends in; by frames alone it would take over 1200.
  expect(took).toBeLessThan(1000)
})

test("the screen stays on while the words are open and the music plays", async ({ page }) => {
  await page.addInitScript(() => {
    const locks = { held: 0, asked: 0, refuse: false, shown: "visible" }
    Object.assign(window, { locks })
    Object.defineProperty(navigator, "wakeLock", {
      value: {
        async request() {
          locks.asked++
          if (locks.refuse) throw new DOMException("no", "NotAllowedError")
          locks.held++
          const lock = { released: false, async release() { if (!lock.released) { lock.released = true; locks.held-- } } }
          document.addEventListener("visibilitychange", () => locks.shown === "hidden" && void lock.release())
          return lock
        },
      },
    })
    Object.defineProperty(document, "visibilityState", { get: () => locks.shown })
  })
  type Locks = { held: number; asked: number; refuse: boolean; shown: string }
  const held = () => page.evaluate(() => (window as unknown as { locks: Locks }).locks.held)
  const turn = (shown: string) => page.evaluate((shown) => {
    ;(window as unknown as { locks: Locks }).locks.shown = shown
    document.dispatchEvent(new Event("visibilitychange"))
  }, shown)
  await open(page, "part=full&view=lyrics&of=lyrics&scene=playing", 1280, 800)
  await expect.poll(held).toBe(1)
  await page.getByRole("button", { name: "Pause", exact: true }).first().click()
  await expect.poll(held).toBe(0)
  await page.getByRole("button", { name: "Play", exact: true }).first().click()
  await expect.poll(held).toBe(1)
  await turn("hidden")
  await expect.poll(held).toBe(0)
  await turn("visible")
  await expect.poll(held).toBe(1)
  await page.getByRole("button", { name: "Lyrics", exact: true }).click()
  await expect.poll(held).toBe(0)
})

test("the screen is left to sleep where the app says so", async ({ page }) => {
  await page.addInitScript(() => {
    Object.assign(window, { asked: 0 })
    Object.defineProperty(navigator, "wakeLock", { value: { request: async () => void (window as unknown as { asked: number }).asked++ } })
  })
  await open(page, `part=full&view=lyrics&of=lyrics&scene=playing&props=${encodeURIComponent('{"keepAwake":false}')}`, 1280, 800)
  await page.waitForTimeout(400)
  expect(await page.evaluate(() => (window as unknown as { asked: number }).asked)).toBe(0)
})

test("a row carried across a long list keeps its grip in hand, and comes back with it", async ({ page }) => {
  await open(page, "part=list&many", 1280, 800)
  await page.locator("[data-lp-track-list] [data-part=grip]").first().focus()
  const grip = page.getByRole("button", { name: "Reorder Track 1", exact: true })
  await page.keyboard.press("Space")
  await page.keyboard.press("End")
  await expect(grip).toBeFocused()
  await expect(grip).toHaveAttribute("aria-pressed", "true")
  await expect(grip).toBeInViewport()
  await page.keyboard.press("Escape")
  await expect(grip).toBeFocused()
  await expect(grip).toBeInViewport()
})

test("the words of a list stand where its placeholder had them", async ({ page }) => {
  for (const numbered of [false, true]) {
    const left = async (loading: boolean) => {
      await open(page, `part=slot&of=list&slot=none&props=${encodeURIComponent(JSON.stringify({ numbered, loading, tracks: [{ id: "a", title: "A" }] }))}`, 1280, 800)
      return (await page.locator("[data-lp-track-list] [data-part=body]").first().boundingBox())!.x
    }
    expect(await left(true)).toBe(await left(false))
  }
})

/* A toast of the player's own must not stand on its buttons. */
for (const [name, query, setup] of [
  ["390 px", "", ""],
  ["text at 200%", "", "200%"],
  ["right to left", "&dir=rtl", ""],
  ["over a bottom navigation", "shell", ""],
] as const)
  test(`the undo toast stands over the player's buttons and comes down with the sheet: ${name}`, async ({ page }) => {
    await open(page, query === "shell" ? "part=shell" : `part=bar${query}`, 390, 844)
    if (setup) await page.evaluate((size) => (document.documentElement.style.fontSize = size), setup)
    await page.getByRole("button", { name: "Open player" }).first().click()
    const sheet = page.getByRole("dialog")
    await sheet.getByRole("button", { name: "Queue", exact: true }).click()
    const rows = sheet.locator("li[data-track-index]")
    await rows.nth(1).getByRole("button").first().focus()
    await page.keyboard.press("Delete")
    const toast = page.locator("[data-lp-toasts] li").first()
    await expect(toast).toBeVisible()
    const top = async (of: Locator) => (await of.boundingBox())!.y
    const foot = async () => { const box = (await toast.boundingBox())!; return box.y + box.height }
    await expect.poll(async () => (await foot()) <= (await top(sheet.locator("[data-part=deck]")))).toBe(true)
    expect(await top(toast)).toBeGreaterThanOrEqual(0)
    const high = await foot()
    // A keyboard, or the window, takes the lower half.
    await page.setViewportSize({ width: 390, height: 620 })
    await expect.poll(async () => { const at = await foot(); return at <= 620 && (await top(toast)) >= 0 && at !== high }).toBe(true)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.keyboard.press("Escape")
    // The sheet leaves with a picture of the bar beside the bar itself.
    await expect(page.locator("[data-lp-player-bar]")).toHaveCount(1)
    const bar = page.locator("[data-lp-player-bar]")
    await expect.poll(async () => (await foot()) > high && (await foot()) <= (await top(bar))).toBe(true)
  })

test("the toast glides between its places, and an on-screen keyboard over the page does not cover it", async ({ page }) => {
  await open(page, "part=full&view=queue", 390, 844)
  const rows = page.locator("li[data-track-index]")
  await rows.nth(1).getByRole("button").first().focus()
  await page.keyboard.press("Delete")
  const toast = page.locator("[data-lp-toasts] li").first()
  await expect(toast).toBeVisible()
  await page.waitForTimeout(500)
  const seen = await page.evaluate(async () => {
    const li = document.querySelector("[data-lp-toasts] li")!
    Object.defineProperty(window, "visualViewport", { value: { height: 844 - 480, offsetTop: 0, scale: 1 }, configurable: true })
    const tops: number[] = []
    const end = performance.now() + 900
    while (performance.now() < end) {
      await new Promise(requestAnimationFrame)
      tops.push(li.getBoundingClientRect().bottom)
    }
    return tops
  })
  expect(seen.at(-1)!).toBeLessThanOrEqual(844 - 480)
  expect(new Set(seen.map(Math.round)).size).toBeGreaterThan(5)
})

test("a full view opened from inside a window stands over it, and Escape closes it alone", async ({ page }) => {
  await open(page, "part=window", 700, 760)
  const windows = page.getByRole("dialog")
  await windows.getByRole("button", { name: "Open player" }).first().click()
  const full = page.locator("[data-lp-now-playing]")
  await expect(full).toBeVisible()
  await page.waitForTimeout(700)
  expect(await full.evaluate((el) => el.contains(document.elementFromPoint(350, 380)))).toBe(true)
  await expect(page.locator("[data-part=scrim].lp-scrim--nested")).toHaveCount(1)
  await page.keyboard.press("Escape")
  await expect(full).toHaveCount(0)
  await expect(page.getByRole("dialog", { name: "A window" })).toBeVisible()
})

test("a rolling clock reads left to right on a right-to-left page", async ({ page }) => {
  await open(page, "part=full&dir=rtl", 390, 844)
  const places = await page.locator("[data-lp-player-seek] [data-part=column]").evaluateAll((all) => all.slice(0, 4).map((el) => el.getBoundingClientRect().x))
  expect(places).toHaveLength(4)
  expect(places).toEqual([...places].sort((a, b) => a - b))
})

test("a button whose code is still on the way holds its place", async ({ page }) => {
  let go = () => {}
  const gate = new Promise<void>((resolve) => (go = resolve))
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/tests/browser/")
  await page.route(/PlayerChoice|PlayerOpens/, async (route) => {
    await gate
    await route.continue()
  })
  // Not `goto`: it waits for the whole page, and this one is not to finish loading yet.
  await page.evaluate(() => void setTimeout(() => (location.search = "?scenario=player&part=podcast")))
  const back = page.locator("[data-lp-now-playing] [data-action=back], [data-lp-now-playing] button[aria-label^='Back']").first()
  await expect(back).toBeVisible()
  await expect(page.locator("[data-action=rate]")).toHaveCount(0)
  await page.waitForTimeout(600)
  const before = (await back.boundingBox())!
  go()
  await expect(page.locator("[data-action=rate]").first()).toBeVisible()
  expect((await back.boundingBox())!.x).toBeCloseTo(before.x, 0)
})
