# harness_plugin

[English](README.en.md) | 中文

这个仓库放的是一些给 OpenCode 和 Codex 用的插件。插件就像给软件装的小配件，装上以后软件会多一个功能。比如装了「目录说明」，鼠标停在文件夹上，就能看到里面每个文件是干什么的。

每个插件都在自己的文件夹里，各有一份详细的说明。

## 有哪些插件

| 插件 | 版本 | 它做什么 | 能用在 |
| --- | --- | --- | --- |
| [hello-plugin](hello-plugin/README.md) | 0.1.0 | 一个最小的模板。装上后会弹出「插件已加载」，用来照着写新插件。 | OpenCode 终端、OpenCode 桌面端、Codex |
| [directory-role-manager](opencode-directory-role-manager/README.md)（目录说明） | 0.3.0 | 显示两层文件树。每个名字后面用括号写上它的用途，还会标出 Git 里新增、修改、删除的文件。 | OpenCode 桌面端、Codex |
| [fsdb-click-probe](fsdb-click-probe/README.md)（FSDB 时钟预览） | 0.2.0 | 在 SSH 项目里单击 `.fsdb` 波形文件，右边就画出 `probe.clk` 时钟信号的波形。FSDB 是芯片仿真常用的一种波形文件。 | OpenCode 桌面端、Codex 桌面端 |
| [workspace-editor](opencode-file-editor/README.md)（文件编辑） | 0.1.0 | 在右侧面板浏览、搜索并直接编辑项目文件，带行号、代码上色、外部修改防冲突提示，并可把选中代码送到对话。 | OpenCode 桌面端 |
| [drawio-editor](opencode-drawio-editor/README.md)（流程图编辑） | 0.1.0 | 在右侧面板直接拖框、连线调整 `.drawio` / `.drawio.svg` / `.drawio.png` 流程图，支持点击对话链接直开、一键导出 SVG/PNG 和送到对话。 | OpenCode 桌面端 |

## 目录结构

```text
.
├── .agents/plugins/marketplace.json   Codex 的插件清单，列出 hello-plugin 和 directory-role-manager
├── hello-plugin/                      最小模板
├── opencode-directory-role-manager/   目录说明插件，带源码、测试、示例和安装包
├── opencode-file-editor/              文件编辑插件，带源码、测试和桌面端安装包
├── opencode-drawio-editor/            流程图编辑插件，带源码、测试和桌面端安装包
└── fsdb-click-probe/                  FSDB 时钟预览插件，有自己的 Codex 插件清单
```

## 快速开始

先把仓库下载到本地。

```sh
git clone https://github.com/Peiki0622/harness_plugin.git
cd harness_plugin
```

**在 Codex 里装插件。** 在仓库根目录运行下面的命令。第一行让 Codex 认识这个仓库的插件清单，后面两行各装一个插件。

```sh
codex plugin marketplace add .
codex plugin add hello-plugin@harness-plugins
codex plugin add directory-role-manager@harness-plugins
```

FSDB 时钟预览有自己的清单，要进到它的文件夹里装。它还要先在服务器上装好波形读取器，步骤见[它的说明](fsdb-click-probe/README.md)。

```sh
cd fsdb-click-probe
codex plugin marketplace add "$PWD"
codex plugin add fsdb-click-probe@fsdb-probe
```

**在 OpenCode 里装插件。** 把插件文件夹的绝对路径加进 OpenCode 配置文件 `opencode.json` 的 `plugins` 列表，再重开 OpenCode。比如：

```json
{ "plugins": ["/你的路径/harness_plugin/hello-plugin"] }
```

每个插件的细节不太一样，请看各自的 README。

## 写一个新插件

1. 复制 `hello-plugin` 文件夹，改个新名字。
2. 把 `package.json`、`.codex-plugin/plugin.json` 里的 `name` 和 `tui.js` 里的 `id` 改成新名字。
3. 在根目录的 `.agents/plugins/marketplace.json` 里加一项，写上新插件的名字和文件夹。

每个文件管什么，见 [hello-plugin 的说明](hello-plugin/README.md#用它做下一个插件)。

## 版本标签

标签就是贴在某次提交上的名字牌，方便以后找回那个版本。这里每个插件单独打标签，格式是 `插件名-v版本号`。比如 `directory-role-manager-v0.3.0`，就是目录说明插件的 0.3.0 版。

| 标签 | 说明 |
| --- | --- |
| `hello-plugin-v0.1.0` | 模板第一版 |
| `directory-role-manager-v0.2.0` | 目录说明只支持 OpenCode 桌面端的版本 |
| `directory-role-manager-v0.3.0` | 目录说明加入 Codex 支持 |
| `fsdb-click-probe-v0.2.0` | FSDB 时钟预览能画出波形 |
| `workspace-editor-v0.1.0` | 文件编辑第一版（OpenCode 桌面端） |
| `drawio-editor-v0.1.0` | 流程图编辑第一版（OpenCode 桌面端） |

想拿到某个版本，运行 `git checkout 标签名`。
