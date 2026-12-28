import { reactive } from "vue"
import { LpEmailPreview } from "../../../../src"
import receipt from "../../../email/receipt.json"
import type { EntryDef } from "../shared"

export default {
  name: "Email",
  description:
    "A letter written with the kit's components and turned into HTML every mail app shows. `renderEmail` lives apart, in `@leavepulse/ui/email`, and runs on a server or in a build script without a browser:\n\n`const { html, text, images } = await renderEmail(Receipt, { props, theme, subject, preview, lang })`\n\n- Tables and inline styles in place of flex, grid and variables; your theme and look, and the dark theme where the mail app has one.\n- Icons become pictures at twice the size, attached by `cid` or put on your own address with `images`.\n- Data is always escaped. A link has to be http, https or mailto, and a picture comes from `files` or a full address: nothing is fetched and no path in the markup is opened.\n- A field, a menu or a dialog stops the letter with the component's name in the error. `warnings` say what a mail app will not show, and `checkEmail(html)` looks over a letter made elsewhere.\n- The first letter takes about half a second, the next of its kind a few milliseconds.\n\n`LpEmailPreview` shows the result: wide or on a phone, light or dark, without pictures, as text, and its size against Gmail's limit. The letter here is `preview/email/Receipt.vue`.",
  components: { LpEmailPreview },
  state: () => reactive({ receipt }),
  template: `<LpEmailPreview :email="receipt" class="max-w-2xl" />`,
  thumb: `<div class="w-80"><LpEmailPreview :email="receipt" width="phone" :ui="{ bar: 'hidden', size: 'hidden' }" /></div>`,
} satisfies EntryDef
