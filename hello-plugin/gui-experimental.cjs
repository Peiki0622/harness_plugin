const { Plugin } = require("@opencode/plugin/gui")

exports.default = Plugin.define({
  setup(ctx) {
    ctx.toast.show({ title: "插件已加载", variant: "success" })
  },
})
