# SPDX-License-Identifier: MIT
"""Compare two paving_colour reports in either direction, without map assets.

  python3 -B paving_colour_delta.py CURRENT.json DELTA.json --reference PRIOR.json --strict

Only a new break on the same, previously unified asphalt contact blocks
strict mode. Intentional changes between materials, vertical steps and
unmatched sources do not prove a regression. Source RGB differences are
recorded independently of the effective deck and colour.
"""
import argparse
import json
import math
from collections import defaultdict
from hashlib import sha256
from pathlib import Path

import numpy as np

EPS = 2e-7  # endpoint precision in the saved reports is 0.1 micrometre
FIT = .001
MODES = ("close", "distant", "joined")


def address(o):
    """Original face, independent of which side came first or how a fan was split."""
    if "page" in o:
        return ("wsp", o["page"], o["chunk"], o["band"], o["fragment"], o["face"])
    return ("glb", o["asset"], o["sha256"], o["node"], o["material"], str(o["source"]), o["face"])


def qualified(report):
    # V1 did not store a kit id. Recover only its explicit asphalt target,
    # never conclude membership from a coincident RGB value.
    return report.get("streetId") == "path.asphalt" or (
        "streetId" not in report and bool(report.get("glb", {}).get("streetTone"))
    )


def contact(row, preserved):
    """Return ordered addresses, paired 3D edges and their membership states."""
    o = row["origins"]
    keys = list(map(address, o))
    order = sorted((0, 1), key=keys.__getitem__)
    active = []
    for k in order:
        source = o[k]
        if "asset" in source:
            identity = (source["asset"], source["sha256"], source["node"], source["material"])
            if any(lo <= source["face"] < hi for lo, hi in preserved.get(identity, ())):
                return None
            active.append(row["decks"][k][1] == 7)
        else:
            if not source["ink"].endswith("05"):
                return None
            active.append(True)
    p = np.array([o[k]["line"] for k in order], dtype=float)
    if p.shape != (2, 2, 3) or not np.isfinite(p).all():
        raise ValueError("Malformed contact endpoints")
    mid = p.mean(0)
    length = np.linalg.norm((mid[1] - mid[0])[::2])
    if abs(length - row["metres"]) > EPS or length <= EPS:
        raise ValueError("Invalid projected contact length")
    gap = p[0] - p[1]
    tight = (row["profile"] in ("shared", "fitted")
             and np.linalg.norm(gap[:, ::2], axis=1).max() <= FIT + EPS
             and np.abs(gap[:, 1]).max() <= FIT + EPS)
    # An unsigned GLB surface is not "bad" by itself. One formerly
    # registered side departing from its peer, however, is a material break.
    changed = row["mapped"][0] != row["mapped"][1] or active[0] != active[1]
    return tuple(keys[k] for k in order), p, active, tight, changed


class Boundaries:
    def __init__(self, report, mode):
        self.by_pair = defaultdict(list)
        self.active = {}
        self.broken = []
        self.report = report
        self.scope = qualified(report)
        self.stats = defaultdict(float)
        self.preserved, self.runs = defaultdict(list), defaultdict(list)
        for r in report.get("glb", {}).get("authored", []):
            ident = r["asset"], r["sha256"], r["node"], r["material"]
            self.preserved[ident].append((r["firstFace"], r["firstFace"] + r["faces"]))
        for r in report.get("glb", {}).get("tops", []):
            if r["kind"] == "asphalt" and r["deck"][1] == 7 and "registered" in r:
                ident = r["asset"], r["sha256"], r["node"], r["material"]
                self.runs[ident].extend(r["registered"])
        for row in report[mode]["sites"]:
            if row["kind"] != "asphalt" or row["profile"] not in ("shared", "fitted", "near"):
                continue
            ctx = contact(row, self.preserved)
            if ctx is None:
                continue
            key, line, active, tight, broken = ctx
            if row["rgb"][0] != row["rgb"][1]:
                self.stats["rawContact" if tight else "rawNeighbour"] += row["metres"]
            if tight and broken:
                self.broken.append((key, line, row))
            if not tight and broken:
                self.stats["reviewNeighbour"] += row["metres"]
            if not tight:
                continue
            self.by_pair[key].append((line, all(active) and not broken, broken))
            for side, state in zip(key, active, strict=True):
                if side in self.active and self.active[side] != state:
                    raise ValueError("Inconsistent source face registration")
                self.active[side] = state

    def implied(self, key, other):
        """V1 omits a clean same-RGB edge. Require *both* signed, active
        faces to occur on other contacts of the identical mounted scene.
        Neither disappearance nor an unchanged total is evidence of a fix.
        """
        a, b = self.report, other.report
        def covered(k):
            return k[0] == "glb" and (self.active[k] if k in self.active else any(
                low <= k[-1] < low + count for low, count in self.runs.get(k[1:5], ())))
        return (all(covered(k) for k in key)
                and a["world"] == b["world"] and a["geometry"] == b["geometry"]
                and a["glb"]["fixed"] == b["glb"]["fixed"]
                and bool(a["glb"].get("streetTone")))


