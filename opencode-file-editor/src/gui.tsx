import { MenuItem, Panel, Plugin, Style, usePlugin, type PanelProps, type SessionScreen } from "@opencode/plugin/gui"
import { createEffect, createMemo, createResource, createSignal, For, onCleanup, Show, Suspense } from "solid-js"
import { mountCodeEditor } from "./editor"
import { nameOf, resolveDiskUpdate, selectionAt, workspaceFiles } from "./files"

type Workspace = ReturnType<typeof workspaceFiles>
type EditorHandle = ReturnType<typeof mountCodeEditor>

function createBuffer() {
  const [path, setPath] = createSignal<string>()
  const [kind, setKind] = createSignal<"text" | "binary">("text")
  const [saved, setSaved] = createSignal("")
  const [draft, setDraft] = createSignal("")
  const [conflict, setConflict] = createSignal<string>()
  const [error, setError] = createSignal<string>()
  const [saving, setSaving] = createSignal(false)
  const dirty = () => kind() === "text" && path() !== undefined && draft() !== saved()
  return { path, setPath, kind, setKind, saved, setSaved, draft, setDraft, conflict, setConflict, error, setError, saving, setSaving, dirty }
}

const buffers = new Map<string, ReturnType<typeof createBuffer>>()
function bufferFor(key: string) {
  let buf = buffers.get(key)
  if (!buf) {
    buf = createBuffer()
    buffers.set(key, buf)
  }
  return buf
}

function Folder(props: { dir: string; label?: string; rev: number; ws: Workspace; active?: string; onPick: (path: string) => void }) {
  const [open, setOpen] = createSignal(props.dir === ".")
  const [items] = createResource(() => (open() ? props.rev : false), () => props.ws.list(props.dir))
  return (
    <div>
      <Show when={props.label}>
        <button class="wse-row" aria-expanded={open()} onClick={() => setOpen(!open())}>
          <span aria-hidden="true">{open() ? "▾" : "▸"}</span> {props.label}/
        </button>
      </Show>
      <Show when={open()}>
        <div class={props.label ? "wse-children" : ""}>
          <Suspense>
            <For each={items()}>
              {entry =>
                entry.directory ? (
                  <Folder dir={entry.path} label={entry.name} rev={props.rev} ws={props.ws} active={props.active} onPick={props.onPick} />
                ) : (
                  <button class="wse-row" data-active={props.active === entry.path} onClick={() => props.onPick(entry.path)}>
                    {entry.name}
                  </button>
                )
              }
            </For>
          </Suspense>
        </div>
      </Show>
    </div>
  )
}

