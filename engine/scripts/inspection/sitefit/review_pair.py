# SPDX-License-Identifier: MIT
"""Run the same ground review on two trusted local Git commits.

Use Python 3.12 with the terrain dependencies and an installed engine.
From the repository root:
  python3 -IB engine/scripts/inspection/sitefit/review_pair.py --base main --head HEAD --out NEW
Add --full to review lateral openings, foot clearance, interpenetration,
mounted road junctions and paving colour boundaries.
Use --streets for junctions and signed asphalt comparison without the
slower building and lateral surface probes. Both --full and --actions also
check newly exposed lawn over paved surfaces.
Both revisions execute their own runtime and capture. Only the current
read-only inspection code is shared. Never runs git checkout or npm install.
"""

import argparse
import gzip
import json
import os
import shutil
import subprocess
import sys
import tarfile
import tempfile
from collections import Counter
from hashlib import sha256
from pathlib import Path

HERE = Path(__file__).resolve().parent
ENGINE = HERE.parents[2]
ROOT = ENGINE.parent
SITE = HERE.relative_to(ENGINE)
ROAD_SOURCE = Path("src/campus/terrain74/inputs/geo/base.json")
NAVIGATION = Path("public/campus/navigation.bin.gz")
EXTENT = ("-1600", "-1152", "1600", "832", "8")
FILES = ("src", "content", "public", "scripts", "package.json", "package-lock.json", "tsconfig.json")


def read(path):
    return json.loads(path.read_bytes())


def commit(name):
    return subprocess.check_output(
        ["git", "rev-parse", "--verify", "--end-of-options", name + "^{commit}"], cwd=ROOT, text=True
    ).strip()


def stage(rev, dest, full):
    engine = dest / "engine"
    # Archive only the installed game. Don't copy donor files, a developer's
    # .env or caches. Never expose a writable checkout as a scratch world.
    command = ["git", "archive", "--format=tar", rev, "--", *("engine/" + p for p in FILES)]
    if full and subprocess.check_output(["git", "ls-tree", rev, "--", ROAD_SOURCE], cwd=ROOT):
        command.append(ROAD_SOURCE)
    dest.mkdir()
    with subprocess.Popen(command, cwd=ROOT, stdout=subprocess.PIPE) as source:
        with tarfile.open(fileobj=source.stdout, mode="r|") as archive:
            archive.extractall(dest, filter="data")
        if source.wait():
            raise ValueError("Could not archive " + rev)
    if (engine / "package-lock.json").read_bytes() != (ENGINE / "package-lock.json").read_bytes():
        raise ValueError("Different dependency locks. Collect separately with the correct npm ci for " + rev)
    (engine / "node_modules").symlink_to(ENGINE / "node_modules", target_is_directory=True)
    if full:
        # Use identical probes but keep the original capture, renderer,
        # road grid, source survey and planner of each build.
        for name in ("groundSupport.ts", "flightSource.ts", "groundLanding.ts", "overlapSupport.ts",
                     "roadLinks.ts", "roadLinksGeometry.ts", "roadLinksSupport.ts", "roadSupport.ts", "roadWindows.ts"):
            target = engine / SITE / name
            if target.is_symlink():
                raise ValueError("Unexpected linked probe " + name)
            shutil.copyfile(HERE / name, target)
    return engine


def same_coordinates(engines):
    # A fresh model layer may change the installed world. A new campus
    # projection is different. Refuse it before doing two full captures.
    before, after = (read(engine / "content/campus/atlas.json") for engine in engines)
    if (before["source"], before["geometry"]["sha256"]) != (
        after["source"], after["geometry"]["sha256"]
    ):
        raise ValueError(
            "WSP 底本或坐标来源已变化。先按 .agents/skills/wushan-terrain/references/regressions.md "
            "分别采集原面并复核坐标控制点。"
        )


def node(engine, name, *args):
    subprocess.run(["node", "--import", "tsx", SITE / name, *args], cwd=engine, check=True)


def python(name, *args, cwd=ENGINE):
    # Each mesh pass owns its peak memory and exits before the next.
    subprocess.run([sys.executable, "-B", HERE / name, *args], cwd=cwd, check=True)


