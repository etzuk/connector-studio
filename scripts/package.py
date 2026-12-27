# SPDX-License-Identifier: Apache-2.0
"""Package a clean tracked snapshot and a prebuilt evaluation copy."""
import hashlib
import json
from pathlib import Path
import subprocess
import sys
from zipfile import ZipFile, ZipInfo


def git(*args):
    return subprocess.check_output(["git", *args])


if git("status", "--porcelain"):
    sys.exit("Use a clean checkout and an output directory outside the repository.")
out = Path(sys.argv[1]).resolve()
if out.is_relative_to(Path.cwd()):
    sys.exit("Use an output directory outside the repository.")
out.mkdir(parents=True, exist_ok=True)
version = json.loads(git("show", "HEAD:package.json"))["version"]
tracked = git("ls-tree", "-r", "--name-only", "HEAD").decode().splitlines()
files = {name: git("show", "HEAD:" + name) for name in tracked}
for kind in ("source", "evaluation"):
    if kind == "evaluation":
        for name in ("dist/index.html", "dist/app.css", "dist/app.js"):
            files[name] = Path(name).read_bytes()
    target = out / f"connector-studio-{version}-{kind}.zip"
    with ZipFile(target, "w") as archive:
        for name, data in sorted(files.items()):
            entry = ZipInfo("connector-studio/" + name)
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            archive.writestr(entry, data)
    print(hashlib.sha256(target.read_bytes()).hexdigest(), " " + target.name)
