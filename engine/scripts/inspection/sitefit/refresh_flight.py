# SPDX-License-Identifier: MIT
"""Recapture the installed world once, bake both resolutions and report exact changes.

Start in engine/. Only --install changes the two receipts or any shipped assets.
"""
import argparse
import gzip
import json
from pathlib import Path
import subprocess
import sys

from flight_tiles import unchanged
from install_flight import install, plan, verify, checked, read

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]


def retain_overview(sky):
    """As with the sectors, keep signed identical colour and decoded depth."""
    path = ROOT / "public/campus/overflight.bin.gz"
    current = ROOT / "content/authoring/overflight.json"
    if not path.exists() or not current.exists():
        return
    receipt, old = sky / "overflight.json", read(current)
    card = read(receipt)
    if old["sha256"] == card["sha256"]:
        return
    target = sky / "overflight.bin.gz"
    data = gzip.decompress(verify(target, card, card["geometry"]))
    k = 4 + int.from_bytes(data[:4], "little")
    header = json.loads(data[4:k])
    split = k + header["albedo"]
    reusable = unchanged(path, old, header, data[k:split], data[split:])
    if reusable is not None:
        target.write_bytes(reusable)
        card.update(bytes=len(reusable), sha256=old["sha256"])
        receipt.write_text(json.dumps(card, indent=2, sort_keys=True) + "\n")


def compare(sky, near, receipt):
    edits, retired = plan(sky, near, ROOT)
    changed, kept = [], []
    for path, payload in edits.items():
        name = path.relative_to(ROOT).as_posix()
        if path.exists() and path.read_bytes() == payload:
            kept.append(name)
        else:
            changed.append(name)
    book = read(near / "regions.json")
    total = len(book["tiles"])
    seen = [key for tile in book["tiles"] for key in tile["places"]]
    checked(len(seen) == receipt["anchors"], "Compiled anchor count changed")
    return dict(receipt, sectors=total,
                reused=sum(name.startswith("public/campus/flight/") for name in kept),
                overview=read(sky / "overflight.json")["sha256"],
                changed=changed, retired=sorted(p.relative_to(ROOT).as_posix() for p in retired))


def refresh(job, mode):
    checked(not job.exists(), "Use a new staging directory")
    sky, high, near = job / "sky", job / "hi", job / "near"
    sky.mkdir(parents=True)

    def run(tool, *args):
        exe = ["node", "--import", "tsx"] if tool.endswith(".ts") else [sys.executable, "-B"]
        subprocess.run([*exe, HERE / tool, *map(str, args)], check=True, cwd=ROOT)

    run("survey.ts", sky / "fixed.json")
    run("capture.ts", sky / "scene", -1600, -1152, 1600, 832, 8)
    run("overflight.py", sky)
    retain_overview(sky)
    run("flight_detail.py", sky, high)
    run("flight_tiles.py", sky, high, near, "--reuse-unchanged")
    run("checkFlight.ts", sky / "overflight.json", near / "regions.json", job / "world.json")
    report = compare(sky, near, read(job / "world.json"))
    report["mode"] = mode
    if mode == "install":
        install(sky, near, ROOT)
        checked(not compare(sky, near, report)["changed"], "Incomplete aerial installation")
    (job / "report.json").write_text(json.dumps(report, indent=2, sort_keys=True) + "\n")
    print(report["version"][:12], report["destinations"], "destinations,", report["anchors"],
          "anchors,", report["reused"], "/", report["sectors"], "unchanged sectors")
    for name in report["changed"]:
        print("Changed:", name)
    for name in report["retired"]:
        print("Inspect retired sector:", name)
    if mode == "verify":
        checked(not report["changed"] and not report["retired"], "Installed aerial differs from this bake")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("job", type=Path)
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--install", action="store_true")
    group.add_argument("--verify", action="store_true")
    cli = parser.parse_args()
    refresh(cli.job.resolve(), "install" if cli.install else "verify" if cli.verify else "compare")
