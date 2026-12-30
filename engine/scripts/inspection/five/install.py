# SPDX-License-Identifier: GPL-3.0-only
"""Build the five district arrivals and their signed contact and source pages.

Run from engine/. The input consists of site surveys and the corresponding
flat GLB files. The previous terrain body and every unrelated cut are immutable.
"""
import argparse
from hashlib import sha256
import gzip
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path[:0] = [str(ROOT / p) for p in ("scripts", "scripts/campus", "scripts/inspection")]
from common import binary, compact, zipped
from surface import contact_pages
from place_names import bind_district_entries
from inspection.districts.registry import record
from inspection.gzip_stamp import pinned
from inspection.sitefit.fixed import Model, read, require
from inspection.shells import unpack

ATLAS = Path("content/campus/atlas.json")
RELIEF = "campus/relief.bin.gz"
LAYER = "campus/five.bin.gz"
PACK = Path("content/packs/campus.five.json")
BOOK = Path("content/authoring/districts/index.json")
LINKS = Path("content/campus/links.json")
CHECKS = Path("content/campus/checkpoints.json")
PREVIOUS = "4ff8c0731c245ffa447b145fbb38c08d0e38a071452f63f4a93de4991c6e03a3"
BODY = "109638a4689b4b8f4e0dffbb2cd1a2b58a73a4ed75e3131b0ffe307abeb2c7f3"
SITES = {
    "piaoxiang73": ("taishan", "飘香路 · 北门管控口", ["飘香路北门", "泰山飘香路", "北门管控口"],
                    "src/districts/taishan/piaoxiang_north_gate", "沿现役车道接入岗亭与围挡，保留原行车通道。"),
    "heyuan77": ("qilin_south", "荷园饭堂", ["荷园", "荷园食堂", "启林南饭堂"],
                 "engine/scripts/inspection/heyuan", "临街入口、中庭和餐厅按原模型复建，按两侧道路高差接坡。"),
    "house15": ("history", "十五号楼", ["十五号楼西门", "15号楼", "历史建筑区十五号楼"],
                "models/house15", "四层外观、屋顶、两侧门阶及顺坡散水，门扇闭合。"),
    "sanjiao89": ("songshan", "三角市便民服务站", ["三角市便民站", "三角市木屋", "三角市维修铺"],
                  "models/sanjiao_service", "广场东端木屋、维修铺及作业坪，保留原综合楼。"),
    "heishan90": ("south", "黑山 12 栋南巷", ["黑山十二栋", "黑山12栋", "黑山南巷"],
                  "models/heishan_lane", "原宿舍南侧步道、车位与沿坡铺装，保留原门廊及楼梯。"),
}
LOTS = {"house15": ("LS-013", "383469181"), "heyuan77": ("QN-006", "205491391")}


def digest(data):
    return sha256(data).hexdigest()


def pretty(data):
    return json.dumps(data, ensure_ascii=False, allow_nan=False, indent=2).encode() + b"\n"


def ref(path, data):
    return dict(path=path, bytes=len(data), sha256=digest(data))


def state():
    program = """
        import {compile} from './src/content/compiler.ts'
        import {loadSources} from './src/content/load.ts'
        const d=compile(loadSources('campus'),'campus')
        console.log(JSON.stringify({key:d.compatibility,version:d.version,approvals:d.upgrades?.length??0}))
    """
    out = subprocess.check_output(["node", "--import", "tsx", "--input-type=module", "-e", program], text=True)
    return json.loads(out.splitlines()[-1])


def roles_for(key, parts):
    # The common register reads Chinese labels. Some authors instead use
    # stable English draw IDs or split objects by paint, not by material use.
    result = {}
    for part in parts:
        uid, name = part["id"], part["name"]
        role = None
        if key == "house15":
            tokens = uid.split(".")
            for label, terms in (
                ("roof", {"Roof","Canopy","PorchRoof"}),
                ("entry", {"DoorGlass","DoorHead","DoorJamb","Handle","Threshold"}),
                ("appliance", {"AC"}),
                ("window", {"Mullion","Transom","Sill","SillDrip","Grille","Leaf","Reveal"}),
                ("stair", {"Landing","Step","StepEdge"}),
                ("wall", {"Masonry","Dado"}),
                ("sign", {"WallPlaque","DoorCode","No15"}),
                ("floor", {"apron"}),
            ):
                if terms.intersection(tokens):
                    role = label
                    break
        elif key == "sanjiao89":
            role = {"tiles":"roof","awning":"roof","furniture":"furniture",
                    "windows":"window","lightbox":"sign"}.get(uid.split(".")[1].split("-")[0])
        elif key == "heishan90" and name.startswith(("复叶枝","细叶绿篱")):
            role = "plant"
        elif key == "heyuan77" and "四人台" in name:
            role = "furniture"
        elif key == "piaoxiang73" and uid.startswith(("piaoxiang73.b01.","piaoxiang73.b05.")):
            role = "floor"
        if role:
            result[uid] = role
    return result


