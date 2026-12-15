import { describe, expect, test } from "bun:test"
import { createHintSystem, earliestDay, hintKey, type HintNews } from "../src/composables/useHintSystem"
import { hints } from "../src/composables/useHints"

const NEWS: HintNews[] = [
  { id: "n.export", date: "2026-12-01", page: "news-page", text: "Export now keeps your filters.", feature: "news.export" },
  { id: "n.plain", date: "2026-12-02", page: "news-page", text: "Release notes: faster loading." },
  { id: "n.gone", date: "2026-12-03", page: "news-page", text: "A thing nobody can see.", feature: "news.gone" },
]

function system() {
  return createHintSystem({
    features: {
      "news.export": { page: "news-page", title: "Export", text: "Download the table.", keys: "Ctrl+E", side: "left", try: true },
      "news.gone": { page: "news-page", title: "Gone", text: "" },
    },
    news: NEWS,
    page: () => "news-page",
    storage: { load: () => ({}), save: () => {} },
    timing: { newsWait: 20, flush: 60_000 },
  })
}

describe("news shown from a feed", () => {
  test("the tour step tells the news on the feature's target, not the feature's own hint", async () => {
    const s = system()
    s.state.page = "news-page"
    const stop = hints.registerExample("news.export")
    const outcome = await s.showNews("n.export")
    stop()
    expect(outcome).toBe("tour")
    expect(s.state.tour.open).toBe(true)
    expect(s.state.tour.steps).toHaveLength(1)
    expect(s.state.tour.steps[0]).toMatchObject({ target: "news.export", hint: "news.export", text: "Export now keeps your filters.", keys: "Ctrl+E", side: "left" })
    expect(s.state.tour.steps[0]!.try).toBeUndefined()
    expect(s.state.tour.news[0]?.id).toBe("n.export")
    expect(s.state.records.has(hintKey.news("n.export"))).toBe(true)
  })

  test("an ordinary tour keeps the feature's own hint", () => {
    const s = system()
    const stop = hints.registerExample("news.export")
    s.startTour("news-page", ["news.export"])
    stop()
    expect(s.state.tour.steps[0]).toMatchObject({ title: "Export", text: "Download the table.", try: true })
    expect(s.state.tour.news).toEqual([null])
  })

  test("an item with no feature is marked read and handed back to show in place", async () => {
    const s = system()
    expect(await s.showNews("n.plain")).toBe("text")
    expect(s.state.tour.open).toBe(false)
    expect(s.state.records.has(hintKey.news("n.plain"))).toBe(true)
    expect(s.newsItem("n.plain")?.text).toBe("Release notes: faster loading.")
  })

  test("a feature that never appears times out, and an unknown id says so", async () => {
    const s = system()
    s.state.page = "news-page"
    expect(await s.showNews("n.gone")).toBe("timeout")
    expect(s.state.tour.open).toBe(false)
    expect(await s.showNews("nope")).toBe("unknown")
  })

  test("a second item replaces one still waiting", async () => {
    const s = system()
    const first = s.showNews("n.gone")
    const second = s.showNews("n.export")
    expect(await first).toBe("replaced")
    expect(await second).toBe("timeout")
  })
})

describe("news and a newcomer", () => {
  test("news older than the first record is not unread", async () => {
    const s = createHintSystem({
      features: {},
      news: NEWS,
      page: () => "news-page",
      storage: { load: () => ({ [hintKey.page("news-page")]: { state: "seen", dismissed: false, count: 0, updatedAt: "2026-12-02T10:00:00Z" } }), save: () => {} },
    })
    await s.load()
    expect(s.unreadNews().map((n) => n.id)).toEqual(["n.plain", "n.gone"])
  })

  test("someone with no records yet starts today", async () => {
    const s = createHintSystem({ features: {}, news: NEWS, page: () => "news-page", storage: { load: () => ({}), save: () => {} } })
    await s.load()
    expect(s.unreadNews()).toEqual([])
  })

  test("the earliest day reads the oldest record", () => {
    expect(earliestDay([
      { state: "seen", dismissed: false, count: 0, updatedAt: "2026-11-30T23:00:00Z" },
      { state: "seen", dismissed: false, count: 0, updatedAt: "2026-10-01T08:00:00Z" },
    ])).toBe("2026-10-01")
  })
})

describe("news for some people only", () => {
  const records = () => ({ [hintKey.page("news-page")]: { state: "seen" as const, dismissed: false, count: 0, updatedAt: "2026-11-01T10:00:00Z" } })

  test("an item whose `when` is false is not unread, not shown, not listed, and stays unread through readNews", async () => {
    let owner = false
    const items: HintNews[] = [
      { id: "n.all", date: "2026-12-01", page: "news-page", text: "For everyone." },
      { id: "n.owner", date: "2026-12-02", page: "news-page", text: "Owner page.", when: () => owner },
    ]
    const s = createHintSystem({ features: {}, news: items, page: () => "news-page", storage: { load: records, save: () => {} } })
    await s.load()
    expect(s.unreadNews().map((n) => n.id)).toEqual(["n.all"])
    expect(s.unreadNews("news-page").map((n) => n.id)).toEqual(["n.all"])
    expect(s.newsItem("n.owner")).toBeUndefined()
    expect(s.visibleNews().map((n) => n.id)).toEqual(["n.all"])
    expect(await s.showNews("n.owner")).toBe("unknown")
    s.readNews("news-page")
    expect(s.state.records.has(hintKey.news("n.all"))).toBe(true)
    expect(s.state.records.has(hintKey.news("n.owner"))).toBe(false)
    owner = true
    expect(s.unreadNews().map((n) => n.id)).toEqual(["n.owner"])
    expect(s.visibleNews().map((n) => n.id)).toEqual(["n.owner", "n.all"])
    expect(s.newsItem("n.owner")?.text).toBe("Owner page.")
  })

  test("`newsVisible` applies to every item, beside each item's own `when`", async () => {
    const reach = new Set(["open"])
    const items: HintNews[] = [
      { id: "n.open", date: "2026-12-01", page: "open", text: "Open page." },
      { id: "n.closed", date: "2026-12-02", page: "closed", text: "Closed page." },
      { id: "n.off", date: "2026-12-03", page: "open", text: "Switched off.", when: () => false },
    ]
    const s = createHintSystem({ features: {}, news: items, page: () => "open", storage: { load: records, save: () => {} }, newsVisible: (n) => reach.has(n.page) })
    await s.load()
    expect(s.unreadNews().map((n) => n.id)).toEqual(["n.open"])
    expect(s.unreadNews("closed")).toEqual([])
    reach.add("closed")
    expect(s.unreadNews("closed").map((n) => n.id)).toEqual(["n.closed"])
  })
})
