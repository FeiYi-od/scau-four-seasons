# SPDX-License-Identifier: MIT
"""Compare two original ground-survey folders with their frozen PNGs.

From engine/ run the following for each build (append --touch for a separate pair):
    node scripts/inspection/ground-survey/run.mjs scripts/inspection/sitefit/street_shots.json URL OUT --sources --require-closed
    python3 scripts/inspection/sitefit/street_shots.py BEFORE AFTER report.json

For the signed Zijing paint relocation also capture street_shots_join.json
against the new build. Append --join EXTRA to verify that separate folder.

Use --baseline BEFORE report.json to inspect a reference, never for acceptance.
"""
import argparse
import json
import math
import re
import sys
from hashlib import sha256
from pathlib import Path

import numpy as np
from PIL import Image

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent))
import street_shots_join as join

VIEWS = Path(__file__).with_suffix(".json")
ROAD = "path.asphalt"
# Original GLB primitive addresses. Never sign a runtime draw ordinal.
GLB = {
    "bridge-east": {0: ("Deck.Asphalt", 16112), 2: ("Paint.White", 1130),
                    3: ("taishan-eastapproach.bcbde500b4f13a1904ed", 1304), 4: ("Deck.Asphalt", 16136)},
    "bridge-far": {0: ("Deck.Asphalt", 16112)},
    "bridge-west": {0: ("Approach.Asphalt", 8318), 1: ("Deck.Asphalt", 16721), 2: ("Paint.Amber", 10491)},
    "bank": {0: ("huashan-bank.road-mesh", 4060), 1: ("huashan-north.road-mesh", 2472)},
    "lake": {0: ("huashan-lake.road-mesh", 9525), 1: ("huashan-yard.road-mesh", 185)},
    "lane": {0: ("huashan-lake.road-mesh", 16378), 1: ("huashan-lane.road-mesh", 12005)},
    "yard": {0: ("huashan-yard.road-mesh", 2454), 1: ("huashan-north.road-mesh", 3538)},
    "pane": {i: ("taishan-huijinggate.p32.E01.Windows.glass_e_pane1", 617) for i in range(3)},
}
GLB["bank-far"] = GLB["bank"]
MARKS = {("bridge-east", 2), ("bridge-east", 3), ("bridge-west", 2)}
NEAR = ("bridge-east", "bridge-west", "bank", "lane", "lake", "yard", "survey")
FAR = ("bridge-far", "bank-far")


def need(condition, message):
    if not condition:
        raise ValueError(message)


def signature(hit, tag, index, ref, *, supplement=False, moved=False):
    """Prove original address from pick(), not the mutable face or display path."""
    if len(ref) == 5:
        tile = hit["tile"]
        need([tile["page"], tile["chunk"], tile["sourceFace"]] == ref[2:]
             and hit["paint"] == (0 if tag == "walk" else 5), f"{tag} WSP address")
        return {k: tile[k] for k in ("page", "level", "chunk", "fragment", "sourceFace", "revision")}
    source = hit.get("sourceAddress", {})
    need(all(source.get(k) and source[k] == hit.get(k) for k in ("asset", "node"))
         and all(type(source.get(k)) is int and source[k] >= 0 for k in ("nodeIndex", "mesh", "primitive"))
         and re.fullmatch("[0-9a-f]{64}", source.get("sha256", "")), f"{tag} GLB source {index}")
    if supplement:
        # Matched against signed triangles and ribbons in verify_join().
        return source
    if not moved and (tag, index) == ("bridge-east", 2) and source.get("sourceId") == "Paint.Amber":
        raise ValueError("Moved bridge paint requires --join with street_shots_join.json")
    if moved and (tag, index) == ("bridge-east", 2):
        need(source.get("sourceId") == "Paint.Amber" and "face" not in source, "expected fitted amber line")
    else:
        need((source.get("sourceId"), source.get("face")) == GLB[tag][index]
             and type(source.get("face")) is int, f"{tag} GLB source {index}")
    return source


