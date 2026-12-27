# SPDX-License-Identifier: GPL-3.0-only
"""Rebuild a reversible terrain packet in a scratch mount. Never install it.

Original signed assets and dependencies are referenced in place. Only the
staged atlas and the draft relief file have private copies. Freshly capture
the unmodified client first; a second pass observes the runtime's own drape,
road, verge and sports-ground edits before addressing any triangle ordinals.
"""

import argparse
import json
import subprocess
import sys
import tempfile
from contextlib import nullcontext
from pathlib import Path

from game_relief import ENGINE, FACES, TARGET, assemble
from ground_rims import SIGNATURE, seal
from survey import read, sha, write

ATLAS = Path("content/campus/atlas.json")
PACK = Path("public") / TARGET
COURSES = Path("src/view/grounds/roadCourses.json")
AREA = ["-1600", "-1152", "1600", "832", "2", "--authoring"]


def staged_engine(dest, source=ENGINE):
    source = source.resolve()
    # Only descend into the parents of files that have to be independent.
    skip = {ATLAS, PACK}
    folders = {d for p in skip for d in p.parents if d != Path(".")}
    dest.mkdir()
    for folder in sorted(folders, key=lambda s: len(s.parts)):
        (dest / folder).mkdir()
        for child in (source / folder).iterdir():
            rel = folder / child.name
            if rel not in skip | folders:
                (dest / rel).symlink_to(child, target_is_directory=child.is_dir())
    for item in ["node_modules", "package.json", "src", "scripts"]:
        (dest / item).symlink_to(source / item, target_is_directory=(source / item).is_dir())
    atlas = read(source / ATLAS)
    old = [i for i, q in enumerate(atlas["layers"]) if q["path"] == TARGET]
    if old and old != [len(atlas["layers"]) - 1]:
        raise ValueError("relief must be the unique final layer, check layer order before rebaking")
    if old:
        atlas["layers"].pop()
    write(dest / ATLAS, atlas)


def mount(folder, result):
    # Neither destination is a source alias. Fail closed on an accidental
    # relink or a missing file instead of following a symlink on write.
    for path, name in [(ATLAS, "atlas.json"), (PACK, Path(TARGET).name)]:
        target = folder / path
        if target.is_symlink() or folder.resolve() not in target.resolve().parents:
            raise ValueError("unsafe staging target")
        if target.is_file():
            target.unlink()
        with target.open("xb") as out:
            out.write((result / name).read_bytes())


def run(engine, script, *args):
    subprocess.run(
        ["node", "--import", "tsx", ENGINE / "scripts/inspection/sitefit" / script, *args],
        cwd=engine,
        check=True,
    )


