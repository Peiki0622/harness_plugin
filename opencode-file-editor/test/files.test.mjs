import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { createServer } from "node:net"
import { join } from "node:path"
import { test } from "node:test"
import { OpenCode } from "@opencode/client"
import { decodeFile, resolveDiskUpdate, selectionAt, workspaceFiles } from "../src/files.ts"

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

test("识别纯文字文件与非文字文件", () => {
  assert.deepEqual(decodeFile(new TextEncoder().encode("module top;\n// 时钟\nendmodule\n")), {
    kind: "text",
    text: "module top;\n// 时钟\nendmodule\n",
  })
  assert.deepEqual(decodeFile(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x00, 0x0a])), { kind: "binary" })
  assert.deepEqual(decodeFile(new Uint8Array([0xff, 0xfe, 0xfd])), { kind: "binary" })
})

test("逐字比对外部文件更新，不覆盖未保存草稿", () => {
  assert.deepEqual(resolveDiskUpdate("a = 1\n", "a = 1\n", "a = 1\n"), { action: "none" })
  assert.deepEqual(resolveDiskUpdate("a = 1\n", "a = 1\n", "a = 2\n"), { action: "reload", text: "a = 2\n" })
  assert.deepEqual(resolveDiskUpdate("a = 1\n", "a = 2\n", "a = 2\n"), { action: "synced" })
  assert.deepEqual(resolveDiskUpdate("a = 1\n", "a = 9\n", "a = 2\n"), { action: "conflict", disk: "a = 2\n" })
})

test("计算选中代码的行列范围", () => {
  const code = "first\nsecond line\nthird\n"
  assert.deepEqual(selectionAt(code, 3, 3), {})
  assert.deepEqual(selectionAt(code, 6, 20), {
    preview: "second line\nth",
    selection: { startLine: 2, startChar: 0, endLine: 3, endChar: 2 },
  })
})

test("通过真实 OpenCode 服务列目录、搜索、读写并监听外部改动", async () => {
  const dir = mkdtempSync("/tmp/opencode/wse-test-")
  writeFileSync(join(dir, "main.py"), "x = 1\n")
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
    const ws = workspaceFiles(client, events, { directory: dir })
    await ws.write("rtl/alu.sv", "module alu;\nendmodule\n")

    const rootEntries = await ws.list(".")
    assert.deepEqual(rootEntries, [
      { path: "rtl", name: "rtl", directory: true },
      { path: "main.py", name: "main.py", directory: false },
    ])

    const hits = await ws.search("alu")
    assert.deepEqual(hits, ["rtl/alu.sv"])

    const loaded = await ws.read("rtl/alu.sv")
    assert.deepEqual(loaded, { kind: "text", text: "module alu;\nendmodule\n" })

    let changed = 0
    const stop = ws.watch("main.py", () => { changed += 1 })
    await new Promise(r => setTimeout(r, 150))
    writeFileSync(join(dir, "main.py"), "x = 2\n")
    for (let i = 0; i < 20 && changed === 0; i++) await new Promise(r => setTimeout(r, 100))
    stop()
    assert.ok(changed >= 1)
    assert.deepEqual(await ws.read("main.py"), { kind: "text", text: "x = 2\n" })
  } finally {
    ac.abort()
    await pump
    proc.kill()
    rmSync(dir, { recursive: true, force: true })
  }
})
