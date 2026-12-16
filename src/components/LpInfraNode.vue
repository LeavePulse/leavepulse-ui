<script setup lang="ts">
/**
 * Custom Vue Flow node for LpTopologyCanvas: an infra host/service card on kit
 * tokens. Not used directly by consumers — LpTopologyCanvas registers it as the
 * `infra` node type. Exported so apps can override the renderer if needed.
 *
 * Styled with Tailwind utilities (no scoped <style>) so the consumer's
 * `@source` over the kit emits these classes — scoped CSS in a published
 * component doesn't reach apps that only import the kit's token css.
 */
import { Handle, Position, type NodeProps } from "@vue-flow/core"
import { computed } from "vue"
import { useUi, type UiOverrides } from "../composables/useUi"
import LpActionFan, { type ActionFanItem } from "./LpActionFan.vue"
import LpBadge from "./LpBadge.vue"
import LpStatus from "./LpStatus.vue"
import { TONE_COLOR } from "./meter"
import { STATUS_LOOK, type StatusKind } from "./status"

/** The infra node's parts, for its `ui` prop, `lpConfig({ ui: { infraNode } })` and `[data-part]` CSS. */
export type InfraNodePart = "root" | "handle" | "bar" | "body" | "icon" | "name" | "role" | "overlay" | "badges" | "badge"

export interface InfraNodeData {
  name: string
  /** Role key: selects the colour/glyph, and shown as-is unless `roleLabel`. */
  role: string
  /**
   * What to print for the role. The key itself ("host", "proxy") is an API
   * value, not a word for an operator to read in their own language.
   */
  roleLabel?: string
  overlay?: string
  /** Up or down. Superseded by `status` when that is set. */
  online?: boolean
  /**
   * The node's state in the kit's status words, for a fleet that knows more
   * than up and down: a box that serves but takes no instruction, one merely
   * unreachable, one starting. Drawn with LpStatus's light and tone; only
   * `down` and `offline` take the dashed, faded frame of a lost machine.
   */
  status?: StatusKind
  kind?: string
  project?: string
  /** Control-plane firewall rule count on this host (badge when > 0). */
  firewallCount?: number
  /** Service count on this host (badge when defined — services toggle on). */
  serviceCount?: number
  /**
   * How old this node's readings are, human-readable ("28d"). An unreachable
   * machine keeps serving its last snapshot, which reads as current unless the
   * card says otherwise — so when set, the counts below are struck through and
   * the age is shown in their place.
   */
  staleFor?: string
  /** Fade the node back (search miss / not part of the focused node's graph). */
  dimmed?: boolean
  /**
   * Wording for this node's badges. Carried in `data` because that is what
   * LpTopologyCanvas forwards to the node renderer; a component prop would
   * never reach it.
   */
  labels?: InfraNodeLabels
  /**
   * The node's own actions (start, stop, console, settings), fanned out of its
   * top-right corner on hover or focus (LpActionFan).
   */
  actions?: ActionFanItem[]
}

/**
 * Wording for the badges, so the node speaks the app's language.
 *
 * The kit ships English defaults; a localised app passes its own. `{n}` is the
 * count, `{age}` the value of `staleFor`.
 */
export interface InfraNodeLabels {
  /** Tooltip on the firewall badge. Default: "{n} firewall rule(s)". */
  firewallRules?: string
  /** Tooltip on the service badge. Default: "{n} service(s)". */
  services?: string
  /** Tooltip on the service badge when readings are stale. */
  servicesStale?: string
  /** Tooltip on the staleness badge. */
  noContact?: string
  /** Suffix after the age, e.g. "old" in "4m old". */
  old?: string
}

