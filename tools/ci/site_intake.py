# SPDX-License-Identifier: MIT
"""One manual request on the checked-out revision. Never accept a path, ref, PR or CLI options."""
from hashlib import file_digest
import json
import os
from pathlib import Path
import re
import runpy
import shutil
import subprocess
import sys
import tempfile

ENGINE = Path(__file__).resolve().parents[2] / "engine"
INTAKE = ENGINE / "scripts/inspection/sitefit/intake.py"


def request(event, ref, inputs):
    kind, target = inputs.get("kind"), inputs.get("target")
    if (event != "workflow_dispatch" or not ref.startswith("refs/heads/")
            or ref.startswith("refs/heads/gh-readonly-queue/")):
        raise ValueError("仅支持手动选择已审阅的同仓分支")
    if (kind not in ("asset", "at") or not isinstance(target, str)
            or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]{0,95}", target)):
        raise ValueError("输入一项已装配的资产或旅行点 ID")
    return kind, target


def package(job, out, commit, kind, target):
    # Keep the signed pixel field for --against. Leave the compiler and raw scene behind.
    names = ["README.md", "intake.json", "roads.json", "network.json", "trial/fixed.json",
             "trial/trial.json", "trial/index.html", "trial/focus.webp", "trial/height.png"]
    if (job / "mounted-finishes.json").exists():
        names.append("mounted-finishes.json")
    trial = json.loads((job / "trial/trial.json").read_bytes())
    expected = {"trial/world.field": trial["fieldSHA256"]}
    for tile in trial["sectors"]:
        x, z, _, _ = tile["box"]
        stem = f"sector-{x:d}-{z:d}"
        if tile["preview"] != stem + ".webp":
            raise ValueError("分区预览文件名不符")
        expected[f"trial/{stem}.webp"] = tile["colourSHA256"]
        expected[f"trial/{stem}-depth.png"] = tile["heightSHA256"]
    out.mkdir()
    (out / "trial").mkdir()
    for name in [*names, *expected]:
        src = job / name
        if not src.is_file() or src.resolve() != src or not src.stat().st_size:
            raise ValueError("试装缺少独立文件 " + name)
        shutil.copyfile(src, out / name)
    # Re-read the actual archive using the same verifier as --against.
    doc = runpy.run_path(str(INTAKE))["previous"](out)
    (out / "COMMIT").write_text(commit + "\n", encoding="ascii")
    (out / "TARGET").write_text(f"--{kind} {target}\n", encoding="ascii")
    with (out / "SHA256SUMS").open("x", encoding="ascii") as sums:
        for name in sorted([*names, *expected, "COMMIT", "TARGET"]):
            with (out / name).open("rb") as stream:
                digest = file_digest(stream, "sha256").hexdigest()
            if name in expected and expected[name] != digest:
                raise ValueError("分区图像或高程场与回执不符")
            print(digest, " " + name, file=sums)
    return doc


def main():
    env = os.environ
    inputs = json.loads(Path(env["GITHUB_EVENT_PATH"]).read_bytes())["inputs"]
    kind, target = request(env["GITHUB_EVENT_NAME"], env["GITHUB_REF"], inputs)
    commit = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ENGINE, text=True).strip()
    if commit != env["GITHUB_SHA"]:
        raise ValueError("试装版本与手动选择的提交不一致")
    temp = Path(env["RUNNER_TEMP"]).resolve()
    with tempfile.TemporaryDirectory(dir=temp) as scratch:
        job = Path(scratch) / "trial-job"
        result = subprocess.run([sys.executable, "-IB", INTAKE, job, "--" + kind, target],
                                cwd=ENGINE, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
        if not (job / "intake.json").is_file():
            raise ValueError("未完成试装。请核对已安装的 ID，在同一提交本地运行 intake.py 定位原因")
        doc = package(job, temp / "site-intake", commit, kind, target)
    # Don't publish the raw event, process output or contributor-provided Markdown.
    with open(env["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as summary:
        print(f"## 单点试装 · `{target}`\n\n提交 `{commit}`\n", file=summary)
        print(f"{len(doc['assets'])} 件模型，{len(doc['sectors'])} 个分区，{int(doc['roads']['roads'])} 条道路，"
              f"{len(doc['candidates'])} 组接点待查。\n", file=summary)
        print("解压后打开 `trial/index.html`，从 `README.md` 核对来源。"
              "只检查已装配地图，静态接点仍需双向实走。", file=summary)
    with open(env["GITHUB_OUTPUT"], "a", encoding="ascii") as step:
        print("ready=true", file=step)
    return result.returncode


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError, ValueError, KeyError) as error:
        sys.exit(str(error))
