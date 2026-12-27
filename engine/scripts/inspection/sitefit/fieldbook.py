# SPDX-License-Identifier: MIT
"""Build an offline, inspectable map from a completed two-version check.

Read only committed game assets and explicitly selected local QA frames.
Never package the survey archive, Blender files or workstation paths.
"""

import argparse
import base64
import gzip
import json
import math
import re
import struct
from hashlib import sha256
from pathlib import Path

ENGINE = Path(__file__).resolve().parents[3]


def read(path):
    return json.loads(path.read_bytes())


def require(valid, message):
    if not valid:
        raise ValueError(message)


def reports(pair, routes, atlas):
    summary = read(pair / "summary.json")
    before, after = summary["worlds"]
    left, right = [read(pair / side / "voids.json") for side in ["before", "after"]]
    raw = read(pair / "overlap.json")
    turf = raw["visibleLawn"]
    require(
        left["world"] == raw["baseline"] == turf["before"]["world"] == right["reference"] == before
        and before != after
        and len(summary["commits"]) == 2
        and all(left[k] == turf["before"][k] for k in ("geometry", "layers", "source"))
        and turf["before"]["navigation"] == raw["baselineNavigation"]
        and left["settings"] == right["settings"],
        "Mixed fieldbook baseline",
    )
    axes = read(routes) if routes else None
    for part in [right, raw, turf["after"], *([axes] if axes else [])]:
        require(
            part["world"] == after
            and part["geometry"] == atlas["geometry"]["sha256"]
            and part["layers"] == atlas["layers"]
            and part["source"] == atlas["source"],
            "Stale fieldbook layer",
        )
    require(
        all(
            part["navigation"] == atlas["navigation"]["sha256"]
            and part["contact"] == atlas["contact"]["sha256"]
            for part in [raw, turf["after"], *([axes] if axes is not None else [])]
        ),
        "Changed navigation",
    )
    for cut in [left, right]:
        require(
            len(cut["sites"]) == cut["summary"]["sites"] and cut["rect"] == raw["rect"], "Incomplete openings"
        )
    require(
        summary["lawn"] == raw["lawn"]
        and summary["lawn"]["visible"] == [len(turf[d]["sites"]) for d in ("before", "after")]
        and summary["xz"] == right["summary"]
        and summary["xz"]["added"] == len(summary["newOpenings"]),
        "Incomplete fieldbook",
    )
    return summary, left, right, raw, axes


def basemap(engine, atlas):
    path = engine / "public/campus/navigation.bin.gz"
    require(sha256(path.read_bytes()).hexdigest() == atlas["navigation"]["sha256"], "Changed road file")
    with gzip.open(path, "rb") as f:
        (n,) = struct.unpack("<I", f.read(4))
        nav = json.loads(f.read(n))
    plots = read(engine / "content/campus/plots.json")
    places = read(engine / "content/campus/locations.json")
    result = {name: nav[name] for name in ("roads", "boundary", "sport", "water", "plazas", "districts")}
    result["buildings"] = [[p["name"], p["p"][0], p["p"][2], p["shape"]] for p in plots]
    result["places"] = [[r["name"], r["p"][0], r["p"][2], r["id"]] for r in places]
    return result


def points(summary, right, raw, axes):
    rows = []
    for i, r in enumerate(raw["visibleLawn"]["after"]["sites"]):
        rows.append(
            {
                "k": "turf",
                "ref": i,
                "xyz": r["point"],
                "area": r["area"],
                "box": r["box"],
                "peak": r["peak"],
                "sources": r["sources"],
            }
        )
    for r in right["sites"]:
        rows.append(
            {
                "k": "void",
                "ref": r["id"],
                "xyz": r["point"],
                "area": r["openArea"],
                "box": r["box"],
                "width": r["meanWidth"],
                "added": r.get("addedArea", 0),
                "sources": r["rim"],
            }
        )
    # Keep height/overlap candidates separate: they can be concealed by
    # another layer and need not be gameplay or visible regressions.
    for i, r in enumerate(raw["sites"]):
        rows.append(
            {
                "k": "layer",
                "ref": i,
                "xyz": r["point"],
                "area": r["area"],
                "box": r["box"],
                "kind": r["kind"],
                "peak": r["peak"],
                "sources": r["sources"],
            }
        )
    if axes:
        roads = {r["id"]: r for r in axes["roads"]}
        for hit in axes["review"]:
            r = roads[hit["id"]]
            q = r["checks"][hit["index"]]
            require(q["review"], "Unmarked route")
            rows.append(
                {
                    "k": "route",
                    "ref": hit["id"] + "/" + str(hit["index"]),
                    "xyz": q["from"],
                    "area": None,
                    "extra": hit["extra"],
                    "way": r["name"],
                    "end": q["to"],
                    "walk": q.get("walk"),
                    "car": q.get("car"),
                    "flags": q["flags"],
                    "sources": [],
                }
            )
    require(
        len(raw["sites"]) == summary["overlaps"]["sites"]
        and all(len(r["xyz"]) == 3 and all(math.isfinite(v) for v in r["xyz"]) for r in rows),
        "Missing contact or marker",
    )
    return rows


def picture(root, key, shot, version):
    path = root / (key + ".png")
    require(path.is_file() and not path.is_symlink(), "Missing local frame")
    data = path.read_bytes()
    require(
        data[:8] == b"\x89PNG\r\n\x1a\n"
        and data[8:16] == b"\0\0\0\rIHDR"
        and data.endswith(b"\0\0\0\0IEND\xaeB\x60\x82")
        and struct.unpack(">II", data[16:24]) == (shot["width"], shot["height"])
        and shot["ground"]["version"] == version
        and not shot["invalid"]
        and not shot["stillChanged"],
        f"Unexpected frame or world {key}",
    )
    return {
        "png": base64.b64encode(data).decode("ascii"),
        "sha256": sha256(data).hexdigest(),
        "flips": shot["ratings"][2],
    }


