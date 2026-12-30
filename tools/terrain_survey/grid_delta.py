# SPDX-License-Identifier: GPL-3.0-only
"""Audit the public centimetre grid separately from authored paving and stairs.

Compare two relief.bin.gz packets without mounting the world or requiring
private survey inputs. An assembly-only change keeps the same measured runs,
the same source frame and the same ordered inputs. Entries can still add
explicit local supports. Report their coverage separately.
"""

import argparse
import gzip
import hashlib
import json
import runpy
import struct
from pathlib import Path

import numpy as np

LIMIT = 32 * 1024 * 1024


def unpack(raw):
    if not 4 < len(raw) <= LIMIT:
        raise ValueError("invalid relief size")
    offset = 4 + struct.unpack_from("<I", raw)[0]
    if not 4 < offset <= min(8_000_004, len(raw)):
        raise ValueError("invalid relief header")
    header = json.loads(raw[4:offset])
    payload = memoryview(raw)[offset:]
    spec = header["relief"]
    if header["name"] != "relief" or spec["schema"] != 1:
        raise ValueError("unknown relief format")
    x, z, width, height, step = spec["frame"]
    runs, nodes = spec["runs"], spec["nodes"]
    if not (
        all(type(v) is int for v in (x, z, width, height, step, runs, nodes))
        and step == 2
        and min(width, height) > 1
        and width * height <= 12_000_000
        and 1 <= runs <= min(100_000, nodes)
        and nodes <= 2_000_000
    ):
        raise ValueError("invalid grid frame")
    for page in header["pages"]:
        n = page[3]
        if type(n) is not int or n < 0:
            raise ValueError("invalid contact page")
        offset += 18 * n
    length = runs * 6 + nodes * 4
    # Like contacts and edge commands, the signed WSP edits are outside
    # the centimetre runs. Check framing here; the client checks each edit.
    tail = 0
    if "entryTape" in header:
        tape = header["entryTape"]
        counts = tape.get("counts") if isinstance(tape, dict) else None
        if not (
            isinstance(counts, list)
            and len(counts) == len(spec.get("entries", {}).get("blocks", [])) <= 512
            and all(type(n) is int and n >= 0 for n in counts)
            and 0 < sum(counts) <= 64000
            and type(tape.get("schema")) is int and tape["schema"] == 1
            and type(tape.get("bytes")) is int and tape["bytes"] == 35 * sum(counts)
        ):
            raise ValueError("invalid entry tape")
        tail = tape["bytes"]
    if "fanTape" in header:
        # This standalone CLI also runs under -I, without sibling imports.
        codec = runpy.run_path(str(Path(__file__).with_name("fan_tape.py")))
        codec["fan_spec"](header, payload)
        tail += header["fanTape"]["bytes"]
    if len(raw) - offset - tail != spec["bytes"] or spec["bytes"] != length + spec.get("groundEdges", {}).get(
        "bytes", 0
    ):
        raise ValueError("inconsistent relief length")
    data = memoryview(raw)[offset : offset + length]
    indices = np.empty(nodes, dtype=np.int64)
    values = np.empty((2, nodes), dtype="<i2")
    at = end = used = 0
    for _ in range(runs):
        if at + 6 > len(data):
            raise ValueError("truncated grid run")
        start, n = struct.unpack_from("<IH", data, at)
        at += 6
        if (
            not n
            or start < end
            or start + n > width * height
            or start % width + n > width
            or at + 4 * n > len(data)
            or used + n > nodes
        ):
            raise ValueError("invalid grid run")
        end = start + n
        indices[used : used + n] = np.arange(start, end)
        values[:, used : used + n] = np.frombuffer(data, "<i2", count=n * 2, offset=at).reshape(2, n)
        at += 4 * n
        used += n
    if at != len(data) or used != nodes or not values[1].all():
        raise ValueError("noncanonical grid runs")
    inputs = {
        "geometry": header["geometry"],
        "contact": header["contact"],
        **{k: spec[k] for k in ("navigation", "parents", "source", "frame")},
    }
    slots = {}
    for k, old, new in spec.get("entries", {}).get("coarse", []):
        if not 0 <= k < width * height or k in slots:
            raise ValueError("duplicate or invalid entry support")
        slots[k] = (old, new)
    return inputs, hashlib.sha256(data).hexdigest(), indices, values, slots


def read_packet(path):
    with gzip.open(path, "rb") as f:
        return unpack(f.read(LIMIT + 1))


def compare(a, b):
    sources, first, old, one, prior = a
    target, last, new, two, post = b
    if sources["frame"] != target["frame"]:
        raise ValueError("different grid frames; survey in common world coordinates first")
    x, z, width, _, step = target["frame"]
    common, i, j = np.intersect1d(old, new, assume_unique=True, return_indices=True)
    keys = np.union1d(old, new)
    change = np.zeros(len(keys), dtype=np.int32)
    change[np.searchsorted(keys, new)] = two[1]
    change[np.searchsorted(keys, old)] -= one[1]
    delta = abs(change)
    moved = keys[delta != 0]
    base = common[one[0, i] != two[0, j]]
    drift = [k for k in sources if sources[k] != target[k]]
    equal = not drift and first == last
    report = {
        "sameSurvey": equal,
        "changedInputs": drift,
        "before": first,
        "after": last,
        "added": int(len(new) - len(common)),
        "removed": int(len(old) - len(common)),
        "changedBaseCmNodes": len(base),
        "changedDeltaCmNodes": len(moved),
        "peakDeltaCm": int(delta.max()),
        "entrySupports": {
            "before": len(prior),
            "after": len(post),
            "changed": sum(prior.get(k) != post.get(k) for k in prior.keys() | post.keys()),
        },
    }
    if len(moved) + len(base):
        dirty = np.union1d(moved, base)
        xx = x + dirty % width * step
        zz = z + dirty // width * step
        report["boundsXZ"] = [int(t) for t in (xx.min(), zz.min(), xx.max(), zz.max())]
        k = int(keys[np.argmax(delta)] if len(moved) else base[0])
        report["firstPeakXZ"] = [x + k % width * step, z + k // width * step]
    return report


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("before", type=Path)
    p.add_argument("after", type=Path)
    p.add_argument(
        "--assembly-only",
        action="store_true",
        help="reject changes to the measured grid or its source identity",
    )
    args = p.parse_args()
    summary = compare(read_packet(args.before), read_packet(args.after))
    print(json.dumps(summary, ensure_ascii=False))
    if args.assembly_only and not summary["sameSurvey"]:
        p.exit(1, "Measured grid or input identity changed outside the assembly layer.\n")


if __name__ == "__main__":
    main()
