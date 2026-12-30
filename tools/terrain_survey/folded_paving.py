# SPDX-License-Identifier: GPL-3.0-only
"""Replay the legacy wall projection of 68 signed slivers of paving.

ground.raw had three distinct plan corners on the same grade. contact.js
kept the longest plan edge and moved the spare height to its nearer end.
E.g. at teaching building 5 a 7.8 m move created a 49 cm vertical obstacle.

The source file records [page, chunk, face, ground group, ground face,
obstacles.f32 row, three original signed vertical codes]. XZ and paint
come from the shipped WSP. Frame rows are [group, centre, scale]. Keep
the original vertical precision: three WSP heights at half-centimetre
ties would otherwise identify the wrong centimetre of contact.
"""
import hashlib
import sys
from collections import defaultdict
from pathlib import Path
from runpy import run_path

import numpy as np
from game_relief import ENGINE, digest, packed
from grade_surface import Grade
from survey import read, sha

SOURCE = "2d02330a6dadb3026ccf9a01b3e4df0a3d1af06ff3603f70e9e73a58b1180a0c"
PAGES = "7a5081593907d98bb1c19fd833732d06f577e65da8f55243937608ddf4c54d7e"
STONE = ((181, 173, 153, 0), (170, 148, 122, 0))


def inputs():
    source = read(Path(__file__).with_suffix(".json"))
    if digest(packed(source)) != SOURCE:
        raise ValueError("changed folded paving inputs")
    return source


def projection():
    # Use the same Float32 transfer and ordered centimetre reconstruction
    # as the East Laboratory inspection. No duplicate projector.
    path = ENGINE / "scripts/inspection"
    sys.path.insert(0, str(path))
    try:
        return run_path(str(path / "map-geometry-contacts.py"))
    finally:
        sys.path.pop(0)


def originals(kit, source, atlas):
    # Two Huashan parents are no longer drawn, and others were regraded.
    # Inspect the original material, not a post-fit child or a nearest face.
    blob = kit["signed_scene"](ENGINE / "public/campus", atlas["geometry"])
    header, _ = kit["unpack"](blob)
    pages = {tuple(page[:3]): page[11] for page in header["pages"]}
    wanted = defaultdict(list)
    for i, (page, chunk, face, *_) in enumerate(source["donors"]):
        wanted[page, chunk].append((i, face))
    refs = source["donors"]
    result = np.empty((len(refs), 3, 3))
    frames = {i: (c, scale) for i, c, scale in source["frames"]}
    for label, q, centre, step, rgb, kind in kit["scene_frames"](blob):
        band, x, z, chunk = map(int, label.split("/"))
        for i, face in wanted.pop((pages[band, x, z], chunk), []):
            if band > 1 or not 0 <= face < len(q) or (*rgb[face, 0], kind[face]) not in STONE:
                raise ValueError("stale folded paving donor")
            raw = q[face]*step+centre
            group, _, _, *heights = refs[i][3:]
            base, scale = frames[group]
            p = result[i]
            p[:, ::2] = np.rint(raw[:, ::2]*10)*.1
            p[:, 1] = np.array(heights)*scale+(base-kit["DATUM"])
            # mesh.py packet() subtracts and quantises in Float32, even on a tie.
            native = np.rint((p.astype("f4")-centre.astype("f4"))/step.astype("f4"))
            if not np.array_equal(native, q[face]):
                raise ValueError("unmatched folded paving corners")
    if wanted:
        raise ValueError("missing folded paving donor")
    return result


def replay(kit, source, p):
    edges = np.linalg.norm(p[:, :, ::2]-np.roll(p[:, :, ::2], 1, axis=1), axis=2)
    # The source chain rises at most 7.28% along its long axis. Never
    # infer a pavement from a vertical wall, a stair riser or a short lip.
    if (edges.min() < .8 or np.min(edges.max(1)) < 5
            or np.any(np.ptp(p[:, :, 1], axis=1) > .08*edges.max(1))):
        raise ValueError("not a folded paving strip")
    obstacles = kit["project"](p)
    if digest(obstacles.astype("<f4").tobytes()) != source["projected"]:
        raise ValueError("changed folded paving obstacle tape")
    projected = kit["cm_face"](obstacles)
    faces = {tuple(row): item[:3] for row, item in zip(projected, source["donors"], strict=True)}
    if len(faces) != len(projected):
        raise ValueError("ambiguous folded paving")
    return faces


