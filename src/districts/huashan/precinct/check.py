# SPDX-License-Identifier: GPL-3.0-only
"""Check source inputs on CI, and optionally exported files on the authoring machine."""

import json
import math
import struct
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]
sys.path.insert(0, str(ROOT / "tools/gamekit"))
import huashan_colleges as colleges
import huashan_sport as sport
import huashan_dorms as dorm
import huashan_north as north
import huashan_south as south


def main():
    g = json.loads((ROOT / "src/campus/terrain74/inputs/geo/base.json").read_text("utf8"))
    rec = {r["id"]: r for r in g["buildings"]}
    for i in list(colleges.IDS) + sport.IDS + dorm.IDS + north.IDS + south.IDS + [613986275]:
        assert i in rec and rec[i]["xy"][0] == rec[i]["xy"][-1], i
    assert [rec[i]["center"] for i in colleges.IDS] == [[-1184.286, 53.326], [-1113.754, 59.706]]
    assert {693294863, 693383728, *sport.COURTS} <= {r["id"] for r in g["sport"]}
    assert {613986269, 871201137, 1062376768, 1062376769} <= {r["id"] for r in g["roads"]}
    assert any(r["id"] == 875393864 for r in g["land"])
    assert any(r["id"] == 613986283 for r in g["water"])
    for p in HERE.glob("*.py"):
        compile(p.read_text("utf-8-sig"), str(p), "exec")
    print("Huashan inputs OK")
    if len(sys.argv) == 1:
        return
    root = Path(sys.argv[1])
    glb = root / "Huashan.glb"
    with glb.open("rb") as f:
        magic, version, size, n, chunk = struct.unpack("<4sIII4s", f.read(20))
        assert magic == b"glTF" and version == 2 and size == glb.stat().st_size and chunk == b"JSON"
        data = json.loads(f.read(n))
        length, tag = struct.unpack("<I4s", f.read(8))
        assert tag == b"BIN\x00" and length + f.tell() == size
    assert not any("uri" in x for k in ("buffers", "images") for x in data.get(k, []))
    assert not any("远景配景" in o.get("name", "") for o in data["nodes"] + data["meshes"]), (
        "12、13 栋单楼远景污染分区"
    )
    assert any(o.get("name", "").startswith("西湖人行桥 613986242") for o in data["nodes"])
    assert any("圆塔" in o.get("name", "") for o in data["nodes"])
    for label in ("西看台南侧", "西看台中段", "西看台北侧", "分类驿站", "107", "109"):
        assert any(label in o.get("name", "") for o in data["nodes"]), label
    tags = {o["name"].split("_")[0] for o in data["nodes"]}
    for p, n in [("LY", 3), ("C2", 4), ("C3", 4)]:
        assert all(p + str(i) in tags for i in range(1, n + 1))
    assert {"ALT", "C2X", "C3X", "AC1", "ACX"} <= tags
    views = json.loads((root / "views.json").read_text("utf8"))
    assert len(views) == 45
    for name, (eye, at, lens, _) in views.items():
        assert math.dist(eye, at) > 1 and lens > 0
        f = root / "views" / (name + ".jpg")
        assert f.stat().st_size > 8000, name
    assert (root / "Huashan.blend").stat().st_size > 1000000
    print("Huashan GLB /", len(data["nodes"]), "nodes /", len(views), "views OK")


if __name__ == "__main__":
    main()
