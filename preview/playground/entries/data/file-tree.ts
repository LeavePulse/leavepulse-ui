import { reactive } from "vue"
import { applyFileTreeDelta, LpButton, LpFileTree, type FileNode, type FileTreeDelta, type FileTreeDropFiles, LpSlider, LpSwitch } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "FileTree",
  description:
    "File/folder tree: directories-first ordering, type-derived icons, size/modified columns, per-row context menus (headed by the entry's name and icon) and lazy children (a dir with no `children` emits `expand` once). `checkable` turns it into a picker — tri-state folders, cascading ticks, and a rolled-up summary of what's selected. Arrows navigate, →/← expand, Space ticks.\n\n- Folders slide open beneath themselves: the branch grows while its rows fade and rise in, 18ms apart.\n- A hairline guide runs down every open branch under its folder's chevron; the branch holding the selection (or the pointer) brightens.\n- The selection is one highlight that glides between rows on a spring (bounce 30) and follows its row when folders above it fold.\n- `indent` (default 22px, 18..32) is how far each level steps in. Reduced motion lands everything at once.\n- Press a tick and sweep over rows to tick (or clear) the run; in `multiple`, hold a row and sweep to pick. Open \"resourcepacks\" (222 files): a big folder fills in a batch a frame instead of stalling.\n- Drag files from the desktop onto a row (`@drop-files`): the folder they land in is marked (a file's row marks its folder), empty space is the top level, and a closed folder held under the drag springs open. Here the dropped files are added to the tree.\n- Live listings patch `nodes` with `applyFileTreeDelta({ added, removed, changed })`: only the rows that changed render, an entry that appears grows in and one that goes shrinks out, and open folders, selection, focus and scroll stay. Try the buttons under the tree.\n\n**Titles, not files.** `renamable` puts F2 on a row; `canRename(node)` keeps it off rows the app cannot rename (here the read-only page and the group), and `validateRename(name, node, siblings)` replaces the file rules (no slash, no sibling's name) with the app's: these titles may hold a slash and repeat, and are refused only past 32 characters. Why a name is refused shows beside the field. `keywords` on a node are searched, never shown: search \"faq\" or \"onboarding\".",
  components: { LpButton, LpFileTree, LpSlider, LpSwitch },
  state: () => {
    const s = reactive({
      pages: [
        { id: "rules", name: "Rules / FAQ", kind: "file", keywords: ["faq", "chat rules"] },
        { id: "guide", name: "Guides", kind: "dir", children: [
          { id: "guide/first", name: "First shift", kind: "file", keywords: ["onboarding"] },
          { id: "guide/first-2", name: "First shift", kind: "file", meta: "draft" },
        ] },
        { id: "policy", name: "Privacy policy", kind: "file", meta: "read-only" },
      ] as FileNode[],
      pageRenamed: "",
      pagesOpen: ["guide"],
      canRenamePage: (node: FileNode) => node.id !== "policy" && node.kind === "file",
      validateTitle: (name: string) => (name.length > 32 ? "Up to 32 characters" : true),
      nodes: [
        {
          id: "/instance",
          name: ".minecraft",
          kind: "dir",
          children: [
            {
              id: "/instance/saves",
              name: "saves",
              kind: "dir",
              modified: Date.now() - 3600_000,
              children: [
                { id: "/instance/saves/world", name: "world", kind: "dir", size: 412_000_000, modified: Date.now() - 3600_000, children: [] },
                { id: "/instance/saves/flat", name: "flat", kind: "dir", size: 18_400_000, modified: Date.now() - 86_400_000 * 9, children: [] },
              ],
            },
            {
              id: "/instance/config",
              name: "config",
              kind: "dir",
              children: [
                { id: "/instance/config/options.txt", name: "options.txt", kind: "file", size: 3_100, modified: Date.now() - 7200_000 },
                { id: "/instance/config/servers.dat", name: "servers.dat", kind: "file", size: 812, modified: Date.now() - 86_400_000 },
              ],
            },
            // No `children` key → lazy: expanding emits `expand`.
            { id: "/instance/mods", name: "mods", kind: "dir", size: 96_800_000 },
            // Deliberately huge: expanding a real instance's resourcepacks dir
            // is the worst case the tree has to stay smooth on.
            {
              id: "/instance/resourcepacks",
              name: "resourcepacks",
              kind: "dir",
              children: Array.from({ length: 222 }, (_, i) => ({
                id: `/instance/resourcepacks/pack-${i}.zip`,
                name: `pack-${String(i).padStart(3, "0")}.zip`,
                kind: "file" as const,
                size: 40_000 + i * 5_137,
                modified: Date.now() - 86_400_000 * (i % 30),
              })),
            },
            {
              id: "/instance/logs",
              name: "logs",
              kind: "dir",
              children: [
                { id: "/instance/logs/latest.log", name: "latest.log", kind: "file", size: 18_200, modified: Date.now() - 60_000 },
                { id: "/instance/logs/debug.log", name: "debug.log", kind: "file", size: 92_000, modified: Date.now() - 60_000 },
              ],
            },
            { id: "/instance/options.txt", name: "options.txt", kind: "file", size: 2_400, modified: Date.now() - 1800_000 },
            { id: "/instance/launcher.lock", name: "launcher.lock", kind: "file", size: 0, disabled: true, meta: "in use" },
          ],
        },
      ] as FileNode[],
      expanded: ["/instance", "/instance/logs"] as string[],
      checked: ["/instance/config"] as string[],
      loadingIds: [] as string[],
      selected: "",
      checkable: true,
      stats: "",
      indent: 22,
      dropped: "",
      rotated: 0,
      // What a watcher (inotify, a socket) would send: patched in, not rebuilt.
      patch(delta: FileTreeDelta) {
        s.nodes = applyFileTreeDelta(s.nodes, delta)
      },
      onDropFiles({ node, files }: FileTreeDropFiles) {
        const added = Array.from(files, (file) => {
          const entry: FileNode = { id: `${node?.id ?? ""}/${file.name}`, name: file.name, kind: "file", size: file.size, modified: file.lastModified }
          decorate([entry])
          return { parent: node?.id ?? null, node: entry }
        })
        s.patch({ added })
        s.dropped = `${files.length} ${files.length === 1 ? "file" : "files"} into ${node?.name ?? "the top level"}`
      },
      addLog() {
        s.rotated++
        const entry: FileNode = { id: `/instance/logs/${s.rotated}.log.gz`, name: `2026-12-0${(s.rotated % 9) + 1}-${s.rotated}.log.gz`, kind: "file", size: 4_000 + s.rotated * 911, modified: Date.now() }
        decorate([entry])
        s.patch({ added: [{ parent: "/instance/logs", node: entry }] })
      },
      removeLog() {
        const logs = s.nodes[0]?.children?.find((n) => n.id === "/instance/logs")?.children ?? []
        const last = logs.at(-1)
        if (last) s.patch({ removed: [last.id] })
      },
      touchOptions() {
        s.patch({ changed: [{ id: "/instance/options.txt", size: 2_000 + Math.round(Math.random() * 2_000), modified: Date.now() }] })
      },
      onExpand(node: FileNode) {
        if (node.id !== "/instance/mods") return
        // Pretend to fetch the directory listing.
        s.loadingIds = [node.id]
        setTimeout(() => {
          const find = (list: FileNode[]): FileNode | undefined => {
            for (const n of list) {
              if (n.id === node.id) return n
              const hit = n.children && find(n.children)
              if (hit) return hit
            }
          }
          const dir = find(s.nodes)
          if (dir) {
            dir.children = [
              { id: "/instance/mods/sodium.jar", name: "sodium.jar", kind: "file", size: 4_200_000, modified: Date.now() - 86_400_000 * 3 },
              { id: "/instance/mods/lithium.jar", name: "lithium.jar", kind: "file", size: 1_100_000, modified: Date.now() - 86_400_000 * 3 },
              { id: "/instance/mods/iris.jar", name: "iris.jar", kind: "file", size: 8_600_000, modified: Date.now() - 86_400_000 * 12 },
            ]
            decorate(dir.children)
          }
          s.loadingIds = []
        }, 900)
      },
    })
    const decorate = (list: FileNode[]) => {
      for (const n of list) {
        n.menu = [
          { label: "Copy path", icon: "lucide:clipboard" },
          { label: "Reveal in files", icon: "lucide:external-link" },
          { label: "Exclude from backup", icon: "lucide:x", danger: true },
        ]
        if (n.children) decorate(n.children)
      }
    }
    decorate(s.nodes)
    return s
  },
  template: `<div class="flex w-[26rem] flex-col gap-2">
  <label class="flex items-center gap-2 text-xs text-muted">
    <LpSwitch v-model="checkable" /> checkable (backup picker)
  </label>
  <label class="flex items-center gap-3 text-xs text-muted">
    indent {{ indent }}px <LpSlider v-model="indent" :min="18" :max="32" :step="1" class="flex-1" aria-label="Indent" />
  </label>

  <div class="h-80 rounded-card border border-line bg-surface-raised p-2">
    <LpFileTree
      persist="preview-files"
      :nodes="nodes"
      :loading-ids="loadingIds"
      :checkable="checkable"
      :indent="indent"
      show-size
      show-modified
      v-model:selected="selected"
      v-model:expanded="expanded"
      v-model:checked="checked"
      @expand="onExpand"
      @drop-files="onDropFiles"
      @summary="(s) => (stats = s.files + ' files / ' + s.dirs + ' folders / ' + s.sizeLabel)"
    />
  </div>
  <div class="flex flex-wrap items-center gap-2">
    <LpButton size="sm" variant="soft" icon="lucide:file-plus" @click="addLog">Log appears</LpButton>
    <LpButton size="sm" variant="soft" icon="lucide:file-minus" @click="removeLog">Log goes</LpButton>
    <LpButton size="sm" variant="soft" icon="lucide:file-pen" @click="touchOptions">options.txt changes</LpButton>
  </div>
  <p class="text-xs text-muted">
    "mods" loads lazily · tick a folder to take its whole subtree · right-click a row · drop files from the desktop onto a row
  </p>
  <p class="text-xs text-muted">drop-files event → {{ dropped || '—' }}</p>
  <p class="text-xs text-muted">summary event → {{ stats || '—' }}</p>
  <p class="mt-4 text-sm font-medium text-ink">Titles, not files</p>
  <div class="h-48 rounded-card border border-line bg-surface-raised p-2">
    <LpFileTree
      :nodes="pages"
      searchable
      renamable
      :can-rename="canRenamePage"
      :validate-rename="validateTitle"
      v-model:expanded="pagesOpen"
      @rename="(node, name) => ((node.name = name), (pageRenamed = node.id + ' → ' + name))"
    />
  </div>
  <p class="text-xs text-muted">rename event → {{ pageRenamed || 'select a page, press F2' }}</p>
</div>`,
  thumb: `<div class="w-64 rounded-card border border-line bg-surface-raised p-1.5">
  <LpFileTree
    :nodes="[
      { id: 'saves', name: 'saves', kind: 'dir', children: [] },
      { id: 'config', name: 'config', kind: 'dir', children: [
        { id: 'config/options.txt', name: 'options.txt', kind: 'file', size: 3100 },
        { id: 'config/servers.dat', name: 'servers.dat', kind: 'file', size: 812 },
      ] },
      { id: 'launcher.lock', name: 'launcher.lock', kind: 'file', size: 0 },
    ]"
    :expanded="tOpen"
    :selected="tSel"
    show-size
  />
</div>`,
  thumbLoop: {
    every: 1400,
    frames: [
      { tOpen: ["config"], tSel: "config/options.txt" },
      { tOpen: ["config"], tSel: "config/servers.dat" },
      { tOpen: ["config"], tSel: "saves" },
      { tOpen: [], tSel: "launcher.lock" },
    ],
  },
} satisfies EntryDef
