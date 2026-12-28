# Several players on one page

For an app with more than one audio player; with one, nothing changes.

- **Players with the same `remember` share the volume, mute and speed as they
  change.** Before, each read them once and wrote over the other's. The default
  name counts: two players made without `remember` are now one in this. A code
  that copied them from player to player can go. To keep one apart give it a
  name (`remember: "preview"`) or `remember: false`.
- **Shuffle and repeat stay each player's own**, as before.
- **Media keys and the lock screen are taken when a player starts to play**, not
  when it loads a track, and go to the one that started last. `mediaSession:
  false` on the others, set to keep them away from the keys, is no longer needed.
- New and opt-in: `preload: "none"`, `createMixEngine` with `PlayerTrack.parts`
  and `LpPlayerVoices` to show them, `PLAYER_RATES`, and any object with a volume as the `player` of
  `LpPlayerVolume`.
