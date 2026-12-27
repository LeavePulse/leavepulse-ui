// Bundles what an app importing these would ship, minified and gzipped, against
// a budget, so one small change that drags in a heavy dependency fails here.
// Vue is the app's anyway and stays out. Needs a fresh `dist`.
//
// The budget covers what loads up front: the entry chunk and every chunk it
// imports statically. Chunks behind a dynamic import() (the full lucide set
// LpIcon loads on first use of an unregistered name, for one) are reported
// beside it but not held to the budget, since an app pays for them only when
// it reaches them.
import { gzipSync } from "node:zlib"
import { mkdirSync, writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { build } from "vite"

const OUT = ".pack/size"
const KB = 1024
const ALIAS = { "@leavepulse/ui": fileURLToPath(new URL("../dist/index.js", import.meta.url)) }

/*
 * Budget in gzipped KB: what it measured when set (2026-11-07: 44.1, 65.9,
 * 104.3, 154.8, 14.5), plus about 10% for ordinary growth. Raised 2026-12-01
 * for button and icon (48.8, 16.3): the kit's own icon set grew with sixty new
 * components, and a button carries it through its loader. The synthesiser
 * is not in these numbers: it loads only when sound is on. Most of the button
 * is tailwind-merge and @iconify/vue, which every component shares; most of
 * the topology is Vue Flow, which nothing else pulls in. Modal and palette
 * moved up a step (72.1, 113.9) when the like button brought its hearts into
 * the kit's icon set, which every icon-drawing component carries. Topology
 * moved to 172 on 2026-12-02 (170.8): every component it draws took a `ui`
 * part table, the price of restyling a node's insides without forking it.
 * Palette to 117 and topology to 173.5 on 2026-12-02 (115.6, 171.8): every
 * text field carries its own undo history (useTextHistory), so Ctrl+Z works
 * after a value the page wrote, and the table learned `canSelect`.
 * Topology to 177 the same day (175.2): parts a prop shows or hides now fold
 * or fade (LpCollapse and token transitions) instead of popping. The action
 * fan's names are LpTooltip, loaded on first use, so its positioning code
 * stays out of the canvas until a fan is opened.
 * Modal to 80 on 2026-12-15 (78.6): the one focus policy (dialogFocus) and the
 * shared leave motion of 0.124. The draft notice became a lazy part then: drawn
 * statically, it carried an alert, a relative time and its tooltip into every
 * modal, 113 KB up front.
 * Topology to 178 on 2026-12-17 (177.4): the node badges take an icon (LpBadge
 * `icon`) and the progress and segmented parts it draws measure their fit.
 * Topology to 179.5 on 2026-12-19 (178.9): every edge is the kit's own, so a
 * routed edge keeps its label and labels take spots clear of each other and of
 * the cards. The layered layout moved out to load on the first autoLayout.
 * Modal to 81 on 2026-12-27 (80.1): a change of height keeps the scroll position
 * around it (useShift) and a press on a desktop app's window bar no longer
 * dismisses a dialog. What only the phone sheet needs moved out to load with it.
 * Button to 54.5, modal to 82.5, topology to 181.5 and icon to 19 the same day
 * (53.9, 81.8, 180.9, 18.3): what every component now carries of docs/flex.md,
 * about 1.2 KB once per app. The app's `ui` told apart from a state's classes,
 * its prop defaults, its motion level; rewriting the stylesheets for a level
 * loads only when one is set.
 */
const SCENARIOS = {
  button: { code: 'export { LpButton } from "@leavepulse/ui"', budget: 54.5 },
  modal: { code: 'export { LpButton, LpModal } from "@leavepulse/ui"', budget: 82.5 },
  palette: { code: 'export { LpCommandPalette } from "@leavepulse/ui"', budget: 117 },
  topology: { code: 'export { LpTopologyCanvas } from "@leavepulse/ui"', budget: 181.5 },
  icon: { code: 'export { LpIcon } from "@leavepulse/ui"', budget: 19 },
}

mkdirSync(OUT, { recursive: true })
const over = []
for (const [name, { code, budget }] of Object.entries(SCENARIOS)) {
  const entry = `${OUT}/${name}.js`
  writeFileSync(entry, code)
  const result = await build({
    configFile: false,
    logLevel: "error",
    resolve: { alias: ALIAS },
    build: {
      write: false,
      lib: { entry, formats: ["es"], fileName: name },
      rollupOptions: { external: ["vue"] },
    },
  })
  const outputs = Array.isArray(result) ? result.flatMap((r) => r.output) : result.output
  const chunks = new Map(outputs.filter((file) => file.type === "chunk").map((file) => [file.fileName, file]))
  const eager = new Set()
  const visit = (fileName) => {
    if (eager.has(fileName) || !chunks.has(fileName)) return
    eager.add(fileName)
    for (const imported of chunks.get(fileName).imports) visit(imported)
  }
  for (const chunk of chunks.values()) if (chunk.isEntry) visit(chunk.fileName)
  const gzip = (files) => gzipSync(files.map((file) => file.code).join("")).length / KB
  const size = gzip([...chunks.values()].filter((chunk) => eager.has(chunk.fileName)))
  const lazy = gzip([...chunks.values()].filter((chunk) => !eager.has(chunk.fileName)))
  console.log(
    `check-size: ${name} ${size.toFixed(1)} KB gzip up front (budget ${budget}), ${lazy.toFixed(1)} KB lazy`,
  )
  if (size > budget) over.push(name)
}

if (over.length) {
  console.error(`check-size: over budget: ${over.join(", ")}`)
  process.exit(1)
}