function WorkspaceEditor(props: { sessionKey: string; ws: Workspace; screen: SessionScreen }) {
  const ctx = usePlugin()
  const buf = bufferFor(props.sessionKey)
  const [query, setQuery] = createSignal("")
  const [rev, setRev] = createSignal(1)
  const [matches] = createResource(
    () => query().trim(),
    q => (q ? props.ws.search(q) : Promise.resolve([])),
  )
  let editor: EditorHandle | undefined
  let seq = 0

  async function save(): Promise<boolean> {
    const file = buf.path()
    if (!file || buf.kind() !== "text" || buf.saving()) return false
    buf.setSaving(true)
    try {
      const content = buf.draft()
      await props.ws.write(file, content)
      buf.setSaved(content)
      buf.setConflict(undefined)
      void props.screen.file.sync(file, { force: true, silent: true })
      ctx.toast.show({ title: `已保存 ${nameOf(file)}`, variant: "success" })
      return true
    } catch (err) {
      ctx.toast.show({ title: `保存失败：${(err as Error).message}`, variant: "error" })
      return false
    } finally {
      buf.setSaving(false)
    }
  }

  async function pick(next: string) {
    if (next === buf.path()) return
    if (buf.dirty()) {
      const choice = await ctx.dialogs.select({
        title: `${nameOf(buf.path()!)} 还没保存`,
        options: [
          { title: "保存并切换", value: "save" as const },
          { title: "放弃修改直接切换", value: "discard" as const },
        ],
      })
      if (!choice) return
      if (choice === "save" && !(await save())) return
    }
    const req = ++seq
    buf.setError(undefined)
    try {
      const loaded = await props.ws.read(next)
      if (req !== seq) return
      buf.setConflict(undefined)
      buf.setKind(loaded.kind)
      const text = loaded.kind === "text" ? loaded.text : ""
      buf.setSaved(text)
      buf.setDraft(text)
      buf.setPath(next)
      if (loaded.kind === "text") editor?.setDoc(text, next)
    } catch (err) {
      if (req === seq) buf.setError(`读取失败：${(err as Error).message}`)
    }
  }

  async function checkDisk(target: string) {
    if (buf.kind() !== "text") return
    try {
      const loaded = await props.ws.read(target)
      if (buf.path() !== target || loaded.kind !== "text") return
      const decision = resolveDiskUpdate(buf.saved(), buf.draft(), loaded.text)
      if (decision.action === "reload") {
        buf.setSaved(decision.text)
        buf.setDraft(decision.text)
        buf.setConflict(undefined)
        editor?.setDoc(decision.text, target)
      } else if (decision.action === "synced") {
        buf.setSaved(loaded.text)
        buf.setConflict(undefined)
      } else if (decision.action === "conflict") {
        buf.setConflict(decision.disk)
      }
    } catch {}
  }

  const initial = buf.path()
  if (initial && buf.kind() === "text") void checkDisk(initial)

  createEffect(() => {
    const file = buf.path()
    if (!file || buf.kind() !== "text") return
    const stop = props.ws.watch(file, () => void checkDisk(file))
    onCleanup(stop)
  })

  function applyConflict() {
    const file = buf.path()
    const disk = buf.conflict()
    if (!file || disk === undefined) return
    buf.setSaved(disk)
    buf.setDraft(disk)
    buf.setConflict(undefined)
    editor?.setDoc(disk, file)
  }

  function sendToChat() {
    const file = buf.path()
    if (!file) return
    const sel = editor ? editor.selection() : { text: "", from: 0, to: 0 }
    props.screen.composer.attach({ type: "file", path: file, ...selectionAt(sel.text, sel.from, sel.to) })
    props.screen.composer.focus()
    ctx.toast.show({ title: sel.from === sel.to ? "已将文件送到对话" : "已将选中代码送到对话", variant: "success" })
  }

  function mountEditor(node: HTMLDivElement) {
    const instance = mountCodeEditor({
      parent: node,
      text: buf.draft(),
      path: buf.path()!,
      dark: ctx.appearance.mode() === "dark",
      font: ctx.appearance.font("mono"),
      onChange: text => buf.setDraft(text),
      onSave: () => void save(),
    })
    editor = instance
    createEffect(() => instance.setAppearance(ctx.appearance.mode() === "dark", ctx.appearance.font("mono")))
    onCleanup(() => {
      if (editor === instance) editor = undefined
      instance.destroy()
    })
  }

  return (
    <div class="wse-root">
      <aside class="wse-side">
        <div class="wse-find">
          <input
            class="wse-search"
            type="search"
            placeholder="搜索文件名"
            value={query()}
            onInput={e => setQuery(e.currentTarget.value)}
          />
          <button class="wse-btn" title="刷新文件列表" onClick={() => setRev(v => v + 1)}>↻</button>
        </div>
        <div class="wse-tree">
          <Show
            when={query().trim()}
            fallback={<Folder dir="." rev={rev()} ws={props.ws} active={buf.path()} onPick={p => void pick(p)} />}
          >
            <Suspense>
              <For each={matches()}>
                {path => (
                  <button class="wse-row" data-active={buf.path() === path} title={path} onClick={() => void pick(path)}>
                    {path}
                  </button>
                )}
              </For>
            </Suspense>
          </Show>
        </div>
      </aside>
      <section class="wse-main">
        <header class="wse-bar">
          <span class="wse-title" title={buf.path()}>
            <Show when={buf.dirty()}>
              <span class="wse-dot" aria-hidden="true">● </span>
            </Show>
            {buf.path() ?? "从左侧选一个文件开始编辑"}
            <Show when={buf.dirty()}>（未保存）</Show>
          </span>
          <Show when={buf.path()}>
            <div class="wse-actions">
              <Show when={buf.kind() === "text"}>
                <button class="wse-btn" disabled={!buf.dirty() || buf.saving()} onClick={() => void save()}>
                  保存
                </button>
              </Show>
              <button class="wse-btn" onClick={sendToChat}>
                送到对话
              </button>
            </div>
          </Show>
        </header>
        <Show when={buf.conflict() !== undefined}>
          <div class="wse-banner" role="alert">
            <span>外部已修改此文件，未自动覆盖你正在写的内容。</span>
            <div class="wse-actions">
              <button class="wse-btn" onClick={() => buf.setConflict(undefined)}>保留我写的</button>
              <button class="wse-btn" onClick={applyConflict}>换成最新</button>
            </div>
          </div>
        </Show>
        <Show when={buf.error()}>{msg => <p class="wse-empty" role="alert">{msg()}</p>}</Show>
        <Show
          when={buf.path()}
          fallback={<p class="wse-empty">点击左侧文件查看并直接修改，按 Ctrl+S / Cmd+S 保存。</p>}
        >
          <Show
            when={buf.kind() === "text"}
            fallback={<p class="wse-empty">这不是纯文字文件，不能直接修改。</p>}
          >
            <div class="wse-cm" ref={mountEditor} />
          </Show>
        </Show>
      </section>
    </div>
  )
}

