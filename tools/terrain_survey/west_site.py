# SPDX-License-Identifier: GPL-3.0-only
"""Rebuild on the approved West Lake survey without replaying the earlier street.

The native survey owns the changed blades of the lake bank, the 30 vertices
which moved into the parent terrain and the relocated palm. Retain only the
reviewed local edits, never a second campus surface, grid or save table.
"""

import argparse
import gzip
import hashlib
import json
from pathlib import Path

import numpy as np

PRIOR = "8bf8ffb1cad92bce953a5f25b1599554afd121c47811f757fff106f08ca8c715"
SOURCE = Path(__file__).with_name("west_site.json.gz")
WATERFRONT = {"181bf4c80ada1e4e", "7997b193e9d3e16b"}
REVIEWED = "ae499e49942e1eb9d72235e9d73055662b5b501b38893ae0b00fd128964444c8"


def sha(data):
    return hashlib.sha256(data).hexdigest()


def extract(packet):
    """Select only the two affected west pages and their audited anchors."""
    if sha(packet) != PRIOR:
        raise ValueError("expected the reviewed Huashan parent")
    raw = gzip.decompress(packet)
    end = 4 + int.from_bytes(raw[:4], "little")
    h = json.loads(raw[4:end])
    spec = h["relief"]
    scope = {key: spec[key] for key in ("street", "graded", "posts", "transplants", "source")}
    scope.update(
        schema=1,
        prior=PRIOR,
        geometry=h["geometry"],
        contact=h["contact"],
        models=h["models"],
        fit={k: v for k, v in spec["parents"] if k in ("campus/sitefit.bin.gz", "campus/hsreal.bin.gz")},
        fans=[row for row in spec["fans"] if row[0] in WATERFRONT],
        core=sha(raw[-spec["bytes"] :]),
        turn=[],
    )
    for page in h["pages"]:
        size = page[3] * 18
        if page[2] == "relief-kerb" and page[3] in (82, 88):
            (match,) = [r for r in spec["verges"] if r[2:] == page[2:4]]
            if match[:2] != ["181bf4c80ada1e4e", 8]:
                raise ValueError("unexpected kerb page")
            scope["turn"].append([page, raw[end : end + size].hex()])
        end += size
    if len(scope["turn"]) != 2 or end + spec["bytes"] != len(raw):
        raise ValueError("missing west support")
    return json.dumps(scope, separators=(",", ":"), sort_keys=True).encode()


def load(atlas):
    raw = gzip.decompress(SOURCE.read_bytes())
    if sha(raw) != REVIEWED:
        raise ValueError("west source changed")
    data = json.loads(raw)
    if (
        data["prior"] != PRIOR
        or data["contact"] != atlas["contact"]["sha256"]
        or data["geometry"] != atlas["geometry"]["sha256"]
    ):
        raise ValueError("wrong survey")
    layers = {f["path"]: f["sha256"] for f in atlas["layers"]}
    if not data["fit"].items() <= layers.items():
        raise ValueError("west base changed; survey the new fit and signed streets first")
    return data


def grade(data, grid):
    patch = data["street"]
    keys, old, new = np.asarray(patch["coarse"]).T
    if len(keys) != 119 or len(set(keys)) != len(keys) or not np.array_equal(grid.ravel()[keys], old):
        raise ValueError("applying a stale, repeated or partial grade")
    bed = grid.copy()
    bed.ravel()[keys] = new
    return bed, patch


def turn(data):
    out = []
    for page, encoded in data["turn"]:
        layout = np.frombuffer(bytes.fromhex(encoded), "u1").reshape(9, 2, -1)
        xyz = layout.transpose(0, 2, 1).copy().view("<i2").reshape(9, -1).T.reshape(-1, 3, 3)
        cm = xyz.astype(np.int64) + [page[0] * 3200, 0, page[1] * 3200]
        out.append(("181bf4c80ada1e4e", 8, np.empty((0, 3, 3)), cm * 10, "shore"))
    return out


def transfer(data, blocks, frames, raw, ordinal, surface, groups, reserved):
    """Transfer only reviewed fragment addresses. Validate every touched source corner."""
    index = {(q[0], q[1]): i for i, q in enumerate(blocks)}
    starts = np.cumsum([0] + [r[-1] for r in blocks])
    for i, row in enumerate(blocks):
        if row[0] in WATERFRONT:
            surface.repairs.pop(i, None)
            groups.pop(i, None)
    for page, chunk, fragment, size, base, _, flags, edits in data["fans"]:
        i = index[page, chunk]
        if page in reserved or blocks[i][3:5] != [fragment, size] or frames[i][5] != base:
            raise ValueError("west fragment order changed")
        lo, hi = starts[i : i + 2]
        for face, src, *_ in edits:
            k = lo + ordinal[lo:hi].searchsorted(face)
            if (
                k >= hi
                or ordinal[k] != face
                or not np.array_equal(surface.local(k, raw["p"][k].astype(float)).ravel(), src)
            ):
                raise ValueError(f"west survey no longer matches {page}/{chunk}/{face}")
        groups[i] = list(flags)
        surface.repairs[i] = list(edits)


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("original", type=Path)
    ap.add_argument("dest", type=Path)
    args = ap.parse_args()
    subset = extract(args.original.read_bytes())
    print(sha(subset))
    with args.dest.open("xb") as stream:
        stream.write(gzip.compress(subset, compresslevel=9, mtime=0))
