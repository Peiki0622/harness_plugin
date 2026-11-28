const { Plugin } = require("@opencode/plugin/gui")

exports.default = Plugin.define({
  setup(ctx) {
    const view = document.createElement("section")
    view.style.cssText = "position:absolute;inset:0;overflow:auto;background:var(--background-base,Canvas);padding:16px"
    const output = document.createElement("output")
    output.style.cssText = "font:13px monospace;overflow-wrap:anywhere"
    const img = document.createElement("img")
    img.alt = "probe.clk 波形"
    img.style.cssText = "width:100%;max-width:760px;margin-top:12px"
    view.append(output, document.createElement("br"), img)
    let active
    async function read(session, path) {
      const request = { host: session.server.id, path }
      active = request
      img.hidden = true
      output.textContent = "正在读取 " + path
      try {
        const { output: svg } = await session.server.client.rpc.call({
          rpcID: "fsdb-click-probe", method: "clock", location: session.location, input: path,
        })
        if (active !== request) return
        output.textContent = path
        img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg)
        img.hidden = false
      } catch (error) {
        if (active === request) output.textContent = "读取 clk 失败：" + error.message
      }
    }
    function showClock() {
      const tab = document.querySelector('[data-slot="tabs-trigger"][data-selected][data-value^="file://"]')
      const key = tab?.dataset.value
      const files = ctx.screen.current()?.file
      if (!key?.toLowerCase().endsWith(".fsdb") || !files) {
        active = undefined
        view.remove()
        return
      }
      const panel = document.getElementById(tab.getAttribute("aria-controls"))
      const preview = panel?.querySelector('[data-slot="artifact-stage"]')
      if (!preview) return
      const path = files.resolve(key)
      const absolute = files.absolute(path) ? path : files.root + "/" + path
      const session = ctx.sessions.current()
      if (view.parentNode !== preview) preview.append(view)
      if (active?.host !== session.server.id || active.path !== absolute) void read(session, absolute)
    }
    const changes = new MutationObserver(showClock)
    changes.observe(document.body, {subtree: true, childList: true, attributes: true,
      attributeFilter: ["data-selected", "data-value"]})
    showClock()
    return () => { changes.disconnect(); active = undefined; view.remove() }
  },
})
