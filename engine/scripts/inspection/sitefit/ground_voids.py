# SPDX-License-Identifier: MIT
"""Report enclosed gaps in the campus ground projection, not height steps.

From engine/, choose a fresh job directory and run serially:
  node --import tsx scripts/inspection/sitefit/capture.ts JOB/scene -1600 -1152 1600 832 8 --authoring
  node --import tsx scripts/inspection/sitefit/survey.ts JOB/fixed.json
  python3 -B scripts/inspection/sitefit/ground_voids.py JOB/scene JOB/fixed.json OUT.json

Use --reference OLD.json to flag newly exposed XZ, even on a shrinking
patch. Add --reject-added to fail AFTER saving any newly exposed sites.
A site's outline and area are its original WSP void. The open
polygons subtract solid cover, and point is a witness in the largest
remaining part at survey height. The source edges and their ordinals are
previews for author review, never instructions to fill a hole blindly.
"""

import argparse
import json
from collections import Counter
from hashlib import sha256
from pathlib import Path

import numpy as np
import shapely as sh

from fixed import require
from landscape_kit import HARD_INKS
from overlap_faces import planes
from overlap_ground import Ground
from void_cover import EYE, Occlusion, polygons, water_surface
from void_faces import BATCH, SCALE, Mesh, lattice, read

ENGINE = Path(__file__).resolve().parents[3]
FIVES = {"614119155", "693341426", "966503341", "205502450", "969710168"}


def coordinates(ring):
    return np.round(ring.coords, 8).tolist()


def loops(poly):
    return [coordinates(poly.exterior), *(coordinates(ring) for ring in poly.interiors)]


def signature(cell):
    normalized = json.dumps(loops(sh.normalize(cell)), separators=(",", ":"))
    return sha256(normalized.encode()).hexdigest()[:16]


def label(s):
    return "{page}/{chunk}/{face} @L{band} g{fragment} #{ink}".format(**s)


def backdrop(mesh, point):
    """The below-grade portion of groundBackdrop covers only one diagonal.
    No hit on its other side is a void, not an invented background height.
    """
    ids = mesh.backdrop
    if not len(ids):
        return []
    p = lattice(mesh.v["p"][ids]) / SCALE
    hit = sh.intersects(sh.polygons(p[:, :, ::2]), point)
    heights = planes(p[hit]) @ [point.x, point.y, 1]
    return [[label(mesh.source(i)), round(float(y), 6)] for i, y in zip(ids[hit], heights, strict=True)]


def context(tape, root, assets):
    meta = tape.meta
    atlas = read(root / "content/campus/atlas.json")
    ground = Ground(tape, root / "public/campus/navigation.bin.gz")
    require(
        meta["rect"] == ground_box(ground) and meta.get("projection"), "Capture the complete assembled map"
    )
    for key in ("contact", "geometry", "navigation"):
        require(atlas[key]["sha256"] == meta[key], "Mismatched survey " + key)
    require(atlas["layers"] == meta["layers"], "Stale installed layers")
    require(
        all(assets[k] == meta[k] for k in ("source", "geometry", "contact"))
        and assets["layers"] == [layer["path"] for layer in meta["layers"]],
        "Wrong fixed model survey",
    )
    return ground


