import type { ConfigField, ConfigFieldOption } from "../../../src"

/*
 * A made-up game server's configuration for the LpConfigForm example: four
 * sections of known keys, a few the catalogue does not know, and the cases
 * the form has to show (managed elsewhere, in force differently, machine
 * translated, a registry of thousands searched as it is typed).
 */

const DOCS = { source: "Example server docs", licence: "CC BY-SA 4.0", href: "https://example.com/docs/server-properties" }

/** 2000 fake item ids, searched "server-side" with a short delay. */
const ITEMS: ConfigFieldOption[] = Array.from({ length: 2000 }, (_, i) => {
  const kind = ["ore", "plank", "ingot", "seed", "banner", "potion", "shard", "brick"][i % 8]
  const n = String(i).padStart(4, "0")
  return { value: `example:${kind}_${n}`, label: `${kind[0]!.toUpperCase()}${kind.slice(1)} #${n}`, description: `example:${kind}_${n}` }
})

export function searchItems(query: string): Promise<ConfigFieldOption[]> {
  const q = query.trim().toLowerCase()
  const found = (q ? ITEMS.filter((o) => o.value.includes(q) || o.label!.toLowerCase().includes(q)) : ITEMS).slice(0, 200)
  return new Promise((resolve) => setTimeout(() => resolve(found), 250))
}

const difficulty = [
  { value: "peaceful", label: "Peaceful" },
  { value: "easy", label: "Easy" },
  { value: "normal", label: "Normal" },
  { value: "hard", label: "Hard" },
]
const gamemode = [
  { value: "survival", label: "Survival", description: "Gather, build, survive." },
  { value: "creative", label: "Creative", description: "Unlimited blocks, flight." },
  { value: "adventure", label: "Adventure", description: "Blocks cannot be broken." },
  { value: "spectator", label: "Spectator", description: "Fly through everything." },
]
const levelTypes = ["default", "flat", "large_biomes", "amplified", "single_biome", "debug", "custom"].map((value) => ({ value }))

