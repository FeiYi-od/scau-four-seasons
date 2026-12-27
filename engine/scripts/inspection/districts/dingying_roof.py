# SPDX-License-Identifier: MIT
"""Recover just the omitted faces of the old 693341412 roof and gable.

From engine/ run python scripts/inspection/districts/dingying_roof.py OUT.json.
Both components contain faces already claimed by the same installed GLB.
No selection by height or paint alone. Preserve every unrelated source,
including the street light at the north end and the entire contact layer.
"""

import gzip
import hashlib
import json
import sys
from collections import defaultdict
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[3]
BOUNDS = (-520, 86, -493.9, 108)
MANIFEST = ROOT / "src/content/dingyingRoof.json"


def roof_faces(ledger, record):
    from info_louvers import claimed_faces

    return claimed_faces(ledger, record, MANIFEST, "dingying", "693341412", BOUNDS)


def omitted(faces, count, owned):
    """Recover a component only through full shared edges in WSP millimetres."""
    if len(faces) != count or sum(f[-1] for f in faces) != owned:
        raise ValueError("unexpected Dingying roof inventory")
    neighbours = defaultdict(set)
    links = defaultdict(set)
    for i, (_, _, _, p, _) in enumerate(faces):
        a, b, c = map(tuple, p)
        for edge in ((a, b), (b, c), (c, a)):
            key = tuple(sorted(edge))
            for j in neighbours[key]:
                links[j].add(i)
                links[i].add(j)
            neighbours[key].add(i)
    reached = set()
    work = [next(i for i, f in enumerate(faces) if f[-1])]
    while work:
        i = work.pop()
        if i not in reached:
            reached.add(i)
            work.extend(links[i] - reached)
    if len(reached) != count:
        raise ValueError("detached source outside Dingying roof")
    return [(k, fragment, i) for k, fragment, i, _, retired in faces if not retired]


def derive():
    sys.path.insert(0, str(ROOT / "scripts"))
    from inspection.shells import scene_frames, signed_scene, unpack

    meta = json.loads((ROOT / "content/campus/atlas.json").read_bytes())
    ref = next(r for r in meta["layers"] if r["path"] == "campus/central.bin.gz")
    raw = (ROOT / "public" / ref["path"]).read_bytes()
    header = unpack(gzip.decompress(raw))[0]
    site = next(s for s in header["placements"] if s["site"] == "center-dingying")
    model = hashlib.sha256((ROOT / "public/models/dingying.glb.gz").read_bytes()).hexdigest()
    if (hashlib.sha256(raw).hexdigest() != ref["sha256"] or site["asset"] != "dingying" or
            header["geometry"] != meta["geometry"]["sha256"] or site["sha256"] != model or
            "campus.plot.693341412.roof" not in site["retire"]):
        raise ValueError("mismatched Dingying replacement")
    old = {(r["page"], r["chunk"]): r for r in site["render"]}
    blob = signed_scene(ROOT / "public/campus", meta["geometry"])
    pages = {tuple(p[:3]): p for p in unpack(blob)[0]["pages"]}
    x0, z0, x1, z1 = BOUNDS
    paints = {0x777C7C00: (48, 41), 0xD8CEBA00: (12, 9)}
    groups = defaultdict(list)
    for key, q, base, step, rgb, kind in scene_frames(blob):
        level, x, z, chunk = map(int, key.split("/"))
        page = pages[level, x, z]
        if not chunk:
            offset = 0
        fragment = (offset, len(q))
        offset += len(q)
        if page[4] > x1 or page[7] < x0 or page[6] > z1 or page[9] < z0:
            continue
        p = base + q * step
        nearby = np.all((p.max(axis=1) >= [x0, 5, z0]) & (p.min(axis=1) <= [x1, 15, z1]), axis=1)
        ink = np.ascontiguousarray(np.column_stack((rgb[:, 0], kind))).view(">u4").ravel()
        addr = page[11], chunk
        row = old.get(addr)
        for i in np.flatnonzero(nearby & np.isin(ink, list(paints))):
            if not row or level != 0 or (row["fragment"], row["faces"]) != fragment:
                raise ValueError("changed Dingying fragment or distant band")
            retired = any(j <= i < j+n for j, n in row["drop"])
            groups[int(ink[i])].append((addr, fragment, int(i), np.rint(p[i]*1000).astype(int), retired))
    missing = sorted(m for colour, sizes in paints.items() for m in omitted(groups[colour], *sizes))
    spans = []
    for (page, chunk), (fragment, faces), i in missing:
        if (spans and spans[-1]["page"] == page and spans[-1]["chunk"] == chunk and
                spans[-1]["first"] + spans[-1]["n"] == i):
            spans[-1]["n"] += 1
        else:
            spans.append(dict(page=page, chunk=chunk, fragment=fragment, faces=faces, first=i, n=1))
    return dict(layer=ref["sha256"], geometry=header["geometry"], model=model, spans=spans)


if __name__ == "__main__":
    Path(sys.argv[1]).write_text(json.dumps(derive(), separators=(",", ":")) + "\n")
