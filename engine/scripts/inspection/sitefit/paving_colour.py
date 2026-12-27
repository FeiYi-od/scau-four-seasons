# SPDX-License-Identifier: MIT
"""Measure different *source* colours across opposed road edges in metres.

  python3 -B scripts/inspection/sitefit/paving_colour.py SCENE seams.json \
      [--palette colours.json] [--box X0 Z0 X1 Z1] [--fixed fixed.json] [--decks streetDecks.json]

Use capture.ts --authoring --courses. Use an RGB6 map or a kit, applied
after identifying the actual material tags. This is a source comparison,
not a prediction of final shaded pixels. close and distant retain the WSP
draw masks. Optional joined checks mounted GLB seams at full detail only.
No visibility claim under decals, overlying roofs or overlapping pavement.

Each group measures projected length once per matched half-edge pair.
shared = common XYZ; fitted / near are diagnostics within 1 / 10 mm;
step and separate are vertically disjoint on the common XZ profile.
delta is the strongest endpoint channel change on an 8-bit sRGB scale.
Sites retain every same-material transition except separate layers. Use
--all for all cross-material / stacked witnesses. Broad shoulders and
intentional paving bands are not automatic recolour recommendations.
"""
import argparse
import json
import re
from pathlib import Path

import numpy as np
from overlap_faces import PAD, PAINT, ROAD, SWATCHES, WALK
from paving_colour_edges import EPS, FIT, NEAR, PROFILE, STEP, Finish, inside, match, sample
from retreat import visibility
from void_faces import BATCH, SCALE, Mesh, lattice, read

# groundPaint.ts / returnCourses.ts, plus the street_ground.py granite.
# Concrete can be a wide apron OR a road edge. Use the actual neighbour.
KINDS = {
    **dict.fromkeys(SWATCHES[ROAD], "asphalt"),
    **dict.fromkeys((*SWATCHES[WALK], *SWATCHES[PAD], 0xB3AB9200, 0xAEACA300), "paving"),
    **dict.fromkeys((0x99B76104, 0x637F4207), "turf"),
    **dict.fromkeys(SWATCHES[PAINT], "stripe"),
    **dict.fromkeys(range(0xAEAA9964, 0xAEAA9968), "blend"),
}


def colours(mapping):
    # A material kit describes intent. Keep the four walk colours distinct;
    # only asphalt has an explicit target tone.
    if (isinstance(mapping, dict) and "streets" not in mapping
            and mapping.get("schema") == 1 and mapping.get("units") == "m"
            and mapping.get("up") == "+Y" and isinstance(mapping.get("finishes"), list)):
        return {}  # Pre-street-kit source inventory. No target inferred.
    if isinstance(mapping, dict) and "streets" in mapping:
        street = mapping["streets"]
        asphalt = street.get("asphalt", {}) if isinstance(street, dict) else {}
        keys = [asphalt.get("survey"), *asphalt.get("aliases", [])]
        if (asphalt.get("kind") != 5 or asphalt.get("deck", 7) != 7 or sorted(str(k) for k in keys) !=
                sorted(f"{key >> 8:06x}" for key in SWATCHES[ROAD])):
            raise ValueError("Stale asphalt survey")
        mapping = dict.fromkeys(keys, asphalt.get("tone"))
    if not isinstance(mapping, dict) or not all(
        isinstance(v, str) and re.fullmatch(r"[0-9a-fA-F]{6}", v)
        for pair in mapping.items() for v in pair
    ):
        raise ValueError("Expected an RGB6 to RGB6 map")
    result = {k.lower(): v.lower() for k, v in mapping.items()}
    if len(result) != len(mapping):
        raise ValueError("Ambiguous palette")
    return result


# Preserve the original kind tags. The two transitions below are measured
# paving-to-edging and paving-to-soil faces. They are not signed asphalt.
# Match the whole triangle, irrespective of the exporter's first vertex.
EDGE_PROFILES = {
    frozenset((0xB3AB9200, 0x807C7158)): "stone-border",
    frozenset((0xB5AD9900, 0x97A95B04)): "concrete-verge",
}


