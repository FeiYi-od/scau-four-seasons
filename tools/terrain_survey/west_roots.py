# SPDX-License-Identifier: GPL-3.0-only
"""Bake WestGrade lower wood loops from paired, already assembled captures.

Use --client (final --authoring --courses), --survey (--substrate --paired),
--root engine, --fixed and --trees. --check compares a fresh solve with the
installed bytes AND live renderer. --report records unresolved controls.
"""

import argparse
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
import shapely as sh


def rim(row, profile, code):
    u = min(1.0, code / (255 * 0.62))
    size = 1 - 0.61 * u * u * (3 - 2 * u)
    x, y, z = row["now"][:3]
    return [np.asarray(loop) * [size, 1.0, size] + [x, y - 1.125 * code / 255, z] for loop in profile["loops"]]


def edges(loops, triangles, ceiling=None):
    """Clip each complete wood edge to triangle barycentrics. For visibility
    a slab counts only over the actual subinterval above the open wood.
    Return None on ANY open interval, otherwise the worst signed gap.
    """
    if not len(triangles):
        return None
    p = np.asarray(triangles, float)
    basis = np.linalg.inv(np.concatenate([p[:, :, ::2], np.ones((*p.shape[:2], 1))], axis=2))
    a = np.concatenate(loops)
    b = np.concatenate([np.roll(loop, -1, axis=0) for loop in loops])

    def bound(q):
        w = np.column_stack([q[:, ::2], np.ones(len(q))]) @ basis
        y = (w @ p[:, :, 1:2])[:, :, 0]
        gap = q[None, :, 1] - y
        cuts = w + 1e-8
        if ceiling is not None:
            cuts = np.dstack([cuts, 0.001 - gap, ceiling - y])
        return cuts, gap

    left, g0 = bound(a)
    right, g1 = bound(b)
    delta = right - left
    t = -left / np.where(abs(delta) > 1e-13, delta, 1)
    lo = np.maximum(0, np.where(delta > 1e-13, t, 0).max(2))
    hi = np.minimum(1, np.where(delta < -1e-13, t, 1).min(2))
    hit = (hi >= lo) & ~((abs(delta) <= 1e-13) & (left < 0)).any(2)
    # A Float32 projected GLB edge can split at a few microns. Suppress
    # sub-ULP occlusion pinholes only. Never bridge a gap in the actual seat.
    slack = abs(np.spacing(np.float32(abs(a[:, ::2]).max()))) if ceiling is not None else 0.0
    for k in range(len(a)):
        tol = min(0.001, slack / max(np.linalg.norm(b[k, ::2] - a[k, ::2]), 1e-9)) + 1e-7
        covered = 0.0
        for l, h in sorted(zip(lo[:, k][hit[:, k]], hi[:, k][hit[:, k]])):
            if l > covered + tol:
                return None
            covered = max(covered, h)
        if covered < 1 - tol:
            return None
    return float(np.maximum(g0 + lo * (g1 - g0), g0 + hi * (g1 - g0))[hit].max())


def solve(row, profile, occluders, support):
    base = profile["base"]
    loops = rim(row, profile, base)
    if edges(loops, occluders, row["now"][1] + 0.8) is not None:
        return {"code": base}
    if row["protected"]:
        return {"code": base, "review": "protected"}
    # Only one continuous, signed WSP bed can own the full flare. A lamp,
    # handrail or GLB may hide it but must never supply a new root level.
    before = edges(loops, support)
    if before is not None and before <= 0:
        return {"code": base}
    if before is None:
        return {"code": base, "review": "missing support"}
    if before > 0.8:
        return {"code": base, "review": "review grade", "before": before}
    # Insetting towards the trunk may change slope at any triangle edge.
    # Enumerate in actual shader bytes, without assuming monotonic heights.
    for code in range(base + 1, 255):
        after = edges(rim(row, profile, code), support)
        if after is None:
            break
        if after <= -0.04:
            return {"code": code, "before": before, "after": after}
    return {"code": base, "review": "open or out of range", "before": before}


