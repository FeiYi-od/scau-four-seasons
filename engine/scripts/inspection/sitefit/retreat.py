# SPDX-License-Identifier: MIT
"""Find ground lost as fine WSP pages retire. Run from engine/ on one build.

    node --import tsx scripts/inspection/sitefit/capture.ts SCENE -1600 -1152 1600 832 8 --authoring --courses
    node --import tsx scripts/inspection/sitefit/survey.ts SCENE/survey.json
    python3 -B scripts/inspection/sitefit/retreat.py --capture SCENE --out REVIEW

need.json contains sorted [page, chunk, active ordinal, source face] addresses.
Keep the exact recut child. stats.json reports projected openings, with
one interior witness per region. Check camera visibility separately.
"""
import argparse
import gzip
import json
from collections import Counter
from hashlib import sha256
from pathlib import Path

import numpy as np
import shapely as sh
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

from fixed import require, write
from ground_voids import ENGINE, context
from overlap_cells import EPS, window
from overlap_ground import diagonal
from overlap_faces import ROAD, WALK, PAD, SWATCHES, planes, samples
from overflight import FACE
from section import VISIBLE, read
from void_cover import Occlusion, polygons
from void_faces import BATCH, SCALE, lattice

# Match groundPaint.ts and returnCourses.ts, before verge normals reuse RGB.
# Reject decorative brick, translucent paint and foliage on mixed pages.
SWATCHES_ON_GROUND = (
    *SWATCHES[ROAD], *SWATCHES[WALK], *SWATCHES[PAD], 0xB3AB9200,
    0x99B76104, 0x637F4207, *range(0xAEAA9964, 0xAEAA9968),
)
GRADE = .48        # m from the actual, refined terrain
BELOW = 2.0        # a far-away backdrop is not a fallback course
ABOVE = 1.55       # preserve paths under overhead structures
MINIMUM = .00005   # m²; like ground_voids. The Xiyuan tip measures .000072 m².
JOIN = .008        # m; affects grouping for review only


def indices(values, size):
    require(isinstance(values, list) and all(type(i) is int and 0 <= i < size for i in values)
            and len(set(values)) == len(values), "Invalid course mask")
    out = np.zeros(size, dtype=bool)
    out[values] = True
    return out


def visibility(rows, ordinal, masks):
    """Full near mask and the exact subset still resident at L0.

    Empty retained indices mean a complete draw. A null retention means
    the renderer has no such draw. Planting masks index original ordinals,
    even in a capture in which the first planting pass is already applied.
    """
    records = {(r[0], r[1]): r for r in masks["records"]}
    require(len(records) == len(masks["records"]), "Duplicate course record")
    offsets = {}
    near = np.ones(len(ordinal), dtype=bool)
    far = np.zeros(len(ordinal), dtype=bool)
    start = 0
    for page, chunk, band, _, base, count in rows:
        key = page, chunk
        require(key not in offsets, "Duplicate visible batch")
        span = offsets[key] = slice(start, start + count)
        start += count
        order = ordinal[span]
        require(np.all(order[1:] > order[:-1]), "Unexpected active ordinal order")
        if band == 0:
            far[span] = True
        row = records.get(key)
        if row is None:
            continue
        _, _, level, n, named, projected, retained, mask, _ = row
        require(level == band and base <= n and order[-1] < n, "Mismatched course fragment")
        if mask is not None:
            near[span] = indices(mask, n)[order]
        if named or retained == []:
            far[span] = True
        elif retained is not None:
            far[span] = indices(retained, n)[order]
    transfers = masks["transferred"]
    require(len(set(map(tuple, transfers))) == len(transfers), "Duplicate transferred face")
    for page, chunk, active in transfers:
        span = offsets.get((page, chunk))
        require(span is not None, "Missing transferred batch")
        at = span.start + ordinal[span].searchsorted(active)
        require(at < span.stop and ordinal[at] == active and near[at], "Missing transferred face")
        far[at] = True
    return near, far & near


