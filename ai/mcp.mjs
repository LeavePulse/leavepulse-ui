#!/usr/bin/env node
// An MCP server (stdio) that answers an AI agent's questions about the kit from
// ai/catalog.json, so it writes code against the real props instead of
// guessing. No dependencies: the protocol here is a handful of JSON-RPC calls.
//
//   claude mcp add leavepulse-ui -- npx -y -p @leavepulse/ui leavepulse-ui-mcp
//   { "mcpServers": { "leavepulse-ui": { "command": "npx", "args": ["-y", "-p", "@leavepulse/ui", "leavepulse-ui-mcp"] } } }
// (`-p @leavepulse/ui`: the bin's name is not a package's, and a bare
// `npx leavepulse-ui-mcp` outside a project with the kit would fetch whatever
// the registry has under that name.)
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))
const catalog = JSON.parse(readFileSync(join(here, "catalog.json"), "utf8"))
const byName = new Map(catalog.components.map((c) => [c.name.toLowerCase(), c]))

const find = (name) => byName.get(String(name ?? "").toLowerCase()) ?? byName.get(`lp${String(name ?? "").toLowerCase().replace(/[^a-z0-9]/g, "")}`)

function describe(c, { examples = 1 } = {}) {
  const lines = [`# ${c.name}`, "", c.import, ""]
  if (c.doc) lines.push(c.doc, "")
  else if (c.summary) lines.push(c.summary, "")
  if (c.props.length) {
    lines.push("## Props")
    for (const p of c.props) lines.push(`- ${p.name}${p.required ? "" : "?"}: ${p.type.replace(/ \| undefined$/, "")}${p.default ? ` = ${p.default}` : ""}${p.description ? ` — ${p.description.replace(/\s+/g, " ")}` : ""}`)
    lines.push("")
  }
  if (c.events.length) lines.push("## Events", ...c.events.map((e) => `- ${e.name} ${e.type}`), "")
  if (c.slots.length) lines.push("## Slots", ...c.slots.map((s) => `- #${s.name}${s.type && s.type !== "{}" ? ` ${s.type}` : ""}`), "")
  for (const ex of c.examples.slice(0, examples)) if (ex.template) lines.push(`## Example: ${ex.title}`, "```vue", ex.template.trim(), "```", "")
  if (c.examples.length > examples) lines.push(`More examples: ${c.examples.slice(examples).map((e) => e.page).join(", ")} (get_example)`)
  return lines.join("\n")
}

function search(query, limit = 10) {
  const words = String(query ?? "").toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return []
  const scored = catalog.components.map((c) => {
    const name = c.name.toLowerCase()
    const summary = c.summary.toLowerCase()
    const doc = c.doc.toLowerCase()
    const props = c.props.map((p) => p.name.toLowerCase()).join(" ")
    let score = 0
    for (const w of words) {
      if (name === w || name === `lp${w}`) score += 20
      else if (name.includes(w)) score += 8
      if (summary.includes(w)) score += 4
      if (doc.includes(w)) score += 2
      if (props.includes(w)) score += 1
    }
    return { c, score }
  })
  return scored.filter((s) => s.score > 0).sort((a, b) => b.score - a.score).slice(0, limit).map((s) => s.c)
}

const TOOLS = [
  {
    name: "search_components",
    description: `Find ${catalog.package} components by what they do ("timeline", "upload with progress", "confirm a delete"). Returns names with one-line summaries.`,
    inputSchema: { type: "object", properties: { query: { type: "string" }, limit: { type: "number" } }, required: ["query"] },
  },
  {
    name: "get_component",
    description: "A component's import, purpose, every prop (type, default, doc), events, slots and an example. Name with or without the Lp prefix.",
    inputSchema: { type: "object", properties: { name: { type: "string" }, examples: { type: "number", description: "How many examples (default 1)" } }, required: ["name"] },
  },
  {
    name: "get_example",
    description: "Example templates from the kit's preview pages: by component (all of its examples) or by page id.",
    inputSchema: { type: "object", properties: { name: { type: "string" }, page: { type: "string" } } },
  },
  {
    name: "list_components",
    description: "Every component, grouped by section, with one-line summaries; plus the composables and helpers.",
    inputSchema: { type: "object", properties: { section: { type: "string", description: `One of: ${catalog.sections.map((s) => s.id).join(", ")}` } } },
  },
  {
    name: "get_migration",
    description: "Migration notes for breaking changes (list them without an id).",
    inputSchema: { type: "object", properties: { id: { type: "string" } } },
  },
]

