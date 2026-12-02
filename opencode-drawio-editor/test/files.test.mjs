import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { createServer } from "node:net"
import { join } from "node:path"
import { test } from "node:test"
import { OpenCode } from "@opencode/client"
import {
  BLANK_SVG,
  BLANK_XML,
  encodeExport,
  formatOf,
  inspectDiagram,
  isDiagramPath,
  isEditablePath,
  normalizeNewPath,
  resolveDiskBytes,
  resolveLinkPath,
  sameBytes,
  stemOf,
  toBase64,
  workspaceDiagrams,
} from "../src/files.ts"

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = createServer()
    srv.listen(0, "127.0.0.1", () => {
      const port = srv.address().port
      srv.close(() => resolve(port))
    })
    srv.on("error", reject)
  })
}

function pngChunk(type, payload) {
  const out = new Uint8Array(12 + payload.length)
  const view = new DataView(out.buffer)
  view.setUint32(0, payload.length, false)
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i)
  out.set(payload, 8)
  return out
}

function buildTestPng(withEmbeddedXml) {
  const magic = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])
  const ihdr = pngChunk("IHDR", new Uint8Array(13))
  const textPayload = new TextEncoder().encode(`mxfile\0${encodeURIComponent(BLANK_XML)}`)
  const text = withEmbeddedXml ? pngChunk("tEXt", textPayload) : new Uint8Array()
  const idat = pngChunk("IDAT", new Uint8Array([1, 2, 3, 4]))
  const iend = pngChunk("IEND", new Uint8Array())
  const total = magic.length + ihdr.length + text.length + idat.length + iend.length
  const out = new Uint8Array(total)
  let offset = 0
  for (const part of [magic, ihdr, text, idat, iend]) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

test("识别流程图后缀、新建路径补全、导出前缀与链接路径解析", () => {
  assert.equal(isDiagramPath("docs/arch.drawio"), true)
  assert.equal(isDiagramPath("docs/arch.dio"), true)
  assert.equal(isDiagramPath("docs/arch.drawio.svg"), true)
  assert.equal(isDiagramPath("docs/arch.drawio.png"), true)
  assert.equal(isDiagramPath("docs/plain.svg"), false)
  assert.equal(isEditablePath("docs/plain.svg"), true)
  assert.equal(isEditablePath("docs/plain.png"), true)

  assert.equal(formatOf("a.drawio"), "xml")
  assert.equal(formatOf("a.drawio.svg"), "xmlsvg")
  assert.equal(formatOf("a.drawio.png"), "xmlpng")
  assert.equal(stemOf("docs/flow.drawio.svg"), "docs/flow")
  assert.equal(stemOf("docs/flow.drawio"), "docs/flow")
  assert.equal(normalizeNewPath(" ./docs/pipeline "), "docs/pipeline.drawio")
  assert.equal(normalizeNewPath("docs/pipeline.drawio.svg"), "docs/pipeline.drawio.svg")

  assert.equal(resolveLinkPath("sub/top.drawio#page=2", "/work/proj", "docs"), "docs/sub/top.drawio")
  assert.equal(resolveLinkPath("/work/proj/docs/top.drawio.png", "/work/proj"), "docs/top.drawio.png")
  assert.equal(resolveLinkPath("file:///work/proj/a%20b.drawio", "/work/proj"), "a b.drawio")
  assert.equal(resolveLinkPath("https://example.com/a.drawio", "/work/proj"), undefined)
  assert.equal(resolveLinkPath("../../outside.drawio", "/work/proj", "docs"), undefined)
})

