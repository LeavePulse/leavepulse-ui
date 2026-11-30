import { reactive, ref } from "vue"

/*
 * What a component says to a screen reader, for LpLiveRegion to read out.
 *
 *   const live = useAnnounce()
 *   live.say(`Copied ${path}`)
 *   <LpLiveRegion :text="live.text" />
 *
 * A live region reads a change of its text, so the same message twice in a row
 * (copied the same path again, the same pack picked, "Done" after a second
 * refresh) used to be read once: say() alternates an invisible mark at the end
 * so a repeat is a change too.
 */
export interface Announcer {
  /** The current message, for LpLiveRegion. */
  readonly text: string
  /** Read this out (again, if it is the same as last time). An empty string clears it. */
  say: (text: string) => void
  clear: () => void
}

const MARK = "​"

export function useAnnounce(): Announcer {
  const text = ref("")
  let marked = false
  function say(next: string) {
    if (next && next === text.value.replace(MARK, "")) {
      marked = !marked
      text.value = marked ? next + MARK : next
      return
    }
    marked = false
    text.value = next
  }
  return reactive({ text, say, clear: () => say("") }) as Announcer
}