def window(image, x, y, mark=False):
    # Match the same patch on both devices. The paint is only 13 desktop
    # pixels wide. Keep asphalt out of its protected centre.
    dx, dy = (8, 3) if mark else (14, 12)
    u, v = (max(1, round(r * len(image) / 840)) for r in (dx, dy))
    a, b = round(x), round(y)
    rgb = image[b-v:b+v+1, a-u:a+u+1].astype(float)
    need(rgb.shape == (2*v+1, 2*u+1, 3), "sample outside frame")
    light = rgb @ [0.2126, 0.7152, 0.0722]
    # Robust local roughness, bounded contribution from a single shadow edge.
    steps = np.concatenate([np.abs(np.diff(light, axis=d)).ravel() for d in [0, 1]])
    return {"rgb": np.median(rgb, axis=(0, 1)).astype(int).tolist(),
            "light": round(float(np.median(light)), 3), "grain": round(float(np.minimum(steps, 24).mean()), 3)}


def capture(folder, *, supplement=False, moved=False):
    report = json.loads((folder / "wobble.json").read_bytes())
    views = json.loads((join.SUPPLEMENT if supplement else VIEWS).read_bytes())
    need(report["errors"] == [] and set(report["out"]) == {v[0] for v in views}, "incomplete street capture")
    sizes, versions, frames, holes = set(), set(), {}, []
    for pose in views:
        tag = pose[0]
        frame = report["out"][tag]
        ground = frame["ground"]
        width, height = frame["width"], frame["height"]
        sizes.add((width, height))
        versions.add(ground["version"])
        need(not frame["invalid"] and frame["stillChanged"] == 0 and "hits" in frame
             and ground["pose"] == pose and len(ground["rays"]) == len(pose[6]), f"{tag} camera or sources")
        path = folder / (tag + ".png")
        with Image.open(path) as png:
            need(png.format == "PNG" and png.size == (width, height), f"{tag} wrong frame")
            image = np.asarray(png.convert("RGB"))
        # flicker.mjs computes mean on the -4 mm control. Catch a stale PNG
        # without requiring a bit match between two different camera positions.
        mean = ((image @ np.array([54, 183, 19], dtype=np.uint16)) >> 8).mean()
        need(abs(mean - frame["mean"]) < 1, f"{tag} stale frame")
        for hole in ground["gaps"]:
            holes.append([tag, hole["x"], hole["y"], hole["count"]])
        samples = []
        for i, (ref, ray) in enumerate(zip(pose[6], ground["rays"])):
            x = width/2 + (ref[0] + .5 - 672)*height/840 - .5
            y = (ref[1] + .5)*height/840 - .5
            need(ray["reference"] == ref and math.dist((x, y), (ray["x"], ray["y"])) < 1e-6
                 and ray["layers"], f"{tag} missing or shifted ray {i}")
            hit = ray["layers"][0]
            point = hit["point"]
            need(len(point) == 3 and all(map(math.isfinite, point))
                 and abs(math.dist(point, pose[2]) - hit["distance"]) < .001, f"{tag} invalid hit")
            small = tag == "bridge-east" if supplement else (tag, i) in MARKS
            address = signature(hit, tag, i, ref, supplement=supplement, moved=moved)
            samples.append({**window(image, x, y, small),
                            "pixel": [round(x), round(y)], "distance": hit["distance"],
                            "address": address, "entity": hit.get("entity"),
                            "material": hit["material"], "point": point, "draw": hit.get("face")})
        frames[tag] = {"png": sha256(path.read_bytes()).hexdigest(), "samples": samples}
    need(len(sizes) == len(versions) == 1 and sizes <= {(1344, 840), (844, 390)}, "mixed viewport or world")
    return {"version": versions.pop(), "size": sizes.pop(), "frames": frames, "sky": holes}