def edge_profiles(ids, corners, mesh, far, source, distant):
    """Follow the actual clipped edge in WSP's normalised sRGB bytes."""
    by_profile = {}
    for face in ids:
        inks = corners[face]
        name = EDGE_PROFILES.get(frozenset(map(int, inks)))
        if not name:
            raise ValueError(f"Mixed top colours need an explicit edge profile: {source(face)} "
                             f"{[f'{c:08x}' for c in inks]}")
        by_profile.setdefault(name, []).append(face)

    def line(face, side, t):
        pair = corners[face, [side, (side + 1) % 3]]
        x, y = ((pair[:, None] >> [24, 16, 8]) & 255).astype(float)
        rgb = np.rint(x + np.asarray(t)[:, None] * (y - x)).clip(0, 255).astype("u1")
        return [bytes(c).hex() for c in rgb]

    def address(face):
        return dict(source(face), cornerInks=[f"{c:08x}" for c in corners[face]])

    batches, counts = [], {}
    for name, group in sorted(by_profile.items()):
        rows = np.asarray(group)
        p = lattice(mesh.v["p"][rows]).astype(float) / SCALE
        batches.append(Finish("wsp", "transition", "", p, rows, address, far[rows], gradient=line))
        counts[name] = dict(near=len(rows), far=int(far[rows].sum()) if distant else None)
    return batches, counts


def wsp(mesh, box):
    folder = mesh.folder
    # Old capture.ts --authoring stores the near draw without ordinals.
    # Mesh has already rejected mixed, incomplete or pre-fan inventories.
    order = None
    if (folder / "masks.json").is_file():
        order = np.memmap(folder / "ordinals.u32", mode="r", dtype="<u4")
        near, far = visibility(mesh.rows, order, read(folder / "masks.json"))
    else:
        near, far = np.ones(len(mesh.v), bool), np.zeros(len(mesh.v), bool)
    corners = np.memmap(folder / "corners.bin", mode="r", dtype=">u4")
    if len(corners) != 3 * len(mesh.v):
        raise ValueError("Incomplete --authoring corner stream")
    near[mesh.backdrop] = False
    corners = corners.reshape(-1, 3)
    inks = mesh.v["ink"].view(">u4").ravel()

    def source(face):
        return dict(mesh.source(face), ordinal=int(order[face]) if order is not None else None)

    keep = []
    for start in range(0, len(inks), BATCH):
        active = near[start:start + BATCH]
        code = inks[start:start + BATCH]
        if not np.array_equal(corners[start:start + BATCH, 0], code):
            raise ValueError("Mismatched WSP corner stream")
        # A shared edge may start on the unpainted side. Check all three
        # corners of mixed faces, without expanding every uniform triangle.
        tri = corners[start:start + BATCH]
        known = np.isin(code, list(KINDS))
        other = np.flatnonzero(~known & ((tri[:, 1] != code) | (tri[:, 2] != code)))
        known[other] = np.isin(tri[other, 1:], list(KINDS)).any(axis=1)
        ix = start + np.flatnonzero(active & known)
        p = lattice(mesh.v["p"][ix]).astype(float) / SCALE
        normal = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
        keep.append(ix[inside(p, box) & (normal[:, 1] > .68 * np.linalg.norm(normal, axis=1))])
    ids = np.concatenate(keep)
    mixed = np.any(corners[ids] != inks[ids, None], axis=1)
    # Planted weights are already decoded as a single finish below.
    profile = mixed & ~np.isin(inks[ids], list(range(0xAEAA9964, 0xAEAA9968)))
    batches, transitions = edge_profiles(ids[profile], corners, mesh, far, source, order is not None)
    ids = ids[~profile]
    tops = {}
    for key, kind in KINDS.items():
        rows = ids[inks[ids] == key]
        if not len(rows):
            continue
        if kind == "blend":
            if not np.isin(corners[rows], list(range(0xAEAA9964, 0xAEAA9968))).all():
                raise ValueError("Invalid planted corner weights")
        tops[f"{key:08x}"] = dict(kind=kind, near=len(rows), far=int(far[rows].sum()) if order is not None else None)
        if kind not in ("stripe", "blend"):
            p = lattice(mesh.v["p"][rows]).astype(float) / SCALE
            batches.append(Finish("wsp", kind, f"{key >> 8:06x}", p, rows, source, far[rows]))
    return batches, tops, transitions


def category(a, b):
    if a.kind == b.kind:
        return a.kind
    if "turf" in (a.kind, b.kind):
        return "turf-edge"
    return "road-edge"


def contrast(col):
    return max(abs(i - j) for i, j in zip(*map(bytes.fromhex, col), strict=True))


