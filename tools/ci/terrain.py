# SPDX-License-Identifier: MIT
"""Offline ground checks: source inputs, public geometry fixtures, installed world."""
import argparse
from collections import Counter
import gzip
import hashlib
import json
import math
import os
from pathlib import Path
import re
import runpy
import subprocess
import sys
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[2]
ENGINE = ROOT / "engine"
TESTS = (
    "map-art", "art-inventory", "map-models", "map-district-catalog", "map-library", "map-gallery", "map-parkway", "map-junctions", "transit",
    "site-fit", "map-huashan", "map-roadbed", "map-roadbed-land", "map-roadbed-edges",
    "map-roadbed-clip", "map-roadbed-shore", "map-roadbed-arcade", "road-shoulder",
    "authored-finishes", "gate-apron", "map-ground-backdrop", "contact-layers", "surface-layers", "surface-decks",
    "map-site-cuts", "map-site-stream", "map-terraces", "map-rigid-placements", "map-ascent-access",
    "map-ascent-roof", "garden-bays", "garden-finishes", "garden-upgrade", "grounds",
    "site-planting", "map-ground", "water", "water-programs", "map-ascent-qilin", "map-gates",
    "zijing", "taishan-express", "pathing", "fleet",
    "map-shore", "map-threshold", "footpath-assembly", "garage-overhead", "botany", "grass-stream", "tree-finishes",
    "survey-road-support", "shore-assembly", "west-street", "street", "seat-restore", "relief-restore", "tree-stands",
    "foundations", "gate-contact", "gate-fit", "southwest-gate", "district-paths", "qilin-paths",
    "eastapproach", "exteriors", "liuyi-stands", "liuyi-track", "bank-roots", "roots", "parking-support",
    "paving", "road-wear", "exterior", "surface-order", "surface-windows", "pick", "lathe-finish",
    "fixture-distance", "support-audit", "shuttle-service",
)


def need(ok, message):
    if not ok:
        raise ValueError(message)


def points(vertices, label):
    need(isinstance(vertices, list) and len(vertices) >= 2, label + " 线段缺少端点")
    for p in vertices:
        need(isinstance(p, list) and len(p) == 2 and
             all(type(x) in (int, float) and math.isfinite(x) for x in p), label + " 坐标无效")
    lengths = [math.dist(p, q) for p, q in zip(vertices, vertices[1:])]
    need(min(lengths) > 0, label + " 有连续重合端点")
    return sum(lengths)


def network(roads, alignment):
    """Check the survey and its stored index, without Blender or downloading a mother scene."""
    need(roads and isinstance(alignment, dict) and alignment, "缺失道路或对齐线")
    seen = set()
    for r in roads:
        key = r["id"], r["part"]
        need(all(type(v) is int for v in key), "路段编号无效")
        label = "way %d.%d" % key
        need(key not in seen, label + " 重复")
        seen.add(key)
        need(math.isfinite(r["width_m"]) and r["width_m"] > 0, label + " 路宽无效")
        length = points(r["xy"], label)
        x, y = zip(*r["xy"])
        # Bounds are recorded to a millimetre, lengths to a centimetre.
        actual = (min(x), min(y), max(x), max(y))
        need(len(r["bbox"]) == 4 and all(abs(p-q) <= .00051 for p, q in zip(r["bbox"], actual)),
             label + " 范围与折线不符")
        need(abs(length - r["length_m"]) <= .0051, label + " 长度与折线不符")
    for key, path in alignment.items():
        need(key.strip(), "对齐线编号无效")
        points(path, "alignment " + ascii(key)[:100])
    return len(seen), len(alignment)


def page_directory(engine, geometry):
    """Read only the logical WSP header, across revision spans and 8 MiB volumes."""
    store = geometry.get("storage")
    parts = [store["base"], store["revision"]] if store else [geometry]
    spans = store["spans"] if store else [(0, 0, geometry["bytes"])]
    raw, end, volume = bytearray(), 4, 8 * 1024**2
    for part, offset, length in spans:
        ref = parts[part]
        name = ref["path"]
        need(re.fullmatch(r"campus/[a-z0-9._-]+\.wsp", name) and
             0 <= offset < offset + length <= ref["bytes"], "WSP 分段目录无效")
        while length:
            block, pos = divmod(offset, volume)
            n = min(end - len(raw), length, volume - pos)
            path = name if ref["bytes"] <= volume else f"{name[:-4]}.{block:03d}.wsp"
            with (engine / "public" / path).open("rb") as f:
                f.seek(pos)
                data = f.read(n)
            need(len(data) == n, "WSP 目录截断")
            raw.extend(data)
            offset, length = offset + n, length - n
            if len(raw) == 4:
                end += int.from_bytes(raw, "little")
                need(4 < end <= 8_000_004, "WSP 目录长度无效")
            if len(raw) == end:
                return json.loads(raw[4:])["pages"]
    raise ValueError("WSP 缺少分区目录")


