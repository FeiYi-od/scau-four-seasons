# SPDX-License-Identifier: MIT
"""Compare two public overlap or ground-survey runs. Never infer a fix from fewer samples."""
import argparse
from collections import Counter, defaultdict
import gzip
from hashlib import sha256
import json
from math import hypot, isfinite
from pathlib import Path
import re
import struct

MIB = 1 << 20


def require(ok, label):
    if not ok:
        raise ValueError(label)


def number(v):
    return type(v) in (int, float) and isfinite(v)


def count(v):
    return type(v) is int and v >= 0


def read(path):
    return json.loads(path.read_bytes())


def sampling(folder, report):
    meta = read(folder / "capture.json")
    blocks = read(folder / "fragment-frames.json")
    require(meta["format"] == 1 and meta.get("authoringWorld") == report["world"] and
            blocks["native"] is False and blocks["geometry"] == report["geometry"] and
            not (folder / "ordinals.u32").exists() and
            all(meta[k] == report[k] for k in ("source", "geometry", "contact", "layers", "navigation")),
            "须提供对应版本的最终 --authoring 采样")
    x, z, right, bottom = meta["rect"]
    a, b, c, d = report["rect"]
    require(x <= a < c <= right and z <= b < d <= bottom and number(meta["step"]) and meta["step"] > 0,
            "采样没有覆盖分析框")
    # section.VISIBLE in format 1 is face u32, ink RGBA8, nine f32 coordinates.
    rows = read(folder / "visible.json")
    n = report["summary"]["captureFaces"]
    require(len(blocks["frames"]) == len(rows) and sum(row[5] for row in rows) == n and
            (folder / "visible.bin").stat().st_size == 44*n, "可见面缺失或采样与报告不符")
    return {k: meta[k] for k in ("rect", "step", "w", "h", "frame")}


def layers(rows, engine=None):
    """Match layerFiles / ContactLayers. Only inflate verified local references."""
    require(len(rows) <= 32 and len({row["path"] for row in rows}) == len(rows), "接触层超量或重复")
    packed = decoded = 0
    for row in rows:
        path, size = row["path"], row["bytes"]
        require(re.fullmatch(r"campus/[a-z0-9][a-z0-9._-]*\.gz", path) and
                count(size) and 0 < size <= 8*MIB, "接触层路径或体积异常")
        packed += size
        if engine:
            file = engine / "public" / path
            require(file.stat().st_size == size and sha256(file.read_bytes()).hexdigest() == row["sha256"],
                    "本地接触层与采样不符 " + path)
            with gzip.open(file) as data:
                length = len(data.read(32*MIB+1))
            decoded += length
            require(length <= 32*MIB and decoded <= 48*MIB, "接触层展开超预算 " + path)
    return dict(files=len(rows), slotsLeft=32-len(rows), packed=packed,
                decoded=decoded if engine else None, decodedLeft=48*MIB-decoded if engine else None)


def source_pair(site):
    return tuple((s["page"], s["chunk"], s.get("band", 0), s["fragment"], s["face"]) for s in site["sources"])


def inspect_sites(report, engine):
    require(report["schema"] == 1, "未知叠面报告版本")
    stats, sites, rect = report["summary"], report["sites"], report["rect"]
    require(len(rect) == 4 and all(map(number, rect)) and rect[0] < rect[2] and rect[1] < rect[3],
            "检查框无效")
    config = report["settings"]
    require(all(number(config[k]) and config[k] >= 0 for k in ("near", "stripeGap", "join", "minimum")),
            "叠面阈值缺失")
    require(all(count(stats[k]) for k in ("captureFaces", "examined", "pairs", "soilPairs", "stripePairs", "small", "sites")) and
            0 < stats["examined"] <= stats["captureFaces"] and stats["pairs"] > 0 and
            all(map(count, stats["materials"].values())) and sum(stats["materials"].values()) == stats["examined"],
            "缺少可比较的材料或交叠采样")
    kinds = Counter(s["kind"] for s in sites)
    require(stats["sites"] == len(sites) and stats["byKind"] == dict(kinds), "叠面记录缺失或分类不符")
    sources = Counter()
    for site in sites:
        x, y, z = site["point"]
        left, top, right, bottom = site["box"]
        require(all(map(number, (x, y, z, *site["box"], site["area"], site["peak"], site.get("score", 0)))) and
                site["area"] > 0 and rect[0]-1e-6 <= left <= x <= right <= rect[2]+1e-6 and
                rect[1]-1e-6 <= top <= z <= bottom <= rect[3]+1e-6 and
                len(site["sources"]) == 2, "叠面证据超出检查框或缺失")
        sources[source_pair(site)] += 1
    if engine:
        atlas = read(engine / "content/campus/atlas.json")
        require(atlas["source"] == report["source"] and atlas["layers"] == report["layers"] and
                all(atlas[k]["sha256"] == report[k] for k in ("geometry", "contact", "navigation")),
                "候选采样与本地 atlas 不符")
    data = dict(examined=stats["examined"], pairs=stats["pairs"], materials=stats["materials"],
                soilPairs=stats["soilPairs"], stripePairs=stats["stripePairs"],
                belowMinimum=stats["small"], candidates=dict(kinds), layers=layers(report["layers"], engine))
    return data, sources


