# SPDX-License-Identifier: MIT
"""Build the shared editable-model catalogue. Never open .blend files or images."""
import argparse
import ast
import csv
import hashlib
import io
import json
import math
import subprocess
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]
REVISION = "5aaecd112ef3d753dd4d32399678cfb34f0198be"
CAMPUS = ROOT / "content/campus"
OUT = ROOT / "content/authoring/rooms.json"
DAY = Path("34 软件工程学子的一天 · 里外空间 R60")
PARTS = DAY / "04 复建/scau_studio/newcampus/day60"
REVIEW = DAY / "07 模型覆盖与验收"
REV = DAY / "05 近景修订 R60.1"
MATH = DAY / "06 数信五层与中庭 R61"
FIVE = DAY / "08 三角市、绿榕园与教学楼 R62"
REVISED = DAY / "09 实拍校正 · 三角市与教五 R63"
SWIM = Path("35 早八游泳课 · 启林北到华山 R64")
BIKE = Path("36 早八游泳课 · 骑行实景重制 R66")
MODULES = [
    # Stable key, survey, place record, title, numbered edit, camera groups, covered spaces.
    ("taishan-dorm-09", "TS-021", "taishan9", "泰山九栋", 1, "alba dorm",
     ["西梯", "三层四人间 305", "阳台洗晒区"]),
    ("taishan-four-east", "TS-001", "t4_e", "教四东圆厅", 2, "terrace podium nook clock60 room",
     ["东坪台阶", "环廊", "阶梯报告厅"]),
    ("taishan-four-south", "TS-001", "t4_s", "教四南翼", 4, "smart",
     ["首层入口", "五层外廊", "503-2 研讨教室", "504-2 附近学习角"]),
    ("taishan-eastlab", "TS-006", "east_lab", "东区实验楼", 5, "backcourt lab lift",
     ["门前三阶与坡道", "首层电梯厅", "四层南廊", "423 机房", "21 号机"]),
    ("taishan-zhiyuan", "TS-007", "zhiyuan", "芷园饭堂", 3, "dining",
     ["西阶与玻璃门", "七号取餐窗", "一层南窗用餐区"]),
    ("huashan-college58", "HS-028", "college58", "数信学院 58 号楼", 6, "college",
     ["东侧门厅", "讨论角", "中庭入口", "三层弧厅"]),
    ("center-jingsi", None, "jingsi", "宁荫湖与静思亭", None, "verge bank60 opposite jing60",
     ["湖岸桥头", "石径", "亭内"]),
    ("center-library", "ZX-001", "main_library", "图书馆总馆", 7, "library",
     ["南门", "借还与服务台", "1B 中文社科书库", "窗边阅览位"]),
]


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def safe(path):
    p = Path(path)
    require(not p.is_absolute() and ".." not in p.parts and "\\" not in str(p), "Unsafe source reference")
    return p.as_posix()


def only(directory, pattern):
    hit, = sorted(directory.glob(pattern))
    return hit


def sha(data):
    return hashlib.sha256(data).hexdigest()


def point(xyz):
    require(len(xyz) == 3 and all(math.isfinite(v) for v in xyz), "Invalid point")
    return [round(v, 6) for v in xyz]


def distance(points):
    return round(sum(math.dist(a, b) for a, b in zip(points, points[1:])), 4)


def view(row, asset, **extra):
    return dict(asset=asset, name=row["name"], eye=point(row["eye"]), at=point(row["at"]),
                lens=round(row["lens"], 5), **extra)


