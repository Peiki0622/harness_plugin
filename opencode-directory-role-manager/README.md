# 目录说明

在 OpenCode Desktop 右侧打开「目录说明」。鼠标停在目录名上约 300 毫秒，旁边会浮出两层文件树，每个名字后面的括号说明它是做什么的。展开子目录后，可以继续往下看。

在 Git 项目里，括号右边还会标出「新增」「已修改」「已删除」。目录第一行显示里面一共有几个文件变了，包括更深层的文件。删掉的文件会出现在原来的位置。提交或恢复文件后，把鼠标移开再移回来，就能看到最新状态。

## 安装到桌面端

1. 在运行 OpenCode Desktop 的电脑上解压 `directory-role-manager.zip`，把里面的 `directory-role-manager` 文件夹放到 OpenCode 的全局配置目录里。本机装有 CLI 时，运行 `opencode debug paths`，看 `config` 那一行。也可以把插件放到别处并在下一步填绝对路径。
2. 在同级的 `opencode.json` 或 `opencode.jsonc` 里，把 `"./directory-role-manager"` 添加到已有的 `plugins` 列表。新建配置文件时可直接使用下面的内容。

   ```json
   { "plugins": ["./directory-role-manager"] }
   ```

3. 重开 OpenCode Desktop，进入一个项目会话，展开右侧面板。在新标签页或「＋」菜单里选 **目录说明**。安装包已构建好，解压即可使用。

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
npm test
npm run build
```

构建生成 `dist/gui-experimental.cjs`。开发时可让全局配置指向源码目录，然后运行 `npm run dev`，保存源码即可重新构建。已在 Linux Desktop 2.4.2 上实测。Windows 和 macOS 待实机验证。