class Tape:
    def __init__(self, folder):
        self.folder = folder = Path(folder)
        self.meta = m = read(folder / "capture.json")
        self.rows = rows = read(folder / "visible.json")
        info = read(folder / "fragment-frames.json")
        masks = read(folder / "masks.json")
        self.frames = frames = info["frames"]
        require(m.get("authoringWorld") and m["format"] == 1 and not info["native"]
                and len(frames) == len(rows) > 0 and masks["profile"] == 2,
                "Expected a complete capture.ts --authoring --courses")
        require(m["geometry"] == info["geometry"] == masks["geometry"]
                and m["authoringWorld"] == masks["world"]
                and m["layers"][-1]["path"] == "campus/relief.bin.gz"
                and m["layers"][-1]["sha256"] == masks["relief"], "Stale course masks")
        for row, frame in zip(rows, frames, strict=True):
            require(len(row) == 6 and len(frame) >= 5 and frame[0] == row[4] and row[5] > 0
                    and row[2] in (0, 1, 2) and frame[4] > 0
                    and all(float(q * SCALE).is_integer() for q in frame[1:5]), "Invalid WSP frame")
        self.ends = np.cumsum([r[5] for r in rows])
        self.v = np.memmap(folder / "visible.bin", mode="r", dtype=VISIBLE)
        self.ordinal = np.memmap(folder / "ordinals.u32", mode="r", dtype="<u4")
        require(len(self.v) == len(self.ordinal) == self.ends[-1], "Incomplete ordinal capture")
        self.near, self.far = visibility(rows, self.ordinal, masks)
        self.transferred = len(masks["transferred"])
        # The projected gate pieces have a distinct draw range. Do not use
        # an entire mixed gate batch to request or mask a course.
        gates = {(r[0], r[1]) for r in masks["records"] if r[5]}
        self.level = np.repeat(np.array([r[2] for r in rows], dtype="u1"), [r[5] for r in rows])
        projected = np.repeat([(r[0], r[1]) in gates for r in rows], [r[5] for r in rows])
        self.order = np.flatnonzero(self.near & ~self.far & ~projected)
        key = self.v["ink"][self.order].view(">u4").ravel()
        self.order = self.order[np.isin(key, SWATCHES_ON_GROUND)]

    def source(self, i):
        r = self.ends.searchsorted(i, side="right")
        page, chunk, _, _, size, _ = self.rows[r]
        face = int(self.v[i]["face"])
        require(face < size, "Missing source face")
        return [page, chunk, int(self.ordinal[i]), face], self.frames[r][4]

    def batches(self, mask):
        """Recover exact shared XZ on the half-mm lattice before clipping."""
        for start in range(0, len(self.v), BATCH):
            ids = start + np.flatnonzero(mask[start:start + BATCH])
            if not len(ids):
                continue
            p = lattice(self.v["p"][ids]).astype(float) / SCALE
            up = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])[:, 1] > 0
            if up.any():
                yield ids[up], p[up]


class Cover(Occlusion):
    """Keep only parts backed at the disappearing triangle's local height.

    Reuse the model reader for signed ordinals, placements, materials and
    grade edits. Test the clipped area, not one ray at a triangle centroid.
    """
    def __init__(self, cells, top, bottom=-BELOW, ceiling=ABOVE):
        super().__init__(cells, None)
        self.top = top
        self.bottom, self.ceiling = bottom, ceiling

    def add(self, p, source):
        if not len(p) or not len(self.cells):
            return
        base = np.asarray(p, dtype=float)
        n = np.cross(base[:, 1] - base[:, 0], base[:, 2] - base[:, 0])
        base = base[np.abs(n[:, 1]) > EPS]
        if not len(base):
            return
        shade = sh.polygons(base[:, :, ::2])
        j, i = self.tree.query(shade, predicate="intersects")
        if not len(i):
            return
        common = sh.intersection(self.cells[i], shade[j])
        hit = sh.area(common) > EPS
        if not np.any(hit):
            return
        i, j, common = i[hit], j[hit], common[hit]
        # Difference of two affine planes, including a bevel intersecting
        # only the corner of a paving stone. Never count the union of boxes.
        equation = planes(base[j]) - self.top[i]
        low, high = samples(common, equation)
        parts = window(common, equation, low, high, self.bottom, self.ceiling)
        good = sh.area(parts) > EPS
        for k, piece in zip(i[good], parts[good], strict=True):
            # A detached shared edge may survive alongside a polygon.
            # GEOS cannot subtract a mixed-dimension collection at fixed precision.
            self.cuts[k].extend(polygons(piece))

    def remaining(self):
        result = self.cells.copy()
        for k in self.cuts:
            result[k] = self.exposed(k)
        return result


