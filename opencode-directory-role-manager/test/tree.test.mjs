import assert from "node:assert/strict"
import { test } from "node:test"
import { workspace } from "../src/tree.ts"

const repository = { get: async ({ location }) => ({ ...location, project: location }) }

test("用当前工作树的相对路径匹配说明，只读两层", async () => {
  const location = { directory: "/ssh/project" }
  const pages = {
    ".": [{ path: "model/", type: "directory" }, { path: "notes.txt", type: "file" }],
    model: [{ path: "model/rtl/", type: "directory" }],
  }
  const file = {
    list: async input => {
      assert.deepEqual(input.location, location)
      assert.ok(Object.hasOwn(pages, input.path))
      return { data: pages[input.path] }
    },
    read: async input => {
      assert.deepEqual(input, { location, path: ".opencode/directory-roles.json" })
      return new TextEncoder().encode('{"model":"参考模型","model/rtl":"硬件实现"}')
    },
  }
  const vcs = { status: async ({ location: requested }) => {
    assert.deepEqual(requested, location)
    return { data: [] }
  } }
  const tree = workspace({ file, vcs, location: repository }, location)
  const rows = await tree.preview(tree.root, await tree.roles())
  assert.deepEqual(rows.map(row => row.text), [
    "project/（用途未填写）", "├── model/（参考模型）", "│   └── rtl/（硬件实现）", "└── notes.txt（用途未填写）",
  ])
  assert.ok(rows.every(row => !row.note))
})

test("缺少配置可预览，写错配置会指出文件名", async () => {
  const location = { directory: "/project" }
  const absent = workspace({ file: { read: async () => { throw { _tag: "FileNotFoundError" } } } }, location)
  assert.deepEqual(await absent.roles(), {})
  const invalid = workspace({ file: { read: async () => new TextEncoder().encode("{") } }, location)
  await assert.rejects(invalid.roles(), /directory-roles\.json/)
})

test("三种标记、删除的目录和目录总数随每次悬停更新", async () => {
  const parent = { path: "src", name: "src", directory: true }
  const file = { list: async ({ path }) => {
    assert.equal(path, "src")
    return { data: [{ path: "src/main.py", type: "file" }, { path: "src/new.py", type: "file" }] }
  } }
  let changes = [
    { file: "model/src/main.py", status: "modified" }, { file: "model/src/new.py", status: "added" },
    { file: "model/src/old/one.py", status: "deleted" }, { file: "model/src/old/deep/two.py", status: "deleted" },
    { file: "model/src-old/other.py", status: "modified" }, { file: "src/outside.py", status: "added" },
  ]
  let calls = 0
  const vcs = { status: async () => { calls++; return { data: changes } } }
  const location = { get: async () => ({ directory: "/project/model", project: { directory: "/project" } }) }
  const tree = workspace({ file, vcs, location }, { directory: "/project/model" })
  const rows = await tree.preview(parent, { "src/old/one.py": "旧入口" })
  assert.deepEqual(rows.map(row => [row.text, row.note]), [
    ["src/（用途未填写）", "4 个文件有变动"], ["├── main.py（用途未填写）", "已修改"],
    ["├── new.py（用途未填写）", "新增"], ["└── old/（用途未填写）", undefined],
    ["    ├── one.py（旧入口）", "已删除"], ["    └── deep/（用途未填写）", undefined],
  ])
  changes = []
  const clean = await tree.preview(parent, {})
  assert.equal(clean.length, 3)
  assert.ok(clean.every(row => !row.note))
  assert.equal(calls, 2)
})

test("Git 读不到时仍能看到用途", async () => {
  const file = { list: async () => ({ data: [] }) }
  const vcs = { status: async () => { throw new Error("offline") } }
  const tree = workspace({ file, vcs, location: repository }, { directory: "/example" })
  const [row] = await tree.preview(tree.root, { ".": "示例" })
  assert.equal(row.text, "example/（示例）")
  assert.equal(row.note, "Git 状态暂时读不到")
})

test("目录打开后从磁盘删除，悬停仍能看到原位置", async () => {
  const file = { list: async () => { throw { _tag: "FileNotFoundError" } } }
  const vcs = { status: async () => ({ data: [{ file: "old/file.py", status: "deleted" }] }) }
  const tree = workspace({ file, vcs, location: repository }, { directory: "/example" })
  const [parent, child] = await tree.preview({ path: "old", name: "old", directory: true }, {})
  assert.equal(parent.note, "1 个文件有变动")
  assert.equal(child.text, "└── file.py（用途未填写）")
  assert.equal(child.status, "deleted")
})