// Vue Flow hands a custom node all of NodeProps. Declared, they stop falling
// through onto the node's root as attributes (position="[object Object]").
const props = defineProps<Omit<NodeProps<InfraNodeData>, "selected"> & {
  selected?: boolean
  /** Extra/overriding role styles, merged over the defaults below. */
  roles?: Record<string, InfraRoleStyle>
  /** The node's actions, when it is rendered outside a canvas; `data.actions` otherwise. */
  actions?: ActionFanItem[]
  /**
   * Classes for the node's parts: root (the card), handle (the edge ports),
   * bar (the role stripe on top), body, icon (the role glyph), name, role
   * (the role label), overlay (the network name), badges (the row of chips),
   * badge (one chip).
   */
  ui?: UiOverrides<InfraNodePart>
}>()
const ui = useUi<InfraNodePart>(
  "infraNode",
  () => ({
    root: "relative w-[168px] rounded-card border bg-surface-raised shadow-panel transition-[border-color,box-shadow,opacity] duration-medium ease-[var(--ease-emphasized)]",
    handle: "!size-2 !border-2 !border-[var(--accent)] !bg-surface",
    bar: "h-[3px] rounded-t-[calc(var(--radius-card)-1px)] transition-[background-color] duration-medium ease-[var(--ease-emphasized)]",
    body: "px-[11px] pb-2.5 pt-[9px]",
    icon: "text-[13px] text-[var(--accent)]",
    name: "flex-1 truncate text-[13px] font-semibold text-ink",
    role: "text-[10px] font-semibold uppercase tracking-wide text-[var(--accent)]",
    overlay: "font-mono text-[10px] text-muted",
    badges: "mt-1.5 flex items-center gap-1.5",
    badge: "text-[9px]",
  }),
  () => props.ui,
)
const fanActions = computed(() => props.actions ?? props.data.actions ?? [])

/** Fill `{n}` / `{age}` in a label template. */
function fill(tpl: string, vars: Record<string, string | number>): string {
  return tpl.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""))
}

const text = computed(() => ({
  firewallRules: props.data.labels?.firewallRules ?? "{n} firewall rule(s)",
  services: props.data.labels?.services ?? "{n} service(s)",
  servicesStale:
    props.data.labels?.servicesStale ?? "{n} service(s) as of {age} ago - not current",
  noContact:
    props.data.labels?.noContact ?? "No contact for {age} - everything shown here is that old",
  old: props.data.labels?.old ?? "old",
}))

/*
 * Role → look. Colours are token references, never literals, so a theme (or a
 * consumer) restyles the graph without forking this component; the glyph keeps
 * the encoding readable without colour. `roles` overrides or extends the table
 * for a fleet whose vocabulary differs — anything unmapped stays neutral rather
 * than silently borrowing another role's meaning.
 */
export interface InfraRoleStyle {
  /** CSS colour — normally a var() reference, e.g. var(--color-node-edge). */
  color: string
  icon: string
}
const DEFAULT_ROLES: Record<string, InfraRoleStyle> = {
  compute: { color: "var(--color-node-compute)", icon: "▣" },
  host: { color: "var(--color-node-compute)", icon: "▣" },
  worker: { color: "var(--color-node-compute)", icon: "◱" },
  hypervisor: { color: "var(--color-node-compute)", icon: "▦" },
  game: { color: "var(--color-node-compute)", icon: "◈" },
  storage: { color: "var(--color-node-transit)", icon: "▤" },
  database: { color: "var(--color-node-transit)", icon: "▤" },
  router: { color: "var(--color-node-transit)", icon: "⇄" },
  proxy: { color: "var(--color-node-transit)", icon: "⇅" },
  edge: { color: "var(--color-node-edge)", icon: "☁" },
  public: { color: "var(--color-node-edge)", icon: "◉" },
}
const UNKNOWN_ROLE: InfraRoleStyle = { color: "var(--color-node-unknown)", icon: "●" }

const role = computed<InfraRoleStyle>(
  () => ({ ...DEFAULT_ROLES, ...(props.roles ?? {}) })[props.data.role] ?? UNKNOWN_ROLE,
)
const accent = computed(() => role.value.color)
const icon = computed(() => role.value.icon)
// A tinted edge rather than a grey one: with only the top stripe carrying the
// role, a canvas of cards read as one undifferentiated grid.
const accentLine = computed(
  () => `color-mix(in srgb, ${accent.value} 35%, var(--color-line))`,
)

