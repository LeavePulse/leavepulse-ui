import { computed, defineComponent, h, type PropType } from "vue"
import { useLpConfig } from "../composables/useLpConfig"
import { mergeUiConfig, type UiOverrides } from "../composables/useUi"
import { useLook } from "../looks/look"
import LpDrawer from "./LpDrawer.vue"
import type { ModalPart } from "./LpModal.vue"

type DrawerProps = InstanceType<typeof LpDrawer>["$props"]
/** What of LpModal's props a sheet has a use for. */
type SheetModal = Pick<
  DrawerProps,
  | "open" | "title" | "description" | "dismissible" | "guard" | "history" | "closable" | "glass" | "draft"
  | "initialFocus" | "enterSubmits" | "ariaLabel" | "labels" | "scrollKey"
> & { autoFocus?: DrawerProps["initialFocus"]; fillBody?: boolean; ui?: UiOverrides<ModalPart> }

/*
 * LpModal as a bottom sheet (`drawerBelow`): an LpDrawer told what the modal
 * says. Apart from LpModal, which loads it with the drawer the first time a
 * modal turns into a sheet, so a page of plain modals pays for none of it.
 */
export default defineComponent({
  name: "LpModalSheet",
  inheritAttrs: false,
  props: { modal: { type: Object as PropType<SheetModal>, required: true } },
  setup(props, { attrs, slots }) {
    const config = useLpConfig()
    const look = useLook()
    /*
     * The sheet's parts of the same names, with the overrides of the look, the
     * config and the modal. The panel takes this instance's only: what an app
     * or a look gives every modal's panel describes a card in the middle of the
     * screen, and a sheet has a panel of its own to describe
     * (`ui.drawer.panel`). An aside has no place in a sheet.
     */
    const ui = computed(() => {
      const own = props.modal.ui
      const merged = mergeUiConfig(mergeUiConfig(look.value.ui, config.value.ui), { modal: own ?? {} })?.modal as UiOverrides<ModalPart>
      const { aside: _aside, ...parts } = merged
      return { ...parts, panel: own?.panel }
    })
    return () => {
      const { open, title, description, dismissible, guard, history, closable, glass, draft, initialFocus, autoFocus, enterSubmits, ariaLabel, labels, scrollKey, fillBody } = props.modal
      const { aside: _aside, ...rest } = slots
      return h(
        LpDrawer,
        {
          open, title, description, dismissible, guard, history, closable, glass, draft, enterSubmits, ariaLabel, labels, scrollKey,
          initialFocus: initialFocus ?? autoFocus,
          direction: "bottom",
          fit: !fillBody,
          fill: fillBody,
          size: fillBody ? "xl" : "sm",
          ui: ui.value,
          ...attrs,
        },
        rest,
      )
    }
  },
})
