import { LpButton, LpRollingText, LpTableOfContents } from "../../../../src"
import { attachmentsPlugin, commentsPlugin, defaultEditorPlugins, LpRichEditor, mentionPlugin, renderDocument, stylingPlugin, textPlugin, type EditorPlugin } from "../../../../src/editor"
import { reactive } from "vue"
import { stepPlugin, people, channels, matching, sample } from "../../support/editor"
import type { EntryDef } from "../shared"

export default {
  name: "RichEditor",
  description:
    "A block editor assembled from plugins (`@leavepulse/ui/editor`).\n\n- A plugin is one description: its TipTap extensions plus the blocks and marks the UI derives from them. The `/` menu, Insert, Turn into, the toolbar and the selection bubble all read the same list, so a new block is described once.\n- `defineNodeBlock` makes a custom block from a Vue view, its attributes and its menu entry: the Progress block here is one call.\n- `@` and `#` mention people and channels (`mentionPlugin`): the chip keeps an id and the app draws the current name. Select text and press the speech bubble to comment (`commentsPlugin`): the anchor is a mark, the thread lives in the app.\n- `/` search is the command palette's: words, keywords, and a query typed in the wrong keyboard layout.\n- `stylingPlugin` adds font, size, text and background colour and alignment menus: fonts come from the app, the palette (`editorColors`) is the theme's tokens plus three hues mixed with ink, so a coloured word stays readable in every theme, and \"Custom colour…\" opens a picker that colours the selection live.\n- Headings go from h1 to h6 (`textPlugin({ headingLevels })` narrows the menus; a deeper heading pasted or imported takes the deepest allowed level instead of turning into text). They get stable ids; `@outline` feeds LpTableOfContents.\n- A picture with no width set keeps its own size, never wider than the column.\n- `renderDocument(source, { plugins })` writes the document as HTML without an editor, from TipTap JSON, a Yjs document or the Yjs bytes a server keeps (`documentJSON` gives the JSON): for an export or a print view. Press \"Render to HTML\" under the editor.\n- Without `collaboration` it is a v-model over TipTap JSON.\n\n**Message with pictures.** `variant=\"field\"` makes it a text field that looks and grows like LpTextarea (no toolbar or block menus; Enter starts a new line). With `attachmentsPlugin` a pasted or dropped picture sits in the text at the caret like a word — \"bla bla [screenshot] bla bla\": an inline FileChip that opens large on click or Enter, and has Open / Edit / Copy image / Download / Remove on right-click. Backspace takes it like a character, and its file with it; undo brings both back. The files are `v-model:files`, in the order they appear in the text; the document keeps only a reference to each, and `plainText()` gives the words with \"[name]\" for each file.",
  components: { LpButton, LpRichEditor, LpTableOfContents, LpRollingText },
  state: () => {
    const threads: string[] = []
    const state = reactive({
      doc: sample,
      outline: [] as unknown[],
      opened: "",
      threads,
      plugins: [] as unknown[],
      message: null as unknown,
      pictures: [] as File[],
      messagePlugins: [textPlugin(), attachmentsPlugin({ accept: "image/*", maxBytes: 10 * 1024 * 1024 })],
      exported: "",
      exportHtml: () => (state.exported = renderDocument(state.doc, { plugins: state.plugins as EditorPlugin[] })),
    })
    state.plugins = [
      ...defaultEditorPlugins({ upload: async (file: File) => URL.createObjectURL(file) }),
      stepPlugin,
      stylingPlugin({ fonts: [{ name: "Serif", family: "Georgia, serif" }, { name: "Mono", family: "ui-monospace, monospace" }, { name: "Cursive", family: "\"Comic Sans MS\", cursive" }] }),
      mentionPlugin({
        kinds: [
          { kind: "user", char: "@", label: "People", icon: "lucide:user", search: (query) => matching(people, query) },
          { kind: "channel", char: "#", label: "Channels", search: (query) => matching(channels, query) },
        ],
      }),
      commentsPlugin({
        create: async (_editor, quote) => {
          const id = `t${state.threads.length + 1}`
          state.threads.push(`${id}: "${quote}"`)
          return id
        },
        open: (thread) => (state.opened = thread),
      }),
    ]
    return state
  },
  thumb: `<div class="w-64 overflow-hidden rounded-card border border-line bg-surface text-left">
  <div class="flex items-center gap-1 border-b border-line px-2 py-1 text-muted"><span class="text-[10px]">¶ Text</span><span class="ml-2 text-[10px] font-bold">B</span><span class="text-[10px] italic">I</span><span class="text-[10px] underline">U</span></div>
  <div class="px-3 py-2">
    <p class="flex items-baseline text-sm font-semibold text-ink"><span class="mr-1 text-muted">##</span><LpRollingText :value="tTitle" align="start" /></p>
    <p class="mt-1 text-[11px] text-muted-strong">Type <span class="rounded bg-surface-soft px-1 font-mono">/</span> for blocks, <b class="text-ink">select</b> to format.</p>
    <div class="mt-1.5 rounded-md border border-accent/30 bg-accent-soft px-2 py-1 text-[10px] text-ink">Never mute without a reason.</div>
  </div>
</div>`,
  thumbLoop: { every: 2200, frames: [{ tTitle: "Moderator handbook" }, { tTitle: "First shift" }, { tTitle: "Sanctions" }] },
  template: `<div class="flex w-full flex-col gap-8">
<div class="flex w-full gap-6">
  <div class="min-w-0 flex-1 overflow-hidden rounded-card border border-line">
    <LpRichEditor v-model="doc" :plugins="plugins" @outline="outline = $event" />
  </div>
  <div class="hidden w-52 shrink-0 flex-col gap-4 lg:flex">
    <LpTableOfContents :links="outline.map(h => ({ id: h.id, text: h.text, depth: h.level - 1 }))" />
    <div class="text-xs text-muted">
      <p class="mb-1 font-medium text-ink">Comment threads</p>
      <p v-for="t in threads" :key="t" :class="t.startsWith(opened + ':') && 'text-accent'">{{ t }}</p>
      <p v-if="!threads.length">Select text, then the speech-bubble button.</p>
    </div>
  </div>
</div>
<section class="flex flex-col gap-2">
  <div class="flex items-center gap-2">
    <LpButton size="sm" variant="soft" icon="lucide:file-code" @click="exportHtml">Render to HTML</LpButton>
    <span class="text-xs text-muted">{{ exported ? exported.length + " characters of HTML, drawn below with the editor's look" : "renderDocument, no editor involved" }}</span>
  </div>
  <div v-if="exported" class="lp-rich-doc max-h-96 overflow-auto rounded-card border border-line" v-html="exported" />
</section>
<section class="flex max-w-lg flex-col gap-2">
  <p class="text-sm font-medium text-ink">Message with pictures</p>
  <LpRichEditor v-model="message" v-model:files="pictures" variant="field" :plugins="messagePlugins" :rows="2" placeholder="Write a message, paste a screenshot in the middle of it…" />
  <p class="text-xs text-muted">{{ pictures.length ? pictures.map(f => f.name).join(", ") : "Paste or drop a picture where the caret is." }}</p>
</section>
</div>`,
} satisfies EntryDef
