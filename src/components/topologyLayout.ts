/*
 * The layered layout behind LpTopologyCanvas's autoLayout, apart from the rest
 * of the graph logic: the canvas loads it the first time it lays a graph out.
 */
import { DEFAULT_NODE_HEIGHT, DEFAULT_NODE_WIDTH, topLevelOf, type GraphEdge, type GraphNode, type GraphPoint } from "./topologyGraph"

export interface LayoutOptions {
  /** Which way the layers run. Default "LR": columns, left to right. */
  direction?: "LR" | "TB"
  /** Space between layers. */
  layerGap?: number
  /** Space between nodes of one layer. */
  nodeGap?: number
  /** Size of a node that carries none. */
  nodeWidth?: number
  nodeHeight?: number
  /** Lay each group out on its own, one band after another. */
  groupOf?: (node: GraphNode) => string | undefined
  /** Space between group bands. */
  groupGap?: number
}

const DEFAULT_LAYER_GAP = 96
const DEFAULT_NODE_GAP = 32
const DEFAULT_GROUP_GAP = 72
/* Down and up again twice settles a small graph's crossings; more buys little. */
const ORDER_SWEEPS = 4

/** Links between distinct top-level nodes, each pair once, with cycles broken. */
function acyclicLinks(ids: readonly string[], links: readonly [string, string][]): [string, string][] {
  const out = new Map(ids.map((id): [string, string[]] => [id, []]))
  for (const [a, b] of links) {
    const list = out.get(a)
    if (list && out.has(b) && a !== b && !list.includes(b)) list.push(b)
  }
  const state = new Map<string, "open" | "done">()
  const kept: [string, string][] = []
  // Walked with its own stack: a long chain must not exhaust the call stack.
  for (const root of ids) {
    if (state.has(root)) continue
    state.set(root, "open")
    const stack: { id: string; next: number }[] = [{ id: root, next: 0 }]
    while (stack.length) {
      const top = stack[stack.length - 1]!
      const target = out.get(top.id)![top.next++]
      if (target === undefined) {
        state.set(top.id, "done")
        stack.pop()
      } else if (state.get(target) !== "open") {
        kept.push([top.id, target])
        if (!state.has(target)) {
          state.set(target, "open")
          stack.push({ id: target, next: 0 })
        }
      }
    }
  }
  return kept
}

/** Each id's layer: one past the deepest node leading to it. */
function rankOf(ids: readonly string[], links: readonly [string, string][]): Map<string, number> {
  const rank = new Map(ids.map((id) => [id, 0]))
  const waiting = new Map(ids.map((id) => [id, 0]))
  const out = new Map(ids.map((id): [string, string[]] => [id, []]))
  for (const [a, b] of links) {
    out.get(a)!.push(b)
    waiting.set(b, waiting.get(b)! + 1)
  }
  const queue = ids.filter((id) => waiting.get(id) === 0)
  for (let head = 0; head < queue.length; head++) {
    const at = queue[head]!
    for (const next of out.get(at)!) {
      rank.set(next, Math.max(rank.get(next)!, rank.get(at)! + 1))
      waiting.set(next, waiting.get(next)! - 1)
      if (waiting.get(next) === 0) queue.push(next)
    }
  }
  return rank
}

/** Orders each layer by the mean place of its neighbours, to cut crossings. */
function orderLayers(layers: string[][], links: readonly [string, string][]): void {
  const around = new Map<string, string[]>()
  const add = (a: string, b: string) => around.set(a, [...(around.get(a) ?? []), b])
  for (const [a, b] of links) {
    add(a, b)
    add(b, a)
  }
  for (let sweep = 0; sweep < ORDER_SWEEPS; sweep++) {
    const down = sweep % 2 === 0
    const place = new Map(layers.flatMap((layer) => layer.map((id, i): [string, number] => [id, i])))
    for (let i = 0; i < layers.length; i++) {
      const at = down ? i : layers.length - 1 - i
      const weight = (id: string, fallback: number) => {
        const known = (around.get(id) ?? []).map((other) => place.get(other)!).filter((n) => n !== undefined)
        return known.length ? known.reduce((sum, n) => sum + n, 0) / known.length : fallback
      }
      const ranked = layers[at]!.map((id, index) => ({ id, index, weight: weight(id, index) }))
      ranked.sort((a, b) => a.weight - b.weight || a.index - b.index)
      layers[at] = ranked.map((entry) => entry.id)
      layers[at]!.forEach((id, index) => place.set(id, index))
    }
  }
}

export interface LayeredGraph {
  /** Where each top-level node goes. */
  positions: Map<string, GraphPoint>
  /**
   * For each edge that skips a layer: the points it should pass through, along
   * the gaps left free for it, so it goes around the nodes in between rather
   * than across them. Edges between neighbouring layers have none.
   */
  routes: Map<string, GraphPoint[]>
}

/* The room a long edge takes in each layer it passes. */
const ROUTE_LANE = 12
const ROUTE_MARK = "\u0000route:"

