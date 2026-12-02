import { LinkHandler, MenuItem, Panel, Plugin, Style, usePlugin, type IpcClient, type PanelProps, type SessionScreen } from "@opencode/plugin/gui"
import { createEffect, createMemo, createResource, createSignal, For, on, onCleanup, Show, Suspense } from "solid-js"
import { CanvasIpc } from "./bridge"
import {
  BLANK_SVG,
  BLANK_XML,
  encodeExport,
  formatOf,
  inspectDiagram,
  isDiagramPath,
  nameOf,
  normalizeNewPath,
  resolveDiskBytes,
  resolveLinkPath,
  stemOf,
  workspaceDiagrams,
  type DiagramFormat,
} from "./files"
import { setupMain } from "./main"

type Workspace = ReturnType<typeof workspaceDiagrams>
type CanvasClient = IpcClient<(typeof CanvasIpc)["spec"]>

function createBuffer() {
  const [path, setPath] = createSignal<string>()
  const [format, setFormat] = createSignal<DiagramFormat>("xml")
  const [saved, setSaved] = createSignal<Uint8Array>(new Uint8Array())
  const [initialPayload, setInitialPayload] = createSignal("")
  const [liveXml, setLiveXml] = createSignal<string>()
  const [dirty, setDirty] = createSignal(false)
  const [conflict, setConflict] = createSignal<Uint8Array>()
  const [error, setError] = createSignal<string>()
  const [busy, setBusy] = createSignal(false)
  const [requested, setRequested] = createSignal<string>()
  return {
    path, setPath,
    format, setFormat,
    saved, setSaved,
    initialPayload, setInitialPayload,
    liveXml, setLiveXml,
    dirty, setDirty,
    conflict, setConflict,
    error, setError,
    busy, setBusy,
    requested, setRequested,
  }
}

type BufferState = ReturnType<typeof createBuffer>