class Inventory:
    def __init__(self, root, repo):
        self.root = root
        self.repo = repo
        self.assets = {}
        self.files = {}
        self.upstream = {}
        self.sites = []
        self.claimed = set()
        self.plots = {r["key"]: r["id"] for r in json.loads((CAMPUS / "plots.json").read_bytes())}
        self.survey = {r["编号"]: r for r in csv.DictReader(
            io.StringIO((CAMPUS / "buildings.csv").read_text(encoding="utf-8-sig")))}
        require(len(self.survey) == 372 and len(self.plots) == 574, "Reconcile survey and plots first")

    def one(self, folder, pattern):
        return only(self.root / folder, pattern).relative_to(self.root)

    def git_blob(self, path):
        rel = safe(path)
        ref = REVISION + ":" + rel
        cmd = ["git", "-C", str(self.repo), "cat-file"]
        require(int(subprocess.check_output([*cmd, "-s", ref])) <= 2_000_000, rel)
        blob = subprocess.check_output([*cmd, "blob", ref])
        self.upstream[rel] = sha(blob)
        return blob

    def text(self, path, upstream=False):
        rel = safe(path)
        if upstream:
            return self.git_blob(rel).decode("utf-8-sig")
        full = self.root / rel
        require(full.suffix in {".json", ".csv", ".tsv", ".md"} and
                full.stat().st_size <= 2_000_000, f"Expected small manifest: {rel}")
        data = full.read_bytes()
        self.files[rel] = sha(data)
        return data.decode("utf-8-sig")

    def read(self, path, upstream=False):
        return json.loads(self.text(path, upstream))

    def rows(self, path):
        return list(csv.DictReader(io.StringIO(self.text(path)), delimiter="\t" if path.suffix == ".tsv" else ","))

    def asset(self, key, path, version, **extra):
        rel = safe(path)
        full = self.root / rel
        require(key not in self.assets and rel not in self.claimed, f"Duplicate asset: {rel}")
        require(full.suffix == ".blend" and full.is_file() and full.stat().st_size > 0, rel)
        self.claimed.add(rel)
        self.assets[key] = dict(source=rel, version=version, bytes=full.stat().st_size, **extra)
        return key

    def site(self, key, name, code, assets, rooms, status, coverage, gaps, **extra):
        require(not any(s["id"] == key for s in self.sites), key)
        metadata = {}
        if code:
            parcel = self.survey[code]["对应轮廓或候选"]
            if parcel in self.plots:
                metadata = dict(parcel=parcel, plot=self.plots[parcel])
        item = dict(id=key, name=name, codes=[code] if code else [], **metadata, rooms=rooms, status=status,
                    coverage=coverage, gaps=gaps, source=self.assets[assets[0]]["source"],
                    assets=assets, views=[], routes=[], **extra)
        self.sites.append(item)
        return item


