/* Files a chip can show: a File in hand, or one already sent (no bytes, a URL). */

/**
 * A file that was sent and is shown again, without its bytes: a message from
 * history, an attachment kept on a server. `url` opens, copies and downloads
 * it; a picture (by `type`, or by the name's extension) shows it as the
 * thumbnail. `key` tells two files of one name apart.
 */
export interface SentFile {
  name: string
  size?: number
  type?: string
  url?: string
  key?: string
}

/** What a chip shows: a File in hand, or a sent one. */
export type ChipFile = File | SentFile

const IMAGE_NAME = /\.(png|jpe?g|gif|webp|avif|bmp|svg)$/i
/** Whether a file is a picture, by its type or, for a sent file without one, by its name. */
export function isPictureFile(file: ChipFile): boolean {
  return file.type ? file.type.startsWith("image/") : IMAGE_NAME.test(file.name)
}
/** Whether this is a File (bytes in hand) rather than a sent file. */
export function isFileObject(file: ChipFile): file is File {
  return typeof File !== "undefined" && file instanceof File
}
/** A stable key for a chip in a list. */
export function chipFileKey(file: ChipFile): string {
  if (isFileObject(file)) return `${file.name}:${file.size}:${file.lastModified}`
  return file.key ?? file.url ?? `${file.name}:${file.size ?? ""}`
}

