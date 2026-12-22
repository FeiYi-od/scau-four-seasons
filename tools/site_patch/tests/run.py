# SPDX-License-Identifier: GPL-3.0-only
"""Execute the public Blender CLI, including its real process exit status."""
from pathlib import Path
import argparse
import hashlib
import json
import subprocess

HERE = Path(__file__).resolve().parent
MAIN = HERE.parent / "main.py"
HUIZE = "6936cefda8e58f78bcb84f921ee17c2cc7215f0b0c8fb1801e766e01def52bdb"


def read(path):
    return json.loads(path.read_bytes())


def signature(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def run(options):
    out = options.out.resolve()
    out.mkdir(parents=True)
    head = [options.blender, "--background", "--factory-startup", "--offline-mode", "--disable-autoexec"]
    commands = []

    def invoke(name, *args, setup=None, opened=None, expect=0):
        cmd = [*head, *([opened] if opened else []), "--python-exit-code", "1",
               "--python", HERE / "fixture.py" if setup else MAIN, "--", *args]
        log = out / (name + ".log")
        with log.open("xb") as stream:
            status = subprocess.run(cmd, stdout=stream, stderr=subprocess.STDOUT).returncode
        commands.append({"name": name, "expected": expect, "actual": status})
        if status != expect:
            raise AssertionError(f"{name} returned {status}, see {log}")

    def patch(name, action, *args, expect=0):
        invoke(name, action, *args, "--out", out/name, expect=expect)
        return out/name

    if options.huize:
        base = options.huize.resolve()
        assert signature(base) == HUIZE, "Requires the pinned Huize-Pavilion.blend"
        site, group = "LS-029", "惠泽亭 · 洪泽湖西岸 HZ55"
    else:
        base = out/"fixture.blend"
        invoke("fixture", "fixture", base, setup=True)
        site, group = "fixture", "楼"
    initial = signature(base)
    catalog = read(patch("catalog", "list", "--base", base)/"catalog.json")
    assert catalog["source"]["sha256"] == initial
    part = patch("take", "extract", "--base", base, "--site", site, "--collection", group)
    manifest, take = part/"manifest.json", part/"site.blend"
    m = read(manifest)
    if not options.huize:
        assert m["editable"][0]["id"] == "test.floor"
        assert {r["sourceName"] for r in m["references"]} == {"邻楼", "道路"}
        assert [r["name"] for r in m["dependencies"]] == ["门厅基准"]
        assert abs(m["editable"][0]["world"][0][3] - 12300) < .001
        assert abs(m["boundsM"][0][2] + 4.15) < .001
        for opt, key in [("id", "test.floor"), ("object", "门厅")]:
            by = patch(opt, "extract", "--site", site, "--base", base, "--"+opt, key)
            assert read(by/"manifest.json")["editable"] == m["editable"]
    for mode in ["clean", "edit", "scale", "axis", "units", "copy", "lost", "reference"]:
        target = take if mode == "clean" else out/(mode + ".blend")
        if target != take:
            invoke("make-"+mode, mode, target, setup=True, opened=take)
        valid = mode in {"clean", "edit"}
        result = patch(mode, "apply", "--manifest", manifest, "--edited", target,
                       "--base", base, expect=0 if valid else 1)
        audit = read(result/"audit.json")
        assert audit["ok"] == valid and (result/"merged.blend").exists() == valid
        if valid:
            verified = read(result/"verification.json")
            assert verified["ok"] and not verified["changedOutsideScope"]
            assert verified["beforeObjects"] == verified["afterObjects"] == len(catalog["objects"])
            assert verified["unchangedBeforeSha256"] == verified["unchangedAfterSha256"]
            if mode == "clean":
                assert verified["mergedSha256"] == initial
            else:
                scan = read(patch("compare", "reuse", "--base", base, "--updated", result/"merged.blend")/"reuse.json")
                assert scan["revision"]["unitChanged"] is False
                assert scan["sources"][0]["sha256"] == initial
                assert not any(row["multipleSources"] for row in scan["candidates"])
                assert len(scan["revision"]["changes"]) == 1
                assert "geometry" in scan["revision"]["changes"][0]["fields"]
                assert len(verified["changed"]) == 1
                assert {r["code"] for r in audit["issues"]} >= {"position", "geometry"}
        else:
            code = {"copy": "duplicate_id", "lost": "missing_id",
                    "reference": "reference_changed"}.get(mode, mode)
            assert code in {r["code"] for r in audit["issues"] if r["severity"] == "error"}
    rejected = patch("mismatch", "apply", "--manifest", manifest, "--edited", take,
                     "--base", out/"edit.blend", expect=1)
    assert not (rejected/"merged.blend").exists()
    assert "source_mismatch" in {v["code"] for v in read(rejected/"audit.json")["issues"]}
    assert signature(base) == initial
    (out/"checks.json").write_text(json.dumps(commands, indent=2), encoding="utf-8")
    print(f"{len(commands)} commands passed. Source SHA-256 {initial}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", required=True, type=Path)
    parser.add_argument("--blender", default="blender")
    parser.add_argument("--huize", type=Path, help="Use the pinned HZ55 asset, not the small test scene.")
    run(parser.parse_args())
