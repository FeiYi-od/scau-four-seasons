# SPDX-License-Identifier: MIT
"""Build the campus iframe with the checked-out Web sources and their CSP."""
from html import escape
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

HERE = Path(__file__).resolve().parent


def visit(config):
    config["start"] = "arena"
    stop = next(item for item in config["landmarks"] if item["id"] == "arena")
    stop.update(position=[146.5, -489.5, 180], tilt=-4)
    return (HERE / "client/ride-link.js").read_text(encoding="utf-8")


def campus():
    # The Web builder imports its own module named build. Isolate its imports.
    with TemporaryDirectory() as target:
        subprocess.run([sys.executable, "-B", str(Path(__file__).resolve()), target], check=True)
        dest = Path(target)
        page = (dest / "index.html").read_text(encoding="utf-8")
        policy = (dest / "policy.txt").read_text(encoding="utf-8").strip()
    policy = escape(policy.replace("frame-ancestors 'self'; ", ""), quote=True)
    anchor = '<meta charset="utf-8">'
    if page.count(anchor) != 1:
        raise ValueError("找不到校园离线页的编码声明")
    return page.replace(anchor, anchor + f'<meta http-equiv="Content-Security-Policy" content="{policy}">')


if __name__ == "__main__":
    sys.path.insert(0, str(HERE.parent / "web/source/web"))
    from build_online import DEFAULT_COMMIT, REPO, build_online

    build_online(DEFAULT_COMMIT, REPO, "offline", destination=Path(sys.argv[1]), offline_visit=visit)