def capture(engine, out, before=None, full=False, streets=False):
    out.mkdir()
    scene, fixed = out / "scene", out / "fixed.json"
    # Reuse both original draw masks for full comparisons. Earlier builds
    # can provide only near colours. Never retrofit a newer renderer.
    courses = ("--courses",) if (before or full or streets) and (engine / SITE / "courseMasks.ts").is_file() else ()
    node(engine, "capture.ts", scene, *EXTENT, "--authoring", *courses)
    node(engine, "survey.ts", fixed)
    reference = ("--reference", before / "voids.json") if before else ()
    python("ground_voids.py", scene, fixed, out / "voids.json", "--root", engine, *reference)
    if full:
        reference = ("--reference", before / "sides.json") if before else ()
        python("side_seams.py", scene, out / "sides.json", *reference)
        python(
            "ground_offsets.py",
            scene,
            fixed,
            out / "sites.json",
            "--all-points",
            "--min-samples",
            "1",
            "--root",
            engine,
        )
        node(engine, "groundSupport.ts", out / "sites.json", out / "stands.json")
    return read(scene / "capture.json")["authoringWorld"]


COURSES = Path("src/view/grounds/roadCourses.json")


def compare_courses(candidate, fresh, survey, world):
    planned = read(fresh)
    total = sum(row["count"] for row in planned["hosts"])
    if (
        survey["world"] != world
        or planned["geometry"] != survey["geometry"]
        or planned["relief"] != survey["relief"]
        or total != survey["total"]
        or total != sum(survey[level]["triangles"] for level in ("L1", "L2"))
    ):
        raise ValueError("Incomplete or stale ground course reconstruction")
    return {
        "current": candidate.is_file() and fresh.read_bytes() == candidate.read_bytes(),
        "sha256": sha256(fresh.read_bytes()).hexdigest(),
        "cells": len(planned["hosts"]),
        "total": total,
        "recut": survey["recut"],
    }


def courses(engine, out, result):
    facts, proof = out / "course-survey.json", out / "roadCourses.json"
    python("bake_courses.py", "--capture", out / "scene", "--survey", out / "fixed.json",
           "--root", engine, "--out", proof, "--write", "--report", facts)
    result["courses"] = compare_courses(engine / COURSES, proof, read(facts), result["worlds"][1])
    result["scope"] = "Checks new XZ openings and exact distant ground reconstruction. Inspect lateral seams, traffic and overlap separately."


def overlap_review(root, report, engines, worlds):
    a, b = root / "before", root / "after"
    left, right = engines
    python(
        "overlap_delta.py",
        a / "scene",
        b / "scene",
        root / "overlap.json",
        "--versions",
        *worlds,
        "--navigation",
        left / NAVIGATION,
        right / NAVIGATION,
        "--lawn",
        left,
        a / "fixed.json",
        right,
        b / "fixed.json",
    )
    overlap = read(root / "overlap.json")
    lawn = overlap["lawn"]
    views = [overlap.get("visibleLawn", {}).get(key, {}) for key in ("before", "after")]
    if (
        [overlap["baseline"], overlap["world"]] != worlds
        or [lawn.get("baseline"), lawn.get("world")] != worlds
        or [view.get("world") for view in views] != worlds
        or any(not isinstance(view.get("sites"), list) for view in views)
        or lawn.get("visible") != [len(view["sites"]) for view in views]
        or not isinstance(lawn["sites"], list)
        or len(overlap["sites"]) != overlap["summary"]["sites"]
        or not lawn["minimum"] == overlap["settings"]["minimum"] == 0.0025
        or not lawn["clearance"] == overlap["settings"]["near"] == 0.004
        or any(
            view.get("fixedSHA256") != sha256((path / "fixed.json").read_bytes()).hexdigest()
            or view.get("waterSHA256") != sha256((engine / "content/campus/hydrology.json").read_bytes()).hexdigest()
            for view, path, engine in zip(views, (a, b), engines, strict=True)
        )
    ):
        raise ValueError("Incomplete paving and lawn comparison")
    report.update(
        overlaps=overlap["summary"],
        lawn=lawn,
        scope="New ground openings, distant road reconstruction and newly exposed turf above paving. Review other conflicts, lateral seams and traffic separately.",
    )


def digest(path):
    return sha256(path.read_bytes()).hexdigest()


