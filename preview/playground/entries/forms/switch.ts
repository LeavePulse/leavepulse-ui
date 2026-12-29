import { reactive } from "vue"
import { LpCheckbox, LpLink, LpRadio, LpRadioGroup, LpSwitch } from "../../../../src"
import { radioOpts } from "../shared"
import type { EntryDef } from "../shared"

export default {
  name: "Switch · Checkbox · Radio",
  description:
    "Boolean and choice controls: LpSwitch, LpCheckbox and LpRadioGroup.\n\n- LpSwitch and LpCheckbox take a `label` and a `description` (a secondary line the control is described by); LpSwitch also takes `label-position=\"start\"` for a settings row with the switch at the right edge.\n- Ticking a checkbox is a short sequence: the ink fills the box from its centre on a springy curve, the box swells once (about 1.08), then the tick draws itself in. Unticking runs it backwards; `indeterminate` draws a dash the same way, and the dash turns into the tick. Under reduced motion each state is simply there.\n- LpRadioGroup takes `:options` (each may carry a `description` line, an `icon`, or be `disabled`), or LpRadio children when a row needs custom content. `variant=\"cards\"` lays the options out as selectable cards; `marker=\"letter\"` (or `number`, or a function of the index) puts A, B, C before them in a tile that fills when picked, as in a quiz. `activation-mode=\"manual\"` makes the arrows only move the focus and leaves the picking to Space and Enter, for a choice that costs something at once.\n- An option's `badge` (words, or `{ text, tone }`) sits on its label's line: beside the label in a list, at the end of the header line in cards. A disabled option's `disabledReason` is its description when it has none, and a tooltip on it.\n- `required` on LpCheckbox and LpSwitch marks the label with the kit's red asterisk (not again inside a required LpFormField, whose label already has it). LpCheckbox also takes a `#description` slot, for a muted line with a link in it.\n- Saving: a switch with `action` saves its own state. It flips at once, spins in its thumb while the work runs, and flips back with an error toast if it fails (the last row fails every other time).",
  components: { LpSwitch, LpCheckbox, LpRadioGroup, LpRadio, LpLink },
  state: () => {
    let saves = 0
    const sync = () => {
      const fail = ++saves % 2 === 0
      return new Promise((resolve, reject) => setTimeout(() => (fail ? reject(new Error("Could not save the setting")) : resolve(true)), 900))
    }
    return reactive({
    synced: false,
    sync,
    on: true,
    checked: true,
    all: false,
    mixed: true,
    notify: false,
    plan: "pro",
    tier: "pro",
    radioOpts,
    billing: "monthly",
    billingOpts: [
      { value: "monthly", label: "Monthly", description: "Billed every month, cancel any time." },
      { value: "yearly", label: "Yearly", description: "Two months free." },
      { value: "lifetime", label: "Lifetime", description: "Sold out.", disabled: true },
    ],
    loader: "paper",
    loaderOpts: [
      { value: "paper", label: "Paper", description: "Fast, plugins", badge: "Recommended" },
      { value: "fabric", label: "Fabric", description: "Light mods", badge: { text: "Beta", tone: "warning" } },
      { value: "forge", label: "Forge", disabled: true, disabledReason: "Needs a paid plan" },
    ],
    rules: false,
    autostart: false,
  })
  },
  template: `<div class="flex flex-col gap-6">
  <div class="flex flex-wrap items-start gap-8">
    <LpSwitch v-model="on" aria-label="Notifications" />
    <LpSwitch v-model="on" label="Dark mode" />
    <LpCheckbox v-model="checked" label="Remember me" />
    <LpCheckbox v-model="checked" label="Keep me signed in" description="On this device, for 30 days." class="max-w-56" />
    <LpCheckbox v-model="all" v-model:indeterminate="mixed" label="Select all" description="Mixed: a dash, drawn like the tick." class="max-w-56" />
    <LpRadioGroup v-model="plan" :options="radioOpts" />
    <LpRadioGroup v-model="billing" :options="billingOpts" class="max-w-56" />
    <LpRadioGroup v-model="plan" :options="radioOpts" variant="cards" class="w-[30rem] max-w-full" />
    <LpRadioGroup v-model="plan" :options="radioOpts" variant="cards" marker="letter" class="w-[30rem] max-w-full" />
  </div>

  <!-- Badges and a disabled option's reason, as a list and as cards; required marks. -->
  <div class="flex flex-wrap items-start gap-8">
    <LpRadioGroup v-model="loader" :options="loaderOpts" class="max-w-64" />
    <LpRadioGroup v-model="loader" :options="loaderOpts" variant="cards" class="w-[40rem] max-w-full" />
    <div class="flex flex-col gap-3">
      <LpCheckbox v-model="rules" label="Accept the rules" required />
      <LpSwitch v-model="autostart" label="Start on boot" required />
      <LpCheckbox v-model="rules" label="I accept the EULA" required :error="rules ? undefined : 'Accept the EULA to go on'" class="max-w-72">
        <template #description>You accept it yourself; the platform never accepts it for you. <LpLink href="#eula">Read the EULA</LpLink></template>
      </LpCheckbox>
    </div>
  </div>

  <!-- Settings row: text on the left, switch at the right edge. -->
  <LpSwitch
    v-model="notify"
    label-position="start"
    label="Email notifications"
    description="A digest of new comments, once a day."
    class="max-w-sm"
  />
  <LpCheckbox v-model="synced" :action="(v) => sync()" label="Same, as a checkbox" description="Ticks at once, spins while saving, unticks on failure." class="max-w-sm" />
  <LpSwitch
    v-model="synced"
    :action="(v) => sync()"
    label-position="start"
    label="Sync across devices"
    description="Saved on the server; every other save fails."
    class="max-w-sm"
  />

  <!-- LpRadio children: custom row content instead of the options shorthand. -->
  <LpRadioGroup v-model="tier">
    <div class="flex flex-col gap-2">
      <LpRadio value="free" label="Free" />
      <LpRadio value="pro">
        <span class="font-medium text-ink">Pro</span>
        <span class="text-muted"> — €9/mo, custom row markup</span>
      </LpRadio>
      <LpRadio value="ent" label="Enterprise" disabled />
    </div>
  </LpRadioGroup>
</div>`,
  thumb: `<div class="flex flex-col gap-3">
  <LpSwitch :model-value="tOn" label="Dark mode" />
  <LpCheckbox :model-value="!tOn" label="Remember me" />
  <LpRadioGroup :model-value="tOn ? 'pro' : 'free'" :options="radioOpts" />
</div>`,
  thumbLoop: { every: 1600, frames: [{ tOn: true }, { tOn: false }] }
} satisfies EntryDef
