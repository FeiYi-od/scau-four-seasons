# SPDX-License-Identifier: MIT
"""Smoke-test an existing build with the same local server as build.py --serve."""
import argparse
from functools import partial
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build import PreviewServer, Server


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("site", type=Path)
    cli.add_argument("--port", type=int, default=4187)
    args = cli.parse_args()
    root = args.site.resolve(strict=True)
    for name in ("index.html", "explore.html", "play.html"):
        if not (root / name).is_file():
            cli.error(f"Missing built page {name}")
    if not 0 <= args.port <= 65535:
        cli.error("Invalid port")
    with PreviewServer(("127.0.0.1", args.port), partial(Server, directory=str(root))) as server:
        print(f"http://127.0.0.1:{server.server_port}/", flush=True)
        server.serve_forever()


if __name__ == "__main__":
    main()
