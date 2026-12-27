# SPDX-License-Identifier: GPL-3.0-only
"""Small WSP seam captures. No Blender, private survey or full campus bake."""

import tempfile
import unittest
from pathlib import Path

import numpy as np
import shapely as sh

from game_relief import FACES
from ground_rims import CATALOGUE, Tape, inspect_scene, outline, prepare_rims
from inspect_rims import observations, save
from rim_geometry import SCALE, Unbound, mouths, outside, side_faces, vertices
from survey import read, write

SITES = {row[0]: row for row in read(CATALOGUE)["sites"]}
SITE = SITES["0191eef7348bc77e"]
GAP = outline(SITE)
COARSE, FINE = "a22df352e049ba7b", "a6f6e1b0fc7b568a"


def capture(extra=(), foreign=False):
    # The three exposed faces, in half-mm world space. One long 1 mm
    # paving edge borders two 0.5 mm L1 edges. Heights below are in cm.
    a, b, c = [104000, 12508, 793200], [97600, 13620, 777000], [100800, 13139, 785000]
    d = [102200, 12930, 787600]
    xyz = [[[109200, 11596, 806600], a, b], [b, c, d], [c, [104000, 12509, 793200], d], *extra]
    faces = np.zeros(len(xyz), dtype=FACES)
    faces["p"] = np.asarray(xyz) / SCALE
    faces["face"] = [448, 34, 35] + [35] * len(extra)
    faces["ink"] = [181, 173, 153, 0]
    if foreign:
        faces["ink"][3:] = [91, 90, 88, 0]
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        write(root / "capture.json", {"frame": {"x": 48, "z": 388, "cols": 4, "rows": 6, "cell": 2}})
        write(root / "road-grade.json", {"divisions": 4, "rows": 6, "cols": 4, "patches": []})
        write(root / "visible.json", [[COARSE, 5, 0, 4012, 598, 1], [FINE, 48, 1, 2440, 46, len(xyz)-1]])
        before = 66 + len(extra) + len(extra) % 2  # The tape omits collapsed partners, the frame counts them.
        write(root / "fragment-frames.json", {"frames": [
            [598, 72, 6, 407, .001, 694, False], [46, 54, 9, 392, .0005, before, False]]})
        np.array([[685, 679, 674, 670], [677, 672, 666, 661], [667, 661, 656, 650],
                  [656, 648, 643, 638], [646, 635, 629, 625], [642, 624, 617, 612]], "<i2").tofile(root / "survey.i16")
        (root / "gaps.u8").write_bytes(bytes(2))
        (root / "water.u8").write_bytes(bytes(3))
        faces.tofile(root / "visible.bin")
        np.tile(faces["ink"], (1, 3)).tofile(root / "corners.bin")
        np.array([448, 34, 35, *range(66, 66+len(extra))], "<u4").tofile(root / "ordinals.u32")
        return Tape(root, *inspect_scene(root, [GAP]))


