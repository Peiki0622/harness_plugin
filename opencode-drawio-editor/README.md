# 流程图编辑

在 OpenCode Desktop 右侧面板里直接打开、调整、保存并导出当前项目的 draw.io（常用在线流程图工具）图纸。你可以直接用鼠标拖框、连线、改文字、调排版，快捷键 `Ctrl+S` / `Cmd+S` 原地写回文件，画布配色自动跟随软件的亮色或暗色外观。

连接远端 SSH（远程登录）服务器项目时，只需在桌面电脑装这一个插件，不用在远端服务器安装任何程序；桌面端需要能访问官方画布页面 `https://embed.diagrams.net/`，而图纸内容只在本地窗口与当前项目之间读写，不会上传到第三方存储。不同会话各自记住正在打开的图纸，切换会话互不干扰。

## 功能一览

- **两种打开方式**：
  - 在右侧面板「＋」菜单里选择 **流程图编辑**，从左侧列表点选或搜索图纸；也可点 `+ 新建` 创建空白 `.drawio` 图纸。
  - 在聊天消息或文件标签上直接点击 `.drawio`、`.dio`、`.drawio.svg`、`.drawio.png` 链接，右侧会自动打开画布并加载该图。
- **原位保存与一键导出**：
  - 支持直接编辑并保存 `.drawio`、`.drawio.svg`（带可编辑流程图结构的矢量图）和 `.drawio.png`（带可编辑流程图结构的位图），保存后仍保留可再次编辑的结构。
  - 点右上角 **导出 SVG** 或 **导出 PNG**，会在同目录旁生成同名的 `.drawio.svg` 或 `.drawio.png` 文件。
- **防误改保护**：
  - 遇到没有内嵌流程图结构的普通 `.svg` 或 `.png` 图片时，直接提示不能编辑并停用保存，绝不覆盖原图。
  - 当前图纸有未保存改动时，标题旁显示 `●`；切去别的图纸或新建前会弹窗询问是否先保存。
  - 若外部程序或对话里的智能助手改了同一张图，面板通过逐字节比对发现差异后不会覆盖你正在画的内容，而是在顶部弹出提示条，让你选择「保留我画的」或「换成最新」。
- **送到对话**：点右上角 **送到对话**，可把当前图纸直接挂进左下角聊天输入框，让智能助手接着审阅或修改。

## 安装到 OpenCode Desktop

1. 在运行 OpenCode Desktop 的电脑上解压 `release/drawio-editor.zip`，把里面的 `drawio-editor` 文件夹放到 OpenCode 的全局配置目录（运行 `opencode debug paths` 查看 `config` 路径），或者直接使用源码目录 `opencode-drawio-editor` 的绝对路径。
2. 在配置文件 `opencode.json` 或 `opencode.jsonc` 的 `plugins` 列表里加入插件路径：

   ```json
   { "plugins": ["./drawio-editor"] }
   ```

3. 重开 OpenCode Desktop，进入任意本地或 SSH 项目会话，在右侧面板「＋」菜单里选择 **流程图编辑**，或直接点击对话里的 `.drawio` 文件链接。

## 从源码构建

在插件目录使用 Node.js 22.13 或更高版本运行：

```sh
npm install --no-package-lock
npm run build
npm test
python3 scripts/package.py
```

构建会生成单文件桌面端入口 `dist/gui-experimental.cjs`（同时包含窗口界面与主进程独立画布桥接），打包脚本会生成 `release/drawio-editor.zip`。
