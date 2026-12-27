# SPDX-License-Identifier: GPL-3.0-only
"""Small native subset of d7e4, including the 5-way crest and two buried lips."""

import unittest
from copy import deepcopy
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

import numpy as np
import shapely as sh
from entrance_bake import Passage
from game_relief import FACES
from grade_surface import Grade
from lawn_faces import SCALE, cover
from songshan_bed import PAGE, STONE, bed, fit_bed, inspect
from songshan_crest import CREST, NORTH, SOUTH
from survey import read

# Half-millimetre XYZ. Keep the native ordinals, including the children
# of 2752 which exist before the apron is assembled.
# fmt: off
POINTS=np.array([
    [-413800, 5192, 199800],[-413800, 5444, 203200],
    [-413000, 5048, 201000],[-413000, 5050, 200000],
    [-412600, 4404, 191600],[-412600, 6752, 189000],
    [-412000, 5096, 199000],[-412000, 5172, 200000],
    [-412000, 5420, 202000],[-411000, 5050, 199000],
    [-411000, 5242, 201000],[-410900, 5068, 194000],
    [-410000, 5068, 194000],[-410000, 5214, 200000],
    [-407000, 5862, 195000],[-407000, 6016, 196000],
    [-406750, 6018, 198250],[-406600, 5280, 198200],
    [-406600, 5526, 205200],[-406500, 6144, 198250],
    [-406500, 6158, 198000],[-406500, 6196, 195500],
    [-406500, 6212, 197000],[-406500, 6240, 196500],
    [-406250, 6270, 198250],[-406250, 6284, 198000],
    [-406250, 6298, 197750],[-406250, 6312, 197500],
    [-406250, 6326, 197250],[-406000, 5280, 198070],
    [-406000, 5282, 198000],[-406000, 5292, 198250],
    [-406000, 5364, 197750],[-406000, 5498, 197500],
    [-406000, 5500, 196870],[-406000, 5516, 196790],
    [-406000, 5520, 196770],[-406000, 5578, 197000],
    [-406000, 5600, 196350],[-406000, 5616, 196270],
    [-406000, 5650, 196100],[-406000, 5694, 195870],
    [-406000, 5736, 196000],[-406000, 5780, 195430],
    [-406000, 5784, 195410],[-406000, 5790, 195370],
    [-406000, 5896, 195000],[-406000, 6208, 194000],
    [-405800, 6534, 195400],[-405800, 7292, 192800],
    [-405800, 7982, 187400],[-402400, 7210, 195600],
    [-400800, 7648, 195800],[-399200, 5964, 200000],
    [-399200, 6360, 196600],[-399200, 6478, 196600],
    [-399000, 6552, 195800],[-398800, 6148, 191200],
    [-398800, 6536, 195200],[-398800, 6550, 193800],
    [-392000, 5950, 195000],[-392000, 6086, 195000],
    [-392000, 8268, 184400],[-398800, 8424, 185800],[-412600, 5068, 194000],
])
FACES_7={
    9:[62,63,57], 10:[63,50,57], 11:[57,61,62],
    12: [50, 5, 49], 14: [4, 49, 5], 15: [57, 50, 49],
}
FACES_10={
    70: [49, 59, 57], 71: [59, 61, 57], 81: [48, 58, 59],
    82: [58, 61, 59], 83: [59, 49, 48], 198: [61, 56, 55],
    216: [61, 58, 51], 217: [58, 48, 51], 236: [52, 61, 51],
    293: [18, 53, 17], 294: [60, 54, 53], 295: [54, 17, 53],
    296: [17, 0, 1], 298: [1, 18, 17], 876: [47, 14, 46],
    894: [46, 14, 21], 957: [15, 42, 21], 961: [42, 46, 21],
    962: [42, 15, 23], 1052: [22, 37, 23], 1055: [37, 42, 23],
    1056: [37, 22, 28], 1102: [27, 33, 28], 1103: [27, 26, 33],
    1105: [33, 37, 28], 1106: [33, 26, 32], 1123: [26, 25, 32],
    1125: [32, 25, 30], 1235: [6, 7, 9], 1236: [6, 3, 7],
    1243: [7, 13, 9], 1244: [7, 8, 10], 1248: [8, 7, 2],
    1268: [20, 19, 25], 1269: [20, 16, 19], 1270: [25, 24, 30],
    1271: [25, 19, 24], 1272: [30, 24, 31], 2749: [45, 48, 47],
    2750: [49, 11, 12], 2751: [49, 47, 48], 2752: [49, 12, 47],
    2754: [45, 44, 48], 2759: [11, 49, 4], 2760:[4,64,11], 2801: [30, 29, 55],
    2802: [55, 35, 30], 2803: [35, 55, 36], 2804: [56, 36, 55],
    2808: [41, 51, 48], 2809: [48, 43, 41], 2810: [44, 43, 48],
    2815: [39, 52, 51], 2816: [51, 40, 39], 2817: [41, 40, 51],
    2823: [38, 34, 61],
}
SPLIT=[
    13100, -7354, -15600, 12050, -7910, -15300, 11500, -8244, -15000,
    12500, -8097, -15000, 13000, -7896, -15000, 13100, -7354, -15600,
    13100, -7354, -15600, 11500, -8244, -15000, 12000, -8298, -15000,
    12000, -8298, -15000, 12500, -8097, -15000, 13100, -7354, -15600,
    12050, -7910, -15300, 11000, -8466, -15000, 11500, -8244, -15000,
]
GRID=np.array([
    [383, 364, 370, 373, 354, 325, 351, 382],
    [237, 202, 263, 348, 340, 306, 332, 381],
    [253, 253, 276, 377, 336, 309, 297, 306],
    [253, 256, 265, 286, 300, 292, 285, 285],
    [270, 271, 273, 276, 279, 279, 279, 279],
    [275, 277, 278, 272, 273, 273, 273, 273],
],dtype="<i2")
FINE=[
    [-8, 0, 0, 0, 0, 0, 14, 14, 14, 12, 14, 28, 27, 27, 28, 29, 13, 12, 14, 14, 14, 0, 0, 0, 0, 0],
    [-7, 0, 0, 0, 0, 0, 14, 12, 11, 11, 0, 29, 25, 23, 20, 0, 14, 11, 5, 7, 8, 0, -5, -12, -6, 0],
    [-6, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 8, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, -8, 0, -14, -15, -13, -17, -22, -27, -27, -27, -8, -13, -13, -13, -14, 0, 0, 0, 0, 0],
    [1, 0, -5, -12, -6, 0, -13, -21, -29, -20, -25, -27, -37, -46, -48, -50, -14, -23, -47, -36, -25, 0, -24, -48, -24, 0],
    [2, 0, 0, 0, 0, 0, -25, 0, 0, 0, 0, -50, 0, 0, 0, 0, -25, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [8, 0, 0, 0, 0, 0, -43, -40, -36, -34, -41, 9, 18, 26, 26, 26, 4, 13, 13, 13, 13, 0, 0, 0, 0, 0],
    [9, 0, -24, -48, -24, 0, -41, -63, -86, -47, 0, 26, 10, -5, 0, 9, 13, -3, -8, 0, 5, 0, -6, -11, -7, 0],
    [10, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 9, 0, 0, 0, 0, 5, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [17, 0, -6, -11, -7, 0, 0, -6, -12, -16, -11, 0, -7, -13, -15, -15, 0, -8, -8, -6, 18, 0, 0, 0, 0, 0],
    [18, 0, 0, 0, 0, 0, -11, 0, 0, 0, 0, -15, 0, 0, 0, 0, 18, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [24, 0, 0, 0, 0, 0, 9, 8, 5, 5, 6, 10, 9, 8, 8, 8, 5, 5, 4, 4, 4, 0, 0, 0, 0, 0],
    [25, 0, 0, 0, 0, 0, 6, 4, 0, 0, 0, 8, 6, 3, 3, 3, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [26, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
]
# fmt: on


def local(folder):
    site = Passage.__new__(Passage)
    site.capture = folder
    site.blocks = [
        [PAGE, 7, 0, 7226, 6950, len(FACES_7)],
        [PAGE, 10, 0, 14826, 3848, len(FACES_10)],
    ]
    site.frames = [
        [6950, -218, 15, 73, 0.001, 6956, False],
        [3848, -216, 11, 112, 0.001, 3852, False],
    ]
    site.index = {(PAGE, 7): 0, (PAGE, 10): 1}
    site.ids = np.array([*FACES_7, *FACES_10])
    site.start = np.array([0, len(FACES_7), len(site.ids)])
    site.faces = np.zeros(len(site.ids), dtype=FACES)
    site.faces["p"] = POINTS[[*FACES_7.values(), *FACES_10.values()]] / SCALE
    site.faces["face"] = site.ids
    site.faces["ink"] = [153, 183, 97, 4]
    site.faces["ink"][np.isin(site.ids, STONE)] = [174, 170, 153, 0]
    np.tile(site.faces["ink"], (1, 3)).tofile(folder / "corners.bin")
    split = [
        2752,
        site.sample(1, site.face((PAGE, 10, 14826, 2752))[1])[0],
        SPLIT.copy(),
    ]
    # Keep only the seam and the entrance on the current panel.
    spec = {
        "fans": [
            [PAGE, 7, 7226, 6950, 6956, 4, [], []],
            [PAGE, 10, 14826, 3848, 3852, 20, [], [split]],
        ],
        "groundEdges": [
            [PAGE, 7, 7226, 6950, 6960, 0, [], []],
            [PAGE, 10, 14826, 3848, 3872, 326890312, [], [883, 68, 59]],
        ],
        "entries": {
            "blocks": [
                {
                    "page": PAGE,
                    "chunk": 7,
                    "before": 6960,
                    "edits": [[195]],
                    "extension": [],
                }
            ]
        },
    }
    # Preserve the native origin. Re-centring the 2 m grid changes which
    # side of half a millimetre IEEE rounding selects for a few samples.
    frame = {"rows": 993, "cols": 1601, "x": -1600, "z": -1152, "cell": 2}
    x, z = 696, 623
    grid = np.zeros((993, 1601), dtype=GRID.dtype)
    grid[z - 1, x : x + 8] = [450, 443, 438, 435, 435, 434, 420, 394]
    grid[z : z + 6, x : x + 8] = GRID
    patches = [[(z + k // 8) * 1601 + x + k % 8, *row] for k, *row in FINE]
    with patch(
        "grade_surface.read", return_value=dict(frame, divisions=4, patches=patches)
    ):
        return site, spec, Grade(folder, frame, grid)


class SongshanTest(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.site, self.spec, self.grade = local(Path(folder.name))

    def test_signed_top(self):
        bank, signature, report, _ = bed(self.site, self.spec, self.grade)
        self.assertEqual(
            signature,
            read(
                Path(__file__).resolve().parents[2]
                / "engine/src/content/songshanBed.json"
            ),
        )
        self.assertEqual(report["pairs"], 1365)
        self.assertEqual(report["returns"], 1)
        self.assertEqual(report["added"], 1254)
        self.assertLess(report["crest"]["coreErrorM"], 0.05)
        self.assertLess(report["stoneErrorM"], 0.083)
        self.assertLess(report["turfErrorM"], 0.057)
        self.assertEqual(bank.edges[7], [883, 68, 0])
        prior = sh.union_all(cover(bank.old))
        final = sh.union_all(cover(bank.panels))
        for boundary, area in (
            ([(-203, 98.135), (-203, 98.175), (-196, 97.5), (-200.4, 97.9)], 0.137),
            (
                [(-203, 99.1 - 0.8 * 0.3 / 3.7), (-199.6, 98.3), (-203, 99.035)],
                0.00022972973,
            ),
        ):
            hole = sh.Polygon(np.array(boundary) * SCALE)
            self.assertAlmostEqual((hole - prior).area / SCALE**2, area)
            self.assertAlmostEqual((hole - final).area, 0.0)

    def test_crest_same_position(self):
        before = deepcopy(self.spec)
        fit_bed(self.site, self.spec, self.grade)
        # Only the number of child faces preceding the untouched entrance changes.
        before["entries"]["blocks"][0]["before"] += 296
        before["fans"][0][5] += 296
        before["groundEdges"][0][4] += 296
        self.assertEqual(before["entries"], self.spec["entries"])
        self.assertEqual(self.spec["fans"][0][:7], before["fans"][0][:7])
        self.assertEqual(self.spec["groundEdges"][0], before["groundEdges"][0])
        self.assertEqual(self.spec["fans"][1][7][0][0], 2752)
        copies = []
        for index, ns in enumerate((NORTH, SOUTH)):
            origin = np.array(self.site.frames[index][1:4]) * SCALE
            table = {row[0]: row for row in self.spec["fans"][index][7]}
            for i in ns:
                _, source, edit = table[i]
                data = origin + np.reshape(edit, (-1, 3)) * 2
                if i in (*NORTH, 2750, 2759, 2760):
                    prior = origin + np.reshape(source, (3, 3)) * 2
                    cut = data.reshape(-1, 3, 3)
                    footprint = sh.Polygon(prior[:, ::2])
                    self.assertTrue(sh.union_all(cover({i: cut})).equals(footprint))
                    self.assertEqual(footprint.area, sh.area(cover({i: cut})).sum())
                    self.assertTrue(
                        (
                            np.cross(cut[:, 1] - cut[:, 0], cut[:, 2] - cut[:, 0])[:, 1]
                            > 0
                        ).all()
                    )
                    self.assertTrue(len(cut) % 2 and len(cut) <= 127)
                if i == 2752:
                    original = origin + np.reshape(SPLIT, (-1, 3)) * 2
                    original[(original == CREST).all(1), 1] = 6236
                    original[(original == [-407900, 6180, 193400]).all(1), 1] = 5456
                    np.testing.assert_array_equal(data, original)
                copies.extend(data[(data[:, ::2] == CREST[::2]).all(-1), 1])
        # Twelve original occurrences plus shared children on 70 and 15.
        self.assertEqual(copies, [6236] * 14)

    def test_shared_slope(self):
        fit_bed(self.site, self.spec, self.grade)

        def group(index, key):
            origin = np.array(self.site.frames[index][1:4]) * SCALE
            table = {r[0]: r[2] for r in self.spec["fans"][index][7]}
            return np.reshape(table[key], (-1, 3, 3)) * 2 + origin

        north, south = group(0, 15), group(1, 70)

        # Require identical 3-D half edges, in opposite winding. XZ union
        # alone does not catch a crack that opens only on the hill.
        def rim(faces):
            end = POINTS[57, ::2]
            axis = end - CREST[::2]
            rows = []
            for tri in faces:
                a, b = (tri[:, ::2] - end).T
                on = a * axis[1] == b * axis[0]
                for i in range(3):
                    if on[i] and on[(i + 1) % 3]:
                        rows.append((tuple(tri[i]), tuple(tri[(i + 1) % 3])))
            return rows

        border = rim(north)
        self.assertGreater(len(border), 2)
        self.assertEqual(sorted(border), sorted((b, a) for a, b in rim(south)))
        self.assertEqual(sum(abs(b[0] - a[0]) for a, b in border), 7000)
        # The two ends already agreed while the old three-metre chord
        # missed the support in between. Sample both original parents.
        for x, z in [
            (-202, 95.5),
            (-202, 96),
            (-201.5, 95.5),
            (-201.5, 96),
            (-201, 95.5),
            (-201, 96),
            (-200.5, 95.5),
        ]:
            support = self.grade(np.array([[x, 0, z]]))[0]
            y = []
            for face in np.vstack([north, south]) / SCALE:
                w = np.linalg.solve(np.c_[face[:, ::2], np.ones(3)].T, [x, z, 1])
                if w.min() > -1e-8:
                    y.append(w @ face[:, 1])
            self.assertTrue(y)
            self.assertLess(max(abs(v - support) for v in y), 0.025)

    def test_stair_child_retains_both_halves(self):
        fit_bed(self.site, self.spec, self.grade)
        table = {r[0]: r[2] for r in self.spec["fans"][1][7]}
        origin = np.array(self.site.frames[1][1:4]) * SCALE

        def sides(i):
            faces = origin + np.reshape(table[i], (-1, 3, 3)) * 2
            return {
                (tuple(a), tuple(b))
                for face in faces
                for a, b in zip(face, np.roll(face, -1, axis=0), strict=True)
            }

        a, h, b = (
            (-405800, 6236, 192800),
            (-407900, 5456, 193400),
            (-410000, 5068, 194000),
        )
        self.assertTrue({(a, h), (h, b)} <= sides(2752))
        self.assertTrue({(b, h), (h, a)} <= sides(2750))
        self.assertNotIn((b, a), sides(2750))

    def test_bound_entrance(self):
        self.spec["groundEdges"][0][4] += 1
        with self.assertRaisesRegex(ValueError, "occupied Songshan entrance"):
            fit_bed(self.site, self.spec, self.grade)

    def test_crest_error_rolls_back(self):
        prior = deepcopy(self.spec)
        self.site.faces["p"][1, 0, 1] += 0.001
        with self.assertRaisesRegex(ValueError, "incomplete Songshan crest"):
            fit_bed(self.site, self.spec, self.grade)
        self.assertEqual(prior, self.spec)

    def test_neighbour_must_follow(self):
        bank, *_ = bed(self.site, self.spec, self.grade)
        bank.panels[1271][0, 2, 1] -= 2
        with self.assertRaisesRegex(ValueError, "west tie"):
            inspect(bank, self.grade, {})

    def test_bad_apron_stamp(self):
        prior = deepcopy(self.spec)
        with (
            patch("songshan_bed.read", return_value=[]),
            self.assertRaisesRegex(ValueError, "paving signature"),
        ):
            fit_bed(self.site, self.spec, self.grade)
        self.assertEqual(prior, self.spec)

    def test_crest_y_locked(self):
        self.site.faces["p"][0, 0, 1] += 0.001
        with self.assertRaisesRegex(ValueError, "incomplete Songshan crest"):
            fit_bed(self.site, self.spec, self.grade)

    def test_split_y_locked(self):
        self.spec["fans"][1][7][0][2][4] += 1
        with self.assertRaisesRegex(ValueError, "five-way split"):
            fit_bed(self.site, self.spec, self.grade)

    def test_original_entrance_reserved(self):
        self.spec["entries"]["blocks"][0]["edits"].append([12])
        with self.assertRaisesRegex(ValueError, "occupied Songshan entrance"):
            fit_bed(self.site, self.spec, self.grade)

    def test_stone_unclaimed(self):
        self.spec["fans"][1][7].append([295, [], []])
        with self.assertRaisesRegex(ValueError, "occupied Songshan stone"):
            fit_bed(self.site, self.spec, self.grade)


if __name__ == "__main__":
    unittest.main()
