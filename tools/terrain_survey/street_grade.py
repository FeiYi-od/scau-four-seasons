# SPDX-License-Identifier: GPL-3.0-only
"""Build and independently check one bounded road-to-landing surface."""

import numpy as np
from game_relief import field
from grade_surface import Grade


def patch(rows, frame, updates):
    """Expand sparse sample addresses to *both* owners of each cell edge."""
    data = {row[0]: list(row[1:]) for row in rows}
    last = -1
    cols = frame["cols"]
    for p, old, new in updates:
        j, i = divmod(p, 4 * (cols - 1) + 1)
        if (
            p <= last
            or old == new
            or max(abs(old), abs(new), abs(new - old)) > 250
            or (i % 4 == 0 and j % 4 == 0)
            or not 0 < i < 4 * (cols - 1)
            or not 0 < j < 4 * (frame["rows"] - 1)
        ):
            raise ValueError("invalid subdivision revision")
        last = p
        for u in [i % 4] if i % 4 else [0, 4]:
            for v in [j % 4] if j % 4 else [0, 4]:
                k = (i - u) // 4 + (j - v) // 4 * cols
                cell = data.setdefault(k, [0] * 25)
                if cell[u + v * 5] != old:
                    raise ValueError("street spans a changed parent subdivision")
                cell[u + v * 5] = new
    return [[k, *cell] for k, cell in sorted(data.items()) if any(cell)]


def openings(folder, frame):
    height, width = frame["rows"] - 1, frame["cols"] - 1
    return (
        np.unpackbits(
            np.fromfile(folder / "gaps.u8", "u1"),
            bitorder="little",
            count=height * width,
        )
        .reshape(height, width)
        .astype(bool)
    )