test("校验内嵌流程图结构，拦截无内嵌结构的普通 SVG 与 PNG", () => {
  const xmlChecked = inspectDiagram("arch.drawio", new TextEncoder().encode(BLANK_XML))
  assert.equal(xmlChecked.ok, true)
  assert.equal(xmlChecked.format, "xml")

  const svgChecked = inspectDiagram("arch.drawio.svg", new TextEncoder().encode(BLANK_SVG))
  assert.equal(svgChecked.ok, true)
  assert.equal(svgChecked.format, "xmlsvg")

  const plainSvg = inspectDiagram("icon.drawio.svg", new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/></svg>'))
  assert.equal(plainSvg.ok, false)

  const drawioPng = buildTestPng(true)
  const pngChecked = inspectDiagram("arch.drawio.png", drawioPng)
  assert.deepEqual(pngChecked, {
    ok: true,
    format: "xmlpng",
    payload: `data:image/png;base64,${toBase64(drawioPng)}`,
  })

  const plainPng = inspectDiagram("shot.drawio.png", buildTestPng(false))
  assert.equal(plainPng.ok, false)
})

test("把画布导出的 XML、SVG 与 PNG 数据还原为落盘字节", () => {
  const xmlBytes = encodeExport("xml", "<mxfile/>")
  assert.equal(new TextDecoder().decode(xmlBytes), "<mxfile/>\n")

  const rawPng = buildTestPng(true)
  const decodedPng = encodeExport("xmlpng", `data:image/png;base64,${toBase64(rawPng)}`)
  assert.equal(sameBytes(decodedPng, rawPng), true)
})

test("逐字节比对外部修改，未保存时不覆盖正在画的内容", () => {
  const v1 = new Uint8Array([1, 2, 3])
  const v2 = new Uint8Array([1, 2, 4])

  assert.deepEqual(resolveDiskBytes(v1, false, new Uint8Array([1, 2, 3])), { action: "none" })
  assert.deepEqual(resolveDiskBytes(v1, false, v2), { action: "reload", bytes: v2 })
  assert.deepEqual(resolveDiskBytes(v1, true, v2), { action: "conflict", bytes: v2 })
})

test("通过真实 OpenCode 服务列出、判存、读写并监听流程图文件", async () => {
  const dir = mkdtempSync("/tmp/opencode/dre-test-")
  writeFileSync(join(dir, "readme.md"), "# demo\n")
  writeFileSync(join(dir, "plain.png"), buildTestPng(false))

  const port = await freePort()
  const proc = spawn("opencode", ["serve", "--hostname", "127.0.0.1", "--port", String(port)], {
    env: { ...process.env, OPENCODE_SERVER_PASSWORD: "test" },
    stdio: ["ignore", "pipe", "pipe"],
  })
  await new Promise(resolve => proc.stdout.on("data", chunk => {
    if (String(chunk).includes(String(port))) resolve()
  }))

  const ac = new AbortController()
  const listeners = new Set()
  const client = OpenCode.make({
    baseUrl: `http://127.0.0.1:${port}`,
    headers: { Authorization: "Basic " + Buffer.from("opencode:test").toString("base64") },
  })
  const pump = (async () => {
    for await (const ev of client.event.subscribe({ types: ["filesystem.changed"], signal: ac.signal })) {
      if (ev.type === "filesystem.changed") for (const fn of listeners) fn(ev)
    }
  })().catch(() => {})

  const events = {
    on(_type, fn) {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
  }

  try {
    await new Promise(r => setTimeout(r, 250))
    const ws = workspaceDiagrams(client, events, { directory: dir })
    const rawXml = new TextEncoder().encode(BLANK_XML)
    const rawSvg = new TextEncoder().encode(BLANK_SVG)
    await ws.writeBytes("docs/arch.drawio", rawXml)
    await ws.writeBytes("docs/arch.drawio.svg", rawSvg)

    assert.equal(await ws.exists("docs/arch.drawio"), true)
    assert.equal(await ws.exists("docs/missing.drawio"), false)

    const listed = await ws.list()
    assert.deepEqual(listed, ["docs/arch.drawio", "docs/arch.drawio.svg"])

    const filtered = await ws.list("plain.png")
    assert.deepEqual(filtered, ["plain.png"])

    const readBack = await ws.readBytes("docs/arch.drawio")
    assert.equal(sameBytes(readBack, rawXml), true)

    let changed = 0
    const stop = ws.watch("docs/arch.drawio", () => { changed += 1 })
    await new Promise(r => setTimeout(r, 150))
    const updated = new TextEncoder().encode(BLANK_XML.replace("Page-1", "Page-2"))
    writeFileSync(join(dir, "docs/arch.drawio"), updated)
    for (let i = 0; i < 20 && changed === 0; i++) await new Promise(r => setTimeout(r, 100))
    stop()
    assert.ok(changed >= 1)
    assert.equal(sameBytes(await ws.readBytes("docs/arch.drawio"), updated), true)
  } finally {
    ac.abort()
    await pump
    proc.kill()
    rmSync(dir, { recursive: true, force: true })
  }
})
