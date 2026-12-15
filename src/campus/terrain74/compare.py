# SPDX-License-Identifier: MIT
"""Check a Blender readback against a pinned Wushan snapshot, not the .blend bytes."""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def digest(*arrays):
    value = hashlib.sha256()
    for data in arrays:
        value.update(str((data.dtype.str, data.shape)).encode())
        value.update(np.ascontiguousarray(data).tobytes())
    return value.hexdigest()


def fingerprint(checked):
    report = read(checked / "reopen.json")
    result = {k: report[k] for k in ("scenes", "objects", "images", "marked_views",
                                     "opening_camera", "shore", "seams")}
    result["terrain"] = digest(np.load(checked / "bed.npy"))
    result["meshes"] = {}
    for name in sorted(report["mesh_diffs"]):
        with np.load(checked / (name + ".npz")) as mesh:
            result["meshes"][name] = digest(mesh["p"], mesh["t"], mesh["m"])
    for key in ("views", "tracks", "moves", "trunks", "clouds"):
        obj = read(checked.parent / "model" / (key + ".json"))
        result[key] = hashlib.sha256(json.dumps(obj, sort_keys=True).encode()).hexdigest()
    return result


def differences(ref, actual, prefix=""):
    for key in sorted(ref.keys() | actual.keys()):
        if key not in ref or key not in actual:
            yield prefix + key
        elif isinstance(ref[key], dict) and isinstance(actual[key], dict):
            yield from differences(ref[key], actual[key], prefix + key + ".")
        elif ref[key] != actual[key]:
            yield prefix + key


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="R74 构建输出目录")
    args = parser.parse_args()
    reference = read(HERE / "reference.json")
    current = fingerprint(args.output / "terrain74/checked")
    changed = list(differences(reference, current))
    if changed:
        raise SystemExit("以下项目与基准有差异，请检查版本和浮点精度。\n" + "\n".join(changed))
    print("与 R74 基准一致。", len(current["meshes"]), "组网格，",
          len(current["shore"]), "处水面记录，", current["marked_views"], "个机位。")
