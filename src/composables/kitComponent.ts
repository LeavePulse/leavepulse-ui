import { computed, getCurrentInstance, inject, toValue, type ComponentInternalInstance, type VNode } from "vue"
import { LP_CONFIG } from "./useLpConfig"
import { markAll, ownedByKit, givenTo } from "./classMarks"

/*
 * What every component of the kit gets from the build (scripts/kitSfc.ts)
 * rather than from its own source, where the app is the one using it:
 *
 * - props the app gave a default (`lpConfig({ defaults })`, docs/flex.md, 3);
 * - the classes in `ui` marked as the app's, so they win over a state's;
 * - the `class` Vue hands on to a root that takes no part in it: the root's own
 *   classes make way for the app's there too.
 *
 * `setup`, the template and the public instance all read the same props
 * object, so it is swapped for one that answers for these. Vue keeps writing
 * to the original underneath, and a read tracks both. The kit's own parts,
 * placed by another component of the kit, keep what that one asks for. A whole
 * view placed so (the words and the queue in a player) says `appDefaults` in
 * its options and takes the app's defaults wherever it stands.
 */
type Render = (...args: unknown[]) => VNode
type Options = { setup?: (props: object, context: never) => unknown; render?: Render; inheritAttrs?: boolean; appDefaults?: boolean; __lpKit?: boolean }
/** `joinRoot` of useMergedClass.ts: the build hands it to the components with classes to settle, so the rest stay clear of its weight. */
type JoinRoot = (own: string, given: string) => string
type Table = Record<string, unknown>

const kebab = (name: string) => name.replace(/\B([A-Z])/g, "-$1").toLowerCase()

function appProps(name: string | undefined, instance: ComponentInternalInstance, byKit: boolean): object {
  const props = instance.props
  const config = inject(LP_CONFIG, null)
  const defaults = computed(() => (name && (toValue(config)?.defaults as Record<string, Table | undefined> | undefined)?.[name]) || undefined)
  const ui = !byKit && "ui" in props && computed(() => {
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

/* Vue puts the class on the root itself, after this; here the root's own only make way for it. */
const settled = (render: Render, join: JoinRoot): Render =>
  function (this: unknown, ...args) {
    const instance = getCurrentInstance()
    const root = render.apply(this, args)
    const own: unknown = root?.props?.class
    const given = typeof own === "string" && instance ? givenTo(instance as never) : ""
    if (given) root.props = { ...root.props, class: join(own as string, given) }
    return root
  }

/** Wraps a compiled component of the kit. `name` is its key in the config; without one it only counts as the kit's. */
export function kitComponent<T>(component: T, name?: string, join?: JoinRoot): T {
  const options = component as Options
  options.__lpKit = true
  const { setup, render } = options
  const settles = join && options.inheritAttrs !== false ? join : undefined
  if (settles && render) options.render = settled(render, settles)
  if (setup)
    options.setup = (props, context) => {
      const instance = getCurrentInstance()
      const byKit = ownedByKit()
      const taken = !instance || (byKit && !options.appDefaults) ? props : (instance.props = appProps(name, instance, byKit) as typeof instance.props)
      const made = setup(taken, context)
      return settles && typeof made === "function" ? settled(made as Render, settles) : made
    }
  return component
}