def neighborhoods(before, after, join):
    """Approximate overlap.py clusters using just published boxes and representative floors."""
    sites = before + after
    cut = len(before)
    pairs = list(map(source_pair, sites))
    active, links, anchored = [], [], set()
    for i in sorted(range(len(sites)), key=lambda k: sites[k]["box"][0]):
        a = sites[i]
        left, top, _, bottom = a["box"]
        active = [j for j in active if sites[j]["box"][2] + join >= left]
        for j in active:
            v = sites[j]
            if (i < cut) == (j < cut) or a["kind"] != v["kind"] or abs(a["point"][1]-v["point"][1]) >= .35:
                continue
            _, z0, right, z1 = v["box"]
            if hypot(max(left-right, 0), max(top-z1, z0-bottom, 0)) <= join:
                links.append((i, j))
                if pairs[i] == pairs[j]:
                    anchored.update((i, j))
        active.append(i)
    parent = list(range(len(sites)))

    def root(k):
        while parent[k] != k:
            parent[k] = parent[parent[k]]
            k = parent[k]
        return k

    for i, j in links:
        # Distinct continuing sites often have overlapping bounding boxes.
        if i in anchored and j in anchored and pairs[i] != pairs[j]:
            continue
        parent[root(i)] = root(j)
    groups = defaultdict(lambda: ([], []))
    for i, site in enumerate(sites):
        groups[root(i)][i >= cut].append(site)
    return groups.values()


def changes(a, b, order):
    ranked, reminders = [], []
    before_only = 0
    for old, new in neighborhoods(a["sites"], b["sites"], a["settings"]["join"]):
        if not new:
            before_only += len(old)
            continue
        if not old:
            match = "unmatched"
        elif len(old) != len(new):
            match = "split" if len(old) < len(new) else "merge"
        elif len(new) > 1:
            match = "regroup"
        else:
            match = "pair" if source_pair(old[0]) == source_pair(new[0]) else "sourceChanged"
        area = [round(sum(s["area"] for s in rows), 8) for rows in (old, new)]
        peak = [max((s["peak"] for s in rows), default=None) for rows in (old, new)]
        da = round(area[1]-area[0], 8)
        dp = round(peak[1]-peak[0], 7) if old else None
        growth = not old or da > 0 or dp > 0
        if not growth and match == "pair":
            continue
        # Score differences jump when a thin edge changes class. Weight the
        # strongest current site by the fraction of area or peak newly seen.
        fraction = max(0, da / area[1])
        if dp and dp > 0:
            fraction = max(fraction, dp / max(dp, abs(peak[0]), abs(peak[1]), a["settings"]["near"]))
        focus = max(new, key=lambda s: s.get("score", s["area"]))
        priority = focus.get("score", focus["area"]) * fraction
        row = dict(kind=focus["kind"], point=focus["point"], match=match, area=area, peak=peak,
                   areaDelta=da, peakDelta=dp, priority=round(priority, 10), before=old, after=new)
        (ranked if growth else reminders).append(row)

    def key(r):
        peak = r["peakDelta"] if r["before"] else r["peak"][1]
        first = {"priority": -r["priority"], "area": -r["areaDelta"], "peak": -peak, "position": r["point"],
                 "kind": r["kind"], "source": source_pair(r["after"][0])}[order]
        return first, -r["priority"], -r["areaDelta"], -peak, r["point"], r["kind"]

    added = sum(not r["before"] for r in ranked)
    return dict(order=order, new=added, expanded=len(ranked)-added, beforeOnly=before_only,
                ranked=sorted(ranked, key=key), reminders=sorted(reminders, key=key))


