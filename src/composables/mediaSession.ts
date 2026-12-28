/*
 * The system's media keys have one owner on a page: the player that started
 * last. A player asks for them as sound begins, never as it loads, and one
 * that closes gives back only what is still its own.
 */
export interface MediaSessionClaim {
  take(): void
  release(): void
}

export interface MediaSessionOwner {
  actions: readonly (readonly [MediaSessionAction, MediaSessionActionHandler])[]
  /** Keeps the title and the place up to date while the keys are held; answers how to stop. */
  follow: (session: MediaSession) => (() => void)[]
}

let owner: { claim: MediaSessionClaim; stop: () => void } | null = null

/** Null where the browser has no media session. */
export function claimMediaSession(given: MediaSessionOwner): MediaSessionClaim | null {
  if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return null
  const session = navigator.mediaSession
  const set = (name: MediaSessionAction, run: MediaSessionActionHandler | null) => {
    // A browser that does not know an action throws on it.
    try {
      session.setActionHandler(name, run)
    } catch {
      return
    }
  }
  const claim: MediaSessionClaim = {
    take() {
      if (owner?.claim === claim) return
      owner?.stop()
      for (const [name, run] of given.actions) set(name, run)
      const stops = given.follow(session)
      owner = { claim, stop: () => stops.forEach((stop) => stop()) }
    },
    release() {
      if (owner?.claim !== claim) return
      owner.stop()
      owner = null
      session.metadata = null
      session.playbackState = "none"
      for (const [name] of given.actions) set(name, null)
    },
  }
  return claim
}