def review_candidate(stage, base, client, dest, verify=False):
    from claims import review as ownership
    from review_plantings import review as paving
    from review_relief import review
    from root_contacts import review as supports
    from street_review import require_clear
    from street_review import review as streets

    catalog = dest / "tree-roots.json"
    survey = client.parent / "fixed.json"
    # An owner's signature belongs to the undistorted survey surface.
    # Walk, clearance, planting and streaming checks also need the client.
    substrate = client.parent / "substrate"
    run(stage, "capture.ts", substrate, *AREA, "--substrate", "--paired")
    run(stage, "capture.ts", client, *AREA, "--courses")
    run(stage, "survey.ts", survey)
    # The client inventory already contains the exact final corner colours,
    # parents, masks and grade. Reuse it rather than building a second map.
    result = dest / "candidate" / COURSES.name
    subprocess.run(
        [
            sys.executable, "-B", ENGINE / "scripts/inspection/sitefit/bake_courses.py",
            "--root", stage, "--capture", client, "--survey", survey,
            "--report", dest / "course-survey.json", "--write", "--out", result,
        ],
        cwd=stage,
        check=True,
    )
    courses = read(dest / "course-survey.json")
    if courses["world"] != read(client / "capture.json")["authoringWorld"]:
        raise ValueError("Distant courses do not match the terrain")
    run(stage, "../library/tree-roots.ts", catalog)
    claims = ownership(base, substrate, FACES)
    write(dest / "owners.json", claims)
    report = review(base, client, stage=stage)
    write(dest / "grades.json", report)
    street = streets(stage, base, client)
    write(dest / "street.json", street)
    require_clear(street)
    if read(base / "road-grade.json") == read(client / "road-grade.json"):
        raise ValueError("missing road grade")
    anchors = supports(client, catalog, survey, stage)
    write(dest / "root-contacts.json", anchors)
    paths = paving(base, substrate, survey, stage)
    write(dest / "walk-surfaces.json", paths)
    # The published GLBs are bent by the same code as the client. A clean
    # survey alone missed the five high grass islands in the west revision.
    final_walks = dest / "fitted-walks.json"
    subprocess.run(
        [sys.executable, "-B", Path(__file__).with_name("west_walks.py").resolve(),
         "--root", stage, "--base", base, "--survey", substrate, "--client", client,
         "--fixed", survey, "--trees", catalog, "--out", final_walks],
        check=True,
    )
    finish = dest / "west-trees.json"
    tree_table = Path("src/view/botany/westRoots.json")
    mode = ["--check", stage / tree_table, "--strict"] if verify else [
        "--out", dest / "candidate" / tree_table.name
    ]
    subprocess.run(
        [sys.executable, "-B", Path(__file__).with_name("west_roots.py").resolve(),
         "--root", stage, "--survey", substrate, "--client", client, "--fixed", survey,
         "--trees", catalog, "--report", finish, *mode],
        check=True,
    )
    trees = read(finish)
    checks = read(final_walks)["regions"]
    fitted = {r["place"]: r["client"].get("highestM") for r in checks if not r.get("retired")}
    if not fitted or any(value is None for value in fitted.values()):
        raise ValueError("missing fitted walk controls")
    sites = read(dest / "candidate" / "receipt.json")["mesh"]["seams"]["corners"]["planting"]
    checked = []
    for site in sites:
        if site["status"] != "verified":
            checked.append(site)
            continue
        row = anchors["points"][site["tree"]]
        checked.append(
            {**site, "id": row["id"], "p": row["p"], "afterM": row["deltaM"], "source": row["source"]}
        )
    write(dest / "planting.json", checked)
    return {
        "owners": {entry["owner"]: entry["clear"] for entry in claims},
        "walks": {p["place"]: p["status"] for p in paths},
        "westTrees": {"total": trees["count"], "changed": len(trees["changed"]),
                      "review": len(trees["review"]), "mismatched": trees["mismatched"]},
        "fittedWalkClearanceM": {key: -value for key, value in fitted.items()},
        "planting": len([s for s in checked if s["status"] == "verified"]),
        "probe": {k: v for k, v in report["fixed"].items() if k != "review"},
        "moved": report["moved"],
        "roots": report["after"]["movedRoots"],
        "visible": anchors["summary"],
        "street": street["after"]["footway"]["pavedSurface"],
        "courses": {"triangles": courses["total"], "recut": courses["recut"], "sha256": sha(result),
                    "same": (ENGINE / COURSES).is_file() and sha(ENGINE / COURSES) == sha(result)},
    }


