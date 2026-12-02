# harness_plugin

English | [中文](README.md)

This repository holds plugins for OpenCode and Codex. A plugin is a small add-on: once installed, the app gains a new feature. For example, with the Directory Roles plugin installed, you can hover over a folder and see what each file inside it is for.

Each plugin lives in its own folder and has its own detailed README. The per-plugin READMEs are written in Chinese.

## Plugins

| Plugin | Version | What it does | Works in |
| --- | --- | --- | --- |
| [hello-plugin](hello-plugin/README.md) | 0.1.0 | A minimal template. It shows a "plugin loaded" message. Copy it to start a new plugin. | OpenCode TUI, OpenCode Desktop, Codex |
| [directory-role-manager](opencode-directory-role-manager/README.md) (Directory Roles) | 0.3.0 | Shows a two-level file tree. Each name has a short note in brackets saying what it is for, and Git changes (added, modified, deleted) are marked. | OpenCode Desktop, Codex |
| [fsdb-click-probe](fsdb-click-probe/README.md) (FSDB clock preview) | 0.2.0 | In an SSH project, click an `.fsdb` file and the side panel draws the waveform of the `probe.clk` clock signal. FSDB is a waveform file format common in chip simulation. | OpenCode Desktop, Codex Desktop |
| [workspace-editor](opencode-file-editor/README.md) (File Editor) | 0.1.0 | Browse, search, and directly edit workspace files in the side panel with line numbers, syntax highlighting, external-change protection, and send-selection-to-chat. | OpenCode Desktop |
| [drawio-editor](opencode-drawio-editor/README.md) (Diagram Editor) | 0.1.0 | Visually edit `.drawio`, `.drawio.svg`, and `.drawio.png` diagrams in the side panel, open diagram links from chat, export SVG/PNG copies, and attach diagrams to chat. | OpenCode Desktop |

## Layout

```text
.
├── .agents/plugins/marketplace.json   Codex plugin list: hello-plugin and directory-role-manager
├── hello-plugin/                      Minimal template
├── opencode-directory-role-manager/   Directory Roles: source, tests, example and release package
├── opencode-file-editor/              File Editor: source, tests and Desktop release package
├── opencode-drawio-editor/            Diagram Editor: source, tests and Desktop release package
└── fsdb-click-probe/                  FSDB clock preview, with its own Codex plugin list
```

## Quick start

Clone the repository.

```sh
git clone https://github.com/Peiki0622/harness_plugin.git
cd harness_plugin
```

**Install in Codex.** Run these from the repository root. The first line tells Codex about this repository's plugin list. The next two lines install one plugin each.

```sh
codex plugin marketplace add .
codex plugin add hello-plugin@harness-plugins
codex plugin add directory-role-manager@harness-plugins
```

The FSDB clock preview has its own plugin list, so install it from its folder. It also needs a waveform reader on the server first; see [its README](fsdb-click-probe/README.md).

```sh
cd fsdb-click-probe
codex plugin marketplace add "$PWD"
codex plugin add fsdb-click-probe@fsdb-probe
```

**Install in OpenCode.** Add the plugin folder's absolute path to the `plugins` list in your `opencode.json`, then restart OpenCode. For example:

```json
{ "plugins": ["/your/path/harness_plugin/hello-plugin"] }
```

Each plugin has its own details. Check its README.

## Writing a new plugin

1. Copy the `hello-plugin` folder and give it a new name.
2. Change `name` in `package.json` and `.codex-plugin/plugin.json`, and `id` in `tui.js`, to the new name.
3. Add an entry with the new name and folder to `.agents/plugins/marketplace.json` at the root.

The [hello-plugin README](hello-plugin/README.md#用它做下一个插件) explains what each file controls.

## Version tags

A tag is a name label on one commit, so you can find that version again later. Each plugin is tagged on its own, in the form `plugin-name-vVERSION`. For example, `directory-role-manager-v0.3.0` is version 0.3.0 of Directory Roles.

| Tag | Meaning |
| --- | --- |
| `hello-plugin-v0.1.0` | First version of the template |
| `directory-role-manager-v0.2.0` | Directory Roles, OpenCode Desktop only |
| `directory-role-manager-v0.3.0` | Directory Roles adds Codex support |
| `fsdb-click-probe-v0.2.0` | FSDB clock preview draws the waveform |
| `workspace-editor-v0.1.0` | First version of File Editor (OpenCode Desktop) |
| `drawio-editor-v0.1.0` | First version of Diagram Editor (OpenCode Desktop) |

To get a version, run `git checkout TAG_NAME`.