def bind(source, targets, rows, triangles):
    if sum(row[1] for row in rows) != len(triangles):
        raise ValueError("incomplete folded paving contacts")
    pages = {}
    east = {}
    seen = set()
    at = 0
    for row in rows:
        key, n, kind, support = row
        v = triangles[at:at+n]
        at += n
        if key.startswith("surface.eastapproach-"):
            if key in east:
                raise ValueError("duplicate east approach owner")
            east[key] = (row, v)
        if kind != "wall-ground" or support or not key.startswith("surface.wall-ground."):
            continue
        found = []
        for i, cm in enumerate(np.rint(v*100).astype("i4")):
            target = tuple(cm)
            if target in targets:
                if target in seen:
                    raise ValueError("duplicated folded paving contact")
                seen.add(target)
                found.append([i, cm.tolist(), *targets[target]])
        if found:
            if key in pages:
                raise ValueError("duplicate folded paving block")
            pages[key] = (row, v, found)

    def stamp(blocks):
        h = hashlib.sha256()
        for key in sorted(blocks):
            row, v, *_ = blocks[key]
            h.update(packed(row))
            h.update(v.astype("<f4", copy=False).tobytes())
        return h.hexdigest()

    if stamp(east) != source["eastRows"]:
        raise ValueError("changed east approach owner")
    if len(seen) != len(targets) or stamp(pages) != source["contactRows"]:
        raise ValueError("changed folded paving contact or neighbour")
    result = [[key, len(pages[key][1]), pages[key][2]] for key in sorted(pages)]
    if digest(packed(result)) != PAGES:
        raise ValueError("stale folded paving addresses")
    return {"sha256": PAGES, "pages": result}


def assemble_folded(header, mesh):
    source = inputs()
    atlas = read(ENGINE / "content/campus/atlas.json")
    meta = read(mesh / "capture.json")
    if (atlas["source"] != meta["source"] or meta["source"] != source["source"]
            or any(not (source[k] == meta[k] == header[k] == atlas[k]["sha256"])
                   for k in ("contact", "geometry"))
            or [r["sha256"] for r in meta["layers"] if r["path"] == "campus/eastapproach.bin.gz"]
            != [source["eastApproach"]]):
        raise ValueError("changed folded paving host")
    kit = projection()
    p = originals(kit, source, atlas)
    f = meta["frame"]
    grade = Grade(mesh, f, np.fromfile(mesh / "survey.i16", "<i2").reshape(f["rows"], f["cols"]))
    if np.max(np.abs(p[:, :, 1]-grade(p))) > .12:
        raise ValueError("folded paving no longer follows the bed")
    targets = replay(kit, source, p)
    data = np.memmap(mesh / "active.bin", dtype="<f4", mode="r").reshape(-1, 9)
    return bind(source, targets, read(mesh / "active.json"), data)


def verify_archive(stages):
    """Optional read-only replay against the pre-WSP authoring export."""
    source = inputs()
    for name, stamp in source["archive"].items():
        if sha(stages / name) != stamp:
            raise ValueError("different historical paving export")
    kit = projection()
    p = originals(kit, source, read(ENGINE / "content/campus/atlas.json"))
    replay(kit, source, p)
    raw = np.memmap(stages / "obstacles.f32", "<f4", "r").reshape(-1, 13)
    family = read(stages / "kinds.json").index("ground")
    expected = kit["project"](p)
    groups = defaultdict(list)
    for i, (_, _, _, group, face, obstacle, *_) in enumerate(source["donors"]):
        row = raw[obstacle]
        if row[8] != family or not np.array_equal(row[[0, 1, 2, 3, 9, 10, 11, 12]], expected[i]):
            raise ValueError("mismatched archive obstacle")
        groups[group].append((i, face))
    for label, q, c, scale, rgb, kind in kit["source_frames"](stages, "ground"):
        for i, face in groups.pop(int(label), []):
            if (not np.array_equal(q[face]*scale+c, p[i])
                    or (*rgb[face, 0], kind[face]) not in STONE):
                raise ValueError("mismatched archive pavement")
    if groups:
        raise ValueError("incomplete archive pavement")


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description=verify_archive.__doc__)
    parser.add_argument("stages", type=Path, help="directory with ground.raw and obstacles.f32")
    verify_archive(parser.parse_args().stages)