def ends(batch, ref, t, mapping, tone):
    rgb = ([batch.rgb] * 2 if not batch.gradient else batch.gradient(int(ref[1]), int(ref[2]), t))
    if batch.kind == "transition":
        return rgb, rgb
    if batch.layer == "glb" and tone:
        # Kit membership is signed per primitive. The authoring colour
        # alone cannot promote an unlisted patch, ramp or private bridge.
        return rgb, [tone] * 2 if batch.deck[1] == 7 else rgb
    return rgb, [mapping.get(c, c) for c in rgb]


def totals(groups):
    """Like-for-like only. Keep approximate neighbours out of the exact sum."""
    by = {}
    for row in groups:
        kind, profile = row["kind"], row["profile"]
        if kind not in ("asphalt", "paving", "turf") or profile not in PROFILE[:3]:
            continue
        entry = by.setdefault(kind, {}).setdefault(profile, dict(rgbMetres=0., mappedRgbMetres=0.,
                                                                deckMetres=0., proposedDeckMetres=0.))
        if row["delta"]:
            entry["rgbMetres"] += row["metres"]
        if row["mappedDelta"]:
            entry["mappedRgbMetres"] += row["metres"]
        if row["layers"] == ["glb", "glb"]:
            a, b = row["decks"]
            if a[0] != b[0]:
                entry["deckMetres"] += row["metres"]
            if a[1] != b[1]:
                entry["proposedDeckMetres"] += row["metres"]
    for levels in by.values():
        for row in levels.values():
            for k, val in row.items():
                row[k] = round(val, 7)
    return by


def report(batches, far, mapping, box, detail, *, joined=False, tone=None):
    coords, info = [], []
    for number, batch in enumerate(batches):
        ix, side = batch.rim(far)
        if len(ix):
            coords.append(batch.xyz[ix[:, None], (side[:, None] + [0, 1]) % 3])
            info.append(np.column_stack((np.full(len(ix), number), batch.faces[ix], side)))
    if not info:
        return {"groups": [], "sites": [], "changes": {}}
    edges, refs = np.concatenate(coords), np.concatenate(info)
    summary, sites = {}, []
    pairs = list(match(edges, box))
    for start in range(0, len(pairs), BATCH):
        sub = pairs[start:start + BATCH]
        a, b, u, v = map(np.asarray, zip(*sub, strict=True))
        x, y = sample(edges[a], u), sample(edges[b], v)
        across = np.linalg.norm((x - y)[:, :, ::2], axis=2).max(1)
        rise = np.abs((x - y)[:, :, 1]).max(1)
        lengths = np.linalg.norm(((x + y)[:, 1, ::2] - (x + y)[:, 0, ::2]) / 2, axis=1)
        levels = np.searchsorted(np.array([0, FIT, NEAR, STEP]) + EPS, np.maximum(across, rise))
        for j in range(len(sub)):
            m, n = refs[a[j]], refs[b[j]]
            l, r = batches[m[0]], batches[n[0]]
            if joined and l.layer == r.layer == "wsp":
                continue
            if l.rgb and l.rgb == r.rgb and l.deck == r.deck:
                continue
            left, target_l = ends(l, m, u[j], mapping, tone)
            right, target_r = ends(r, n, v[j], mapping, tone)
            raw = max(zip(left, right), key=contrast)
            new = max(zip(target_l, target_r), key=contrast)
            if not contrast(raw) and not contrast(new) and l.deck == r.deck:
                continue
            kind = category(l, r)
            profile = PROFILE[levels[j]]
            key = kind, profile, l.layer, r.layer, raw, new, l.deck, r.deck
            row = summary.get(key)
            if row is None:
                row = summary[key] = dict(kind=kind, profile=profile, layers=[l.layer, r.layer],
                                          rgb=list(raw), mapped=list(new), delta=contrast(raw),
                                          mappedDelta=contrast(new), decks=[l.deck, r.deck],
                                          metres=0., segments=0, longest=None)
            metres = float(lengths[j])
            row["metres"] += metres
            row["segments"] += 1
            record = detail or (l.kind == r.kind and profile != "separate")
            if not record and row["longest"] and metres <= row["longest"]["metres"]:
                continue
            mid = (x[j] + y[j]).mean(0) / 2
            origins = [dict(batch.source(int(tri)), side=int(side), line=line.round(7).tolist())
                       for batch, (_, tri, side), line in ((l, m, x[j]), (r, n, y[j]))]
            if l.gradient or r.gradient:
                for origin, field in zip(origins, (left, right), strict=True):
                    origin["rgbEnds"] = field
            site = dict(metres=round(metres, 7), point=mid.round(7).tolist(),
                        horizontalMm=round(float(across[j]) * 1000, 4),
                        verticalMm=round(float(rise[j]) * 1000, 4), origins=origins)
            if row["longest"] is None or metres > row["longest"]["metres"]:
                row["longest"] = site
            if record:
                sites.append({k: row[k] for k in ("kind", "profile", "layers", "rgb", "mapped",
                                                  "delta", "mappedDelta", "decks")} | site)
    groups = []
    for key in sorted(summary):
        row = summary[key]
        row["metres"] = round(row["metres"], 7)
        groups.append(row)
    sites.sort(key=lambda s: (-s["metres"] * s["delta"], s["point"]))
    return {"groups": groups, "sites": sites, "changes": totals(groups)}


