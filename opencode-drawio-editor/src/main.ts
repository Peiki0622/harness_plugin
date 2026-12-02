import { type BrowserWindow, WebContentsView } from "electron"
import type { Embed, MainContext } from "@opencode/plugin/gui/main"
import { CanvasIpc } from "./bridge"

const DRAWIO_ORIGIN = "https://embed.diagrams.net"
const DRAWIO_SRC = `${DRAWIO_ORIGIN}/?embed=1&proto=json&spin=1&libraries=1&saveAndExit=0&noExitBtn=1&suppressNewWindows=1&lang=zh&ui=min&dark=auto`

const WRAPPER_URL = `data:text/html;charset=utf-8,${encodeURIComponent(`<!doctype html><html><head><meta charset="utf-8"><style>html,body,iframe{margin:0;padding:0;width:100%;height:100%;border:0;overflow:hidden;background:transparent}</style></head><body><iframe id="f" src="${DRAWIO_SRC}" allow="clipboard-read; clipboard-write"></iframe><script>
const f = document.getElementById("f");
window.__q = [];
window.__send = (msg) => f.contentWindow.postMessage(msg, "${DRAWIO_ORIGIN}");
window.addEventListener("message", (e) => {
  if (e.origin === "${DRAWIO_ORIGIN}" && typeof e.data === "string" && e.data) {
    window.__q.push(e.data);
    console.debug("__DRAWIO__");
  }
});
</script></body></html>`)}`

type LoadInput = { docId: number; payload: string; title: string; dark: boolean; modified: boolean }

type Slot = {
  windowId: number
  view: WebContentsView
  embed: Embed
  ready: boolean
  loadError: string | null
  activeDocId: number
  activeModified: boolean
  pendingLoad: LoadInput | null
  readyWaiters: Array<{ resolve: () => void; reject: (err: Error) => void }>
  exports: Map<number, { resolve: (out: string) => void; reject: (err: Error) => void }>
}