def single_bed(row, faces):
    """Reject holes, multiple floors, and stale soil left at the old grade."""
    if not faces:
        return "no measured bed"
    xyz = np.array([f["client"] for f in faces])
    if abs(row["bed"] - row["oldBed"]) > 0.01 and all(f["client"] == f["survey"] for f in faces):
        return "ungraded soil"
    hull = sh.convex_hull(
        sh.multipoints(np.concatenate([loop[:, ::2] for p in row["profiles"] for loop in rim(row, p, 0)]))
    )
    patches = sh.intersection(sh.polygons(xyz[:, :, ::2]), hull)
    if sh.difference(hull, sh.union_all(patches)).area > 1e-9:
        return "open bed"
    planes = np.linalg.solve(
        np.concatenate([xyz[:, :, ::2], np.ones((*xyz.shape[:2], 1))], axis=2), xyz[:, :, 1:2]
    )[:, :, 0]
    for j, p in enumerate(patches):
        for k in range(j):
            common = p.intersection(patches[k])
            if common.is_empty:
                continue
            joint = sh.get_coordinates(common)
            step = abs(np.c_[joint, np.ones(len(joint))] @ (planes[k] - planes[j])).max()
            if step <= 0.002:
                continue
            # The two sides of an old grass return can differ by several
            # mm. Only accept a documented boundary, never two stacked faces.
            a, b = faces[k], faces[j]
            if common.area > 1e-10 or step >= 0.04 or a["address"][:3] != b["address"][:3] or a["ink"] != b["ink"]:
                return "multiple levels"

            def side(f):
                return {tuple(v[::2]): (v[1], t[1]) for v, t in zip(f["client"], f["survey"])}

            u, v = side(a), side(b)
            shared = u.keys() & v.keys()
            if not shared or any(abs(u[x][0] - v[x][0]) > abs(u[x][1] - v[x][1]) + 0.001 for x in shared):
                return "different return"
    return None


class Local:
    """Use the same coverage readers as west_walks, with local stem boxes."""

    def __init__(self, rows):
        bounds = np.array([r["bounds"] for r in rows])
        self.low, self.high = bounds[:, 1], bounds[:, 4] + 1.6
        self.tree = sh.STRtree(sh.box(*bounds[:, (0, 2, 3, 5)].T))
        self.layers = [[] for r in rows]
        self.bed = [[] for r in rows]

    def add(self, p, source, slots=None):
        a, b = p.min(1), p.max(1)
        i, j = self.tree.query(sh.box(a[:, 0], a[:, 2], b[:, 0], b[:, 2]))
        keep = (a[i, 1] <= self.high[j]) & (b[i, 1] >= self.low[j])
        i, j = i[keep], j[keep]
        q = p[i].astype(float)
        n = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0])
        for t in np.flatnonzero(abs(n[:, 1]) > 1e-8):
            self.layers[j[t]].append(q[t])
            if slots is not None and abs(n[t, 1]) >= 0.60 * np.linalg.norm(n[t]):
                self.bed[j[t]].append(int(slots[i[t]]))

    def native(self, draw):
        for start in range(0, len(draw.v), 32768):
            p = draw.v["p"][start : start + 32768]
            offsets = np.arange(0, len(p), 64)
            lo = np.minimum.reduceat(p.min(1), offsets)
            hi = np.maximum.reduceat(p.max(1), offsets)
            hits, _ = self.tree.query(sh.box(lo[:, 0], lo[:, 2], hi[:, 0], hi[:, 2]))
            indices = (offsets[np.unique(hits), None] + np.arange(64)).ravel()
            ids = indices[indices < len(p)] + start
            groups, key = np.unique(np.searchsorted(draw.end, ids, "right"), return_inverse=True)
            ok = np.array([draw.rows[k][:2] != ["f647a6b352435262", 4] for k in groups], bool)
            ids = ids[ok[key]]
            if len(ids):
                self.add(draw.v["p"][ids], "wsp", ids)