def day60(inv):
    parts_manifest = inv.read(PARTS / "parts.json")
    manifest = inv.read(REV / "接触记录/Rev.json")
    views = inv.rows(REVIEW / "R60.1 总装 · 相机索引.csv")
    tours = inv.rows(REVIEW / "R60.1 总装 · 逐段走查.csv")
    places = {p["place_id"]: p for p in inv.rows(REVIEW / "全校点位与坐标/places.csv")}
    inv.text(REVIEW / "01 里外空间 · 逐处核对.md")
    evidence = {row["key"]: row for row in inv.read(REVIEW / "全校点位与坐标/evidence.json")}
    require(len(views) == len(manifest["atlas"]) == 126 and len(tours) == len(manifest["tour"]) == 12,
            "Changed R60.1 camera or walk index")
    meta = {}
    for module in [*parts_manifest["sites"], "podium"]:
        entry = parts_manifest["files"][module]
        path = PARTS / entry["metadata"]
        info = inv.read(path)
        require(info["id"] == module and entry["collection"] == info["collection"], module)
        meta[module] = info
        inv.asset("r60-" + module, PARTS / entry["blend"], "R60", metadata=safe(path),
                  collection=entry["collection"], cameraCount=len(info["cameras"]),
                  priorObjects=info.get("hide", []))
    inv.asset("r60-master", inv.one(REV, "*.blend"), "R60.1")
    for number in range(1, 15):
        pattern = f"{number:02d} *.blend"
        revised = list((inv.root / REV / "分场").glob(pattern))
        path = inv.one(REV / "分场" if revised else DAY / "02 分场模型", pattern)
        inv.asset(f"cut-{number:02d}", path, "R60.1" if revised else "R60")
    props = DAY / "02 分场模型/可复用道具"
    for key, label in [("lift-static", "东实主梯 · 静态"), ("lift-action", "东实主梯 · 动作"),
                       ("bikes", "小蓝与小黄"), ("steering", "小蓝与小黄 · 转向和刹车"),
                       ("stand", "小黄 · 双撑停稳试验"), ("clock", "泰山钟楼"), ("bag", "行李箱")]:
        inv.asset(key, props / (label + ".blend"), "R60")
    for key in ["r60-lift", "lift-static", "lift-action"]:
        inv.assets[key]["variantGroup"] = "eastlab-primary-lift"
    for key in ["bikes", "steering", "stand"]:
        inv.assets[key]["variantGroup"] = "bike-control-study"
    owners = {}
    groups = {}
    more = {1: ["cut-13"], 2: ["clock"], 5: ["cut-08", "cut-09", "cut-10", "cut-11", "cut-14",
            "lift-static", "lift-action", "bag", "r60-luggage"], 7: ["cut-12"]}
    for key, code, place_id, title, cut, modules, rooms in MODULES:
        place = places[place_id]
        parts = ["r60-" + m for m in modules.split()]
        if cut:
            parts.insert(0, f"cut-{cut:02d}")
        else:
            parts.remove("r60-jing60")
            parts.insert(0, "r60-jing60")
        parts += more.get(cut, []) + ["r60-master"]
        group = inv.site(key, title, code, parts, rooms, "assembled", place["scope_zh"],
                         [place["scope_zh"].split("。")[-2]] if place["scope_zh"].count("。") >= 2 else [],
                         placeId=place_id, originalRefs=place["osm_refs"].split("|") if place["osm_refs"] else [])
        require(evidence[place_id]["r60"] == parts_manifest["files"][place["module_60"]], place_id)
        for module in modules.split():
            require(module not in owners, module)
            owners[module] = group
        groups[place_id] = group
    for row, camera in zip(views, manifest["atlas"]):
        module, n = camera["site"], camera["index"]
        ref = meta[module]["cameras"][n - 1]
        require(module == row["场景代号"] and n == int(row["机位"]) and camera["name"] == row["名称"],
                f"Camera mismatch: {module}")
        for k in ("eye", "at"):
            require(math.dist(ref[k], camera[k]) < .0001, camera["name"])
        require(math.dist([float(row[f"相机 {c}"]) for c in "XYZ"], camera["eye"]) < .0001 and
                abs(float(row["焦距 mm"]) - camera["lens"]) < .0001, camera["name"])
        owners[module]["views"].append(view(camera, "r60-" + module, frame=int(row["巡看帧号"]), index=n,
                                            interior=camera.get("interior", False)))
    for row, route in zip(tours, manifest["tour"]):
        module, k = route["site"], route["reference"]
        path = meta[module][k]
        frames = [route["f0"], route["f1"]]
        require([int(row["第一帧"]), int(row["最后一帧"])] == frames and k == row["路径字段"] and
                row["相机"] == route["camera"] and abs(distance(path) - float(row["三维路径长 m"])) <= .0002,
                route["label"])
        site_id = "ningyin" if module == "bank60" else owners[module]["placeId"]
        path_key = module if k == "walk" else k if module == "college" else module + "_" + k
        samples = evidence[site_id]["walks"][path_key]
        require(abs(samples["length"] - route["length"]) < .002, path_key)
        owners[module]["routes"].append(dict(asset="r60-" + module, field=k, name=row["地点"],
            archivedCheck=dict(place=site_id, field=path_key, samples=samples["positions"],
                               obstructions=samples["obstructions"], unsupported=samples["unsupported"]),
            scene=row["场景"], frames=frames, camera=row["相机"], metres=route["length"],
            points=len(path), start=point(path[0]), end=point(path[-1])))
    ride = manifest["ride"]
    groups["east_lab"]["routes"].append(dict(asset="cut-08", field="ride", name=ride["cam"],
        scene="03", frames=[1, ride["last"]], metres=ride["distance"], markers=ride["markers"]))
    groups["east_lab"]["components"] = "taishan-eastlab"
    groups["east_lab"]["gaps"].append("主梯静态与上行版本二选一，需核对井口并避免叠加原件。")
    groups["jingsi"]["gaps"].append("湖岸与桥头分段走查，未验证环湖通行。")
    groups["t4_e"]["gaps"].append("东圆厅原轮廓 205495143 与主楼共用 TS-001，主楼地块仅作宿主。")
    return groups


