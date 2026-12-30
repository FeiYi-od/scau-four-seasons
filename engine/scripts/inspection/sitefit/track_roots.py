# SPDX-License-Identifier: MIT
"""Clip the Huashan 4 slope's new grass roots against the actual track bend.

From engine/ after rebuilding the terrain, run this file to check the baked
stencil. Pass --packet to verify a staged build or --out to export a new file.
"""

import argparse
import runpy
from pathlib import Path

import numpy as np
import shapely as sh
from fixed import Model, read
from parcel_grades import digest, encode
from path_roots import APRON, pavement_stencil
from roster import check, unpack

OUT = Path("src/view/botany/trackRoots.json")
TRACK = "900424b9b87bf1182069cb03d914920354ba15f86b0f21c92a8d93795e940539"
SLOPE = "3e97f70076ca062b520b70cb2ae78757e18c72336e2227fd12288bb302d29d3c"
VERGE = "c2e9f5bdc89e645ca8436b073906f27168db06fac80816e23e38681ee4860b13"
BANK = "f9d6919e0576f8e53b40fe0b55846e724b6cff7c57ce2f26e817afa6f0944477"


def slope(spec):
    # Exact source and installed fans of huashan_slope.fit_slope, excluding
    # the older pool #35, native extensions and the independent neighbouring fan.
    verge = [g for g in spec["graded"] if g["part"] == "hsporch-verge-0"]
    check(
        len(verge) == 1 and digest(encode(dict(sorted(verge[0].items())))) == VERGE,
        "Unverified Huashan slope revision",
    )
    signed, panels = [], [[], []]
    for page, chunk, fragment, n, _, _, _, seams in spec["fans"]:
        if page == "2950f329a51f6197" and chunk == 12:
            frame, origin, patch = (4613, 554), (-1428, 1, -216), seams[:84]
        elif page == "63a978b7546dacd5" and chunk == 1:
            frame, origin, patch = (267, 360), (-1400, -7, -216), seams
        elif page == "63a978b7546dacd5" and chunk == 5:
            frame, origin = (1897, 1182), (-1368, -4, -216)
            patch = [s for s in seams if 18 <= s[0] <= 630 and s[0] != 35]
        elif page == "63a978b7546dacd5" and chunk == 14:
            frame, origin = (5964, 4841), (-1320, -2, -217)
            patch = [s for s in seams if 279 <= s[0] <= 287]
        else:
            continue
        check((fragment, n) == frame, "Stale slope frame")
        signed.extend([chunk, *s] for s in patch)
        for face, old, _ in patch:
            west = chunk in (1, 12) or (
                chunk == 5 and face in (44, 46, 49, 51, 60, 61, 63, 64, 65, 66, 68)
            )
            panels[int(west)].append(np.reshape(old, (3, 3)) * 0.001 + origin)
    check(
        len(signed) == 286 and digest(encode(sorted(signed))) == SLOPE, "Changed slope"
    )
    return [
        sh.union_all(sh.polygons(np.asarray(p)[:, :, ::2]), grid_size=0.001)
        for p in panels
    ]


def bank(spec):
    # Check both native chunks, including the older pool side. Only use
    # the new entries at the end of the latter for the west track margin.
    rows = sorted(
        r for r in spec["fans"] if r[0] == "2950f329a51f6197" and r[1] in (11, 12)
    )
    check(digest(encode(rows)) == BANK, "Changed west track bank")
    tri = np.vstack(
        [
            np.reshape([s[1] for s in seams], (-1, 3, 3)) * 0.001 + origin
            for seams, origin in (
                (rows[0][7], (-1423, -6, -248)),
                (rows[1][7][84:], (-1428, 1, -216)),
            )
        ]
    )
    return sh.union_all(sh.polygons(tri[:, :, ::2]), grid_size=0.001)


def build(spec):
    east, west = slope(spec)
    pack = read(Path("content/packs/campus.hsroads.json"))
    index = read(Path("content/authoring/huashan/index.json"))
    asset, site = "hstrack", "huashan-track"
    (source,) = [s for s in index["sites"] if s["asset"] == asset]
    (owner,) = [e for e in pack["entities"] if e["id"] == source["owner"]]
    check(
        source["glbSHA256"] == TRACK
        and source["id"] == site
        and owner["view"] == {"kind": "model", "asset": asset}
        and owner["p"] == [0, 0, 0],
        "Moved Huashan track",
    )
    model = Model(
        {
            "asset": asset,
            "path": pack["models"][asset],
            "origins": [owner["p"]],
            "bytes": 316569,
            "rawBytes": 1331568,
            "sha256": TRACK,
        }
    )
    (part,) = [p for p in model.parts() if p.node["name"] == "hstrack-track-0"]
    check(not part.repeated, "Instanced track")
    original = bend(part, east, (49, 83), (302, 368), 388.4844)
    extension = bend(part, west, (29, 51), (256, 304), 236.6283)
    path = bend(part, bank(spec), (16, 26), (232, 252), 57.796329)
    return dict(
        asset=asset,
        site=site,
        sha256=TRACK,
        inset=APRON,
        **original,
        west=extension,
        bank=path,
    )


def bend(part, area, red, green, expected):
    faces = part.positions()[part.index]
    a, b, c = faces.transpose(1, 0, 2)
    top = np.cross(b - a, c - a)[:, 1] > 1.0e-5
    colour = np.rint(part.attrib("COLOR_0")[part.index, :3] * 255).astype(int)
    polygons = sh.polygons(faces[:, :, ::2])
    hit = top & sh.intersects(polygons, area)
    # Red rubber and green margin only. Leave paint, infield, courts and
    # every other bend out of the stencil, even when the same GLB owns them.
    strips = []
    for rgb, start, end, y in [
        ((108, 17, 17), *red, -6.29),
        ((18, 47, 29), *green, -6.30),
    ]:
        ids = np.flatnonzero(hit & (colour == rgb).all(axis=(1, 2)))
        check(
            np.array_equal(ids, np.arange(start, end))
            and np.max(np.abs(faces[ids, :, 1] - y)) < 1.0e-5,
            "Changed track margin",
        )
        strips.extend(polygons[ids])
    clip = sh.intersection(area, sh.union_all(strips, grid_size=0.001), grid_size=0.001)
    check(
        clip.geom_type == "Polygon" and abs(clip.area - expected) < 0.0001,
        "Changed bend footprint",
    )
    pieces = sh.get_parts(sh.constrained_delaunay_triangles(sh.normalize(clip)))
    p = np.zeros((len(pieces), 3, 3))
    p[:, :, ::2] = sh.get_coordinates(pieces).reshape(-1, 4, 2)[:, :3]
    _, stencil = pavement_stencil(p)
    return stencil


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--packet", type=Path, default=Path("public/campus/relief.bin.gz")
    )
    parser.add_argument("--out", type=Path)
    args = parser.parse_args()
    header, data = unpack(args.packet)
    spec = header["relief"]
    if "fanTape" in header:
        codec = Path(__file__).resolve().parents[4] / "tools/terrain_survey/fan_tape.py"
        spec = runpy.run_path(str(codec))["fan_spec"](header, data)
    payload = encode(build(spec)) + b"\n"
    if args.out:
        with args.out.open("xb") as file:
            file.write(payload)
    check((args.out or OUT).read_bytes() == payload, "Stale track roots")