def scan(folder, palette=None, box=None, detail=False, *, fixed=None, decks=None, root=None):
    mapping = colours({} if palette is None else palette)
    if decks is not None and fixed is None:
        raise ValueError("Street deck input needs --fixed")
    mesh = Mesh(folder)
    meta = mesh.meta
    if box is not None:
        if (len(box) != 4 or not np.isfinite(box).all()
                or not all(meta["rect"][i] <= box[i] < box[i + 2] <= meta["rect"][i + 2] for i in (0, 1))):
            raise ValueError("Expected box within capture")
    batches, tops, transitions = wsp(mesh, box)
    contract = (palette or {}).get("streets", {}).get("asphalt", {}).get("id")
    data = dict(schema=1, streetId=contract, world=meta["authoringWorld"], geometry=meta["geometry"],
                source=meta.get("source"), rect=meta["rect"] if box is None else list(box),
                palette=mapping, wspTops=tops, wspTransitions=transitions, detail=detail,
                thresholdsMm=dict(fitted=FIT * 1000, near=NEAR * 1000, step=STEP * 1000))
    if fixed is not None:
        from paving_colour_glb import ENGINE, installed

        models, data["glb"] = installed(mesh, fixed, decks, box, root=Path(root) if root else ENGINE)
        tone = mapping["797b77"] if palette and "streets" in palette else None
        data["glb"]["streetTone"] = tone
        data["joined"] = report(batches + models, False, mapping, box, detail, joined=True, tone=tone)
    data["close"] = report(batches, False, mapping, box, detail)
    data["residency"] = "close-only"
    if (mesh.folder / "masks.json").exists():
        data["distant"] = report(batches, True, mapping, box, detail)
        data["residency"] = "courses"
    return data


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("folder", type=Path)
    cli.add_argument("output", type=Path)
    cli.add_argument("--palette", type=Path)
    cli.add_argument("--root", type=Path, help="engine for the mounted survey (including older revisions)")
    cli.add_argument("--fixed", type=Path, help="signed survey.ts fixed.json from the same complete scene")
    cli.add_argument("--decks", type=Path, help="signed node additions in place of the installed streetDecks")
    cli.add_argument("--box", nargs=4, type=float)
    cli.add_argument("--all", action="store_true", help="include every cross-material or stacked witness")
    cli.add_argument("--reference", type=Path, help="compare a previous paving_colour report")
    cli.add_argument("--strict", action="store_true", help="fail after saving confirmed regressions")
    args = cli.parse_args()
    if args.strict and not args.reference:
        cli.error("--strict requires --reference")
    if args.reference and args.reference.resolve() == args.output.resolve():
        cli.error("Keep the reference report")
    data = scan(args.folder, read(args.palette) if args.palette else None, args.box, args.all,
                fixed=args.fixed, decks=args.decks, root=args.root)
    if args.reference:
        from paving_colour_delta import against, finish
        data["comparison"] = against(args.reference, data)
    args.output.write_text(json.dumps(data, allow_nan=False, separators=(",", ":")) + "\n")
    print(data["world"][:12],
          *(f"{k} {len(data[k]['sites'])} sites" for k in ("close", "distant", "joined") if k in data))
    if args.reference:
        finish(data["comparison"], args.strict)


if __name__ == "__main__":
    main()
