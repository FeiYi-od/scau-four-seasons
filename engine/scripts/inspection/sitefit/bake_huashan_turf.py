# SPDX-License-Identifier: MIT
"""Fit Huashan's imported turf against the assembled walks.

Use the two sitefit capture directories (each contains scene/ and
fixed.json) and the corresponding engine roots. The second capture
must be made before applying hs2Turf.json. The survey only changes
the rendering copy of shared soil vertices, never paving or navigation.
"""
import argparse
import json
from collections import Counter
from pathlib import Path

import numpy as np
import shapely as sh
from scipy.optimize import minimize
from scipy.sparse import csr_matrix

from overlap_cells import pieces
from overlap_delta import captured_ground, fragments, lawn_view, previous, surface
from overlap_faces import Tape

WINDOW = [-1380, -635, -840, -72]
# X origin of the half-mm key shared with hs2Turf.ts. Keep the Z span
# under 524.288 m (one 20-bit half-mm field).
WEST = -1363
CLEARANCE = .012  # metres below the slab, including both quantisation errors
NAV = "public/campus/navigation.bin.gz"


def contacts(before, after, old_root, root):
    """Identify the two source faces of each exposed contact, including slivers."""
    _, _, _, index, _ = previous(before / "scene", WINDOW, old_root / NAV, .0025,
                                 [old_root, before / "fixed.json"])
    prior = index.get("visible-lawn")
    tape = Tape(after / "scene", WINDOW)
    ground = captured_ground(tape, root / NAV)
    batch = []
    for kind, a, b, cells in pieces(tape, ground, Counter()):
        if kind == "soil-above":
            batch.extend(fragments(a, b, cells))
    _, groups = lawn_view(tape, ground, batch, .0025, [root, after / "fixed.json"])
    pairs = set()
    for a, b, cells in groups:
        if prior is not None:
            cells = prior.subtract(*surface(tape, a, b, cells), True)
        for rows, pads, _ in fragments(a, b, cells):
            for i, j in zip(rows, pads, strict=True):
                if bytes(tape.v["ink"][tape.indices[i]]) == bytes.fromhex("99b76104"):
                    pairs.add((i, j))
    if not pairs:
        raise ValueError("Expected an unbedded survey")
    return tape, sorted(pairs)


def fit(tape, pairs):
    # A difference between two planes is affine. Its maximum on their
    # common polygon occurs at a corner. Use the full contact polygon so
    # the old green edge does not reappear next to the corrected portion.
    ids = {}
    columns, weights, required = [], [], []
    for i, j in pairs:
        cell = sh.polygons(tape.xz[i]).intersection(sh.polygons(tape.xz[j]))
        xz = sh.get_coordinates(cell)[:-1]
        points = np.c_[xz, np.ones(len(xz))]
        gap = points @ (tape.equations[i] - tape.equations[j])
        bary = points @ np.linalg.inv(np.c_[tape.xz[i], np.ones(3)])
        corners = [ids.setdefault(tuple(np.rint(v * 2000).astype(int)), len(ids)) for v in tape.p[i]]
        for w, distance in zip(bary, gap, strict=True):
            if distance > -CLEARANCE:
                columns.extend(corners)
                weights.extend(w.clip(0, 1))
                required.append(distance + CLEARANCE)

    need = np.asarray(required)
    basis = csr_matrix((weights, columns, np.arange(0, len(weights) + 1, 3)),
                       shape=(len(need), len(ids)))
    basis.sort_indices()
    basis.eliminate_zeros()
    # Minimum sum of squared displacements, with one lower bound per
    # contact. The dual has nonnegative multipliers, so no vertex rises.
    def objective(lam):
        drop = basis.T @ lam
        return .5 * (drop @ drop) - lam @ need, basis @ drop - need

    result = minimize(objective, np.zeros(len(need)), method="L-BFGS-B", jac=True,
                      bounds=[(0, None)] * len(need),
                      options={"maxiter": 3000, "ftol": 1e-13, "gtol": 1e-9})
    cuts = np.ceil((basis.T @ result.x) * 2000 - 1e-5).astype(int)
    if not result.success or np.min(basis @ cuts / 2000 - need) < -.0005:
        raise ValueError("Failed to fit soil on the WSP lattice")
    return zip(ids, cuts, strict=True)


def encode(samples):
    # Delta of packed half-mm XZ, original Y, maximum Y. Do not coalesce
    # two different ground layers at a single plan coordinate.
    rows = []
    for (x, y, z), cut in samples:
        if cut <= 0:
            continue
        campus = -1350 <= x / 2000 <= -870 and -600 <= z / 2000 <= -80
        # Only the three short strips along the east side of the pool:
        # the gate verge, former stair apron and brow of the service drive.
        pool = (
            (-1362 <= x / 2000 <= -1361 and -176 <= z / 2000 <= -173)
            or (WEST <= x / 2000 <= -1358 and -129 <= z / 2000 <= -123)
            or (-1360 <= x / 2000 <= -1359 and -77 <= z / 2000 <= -76)
        )
        if not (campus or pool):
            raise ValueError("Outside the Huashan walks and pool drive")
        code = (int(x) - WEST * 2000) * 1048576 + int(z) + 1200000
        rows.append((code, int(y), int(y - cut)))
    last = 0
    data = []
    for code, y, top in sorted(rows):
        if code <= last:
            raise ValueError("Ambiguous soil vertex")
        data.append(json.dumps([code - last, y, top], separators=(",", ":")))
        last = code
    lines = ["  " + ",".join(data[i:i + 6]) for i in range(0, len(data), 6)]
    return "[\n" + ",\n".join(lines) + "\n]\n"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for arg in ("before", "after", "old_root", "root", "out"):
        parser.add_argument(arg, type=Path)
    args = parser.parse_args()
    capture, contacts_found = contacts(args.before, args.after, args.old_root, args.root)
    packet = encode(fit(capture, contacts_found))
    with args.out.open("x", encoding="utf-8", newline="\n") as stream:
        stream.write(packet)
    print(len(contacts_found), "soil and paving contacts")
