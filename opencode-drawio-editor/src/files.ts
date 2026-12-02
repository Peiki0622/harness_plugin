import type { LocationRef, OpenCodeClient } from "@opencode/client"
import type { Data } from "@opencode/client/solid"

export type DiagramFormat = "xml" | "xmlsvg" | "xmlpng"
export type InspectedDiagram =
  | { ok: true; format: DiagramFormat; payload: string }
  | { ok: false; reason: string }
export type DiskBytesDecision =
  | { action: "none" }
  | { action: "reload"; bytes: Uint8Array }
  | { action: "conflict"; bytes: Uint8Array }

export const BLANK_XML =
  '<mxfile><diagram id="page-1" name="Page-1"><mxGraphModel dx="1000" dy="600" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="827" pageHeight="1169"><root><mxCell id="0"/><mxCell id="1" parent="0"/></root></mxGraphModel></diagram></mxfile>\n'

export const BLANK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1" content="${BLANK_XML.trim().replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")}"/>\n`

const PNG_MAGIC = [137, 80, 78, 71, 13, 10, 26, 10]

export function nameOf(path: string) {
  return path.slice(path.lastIndexOf("/") + 1)
}

export function isDiagramPath(path: string) {
  const lower = path.toLowerCase()
  return (
    lower.endsWith(".drawio") ||
    lower.endsWith(".dio") ||
    lower.endsWith(".drawio.svg") ||
    lower.endsWith(".drawio.png")
  )
}

export function isEditablePath(path: string) {
  const lower = path.toLowerCase()
  return isDiagramPath(lower) || lower.endsWith(".svg") || lower.endsWith(".png")
}

export function formatOf(path: string): DiagramFormat {
  const lower = path.toLowerCase()
  if (lower.endsWith(".png")) return "xmlpng"
  if (lower.endsWith(".svg")) return "xmlsvg"
  return "xml"
}

export function stemOf(path: string) {
  return path.replace(/\.(drawio\.svg|drawio\.png|drawio|dio)$/i, "")
}

export function normalizeNewPath(raw: string) {
  const trimmed = raw.trim().replace(/^[./\\]+/, "").replaceAll("\\", "/")
  return isDiagramPath(trimmed) ? trimmed : `${trimmed}.drawio`
}

export function resolveLinkPath(href: string, root: string, base = ""): string | undefined {
  if (/^(https?:|mailto:|data:)/i.test(href)) return undefined
  let target = href.split(/[?#]/, 1)[0]
  if (target.startsWith("file://")) {
    try {
      target = decodeURIComponent(new URL(target).pathname)
    } catch {
      return undefined
    }
  }
  target = target.replaceAll("\\", "/")
  const cleanRoot = root.replaceAll("\\", "/").replace(/\/+$/, "")
  if (target.startsWith("/")) {
    if (!cleanRoot || !target.startsWith(`${cleanRoot}/`)) return undefined
    target = target.slice(cleanRoot.length + 1)
  } else if (base) {
    target = `${base.replaceAll("\\", "/").replace(/\/+$/, "")}/${target}`
  }
  const out: string[] = []
  for (const part of target.split("/")) {
    if (!part || part === ".") continue
    if (part === "..") {
      if (out.length === 0) return undefined
      out.pop()
    } else {
      out.push(part)
    }
  }
  return out.length > 0 ? out.join("/") : undefined
}

export function toBase64(bytes: Uint8Array): string {
  let bin = ""
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  return btoa(bin)
}

export function fromBase64(b64: string): Uint8Array {
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

export function hasEmbeddedPngModel(bytes: Uint8Array): boolean {
  if (bytes.length < 20) return false
  for (let i = 0; i < PNG_MAGIC.length; i++) {
    if (bytes[i] !== PNG_MAGIC[i]) return false
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const decoder = new TextDecoder("latin1")
  let pos = 8
  while (pos + 12 <= bytes.length) {
    const len = view.getUint32(pos, false)
    const start = pos + 8
    const end = start + len
    if (end + 4 > bytes.length) return false
    const type = decoder.decode(bytes.subarray(pos + 4, start))
    if (type === "tEXt" || type === "zTXt") {
      const zero = bytes.subarray(start, end).indexOf(0)
      if (zero > 0) {
        const key = decoder.decode(bytes.subarray(start, start + zero))
        if (key === "mxfile" || key === "mxGraphModel") return true
      }
    }
    if (type === "IDAT" || type === "IEND") break
    pos = end + 4
  }
  return false
}

export function inspectDiagram(path: string, bytes: Uint8Array): InspectedDiagram {
  const format = formatOf(path)
  if (format === "xmlpng") {
    if (!hasEmbeddedPngModel(bytes)) {
      return { ok: false, reason: "这张 PNG 图片里没有可编辑的流程图结构，未加载以防破坏原图。" }
    }
    return { ok: true, format, payload: `data:image/png;base64,${toBase64(bytes)}` }
  }
  if (bytes.includes(0)) {
    return { ok: false, reason: "这不是纯文字流程图文件，不能直接修改。" }
  }
  let text: string
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes).trimStart()
  } catch {
    return { ok: false, reason: "这不是有效的 UTF-8 流程图文件，不能直接修改。" }
  }
  if (format === "xmlsvg") {
    const valid = /<svg[\s>]/i.test(text) && text.includes("content=") && (text.includes("mxfile") || text.includes("mxGraphModel"))
    return valid
      ? { ok: true, format, payload: text }
      : { ok: false, reason: "这张 SVG 矢量图里没有可编辑的流程图结构，未加载以防破坏原图。" }
  }
  return text.includes("<mxfile") || text.includes("<mxGraphModel")
    ? { ok: true, format, payload: text }
    : { ok: false, reason: "这个文件里没有识别到可编辑的流程图内容。" }
}

export function encodeExport(format: DiagramFormat, exported: string): Uint8Array {
  if (format === "xmlpng") {
    const comma = exported.indexOf(",")
    return fromBase64(comma >= 0 ? exported.slice(comma + 1) : exported)
  }
  return new TextEncoder().encode(exported.endsWith("\n") ? exported : `${exported}\n`)
}

export function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false
  }
  return true
}

export function resolveDiskBytes(saved: Uint8Array, dirty: boolean, incoming: Uint8Array): DiskBytesDecision {
  if (sameBytes(saved, incoming)) return { action: "none" }
  if (!dirty) return { action: "reload", bytes: incoming }
  return { action: "conflict", bytes: incoming }
}

export function workspaceDiagrams(
  client: Pick<OpenCodeClient, "file" | "experimental">,
  events: Pick<Data, "on">,
  location: LocationRef,
) {
  const root = location.directory.replace(/[\\/]+$/, "")

  return {
    root,
    async list(query = ""): Promise<string[]> {
      const q = query.trim()
      const searches = q
        ? [client.file.find({ location, query: q, type: "file", limit: 150 })]
        : [
            client.file.find({ location, query: ".drawio", type: "file", limit: 200 }),
            client.file.find({ location, query: ".dio", type: "file", limit: 100 }),
          ]
      const results = await Promise.all(searches)
      const accept = q ? isEditablePath : isDiagramPath
      const seen = new Set<string>()
      for (const res of results) {
        for (const item of res.data) {
          if (accept(item.path)) seen.add(item.path)
        }
      }
      return [...seen].sort((a, b) => a.localeCompare(b))
    },
    async exists(path: string): Promise<boolean> {
      const slash = path.lastIndexOf("/")
      const dir = slash < 0 ? "." : path.slice(0, slash)
      const name = slash < 0 ? path : path.slice(slash + 1)
      try {
        const { data } = await client.file.list({ location, path: dir })
        return data.some(item => item.type === "file" && nameOf(item.path.replace(/\/$/, "")) === name)
      } catch {
        return false
      }
    },
    readBytes(path: string): Promise<Uint8Array> {
      return client.file.read({ location, path })
    },
    async writeBytes(path: string, bytes: Uint8Array) {
      await client.experimental.file.write({ location, path, payload: bytes })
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
