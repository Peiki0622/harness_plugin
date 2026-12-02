"""把构建好的桌面端流程图插件打成可直接解压安装的压缩包。"""
import json
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

plugin = Path(__file__).resolve().parents[1]
package = json.loads((plugin / "package.json").read_text())
name = package["name"]
target = plugin / "release" / (name + ".zip")
target.parent.mkdir(exist_ok=True)
with ZipFile(target, "w", compression=ZIP_DEFLATED) as archive:
    for entry in ["package.json", "README.md", *package["files"]]:
        path = plugin / entry
        for file in sorted(path.rglob("*")) if path.is_dir() else [path]:
            if file.is_file():
                archive.write(file, name + "/" + file.relative_to(plugin).as_posix())
