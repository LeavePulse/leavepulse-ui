/**
 * Folders dropped from the desktop.
 *
 * A drop carries folders only as entries (`webkitGetAsEntry()`), and the list
 * of items is emptied as soon as the drop event is over, so the entries are
 * taken synchronously, inside the handler, and read afterwards. `files` of the
 * same drop lists a folder as a file of its own (empty, with no type) in
 * Chromium, so the loose files are taken from the entries too, never from
 * `files`, when any folder is in the drop.
 *
 * A folder's files come back with their path inside it ("mods/a/b.jar"), in
 * the order the browser reads them. `readEntries` hands a directory out in
 * batches (100 in Chromium), so it is called until it returns nothing.
 * Nothing here filters by kind or size: a folder is taken as it is, and the
 * app decides what to keep.
 */

export interface DroppedFile {
  file: File
  path: string
}

export interface DroppedFolder {
  name: string
  files: DroppedFile[]
}

export interface DropSplit {
  files: File[]
  folders: Promise<DroppedFolder[]>
  hasFolders: boolean
}

type Entry = FileSystemEntry
type DirEntry = FileSystemDirectoryEntry

const isDir = (entry: Entry): entry is DirEntry => entry.isDirectory
const isFileEntry = (entry: Entry): entry is FileSystemFileEntry => entry.isFile

function fileOf(entry: FileSystemFileEntry): Promise<File> {
  return new Promise((resolve, reject) => entry.file(resolve, reject))
}

function batch(reader: FileSystemDirectoryReader): Promise<Entry[]> {
  return new Promise((resolve, reject) => reader.readEntries(resolve, reject))
}

async function children(dir: DirEntry): Promise<Entry[]> {
  const reader = dir.createReader()
  const all: Entry[] = []
  for (;;) {
    const next = await batch(reader)
    if (!next.length) return all
    all.push(...next)
  }
}

async function walk(dir: DirEntry, prefix: string, out: DroppedFile[]): Promise<void> {
  for (const entry of await children(dir)) {
    const path = `${prefix}${entry.name}`
    if (isDir(entry)) await walk(entry, `${path}/`, out)
    else if (isFileEntry(entry)) out.push({ file: await fileOf(entry), path })
  }
}

/** Read one dropped folder through, its files with their path inside it. */
export async function readFolder(dir: DirEntry): Promise<DroppedFolder> {
  const files: DroppedFile[] = []
  await walk(dir, `${dir.name}/`, files)
  return { name: dir.name, files }
}

/**
 * Split a drop into its loose files and its folders. Call it inside the drop
 * handler, before any await.
 */
export function splitDrop(data: DataTransfer): DropSplit {
  const entries = Array.from(data.items ?? [])
    .filter((item) => item.kind === "file")
    .map((item) => item.webkitGetAsEntry?.() ?? null)
  const dirs = entries.filter((entry): entry is DirEntry => !!entry && isDir(entry))
  if (!dirs.length) return { files: Array.from(data.files), folders: Promise.resolve([]), hasFolders: false }
  const loose = entries.filter((entry): entry is FileSystemFileEntry => !!entry && isFileEntry(entry))
  const looseNames = new Set(loose.map((entry) => entry.name))
  const files = Array.from(data.files).filter((file) => looseNames.has(file.name))
  return { files, folders: Promise.all(dirs.map(readFolder)), hasFolders: true }
}
