# SPDX-License-Identifier: MIT
"""Join the original Xiyuan V11 entrance apron to both roads at the fork.

The campus bake clips the tiled walk at local u=76. Re-tessellate the last four
metres in its own material slots. Keeping the large faces in the middle
distance page prevents holes when the fine inlays have not streamed in.
"""

import math
from itertools import pairwise

import huashan_lake as lake
from huashan_pages import _axis, _page

# Colours identify the original V11 tile, border and wayfinding courses
# before the engine applies its site-coordinate stone finish.
TILE = bytes.fromhex("efe4d0")
PINK = bytes.fromhex("dea7a4")
YELLOW = bytes.fromhex("ffc354")
JOINT = (bytes.fromhex("c5bdae"), bytes.fromhex("afa697"), bytes.fromhex("a69f91"))
# The mitre shared by the lake road and the road to No. 15, east and north.
TIP = (-1087.974, 433.662)
LAKE = (TIP[1] - lake.CREST[1]) / (TIP[0] - lake.CREST[0])
HILL = 0.9768
MID = "dc6b79a77f550a83"
NEAR = "935ae8debb20fb43"
BEND = "4fc0822e6f0bb198"
GROUPS = {BEND: (28,), MID: (35, 42, 53, 55), NEAR: (14, 15, 16, 18, 19, 21, 22, 23)}


class Forecourt:
    def __init__(self, fit, ground):
        self.x, z, self.c, self.s = fit["paint"]["axes"][0]
        self.y = -z
        self.ground = ground
        # Two existing joints in the 58-strip landing. Put a station at the
        # exact road corner so a chord never cuts across the tip.
        self.tip = tip = self.local(*TIP)[1]
        self.crest = 6.4
        self.rows = sorted(
            [0.692 + i * (23.176 - 0.692) / 45 for i in range(46)] + [tip, self.crest]
        )

    def local(self, x, y):
        a, b = x - self.x, y - self.y
        return self.c * a + self.s * b, self.c * b - self.s * a

    def world(self, u, v):
        return self.x + self.c * u - self.s * v, self.y + self.s * u + self.c * v

    def span(self, v, axis=0):
        x, y = self.world(76, v)
        a, b = x - TIP[0], y - TIP[1]
        dx, dy = self.c + axis * self.s, self.s - axis * self.c
        return min(
            (b - LAKE * a - 0.005) / (LAKE * dx - dy),
            (-b - HILL * a - 0.005) / (HILL * dx + dy),
        )

    def vertex(self, v, t):
        u = 76 + t if t < 0 else 76 + t * self.span(v)
        x, y = self.world(u, v)
        if v <= self.tip:
            # The broken low ramp at the wing was a fitting artefact.
            # Keep the plane of the hall up to the short roadside landing.
            lift = max(0, (v - self.crest) / (self.tip - self.crest))
            z = lake.FLAT + 0.233 * max(t, 0) * lift
        else:
            a, b = self.world(76, v)
            w = min(1, (v - self.tip) / 6)
            join = lake.FLAT + w * (self.ground.height(a, -b) - 0.008 - lake.FLAT)
            if t < 0:
                z = lake.FLAT + (1 + t / 4) * (join - lake.FLAT)
            else:
                edge = self.world(76 + self.span(v), v)
                z = join + t * (self.ground.height(edge[0], -edge[1]) + 0.091 - join)
        return x, y, z

    def panels(self):
        for v in self.rows:
            columns = (-4, -3, -2, -1, 0)
            if v >= self.crest:
                columns += (0.2, 0.4, 0.6, 0.8, 1)
            yield [self.vertex(v, t) for t in columns]

    def height(self, u, v):
        # Interpolate on the exact diagonal used for both the visible slab
        # and support. Guidance bands must not cut down through the crossfall.
        for low, high in pairwise(self.rows):
            if not low - 0.001 <= v <= high + 0.001:
                continue
            t = (v - low) / (high - low)
            length = (1 - t) * self.span(low) + t * self.span(high)
            f = u - 72 if u < 76 else 4 + min(5, 5 * (u - 76) / length)
            i = min(8, max(0, int(f)))
            a, b = (-4, -3, -2, -1, 0, 0.2, 0.4, 0.6, 0.8, 1)[i : i + 2]
            left = self.vertex(low, a)[2]
            right = self.vertex(low, b)[2]
            top = self.vertex(high, a)[2]
            end = self.vertex(high, b)[2]
            # In a trapezoid the diagonal goes from lower right to upper left.
            width = 1 if i < 4 else length / 5
            r = width * (f - i)
            w = 1 if i < 4 else self.span(low) / 5
            if r <= w * (1 - t):
                return left + (right - left) * r / w + (top - left) * t
            w = 1 if i < 4 else self.span(high) / 5
            return end + (right - end) * (1 - t) + (top - end) * (width - r) / w
        raise ValueError("引导砖超出西园前场")

    def inlays(self, colour, side):
        # The widths and centres come from the V11 inlay at u=72.
        # Retain the local bearing until u=76, then ease towards the fork.
        if colour == PINK:
            mid, half, lift = (12.649, 20.537)[side], 0.147, 0.011
        else:
            mid, half, lift = (13.115, 20.071)[side], 0.057, 0.014
        for t in range(18):
            row = []
            for delta in (-half, half):
                v = mid + delta
                if t <= 4:
                    u = 72 + t
                    v -= 0.405 * t
                else:
                    v -= 1.62
                    run = self.span(v, 0.36) * (t - 4) / 13
                    u = 76 + run
                    v -= 0.36 * run
                x, y = self.world(u, v)
                row.append((x, y, self.height(u, v) + lift))
            yield row