def witnesses(tag, pose, ground, w, h):
    """Check the reference pixel and the first hit, including unlike viewports."""
    wanted = pose[6] if len(pose) > 6 else []
    samples = ground.get("rays", [])
    require(isinstance(wanted, list) and isinstance(samples, list) and len(wanted) == len(samples),
            "定点射线数量不符 " + tag)
    failures, seen = [], set()
    for ref, sample in zip(wanted, samples):
        require(isinstance(ref, list) and len(ref) in (2, 5, 7) and sample["reference"] == ref,
                "定点射线与机位表不符 " + tag)
        x, y = ref[:2]
        rw, rh = ref[5:] if len(ref) == 7 else (1344, 840)
        require(all(map(count, (x, y, rw, rh))) and x < rw and y < rh and
                (len(ref) == 2 or isinstance(ref[2], str) and re.fullmatch(r"[a-f0-9]{16}", ref[2])
                 and count(ref[3]) and count(ref[4])), "无效的定点射线 " + tag)
        # Perspective camera uses vertical FOV. Matching the width fraction
        # would test another point when the phone has a wider screen.
        u, v = w/2 + (x+.5-rw/2)*h/rh - .5, (y+.5)*h/rh - .5
        key = (round(u, 7), round(v, 7))
        require(-.5 <= u < w-.5 and -.5 <= v < h-.5 and key not in seen and
                all(number(sample[c]) and abs(sample[c]-p) < 1e-7 for c, p in (("x", u), ("y", v))),
                "定点射线重复、偏移或越界 " + tag)
        seen.add(key)
        hits = sample["layers"]
        require(isinstance(hits, list), "无效的定点命中记录 " + tag)
        first = hits[0] if hits else None
        if not first or "天空" in first["path"]:
            failures.append(dict(reference=ref, reason="sky" if first else "empty"))
        else:
            tile = first.get("tile") or {}
            actual = [tile.get(k) for k in ("page", "chunk", "sourceFace")]
            if len(ref) == 2:
                if actual == ["f647a6b352435262", 4, 0]:
                    failures.append(dict(reference=ref, reason="backdrop", actual=actual))
            elif actual != ref[2:5] or not all(map(count, actual[1:])):
                failures.append(dict(reference=ref, reason="source", actual=actual))
    return dict(count=len(wanted), unresolved=failures)


def picture(folder, tag, pose, frame):
    """A partial wobble.json may already exist if the run stopped between shots."""
    g = frame.get("ground")
    require(g and g.get("pose") == pose and pose[0] == tag and re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9._-]*", tag),
            "缺少带版本和机位的 ground-survey 报告，或机位不符 " + ascii(tag))
    w, h = frame["width"], frame["height"]
    require(count(w) and count(h) and w*h and count(frame["tick"]) and frame["invalid"] is False and
            frame["stillChanged"] == 0 and number(frame["mean"]) and frame["mean"] >= 5, "静帧异常 " + tag)
    png = (folder / (tag+".png")).read_bytes()
    require(png.startswith(b"\x89PNG\r\n\x1a\n\0\0\0\rIHDR") and png[16:24] == struct.pack(">II", w, h)
            and png.endswith(b"IEND\xae\x42\x60\x82"), "图片缺失、截断或尺寸不符 " + tag)
    ratings, cells = frame["ratings"], frame["cells"]
    require(len(ratings) == 5 and all(map(count, ratings)) and ratings == sorted(ratings, reverse=True)
            and ratings[0] <= w*h and sum(cells.values()) == ratings[2], "亮度采样不完整 " + tag)
    checked, gaps, peaks = g["checked"], g["gaps"], g["peaks"]
    require(count(checked) and len(gaps) <= min(5, checked) and checked <= min(g["candidates"], 16)
            and (not g["candidates"] or checked)
            and len(peaks) <= min(8, len(cells)), "射线采样异常 " + tag)
    if "hits" in frame:
        require(len(frame["hits"]) == min(8, len(cells)), "缺少来源采样 " + tag)
    for p in peaks + frame.get("hits", []):
        require(len(p["values"]) == 9, "毫米位移序列不足 " + tag)
    caps = [name for name, full in (("rays", checked == 16), ("gaps", len(gaps) == 5),
                                     ("peaks", len(peaks) == 8), ("hits", len(frame.get("hits", [])) == 8)) if full]
    return dict(png=sha256(png).hexdigest(), flickerPixels=ratings[2], checked=checked, gaps=len(gaps),
                nearPairs=sum(p["nearPair"] for p in peaks), atLimit=caps, draws=frame["draws"],
                triangles=frame["triangles"], actor=g["actor"], witnesses=witnesses(tag, pose, g, w, h))


def pictures(paths, reports, poses, names):
    selected = {p[0]: p for p in poses if not names or p[0] in names}
    require(selected and len({p[0] for p in poses}) == len(poses) and
            (not names or len(selected) == len(names)), "机位表重复或指定机位不存在")
    a, b = reports
    require(a["errors"] == b["errors"] == [] and list(a["out"]) == list(b["out"]) and
            set(a["out"]) == selected.keys(), "机位漏采、顺序不同或页面报错")
    rows, versions, screens = {}, [set(), set()], set()
    for tag in a["out"]:
        shots = [r["out"][tag] for r in reports]
        require(shots[0]["tick"] == shots[1]["tick"], "模拟时刻不同 " + tag)
        rows[tag] = []
        for i, shot in enumerate(shots):
            rows[tag].append(picture(paths[i].parent, tag, selected[tag], shot))
            versions[i].add(shot["ground"]["version"])
            screens.add((shot["width"], shot["height"], "hits" in shot))
    require(len(screens) == 1 and all(len(s) == 1 for s in versions), "混用版本、视口或来源采样模式")
    width, height, sources = screens.pop()
    return dict(mode="ground-survey", versions=[s.pop() for s in versions], width=width, height=height,
                sources=sources, shots=rows, sameImages=[tag for tag, (x, y) in rows.items() if x["png"] == y["png"]],
                note="左右依次为基线和候选。亮度反转也包含正常边缘。达到采样上限时复查原图和源面。")


