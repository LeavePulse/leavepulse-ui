<script lang="ts">
/** The draft notice's parts, for its `ui` prop, `lpConfig({ ui: { draftNotice } })` and `[data-part]` CSS. */
export type DraftNoticePart = "root" | "offer" | "restored" | "actions"

/** Wording of the draft notice. `{when}` is replaced by the draft's age ("5 minutes ago"), kept current. */
export interface DraftNoticeLabels extends Record<string, string> {
  /** Title over a draft waiting for an answer. */
  found: string
  /** The line under it. */
  foundHint: string
  /** The quiet line after a draft was put back. */
  restored: string
  restore: string
  discard: string
  /** Undo a restore: back to the form as it started. */
  reset: string
}

export const DRAFT_NOTICE_LABELS: DraftNoticeLabels = {
  found: "Unsaved draft",
  foundHint: "Saved {when}. New changes are not kept until you choose.",
  restored: "Restored a draft saved {when}",
  restore: "Restore",
  discard: "Discard",
  reset: "Reset draft",
}
</script>

<script setup lang="ts">
/*
 * What a `useFormDraft` session is doing, said where the form starts. A draft
 * waiting for an answer gets an alert with Restore and Discard; one that was
 * put back by itself gets a quiet line with a way to undo it, because a form
 * that silently fills itself in is unsettling unless it says so. Nothing in
 * play, nothing shown: the notice folds away, and so does the space it took.
 *
 * LpModal and LpDrawer draw it themselves with their `draft` prop.
 */
import { computed, ref, unref, watch } from "vue"
import type { DraftNoticeModel, DraftState } from "../composables/useFormDraft"
import { useLabels } from "../composables/useLpConfig"
import { useUi, type UiOverrides } from "../composables/useUi"
import LpAlert from "./LpAlert.vue"
import LpButton from "./LpButton.vue"
import LpCollapse from "./LpCollapse.vue"
import LpRelativeTime from "./LpRelativeTime.vue"
import LpShift from "./LpShift.vue"

const props = defineProps<{
  /** The session from `useFormDraft({ source })`. Nothing is shown without one. */
  draft?: DraftNoticeModel | null
  labels?: Partial<DraftNoticeLabels>
  /** Classes for the parts: root (the folding box), offer (the alert), restored (the quiet line), actions. */
  ui?: UiOverrides<DraftNoticePart>
}>()

const text = useLabels<DraftNoticeLabels>("draftNotice", DRAFT_NOTICE_LABELS, () => props.labels)

const ui = useUi<DraftNoticePart>(
  "draftNotice",
  () => ({
    root: "",
    offer: "",
    restored: "flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted",
    actions: "flex items-center gap-2",
  }),
  () => props.ui,
)

const state = computed<DraftState>(() => (props.draft ? unref(props.draft.state) : "none"))
const savedAt = computed(() => (props.draft ? unref(props.draft.savedAt) : null))

/*
 * What was last shown stays while the notice folds away: emptied at once, the
 * box would collapse with nothing in it, which reads as a jump, not a fold.
 */
const shown = ref<{ state: Exclude<DraftState, "none">; savedAt: string | null } | null>(null)
watch(
  [state, savedAt],
  ([now, at]) => {
    if (now !== "none") shown.value = { state: now, savedAt: at }
  },
  { immediate: true },
)

/** A label split around `{when}`, so the age can be a live LpRelativeTime. */
function around(label: string): [string, string] | null {
  const at = label.indexOf("{when}")
  return at < 0 ? null : [label.slice(0, at), label.slice(at + "{when}".length)]
}
</script>

<template>
  <LpCollapse :open="state !== 'none'" :class="ui.root" data-lp-draft-notice data-part="root" :data-state="state">
    <LpShift axis="height" presence>
      <div v-if="shown?.state === 'offered'" key="offered" class="pb-3">
        <LpAlert variant="info" icon="lucide:file-clock" :title="text.found" :live="false" :class="ui.offer" data-part="offer">
          <template v-if="around(text.foundHint) && shown.savedAt">
            {{ around(text.foundHint)![0] }}<LpRelativeTime :date="shown.savedAt" :menu="false" />{{ around(text.foundHint)![1] }}
          </template>
          <template v-else>{{ text.foundHint.replace("{when}", "") }}</template>
          <template #actions>
            <span :class="ui.actions" data-part="actions">
              <LpButton size="sm" @click="draft?.restore()">{{ text.restore }}</LpButton>
              <LpButton size="sm" variant="ghost" @click="draft?.drop()">{{ text.discard }}</LpButton>
            </span>
          </template>
        </LpAlert>
      </div>
      <div v-else-if="shown?.state === 'restored'" key="restored" class="pb-3">
        <div :class="ui.restored" data-part="restored" role="status">
          <span v-if="around(text.restored) && shown.savedAt">
            {{ around(text.restored)![0] }}<LpRelativeTime :date="shown.savedAt" :menu="false" />{{ around(text.restored)![1] }}
          </span>
          <span v-else>{{ text.restored.replace("{when}", "") }}</span>
          <LpButton size="xs" variant="ghost" @click="draft?.drop()">{{ text.reset }}</LpButton>
        </div>
      </div>
    </LpShift>
  </LpCollapse>
</template>
