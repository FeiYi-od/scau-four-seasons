# SPDX-License-Identifier: MIT
"""Read signed, graded street meshes before and after an additive deck manifest."""
from hashlib import sha256
from pathlib import Path

import numpy as np
from fixed import Model, read, require
from grade_models import apply_grade, mounted_grades
from ground_voids import ENGINE, context
from paving_colour_edges import Finish, inside

# commons.py and road_join.py. Only these explicit course colours identify
# unregistered legacy roads in a Huashan road primitive. No dark-colour guess.
TAR = 0x202426
WALK = (0x72624F, 0x6A6252)


def srgb(linear):
    rgb = np.where(linear <= .0031308, linear * 12.92, 1.055 * linear ** (1 / 2.4) - .055)
    return np.rint(255 * rgb).clip(0, 255).astype("u1")


def decks(records, books, extra):
    """Union nodes, never replace hstrack's existing court with its street."""
    current, pending = {}, {}
    for book, target in [*((book, current) for book in books), (extra, pending)]:
        for asset, entry in book.items():
            require(asset in records and entry["sha256"] == records[asset]["sha256"],
                    "Stale deck asset " + asset)
            for part in entry["parts"]:
                key = asset, part["name"]
                require(key not in current and key not in pending, "Conflicting deck nodes")
                target[key] = part
    return current, pending


def mask(profile, faces, vertices, grade, slots=None):
    """Apply indexed vertex writes like surfaceDecks.ts and gradedParts.ts."""
    tags = np.zeros(vertices, dtype="u1")
    if profile is None:
        return tags
    require(profile["vertices"] == vertices and profile["faces"] == len(faces), "Stale deck primitive")
    for run in profile["runs"]:
        require(len(run) in (3, 5) and all(type(k) == int for k in run), "Invalid deck entry")
        i, n, kind = run[:3]
        stride, count = run[3:] if len(run) == 5 else (0, 1)
        require(1 <= kind <= 8 and i >= 0 and n > 0 and count > 0 and stride >= 0
                and (count == 1 or stride >= n) and i + (count - 1) * stride + n <= len(faces),
                "Invalid deck run")
        for j in range(count):
            start = i + stride * j
            if slots is not None:
                require(not slots[start:start + n].any(), "Overlapping deck face runs")
                slots[start:start + n] = kind
            tags[faces[start:start + n]] = kind
    if grade and "asphalt" in grade:
        ids = np.asarray(grade["asphalt"])
        require(ids.ndim == 1 and ids.dtype.kind in "iu" and (ids >= 0).all()
                and (ids < vertices).all() and not tags[ids].any(), "Stale graded deck")
        tags[ids] = 7
    return tags


def primitive(part, existing, extra, grade, legacy, box):
    model, name = part.resource, part.node["name"]
    digest = model.row["sha256"]
    profile = existing or extra
    require(not part.repeated and not part.order and len(model.row["origins"]) == 1
            and part.albedo is None and part.material.get("alphaMode", "OPAQUE") == "OPAQUE"
            and "indices" in part.prim and (not profile or profile["material"] == part.material["name"]),
            "Changed road material " + name)
    if grade:
        apply_grade(part, grade, digest)
    faces, vertices = part.index, len(part.local)
    slots = np.zeros(len(faces), dtype="u1")
    before = mask(existing, faces, vertices, grade, slots)
    after = mask(extra, faces, vertices, grade, slots) if extra else before
    p = part.positions()[faces]
    n = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
    keep = inside(p, box) & (n[:, 1] > .68 * np.linalg.norm(n, axis=1))
    colours = part.attrib("COLOR_0")[:, :3] if "COLOR_0" in part.prim["attributes"] else np.ones((vertices, 3))
    base = part.material.get("pbrMetallicRoughness", {}).get("baseColorFactor", [1, 1, 1, 1])
    linear = colours * np.asarray(base[:3])
    require(np.isfinite(linear).all() and (linear >= 0).all() and (linear <= 1).all(), "Invalid linear paint")
    packed = np.rint(linear * 255).astype("i4") @ [65536, 256, 1]
    # streetDecks.ts accepts the complete index run, or a graded
    # commons face with three marked vertices. New signed runs cannot
    # leak across vertices onto an unregistered neighbouring face.
    a = (before[faces] == 7).all(1)
    b = slots == 7 if extra else a
    asphalt = keep & (b | (legacy & (packed[faces] == TAR).all(1)))
    paving = keep & legacy & np.isin(packed[faces], WALK).all(1) & ~asphalt

    def source(i):
        return dict(asset=model.key, node=name, face=i, source=part.source(i), sha256=digest,
                    material=part.material["name"], linear=linear[faces[i]].round(8).tolist(),
                    deck=before[faces[i]].tolist(), proposedDeck=after[faces[i]].tolist())

    def gradient(i, side, t):
        x, y = linear[faces[i, [side, (side + 1) % 3]]]
        return [bytes(c).hex() for c in srgb(x + np.asarray(t)[:, None] * (y - x))]

    for category, active in (("asphalt", asphalt), ("paving", paving)):
        ids = np.flatnonzero(active)
        if not len(ids):
            continue
        # A gradient remains a gradient. Never use its first corner or a
        # mean colour as evidence for the two ends of a shared edge.
        rgb = srgb(linear[faces[ids, 0]]).astype("i4") @ [65536, 256, 1]
        mixed = np.any(linear[faces[ids]] != linear[faces[ids, :1]], axis=(1, 2))
        rgb[mixed] = -1
        labels = np.column_stack((rgb, 7 * a[ids], 7 * b[ids]))
        for label in np.unique(labels, axis=0):
            use = ids[(labels == label).all(1)]
            colour, old, new = map(int, label)
            yield Finish("glb", category, f"{colour:06x}" if colour >= 0 else "", p[use], use, source,
                         np.zeros(len(use), bool), (old, new), gradient if colour < 0 else None)