def check_roads(doc, engine, out, world):
    capture = read(out / "scene/capture.json")
    archive = engine.parent / ROAD_SOURCE
    packed = (engine / NAVIGATION).read_bytes()
    if (
        doc["world"] != world or capture["authoringWorld"] != world
        or any(doc[k] != capture[k] for k in ("source", "geometry", "contact", "navigation", "layers"))
        or sha256(packed).hexdigest() != doc["navigation"] or digest(archive) != doc["base"]
        or doc["scope"] != {} or doc["settings"]["kind"] != "road-links" or doc["settings"]["schema"] != 1
    ):
        raise ValueError("Unpaired or partial road survey")
    # The installed grades can add bends and change lengths. Check identity
    # against the original navigation table, not its pre-assembly vertex count.
    raw = gzip.decompress(packed)
    ways = json.loads(raw[4:4 + int.from_bytes(raw[:4], "little")])["roads"]
    roads, links, counts = doc["roads"], doc["links"], doc["counts"]
    if (
        not ways or not len(ways) == counts["roads"] == len(roads) == len({r["id"] for r in roads})
        or {r[0] for r in ways} != {r["id"] for r in roads}
        or counts["segments"] != sum(len(r["line"]) - 1 for r in roads)
        or len({link["key"] for link in links}) != len(links)
        or any(Counter(link[field] for link in links) != counts[key]
               for field, key in (("state", "links"), ("reason", "reasons"), ("kind", "geometry")))
        or Counter(end["state"] for end in doc["ends"]) != counts["ends"]
        or len(doc["ends"]) != 2 * sum(not r["closed"] for r in roads)
    ):
        raise ValueError("Incomplete mounted road inventory")
    return dict(roads=len(roads), segments=counts["segments"], links=len(links),
                shared=counts["links"].get("shared", 0), sourceSHA256=doc["base"])


def review_links(root, engines, worlds):
    stats, unknown = [], []
    reference = root / "before/road-links.json"
    for engine, label, world in zip(engines, ("before", "after"), worlds, strict=True):
        out = root / label
        source = engine.parent / ROAD_SOURCE
        if not source.is_file():
            unknown.append(f"{label}: missing original {ROAD_SOURCE}")
            stats.append(None)
            continue
        path = out / "road-links.json"
        options = ("--before", reference) if label == "after" and stats[0] else ()
        node(engine, "roadLinks.ts", path, "--source", source, *options)
        doc = read(path)
        stats.append(check_roads(doc, engine, out, world))
    if unknown:
        return dict(surveys=stats, unknown=unknown, diff=None)
    diff = doc.get("diff")
    if not diff:
        raise ValueError("Missing road comparison")
    a, b = stats
    delta = {key: len(diff[key]) for key in ("added", "removed", "changed", "lost", "endpoints")}
    lost = [r["key"] for r in diff["removed"] if r["state"] == "shared"]
    lost += [r["before"]["key"] for r in diff["changed"]
             if r["before"]["state"] == "shared" and r["after"]["state"] != "shared"]
    if (
        diff["world"] != worlds[0] or diff["sha256"] != digest(reference)
        or a["links"] + delta["added"] - delta["removed"] != b["links"]
        or sorted(lost) != sorted(r["key"] for r in diff["lost"])
    ):
        raise ValueError("Unpaired or incomplete road changes")
    return dict(surveys=stats, unknown=[], diff=delta)


PALETTE = Path("src/content/landscape-kit.json")


def check_colour(data, engine, out, world):
    capture = read(out / "scene/capture.json")
    kit = engine / PALETTE
    street = read(kit).get("streets", {}).get("asphalt") if kit.is_file() else None
    palette = {key.lower(): street["tone"].lower() for key in [street["survey"], *street["aliases"]]} if street else {}
    folders = engine / "src/adapters"
    decks = folders / "streetDecks.json"
    distant = (out / "scene/masks.json").is_file()
    models = data["glb"]
    if (
        data["schema"] != 1 or not data["world"] == capture["authoringWorld"] == world
        or data["thresholdsMm"]["fitted"] != 1
        or any(data[k] != capture[k] for k in ("source", "geometry", "rect"))
        or data["residency"] != ("courses" if distant else "close-only")
        or ("distant" in data) != distant or not {"close", "joined"} <= data.keys()
        or data["streetId"] != (street["id"] if street else None) or data["palette"] != palette
        or models["streetTone"] != (street["tone"].lower() if street else None)
        or models["fixed"] != digest(out / "fixed.json")
        or models["surface"] != digest(folders / "surfaceDecks.json")
        or models["commons"] != digest(folders / "commonsDecks.json")
        or models["decks"] != (digest(decks) if decks.is_file() and read(decks) else None)
    ):
        raise ValueError("Stale paving survey or substituted material source")
    return dict(residency=data["residency"], streetId=data["streetId"], streetDecks=models["decks"],
                kitSHA256=digest(kit) if kit.is_file() else None)