class Places:
    def __init__(self, mesh, root, assets):
        self.plots = read(root / "content/campus/plots.json")
        self.blocks = sh.STRtree(
            [
                sh.union_all([sh.make_valid(sh.Polygon(q[0], q[1:])) for q in row["shape"]])
                for row in self.plots
            ]
        )
        self.fives = [i for i, row in enumerate(self.plots) if row["key"] in FIVES]
        self.buildings = sh.union_all(self.blocks.geometries)
        self.water = water_surface(read(root / "content/campus/hydrology.json"))
        self.anchors = assets["points"]
        self.points = sh.STRtree(sh.points([r["p"][::2] for r in self.anchors]))
        self.f = mesh.meta["frame"]
        self.wet = np.unpackbits(np.fromfile(mesh.folder / "water.u8", "u1"), bitorder="little")
        self.gaps = np.unpackbits(np.fromfile(mesh.folder / "gaps.u8", "u1"), bitorder="little")
        w, h = self.f["cols"], self.f["rows"]
        require(len(self.wet) >= w * h and len(self.gaps) >= (w - 1) * (h - 1), "Incomplete land masks")
        self.active = read(mesh.folder / "active.json")
        self.tri = np.memmap(mesh.folder / "active.bin", mode="r", dtype="<f4").reshape(-1, 3, 3)
        self.index = np.repeat(np.arange(len(self.active)), [r[1] for r in self.active])
        require(len(self.index) == len(self.tri), "Incomplete support capture")
        keys = np.array(["entry-" in r[2] for r in self.active])[self.index]
        self.entry_keys = self.index[keys]
        self.entries = sh.STRtree(sh.polygons(self.tri[keys, :, ::2]))

    def select(self, cells, ground, counts):
        """Exclude open map borders, basins and intentional building cuts.
        A multi-building cut with islands can have its centroid on a lane.
        Keep the mixed cases and subtract the actual masks in scan().
        """
        scope, _ = ground.describe(sh.get_coordinates(sh.point_on_surface(cells)))
        inner = sh.box(*ground_box(ground))
        keep = (scope != "outside") & sh.contains_properly(inner, cells)
        counts["outside"] = int(np.sum(~keep))
        cells = cells[keep]
        for name, cover in (("water", self.water), ("building", self.buildings)):
            covered = sh.area(sh.intersection(cells, cover)) >= sh.area(cells) * 0.5
            counts[name] = int(covered.sum())
            cells = cells[~covered]
        return cells

    def terrain(self, point):
        f = self.f
        local = (np.array([point.x, point.y]) - [f["x"], f["z"]]) / f["cell"]
        x, z = np.floor(local + 0.5).astype(int)
        i, j = np.floor(local).astype(int)
        return bool(self.wet[z * f["cols"] + x]), bool(self.gaps[j * (f["cols"] - 1) + i])

    def identify(self, poly):
        k = self.blocks.nearest(poly)
        building = self.plots[k]
        at = self.points.nearest(poly)
        i = self.entries.nearest(poly)
        result = {
            "building": [
                building["name"],
                building["key"],
                round(self.blocks.geometries[k].distance(poly), 3),
            ],
            "anchor": [self.anchors[at]["id"], round(self.points.geometries[at].distance(poly), 3)],
            "entry": [
                self.active[self.entry_keys[i]][2],
                round(self.entries.geometries[i].distance(poly), 3),
            ],
            "five": None,
        }
        if self.fives:
            j = min(self.fives, key=lambda k: self.blocks.geometries[k].distance(poly))
            distance = self.blocks.geometries[j].distance(poly)
            if distance < 45:
                result["five"] = [self.plots[j]["name"], round(distance, 3)]
        return result

    def annotate_contacts(self, sites):
        """A walkable crossing can hide a missing render triangle from the
        physics QA. Report that support without counting it as visual cover.
        """
        if not sites:
            return
        positions = np.array([item["point"] for item in sites])
        tree = sh.STRtree(sh.points(positions[:, ::2]))
        supported = np.flatnonzero(np.array([r[3] for r in self.active])[self.index])
        for site in sites:
            site["contacts"] = []
        for start in range(0, len(supported), BATCH):
            rows = supported[start : start + BATCH]
            p = self.tri[rows].astype(float)
            up = np.flatnonzero(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])[:, 1] > 1e-9)
            j, ix = tree.query(sh.polygons(p[up, :, ::2]), predicate="intersects")
            if not len(ix):
                continue
            h = (planes(p[up[j]]) * np.c_[positions[ix, ::2], np.ones(len(ix))]).sum(1)
            for i, row, y in zip(ix, rows[up[j]], h, strict=True):
                if abs(y - positions[i, 1]) <= EYE:
                    sites[i]["contacts"].append([self.active[self.index[row]][0], round(float(y), 6)])


def ground_box(ground):
    f = ground.frame
    return [f["x"], f["z"], f["x"] + f["width"], f["z"] + f["height"]]


def rank(row):
    """Order for review, not a severity or safety guarantee."""
    hard = any(q["ink"] in HARD_INKS for q in row["rim"])
    score = row["openArea"] ** 0.75 * np.clip(row["meanWidth"] / 0.04, 0.1, 1) * (2 if hard else 1)
    if road := row["way"]:
        score *= 1.7 if road["offset"] < road["width"] / 2 else 1.15
    if row["five"] and row["five"][1] < 30:
        score *= 1.25
    if row["entry"][1] < 4:
        score *= 1.25
    if row["omitted"]:
        score *= 0.2
    return round(float(score), 7)


def describe(cell, parts, mesh, ground, places, counts):
    witness = parts[0].representative_point()
    wet, omitted = places.terrain(witness)
    if wet or places.water.distance(witness) < 0.075:
        counts["shore"] += 1
        return
    edges = mesh.rim(cell)
    steep = sum(q["length"] for q in edges if q["up"] < 0.25)
    if not edges or steep > 0.35 * sum(q["length"] for q in edges):
        counts["steep"] += 1
        return
    xz = sh.get_coordinates(witness)
    scopes, roads = ground.describe(xz)
    y = ground.height(xz)[0]
    point = [round(witness.x, 8), round(float(y), 6), round(witness.y, 8)]
    row = dict(
        id=signature(cell),
        point=point,
        box=np.round(cell.bounds, 8).tolist(),
        area=round(cell.area, 9),
        outline=coordinates(cell.exterior),
        islands=[coordinates(r) for r in cell.interiors],
        openArea=round(sum(p.area for p in parts), 9),
        open=[loops(p) for p in parts],
        meanWidth=round(2 * parts[0].area / parts[0].length, 7),
        first=backdrop(mesh, witness),
        scope=str(scopes[0]),
        way=roads[0],
        omitted=omitted,
        rim=edges,
        sources=[[label(q), q["length"], q["up"]] for q in edges],
        **places.identify(parts[0]),
    )
    row["score"] = rank(row)
    return row