def valid_grade_fan(paint, points, rebate):
    """Mirror settleFragment. A mix retains one RGB and three edge weights."""
    if type(paint) is not int or paint < 0 or not 18 <= len(points) <= 128*9 or len(points) % 18:
        return False
    if any(type(v) is not int or not -32768 <= v <= 32767 for v in points):
        return False
    if rebate:
        if paint != 0xaeaa9900:
            return False
    elif paint < 2**32:
        return True
    elif paint >> 24 != 0xaeaa99 or not all(100 <= (paint >> n & 255) <= 103 for n in (16, 8, 0)):
        return False

    # A vertical return projects to zero. All upward pieces must
    # partition the original XZ extent in the same integer lattice.
    def area(i):
        x, _, z, a, _, b, u, _, v = points[i:i+9]
        return (b-z)*(u-x) - (a-x)*(v-z)

    pieces = [area(i) for i in range(9, len(points), 9)]
    return area(0) > 0 and min(pieces) >= 0 and sum(pieces) == area(0)


def bindings(engine):
    """The renderer intentionally ignores stale overlays. Never ship an unintended opt-out."""
    view = engine / "src/view"
    atlas = json.loads((engine / "content/campus/atlas.json").read_bytes())
    geometry = atlas["geometry"]
    layers = {row["path"]: row for row in atlas["layers"]}
    need(len(layers) == len(atlas["layers"]), "atlas.json 依赖层路径重复")
    pages = page_directory(engine, geometry)
    ids = {p[11] for p in pages}
    problems = []
    verified = set()

    def check(ok, what):
        if not ok:
            problems.append(what)

    def signed(owner, value, layer=None):
        path = f"campus/{layer}.bin.gz" if layer else None
        ref = layers.get(path, {}) if path else geometry
        expected = ref.get("sha256")
        check(expected and value == expected and re.fullmatch("[a-f0-9]{64}", expected),
              f"{owner} → {path or 'geometry'} 应为 {str(expected)[:12]}，实际 {str(value)[:12]}")
        if path and ref and path not in verified:
            need(re.fullmatch(r"campus/[a-z0-9._-]+\.bin\.gz", path), "非法分区文件名")
            data = (engine / "public" / path).read_bytes()
            check(len(data) == ref["bytes"] and hashlib.sha256(data).hexdigest() == expected,
                  path + " 与 atlas.json 的字节数或 SHA-256 不符")
            verified.add(path)

    # Preserve each authoring recipe's support set, including the two tie-only bridge joints.
    west, east = ("sitefit", "hsreal"), ("sitefit", "taishan")
    surfaces = {"arboretum": ("garden",), "lake": west, "pool-walk": west, "qnsouth": ("sitefit",),
                "xinghu-north": west, "xinghu-south": west, "eastapproach": ("sitefit", "eastapproach"),
                "huijing-parking": east, "huijing-square": east}
    seen = set()
    for file, required in (("roadSurfaces.json", surfaces),
                           ("grounds/huijingJoints.json", {"ts5-porch": east, "ts5-east": east})):
        data = json.loads((view / file).read_bytes())
        rows = data["parcels"] if file == "roadSurfaces.json" else data
        missing = required.keys() - {r["id"] for r in rows}
        check(not missing, file + " 缺少 " + ", ".join(sorted(missing)))
        for row in rows:
            key = row["id"]
            label = file + "/" + key
            check(key and key not in seen, label + " 重复或空 ID")
            seen.add(key)
            signed(label, row.get("geometry"))
            deps = row.get("layers", {})
            for layer in ("roadbed", *required.get(key, ())):
                check(f"campus/{layer}.bin.gz" in deps, label + " 缺少 " + layer)
            for path, digest in deps.items():
                need(path in layers and path.endswith(".bin.gz"), label + " 未装配 " + path)
                signed(label, digest, path.removeprefix("campus/").removesuffix(".bin.gz"))
            chunks = row.get("chunks")
            check(chunks and all(c["page"] in ids and len(c.get("frame", ())) == 5 and
                                 any(c.get(k) for k in ("covers", "marks", "panels", "ties"))
                                 for c in chunks), label + " 缺少原页或有效贴面")

    inlays = json.loads((view / "grounds/inlays.json").read_bytes())
    signed("inlays", inlays.get("geometry"))
    for layer in ("roadbed", "sitefit"):
        signed("inlays", inlays.get(layer), layer)
    pieces = inlays.get("pieces")
    check(inlays.get("fronts") and pieces and all(page in ids and chunks and
          all(c.get("frame") and any(c.get(k) for k in ("lines", "joints", "returns", "cheek"))
              for c in chunks.values()) for page, chunks in pieces.items()), "inlays 缺少踏步或局部面表")

    courses = json.loads((view / "grounds/roadCourses.json").read_bytes())
    signed("roadCourses", courses.get("geometry"))
    signed("roadCourses", courses.get("relief"), "relief")
    hosts = courses.get("hosts")
    check(courses.get("palette") and hosts and all(h.get("donors") and h.get("data") and h.get("count", 0) > 0
                                                 for h in hosts), "roadCourses 缺少色板或局部转交表")
    recipe = engine / "scripts/inspection/sitefit/bake_courses.py"
    if (view / "grounds/gradeFragment.ts").exists() or "def fitted_bounds(" in recipe.read_text() or "bounds" in courses:
        bounds = courses.get("bounds")
        check(bounds, "roadCourses.bounds 缺少跨区包围盒")
        used = set()
        for i, *box in bounds or []:
            check(type(i) is int and 0 <= i < len(pages) and i not in used and len(box) == 6 and
                  all(type(v) is int and abs(v) < 2**53 and (v <= x * 2000 if j < 3 else v >= x * 2000)
                      for j, (v, x) in enumerate(zip(box, pages[i][4:10], strict=True))),
                  f"roadCourses.bounds 页 {i} 重复、无效或缩小了母面范围")
            used.add(i)

    joins = json.loads((view / "grounds/gradeJoins.json").read_bytes())
    signed("gradeJoins", joins.get("geometry"))
    signed("gradeJoins", joins.get("sitefit"), "sitefit")
    signed("gradeJoins", joins.get("relief"), "relief")
    targets = set()
    for row in joins.get("rows", []):
        addr = row["page"], row["chunk"]
        frame = row["frame"]
        check(addr not in targets and addr[0] in ids and type(addr[1]) is int and addr[1] >= 0
              and len(frame) == 5 and frame[0] > 0 and frame[-1] in (.0005, .001, .002)
              and (row["corners"] or row["fans"]), "gradeJoins 分区缺失、重复或空表")
        targets.add(addr)
        corners, fans = set(), set()
        for i, parent, x, y, z, paint, height in row["corners"]:
            check(type(i) is int and i >= 0 and i not in corners and 0 <= parent < frame[0] and
                  0 <= paint < 2**32 and y != height and
                  all(type(v) is int and -32768 <= v <= 32767 for v in (x, y, z, height)),
                  f"gradeJoins {addr} 共边角或来源无效")
            corners.add(i)
        rebates = set()
        for i, *weights in row.get("rebates", []):
            check(type(i) is int and i >= 0 and i not in rebates and len(weights) == 3
                  and all(type(w) is int and 100 <= w <= 103 for w in weights),
                  f"gradeJoins {addr} 铺地接边权重或来源无效")
            rebates.add(i)
        for i, parent, paint, *points in row["fans"]:
            check(type(i) is int and i >= 0 and i not in fans and type(parent) is int and 0 <= parent < frame[0]
                  and valid_grade_fan(paint, points, i in rebates),
                  f"gradeJoins {addr} 分片与母面不匹配")
            fans.add(i)
        check(rebates <= fans, f"gradeJoins {addr} 缺少接边母面")
        check(not fans.intersection(k//3 for k in corners), f"gradeJoins {addr} 重复写入同一面")
    check(targets, "gradeJoins 缺少高差接边表")

    roots = json.loads((view / "botany/pathRoots.json").read_bytes())
    signed("pathRoots.fit", roots.get("fit"), "sitefit")
    signed("pathRoots", roots.get("roadbed"), "roadbed")
    regions, models = set(), {}
    for layer in ("hsreal", "taishan", "eastapproach", "zijing"):
        name = f"campus/{layer}.bin.gz"
        signed(layer, layers[name]["sha256"], layer)
        with gzip.open(engine / "public/campus" / (layer + ".bin.gz")) as stream:
            n = int.from_bytes(stream.read(4), "little")
            need(0 < n <= 8_000_000, layer + " 地块头长度无效")
            header = json.loads(stream.read(n))
        signed(layer, header["geometry"])
        sites = {p["asset"]: p["site"] for p in header.get("placements", [])}
        models.update(header["models"])
        for asset in header.get("regions", {}):
            regions.add((sites.get(asset, header["name"] + "." + asset), asset, header["models"][asset]))
    # A tree seat may belong to the campus or to a signed frontage. The
    # fallback renderer keeps old saves usable but must not hide stale rows.
    trees = json.loads((view / "botany/westRoots.json").read_bytes())
    signed("westRoots.fit", trees.get("fit"), "sitefit")
    signed("westRoots", trees.get("relief"), "relief")
    with gzip.open(engine / "public/campus/relief.bin.gz") as stream:
        n = int.from_bytes(stream.read(4), "little")
        need(0 < n <= 8_000_000, "relief 地块头长度无效")
        source = json.loads(stream.read(n))["relief"]["source"]
    check(trees.get("version") == 1 and trees.get("source") == source, "westRoots 地形源不一致")
    tree_rows = set()
    for seat in trees["roots"]:
        i = seat["row"]
        owner, host = seat["owner"], seat["host"]
        valid_host = host == "campus" if not owner else models.get(host) == owner
        check(type(i) is int and i >= 0 and i not in tree_rows and valid_host,
              f"westRoots/{i} 重复、越界或宿主已变")
        tree_rows.add(i)
        check(all(len(seat[q]) == 6 and all(math.isfinite(v) for v in seat[q]) for q in ("before", "now"))
              and math.isfinite(seat["bed"]), f"westRoots/{i} 树行或支撑无效")
        profiles = seat["profiles"]
        check(profiles and len(profiles) == len({p[0] for p in profiles}) and
              all(type(k) is int and -(2**31) <= k < 2**31 and type(v) is int and 0 < v < 255
                  for k, v in profiles), f"westRoots/{i} 根部轮廓或深度码无效")
    # Lake and lane each have separate road and forecourt stencils.
    required = Counter("hstrack hspool hsporch hsbank hslake hslane hscourts hsyard hsnorth hssouth "
                       "hsactivity hsfarm hsengineering hstraining eastapproach huijinggate hslake hslane hseast".split())
    groups = roots.get("groups", [])
    missing = required - Counter(r["asset"] for r in groups)
    check(not missing, "pathRoots 缺少 " + ", ".join(sorted(missing)))
    for r in groups:
        check((r.get("site"), r["asset"], r.get("sha256")) in regions and r.get("points") and r.get("indices"),
              "pathRoots/" + r["asset"] + " 地块、模型签名或草根面表不符")
    decks = json.loads((engine / "src/adapters/streetDecks.json").read_bytes())
    check(decks and "zijingspan" in decks and "hsapron" in decks, "streetDecks 缺少桥面或场地")
    for asset, row in decks.items():
        check(asset in models and row.get("sha256") == models[asset] and row.get("parts")
              and all(p.get("runs") for p in row["parts"]), "streetDecks/" + asset + " 模型签名或面表不符")
    need(not problems, "\n".join(problems))
    return f"已核对 {len(seen)} 组道路接缝、{len(targets)} 个高差接边块、{len(tree_rows)} 处树干底缘、铺装、远景及 {len(groups)} 组草根与实装地面的绑定。"


def check_bindings(engine):
    try:
        return bindings(engine)
    except (OSError, ValueError, KeyError, IndexError, TypeError, AttributeError, EOFError) as e:
        raise ValueError(f"地表依赖失配\n{e}\n仓库根目录用地形 Python 3.12 虚拟环境运行 "
                         "python3 tools/terrain_survey/rebuild_bindings.py --out <空目录>。"
                         "有待装地形时先完成装配，再复算核对，不可只改签名。见 tools/terrain_survey/RELIEF.md#分区重烘") from e


def inputs():
    path = ROOT / "src/campus/terrain74"
    folder = path / "inputs"
    roads, lines = network(json.loads((folder / "geo/base.json").read_bytes())["roads"],
                           json.loads((folder / "terrain74/alignment.json").read_bytes()))
    with zipfile.ZipFile(path / "street-seeds.npz") as archive:
        members = archive.namelist()
        need("doors.npy" in members and len(members) == len(set(members)), "缺少门口记录或街道数据重复")
        need(archive.testzip() is None, "街道数据损坏")
    for args in (["-m", "unittest", "discover", "-s", "src/campus/terrain74", "-p", "test_download.py"],
                 ["-m", "unittest", "discover", "-s", "tools/site_patch/tests", "-p", "test_*.py"]):
        subprocess.run([sys.executable, "-IB", *args], check=True, cwd=ROOT)
    return f"{roads} 条底图路段，{lines} 组对齐线，街道数据完整性、定位锚点和 GLB 材质标记。未运行 Blender 回装。"


def python_tests(folder, pattern):
    # The survey and sitefit both import a module called section. Keep their
    # sys.path and module caches independent, as in each tool's normal CLI.
    result = subprocess.run([sys.executable, "-IB", "-m", "unittest", "discover",
                             "-s", str(folder), "-p", pattern, "-v"],
                            cwd=ROOT, stderr=subprocess.PIPE, text=True)
    print(result.stderr, end="", flush=True)
    result.check_returncode()
    summary = re.search(r"^Ran ([1-9]\d*) tests? in .+\n\nOK\s*\Z", result.stderr, re.MULTILINE)
    need(summary, "地形几何测试缺失或跳过 " + pattern)
    # unittest's aggregate still says OK when one of several modules has no
    # tests. Match each public fixture to a case in verbose discovery.
    ran = set(re.findall(r"^\w+ \((\w+)\.", result.stderr, re.MULTILINE))
    for file in sorted(folder.glob(pattern)):
        need(file.stem in ran, "地形几何测试未注册用例 " + ascii(file.name))
    return int(summary[1])


def geometry():
    """Run the public authoring fixtures without Blender, private surveys or a rebake."""
    sitefit = ENGINE / "scripts/inspection/sitefit"
    groups = [
        (ROOT / "tools/terrain_survey", "test_*.py"),
        # The district runner has only the standard library. Exercise the
        # camera registration and triangulation here with the survey stack.
        (ROOT / "src/districts/huashan/film_routes", "test_*.py"),
        (ENGINE / "tests", "test_architecture.py"),
        (ENGINE / "tests", "test_map_*.py"),
        (ENGINE / "tests", "test_terrain_*.py"),
        (ENGINE / "tests", "test_flight_reuse.py"),
        (ENGINE / "tests", "road_support_test.py"),
        (ENGINE / "tests", "r79_blender_test.py"),
    ]
    if (sitefit / "overlap.py").exists():
        need((sitefit / "test_overlap.py").is_file(), "缺少叠面工具的几何反例")
    if any(sitefit.glob("test_*.py")):
        groups.append((sitefit, "test_*.py"))
    if (sitefit / "huijing_pits.py").is_file():
        need((ENGINE / "tests/test_flight_plaza.py").is_file(), "缺少汇景树框的航拍投影回归")
    # Cache invalidation runs in world() without the raster dependencies.
    groups.extend((ENGINE / "tests", f.name) for f in sorted((ENGINE / "tests").glob("test_flight_*.py"))
                  if f.name not in ("test_flight_cache.py", "test_flight_reuse.py"))
    count = sum(python_tests(*group) for group in groups)
    return f"{count} 项公开几何测试，含门阶、地表交叠、相邻地块与旧址。未读取私人测图。"


def world_tests(engine):
    """Keep mandatory suites and pick up new map regressions on their first PR."""
    files = {f"tests/{name}.test.ts" for name in TESTS}
    files.add("tests/retired-steps.test.mjs")
    # New stairways, edge repairs and survey tools need their own checks.
    # Globbing alone would silently drop their coverage after a file deletion.
    for recipe, case in (("hall_five", "map-entrances"), ("historic_steps", "historic-steps"),
                         ("admin_steps", "admin-steps"), ("poyang_deck", "poyang-deck"),
                         ("yuquan_deck", "yuquan-deck"), ("ningyin_bridge", "ningyin-steps"),
                         ("teaching_court", "teaching-steps"), ("ground_edges", "ground-edges"),
                         ("zhiyuan_steps", "zhiyuan-steps"), ("xiyuan_steps", "xiyuan-steps"),
                         ("huashan_bed", "huashan-junction"), ("print_rim", "print-rim"),
                         ("ground_rims", "ground-rims"), ("road_openings", "ground-yanshan-curb"),
                         ("admin_stone", "ground-admin-stone"), ("dingying_rim", "ground-dingying-kerb"),
                         ("pitch_bank", "pitch-bank"), ("arena_plaza", "ground-arena-plaza"),
                         ("arena_chords", "ground-arena-road"), ("huijing_verge", "ground-huijing-west"),
                         ("taishan_driveway", "taishan-driveway"), ("ruyuan_road", "ruyuan-road"),
                         ("xiyuan_grade", "xiyuan-grade"), ("zhiyuan_steps", "zhiyuan-root"),
                         ("observatory_apron", "observatory-return"), ("yanshan_cap", "yanshan-cap-steps"),
                         ("huijing_earth", "ground-huijing-earth"), ("earth_returns", "ground-earth-returns"),
                         ("observatory_apron", "observatory-bed"), ("yanshan_asphalt", "ground-yanshan-road")):
        if (engine.parent / "tools/terrain_survey" / (recipe + ".py")).is_file():
            files.add("tests/" + case + ".test.ts")
    for source, case in (("scripts/inspection/entries/flights.ts", "entry-survey"),
                         ("scripts/inspection/sitefit/huijing_joints.py", "map-huijing-joints"),
                         ("src/view/residenceParapets.json", "residence-parapets"),
                         ("src/content/yuquanWalls.ts", "yuquan-walls"),
                         ("src/systems/bareGround.ts", "walk-contour"),
                         ("src/view/adminHall/fit.ts", "admin-hall"),
                         ("src/content/huashanSills.ts", "ground-huashan-sills"),
                         ("src/content/roadLane.ts", "map-road-lane"),
                         ("src/content/roadWalk.ts", "road-foot"),
                         ("scripts/inspection/sitefit/detours.ts", "road-detours"),
                         ("src/view/libraryScreen.json", "library-screen"),
                         ("src/view/libraryStairs.ts", "library-stairs"),
                         ("src/view/streetDecks.ts", "ground-street-decks"),
                         ("src/view/authoredFinishes.ts", "authored-finishes"),
                         ("scripts/inspection/sitefit/mountedFinishes.ts", "mounted-finishes"),
                         ("scripts/inspection/sitefit/roadJointSurvey.ts", "road-joint-survey"),
                         ("scripts/inspection/sitefit/roadLinks.ts", "road-links"),
                         ("scripts/inspection/sitefit/roadLinksReplay.ts", "road-links-replay"),
                         ("src/view/grounds/roadMarkings.ts", "map-zijing-markings"),
                         ("scripts/inspection/sitefit/accessProfile.ts", "ground-access-profile"),
                         ("src/content/infoLouvers.ts", "map-library-roof"),
                         ("src/content/dingyingRoof.ts", "map-library-roof"),
                         ("scripts/inspection/sitefit/groundLanding.ts", "ground-landing"),
                         ("src/content/fanTape.ts", "ground-fan-tape"),
                         ("scripts/inspection/sitefit/rimReturns.ts", "ground-return-pairs"),
                         ("src/view/water/bed.ts", "ground-water-bed"),
                         ("src/view/grounds/returnCourses.ts", "ground-return-courses"),
                         ("src/view/historyHall/profile.ts", "history-hall")):
        if (engine / source).is_file():
            files.add("tests/" + case + ".test.ts")
    # Use the exact matcher used by PR planning and deletion checks.
    # Only read our own CI code, never a module from the submitted fixtures.
    case = runpy.run_path(str(Path(__file__).with_name("review.py")))["discovered_case"]
    files.update("tests/" + p.name for p in (engine / "tests").glob("*.test.ts")
                 if case("engine/tests/" + p.name) == "node")
    for name in sorted(files):
        need((engine / name).is_file(), "缺少地形测试 " + ascii(name))
    return sorted(files)


def unit_count(tap, files=()):
    # Node emits a passing file as its only "test" if it registered no cases.
    # The total alone therefore cannot protect a regression file edited empty.
    placeholder = re.search(r"^ok \d+ - ((?:.*[/\\])?tests[/\\].+\.test\.(?:ts|mjs))\s*$", tap, re.MULTILINE)
    if placeholder:
        raise ValueError("地形测试未注册用例 " + ascii(placeholder[1]))
    counts = {name: int(n) for name, n in re.findall(
        r"^# (tests|pass|fail|skipped|cancelled|todo) (\d+)\s*$", tap, re.MULTILINE)}
    need(counts.get("tests", 0) >= max(1, len(files)) and counts["tests"] == counts.get("pass")
         and all(counts.get(k) == 0 for k in ("fail", "skipped", "cancelled", "todo")),
         "地形测试未运行完整，请查看 TAP 输出")
    return counts["tests"]


def evidence(landings, crossings, replays):
    need(landings and len({r["id"] for r in landings}) == len(landings), "落点缺失或重复")
    for r in landings:
        need(r.get("okay") is True and r.get("grounded") is True and r.get("support") and
             not r.get("fail") and 0 <= r["diff"] < .17, "落脚或支撑异常 " + ascii(r["id"]))
    pairs = [("north", "south"), ("west", "east")]
    vehicles = ("fleet.blue", "fleet.yellow")
    expected = {("campus."+a+"-link", "campus."+b+"-link", v)
                for pair in pairs for a, b in (pair, pair[::-1]) for v in vehicles}
    need(len(crossings) == len(expected) and {(r["start"], r["end"], r["id"]) for r in crossings} == expected
         and all(r["grounded"] and not r["errors"] and not r.get("riding") and r["gap"] < .42
                 for r in crossings), "缺少双向过桥或下车证据")
    runs = {v+"-"+k for v in ("blue", "yellow") for k in ("gallery", "bank-118", "bank-270")}
    need(len(replays) == len(runs) and {r["label"] for r in replays} == runs
         and all(r["exactReplay"] is True for r in replays), "缺少坡道、岸线或回放证据")
    return (len(landings), len(crossings), len(replays), [r for r in landings if r.get("hit")])


def arrivals(routes, landings):
    """Require a route for every landing in the same build, including linked floors."""
    expected = {r["id"]: r["version"] for r in landings}
    need(expected and len(routes) == len(expected) and {r["id"] for r in routes} == set(expected),
         "步行导航与传送点清单不符")
    for row in routes:
        key = row["id"]
        leg = row["route"]
        need(row.get("version") == expected[key] and row.get("ok") is True and
             leg.get("reachable") is True and not leg.get("approach") and 0 <= row["gap"] < .75,
             "步行导航未抵达 " + ascii(key))
        if leg.get("transfer"):
            transfer = row.get("transfer") or {}
            need(leg["transfer"].get("destination") == key and transfer.get("ok") is True and
                 transfer.get("arrived") is True and 0 <= transfer["landing"] < .75 and
                 0 <= transfer["gap"] < .75, "缺少实际换层与抵达证据 " + ascii(key))
    return len(routes)


def porch_evidence(report, selected, offset, version, source):
    """entries/walk.ts records failures in JSON and silently filters replaced rows."""
    need(report.get("version") == version and re.fullmatch("[a-f0-9]{64}", version)
         and report.get("source") == source and report.get("before") is False, "入口版本或来源不符")
    rows = report["results"]
    need(selected and len(rows) == len(selected) and {r["row"] for r in rows} == set(selected)
         and not any(r["row"] in selected for r in report["replaced"]), "入口缺失、重复或已由新模型接管")
    for row in rows:
        item = selected[row["row"]]
        key = f"campus.plot.{item['key']}.entry-{item['index']}"
        need(row.get("id") == key and row.get("offset") == offset
             and row.get("door") == item["route"]["centers"][0], "入口或方向不符 " + ascii(key))
        need(not row.get("error") and row.get("stage") == "complete"
             and row.get("foot") and row["foot"] in row["support"]
             and row.get("threshold") and row["ticks"] > 0 and len(row["trace"]) == row["ticks"]
             and row["trace"][-1][1:4] == row["end"] and row["trace"][-1][4] == 1
             and math.isfinite(row["distance"]) and row["distance"] > 0,
             f"门阶往返未完成，行 {row['row']}，{ascii(row.get('error'))}")
    return len(rows)


def porches(rows, offset, out):
    table = json.loads(gzip.decompress((ENGINE / "content/authoring/structures/entrances.json.gz").read_bytes()))
    selected = {r["row"]: r for r in table["items"] if r["row"] in rows and r["status"] == "exterior"}
    need(rows and len(rows) == len(selected) and math.isfinite(offset), "请指定未重复的原表外部门阶行号及有限偏移")
    out = out.absolute()
    need(out.parent.is_dir() and not out.exists(), "请在已有目录指定新的入口报告")
    node = ["node", "--import", "tsx"]
    # Use exactly the same input set as entries/walk.ts. The agent CLI also
    # includes game/packs and may legitimately report a different version.
    code = ("import {compile} from './src/content/compiler.ts';"
            "import {loadSources} from './src/content/load.ts';"
            "console.log(compile(loadSources('campus'),'campus').version)")
    version = subprocess.check_output([*node, "--input-type=module", "-e", code], cwd=ENGINE, text=True).strip()
    subprocess.run([*node, "scripts/inspection/entries/walk.ts", ".", str(out),
                    "rows=" + ",".join(map(str, rows)), f"offset={offset}", "--trace"], cwd=ENGINE, check=True)
    count = porch_evidence(json.loads(out.read_bytes()), selected, offset, version, table["source"])
    return f"{count} 处原表门阶连续往返通过，横向偏移 {offset:g} 米，地图 {version[:12]}。"


def departures(plan, records, landings):
    """A broad box can clip a tree or a stair riser. Check real fixed-step exits."""
    need(plan and set(records) == set(plan), "缺少出发路线")
    checked = set()
    for name, leg in plan.items():
        mark = leg["from"]
        row = records[name]
        need(row.get("version") == landings.get(mark) and mark in landings and
             row.get("from") == mark and row.get("path") == leg["path"], "出发路线与落点版本不符")
        need(row.get("passed") is True and row.get("swimming") == 0 and row["longest"] <= 25 and
             row["step"] > 0 and math.isfinite(row["metres"]) and row["metres"] > .5, "落脚后未能离开")
        checked.add(mark)
    return checked


def walk(node, folder, env, landing):
    path = "scripts/inspection/sitefit/departures.json"
    plan = json.loads((ENGINE / path).read_bytes())
    need(all(re.fullmatch("[a-z0-9_-]+", k) for k in plan), "出发路线名无效")
    subprocess.run([*node, "scripts/inspection/districts/walk.ts", ".", path],
                   cwd=ENGINE, check=True, env=env)
    records = {k: json.loads((folder / "walk" / (k + ".json")).read_bytes()) for k in plan}
    checked = departures(plan, records, {r["id"]: r["version"] for r in landing})
    return len(records), checked


def drive_evidence(plan, records, version):
    need(isinstance(version, str) and re.fullmatch("[a-f0-9]{64}", version), "无效地图版本")
    need(plan and len({r["name"] for r in plan}) == len(plan), "重复或空的路测计划")
    need(all(math.isfinite(r["start"]) and math.isfinite(r["end"]) and r["start"] != r["end"]
             for r in plan), "无效路测范围")
    matches = {(r["name"], v): r for r in plan for v in r.get("vehicles", ["fleet.blue", "fleet.arrow"])}
    need(matches and len(matches) == sum(len(r.get("vehicles", ["fleet.blue", "fleet.arrow"])) for r in plan)
         and all(r.get("vehicles", True) for r in plan), "路测缺少车型或同一路线重复")
    need(len(records) == len(matches), "路测结果数量不同")
    for item in records:
        route = matches.pop((item["name"], item["id"]), None)
        need(route and item.get("way") == route["way"] and item.get("version") == version, "路测路线或版本不同")
        need(all(math.isfinite(item[k]) for k in ("end", "goal", "travel"))
             and item.get("stage") == "arrived" and not item.get("error") and not item.get("first")
             and 0 <= item["goal"] <= 4 and item["travel"] >= .8 * abs(route["end"] - route["start"])
             and abs(item["end"] - route["end"]) < 2, "路测未达终点或沿途碰撞")
    return len(records)


def turn_evidence(plan, sample, version):
    """Test the surveyed corridor, not a successful detour around the obstruction."""
    paths = {q["name"]: q["points"] for q in plan}
    need(paths and len(paths) == len(plan) and sample["version"] == version,
         "路口缺少独立路线或版本不符")
    expected = {(key, back) for key in paths for back in (False, True)}
    seen = set()
    for q in sample["report"]:
        name, back = q["name"], q["reverse"]
        key = (name, back)
        need(type(back) is bool and key in expected and key not in seen, "重复或未知的转向")
        seen.add(key)
        path = paths[name][::-1] if back else paths[name]
        trace = [(p[0], p[2]) for p in q["trace"]]
        need(len(path) >= 3 and trace and not q["error"] and not q["contacts"] and not q["events"]
             and q["air"] == q["wet"] == 0 and q["distance"] <= .18 and q["maxStep"] <= .092
             and math.dist(path[0], trace[0]) <= .2
             and math.dist(path[-1], q["end"][::2]) <= .18, f"{name} 途中受阻或偏离端点")
        cursor = 0
        for point in path[1:-1]:
            while cursor < len(trace) and math.dist(point, trace[cursor]) > .2:
                cursor += 1
            need(cursor < len(trace), f"{name} 未依次走过拐点")
            cursor += 1
    need(seen == expected, "缺少反向实走记录")
    return len(seen)


def turns(node, folder, env, version):
    site = "scripts/inspection/sitefit/"
    plan = site + "road-turns.json"
    out = folder / "turns.json"
    subprocess.run([*node, site + "reliefWalk.ts", plan, str(out)], cwd=ENGINE, env=env, check=True)
    return turn_evidence(json.loads((ENGINE / plan).read_bytes()), json.loads(out.read_bytes()), version)


def drive(node, folder, env, version):
    scripts = "scripts/inspection/sitefit/"
    plan = scripts + "drives.json"
    routes = json.loads((ENGINE / plan).read_bytes())
    ways = sorted(set(r["way"] for r in routes))
    need(ways and all(re.fullmatch(r"[0-9]+\.[0-9]+", w) for w in ways), "缺少路测路段")
    survey, trial = folder / "survey", folder / "drives"
    subprocess.run([*node, scripts + "network.ts", str(survey), "1.5", "--wide", "--hull", *ways],
                   cwd=ENGINE, check=True, env=env)
    subprocess.run([*node, scripts + "drive.ts", str(survey), str(trial), plan], cwd=ENGINE, check=True, env=env)
    need(json.loads((survey / "roads.json").read_bytes())["version"] == version, "路网与落点版本不符")
    return drive_evidence(routes, json.loads((trial / "report.json").read_bytes()), version)


def case_files(files, slot, total):
    # Use the sorted, deletion-checked manifest on every runner. Interleaving
    # spreads expensive stair/bridge cases and also covers newly added files.
    need(0 <= slot < total <= len(files), "无效地形测试分组")
    return files[slot::total]


def cases(slot=0, total=1):
    files = case_files(world_tests(ENGINE), slot, total)
    print("地形测试文件", json.dumps(files), flush=True)
    with tempfile.TemporaryDirectory(prefix="wushan-patches-") as tmp:
        suite = ["node", "--import", "tsx", "--test", "--test-reporter=tap", "--test-concurrency=2", *files]
        result = subprocess.run(suite, cwd=ENGINE, env=dict(os.environ, QA_OUT=tmp), stdout=subprocess.PIPE, text=True)
        print(result.stdout, end="", flush=True)
        result.check_returncode()
        count = unit_count(result.stdout, files)
    return f"{count} 项地形测试（{len(files)} 个文件，第 {slot+1}/{total} 组）。"


def world():
    """Local default still performs all tests and complete, unpartitioned routes."""
    return cases() + " " + traverse()


def traverse():
    subprocess.run(["node", "--import", "tsx", "../tools/ci/terrain-installed.mjs"], cwd=ENGINE, check=True)
    # Only the standard library is installed here. Do not fetch survey files
    # or require the native rasterizer to exercise cache invalidation.
    for script in ("tests/test_flight_cache.py", "tests/test_huashan_rebase.py"):
        subprocess.run([sys.executable, "-IB", script], cwd=ENGINE, check=True)
    with tempfile.TemporaryDirectory(prefix="wushan-terrain-") as tmp:
        folder = Path(tmp)
        env = dict(os.environ, QA_OUT=tmp)
        node = ["node", "--import", "tsx"]
        for entry in ("landing", "routes", "bridges", "terrain"):
            args = [tmp] if entry == "landing" else []
            subprocess.run([*node, "scripts/qa/"+entry+".ts", *args], check=True, cwd=ENGINE, env=env)
        landing, bridge, replay = (json.loads((folder / file).read_bytes())
                                   for file in ("landing.json", "bridges.json", "terrain.json"))
        land, bridges, replays, nearby = evidence(landing, bridge, replay)
        reached = arrivals(json.loads((folder / "routes.json").read_bytes()), landing)
        versions = {r["version"] for r in landing}
        need(len(versions) == 1, "混用地图版本")
        walked, exits = walk(node, folder, env, landing)
        version = versions.pop()
        drives = drive(node, folder, env, version)
        crossings = turns(node, folder, env, version)
        nearby = [r for r in nearby if r["id"] not in exits]
        note = ""
        if nearby:
            ids = [re.sub(r"[^a-zA-Z0-9_.-]", "?", r["id"])[:80] for r in nearby[:8]]
            note = f" 落点预检盒有 {len(nearby)} 处接触，落稳后仍需复看。" + "、".join(ids)
        return f"{land} 个传送落点，{reached} 条步行导航，{walked} 条步行离开路线，{bridges} 次双向过桥，{replays} 次地形回放，{crossings} 次路口实走，{drives} 次实驾。" + note


def main():
    p = argparse.ArgumentParser(description=__doc__)
    checks = {"inputs": inputs, "geometry": geometry, "world": world, "traverse": traverse}
    modes = p.add_subparsers(dest="mode", required=True)
    for key in checks:
        modes.add_parser(key)
    part = modes.add_parser("cases", help="按完整地形清单分组运行 Node 用例")
    part.add_argument("slot", type=int, help="从 0 开始的组号")
    part.add_argument("total", type=int, help="总组数")
    modes.add_parser("bindings", help="只核对装配与贴面、远景及草根的依赖")
    porch = modes.add_parser("porches", help="指定原表外部门阶，实走到达门口并原路返回")
    porch.add_argument("rows", nargs="+", type=int, help="entrances.json.gz 的 row，可给多个")
    porch.add_argument("--offset", default=0., type=float, help="横向偏移米数")
    porch.add_argument("--out", type=Path, required=True, help="新的实走记录 JSON")
    args = p.parse_args()
    if args.mode == "porches":
        msg = porches(args.rows, args.offset, args.out)
    else:
        msg = check_bindings(ENGINE)
        if args.mode == "cases":
            msg += " " + cases(args.slot, args.total)
        elif args.mode in checks:
            msg += " " + checks[args.mode]()
    print(msg)
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as log:
            log.write("### 五山地形\n\n" + msg + "\n")


if __name__ == "__main__":
    main()
