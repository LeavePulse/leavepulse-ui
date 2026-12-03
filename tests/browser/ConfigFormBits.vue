<script setup lang="ts">
import { ref } from "vue"
import { LpConfigForm, type ConfigField } from "../../src"

const DOCS = { source: "Example docs", licence: "CC BY-SA 4.0", href: "https://example.com/docs" }

/* A small file the specs reason about, and a section long enough to render in steps. */
const fields = ref<ConfigField[]>([
  { path: ["motd"], type: "string", value: "Hello", default: "A server", description: "Shown in the server list.", pattern: "[A-Za-z ]+" },
  { path: ["max-players"], type: "int", value: 20, default: 20, min: 1, max: 100, description: "Players at once.", apply: "restart" },
  { path: ["pvp"], type: "bool", value: true, default: true, label: "PvP", apply: "live" },
  { path: ["difficulty"], type: "enum", value: "normal", default: "easy", options: [{ value: "peaceful" }, { value: "easy" }, { value: "normal" }, { value: "hard" }] },
  { path: ["server-port"], type: "int", value: 25565, managed: { by: "settings", reason: "Assigned by the panel.", href: "#settings" } },
  { path: ["forwarding-secret"], type: "string", value: "s3cr3t-value", managed: { by: "system", secret: true } },
  {
    path: ["view-distance"],
    type: "int",
    value: 12,
    default: 10,
    effective: 10,
    description: "How far chunks are sent.",
    descriptionNote: { ...DOCS, machine: true, original: "Sets the view distance.", upstreamVersion: "1.21" },
  },
  { path: ["worlds", "my.world", "seed"], type: "string", value: "42", label: "Seed" },
  { path: ["commands"], type: "list", value: ["help"], default: [] },
  { path: ["secrets"], type: "map", value: { velocity: "abc" } },
  { path: ["odd-flag"], type: "raw", value: "on" },
  ...Array.from({ length: 120 }, (_, i): ConfigField => ({ path: ["bulk", `key-${i}`], section: "Bulk", type: "int", value: i })),
  ...Array.from({ length: 40 }, (_, i): ConfigField => ({ path: ["more", `flag-${i}`], section: "More", type: "bool", value: false })),
])
const values = ref<Record<string, unknown>>({})
const log = ref<string[]>([])
</script>

<template>
  <div class="w-[44rem] max-w-full p-6">
    <LpConfigForm
      v-model:values="values"
      :fields="fields"
      @change="(path, value) => log.push(`change ${JSON.stringify(path)} ${JSON.stringify(value)}`)"
      @reset="(path) => log.push(`reset ${JSON.stringify(path)}`)"
    />
    <pre data-testid="values">{{ JSON.stringify(values) }}</pre>
    <pre data-testid="log">{{ log.join("\n") }}</pre>
  </div>
</template>
