import { LpButton, LpIcon, useToast } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  thumbState: false,
  name: "Toast",
  description:
    "Stackable notifications via the useToast() composable (a global singleton). `layout=\"stack\"` folds them into a stack (the soft look's default; `layout=\"list\"` keeps the column): an error, then a warning, stays in front while it is up and calmer news lines up behind it, with an urgent toast tucked behind showing its tone along the edge (`stack-order=\"newest\"` for strictly the latest in front). Past four toasts the oldest of the least urgent goes, so a flood of \"read your mail\" never pushes out \"the deploy failed\". LpToaster is mounted once at the app root; anywhere can call toast.success(...) etc. Hover pauses the countdown; toasts support a title, action buttons, a whole-toast click, and duration:0 to persist. `toast.promise(task, { loading, success, error })` shows one toast that follows a promise, and a `key` makes a toast replace the one on screen with the same key instead of stacking. An Error can be passed straight to `error()`/`warning()`; its `details` (or `details` in options, or the `cause` behind a hand-written message) are not shown but ride along to the copy button, so a copied error carries the request, status and ids a bug report needs. A failed `toast.promise` keeps the error's details the same way, and details are also found through a native `Error.cause` chain.",
  components: { LpButton, LpIcon },
  state: () => {
    const toast = useToast()
    return {
      info: () => toast.info("Heads up — metrics refreshed."),
      success: () => toast.success("Saved", { title: "Profile updated" }),
      warning: () => toast.warning("Connection pool is running hot (82%)."),
      error: () => toast.error("Upstream timed out", { title: "Billing failed" }),
      withAction: () =>
        toast.info("Server ger-01-p went offline.", {
          title: "Host down",
          actions: [{ label: "View", onClick: () => { toast.success("Opening host…") } }],
        }),
      persistent: () =>
        toast.warning("Deploy in progress — don't close the tab.", { duration: 0 }),
      promised: () =>
        toast.promise(
          new Promise((resolve, reject) => setTimeout(() => (Math.random() < 0.7 ? resolve(42) : reject(new Error("timeout"))), 1500)),
          {
            loading: "Deploying ger-01-p...",
            success: (n) => `Deployed in ${n} s`,
            error: (e) => `Deploy failed: ${(e as Error).message}`,
          },
        ),
      progress: (() => {
        let step = 0
        return () => {
          step = (step % 4) + 1
          toast.info(`Syncing backups: ${step} of 4`, { key: "backup-sync", title: "Keyed toast" })
        }
      })(),
      apiError: () => {
        const error = Object.assign(new Error("Bad parameter: subject_id"), {
          details: "GET /api/journal/feed?subject_id=Sel -> 400\nrequest_id: 3f2a9c\nsubject_id (query): invalid literal for int()",
        })
        toast.error(error)
      },
      withCause: () => {
        const error = Object.assign(new Error("timeout"), { details: "PUT /api/settings -> 504\nrequest_id: 81bd02" })
        toast.error(`Not saved: ${error.message}`, { cause: error })
      },
      failedPromise: () =>
        toast
          .promise(
            new Promise((_, reject) =>
              setTimeout(() => reject(Object.assign(new Error("502"), { details: "POST /api/deploy -> 502\nrequest_id: c41e07" })), 1200),
            ),
            { loading: "Deploying ger-01-p...", success: "Deployed", error: "Deploy failed" },
          )
          .catch(() => {}),
      clearAll: () => toast.clear(),
    }
  },
  template: `<div class="flex max-w-md flex-wrap gap-2">
  <LpButton size="sm" @click="info">Info</LpButton>
  <LpButton size="sm" variant="action" @click="success">Success</LpButton>
  <LpButton size="sm" variant="soft" @click="warning">Warning</LpButton>
  <LpButton size="sm" variant="danger" @click="error">Error</LpButton>
  <LpButton size="sm" variant="outline" @click="withAction">With action</LpButton>
  <LpButton size="sm" variant="outline" @click="persistent">Persistent</LpButton>
  <LpButton size="sm" variant="ghost" @click="clearAll">Clear all</LpButton>
  <LpButton size="sm" variant="outline" @click="promised">toast.promise</LpButton>
  <LpButton size="sm" variant="outline" @click="progress">Keyed (click again)</LpButton>
  <LpButton size="sm" variant="danger" @click="apiError">Error with details</LpButton>
  <LpButton size="sm" variant="danger" @click="withCause">Error with a cause</LpButton>
  <LpButton size="sm" variant="danger" @click="failedPromise">Failing promise (copy keeps details)</LpButton>
</div>`,
  thumb: `<div class="flex w-64 flex-col gap-2">
  <div class="relative flex items-start gap-3 overflow-hidden rounded-card border border-line bg-surface-raised shadow-panel p-3">
    <LpIcon name="lucide:check-circle" :size="16" class="mt-0.5 shrink-0 text-action" />
    <div class="flex min-w-0 flex-1 flex-col gap-0.5"><span class="text-sm font-semibold text-ink">Profile updated</span><span class="text-xs text-muted">Saved</span></div>
    <LpIcon name="lucide:x" :size="14" class="text-muted" />
    <span class="absolute inset-x-0 bottom-0 h-0.5 bg-action ease-linear" :class="tBar < 66 ? 'transition-[width] duration-[1600ms]' : ''" :style="{ width: tBar + '%' }" />
  </div>
  <div class="flex items-start gap-3 rounded-card border border-line bg-surface-raised shadow-panel p-3 transition duration-500 ease-out" :class="tShow ? '' : 'translate-x-6 opacity-0'">
    <LpIcon name="lucide:circle-x" :size="16" class="mt-0.5 shrink-0 text-danger" />
    <div class="flex min-w-0 flex-1 flex-col gap-0.5"><span class="text-sm font-semibold text-ink">Billing failed</span><span class="text-xs text-muted">Upstream timed out</span></div>
    <LpIcon name="lucide:x" :size="14" class="text-muted" />
  </div>
</div>`,
  thumbLoop: { every: 1600, frames: [{ tBar: 66.67, tShow: true }, { tBar: 33, tShow: true }, { tBar: 0, tShow: false }] },
} satisfies EntryDef