def photos(manifest, roots, versions):
    cases = []
    if not manifest and not any(roots):
        return cases
    require(manifest and all(roots), "Supply --captions, --before and --after together")
    shots = [read(path / "wobble.json") for path in roots]
    require(not any(r["errors"] for r in shots), "Capture errors")
    labels = read(manifest)
    require(isinstance(labels, list) and labels, "Empty photo list")
    for key, caption, note in labels:
        require(
            re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9._-]{0,79}", key)
            and not any(row["id"] == key for row in cases),
            "Invalid frame key",
        )
        a, b = [r["out"][key] for r in shots]
        pose = a["ground"]["pose"]
        require(
            len(pose) >= 5
            and pose == b["ground"]["pose"]
            and all(len(p) == 3 and all(math.isfinite(q) for q in p) for p in pose[2:4])
            and pose[0] == key
            and a["width"] == b["width"]
            and a["height"] == b["height"],
            f"Mismatched view {key}",
        )
        cases.append(
            {
                "id": key,
                "name": caption,
                "note": note,
                "xyz": pose[3],
                "pose": pose[:6],
                "size": [a["width"], a["height"]],
                "frames": [
                    picture(root, key, row, version)
                    for root, row, version in zip(roots, (a, b), versions, strict=True)
                ],
            }
        )
    return cases


def road_network(report, engine, atlas, versions):
    """Include complete compiled axes, not road-coloured polygons or only the affected radius."""
    if not report:
        return None
    data = read(report)
    base_hash = sha256((engine.parent / "src/campus/terrain74/inputs/geo/base.json").read_bytes()).hexdigest()
    require(
        not data["scope"]
        and data["world"] == versions[1]
        and data["base"] == base_hash
        and data["layers"] == atlas["layers"]
        and data["source"] == atlas["source"]
        and all(data[k] == atlas[k]["sha256"] for k in ("geometry", "contact", "navigation"))
        and ("diff" not in data or data["diff"]["world"] == versions[0]),
        "Partial or stale road network",
    )
    roads, links = data["roads"], data["links"]
    identifiers = {r["id"] for r in roads}
    links_by_key = {r["key"]: r for r in links}
    require(
        len(identifiers) == len(roads) == data["counts"]["roads"]
        and len(links_by_key) == len(links) == sum(data["counts"]["links"].values())
        and sum(len(r["line"]) - 1 for r in roads) == data["counts"]["segments"],
        "Partial road network",
    )
    for r in roads:
        require(
            len(r["line"]) >= 2
            and all(len(p) == 2 and all(math.isfinite(n) for n in p) for p in r["line"])
            and all(x["key"] in links_by_key for x in r["joints"])
            and r["agent"] == "ground.road." + r["id"],
            "Missing road, point or source",
        )
    for link in links:
        for side in ("a", "b"):
            a = link[side]
            require(
                a["id"] in identifiers
                and len(a["xz"]) == 2
                and all(math.isfinite(n) for n in a["xz"])
                and ("floor" not in a["anchor"] or math.isfinite(a["anchor"]["floor"]["y"])),
                "Invalid junction",
            )
    return {"roads": roads, "links": links, "base": base_hash, "settings": data["settings"]}


def render(document):
    # Report labels and contributor-supplied names stay in JSON, never
    # inline markup. The reader inserts them via textContent.
    data = json.dumps(document, ensure_ascii=False, allow_nan=False, separators=(",", ":")).replace(
        "<", r"\u003c"
    )
    template = Path(__file__).with_suffix(".html").read_text(encoding="utf-8")
    require(template.count("/*FIELD_DATA*/") == 1, "Invalid fieldbook template")
    return template.replace("/*FIELD_DATA*/", data)


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("pair", type=Path, help="fresh review_pair.py --full output")
    cli.add_argument("out", type=Path, help="new .html file outside the game")
    cli.add_argument("--visual-revision", help="exact 40 hex commit used for after images")
    for arg in ["routes", "captions", "before", "after", "links"]:
        cli.add_argument("--" + arg, type=Path)
    args = cli.parse_args()
    atlas = read(ENGINE / "content/campus/atlas.json")
    summary, left, right, raw, axes = reports(args.pair, args.routes, atlas)
    data = {
        "versions": summary["worlds"],
        "commits": summary["commits"],
        "rect": raw["rect"],
        "base": basemap(ENGINE, atlas),
        "rows": points(summary, right, raw, axes),
        "totals": {
            "voids": [left["summary"]["sites"], right["summary"]["sites"]],
            "openings": len(summary["newOpenings"]),
            "lawn": summary["lawn"]["visible"],
            "more": len(summary["lawn"]["sites"]),
            "roads": len(axes["roads"]) if axes else None,
        },
        "pictures": photos(args.captions, (args.before, args.after), summary["worlds"]),
    }
    if args.visual_revision:
        require(
            data["pictures"] and re.fullmatch("[a-f0-9]{40}", args.visual_revision), "Invalid visual revision"
        )
        data["visualRevision"] = args.visual_revision
    data["network"] = road_network(args.links, ENGINE, atlas, summary["worlds"])
    html = render(data)
    require(args.out.suffix.lower() == ".html", "Expected a new .html file")
    with args.out.open("x", encoding="utf-8") as out:
        out.write(html)
    print(len(data["rows"]), "markers", len(data["pictures"]), "paired views", summary["worlds"][1][:12])


if __name__ == "__main__":
    main()
