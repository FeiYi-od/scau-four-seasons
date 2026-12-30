# SPDX-License-Identifier: GPL-3.0-only
"""Reinstate the missing north parapet of the Ningyin footbridge.

The old ground-height window lost 92 of the 192 inclined blocks and the
11 intervening piers. Take the existing vertical faces only. In particular
the slot between the coping and top rail remains open, as does the arch.
"""
from hashlib import sha256

import numpy as np

from ningyin_bridge import A, X, Z, PAGES
from survey import read

KIND = "relief-rail-693383709"
CENTER = Z - 1.712  # WIDTH / 2 - .108 in bridge.install
GAP = range(50, 142)
WIDTHS = np.array([.310, .166, .210, .186])


def members(site):
    for i, (page, chunk, _, fragment, *rest) in enumerate(site.blocks):
        if page not in PAGES:
            continue
        rows = site.faces[site.rows(i)]
        p = rows["p"].astype(float)
        cx, _, cz = p.mean(1).T
        for j in np.flatnonzero((abs(cx-X) < 7.4) & (abs(cz-CENTER) < .16) & (np.ptp(p[:, :, 1], axis=1) > .06)):
            t = p[j]
            x, _, z = .5*(t.max(0)+t.min(0))
            dx, dy, dz = np.ptp(t, axis=0)
            if dy > 1.2:
                # Both long sides and both returns of each square pier.
                r = round(12*(x-X)/A)
                if not -5 <= r <= 5 or abs(x-X-A*r/12) > .107 or abs(dy-1.226) > .002:
                    continue
                if not ((abs(dx-.209) < .003 and dz < .001 and abs(abs(z-CENTER)-.112) < .002)
                        or (abs(dz-.224) < .003 and dx < .001 and abs(z-CENTER) < .002)):
                    continue
            else:
                # 24 bays with 8 subdivisions each. Each course has its
                # own depth and height, including the narrow raised rim.
                r = int(np.floor((x-X)*96/A))+96
                if r not in GAP or abs(x-X-A*(r-95.5)/96) > .003:
                    continue
                if dz > .001 or abs(dx-A/96) > .002 or abs(2*abs(z-CENTER)-WIDTHS).min() > .003:
                    continue
            at = site.start[i]+j
            local, ink = site.sample(i, at)
            face = int(site.ids[at])
            if face != int(rows[j]["face"]):
                raise ValueError("derived Ningyin rail")
            yield (page, chunk, fragment, face), ink+local, t


def current(site):
    tape = np.memmap(site.capture/"active.bin", mode="r", dtype="<f4").reshape(-1, 3, 3)
    start, picked = 0, {}
    for name, count, family, support in read(site.capture/"active.json"):
        t = tape[start:start+count]
        start += count
        if family not in ("wall-fine", "wall-ground") or support or name not in (
            "surface.wall-fine.-19.-11", "surface.wall-fine.-18.-11",
            "surface.wall-ground.-19.-11", "surface.wall-ground.-18.-11",
        ):
            continue
        x, _, z = t.mean(1).T
        picked[name] = t[(abs(x-X) < 7.6) & (abs(z-CENTER) < .17)]
    if len(picked) != 4:
        raise ValueError("missing Ningyin wall pages")
    seen = np.rint(np.concatenate([picked[k] for k in sorted(picked)])*100).astype(int)
    if sha256(seen.astype("<i4").tobytes()).hexdigest() != "a8c1796981fdad0591b110df0b90620c3241d6b8a04bea0237495f99f98c47df":
        raise ValueError("changed Ningyin wall coverage")
    return seen


def missing(site):
    seen = current(site)
    items = sorted(members(site))
    stamp = sha256(repr([(key, line) for key, line, _ in items]).encode("ascii")).hexdigest()
    if stamp != "e9529b6d11ad92099d46deae3a362df6b4acd04e739ba01b76fca0ecfdcfcf85":
        raise ValueError("changed Ningyin parapet source")
    keep = []
    for _, _, t in items:
        tri = np.rint(t*100).astype(int)
        # Sixteen low returns at the two ends already have active contacts.
        # Compare complete triangles, irrespective of their vertex winding.
        d = np.max(abs(seen[:, None, :, :]-tri[None, :, None, :]), axis=3)
        if not np.any((d.min(axis=1) <= 1).all(axis=1) & (d.min(axis=2) <= 1).all(axis=1)):
            keep.append(tri)
    if len(keep) != 1544:
        raise ValueError("unpaired Ningyin parapet")
    return np.stack(keep)


def rail_contacts(header, site):
    """Append ordinary, non-load-bearing pages. No ground or wet edits."""
    if "relief-steps-693383709" not in header["supports"] or any(r[2] == KIND for r in header["pages"]):
        raise ValueError("missing or duplicate Ningyin bridge")
    faces = missing(site)
    tx = faces[:, :, 0].sum(1)//9600
    payload = bytearray()
    for tile, count in ((-19, 856), (-18, 688)):
        points = faces[tx == tile]
        if len(points) != count:
            raise ValueError("Ningyin rail crossed a new tile")
        x0, _, z0 = points.min((0, 1))//100
        x1, _, z1 = -(-points.max((0, 1))//100)
        header["pages"].append([tile, -11, KIND, count, int(x0), int(z0), int(x1), int(z1)])
        local = points-[tile*3200, 0, -11*3200]
        packed = local.reshape(-1, 9).T.astype("<i2").copy().view("u1")
        payload.extend(packed.reshape(9, -1, 2).transpose(0, 2, 1).tobytes())
    header["materials"][KIND] = "stone"
    return bytes(payload)
