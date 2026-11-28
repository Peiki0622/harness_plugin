/// <reference types="vite/client" />
import { execFile } from "node:child_process"
import { readdir, readFile, realpath, stat } from "node:fs/promises"
import { createServer } from "node:http"
import { basename, isAbsolute, join, posix, relative, resolve, sep } from "node:path"
import { promisify } from "node:util"
import { makePreview, parseRoles, rolesFile, type Entry, type Status } from "./preview.ts"
import view from "./codex-view.html?raw"

const run = promisify(execFile)
const root = await realpath(process.cwd())

function missing(error: unknown) {
  return (error as NodeJS.ErrnoException).code === "ENOENT"
}

async function directory(path: string): Promise<Entry> {
  const requested = resolve(root, path)
  const actual = await realpath(requested).catch(error => {
    if (missing(error)) return requested
    throw error
  })
  const rel = relative(root, actual)
  if (rel === ".." || rel.startsWith(".." + sep) || isAbsolute(rel)) throw new Error("请选择当前项目内的目录")
  return { path: rel.split(sep).join("/") || ".", name: basename(actual), directory: true }
}

async function list(parent: Entry) {
  const items = await readdir(join(root, parent.path), { withFileTypes: true }).catch(error => {
    if (missing(error)) return []
    throw error
  })
  return items.filter(item => item.name !== ".git").map(item => ({
    path: posix.join(parent.path, item.name), name: item.name, directory: item.isDirectory(),
  })).sort((a, b) => Number(b.directory) - Number(a.directory) || a.name.localeCompare(b.name))
}

async function changes(parent: Entry) {
  const git = async (args: string[]) => (await run("git", args, {
    cwd: root, env: { ...process.env, LC_ALL: "C" }, maxBuffer: 64 * 1024 * 1024,
    windowsHide: true,
  })).stdout
  const base = await git(["rev-parse", "--show-prefix"]).catch(error => {
    if (error.stderr?.includes("not a git repository")) return null
    throw error
  })
  if (base === null) return []
  const prefix = base.replace(/\r?\n$/, "") + (parent.path === "." ? "" : parent.path + "/")
  const output = await git(["--no-optional-locks", "--literal-pathspecs", "status", "--porcelain=v1", "-z",
    "--untracked-files=all", "--no-renames", "--", parent.path])
  const result: { path: string; status: Status }[] = []
  for (const record of output.split("\0").filter(Boolean).sort((a, b) => a.slice(3).localeCompare(b.slice(3)))) {
    const path = record.slice(3)
    if (!path.startsWith(prefix)) continue
    const code = record.slice(0, 2)
    const name = path.slice(prefix.length)
    const last = result.at(-1)
    // Git 可同时报告同一路径已暂存删除、又在磁盘上新建。
    if (last?.path === name) {
      last.status = "modified"
      continue
    }
    let status: Status = "modified"
    if (code.includes("D")) status = "deleted"
    else if (code === "??" || code.includes("A")) status = "added"
    result.push({ path: name, status })
  }
  return result
}

const render = makePreview(list, changes)
async function preview(parent: Entry) {
  const roles = await readFile(join(root, rolesFile)).then(parseRoles, error => {
    if (missing(error)) return {}
    throw error
  })
  return render(parent, roles)
}

async function main() {
  const args = process.argv.slice(2)
  const live = args[0] === "--serve"
  const initial = await directory((live ? args[1] : args[0]) ?? ".")
  if (!(await stat(join(root, initial.path))).isDirectory()) throw new Error("请选择目录")
  if (!live) {
    for (const row of await preview(initial)) console.log(row.text + (row.note ? "  " + row.note : ""))
    return
  }

  const server = createServer(async (req, res) => {
    try {
      const { pathname, searchParams } = new URL(req.url!, "http://127.0.0.1")
      if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.headers.host ?? "") || req.method !== "GET") {
        res.writeHead(403).end()
        return
      }
      res.setHeader("Cache-Control", "no-store")
      if (pathname === "/") { res.setHeader("Content-Type", "text/html; charset=utf-8"); res.end(view); return }
      if (pathname !== "/list" && pathname !== "/tree") { res.writeHead(404).end(); return }
      const parent = await directory(searchParams.get("dir") ?? ".")
      const data = pathname === "/tree" ? await preview(parent) : { parent, children: await list(parent) }
      res.setHeader("Content-Type", "application/json; charset=utf-8")
      res.end(JSON.stringify(data))
    } catch (error) {
      res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" }).end((error as Error).message)
    }
  })
  server.listen(0, "127.0.0.1", () => {
    const { port } = server.address() as import("node:net").AddressInfo
    console.log(`http://127.0.0.1:${port}/?dir=${encodeURIComponent(initial.path)}`)
  })
}

main().catch(error => { console.error(error.message); process.exitCode = 1 })
