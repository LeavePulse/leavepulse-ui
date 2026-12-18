import { expect, test } from "./fixtures"

test.beforeEach(async ({ page }) => {
  await page.goto("/tests/browser/?scenario=content-bits")
})

test("carousel: arrows, dots and keys move it, and scrolling reports the slide", async ({ page }) => {
  const carousel = page.getByRole("region", { name: "Numbers" })
  await expect(carousel.getByRole("group", { name: "1 of 5" })).toBeVisible()
  await carousel.hover()
  await page.getByRole("button", { name: "Next slide" }).click()
  await expect(page.getByTestId("slide")).toHaveText("1")
  await page.getByRole("button", { name: "Go to slide 4" }).click()
  await expect(page.getByTestId("slide")).toHaveText("3")
  await expect(page.getByRole("button", { name: "Next slide" })).toBeDisabled()
  await page.getByRole("button", { name: "Go to slide 1" }).focus()
  await page.keyboard.press("End")
  await expect(page.getByTestId("slide")).toHaveText("3")
  await page.keyboard.press("Home")
  await expect(page.getByTestId("slide")).toHaveText("0")
  // A scroll by hand (a swipe, a trackpad) is reported too, once the glide back home has come to rest.
  const track = carousel.locator("[data-lp-carousel-slide]").first().locator("..")
  await expect.poll(() => track.evaluate((el) => el.scrollLeft)).toBe(0)
  await track.evaluate((el) => el.scrollBy({ left: el.clientWidth, behavior: "instant" }))
  await expect(page.getByTestId("slide")).toHaveText("2")
})

test("carousel: a limit stops swipes, arrows, keys and dots at the last open slide", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=content-bits&limit")
  const carousel = page.getByRole("region", { name: "Steps" })
  const step = page.getByTestId("step")
  const dot = (n: number) => carousel.getByRole("button", { name: `Go to slide ${n}` })
  const next = carousel.getByRole("button", { name: "Next slide" })
  await expect(carousel.getByRole("button", { name: /Go to slide/ })).toHaveCount(5)
  await expect(dot(3)).toHaveAttribute("aria-disabled", "true")
  await expect(dot(2)).not.toHaveAttribute("aria-disabled", "true")
  await expect(carousel.getByRole("group", { name: "3 of 5" })).toBeHidden()
  await dot(4).dispatchEvent("click")
  await expect(step).toHaveText("0")
  await carousel.hover()
  await next.click()
  await expect(step).toHaveText("1")
  await expect(next).toBeDisabled()
  await dot(1).focus()
  await page.keyboard.press("End")
  await expect(step).toHaveText("1")
  const track = carousel.locator("[data-part=track]")
  await track.evaluate((el) => el.scrollBy({ left: el.clientWidth * 3, behavior: "instant" }))
  await expect(step).toHaveText("1")
  // Raised, the next slide opens and the person can go on.
  await page.getByTestId("limit-up").click()
  await expect(dot(3)).not.toHaveAttribute("aria-disabled", "true")
  await carousel.hover()
  await next.click()
  await expect(step).toHaveText("2")
  // Lowered under the slide in view, it glides back to the new last one.
  await page.getByTestId("limit-down").click()
  await expect(step).toHaveText("0")
  await expect.poll(() => track.evaluate((el) => el.scrollLeft)).toBe(0)
  await expect(carousel.getByRole("group", { name: "2 of 5" })).toBeHidden()
})

test("rating: a press sets it, the same press clears it, keys step, the text shows", async ({ page }) => {
  const group = page.getByRole("radiogroup", { name: "Score" })
  await group.getByRole("radio").nth(3).click()
  await expect(page.getByTestId("score")).toHaveText("4")
  await expect(page.locator("[data-lp-rating]").first()).toContainText("Good")
  await group.getByRole("radio").nth(3).click()
  await expect(page.getByTestId("score")).toHaveText("0")
  await group.getByRole("radio").first().focus()
  await page.keyboard.press("End")
  await expect(page.getByTestId("score")).toHaveText("5")
  await page.keyboard.press("ArrowLeft")
  await expect(page.getByTestId("score")).toHaveText("4")
  await expect(group.getByRole("radio", { checked: true })).toBeFocused()
})