def math61(inv, groups):
    checks = MATH / "从院门到座位 · 路线核查"
    data = inv.read(checks / "audit.json")
    stations = inv.read(checks / "stations.json")
    tables = inv.read(checks / "furniture.json")["count"]
    require(not data["issues"] and tables["连排桌"] == tables["全键盘"] == len(stations) == 96,
            "R61 room coverage changed")
    require({(o["j"], o["id"]) for o in stations} == {(j, i) for j in range(2) for i in range(1, 49)},
            "The two labs have separate 1–48 station numbers")
    asset = inv.asset("r61-college", inv.one(MATH, "*.blend"), "R61", metadata=safe(checks / "audit.json"),
                      stationFile=safe(checks / "stations.json"), stations=96, scenes=data["scenes"],
                      viewChecks=data["view_errors"]["samples"])
    site = groups["college58"]
    site["assets"].append(asset)
    site["extensions"] = [dict(asset=asset, rooms=["五层 536 机房", "五层 537 机房", "天井环路"],
        status="standalone", gap="两间分别按 1–48 编号，需同时提供站点、机房组和座号。")]
    for field, rec in data["walks"].items():
        qa = inv.read(checks / (field + ".json"))
        require(qa["positions"] == rec["walk"]["positions"] and qa["path"] == field, field)
        site["routes"].append(dict(name=field, asset=asset, field=field, frames=[1, rec["frames"]],
                                   metres=rec["distance"], testedMetres=qa["length"],
                                   evidence=safe(checks / (field + ".json")), samples=qa["positions"],
                                   obstructions=qa["obstructions"], unsupported=qa["unsupported"]))
    reopen = inv.read(checks / "五份模型重开.json")
    for key, name, owner in [
        ("phone61B", "东实 · 指间的路线", "east_lab"), ("rampB", "东实 · 三阶与接驳坡", "east_lab"),
        ("place", "总馆 · 座位旁", "main_library"), ("at_room", "教四 · 从座位看讲台", "t4_e")
    ]:
        scenes = [o[0] for o in reopen[key + ".blend"]["scenes"]]
        groups[owner]["assets"].append(inv.asset("r61-" + key, MATH / "独立模型" / (name + ".blend"),
                                                  "R61", scenes=scenes))


def teaching5(inv):
    r62 = inv.one(FIVE, "01 *")
    r63 = inv.one(REVISED, "02 */08 *")
    site = inv.site("qilin-teaching5-a702", "教五 A 栋 · 润华楼 A702", "QN-001",
        [inv.asset("a702c", r63 / "A702C.blend", "R63C", metadata=safe(r63 / "A702C.json")),
         inv.asset("a702-base", inv.one(r62, "*.blend"), "R62", metadata=safe(r62 / "几何核对/space.json"))],
        ["正门前院", "北廊桥", "七层 A702 自修室"], "standalone", "两条上楼路线与 88 座自修室。",
        ["保留 3 处受阻间隙。共用轮廓不说明 B、C、D 栋也有内装。", "两个版本共用宿主，请按版本替换。"])
    checks = inv.read(r63 / "检查/verification.json")
    require(checks["file"] == "A702C.blend" and checks["seat_checks"] == 88, "Wrong A702 version")
    inv.assets["a702c"].update(reportedSha256=checks["sha256"], seats=checks["seat_checks"],
                              blockedGapAxes=checks["blocked_gap_axes"], replaces="a702-base")
    for key, folder in [("a702-base", r62 / "几何核对"), ("a702c", r63 / "检查")]:
        data = inv.read(inv.assets[key]["metadata"])
        qa = inv.read(folder / "rays.json")
        inv.assets[key].update(collection=data["collection"], parent=data["parent"])
        require(data["seats"] == 88, key)
        for name, camera in data["views"].items():
            site["views"].append(view(camera, key, field=name))
        for category in ["routes", "cross_paths"]:
            for name, path in data.get(category, {}).items():
                check = qa[category][name]
                foot = path["foot"]
                site["routes"].append(dict(asset=key, name=path["name"], field=category + "." + name,
                    metres=path["distance_m"], start=point(foot[0]), end=point(foot[-1]),
                    points=len(foot), samples=check["samples"], minHeadroom=check["min_headroom_m"],
                    issues=len(check["issues"]), evidence=safe(folder / "rays.json")))
    return site


