# FSDB 时钟预览

在 OpenCode 或 Codex 的 SSH 项目文件树里单击 `demo.fsdb`，右侧就会显示文件路径和 `probe.clk` 的波形。两个桌面端共用同一个读取器。它在远端调用腾讯 wave-mcp 的 `convert_fsdb` 和 `FstSource`，从点开的文件中读取时间和电平。转换得到的 FST 放在临时目录，读完就删除。

样本在 [fixture/demo.fsdb](fixture/demo.fsdb)，共 7,945 字节。它由 [demo.vcd](fixture/demo.vcd) 生成。用 Verdi W-2024.09 的 `fsdb2vcd` 读回后，`probe.clk` 在 0、5、10 ns 的值依次为 0、1、0。

## 0.2.0 波形实测

两边都通过内置 SSH 打开 `waves/demo.fsdb`，从文件树单击。预览里都能看到 `clk` 从 0 开始，在 5 ns 跳到 1，在 10 ns 回到 0。

| 桌面端 | 实测环境 | 预览区 |
| --- | --- | --- |
| OpenCode Desktop 2.3.0 | 远端 OpenCode 2.3.0 | [单击后的截图](evidence/opencode-clk.png) |
| Codex Desktop 26.1120.50957 | 远端使用该桌面安装包配套的 CLI `0.171.0-alpha.13.2` | [单击后的截图](evidence/codex-clk.png) |

这份样本是 FSDB 6.1。实测使用 wave-mcp 1.1.1、pylibfst 0.2.1 和 Verdi W-2024.09 的 FsdbReader。服务器原有的 Verdi 2021 只能读到 FSDB 6.0，这台机器使用单独配置的 2024 读取器打开原样本。服务器默认 Codex CLI 仍是 `0.147.0`，它的文件入口限制见下面的路径测试。

## 安装波形读取器

在 SSH 服务器上准备能读该样本的 Verdi FsdbReader、Python 3.10 或更高版本、支持 C++17 的 g++ 和 zlib 开发文件。下面的步骤只安装波形读取要用的 Python 包。先把 `VERDI_HOME` 指向实际安装的 Verdi。

```sh
v="$HOME/.local/share/fsdb-click-probe/venv"
python3 -m venv "$v"
"$v/bin/pip" install pylibfst==0.2.1
"$v/bin/pip" install --no-deps wave-mcp==1.1.1
src="$v/share/wave-mcp"
SRC_DIR="$src/fsdb2fst" FSDB2FST_OUT="$v/bin/fsdb2fst" bash "$src/deploy/build_fsdb2fst.sh"
```

