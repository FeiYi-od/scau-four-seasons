# SPDX-License-Identifier: GPL-3.0-only
"""TS-007. Close only the two skins of the existing upper landing window."""
from hashlib import sha256

import numpy as np

from survey import read
from zhiyuan_steps import HIGH


KIND = "relief-glass-205495147"


def panes(site):
    source, faces = [], []
    for f in range(2563, 2567):
        i, index = site.face([*HIGH, f])
        local, ink = site.sample(i, index)
        _, x, y, z, q, _, mask = site.frames[i]
        if mask or q > .002 or bytes(ink).hex() != "748d9506":
            raise ValueError("changed Zhiyuan glass finish")
        source.append((f, local, ink))
        faces.append(np.asarray(local).reshape(3, 3)*q + [x, y, z])
    if sha256(repr(source).encode("ascii")).hexdigest() != "ba45572a60eb0e57bfa04621bc52971fc1261265e9b517948c82dc3f2e85a2b3":
        raise ValueError("changed Zhiyuan upper window")
    # No replacement of structural mullions or other neighbouring walls.
    # Refuse a future authoring export which already has the pane.
    walls = np.memmap(site.capture / "active.bin", mode="r", dtype="<f4").reshape(-1, 3, 3)
    at, nearby = 0, set()
    for name, count, family, support in read(site.capture / "active.json"):
        p = walls[at:at+count]
        at += count
        if not family.startswith("wall-") or not name.endswith(".23.13"):
            continue
        nearby.add(family)
        lo, hi = p.min(axis=1), p.max(axis=1)
        if np.any((lo < [760.205, 6.12, 446.77]).all(1) & (hi > [760.175, 2.40, 441.30]).all(1)):
            raise ValueError("occupied Zhiyuan window")
    if not {"wall-urban", "wall-urban_near", "wall-districts"} <= nearby:
        raise ValueError("missing Zhiyuan wall evidence")
    return np.rint(np.asarray(faces)*100).astype(int)


def glass_contacts(header, site):
    if "relief-steps-205495147" not in header["supports"] or any(row[2] == KIND for row in header["pages"]):
        raise ValueError("missing Zhiyuan stairs or duplicate window")
    points = panes(site)
    if not np.array_equal(points[:, :, 0], np.array([[76018]*3]*2 + [[76020]*3]*2)):
        raise ValueError("shifted Zhiyuan window")
    header["pages"].append([23, 13, KIND, 4, 760, 441, 761, 447])
    header["materials"][KIND] = "glass"
    local = points - [23*3200, 0, 13*3200]
    packed = local.reshape(-1, 9).T.astype("<i2").copy().view("u1")
    return packed.reshape(9, -1, 2).transpose(0, 2, 1).tobytes()
