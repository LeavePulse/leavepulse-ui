import { reactive } from "vue"
import { LpButton, LpCodeDisplay } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "CodeDisplay",
  description:
    "A short code shown to be read or typed elsewhere: big grouped monospace characters, copy without separators, optional masking, a countdown to expiry and an \"I've saved this\" confirmation. Not an input (OtpInput) and not source (CodeBlock).",
  components: { LpCodeDisplay, LpButton },
  state: () => {
    const fresh = () => String(Math.floor(100000 + Math.random() * 900000))
    const state = reactive({
      code: fresh(),
      expires: Date.now() + 30_000,
      issued: Date.now(),
      saved: false,
      refresh: () => {
        state.code = fresh()
        state.issued = Date.now()
        state.expires = Date.now() + 30_000
      },
    })
    return state
  },
  template: `<div class="flex flex-col gap-6">
  <div class="flex flex-col gap-2">
    <span class="text-xs text-muted">Sign-in code</span>
    <LpCodeDisplay :code="code" :expires-at="expires" :issued-at="issued" @expired="refresh" />
    <LpButton variant="soft" size="sm" class="self-start" @click="refresh">New code</LpButton>
  </div>
  <div class="flex flex-col gap-2">
    <span class="text-xs text-muted">Recovery key</span>
    <LpCodeDisplay code="K7QF29XMPL4D8WNA" separator="-" masked ack v-model:saved="saved" size="sm" />
    <LpButton :disabled="!saved" size="sm" class="self-start">Continue</LpButton>
  </div>
</div>`,
  thumb: `<div class="flex flex-col gap-3">
  <LpCodeDisplay :code="tCode" :copyable="false" />
  <LpCodeDisplay code="K7QF29XMPL4D" separator="-" masked :revealed="tShown" size="sm" :copyable="false" />
</div>`,
  thumbLoop: {
    every: 2000,
    frames: [
      { tCode: "482913", tShown: false },
      { tCode: "907364", tShown: true },
    ],
  },
} satisfies EntryDef