function WorkspaceDrawio(props: { buf: BufferState; canvas: CanvasClient; ws: Workspace; screen: SessionScreen }) {
  const ctx = usePlugin()
  const { buf, canvas } = props
  const [query, setQuery] = createSignal("")
  const [rev, setRev] = createSignal(1)
  const [items] = createResource(
    () => ({ q: query().trim(), rev: rev() }),
    ({ q }) => props.ws.list(q),
  )
  let seq = 0
  let docSeq = 0
  let activeDocId = 0

  function pushToCanvas(payload: string, file: string, modified: boolean) {
    activeDocId = ++docSeq
    void canvas
      .load({
        docId: activeDocId,
        payload,
        title: nameOf(file),
        dark: ctx.appearance.mode() === "dark",
        modified,
      })
      .catch(err => buf.setError(`画布加载失败：${(err as Error).message}`))
  }

  const stopLoaded = canvas.on("loaded", ev => {
    if (ev.docId === activeDocId) buf.setLiveXml(ev.xml)
  })
  const stopChange = canvas.on("change", ev => {
    if (ev.docId === activeDocId) {
      buf.setLiveXml(ev.xml)
      buf.setDirty(true)
    }
  })
  const stopSave = canvas.on("save", () => {
    void save()
  })
  onCleanup(() => {
    stopLoaded()
    stopChange()
    stopSave()
  })

  const mountedFile = buf.path()
  if (mountedFile && !buf.error()) {
    pushToCanvas(buf.liveXml() ?? buf.initialPayload(), mountedFile, buf.dirty())
  }

  createEffect(
    on(
      ctx.appearance.mode,
      () => {
        const file = buf.path()
        if (file && !buf.error()) pushToCanvas(buf.liveXml() ?? buf.initialPayload(), file, buf.dirty())
      },
      { defer: true },
    ),
  )

  async function confirmSwitch(): Promise<boolean> {
    if (!buf.dirty() || !buf.path()) return true
    const choice = await ctx.dialogs.select({
      title: `${nameOf(buf.path()!)} 还没保存`,
      options: [
        { title: "保存并切换", value: "save" as const },
        { title: "放弃修改直接切换", value: "discard" as const },
      ],
    })
    if (!choice) return false
    return choice === "save" ? save() : true
  }

  function applyBytes(target: string, bytes: Uint8Array) {
    const checked = inspectDiagram(target, bytes)
    buf.setConflict(undefined)
    buf.setSaved(bytes)
    buf.setDirty(false)
    buf.setLiveXml(undefined)
    buf.setPath(target)
    if (!checked.ok) {
      activeDocId = ++docSeq
      buf.setError(checked.reason)
      return
    }
    buf.setError(undefined)
    buf.setFormat(checked.format)
    buf.setInitialPayload(checked.payload)
    pushToCanvas(checked.payload, target, false)
  }

  async function pick(next: string) {
    if (next === buf.path()) return
    if (!(await confirmSwitch())) return
    const req = ++seq
    try {
      const bytes = await props.ws.readBytes(next)
      if (req !== seq) return
      applyBytes(next, bytes)
    } catch (err) {
      if (req === seq) ctx.toast.show({ title: `读取失败：${(err as Error).message}`, variant: "error" })
    }
  }

  createEffect(() => {
    const target = buf.requested()
    if (!target) return
    buf.setRequested(undefined)
    void pick(target)
  })

  async function save(): Promise<boolean> {
    const file = buf.path()
    if (!file || buf.error() || buf.busy()) return false
    buf.setBusy(true)
    try {
      const fmt = buf.format()
      const exported = await canvas.exportFile({ format: fmt, xml: null })
      const bytes = encodeExport(fmt, exported)
      await props.ws.writeBytes(file, bytes)
      buf.setSaved(bytes)
      buf.setDirty(false)
      buf.setConflict(undefined)
      void canvas.setClean()
      void props.screen.file.sync(file, { force: true, silent: true })
      ctx.toast.show({ title: `已保存 ${nameOf(file)}`, variant: "success" })
      return true
    } catch (err) {
      ctx.toast.show({ title: `保存失败：${(err as Error).message}`, variant: "error" })
      return false
    } finally {
      buf.setBusy(false)
    }
  }

  async function exportCopy(ext: "svg" | "png") {
    const file = buf.path()
    if (!file || buf.error() || buf.busy()) return
    const outPath = `${stemOf(file)}.drawio.${ext}`
    const fmt: DiagramFormat = ext === "svg" ? "xmlsvg" : "xmlpng"
    buf.setBusy(true)
    try {
      const exported = await canvas.exportFile({ format: fmt, xml: null })
      const bytes = encodeExport(fmt, exported)
      await props.ws.writeBytes(outPath, bytes)
      if (outPath === file) {
        buf.setSaved(bytes)
        buf.setDirty(false)
        buf.setConflict(undefined)
        void canvas.setClean()
      }
      setRev(v => v + 1)
      void props.screen.file.sync(outPath, { force: true, silent: true })
      ctx.toast.show({ title: `已导出 ${outPath}`, variant: "success" })
    } catch (err) {
      ctx.toast.show({ title: `导出失败：${(err as Error).message}`, variant: "error" })
    } finally {
      buf.setBusy(false)
    }
  }

  async function createNew() {
    if (!(await confirmSwitch())) return
    const raw = await ctx.dialogs.prompt({
      title: "新建流程图",
      placeholder: "例如 docs/arch.drawio",
      value: "diagram.drawio",
      submit: "创建",
    })
    if (!raw) return
    const target = normalizeNewPath(raw)
    if (await props.ws.exists(target)) {
      const openExisting = await ctx.dialogs.confirm({
        title: `${target} 已存在`,
        description: "要直接打开这张现成的流程图吗？",
        confirm: "直接打开",
      })
      if (openExisting) await pick(target)
      return
    }
    buf.setBusy(true)
    try {
      const fmt = formatOf(target)
      const bytes =
        fmt === "xmlpng"
          ? encodeExport("xmlpng", await canvas.exportFile({ format: "xmlpng", xml: BLANK_XML }))
          : new TextEncoder().encode(fmt === "xmlsvg" ? BLANK_SVG : BLANK_XML)
      await props.ws.writeBytes(target, bytes)
      setRev(v => v + 1)
      applyBytes(target, bytes)
      ctx.toast.show({ title: `已新建 ${nameOf(target)}`, variant: "success" })
    } catch (err) {
      ctx.toast.show({ title: `新建失败：${(err as Error).message}`, variant: "error" })
    } finally {
      buf.setBusy(false)
    }
  }

  async function checkDisk(target: string) {
    if (buf.error() || buf.busy()) return
    try {
      const incoming = await props.ws.readBytes(target)
      if (buf.path() !== target) return
      const decision = resolveDiskBytes(buf.saved(), buf.dirty(), incoming)
      if (decision.action === "reload") {
        applyBytes(target, decision.bytes)
      } else if (decision.action === "conflict") {
        buf.setConflict(decision.bytes)
      }
    } catch {}
  }

  if (mountedFile && !buf.error()) void checkDisk(mountedFile)

  createEffect(() => {
    const file = buf.path()
    if (!file || buf.error()) return
    const stop = props.ws.watch(file, () => void checkDisk(file))
    onCleanup(stop)
  })

  function applyConflict() {
    const file = buf.path()
    const bytes = buf.conflict()
    if (file && bytes) applyBytes(file, bytes)
  }

  function sendToChat() {
    const file = buf.path()
    if (!file) return
    props.screen.composer.attach({ type: "file", path: file })
    props.screen.composer.focus()
    ctx.toast.show({ title: `已将 ${nameOf(file)} 送到对话`, variant: "success" })
  }

  const canvasError = () => canvas.state()?.loadError
  const showCanvas = () => Boolean(buf.path()) && !buf.error() && !canvasError()

  return (
    <div class="dre-root">
      <aside class="dre-side">
        <div class="dre-top">
          <button class="dre-btn" disabled={buf.busy()} onClick={() => void createNew()}>+ 新建</button>
          <button class="dre-btn" title="刷新图纸列表" onClick={() => setRev(v => v + 1)}>↻</button>
        </div>
        <input
          class="dre-search"
          type="search"
          placeholder="筛选流程图名称"
          value={query()}
          onInput={e => setQuery(e.currentTarget.value)}
        />
        <div class="dre-list">
          <Suspense>
            <Show
              when={(items()?.length ?? 0) > 0}
              fallback={<p class="dre-hint">还没有找到流程图，可点上方「+ 新建」。</p>}
            >
              <For each={items()}>
                {path => (
                  <button class="dre-row" data-active={buf.path() === path} title={path} onClick={() => void pick(path)}>
                    {path}
                  </button>
                )}
              </For>
            </Show>
          </Suspense>
        </div>
      </aside>
      <section class="dre-main">
        <header class="dre-bar">
          <span class="dre-title" title={buf.path()}>
            <Show when={buf.dirty()}>
              <span class="dre-dot" aria-hidden="true">● </span>
            </Show>
            {buf.path() ?? "从左侧选一张流程图，或在聊天里点击 .drawio 链接"}
            <Show when={buf.dirty()}>（未保存）</Show>
          </span>
          <Show when={buf.path()}>
            <div class="dre-actions">
              <Show when={!buf.error()}>
                <button class="dre-btn" disabled={!buf.dirty() || buf.busy()} onClick={() => void save()}>
                  保存
                </button>
                <button class="dre-btn" disabled={buf.busy()} onClick={() => void exportCopy("svg")}>
                  导出 SVG
                </button>
                <button class="dre-btn" disabled={buf.busy()} onClick={() => void exportCopy("png")}>
                  导出 PNG
                </button>
              </Show>
              <button class="dre-btn" onClick={sendToChat}>
                送到对话
              </button>
            </div>
          </Show>
        </header>
        <Show when={buf.conflict() !== undefined}>
          <div class="dre-banner" role="alert">
            <span>外部已修改这张图，未自动覆盖你正在调整的内容。</span>
            <div class="dre-actions">
              <button class="dre-btn" onClick={() => buf.setConflict(undefined)}>保留我画的</button>
              <button class="dre-btn" onClick={applyConflict}>换成最新</button>
            </div>
          </div>
        </Show>
        <div class="dre-stage">
          <Show when={canvasError()}>
            {msg => (
              <div class="dre-empty" role="alert">
                <p>流程图画布加载失败：{msg()}</p>
                <button class="dre-btn" onClick={() => void canvas.reloadCanvas()}>重试连接画布</button>
              </div>
            )}
          </Show>
          <Show when={!canvasError() && buf.error()}>
            {msg => <p class="dre-empty" role="alert">{msg()}</p>}
          </Show>
          <Show when={!canvasError() && !buf.error() && !buf.path()}>
            <p class="dre-empty">
              在左侧选择 `.drawio`、`.drawio.svg` 或 `.drawio.png` 文件即可直接拖框、连线、改字，按 Ctrl+S / Cmd+S 保存。
            </p>
          </Show>
          <ctx.embeds.View
            class={showCanvas() ? "dre-embed" : "dre-embed-hidden"}
            id={canvas.state()?.embedId ?? undefined}
            visible={showCanvas()}
            page={buf.path()}
            radius={6}
          />
        </div>
      </section>
    </div>
  )
}