def build(course, parent, gaps):
    """Keep off-road samples unchanged, including the affected 2 m halo.

    Coarse samples drive their original two triangles; solve the residual
    at every 50 cm node from the new coarse triangle, not from its old one.
    """
    f = parent.frame
    cols = f["cols"]
    if f["cell"] != 2 or parent.n != 4:
        raise ValueError("unsupported street lattice")
    lo, _, _, hi = course.source["shoulders"]
    axis = course.grid[
        (course.distance >= lo - 1) & (course.distance <= hi + 1), 4, ::2
    ]
    a, b = (np.floor((axis.min(0) - 12) / 2) * 2).astype(int)
    c, d = (np.ceil((axis.max(0) + 12) / 2) * 2).astype(int)
    x, z = np.meshgrid(np.arange(a, c + 0.25, 0.5), np.arange(b, d + 0.25, 0.5))
    u, v = (2 * (x - f["x"])).astype(int), (2 * (z - f["z"])).astype(int)
    old_offset = parent.offset(x, z).astype(int)
    bed = parent.grid.copy()
    prior = (field(bed, x, z, f) + old_offset) * 0.01
    y = course.level_at(x, z, prior)
    # The floor aperture of a dormitory or landing has its own faces.
    # Leave *every* owner of an opening boundary on the original grade.
    opened = np.zeros(x.shape, dtype=bool)
    for left in (0, 1):
        for above in (0, 1):
            opened |= gaps[(v - above) // 4, (u - left) // 4]
    y[opened] = prior[opened]
    if np.any(abs(y - prior) > 1.99):
        raise ValueError("unsupported street change")
    hard = (u % 4 == 0) & (v % 4 == 0)
    before = parent.grid.ravel()
    key = v // 4 * cols + u // 4
    coarse = np.rint(y * 100).astype(int)
    ids = key[hard & (coarse != before[key])]
    bed.ravel()[key[hard]] = coarse[hard]
    coarse = np.stack([ids, before[ids], bed.ravel()[ids]], -1)
    after = field(bed, x, z, f)
    offset = np.rint(y * 100 - after).astype(int)
    sel = (~hard) & (~opened) & (offset != old_offset)
    if np.any(abs(offset[sel]) > 250) or np.any(
        abs(offset[sel] - old_offset[sel]) > 250
    ):
        raise ValueError("unsupported road split")
    q = v * (4 * (cols - 1) + 1) + u
    fine = np.stack([q[sel], old_offset[sel], offset[sel]], -1)
    revision = {
        "asset": course.source["asset"],
        "part": course.source["part"],
        "sha256": course.source["sha256"],
        "coarse": coarse.tolist(),
        "fine": fine.tolist(),
    }
    return bed, revision


def with_courts(folder, frame, bed, revision):
    from course_beds import course_grades
    from survey import read

    courts = course_grades(folder, frame, bed)
    courts["geometry"] = read(folder / "capture.json")["geometry"]
    keys, before, after = np.asarray(courts["coarse"]).T
    if not np.array_equal(bed.ravel()[keys], before):
        raise ValueError("court and street already overlap")
    bed.ravel()[keys] = after
    return courts, {
        k: sorted(revision[k] + courts[k]) for k in ("coarse", "fine")
    }


def apply(course, folder, grid, f, excluded, delta, undo):
    from survey import read

    from west_site import grade

    bed, revision = grade(course, grid)
    courts, combined = with_courts(folder, f, bed, revision)
    keys = np.array(combined["coarse"])[:, 0]
    if (
        np.any(excluded.ravel()[keys])
        or np.any(delta.ravel()[keys])
        or set(keys) & set(undo)
    ):
        raise ValueError("street intersects a protected vertex")
    patches = patch(read(folder / "road-grade.json")["patches"], f, combined["fine"])
    grade = Grade(folder, f, bed + delta, patches)
    return bed, grade, revision, courts


# The fitted court withdrew thirteen old verge faces before relief. Match
# the installed host package, never infer the revision from failed checks.
COURT = "de5e09c3a8095a6c2f332d2a9a5c59ab8fa8ecf42392033f1197da7b01cf70ba"
VERGE = ["7997b193e9d3e16b", 5, 4717, 317]
PART = [317, -1081, -3, -361, 0.001, 0]
INK = [153, 183, 97, 4]


def west_frame(before, after, stage=None):
    """Bind both frames to a new engine decode, independent of either tape."""
    import json
    import subprocess

    from game_relief import ENGINE
    from survey import read, sha
    from west_site import load

    base = read(before / "capture.json")
    if not any(r["path"] == "campus/sitefit.bin.gz" and r["sha256"] == COURT for r in base["layers"]):
        return None, None
    source = load({**base, **{k: {"sha256": base[k]} for k in ("contact", "geometry")}})
    meta = read(after / "capture.json")
    if meta["layers"][:-1] != base["layers"] or meta["layers"][-1]["path"] != "campus/relief.bin.gz":
        raise ValueError("unrelated west survey")
    row, = [r for r in source["fans"] if r[:4] == VERGE]
    request = dict(world=meta["authoringWorld"], layers=meta["layers"], part=PART, ink=INK,
                   positions=[n for edit in row[-1] for n in edit[2]])
    result = subprocess.run(
        ["node", "--import", "tsx", ENGINE / "scripts/inspection/sitefit/westReview.ts"],
        cwd=stage or ENGINE, input=json.dumps(request), text=True, stdout=subprocess.PIPE, check=True,
    )
    replay = json.loads(result.stdout)
    active = any(k == "xiyuan-yard-floor" and support for _, _, k, support in read(after / "active.json"))
    path = after / "road-grade.json"
    if active:
        if sha(path) != replay["grade"]:
            raise ValueError("changed draped street")
    elif not (after / "buried-soil.json").exists() or read(path) != replay["survey"]:
        raise ValueError("missing or changed survey street")
    replay["active"] = active
    return source, replay


def substrate(values, replay, key):
    """Undo only the proven final deltas. Authenticate *both* endpoints."""
    from game_relief import digest

    record = replay[key]
    if replay["active"]:
        if digest(values.tobytes()) != record["after"]:
            raise ValueError(f"changed draped {key}")
        values = values.copy()
        for i, v in record["undo"]:
            values.flat[i] = v
    if digest(values.tobytes()) != record["before"]:
        raise ValueError(f"changed survey {key}")
    return values


def verify(before, after, frame, grid, bed, *, west=None):
    """Recompute both sampling scales from the signed models and the
    original roadbed. Do not trust a candidate's revised sample list."""
    import ruyuan_road
    from game_relief import ENGINE, FACES
    from shore_profiles import inspect
    from survey import read
    from west_site import grade

    atlas = read(ENGINE / "content/campus/atlas.json")
    previous = read(before / "road-grade.json")
    installed = read(after / "road-grade.json")
    source, replay = west or west_frame(before, after)
    if source:
        bed = substrate(bed, replay, "grid")
    elif installed == previous:
        return []
    parent = grid.copy()
    undo = inspect(
        before,
        atlas,
        ENGINE,
        frame,
        grid,
        np.zeros_like(grid),
        np.zeros_like(grid, dtype=bool),
        FACES,
    )
    for k, record in undo.items():
        parent.ravel()[k] = record["priorCM"]
    if source:
        predicted, revision = grade(source, parent)
    else:
        from west_course import Course

        course = Course(ENGINE, atlas)
        course.verify_sill(before)
        course.verify_sill(after)
        predicted, revision = build(course, Grade(before, frame, parent), openings(before, frame))
    _, revision = with_courts(before, frame, predicted, revision)
    keys = np.asarray(revision["coarse"])[:, 0]
    if not np.array_equal(bed.ravel()[keys], predicted.ravel()[keys]):
        raise ValueError("different street grade")
    expect = patch(previous["patches"], frame, revision["fine"])
    if source:
        expect = patch(expect, frame, ruyuan_road.verify(before, frame, grid, bed))
    if (replay["survey"] if replay else installed) != {**previous, "patches": expect}:
        raise ValueError("unrelated or asymmetric road sample")
    data = {r[0]: r[1:] for r in previous["patches"]}
    current = {r[0]: r[1:] for r in installed["patches"]}
    return sorted(
        k for k in data.keys() | current.keys() if data.get(k) != current.get(k)
    )
