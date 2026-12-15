import { LpFileChips } from "../../../../src"
import type { EntryDef } from "../shared"

const PICTURE = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="96" height="64"><rect width="96" height="64" fill="#6c5ce7"/><circle cx="70" cy="20" r="10" fill="#ffd166"/></svg>')}`

export default {
  name: "FileChips",
  description:
    "Files that were sent, shown with the same chips the composer and the textarea show while attaching: a sent message's files, a ticket's attachments.\n\n- A file is a `File` in hand or a sent one, `{ name, size?, type?, url?, key? }`. A picture shows its thumbnail (an object URL made and let go for a File, its `url` for a sent one), anything else the file icon.\n- Read-only: no remove, no edit. Click, Enter or Space opens a picture large, paging through the row's pictures; right-click opens, copies the picture and downloads it (a sent file through its `url`).\n- `preview(file)` gives a smaller thumbnail URL, for a server that keeps one.",
  components: { LpFileChips },
  state: () => ({
    files: [
      { name: "storefront.svg", type: "image/svg+xml", size: 2_310, url: PICTURE },
      { name: "rota-december.pdf", size: 184_220, url: "data:application/pdf;base64,AA==" },
      { name: "notes.txt", size: 912 },
    ],
  }),
  template: `<LpFileChips :files="files" class="w-[30rem] max-w-full" />`,
  thumb: `<LpFileChips :files="files.slice(0, 2)" class="w-60" />`,
} satisfies EntryDef
