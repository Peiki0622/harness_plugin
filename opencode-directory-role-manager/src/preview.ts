export const rolesFile = ".opencode/directory-roles.json"
export type Entry = { path: string; name: string; directory: boolean }
export type Roles = Record<string, string>
export type Status = "added" | "deleted" | "modified"
type Node = Entry & { children: Node[]; status?: Status }
export type PreviewRow = { text: string; note?: string; status?: Status }

function statusLabel(status?: Status) {
  switch (status) {
    case "added": return "新增"
    case "modified": return "已修改"
    case "deleted": return "已删除"
  }
}

export function parseRoles(bytes: Uint8Array): Roles {
  try {
    const values = JSON.parse(new TextDecoder().decode(bytes))
    if (!values || typeof values !== "object" || Array.isArray(values) || !Object.values(values).every(v => typeof v === "string")) {
      throw new Error("请用相对路径作键、用途文字作值")
    }
    return values
  } catch (error) {
    throw new Error(`${rolesFile}：${error instanceof Error ? error.message : error}`)
  }
}

export function makePreview(
  list: (parent: Entry) => Promise<Entry[]>,
  gitChanges: (parent: Entry) => Promise<{ path: string; status: Status }[]>,
) {
  async function readTree(entry: Entry, depth: number): Promise<Node> {
    const children = entry.directory && depth ? await list(entry) : []
    return { ...entry, children: await Promise.all(children.map(child => readTree(child, depth - 1))) }
  }

  return async function preview(parent: Entry, descriptions: Roles): Promise<PreviewRow[]> {
    const [tree, changes] = await Promise.all([
      readTree(parent, 2),
      gitChanges(parent).catch(() => undefined),
    ])

    for (const { path, status } of changes ?? []) {
      const parts = path.split("/")
      let node = tree
      for (const [i, name] of parts.slice(0, 2).entries()) {
        const directory = i < parts.length - 1
        let child = node.children.find(item => item.name === name && item.directory === directory)
        if (!child) {
          const path = node.path === "." ? name : node.path + "/" + name
          child = { path, name, directory, children: [] }
          node.children.push(child)
        }
        if (!directory) child.status = status
        node = child
      }
    }

    const rows: PreviewRow[] = []
    function draw(entry: Node, branch: string, indent: string) {
      const purpose = Object.hasOwn(descriptions, entry.path) && descriptions[entry.path]
      const text = `${branch}${entry.name}${entry.directory ? "/" : ""}（${purpose || "用途未填写"}）`
      rows.push({ text, status: entry.status, note: statusLabel(entry.status) })
      entry.children.forEach((child, i) => {
        const last = i === entry.children.length - 1
        draw(child, indent + (last ? "└── " : "├── "), indent + (last ? "    " : "│   "))
      })
    }
    draw(tree, "", "")
    if (!changes) rows[0].note = "Git 状态暂时读不到"
    else if (changes.length) rows[0].note = `${changes.length} 个文件有变动`
    return rows
  }
}
