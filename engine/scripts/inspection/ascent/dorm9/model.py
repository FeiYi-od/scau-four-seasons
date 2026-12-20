# SPDX-License-Identifier: MIT
"""Compile all original R79 dorm geometry as a standard GLB and provenance page."""
import argparse
import gzip
import json
from pathlib import Path
import sys
from hashlib import sha256

sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
from eastlab import model as codec

SITE="taishan-dorm-09"

def shade(m):
    name=(m["name"] or "").split("/")[-1].strip().split(".")[0]
    if name in ["清玻","压花玻璃","灰窗"]:
        return 1
    if name in ["地灯","室内灯","工作灯","绿信号"]:
        return 2
    return 3 if m["metallic"]>.44 else 0

def section(tag,obj):
    layer=obj.get("collection","")
    if "层牌" in obj["name"] or "公寓门牌" in obj["name"]:
        return "sign"
    if any(k in layer for k in ["· 06a","· 06b","· 06c","· 07","· 08"]) or "次级内景" in obj["name"]:
        return "lab"
    if "晾晒" in layer or "花槽" in layer:
        return "plant"
    return "structure"

def compile_model(args):
    if args.out.exists():
        raise ValueError("Select a new study folder")
    src=json.loads((args.folder/(SITE+".json")).read_bytes())
    if src["sha256"]!=json.loads(Path("content/authoring/r79.json").read_bytes())["blend"] or src["keys"]!=["205502451"]:
        raise ValueError("Different source")
    codec.encode(args,packets=(SITE,),asset="dorm9",generator="Wushan • Dorm 9",
                 include=lambda tag,obj:True,classify=shade,section_for=section)
    info=json.loads((args.out/"projection.json").read_bytes())
    mounted={key for values in info["batches"].values() for key in values}
    if mounted!={o["id"] for o in src["objects"]} or info["visible"]+info["zero"]!=src["counts"]["triangles"]:
        raise ValueError("Incomplete object coverage")
    raw=dict(schema=1,id=SITE,asset="dorm9",codes=src["codes"],parcel=src["keys"][0],
             sha256=src["sha256"],glbSHA256=info["sha256"],packet=src["binarySha256"],
             coordinateFrame=src["coordinateFrame"],datum=src["datum"],materials=[m["name"] for m in src["materials"]],
             objects=src["objects"],batches=info["batches"])
    page=gzip.compress(json.dumps(raw,ensure_ascii=False,separators=(",",":")).encode(),mtime=0)
    (args.out/"components.json.gz").write_bytes(page)
    print("component page",len(page),sha256(page).hexdigest())

if __name__=="__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("folder",type=Path)
    cli.add_argument("out",type=Path)
    compile_model(cli.parse_args())
