// Shared by the preview entries that came from layout.ts.

// Layout and card effects: components built from ideas seen in other kits, written from scratch.
// Each array lands in the section it is named after (see registry.ts).
export const dockItems = [
  { id: "home", label: "Home", icon: "lucide:layout-dashboard" },
  { id: "library", label: "Library", icon: "lucide:box" },
  { id: "servers", label: "Servers", icon: "lucide:server" },
  { id: "friends", label: "Friends", icon: "lucide:users" },
  { id: "downloads", label: "Downloads", icon: "lucide:download" },
  { id: "settings", label: "Settings", icon: "lucide:settings" },
]

export const memoTexts = [
  "Restart the proxy after the cert renews.",
  "Weekly backup moved to Sunday 03:00. The old cron entry is still there, disabled, in case the new one misbehaves.",
  "Ask about the GPU quota.",
  "Release notes: the launcher now resumes interrupted downloads and verifies every file before the first start, so a cut connection no longer leaves a broken instance.",
  "Pin node 18 for the panel build.",
  "Rotate the bot token on the 1st.",
  "The map server needs 6 GB of memory once the world passes 20k chunks; set the limit before the weekend event.",
  "Archive old logs.",
]

export const memoTones = ["bg-brand/12", "bg-action/12", "bg-surface-soft", "bg-success/12", "bg-warning/12"]

export function memo(n: number) {
  return { id: n, text: memoTexts[n % memoTexts.length]!, tone: memoTones[n % memoTones.length]! }
}