def source_page(work, book, site, asset, owner, arrival):
    """Derive face ranges and per-instance bounds from the actual published model."""
    key = site["key"]
    area, title, _, origin, note = SITES[key]
    label = area.replace("_", "-")+"-"+key
    f = Path("public") / asset["path"]
    data = f.read_bytes()
    # Never read the previous model's draw table while replacing that model.
    path = work / f
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    (work/BOOK).parent.mkdir(parents=True)
    (work/BOOK).write_bytes(pretty(dict(schema=1, sites=[])))
    model = Model(dict(**asset, origins=[site["p"]], rawBytes=len(gzip.decompress(data))), work)
    parts, seen = [], set()
    for part in model.parts():
        name = part.node["name"]
        require(name and name not in seen and not part.order, "Use one named node for each draw: "+name)
        seen.add(name)
        require(len(part.spans) > 0, "Missing source identity: "+name)
        labels = part.node.get("extras", {}).get("sourceNames", [])
        offset = 0
        points = None if part.repeated else part.positions()
        for i,(start, count, uid) in enumerate(part.spans):
            instance = part.repeated
            require(start == (0 if instance else offset) and count > 0 and 0 < len(uid) <= 100, uid)
            offset += count
            pos = part.positions(i) if instance else points
            xyz = pos[part.index[start:start+count].ravel()]
            text = labels[i] if isinstance(labels,list) and i < len(labels) else uid
            item = dict(id=uid, asset=key, name=text, faces=count, node=name,
                        min=xyz.min(0).round(5).tolist(), max=xyz.max(0).round(5).tolist())
            item.update(instance=i) if instance else item.update(firstFace=start)
            parts.append(item)
        require(offset == len(part.index)*part.copies, "Incomplete face coverage: "+name)
    code, parcel = LOTS.get(key, (None,None))
    # Bind each packet to its site input and to the exact GLB bytes separately.
    signature = digest((HERE/key/"site.json").read_bytes())
    entry = record(work, site=label, area=area, name=title, codes=[code] if code else [],
                   owner=owner, anchors=[arrival], origin=f"engine/scripts/inspection/five/{key}/site.json / {origin}",
                   signature=signature,
                   asset=asset, parts=parts, parcel=parcel, note=note, roles=roles_for(key,parts))
    if code:
        entry.update(buildingGroup="five", occupancy="indoor-model" if key=="heyuan77" else "exterior-model")
    file = BOOK.parent / (label+".json.gz")
    page = pinned((work/file).read_bytes())
    entry.update(digest=digest(page), bytes=len(page))
    book["sites"].append(entry)
    print(key, len(data), "B,", len(parts), "parts,", sum(p["faces"] for p in parts), "triangles", flush=True)
    return entry, file, page


def physical(site, head, body):
    """Quantize once in game centimetres, then use the campus 32 m grid."""
    key = site["key"]
    taken = set()
    for source,kind in (("support","floor"), ("walls","wall")):
        faces = np.array(site[source],dtype=float).reshape(-1,3,3)
        require(len(faces) and np.isfinite(faces).all(), "Empty or invalid "+key+" "+source)
        points = np.rint(faces*100).astype(np.int64)
        n = np.cross(points[:,1]-points[:,0],points[:,2]-points[:,0])
        keep = []
        for i in np.flatnonzero(n[:,1]!=0 if source=="support" else np.any(n!=0,axis=1)):
            face = tuple(sorted(map(tuple,points[i].tolist())))
            if face not in taken:
                taken.add(face)
                keep.append(i)
        name = "five-"+key+"-"+kind
        require(keep, "Missing contact group "+name)
        for row, raw in contact_pages(kind,points[keep]*.01):
            row[2] = name
            head["pages"].append(row)
            body.append(raw)
        if source=="support":
            head["supports"].append(name)
        head["materials"][name] = "stone"


