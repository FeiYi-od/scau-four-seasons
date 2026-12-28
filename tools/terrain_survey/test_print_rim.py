# SPDX-License-Identifier: GPL-3.0-only
import unittest
from collections import Counter
from types import SimpleNamespace

import numpy as np
import shapely as sh
from print_rim import CHUNK, FRAGMENT, FRAME, HOST, PARENTS, REAR, returns, stitch, vacancy


def source():
    points = [
        [6175, 272, -4325, 5000, 215, -4300, 6250, 264, -4300],
        [6250, 264, -4300, 7500, 335, -4275, 7325, 302, -4325],
        [7500, 335, -4275, 8750, 333, -4275, 8675, 318, -4300],
        [8750, 333, -4275, 10000, 198, -4250, 8675, 318, -4300],
        [5000, 215, -4300, 6325, 241, -4250, 10000, 198, -4250],
    ]
    return [[CHUNK, FRAGMENT, i, *([153, 183, 97, 4]*3), *p] for i, p in zip(PARENTS, points)]


def reverse():
    # The short chains on the south side of each 14.7 m chord, captured
    # from the unstitched WSP. The paving uses a different 1 mm frame.
    points = [
        [7325, 302, -4325, 8675, 318, -4300, 8675, 511, -4700],
        [10000, 198, -4250, 9100, 265, -4250, 9100, 79, -3750],
        [9100, 265, -4250, 8175, 302, -4250, 9100, 79, -3750],
        [8175, 302, -4250, 7250, 264, -4250, 7250, 94, -3750],
        [7250, 264, -4250, 6325, 241, -4250, 7250, 94, -3750],
        [5000, 215, -4300, 2650, 354, -4250, 6325, 241, -4250],
        [6325, 241, -4250, 5425, 312, -4250, 5425, 235, -4000],
        [5425, 312, -4250, 4500, 291, -4250, 5425, 235, -4000],
        [4500, 291, -4250, 3575, 332, -4250, 3575, 299, -4000],
        [3575, 332, -4250, 2650, 354, -4250, 3575, 299, -4000],
        [3675, 368, -4825, 2650, 354, -4250, 3825, 259, -4275],
        [3825, 259, -4275, 5000, 215, -4300, 4675, 387, -5400],
    ]
    course = [12, 16510, 31, 174, 170, 153, 102, *([174, 170, 153, 100]*2),
              16400, -7300, -3300, 14300, -8708, -300, 19700, -7892, -1800]
    return [[CHUNK, FRAGMENT, i, *([153, 183, 97, 4]*3), *p] for i, p in zip(REAR, points)] + [course]


class PrintRim(unittest.TestCase):
    def test_both_reverse_chains_use_exact_neighbour_vertices(self):
        front, rear = source(), reverse()
        side, west, east = returns(front, rear)
        self.assertEqual([len(side), len(west), len(east)], [2, 5, 7])
        turf = np.vstack((west, east))
        # Two donor slots retire. All other originals remain. Each edge
        # on the new top has exactly one reversed neighbour in 3D.
        keep = np.array([q[-9:] for q in front+rear[:-1] if q[2] not in (229, 236)]).reshape(-1, 3, 3)
        edges = Counter((tuple(t[k]), tuple(t[(k+1)%3])) for t in np.vstack((keep, turf)) for k in range(3))
        for tri in turf:
            for k in range(3):
                a, b = tuple(tri[k]), tuple(tri[(k+1)%3])
                self.assertEqual((edges[a, b], edges[b, a]), (1, 1))
        self.assertEqual(sh.area(sh.polygons(turf[:, :, ::2])).sum()*16, 3_440_000)
        n = np.cross(side[:, 1]-side[:, 0], side[:, 2]-side[:, 0])
        self.assertTrue((n[:, ::2] > 0).all() and not n[:, 1].any())
        self.assertEqual((side[0, 2]-side[0, 1]).tolist(), [0, 16, 0])
        self.assertEqual((side[1, 2]-side[1, 0]).tolist(), [0, 21, 0])
        for i in range(len(rear)):
            for j in (2, 14, -3):
                stale = reverse()
                stale[i][j] += 1
                with self.assertRaisesRegex(ValueError, "reverse edge"):
                    returns(front, stale)

    def test_both_openings_and_vertical_fold(self):
        rows = source()
        old = np.array(rows)[:, -9:].reshape(-1, 3, 3)
        new = stitch(rows)
        prior = sh.union_all(sh.polygons(old[:, :, ::2]))
        caps = sh.polygons(new[:2, :, ::2])
        self.assertEqual(sh.area(caps).tolist(), [15625, 15625])
        self.assertFalse(sh.area(sh.intersection(caps, prior)).any())
        self.assertEqual(sh.intersection(*caps).area, 0)
        for patch, x, z in zip(caps, [-301.75, -291.75], [-280.15, -280.05]):
            self.assertTrue(patch.contains(sh.Point((x+328)*250, (z+263)*250)))
        # All three sides of the vertical return must meet a single
        # oppositely wound neighbour, including the complete long edge.
        edges = Counter((tuple(t[k]), tuple(t[(k+1)%3])) for t in np.vstack((old, new)) for k in range(3))
        for tri in new:
            for k in range(3):
                a, b = tuple(tri[k]), tuple(tri[(k+1)%3])
                self.assertEqual((edges[a, b], edges[b, a]), (1, 1))
        a, e, c = new[2]
        self.assertEqual((2*c-a-e).tolist(), [0, 257, 0])

    def test_only_the_surveyed_host_and_four_neighbours(self):
        rows = source()
        h = HOST
        for v in [*rows[-1][-9:], *rows[-1][3:7], *stitch(rows).ravel().tolist()]:
            h = (h*31 + v) & 0xffffffff
        self.assertEqual(h, 2927010536)
        for i in range(len(rows)):
            for j in (2, 3, 14, -2):
                stale = source()
                stale[i][j] += 1
                with self.assertRaisesRegex(ValueError, "changed print centre"):
                    stitch(stale)

    def test_new_occupant_after_resurvey_rejected(self):
        rows = source()
        caps = stitch(rows)
        old = np.array(rows)[:, -9:].reshape(-1, 3, 3)
        records = np.empty(len(old)+1, dtype=[("p", "<f4", (3, 3))])
        records["p"][:-1] = old*FRAME[4]+FRAME[1:4]
        records["p"][-1] = records["p"][0]
        site = SimpleNamespace(frames=[FRAME], faces=records, rows=lambda _: slice(None))
        vacancy(site, caps)
        for patch in caps[:2]:
            records["p"][-1] = patch*FRAME[4]+FRAME[1:4]
            with self.assertRaisesRegex(ValueError, "occupied print centre"):
                vacancy(site, caps)
