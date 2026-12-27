# SPDX-License-Identifier: GPL-3.0-only
"""The two LODs and the packed half-millimetre coordinates at the east walk."""

import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np
from earth_returns import STONE, continuous, resolve


class Grade:
    def __init__(self):
        self.frame = {"x": 950, "z": 292, "cols": 8, "rows": 8, "cell": 2}

    def __call__(self, p):
        return p[:, :, 1] + self.offset

    offset = 0.0


class EastReturn(unittest.TestCase):
    def setUp(self):
        work = TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.folder = Path(work.name)
        # L1 bbed05e86178bc78 / 2 / 3 after rounding, L0 1a46c56d7a480428 / 6 / 336.
        self.stone = np.array(
            [[[1908000, -9660, 600800], [1917800, -9860, 599600], [1917800, -9860, 599200]]]
        )
        self.earth = np.array(
            [[[1908000, -9668, 600800], [1917800, -9864, 599200], [1916200, -9728, 593600]]]
        )
        self.floor = Grade()
        for name in ("water.u8", "gaps.u8"):
            (self.folder / name).write_bytes(bytes(8))

    def match(self, ink=STONE, step=1, locked=False, moves=(0,), sides=(), wall=False, claimed=None):
        xz = (self.stone[:, :, 0] << 32) | (self.stone[:, :, 2] & 0xFFFFFFFF)
        keys, vertex = np.unique(xz, return_inverse=True)
        vertex = vertex.reshape(-1, 3)
        a, b = sorted(vertex[0, [0, 2]])
        walls = np.array([(a << 32) | b] if wall else [], dtype="i8")
        n = len(vertex)
        return resolve(
            vertex,
            keys,
            self.earth,
            walls,
            self.stone,
            np.full(n, ink),
            np.full(n, locked),
            np.full(n, step),
            self.floor,
            np.asarray(moves),
            np.asarray(sides),
            self.folder,
            2000,
            claimed=claimed,
        ).tolist()

    def test_unmoved_slab_finishes_the_run_without_jumping_a_rejected_edge(self):
        ends = np.array([[9, 2], [5, 9], [10, 11], [21, 10], [12, 2], [2, 9]])
        self.assertEqual(continuous(ends, [12]).tolist(), [True, True, False, False, True, True])
        self.assertFalse(continuous(ends, [110]).any())
        self.assertFalse(continuous(ends, []).any())
        self.assertFalse(continuous(ends[:0], [2]).any())

    def test_both_endpoints_are_exact_and_neither_top_moves(self):
        original = self.earth.copy(), self.stone.copy()
        self.assertEqual(self.match(), [[2, -4, -8]])
        self.assertEqual(self.match(step=2, moves=(2,)), [[2, -2, -4]])
        self.assertEqual(self.match(sides=(0, 1)), [[2, -4, -8]])
        for before, now in zip(original, (self.earth, self.stone)):
            np.testing.assert_array_equal(before, now)

    def test_dont_close_a_wrong_owner_or_double_an_existing_side(self):
        for tweak in [
            {"moves": ()},
            {"moves": (1,)},
            {"ink": 0x99B76104},
            {"sides": (2,)},
            {"wall": True},
            {"claimed": np.array([True])},
            {"locked": True},
        ]:
            self.assertEqual(self.match(**tweak), [])
        self.earth = self.earth[:, ::-1]
        self.assertEqual(self.match(), [])
        self.earth = np.repeat(self.earth[:, ::-1], 2, axis=0)
        self.assertEqual(self.match(), [])
        self.earth = self.earth[:1]
        self.stone = np.repeat(self.stone, 2, axis=0)
        self.assertEqual(self.match(), [])

    def test_owner_is_checked_on_soil_even_if_stone_is_on_another_page(self):
        with self.assertRaisesRegex(ValueError, "earth owners"):
            self.match(claimed=np.array([], dtype=bool))
        self.assertEqual(self.match(claimed=np.array([False])), [[2, -4, -8]])

    def test_split_crossing_keeps_both_wedges_or_defers_to_better_precision(self):
        self.earth[0, 0, 1] = -9658
        self.assertEqual(self.match(), [[2, -4, 2]])
        # Both fall on the stone lattice, but the intersection cannot be
        # represented at two-millimetre resolution within 0.5 mm.
        self.earth[0, 0, 1] = -9652
        self.assertEqual(self.match(step=4), [])
        self.earth[0, 0, 1] = -9659
        self.earth[0, 1, 1] = -9900
        self.stone[0, 2, ::2] = self.earth[0, 1, ::2] = self.stone[0, 0, ::2] + 1
        self.assertEqual(self.match(), [])

    def test_keep_cuts_water_and_tall_profiles_out(self):
        for name, bit in [("water.u8", 4 + 4 * 8), ("gaps.u8", 3 + 3 * 7)]:
            path = self.folder / name
            path.write_bytes((1 << bit).to_bytes(8, "little"))
            self.assertEqual(self.match(), [])
            path.write_bytes(bytes(8))
        self.floor.offset = 0.1
        self.assertEqual(self.match(), [])
        self.floor.offset = 0
        self.earth[0, 0, 1] = -9667
        self.assertEqual(self.match(step=2), [])
        self.earth[0, 0, 1] = -9701
        self.assertEqual(self.match(), [])
        self.earth[0, 0, 1] = -9668
        self.earth[0, 0, 0] += 1
        self.assertEqual(self.match(), [])


if __name__ == "__main__":
    unittest.main()