上面的编译步骤要求服务器能直接运行 Verdi 的读取库。本次 CentOS 7 主机使用单独的 Rocky 8 运行库启动已配置好的 2024 版转换器。若已有可用的安装，可在远端服务环境里用 `FSDB_WAVE_PYTHON` 和 `FSDB2FST_BIN` 指定 Python 和转换器。从本子目录运行 `sh codex/run wave_reader.py fixture/demo.fsdb` 可直接检查读取结果，成功时输出波形 SVG。[腾讯 wave-mcp 的 FSDB 说明](https://github.com/Tencent/wave-mcp/blob/main/docs/FSDB_GUIDE.md)

## 0.1.0 路径实测

在同一个 SSH 项目里放了两个都叫 `demo.fsdb` 的文件。下表是单击文件后插件显示的文字，和服务器上两次 `realpath` 的输出逐字相同。

| 点开的文件 | 插件显示的远端路径 | 桌面实测 |
| --- | --- | --- |
| `waves/demo.fsdb` | `/tmp/fsdb-ssh.GyL26441/project/waves/demo.fsdb` | [OpenCode](evidence/opencode-plugin.png) · [Codex](evidence/codex-plugin.png) |
| `second run/demo.fsdb` | `/tmp/fsdb-ssh.GyL26441/project/second run/demo.fsdb` | [OpenCode](evidence/opencode-plugin-second.png) · [Codex](evidence/codex-plugin-second.png) |

**OpenCode Desktop 2.3.0** 通过内置 SSH 连接同版服务。插件读取当前文件标签里的路径，用当前远端工作区解析它，再把结果写到文件预览区。这里用到了桌面端的页面结构，升级 OpenCode 后可以用这两个文件再点一次。

**Codex Desktop 26.1120.50957** 通过内置 SSH 连接。服务器原有的 CLI `0.147.0` 能启动插件，但返回的工具列表缺少插件编号，点开文件仍显示[内置二进制预览](evidence/codex-plugin-legacy-ssh.png)。换用桌面安装包自带的 CLI `0.171.0-alpha.13.2`，工具列表带上了插件编号，两次点击都成功。新版只在临时测试服务中运行。

## 安装并单击测试

**OpenCode**。把本插件目录放在桌面电脑和 SSH 服务器上。在桌面电脑的 `~/.config/opencode/opencode.json` 的 `plugins` 数组里加入插件的本地绝对路径。在远端项目根目录的 `opencode.json` 的 `plugins` 数组里加入插件的远端绝对路径。前者画图，后者通过 OpenCode 的 RPC 接收要读取的文件路径。重开桌面端，进入 SSH 项目，选 **Open file**，展开 `fixture`，单击 `demo.fsdb`。

**Codex**。在 SSH 服务器上进入本仓库的 `fsdb-click-probe` 子目录，运行下面两行。服务器需要能运行 `python3`。

```sh
codex plugin marketplace add "$PWD"
codex plugin add fsdb-click-probe@fsdb-probe
```

在桌面端重新连接 SSH 项目，打开 **Files**，再点 `fixture/demo.fsdb`。首次会问用谁打开，选 **Open with fsdb-click-probe**。想让以后的单击直接显示路径，在预览区右上角展开 **Open**，在 **Open in ChatGPT** 下选一次 **open_fsdb**。实测关闭两个文件标签页后，从[文件树](evidence/codex-plugin-tree.png)再次单击两份文件，都直接显示了各自的路径。[首次选择画面](evidence/codex-plugin-first-open.png)

Codex 把点击的文件交给插件。预览页调用 `fsdb_clk` 时，桌面端把远端路径放进 `_meta["openai/resource"].path`。工具从该路径读出时钟，把路径和图一起返回。[文件入口协议](https://github.com/openai/mcp-extensions/blob/main/docs/spec.md#file-extension-entrypoint)

## 用原生预览区复制路径的对照测试

1. 在 SSH 服务器的项目里找到 `fixture/demo.fsdb`，用 `realpath fixture/demo.fsdb` 记下它的完整路径。在本仓库中运行时，先进入 `fsdb-click-probe` 子目录。
2. 在 OpenCode Desktop 打开这个远端项目的会话。在右侧选择 **Open file**，展开目录，单击 `demo.fsdb`。点**文件预览标题右侧**的 **… → Copy path**。
3. 在 Codex Desktop 打开同一个 SSH 项目。在右侧新标签页选择 **Files**，展开目录，单击 `demo.fsdb`。从**预览区工具栏**选择 **Copy path**。窄窗口会把它收在 **…** 里。
4. 把各自复制的文字与第一步的输出逐字比较。两边都要包含服务器上的完整目录和文件名。

为了分清远端和本机，这次把样本放在服务器的临时项目里。本机没有这个临时目录。下表里的路径来自预览区的 **Copy path**。截图里把复制的路径粘到了输入框，方便对照。

| 来源 | 得到的路径 |
| --- | --- |
| 服务器上的 `realpath` | `/tmp/fsdb-ssh.GyL26441/project/waves/demo.fsdb` |
| [OpenCode Desktop 2.3.0，内置 SSH](evidence/opencode-ssh-preview.png) | `/tmp/fsdb-ssh.GyL26441/project/waves/demo.fsdb` |
| [OpenCode Desktop 2.4.2，通过 SSH 隧道](evidence/open-preview.png) | `/tmp/fsdb-ssh.GyL26441/project/waves/demo.fsdb` |
| [Codex Desktop 26.1120.50957，内置 SSH](evidence/codex-preview.png) | `/tmp/fsdb-ssh.GyL26441/project/waves/demo.fsdb` |

OpenCode 2.4.2 的这条记录使用了 SSH 隧道和单独启动的同版服务。插件的单击测试用的是上面的内置 SSH 连接。
