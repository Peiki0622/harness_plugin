import assert from "node:assert/strict"
import Module, { createRequire } from "node:module"
import { EventEmitter } from "node:events"
import { test } from "node:test"
import * as gui from "@opencode/plugin/gui"
import * as effect from "effect"
import * as solid from "solid-js"
const { Schema } = effect
const inertWeb = new Proxy({}, { get: () => () => {} })

test("构建产物 dist/gui-experimental.cjs 可加载并打通主进程画布桥接协议", async () => {
  const createdViews = []
  class FakeWebContents extends EventEmitter {
    destroyed = false
    urls = []
    queue = []
    sent = []
    loadURL(url) {
      this.urls.push(url)
      return Promise.resolve()
    }
    executeJavaScript(code) {
      if (code === "window.__q.splice(0)") {
        return Promise.resolve(this.queue.splice(0))
      }
      const prefix = "window.__send("
      if (code.startsWith(prefix)) {
        const jsonStr = JSON.parse(code.slice(prefix.length, -1))
        this.sent.push(JSON.parse(jsonStr))
      }
      return Promise.resolve()
    }
    isDestroyed() {
      return this.destroyed
    }
    close() {
      this.destroyed = true
    }
  }

  class FakeWebContentsView {
    webContents = new FakeWebContents()
    constructor(opts) {
      this.opts = opts
      createdViews.push(this)
    }
  }

  const stubs = {
    electron: { WebContentsView: FakeWebContentsView },
    "@opencode/plugin/gui": gui,
    effect,
    "solid-js": solid,
    "solid-js/web": inertWeb,
  }
  const origLoad = Module._load
  Module._load = function patched(request, parent, isMain) {
    if (request in stubs) return stubs[request]
    return origLoad.call(this, request, parent, isMain)
  }

  try {
    const req = createRequire(import.meta.url)
    const mod = req("../dist/gui-experimental.cjs")
    const plugin = mod.default
    assert.equal(typeof plugin.setup, "function")
    assert.equal(typeof plugin.main, "function")

    let ipcToken
    let ipcImpl
    const emitted = []
    let changedCount = 0
    const cleanups = []
    const winListeners = new Map()
    const fakeWin = { id: 7 }

    plugin.main({
      id: "drawio-editor",
      windows: {
        list: () => [fakeWin],
        get: id => (id === 7 ? fakeWin : undefined),
        on(ev, fn) {
          winListeners.set(ev, fn)
          return () => winListeners.delete(ev)
        },
      },
      embeds: {
        create() {
          return {
            id: "embed-7",
            show() {},
            on: () => () => {},
            capture: async () => undefined,
            dispose() {},
          }
        },
      },
      provide(token, impl) {
        ipcToken = token
        ipcImpl = impl
        return {
          changed() {
            changedCount += 1
          },
          emit(name, payload, windowId) {
            const decoded = Schema.decodeUnknownSync(token.spec.events[name])(payload)
            emitted.push({ name, payload: decoded, windowId })
          },
          dispose() {},
        }
      },
      onCleanup(fn) {
        cleanups.push(fn)
      },
    })

    assert.equal(ipcToken.spec.id, "drawio-editor.canvas")
    assert.equal(createdViews.length, 1)
    const wc = createdViews[0].webContents
    assert.ok(wc.urls[0].startsWith("data:text/html;charset=utf-8,"))

    // 画布尚未 init 时先调用 load，应暂存并在 init 到达后自动下发
    const loadInput = Schema.decodeUnknownSync(ipcToken.spec.methods.load.input)({
      docId: 1,
      payload: "<mxfile/>",
      title: "arch.drawio",
      dark: true,
      modified: false,
    })
    ipcImpl.load(loadInput, { window: 7, signal: new AbortController().signal })
    assert.equal(wc.sent.length, 0)

    // 其它子域名加载失败不应误判整个画布挂掉
    wc.emit("did-fail-load", {}, -105, "ERR_NAME_NOT_RESOLVED", "https://apis.google.com/js/api.js")
    assert.deepEqual(Schema.decodeUnknownSync(ipcToken.spec.state)(ipcImpl.state(7)), {
      embedId: "embed-7",
      ready: false,
      loadError: null,
    })

    // 模拟 draw.io 发出 init、load、autosave、save
    wc.queue.push(
      JSON.stringify({ event: "init" }),
      JSON.stringify({ event: "load", xml: "<mxfile id='loaded'/>", message: { docId: 1 } }),
      JSON.stringify({ event: "autosave", xml: "<mxfile id='edited'/>", message: { docId: 1 } }),
      JSON.stringify({ event: "save", xml: "<mxfile id='edited'/>" }),
    )
    wc.emit("console-message", { message: "__DRAWIO__" })
    await new Promise(r => setTimeout(r, 20))

    assert.equal(wc.sent.length, 1)
    assert.equal(wc.sent[0].action, "load")
    assert.equal(wc.sent[0].title, "arch.drawio")
    assert.equal(wc.sent[0].dark, true)
    assert.ok(changedCount >= 2)
    assert.deepEqual(emitted, [
      { name: "loaded", payload: { docId: 1, xml: "<mxfile id='loaded'/>" }, windowId: 7 },
      { name: "change", payload: { docId: 1, xml: "<mxfile id='edited'/>" }, windowId: 7 },
      { name: "save", payload: { xml: "<mxfile id='edited'/>" }, windowId: 7 },
    ])

    // 测试 xmlsvg 导出请求与返回结果校验
    const exportPromise = ipcImpl.exportFile(
      Schema.decodeUnknownSync(ipcToken.spec.methods.exportFile.input)({ format: "xmlsvg", xml: null }),
      { window: 7, signal: new AbortController().signal },
    )
    await new Promise(r => setTimeout(r, 10))
    const exportCmd = wc.sent.at(-1)
    assert.equal(exportCmd.action, "export")
    assert.equal(exportCmd.format, "xmlsvg")
    assert.equal(exportCmd.asText, true)

    wc.queue.push(
      JSON.stringify({
        event: "export",
        format: "svg",
        data: '<svg content="<mxfile/>"/>',
        message: { reqId: exportCmd.reqId },
      }),
    )
    wc.emit("console-message", { message: "__DRAWIO__" })
    const svgOut = await exportPromise
    assert.equal(Schema.decodeUnknownSync(ipcToken.spec.methods.exportFile.output)(svgOut), '<svg content="<mxfile/>"/>')

    for (const fn of cleanups) fn()
    assert.equal(wc.isDestroyed(), true)

    // 校验窗口端 setup 注册了面板、菜单、链接拦截与样式
    const registered = []
    let openedKey
    const fakeSession = {
      key: "sidecar\nses_1",
      location: { directory: "/work/proj" },
      server: {
        client: { file: { list: async () => ({ data: [{ path: "arch.drawio", type: "file" }] }) } },
        data: { on: () => () => {} },
      },
    }
    plugin.setup({
      id: "drawio-editor",
      main(token) {
        assert.equal(token, ipcToken)
        return {}
      },
      sessions: { current: () => fakeSession },
      layout: {
        open(key) {
          openedKey = key
        },
      },
      add(registry, item) {
        registered.push({ registry, item })
      },
    })
    assert.equal(registered.length, 4)
    const linkHandler = registered.find(r => r.registry === gui.LinkHandler).item
    assert.equal(linkHandler.match({ href: "docs/arch.drawio.svg" }), true)
    assert.equal(linkHandler.match({ href: "https://embed.diagrams.net/a.drawio" }), false)
    assert.equal(linkHandler.match({ href: "README.md" }), false)
    assert.equal(await linkHandler.exists({ href: "arch.drawio", session: fakeSession }), true)
    linkHandler.open({ href: "arch.drawio", session: fakeSession })
    assert.equal(openedKey, "drawio-editor:editor")
  } finally {
    Module._load = origLoad
  }
})
