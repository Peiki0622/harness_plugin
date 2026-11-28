import assert from "node:assert/strict"
import { execFileSync, spawn } from "node:child_process"
import { once } from "node:events"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createInterface } from "node:readline"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

const cli = fileURLToPath(new URL("../codex/dist/codex.mjs", import.meta.url))

test("Codex 文字与实时预览使用同一份用途和 Git 状态", async t => {
  const repo = await mkdtemp(join(tmpdir(), "directory-role-"))
  t.after(() => rm(repo, { recursive: true, force: true }))
  const cwd = join(repo, "sub project")
  await mkdir(join(cwd, ".opencode"), { recursive: true })
  await mkdir(join(cwd, "src", "fixtures"), { recursive: true })
  await writeFile(join(cwd, ".opencode", "directory-roles.json"), '{"src":"实现","src/old.py":"旧入口"}')
  const text = () => execFileSync(process.execPath, [cli, "src"], { cwd, encoding: "utf8" })
  assert.match(text(), /src\/（实现）/)
  assert.doesNotMatch(text(), /Git|有变动/)

  const git = (...args) => execFileSync("git", ["-c", "user.name=Test", "-c", "user.email=test@invalid",
    "-c", "commit.gpgsign=false", ...args], { cwd: repo })
  git("init", "-q")
  await writeFile(join(cwd, "src", "old.py"), "old")
  await writeFile(join(cwd, "src", "main.py"), "main")
  git("add", ".")
  git("commit", "-qm", "baseline")
  await writeFile(join(cwd, "src", "fixtures", "new [1].json"), "{}")
  await writeFile(join(cwd, "src", "main.py"), "updated")
  await rm(join(cwd, "src", "old.py"))
  await writeFile(join(repo, "outside.txt"), "outside")

  const server = spawn(process.execPath, [cli, "--serve", "src"], { cwd, stdio: ["ignore", "pipe", "inherit"] })
  const exited = once(server, "exit")
  try {
    const [url] = await once(createInterface({ input: server.stdout }), "line")
    const read = async () => (await fetch(new URL("/tree?dir=src", url))).json()
    const rows = await read()
    assert.equal(rows[0].note, "3 个文件有变动")
    assert.equal(rows.find(r => r.text.includes("old.py（旧入口）")).status, "deleted")
    assert.equal(rows.find(r => r.text.includes("new [1].json")).status, "added")
    assert.equal(rows.find(r => r.text.includes("main.py")).status, "modified")
    assert.equal(text(), rows.map(r => r.text + (r.note ? "  " + r.note : "")).join("\n") + "\n")
    git("add", ".")
    git("commit", "-qm", "updated")
    assert.ok((await read()).every(r => !r.note))
  } finally {
    server.kill()
    await exited
  }
})
