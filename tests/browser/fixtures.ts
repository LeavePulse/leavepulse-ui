import { expect, test as base, type Locator, type Page } from "@playwright/test"

/*
 * Chromium drops every request in flight when the machine's network changes,
 * and a host running Docker changes it whenever a container starts or stops
 * (its veth interface comes and goes). A page caught loading then never gets
 * its modules: it stays blank and the test times out on its first locator,
 * which looked like a flaky component. A navigation that lost a request to
 * exactly that is made again; any other failure still fails the test.
 */
const NETWORK_CHANGED = "net::ERR_NETWORK_CHANGED"
const NAVIGATION_TRIES = 3
const RESOURCE_FAILED = "Failed to load resource"
const MOTION_BROKEN = /cannot be animated|<TransitionGroup> children must be keyed|<transition> can only be used on a single element/i

function retryingGoto(page: Page, errors: string[]) {
  const goto = page.goto.bind(page)
  return async (...args: Parameters<Page["goto"]>) => {
    for (let attempt = 1; ; attempt++) {
      let dropped = false
      const watch = (request: { failure(): { errorText: string } | null }) => {
        if (request.failure()?.errorText === NETWORK_CHANGED) dropped = true
      }
      page.on("requestfailed", watch)
      const before = errors.length
      try {
        const response = await goto(...args)
        await page.waitForLoadState("load")
        if (!dropped || attempt === NAVIGATION_TRIES) return response
        // What the half-loaded page threw is the drop, not the code under test.
        errors.splice(before)
      } finally {
        page.off("requestfailed", watch)
      }
    }
  }
}

/*
 * The box of something that has stopped moving. A page lays out after it
 * mounts: coordinates read before that land beside what they were read from.
 */
export async function settledBox(target: Locator) {
  let last = await target.boundingBox()
  await expect.poll(async () => {
    const now = await target.boundingBox()
    const still = JSON.stringify(now) === JSON.stringify(last)
    last = now
    return still
  }).toBe(true)
  return last!
}

function keyboardContextMenu() {
  window.addEventListener("keydown", (event) => {
    if (event.defaultPrevented || !((event.key === "F10" && event.shiftKey) || event.key === "ContextMenu")) return
    const target = event.composedPath()[0]
    if (target instanceof Element) target.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, composed: true }))
  })
}

function constructedPasteData() {
  const Native = window.ClipboardEvent
  window.ClipboardEvent = class extends Native {
    constructor(type: string, init?: ClipboardEventInit) {
      super(type, init)
      if (init?.clipboardData) Object.defineProperty(this, "clipboardData", { value: init.clipboardData })
    }
  }
}

/* WebKit reads the clipboard only inside a user's gesture: the test reads back what the page wrote instead. */
function readableClipboard() {
  const clipboard = navigator.clipboard as Clipboard | undefined
  if (!clipboard) return
  let last = ""
  const { writeText, write } = clipboard
  clipboard.writeText = async (text) => {
    await writeText.call(clipboard, text)
    last = text
  }
  clipboard.write = async (items) => {
    const plain = items[0]?.types.includes("text/plain") ? await items[0].getType("text/plain") : null
    await write.call(clipboard, items)
    if (plain) last = await plain.text()
  }
  clipboard.readText = async () => last
}

const RESIZE_LOOP = /^ResizeObserver loop (completed with undelivered notifications|limit exceeded)/

export { expect }
export const test = base.extend({
  context: async ({ context, browserName }, use) => {
    if (browserName !== "chromium") {
      const grant = context.grantPermissions.bind(context)
      context.grantPermissions = (permissions, options) => grant(permissions.filter((name) => !name.startsWith("clipboard-")), options)
    }
    await use(context)
  },
  page: async ({ page, browserName }, use) => {
    if (browserName !== "chromium") await page.addInitScript(keyboardContextMenu)
    if (browserName === "webkit") await page.addInitScript(readableClipboard)
    if (browserName === "firefox") await page.addInitScript(constructedPasteData)
    const errors: string[] = []
    // "ResizeObserver loop completed with undelivered notifications" is the
    // browser telling that it deferred a resize callback to the next frame;
    // WebKit raises it where Chromium does not, and it is not an error of the
    // code under test. Counting it kept the nightly WebKit run red on its own.
    page.on("pageerror", (error) => {
      if (!RESIZE_LOOP.test(error.message)) errors.push(error.message)
    })
    // A resource that failed is the test's own business (some provoke it); what
    // is logged as an error by the code under test is a failure.
    page.on("console", (message) => {
      if (message.type() === "error" && !message.text().startsWith(RESOURCE_FAILED)) errors.push(`console: ${message.text()}`)
      // Motion that silently stopped: Vue says so when something inside a
      // Transition or TransitionGroup cannot be animated (a wrapper with more
      // than one root, a child without a key). The kit moves smoothly or fails.
      if (message.type() === "warning" && MOTION_BROKEN.test(message.text())) errors.push(`motion: ${message.text().split("\n")[0]}`)
    })
    page.goto = retryingGoto(page, errors)
    page.reload = async (options) => page.goto(page.url(), options)
    await use(page)
    expect(errors).toEqual([])
  },
})

/** The sheet a modal turns into (`drawerBelow`) is loaded: one opened sooner would rightly stay a dialog. */
export const sheetLoaded = (page: Page) => page.evaluate((path) => import(/* @vite-ignore */ path).then(() => {}), "/src/components/modalSheet.ts")
