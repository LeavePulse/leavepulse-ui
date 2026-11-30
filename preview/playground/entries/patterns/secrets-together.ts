import { reactive } from "vue"
import { LpCodeDisplay, LpFormField, LpPasswordInput, LpSecretField } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Passwords, secrets and codes",
  description: "These controls hide text for different tasks. Enter a password, copy an existing API secret, or transcribe a short pairing code. The values below are demonstration data.",
  related: [
    { id: "password", description: "Password entry with a reveal button and password-manager autocomplete." },
    { id: "secret-field", description: "An existing secret with copy and reveal actions; input mode also edits it." },
    { id: "code-display", description: "A code to read or transcribe, grouped for legibility; supports expiry and acknowledgement." },
    { id: "otp", description: "Enter a received verification code rather than display an issued one." },
  ],
  components: { LpFormField, LpPasswordInput, LpSecretField, LpCodeDisplay },
  state: () => reactive({ password: "" }),
  template: `<div class="flex w-full max-w-md flex-col gap-6">
  <LpFormField label="Account password"><LpPasswordInput v-model="password" autocomplete="current-password" /></LpFormField>
  <LpSecretField label="API token" value="lp_demo_not_a_real_token_123456" :auto-hide="10" />
  <div class="flex flex-col gap-2"><p class="text-sm text-muted">Pairing code — enter this on another device</p><LpCodeDisplay code="482913" /></div>
</div>`,
  thumb: `<div class="flex w-64 flex-col gap-3"><LpSecretField value="lp_demo_token" /><LpCodeDisplay code="482913" /></div>`,
} satisfies EntryDef
