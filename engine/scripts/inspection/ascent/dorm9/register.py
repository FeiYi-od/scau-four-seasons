# SPDX-License-Identifier: MIT
"""Join the archived R79 object table to actual exported GLB primitive and instance addresses."""
import argparse
from collections import Counter
import gzip
from hashlib import sha256
import json
import math
from pathlib import Path
import re
import struct

from pack import BASE,H,PACKET,xyz

SITE="taishan-dorm-09"
RULES=[
    ("door","宿舍门|阳台门|卫浴门|折页门|玻璃门"),
    ("sign","公寓门牌|层牌|公告栏|指引|提示"),
    ("light","灯具|灯管|台灯|墙灯"),
    ("roof","防水围檐"),("floor","真楼板|铺石|找平层|转接平台|瓷砖"),
    ("stair","西梯|东梯|梯井|石阶"),("window","墙身及双窗"),
    ("seat","座椅|长凳"),("bed","螺接钢制床"),("textile","床单|蚊帐|毛巾|晾晒|凉被"),
    ("cabinet","组合柜|衣柜|鞋架"),("bag","侧兜|背垫|拉链|书包|前袋|登机箱|帆布袋"),
    ("computer","笔记本 ·"),("cup","保温杯"),("stationery","书与文具|活页纸|便签|铅笔|眼镜"),
    ("plant","沿阶草|鹅掌柴|花盆|种植槽|绿植|绿萝|薄荷|莲座"),
    ("utility","独卫|雨水|空调|网口|天线|电箱"),("furniture","次级内景|桌垫|起居")]
HOSTS={
    "入口铺装整体找平层":"path","紫荆路至架空层 · 六列铺石":"path","通风架空层 · 柱廊":"base",
    "门厅 · 泰山9栋标识和石阶":"apron","架空层 · 学生公寓服务中心":"office",
    "敞开玻璃门 -1":"leaf-1","敞开玻璃门 1":"leaf1","公告栏 · 纸张和图钉":"notice",
    "305 · 宿舍门":"room.leaf","305 · 阳台门":"room.glass","305 · 瓷砖实缝":"f3.1.wing1",
    "登机箱两只":"room.case","鞋架 · 运动鞋和绿萝":"room.rack"}


def enrich(obj,entities):
    name=obj["name"].removeprefix("泰九 · ")
    layer=obj["collection"]
    obj["role"]=next((k for k,p in RULES if re.search(p,name)),obj["role"])
    numbered=re.search(r"(?:^| · )([2-7][0-9]{2}) · ",name)
    dedicated=bool(re.search(r"泰9 · 0[678][a-z]? ·",layer))
    flight=re.match(r"(西梯|东梯) · ([1-7]) 至 ([2-8])",name)
    level=re.search(r" · ([1-7])F$",layer)
    if numbered:
        obj["room"]=numbered[1]
    elif dedicated:
        obj["room"]="305"
    if "room" in obj:
        obj["floors"]=[int(obj["room"][0])]
    elif flight:
        obj["floors"]=[int(flight[2]),int(flight[3])]
    elif level:
        obj["floors"]=[int(level[1])]
    elif "· 01" in layer:
        obj["floors"]=[1]
    elif name.startswith("防水围檐"):
        obj["floors"]=[8]
    elif re.match("[2-7]层",name):
        obj["floors"]=[int(name[0])]
    else:
        # Shared signs and grade-level props may not carry a room code.
        # Estimate their floor from a single rigid seven-storey datum.
        lo,hi=(p[1] for p in obj["bounds"])
        obj["floors"]=[max(1,min(8,1+math.floor(((lo+hi)/2-BASE+.1)/H)))]
    key=HOSTS.get(name)
    chair=re.match(r"0([1-4]) · 座椅",name)
    if chair:
        key="room.chair"+chair[1]
    contacts=[]
    if key:
        obj["host"]="dorm9."+key
        contacts.append(obj["host"])
    if name=="305 · 宿舍门":
        contacts.extend(["dorm9.room."+k for k in ("handle","head","sill")])
    elif name=="305 · 阳台门":
        contacts.extend(["dorm9.room."+k for k in ("balsill","balhead")])
    elif name=="门厅 · 泰山9栋标识和石阶":
        contacts.extend(["dorm9.step"+str(i) for i in range(3)])
    elif flight:
        wing="west" if flight[1]=="西梯" else "east"
        prefix=f"dorm9.{wing}.f{flight[2]}."
        contacts=sorted(k for k in entities if k.startswith(prefix))
    if contacts:
        if not set(contacts).issubset(entities):
            raise ValueError(("Missing body",obj["name"]))
        obj["contacts"]=contacts
    obj["bounds"]=[[round(x,3) for x in p] for p in obj["bounds"]]
    obj.pop("rawTriangles",None)