/** `status` when given, else the old up/down flag read as a status. */
const state = computed<StatusKind | undefined>(
  () => props.data.status ?? (props.data.online === undefined ? undefined : props.data.online ? "online" : "down"),
)
/** A state other than healthy takes the frame and the role bar in its own tone. */
const troubled = computed(() => state.value !== undefined && state.value !== "online")
/** No contact at all: dashed and faded, the way a lost machine has always looked. */
const lost = computed(() => state.value === "down" || state.value === "offline")
const stateColor = computed(() =>
  state.value ? `color-mix(in srgb, ${TONE_COLOR[STATUS_LOOK[state.value].tone]} 50%, transparent)` : undefined,
)
// Template notes (here, not as HTML comments at the template's root: in dev
// those make the root a fragment, so a parent's ref $el is a text node):
// An offline host is drawn offline, not merely faded.
//
// Opacity alone was the only signal the frame carried, and at 0.5 on a dark
// canvas it is nearly invisible: a machine that had not reported for minutes
// sat in a role-coloured frame that read as healthy, contradicted only by a
// 7px dot. Offline now takes the frame and the role bar as well, so the three
// signals on a node agree instead of arguing.
</script>

<template>
  <div
    data-lp-infra-node
    data-part="root"
    :class="[
      ui.root,
      selected ? 'border-[var(--accent)]' : troubled ? 'border-[var(--state-line)]' : 'border-[var(--accent-line)]',
      !selected && lost ? 'border-dashed' : '',
    ]"
    :style="{
      '--accent': accent,
      '--accent-line': accentLine,
      '--state-line': stateColor,
      opacity: data.dimmed ? 0.3 : lost ? 0.75 : 1,
      ...(selected
        ? { boxShadow: '0 0 0 2px color-mix(in srgb, var(--accent) 40%, transparent), var(--shadow-panel)' }
        : {}),
    }"
  >
    <Handle
      type="target"
      :position="Position.Left"
      :class="ui.handle"
      data-part="handle"
    />
    <Handle
      type="source"
      :position="Position.Right"
      :class="ui.handle"
      data-part="handle"
    />

    <!-- The role bar reads as "this node is alive and is a proxy"; on a host
         in trouble it must not keep asserting the first half. -->
    <!-- Rounded to the card's inner curve rather than clipped by the card:
         the card cannot clip, or the action fan could not leave its corner. -->
    <div
      :class="[ui.bar, troubled ? 'bg-[var(--state-line)]' : 'bg-[var(--accent)]']"
      data-part="bar"
    />
    <div :class="ui.body" data-part="body">
      <div class="flex items-center gap-[7px]">
        <span :class="ui.icon" data-part="icon">{{ icon }}</span>
        <span :class="ui.name" data-part="name">{{ data.name }}</span>
        <!-- The kit's status light, with LpStatus's own tone and pulse for each state. -->
        <LpStatus v-if="state" :state="state" hide-label />
      </div>
      <div class="mt-1.5 flex items-center justify-between">
        <span :class="ui.role" data-part="role">
          {{ data.roleLabel ?? data.role }}
        </span>
        <span v-if="data.overlay" :class="ui.overlay" data-part="overlay">{{ data.overlay }}</span>
      </div>
      <div
        v-if="data.firewallCount || data.serviceCount !== undefined || data.staleFor"
        :class="ui.badges"
        data-part="badges"
      >
        <!-- LpBadge's small chip, with the card's own 9px type: at the badge's
             11px three of them (a firewall count, a service count, an age)
             overflow a 168px card. -->
        <LpBadge
          v-if="data.firewallCount"
          tone="danger"
          size="sm"
          :class="ui.badge"
          data-part="badge"
          :title="fill(text.firewallRules, { n: data.firewallCount! })"
        >
          ⛨ {{ data.firewallCount }}
        </LpBadge>
        <LpBadge
          v-if="data.serviceCount !== undefined"
          size="sm"
          :class="[ui.badge, 'text-muted']"
          data-part="badge"
          :title="
            data.staleFor
              ? fill(text.servicesStale, { n: data.serviceCount!, age: data.staleFor })
              : fill(text.services, { n: data.serviceCount! })
          "
        >
          <span :class="data.staleFor ? 'line-through decoration-danger/70' : ''">◇ {{ data.serviceCount }}</span>
        </LpBadge>
        <LpBadge
          v-if="data.staleFor"
          tone="danger"
          size="sm"
          :class="ui.badge"
          data-part="badge"
          :title="fill(text.noContact, { age: data.staleFor })"
        >
          ⚠ {{ data.staleFor }} {{ text.old }}
        </LpBadge>
      </div>
    </div>
    <!-- The host is the canvas's node wrapper when there is one: it is what takes focus. -->
    <LpActionFan v-if="fanActions.length" :actions="fanActions" host=".vue-flow__node" />
  </div>
</template>
