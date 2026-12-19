import { defineConfig } from "@playwright/test"

// LP_TEST_URL points the suite at a preview that is already running (the
// local one on 4500) instead of starting a second dev server for the tests.
const external = process.env.LP_TEST_URL

export default defineConfig({
  testDir: "./tests/browser",
  testMatch: "**/*.pw.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // A shared CI runner stalls now and then, and a suite of motion tests reads
  // time; one retry there, reported as flaky rather than hidden. Never locally.
  retries: process.env.CI ? 1 : 0,
  // Two everywhere: on the four-core CI runner four browsers starved the motion
  // tests (a different handful failed on every run), two kept it green.
  // Tests tagged @timing read frame times or pointer physics: test:browser runs them
  // in a second pass on one worker, where a busy neighbour cannot starve them.
  workers: 2,
  use: {
    baseURL: external ?? "http://127.0.0.1:4501",
    // CI's cross-browser workflow sets this for Firefox and WebKit.
    browserName: (process.env.LP_TEST_BROWSER ?? "chromium") as "chromium" | "firefox" | "webkit",
    trace: "retain-on-failure",
    launchOptions: {
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
      firefoxUserPrefs: { "dom.events.testing.asyncClipboard": true },
    },
  },
  webServer: external
    ? undefined
    : {
        command: "bun run dev --config vite.browser.config.ts",
        url: "http://127.0.0.1:4501/tests/browser/",
        reuseExistingServer: !process.env.CI,
      },
})
