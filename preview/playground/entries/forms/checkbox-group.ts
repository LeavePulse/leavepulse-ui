import { reactive } from "vue"
import { LpCheckboxGroup, LpFormField } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Checkbox group",
  description:
    "Several checkboxes as one value: permissions on a role, flags on a server, the channels a notification goes to.\n\n- `v-model` is the array of values ticked, kept in the order of `options`.\n- Each option: `label`, `description`, `icon`, `disabled`. `orientation=\"horizontal\"` wraps them in a row; `variant=\"cards\"` lays them out as cards, matching LpRadioGroup's. `marker=\"letter\"` (or `number`, or a function of the index) puts A, B, C before the labels in a tile that fills when ticked: a quiz with several right answers.\n- A group named by its LpFormField label; `error` marks it invalid.",
  components: { LpCheckboxGroup, LpFormField },
  state: () =>
    reactive({
      perms: ["console.read", "files.read"],
      channels: ["discord"],
      quiz: [] as string[],
      quizOpts: [
        { value: "oslo", label: "Oslo" },
        { value: "sydney", label: "Sydney" },
        { value: "lima", label: "Lima" },
        { value: "zurich", label: "Zurich" },
      ],
      permOpts: [
        { value: "console.read", label: "Read the console" },
        { value: "console.write", label: "Send commands", description: "Includes op commands" },
        { value: "files.read", label: "Browse files" },
        { value: "files.write", label: "Edit files" },
        { value: "billing", label: "Billing", disabled: true },
      ],
      channelOpts: [
        { value: "discord", label: "Discord", description: "A webhook per server", icon: "lucide:message-circle" },
        { value: "email", label: "Email", description: "To the owner", icon: "lucide:mail" },
        { value: "push", label: "Push", description: "The mobile app", icon: "lucide:smartphone" },
      ],
    }),
  template: `<div class="flex w-[34rem] max-w-full flex-col gap-6">
  <LpFormField label="Moderator can"><LpCheckboxGroup v-model="perms" :options="permOpts" /></LpFormField>
  <LpFormField label="Alerts go to"><LpCheckboxGroup v-model="channels" :options="channelOpts" variant="cards" /></LpFormField>
  <LpFormField label="Which are capitals? (several are right)"><LpCheckboxGroup v-model="quiz" :options="quizOpts" marker="letter" variant="cards" /></LpFormField>
  <p class="text-xs text-muted">{{ perms.join(", ") }} · {{ channels.join(", ") }}</p>
</div>`,
  thumbState: false,
  thumb: `<div class="flex w-48 flex-col gap-2 text-xs">
  <div v-for="(t, i) in ['Read the console', 'Send commands', 'Browse files']" :key="i" class="flex items-center gap-2">
    <span class="grid size-4 place-items-center rounded-[4px] border" :class="i !== 1 ? 'border-brand bg-brand text-ink-inverse' : 'border-line-strong'">{{ i !== 1 ? '✓' : '' }}</span>{{ t }}
  </div>
</div>`,
} satisfies EntryDef