def retained(model, objects, ref):
    """Identify an author's own ground maps by signed draw spans and actual
    embedded base colour textures. No filename or colour alone qualifies."""
    lookup = {p.node["name"]: p for p in model.parts() if p.albedo is not None}
    for obj in objects:
        if obj["role"] != "ground":
            continue
        for draw in obj.get("draw", []):
            part = lookup.get(draw["node"])
            if not part:
                continue
            require(0 <= draw["firstFace"] < draw["firstFace"] + draw["faces"] <= len(part.index),
                    "Stale texture attribution")
            image = model.g["textures"][part.albedo]["source"]
            view = model.g["bufferViews"][model.g["images"][image]["bufferView"]]
            start, size = view.get("byteOffset", 0), view["byteLength"]
            payload = model.buffer[start:start + size]
            require(len(payload) == size > 0, "Missing authored texture")
            yield dict(asset=model.key, sha256=model.row["sha256"], node=draw["node"], owner=ref["owner"],
                       drawing=ref["digest"], source=obj["id"], recipe=obj["source"], revision=obj["sha256"],
                       material=part.material["name"], texture=sha256(payload).hexdigest(),
                       firstFace=draw["firstFace"], faces=draw["faces"])


def installed(mesh, fixed, extra, box, root=ENGINE):
    from street_decks import PRESERVE, archive

    assets = read(fixed)
    context(mesh, root, assets)
    require(all(assets.get(k, mesh.meta["authoringWorld"]) == mesh.meta["authoringWorld"]
                for k in ("authoringWorld", "world")), "Wrong fixed-model world")
    records = {row["asset"]: row for row in assets["files"]}
    require(len(records) == len(assets["files"]), "Duplicate fixed model")
    adapters = root / "src/adapters"
    book = extra if extra is not None else adapters / "streetDecks.json"
    selected = read(book) if extra is not None or book.exists() else {}
    books = [read(adapters / name) for name in ("surfaceDecks.json", "commonsDecks.json")]
    old, new = decks(records, books, selected)
    roads = {key for key, p in {**old, **new}.items() if any(run[2] == 7 for run in p["runs"])}
    require(new.keys() <= roads, "Expected a street deck increment")
    used, result, counts, authored = set(), [], [], []
    hs = read(root / "content/packs/campus.hsroads.json")["models"]
    folder = root / "content/authoring/huashan"
    sites = {s["asset"]: s for s in read(folder / "index.json")["sites"]}
    grades = mounted_grades(mesh.meta["layers"], root)
    for asset in sorted(set(hs) | {node[0] for node in roads}):
        require(asset in records and (asset not in hs or hs[asset] == records[asset]["path"]),
                "Wrong street model " + asset)
        model = Model(records[asset], root)
        if asset in hs and asset in PRESERVE:
            ref = sites[asset]
            objects = archive(folder, ref, records[asset]["sha256"])
            authored.extend(retained(model, objects, ref))
        for part in model.parts():
            name = part.node["name"]
            key = asset, name
            legacy = asset in hs and name in (asset + "-road_mesh-0", "hsyard-east-mesh")
            if not legacy and key not in roads:
                continue
            require(key not in used and (not legacy or part.material["name"] == "Huashan"),
                    "Ambiguous road source " + name)
            used.add(key)
            grade = grades.get(asset, {}).get(name)
            for batch in primitive(part, old.get(key), new.get(key), grade, legacy, box):
                result.append(batch)
                p = batch.xyz
                area = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])[:, 1].sum() / 2
                item = dict(asset=asset, node=name, kind=batch.kind, rgb=batch.rgb or "gradient",
                            deck=list(batch.deck), faces=len(batch.faces), area=round(float(area), 7))
                if batch.kind == "asphalt" and batch.deck[1] == 7:
                    # Retain positive witnesses too. Uniform pairs disappear
                    # from the colour jump list when registrations converge.
                    ids = batch.faces
                    cuts = np.r_[0, 1 + np.flatnonzero(np.diff(ids) != 1), len(ids)]
                    item.update(sha256=records[asset]["sha256"], material=part.material["name"],
                                registered=[[int(ids[i]), int(j - i)] for i, j in zip(cuts, cuts[1:])])
                counts.append(item)
    require(roads <= used, "Missing signed street primitive")
    return result, dict(fixed=sha256(Path(fixed).read_bytes()).hexdigest(), tops=counts, authored=authored,
                        commons=sha256((adapters / "commonsDecks.json").read_bytes()).hexdigest(),
                        surface=sha256((adapters / "surfaceDecks.json").read_bytes()).hexdigest(),
                        decks=sha256(Path(book).read_bytes()).hexdigest() if selected else None)
