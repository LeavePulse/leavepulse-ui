import { reactive } from "vue"
import { LpAddonProfile, LpButton } from "../../../../src"
import { addonDependencies, addonProject, addonVersions } from "../../support/addons"
import type { EntryDef } from "../shared"

export default {
  name: "AddonProfile",
  description:
    "One add-on's profile: logo, title, author, downloads, the side it runs on, licence and links, then tabs for the description, the gallery (LpMediaGallery into LpLightbox), the versions and the dependencies.\n\n- Everything from props: `project` (`AddonProject`), `versions`, `dependencies`; `loading` draws its shape while the app fetches.\n- Inline, or in an LpDrawer with `drawer` and `v-model:open`.\n- Description: plain text with its line breaks; the `#description` slot renders the app's markdown or sanitised HTML.\n- Versions: \"Compatible only\" hides `compatible: false`; a row is picked by a click, Enter or Space (↑ ↓ between rows) into `v-model:version` and `@pick`; Add to plan emits `@add` with the picked version. A blocked project's Add stays off and says why.\n- Links: `@open-link` takes them over (a desktop shell opening the system browser); unbound they open in a new tab.\n- Menus: the header (Open source page, Copy name), a version (Pick, Copy version number), a dependency (Details, Copy name).",
  components: { LpAddonProfile, LpButton },
  state: () =>
    reactive({
      project: addonProject,
      versions: addonVersions,
      dependencies: addonDependencies,
      version: addonVersions[0]!.ref.versionId,
      loading: false,
      open: false,
      log: "",
    }),
  template: `<div class="flex w-full max-w-3xl flex-col gap-3">
  <div class="flex gap-2">
    <LpButton size="sm" variant="soft" @click="loading = !loading">{{ loading ? "Loaded" : "Loading" }}</LpButton>
    <LpButton size="sm" variant="soft" @click="open = true">In a drawer</LpButton>
    <span class="self-center text-xs text-muted">{{ log }}</span>
  </div>
  <LpAddonProfile
    v-model:version="version"
    :project="project"
    :versions="versions"
    :dependencies="dependencies"
    :loading="loading"
    @add="(r) => (log = 'add ' + r.versionId)"
    @open="(r) => (log = 'open ' + r.id)"
  />
  <LpAddonProfile v-model:open="open" v-model:version="version" drawer :project="project" :versions="versions" :dependencies="dependencies" @add="(r) => (log = 'add ' + r.versionId)" />
</div>`,
} satisfies EntryDef
