<script lang="ts">
/** The account block's parts, for its `ui` prop, `lpConfig({ ui: { sidebarAccount } })` and `[data-part]` CSS. */
export type SidebarAccountPart = "trigger" | "avatar" | "body" | "name" | "sub" | "chevron" | "version"

/** Wording of the account block. `{name}` is the account's name. */
export type SidebarAccountLabels = {
  menu: string
  signOut: string
}
</script>

<script setup lang="ts">
/*
 * Who is signed in, at the foot of the sidebar, and the menu that goes with
 * it: the avatar (or initials), the name and a line under it (a plan, "until
 * 12 May", an email), opening a menu of the app's own items followed by Help,
 * "Restart to update" while an update waits, and Sign out, with the version
 * at its foot.
 *
 *   <template #footer>
 *     <LpSidebarAccount name="Mira Kovač" sub="Plus · until 12 May" :items="accountItems"
 *       version="2.4.1" :update="update" help="https://help.example.com" @sign-out="signOut" />
 *   </template>
 *
 * `update` is the object `useAppUpdate` returns: the kit already knows when a
 * new build waits, so the menu offers the restart and the avatar carries a
 * dot, with nothing for the app to wire. Sign out shows when there is a
 * `sign-out` listener, Help when there is a `help` address or a `help`
 * listener.
 *
 * In the icon rail it is the avatar alone, centred where the rows' icons are,
 * the name in a tooltip and the menu opening to the side. The fold is the
 * rail's width easing; nothing is remounted.
 */
import { computed } from "vue"
import type { AppUpdate } from "../composables/useAppUpdate"
import { useLabels } from "../composables/useLpConfig"
import { useUi, type UiOverrides } from "../composables/useUi"
import LpAvatar from "./LpAvatar.vue"
import LpDropdownMenu, { type MenuItem } from "./LpDropdownMenu.vue"
import LpIcon from "./LpIcon.vue"
import LpTooltip from "./LpTooltip.vue"
import { joinMenus } from "./menuText"
import { SIDEBAR_META_LABELS, useSidebarScope, type SidebarMetaLabels } from "./sidebar"

const props = withDefaults(
  defineProps<{
    name: string
    /** The line under the name: a plan, "until 12 May", an email. */
    sub?: string
    /** The avatar's picture; without one, initials from `name` (or an identicon). */
    avatar?: string
    /** Draw an identicon while there is no picture (LpAvatar's `identicon`). */
    identicon?: boolean | string
    /** The app's own items, first in the menu: Account, Settings, Billing. */
    items?: MenuItem[]
    /** The app's version, written at the foot of the menu. */
    version?: string
    /** `useAppUpdate()`'s result: while an update waits, a dot on the avatar and "Restart to update" in the menu. */
    update?: AppUpdate
    /** The help centre's address, opened in a new tab from the menu. */
    help?: string
    /** Avatar only, the name in a tooltip. Unset, it follows the sidebar it is in. */
    compact?: boolean
    /** Classes for the parts: trigger (the button), avatar, body, name, sub, chevron, version (the line at the menu's foot). */
    ui?: UiOverrides<SidebarAccountPart>
    labels?: Partial<SidebarAccountLabels>
    /** The words shared with LpSidebarMeta: help, restart, version. */
    metaLabels?: Partial<SidebarMetaLabels>
    /** Listening to `sign-out` puts Sign out last in the menu (a prop, so the menu can tell someone listens). */
    onSignOut?: () => void
    /** Listening to `help` puts Help in the menu and runs it in place of opening `help`: a help panel of the app's own. */
    onHelp?: () => void
  }>(),
  { compact: undefined },
)

const text = useLabels<SidebarAccountLabels>("sidebarAccount", { menu: "Account: {name}", signOut: "Sign out" }, () => props.labels)
const meta = useLabels<SidebarMetaLabels>("sidebarMeta", SIDEBAR_META_LABELS, () => props.metaLabels)

const scope = useSidebarScope(() => props.compact)
const compact = computed(() => scope.compact())
const pending = computed(() => !!props.update?.pending.value)

function openHelp() {
  if (props.onHelp) props.onHelp()
  else if (props.help) window.open(props.help, "_blank", "noopener")
}

const menu = computed<MenuItem[]>(() =>
  joinMenus(
    props.items,
    [
      ...(props.help || props.onHelp ? [{ label: meta.value.help, icon: "lucide:circle-help", onSelect: openHelp }] : []),
      ...(pending.value ? [{ label: meta.value.restart, icon: "lucide:refresh-cw", onSelect: () => props.update?.reloadNow() }] : []),
    ],
    props.onSignOut ? [{ label: text.value.signOut, icon: "lucide:log-out", onSelect: () => props.onSignOut?.() }] : [],
  ),
)

const ui = useUi<SidebarAccountPart>(
  "sidebarAccount",
  () => ({
    trigger: [
      "flex w-full min-w-0 items-center gap-2.5 overflow-hidden rounded-control py-1.5 pe-2 text-left outline-none",
      "transition-[background-color,padding] duration-(--duration-medium) ease-(--ease-emphasized) motion-reduce:transition-none",
      "hover:bg-ink/[0.05] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring data-[state=open]:bg-ink/[0.05]",
      scope.start(),
    ].join(" "),
    avatar: "relative shrink-0",
    body: `min-w-0 flex-1 transition-opacity duration-(--duration-fast) motion-reduce:transition-none ${compact.value ? "opacity-0" : ""}`,
    name: "truncate text-sm font-medium text-ink",
    sub: "truncate text-xs text-muted",
    chevron: `shrink-0 text-muted transition-opacity duration-(--duration-fast) motion-reduce:transition-none ${compact.value ? "opacity-0" : ""}`,
    version: "border-t border-line px-2 pb-1 pt-2 mt-1 text-xs text-muted tabular-nums",
  }),
  () => props.ui,
)
</script>

<template>
  <LpDropdownMenu
    :items="menu"
    :title="name"
    :subtitle="sub"
    :title-image="avatar"
    :palette="false"
    :side="compact ? 'right' : 'top'"
    :align="compact ? 'end' : 'start'"
    right-click-too
  >
    <template #trigger>
      <LpTooltip :disabled="!compact" side="right">
        <button
          type="button"
          :class="ui.trigger"
          :aria-label="compact ? text.menu.replace('{name}', name) : undefined"
          :data-compact="compact || undefined"
          data-lp-sidebar-account
          data-part="trigger"
        >
          <span :class="ui.avatar" data-part="avatar">
            <LpAvatar :src="avatar" :alt="name" :identicon="identicon" size="md" />
            <span
              v-if="pending"
              class="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-brand ring-2 ring-surface-raised animate-[pop-in_var(--duration-medium)_var(--ease-emphasized)] motion-reduce:animate-none"
              aria-hidden="true"
            />
          </span>
          <span :class="ui.body" data-part="body">
            <span :class="['block', ui.name]" data-part="name">{{ name }}</span>
            <span v-if="sub" :class="['block', ui.sub]" data-part="sub">{{ sub }}</span>
          </span>
          <LpIcon name="lucide:chevrons-up-down" :size="15" :class="ui.chevron" data-part="chevron" />
        </button>
        <template #content>
          <span class="block font-medium">{{ name }}</span>
          <span v-if="sub" class="block text-muted">{{ sub }}</span>
          <span v-if="pending" class="block text-brand">{{ meta.update }}</span>
        </template>
      </LpTooltip>
    </template>
    <template v-if="version" #footer>
      <p :class="ui.version" data-part="version">{{ meta.version.replace("{version}", version) }}</p>
    </template>
  </LpDropdownMenu>
</template>