def partials(inv):
    old = inv.one(FIVE, "02 *")
    rejection = inv.one(old, "00 *.md")
    require("暂停采用" in inv.text(rejection), "Check the market review")
    path = inv.one(old, "*/*.blend")
    inv.asset("market-unverified", path, "R62", status="rejected", review=safe(rejection))
    for key, folder, name, code, filename, meta, rooms, gap in [
        ("market-a03", "05 *", "三角市 A03 独立开间", "SS-001", "A03.blend", "spaceA03.json",
         ["店面与窗口"], "商场轴位未核。只关联 53 号楼，不沿用退回的 R62 商业陈列。"),
        ("huahong-h01", "04 *", "华宏 · 计量中心局部", None, "h01.blend", "h01.json",
         ["H01 视角可见空间"], "单图量测，尚未对到校园楼栋或街道基点。")
    ]:
        parent = inv.one(REVISED, folder)
        data = inv.read(parent / meta)
        inv.asset(key, parent / filename, "R63", metadata=safe(parent / meta), frame="local")
        item = inv.site(key, name, code, [key], rooms, "local", "局部模型，需核对场地基准。", [gap])
        item["views"] = [view(v, key, field=k) for k, v in data["views"].items()]
        if key == "market-a03":
            item["excluded"] = ["market-unverified"]
            anchors = parent / "anchors.json"
            item["placement"] = inv.read(anchors)["placement"]
            item["anchorFile"] = safe(anchors)


def ride(inv):
    path = inv.one(SWIM, "01 */M4 */route.json")
    route = inv.read(path)
    segments = route["segments"]
    require(len(segments) == 31 and abs(route["length_m"] - segments[-1]["cumulative_m"]) < .01,
            "Check R64 candidate route")
    vehicle = inv.one(BIKE, "01 *")
    checked = inv.read(vehicle / "reopened.json")
    require(not checked["missing"] and checked["linked"] == 0, "Check rider file dependencies")
    base = inv.asset("r66-bike", inv.one(vehicle, "*.blend"), "R66",
                     metadata=safe(vehicle / "reopened.json"), meshes=checked["mesh_count"],
                     objects=checked["objects"])
    latest = inv.one(BIKE, "10 *")
    inv.text(BIKE / "先看这里.md")
    report = inv.read(latest / "核验/ride69_views.json")
    stations = inv.rows(inv.one(BIKE, "03 */04 *.tsv"))
    stages = []
    for index, key in enumerate(["bump", "pickup", "buckle"], 1):
        asset = inv.asset("r69-" + key, inv.one(latest, f"{index:02d} *.blend"), "R69")
        if index == 1:
            inv.assets[asset].update(cameras=report["cameras"], metadata=safe(latest / "核验/ride69_views.json"))
        stages.append(asset)
    candidate = inv.site("ride-qilin-huashan", "启林北至华山 · 游泳课骑行", None,
        [base, *stages, "r60-ride",
         "bikes", "steering", "stand"], [], "reference",
        "路线候选、可编辑骑手与车辆、起步戴盔及教二西侧过带镜头。",
        ["R64 可编辑工程目录未提供模型。起终点接驳、沿途碰撞与高程尚未核定。", "沿路标记不代表楼体或室内覆盖。"])
    candidate["landmarks"] = ["QB-021", "HS-042", "HS-048"]
    require(all(code in inv.survey for code in candidate["landmarks"]), "Missing landmark")
    require("OpenStreetMap" in route["来源"] and len(stations) == 7, "Review the reference route")
    candidate["routes"].append(dict(name="启林北三街至华山游泳场外", field="segments",
        version="R64", evidence=safe(path), metres=route["length_m"], segments=len(segments),
        startNode=segments[0]["nodes"][0], endNode=segments[-1]["nodes"][-1], mapSha256=route["map_sha256"],
        unconnectedStart=route["起点"]["未接入直距_m"], attribution="© OpenStreetMap contributors · ODbL 1.0",
        credits="content/campus/CREDITS.md",
        markers=[dict(node=r["OSM节点"], way=r["way"], road=r["路段"], metres=float(r["沿线米"]),
                      east=float(r["东"]), north=float(r["北"])) for r in stations]))


