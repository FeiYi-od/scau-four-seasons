# SPDX-License-Identifier: GPL-3.0-only
"""Rebuild grade-dependent street, ground and planting bindings outside the checkout.

Look up the selected campus in a disposable workspace. Generate the small
tables from source, then load those exact tables before measuring the next
stage. No network, git checkout, browser, original Blender files or deploy.
"""

import argparse
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ENGINE = Path(__file__).resolve().parents[2] / "engine"
ATLAS = Path("content/campus/atlas.json")
TOOLS = Path("scripts/inspection/sitefit")
TILES = {
    "streets": "src/adapters/streetDecks.json",
    "verges": "src/view/roadSurfaces.json",
    "gate": "src/view/grounds/huijingJoints.json",
    "roots": "src/view/botany/pathRoots.json",
    "inlays": "src/view/grounds/inlays.json",
    "welds": "src/view/grounds/roadWelds.json",
    "joins": "src/view/grounds/gradeJoins.json",
    "courses": "src/view/grounds/roadCourses.json",
    "trees": "src/view/botany/westRoots.json",
}


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def snapshot(root):
    return {str(file): digest(root / file) for file in (ATLAS, *TILES.values())}


def request(folder, root):
    target = folder.resolve()
    if target.is_relative_to(root.resolve()) or folder.is_symlink():
        raise ValueError("choose a fresh output folder outside engine/")
    target.mkdir(parents=True, exist_ok=True)
    if any(target.iterdir()):
        raise ValueError("output must be empty")
    return target


def stage(root, engine):
    # Imports must resolve the newly baked TS/JSON, including imports made
    # by tsx itself. A symlink to the main src/ would use stale bindings.
    engine.mkdir()
    for name in ("src", "scripts"):
        shutil.copytree(
            root / name,
            engine / name,
            ignore=shutil.ignore_patterns("__pycache__", ".pytest_cache", ".DS_Store"),
        )
    for name in ("public", "content", "next", "node_modules", "package.json", "tsconfig.json"):
        src = root / name
        (engine / name).symlink_to(src, target_is_directory=src.is_dir())
    for name in ("game", "tools", "src"):
        if (root.parent / name).is_dir():
            (engine.parent / name).symlink_to(root.parent / name, target_is_directory=True)


def replace(engine, key, product):
    dst = engine / TILES[key]
    if dst.resolve() != dst or not dst.is_file() or not product.is_file() or product.is_symlink():
        raise ValueError(f"unsafe or incomplete binding {key}")
    json.loads(product.read_bytes())
    product.replace(dst)


