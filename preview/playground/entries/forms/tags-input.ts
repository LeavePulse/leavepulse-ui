import { reactive } from "vue"
import { LpFormField, LpTagsInput } from "../../../../src"
import avatarSample from "../../../assets/avatar-sample.png"
import avatarSunny from "../../../assets/avatar-sunny.png"
import type { EntryDef } from "../shared"

export default {
  name: "TagsInput",
  description:
    "Free-form list of short values.\n\n- Adding: a comma, a newline or Enter turns the text into a tag, and a paste of several is split.\n- Keyboard: Backspace in an empty field selects the last tag and removes it on the next press; the arrow keys walk the tags.\n- Refusals: a tag refused by `validate`, `max` or the duplicate policy (`reject` keeps it typed, `ignore` drops it, `allow` keeps the repeat) gets a note that floats under the field without moving anything below, and the tag it repeats pulses.\n- Works inside LpFormField like any kit control.\n- Display: `display` draws a tag as what it stands for (picture, name, muted hint) while the model keeps the values.\n- Suggestions: `options` suggest while typing (↑/↓ walk them, Enter picks; Enter without walking still adds the typed text); `loading` and `@search` fetch them server-side.\n- `size` is sm, md or lg.",
  components: { LpTagsInput, LpFormField },
  state: () => {
    const people = [
      { value: "1090027634693525664", label: "Sunny", description: "@sunnyxoo.", image: avatarSunny },
      { value: "770091071811092481", label: "THÉROËR", description: "@theroer", image: avatarSample },
    ]
    return reactive({
      emails: ["ada@example.com"],
      labels: [] as string[],
      ids: ["770091071811092481"],
      people,
      who: (tag: string) => {
        const p = people.find((o) => o.value === tag)
        return p ? { label: p.label, hint: p.description, image: p.image } : null
      },
    })
  },
  template: `<div class="flex w-96 flex-col gap-4">
  <LpTagsInput
    v-model="emails"
    label="Invite"
    hint="Up to 5 addresses; paste a list to add many"
    placeholder="name@example.com"
    :max="5"
    :normalize="(t) => t.toLowerCase()"
    :validate="(t) => /^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$/.test(t) ? undefined : t + ' is not an email address'"
  />
  <LpFormField label="Labels" hint="A repeat is dropped with a passing note">
    <LpTagsInput v-model="labels" duplicates="ignore" placeholder="Add a label" size="sm" />
  </LpFormField>
  <LpFormField label="Moderators" hint="Type a name or paste an id">
    <LpTagsInput v-model="ids" :options="people" :display="who" placeholder="Name or ID" />
  </LpFormField>
</div>`,
  thumb: `<div class="w-72">
  <LpTagsInput :model-value="tTags" placeholder="Add more" />
</div>`,
  thumbLoop: {
    every: 1800,
    frames: [
      { tTags: ["ada@example.com", "grace@example.com", "linus@example.com"] },
      { tTags: ["ada@example.com", "grace@example.com", "linus@example.com", "ken@x.io"] },
    ],
  },
} satisfies EntryDef
