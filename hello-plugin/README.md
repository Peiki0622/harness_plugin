# OpenCode 和 Codex 加载提示模板

同一份插件在两个工具里都显示“插件已加载”。OpenCode 打开界面时弹出提示。Codex 在新对话开始时显示一条启动消息。两个入口都可以直接使用，省去了安装依赖和打包两步。

## 在 OpenCode 终端里试

从这个项目的根目录运行下面两行命令。

```sh
cd hello-plugin
opencode --standalone
```

留意刚打开的终端界面，看到“插件已加载”就成功了。文件夹里的 `opencode.json` 告诉 OpenCode 从当前目录加载插件。改完 `tui.js` 后，退出这个界面，再运行一次就能看见新提示。

## 在 OpenCode 桌面端试

1. 把整个 `hello-plugin` 文件夹放在运行 OpenCode Desktop 的电脑上，记下它的绝对路径。如果桌面在另一台电脑上，就先把文件夹复制过去。
2. 打开那台电脑上的全局 `opencode.json` 或 `opencode.jsonc`。默认配置目录是 `~/.config/opencode/`。如果也装了 CLI，运行 `opencode debug paths`，看 `config` 那一行就能找到它。
3. 把插件文件夹的路径加到 `plugins` 数组里。已有其他插件时，在原来的列表里追加。下面是插件和桌面端都在当前开发环境时的例子。Windows 路径也可以用正斜杠，例如 `C:/dev/hello-plugin`。

   ```json
   {
     "plugins": ["/home/zhupl25/prj/harness_pulgin/hello-plugin"]
   }
   ```

4. 完全退出并重新打开 OpenCode Desktop，选择它自带的本地服务。窗口里会短暂显示“插件已加载”。错过提示时，可以到 **Settings → Extensions → Plugins** 找到 `hello-plugin`，关闭再打开它的开关。

## 在 Codex 里安装和测试

在运行 Codex 的机器上，进入本项目的根目录。这里同时有 `.agents/plugins/marketplace.json` 和 `hello-plugin/`。如果要复制到另一台电脑，这两项一起复制，并保留隐藏目录。

```sh
codex plugin marketplace add .
codex plugin add hello-plugin@harness-plugins
codex
```

第一行让 Codex 找到这个项目的插件列表，第二行安装模板，第三行打开 Codex。第一次启动时选 **Review hooks**，进入 **SessionStart**，找到来源为 `hello-plugin@harness-plugins` 的那一项，按 `t` 信任。也可以在 Codex CLI 里输入 `/hooks` 打开同一个页面。这条启动命令只读取插件自带的提示文字。

开一个新对话，发一句“你好”。在 Codex CLI 0.169.1 的对话里可以看到 `↳ Hook · 插件已加载`。Codex 桌面端也可以在插件目录选择 `harness-plugins` 来源，找到 `hello-plugin` 安装。在桌面端连接 SSH 项目时，在运行该项目 Codex 的环境中安装。

Codex 会在安装时复制一份插件。改完模板想再测，可以运行 `codex plugin remove hello-plugin@harness-plugins`，再运行上面的安装命令并新开对话。

## 用它做下一个插件

复制这个文件夹，把 `package.json` 和 `.codex-plugin/plugin.json` 里的 `name`、`tui.js` 里的 `id` 都改成新插件的名字。再到项目根目录的 `.agents/plugins/marketplace.json` 给新插件加一项，填上它的名字和目录。

| 文件 | 改这里会发生什么 |
| --- | --- |
| `tui.js` | 改 `message`，终端弹出的文字就会变。 |
| `gui-experimental.cjs` | 改 `title`，桌面窗口弹出的文字就会变。它已经是桌面端需要的单文件 CommonJS 格式。 |
| `package.json` | `exports` 告诉 OpenCode 两个入口文件各在哪里。 |
| `opencode.json` | 让你在这个目录启动终端时，直接试用这份插件。 |
| `hooks/loaded.json` | 改 `systemMessage`，Codex 新对话里的文字就会变。 |
| `hooks/hooks.json` | 告诉 Codex 在新对话开始时读取这句话。 |

更多用法见官方文档。[OpenCode 终端插件](https://opencode.ai/docs/build/plugins/cli/) · [OpenCode 桌面插件](https://opencode.ai/docs/build/plugins/gui/) · [Codex 插件打包](https://developers.openai.com/plugins/build/plugins) · [Codex 启动事件](https://developers.openai.com/codex/hooks/)
