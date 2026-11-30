import { createApp } from "vue"
import "./preview-tailwind.css" // Tailwind + kit CSS entry (preview = consumer)
import "./preview.css" // preview-only web fonts
import { lpConfig, lpPropCheck, vBusy, vHint } from "../src"
import App from "./App.vue"
import { keepScrollAcrossReloads } from "./keepScroll"
import { PreviewLink } from "./playground/demos"
import { currentLook } from "./previewLook"

// The preview's own router stands in for RouterLink/NuxtLink: internal `to` and
// "/..." hrefs on kit links navigate without a reload, as they would in an app.
// Apps register `v-hint` once, globally, like any directive.
const app = createApp(App).use(lpConfig(() => ({ linkComponent: PreviewLink, look: currentLook() }))).directive("hint", vHint).directive("busy", vBusy)
if (import.meta.env.DEV) app.use(lpPropCheck)
app.mount("#app")
keepScrollAcrossReloads()