function call(name, args = {}) {
  switch (name) {
    case "search_components": {
      const hits = search(args.query, args.limit ?? 10)
      return hits.length ? hits.map((c) => `- ${c.name}: ${c.summary}`).join("\n") : `Nothing matched "${args.query}". Try list_components.`
    }
    case "get_component": {
      const c = find(args.name)
      if (!c) return `No component "${args.name}". Closest: ${search(args.name, 5).map((x) => x.name).join(", ") || "none"}`
      return describe(c, { examples: args.examples ?? 1 })
    }
    case "get_example": {
      if (args.page) {
        const page = catalog.pages.find((p) => p.id === args.page)
        return page ? `# ${page.name}\n\n${page.description}\n\n\`\`\`vue\n${page.template.trim()}\n\`\`\`` : `No page "${args.page}".`
      }
      const c = find(args.name)
      if (!c) return `No component "${args.name}".`
      return c.examples.map((ex) => `## ${ex.title} (${ex.page})\n\`\`\`vue\n${ex.template.trim()}\n\`\`\``).join("\n\n") || `${c.name} has no example page.`
    }
    case "list_components": {
      const sections = args.section ? catalog.sections.filter((s) => s.id === args.section) : catalog.sections
      const out = []
      for (const s of sections) {
        const list = catalog.components.filter((c) => c.section === s.id)
        if (list.length) out.push(`## ${s.title}`, ...list.map((c) => `- ${c.name}: ${c.summary}`), "")
      }
      if (!args.section) out.push("## Composables and helpers", catalog.composables.join(", "))
      return out.join("\n")
    }
    case "get_migration": {
      if (!args.id) return catalog.migrations.map((m) => `- ${m.id}: ${m.text.split("\n").find((l) => l.startsWith("# "))?.slice(2) ?? ""}`).join("\n")
      return catalog.migrations.find((m) => m.id === args.id)?.text ?? `No migration "${args.id}".`
    }
    default:
      throw Object.assign(new Error(`Unknown tool ${name}`), { code: -32602 })
  }
}

const SUPPORTED = ["2025-06-18", "2025-03-26", "2024-11-05"]

function reply(id, result, error) {
  // A notification (no id) gets no answer; an error about a message whose id
  // could not be read is still sent, with id null, as JSON-RPC asks.
  if (id === undefined || (id === null && !error)) return
  process.stdout.write(JSON.stringify(error ? { jsonrpc: "2.0", id, error } : { jsonrpc: "2.0", id, result }) + "\n")
}

function handle(msg) {
  const { id, method, params } = msg
  try {
    if (method === "initialize") {
      return reply(id, {
        protocolVersion: SUPPORTED.includes(params?.protocolVersion) ? params.protocolVersion : SUPPORTED[0],
        capabilities: { tools: {} },
        serverInfo: { name: "leavepulse-ui", version: catalog.version },
        instructions: `Look up ${catalog.package} components before writing code against them: search_components, then get_component for props and an example.`,
      })
    }
    if (method === "ping") return reply(id, {})
    if (method === "tools/list") return reply(id, { tools: TOOLS })
    if (method === "tools/call") return reply(id, { content: [{ type: "text", text: call(params?.name, params?.arguments ?? {}) }] })
    if (method?.startsWith("notifications/")) return
    reply(id, undefined, { code: -32601, message: `Method not found: ${method}` })
  } catch (e) {
    reply(id, undefined, { code: e.code ?? -32603, message: e.message })
  }
}

let buffer = ""
process.stdin.setEncoding("utf8")
process.stdin.on("data", (chunk) => {
  buffer += chunk
  let nl
  while ((nl = buffer.indexOf("\n")) >= 0) {
    const line = buffer.slice(0, nl).trim()
    buffer = buffer.slice(nl + 1)
    if (!line) continue
    try {
      const msg = JSON.parse(line)
      if (!msg || typeof msg !== "object") throw new Error("not an object")
      handle(msg)
    } catch {
      reply(null, undefined, { code: -32700, message: "Parse error" })
    }
  }
})
