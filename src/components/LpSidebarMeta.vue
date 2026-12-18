<script lang="ts">
/** The meta row's parts, for its `ui` prop, `lpConfig({ ui: { sidebarMeta } })` and `[data-part]` CSS. */
export type SidebarMetaPart = "root" | "version" | "update" | "help"
</script>

<script setup lang="ts">
/*
 * The small print at the foot of a sidebar: the version, "Update ready" while
 * a new build waits, and a way to help. For an app without accounts, or under
 * LpSidebarAccount for one that wants the version in sight rather than in the
 * account menu.
 *
 *   <template #footer>
 *     <LpSidebarMeta version="2.4.1" :update="update" help="https://help.example.com" />
 *   </template>
 *
 * `update` is what `useAppUpdate` returns: the chip appears while a build
 * waits and restarts into it when pressed, which `useAppUpdate` would
 * otherwise do on its own at the next safe moment. `help` is a link (an app
 * path goes through the router, a web address opens in a new tab), or bind
 * `help` as an event for a help panel of the app's own.
 *
 * In the icon rail the row stands up: the restart and help as icons, the
 * version in their tooltips.
 */
import { computed } from "vue"
import type { AppUpdate } from "../composables/useAppUpdate"
import { useLabels, useLinkComponent } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import LpCollapse from "./LpCollapse.vue"
import LpIcon from "./LpIcon.vue"
import LpTooltip from "./LpTooltip.vue"
import { isInternalHref, resolveLink, type LinkTarget } from "./link"
import { SIDEBAR_META_LABELS, useSidebarScope, type SidebarMetaLabels } from "./sidebar"

defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    /** The app's version ("2.4.1"), as written. */
    version?: string
    /** `useAppUpdate()`'s result: "Update ready" shows while a build waits. */
    update?: AppUpdate
    /** Where help is: an app path or route (through the router), or a web address (a new tab). */
    help?: LinkTarget
    /** Icons standing in a column, the version in their tooltips. Unset, it follows the sidebar it is in. */
    compact?: boolean
    labels?: Partial<SidebarMetaLabels>
    /** Classes for the parts: root (the row), version, update (the chip), help (the button). */
    ui?: UiOverrides<SidebarMetaPart>
    /** Listening to `help` makes Help a button that runs it (a prop, so the row can tell someone listens). */
    onHelp?: () => void
  }>(),
  { compact: undefined },
)

const text = useLabels<SidebarMetaLabels>("sidebarMeta", SIDEBAR_META_LABELS, () => props.labels)
const scope = useSidebarScope(() => props.compact)
const compact = computed(() => scope.compact())
const pending = computed(() => !!props.update?.pending.value)
const versionText = computed(() => (props.version ? text.value.version.replace("{version}", props.version) : ""))

const linkComponent = useLinkComponent()
const helpLink = computed(() => {
  if (props.onHelp || props.help == null) return null
  const external = typeof props.help === "string" && !isInternalHref(props.help)
  const link = resolveLink(linkComponent.value, external ? { href: props.help as string } : { to: props.help })
  return link && { is: link.is, props: { ...link.props, ...(external ? { target: "_blank", rel: "noopener noreferrer" } : {}) } }
})
const hasHelp = computed(() => !!props.onHelp || !!helpLink.value)
const helpAs = computed(() => helpLink.value ?? { is: "button", props: { type: "button" } })
const helpTip = computed(() => [text.value.help, versionText.value].filter(Boolean).join(" · "))

const ICON = "lp-tap grid size-8 shrink-0 place-items-center rounded-control outline-none transition-colors duration-(--duration-fast) focus-visible:ring-2 focus-visible:ring-ring"

const ui = useUi<SidebarMetaPart>(
  "sidebarMeta",
  () => ({
    root: compact.value ? "flex flex-col items-center gap-1" : "flex min-w-0 items-center gap-2 ps-2 text-xs text-muted",
    version: "min-w-0 truncate tabular-nums",
    update: compact.value
      ? `${ICON} bg-brand-soft text-brand hover:bg-brand/20`
      : "lp-tap inline-flex h-6 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-pill bg-brand-soft px-2 text-xs font-medium text-brand outline-none transition-colors duration-(--duration-fast) hover:bg-brand/20 focus-visible:ring-2 focus-visible:ring-ring",
    help: `${ICON} text-muted hover:bg-ink/[0.05] hover:text-ink ${compact.value ? "" : "ms-auto"}`,
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)

// Template note (here, not at the template's root, where a comment makes the
// root a fragment in dev): the two shapes trade places with a fade while the
// rail eases its width; a row of words has no narrow form, so the narrow one
// is its own.

function restart() {
  props.update?.reloadNow()
}
</script>

<template>
  <Transition
    mode="out-in"
    enter-active-class="animate-[fade-in_var(--duration-fast)_var(--ease-emphasized)] motion-reduce:animate-none"
    leave-active-class="animate-[fade-out_var(--duration-fast)_var(--ease-emphasized)] motion-reduce:animate-none"
  >
    <div v-if="compact" key="compact" v-bind="rest" :class="rootClass" data-lp-sidebar-meta data-compact data-part="root">
      <LpTooltip v-if="pending" :content="[text.restart, versionText].filter(Boolean).join(' · ')" label side="right">
        <button type="button" :class="ui.update" data-part="update" @click="restart">
          <LpIcon name="lucide:refresh-cw" :size="15" />
        </button>
      </LpTooltip>
      <LpTooltip v-if="hasHelp" :content="helpTip" label side="right">
        <component :is="helpAs.is" v-bind="helpAs.props" :class="ui.help" data-part="help" @click="onHelp?.()">
          <LpIcon name="lucide:circle-help" :size="16" />
        </component>
      </LpTooltip>
      <span v-if="!pending && !hasHelp && version" :class="[ui.version, 'max-w-full text-[10px] text-muted']" data-part="version">{{ version }}</span>
    </div>
    <div v-else key="row" v-bind="rest" :class="rootClass" data-lp-sidebar-meta data-part="root">
      <span v-if="version" :class="ui.version" :title="versionText" data-part="version">{{ version }}</span>
      <LpCollapse :open="pending" axis="width" class="flex shrink-0">
        <LpTooltip :content="text.restart">
          <button type="button" :class="ui.update" data-part="update" @click="restart">
            <span class="size-1.5 rounded-full bg-current" aria-hidden="true" />
            {{ text.update }}
          </button>
        </LpTooltip>
      </LpCollapse>
      <LpTooltip v-if="hasHelp" :content="text.help" label>
        <component :is="helpAs.is" v-bind="helpAs.props" :class="ui.help" data-part="help" @click="onHelp?.()">
          <LpIcon name="lucide:circle-help" :size="16" />
        </component>
      </LpTooltip>
    </div>
  </Transition>
</template>