def gap(a, b):
    """RMS of the three median channel differences in display code units."""
    return round(math.dist(a["rgb"], b["rgb"]) / math.sqrt(3), 3)


def verify_join(before, after, extra, paths):
    need(after["version"] == extra["version"] and before["size"] == after["size"] == extra["size"]
         and not extra["sky"], "incompatible or open junction capture")
    original = {p[0]: p for p in json.loads(VIEWS.read_bytes())}
    views = {p[0]: p for p in json.loads(join.SUPPLEMENT.read_bytes())}
    for tag, pose in views.items():
        need(pose[:6] == original[tag][:6], "changed junction camera")
        with Image.open(paths[1] / (tag + ".png")) as image:
            main_image = np.asarray(image.convert("RGB"))
        main, detail = after["frames"][tag]["samples"], extra["frames"][tag]["samples"]
        for i, (row, ref) in enumerate(zip(detail, pose[6])):
            need(np.max(abs(join.screen(pose, row["point"]) - ref)) < .001, f"{tag} bad projection {i}")
            # A supplemental hit must describe the original integration
            # image, not just an apparently similar shot in another build.
            rgb = window(main_image, *row["pixel"], tag == "bridge-east")
            need(gap(rgb, row) < 2, f"{tag} supplemental patch mismatch {i}")
            if ref in original[tag][6]:
                anchor = main[original[tag][6].index(ref)]
                need(anchor["address"] == row["address"] and math.dist(anchor["point"], row["point"]) < .001
                     and gap(anchor, row) < 2, f"{tag} changed anchor in supplemental capture")
    def verify(tag, check, *args):
        return check(before["frames"][tag]["samples"], after["frames"][tag]["samples"],
                     extra["frames"][tag]["samples"], views[tag], *args)
    images = []
    for path in paths:
        with Image.open(path / "lake.png") as image:
            images.append(np.asarray(image.convert("RGB")))
    return {"paint": verify("bridge-east", join.paint), "lake": verify("lake", join.lake, images)}