def cuts(site, head, stamp):
    key = site["key"]
    cut = {k:site.get(k,[]) for k in ("physical","render","trees","grid")}
    if key in LOTS:
        old = read(HERE/"retire"/(key+".json"))
        require(old["physical"] and old["render"] and old["retire"]==["campus.plot."+LOTS[key][1]+".roof"],
                "Missing old building: "+key)
        for k in ("physical","render"):
            cut[k] = old[k] + cut[k]
        cut["retire"] = old["retire"]
    if not any(cut.values()):
        return
    if cut["trees"]:
        cut["retainRootSplits"] = True
    if not cut["render"]:
        require(cut["trees"] and not cut["grid"] and not cut["physical"], "Unsigned cut "+key)
    area = SITES[key][0]
    cut.update(site=area.replace("_","-")+"-"+key, asset=key, sha256=stamp)
    head.setdefault("placements",[]).append(cut)


def seal(atlas, head, body, files):
    """Append one signed parent without changing the relief triangles."""
    current = atlas["layers"][-1]
    target = Path("public") / RELIEF
    original = target.read_bytes()
    require(current == ref(RELIEF, original), "Relief payload differs from atlas")
    h, terrain = unpack(gzip.decompress(original))
    spec = h["relief"]
    refs = [[r["path"],r["sha256"]] for r in [atlas["cover"],atlas["finishes"],*atlas["layers"][:-1]]]
    require(digest(terrain)==BODY and spec["parents"]==refs,"Wrong terrain or layer order")
    if atlas["layers"][-2]["path"]==LAYER:
        previous = atlas["layers"].pop(-2)
        require(previous == ref(LAYER,(Path("public")/LAYER).read_bytes()), "Unverified prior packet")
        spec["parents"].pop()
    require(atlas["layers"][-2]["path"]=="campus/buildings.bin.gz" and
            digest(pinned(zipped(binary(h, terrain))))==PREVIOUS, "Re-survey the parent relief before rebuilding")
    layer = pinned(zipped(binary(head,b"".join(body))))
    files[Path("public")/LAYER] = layer
    spec["parents"].append([LAYER,digest(layer)])
    payload = pinned(zipped(binary(h,terrain)))
    files[target] = payload
    atlas["layers"][-1:] = [ref(LAYER,layer),ref(RELIEF,payload)]
    files[ATLAS] = compact(atlas)+b"\n"
    moved = {t[0] for s in head.get("placements",[]) for t in s["trees"]}
    for name in ("src/view/grounds/gradeJoins.json","src/view/botany/westRoots.json"):
        path = Path(name)
        raw = path.read_bytes()
        book = json.loads(raw)
        require(book["relief"]==current["sha256"] and not moved.intersection(r["row"] for r in book.get("roots",[])),
                "Re-survey graded trees: "+name)
        for site in head.get("placements",[]):
            for chunk in site["render"]:
                for row in book.get("rows",[]):
                    if row["page"]!=chunk["page"] or row["chunk"]!=chunk["chunk"]:
                        continue
                    parents = {c[1] for c in row["corners"]} | {f[1] for f in row["fans"]}
                    require(not any(i<=f<i+n for i,n in chunk["drop"] for f in parents)
                            and not any(k//3 in parents for k,_,_ in chunk["lower"]), "Retired grade source")
        files[path] = raw.replace(current["sha256"].encode(),digest(payload).encode(),1)
    print("Five",len(layer),"B",len(head["pages"]),"pages. Relief",digest(payload),flush=True)


def assemble(keys, folder):
    atlas = read(ATLAS)
    architecture, = [l for l in atlas["layers"] if l["path"]=="campus/architecture.bin.gz"]
    head = dict(schema=1, name="five", geometry=atlas["geometry"]["sha256"], contact=atlas["contact"]["sha256"],
                pages=[], supports=[], materials={}, regions={}, models={})
    body, files, changes = [], {}, []
    pack = dict(schema=1, id="campus.five", map="campus", title="校园街巷与公共建筑", requires=[],
                models={}, entities=[], paths=[])
    book = read(BOOK)
    book["sites"] = [s for s in book["sites"] if s["asset"] not in SITES]
    for key in keys:
        site = read(HERE/key/"site.json")
        require(site["key"]==key, "Unexpected site")
        area, title, aliases, _, _ = SITES[key]
        path = "models/"+key+".glb.gz"
        asset = dict(asset=key, **ref(path,(Path("public")/path).read_bytes()))
        owner = "district."+key
        anchor = owner+".arrival"
        pack["models"][key] = path
        pack["entities"].append(dict(id=owner, name=title, p=site["p"], view=dict(kind="model",asset=key)))
        location = dict(travel=True, target=site["target"], aliases=aliases)
        pack["entities"].append(dict(id=anchor, name=title, p=site["entry"], tags=["district."+area], anchor=location))
        points = site["road"]
        require(len(points)>=2 and points[-1]==site["entry"], "Approach must end at arrival: "+key)
        pack["paths"].append(dict(id="walk."+anchor, destination=anchor, site=key, walkOnly=True, points=points))
        entry, file, page = source_page(folder/key, book, site, asset, owner, anchor)
        files[file] = page
        lo, hi = np.asarray(entry["bounds"])
        extent = np.array(site["bounds"])
        require(extent.shape==(4,) and np.all(extent[:2]<=lo[[0,2]]+.02) and np.all(extent[2:]>=hi[[0,2]]-.02),
                f"{key}: streamed bounds {extent} miss geometry {lo}, {hi}")
        head["regions"][key] = np.r_[np.floor(lo[[0,2]]),np.ceil(hi[[0,2]])].astype(int).tolist()
        head["models"][key] = asset["sha256"]
        cuts(site,head,asset["sha256"])
        physical(site,head,body)
        # Migration applies only at the edited parcel and its affected roots.
        vertices = [lo,hi,site["entry"],*np.array(site["support"]+site["walls"]).reshape(-1,3)]
        for move in site.get("trees",[]):
            vertices.extend(np.array(move[1:]).reshape(2,3)*.01)
        if key in LOTS:
            parcel = LOTS[key][1]
            plot, = [p for p in read("content/campus/plots.json") if p["key"]==parcel]
            low, high = (-5.2,17) if key=="house15" else (-20.5,-1)
            vertices.extend([x,y,z] for polygon in plot["shape"] for x,z in polygon[0] for y in (low,high))
        lower = np.min(vertices, axis=0)-[.5,2,.5]
        upper = np.max(vertices, axis=0)+[.5,2,.5]
        changes.append(dict(bounds=[lower.round(3).tolist(),upper.round(3).tolist()],fallback=anchor))
    if "placements" in head:
        head["parentLayer"] = architecture["sha256"]
    seal(atlas,head,body,files)
    book["sites"].sort(key=lambda r:r["id"])
    links = read(LINKS)
    bind_district_entries(links,book["sites"],lambda path:pack if path==str(PACK) else read(path))
    files[PACK], files[BOOK], files[LINKS] = pretty(pack), pretty(book), pretty(links)
    return files, changes


def previous_checkpoints():
    text = CHECKS.read_text().rstrip()
    rows = json.loads(text)
    if rows[-1].get("district",{}).get("asset")=="five":
        rows.pop()
        text = text[:text.rindex(",\n  {")]+"\n]"
    require(json.loads(text)==rows and text.endswith("\n]"), "Changed checkpoint order")
    return text, rows[-1]["to"]


def checkpoint(changes, current):
    text, prior = previous_checkpoints()
    row = {"from":[prior], "to":current, "district":dict(pack="campus.five",asset="five",
           previousRelief=PREVIOUS,members=list(SITES)), "onGroundChange":changes}
    return (text[:-2]+",\n"+"\n".join("  "+line for line in pretty(row).decode().splitlines())+"\n]\n").encode()


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--install",action="store_true")
    args = p.parse_args()
    require(ROOT==Path.cwd(),"Run from engine/")
    with TemporaryDirectory() as td:
        files,changes = assemble(list(SITES),Path(td))
    expected = {k:v for k,v in files.items() if not k.exists() or k.read_bytes()!=v}
    require(args.install or not expected,"Stale output: "+str(list(expected)))
    backup = {path:(path.read_bytes() if path.exists() else None) for path in
              [*expected,CHECKS,Path("content/campus/index.json"),Path("content/campus/places.json")]}
    try:
        if args.install:
            # A revised bake supersedes the draft, not the last released world.
            CHECKS.write_text(previous_checkpoints()[0]+"\n")
            for dest, data in expected.items():
                dest.write_bytes(data)
        subprocess.run([sys.executable,"-B","scripts/campus_index.py"]+([] if args.install else ["--check"]),check=True)
        approval = checkpoint(changes,state()["key"])
        if args.install:
            CHECKS.write_bytes(approval)
        require(CHECKS.read_bytes()==approval,"Unexpected save binding")
        world = state()
        require(world["approvals"]>0 and world["key"]==read(CHECKS)[-1]["to"],"Missing previous world")
        print(world)
    except BaseException:
        if args.install:
            for path, data in backup.items():
                if data is not None:
                    path.write_bytes(data)
                elif path.exists():
                    path.unlink()
        raise


if __name__=="__main__":
    main()