def bake(engine, tmp, seed):
    def run(*args):
        subprocess.run(args, check=True, cwd=engine, env={**os.environ, "OPENBLAS_NUM_THREADS": "1"})

    def ts(script, *args):
        run("node", "--import", "tsx", script, *args)

    def py(script, *args):
        run(sys.executable, "-B", TOOLS / script, *args)

    def product(key):
        return tmp / Path(TILES[key]).name

    def collect(key, script, *args):
        py(script, *args, "--out", product(key))
        replace(engine, key, product(key))

    py("street_decks.py", "--engine", engine, product("streets"))
    replace(engine, "streets", product("streets"))
    fixed = tmp / "fixed.json"
    ts(TOOLS / "survey.ts", fixed)
    # The old paint is not a source. Starting with --source-road also lets a
    # changed sitefit be repaired while its former dependent decals are off.
    ts(TOOLS / "capture.ts", tmp / "scene", "450", "-1120", "1450", "760", "3", "--source-road")
    collect("verges", "east_verges.py", tmp)
    ts(TOOLS / "capture.ts", tmp / "gate", "880", "594", "964", "651", ".25", "--source-road")
    collect("gate", "huijing_joints.py", tmp / "gate")
    collect("roots", "path_roots.py", tmp)
    ts("scripts/inspection/ground-survey/inlays.ts", product("inlays"))
    replace(engine, "inlays", product("inlays"))
    if seed:
        return {}
    ts(TOOLS / "bakeRoadWelds.ts", product("welds"))
    replace(engine, "welds", product("welds"))
    area = ("-1600", "-1152", "1600", "832", "2", "--authoring")
    # Pair the mounted source and the terminal grade before any old binding
    # is applied. Resolve the settled corners before transferring L1/L2.
    with tempfile.TemporaryDirectory(dir=tmp) as stage_dir:
        survey, live = tmp / "survey", Path(stage_dir) / "live"
        ts(TOOLS / "capture.ts", survey, *area, "--substrate", "--paired")
        ts(TOOLS / "capture.ts", live, *area, "--courses", "--unseated")
        run(
            sys.executable,
            "-B",
            Path(__file__).with_name("bind_grade.py").resolve(),
            "--root",
            engine,
            "--fixed",
            fixed,
            "--survey",
            survey,
            "--client",
            live,
            "--out",
            product("joins"),
        )
        replace(engine, "joins", product("joins"))
    scene, report = tmp / "scene-fitted", tmp / "courses.json"
    ts(TOOLS / "capture.ts", scene, *area, "--courses")
    collect(
        "courses",
        "bake_courses.py",
        "--root",
        engine,
        "--capture",
        scene,
        "--survey",
        fixed,
        "--report",
        report,
        "--write",
    )
    r = json.loads(report.read_bytes())
    capture = json.loads((scene / "capture.json").read_bytes())
    if r["world"] != capture["authoringWorld"] or r["relief"] != capture["layers"][-1]["sha256"]:
        raise ValueError("captured a different grade")
    # Soil can be split again when seating the paving. Evaluate the tree
    # openings on those final triangles, never on the unseated pair.
    trees = tmp / "tree-roots.json"
    ts("scripts/inspection/library/tree-roots.ts", trees)
    run(
        sys.executable,
        "-B",
        Path(__file__).with_name("west_roots.py").resolve(),
        "--root",
        engine,
        "--survey",
        survey,
        "--client",
        scene,
        "--fixed",
        fixed,
        "--trees",
        trees,
        "--strict",
        "--out",
        product("trees"),
    )
    replace(engine, "trees", product("trees"))
    return {k: r[k] for k in ("world", "geometry", "relief", "total", "recut")}


def export(out, engine, inputs, seed, observation):
    target = out / "engine"
    rows = []
    for key, name in TILES.items():
        if seed and key in {"courses", "welds", "joins", "trees"}:
            continue
        src = engine / name
        dst = target / name
        dst.parent.mkdir(parents=True, exist_ok=True)
        with dst.open("xb") as stream:
            stream.write(src.read_bytes())
        value = digest(src)
        if digest(dst) != value:
            raise ValueError("candidate checksum differs")
        rows.append({"file": name, "before": inputs[name], "after": value})
    report = {
        "phase": "seed" if seed else "fitted",
        "atlas": inputs[str(ATLAS)],
        "observed": observation,
        "files": rows,
        "changed": [r["file"] for r in rows if r["before"] != r["after"]],
    }
    with (out / "bindings.json").open("x") as stream:
        json.dump(report, stream, ensure_ascii=False, indent=2)
        stream.write("\n")
    return report


def rebuild(out, seed=False, root=ENGINE):
    if not (root / "node_modules/tsx").is_dir():
        raise ValueError("install the locked engine dependencies with npm ci")
    dest = request(out, root)
    inputs = snapshot(root)
    with tempfile.TemporaryDirectory(dir=dest) as folder:
        tmp = Path(folder).resolve()
        candidate = tmp / "engine"
        stage(root.resolve(), candidate)
        measured = bake(candidate, tmp, seed)
        if snapshot(root) != inputs:
            raise ValueError("inputs changed during the bake, rerun on a consistent tree")
        return export(dest, candidate, inputs, seed, measured)


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--out", required=True, type=Path)
    cli.add_argument("--seed", action="store_true", help="only rebuild source overlays, before relief")
    cli.add_argument("--verify", action="store_true", help="require byte-for-byte match with checkout")
    args = cli.parse_args()
    report = rebuild(args.out, args.seed)
    print(json.dumps(report, ensure_ascii=False))
    if args.verify and report["changed"]:
        raise SystemExit("Stale street bindings. See bindings.json in the output folder.")


if __name__ == "__main__":
    main()
