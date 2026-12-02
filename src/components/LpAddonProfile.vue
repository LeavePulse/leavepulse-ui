<script lang="ts">
/** The profile's parts, for its `ui` prop, `lpConfig({ ui: { addonProfile } })` and `[data-part]` CSS. */
export type AddonProfilePart = "root" | "header" | "links" | "description" | "versions" | "version" | "dependencies"
</script>

<script setup lang="ts">
/*
 * One add-on's profile: the header (logo, title, author, downloads, the side
 * it runs on, licence and links), then tabs for the description, the gallery
 * (LpMediaGallery, which opens LpLightbox), the versions and the
 * dependencies.
 *
 *   <LpAddonProfile :project="project" :versions="versions" :dependencies="deps"
 *     v-model:version="picked" @add="addToPlan" @open="openOther" />
 *
 * Inline by default; with `drawer` it sits in an LpDrawer (v-model:open).
 * Everything comes from props: `loading` draws the profile's shape while the
 * app fetches. The description is plain text (line breaks kept); a
 * `#description` slot renders the app's markdown or sanitised HTML instead.
 *
 * Versions: "Compatible only" hides those marked `compatible: false`; picking
 * a row (a click, Enter or Space on it; ↑ ↓ between rows) sets
 * v-model:version and emits `pick`; the footer's Add to plan emits `add` with
 * the picked version. Right-click a version, a dependency or the header for
 * their menus (Shift+F10 on the focused one).
 */
import { computed, getCurrentInstance, ref } from "vue"
import { LazyMenu, useMenuHost } from "../composables/menuHost"
import { useLabels } from "../composables/useLpConfig"
import { useLocale } from "../composables/useLocale"
import { useUi, type UiOverrides } from "../composables/useUi"
import { isHTMLElement } from "../composables/useView"
import {
  ADDON_LABELS,
  addonBlocked,
  addonInitials,
  addonKey,
  addonSide,
  addonVersionsShown,
  formatAddonCount,
  type AddonDependency,
  type AddonLabels,
  type AddonProject,
  type AddonRef,
  type AddonVersion,
  type AddonVersionRef,
} from "./addons"
import { formatBytes } from "./format"
import LpAvatar from "./LpAvatar.vue"
import LpBadge from "./LpBadge.vue"
import LpButton from "./LpButton.vue"
import LpDrawer from "./LpDrawer.vue"
import LpEmptyState from "./LpEmptyState.vue"
import LpIcon from "./LpIcon.vue"
import LpMediaGallery from "./LpMediaGallery.vue"
import LpRelativeTime from "./LpRelativeTime.vue"
import LpShift from "./LpShift.vue"
import LpSkeleton from "./LpSkeleton.vue"
import LpSwitch from "./LpSwitch.vue"
import LpTabs, { type TabItem } from "./LpTabs.vue"
import LpTooltip from "./LpTooltip.vue"
import { fillLabel } from "./menuText"

const props = withDefaults(
  defineProps<{
    project?: AddonProject | null
    versions?: AddonVersion[]
    dependencies?: AddonDependency[]
    /** The profile is on its way: its shape stands in. */
    loading?: boolean
    /** Inside an LpDrawer (v-model:open) instead of inline. */
    drawer?: boolean
    /** Start with "Compatible only" on. Default true. */
    compatibleOnly?: boolean
    /** Show the footer's Add to plan. Default true. */
    addable?: boolean
    /** An add is under way. */
    busy?: boolean
    labels?: Partial<AddonLabels>
    /** Classes for the parts: root, header, links, description, versions, version, dependencies. */
    ui?: UiOverrides<AddonProfilePart>
  }>(),
  { project: null, versions: () => [], dependencies: () => [], compatibleOnly: true, addable: true },
)

const open = defineModel<boolean>("open", { default: false })
/** The picked version's id. */
const version = defineModel<string | undefined>("version")
const tab = defineModel<string>("tab", { default: "description" })

const emit = defineEmits<{
  /** A version was picked. */
  (e: "pick", ref: AddonVersionRef): void
  /** Add to plan, with the picked version. */
  (e: "add", ref: AddonVersionRef): void
  /** A dependency was opened: show its profile. */
  (e: "open", ref: AddonRef): void
  /** A link was followed. Unbound, it opens in a new tab. */
  (e: "openLink", url: string): void
}>()

defineSlots<{
  /** The description, rendered the app's way (markdown, sanitised HTML). */
  description?(props: { project: AddonProject }): unknown
  /** Replaces the footer (Add to plan). */
  footer?(props: { version: AddonVersion | undefined }): unknown
}>()

const l = useLabels("addons", ADDON_LABELS as AddonLabels, () => props.labels)
const locale = useLocale()
const instance = getCurrentInstance()
const handles = (name: string) => Boolean(instance?.vnode.props?.[name])

