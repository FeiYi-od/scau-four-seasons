# SPDX-License-Identifier: GPL-3.0-only
"""Bake approved, closed ground gaps into the original streamed fragments.

Input coordinates identify negative space. They do not contain replacement
mesh or elevations. Pick both real lips again from the current *assembled*
client, and refuse new occupation, an unbound parent, water or a lost bed.
"""

import gzip
import shutil
import struct
from collections import Counter, defaultdict
from hashlib import sha256
from pathlib import Path

import numpy as np
import life_verge
import profile_courses
import paving_ends
import shapely as sh
import stair_banks
import teach2_entrance
import zijing_sides
from claims import reservations
from entry_tape import packet_bytes
from fan_tape import fan_spec
from game_relief import FACES, packed
from grade_surface import Grade
from rim_bounds import rim_bounds
from rim_geometry import (
    SCALE,
    Unbound,
    lattice_footprints,
    mouths,
    refine,
    rim_profile,
    sample,
    side_faces,
    spans,
    split,
    vertices,
)
from survey import read, sha, write

CATALOGUE = Path(__file__).with_name("ground_rims.json")
SIGNATURE = CATALOGUE.with_name("ground_rims.receipt.json")
STONE = (
    0xB5AD9900,
    0xAA947A00,
    0xAEAA9900,
    0xCFBFAC00,
    0xB3AB9200,
    0xAEAA9964,
    0xAEAA9965,
    0xAEAA9966,
    0xAEAA9967,
)
ROAD = (0x797B7705, 0x74777505, 0x72757505, 0x77777305)
TURF = (0x99B76104, 0x637F4207)
GROUND = STONE + ROAD + TURF


def inspect_scene(folder, shapes, *, uprights=()):
    """Select only slabs that could touch the listed contours. Bound memory by batch."""
    rows = read(folder / "visible.json")
    frames = read(folder / "fragment-frames.json")["frames"]
    if len(rows) != len(frames) or not all(len(f) == 7 for f in frames):
        raise ValueError("capture the assembled map with --authoring --seam-plan")
    end = np.cumsum([q[-1] for q in rows])
    raw = np.memmap(folder / "visible.bin", dtype=FACES, mode="r")
    ordinal = np.memmap(folder / "ordinals.u32", dtype="<u4", mode="r")
    if len(raw) != end[-1] or len(raw) != len(ordinal):
        raise ValueError("unpaired ground tape")
    paint = np.memmap(folder / "corners.bin", dtype="u1", mode="r", shape=(len(raw), 12))
    bands = np.array([row[2] for row in rows])
    tree = sh.STRtree(shapes)
    hits = [[] for _ in shapes]
    for offset in range(0, len(raw), 65536):
        data = raw[offset : offset + 65536]
        # Include non-ground occluders. Only the signed background can
        # safely be ignored, regardless of the dimensions of other assets.
        k = end.searchsorted(offset + np.arange(len(data)), "right")
        ids = np.flatnonzero(bands[k] <= 1)
        p = np.rint(data["p"][ids].astype(float) * SCALE).astype("i8")
        n = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
        keep = np.flatnonzero(n[:, 1] != 0)
        poly = p[keep][:, :, ::2].astype(float)
        f, r = tree.query(sh.box(*np.hstack([poly.min(1), poly.max(1)]).T))
        for i, j in zip(ids[keep[f]], r, strict=True):
            if rows[k[i]][0] != "f647a6b352435262" or rows[k[i]][1] != 4:
                hits[j].append(int(offset + i))
    # Vertical donors have no projected area. Keep their addresses without
    # adding them to any of the surface queries used by other repairs.
    selected = [i for h in hits for i in h]
    if uprights:
        blocks = {tuple(r[:2]): k for k, r in enumerate(rows)}
        for key, parents in uprights:
            if key not in blocks:
                raise Unbound("missing requested vertical fragment")
            k = blocks[key]
            start = end[k] - rows[k][-1]
            selected.extend(start + np.flatnonzero(np.isin(ordinal[start : end[k]], parents)))
    ids = np.unique(np.asarray(selected, dtype="i8"))
    return (
        rows,
        frames,
        [ids.searchsorted(h).tolist() for h in hits],
        {
            "p": raw["p"][ids],
            "ink": paint[ids],
            "parent": raw["face"][ids],
            "order": ordinal[ids],
            "chunk": end.searchsorted(ids, "right"),
        },
    )