def review_colour(root, engines, worlds):
    # Only the two committed palettes apply. An old capture without a
    # distant-pass ledger cannot prove that far asphalt was uniform.
    stats, unknown = [], []
    reference = root / "before/paving-colour.json"
    for engine, label, world in zip(engines, ("before", "after"), worlds, strict=True):
        out = root / label
        path = out / "paving-colour.json"
        palette = ("--palette", engine / PALETTE) if (engine / PALETTE).is_file() else ()
        options = ("--reference", reference) if label == "after" else ()
        python("paving_colour.py", out / "scene", path, "--root", engine, "--fixed", out / "fixed.json",
               *palette, *options)
        data = read(path)
        stats.append(check_colour(data, engine, out, world))
        if stats[-1]["streetId"] != "path.asphalt":
            unknown.append(f"{label}: no path.asphalt target, source colours only")
        if not stats[-1]["streetDecks"]:
            unknown.append(f"{label}: no additional street deck registrations")
        if stats[-1]["residency"] == "close-only":
            unknown.append(f"{label}: no original distant draw masks")
        diff = data.get("comparison")
        del data
    skipped = ["distant"] if any(s["residency"] == "close-only" for s in stats) else []
    if (
        not diff or [diff["baseline"], diff["world"]] != worlds or diff["referenceSHA256"] != digest(reference)
        or diff["skipped"] != skipped or ("distant" in diff) != (not skipped)
    ):
        raise ValueError("Unpaired paving comparison")
    modes = {}
    for mode in ("close", "joined", "distant"):
        if mode in skipped:
            continue
        modes[mode] = {"sourceMetres": diff[mode]["sourceMetres"]}
        for key in ("regressions", "resolved", "existing", "unmatched", "unverifiedRemoval"):
            row = diff[mode][key]
            if row["segments"] != len(row["sites"]) or (key == "regressions" and any(
                    site["proof"] not in ("matched", "signedFaces") for site in row["sites"])):
                raise ValueError("Incomplete paving changes")
            modes[mode][key] = dict(segments=row["segments"], metres=row["metres"])
    failed = any(row["regressions"]["segments"] for row in modes.values())
    if failed != diff["failed"] or (failed and any(s["streetId"] != "path.asphalt" for s in stats)):
        raise ValueError("Unverified paving regression")
    return dict(surveys=stats, unknown=unknown, skipped=skipped, changes=modes, failed=failed)


def diagnostics(root, report, engines, worlds):
    a, b = [root / label for label in ("before", "after")]
    left, right = engines
    python(
        "ground_delta.py",
        a / "sites.json",
        a / "stands.json",
        b / "sites.json",
        b / "stands.json",
        root / "delta.json",
        "--before",
        left,
        a / "scene",
        a / "fixed.json",
        "--after",
        right,
        b / "scene",
        b / "fixed.json",
        "--inspect",
        "small-crossing",
        "--inspect",
        "unpaired-new",
    )
    node(right, "groundLanding.ts", root / "delta.json", root / "landing.json")
    overlap_review(root, report, engines, worlds)
    node(right, "overlapSupport.ts", root / "overlap.json", root / "support.json")
    sides, delta = read(b / "sides.json"), read(root / "delta.json")
    if [sides["reference"], sides["world"]] != worlds or [delta["before"], delta["after"]] != worlds:
        raise ValueError("Unpaired lateral or support results")
    replay = read(root / "landing.json")
    if replay["after"] != worlds[1] or replay["reviewed"] != delta["counts"].get("lost-clearance", 0):
        raise ValueError("Incomplete clearance review")
    raw = (root / "overlap.json").read_bytes()
    overlaps, support = json.loads(raw), read(root / "support.json")
    size = len(overlaps["sites"])
    if (
        [overlaps["baseline"], overlaps["world"]] != worlds
        or support["world"] != worlds[1]
        or support["reportSHA256"] != sha256(raw).hexdigest()
        or support["total"] != size
        or overlaps["summary"]["sites"] != size
        or len(support["checks"]) != size
        or any(row["index"] != i for i, row in enumerate(support["checks"]))
    ):
        raise ValueError("Incomplete overlap review")
    report.update(
        mode="full",
        sideCandidates=sides["summary"],
        offsets=delta["counts"],
        landing=replay["counts"],
        overlaps=overlaps["summary"],
    )


