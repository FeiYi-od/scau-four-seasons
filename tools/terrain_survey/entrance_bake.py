# SPDX-License-Identifier: GPL-3.0-only
"""Bind a source entrance to the final, quantised WSP and walkable layer.

Inputs are world metres, except for guarded source edits in the local WSP
frame. Emit centimetre support triangles and small page-local instructions.
Do not create a second permanent mesh, move door frames or flatten a plot.
"""

import numpy as np
import lecture_steps
import poyang_deck
import pitch_bank
import teaching_court
import yuquan_approach
import yuquan_deck
import yanshan_cap
import yanshan_porch
from claims import reservations
from game_relief import FACES
from survey import read


class Passage:
    def __init__(self, capture):
        self.capture = capture
        self.meta = meta = read(capture / "capture.json")
        self.blocks = read(capture / "visible.json")
        self.frames = read(capture / "fragment-frames.json")["frames"]
        self.faces = np.memmap(capture / "visible.bin", mode="r", dtype=FACES)
        self.ids = np.memmap(capture / "ordinals.u32", mode="r", dtype="<u4")
        self.start = np.cumsum([0] + [b[-1] for b in self.blocks])
        self.index = {(p, c): i for i, (p, c, *_) in enumerate(self.blocks)}
        self.grid = np.fromfile(capture / "survey.i16", "<i2")
        self.forest = np.fromfile(capture / "forest.f32", "<f4").reshape(-1, 6)
        if (
            not meta.get("authoringWorld")
            or len(self.index) != len(self.frames)
            or self.start[-1] != len(self.faces)
            or len(self.ids) != len(self.faces)
        ):
            raise ValueError("need final, pre-fan authoring capture")

    def rows(self, i):
        return slice(self.start[i], self.start[i + 1])

    def face(self, address, *, derived=False):
        page, chunk, fragment, face = address
        i = self.index[page, chunk]
        span = self.rows(i)
        at = np.searchsorted(self.ids[span], face) + span.start
        if (
            self.blocks[i][3] != fragment
            or at >= span.stop
            or self.ids[at] != face
            or (not derived and self.faces[at]["face"] != face)
        ):
            raise ValueError(f"missing live entrance face {address}")
        return i, int(at)

    def local(self, i, points):
        _, x, y, z, scale, *_ = self.frames[i]
        values = np.rint((np.asarray(points) - [x, y, z]) / scale)
        if not np.isfinite(values).all() or np.any(abs(values) >= 32768):
            raise ValueError(f"entrance outside WSP frame {self.blocks[i]}")
        return values.astype(int)

    def sample(self, i, index):
        face = self.faces[index]
        return self.local(i, face["p"]).ravel().tolist(), face["ink"].astype(int).tolist()


