# SPDX-License-Identifier: MIT
"""Read a pinned public build. For editable TypeScript sources see ../../engine/."""
from __future__ import annotations

import base64
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[2]
GAME = ROOT / "game"
PROJECT = "https://github.com/KevinYoung-Kw/scau-four-seasons.git"
DIRECTORY = re.compile(r'(<script type="application/json" id="wushan-build">)([^<]+)(</script>)')
SHELL = {"index.html", "explore.html", "play.html", ".nojekyll", "NOTICE.txt", "credits.txt",
         "favicon.svg", "favicon-32.png", "favicon.ico", "apple-touch-icon.png",
         "wushan-192.png", "wushan-512.png", "site.webmanifest"}


def sha(data):
    return hashlib.sha256(data).hexdigest()


def regular(root, name):
    path = root / name
    if (not re.fullmatch(r"[A-Za-z0-9._/-]+", name)
            or path.resolve() != path or not path.is_file()
            or path.is_symlink() or not path.is_relative_to(root)
            or any(i in ("", ".", "..") or (i.startswith(".") and name != ".nojekyll")
                   for i in name.split("/"))):
        raise ValueError(f"资源路径无效或文件缺失 {name}")
    return path


def acquire(lock, cache):
    """Fetch the pinned public commit, without history, archives, tokens or submodules."""
    commit = lock["commit"]
    if not re.fullmatch("[a-f0-9]{40}", commit):
        raise ValueError("缺少固定的公开版本")
    cache = cache.resolve()
    ready = cache / commit
    if ready.is_dir() and not ready.is_symlink():
        return ready
    cache.mkdir(parents=True, exist_ok=True)
    print("首次使用，读取公开的游戏资源", commit[:10], flush=True)
    env = {k: v for k, v in os.environ.items() if k not in {
        "GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE", "GIT_COMMON_DIR", "GIT_ASKPASS",
        "GITHUB_TOKEN", "GH_TOKEN", "GIT_SSH_COMMAND"}}
    env["GIT_TERMINAL_PROMPT"] = "0"
    with tempfile.TemporaryDirectory(dir=cache) as temp:
        folder = Path(temp) / "release"
        folder.mkdir()

        def git(*args):
            subprocess.run(["git", "-c", "credential.helper=", "-c", "protocol.version=2", *args],
                           cwd=folder, env=env, check=True, timeout=900)

        git("init", "--quiet", "--template=")
        git("config", "core.autocrlf", "false")
        git("remote", "add", "origin", PROJECT)
        git("config", "remote.origin.promisor", "true")
        git("config", "remote.origin.partialclonefilter", "blob:none")
        git("config", "core.sparseCheckout", "true")
        git("config", "core.sparseCheckoutCone", "false")
        info = folder / ".git/info"
        info.mkdir(exist_ok=True)
        wanted = SHELL | {"campus/", "maps/", "models/", "arrival/", "home/", "explore/", "engine.*.js"}
        (info / "sparse-checkout").write_text("".join("/"+s+"\n" for s in sorted(wanted)), encoding="ascii")
        git("fetch", "--no-tags", "--depth=1", "--no-recurse-submodules", "--filter=blob:none", "origin", commit)
        git("checkout", "--quiet", "--detach", commit)
        if sha(regular(folder, "play.html").read_bytes()) != lock["game"]:
            raise ValueError("入口与锁定版本不符，未写入缓存")
        # The fetched tree is a cache of public data, never another working repository.
        (folder / ".git").rename(Path(temp) / "transport")
        folder.rename(ready)
    return ready


def atlas_files(root):
    """The atlas is data, never evaluate page scripts to discover artwork."""
    markup = regular(root, "explore.html").read_text(encoding="utf-8")
    found = re.findall(r'<script type="application/json" id="data">([^<]+)</script>', markup)
    if len(found) != 1:
        raise ValueError("缺少唯一的出发点索引")
    data = json.loads(found[0])
    if data["game"] != "play.html" or data["web"] is not True:
        raise ValueError("起点页必须指向本站游戏")
    points = [p["id"] for place in data["menu"] for p in place["points"]]
    if not points or len(set(points)) != len(points) or set(points) != data["photos"].keys():
        raise ValueError("起点或照片索引不一致")
    paths = set()
    for pair in data["photos"].values():
        if not isinstance(pair, list) or len(pair) != 2:
            raise ValueError("每个起点都需要大图和缩略图")
        for path in pair:
            if not isinstance(path, str) or not re.fullmatch(r"\./explore/[0-9a-f]{24}\.webp", path):
                raise ValueError("起点预览路径错误")
            paths.add(path[2:])
    return paths


