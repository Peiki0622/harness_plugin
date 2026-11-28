import { execFile } from "node:child_process"
import { realpath } from "node:fs/promises"
import { relative, sep } from "node:path"
import { fileURLToPath } from "node:url"
import { promisify } from "node:util"

const run = promisify(execFile)
const launcher = fileURLToPath(new URL("./codex/run", import.meta.url))

export default {
  id: "fsdb-click-probe",
  async setup(ctx) {
    await ctx.rpc.register({
      id: "fsdb-click-probe",
      methods: { clock: { input: { type: "string" }, output: { type: "string" } } },
      events: {},
    }, {
      async clock(path, { signal }) {
        const file = await realpath(path)
        const within = relative(await realpath(ctx.location.directory), file)
        if (within === ".." || within.startsWith(".." + sep) || !path.toLowerCase().endsWith(".fsdb"))
          throw new Error("请选择当前项目里的 FSDB 文件")
        const { stdout } = await run("sh", [launcher, "wave_reader.py", file], { signal })
        return stdout.trim()
      },
    })
  },
}
