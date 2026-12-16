# SPDX-License-Identifier: GPL-3.0-only
"""Build both offline editions. No server and no modification of the input sports project."""
import argparse
import base64
import gzip
from campus import campus
import json
import re
import subprocess
from pathlib import Path
import tempfile
import html

from model import build, summary

HERE = Path(__file__).resolve().parent
CLIENT = HERE/"client"
ROOT = HERE.parent


def read(path):
    return path.read_text(encoding="utf-8")


def encoded(data, compress=True):
    if isinstance(data, str):
        data = data.encode("utf-8")
    if compress:
        data = gzip.compress(data, compresslevel=9, mtime=0)
    return base64.b64encode(data).decode("ascii")


def local(args):
    out = args.out.resolve()
    source = args.sports.resolve() if args.sports else HERE
    shell_dir = args.shell or out/"shell"
    if args.shell is None:
        out.mkdir(parents=True, exist_ok=True)
        gym = out/"Gym.blend"
        cmd = [args.blender, "-b", "--factory-startup", "--disable-autoexec", "--python-exit-code", "1"]
        font = ["--font", str(args.font.resolve())] if args.font else []
        subprocess.run([*cmd, "-P", str(HERE/"blender_build.py"), "--", "--output", str(gym), *font], check=True)
        subprocess.run([*cmd, str(gym), "-P", str(HERE/"export_shell.py"), "--", "--out", str(shell_dir)], check=True)
    notices = [read(ROOT/"src/campus/terrain74/CREDITS.md"), read(ROOT/"LICENSE"), read(ROOT/"LICENSE-MIT"),
               read(source/"node_modules/three/LICENSE")]
    stylesheet = read(CLIENT/"base.css")
    player = b""
    if args.sports:
        player = (source/"public/models/athlete.glb").read_bytes()
        notices.append(read(source/"public/models/LICENSE-quaternius.txt"))
        stylesheet = read(source/"src/style.css")
    with tempfile.TemporaryDirectory() as folder:
        client = Path(folder)/"client.js"
        subprocess.run(["node", str(HERE/"bundle.mjs"), str(source) if args.sports else "-", str(client)],
                       cwd=HERE, check=True)
        script = read(client)
    stylesheet += "\n" + read(CLIENT/"arena.css")
    outside = campus()
    template = read(CLIENT/"shell.html")
    data = {"campus": encoded(outside), "athlete": encoded(player, False),
            "code": re.sub(r"</script", r"<\\/script", script, flags=re.IGNORECASE),
            "styles": stylesheet, "notices": html.escape("\n\n".join(notices))}
    out.mkdir(parents=True, exist_ok=True)
    for edition in (["web", "hd"] if args.edition=="both" else [args.edition]):
        model = build(edition=="web")
        if not args.sports:
            for part in model["rooms"]["lobby"]["layers"]["access"]:
                if part[0]=="t" and part[2]=="趣味挑战    /    PLAY":
                    part[2]="场馆导览    /    INFO"
        report = summary(model)
        shell = (shell_dir/(edition+".bin.gz")).read_bytes()
        if gzip.decompress(shell)[:4]!=b"WSH1":
            raise ValueError("外景模型格式不匹配，请重新运行 export_shell.py")
        data["shell"] = encoded(shell, False)
        data["indoor"] = encoded(json.dumps(model, ensure_ascii=False, separators=(",", ":"), allow_nan=False))
        data["edition"] = "Web" if edition=="web" else "HD"
        page = re.sub(r"@@([a-z]+)@@", lambda m: data[m[1]], template).encode("utf-8")
        if edition=="web" and len(page)>100_000_000:
            raise ValueError(f"超出 Web 单文件上限 {len(page)} bytes")
        target = out/("Wushan-"+data["edition"]+".html")
        target.write_bytes(page)
        report.update(bytes=len(page), model_encoded_bytes=len(data["indoor"]),
                      shell_encoded_bytes=len(data["shell"]))
        print(target, report)


if __name__=="__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--sports", type=Path, help="可选，本地 stick-sports 源码目录")
    parser.add_argument("--blender", default="blender")
    parser.add_argument("--font", type=Path)
    parser.add_argument("--out", type=Path, default=HERE/"dist")
    parser.add_argument("--shell", type=Path, help="可选，复用已导出的场馆外景，跳过 Blender")
    parser.add_argument("--edition", choices=["both", "hd", "web"], default="both")
    local(parser.parse_args())