def compare(paths, versions=None, views=None, names=None, box=None, engine=None, captures=None, order=None, closed=False):
    a, b = reports = [read(path) for path in paths]
    if "out" in a or "out" in b:
        require("out" in a and "out" in b and views and not box and not engine and not captures and not order,
                "两份画面报告须用 --views 指定机位表，不混用叠面参数")
        out = pictures(paths, reports, read(views), names)
        out["referenceRays"] = sum(r[0]["witnesses"]["count"] for r in out["shots"].values())
        out["unresolved"] = [sum(len(r[i]["witnesses"]["unresolved"]) for r in out["shots"].values())
                             for i in (0, 1)]
        if closed:
            require(out["referenceRays"] > 0, "选中的机位没有定点射线")
            failed = [tag for tag, (_, new) in out["shots"].items() if new["witnesses"]["unresolved"]]
            require(not failed, "候选版定点射线未命中 " + ", ".join(failed))
    else:
        require(not closed, "定点射线检查需要两份 ground-survey 报告")
        require(not views and not names and a["rect"] == b["rect"] and (not box or a["rect"] == box)
                and a["settings"] == b["settings"], "叠面范围、材料分类或阈值不一致，请用同一分析器重跑两版")
        frame = None
        if captures:
            frame = sampling(captures[0], a)
            require(frame == sampling(captures[1], b), "采集窗口、网格或步长不一致")
        left, old = inspect_sites(a, None)
        right, new = inspect_sites(b, engine)
        same = a["geometry"] == b["geometry"]
        out = dict(mode="overlap", versions=[a["world"], b["world"]], rect=a["rect"], settings=a["settings"], capture=frame,
                   sameGeometry=same, sharedSourcePairs=sum((old & new).values()) if same else None,
                   before=left, after=right, lostMaterials=sorted(set(left["materials"])-set(right["materials"])),
                   fewerSamples=[k for k in ("examined", "pairs", "soilPairs", "stripePairs") if left[k] > right[k]],
                   review=changes(a, b, order or "priority") if same else None,
                   note="pairs 是交叠采样量。框、代表面与分数仅用于复查排序，拆并前后按面积合计和最大峰值比较。少采、换底图或候选消失均需回查。")
    current = out["versions"]
    require(all(re.fullmatch(r"[a-f0-9]{64}", v) for v in current), "缺少完整世界版本")
    if versions:
        require(all(re.fullmatch(r"[a-f0-9]{12,64}", key) and v.startswith(key)
                    for v, key in zip(current, versions)), "报告与指定版本不符")
    out.update(schema=1, versionsPinned=bool(versions), sameWorld=current[0] == current[1],
               identicalReports=a == b, reports=[sha256(p.read_bytes()).hexdigest() for p in paths])
    return out


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("reports", type=Path, nargs=2, metavar=("BEFORE", "AFTER"))
    p.add_argument("--versions", nargs=2, metavar=("OLD", "NEW"))
    p.add_argument("--views", type=Path)
    p.add_argument("--require-closed", action="store_true", help="候选版必须命中机位表的全部定点射线")
    p.add_argument("--camera", nargs="+")
    p.add_argument("--box", type=float, nargs=4)
    p.add_argument("--captures", type=Path, nargs=2, metavar=("OLD_CAPTURE", "NEW_CAPTURE"))
    p.add_argument("--engine", type=Path)
    p.add_argument("--sort", choices=("priority", "area", "peak", "position", "kind", "source"),
                   help="叠面按复查优先级、面积增量、峰值增量、坐标、种类或两组来源排序")
    p.add_argument("--out", type=Path)
    args = p.parse_args()
    try:
        data = compare(args.reports, args.versions, args.views, args.camera, args.box, args.engine, args.captures, args.sort,
                       args.require_closed)
        content = json.dumps(data, ensure_ascii=False, indent=2, allow_nan=False)
        if args.out:
            with args.out.open("x", encoding="utf-8") as target:
                print(content, file=target)
        else:
            print(content)
    except (KeyError, TypeError, ValueError, IndexError, EOFError, OSError) as error:
        p.error(str(error))


if __name__ == "__main__":
    main()