class GroundRim(unittest.TestCase):
    def test_inspect_all_hosts_without_accepting_new_geometry(self):
        t = capture()
        t.hits *= 3
        rows = [SITE, ["0"*16, "1"*16, SITE[2]], ["2"*16, SITE[1], [[1, 1], [1, 8], [8, 8]]]]
        items = list(observations(t, rows))
        self.assertEqual([r["status"] for r in items], ["same", "review", "refused"])
        self.assertEqual(items[1]["candidate"], items[0]["current"])
        self.assertEqual(items[1]["previous"], "1"*16)
        self.assertNotIn("candidate", items[2])
        t = capture()
        t.parent[0] -= 1
        t.p[0, :, 1] += SCALE
        high, = observations(t, [SITE])
        self.assertEqual(high["reason"], "different levels")
        self.assertNotIn("candidate", high)
        self.assertFalse(t.commands())
        with tempfile.TemporaryDirectory() as tmp:
            target = Path(tmp) / "review.json"
            self.assertFalse(save({"total": 3, "counts": {"same": 1}, "sites": items}, target))
            self.assertEqual(read(target)["sites"], items)
            with self.assertRaises(FileExistsError):
                save({"total": 1, "counts": {"same": 1}}, target)

    def test_refuse_duplicate_overlap_or_a_different_source(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            write(root / "fragment-frames.json", {"geometry": "old"})
            for status, data, version in [
                ("duplicate", [SITE, SITE], "old"),
                ("overlapping", [SITE, ["a"*16, *SITE[1:]]], "old"),
                ("renew", [SITE], "new"),
            ]:
                catalogue = root / (status + ".json")
                write(catalogue, {"schema": 1, "geometry": "old", "sites": data})
                with self.assertRaisesRegex(ValueError, status):
                    prepare_rims(root, version, catalogue)

    def test_reverse_ownership_and_replay_on_the_assembled_surface(self):
        t = capture()
        ring = vertices(GAP)
        owner, depart, arrive, stamp = t.locate(0, ring)
        self.assertEqual(stamp, SITE[1])
        self.assertEqual(t.parent[owner].tolist(), [448, 34, 35])
        self.assertEqual((depart-arrive).tolist(), [-1, 0, 0])
        with self.assertRaisesRegex(Unbound, "ambiguous edge"):
            mouths(ring, t.p[:, ::-1])
        report = t.stitch(0, GAP, stamp)
        self.assertEqual(report["parent"], [FINE, 48, 35])
        self.assertEqual(t.courses[FINE], {48})
        self.assertEqual((report["missing"], report["spill"], report["rise"]), (0, 0, .0005))
        block, = t.commands()
        self.assertEqual(block[:6], [FINE, 48, 2440, 46, 66, 500])
        (at, source, signature, coords), = block[6]
        self.assertEqual((at, source, signature), (35, 35, 3114610387))
        made = np.array(coords).reshape(-1, 3, 3) + np.array([54, 9, 392]) * SCALE
        self.assertEqual(len(made), 13)
        self.assertEqual(sh.area(sh.polygons(made[:, :, ::2])).sum(), GAP.area)
        # A fresh bake reproduces the same commands. An already filled
        # client must not accept the patch a second time, even as new ink.
        fresh = capture()
        fresh.stitch(0, GAP, stamp)
        self.assertEqual(fresh.commands(), t.commands())
        for foreign in (False, True):
            occupied = capture(made, foreign)
            with self.assertRaisesRegex(Unbound, "occupied footprint"):
                occupied.stitch(0, GAP, stamp)
            self.assertFalse(occupied.commands())

    def test_reused_stone_and_changed_blend_weights_cannot_keep_the_same_binding(self):
        t = capture()
        t.stitch(0, GAP, SITE[1])
        block, = t.commands()
        with self.assertRaisesRegex(Unbound, "changed stone panel"):
            t.bind(FINE, 48, 35, block[6][0][3])
        self.assertEqual(t.commands(), [block])
        for lane in (7, 11):
            t.paint[2, lane] ^= 1
            self.assertNotEqual(t.commands()[0][6][0][2], block[6][0][2])
            t.paint[2, lane] ^= 1
        self.assertEqual(t.commands(), [block])

    def test_neighbour_change_stack_height_and_reserved_page_fail_closed(self):
        t = capture()
        t.parent[0] -= 1  # Same coordinates, changed owner opposite the chosen donor.
        with self.assertRaisesRegex(Unbound, "changed ground ownership"):
            t.stitch(0, GAP, SITE[1])
        stack = capture([t.p[2]+[0, 8, 0]])
        with self.assertRaisesRegex(Unbound, "ambiguous edge"):
            stack.stitch(0, GAP)
        high = capture()
        high.p[0, :, 1] += SCALE
        with self.assertRaisesRegex(Unbound, "different levels"):
            high.stitch(0, GAP, SITE[1])
        held = capture()
        held.reserved.add(COARSE)
        with self.assertRaisesRegex(Unbound, "reserved page"):
            held.stitch(0, GAP)
        for frame in t.frames:
            frame[6] = True
        with self.assertRaisesRegex(Unbound, "no eligible owner"):
            t.stitch(0, GAP)
        for rejected in (t, stack, high, held):
            self.assertFalse(rejected.commands())

    def test_clip_at_the_middle_knot_and_keep_both_land_masks(self):
        t = capture()
        clip = GAP.intersection(sh.box(97000, 776000, 100800, 794000))
        report = t.stitch(0, GAP, SITE[1], clip)
        self.assertAlmostEqual(report["area"], .04)
        self.assertEqual(report["missing"], 0)
        for _, _, _, _, _, unit, rows in t.commands():
            for _, _, _, v in rows:
                xyz = np.asarray(v).reshape(-1, 3) * (unit / 500) + np.array([54, 9, 392]) * SCALE
                self.assertTrue(sh.covers(clip, sh.points(xyz[:, ::2])).all())
        for name, cell in [("gaps", 7), ("wet", 9)]:
            blocked = capture()
            getattr(blocked, name)[cell] = 1
            with self.assertRaisesRegex(Unbound, "cutout or water"):
                blocked.stitch(0, GAP, SITE[1])
            self.assertFalse(blocked.commands())

    def test_whole_triangles_choose_a_representable_frame_without_rounding(self):
        t = capture()
        a, b = [140000, 12000, 784000], [140000, 12000, 786000]
        patch = np.array([[a, b, [139999, 12000, 784000]], [b, a, [144000, 12002, 784000]]])
        result = t.place([2, 0], patch)
        self.assertEqual([host for host, _ in result], [2, 0])
        for i, (host, local) in enumerate(result):
            _, x, y, z, q, *_ = t.frames[t.chunk[host]]
            np.testing.assert_array_equal(local * round(q*SCALE) + np.array([x, y, z])*SCALE, patch[i:i+1])
        patch[1, 2, 0] += 1  # Outside the fine frame and half a tick off the coarse frame.
        with self.assertRaisesRegex(Unbound, "no adjacent page frame"):
            t.place([2, 0], patch)

    def test_decimal_crossing_recovers_each_lip_but_not_a_real_offset(self):
        ring = vertices(outline(SITES["06133595d26b51eb"]))
        edges = np.array([
            [[-450000, 12510, 120260], [-450000, 12544, 120380], [-443400, 12740, 119000]],
            [[-443400, 12818, 119000], [-452000, 12814, 120800], [-442600, 14006, 122000]],
            [[-450000, 12734, 121000], [-450000, 12448, 120000], [-450500, 12568, 120500]]])
        ids, out, incoming = mouths(ring, edges)
        self.assertEqual(ids.tolist(), [0, 1, 2])
        self.assertAlmostEqual(out[2], 12557.07906724)
        self.assertAlmostEqual(incoming[2], 12814.93023256)
        ring[2, 1] += .001
        with self.assertRaisesRegex(Unbound, "ambiguous edge"):
            mouths(ring, edges)

    def test_side_that_changes_height_order_meets_at_one_shared_knot(self):
        top = np.array([[0, 10, 0], [12, 16, 0], [0, 0, 5]])
        sides = side_faces(top, [13, 16, 0], [10, 13, 0])
        self.assertEqual(sides.tolist(), [[[0, 10, 0], [0, 13, 0], [6, 13, 0]],
                                         [[12, 16, 0], [12, 13, 0], [6, 13, 0]]])

    def test_two_ended_return_covers_the_whole_side_exactly_once(self):
        # eec49b837c676005 / 7 / 544, local 2 mm units. A top-down
        # comparison misses both the opening and the duplicate wedge.
        u, v = [-3324, -2092, -536], [-5340, -2059, 490]
        top = np.array([u, v, [-3800, -2092, -350]])
        for left, right in ((68, 45), (-68, -45), (12, 12), (-1, -1)):
            with self.subTest(left=left, right=right):
                lo, hi = top[:2].copy()
                lo[1] += left
                hi[1] += right
                ends = top[:, 1].copy()
                starts = ends.copy()
                starts[0], ends[1] = lo[1], hi[1]
                strip = side_faces(top, starts, ends)
                np.testing.assert_array_equal(strip, [[u, hi, lo], [v, hi, u]])
                a, b = sh.polygons(strip[:, :, :2])
                expected = sh.Polygon(np.array([u, v, hi, lo])[:, :2])
                self.assertTrue(a.union(b).equals(expected))
                self.assertEqual(a.intersection(b).area, 0)
                self.assertTrue(a.intersection(b).equals(sh.LineString([u[:2], hi[:2]])))

    def test_vertical_return_reaches_the_chord_from_either_direction(self):
        self.assertEqual(outside(-2013.86666667, -2059, 1), -2013)
        self.assertEqual(outside(-2013.86666667, -2000, 1), -2014)
        np.testing.assert_array_equal(
            outside([20, 21, 23, -21, -23, 20 + 1e-9, 20 - 1e-9], [20, 10, 30, 10, -40, 10, 30], 4),
            [20, 24, 20, -24, -20, 20, 20],
        )
        with self.assertRaises(Unbound):
            outside(float("nan"), 10, 4)
        with self.assertRaises(Unbound):
            outside(10, 9, 0)

    def test_single_ended_returns_keep_the_original_triangle_and_order(self):
        a, b, c = [0, 10, 0], [12, 16, 0], [0, 0, 5]
        top = np.array([a, b, c])
        left = side_faces(top, [13, 16, 0], [10, 16, 0])
        right = side_faces(top, [10, 16, 0], [10, 13, 0])
        self.assertEqual(left.tolist(), [[a, [0, 13, 0], b]])
        self.assertEqual(right.tolist(), [[b, [12, 13, 0], a]])
        self.assertEqual(side_faces(top, top[:, 1], top[:, 1]).shape, (0, 3, 3))