def span(p, q):
    """Return the covered fractions of p with two matching source profiles."""
    a, b = p.mean(0), q.mean(0)
    line = (a[1] - a[0])[::2]
    t, u = (b[:, ::2] - a[0, ::2]) @ line / (line @ line)
    if abs(u - t) < EPS:
        return None
    lo, hi = max(0., min(t, u)), min(1., max(t, u))
    if hi <= lo:
        return None
    for v in (lo, hi):
        first = p[:, 0] + (p[:, 1] - p[:, 0]) * v
        second = q[:, 0] + (q[:, 1] - q[:, 0]) * ((v - t) / (u - t))
        if np.linalg.norm(first - second, axis=1).max() > FIT + EPS:
            return None
    return float(lo), float(hi)


def compare_side(subject, peer):
    """Partition by the actual endpoints of both reports. Stable matching
    tolerates a reversed pair or several short replacements for one chord.
    """
    seen = defaultdict(list)
    out = []
    for key, line, row in subject.broken:
        states = []
        for prior, good, bad in peer.by_pair.get(key, ()):
            limits = span(line, prior)
            if limits:
                states.append((*limits, "matched" if good else "existing" if bad else "review"))
        for duplicate in seen[key]:
            limits = span(line, duplicate)
            if limits:
                states.append((*limits, "duplicate"))
        seen[key].append(line)
        implied = not peer.by_pair.get(key) and peer.implied(key, subject)
        cuts = sorted({0., 1., *(x for l, h, _ in states for x in (l, h))})
        for lo, hi in zip(cuts, cuts[1:]):
            length = row["metres"] * (hi - lo)
            if length <= EPS:
                continue
            proof = {status for l, h, status in states if l <= lo and hi <= h}
            if "duplicate" in proof:
                continue
            if "existing" in proof:
                mode = "existing"
            elif not peer.scope or not subject.scope:
                mode = "review"
            elif proof == {"matched"}:
                mode = "matched"
            elif not proof and implied:
                mode = "signedFaces"
            else:
                mode = "review"
            points = line.mean(0)
            clipped = points[:1] + (points[1:] - points[:1]) * np.array([[lo], [hi]])
            out.append(dict(proof=mode, metres=round(length, 7), line=clipped.round(7).tolist(),
                            origins=key, mapped=row["mapped"], decks=row["decks"]))
    return out


def summary(rows):
    return dict(segments=len(rows), metres=round(math.fsum(s["metres"] for s in rows), 7), sites=rows)


def compare(old, new):
    for name in ("schema", "rect", "thresholdsMm"):
        if name not in new or old.get(name) != new[name]:
            raise ValueError("Incomparable " + name)
    if old["schema"] != 1 or ("joined" in old) != ("joined" in new):
        raise ValueError("Expected like-for-like paving colour reports")
    result = dict(schema=1, baseline=old["world"], world=new["world"], failed=False,
                  authored=new.get("glb", {}).get("authored", []), skipped=[])
    for mode in MODES:
        if mode not in old or mode not in new:
            if mode == "close":
                raise ValueError("Missing close report")
            result["skipped"].append(mode)
            continue
        first, last = Boundaries(old, mode), Boundaries(new, mode)
        fresh = compare_side(last, first)
        prior = compare_side(first, last)
        result[mode] = section = {
            "sourceMetres": {k: round(v, 7) for k, v in last.stats.items()},
            "regressions": summary([s for s in fresh if s["proof"] in ("matched", "signedFaces")]),
            "resolved": summary([s for s in prior if s["proof"] in ("matched", "signedFaces")]),
            "existing": summary([s for s in fresh if s["proof"] == "existing"]),
            "unmatched": summary([s for s in fresh if s["proof"] == "review"]),
            "unverifiedRemoval": summary([s for s in prior if s["proof"] == "review"]),
        }
        result["failed"] |= bool(section["regressions"]["segments"])
    return result


def against(path, current):
    raw = Path(path).read_bytes()
    return dict(compare(json.loads(raw), current), referenceSHA256=sha256(raw).hexdigest())


def finish(result, strict):
    for k in MODES:
        if k in result:
            print(k, *(f"{name} {result[k][name]['metres']:.7f} m"
                       for name in ("regressions", "resolved", "existing", "unmatched")))
    if result["failed"] and strict:
        raise SystemExit(1)


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("current", type=Path)
    cli.add_argument("output", type=Path)
    cli.add_argument("--reference", type=Path, required=True)
    cli.add_argument("--strict", action="store_true")
    args = cli.parse_args()
    if args.output.resolve() in {args.current.resolve(), args.reference.resolve()}:
        cli.error("Keep both input reports")
    result = against(args.reference, json.loads(args.current.read_bytes()))
    args.output.write_text(json.dumps(result, ensure_ascii=False, allow_nan=False) + "\n")
    finish(result, args.strict)


if __name__ == "__main__":
    main()
