import { computed, getCurrentInstance, inject, toValue, type ComponentInternalInstance } from "vue"
import { LP_CONFIG } from "./useLpConfig"
import { markAll, ownedByKit } from "./classMarks"

/*
 * What every component of the kit gets from the build (scripts/kitSfc.ts)
 * rather than from its own source, where the app is the one using it:
 *
 * - props the app gave a default (`lpConfig({ defaults })`, docs/flex.md, 3);
 * - the classes in `ui` marked as the app's, so they win over a state's.
 *
 * `setup`, the template and the public instance all read the same props
 * object, so it is swapped for one that answers for these. Vue keeps writing
 * to the original underneath, and a read tracks both. The kit's own parts,
 * placed by another component of the kit, keep what that one asks for.
 */
type Options = { setup?: (props: object, context: never) => unknown; __lpKit?: boolean }
type Table = Record<string, unknown>

const kebab = (name: string) => name.replace(/\B([A-Z])/g, "-$1").toLowerCase()

function appProps(name: string | undefined, instance: ComponentInternalInstance): object {
  const props = instance.props
  const config = inject(LP_CONFIG, null)
  const defaults = computed(() => (name && (toValue(config)?.defaults as Record<string, Table | undefined> | undefined)?.[name]) || undefined)
  const ui = "ui" in props && computed(() => {
    const parts = props.ui as Record<string, string | undefined> | undefined
    return parts && Object.fromEntries(Object.entries(parts).map(([part, text]) => [part, text && markAll(text)]))
  })
  return new Proxy(props, {
    get(target, key) {
      if (ui && key === "ui") return ui.value
      const own = Reflect.get(target, key)
      const table = defaults.value
      if (!table || typeof key !== "string" || !Object.hasOwn(table, key) || !Object.hasOwn(target, key)) return own
      const written = instance.vnode.props
      return (written?.[key] ?? written?.[kebab(key)]) === undefined ? table[key] : own
    },
    set: (target, key, value) => Reflect.set(target, key, value),
  })
}

/** Wraps a compiled component of the kit. `name` is its key in the config; without one it only counts as the kit's. */
export function kitComponent<T>(component: T, name?: string): T {
  const options = component as Options
  options.__lpKit = true
  const { setup } = options
  if (setup)
    options.setup = (props, context) => {
      const instance = getCurrentInstance()
      if (!instance || ownedByKit()) return setup(props, context)
      return setup((instance.props = appProps(name, instance) as typeof instance.props), context)
    }
  return component
}
