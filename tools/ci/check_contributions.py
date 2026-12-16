# SPDX-License-Identifier: MIT
"""静态检查暂存区，或用 --base <提交> --head HEAD 核对两次提交之间的改动。"""
import argparse
import ast
import json
import math
from pathlib import PurePosixPath
import re
import subprocess
import sys

STAGES = ("unstarted", "checking", "building", "built", "integrated", "checked")
CREDENTIALS = {".env", ".netrc", ".npmrc", "credentials.json", "secrets.json",
               "id_rsa", "id_ecdsa", "id_ed25519", "id_dsa"}


def check_path(path, mode):
    if mode not in (b"100644", b"100755"):
        raise ValueError("请提交普通文件，源码包不支持软链接或子模块")
    name = path.name.lower()
    if re.search(r"\.blend\d*(?:[~@]|\.(?:\d+|bak|tmp|gz|zip|zst))?$", name):
        raise ValueError("请提交建模脚本，工程和分卷放 Release，备份留在本地")
    if (name in CREDENTIALS or name.endswith((".pem", ".key", ".p12", ".pfx"))
            or name.startswith(".env.") and not name.endswith((".example", ".sample", ".template"))):
        raise ValueError("疑似凭据文件，请移出提交。示例配置可用 .env.example 和占位符")
    if (path.parts[:2] in {("web", "dist"), ("web", "publish"), ("web", "delivery")}
            or path.parts[:4] == ("web", "source", "web", "dist")
            or path.parts[0] in {"release-files", "examples", ".wushan-parts", "dist"}
            or re.fullmatch(r"Wushan(?:-(?:ground|kit|parts|game|web|R\d+))?", path.parts[0])
            or {".venv", "__pycache__", "node_modules"}.intersection(path.parts)
            or name.endswith((".pyc", ".pyo")) or name in {".ds_store", "wushan-ride.html"}):
        raise ValueError("本地构建物或缓存，请移出提交，保留源码和必要输入")


def check_status(data, district):
    if not isinstance(data, dict) or data.get("id") != district:
        raise ValueError("status.json 的 id 应与分区目录名一致")
    if data.get("stage") not in STAGES or not isinstance(data.get("sites"), list):
        raise ValueError("sites 应为数组，stage 可用 " + " / ".join(STAGES))
    seen = set()
    for i, site in enumerate(data["sites"]):
        key = site.get("id") if isinstance(site, dict) else None
        if not isinstance(key, str) or not key.strip() or key in seen:
            raise ValueError(f"sites[{i}].id 应为分区内唯一的非空字符串")
        seen.add(key)
        for field, size in (("xy", 2), ("view", 4)):
            coords = site.get(field)
            if (not isinstance(coords, list) or len(coords) != size
                    or not all(type(x) in (int, float) and math.isfinite(x) for x in coords)):
                raise ValueError(f"sites[{i}].{field} 应包含 {size} 个有限数值")


def reject_constant(value):
    raise ValueError(f"JSON 不支持 {value}")


def check_source(path, data):
    district = len(path.parts) == 4 and path.parts[:2] == ("src", "districts")
    if path.suffix.lower() == ".py":
        compile(data, str(path), "exec")  # 仅编译，不导入或运行提交的代码。
        if district and path.name == "model.py":
            tree = ast.parse(data)
            for node in tree.body:
                if isinstance(node, ast.FunctionDef) and node.name == "build":
                    args = node.args
                    count = len(args.posonlyargs) + len(args.args)
                    if count >= 1 and count - len(args.defaults) <= 1 and None not in args.kw_defaults:
                        return
            raise ValueError("分区入口应定义可用单个位置参数调用的顶层函数 def build(m)")
    else:
        value = json.loads(data.decode("utf-8"), parse_constant=reject_constant)
        if district and path.name == "status.json":
            check_status(value, path.parent.name)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", default="HEAD")
    parser.add_argument("--head", help="默认检查暂存区")
    args = parser.parse_args()
    revisions = [args.base, args.head] if args.head else ["--cached", args.base]
    # 从 Git 对象读取，避免文件名歧义、软链接和未暂存改动影响结果。
    raw = subprocess.check_output(["git", "diff", "--raw", "--no-abbrev", "-z",
                                   "--no-renames", "--diff-filter=ACMRT", *revisions, "--"])
    fields = iter(raw.split(b"\0"))
    errors = total = 0
    for header, filename in zip(fields, fields):
        _, mode, _, oid, _ = header.split()
        path = PurePosixPath(filename.decode("utf-8", errors="surrogateescape"))
        total += 1
        try:
            check_path(path, mode)
            if path.suffix.lower() in {".py", ".json"}:
                check_source(path, subprocess.check_output(["git", "cat-file", "blob", oid]))
        except (SyntaxError, ValueError, OverflowError, RecursionError) as error:
            errors += 1
            message = f"第 {error.lineno} 行 {error.msg}" if isinstance(error, SyntaxError) else str(error)
            # 路径和错误文本不应被 CI 当作工作流命令。
            line = f"检查失败 {str(path)!r}  {message!r}"
            print(line.replace("##[", "## [").replace("::", ": :"), file=sys.stderr)
    print(f"共检查 {total} 个新增或修改的文件，{errors} 个问题。")
    return int(bool(errors))


if __name__ == "__main__":
    sys.exit(main())