def contacts(header, kind, source):
    """Store each face once. The engine also streams it from every touched
    neighbour, so no duplicated narrow seam at a 32 m boundary."""
    p = np.asarray(source, dtype=float)
    if p.ndim != 3 or p.shape[1:] != (3, 3) or not 0 < len(p) <= 2048 or not np.isfinite(p).all():
        raise ValueError("invalid access surface " + kind)
    p = np.rint(p * 100).astype(np.int64)
    n = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
    if np.any(abs(n[:, 1]) < 1) or np.any(np.linalg.norm(n[:, [0, 2]], axis=1) > abs(n[:, 1]) * 1.25):
        raise ValueError("vertical or folded entrance contact " + kind)
    flip = n[:, 1] < 0
    p[flip] = p[flip, ::-1]
    tile = p[:, :, [0, 2]].sum(axis=1) // 9600
    payload = bytearray()
    for tx, tz in sorted(set(map(tuple, tile.tolist()))):
        points = p[(tile == [tx, tz]).all(axis=1)]
        a = points.min(axis=(0, 1))
        b = points.max(axis=(0, 1))
        row = [
            tx,
            tz,
            kind,
            len(points),
            int(a[0] // 100),
            int(a[2] // 100),
            int(-(-b[0] // 100)),
            int(-(-b[2] // 100)),
        ]
        header["pages"].append(row)
        v = points - [tx * 3200, 0, tz * 3200]
        if abs(v).max() >= 32768:
            raise ValueError("offset outside contact volume")
        packed = v.reshape(-1, 9).T.astype("<i2").copy().view("u1")
        payload.extend(packed.reshape(9, -1, 2).transpose(0, 2, 1).tobytes())
    header["supports"].append(kind)
    header.setdefault("materials", {})[kind] = "stone"
    return bytes(payload)


def merge_ground(site, changes, occupied, water, cuts, *, terrace=False, bank=False, recovered=()):
    """Check each authored contact node and all four incident cells.

    The model cannot take a node from another source, a reservoir or an
    excavation. The same checks run again when the packet is mounted.
    """
    cols = site.meta["frame"]["cols"]
    rows = []
    if bank and changes != read(pitch_bank.RECEIPT)["nodes"]:
        raise ValueError("incomplete or changed pitch bank")
    for item in changes:
        if len(item) != 3 or not all(
            isinstance(v, (int, np.integer)) and not isinstance(v, bool) for v in item
        ):
            raise ValueError("invalid ground node")
        k, old, new = map(int, item)
        if (
            k in occupied
            or not cols < k < len(site.grid) - cols
            or k % cols in (0, cols - 1)
            or site.grid[k] != old
            or old == new
            or abs(new) > 32767
        ):
            raise ValueError("stale, invalid or conflicting arrival grade " + str(k))
        cell = k - k // cols
        if water[k >> 3] & (1 << (k & 7)) or any(
            cuts[i >> 3] & (1 << (i & 7)) for i in (cell, cell - 1, cell - cols, cell - cols + 1)
        ):
            raise ValueError("arrival grade over water or cutout " + str(k))
        if abs(new - old) > 80 and not bank and (k, old, new) not in recovered:
            if not terrace:
                raise ValueError("unbound deep cut at " + str(k))
            teaching_court.validate_grid(site, k, old, new)
        rows.append([k, old, new])
        occupied.add(k)
    return rows


def bind(header, site, sources, surfaces=(), ground=(), roads=()):
    from west_site import PRIOR

    spec = header["relief"]
    blocked = {p for entry in reservations() for p in entry["pages"]}
    occupied = {}
    for key, chunk, _, _, before, extra, flags, rows in spec["fans"]:
        occupied[key, chunk] = (before + extra, {f // 8 for f in flags} | {e[0] for e in rows})
    meta = {
        "previous": PRIOR,
        "sites": [],
        "coarse": [],
        "trees": [],
        "blocks": [],
        "recipes": [],
    }
    packed = bytearray()
    owners, grades, roots, changed = set(), set(), set(), {}
    wall_sets = []
    water = (site.capture / "water.u8").read_bytes()
    cuts = (site.capture / "gaps.u8").read_bytes()

    def block(i, face, *, flight=False):
        page, chunk, band, frag, size, _ = site.blocks[i]
        _, _, _, _, q, count, mask = site.frames[i]
        before, used = occupied.get((page, chunk), (count, ()))
        coarse = flight and f"{page}/{chunk}/{frag}" in lecture_steps.LEGACY
        if page in blocked or face in used or mask or q > (0.004 if coarse else 0.002) or band > 2:
            raise ValueError(f"conflicting entrance face {page}/{chunk}/{face}")
        return changed.setdefault(
            i,
            {
                "page": page,
                "chunk": chunk,
                "fragment": frag,
                "size": size,
                "before": before,
                "edits": [],
                "extension": [],
            },
        )

    def fit(part, kind=None, *, recovered=False):
        source = part["source"]
        if source not in meta["recipes"]:
            meta["recipes"].append(source)
        recipe = meta["recipes"].index(source)
        flight = source == lecture_steps.SOURCE and kind == lecture_steps.KIND
        if flight and (part.get("terrain") or part.get("walls") or part.get("posts")):
            lecture_steps.validate(site, part)
        for page, chunk, fragment, face, old, new in part.get("terrain", []):
            i, index = site.face([page, chunk, fragment, face], derived=True)
            expected, ink = site.sample(i, index)
            if flight and expected == old:
                block(i, face, flight=True)["edits"].append([face, ink, old, new, recipe])
                continue
            if old != expected or len(new) != 9 or old[::3] != new[::3] or old[2::3] != new[2::3]:
                raise ValueError("stale or horizontally displaced entrance")
            item = block(i, face)
            shift = (np.asarray(new[1::3]) - old[1::3]) * site.frames[i][4]
            if abs(shift).max() > 0.81 and source == poyang_deck.SOURCE:
                poyang_deck.validate(site, i, part, ink, new, shift)
            elif abs(shift).max() > 0.81 and source == yuquan_deck.SOURCE:
                yuquan_deck.validate(site, i, index, part, ink, old, new)
            elif abs(shift).max() > 0.81 and source == teaching_court.SOURCE:
                teaching_court.validate_ground(site, i, part, ink, new, shift)
            elif abs(shift).max() > 0.81 and not recovered:
                # A sloping retaining wall is cut down with its carriageway.
                # Larger cuts need actual source abutments within a lane, not
                # a higher limit for arbitrary soil, buildings or new faces.
                from entrance_walls import validate_cut

                if not kind:
                    raise ValueError("unsigned pavement cut")
                validate_cut(site, i, part, ink, new, shift)
                if item.setdefault("ramp", kind) != kind:
                    raise ValueError("overlapping ramp walls")
            item["edits"].append([face, ink, old, new[1::3], recipe])

    def trim(anchor, quad, colour, vertical=False, column=False, rail=False):
        i, index = site.face(anchor)
        record = block(i, anchor[3])
        expected, ink = site.sample(i, index)
        if "anchor" not in record:
            record.update(anchor=[anchor[3], ink, expected], parents=[])
        if site.blocks[i][2] != 1 or "parents" not in record:
            raise ValueError("stone trim does not belong to a paving layer")
        record["parents"].append(anchor[3])
        q = site.local(i, quad)
        if q.shape != (4, 3):
            raise ValueError("invalid paving trim shape")
        if vertical:
            depth = (q[:2, 1] - q[[3, 2], 1]) * site.frames[i][4]
            if (
                colour != ink
                or not np.array_equal(q[:2, ::2], q[[3, 2], ::2])
                or not np.all((depth > 0) & (depth <= (1.16 if column or rail else 0.30)))
            ):
                raise ValueError("unsupported paving edge")
            if rail:
                if tuple(ink) != lecture_steps.RAIL or max(abs(depth-.911)) > .001:
                    raise ValueError("invalid lecture post")
            elif column:
                poyang_deck.validate_column(site, i, index, quad, colour)
            else:
                check_floor(i, anchor, record, q, expected)
        for t in (q[[0, 1, 2]], q[[0, 2, 3]]):
            n = np.cross(t[1] - t[0], t[2] - t[0])
            if (vertical and (n[1] or not n.any())) or (not vertical and n[1] <= 0):
                raise ValueError("collapsed or reversed paving trim")
            record["extension"].append([*t.ravel().tolist(), *colour])

    def check_floor(i, anchor, record, q, expected):
        # The skirt joins the *underside* of the thin stone, not its
        # visible top. Check both ends against the actual parent XZ and
        # allow only the original 20 mm stone plus WSP quantisation.
        edge = next((e for e in record["edits"] if e[0] == anchor[3]), None)
        face = np.array(expected).reshape(3, 3)
        if edge is not None:
            face[:, 1] = edge[3]
        match = (q[:2, None, ::2] == face[None, :, ::2]).all(2)
        gap = (face[None, :, 1] - q[:2, None, 1]) * site.frames[i][4]
        if not (match & (gap >= 0) & (gap <= 0.023)).any(1).all():
            raise ValueError(f"detached paving edge {anchor} at {gap[match]}")

    for part in sources:
        host = part["host"]
        key = part.get("key", host.rsplit(".", 1)[-1])
        kind = "relief-steps-" + key
        if kind in owners or (not key.isdigit() and not yanshan_porch.verified_uuid(site, key, part)):
            raise ValueError("invalid or duplicate entrance " + host)
        owners.add(kind)
        i, _ = site.face(part["anchor"])
        if site.blocks[i][0] in blocked:
            raise ValueError("reserved stair " + host)
        packed.extend(contacts(header, kind, part["triangles"]))
        record = {
            "host": host,
            "kind": kind,
            "source": part["source"],
            "anchor": part["anchor"],
            "count": len(part["triangles"]),
        }
        if "fillCM" in part:
            depth = part["fillCM"]
            if type(depth) is not int or not 0 < depth <= 1200:
                raise ValueError("invalid foundation depth " + host)
            record["fillCM"] = depth
        meta["sites"].append(record)
        wall_sets.append((kind, part.get("walls", [])))
        terrace = (
            host == teaching_court.HOST
            and part["source"] == teaching_court.SOURCE
            and part["anchor"] == teaching_court.ANCHOR
        )
        meta["coarse"].extend(
            merge_ground(site, part.get("coarse", []), grades, water, cuts, terrace=terrace)
        )
        planters = dict(part.get("planters", {}))
        for tree, prior, target in part.get("trees", []):
            if tree in roots or np.max(abs(site.forest[tree, :3] * 100 - prior)) > 0.011:
                raise ValueError("tree no longer on authored step " + str(tree))
            roots.add(tree)
            root = {"tree": tree, "before": prior, "target": target, "kind": kind}
            if tree in planters:
                root["planter"] = planters.pop(tree)
            meta["trees"].append(root)
        if planters:
            raise ValueError("unbound entrance planting")

        fit(part, kind)
        for anchor, quad, colour in part.get("posts", []):
            if kind != lecture_steps.KIND or part["source"] != lecture_steps.SOURCE:
                raise ValueError("unsigned lecture railing")
            trim(anchor, quad, colour, vertical=True, rail=True)
        if "course" in part:
            binding, batches = part["course"]
            courses = meta.setdefault("courses", [])
            for page, chunk, fragment, layout in batches:
                i, _ = site.face([page, chunk, fragment, layout["spans"][0][0]])
                m = block(i, layout["spans"][0][0])
                if m["edits"] or "course" in m or site.blocks[i][2] not in (1, 2) or m["before"] != m["size"]:
                    raise ValueError("a course needs its own detail fragment")
                m["course"] = dict(batch=len(courses), **layout)
            courses.append(dict(kind=kind, **binding))
        apron = part.get("apron", [])
        if apron:
            anchor = part.get("apronAnchor", part["anchor"])
            i, index = site.face(anchor)
            face = anchor[3]
            m = block(i, face)
            if site.blocks[i][2] or len(apron) % 2 or m["extension"]:
                raise ValueError("apron must attach to a unique coarse parent, in pairs")
            expected, ink = site.sample(i, index)
            m["anchor"] = [face, ink, expected]
            for xyz, colour in apron:
                q = site.local(i, xyz)
                if q.shape != (3, 3) or not np.any(np.cross(q[1] - q[0], q[2] - q[0])):
                    raise ValueError("collapsed paving triangle")
                m["extension"].append([*q.ravel().tolist(), *colour])
        for anchor, quad, colour in part.get("joints", []):
            trim(anchor, quad, colour)
    # A visual-only course cannot create a floor, remove a wall or
    # move any planting. Mesh corrections retain their own source labels.
    for owner, terrain, skirts in surfaces:
        fit({"source": owner, "terrain": terrain})
        for anchor, quad, colour in skirts:
            trim(anchor, quad, colour, vertical=True, column=owner == poyang_deck.SOURCE)
    # Only a matched digest of control knots, WSP corners and the exact
    # dry cells can recover a deep road. Keep the ordinary entry limits.
    from road_recovery import recover

    for road in roads:
        terrain, nodes = recover(site, road.ZONE, road.RECEIPT)
        fit({"source": road.ZONE.source, "terrain": terrain}, recovered=True)
        meta["coarse"].extend(merge_ground(site, nodes, grades, water, cuts,
                                           recovered=set(map(tuple, nodes))))
    for key in sorted(changed):
        m = changed[key]
        m["edits"].sort()
        if len({e[0] for e in m["edits"]}) != len(m["edits"]):
            raise ValueError("overlapping entry edits")
        meta["blocks"].append(m)
    for source, nodes in ground:
        if source not in meta["recipes"]:
            raise ValueError("grade missing its surface " + source)
        meta["coarse"].extend(merge_ground(site, nodes, grades, water, cuts, bank=source == pitch_bank.SOURCE))
    meta["coarse"].sort()
    from entrance_walls import wall_plan

    walls = wall_plan(site.capture, wall_sets)
    if walls:
        meta["walls"] = walls
    spec["entries"] = meta
    return bytes(packed)


def assemble_entries(header, capture):
    import arena_road
    import huijing_west
    import ring_road_east
    import ring_road_mid
    import yuquan_road
    import east_service
    import admin_bed
    import xiyuan_bed
    import admin_drive
    import garden_walk
    import library_steps
    import pavement
    import qilin_portal
    import qilin_stripes
    import qilin_verge
    import runhua_kerb
    import ruyuan_road
    import sidewalk_beds
    import southwest
    from admin_steps import administration
    from hall_five import west_court
    from historic_steps import entrances
    from ningyin_bridge import crossing
    from ningyin_rail import rail_contacts
    from zhiyuan_steps import entrance as zhiyuan
    from zhiyuan_glass import glass_contacts

    site = Passage(capture)
    if header["geometry"] != site.meta["geometry"] or header["contact"] != site.meta["contact"]:
        raise ValueError("arrival capture baseline changed")
    skirts = []
    course = garden_walk.fit(site, header["relief"]["fans"], skirts)
    lanes, shoulder = admin_drive.fit(site)
    library, library_grade = library_steps.fit(site)
    admin_bed.verify(site, header["relief"]["fans"])
    xiyuan_bed.verify(site, header["relief"]["fans"])
    columns = []
    deck, poyang = poyang_deck.fit(site, columns)
    slabs, southwest_grade = southwest.fit(site, header["relief"]["fans"])
    west_terrace, west_grade, west_edge = ruyuan_road.fit(site, header["relief"]["fans"])
    header["relief"]["ruyuanEdge"] = west_edge
    return bind(
        header,
        site,
        [west_court(site), *entrances(capture), administration(site),
         teaching_court.east_court(site, header["relief"]["fans"]), yanshan_porch.entrance(site),
         lecture_steps.lecture_halls(site), lecture_steps.east_terrace(site), crossing(site),
         *yuquan_approach.crossing(site), zhiyuan(site), poyang, yanshan_cap.entrance(site)],
        [
            (garden_walk.SOURCE, course + lanes, skirts),
            (library_steps.SOURCE, library, []),
            (poyang_deck.SOURCE, deck, columns),
            (qilin_portal.SOURCE, qilin_portal.fit(site), []),
            (qilin_stripes.SOURCE, qilin_stripes.fit(site), []),
            (southwest.SOURCE, slabs, []),
            (qilin_verge.SOURCE, runhua_kerb.extend(site, qilin_verge.fit(site)), []),
            (pavement.SOURCE, pavement.fit(site, header["relief"]["fans"]), []),
            (sidewalk_beds.SOURCE, sidewalk_beds.fit(site), []),
            (ruyuan_road.SOURCE, west_terrace, []),
            # Its signed triangles are already in the shared soil fan.
            (pitch_bank.SOURCE, [], []),
        ],
        [(southwest.SOURCE, southwest_grade), (qilin_portal.SOURCE, qilin_portal.grid(site)),
         (ruyuan_road.SOURCE, west_grade),
         (garden_walk.SOURCE, shoulder), (library_steps.SOURCE, library_grade),
         (pitch_bank.SOURCE, pitch_bank.coarse(site, header["relief"]["fans"]))],
        roads=(arena_road, east_service, yuquan_road, ring_road_mid, ring_road_east, huijing_west),
    ) + rail_contacts(header, site) + glass_contacts(header, site)
