import { onBeforeUnmount, type MaybeRefOrGetter } from "vue"
import { historyRouter } from "./overlayHistory"
import { useCloseGuard, type CloseGuard } from "./useCloseGuard"
import { useLabels } from "./useLpConfig"

/*
 * Unsaved changes on a page (a settings form, a draft in an LpActionBar)
 * survive a slip: leaving asks first. The page-sized sibling of useCloseGuard,
 * which guards an overlay, and built on it, so both ask the same way.
 *
 *   const form = useForm(…)
 *   usePageGuard(() => form.dirty.value, { router })
 *
 * - `guard` is what useCloseGuard takes: `true` (something unsaved: ask
 *   "Leave without saving?" through the kit's confirm), a function (the app
 *   asks its own question, or saves first, and answers whether to go), or
 *   false (nothing to lose).
 * - Closing the tab or reloading raises the browser's own question while the
 *   guard is plainly `true`; a browser cannot wait for anything else.
 * - Navigation inside the app is asked about when there is a router: the one
 *   passed, else the one given to useOverlayHistory / provideOverlayHistory.
 *   Anything with vue-router's `beforeEach` works; without a router only the
 *   tab is guarded. The router stays optional: nothing here imports it.
 * - Active while the component that calls it is mounted.
 */
export type PageGuardLabels = { title: string; description: string; discard: string; keep: string }

/**
 * What the kit needs of a router to ask before it navigates: vue-router's
 * `beforeEach`. Written so a vue-router `Router` (`useRouter()`) is one as it
 * is: the guard handed over returns what a vue-router guard may return (a
 * boolean, or a promise of one), and takes the routes as whatever the router
 * passes. Nothing here imports vue-router.
 */
export interface GuardRouter {
  beforeEach(guard: (to: unknown, from: unknown) => boolean | Promise<boolean>): () => void
}

export interface PageGuardOptions {
  router?: GuardRouter | null
  labels?: () => Partial<PageGuardLabels> | undefined
}

function asGuardRouter(router: unknown): GuardRouter | null {
  return router && typeof (router as GuardRouter).beforeEach === "function" ? (router as GuardRouter) : null
}

export function usePageGuard(guard: MaybeRefOrGetter<CloseGuard>, options: PageGuardOptions = {}) {
  const labels = useLabels<PageGuardLabels>(
    "pageGuard",
    {
      title: "Leave without saving?",
      description: "What you changed on this page has not been saved and will be lost.",
      discard: "Leave",
      keep: "Stay",
    },
    options.labels,
  )
  const { allowClose, armed } = useCloseGuard(guard, true, () => labels.value)

  const router = asGuardRouter(options.router) ?? asGuardRouter(historyRouter())
  if (router) {
    const off = router.beforeEach(async () => (armed() ? await allowClose() : true))
    onBeforeUnmount(off)
  }

  return {
    /** Ask now, as a navigation would: for a way out the guard does not see (a custom link, window.location). */
    allowLeave: allowClose,
    /** Something unsaved right now. */
    armed,
  }
}
