# SPDX-License-Identifier: GPL-3.0-only
import unittest
from types import SimpleNamespace

import numpy as np
import shapely as sh
from rim_geometry import Unbound
from songshan_corners import CORNERS, PAGE, close_ends, edges, fit, source, stations


class SongshanCorners(unittest.TestCase):
    def setUp(self):
        # Songshan 51, a real pair before the rim pass. Signed data
        # includes the three weights on the long stone, not just RGB.
        xyz = np.array([
            [[-58000, 5779, -103300], [-60900, 7363, -104400], [-63200, 7306, -102200]],
            [[-58000, 5779, -103300], [-61000, 6759, -102665], [-60600, 6495, -100900]],
        ])
        self.site = CORNERS[0]._replace(
            faces=(293, 3108), feet=((293, 0), (3108, 1)),
            signature="489bacdd5bc7a1ad31a98cdf4b7c60f5cb617d8811e3e0694b5a2656616acf62",
        )
        self.tape = SimpleNamespace(
            p=2 * xyz, rows=[[PAGE, 6, 0, 8726, 4188]], frames=[[4188, -72, 15, -118, .001, 4278, 0]],
            order=np.array([293, 3108]), parent=np.array([293, 3108]), chunk=np.zeros(2, dtype=int), reserved=set(),
            paint=np.array([[174, 170, 153, 103] + [174, 170, 153, 100] * 2, [153, 183, 97, 4] * 3]),
        )

    def test_common_foot_and_all_five_segments_match_in_xyz(self):
        cells = source(self.tape, self.site)
        result = fit(cells, self.site, lambda xz: np.full(len(xz), 5111))
        new = np.concatenate(list(result.values()))
        normals = np.cross(new[:, 1] - new[:, 0], new[:, 2] - new[:, 0])
        self.assertTrue((normals[:, 1] > 0).all())
        old = sh.union_all(sh.polygons(np.array(list(cells.values()))[:, :, ::2]))
        combined = sh.union_all(sh.polygons(new[:, :, ::2]))
        self.assertAlmostEqual(old.difference(combined).area, 0)
        self.assertAlmostEqual(combined.area - old.area, 1000)
        self.assertAlmostEqual(normals[:, 1].sum() / 2, combined.area)
        boundary = {
            face: {(tuple(a), tuple(b)) for tri in result[face] for a, b in edges(list(tri))}
            for face in cells
        }
        shared = boundary[293] & {(b, a) for a, b in boundary[3108]}
        self.assertEqual(len(shared), 5)
        self.assertTrue(all(a[1] == b[1] == 5111 for a, b in shared))
        for perimeter in cells[293][1:]:
            self.assertTrue((result[293] == perimeter).all(axis=2).any())

    def test_mismatched_ink_or_donor_rejects(self):
        self.tape.paint[0, 11] += 1
        with self.assertRaisesRegex(Unbound, "blend"):
            source(self.tape, self.site)
        self.tape.parent[0] -= 1
        with self.assertRaisesRegex(Unbound, "parent"):
            source(self.tape, self.site)

    def test_54_fine_grass_must_share_the_t_joint_on_the_longer_eastern_edge(self):
        rings = stations({
            3624: np.array([[-21400, 863, -82100], [-23000, 1861, -82900], [-23000, 1280, -81000]]),
            952: np.array([[-23000, 1892, -83000], [-24000, 1876, -82000], [-23000, 1586, -82000]]),
        })
        edge = ((-23000, -82900), (-23000, -82000))
        self.assertIn(edge, list(edges(rings[3624])))
        self.assertIn(edge[::-1], list(edges(rings[952])))

    def test_55_outer_tip_returns_to_its_actual_neighbour_only(self):
        faces = {
            19: np.array([[[-25200, 764, -112000], [-25800, 791, -111875], [-25800, 783, -111600]]]),
            122: np.array([[[-25800, 791, -111875], [-25200, 757, -112000], [-26400, 878, -112200]]]),
        }
        close_ends(faces, 14)
        np.testing.assert_array_equal(faces[19][-1], [faces[19][0, 1], faces[19][0, 0], faces[122][0, 1]])
        faces[122][0, 1, 1] += 1
        with self.assertRaisesRegex(Unbound, "outside tip"):
            close_ends(faces, 14)
