<script setup lang="ts">
import { computed, onMounted, ref } from "vue"
import { LpButton, LpContextMenu, LpTopologyCanvas } from "../../src"
import type { TopologyEdge, TopologyLane, TopologyNode, TopologySnapshot } from "../../src"
import "../../src/canvas.css"

const params = new URLSearchParams(location.search)
const mode = params.get("mode") ?? ""

const card = (id: string, x: number, y: number, region: string): TopologyNode => ({
  id,
  position: { x, y },
  data: { name: `Host ${id}`, role: "host" },
  meta: { region },
})
const nodes: TopologyNode[] = [
  card("a", 0, 0, "eu"),
  card("b", 320, 0, "eu"),
  card("c", 640, 0, "us"),
  card("d", 320, 240, "us"),
]
const edges: TopologyEdge[] = [
  { id: "ab", source: "a", target: "b", kind: "wg", rtt: 12, loss: 0.5 },
  { id: "bc", source: "b", target: "c", kind: "depends_on" },
  { id: "bd", source: "b", target: "d", kind: "wg" },
]
const frameNodes: TopologyNode[] = [
  { id: "host", type: "group", position: { x: 0, y: 0 }, width: 100, height: 60, label: "Host", data: { name: "Host", role: "host" } },
  { id: "svc", type: "service", parent: "host", position: { x: 300, y: 200 }, data: { name: "Api" } },
  { id: "other", position: { x: 700, y: 0 }, data: { name: "Other", role: "host" } },
]
const frameEdges: TopologyEdge[] = [{ id: "s", source: "svc", target: "other", kind: "wg" }]
const statusNodes: TopologyNode[] = [
  { id: "ok", position: { x: 0, y: 0 }, data: { name: "Healthy", role: "host", status: "online" } },
  { id: "unmanaged", position: { x: 260, y: 0 }, data: { name: "Unmanaged", role: "host", status: "degraded" } },
  { id: "gone", position: { x: 520, y: 0 }, data: { name: "Gone", role: "host", status: "down" } },
  { id: "legacy", position: { x: 780, y: 0 }, data: { name: "Legacy", role: "host", online: false } },
]
const ran = (id: string) => () => note({ ran: id })
const fanActions = [
  { id: "start", label: "Start", icon: "lucide:play", onSelect: ran("start") },
  { id: "console", label: "Console", icon: "lucide:terminal", onSelect: ran("console") },
  { id: "stop", label: "Stop", icon: "lucide:square", danger: true, onSelect: ran("stop") },
]
const actionNodes: TopologyNode[] = [
  { id: "ok", position: { x: 200, y: 200 }, data: { name: "Healthy", role: "host", status: "online", actions: fanActions } },
  { id: "plain", position: { x: 600, y: 200 }, data: { name: "Plain", role: "host" } },
]
const routeNodes: TopologyNode[] = [card("a", 0, 0, "eu"), card("b", 320, 0, "eu"), card("c", 640, 0, "eu")]
const routeEdges: TopologyEdge[] = [
  { id: "ab", source: "a", target: "b", kind: "wg" },
  { id: "bc", source: "b", target: "c", kind: "wg" },
  { id: "ac", source: "a", target: "c", kind: "wireguard" },
]
const bunchEdges: TopologyEdge[] = [
  { id: "w1", source: "a", target: "b", kind: "wireguard" },
  { id: "w2", source: "a", target: "b", kind: "wireguard" },
  { id: "w3", source: "a", target: "b", kind: "cloudflared" },
]
const lanes: TopologyLane[] = [{ id: "all", label: "Project", x: -40, y: -60, width: 1300, height: 420 }]