def rebuild(survey, span, dest, keep=False, verify=False, review=False):
    survey = survey.resolve(strict=True)
    span = span.resolve(strict=True)
    dest = dest.resolve()
    if not (ENGINE / "node_modules/tsx").exists():
        raise ValueError("run npm ci in engine first")
    if any(dest.is_relative_to(ENGINE / k) for k in ("public", "content", "node_modules")):
        raise ValueError("use a new work folder outside source and runtime assets")
    dest.mkdir(parents=True)
    reference = sha(ENGINE / ATLAS)
    packet = sha(ENGINE / PACK) if (ENGINE / PACK).is_file() else None
    samples = dest / "samples"
    if keep:
        samples.mkdir()
    with nullcontext(samples) if keep else tempfile.TemporaryDirectory(dir=dest) as workspace:
        job = Path(workspace)
        base, parts, draft, fit = job / "base", job / "parts.json", job / "draft", job / "mesh"
        # The temporary shell and its links are never retained, even with
        # --keep-samples. Diagnostics remain ordinary files in one folder.
        with tempfile.TemporaryDirectory(dir=job) as temp:
            stage = Path(temp) / "engine"
            staged_engine(stage)
            run(stage, "capture.ts", base, *AREA, "--substrate")
            run(stage, "siteBodies.ts", parts)
            assemble(survey, base, parts, draft, span)
            mount(stage, draft)
            run(stage, "capture.ts", fit, *AREA, "--relief-plan", "--substrate")
            result = dest / "candidate"
            unsealed = job / "unsealed"
            assemble(survey, base, parts, unsealed, span, fit)
            mount(stage, unsealed)
            # Snap in the same coordinate frame as joinGroundEdges. WestGrade
            # drapes ALL children afterwards. Audit that final frame separately.
            seams = job / "seams"
            run(stage, "capture.ts", seams, *AREA[:4], "8", "--authoring", "--seam-plan", "--substrate")
            seal(unsealed, seams, result, fit)
            mount(stage, result)
            run(stage, "siteBodies.ts", job / "after.json")
            after = read(job / "after.json")
            original = read(parts)
            from shore_profiles import shelf

            shoreline = read(result / "receipt.json")
            wet_changes = shelf(original, after, shoreline, base)
            if reference != sha(ENGINE / ATLAS) or packet != (
                sha(ENGINE / PACK) if (ENGINE / PACK).is_file() else None
            ):
                raise ValueError("live assembly changed during bake")
            equal = reference == sha(stage / ATLAS) and packet == sha(stage / PACK)
            check = {
                "base": original["world"],
                "world": after["world"],
                "sameAsInstalled": equal,
                "sameRims": SIGNATURE.is_file() and sha(SIGNATURE) == sha(result / SIGNATURE.name),
                "atlas": sha(stage / ATLAS),
                "packet": sha(stage / PACK),
                "size": (stage / PACK).stat().st_size,
                "unchanged": {
                    "objects": len(after["objects"]),
                    "basins": len(after["water"]),
                    "carved": len(after["grid"]) - len(wet_changes),
                },
                "carving": {
                    "before": len(original["grid"]),
                    "after": len(after["grid"]),
                    "shore": shoreline["shore"],
                    "wet": wet_changes,
                },
            }
            if review:
                check["review"] = review_candidate(stage, base, job / "client", dest, verify=verify)
            write(dest / "verification.json", check)
            if review and not all(check["review"]["owners"].values()):
                raise ValueError("protected terrain or tree changed, see owners.json")
            if verify and review and any(p != "clear" for p in check["review"]["walks"].values()):
                raise ValueError("review walk surfaces in walk-surfaces.json")
            if verify and review and min(check["review"]["fittedWalkClearanceM"].values()) < .008:
                raise ValueError("check fitted-walks.json and rebuild the registered grade joins")
            if verify and review and not check["review"]["courses"]["same"]:
                raise ValueError(f"coarse view differs from {COURSES.name}; inspect before installing")
            if verify and not check["sameRims"]:
                raise ValueError(f"ground inventory differs from {SIGNATURE.name}, inspect before installing")
            if verify and not equal:
                raise ValueError("candidate differs from installed atlas or packet; inspect verification.json")
            return check


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("survey", type=Path)
    parser.add_argument("span", type=Path, help="R74 source packet for the Ruyuan footpath")
    parser.add_argument("dest", type=Path, help="New work folder, never an asset or source directory")
    parser.add_argument(
        "--keep-samples", dest="keep", action="store_true", help="retain client capture tables locally"
    )
    parser.add_argument(
        "--review",
        action="store_true",
        help="capture the final client, check identical rays and index tree supports",
    )
    parser.add_argument("--verify", action="store_true", help="require byte-for-byte reproduction")
    print(json.dumps(rebuild(**vars(parser.parse_args())), ensure_ascii=False))