def run(args, work):
    from ground_voids import context
    from void_cover import Occlusion

    from west_walks import Draw, need, read, sha

    live, survey = Draw(args.client, True), Draw(args.survey, False)
    m, fixed, trees = live.meta, read(args.fixed), read(args.trees)
    context(live, args.root, fixed)
    need(
        all(
            m[k] == survey.meta[k]
            for k in ("authoringWorld", "geometry", "layers", "frame", "rect", "source", "contact", "navigation")
        ),
        "not a survey pair",
    )
    need(
        trees["world"] == m["authoringWorld"]
        and trees["geometry"] == m["geometry"]
        and trees["contact"] == m["contact"]
        and trees["layers"] == [[l["path"], l["sha256"]] for l in m["layers"]],
        "wrong root survey",
    )
    env = dict(os.environ, TSX_DISABLE_CACHE="1")
    packet = {k: str(p) for k, p in vars(args).items()}
    packet.update(dir=str(work), spec=str(work / "boxes.json"), mode="geometry")
    for script in (Path(__file__).with_suffix(".mjs"), Path(__file__).with_name("west_walks.mjs")):
        subprocess.run(
            ["node", "--import", "tsx", "--input-type=module", "--eval", script.read_text()],
            env=env,
            cwd=args.root,
            check=True,
            input=json.dumps(packet),
            text=True,
        )
        if script.stem == "west_roots":
            loops = read(work / "loops.json")
            rows = loops["rows"]
            (work / "boxes.json").write_text(json.dumps([{"bounds": r["bounds"]} for r in rows]))
    manifest = read(work / "manifest.json")
    need(
        manifest["coverSHA256"] == sha(work / "covers.bin") and manifest["world"] == trees["world"],
        "stale frontage",
    )
    local = Local(rows)
    local.native(live)
    Occlusion.fronts(local, live)
    local.add(np.fromfile(work / "covers.bin", "<f4").reshape(-1, 3, 3), "west")
    registered = set(manifest["models"])
    other = [q for q in fixed["files"] if q["asset"] not in registered]
    Occlusion.models(local, live, {**fixed, "files": other}, args.root)

    table = {**loops["frame"], "roots": []}
    report = {"world": m["authoringWorld"], "count": len(rows), "changed": [], "review": [], "mismatched": []}
    for r, solids, hits in zip(rows, local.layers, local.bed, strict=True):
        # Restore only the documented WestGrade lawn and tree-pit swatches,
        # never classify a walk by its colour alone.
        selected = [
            i
            for i in hits
            if live.rows[live.block(i)][2] == 0
            and live.v[i]["ink"].tobytes().hex() in ("99b76104", "89936f09", "aeaa9964", "aeaa9967")
        ]
        states = [solve(r, p, solids, live.v["p"][selected]) for p in r["profiles"]]
        changes = [[p["stamp"], s["code"]] for s, p in zip(states, r["profiles"]) if s["code"] > p["base"]]
        issue = next((s["review"] for s in states if "review" in s), None)
        faces = []
        if changes and not issue:
            for i in selected:
                f = live.paired(i, survey)
                faces.append(
                    {
                        "address": f["address"],
                        "ink": f["client"]["ink"],
                        "client": f["client"]["world"],
                        "survey": f["survey"]["world"],
                    }
                )
            issue = single_bed(r, faces)
        if changes or issue:
            details = {
                "row": r["row"],
                "host": r["host"],
                "profiles": states,
                "faces": faces,
                "now": r["now"],
                "issue": issue,
            }
            if issue:
                report["review"].append(details)
            else:
                report["changed"].append(details)
                table["roots"].append(
                    dict(profiles=changes, **{k: r[k] for k in ("row", "host", "owner", "before", "now", "bed")})
                )
        if any(p["live"] != (p["base"] if issue else s["code"]) for s, p in zip(states, r["profiles"])):
            report["mismatched"].append(r["row"])
    return table, report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ("root", "client", "survey", "fixed", "trees"):
        parser.add_argument("--" + key, type=Path, required=True)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--out", type=Path)
    mode.add_argument("--check", type=Path)
    parser.add_argument("--report", type=Path)
    parser.add_argument("--strict", action="store_true")
    args = parser.parse_args()
    for k, v in vars(args).items():
        if isinstance(v, Path):
            setattr(args, k, v.absolute())
    sys.path[:0] = [str(args.root / "scripts/inspection/sitefit"), str(Path(__file__).resolve().parent)]
    with tempfile.TemporaryDirectory(dir=os.getenv("WUSHAN_SCRATCH")) as work:
        table, report = run(args, Path(work))
    print(
        "checked",
        report["count"],
        "indices",
        [r["row"] for r in report["changed"]],
        "review",
        [(r["row"], r["issue"]) for r in report["review"]],
    )
    if args.report:
        with args.report.open("x") as f:
            json.dump(report, f, allow_nan=False, indent=2)
    content = (json.dumps(table, separators=(",", ":"), allow_nan=False) + "\n").encode()
    if args.strict and report["review"]:
        raise ValueError("Review root contacts before installing")
    if args.check:
        if content != args.check.read_bytes() or report["mismatched"]:
            raise ValueError("Stale WestGrade tree table or runtime")
    else:
        with args.out.open("xb") as f:
            f.write(content)


if __name__ == "__main__":
    main()