const shownNodes = ref(nodes)
const shownEdges = computed(() => edges.filter((e) => shownNodes.value.some((n) => n.id === e.source) && shownNodes.value.some((n) => n.id === e.target)))
const picked = ref<string | null>(null)
const query = ref(mode === "query" ? "12 ms" : "")
const wrappedItems = ref<{ label: string; onSelect: () => void }[]>([])
const target = (id: string) => {
  wrappedItems.value = [{ label: `Act on ${id}`, onSelect: () => note({ acted: id }) }]
}
const graphNodes = computed(() =>
  mode === "actions" ? actionNodes : mode === "frame" ? frameNodes : mode === "status" || mode === "phone" ? statusNodes : mode === "route" ? routeNodes : shownNodes.value,
)
const graphEdges = computed(() =>
  mode === "frame" ? frameEdges : mode === "status" || mode === "phone" || mode === "actions" ? [] : mode === "route" ? routeEdges : mode === "bunch" ? bunchEdges : shownEdges.value,
)
const earlier: TopologySnapshot = { label: "Monday", nodes: nodes.slice(0, 2), edges: edges.slice(0, 1) }
const history: TopologySnapshot[] = [earlier, { label: "Tuesday", nodes, edges }]

const canvas = ref<InstanceType<typeof LpTopologyCanvas> | null>(null)
const log = ref<string[]>([])
const note = (entry: unknown) => log.value.push(JSON.stringify(entry))
onMounted(() => ((window as unknown as { canvas: unknown }).canvas = canvas.value))
</script>

<template>
  <div v-if="mode === 'neighbors'" class="flex gap-2">
    <LpButton size="sm" data-test="clear" @click="canvas?.clearHighlight()">Clear</LpButton>
    <LpButton size="sm" data-test="drop-a" @click="shownNodes = nodes.filter((n) => n.id !== 'a')">Drop a</LpButton>
    <span data-test-picked>{{ picked ?? "none" }}</span>
  </div>
  <main :style="mode === 'phone' ? 'height: 520px; width: 300px' : 'height: 640px; width: 1100px'">
    <LpContextMenu v-if="mode === 'wrapped'" :items="wrappedItems" always>
      <div class="h-full w-full">
        <LpTopologyCanvas
          :nodes="nodes"
          :edges="edges"
          @node-contextmenu="(e) => target(e.id)"
          @edge-contextmenu="(e) => target(e.id)"
        />
      </div>
    </LpContextMenu>
    <LpTopologyCanvas
      v-else
      ref="canvas"
      v-model:picked="picked"
      v-model:query="query"
      :nodes="graphNodes"
      :edges="graphEdges"
      :lanes="mode === 'lane' ? lanes : undefined"
      :edge-type="mode === 'route' ? 'waypoints' : undefined"
      :auto-size-groups="mode === 'frame'"
      :detail="mode === 'simple' ? 'simple' : mode === 'overview' ? 'overview' : 'full'"
      :group-by="mode === 'overview' || mode === 'group' ? 'region' : undefined"
      :highlight-neighbors="mode === 'neighbors'"
      :path="mode === 'path' ? ['a', 'c'] : undefined"
      :search="mode === 'search' || mode === 'query'"
      :keyboard-nav="mode === 'keys'"
      :edge-filter="mode === 'filter' ? (e) => e.kind !== 'depends_on' : undefined"
      :compare-to="mode === 'diff' ? earlier : undefined"
      :timeline="mode === 'timeline' ? history : undefined"
      :selectable="mode === 'select'"
      :min-zoom="mode === 'phone' ? 0.05 : undefined"
      :minimap="mode !== 'phone'"
      :legend="mode !== 'phone'"
      :selection-actions="mode === 'select' ? [{ id: 'restart', label: 'Restart', icon: 'lucide:rotate-ccw' }] : undefined"
      @path-change="note"
      @selection-action="note"
      @node-activate="(id) => note({ activated: id })"
      @node-select="(id) => note({ selected: id })"
      @update:nodes="(value) => note({ laidOut: value.length })"
      v-on="mode === 'lane' ? { 'edge-contextmenu': (e: { id: string }) => note({ edgeMenu: e.id }) } : {}"
    />
  </main>
  <output data-test-log>{{ log.join("\n") }}</output>
</template>