test("rating: half takes the left half of a star, and the read-only one names its score", async ({ page }) => {
  const star = page.getByRole("radiogroup", { name: "Half" }).getByRole("radio").nth(2)
  const box = (await star.boundingBox())!
  await page.mouse.click(box.x + box.width * 0.25, box.y + box.height / 2)
  await expect(page.getByTestId("half")).toHaveText("2.5")
  await page.mouse.click(box.x + box.width * 0.8, box.y + box.height / 2)
  await expect(page.getByTestId("half")).toHaveText("3")
  await expect(page.getByRole("img", { name: "Rated 3.5 of 5" })).toBeVisible()
})

test("signature pad: drawing signs it, undo and clear take it back, typing signs too", async ({ page }) => {
  const pad = page.getByRole("img", { name: /Signature pad/ })
  const b = (await pad.boundingBox())!
  await page.mouse.move(b.x + 30, b.y + 80)
  await page.mouse.down()
  for (let i = 1; i <= 12; i++) await page.mouse.move(b.x + 30 + i * 18, b.y + 80 + Math.sin(i) * 20)
  await page.mouse.up()
  await expect(page.getByTestId("signed")).toHaveText("yes:1")
  await expect(pad).toHaveAccessibleName("Signature pad: Signed")
  await page.mouse.move(b.x + 300, b.y + 60)
  await page.mouse.down()
  await page.mouse.move(b.x + 340, b.y + 90, { steps: 5 })
  await page.mouse.up()
  await expect(page.getByTestId("signed")).toHaveText("yes:2")
  await page.getByRole("button", { name: "Undo" }).click()
  await expect(page.getByTestId("signed")).toHaveText("yes:1")
  await page.getByRole("button", { name: "Clear" }).click()
  await expect(page.getByTestId("signed")).toHaveText("no:0")

  await page.getByRole("button", { name: "Type instead" }).click()
  await page.getByRole("textbox", { name: "Your name" }).fill("Ada Lovelace")
  await expect(page.getByTestId("signed")).toHaveText("yes:0")
})

test("signature pad exports dark ink whatever the theme it was signed in", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=content-bits")
  // A light ink on screen, as a dark theme gives.
  await page.locator("[data-lp-signature-pad]").evaluate((el) => ((el as HTMLElement).style.color = "rgb(240, 240, 240)"))
  const pad = page.locator("[data-lp-signature-pad] canvas")
  const b = (await pad.boundingBox())!
  await page.mouse.move(b.x + 30, b.y + 60)
  await page.mouse.down()
  for (let i = 1; i <= 12; i++) await page.mouse.move(b.x + 30 + i * 15, b.y + 60 + (i % 2) * 20)
  await page.mouse.up()
  await expect(page.getByTestId("signed")).toHaveText(/^yes/)
  const darkest = await page.getByTestId("signature-img").evaluate(async (img: HTMLImageElement) => {
    await img.decode()
    const c = document.createElement("canvas")
    c.width = img.naturalWidth
    c.height = img.naturalHeight
    const ctx = c.getContext("2d")!
    ctx.drawImage(img, 0, 0)
    const d = ctx.getImageData(0, 0, c.width, c.height).data
    let max = 0
    for (let i = 0; i < d.length; i += 4) if (d[i + 3]! > 200) max = Math.max(max, d[i]!)
    return max
  })
  expect(darkest).toBeLessThan(60)
})

test("a half-star rating takes a whole star from Space, not the first half", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=content-bits")
  const group = page.getByRole("radiogroup", { name: "Half" })
  await group.getByRole("radio", { name: /^3 of 5/ }).focus()
  await page.keyboard.press("Space")
  await expect(page.getByTestId("half")).toHaveText("3")
})
