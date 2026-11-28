import { MenuItem, Panel, Plugin, Style, type PanelProps } from "@opencode/plugin/gui"
import { createMemo, createResource, createSignal, ErrorBoundary, For, onCleanup, Show, Suspense } from "solid-js"
import { Portal } from "solid-js/web"
import { workspace } from "./tree"
import type { Entry, PreviewRow } from "./preview"

type Tree = ReturnType<typeof workspace>
type Hover = { entry: Entry; row: HTMLElement }

function DirectoryTree(props: { tree: Tree }) {
  const [roles] = createResource(props.tree.roles)
  const [hover, setHover] = createSignal<Hover>()
  let timer: ReturnType<typeof setTimeout>
  function close() {
    clearTimeout(timer)
    setHover(undefined)
  }
  function enter(entry: Entry, row: HTMLElement) {
    close()
    timer = setTimeout(() => setHover({ entry, row }), 300)
  }
  onCleanup(close)

  function Folder(p: { entry: Entry }) {
    const [open, setOpen] = createSignal(p.entry === props.tree.root)
    const [children] = createResource(open, () => props.tree.list(p.entry))
    return <div>
      <button class="drm-row" aria-expanded={open()} onClick={() => setOpen(!open())}
        onPointerEnter={e => enter(p.entry, e.currentTarget)}
        onPointerLeave={e => { if (!(e.relatedTarget instanceof Element && e.relatedTarget.closest(".drm-tip"))) close() }}
        onFocus={e => enter(p.entry, e.currentTarget)} onBlur={close}>
        <span aria-hidden="true">{open() ? "▾" : "▸"}</span> {p.entry.name}/
      </button>
      <Show when={open()}><div class="drm-children">
        <Suspense><For each={children()}>{child => child.directory ? <Folder entry={child}/> : <div>{child.name}</div>}</For></Suspense>
      </div></Show>
    </div>
  }

  function Tip(p: { at: Hover }) {
    const [rows] = createResource(roles, desc => props.tree.preview(p.at.entry, desc)
      .catch((error): PreviewRow[] => [{ text: `读取 ${p.at.entry.name}/ 失败：${error.message}` }]))
    const rect = p.at.row.getBoundingClientRect()
    const right = window.innerWidth - rect.left
    const leftRoom = rect.left > 280
    return <Show when={rows()}>{value => <Portal>
      <div class="drm-tip" role="tooltip" onPointerLeave={close} ref={node => queueMicrotask(() => {
        node.style.top = Math.max(8, Math.min(leftRoom ? rect.top : rect.bottom, window.innerHeight - node.offsetHeight - 8)) + "px"
      })} style={leftRoom ? { right: right + "px", "max-width": (rect.left - 12) + "px" } : { left: "8px" }}>
        <For each={value()}>{row => <div>{row.text}<Show when={row.note}>{note =>
          <span class="drm-note" data-status={row.status}>{note()}</span>
        }</Show></div>}</For>
      </div>
    </Portal>}</Show>
  }

  return <div class="drm-tree" onScroll={close} onKeyDown={e => { if (e.key === "Escape") close() }}>
    <ErrorBoundary fallback={error => <p role="alert">{error.message}</p>}>
      <Show when={roles()}><Folder entry={props.tree.root}/></Show>
      <Suspense><Show when={hover()} keyed>{at => <Tip at={at}/>}</Show></Suspense>
    </ErrorBoundary>
  </div>
}

function SessionTree(props: PanelProps) {
  const tree = createMemo(() => {
    const session = props.session
    return session.location && workspace(session.server.client, session.location)
  })
  return <Show when={tree()} keyed>{current => <DirectoryTree tree={current}/>}</Show>
}

export default Plugin.define({
  setup(ctx) {
    const tab = { id: "tree", title: "目录说明" }
    ctx.add(Panel, { id: "tree", region: "side", width: 300, list: input => input.open.includes(tab.id) ? [tab] : [], render: SessionTree })
    ctx.add(MenuItem, {
      id: "open", menu: "session.panel", title: tab.title, icon: "folder",
      run() {
        const session = ctx.sessions.current()
        if (session) ctx.layout.open(`${ctx.id}:${tab.id}`, session)
      },
    })
    ctx.add(Style, `
      .drm-tree { height:100%; overflow:auto; padding:10px; font:13px/1.8 ui-monospace,monospace; }
      .drm-row { display:block; width:100%; text-align:left; cursor:pointer; }
      .drm-row:hover, .drm-row:focus-visible { background:var(--surface-base-hover); }
      .drm-children { margin-left:1em; padding-left:.65em; border-left:1px solid var(--border-weak-base); }
      .drm-tip { position:fixed; z-index:999; margin:0; padding:10px 14px; width:max-content; max-width:calc(100vw - 16px); max-height:calc(100vh - 16px); overflow:auto; white-space:pre-wrap; overflow-wrap:anywhere; font:13px/1.65 ui-monospace,monospace; color:var(--text-strong,CanvasText); background:var(--background-stronger,Canvas); border:1px solid var(--border-weak-base); border-radius:6px; box-shadow:0 3px 14px #0002; }
      .drm-note { margin-inline-start:.6em; color:var(--text-weak); white-space:nowrap; }
      .drm-note[data-status=added] { color:var(--text-success,light-dark(#21653f,#90d5a7)); }
      .drm-note[data-status=modified] { color:var(--text-warning,light-dark(#89560d,#e8bd74)); }
      .drm-note[data-status=deleted] { color:var(--text-critical,light-dark(#a33938,#f0a6a2)); }
    `)
  },
})
