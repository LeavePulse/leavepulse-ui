import { reactive } from "vue"
import { LpBadge, LpButton, LpInput, LpTagsInput, useForm } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "useForm",
  description:
    "Form state without the boilerplate: values, touched, `dirty` against what was loaded, sync and async rules per field plus form-level checks, server errors through `setErrors`, and `handleSubmit`, which touches every field, validates and refuses to run twice. Errors show once a field was blurred or a submit was tried. `form.field(name)` returns the props a kit control needs, and `dirty` plugs straight into useFormDraft.",
  components: { LpInput, LpTagsInput, LpButton, LpBadge },
  state: () => {
    const taken = ["admin", "root"]
    const form = useForm({
      initial: { name: "", username: "", tags: [] as string[] },
      rules: {
        name: (v: string) => (v.trim() ? undefined : "Enter a name"),
        username: async (v: string) => {
          if (!v) return "Pick a username"
          await new Promise((r) => setTimeout(r, 300))
          return taken.includes(v) ? "That username is taken" : undefined
        },
      },
      validate: (v) => (v.tags.length > 3 ? { tags: "At most three tags" } : undefined),
    })
    const s: any = reactive({ form, saved: "" })
    s.submit = form.handleSubmit(async (values) => {
      await new Promise((r) => setTimeout(r, 600))
      s.saved = JSON.stringify(values)
    })
    return s
  },
  template: `<form class="flex w-80 flex-col gap-4" novalidate @submit="submit">
  <LpInput v-bind="form.field('name')" label="Name" />
  <LpInput v-bind="form.field('username')" label="Username" hint="Try admin" />
  <LpTagsInput v-bind="form.field('tags')" label="Tags" placeholder="Add a tag" />
  <div class="flex items-center gap-2">
    <LpButton type="submit" :loading="form.submitting">Save</LpButton>
    <LpButton type="button" variant="ghost" :disabled="!form.dirty" @click="form.reset()">Reset</LpButton>
    <LpBadge :tone="form.dirty ? 'warning' : 'neutral'">{{ form.dirty ? "Unsaved" : "Saved" }}</LpBadge>
  </div>
  <p v-if="saved" class="text-xs text-muted">Submitted {{ saved }}</p>
</form>`,
  thumb: `<div class="flex w-64 flex-col gap-2">
  <LpInput :model-value="tName" label="Username" :error="tName === 'admin' ? 'That username is taken' : undefined" :hint="tName === 'admin' ? undefined : 'Available'" />
  <div class="flex items-center gap-2">
    <LpButton size="sm">Save</LpButton>
    <LpButton size="sm" variant="ghost">Reset</LpButton>
    <LpBadge :tone="tSaved ? 'neutral' : 'warning'">{{ tSaved ? "Saved" : "Unsaved" }}</LpBadge>
  </div>
</div>`,
  thumbLoop: { every: 1900, frames: [{ tName: "admin", tSaved: false }, { tName: "ada", tSaved: false }, { tName: "ada", tSaved: true }] },
} satisfies EntryDef