def furniture(court, scene):
    # The stand-alone V11 has three troughs and three black/yellow posts.
    # The first trough survives the native crop. Fold the remaining two
    # along the actual kerb, clear of the road, inlay and both crossings.
    yaw = math.atan2(-HILL, 1)
    for u, v in ((76.12, 22.16), (77.06, 21.19)):
        x, y = court.world(u, v)
        h = court.height(u, v)
        scene.box((x, y, h + 0.185), (1.19, 0.68, 0.47), "454946", yaw)
        scene.box((x, y, h + 0.426), (1.213, 0.715, 0.064), "53524f", yaw)
        scene.box((x, y, h + 0.452), (1.1, 0.619, 0.019), "695741", yaw)
        scene.barriers.append(((x, y, h + 0.24), (1.19, 0.68, 0.48), yaw))
        for i in range(13):
            offset = (i - 6) * 0.083
            a = x + offset * math.cos(yaw) + 0.079 * (-1) ** i
            b = y + offset * math.sin(yaw) + 0.079 * (-1) ** i
            for j in range(6):
                angle = j * math.pi / 3 + 1.47 * i

                def leaf(r, w, z, angle=angle, a=a, b=b, h=h):
                    return (
                        a + r * math.cos(angle) - w * math.sin(angle),
                        b + r * math.sin(angle) + w * math.cos(angle),
                        h + z,
                    )

                scene.mesh(
                    [
                        leaf(0, 0, 0.46),
                        leaf(0.107, -0.057, 0.62),
                        leaf(0.155 + 0.026 * (i % 3), 0, 0.706 + 0.05 * ((i + j) % 3)),
                        leaf(0.107, 0.057, 0.62),
                    ],
                    [(0, 1, 2, 3)],
                    ("5f7736", "465f22", "5e7b29", "658742")[(i + 3 * j) % 4],
                )
    for i in range(3):
        u, v = 78.22 + i * 0.91, 20.03 - i * 0.93
        x, y = court.world(u, v)
        h = court.height(u, v)
        for j, (a, b) in enumerate(pairwise((-0.025, 0.53, 0.61, 0.673, 0.757, 0.833))):
            scene.cylinder(
                (x, y, h + (a + b) / 2),
                0.082,
                b - a,
                "f5bc37" if j % 2 else "292a27",
                12,
            )
        scene.barriers.append(((x, y, h + 0.414), (0.164, 0.164, 0.833), 0))


