"""把两个入口放在同一个可解压安装的包里。"""
import json
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

plugin = Path(__file__).resolve().parents[1]
package = json.loads((plugin / "package.json").read_text())
name = package["name"]
marketplace = {
    "name": "directory-role-release",
    "plugins": [{"name": name, "source": {"source": "local", "path": "./" + name + "/codex"}}],
}
target = plugin / "release" / (name + ".zip")
target.parent.mkdir(exist_ok=True)
with ZipFile(target, "w", compression=ZIP_DEFLATED) as archive:
    archive.writestr(".agents/plugins/marketplace.json", json.dumps(marketplace, indent=2) + "\n")
    for entry in ["package.json", "README.md", *package["files"]]:
        path = plugin / entry
        for file in sorted(path.rglob("*")) if path.is_dir() else [path]:
            if file.is_file():
                archive.write(file, name + "/" + file.relative_to(plugin).as_posix())
