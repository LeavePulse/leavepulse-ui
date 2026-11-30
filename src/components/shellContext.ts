import { inject, type ComputedRef, type InjectionKey, type Ref } from "vue"
import type { ShellLayout, ShellSide } from "./shellLayout"

/* What an LpShell tells the parts inside it. */
export interface ShellContext {
  layout: ComputedRef<ShellLayout>
  side: ComputedRef<ShellSide>
  inset: ComputedRef<boolean>
  /** The window scrolls the page (true), or the page scrolls inside LpShellMain. */
  windowScrolls: ComputedRef<boolean>
  /** The header's height in px, for what stays in view under it. */
  headerHeight: Ref<number>
}

export const SHELL_CONTEXT: InjectionKey<ShellContext> = Symbol.for("@leavepulse/ui:shell")

export function useShellContext(part: string): ShellContext {
  const shell = inject(SHELL_CONTEXT, null)
  if (!shell) throw new Error(`[@leavepulse/ui] <${part}> goes inside <LpShell>.`)
  return shell
}
