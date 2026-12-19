import { computed, inject, provide, shallowRef, triggerRef, type InjectionKey } from "vue"
import { placeLabels, type GraphBox, type GraphPoint, type LabelRequest } from "./topologyGraph"

export interface LabelBoard {
  set(request: LabelRequest): void
  drop(id: string): void
  spot(id: string): GraphPoint | undefined
}

const BOARD: InjectionKey<LabelBoard> = Symbol("lp-topology-labels")

/* The edge label's text is 10px: a measure of it without reading the DOM, padding included. */
const CHAR_WIDTH = 5.6
const LABEL_PAD_X = 8
const LABEL_HEIGHT = 20

export function labelSize(text: string): { width: number; height: number } {
  return { width: text.length * CHAR_WIDTH + LABEL_PAD_X, height: LABEL_HEIGHT }
}

/** For the canvas: one board its edges share, so their labels keep clear of each other and of the cards. */
export function provideLabelBoard(obstacles: () => readonly GraphBox[]): LabelBoard {
  // Written without being read: an edge sets its request from an effect, which must not come to depend on the others'.
  const entries = new Map<string, LabelRequest>()
  const requests = shallowRef(entries)
  const spots = computed(() => placeLabels([...requests.value.values()], obstacles()))
  const board: LabelBoard = {
    set(request) {
      entries.set(request.id, request)
      triggerRef(requests)
    },
    drop(id) {
      if (entries.delete(id)) triggerRef(requests)
    },
    spot: (id) => spots.value.get(id),
  }
  provide(BOARD, board)
  return board
}

export function useLabelBoard(): LabelBoard | null {
  return inject(BOARD, null)
}