def summary(revisions, worlds, voids):
    if [voids["reference"], voids["world"]] != worlds:
        raise ValueError("Unpaired XZ results")
    # An existing opening can move or grow in one direction even if the
    # total count and total area both fall. Gate on the difference itself.
    added = [
        {k: row[k] for k in ("id", "addedXZ", "addedArea")}
        for row in voids["sites"]
        if row["addedArea"] >= voids["settings"]["minimum"]
    ]
    if len(added) != voids["summary"]["added"]:
        raise ValueError("Incomplete new ground openings")
    return {
        "schema": 1,
        "mode": "xz",
        "commits": revisions,
        "worlds": worlds,
        "xz": voids["summary"],
        "newOpenings": sorted(added, key=lambda item: -item["addedArea"]),
        "scope": "Only newly exposed ground projection is gated. Inspect lateral seams, supports, traffic and overlap candidates separately.",
    }


def step_summary(result, stream):
    """Publish only numbers and revision IDs. The two reports retain all source keys."""
    a, b = result["commits"]
    print("## 全校地面开口复核", file=stream)
    print(f"\n`{a[:12]}` → `{b[:12]}`", file=stream)
    count = len(result["newOpenings"])
    print(f"\n本版检出 {result['xz']['sites']} 处，按原位扣除旧开口后新增或外扩 **{count}** 处。", file=stream)
    print("每处新增投影面积达到 0.5 平方厘米即拦截。侧面、通行与闪烁需另查。", file=stream)
    check = result.get("courses")
    if check:
        print(f"\n重建远景路面共 {check['cells']} 个分区、{check['total']} 面，包含 {check['recut']} 个分割子面。", file=stream)
        if check["current"]:
            print("逐块与本次提交完全一致。", file=stream)
        else:
            print("**提交的远景路面与重算结果不符。** 在 engine 目录运行 "
                  "`python3 -B scripts/inspection/sitefit/bake_courses.py --write`，核对变化并一并提交。", file=stream)
    if "lawn" in result:
        lawn = result["lawn"]
        sites = sorted(lawn["sites"], key=lambda site: -site["area"])
        print(f"\n两版分别扣除遮挡后，草皮穿铺装从 {lawn['visible'][0]} 处变为 {lawn['visible'][1]} 处。"
              f"按同层位置和高差比较，新增或加重 **{len(sites)}** 处"
              f"（高出超过 {lawn['clearance'] * 1000:g} 毫米且面积至少 {lawn['minimum'] * 10000:g} 平方厘米）。", file=stream)
        if sites:
            print("\n| 草皮 X | 草皮 Z | 面积（平方厘米） | 最高穿出（毫米） |\n| ---: | ---: | ---: | ---: |", file=stream)
            for row in sites[:8]:
                x, _, z = row["point"]
                print(f"| {x:.4f} | {z:.4f} | {row['area'] * 10000:.2f} | {row['peak'] * 1000:.1f} |", file=stream)
        print("\n`overlap.json` 的 `visibleLawn` 保留两版可见位置和原面，`lawn.sites` 只列新增或加重。", file=stream)
    if "roadLinks" in result:
        links, colour = result["roadLinks"], result["pavingColour"]
        if links["diff"] is not None:
            left, right = links["surveys"]
            print(f"\n道路轴线 {left['roads']} → {right['roads']}，接点组 {left['links']} → {right['links']}，"
                  f"原共享接点失去静态依据 {links['diff']['lost']} 组。通行需另行实走。", file=stream)
        for key, section in colour["changes"].items():
            print(f"\n铺色 `{key}` 新增同源断色 {section['regressions']['segments']} 段，"
                  f"未配对 {section['unmatched']['segments']} 段。", file=stream)
        if links["unknown"] or colour["unknown"]:
            print("\n部分旧版依据缺失，详见 `summary.json` 的 `unknown`。", file=stream)
    if count:
        print("\n| X（米） | Z（米） | 新增面积（平方厘米） |\n| ---: | ---: | ---: |", file=stream)
        for row in result["newOpenings"][:8]:
            x, z = row["addedXZ"]
            print(f"| {x:.5f} | {z:.5f} | {row['addedArea'] * 10000:.3f} |", file=stream)
        print("\n按新增面积显示前 8 处。完整位置与原面见检查产物中的 `after/voids.json`。", file=stream)


