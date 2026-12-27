# SPDX-License-Identifier: GPL-3.0-only
"""Compare registered Huashan walks before and after the native WestGrade pass.

Run in a new process. The two captures are --authoring --substrate and
--authoring --courses respectively, both taken after mounting relief.
The Node companion binds them to the actual client, projects real indexed
GLBs, and samples standing layers. No source, collision or mesh is written.
"""

import argparse
import hashlib
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
import shapely as sh


def need(ok, msg):
    if not ok:
        raise ValueError(msg)


def read(path):
    return json.loads(path.read_bytes())


def sha(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def ticks(points):
    """Submillimetre XZ keys only for incidence, not for area or depth."""
    p = np.asarray(points, float)
    r = np.rint(p * 2000)
    need(np.max(abs(p * 2000 - r), initial=0) < 0.26, "off the WSP half-mm grid")
    return r.astype("int64")


def source_index(survey, target):
    # Drape can collapse a return, shifting every following visible offset.
    key = ticks(target["p"][:, ::2])
    match = np.flatnonzero(survey["face"] == target["face"])
    xz = ticks(survey["p"][match][:, :, ::2])
    hits = match[(xz == key).all((1, 2))]
    need(len(hits) == 1, "ambiguous or moved soil control")
    return int(hits[0])


def face_ids(v, ink, lo, hi):
    from review_plantings import inside_box

    keep = np.flatnonzero(ink)
    return keep[inside_box(v[keep].astype(float), lo, hi)]


class Draw:
    def __init__(self, folder, final):
        from overlap_faces import active_frames

        from section import VISIBLE

        self.folder = folder
        self.meta = read(folder / "capture.json")
        rows = self.rows = read(folder / "visible.json")
        self.frames = active_frames(folder, self.meta, rows)
        self.end = np.cumsum([r[-1] for r in rows])
        self.v = np.memmap(folder / "visible.bin", mode="r", dtype=VISIBLE)
        self.order = None
        if final:
            self.order = np.memmap(folder / "ordinals.u32", mode="r", dtype="<u4")
            need(len(self.order) == len(self.v), "bad client ordinals")
        else:
            need((folder / "buried-soil.json").is_file(), "missing signed substrate")
        self.lookup = {tuple(row[:4]): i for i, row in enumerate(rows)}
        need(len(rows) == len(self.lookup) and self.end[-1] == len(self.v), "invalid WSP inventory")
        self.colours = np.memmap(folder / "corners.bin", mode="r", dtype="u1").reshape(-1, 3, 4)
        need(len(self.colours) == len(self.v), "incomplete WSP colours")

    def block(self, slot):
        return int(np.searchsorted(self.end, slot, "right"))

    def slots(self, b):
        return slice(self.end[b] - self.rows[b][-1], self.end[b])

    def soil(self, checks):
        from void_faces import BATCH

        from game_relief import SOIL

        mask = np.repeat(
            [q[2] == 0 and q[:2] != ["f647a6b352435262", 4] for q in self.rows], [q[-1] for q in self.rows]
        )
        ids = np.flatnonzero(mask & np.isin(self.v["ink"][:, 3], SOIL))
        for c in checks:
            lo, hi = np.asarray(c["bounds"]).reshape(2, 3)
            found = []
            for start in range(0, len(ids), BATCH):
                group = ids[start : start + BATCH]
                p = self.v["p"][group]
                k = (p.min(1) <= hi).all(1) & (p.max(1) >= lo).all(1)
                if k.any():
                    found.extend(group[face_ids(p, k, lo, hi)])
            yield np.array(found, dtype=int)

    def key(self, slot):
        row = self.rows[self.block(slot)]
        return [row[0], row[1], row[3], int(self.v["face"][slot]), int(self.order[slot])]

    def triangle(self, slot):
        b = self.block(slot)
        _count, x, y, z, step = self.frames[b]
        t = self.v[slot]
        p = t["p"].astype(float)
        raw = np.rint((p - [x, y, z]) / step)
        decoded = (raw * step + [x, y, z]).astype("<f4")
        need(np.array_equal(decoded, t["p"]) and np.max(abs(raw)) <= 32768, "inconsistent WSP pivot")
        return {
            "world": p.tolist(),
            "local": raw.astype(int).tolist(),
            "ink": [c.tobytes().hex() for c in self.colours[slot]],
        }

    def paired(self, slot, survey):
        b = self.block(slot)
        row = self.rows[b]
        old = survey.lookup[tuple(row[:4])]
        need(self.frames[b] == survey.frames[old], "stale paired fragment")
        zone = survey.slots(old)
        i = zone.start + source_index(survey.v[zone], self.v[slot])
        return {
            "address": self.key(slot),
            "band": row[2],
            "frame": self.frames[b],
            "client": self.triangle(slot),
            "survey": survey.triangle(i),
        }


def neighbourhood(draw, slots):
    """Return every co-located corner, including stacked heights and other bands."""
    from void_faces import BATCH

    points = ticks(draw.v["p"][slots]).reshape(-1, 3)
    keys = sorted(set(map(tuple, points[:, ::2])))
    index = {xz: i for i, xz in enumerate(keys)}
    rings = [{"xzTicks": [int(v) for v in xz], "incident": []} for xz in keys]
    if not keys:
        return rings, index
    x0, z0 = np.min(keys, 0) / 2000 - 0.0002
    x1, z1 = np.max(keys, 0) / 2000 + 0.0002
    for start in range(0, len(draw.v), BATCH):
        p = draw.v["p"][start : start + BATCH]
        x, z = p[:, :, 0], p[:, :, 2]
        a, b = np.nonzero((x >= x0) & (x <= x1) & (z >= z0) & (z <= z1))
        xz = ticks(p[a, b][:, ::2])
        for i, j, xz0 in zip(a, b, xz, strict=True):
            k = index.get(tuple(xz0))
            if k is None:
                continue
            slot = start + i
            band = draw.rows[draw.block(slot)][2]
            rings[k]["incident"].append(
                [*draw.key(slot), int(j), band, float(p[i, j, 1]), draw.colours[slot, j].tobytes().hex()]
            )
    return rings, index


def intrusion(soil, deck, box):
    from overlap_cells import EPS, window
    from overlap_faces import planes, samples

    a, b = sh.polygons(soil[:, :, ::2]), sh.polygons(deck[:, :, ::2])
    i, j = sh.STRtree(b).query(a, predicate="intersects")
    common = sh.intersection(sh.intersection(a[i], b[j]), box)
    keep = sh.area(common) > EPS
    i, j, common = i[keep], j[keep], common[keep]
    if not len(i):
        return None
    ground, plate = planes(soil)[i], planes(deck)[j]
    low, high = samples(common, ground - plate)
    need(np.max(high) < 1.6, "review a different floor")
    cells = window(common, ground - plate, low, high, 0, None)
    sel = (high > 1e-7) & (sh.area(cells) > EPS)
    if not sel.any():
        return None
    return [q[sel] for q in (i, j, cells, ground, plate)]


def run_client(mode, args, folder):
    env = dict(os.environ, TSX_DISABLE_CACHE="1")
    payload = {k: str(p) for k, p in vars(args).items()}
    payload.update(mode=mode, dir=str(folder), spec=str(Path(__file__).with_name("planting_checks.json")))
    script = Path(__file__).with_suffix(".mjs").read_text()
    subprocess.run(
        ["node", "--import", "tsx", "--input-type=module", "--eval", script],
        env=env,
        cwd=args.root,
        check=True,
        input=json.dumps(payload),
        text=True,
    )


def occlusion(draw, root, fixed, folder, manifest, cells, equations):
    from overlap_cells import surfaces
    from overlap_lawn import AboveLawn
    from void_cover import water_surface

    f = folder / "covers.bin"
    need(sha(f) == manifest["coverSHA256"], "bad West cover")
    cover = AboveLawn(cells, equations)
    cover.native(draw)
    cover.fronts(draw)
    # Local GLBs must not appear for a second time at their old elevation.
    ids = set(manifest["models"])
    need(ids == {r["asset"] for r in fixed["files"] if r["asset"].startswith("hs")}, "missing local model")
    foreign = [r for r in fixed["files"] if r["asset"] not in ids]
    cover.models(draw, {**fixed, "files": foreign}, root)
    points = np.fromfile(f, "<f4").reshape(-1, 3, 3)
    pos = 0
    for model, name, _, count in manifest["info"]:
        cover.add(points[pos : pos + count].astype(float), model + "." + name)
        pos += count
    need(pos == len(points), "incomplete projected model")
    water = water_surface(read(root / "content/campus/hydrology.json"))
    peels = surfaces(np.array([cover.exposed(i) for i in range(len(cells))]))
    return surfaces(sh.difference(peels, water, grid_size=1.0e-6)), dict(cover.count)


def inner_walks(folder):
    """The active Phase II door slabs replace the buried GLB entry fans.

    These physical triangles and the visible tile batch are emitted together
    by hs2Inner.rearWalk. A single slab can cross a 32 m page boundary.
    """
    raw = np.memmap(folder / "active.bin", mode="r", dtype="<f4").reshape(-1, 3, 3)
    names = ("hs2-inner-door0-deck", "hs2-inner-door1-deck", "hs2-inner-door2-deck")
    start, blocks = 0, [[], [], []]
    for key, n, kind, solid in read(folder / "active.json"):
        if kind.startswith("hs2-inner-door") and solid:
            (i,) = [i for i, name in enumerate(names) if kind == name or kind.startswith(name + "-")]
            need(key.startswith("surface." + kind + ".") and n > 0, "unknown rear walk")
            blocks[i].append(raw[start : start + n])
        start += n
    need(start == len(raw) and all(blocks), "missing rear walk contacts")
    return [np.vstack(pages).astype(float) for pages in blocks]


def asset_decks(work, manifest, item):
    result = []
    for phase in ("survey", "client"):
        (src,) = [s for s in manifest["decks"] if s["node"] == item["node"] and s["phase"] == phase]
        path = work / src["file"]
        need(
            src["asset"] == item["asset"] and src["sha256"] == item["sha256"] and sha(path) == src["positions"],
            "different GLB pass",
        )
        result.append(np.fromfile(path, "<f4").reshape(src["faces"], 3, 3).astype(float))
    # The verified GLB index can have a cut in the middle, not just a
    # trimmed prefix. Retain original face numbers on both sides.
    faces = np.arange(len(result[1]))
    faces[faces >= src["first"]] += src["removed"]
    return *result, faces


def regions(args, work, client, survey, manifest, fixed):
    from review_plantings import inside_box, overlap, retired_shed

    rows = read(Path(__file__).with_name("planting_checks.json"))
    plan = read(Path(__file__).with_name("paved_walks.json"))
    (d11,) = [x for x in plan["walks"] if x["id"] == "d11"]
    (asset,) = [q for q in fixed["files"] if q["asset"] == "hsmosaic"]
    retired_shed(args.base, args.survey, rows, asset, args.root)
    results, batch = [], []
    local, ground = survey.soil(rows), client.soil(rows)
    for r, src, now in zip(rows, local, ground, strict=True):
        lo, hi = np.array(r["bounds"]).reshape(2, 3)
        old, deck, source = asset_decks(work, manifest, r)
        ids = np.flatnonzero(inside_box(deck, lo, hi))
        prior = np.flatnonzero(inside_box(old, lo, hi))
        lawn = client.v["p"][now].astype(float)
        control = overlap(old[prior], survey.v["p"][src].astype(float), lo, hi)
        finish = overlap(deck[ids], lawn, lo, hi)
        row = {
            "place": r["place"],
            "node": r["node"],
            "asset": r["asset"],
            "bounds": r["bounds"],
            "survey": control,
            "client": finish,
            "pairs": [],
        }
        results.append(row)
        if r["node"] in d11["parts"]:
            need(
                r.get("retired", {}).get("by") == d11["retiredBy"]
                and np.array_equal(source[ids], prior)
                and np.array_equal(old[prior], deck[ids])
                and finish["status"] == control["status"] == ("disjoint" if len(ids) else "missing-geometry"),
                "changed replacement tiles",
            )
            row["retired"] = r["retired"]
            continue
        need(control["status"] == "checked" and control["highestM"] < 0, "survey was not clear")
        need(
            finish["status"] == "checked" and np.array_equal(prior, source[ids]),
            "new deck extent, verify face mapping",
        )
        data = intrusion(lawn, deck[ids], sh.box(*lo[::2], *hi[::2]))
        if data is None:
            need(finish["highestM"] <= 0, "missing overlap")
            continue
        i, j, cells, soil, stone = data
        need(abs(sh.union_all(cells).area - finish["aboveM2"]) < 1.0e-6, "coverage mismatch")
        batch.append((row, now[i], ids[j], cells, soil, stone, old, deck, source))
    return results, batch


def analyze(args, work):
    from ground_voids import context, loops
    from overlap_cells import EPS, window
    from overlap_faces import samples
    from void_cover import polygons

    client, survey = Draw(args.client, True), Draw(args.survey, False)
    meta = client.meta
    fixed, trees = read(args.fixed), read(args.trees)
    need(
        all(
            meta[k] == survey.meta[k]
            for k in ("authoringWorld", "geometry", "navigation", "layers", "contact", "source", "frame", "rect")
        ),
        "mismatched survey",
    )
    need(
        trees["world"] == meta["authoringWorld"]
        and trees["layers"] == [[q["path"], q["sha256"]] for q in meta["layers"]],
        "stale tree catalogue",
    )
    context(client, args.root, fixed)
    run_client("geometry", args, work)
    manifest = read(work / "manifest.json")
    need(meta["authoringWorld"] == manifest["world"], "wrong live world")
    results, batch = regions(args, work, client, survey, manifest, fixed)
    report = {
        "version": 1,
        "world": manifest["world"],
        "projection": meta["projection"],
        "layers": meta["layers"],
        "sources": {
            k: sha(p)
            for k, p in {
                "fixed": args.fixed,
                "trees": args.trees,
                "checks": Path(__file__).with_name("planting_checks.json"),
                "geometry": Path(__file__).with_suffix(".mjs"),
                "review": Path(__file__),
            }.items()
        },
        "manifest": manifest,
        "regions": results,
        "address": ["page", "chunk", "fragment", "sourceFace", "clientOrdinal"],
        "incident": ["address...", "corner", "band", "heightM", "ink"],
        "ticksPerMetre": 2000,
    }
    if not batch:
        return report
    slots = sorted({int(slot) for b in batch for slot in b[1]})
    rings, joints = neighbourhood(client, slots)
    points = {}

    def address(xz):
        pair = tuple(round(float(v), 9) for v in xz)
        return points.setdefault(pair, len(points))

    for ring in rings:
        ring["contact"] = address(np.asarray(ring["xzTicks"]) / 2000.0)
    soils = {}
    for k, slot in enumerate(slots):
        face = client.paired(slot, survey)
        face["joints"] = [joints[tuple(xz)] for xz in ticks(client.v["p"][slot][:, ::2])]
        soils[slot] = face
    plates = {}
    xz = np.array([r["p"][::2] for r in trees["rows"]])
    tree = sh.STRtree(sh.points(xz))
    for s in soils.values():
        pos = sh.Polygon(np.asarray(s["client"]["world"])[:, ::2])
        ids = tree.query(pos, predicate="dwithin", distance=0.50)
        s["nearTrees"] = [trees["rows"][i]["id"] for i in sorted(ids)]
    exposed, report["occluders"] = occlusion(
        client,
        args.root,
        fixed,
        work,
        manifest,
        np.concatenate([b[3] for b in batch]),
        np.concatenate([b[4] for b in batch]),
    )
    cursor = 0
    for row, slots0, ids, cells, earth, paved, before, deck, source in batch:
        visible = exposed[cursor : cursor + len(cells)]
        cursor += len(cells)
        diff = earth - paved
        keep = np.flatnonzero(sh.area(visible) > EPS)
        if len(keep):
            low, high = samples(visible[keep], diff[keep])
            over = window(visible[keep], diff[keep], low, high, 0.004, 1.60)
            row.update(
                visibleM2=sh.union_all(visible[keep], grid_size=1e-6).area,
                over4mmM2=sh.union_all(over, grid_size=1e-6).area,
                peakM=float(high.max()),
            )
        else:
            row.update(visibleM2=0, over4mmM2=0, peakM=None)
        for k, (wall, j) in enumerate(zip(slots0, ids, strict=True)):
            key = row["node"], int(source[j])
            if key not in plates:
                plates[key] = {
                    "node": key[0],
                    "face": key[1],
                    "renderedFace": int(j),
                    "survey": before[source[j]].tolist(),
                    "client": deck[j].tolist(),
                }
            # Keep covered pairs for diagnosis too. A deck hidden beneath a
            # real step is not automatically permission to lower its neighbour.
            point = visible[k] if visible[k].area > EPS else cells[k]
            w = sh.get_coordinates(sh.point_on_surface(point))[0]
            row["pairs"].append(
                {
                    "soil": int(wall),
                    "plate": key,
                    "intersection": loops(cells[k]),
                    "exposed": [loops(p) for p in polygons(visible[k]) if p.area > EPS],
                    "visibleM2": visible[k].area,
                    "contact": address(w),
                    "grassY": float(earth[k] @ [*w, 1]),
                    "pavingY": float(paved[k] @ [*w, 1]),
                }
            )
    seq = list(points)
    (work / "points.json").write_text(json.dumps(seq))
    run_client("contacts", args, work)
    contacts = read(work / "support.json")
    need([tuple(r["xz"]) for r in contacts] == seq, "contact order changed")
    report.update(contacts=contacts, joints=rings, soil=soils, paving=list(plates.values()))
    return report


def main():
    import gzip

    parser = argparse.ArgumentParser(description=__doc__)
    for k in ("root", "base", "survey", "client", "fixed", "trees", "out"):
        parser.add_argument("--" + k, type=Path, required=True)
    args = parser.parse_args()
    for key, value in vars(args).items():
        setattr(args, key, value.absolute())
    need(not args.out.exists(), "use a new report path")
    sys.path[:0] = [str(args.root / "scripts/inspection/sitefit"), str(Path(__file__).resolve().parent)]
    with tempfile.TemporaryDirectory(dir=os.getenv("WUSHAN_SCRATCH")) as tmp:
        result = analyze(args, Path(tmp))
    raw = (json.dumps(result, ensure_ascii=False, allow_nan=False, separators=(",", ":")) + "\n").encode()
    if args.out.suffix == ".gz":
        raw = gzip.compress(raw, compresslevel=6, mtime=0)
    with args.out.open("xb") as f:
        f.write(raw)
    for q in result["regions"]:
        print(q["place"], len(q["pairs"]), q.get("visibleM2"), q.get("over4mmM2"), q.get("peakM"))


if __name__ == "__main__":
    main()
