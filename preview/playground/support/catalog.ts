/** A small extension catalogue for the LpCatalogItem / LpResultList demos and tests. */
export interface DemoExtension {
  id: string
  title: string
  author: string
  summary: string
  installs: number
  stars: number
  updatedAt: string
  tags: string[]
  unavailable?: string
}

const day = 86_400_000
const ago = (days: number) => new Date(Date.now() - days * day).toISOString()

const BASE: Omit<DemoExtension, "id">[] = [
  { title: "Prettier", author: "Prettier", summary: "Formats your code the same way every time, on save or on demand.", installs: 48_200_000, stars: 4_900, updatedAt: ago(3), tags: ["formatter", "javascript", "css", "markdown"] },
  { title: "GitLens", author: "GitKraken", summary: "Who changed a line, when and why, right in the editor, with blame, history and a commit graph.", installs: 31_000_000, stars: 3_100, updatedAt: ago(1), tags: ["git", "history"] },
  { title: "Error Lens", author: "Alexander", summary: "Shows diagnostics inline, at the end of the line they belong to.", installs: 9_400_000, stars: 1_700, updatedAt: ago(40), tags: ["diagnostics"] },
  { title: "Live Share", author: "Microsoft", summary: "Edit and debug together in real time.", installs: 14_100_000, stars: 900, updatedAt: ago(90), tags: ["collaboration"], unavailable: "Needs a signed-in account" },
  { title: "Todo Tree", author: "Gruntfuggly", summary: "Finds TODO and FIXME comments across the workspace and lists them in a tree.", installs: 5_200_000, stars: 1_200, updatedAt: ago(200), tags: ["productivity", "comments"] },
  { title: "Rainbow CSV", author: "mechatroner", summary: "Highlights CSV and TSV columns in different colours and queries them with SQL-like syntax.", installs: 8_700_000, stars: 620, updatedAt: ago(14), tags: ["csv", "data", "highlighting"] },
]

/** 60 entries: the six above, repeated with numbered titles, for paging and scrolling. */
export const demoExtensions: DemoExtension[] = Array.from({ length: 60 }, (_, i) => {
  const b = BASE[i % BASE.length]!
  const n = Math.floor(i / BASE.length)
  return { ...b, id: `ext-${i}`, title: n ? `${b.title} ${n + 1}` : b.title, installs: Math.round(b.installs / (n + 1)) }
})
