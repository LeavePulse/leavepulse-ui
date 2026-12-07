import { reactive } from "vue"
import { LpBadge, LpIcon, LpNotificationBell, type NotificationItem, useToast } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "NotificationBell",
  description:
    "Icon button with an unread badge that opens the notification feed (LpNotificationFeed) in a popover; right-click the bell for quick actions.\n\n- Feed: All / Unread tabs (plus your own `categories`), rows grouped by day, and per-row quick actions on hover or focus (read / unread, dismiss; ↑ ↓ move between rows, Delete dismisses).\n- Rows: a row can lead with its sender (`actor`), carry its own buttons (`actions`: Approve / Decline done in place, an async `onSelect` shows the button busy) and, once handled, say what became of it (`outcome`).\n- Long bodies: cut to `bodyLines` (2) lines; where text was actually cut, a Show more / Show less toggle opens it in place with an eased height (`expandable: false` only cuts).\n- `itemMenu` adds right-click entries per row; `hasMore` + `@load-more` page the feed; `allLink` and `@settings` add a footer link and a gear.\n- Data in, events out: no fetching inside. Tabs filter `items` locally, or bind `v-model:filter` to fetch per tab.",
  components: { LpNotificationBell, LpIcon, LpBadge },
  state: () => {
    const toast = useToast()
    const ago = (ms: number) => new Date(Date.now() - ms).toISOString()
    const s = reactive({
      items: [
        {
          id: "1",
          title: "Anna requested access to ger-01-p",
          body: "Read-only access to the production host, for the incident review.",
          actor: { name: "Anna Petrova" },
          icon: "lucide:key-round",
          tone: "warning",
          category: "requests",
          createdAt: ago(2 * 60_000),
          read: false,
          actions: [
            { label: "Approve", variant: "primary", onSelect: (n: NotificationItem) => s.resolve(n.id, "Approved") },
            { label: "Decline", onSelect: (n: NotificationItem) => s.resolve(n.id, "Declined") },
          ],
        },
        {
          id: "2",
          title: "Certificate expiring",
          body: "leavepulse.dev renews in 3 days.",
          icon: "lucide:shield-alert",
          tone: "danger",
          createdAt: ago(3 * 3_600_000),
          read: false,
          actions: [{ label: "Renew now", variant: "primary", icon: "lucide:refresh-cw", onSelect: () => toast.success("Renewal started") }],
        },
        {
          id: "notes",
          title: "What changed in 2.4",
          body: "What changed: exports keep the table's filters and column order; the search box remembers the last query per page; dark mode follows the system on every page; large uploads resume after a dropped connection; and the activity log can be filtered by person.",
          icon: "lucide:gift",
          createdAt: ago(5 * 3_600_000),
          read: true,
        },
        {
          id: "3",
          title: "Mark commented on Deploy #482",
          body: "“Looks good, merging after the canary.”",
          actor: { name: "Mark Ivanov" },
          icon: "lucide:message-square",
          category: "mentions",
          createdAt: ago(26 * 3_600_000),
          read: true,
        },
        {
          id: "4",
          title: "Invoice available",
          body: "Your June invoice is ready to view.",
          icon: "lucide:receipt-text",
          createdAt: ago(3 * 86_400_000),
          read: true,
        },
      ] as NotificationItem[],
      page: 0,
      loadingMore: false,
      resolve(id: string, outcome: string) {
        // An answer takes a round-trip: the button shows it busy meanwhile.
        return new Promise<void>((done) =>
          setTimeout(() => {
            const n = s.items.find((x) => x.id === id)
            if (n) n.outcome = outcome
            done()
          }, 700),
        )
      },
      markRead(id: string) {
        const n = s.items.find((x) => x.id === id)
        if (n) n.read = true
      },
      markUnread(id: string) {
        const n = s.items.find((x) => x.id === id)
        if (n) n.read = false
      },
      markAllRead() {
        for (const n of s.items) n.read = true
      },
      dismiss(id: string) {
        s.items = s.items.filter((x) => x.id !== id)
      },
      clear() {
        s.items = []
      },
      settings() {
        toast.info("Open notification settings")
      },
      loadMore() {
        s.loadingMore = true
        setTimeout(() => {
          s.page++
          s.items.push({
            id: `old-${s.page}`,
            title: `Weekly report #${40 - s.page}`,
            body: "Uptime 99.98%, 2 incidents.",
            icon: "lucide:bar-chart-3",
            createdAt: ago((7 + s.page * 7) * 86_400_000),
            read: true,
          })
          s.loadingMore = false
        }, 600)
      },
      itemMenu: (n: NotificationItem) => [{ label: "Copy link", icon: "lucide:link", onSelect: () => toast.success(`Copied ${n.id}`) }],
      categories: [
        { value: "requests", label: "Requests" },
        { value: "mentions", label: "Mentions" },
      ],
    })
    return s
  },
  template: `<div class="flex items-center gap-4">
  <LpNotificationBell
    :items="items"
    :categories="categories"
    :item-menu="itemMenu"
    :has-more="page < 3"
    :loading-more="loadingMore"
    all-link="#notifications"
    @mark-read="markRead"
    @mark-unread="markUnread"
    @mark-all-read="markAllRead"
    @dismiss="dismiss"
    @clear="clear"
    @settings="settings"
    @load-more="loadMore"
  />
  <span class="text-sm text-muted">← click to open · hover a row · right-click for more</span>
</div>`,
  thumb: `<div class="flex items-start gap-2">
  <div class="relative grid size-8 place-items-center rounded-control text-ink">
    <LpIcon name="lucide:bell" :size="18" />
    <LpBadge tone="danger" class="absolute -right-1 -top-1 min-w-4 justify-center px-1 py-0 text-[10px] leading-4 transition duration-300" :class="tUnread ? '' : 'scale-50 opacity-0'">{{ tUnread || 1 }}</LpBadge>
  </div>
  <div class="w-60 rounded-control border border-line bg-surface-overlay shadow-panel">
    <div class="flex items-center justify-between px-3 py-2"><span class="text-sm font-semibold text-ink">Notifications</span><span class="text-xs font-medium text-brand">Mark all read</span></div>
    <div class="flex flex-col gap-0.5 px-2 pb-2">
      <div class="flex items-start gap-2.5 rounded-control px-2 py-1.5 transition-colors duration-300" :class="tUnread ? 'bg-brand-soft/35' : ''">
        <span class="grid size-7 shrink-0 place-items-center rounded-control bg-action-soft text-action"><LpIcon name="lucide:check-circle" :size="15" /></span>
        <span class="min-w-0 flex-1"><span class="flex items-center gap-1.5"><span class="truncate text-sm font-medium text-ink">Payment received</span><span class="size-1.5 shrink-0 rounded-full bg-brand transition-opacity duration-300" :class="tUnread ? '' : 'opacity-0'" /></span><span class="block text-[11px] text-muted/70">2 min ago</span></span>
      </div>
      <div class="flex items-start gap-2.5 rounded-control px-2 py-1.5">
        <span class="grid size-7 shrink-0 place-items-center rounded-control bg-surface-soft text-muted"><LpIcon name="lucide:receipt-text" :size="15" /></span>
        <span class="min-w-0 flex-1"><span class="block truncate text-sm font-medium text-muted-strong">Invoice available</span><span class="block text-[11px] text-muted/70">2 days ago</span></span>
      </div>
    </div>
  </div>
</div>`,
  thumbLoop: { every: 2000, frames: [{ tUnread: 2 }, { tUnread: 0 }] },
} satisfies EntryDef