/*
 * A simple layered drawing: edges run one way across the layers, cycles broken
 * at their back edge. A node inside another keeps its place in it, so only
 * top-level nodes get a position; their children's edges count for them. An
 * edge that skips layers gets a slot of its own in each layer it passes, as a
 * node would, so the order of the layers makes room for it.
 */
export function layeredGraph(
  nodes: readonly GraphNode[],
  edges: readonly GraphEdge[],
  options: LayoutOptions = {},
): LayeredGraph {
  const vertical = options.direction === "TB"
  const layerGap = options.layerGap ?? DEFAULT_LAYER_GAP
  const nodeGap = options.nodeGap ?? DEFAULT_NODE_GAP
  const groupGap = options.groupGap ?? DEFAULT_GROUP_GAP
  const width = (node: GraphNode) => node.width ?? options.nodeWidth ?? DEFAULT_NODE_WIDTH
  const height = (node: GraphNode) => node.height ?? options.nodeHeight ?? DEFAULT_NODE_HEIGHT

  const top = topLevelOf(nodes)
  const byId = new Map(nodes.map((node) => [node.id, node]))
  const roots = nodes.filter((node) => top.get(node.id) === node.id)
  const links = edges.flatMap((edge): [string, string][] => {
    const a = top.get(edge.source)
    const b = top.get(edge.target)
    return a && b ? [[a, b]] : []
  })

  const bands = new Map<string, GraphNode[]>()
  for (const node of roots) {
    const key = options.groupOf?.(node) ?? ""
    const band = bands.get(key)
    if (band) band.push(node)
    else bands.set(key, [node])
  }

  const positions = new Map<string, GraphPoint>()
  const routes = new Map<string, GraphPoint[]>()
  let bandStart = 0
  for (const band of bands.values()) {
    const ids = band.map((node) => node.id)
    const inBand = new Set(ids)
    const acyclic = acyclicLinks(ids, links)
    const rank = rankOf(ids, acyclic)
    const layers: string[][] = []
    for (const id of ids) (layers[rank.get(id)!] ??= []).push(id)

    const ordering = [...acyclic]
    const passes = new Map<string, { slots: string[]; forward: boolean }>()
    const routed = new Map<string, string>()
    for (const edge of edges) {
      const a = top.get(edge.source)
      const b = top.get(edge.target)
      if (!a || !b || a === b || !inBand.has(a) || !inBand.has(b)) continue
      const from = rank.get(a)!
      const to = rank.get(b)!
      if (Math.abs(to - from) < 2) continue
      const pair = `${a}\u0000${b}`
      if (!passes.has(pair)) {
        const step = to > from ? 1 : -1
        const crossed: number[] = []
        for (let layer = from + step; layer !== to; layer += step) crossed.push(layer)
        const slots = crossed.map((layer) => `${ROUTE_MARK}${pair}\u0000${layer}`)
        crossed.forEach((layer, i) => layers[layer]!.push(slots[i]!))
        const chain = [a, ...slots, b]
        for (let i = 1; i < chain.length; i++) ordering.push([chain[i - 1]!, chain[i]!])
        passes.set(pair, { slots, forward: step > 0 })
      }
      routed.set(edge.id, pair)
    }
    orderLayers(layers, ordering)

    const isSlot = (id: string) => id.startsWith(ROUTE_MARK)
    const across = (id: string) => (isSlot(id) ? ROUTE_LANE : vertical ? width(byId.get(id)!) : height(byId.get(id)!))
    const along = (id: string) => (isSlot(id) ? 0 : vertical ? height(byId.get(id)!) : width(byId.get(id)!))
    const extent = (layer: string[]) => layer.reduce((sum, id) => sum + across(id) + nodeGap, -nodeGap)
    const bandSize = Math.max(...layers.map(extent))
    const slotAt = new Map<string, { cross: number; main: number; depth: number }>()
    let main = 0
    for (const layer of layers) {
      const depth = Math.max(...layer.map(along))
      let cross = bandStart + (bandSize - extent(layer)) / 2
      for (const id of layer) {
        if (isSlot(id)) slotAt.set(id, { cross: cross + ROUTE_LANE / 2, main, depth })
        else positions.set(id, vertical ? { x: cross, y: main } : { x: main, y: cross })
        cross += across(id) + nodeGap
      }
      main += depth + layerGap
    }

    const point = (m: number, c: number): GraphPoint => (vertical ? { x: c, y: m } : { x: m, y: c })
    for (const [id, pair] of routed) {
      const { slots, forward } = passes.get(pair)!
      routes.set(
        id,
        slots.flatMap((slot) => {
          const { cross, main: start, depth } = slotAt.get(slot)!
          const ends = [point(start, cross), point(start + depth, cross)]
          return forward ? ends : ends.reverse()
        }),
      )
    }
    bandStart += bandSize + groupGap
  }
  return { positions, routes }
}

/** Where each top-level node goes in a layered drawing; `layeredGraph` adds the routes of long edges. */
export function layeredLayout(
  nodes: readonly GraphNode[],
  edges: readonly GraphEdge[],
  options: LayoutOptions = {},
): Map<string, GraphPoint> {
  return layeredGraph(nodes, edges, options).positions
}