export function setupMain(ctx: MainContext) {
  const slots = new Map<number, Slot>()
  let nextExportId = 1

  const provider = ctx.provide(CanvasIpc, {
    state(windowId: number) {
      const slot = ensureSlot(windowId)
      return {
        embedId: slot ? slot.embed.id : null,
        ready: slot ? slot.ready : false,
        loadError: slot ? slot.loadError : null,
      }
    },
    load(input, caller) {
      const slot = ensureSlot(caller.window)
      if (!slot) throw new Error("未找到当前窗口")
      slot.activeDocId = input.docId
      slot.activeModified = input.modified
      if (slot.ready) {
        slot.pendingLoad = null
        pushLoad(slot, input)
      } else {
        slot.pendingLoad = input
      }
    },
    setClean(_input, caller) {
      const slot = slots.get(caller.window)
      if (!slot) return
      slot.activeModified = false
      if (slot.ready) void send(slot, { action: "status", message: "", modified: false })
    },
    reloadCanvas(_input, caller) {
      const slot = ensureSlot(caller.window)
      if (!slot) return
      slot.ready = false
      slot.loadError = null
      provider.changed(slot.windowId)
      void slot.view.webContents.loadURL(WRAPPER_URL)
    },
    async exportFile(input, caller) {
      const slot = ensureSlot(caller.window)
      if (!slot) throw new Error("未找到当前窗口")
      if (!slot.ready) await waitReady(slot, caller.signal)
      const reqId = nextExportId++
      return new Promise<string>((resolve, reject) => {
        slot.exports.set(reqId, { resolve, reject })
        caller.signal.addEventListener(
          "abort",
          () => {
            if (slot.exports.delete(reqId)) reject(new Error("导出已取消"))
          },
          { once: true },
        )
        void send(slot, {
          action: "export",
          format: input.format,
          ...(input.format === "xmlsvg" ? { asText: true } : {}),
          ...(input.xml ? { xml: input.xml } : {}),
          reqId,
        })
      })
    },
  })

  function send(slot: Slot, action: Record<string, unknown>) {
    if (slot.view.webContents.isDestroyed()) return Promise.resolve()
    const literal = JSON.stringify(JSON.stringify(action))
    return slot.view.webContents.executeJavaScript(`window.__send(${literal})`)
  }

  function pushLoad(slot: Slot, input: LoadInput) {
    void send(slot, {
      action: "load",
      xml: input.payload,
      title: input.title,
      autosave: 1,
      dark: input.dark,
      saveAndExit: 0,
      noExitBtn: 1,
      modified: 0,
      docId: input.docId,
    })
  }

  function waitReady(slot: Slot, signal: AbortSignal) {
    return new Promise<void>((resolve, reject) => {
      if (slot.loadError) {
        reject(new Error(slot.loadError))
        return
      }
      const waiter = { resolve, reject }
      slot.readyWaiters.push(waiter)
      signal.addEventListener(
        "abort",
        () => {
          const idx = slot.readyWaiters.indexOf(waiter)
          if (idx >= 0) slot.readyWaiters.splice(idx, 1)
          reject(new Error("画布尚未就绪"))
        },
        { once: true },
      )
    })
  }

  function handleMessage(slot: Slot, raw: string) {
    let msg: Record<string, unknown>
    try {
      msg = JSON.parse(raw) as Record<string, unknown>
    } catch {
      return
    }
    const event = msg.event
    const originMsg = msg.message as { docId?: number; reqId?: number } | undefined
    if (event === "init") {
      slot.ready = true
      slot.loadError = null
      provider.changed(slot.windowId)
      for (const waiter of slot.readyWaiters.splice(0)) waiter.resolve()
      if (slot.pendingLoad) {
        const pending = slot.pendingLoad
        slot.pendingLoad = null
        pushLoad(slot, pending)
      }
    } else if (event === "load") {
      const docId = originMsg?.docId ?? slot.activeDocId
      if (slot.activeModified) void send(slot, { action: "status", message: "", modified: true })
      if (typeof msg.xml === "string") provider.emit("loaded", { docId, xml: msg.xml }, slot.windowId)
    } else if (event === "autosave") {
      const docId = originMsg?.docId ?? slot.activeDocId
      if (typeof msg.xml === "string") provider.emit("change", { docId, xml: msg.xml }, slot.windowId)
    } else if (event === "save") {
      provider.emit("save", { xml: typeof msg.xml === "string" ? msg.xml : "" }, slot.windowId)
    } else if (event === "export") {
      const reqId = originMsg?.reqId
      const waiter = typeof reqId === "number" ? slot.exports.get(reqId) : undefined
      if (!waiter || typeof reqId !== "number") return
      slot.exports.delete(reqId)
      const out = msg.format === "xml" ? msg.xml : msg.data
      if (typeof out === "string") waiter.resolve(out)
      else waiter.reject(new Error("画布未返回有效的导出数据"))
    }
  }

  function attach(window: BrowserWindow): Slot {
    const existing = slots.get(window.id)
    if (existing) return existing

    const view = new WebContentsView({
      webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
    })
    const embed = ctx.embeds.create(view, window)
    embed.show(true)

    const slot: Slot = {
      windowId: window.id,
      view,
      embed,
      ready: false,
      loadError: null,
      activeDocId: 0,
      activeModified: false,
      pendingLoad: null,
      readyWaiters: [],
      exports: new Map(),
    }
    slots.set(window.id, slot)

    let draining = false
    let more = false
    async function drain() {
      if (draining) {
        more = true
        return
      }
      draining = true
      try {
        do {
          more = false
          if (view.webContents.isDestroyed()) return
          const batch = await view.webContents.executeJavaScript<string[]>("window.__q.splice(0)")
          for (const item of batch) handleMessage(slot, item)
        } while (more)
      } catch {
      } finally {
        draining = false
      }
    }

    view.webContents.on("console-message", (ev, _level, legacyMsg) => {
      if ((ev.message ?? legacyMsg) === "__DRAWIO__") void drain()
    })
    view.webContents.on("did-fail-load", (_ev, code, desc, url) => {
      if (code === -3 || slot.ready || !url.startsWith(DRAWIO_ORIGIN)) return
      slot.loadError = desc || "连接流程图画布失败"
      for (const waiter of slot.readyWaiters.splice(0)) waiter.reject(new Error(slot.loadError))
      provider.changed(slot.windowId)
    })

    void view.webContents.loadURL(WRAPPER_URL)
    provider.changed(window.id)
    return slot
  }

  function ensureSlot(windowId: number): Slot | undefined {
    const found = slots.get(windowId)
    if (found) return found
    const win = ctx.windows.get(windowId)
    return win ? attach(win) : undefined
  }

  function release(windowId: number) {
    const slot = slots.get(windowId)
    if (!slot) return
    slots.delete(windowId)
    for (const waiter of slot.readyWaiters.splice(0)) waiter.reject(new Error("窗口已关闭"))
    for (const waiter of slot.exports.values()) waiter.reject(new Error("窗口已关闭"))
    slot.exports.clear()
    slot.embed.dispose()
    if (!slot.view.webContents.isDestroyed()) slot.view.webContents.close()
  }

  ctx.windows.list().forEach(attach)
  ctx.windows.on("open", attach)
  ctx.windows.on("close", win => release(win.id))
  ctx.onCleanup(() => {
    for (const id of [...slots.keys()]) release(id)
  })
}