class Tape:
    def __init__(self, folder, rows, frames, hits, data):
        self.folder, self.rows, self.frames, self.hits = folder, rows, frames, hits
        self.p = np.rint(data["p"].astype(float) * SCALE).astype("i8")
        self.paint = data["ink"]
        self.colour = self.paint[:, :4].copy().view(">u4").ravel()
        self.parent, self.order, self.chunk = (data[k] for k in ("parent", "order", "chunk"))
        self.ground = np.isin(self.colour, GROUND)
        self.normal = np.cross(self.p[:, 1] - self.p[:, 0], self.p[:, 2] - self.p[:, 0])
        self.frame = f = read(folder / "capture.json")["frame"]
        self.grade = Grade(folder, f, np.fromfile(folder / "survey.i16", "<i2").reshape(f["rows"], f["cols"]))
        self.gaps = np.unpackbits(np.fromfile(folder / "gaps.u8", dtype="u1"), bitorder="little")
        self.wet = np.unpackbits(np.fromfile(folder / "water.u8", dtype="u1"), bitorder="little")
        held = reservations()
        self.reserved = {k for r in held for k in r["pages"]}
        self.zones = sh.STRtree([sh.box(*(np.array(r["bounds"]) * SCALE)) for r in held])
        self.fitted = set()
        self.courses = defaultdict(set)
        self.patches = defaultdict(lambda: defaultdict(list))

    def check(self, points):
        f = self.frame
        cols = f["cols"]
        x, z = np.floor((points[:, ::2] / SCALE - [f["x"], f["z"]]) / f["cell"]).astype("i8").T
        if np.any((x < 0) | (x >= cols - 1) | (z < 0) | (z >= f["rows"] - 1)):
            raise Unbound("outside the survey")
        i = x + z * cols
        east, south = np.floor((points[:, ::2] / SCALE - [f["x"], f["z"]]) / f["cell"] + 0.5).astype("i8").T
        if self.gaps[i - z].any() or self.wet[east + south * cols].any():
            raise Unbound("cutout or water")
        return self.grade(points / SCALE) * SCALE

    def locate(self, index, loop):
        idx = np.asarray(self.hits[index], dtype="i8")
        ids = idx[self.ground[idx] & (self.normal[idx, 1] > 0)]
        chosen, a, b = mouths(loop, self.p[ids])
        owner = ids[chosen]
        # Check changes in ownership even if the plan vertices are identical.
        if any(self.rows[k][0] in self.reserved for k in self.chunk[owner]):
            raise Unbound("reserved page")
        reference = []
        for i in owner:
            key, chunk, band, first = self.rows[self.chunk[i]][:4]
            reference.append([key, chunk, band, first, int(self.parent[i]), int(self.colour[i])])
        stamp = sha256(packed(reference)).hexdigest()[:16]
        return owner, a, b, stamp

    def clear(self, index, poly, levels):
        if len(self.zones.query(poly, predicate="intersects")):
            raise Unbound("reserved district")
        idx = np.asarray(self.hits[index], dtype="i8")
        t = self.p[idx]
        check = (t[:, :, 1].min(1) < levels.max() + 0.3 * SCALE) & (
            t[:, :, 1].max(1) > levels.min() - 0.3 * SCALE
        )
        check &= self.normal[idx, 1] != 0
        covers = sh.polygons(t[check][:, :, ::2])
        # Limit is in squared half-millimetres; allow only the numerical
        # error from decimal serialization of an exact crossing.
        area = sh.area(sh.intersection(poly, covers))
        if np.max(area, initial=0) > max(0.05, poly.length * 0.00005):
            raise Unbound("occupied footprint")

    def order_hosts(self, owner, loop):
        length = spans(loop)
        favoured = Counter()
        lengths = Counter()
        for i, l in zip(owner, length, strict=True):
            favoured[int(self.colour[i])] += l
            lengths[int(i)] += l
        possible = []
        for i, l in lengths.items():
            k = self.chunk[i]
            row = self.rows[k]
            frame = self.frames[k]
            # A face retired by a later paving pass cannot also donate an
            # additive seam. Re-evaluate the other lip with all normal
            # lattice, drift and footprint checks in force.
            if (row[0], row[1], int(self.parent[i])) in self.fitted:
                continue
            if row[:2] == ["d7276bd282ea2425", 4] and self.parent[i] == 212:
                continue
            if row[2] > 1 or frame[6] or frame[4] not in (0.0005, 0.001, 0.002) or self.order[i] >= frame[5]:
                continue
            # Keep the prevalent material. Within that finish use the
            # finest grid that holds the full opening on the same page.
            possible.append((-favoured[int(self.colour[i])], row[2], frame[4], -l, i))
        return [q[-1] for q in sorted(possible)]

    def bed(self, xz):
        return self.check(np.column_stack((xz[:, 0], np.zeros(len(xz)), xz[:, 1])))

    def place(self, hosts, patch):
        # A seam may cross the edge of a 16-bit local frame. Resolve every
        # triangle in one of the adjacent streamed frames. The same shared
        # 3D lattice knot must be representable on both sides.
        remaining = np.ones(len(patch), bool)
        result = []
        for host in hosts:
            _, x, y, z, q, *_ = self.frames[self.chunk[host]]
            unit = round(q * SCALE)
            origin = np.rint(np.array([x, y, z]) * SCALE).astype("i8")
            local = patch - origin
            ok = remaining & (local.min((1, 2)) >= -32768 * unit) & (local.max((1, 2)) <= 32767 * unit)
            ok &= np.all(local % unit == 0, axis=(1, 2))
            if not ok.any():
                continue
            result.append((host, local[ok] // unit))
            remaining[ok] = False
            if not remaining.any():
                return result
        raise Unbound("no adjacent page frame")

    def build(self, ring, step, loop, a, b, height_step):
        ring = refine(ring, step, self.bed)
        bed = self.bed(ring)
        depart, arrive = rim_profile(ring, loop, a, b)
        u = np.where(np.isnan(depart), arrive, depart)
        v = np.where(np.isnan(arrive), depart, arrive)
        near = np.where(abs(u - bed) < abs(v - bed), u, v)
        # A long chord can cross a crest midway. Carry the real height of
        # each rim down the side, but keep the upper course on its support.
        y = np.where(abs(near - bed) <= 0.033 * SCALE, near, bed)

        def levels(values):
            return np.rint(values / height_step).astype("i8") * height_step

        high = levels(y)
        rising = levels(np.where(np.isnan(depart), y, depart))
        falling = levels(np.where(np.isnan(arrive), y, arrive))
        if max(np.max(abs(rising - high)), np.max(abs(falling - high))) > 0.48 * SCALE:
            raise Unbound("deep return")
        p = np.column_stack((ring[:, 0], high, ring[:, 1]))
        top = split(ring, high)
        sides = side_faces(p // step, rising // step, falling // step) * step
        probes = np.vstack([sample(p), top.mean(1)])
        drift = np.max(np.abs(self.check(probes) - probes[:, 1])) / SCALE
        if drift > 0.085:
            raise Unbound("unsupported strip")
        return np.vstack([top, sides]), drift

    def stitch(self, index, poly, signature=None, opening=None):
        loop = vertices(poly)
        if opening is None:
            opening = poly
        if (
            len(loop) > 64
            or poly.area > 4 * SCALE**2
            or poly.length > 150 * SCALE
            or (2 * poly.area > poly.length * 0.16 * SCALE and opening.area >= 0.9 * poly.area)
        ):
            raise Unbound("not a narrow ground gap")
        if not opening.is_valid or not opening.area or opening.difference(poly).area > poly.length * 0.0025:
            raise Unbound("invalid free region")
        if not opening.equals(poly):
            # The model mask is printed at micron precision. Clip it back
            # to the exact course before taking any lattice decision.
            opening = opening.intersection(poly)
        owner, a, b, stamp = self.locate(index, loop)
        if signature is not None and signature != stamp:
            raise Unbound("changed ground ownership")
        # Deliberately exclude bridges, open water, shafts and steps between
        # floors. This is only for millimetre-wide lateral openings.
        levels = self.bed(loop)
        if np.abs(a - b).max() > 0.48 * SCALE:
            raise Unbound("different levels")
        self.clear(index, opening, levels)
        hosts = self.order_hosts(owner, loop)
        grids = sorted({round(self.frames[self.chunk[h]][4] * SCALE) for h in hosts})
        for step in grids:
            try:
                rings = [q for part in sh.get_parts(opening) for q in lattice_footprints(part, step)]
                if not rings:
                    raise Unbound("no interior lattice")
                footprint = sh.union_all([sh.Polygon(r) for r in rings])
                missing = opening.difference(footprint).area / SCALE**2
                overlap = footprint.difference(poly).area / SCALE**2
                if overlap > 1e-7 or missing > min(0.002, opening.area * 0.08 / SCALE**2):
                    raise Unbound("changed strip boundary")
                for height_step in grids:
                    if height_step < step:
                        continue
                    forms = [self.build(ring, step, loop, a, b, height_step) for ring in rings]
                    drift = max(k[1] for k in forms)
                    patch = np.vstack([k[0] for k in forms])
                    try:
                        groups = self.place(hosts, patch)
                        break
                    except Unbound:
                        if height_step == grids[-1]:
                            raise
            except Unbound:
                if step == grids[-1]:
                    raise
                continue
            break
        else:
            raise Unbound("no eligible owner")
        for i, pl in groups:
            self.add(i, pl)
        for i in owner:
            page, chunk, band = self.rows[self.chunk[i]][:3]
            if band == 1:
                self.courses[page].add(chunk)
        host = groups[0][0]
        return {
            "stamp": stamp,
            "faces": len(patch),
            "area": opening.area / SCALE**2,
            "missing": missing,
            "spill": overlap,
            "drift": float(drift),
            "rise": float(np.abs(a - b).max()) / SCALE,
            "parent": [*self.rows[self.chunk[host]][:2], int(self.parent[host])],
        }

    def add(self, i, patch):
        self.patches[self.chunk[i]][i].extend(np.asarray(patch).ravel().tolist())

    def commands(self):
        def command(k, i, coords):
            source = int(self.parent[i])
            q = self.frames[k][4]
            local = np.rint((self.p[i] / SCALE - np.array(self.frames[k][1:4])) / q).astype("i8")
            stamp = source
            ink = self.paint[i].tolist()
            if ink == ink[:4] * 3:
                ink = ink[:4]
            for t in [*local.ravel().tolist(), *ink, *coords]:
                stamp = (stamp * 31 + t) & 0xFFFFFFFF
            return [int(self.order[i]), source, stamp, coords]

        result = []
        for k, entries in sorted(self.patches.items()):
            page, chunk, _, first, n, _ = self.rows[k]
            frame = self.frames[k]
            rows = sorted(command(k, i, q) for i, q in entries.items())
            result.append([page, chunk, first, n, frame[5], round(frame[4] * 1e6), rows])
        return result

    def bind(self, page, chunk, source, patch):
        match = [
            i for i in np.flatnonzero(self.order == source) if self.rows[self.chunk[i]][:2] == [page, chunk]
        ]
        if len(match) != 1:
            raise Unbound("lost stone panel")
        k = match[0]
        if self.parent[k] != source or self.frames[self.chunk[k]][6] or k in self.patches[self.chunk[k]]:
            raise Unbound("changed stone panel")
        self.add(k, patch)


def outline(row):
    return sh.Polygon(np.asarray(row[2]) * SCALE)


def opening(row):
    if len(row) == 3:
        return None
    return sh.union_all(
        [sh.Polygon(np.asarray(q[0]) * SCALE, [np.asarray(h) * SCALE for h in q[1:]]) for q in row[3]]
    )


def join(tape, sites, fit):
    from agronomy_walk import panels as agronomy
    from arena_chords import panels as asphalt
    from cut_returns import close as close_cuts
    from dingying_rim import panels
    from entrance_bake import Passage
    from huijing_chords import panels as west
    from huijing_margin import panels as margin
    from print_rim import panels as press
    from qilin_returns import close as close_qilin
    from research_walk import panels as research
    from roadside_returns import close as close_roadside
    from runhua_walk import panels as runhua
    from songshan_corners import panels as corners
    from songshan_foot import close as close_songshan
    from songshan_side import panels as grass
    from taishan_return import close as close_taishan
    from teach1_verge import panels as teach1
    from teaching_joins import close as close_teaching
    from turf_rims import close as close_turf
    from zijing_stripe import close as close_zijing

    done = {}
    for i, row in enumerate(sites):
        key, stamp = row[:2]
        try:
            done[key] = tape.stitch(i, outline(row), stamp, opening(row))
        except Unbound as e:
            raise Unbound(f"recheck ground opening {key} at {row[2][0]}: {e}") from e
    close_taishan(tape, sites, done)
    close_turf(tape, sites, done)
    close_zijing(tape, sites, done)
    close_roadside(tape)
    close_qilin(tape, sites, done)
    close_songshan(tape, sites, done)
    site = Passage(fit)
    for group in [*panels(site), *press(site), *asphalt(tape), *west(tape), *margin(tape), *grass(tape), *teach1(tape), *runhua(tape), *research(tape), *agronomy(tape), *corners(tape), *paving_ends.panels(tape)]:
        tape.bind(*group)
    close_teaching(tape)
    zijing_sides.close(tape, len(sites))
    profile_courses.close(tape)
    close_cuts(tape, sites, done)
    stair_banks.close(tape)
    teach2_entrance.close(tape)
    life_verge.close(tape)
    return done


def prepare_rims(scene, geometry, catalogue=CATALOGUE):
    source = read(catalogue)
    if (
        source["schema"] != 1
        or source["geometry"] != geometry
        or read(scene / "fragment-frames.json")["geometry"] != geometry
    ):
        raise ValueError("renew the ground inventory against this geometry")
    sites = source["sites"]
    if not sites or len(sites) > 4096:
        raise ValueError("invalid ground inventory")
    seen = set()
    for row in sites:
        if len(row) not in (3, 4) or any(not isinstance(v, str) or len(v) != 16 for v in row[:2]) or row[0] in seen:
            raise ValueError("duplicate or invalid opening")
        seen.add(row[0])
    shapes = [outline(r) for r in sites]
    # Intersect the true bounds, including occluders. Different inventory
    # entries can touch but must never claim the same area.
    a, b = sh.STRtree(shapes).query(shapes, predicate="intersects")
    pairs = a < b
    arr = np.array(shapes)
    if np.any(sh.area(sh.intersection(arr[a[pairs]], arr[b[pairs]])) > 0.05):
        raise ValueError("overlapping ground openings")
    from agronomy_walk import BOUNDS as AGRONOMY
    from arena_chords import BOUNDS as ARENA
    from huijing_chords import BOUNDS as WEST
    from huijing_margin import BOUNDS as MARGIN
    from print_rim import BOUNDS
    from research_walk import BOUNDS as RESEARCH
    from roadside_returns import BOUNDS as ROADSIDE
    from runhua_walk import BOUNDS as RUNHUA
    from songshan_corners import BOUNDS as CORNERS
    from songshan_foot import BOUNDS as SONGSHAN_FOOT
    from songshan_side import BOUNDS as SONGSHAN
    from teach1_verge import BOUNDS as TEACH1
    from teaching_joins import BOUNDS as TEACHING

    # The press bank has its own surveyed 4 mm lattice and paired
    # return. Include the donor only when reading the native page.
    # These are donors, not additional entries in the opening ledger.
    shapes.extend(zijing_sides.windows())
    shapes.extend(sh.box(*(np.asarray(bounds)*SCALE)) for bounds in (BOUNDS, ARENA, WEST, ROADSIDE, MARGIN, SONGSHAN, TEACH1, RUNHUA, RESEARCH, AGRONOMY, SONGSHAN_FOOT, *CORNERS, *TEACHING))
    shapes.extend(paving_ends.regions())
    shapes.extend(stair_banks.windows())
    shapes.append(sh.box(*(np.asarray(teach2_entrance.WINDOW) * SCALE)))
    shapes.append(sh.box(*(np.asarray(life_verge.BOUNDS)*SCALE)))
    shapes.extend(profile_courses.shapes())
    tape = Tape(scene, *inspect_scene(scene, shapes, uprights=profile_courses.UPRIGHTS))
    return tape, sites


def compile_rims(scene, fit, geometry, catalogue=CATALOGUE):
    tape, sites = prepare_rims(scene, geometry, catalogue)
    from paving_profiles import addresses

    tape.fitted = set(addresses())
    done = join(tape, sites, fit)
    edits = tape.commands()
    courses = [[key, sorted(ids)] for key, ids in sorted(tape.courses.items())]
    stamp = sha256(packed([edits, courses])).hexdigest()
    report = {
        "ledger": sha(catalogue),
        "stamp": stamp,
        "sites": len(sites),
        "blocks": len(edits),
        "parents": sum(len(row[-1]) for row in edits),
        "faces": sum(len(q[-1]) // 9 for row in edits for q in row[-1]),
        "detail": sum(len(row[1]) for row in courses),
        "planArea": round(sum(x["area"] - x["missing"] for x in done.values()), 8),
        "insetArea": round(sum(x["missing"] for x in done.values()), 8),
        "outsideArea": round(sum(x["spill"] for x in done.values()), 10),
        "maxDeviation": round(max(x["drift"] for x in done.values()), 6),
    }
    return edits, courses, report, done


def seal(draft, scene, result, fit):
    """Re-use the candidate payload verbatim. Only extend the existing
    ground command header. No new web requests, physics or asset pages.
    """
    atlas = read(draft / "atlas.json")
    edits, courses, report, rows = compile_rims(scene, fit, atlas["geometry"]["sha256"])
    info = read(draft / "receipt.json")
    layer = atlas["layers"][-1]
    if layer != info["layer"] or layer["path"] != "campus/relief.bin.gz":
        raise ValueError("invalid unsealed relief")
    file = Path(layer["path"]).name
    src = draft / file
    if sha(src) != layer["sha256"] or src.stat().st_size != layer["bytes"]:
        raise ValueError("changed unsealed packet")
    data = gzip.decompress(src.read_bytes())
    offset = struct.unpack_from("<I", data)[0] + 4
    import json

    header = json.loads(data[4:offset])
    plan = header["relief"]["groundEdges"]
    if plan["schema"] != 1 or any(k in plan for k in ("rims", "rimCourses", "rimBounds")):
        raise ValueError("expected an unsealed edge table")
    from ningyin_verge import retain

    payload = memoryview(data)[offset:]
    retain(fan_spec(header, payload), edits, courses, report)
    from paving_profiles import assemble

    assemble(scene, edits, courses, report)
    bounds = rim_bounds([r[:7] for r in edits], read(scene / "visible.json"), read(scene / "fragment-frames.json"))
    plan.update(rims=edits, rimCourses=courses, rimBounds=bounds)
    report["bounds"] = len(bounds)
    # The streaming envelope is computed last, after retaining both fine
    # courses at Ningyin. It is an input to culling as well as inspection.
    report["boundsStamp"] = sha256(packed(bounds)).hexdigest()
    signature = {
        "schema": 1,
        "geometry": header["geometry"],
        **{key: report[key] for key in (
            "ledger", "stamp", "boundsStamp", "sites", "blocks", "parents", "faces", "detail", "bounds", "profiles"
        )},
    }
    # Seal only the header. Both transport tapes keep their exact byte order.
    packet = packet_bytes(packed(header), payload)
    layer.update(bytes=len(packet), sha256=sha256(packet).hexdigest())
    info["layer"] = layer
    info["mesh"]["seams"]["groundRims"] = report
    result.mkdir()
    with (result / file).open("xb") as out:
        out.write(packet)
    write(result / "atlas.json", atlas)
    write(result / "receipt.json", info)
    write(result / "ground-rims.json", rows)
    write(result / SIGNATURE.name, signature)
    for f in ("delta.i16", "joins.json"):
        shutil.copyfile(draft / f, result / f)
    print("Ground openings", report)
