// The letter the preview's Email page shows, made by the converter itself:
// it runs on a server, so the page gets its result rather than the converter.
import { writeFileSync } from "node:fs"
import { createServer } from "vite"

const server = await createServer({ server: { middlewareMode: true, hmr: false, watch: null }, appType: "custom", logLevel: "error", optimizeDeps: { noDiscovery: true } })
try {
  const { renderEmail } = await server.ssrLoadModule("/src/email/index.ts")
  const { default: Receipt } = await server.ssrLoadModule("/preview/email/Receipt.vue")
  const letter = await renderEmail(Receipt, {
    props: { server: "Survival", price: "$8.80", pay: "https://example.com/pay" },
    subject: "The payment for Survival did not go through",
    preview: "The server works until 2 February.",
  })
  const images = letter.images.map((image) => ({ ...image, content: Buffer.from(image.content).toString("base64") }))
  writeFileSync("preview/email/receipt.json", `${JSON.stringify({ ...letter, images }, null, 1)}\n`)
  console.log(`gen-email-sample: ${letter.size} bytes, ${images.length} pictures, ${letter.warnings.length} warnings`)
} finally {
  await server.close()
}
