import { isFileNotFoundError, type LocationRef, type OpenCodeClient } from "@opencode/client"
import { makePreview, parseRoles, rolesFile, type Entry } from "./preview.ts"

export function workspace(client: Pick<OpenCodeClient, "file" | "vcs" | "location">, location: LocationRef) {
  const root: Entry = { path: ".", name: location.directory.replace(/[\\/]+$/, "").split(/[\\/]/).pop() || "", directory: true }

  async function roles() {
    let bytes
    try {
      bytes = await client.file.read({ location, path: rolesFile })
    } catch (error) {
      if (isFileNotFoundError(error)) return {}
      throw error
    }
    return parseRoles(bytes)
  }

  async function list(parent: Entry): Promise<Entry[]> {
    const { data } = await client.file.list({ location, path: parent.path }).catch(error => {
      if (isFileNotFoundError(error)) return { data: [] }
      throw error
    })
    return data.map(item => {
      const path = item.path.replace(/\/$/, "")
      return { path, name: path.slice(path.lastIndexOf("/") + 1), directory: item.type === "directory" }
    })
  }

  // Git 使用仓库根目录，文件接口使用会话目录。打开子目录时两者不同。
  let repositoryPrefix: string | undefined
  async function sessionPrefix() {
    if (repositoryPrefix !== undefined) return repositoryPrefix
    const { directory, project } = await client.location.get({ location })
    const relative = directory.slice(project.directory.length).split(directory.startsWith("/") ? "/" : /[\\/]/).filter(Boolean)
    repositoryPrefix = relative.length ? relative.join("/") + "/" : ""
    return repositoryPrefix
  }

  async function gitChanges(parent: Entry) {
    const [base, { data }] = await Promise.all([sessionPrefix(), client.vcs.status({ location })])
    const prefix = base + (parent.path === "." ? "" : parent.path + "/")
    return data.filter(change => change.file.startsWith(prefix))
      .map(change => ({ path: change.file.slice(prefix.length), status: change.status }))
  }

  return { root, roles, list, preview: makePreview(list, gitChanges) }
}