def generate(study):
    src=json.loads(gzip.decompress((study/"components.json.gz").read_bytes()))
    glb=(study/"public/models/dorm9.glb.gz").read_bytes()
    if src["packet"]!=PACKET or src["glbSHA256"]!=sha256(glb).hexdigest():
        raise ValueError("Stale study")
    raw=gzip.decompress(glb)
    g=json.loads(raw[20:20+struct.unpack_from("<I",raw,12)[0]])
    bodies={e["id"] for e in json.loads((study/"pack.json").read_bytes())["entities"] if "body" in e}
    items=src["objects"]
    indexes={o["id"]:i for i,o in enumerate(items)}
    for node in g["nodes"]:
        name=node["name"]
        ids=node["extras"]["sourceIds"]
        if ids!=src["batches"][name]:
            raise ValueError("Mismatched node order")
        instanced=node.get("extensions",{}).get("EXT_mesh_gpu_instancing")
        if instanced and g["accessors"][instanced["attributes"]["TRANSLATION"]]["count"]!=len(ids):
            raise ValueError("Mismatched instance count")
        for j,key in enumerate(ids):
            obj=items[indexes[key]]
            if "draw" in obj:
                raise ValueError("Repeated source ID")
            obj["draw"]=[]
            for k,primitive in enumerate(g["meshes"][node["mesh"]]["primitives"]):
                n=g["accessors"][primitive["indices"]]["count"]
                if n%3 or n<=0:
                    raise ValueError("Invalid GLB primitive")
                draw=dict(node=name,primitive=k,firstFace=0,faces=n//3)
                if instanced:
                    draw["instance"]=j
                    if j:
                        obj["instanceOf"]=indexes[ids[0]]
                obj["draw"].append(draw)
            enrich(obj,bodies)
    if len(indexes)!=1559 or any(not o.get("draw") for o in items):
        raise ValueError("Unresolved R79 source")
    body={k:src[k] for k in ("schema","id","glbSHA256","materials","objects")}
    data=gzip.compress(json.dumps(body,ensure_ascii=False,separators=(",",":")).encode(),mtime=0)
    site=dict(id=SITE,asset="dorm9",name="泰山九栋 · 泰山 9 栋学生宿舍",zone="taishan",
              codes=src["codes"],collection="R60 · 泰山公寓",parcel="205502451",sha256=src["sha256"],
              glbSHA256=src["glbSHA256"],digest=sha256(data).hexdigest(),bytes=len(data),pivot=xyz(0,0,0),
              bounds=[[fn(o["bounds"][i][j] for o in items) for j in range(3)] for i,fn in enumerate([min,max])],
              counts=dict(objects=len(items),meshes=len(items),triangles=sum(o["triangles"] for o in items),
                          roles=dict(Counter(o["role"]for o in items))))
    return dict(schema=1,coordinateFrame=src["coordinateFrame"],datum=src["datum"],sites=[site]),data


if __name__=="__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("study",type=Path)
    cli.add_argument("out",type=Path)
    cli.add_argument("--check",action="store_true")
    args=cli.parse_args()
    index,payload=generate(args.study)
    part=args.out/(SITE+".json.gz")
    meta=args.out/"index.json"
    if args.check:
        if json.loads(meta.read_bytes())!=index or part.read_bytes()!=payload:
            raise ValueError("Stale component page")
    else:
        args.out.mkdir(parents=True)
        meta.write_text(json.dumps(index,ensure_ascii=False,indent=2)+"\n")
        part.write_bytes(payload)
    print(index["sites"][0]["counts"],len(payload))