def shop13(inv):
    """The standalone store borrows S62.3 fixtures, never the retired R62 market scene."""
    base = Path("src/districts/taishan")
    meta = base / "shop.json"
    manifest = inv.read(meta, upstream=True)
    store, = manifest["sites"]
    require(store["id"] == "ts-shop-13" and store["ids"] == ["205502524"], "Changed TS-025 host")
    source = base / "shop_interior.py"
    script = inv.git_blob(source)
    dependencies = [
        "shop.py", "shop.md", "shop_letters.json", "shop_type.json", "shop_retained.json",
        "shop_space.py", "shop_stock.py", "shop_service.py", "shop_foyer.py", "shop_cafe.py",
        "shop_weather.py", "shop_super62/shopgeom62.py", "shop_super62/flex62.py",
        "shop_super62/merch62.py", "shop_super62/fixtures62.py", "shop_super62/checkout62.py",
        "shop_super62/glyph62.json.gz", "shop_super62/OFL-Noto.txt",
    ]
    files = [safe(base / d) for d in dependencies] + [
        "src/districts/scene.py", "src/districts/facade78/terrain.py"]
    for path in files:
        inv.git_blob(path)
    key = store["id"]
    inv.assets[key] = dict(source=safe(source), kind="script", root="upstream", revision=REVISION,
        version="5aaecd1", bytes=len(script), metadata=safe(meta), dependencies=files,
        frame="Campus world XYZ metres, Z up. Engine XYZ = [X, Z - 6.13, -Y].",
        sensorWidthMM=store["cameras"]["sensorWidthMM"])
    item = inv.site(key, store["name"], "TS-025", [key],
        ["西门与前场", "外摆座区", "双面收银台", "零售陈列与冷柜", "餐饮服务台"],
        "standalone", "按 2022 年导览建模，西端门内约 11.2 米。外壳与内装独立装配。",
        [*manifest["gaps"], "上层宿舍、后场库房未建。货柜数量和营业动线为推定。"],
        components=key, assembly="R74.4 装配记录原文　" + manifest["integration"])
    require(item.get("parcel") == store["ids"][0], key)
    for label, (eye, at, lens) in store["cameras"]["views"].items():
        item["views"].append(dict(asset=key, name=label, field=label, eye=point(eye), at=point(at), lens=lens))


def published(inv):
    """Read release metadata without executing the download program or hashing large binary releases."""
    spec = ast.parse(inv.text("src/fetch_projects.py", upstream=True))
    rows, = [ast.literal_eval(node.value) for node in spec.body if isinstance(node, ast.Assign)
             and getattr(node.targets[0], "id", "") == "PARTS"]
    files = {name: dict(name=name, size=size, sha256=digest) for name, size, digest in rows}
    refs = {asset: files[release] for asset, release in {
        "steering": "Bikes-Steering.blend", "market-unverified": "R62-Market.blend",
        "a702-base": "R62-Teaching-5.blend", "market-a03": "R63-A03.blend",
        "a702c": "R63-A702.blend", "huahong-h01": "R63-h01.blend",
        "r66-bike": "R66-Bike-Rider.blend"}.items()}
    refs["r60-master"] = inv.read("src/campus/terrain74/base.json", upstream=True)
    for key, info in inv.read("src/campus/terrain74/rides.json", upstream=True).items():
        refs["r69-" + key] = info
    for key, item in refs.items():
        asset = inv.assets[key]
        asset["published"] = dict(name=item["name"], bytes=item["size"], sha256=item["sha256"],
                                  relation="candidate", sameSize=asset["bytes"] == item["size"])


def build(root, repo):
    inv = Inventory(root, repo)
    groups = day60(inv)
    math61(inv, groups)
    teaching5(inv)
    partials(inv)
    ride(inv)
    shop13(inv)
    published(inv)
    refs = {key for s in inv.sites for key in s["assets"] + s.get("excluded", [])}
    require(refs == set(inv.assets), "Missing or unused asset reference")
    return dict(schema=1, coordinates="Source XYZ metres, Z up. Legacy cameras precede terrain alignment. See each asset frame.",
                survey=dict(buildings=len(inv.survey), plots=len(inv.plots),
                            sha256=sha((CAMPUS / "buildings.csv").read_bytes()),
                            plotSha256=sha((CAMPUS / "plots.json").read_bytes())),
                sites=inv.sites, assets=inv.assets, files=inv.files, upstreamFiles=inv.upstream)


def encode(data):
    return json.dumps(data, ensure_ascii=False, allow_nan=False, separators=(",", ":")) + "\n"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--library", type=Path, required=True, help="Parent of the 34, 35 and 36 source folders")
    parser.add_argument("--upstream", type=Path, required=True, help="Campus source repository")
    parser.add_argument("--out", type=Path, default=OUT)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    result = build(args.library, args.upstream)
    text = encode(result)
    if args.check:
        require(text == args.out.read_text(encoding="utf-8"), "Source inventory changed")
    else:
        args.out.write_text(text, encoding="utf-8")
    print(len(result["sites"]), "groups,", len(result["assets"]), "editable assets,",
          sum(len(s["views"]) for s in result["sites"]), "cameras,",
          sum(len(s["routes"]) for s in result["sites"]), "routes")


if __name__ == "__main__":
    main()
