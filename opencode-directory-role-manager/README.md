# 目录说明

OpenCode Desktop 和 Codex 共用一份目录说明。OpenCode 在右侧「目录说明」面板里显示，Codex 可以在对话里列出文件树，也可以打开独立的悬停预览页。鼠标停在目录名上约 300 毫秒，旁边会浮出两层文件树，每个名字后面的括号说明它是做什么的。

在 Git 项目里，括号右边还会标出「新增」「已修改」「已删除」。目录第一行显示里面一共有几个文件变了，包括更深层的文件。删掉的文件会出现在原来的位置。提交或恢复文件后，把鼠标移开再移回来，就能看到最新状态。

## 安装到 OpenCode Desktop

1. 在运行 OpenCode Desktop 的电脑上解压 `directory-role-manager.zip`，把里面的 `directory-role-manager` 文件夹放到 OpenCode 的全局配置目录里。本机装有 CLI 时，运行 `opencode debug paths`，看 `config` 那一行。也可以把插件放到别处并在下一步填绝对路径。
2. 在同级的 `opencode.json` 或 `opencode.jsonc` 里，把 `"./directory-role-manager"` 添加到已有的 `plugins` 列表。新建配置文件时可直接使用下面的内容。

   ```json
   { "plugins": ["./directory-role-manager"] }
   ```

3. 重开 OpenCode Desktop，进入一个项目会话，展开右侧面板。在新标签页或「＋」菜单里选 **目录说明**。安装包已构建好，解压即可使用。

## 在 Codex 里使用

在**运行项目 Codex 的机器**上解压同一个安装包。进入解压后的外层目录，里面有 `.agents/` 和 `directory-role-manager/`。保留这个目录，运行下面两行命令。

```sh
codex plugin marketplace add .
codex plugin add directory-role-manager@directory-role-release
```

也可以直接使用本源码仓库。从仓库根目录运行 `codex plugin marketplace add .`，然后运行 `codex plugin add directory-role-manager@harness-plugins`。选其中一种安装方式即可。Codex 入口使用 Node.js，已在 16.20 和 22 上运行验证。Git 用于显示文件变动。安装包已经构建好。

在项目里开一个新对话，可以这样说。

- `用 $directory-role-manager:directory-tree 看 model/execution 的目录说明`。文件树直接显示在聊天里。
- `用 $directory-role-manager:directory-tree 打开这个项目的悬停预览`。打开回复中的地址，单击目录可以展开，鼠标停在目录上就能看到用途和最新 Git 状态。用完可以说「关闭目录预览」。

使用 SSH 时，文字树直接显示在对话里。悬停页运行在项目所在机器，只监听它自己的 `127.0.0.1`。要在桌面电脑浏览，可以用 SSH 转发预览地址里的端口。假设端口是 `43210`，就在桌面电脑上运行下面的命令，然后打开 `http://127.0.0.1:43210`。把端口和 SSH 连接信息换成你实际使用的值。

```sh
ssh -N -p 40022 -L 43210:127.0.0.1:43210 用户名@服务器
```

## 给文件写括号说明

在要浏览的工作树里建 `.opencode/directory-roles.json`。每一项填相对路径和一句用途，目录键省略结尾的斜杠。可用 `.` 给工作树根目录写说明。

```json
{
  "model/execution": "模拟硬件逐拍执行",
  "model/execution/scheduler.py": "决定每一拍执行哪条指令"
}
```

连 SSH 时，插件仍装在桌面电脑上，说明文件放在**远端项目**。目录和说明都通过当前会话的 OpenCode 服务读取。没有写说明的条目显示「用途未填写」。改完说明后关闭「目录说明」标签页再打开，就会重新读取。

Git 状态也来自当前会话。已经装过旧版的话，用新版安装包里的同名文件夹替换旧版，重开桌面端即可。

## 试用示例

用 Desktop 打开包里的 `example` 文件夹并进入会话。在右侧展开 `model/`，悬停 `execution/`。你会看到 `expected.json（保存期望输出）` 缩进在 `fixtures/（存放测试样例）` 下面。移到 `vectors/`，会看到没写说明的 `inputs.json（用途未填写）`。

## 从源码构建

在插件源码目录使用 Node.js 22.13 或更高的 22.x 版本运行以下命令。

```sh
npm install --no-package-lock
npm run build
npm test
python3 scripts/package.py
```

构建生成 OpenCode 的 `dist/gui-experimental.cjs` 和 Codex 的 `codex/dist/codex.mjs`。开发 OpenCode 面板时可用 `npm run dev` 监听改动。在待查看的项目里，也可直接运行 `node <插件路径>/codex/dist/codex.mjs` 查看根目录，或加 `--serve` 打开悬停服务。Windows 和 macOS 待实机验证。