export default Plugin.define({
  setup(ctx) {
    const tabId = "editor"
    const canvas = ctx.main(CanvasIpc)
    const buffers = new Map<string, BufferState>()
    function bufferFor(key: string) {
      let buf = buffers.get(key)
      if (!buf) {
        buf = createBuffer()
        buffers.set(key, buf)
      }
      return buf
    }

    function SessionPanel(props: PanelProps) {
      const target = createMemo(() => {
        const session = props.session
        return session.location
          ? {
              buf: bufferFor(session.key),
              ws: workspaceDiagrams(session.server.client, session.server.data, session.location),
            }
          : undefined
      })
      return (
        <Show when={target()} keyed>
          {item => <WorkspaceDrawio buf={item.buf} canvas={canvas} ws={item.ws} screen={props.screen} />}
        </Show>
      )
    }

    ctx.add(Panel, {
      id: tabId,
      region: "side",
      width: 820,
      list(input) {
        if (!input.open.includes(tabId)) return []
        const buf = bufferFor(input.session.key)
        const file = buf.path()
        const title = file ? `${buf.dirty() ? "● " : ""}${nameOf(file)}` : "流程图编辑"
        return [{ id: tabId, title, file }]
      },
      render: SessionPanel,
    })

    ctx.add(MenuItem, {
      id: "open",
      menu: "session.panel",
      title: "流程图编辑",
      icon: "edit",
      run() {
        const session = ctx.sessions.current()
        if (session) ctx.layout.open(`${ctx.id}:${tabId}`, session)
      },
    })

    ctx.add(LinkHandler, {
      priority: 20,
      match(link) {
        if (/^(https?:|mailto:|data:)/i.test(link.href)) return false
        return isDiagramPath(link.href.split(/[?#]/, 1)[0])
      },
      async exists(link) {
        const session = link.session ?? ctx.sessions.current()
        if (!session?.location) return false
        const rel = resolveLinkPath(link.href, session.location.directory, link.base)
        if (!rel) return false
        return workspaceDiagrams(session.server.client, session.server.data, session.location).exists(rel)
      },
      open(link) {
        const session = link.session ?? ctx.sessions.current()
        if (!session?.location) return
        const rel = resolveLinkPath(link.href, session.location.directory, link.base)
        if (!rel) return
        bufferFor(session.key).setRequested(rel)
        ctx.layout.open(`${ctx.id}:${tabId}`, session, { background: link.background })
      },
    })

    ctx.add(Style, `
      .dre-root { display:grid; grid-template-columns:190px minmax(0,1fr); height:100%; overflow:hidden; background:var(--background-base,Canvas); color:var(--text-base,CanvasText); }
      .dre-side { display:flex; flex-direction:column; min-height:0; border-right:1px solid var(--border-weak-base); }
      .dre-top { display:flex; gap:4px; padding:8px 8px 4px; }
      .dre-top > :first-child { flex:1; }
      .dre-search { margin:4px 8px 8px; padding:5px 8px; font:12px/1.4 inherit; color:inherit; background:var(--surface-base,Canvas); border:1px solid var(--border-weak-base); border-radius:5px; }
      .dre-list { flex:1; overflow:auto; padding:0 6px 8px; font:12px/1.7 ui-monospace,monospace; }
      .dre-row { display:block; width:100%; padding:2px 6px; text-align:left; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; border-radius:4px; cursor:pointer; }
      .dre-row:hover, .dre-row:focus-visible { background:var(--surface-base-hover); }
      .dre-row[data-active=true] { background:var(--surface-base-active,var(--surface-base-hover)); color:var(--text-strong,inherit); font-weight:600; }
      .dre-hint { margin:0; padding:8px 6px; font:12px/1.5 system-ui,sans-serif; color:var(--text-weak); }
      .dre-main { display:flex; flex-direction:column; min-width:0; min-height:0; }
      .dre-bar { display:flex; align-items:center; justify-content:space-between; gap:8px; padding:6px 10px; border-bottom:1px solid var(--border-weak-base); font-size:12px; }
      .dre-title { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-family:ui-monospace,monospace; }
      .dre-dot { color:var(--text-warning,light-dark(#89560d,#e8bd74)); }
      .dre-actions { display:flex; gap:6px; flex-shrink:0; }
      .dre-btn { padding:3px 9px; font-size:12px; border:1px solid var(--border-weak-base); border-radius:5px; background:var(--surface-base,Canvas); cursor:pointer; }
      .dre-btn:hover:not(:disabled) { background:var(--surface-base-hover); }
      .dre-btn:disabled { opacity:.45; cursor:default; }
      .dre-banner { display:flex; align-items:center; justify-content:space-between; gap:8px; padding:6px 10px; font-size:12px; background:color-mix(in srgb,var(--text-warning,#e8bd74) 14%,transparent); border-bottom:1px solid var(--border-weak-base); }
      .dre-stage { position:relative; flex:1; min-height:0; display:flex; flex-direction:column; }
      .dre-embed { flex:1; width:100%; height:100%; }
      .dre-embed-hidden { width:0; height:0; overflow:hidden; pointer-events:none; }
      .dre-empty { margin:0; padding:18px 14px; font-size:13px; color:var(--text-weak); }
      .dre-empty p { margin:0 0 10px; }
    `)
  },
  main: setupMain,
})
