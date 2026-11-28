// src/codex.ts
import { execFile } from "node:child_process";
import { readdir, readFile, realpath, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { basename, isAbsolute, join, posix, relative, resolve, sep } from "node:path";
import { promisify } from "node:util";

// src/preview.ts
var rolesFile = ".opencode/directory-roles.json";
function statusLabel(status) {
  switch (status) {
    case "added":
      return "\u65B0\u589E";
    case "modified":
      return "\u5DF2\u4FEE\u6539";
    case "deleted":
      return "\u5DF2\u5220\u9664";
  }
}
function parseRoles(bytes) {
  try {
    const values = JSON.parse(new TextDecoder().decode(bytes));
    if (!values || typeof values !== "object" || Array.isArray(values) || !Object.values(values).every((v) => typeof v === "string")) {
      throw new Error("\u8BF7\u7528\u76F8\u5BF9\u8DEF\u5F84\u4F5C\u952E\u3001\u7528\u9014\u6587\u5B57\u4F5C\u503C");
    }
    return values;
  } catch (error) {
    throw new Error(`${rolesFile}\uFF1A${error instanceof Error ? error.message : error}`);
  }
}
function makePreview(list2, gitChanges) {
  async function readTree(entry, depth) {
    const children = entry.directory && depth ? await list2(entry) : [];
    return { ...entry, children: await Promise.all(children.map((child) => readTree(child, depth - 1))) };
  }
  return async function preview2(parent, descriptions) {
    const [tree, changes2] = await Promise.all([
      readTree(parent, 2),
      gitChanges(parent).catch(() => void 0)
    ]);
    for (const { path, status } of changes2 ?? []) {
      const parts = path.split("/");
      let node = tree;
      for (const [i, name] of parts.slice(0, 2).entries()) {
        const directory2 = i < parts.length - 1;
        let child = node.children.find((item) => item.name === name && item.directory === directory2);
        if (!child) {
          const path2 = node.path === "." ? name : node.path + "/" + name;
          child = { path: path2, name, directory: directory2, children: [] };
          node.children.push(child);
        }
        if (!directory2) child.status = status;
        node = child;
      }
    }
    const rows = [];
    function draw(entry, branch, indent) {
      const purpose = Object.hasOwn(descriptions, entry.path) && descriptions[entry.path];
      const text = `${branch}${entry.name}${entry.directory ? "/" : ""}\uFF08${purpose || "\u7528\u9014\u672A\u586B\u5199"}\uFF09`;
      rows.push({ text, status: entry.status, note: statusLabel(entry.status) });
      entry.children.forEach((child, i) => {
        const last = i === entry.children.length - 1;
        draw(child, indent + (last ? "\u2514\u2500\u2500 " : "\u251C\u2500\u2500 "), indent + (last ? "    " : "\u2502   "));
      });
    }
    draw(tree, "", "");
    if (!changes2) rows[0].note = "Git \u72B6\u6001\u6682\u65F6\u8BFB\u4E0D\u5230";
    else if (changes2.length) rows[0].note = `${changes2.length} \u4E2A\u6587\u4EF6\u6709\u53D8\u52A8`;
    return rows;
  };
}

// src/codex-view.html?raw
var codex_view_default = '<!doctype html>\n<html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">\n<title>\u76EE\u5F55\u8BF4\u660E</title>\n<style>\n  :root { color-scheme:light dark; font:15px/1.6 "Inter",system-ui,sans-serif; }\n  body { max-width:54rem; margin:2rem auto; padding:0 1rem; color:CanvasText; background:Canvas; }\n  h1 { font-size:1.25rem; margin-bottom:1rem; }\n  #folders, #tip { font:14px/1.7 "IBM Plex Mono",ui-monospace,monospace; }\n  summary { cursor:pointer; width:fit-content; padding:2px 5px; }\n  summary:hover, summary:focus-visible { background:color-mix(in srgb,CanvasText 10%,Canvas); }\n  details>div { margin-left:.65rem; padding-left:1rem; border-left:1px solid color-mix(in srgb,CanvasText 22%,Canvas); }\n  #tip { box-sizing:border-box; position:fixed; margin:0; max-width:calc(100vw - 16px); max-height:60vh; overflow:auto;\n    white-space:pre-wrap; overflow-wrap:anywhere; padding:10px 14px; border-radius:6px; background:Canvas;\n    border:1px solid color-mix(in srgb,CanvasText 24%,Canvas); box-shadow:0 3px 14px #0002; }\n  #tip span { margin-inline-start:.65em; } .added{color:light-dark(#21653f,#90d5a7)} .modified{color:light-dark(#89560d,#e8bd74)} .deleted{color:light-dark(#a33938,#f0a6a2)}\n</style>\n<h1>\u76EE\u5F55\u8BF4\u660E</h1>\n<nav id="folders" aria-label="\u9879\u76EE\u6587\u4EF6\u6811"></nav>\n<div id="tip" role="tooltip" hidden></div>\n<script type="module">\n  const folders = document.querySelector("#folders"), tip = document.querySelector("#tip")\n  async function read(route, dir) {\n    const response = await fetch("/" + route + "?" + new URLSearchParams({dir}))\n    if (!response.ok) throw new Error(await response.text())\n    return response.json()\n  }\n  let timer, active\n  function close() { clearTimeout(timer); active = undefined; tip.hidden = true }\n  function enter(label, path) {\n    close()\n    const request = active = {}\n    timer = setTimeout(async () => {\n      let rows\n      try { rows = await read("tree", path) } catch (error) { rows = [{text:error.message}] }\n      if (active !== request) return\n      tip.replaceChildren(...rows.map(row => {\n        const line = document.createElement("div")\n        line.textContent = row.text\n        if (row.note) {\n          const note = document.createElement("span")\n          note.textContent = row.note\n          note.className = row.status || ""\n          line.append(note)\n        }\n        return line\n      }))\n      tip.hidden = false\n      const box = label.getBoundingClientRect()\n      const right = box.right + tip.offsetWidth < innerWidth - 8\n      tip.style.left = (right ? box.right : 8) + "px"\n      tip.style.top = Math.max(8, Math.min(right ? box.top : box.bottom, innerHeight - tip.offsetHeight - 8)) + "px"\n    }, 300)\n  }\n  function folder(entry, initialChildren) {\n    const item = document.createElement("details"), label = document.createElement("summary")\n    const contents = document.createElement("div")\n    label.textContent = entry.name + "/"\n    label.onpointerenter = label.onfocus = () => enter(label, entry.path)\n    label.onpointerleave = event => { if (!tip.contains(event.relatedTarget)) close() }\n    label.onblur = close\n    item.append(label, contents)\n    item.ontoggle = async () => {\n      if (!item.open) return\n      try {\n        const children = initialChildren ?? (await read("list", entry.path)).children\n        initialChildren = undefined\n        contents.replaceChildren(...children.map(child => {\n          if (child.directory) return folder(child)\n          const leaf = document.createElement("div")\n          leaf.textContent = child.name\n          return leaf\n        }))\n      } catch (error) { contents.textContent = error.message }\n    }\n    item.open = Boolean(initialChildren)\n    return item\n  }\n  tip.onpointerleave = close\n  window.addEventListener("scroll", close)\n  document.onkeydown = event => { if (event.key === "Escape") close() }\n  try {\n    const {parent, children} = await read("list", new URL(location.href).searchParams.get("dir") ?? ".")\n    folders.append(folder(parent, children))\n  } catch (error) { folders.textContent = error.message }\n</script>\n</html>\n';

// src/codex.ts
var run = promisify(execFile);
var root = await realpath(process.cwd());
function missing(error) {
  return error.code === "ENOENT";
}
async function directory(path) {
  const requested = resolve(root, path);
  const actual = await realpath(requested).catch((error) => {
    if (missing(error)) return requested;
    throw error;
  });
  const rel = relative(root, actual);
  if (rel === ".." || rel.startsWith(".." + sep) || isAbsolute(rel)) throw new Error("\u8BF7\u9009\u62E9\u5F53\u524D\u9879\u76EE\u5185\u7684\u76EE\u5F55");
  return { path: rel.split(sep).join("/") || ".", name: basename(actual), directory: true };
}
async function list(parent) {
  const items = await readdir(join(root, parent.path), { withFileTypes: true }).catch((error) => {
    if (missing(error)) return [];
    throw error;
  });
  return items.filter((item) => item.name !== ".git").map((item) => ({
    path: posix.join(parent.path, item.name),
    name: item.name,
    directory: item.isDirectory()
  })).sort((a, b) => Number(b.directory) - Number(a.directory) || a.name.localeCompare(b.name));
}
async function changes(parent) {
  const git = async (args) => (await run("git", args, {
    cwd: root,
    env: { ...process.env, LC_ALL: "C" },
    maxBuffer: 64 * 1024 * 1024,
    windowsHide: true
  })).stdout;
  const base = await git(["rev-parse", "--show-prefix"]).catch((error) => {
    if (error.stderr?.includes("not a git repository")) return null;
    throw error;
  });
  if (base === null) return [];
  const prefix = base.replace(/\r?\n$/, "") + (parent.path === "." ? "" : parent.path + "/");
  const output = await git([
    "--no-optional-locks",
    "--literal-pathspecs",
    "status",
    "--porcelain=v1",
    "-z",
    "--untracked-files=all",
    "--no-renames",
    "--",
    parent.path
  ]);
  const result = [];
  for (const record of output.split("\0").filter(Boolean).sort((a, b) => a.slice(3).localeCompare(b.slice(3)))) {
    const path = record.slice(3);
    if (!path.startsWith(prefix)) continue;
    const code = record.slice(0, 2);
    const name = path.slice(prefix.length);
    const last = result.at(-1);
    if (last?.path === name) {
      last.status = "modified";
      continue;
    }
    let status = "modified";
    if (code.includes("D")) status = "deleted";
    else if (code === "??" || code.includes("A")) status = "added";
    result.push({ path: name, status });
  }
  return result;
}
var render = makePreview(list, changes);
async function preview(parent) {
  const roles = await readFile(join(root, rolesFile)).then(parseRoles, (error) => {
    if (missing(error)) return {};
    throw error;
  });
  return render(parent, roles);
}
async function main() {
  const args = process.argv.slice(2);
  const live = args[0] === "--serve";
  const initial = await directory((live ? args[1] : args[0]) ?? ".");
  if (!(await stat(join(root, initial.path))).isDirectory()) throw new Error("\u8BF7\u9009\u62E9\u76EE\u5F55");
  if (!live) {
    for (const row of await preview(initial)) console.log(row.text + (row.note ? "  " + row.note : ""));
    return;
  }
  const server = createServer(async (req, res) => {
    try {
      const { pathname, searchParams } = new URL(req.url, "http://127.0.0.1");
      if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.headers.host ?? "") || req.method !== "GET") {
        res.writeHead(403).end();
        return;
      }
      res.setHeader("Cache-Control", "no-store");
      if (pathname === "/") {
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.end(codex_view_default);
        return;
      }
      if (pathname !== "/list" && pathname !== "/tree") {
        res.writeHead(404).end();
        return;
      }
      const parent = await directory(searchParams.get("dir") ?? ".");
      const data = pathname === "/tree" ? await preview(parent) : { parent, children: await list(parent) };
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(JSON.stringify(data));
    } catch (error) {
      res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" }).end(error.message);
    }
  });
  server.listen(0, "127.0.0.1", () => {
    const { port } = server.address();
    console.log(`http://127.0.0.1:${port}/?dir=${encodeURIComponent(initial.path)}`);
  });
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