function SessionPanel(props: PanelProps) {
  const target = createMemo(() => {
    const session = props.session
    return session.location
      ? { key: session.key, ws: workspaceFiles(session.server.client, session.server.data, session.location) }
      : undefined
  })
  return (
    <Show when={target()} keyed>
      {item => <WorkspaceEditor sessionKey={item.key} ws={item.ws} screen={props.screen} />}
    </Show>
  )
}

export default Plugin.define({
  setup(ctx) {
    const tabId = "editor"
    ctx.add(Panel, {
      id: tabId,
      region: "side",
      width: 680,
      list(input) {
        if (!input.open.includes(tabId)) return []
        const buf = bufferFor(input.session.key)
        const file = buf.path()
        const title = file ? `${buf.dirty() ? "● " : ""}${nameOf(file)}` : "文件编辑"
        return [{ id: tabId, title, file }]
      },
      render: SessionPanel,
    })
    ctx.add(MenuItem, {
      id: "open",
      menu: "session.panel",
      title: "文件编辑",
      icon: "edit",
      run() {
        const session = ctx.sessions.current()
        if (session) ctx.layout.open(`${ctx.id}:${tabId}`, session)
      },
    })
    ctx.add(Style, `
      .wse-root { display:grid; grid-template-columns:190px minmax(0,1fr); height:100%; overflow:hidden; background:var(--background-base,Canvas); color:var(--text-base,CanvasText); }
      .wse-side { display:flex; flex-direction:column; min-height:0; border-right:1px solid var(--border-weak-base); }
      .wse-find { display:flex; gap:4px; padding:8px; }
      .wse-search { flex:1; min-width:0; padding:5px 8px; font:12px/1.4 inherit; color:inherit; background:var(--surface-base,Canvas); border:1px solid var(--border-weak-base); border-radius:5px; }
      .wse-tree { flex:1; overflow:auto; padding:0 6px 8px; font:12px/1.7 ui-monospace,monospace; }
      .wse-row { display:block; width:100%; padding:1px 6px; text-align:left; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; border-radius:4px; cursor:pointer; }
      .wse-row:hover, .wse-row:focus-visible { background:var(--surface-base-hover); }
      .wse-row[data-active=true] { background:var(--surface-base-active,var(--surface-base-hover)); color:var(--text-strong,inherit); font-weight:600; }
      .wse-children { margin-left:.75em; padding-left:.5em; border-left:1px solid var(--border-weak-base); }
      .wse-main { display:flex; flex-direction:column; min-width:0; min-height:0; }
      .wse-bar { display:flex; align-items:center; justify-content:space-between; gap:8px; padding:6px 10px; border-bottom:1px solid var(--border-weak-base); font-size:12px; }
      .wse-title { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-family:ui-monospace,monospace; }
      .wse-dot { color:var(--text-warning,light-dark(#89560d,#e8bd74)); }
      .wse-actions { display:flex; gap:6px; flex-shrink:0; }
      .wse-btn { padding:3px 9px; font-size:12px; border:1px solid var(--border-weak-base); border-radius:5px; background:var(--surface-base,Canvas); cursor:pointer; }
      .wse-btn:hover:not(:disabled) { background:var(--surface-base-hover); }
      .wse-btn:disabled { opacity:.45; cursor:default; }
      .wse-banner { display:flex; align-items:center; justify-content:space-between; gap:8px; padding:6px 10px; font-size:12px; background:color-mix(in srgb,var(--text-warning,#e8bd74) 14%,transparent); border-bottom:1px solid var(--border-weak-base); }
      .wse-cm { flex:1; min-height:0; overflow:hidden; }
      .wse-empty { margin:0; padding:18px 14px; font-size:13px; color:var(--text-weak); }
    `)
  },
})
