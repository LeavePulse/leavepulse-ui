import { reactive } from "vue"
import { LpAvatar } from "../../../../src"
import avatarSample from "../../../assets/avatar-sample.png"
import type { EntryDef } from "../shared"

export default {
  name: "Avatar",
  description: "User image with an initials fallback, in three sizes.\n\n- Shape: `shape` switches between people (circle) and things (soft/square); `ring` adds a hairline.\n- Name: `name` gives the initials and the `alt`; with `alt=\"\"` beside the written name it is not read twice.\n- A changed picture fades in over the old one.\n- Icon: `icon` replaces the initials for things with no name worth abbreviating.\n- Menu: `menuItems` gives a right-click account menu, headed by `alt` and the picture (`menuTitle`/`menuSubtitle` override).\n- The avatar is wrapped the same way with or without items, so a menu that arrives after the first render does not remount it (the one marked \"late menu\").",
  components: { LpAvatar },
  state: () => {
    const s = reactive({
      avatarSample,
      accountMenu: [
        { label: "View profile", icon: "lucide:user" },
        { label: "Account settings", icon: "lucide:settings" },
        { label: "Sign out", icon: "lucide:log-out", danger: true, separatorBefore: true },
      ],
      lateMenu: [] as object[],
      loadMenu() {
        if (s.lateMenu.length) return
        setTimeout(() => (s.lateMenu = s.accountMenu), 600)
      },
    })
    return s
  },
  template: `<div class="flex flex-wrap items-center gap-3">
  <LpAvatar size="sm" :src="avatarSample" alt="THEROER" />
  <LpAvatar size="md" :src="avatarSample" alt="THEROER" />
  <LpAvatar size="lg" :src="avatarSample" alt="THEROER" ring />
  <LpAvatar size="md" :src="avatarSample" alt="THEROER" shape="soft" />
  <LpAvatar size="md" :src="avatarSample" alt="THEROER" shape="square" />
  <!-- No src: the initials carry it. -->
  <LpAvatar size="md" fallback="LP" />
  <LpAvatar size="md" name="Ada Lovelace" />
  <LpAvatar size="md" icon="lucide:globe" shape="soft" />
  <LpAvatar size="lg" alt="System Admin" :menu-items="accountMenu" menu-subtitle="admin@leavepulse.io" />
  <LpAvatar size="lg" :src="avatarSample" alt="THEROER" :menu-items="lateMenu" @mouseenter="loadMenu" />
  <span class="text-sm text-muted">right-click the last two (the last: late menu, loaded on hover) →</span>
</div>`,
  thumb: `<div class="flex items-center gap-3">
  <LpAvatar size="lg" :src="avatarSample" alt="THEROER" ring />
  <LpAvatar size="md" :src="avatarSample" alt="THEROER" shape="soft" />
  <LpAvatar size="md" fallback="LP" />
  <LpAvatar size="md" icon="lucide:globe" shape="soft" />
  <LpAvatar size="sm" :alt="tName" />
</div>`,
  thumbLoop: { every: 1700, frames: [{ tName: "Ada Lovelace" }, { tName: "Grace Hopper" }, { tName: "Linus Torvalds" }] },
} satisfies EntryDef
