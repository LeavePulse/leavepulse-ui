import { describe, expect, test } from "bun:test"
import { spawn } from "node:child_process"
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"

const root = join(import.meta.dir, "..")
const catalog = JSON.parse(readFileSync(join(root, "ai/catalog.json"), "utf8"))

describe("ai catalogue", () => {
  test("lists every Lp component in src/components (run `npm run gen:meta && npm run gen:ai` when this fails)", () => {
    const files = readdirSync(join(root, "src/components")).filter((f) => /^Lp.*\.vue$/.test(f)).map((f) => f.replace(/\.vue$/, ""))
    const names = new Set(catalog.components.map((c: { name: string }) => c.name))
    expect(files.filter((f) => !names.has(f))).toEqual([])
  })

  test("carries props and an example for a component with a preview page", () => {
    const banner = catalog.components.find((c: { name: string }) => c.name === "LpBanner")
    expect(banner.props.map((p: { name: string }) => p.name)).toContain("dismissible")
    expect(banner.examples[0].template).toContain("<LpBanner")
  })

  test("the MCP server answers initialize, tools/list and a search over stdio", async () => {
    const child = spawn("node", [join(root, "ai/mcp.mjs")])
    const lines: string[] = []
    child.stdout.setEncoding("utf8").on("data", (chunk: string) => lines.push(...chunk.trim().split("\n")))
    const send = (msg: object) => child.stdin.write(JSON.stringify(msg) + "\n")
    send({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } })
    send({ jsonrpc: "2.0", id: 2, method: "tools/list" })
    send({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "search_components", arguments: { query: "timeline" } } })
    for (let i = 0; i < 50 && lines.length < 3; i++) await new Promise((r) => setTimeout(r, 20))
    child.kill()
    const [init, list, hit] = lines.map((l) => JSON.parse(l))
    expect(init.result.serverInfo.name).toBe("leavepulse-ui")
    expect(list.result.tools.map((t: { name: string }) => t.name)).toContain("get_component")
    expect(hit.result.content[0].text).toContain("LpTimeline")
  })
})
