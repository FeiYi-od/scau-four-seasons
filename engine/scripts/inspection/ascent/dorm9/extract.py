# SPDX-License-Identifier: MIT
"""Read R79's original R60 Taishan dormitory without loading the full scene or saving a Blend."""
import argparse
from collections import Counter
import json
from pathlib import Path
import sys

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from r79_blender import DATUM, FRAME, SCENE, digest, export, save

NAME = "R60 · 泰山公寓"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("out", type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index("--")+1:])
    if bpy.data.filepath or not bpy.app.background:
        raise ValueError("Use a new background process with an empty scene")
    expected = json.loads(Path("content/authoring/r79.json").read_bytes())["blend"]
    if digest(args.source) != expected:
        raise ValueError("R79 master hash mismatch")
    args.out.mkdir(parents=True)
    with bpy.data.libraries.load(str(args.source.resolve()), link=True) as (source, target):
        if SCENE not in source.scenes or NAME not in source.collections:
            raise ValueError("Missing R79 dormitory")
        target.collections = [NAME]
    col, = target.collections
    bpy.context.scene.collection.children.link(col)
    bpy.context.view_layer.update()
    graph = bpy.context.evaluated_depsgraph_get()
    inventory = []
    for c in [col, *col.children_recursive]:
        objects = list(c.objects)
        inventory.append(dict(name=c.name, types=dict(Counter(o.type for o in objects)),
            render=not c.hide_render, viewport=not c.hide_viewport,
            triangles=sum(len(o.data.loop_triangles) for o in objects if o.type=="MESH"),
            parents=sorted(set(o.parent.name for o in objects if o.parent)),
            modifiers=sum(1 for o in objects if o.modifiers)))
    save(args.out/"inventory.json",inventory)
    print(len(inventory),sum(x["triangles"] for x in inventory),flush=True)
    header = dict(schema=1,sha256=expected,geometry="raw",scene=SCENE,
                  coordinateFrame=FRAME,datum=DATUM,keys=["205502451"])
    record=export("taishan-dorm-09","taishan",["TS-021"],None,col,[],header,
                  graph,args.out,mesh_only=True,expand=True)
    save(args.out/"index.json",dict(**header,sites=[record]))


if __name__ == "__main__":
    main()