def previous(report, old):
    for key in ("schema", "geometry", "source", "rect", "settings"):
        require(report[key] == old[key], "Incompatible reference " + key)
    prior = sh.STRtree([sh.Polygon(q[0], q[1:]) for r in old["sites"] for q in r["open"]])
    for item in report["sites"]:
        new, lead = 0, None
        for ring in item["open"]:
            part = sh.Polygon(ring[0], ring[1:])
            matched = prior.geometries[prior.query(part)]
            exposed = sh.difference(part, sh.union_all(matched), grid_size=1e-6)
            new += exposed.area
            for piece in polygons(exposed):
                if not piece.is_empty and (lead is None or piece.area > lead.area):
                    lead = piece
        item["addedArea"] = round(new, 8)
        if lead is not None and item["addedArea"] >= report["settings"]["minimum"]:
            # The original representative point can still be on an old
            # opening. Send reviewers to the newly exposed part instead.
            pt = lead.representative_point()
            item["addedXZ"] = [round(pt.x, 8), round(pt.y, 8)]
    report["reference"] = old["world"]
    report["summary"]["added"] = sum(
        item["addedArea"] >= report["settings"]["minimum"] for item in report["sites"]
    )


def scan(scene, fixed, root=ENGINE, minimum=0.00005, reference=None):
    require(np.isfinite(minimum) and minimum > 0, "Expected a positive minimum area")
    mesh = Mesh(scene)
    assets = read(fixed)
    ground = context(mesh, root, assets)
    places = Places(mesh, root, assets)
    all_cells = mesh.find(minimum)
    counts = Counter()
    cells = places.select(all_cells, ground, counts)
    cover = Occlusion(cells, ground)
    if len(cells):
        cover.secondary(mesh)
        cover.models(mesh, assets, root)
    sites = []
    for i, cell in enumerate(cells):
        region = cover.exposed(i)
        for mask in (places.water, places.buildings):
            if mask.intersects(region):
                region = sh.difference(region, mask, grid_size=1e-6)
        parts = sorted((p for p in polygons(region) if p.area >= minimum), key=lambda p: (-p.area, p.bounds))
        if not parts:
            counts["covered"] += 1
            continue
        item = describe(cell, parts, mesh, ground, places, counts)
        if item:
            sites.append(item)
    sites.sort(key=lambda r: (-r["score"], r["point"]))
    places.annotate_contacts(sites)
    for i, item in enumerate(sites, 1):
        item["rank"] = i
    meta = mesh.meta
    report = {
        "schema": 1,
        "world": meta["authoringWorld"],
        "rect": meta["rect"],
        "source": meta["source"],
        "geometry": meta["geometry"],
        "layers": meta["layers"],
        "settings": {"minimum": minimum, "eye": EYE},
        "summary": {
            "wsp": len(mesh.v),
            "skin": int(mesh.skin.sum()),
            "cells": len(all_cells),
            "excluded": dict(counts),
            "sites": len(sites),
            "backdrop": sum(bool(r["first"]) for r in sites),
            "contacts": sum(bool(r["contacts"]) for r in sites),
            "road": sum(bool(r["way"]) for r in sites),
            "coverTriangles": dict(cover.count),
        },
        "sites": sites,
    }
    if reference:
        previous(report, read(reference))
    return report


def main(argv=None):
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument("scene", type=Path)
    parser.add_argument("fixed", type=Path)
    parser.add_argument("out", type=Path)
    parser.add_argument("--root", type=Path, default=ENGINE)
    parser.add_argument("--minimum", type=float, default=0.00005)
    parser.add_argument("--reference", type=Path)
    parser.add_argument(
        "--reject-added",
        action="store_true",
        help="Exit 1 after reporting newly exposed area at or above the per-site minimum",
    )
    args = parser.parse_args(argv)
    if args.reject_added and not args.reference:
        parser.error("--reject-added requires --reference")
    if args.out.exists() or args.out.is_symlink():
        parser.error("Choose a new report path")
    result = scan(args.scene, args.fixed, args.root, args.minimum, args.reference)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    with args.out.open("x", encoding="utf-8") as output:
        json.dump(result, output, ensure_ascii=False, allow_nan=False, indent=2)
        output.write("\n")
    print(result["world"][:12], json.dumps(result["summary"], ensure_ascii=False))
    if args.reject_added and result["summary"]["added"]:
        for item in result["sites"]:
            if item["addedArea"] >= args.minimum:
                print("Review", item["id"], item["addedXZ"], "+", item["addedArea"], "m²")
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