def compare(before, after, junction=None):
    """Material, location and appearance are independent acceptance conditions."""
    need(before["size"] == after["size"], "compare the same device")
    issues, pairs = [], {}
    if after["sky"]:
        # Deliberately not a set difference. Even an old hole must be closed.
        issues.append("sky through ground")
    for tag, frame in before["frames"].items():
        old, new = frame["samples"], after["frames"][tag]["samples"]
        for i, (a, b) in enumerate(zip(old, new)):
            expected, tolerance = a["point"], .001
            if junction and (tag, i) == ("bridge-east", 2):
                # verify_join has independently checked the old pixel on the
                # southern amber stripe. Check the same white face at its
                # reprojected pixel, including <1 pixel of integer rounding.
                need(b == junction["paint"]["amber"] and b["address"]["sourceId"] == "Paint.Amber"
                     and "face" not in b["address"], "stale amber proof")
                b = junction["paint"]["white"]
                expected = junction["paint"]["transfer"]
                tolerance = junction["paint"]["pixelMetres"]
            if a["entity"] != b["entity"] or a["address"] != b["address"]:
                issues.append(f"{tag}/{i} changed source")
            if math.dist(expected, b["point"]) > tolerance:
                issues.append(f"{tag}/{i} moved surface")
            if tag == "pane" or (tag, i) in MARKS:
                if a["material"] != b["material"] or b["material"] == ROAD or gap(a, b) > 16:
                    issues.append(f"{tag}/{i} lost glass or paint")
            elif "sourceId" in a["address"]:
                if b["material"] != ROAD:
                    issues.append(f"{tag}/{i} unconnected asphalt")
            elif b["material"] != a["material"]:
                issues.append(f"{tag}/{i} changed survey material")
        if tag != "pane":
            pairs[tag] = {"before": gap(*old[:2]), "after": gap(*new[:2]),
                          "grain": [p["grain"] for p in new[:2]]}

    def samples(run, tag):
        return run["frames"][tag]["samples"]

    # Same source viewed inside and beyond the old 23–70 m finish fade.
    # These cameras preserve projected scale, not distance-dependent grain.
    for close, far in (("bridge-east", "bridge-far"), ("bank", "bank-far")):
        for run in (before, after):
            if any(a["address"] != b["address"]
                   for a, b in zip(samples(run, close)[:2], samples(run, far))):
                issues.append(f"{far} switched source")

    # The two original WSP roads are a device-specific texture reference.
    # Reject a uniformly repainted or severely noisy patch, even at equal RGB.
    reference = np.median([p["grain"] for p in samples(before, "survey") + samples(before, "shade")[2:]])
    need(reference > 1, "missing reference grain")
    for tag in NEAR:
        lo, hi = sorted(pairs[tag]["grain"])
        if lo < .35 * reference or hi > 2.5 * reference or lo < .4 * hi:
            issues.append(f"{tag} uneven or missing grain")
    # Only compare like-lit patches. The two pre-existing bridge steps should
    # shrink at both distances. Keep a tolerance for real wear, tree shade and
    # different slopes, including across the same-finish yard control.
    for tag in NEAR + FAR:
        row = pairs[tag]
        if tag == "lake" and junction:
            # Preserve the original pair above. Evaluate both the like-slope
            # edge and the wide window corrected only for the measured fold.
            fold = junction["lake"]
            for channel in ("adjusted", "edge"):
                if fold["after"][channel] > max(11, .8 * fold["before"][channel]):
                    issues.append(f"lake {channel} colour discontinuity")
            continue
        if tag.startswith("bridge-"):
            limit = max(9, .6 * row["before"])
        elif tag == "survey":
            limit = row["before"] + 4
        else:
            limit = max(11, .8 * row["before"])
        if row["after"] > limit:
            issues.append(f"{tag} colour discontinuity")

    # A large difference on the same original face is intentional here.
    old = samples(before, "shade")
    old_shadow = old[0]["light"] - old[1]["light"]
    need(old_shadow > 40, "missing tree shadow in reference")
    day, tree, a, b = samples(after, "shade")
    if day["address"] != tree["address"] or a["address"] != b["address"]:
        issues.append("shade control changed source")
    if day["light"] - tree["light"] < .6 * old_shadow or gap(a, b) > 8:
        issues.append("tree shadow or sunlit control")
    return {"accepted": not issues, "issues": issues, "pairs": pairs}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--baseline", action="store_true", help="record a reference without claiming acceptance")
    parser.add_argument("--join", type=Path, help="additional signed paint and lake cameras on the new build")
    parser.add_argument("before", type=Path)
    parser.add_argument("after", type=Path, nargs="?")
    parser.add_argument("report", type=Path)
    args = parser.parse_args()
    if args.baseline != (args.after is None) or args.baseline and args.join:
        parser.error("use --baseline BEFORE REPORT or BEFORE AFTER REPORT")
    result = {"before": capture(args.before)}
    if args.baseline:
        result["status"] = "reference-only"
    else:
        need(not args.before.samefile(args.after), "use two captures")
        result["after"] = capture(args.after, moved=bool(args.join))
        if args.join:
            result["supplement"] = capture(args.join, supplement=True)
            result["junction"] = verify_join(result["before"], result["after"], result["supplement"],
                                             (args.before, args.after))
        result.update(compare(result["before"], result["after"], result.get("junction")))
    with args.report.open("x", encoding="utf8") as f:
        json.dump(result, f, ensure_ascii=False, indent=2, allow_nan=False)
    print(args.report, result.get("status", result.get("accepted")), "reference gaps", result["before"]["sky"])
    if result.get("issues"):
        raise SystemExit(", ".join(result["issues"]))


if __name__ == "__main__":
    main()
