# SPDX-License-Identifier: MIT
"""Extract R79's retained R60 east laboratory in the same ENU frame as the new districts."""
import argparse
from collections import Counter
import json
from pathlib import Path
import sys

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
from r79_blender import DATUM, FRAME, SCENE, digest, export, save

LAB = "R60 · 东区实验楼"
ELEVATOR = "R60 · 东实主梯"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--catalog", type=Path, default=Path("content/authoring/r79.json"))
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    if bpy.data.filepath or not bpy.app.background:
        raise ValueError("Use a clean background session with no file open")
    path = args.source.resolve()
    out = args.out.resolve() / "lab"
    out.mkdir(parents=True, exist_ok=True)
    manifest = json.loads(args.catalog.read_text(encoding="utf-8"))
    sha = digest(path)
    if sha != manifest["blend"]:
        raise ValueError("The Blender file does not match the R79 catalog")
    with bpy.data.libraries.load(str(path), link=True) as (source, target):
        if SCENE not in source.scenes:
            raise ValueError("R79 scene missing")
        target.collections = [LAB, ELEVATOR]
    lab, lift = target.collections
    collections = {"taishan-eastlab": lab}
    if lift not in list(lab.children_recursive):
        collections["taishan-eastlab-lift"] = lift
    for col in collections.values():
        bpy.context.scene.collection.children.link(col)
        print(col.name, [c.name for c in col.children],
              Counter(obj.type for obj in col.all_objects), flush=True)
    bpy.context.view_layer.update()
    graph = bpy.context.evaluated_depsgraph_get()
    header = dict(schema=1, sha256=sha, geometry="raw", scene=SCENE,
                  coordinateFrame=FRAME, datum=DATUM, keys=["205381523"])
    sites = []
    for site, col in collections.items():
        sites.append(export(site, "taishan", ["TS-006"], None, col, [], header,
                            graph, out, mesh_only=True, expand=True))
    save(out / "index.json", dict(**header, sites=sites))


if __name__ == "__main__":
    main()