const compatible = ref(props.compatibleOnly)
const shownVersions = computed(() => addonVersionsShown(props.versions, compatible.value))
const picked = computed(() => props.versions.find((v) => v.ref.versionId === version.value))
const blocked = computed(() => !!props.project && addonBlocked(props.project))

const side = computed(() => (props.project ? addonSide(props.project) : null))
const sideText = computed(() =>
  side.value === "both" ? l.value.sideBoth : side.value === "client" ? l.value.sideClient : side.value === "server" ? l.value.sideServer : "",
)
const channelText = (v: AddonVersion) =>
  v.channel === "beta" ? l.value.channelBeta : v.channel === "alpha" ? l.value.channelAlpha : v.channel === "release" ? l.value.channelRelease : ""
const depText = (d: AddonDependency) =>
  ({ required: l.value.depRequired, optional: l.value.depOptional, incompatible: l.value.depIncompatible, embedded: l.value.depEmbedded })[d.kind]
const depTone = (d: AddonDependency) => (d.kind === "required" ? "brand" : d.kind === "incompatible" ? "danger" : "neutral")

const tabs = computed<TabItem[]>(() => [
  { value: "description", label: l.value.description },
  { value: "gallery", label: l.value.gallery, badge: props.project?.gallery?.length || undefined },
  { value: "versions", label: l.value.versions, badge: props.versions.length || undefined },
  { value: "dependencies", label: l.value.dependencies, badge: props.dependencies.length || undefined },
])

function pick(v: AddonVersion) {
  version.value = v.ref.versionId
  emit("pick", v.ref)
}

function follow(url: string) {
  if (handles("onOpenLink")) emit("openLink", url)
  else window.open(url, "_blank", "noopener,noreferrer")
}

/* ↑ ↓ Home End between the rows of a list (versions, dependencies). */
function onRowsKeydown(event: KeyboardEvent) {
  const target = event.target
  if (!isHTMLElement(target) || !target.matches("[data-lp-addon-row]")) return
  const all = [...(target.parentElement?.parentElement?.querySelectorAll<HTMLElement>("[data-lp-addon-row]") ?? [])]
  const at = all.indexOf(target)
  const to =
    event.key === "ArrowDown" ? at + 1 : event.key === "ArrowUp" ? at - 1 : event.key === "Home" ? 0 : event.key === "End" ? all.length - 1 : -2
  if (to === -2) return
  event.preventDefault()
  all[Math.max(0, Math.min(all.length - 1, to))]?.focus()
}

/* One lazy menu for the whole profile, built for what the right-click hit. */
type Hit = { kind: "header" } | { kind: "version"; version: AddonVersion } | { kind: "dependency"; dep: AddonDependency }
const menu = useMenuHost<Hit>(
  (event) => {
    const el = isHTMLElement(event.target) ? event.target : null
    const row = el?.closest<HTMLElement>("[data-lp-addon-row]")
    if (row?.dataset.version) {
      const v = props.versions.find((x) => x.ref.versionId === row.dataset.version)
      return v ? { kind: "version", version: v } : null
    }
    if (row?.dataset.dependency) {
      const d = props.dependencies.find((x) => addonKey(x.ref) === row.dataset.dependency)
      return d ? { kind: "dependency", dep: d } : null
    }
    if (el?.closest("[data-part='header']") && props.project) return { kind: "header" }
    return null
  },
  (b, hit) => {
    if (hit.kind === "version") {
      const v = hit.version
      return {
        title: v.name,
        subtitle: v.number,
        items: [
          { label: l.value.pickVersion, icon: "lucide:check", disabled: version.value === v.ref.versionId, onSelect: () => pick(v) },
          b.copyItem(v.number ?? v.name, l.value.copyVersion),
        ],
      }
    }
    if (hit.kind === "dependency") {
      const d = hit.dep
      return {
        title: d.name,
        image: d.icon,
        items: [{ label: l.value.openDetails, icon: "lucide:arrow-right", onSelect: () => emit("open", d.ref) }, b.copyItem(d.name, l.value.copyName)],
      }
    }
    const p = props.project!
    return {
      title: p.title,
      subtitle: p.author,
      image: p.icon,
      items: [
        ...(p.sourceUrl ? [{ label: l.value.openSource, icon: "lucide:external-link", onSelect: () => follow(p.sourceUrl!) }] : []),
        b.copyItem(p.title, l.value.copyName),
      ],
    }
  },
)