def base_survey(tape, p):
    """Subtract resident WSP and separately rendered bridge and apron faces."""
    top = planes(p)
    cover = Cover(sh.polygons(p[:, :, ::2]), top)
    for _, tri in tape.batches(tape.far):
        cover.add(tri, "wsp")
    raw = (tape.folder / "fronts.bin").read_bytes()
    require(sha256(raw).hexdigest() == tape.meta["projection"]["fronts"], "Wrong apron or bridge survey")
    cover.add(np.frombuffer(raw, dtype=FACE)["p"], "fronts")
    return cover.remaining()


def pieces(openings):
    """A clipped fragment may leave more than one open region."""
    index = []
    parts = []
    for i in np.flatnonzero(sh.area(openings) >= MINIMUM):
        for piece in polygons(openings[i]):
            if piece.area >= MINIMUM:
                index.append(i)
                parts.append(piece)
    return np.asarray(index, dtype=int), np.asarray(parts, dtype=object)


def triangles_under(ground, parts):
    """Rebuild only survey cells touching the openings. The NE-SW split
    of each half-metre patch lines up with the coarse diagonal. Evaluate
    shared endpoints on *this* cell, even if its neighbour has no patch.
    """
    frame = ground.frame
    w, h = frame["cols"], frame["rows"]
    origin, size = np.array([frame["x"], frame["z"]]), frame["cell"]
    boxes = (sh.bounds(parts).reshape(-1, 2, 2) - origin) / size
    lo = np.floor(boxes[:, 0]).astype(int).clip(0, [w - 1, h - 1])
    hi = np.ceil(boxes[:, 1]).astype(int).clip(0, [w - 1, h - 1])
    touched = np.zeros((w, h), dtype="i4")
    for x, z, sign in ((lo, lo, 1), (hi, lo, -1), (lo, hi, -1), (hi, hi, 1)):
        np.add.at(touched, (x[:, 0], z[:, 1]), sign)
    for axis in (0, 1):
        np.cumsum(touched, axis=axis, out=touched)
    x, z = np.nonzero(touched > 0)
    indices = x + w * z
    for n in (1, 4):
        keys = indices[(ground.index[indices] > 0) == (n == 4)]
        if not len(keys):
            continue
        flat = np.arange((n + 1) ** 2)
        uv = np.column_stack((flat % (n + 1), flat // (n + 1))) / n
        first = flat[(uv < 1).all(1)]
        split = first[:, None] + [0, n + 1, 1, 1, n + 1, n + 2]
        block = BATCH // (2 * n * n)
        for start in range(0, len(keys), block):
            k = keys[start:start + block]
            p = np.empty((len(k), len(uv), 3))
            ij = np.column_stack((k % w, k // w))
            p[:, :, ::2] = origin + (ij[:, None] + uv) * size
            y = diagonal(*(ground.grid[k + d, None] for d in (0, 1, w, w + 1)), *uv.T)
            if n == 4:
                y += ground.offsets[ground.index[k]]
            p[:, :, 1] = y * .01
            yield p[:, split].reshape(-1, 3, 3)


def quay_matches(tape, ids, p, root):
    """A quay top is a signed copy of one stone, not of the bed below it.

    Match campus/quay.py's three centimetre XYZ keys, including height.
    Require the original page and the mounted, walkable contact together.
    A dropped support, a different storey or a nearby ledge cannot qualify.
    """
    hit = np.zeros(len(ids), dtype=bool)
    stones = np.flatnonzero(tape.v["ink"][ids].view(">u4").ravel() == 0xB3AB9200)
    refs = [r for r in tape.meta["layers"] if r["path"] == "campus/quay.bin.gz"]
    if not len(stones) or not refs:
        return hit
    ref = refs[0]
    blob = (root / "public" / ref["path"]).read_bytes()
    require(len(refs) == 1 and len(blob) == ref["bytes"] and sha256(blob).hexdigest() == ref["sha256"],
            "Stale quay layer")
    source = gzip.decompress(blob)
    offset = 4 + int.from_bytes(source[:4], "little")
    header = json.loads(source[4:offset])
    require(header["name"] == "quay" and header["schema"] == 1 and header["supports"] == ["quay"]
            and all(header[k] == tape.meta[k] for k in ("geometry", "contact")), "Foreign quay layer")

    def key(cm):
        return tuple(sorted(map(tuple, cm)))

    # The archive stores signed centimetres, by byte plane and contact cell.
    original = {}
    for x, z, kind, count, *_ in header["pages"]:
        page = f"surface.quay.{x}.{z}"
        require(kind == "quay" and page not in original and count > 0, "Invalid quay page")
        data = np.frombuffer(source, "u1", count * 18, offset).reshape(18, count)
        local = data.T.copy().view("<i2").reshape(count, 3, 3).astype("i4")
        origin = np.array([x, 0, z]) * tape.meta["frame"]["stride"] * 100
        original[page] = set(map(key, local + origin))
        offset += count * 18
    require(offset == len(source), "Incomplete quay archive")

    active = np.memmap(tape.folder / "active.bin", mode="r", dtype="<f4").reshape(-1, 3, 3)
    mounted, start = set(), 0
    for page, count, kind, support in read(tape.folder / "active.json"):
        if kind == "quay" and support:
            require(page in original, "Unknown quay page")
            cm = np.rint(active[start:start + count].astype(float) * 100).astype("i4")
            mounted.update(original[page].intersection(map(key, cm)))
        start += count
    require(start == len(active), "Incomplete contact capture")
    hit[stones] = [key(a) in mounted for a in np.rint(p[stones] * 100).astype("i4")]
    return hit


def on_grade(cells, top, ground, quay=None):
    """Intersect the full polygon with the signed grade band. Testing
    either the centroid or a single interior point misses steep corners.
    """
    ids = np.flatnonzero(sh.area(cells) >= MINIMUM)
    if not len(ids):
        return ids, cells[ids]
    grade = Cover(cells[ids], top[ids], -GRADE, GRADE)
    for surface in triangles_under(ground, grade.cells):
        grade.add(surface, "survey")
    # A stone's own matched contact supports the full remaining footprint.
    # Union once, before the ordinary GLB occlusion and L1/L2 ownership pass.
    if quay is not None:
        for k in np.flatnonzero(quay[ids]):
            grade.cuts[k] = [grade.cells[k]]
    keys = sorted(grade.cuts)
    return ids[keys], np.asarray([sh.union_all(grade.cuts[k], grid_size=1e-6) for k in keys], dtype=object)


def openings(tape, ground, assets, root):
    tag = np.zeros(len(tape.v), dtype=bool)
    tag[tape.order] = True
    candidates = list(tape.batches(tag))
    if not candidates:
        return np.empty(0, dtype=int), np.empty(0, dtype=object)
    ids = np.concatenate([i for i, _ in candidates])
    p = np.concatenate([tri for _, tri in candidates])
    top = planes(p)
    footprints = base_survey(tape, p)
    pick, parts = on_grade(footprints, top, ground, quay_matches(tape, ids, p, root))
    if len(pick):
        fixed = Cover(parts, top[pick])
        fixed.models(tape, assets, root)
        cells = fixed.remaining()
        left, parts = pieces(cells)
        pick = pick[left]
    # Only a retained L1 face backs L2 beyond the second transition.
    # Count the full L1 triangle we just selected, including covered parts.
    which = ids[pick]
    fine = tape.level[which] == 2
    if np.any(fine):
        interim = Cover(parts[fine], top[pick[fine]])
        retained = np.unique(which[~fine])
        interim.add(lattice(tape.v["p"][retained]) / SCALE, "wsp")
        parts[fine] = interim.remaining()
    keep, cells = pieces(parts)
    return which[keep], cells


def regions(tape, ids, cells):
    """Join nearby pieces for review. Do not enlarge the requested faces."""
    if not len(cells):
        return []
    a, b = sh.STRtree(cells).query(cells, predicate="dwithin", distance=JOIN)
    n = len(cells)
    graph = coo_matrix((np.ones(len(a), dtype="u1"), (a, b)), shape=(n, n))
    _, labels = connected_components(graph, directed=False)
    order = np.argsort(labels, kind="stable")
    groups = np.split(order, np.flatnonzero(np.diff(labels[order])) + 1)
    result = []
    for group in groups:
        area = sh.union_all(cells[group], grid_size=1e-6)
        witness = group[sh.area(cells[group]).argmax()]
        face = ids[witness]
        addr, _ = tape.source(face)
        p = lattice(tape.v["p"][[face]]) / SCALE
        point = cells[witness].representative_point()
        x, z = point.x, point.y
        height = float(planes(p)[0] @ [x, z, 1])
        result.append({
            "target": [*addr, round(x, 7), round(height, 7), round(z, 7)],
            "box": [round(v, 7) for v in area.bounds],
            "area": round(area.area, 8),
            "pieces": len(group),
        })
    return sorted(result, key=lambda r: (-r["area"], r["target"]))


def scan(folder, root=ENGINE, survey=None):
    tape = Tape(folder)
    assets = read(survey or tape.folder / "survey.json")
    ground = context(tape, root, assets)
    ids, cells = openings(tape, ground, assets, root)
    report = {
        "world": tape.meta["authoringWorld"], "geometry": tape.meta["geometry"],
        "relief": tape.meta["layers"][-1]["sha256"], "models": len(assets["files"]),
        "visible": len(tape.v), "masked": int((~tape.near).sum()), "resident": int(tape.far.sum()),
        "transferred": tape.transferred,
        "policy": {"minimumArea": MINIMUM, "heightBand": [-BELOW, ABOVE],
                   "maxGradeDelta": GRADE, "joinForReview": JOIN},
    }
    need = []
    for band in (1, 2):
        use = tape.level[ids] == band
        steps = Counter()
        for i in np.unique(ids[use]):
            address, q = tape.source(i)
            need.append(address)
            steps[str(q)] += 1
        sites = regions(tape, ids[use], cells[use])
        report["L" + str(band)] = {
            "palette": int((tape.level[tape.order] == band).sum()),
            "triangles": sum(steps.values()), "step": dict(sorted(steps.items())),
            "area": round(sum(s["area"] for s in sites), 6),
            "regions": sites,
        }
    report["total"] = len(need)
    report["recut"] = sum(active != parent for _, _, active, parent in need)
    return sorted(need), report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--capture", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    require(not any(args.out.iterdir()), "Choose an empty output directory")
    need, report = scan(args.capture)
    write(args.out / "need.json", need)
    report["sha256"] = sha256((args.out / "need.json").read_bytes()).hexdigest()
    write(args.out / "stats.json", report)
    for label in ("L1", "L2"):
        row = report[label]
        print(label, row["triangles"], "triangles", row["area"], "m²", len(row["regions"]), "regions", row["step"])
    print(len(need), report["sha256"])


if __name__ == "__main__":
    main()
