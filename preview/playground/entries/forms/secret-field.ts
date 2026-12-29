import { reactive } from "vue"
import { LpSecretField } from "../../../../src"
import { wait } from "../../support/fields"
import type { EntryDef } from "../shared"

export default {
  name: "SecretField",
  description:
    "An API key, token or recovery code: masked by default, revealed with a blur-in, copyable while hidden, optionally hiding itself again after N seconds (or when the tab goes to the background), with a regenerate action. With `load` the secret is asked for only on reveal and on copy, and forgotten once hidden. The input form is LpPasswordInput.",
  components: { LpSecretField },
  state: () => {
    const state = reactive({
      token: "lp_live_7Hq2xR9vKm4TzW8nB3cYpL6d",
      secret: "whsec_02c9f1",
      revealed: false,
      askServer: async () => {
        await wait(700)
        return "root-8Kq2-Zr41-Wm"
      },
      rotate: async () => {
        await wait(700)
        state.token = `lp_live_${Math.random().toString(36).slice(2, 14)}${Math.random().toString(36).slice(2, 14)}`
      },
    })
    return state
  },
  template: `<div class="flex w-96 flex-col gap-4">
  <LpSecretField label="Bot token" :value="token" :auto-hide="8" :regenerate="rotate" v-model:revealed="revealed" hint="Hides itself after 8 seconds." />
  <LpSecretField label="Webhook secret" v-model="secret" input />
  <LpSecretField value="4F7K-9QX2-PL3M-ZT8W" wrap size="sm" :revealable="false" />
  <LpSecretField label="Recovery email token" placeholder="Not generated yet" />
  <LpSecretField label="Root password" hint="Asked from the server when you look at it or copy it." :load="askServer" />
  <p class="text-xs text-muted">revealed: {{ revealed }}</p>
</div>`,
  thumb: `<div class="flex w-72 flex-col gap-2">
  <LpSecretField value="lp_live_7Hq2xR9vKm4TzW8nB3cYpL6d" :revealed="tShown" :auto-hide="tShown ? 2 : undefined" />
  <LpSecretField value="whsec_02c9f1aa" size="sm" :revealed="!tShown" />
</div>`,
  thumbLoop: { every: 2000, frames: [{ tShown: false }, { tShown: true }] },
} satisfies EntryDef
