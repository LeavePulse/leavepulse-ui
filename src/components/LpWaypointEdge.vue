<script lang="ts">
/** The waypoint edge's parts, for its `ui` prop, `lpConfig({ ui: { waypointEdge } })` and `[data-part]` CSS. */
export type WaypointEdgePart = "path"

export interface WaypointEdgeData {
  /** Points the edge curves through, in canvas coordinates. */
  waypoints?: { x: number; y: number }[]
}
</script>

<script setup lang="ts">
/**
 * An edge that curves THROUGH a list of waypoints.
 *
 * The built-in shapes each fail one way in a layered graph: a bezier bulges off
 * the line between its ends and cuts through whatever stands between the
 * columns, and orthogonal routing clears the cards but draws the graph as a
 * grid of right angles. Given the gaps a layout already knows about, a curve
 * threaded through them is both — clear of the cards and still a curve.
 *
 * Waypoints ride on the edge's `data.waypoints`; with none, the edge takes the
 * shape its `type` names (bezier, smoothstep, step, straight, simplebezier), so
 * it can stand in for every edge of a graph. Its label sits where the canvas's
 * label board puts it, clear of the other labels, or in the middle of the line.
 */
import {
  BaseEdge,
  getBezierPath,
  getSimpleBezierPath,
  getSmoothStepPath,
  getStraightPath,
  Position,
  type EdgeProps,
} from "@vue-flow/core"
import { computed, onBeforeUnmount, watchEffect } from "vue"
import { useUi, type UiOverrides } from "../composables/useUi"
import { labelSpots, pathPolyline, pointsAlong } from "./topologyGraph"
import { labelSize, useLabelBoard } from "./topologyLabels"

// Vue Flow hands a custom edge all of EdgeProps. Declared, they stop falling
// through onto the edge's root as attributes and warning in dev.
const props = withDefaults(defineProps<
  Partial<Omit<EdgeProps<WaypointEdgeData | undefined>, "id" | "sourceX" | "sourceY" | "targetX" | "targetY">> & {
    id: string
    sourceX: number
    sourceY: number
    targetX: number
    targetY: number
    /** Classes for the edge's parts: path (the drawn line). */
    ui?: UiOverrides<WaypointEdgePart>
  }
>(), { labelShowBg: true })
const ui = useUi<WaypointEdgePart>("waypointEdge", () => ({ path: "" }), () => props.ui)

/*
 * Catmull-Rom through the points, converted to cubic beziers — the standard way
 * to get a curve that actually passes through its control points rather than
 * being pulled towards them. Tension 0.5 keeps it taut enough not to loop back
 * on itself between closely spaced waypoints.
 */
function splineThrough(points: { x: number; y: number }[]): string {
  if (points.length < 2) return ""
  const p = [points[0]!, ...points, points[points.length - 1]!]
  let d = `M${points[0]!.x},${points[0]!.y}`
  for (let i = 1; i < p.length - 2; i++) {
    const p0 = p[i - 1]!
    const p1 = p[i]!
    const p2 = p[i + 1]!
    const p3 = p[i + 2]!
    const c1x = p1.x + (p2.x - p0.x) / 6
    const c1y = p1.y + (p2.y - p0.y) / 6
    const c2x = p2.x - (p3.x - p1.x) / 6
    const c2y = p2.y - (p3.y - p1.y) / 6
    d += ` C${c1x},${c1y} ${c2x},${c2y} ${p2.x},${p2.y}`
  }
  return d
}

const path = computed(() => {
  const via = props.data?.waypoints ?? []
  if (via.length) {
    return splineThrough([{ x: props.sourceX, y: props.sourceY }, ...via, { x: props.targetX, y: props.targetY }])
  }
  const ends = {
    sourceX: props.sourceX,
    sourceY: props.sourceY,
    targetX: props.targetX,
    targetY: props.targetY,
    sourcePosition: props.sourcePosition ?? Position.Right,
    targetPosition: props.targetPosition ?? Position.Left,
  }
  if (props.type === "straight") return getStraightPath(ends)[0]
  if (props.type === "smoothstep") return getSmoothStepPath(ends)[0]
  if (props.type === "step") return getSmoothStepPath({ ...ends, borderRadius: 0 })[0]
  if (props.type === "simplebezier") return getSimpleBezierPath(ends)[0]
  return getBezierPath({ ...ends, curvature: props.curvature })[0]
})

const text = computed(() => (typeof props.label === "string" && props.label ? props.label : null))
const line = computed(() => pathPolyline(path.value))
const board = useLabelBoard()

watchEffect(() => {
  if (!board) return
  if (!text.value) return board.drop(props.id)
  const size = labelSize(text.value)
  board.set({ id: props.id, candidates: labelSpots(line.value, size.height), ...size })
})
onBeforeUnmount(() => board?.drop(props.id))

const labelAt = computed(() => {
  if (props.label == null || props.label === "") return null
  return board?.spot(props.id) ?? pointsAlong(line.value, [0.5])[0] ?? { x: props.sourceX, y: props.sourceY }
})
</script>

<template>
  <BaseEdge
    :id="id"
    :path="path"
    :marker-start="markerStart"
    :marker-end="markerEnd"
    :style="style"
    :interaction-width="interactionWidth"
    :label="labelAt ? label : undefined"
    :label-x="labelAt?.x"
    :label-y="labelAt?.y"
    :label-style="labelStyle"
    :label-show-bg="labelShowBg"
    :label-bg-style="labelBgStyle"
    :label-bg-padding="labelBgPadding"
    :label-bg-border-radius="labelBgBorderRadius"
    :class="ui.path || undefined"
    data-lp-waypoint-edge
    data-part="path"
  />
</template>
