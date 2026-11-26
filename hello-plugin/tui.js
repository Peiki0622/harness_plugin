import { Plugin } from "@opencode/plugin/tui"

export default Plugin.define({
  id: "hello-plugin",
  setup(ctx) {
    ctx.ui.toast.show({ message: "插件已加载", variant: "success" })
  },
})