const ui = useUi<AddonProfilePart>(
  "addonProfile",
  () => ({
    root: "flex min-w-0 flex-col gap-4",
    header: "flex min-w-0 items-start gap-3",
    links: "flex flex-wrap items-center gap-1.5",
    description: "whitespace-pre-line text-sm leading-relaxed text-ink",
    versions: "flex flex-col gap-1",
    version: [
      "flex w-full min-w-0 cursor-pointer flex-col gap-1 rounded-control border border-transparent px-3 py-2 text-left outline-none",
      "transition-[background-color,border-color] duration-fast ease-(--ease-emphasized) motion-reduce:transition-none",
      "hover:bg-surface-soft focus-visible:ring-2 focus-visible:ring-ring aria-selected:border-brand/50 aria-selected:bg-brand-soft/40",
    ].join(" "),
    dependencies: "flex flex-col gap-1",
  }),
  () => props.ui,
)
</script>

<template>
  <component
    :is="drawer ? LpDrawer : 'div'"
    v-bind="drawer ? { open, size: 'xl', title: project?.title ?? l.loading, noDragContent: true, 'onUpdate:open': (v: boolean) => (open = v) } : {}"
  >
    <section :class="ui.root" data-lp-addon-profile :aria-busy="loading ? 'true' : undefined" @contextmenu="menu.onContextMenu">
      <template v-if="loading || !project">
        <div class="flex gap-3" aria-hidden="true">
          <LpSkeleton class="size-14" rounded="card" />
          <div class="flex-1 space-y-2 pt-1"><LpSkeleton class="h-4 w-1/2" /><LpSkeleton class="h-3 w-1/3" /><LpSkeleton class="h-3 w-2/3" /></div>
        </div>
        <div class="space-y-2" aria-hidden="true">
          <LpSkeleton class="h-3 w-full" /><LpSkeleton class="h-3 w-11/12" /><LpSkeleton class="h-3 w-3/4" />
        </div>
        <span class="sr-only">{{ l.loading }}</span>
      </template>

      <template v-else>
        <header :class="ui.header" data-part="header">
          <LpAvatar class="size-14" shape="soft" :src="project.icon" :alt="project.title" :fallback="addonInitials(project.title)" />
          <div class="min-w-0 flex-1">
            <h2 class="truncate text-base font-semibold text-ink">{{ project.title }}</h2>
            <p v-if="project.author" class="truncate text-xs text-muted">{{ fillLabel(l.by, { author: project.author }) }}</p>
            <p v-if="project.summary" class="mt-1 text-sm text-muted-strong">{{ project.summary }}</p>
            <div class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
              <span v-if="project.downloads !== undefined" class="inline-flex items-center gap-1"><LpIcon name="lucide:download" :size="12" />{{ formatAddonCount(project.downloads, locale) }}</span>
              <span v-if="project.follows !== undefined" class="inline-flex items-center gap-1"><LpIcon name="lucide:heart" :size="12" />{{ formatAddonCount(project.follows, locale) }}</span>
              <span v-if="project.updatedAt" class="inline-flex items-center gap-1"><LpIcon name="lucide:history" :size="12" /><LpRelativeTime :date="project.updatedAt" :menu="false" /></span>
              <LpBadge v-if="sideText" size="sm" tone="outline" :menu="false">{{ sideText }}</LpBadge>
              <LpBadge v-if="blocked" size="sm" tone="warning" :menu="false">{{ l.blocked }}</LpBadge>
              <LpBadge v-for="category in project.categories ?? []" :key="category" size="sm" tone="neutral" :menu="false">{{ category }}</LpBadge>
            </div>
          </div>
        </header>

        <nav v-if="project.licence || project.sourceUrl || project.links?.length" :class="ui.links" data-part="links" :aria-label="l.links">
          <LpBadge v-if="project.licence" size="md" tone="outline" :menu="false"><LpIcon name="lucide:scroll-text" :size="12" class="mr-1" />{{ fillLabel(l.licence, { licence: project.licence }) }}</LpBadge>
          <LpButton v-if="project.sourceUrl" size="xs" variant="soft" icon="lucide:code" :href="project.sourceUrl" target="_blank" rel="noopener noreferrer" @click.prevent="follow(project.sourceUrl)">{{ l.source }}</LpButton>
          <LpButton
            v-for="link in project.links ?? []"
            :key="link.url"
            size="xs"
            variant="soft"
            :icon="link.icon ?? 'lucide:external-link'"
            :href="link.url"
            target="_blank"
            rel="noopener noreferrer"
            @click.prevent="follow(link.url)"
          >{{ link.label }}</LpButton>
        </nav>

        <LpTabs v-model="tab" :items="tabs" variant="underline" :label="project.title" />

        <!-- The panels differ in height: the box eases between them instead of jumping. -->
        <LpShift axis="height">
        <div v-if="tab === 'description'" key="description">
          <slot name="description" :project="project">
            <p v-if="project.description || project.summary" :class="ui.description" data-part="description">{{ project.description || project.summary }}</p>
            <LpEmptyState v-else compact icon="lucide:file-text" :title="l.noDescription" />
          </slot>
        </div>

        <div v-else-if="tab === 'gallery'" key="gallery">
          <LpMediaGallery v-if="project.gallery?.length" :items="project.gallery" :columns="{ base: 2, md: 3 }" aspect="video" :aria-label="l.gallery" />
          <LpEmptyState v-else compact icon="lucide:image-off" :title="l.noGallery" />
        </div>

        <div v-else-if="tab === 'versions'" key="versions" class="flex flex-col gap-2">
          <LpSwitch v-model="compatible" :label="l.compatibleOnly" />
          <ul v-if="shownVersions.length" :class="ui.versions" data-part="versions" role="listbox" :aria-label="l.versions" @keydown="onRowsKeydown">
            <li v-for="v in shownVersions" :key="v.ref.versionId" class="min-w-0">
              <div
                :class="ui.version"
                data-part="version"
                data-lp-addon-row
                :data-version="v.ref.versionId"
                role="option"
                tabindex="0"
                :aria-selected="version === v.ref.versionId ? 'true' : 'false'"
                @click="pick(v)"
                @keydown.enter.prevent="pick(v)"
                @keydown.space.prevent="pick(v)"
              >
                <span class="flex min-w-0 items-center gap-2">
                  <span class="truncate text-sm font-medium text-ink">{{ v.name }}</span>
                  <span v-if="v.number && v.number !== v.name" class="shrink-0 text-xs text-muted tabular-nums">{{ v.number }}</span>
                  <LpBadge v-if="channelText(v)" size="sm" :tone="v.channel === 'release' ? 'success' : 'warning'" :menu="false">{{ channelText(v) }}</LpBadge>
                  <LpBadge v-if="v.installed" size="sm" tone="brand" :menu="false">{{ l.installed }}</LpBadge>
                  <LpTooltip v-if="v.compatible === false" :content="l.depIncompatible"><LpIcon name="lucide:triangle-alert" :size="13" class="text-accent" /></LpTooltip>
                  <LpIcon v-if="version === v.ref.versionId" name="lucide:check" :size="14" class="ml-auto shrink-0 text-brand" />
                </span>
                <span class="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
                  <LpRelativeTime v-if="v.publishedAt" :date="v.publishedAt" :menu="false" />
                  <span v-if="v.downloads !== undefined" class="inline-flex items-center gap-1"><LpIcon name="lucide:download" :size="11" />{{ formatAddonCount(v.downloads, locale) }}</span>
                  <span v-if="v.size !== undefined">{{ formatBytes(v.size, locale) }}</span>
                  <LpBadge v-for="target in (v.targets ?? []).slice(0, 5)" :key="target" size="sm" tone="neutral" :menu="false">{{ target }}</LpBadge>
                </span>
              </div>
            </li>
          </ul>
          <LpEmptyState v-else compact icon="lucide:layers" :title="l.noVersions" />
        </div>

        <div v-else key="dependencies">
          <ul v-if="dependencies.length" :class="ui.dependencies" data-part="dependencies" @keydown="onRowsKeydown">
            <li v-for="d in dependencies" :key="addonKey(d.ref)">
              <button
                type="button"
                class="flex w-full min-w-0 items-center gap-3 rounded-control px-2 py-1.5 text-left outline-none transition-colors duration-fast hover:bg-surface-soft focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
                data-lp-addon-row
                :data-dependency="addonKey(d.ref)"
                @click="emit('open', d.ref)"
              >
                <LpAvatar size="sm" shape="soft" :src="d.icon" :alt="d.name" :fallback="addonInitials(d.name)" />
                <span class="min-w-0 flex-1 truncate text-sm text-ink">{{ d.name }}</span>
                <LpBadge size="sm" :tone="depTone(d)" :menu="false">{{ depText(d) }}</LpBadge>
              </button>
            </li>
          </ul>
          <LpEmptyState v-else compact icon="lucide:package" :title="l.noDependencies" />
        </div>

        </LpShift>
        <footer v-if="addable || $slots.footer" class="flex items-center justify-end gap-2 border-t border-line pt-3">
          <slot name="footer" :version="picked">
            <span v-if="picked" class="mr-auto truncate text-xs text-muted">{{ picked.name }}</span>
            <LpTooltip v-if="blocked" :content="l.blockedReason">
              <LpButton variant="action" icon="lucide:circle-slash" aria-disabled="true">{{ l.addVersion }}</LpButton>
            </LpTooltip>
            <LpButton v-else variant="action" icon="lucide:plus" :disabled="!picked" :loading="busy" @click="picked && emit('add', picked.ref)">{{ l.addVersion }}</LpButton>
          </slot>
        </footer>
      </template>
      <LazyMenu v-if="menu.wanted.value" v-bind="menu.props" />
    </section>
  </component>
</template>