def extend(site, fit, ground, support):
    court = Forecourt(fit, ground)
    blocks = {(r["page"], r["chunk"]): r for r in fit["display"]}
    inside = []
    outside = []
    bands = {(colour, side): [] for colour in (PINK, YELLOW) for side in (0, 1)}
    changes = {}
    omit = {}

    def set_face(key, i, p, vertices):
        origin, step, moves = changes[key]
        for j, (x, y, h) in enumerate(vertices):
            for k, q in enumerate((x, h, -y)):
                off = 9 * i + 3 * j + k
                old = round((p[j][k] - origin[k]) / step)
                new = round((q - origin[k]) / step)
                if old == new:
                    continue
                if off in moves or abs(new) > 32767:
                    raise ValueError("西园门前铺地超出原分块")
                moves[off] = old, new

    for row in site.world["atlas"]["pages"]:
        page = row[11]
        if page not in GROUPS:
            continue
        chunks, data = _page(site, row)
        end = 0
        for j, (n, x, h, z, step, tex) in enumerate(chunks):
            start = end
            ink = start + 18 * n
            end = ink + (4 if tex < 2 else 9) * n
            if j not in GROUPS[page]:
                continue
            key = page, j
            record = blocks[key]
            origin = x, h, z
            changes[key] = (
                origin,
                step,
                {i: (a, b) for i, a, b in record.get("move", [])},
            )
            omit[key] = set()
            for i in range(n):
                colour = data[ink + i : ink + 3 * n : n]
                if page == BEND:
                    # The clipped tip of the small planted island would
                    # otherwise project over the uphill lane marking.
                    p = list(
                        zip(
                            *[
                                _axis(data, start, n, i, val, step, k)
                                for k, val in enumerate(origin)
                            ]
                        )
                    )
                    parts = [court.local(a, -b) for a, _, b in p]
                    if (
                        all(75.42 < u < 76.01 and 24.24 < v < 25.85 for u, v in parts)
                        and max(t[1] for t in p) > 2.49
                    ):
                        verts = [
                            (*court.world(u - 0.52 * max(0, v - 24.68), v), pt[1])
                            for (u, v), pt in zip(parts, p)
                        ]
                        set_face(key, i, p, verts)
                    continue
                if colour not in (TILE, PINK, YELLOW, *JOINT, bytes.fromhex("b0aba0")):
                    continue
                axes = [
                    _axis(data, start, n, i, val, step, k)
                    for k, val in enumerate(origin)
                ]
                points = list(zip(*axes))
                uv = [court.local(x, -z) for x, h, z in points]
                us, vs = zip(*uv)
                if (
                    page == NEAR
                    and min(us) >= 71.997
                    and max(us) < 76.003
                    and min(vs) < 0.67
                    and min(vs) > -1.45
                    and max(vs) < 0.696
                ):
                    if colour in (*JOINT, TILE):
                        omit[key].add(i)
                    elif colour == bytes.fromhex("b0aba0"):
                        raised = []
                        for (u, v), (xx, hh, zz) in zip(uv, points):
                            # Preserve the vertical skirts and only raise the paving
                            # and the coping which follows its top edge.
                            level = lake.FLAT - 0.22 * (u - 72)
                            if hh > level - 0.045:
                                hh = lake.FLAT + 0.011
                            raised.append((xx, -zz, hh))
                        set_face(key, i, points, raised)
                    continue
                if colour == bytes.fromhex("b0aba0"):
                    continue
                if (
                    min(us) < 71.997
                    or max(us) > 76.003
                    or min(vs) < 0.67
                    or max(vs) > 23.19
                ):
                    continue
                if colour == TILE and page == MID:
                    if not any(
                        a <= i < a + length and style == 81
                        for a, length, style in record["finish"]
                    ):
                        raise ValueError("西园门前砖面材质已变化")
                    slots = inside if j in (35, 42) else outside
                    slots.append((sum(vs), key, i, points))
                elif colour in (PINK, YELLOW) and page == NEAR:
                    side = int(sum(vs) / 3 > 16)
                    bands[colour, side].append((sum(us), key, i, points))
                elif colour not in JOINT or min(us) > 75.92:
                    omit[key].add(i)

    # Reserve the near-page slots for inlays only. Complete paving remains
    # visible even at the distances where individual strips are culled.
    if (len(inside), len(outside)) != (584, 639):
        raise ValueError("西园 V11 的门前平台分块已变化")
    groups = [inside, outside, *bands.values()]
    for group in groups:
        group.sort(reverse=True)

    def lay(slots, a, b, i, solid=False):
        for tri in [(a[i], a[i + 1], b[i]), (b[i], a[i + 1], b[i + 1])]:
            _, key, face, points = slots.pop()
            set_face(key, face, points, tri)
            if solid:
                support.append(tri)

    rim = [r for r in outside if r[1][1] == 55][:27]
    fringe = [r for r in inside if r[1][1] == 42][:28]
    for r in fringe:
        inside.remove(r)
    for r in rim:
        outside.remove(r)
    for a, b in pairwise(court.panels()):
        for i in range(len(a) - 1):
            lay(inside if i < 3 else outside, a, b, i, True)

    # Restore the cut half of the wing back to the original 36-station
    # curve. Use the same stone finish as the dining hall at every LOD.
    pivot = court.vertex(court.crest, 0)
    path = [(*court.world(76, -0.323), lake.FLAT)]
    path.extend(lake.wing(i) for i in range(12, 37))
    path.extend([(*lake.CREST, lake.FLAT), court.vertex(court.crest, 1)])
    for a, b in pairwise(path):
        _, key, face, points = rim.pop()
        tri = (pivot, a, b)
        set_face(key, face, points, tri)
        support.append(tri)
    # The baked south fringe is still present at u<=76. Its old support
    # descends 85 cm into the bank. Carry the level floor above it.
    low = [(72, -1.098), (72.727, -1.34)]
    low.extend(court.local(*lake.wing(i)[:2]) for i in range(1, 12))
    low.append((76, -0.323))
    for (u, v), (w, r) in pairwise(low):
        a, b, c, d = [
            (*court.world(i, j), lake.FLAT)
            for i, j in ((u, v), (w, r), (u, 0.692), (w, 0.692))
        ]
        for tri in ((a, b, c), (c, b, d)):
            _, key, face, points = fringe.pop()
            set_face(key, face, points, tri)
            support.append(tri)

    # Close the two short wedges against the bend at the flower bed and
    # the lake-side edge. The last row of the fan doubles as their seam.
    def cap(v, run):
        points = []
        for t in (0, 0.2, 0.4, 0.6, 0.8, 1):
            x, y = court.world(76 + t * run, v)
            points.append(
                (x, y, ground.height(x, -y) - 0.008 + 0.099 * min(1, t * run / 1.6))
            )
        return points

    ends = [
        (
            cap(court.rows[-1], court.span(court.rows[-1])),
            cap(23.43, 0.665),
            cap(24.12, 0.338),
            cap(24.68, 0.078),
        ),
    ]
    for edge in ends:
        for a, b in pairwise(edge):
            for i in range(5):
                lay(outside, a, b, i, True)
    for (colour, side), slots in bands.items():
        # Outer chips use the eastern tile group whose quantisation bounds
        # contain the junction. Keep slot order aligned with distance.
        discard = slots[34:]
        for _, key, face, _ in discard:
            omit[key].add(face)
        del slots[34:]
        for a, b in pairwise(court.inlays(colour, side)):
            lay(slots, a, b, 0)
    for group in [*groups, fringe, rim]:
        for _, key, face, _ in group:
            omit[key].add(face)
    for key, (_, _, moves) in changes.items():
        row = blocks[key]
        row["move"] = [[i, *moves[i]] for i in sorted(moves)]
        dropped = omit[key]
        if not dropped:
            continue
        for first, count in row.get("omit", []):
            dropped.update(range(first, first + count))
        runs = []
        for i in sorted(dropped):
            if runs and sum(runs[-1]) == i:
                runs[-1][1] += 1
            else:
                runs.append([i, 1])
        row["omit"] = runs
    return court