class Release:
    """Parse the public integrity directory without evaluating its JavaScript."""

    def __init__(self, source):
        self.root = source.resolve()
        self.html = regular(self.root, "play.html").read_text(encoding="utf-8")
        self.game = sha(self.html.encode())
        found = DIRECTORY.findall(self.html)
        if len(found) != 1:
            raise ValueError("找不到唯一的五山引擎资源目录")
        self.manifest = json.loads(found[0][1])
        if self.manifest["schema"] != 1 or list(self.manifest["maps"]) != ["campus"]:
            raise ValueError("当前运行版不兼容这份工具")
        m = self.manifest["maps"]["campus"]
        self.path = m["path"]
        content = regular(self.root, self.path).read_bytes()
        if self.manifest["files"][self.path] != {"bytes": len(content), "sha256": sha(content)}:
            raise ValueError("地图文件完整性校验失败")
        self.world = json.loads(content)
        if self.world["version"] != m["version"] or self.world["id"] != "campus":
            raise ValueError("地图与运行版版本不同")
        engines = re.findall(r'<script src="\./(engine\.[a-f0-9]{12}\.js)" integrity="sha256-([^"]+)"', self.html)
        if len(engines) != 1:
            raise ValueError("没有唯一的引擎脚本")
        self.script, expected = engines[0]
        script = regular(self.root, self.script).read_bytes()
        if base64.b64encode(hashlib.sha256(script).digest()).decode() != expected:
            raise ValueError("引擎脚本校验失败")
        files = set(self.manifest["files"]) | SHELL | {self.script}
        files.update(re.findall(r"arrival/[\w.-]+\.[0-9a-f]{12}\.webp", self.html))
        files.update("home/"+p.name for p in (self.root/"home").iterdir()
                     if re.fullmatch(r"[\w-]+\.(?:webp|mp4)", p.name))
        files.update(atlas_files(self.root))
        self.pages = {}
        for row in self.world["atlas"]["pages"]:
            digest = row[11]
            if not re.fullmatch("[0-9a-f]{16}", digest):
                raise ValueError("地图分区签名无效")
            self.pages["campus/pages/"+digest+".gz"] = (row[10], digest)
        files.update(self.pages)
        if len({name.lower() for name in files}) != len(files):
            raise ValueError("运行文件存在大小写冲突")
        self.files = sorted(files)

    def verify(self, lock=None, target=None):
        # Include the relative path in the inventory digest. A repacked filename
        # with identical contents is still a different version of the site.
        h = hashlib.sha256()
        for name in self.files:
            data = regular(self.root, name).read_bytes()
            digest = sha(data)
            if name.startswith("explore/") and not digest.startswith(Path(name).stem):
                raise ValueError(f"预览图片已变更 {name}")
            ref = self.manifest["files"].get(name)
            if ref and ref != {"bytes": len(data), "sha256": digest}:
                raise ValueError(f"版本不匹配 {name}")
            if name in self.pages and self.pages[name] != (len(data), digest[:16]):
                raise ValueError(f"分区已更改 {name}")
            h.update((name+"\0"+digest+"\n").encode())
            if target and name not in ("play.html", self.path):
                dst = target / name
                dst.parent.mkdir(parents=True, exist_ok=True)
                dst.write_bytes(data)
        info = dict(game=self.game, script=self.script, world=self.world["version"],
                    files=len(self.files), inventory=h.hexdigest())
        if lock is not None and any(lock[k] != v for k, v in info.items()):
            raise ValueError("运行文件与 game/runtime.lock.json 不一致，请换用该版本的完整文件")
        return info

    def assemble(self, world):
        if world is self.world:
            return self.path, regular(self.root, self.path).read_bytes(), self.html.encode()
        manifest = json.loads(DIRECTORY.search(self.html)[2])
        m = manifest["maps"]["campus"]
        content = json.dumps(world, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode()
        ref = sha(content)
        if not re.fullmatch(r"[a-f0-9]{64}", world["version"]):
            raise ValueError("无效地图版本")
        path = "maps/campus."+world["version"][:12]+"."+ref[:12]+".json"
        del manifest["files"][self.path]
        manifest["files"][path] = {"bytes": len(content), "sha256": ref}
        m.update(path=path, version=world["version"])
        encoded = json.dumps(manifest, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
        html = DIRECTORY.sub(lambda match: match[1]+encoded+match[3], self.html)
        html = html.replace('href="./'+self.path+'"', 'href="./'+path+'"')
        if self.path in html or 'href="./'+path+'"' not in html:
            raise ValueError("旧地图引用未完全替换")
        return path, content, html.encode()