def run(base, head, out, full, actions=False, streets=False):
    if not (ENGINE / "node_modules" / "tsx").is_dir():
        raise ValueError("Install engine dependencies before running ground review")
    revisions = [commit(key) for key in (base, head)]
    if revisions[0] == revisions[1]:
        raise ValueError("Choose two different commits; uncommitted edits are not included")
    out.mkdir(parents=True, exist_ok=False)
    with tempfile.TemporaryDirectory(dir=out, prefix="review-") as tmp:
        labels = ("before", "after")
        engines = [stage(rev, Path(tmp) / label, full or streets) for rev, label in zip(revisions, labels, strict=True)]
        same_coordinates(engines)
        worlds = [
            capture(engine, out / label, None if i == 0 else out / "before", full, streets)
            for i, (engine, label) in enumerate(zip(engines, labels, strict=True))
        ]
        result = summary(revisions, worlds, read(out / "after" / "voids.json"))
        if (out / "after/scene/masks.json").is_file():
            courses(engines[1], out / "after", result)
        elif any((out / label / "scene/capture.json").is_file() and (engine / COURSES).is_file()
                 for label, engine in zip(labels, engines, strict=True)):
            raise ValueError("Candidate missing the ground course survey")
        if full:
            diagnostics(out, result, engines, worlds)
        elif actions:
            overlap_review(out, result, engines, worlds)
        if full or streets:
            result["roadLinks"] = review_links(out, engines, worlds)
            result["pavingColour"] = review_colour(out, engines, worlds)
            result["scope"] = ("Openings, courses, " + ("lawn, " if full or actions else "")
                               + "and verified asphalt regressions are gated. "
                               "Static links do not prove passage. Check unresolved contacts separately.")
    with (out / "summary.json").open("x", encoding="utf-8") as f:
        json.dump(result, f, allow_nan=False, ensure_ascii=False, indent=2)
        f.write("\n")
    if actions:
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as stream:
            step_summary(result, stream)
    print("Results", out / "summary.json")
    print("New XZ openings", len(result["newOpenings"]))
    for row in result["newOpenings"][:20]:
        print("Review", row["id"], row["addedXZ"], row["addedArea"], "m²")
    if full or streets:
        print("Road links", result["roadLinks"]["diff"], "see after/road-links.json")
        print("Paving changes", result["pavingColour"]["changes"], "see after/paving-colour.json")
        for reason in result["roadLinks"]["unknown"] + result["pavingColour"]["unknown"]:
            print("Unknown", reason)
        if result["pavingColour"]["failed"]:
            print("New break at a previously unified asphalt contact. See after/paving-colour.json comparison.")
    if "courses" in result and not result["courses"]["current"]:
        print("Stale road courses. Rebuild from the mounted terrain, see after/course-survey.json.")
        return 1
    exposed = result.get("lawn", {}).get("sites", [])
    if exposed:
        print("New turf through paving", len(exposed), "see overlap.json")
        for row in exposed[:12]:
            print("Review", row["point"], row["area"], row["peak"])
    return int(bool(result["newOpenings"] or exposed or result.get("pavingColour", {}).get("failed")))


def main():
    cli = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    cli.add_argument("--base", required=True)
    cli.add_argument("--head", default="HEAD")
    cli.add_argument("--out", type=Path, required=True, help="fresh directory outside the repository")
    cli.add_argument("--full", action="store_true")
    cli.add_argument("--streets", action="store_true", help="compare road and material ownership using the same capture")
    cli.add_argument("--actions", action="store_true", help="also write the GitHub Actions step summary")
    args = cli.parse_args()
    if args.actions and not os.environ.get("GITHUB_STEP_SUMMARY"):
        cli.error("--actions requires GITHUB_STEP_SUMMARY")
    out = args.out.resolve()
    if out.is_relative_to(ROOT) or out.exists():
        cli.error("Use a new output directory outside the checkout")
    os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")
    try:
        return run(args.base, args.head, out, args.full, args.actions, args.streets)
    except (OSError, ValueError, tarfile.TarError, subprocess.CalledProcessError) as error:
        cli.error(str(error))


if __name__ == "__main__":
    raise SystemExit(main())
