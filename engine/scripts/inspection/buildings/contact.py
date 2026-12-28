# SPDX-License-Identifier: GPL-3.0-only
"""Build contact pages from the selected source parts, not a lot-sized box."""
from collections import defaultdict

import numpy as np

from surface import contact_pages
from .legacy_steps import entrance_accessories
from .legacy_facades import facade
from .legacy_equipment import equipment
from .landing import installed
from inspection.districts.seams import decode
from .source import digest, require


def retire(survey, spec, asset):
    parcel = spec["parcel"]
    host = "campus.plot."+parcel
    a, b = (survey.owners.claims(host, key) for key in ("mesh", "contact"))
    c, d = entrance_accessories(survey, parcel)
    expected = [len(a), len(b), len(c), len(d)]
    require(expected == spec["prior"], f"{host}: changed host or doorway assignments {expected}")
    faces, contacts = np.union1d(a, c), np.union1d(b, d)
    seal = digest(faces.astype("<u4").tobytes()+contacts.astype("<u4").tobytes())
    require(seal == spec["withdraw"], f"{host}: review superseded source faces {seal}")
    extra_mesh, extra_contact = facade(survey, spec)
    if len(extra_mesh):
        faces, contacts = np.union1d(faces, extra_mesh), np.union1d(contacts, extra_contact)
    details = equipment(survey, spec)
    require(not np.intersect1d(details, faces).size, "Service equipment already claimed")
    faces = np.union1d(faces, details)
    trees = spec.get("trees", [])
    row = survey.mount(parcel, spec["site"], asset, faces, contacts, {}, trees)
    if trees:
        row["retainRootSplits"] = True
        if "inheritTrees" in spec:
            row["inheritTrees"] = spec["inheritTrees"]
    # A smaller replacement may drop several storeys. Use the geometry of
    # every withdrawn support, not the new roof or an inventory floor count.
    arch, data = installed("campus/architecture.bin.gz")
    owners = dict(arch["elevation"]["owners"])
    old_ids = survey.owners.owned[host]
    supports = set(arch["supports"])
    before, offset = [], 0
    for i, j, kind, n, *_ in arch["pages"]:
        if owners.get(kind) in old_ids and kind in supports:
            before.append(decode(data[offset:offset+n*18], n, i, j))
        offset += n*18
    prior = dict(replaced=len(faces), replacedContacts=len(contacts), signature=seal)
    if before:
        points = np.concatenate(before).reshape(-1, 3)
        prior["bounds"] = np.round([points.min(0), points.max(0)], 2).tolist()
    return row, prior


def select(model, item, kind=None):
    cfg = model.spec["contacts"]
    if item.finish == "edge":
        return
    kind = kind or next((k for k, keys in cfg.items() if item.key in keys), None)
    if item.finish:
        kind = "apron"
    if not kind:
        return
    t = item.triangles
    n = np.cross(t[:, 1]-t[:, 0], t[:, 2]-t[:, 0])
    length = np.linalg.norm(n, axis=1)
    top = n[:, 1] >= .58*length
    if kind in ("steps", "apron", "walk", "roof"):
        # Keep actual inclined roofs. Do not add walkable levels to the tops
        # of window frames or capitals. Tiny roof ribs stay decorative.
        take = top & (length > (.015 if kind == "roof" else .0001))
        model.contact(kind, t[take])
    if kind in ("wall", "steps", "walk", "rail", "parapet"):
        # Faces smaller than the centimetre lattice are visual dressing.
        # Keep railings when specifically identified, even if slender.
        threshold = {"wall": .025, "rail": .002}.get(kind, .0002)
        take = length >= threshold
        if kind in ("steps", "walk"):
            take &= ~top
        if kind == "parapet":
            take &= abs(n[:, 1]) < .45*length
        model.contact("shell", t[take])


def contacts(model, header, chunks):
    groups = defaultdict(list)
    for kind, rows in model.contacts.items():
        for t in rows:
            if len(t):
                groups[kind].append(t)
    required = {"shell", "roof"}
    if model.spec["contacts"].get("steps"):
        required.add("steps")
    require(required <= set(groups), "Incomplete walkable shell")
    # Do not emit a double-sided collision face twice. Resolve ownership
    # between a horizontal stair and a wall in favour of the named stair.
    taken = set()
    sizes = {}
    for group in sorted(groups, key=lambda g: (g == "shell", g)):
        t = np.concatenate(groups[group])
        cm = np.rint(t*100).astype("<i4")
        n = np.cross(cm[:, 1]-cm[:, 0], cm[:, 2]-cm[:, 0])
        live = np.flatnonzero(np.any(n != 0, axis=1))
        if group != "shell":
            live = live[n[live, 1] > 0]
        keep = []
        for i in live:
            face = tuple(sorted(map(tuple, cm[i].tolist())))
            if face not in taken:
                taken.add(face)
                keep.append(i)
        require(keep, "Empty physical page "+group)
        key = "buildings-"+model.asset+"-"+group
        count = 0
        for row, data in contact_pages("wall" if group == "shell" else "floor", t[keep]):
            row[2] = key
            header["pages"].append(row)
            chunks.append(data)
            count += row[3]
        require(count == len(keep), "Wall or ground lost during quantization")
        if group != "shell":
            header["supports"].append(key)
        header["materials"][key] = "stone"
        sizes[group] = count
    return sizes
