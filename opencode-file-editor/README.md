# 文件编辑

在 OpenCode Desktop 右侧面板里直接浏览、搜索、修改并保存当前项目的文件。带行号、代码颜色区分、撤销重做、查找替换（`Ctrl+F` / `Cmd+F`）和保存快捷键（`Ctrl+S` / `Cmd+S`），配色自动跟随软件的亮色或暗色外观。

连接远端 SSH 服务器项目时，只需在桌面电脑装这一个插件，不用在远端服务器额外装程序。不同会话各自记住正在编辑的文件，切换会话不会串文件。

## 功能一览

- **浏览与搜索**：左侧可展开文件夹，也可在顶部输入框按文件名快速筛选，点 `↻` 刷新目录。
- **直接改代码**：支持 Python、JavaScript/TypeScript、C/C++、JSON、Markdown、HTML/CSS、Shell、YAML，以及芯片开发常用的 Verilog/SystemVerilog（`.v`、`.sv`）和 Tcl/SDC（`.tcl`、`.sdc`）。
- **防误改保护**：
  - 点到图片、波形等非纯文字文件时，直接提示不能修改，不会显示乱码或写坏原文件。
  - 当前文件有未保存改动时，文件名旁显示 `●`；切去别的文件前会弹窗询问是否先保存。
  - 若外部或对话里的智能助手同时改了同一个文件，面板通过逐字比对发现差异后不会覆盖你正在敲的内容，而是在顶部弹出提示条，让你选择「保留我写的」或「换成最新」。
- **送到对话**：点右上角「送到对话」，可把当前文件（或选中的那几行代码）直接挂进左下角输入框。

## 安装到 OpenCode Desktop

1. 在运行 OpenCode Desktop 的电脑上解压 `release/workspace-editor.zip`，把里面的 `workspace-editor` 文件夹放到 OpenCode 的全局配置目录（运行 `opencode debug paths` 查看 `config` 路径），或者直接使用源码目录 `opencode-file-editor` 的绝对路径。
2. 在配置文件 `opencode.json` 或 `opencode.jsonc` 的 `plugins` 列表里加入插件路径：

   ```json
   { "plugins": ["./workspace-editor"] }
   ```

3. 重开 OpenCode Desktop，进入任意本地或 SSH 项目会话，在右侧面板「＋」菜单里选择 **文件编辑**。

## 从源码构建

在插件目录使用 Node.js 22.13 或更高版本运行：

```sh
npm install --no-package-lock
npm run build
npm test
python3 scripts/package.py
```

构建会生成单文件桌面端入口 `dist/gui-experimental.cjs`，打包脚本会生成 `release/workspace-editor.zip`。
