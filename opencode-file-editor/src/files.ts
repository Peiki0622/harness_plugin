import type { LocationRef, OpenCodeClient } from "@opencode/client"
import type { Data } from "@opencode/client/solid"

export type Entry = { path: string; name: string; directory: boolean }
export type LoadedFile = { kind: "text"; text: string } | { kind: "binary" }
export type DiskDecision =
  | { action: "none" }
  | { action: "reload"; text: string }
  | { action: "synced" }
  | { action: "conflict"; disk: string }

export function nameOf(path: string) {
  return path.slice(path.lastIndexOf("/") + 1)
}

export function decodeFile(bytes: Uint8Array): LoadedFile {
  if (bytes.includes(0)) return { kind: "binary" }
  try {
    return { kind: "text", text: new TextDecoder("utf-8", { fatal: true }).decode(bytes) }
  } catch {
    return { kind: "binary" }
  }
}

export function resolveDiskUpdate(saved: string, draft: string, incoming: string): DiskDecision {
  if (incoming === saved) return { action: "none" }
  if (draft === saved) return { action: "reload", text: incoming }
  if (incoming === draft) return { action: "synced" }
  return { action: "conflict", disk: incoming }
}

export function selectionAt(text: string, from: number, to: number) {
  if (from === to) return {}
  const before = text.slice(0, from).split("\n")
  const until = text.slice(0, to).split("\n")
  return {
    preview: text.slice(from, to),
    selection: {
      startLine: before.length,
      startChar: before.at(-1)!.length,
      endLine: until.length,
      endChar: until.at(-1)!.length,
    },
  }
}

export function workspaceFiles(
  client: Pick<OpenCodeClient, "file" | "experimental">,
  events: Pick<Data, "on">,
  location: LocationRef,
) {
  const root = location.directory.replace(/[\\/]+$/, "")

  return {
    async list(dir = "."): Promise<Entry[]> {
      const { data } = await client.file.list({ location, path: dir })
      return data
        .map(item => {
          const path = item.path.replace(/\/$/, "")
          return { path, name: nameOf(path), directory: item.type === "directory" }
        })
        .sort((a, b) => (a.directory !== b.directory ? (a.directory ? -1 : 1) : a.name.localeCompare(b.name)))
    },
    async search(query: string): Promise<string[]> {
      const { data } = await client.file.find({ location, query, type: "file", limit: 50 })
      return data.map(item => item.path)
    },
    async read(path: string): Promise<LoadedFile> {
      return decodeFile(await client.file.read({ location, path }))
    },
    async write(path: string, text: string) {
      await client.experimental.file.write({ location, path, payload: new TextEncoder().encode(text) })
    },
    watch(path: string, onChange: () => void) {
      const target = `${root}/${path}`
      void client.experimental.file.watch({ location, path })
      const stop = events.on("filesystem.changed", event => {
        if (event.data.file === target && event.data.event !== "unlink") onChange()
      })
      return () => {
        stop()
        void client.experimental.file.unwatch({ location, path })
      }
    },
  }
}
