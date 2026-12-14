<script setup lang="ts">
import { ref, shallowRef } from "vue"
import type { Editor, JSONContent } from "@tiptap/core"
import { LpButton, LpDropdownMenu, LpEditable, LpFileTree, LpSelect, type FileNode } from "../../src"
import { defaultEditorPlugins, imagePlugin, LpRichEditor, renderDocument } from "../../src/editor"

const languages = [
  { value: "uk", label: "Українська", keywords: ["Ukrainian", "uk"] },
  { value: "de", label: "Deutsch", description: "German", keywords: ["allemand"] },
  { value: "pl", label: "Polski", keywords: ["Polish"] },
]
const language = ref<string>()

const title = ref("Moderator handbook")
const editable = ref<InstanceType<typeof LpEditable> | null>(null)
const titleMenu = [{ label: "Rename", icon: "lucide:pencil", onSelect: () => editable.value?.edit() }]

const nodes = ref<FileNode[]>([
  { id: "rules", name: "Rules", kind: "file" },
  { id: "faq", name: "FAQ", kind: "file" },
  { id: "locked", name: "Read only", kind: "file" },
])
const renamed = ref("")
const validate = (name: string, _node: FileNode, siblings: readonly FileNode[]) =>
  name.length > 24 ? "Up to 24 characters" : siblings.some((s) => s.name === name) && name !== "FAQ" ? "Taken" : true

const SMALL = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="64" height="48"><rect width="64" height="48" fill="#6c5ce7"/></svg>')}`
const doc = ref<JSONContent>({
  type: "doc",
  content: [
    { type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "Rules" }] },
    { type: "image", attrs: { src: SMALL, alt: "small", align: "center" } },
    { type: "image", attrs: { src: SMALL, alt: "wide", width: 50, align: "center", caption: "Half the column" } },
  ],
})
const plugins = [...defaultEditorPlugins(), imagePlugin({ upload: async () => SMALL })]
const editor = shallowRef<Editor | null>(null)
const rendered = ref("")
function render() {
  rendered.value = renderDocument(doc.value, { plugins })
}
</script>

<template>
  <div class="flex w-[44rem] flex-col gap-6 p-6">
    <section class="flex w-72 flex-col gap-2">
      <LpSelect v-model="language" :options="languages" searchable placeholder="Language" data-testid="language" />
      <p data-testid="language-value">{{ language ?? "" }}</p>
    </section>

    <section class="flex items-center gap-2">
      <LpEditable ref="editable" v-model="title" label="Page title" data-testid="title" />
      <LpDropdownMenu :items="titleMenu">
        <template #trigger><LpButton aria-label="Title actions">Actions</LpButton></template>
      </LpDropdownMenu>
      <LpButton data-testid="edit-direct" @click="editable?.edit()">Edit</LpButton>
    </section>

    <section class="w-80">
      <LpFileTree
        :nodes="nodes"
        renamable
        :can-rename="(node) => node.id !== 'locked'"
        :validate-rename="validate"
        aria-label="Pages"
        data-testid="pages"
        @rename="(node, name) => ((renamed = `${node.id}:${name}`), (node.name = name))"
      />
      <p data-testid="renamed">{{ renamed }}</p>
    </section>

    <section class="flex flex-col gap-2" data-testid="doc">
      <LpRichEditor v-model="doc" :plugins="plugins" :toolbar="false" @ready="editor = $event" />
      <LpButton data-testid="render" @click="render">Render</LpButton>
      <div class="lp-rich-doc" data-testid="rendered" v-html="rendered" />
    </section>
  </div>
</template>