export function configCatalog(): ConfigField[] {
  return [
    // ── Server ──
    { path: ["motd"], section: "Server", type: "string", label: "Message of the day", value: "§6§lA friendly §eserver", markup: "legacy", default: "A server", description: "Shown under the server's name in the list.", descriptionNote: { ...DOCS, upstreamVersion: "1.21" }, apply: "restart" },
    { path: ["server-name"], section: "Server", type: "string", value: "lobby-01", pattern: "[a-z0-9-]{3,32}", description: "Lower-case letters, digits and dashes, 3 to 32 characters.", apply: "restart" },
    { path: ["max-players"], section: "Server", type: "int", value: "20", default: 20, min: 1, max: 500, description: "How many players may be online at once.", apply: "restart", effective: 20 },
    { path: ["server-port"], section: "Server", type: "int", value: 25565, default: 25565, min: 1, max: 65535, managed: { by: "settings", reason: "The port is assigned by the panel when the server is created.", href: "#/settings/network" }, apply: "restart" },
    { path: ["memory", "max"], section: "Server", type: "int", value: 4096, managed: { by: "system", reason: "Follows the plan's memory limit." }, description: "Heap size in MiB." },
    { path: ["enable-status"], section: "Server", type: "bool", value: "true", default: true, description: "Answer status pings from the server list.", apply: "live" },
    { path: ["hide-online-players"], section: "Server", type: "bool", value: false, default: false, description: "Leave the player list out of status answers.", apply: "live" },
    { path: ["pause-when-empty-seconds"], section: "Server", type: "int", value: 60, default: 60, min: 0, description: "Pause ticking this long after the last player leaves; 0 never pauses.", apply: "live" },
    { path: ["sync-chunk-writes"], section: "Server", type: "bool", value: true, default: true, description: "Write chunks to disk synchronously.", descriptionNote: { ...DOCS, machine: true, original: "Enables synchronous chunk writes." } },
    { path: ["text-filtering-config"], section: "Server", type: "string", value: "", default: "", description: "Path of the text filter's settings." },

    // ── World ──
    { path: ["level-name"], section: "World", type: "string", value: "world", default: "world", description: "The folder the world is kept in.", apply: "restart" },
    { path: ["level-seed"], section: "World", type: "string", value: "", default: "", description: "Seed for a new world; empty picks one at random.", apply: "restart" },
    { path: ["level-type"], section: "World", type: "enum", value: "default", default: "default", options: levelTypes, description: "The generator a new world uses.", apply: "restart" },
    { path: ["difficulty"], section: "World", type: "enum", value: "normal", default: "easy", options: difficulty, description: "How hard mobs hit and how fast hunger drains.", apply: "live", effective: "hard" },
    { path: ["gamemode"], section: "World", type: "enum", value: "survival", default: "survival", options: gamemode, description: "The mode new players join in.", descriptionNote: { ...DOCS, machine: true, reviewed: true, original: "Default game mode." }, apply: "live" },
    { path: ["view-distance"], section: "World", type: "int", value: 12, default: 10, min: 3, max: 32, description: "How far chunks are sent to players, in chunks.", descriptionNote: { ...DOCS, machine: true, original: "Sets the amount of world data the server sends the client, measured in chunks in each direction of the player." }, apply: "live", effective: 10 },
    { path: ["simulation-distance"], section: "World", type: "int", value: 10, default: 10, min: 3, max: 32, description: "How far from players the world keeps ticking.", apply: "live" },
    { path: ["spawn-protection"], section: "World", type: "int", value: 16, default: 16, min: 0, description: "Radius around spawn only operators can build in.", apply: "live" },
    { path: ["generate-structures"], section: "World", type: "bool", value: true, default: true, description: "Villages, temples and the like in new chunks.", apply: "restart" },
    { path: ["max-world-size"], section: "World", type: "int", value: 29999984, default: 29999984, min: 1, max: 29999984, description: "The world border's largest radius, in blocks." },
    { path: ["worlds", "nether.v2", "enabled"], section: "World", type: "bool", value: true, default: true, label: "Nether v2", description: "A key whose segment holds a dot: its path is [\"worlds\", \"nether.v2\", \"enabled\"]." },

    // ── Network ──
    { path: ["online-mode"], section: "Network", type: "bool", value: true, default: true, description: "Check every player against the account service.", apply: "restart", managed: { by: "operator", reason: "Offline mode is off on this host." } },
    { path: ["network-compression-threshold"], section: "Network", type: "int", value: 256, default: 256, min: -1, description: "Packets larger than this many bytes are compressed; -1 turns it off.", apply: "restart" },
    { path: ["rate-limit"], section: "Network", type: "int", value: 0, default: 0, min: 0, description: "Packets a client may send per second before it is kicked; 0 is no limit." },
    { path: ["player-idle-timeout"], section: "Network", type: "int", value: 0, default: 0, min: 0, description: "Minutes before an idle player is kicked; 0 never kicks.", apply: "live" },
    { path: ["max-tick-time"], section: "Network", type: "int", value: 60000, default: 60000, min: -1, description: "A tick slower than this many ms stops the server; -1 never does." },
    { path: ["entity-broadcast-range-percentage"], section: "Network", type: "float", value: 100, default: 100, min: 10, max: 1000, step: 5, description: "How far entities are sent, as a percentage of the default." },
    { path: ["enable-rcon"], section: "Network", type: "bool", value: false, default: false, label: "Enable RCON", description: "Remote console access.", apply: "restart" },
    { path: ["rcon", "port"], section: "Network", type: "int", value: 25575, default: 25575, min: 1, max: 65535, label: "RCON port", apply: "restart" },
    { path: ["proxy", "forwarding-secrets"], section: "Network", type: "map", value: { velocity: "s3cr3t", bungee: "legacy", retries: 3 }, default: {}, description: "Secrets per proxy kind; numbers stay numbers." },

    // ── Players ──
    { path: ["white-list"], section: "Players", type: "bool", value: false, default: false, label: "Allow list", description: "Only players on the allow list can join.", apply: "live" },
    { path: ["op-permission-level"], section: "Players", type: "enum", value: "4", default: "4", options: [{ value: "1", label: "1" }, { value: "2", label: "2" }, { value: "3", label: "3" }, { value: "4", label: "4" }], description: "What operators may do, from 1 (bypass spawn protection) to 4 (everything)." },
    { path: ["allowed-commands"], section: "Players", type: "list", value: ["help", "spawn", "home"], default: ["help"], options: ["help", "spawn", "home", "warp", "tpa", "msg"].map((value) => ({ value })), description: "Commands every player may use.", apply: "live" },
    { path: ["spawn-ticks"], section: "Players", type: "list", value: [20, 40, 80], default: [], description: "A list of numbers: the tags turn back into numbers." },
    { path: ["starter-item"], section: "Players", type: "enum", value: "example:ingot_0002", default: "example:plank_0001", search: searchItems, description: "Picked from 2000 ids, searched as you type." },
    { path: ["pvp"], section: "Players", type: "bool", value: true, default: true, label: "PvP", description: "Players can hurt one another.", apply: "live" },
    { path: ["allow-flight"], section: "Players", type: "bool", value: "yes", default: false, description: "Do not kick players who fly in survival (the file says \"yes\").", apply: "live" },
    { path: ["force-gamemode"], section: "Players", type: "bool", value: false, default: false, description: "Put players back in the default mode each time they join." },

    // ── Unknown to the catalogue: kept as written ──
    { path: ["paper-custom-flag"], section: "Unrecognised", type: "raw", value: "on", description: "Not in the catalogue: edited as text, nothing is lost." },
    { path: ["plugins", "essentials", "home-limit"], section: "Unrecognised", type: "raw", value: 3 },
    { path: ["broadcast-console-to-ops"], section: "Unrecognised", type: "bool", value: "sometimes", description: "A bool the file spells in a way it cannot read: the raw box keeps it." },
    { path: ["max-chained-neighbor-updates"], section: "Unrecognised", type: "int", value: "lots", description: "An int that is not a number in the file." },
  ]
}
