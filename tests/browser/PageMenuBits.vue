<script setup lang="ts">
import { ref } from "vue"
import { LpAppShell, LpContextMenu, LpInput, LpPageMenu, provideLpConfig, type NativeMenuPolicy } from "../../src"

const params = new URLSearchParams(location.search)
const policy = (params.get("policy") ?? "off") as NativeMenuPolicy
if (params.get("via") === "config") provideLpConfig({ nativeMenu: policy })

const said = ref("")
const kit = ref("Kit field")
const own = [{ label: "Own action", onSelect: () => (said.value = "own") }]
const other = [{ label: "Other action", onSelect: () => (said.value = "other") }]
const extras = [{ label: "Open palette", shortcut: "Ctrl+K", onSelect: () => (said.value = "palette") }]
const pic = "data:image/svg+xml;utf8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="teal"/></svg>')
</script>

<template>
  <LpAppShell v-if="params.get('via') === 'shell'" :items="[{ id: 'home', label: 'Home' }]" :native-menu="policy" :page-menu-items="extras">
    <p id="plain">Plain words in a shell.</p>
  </LpAppShell>
  <main v-else class="flex flex-col gap-4 p-6">
    <LpPageMenu :policy="params.get('via') === 'config' ? undefined : policy" :items="extras" :link="() => 'https://example.test/page'" />
    <p id="plain">Plain words nobody gave a menu.</p>
    <div id="empty" class="h-24 rounded border" />
    <input id="raw" aria-label="Raw" class="border" value="Raw text" />
    <LpInput id="kit" v-model="kit" aria-label="Kit" />
    <a id="link" href="#elsewhere">A plain link</a>
    <img id="pic" :src="pic" alt="Teal square" width="40" height="40" />
    <LpContextMenu :items="own"><div id="own" class="rounded border p-3">Has its own menu</div></LpContextMenu>
    <LpContextMenu :items="other"><div id="other" class="rounded border p-3">Has another menu</div></LpContextMenu>
    <div id="native" data-lp-native-menu class="rounded border p-3">Keeps the browser's menu</div>
    <output id="said">{{ said }}</output>
  </main>
</template>
