# SPDX-License-Identifier: MIT
"""Small geometry and reader checks. No campus files are required."""
from pathlib import Path
import tempfile
import unittest

import numpy as np
import shapely as sh

from .audit import audit, spans
from .geometry import perimeter, Rays, wall_tops
from .source import BED, RETAINING, Source, VERTEX, read_source


SITE = dict(id='synthetic', placement=dict(translation=[0, 0, 1], scale=1, angle=0),
            floors=[[-.88, []]], terrain=[[[0, 0], [4, 0], [4, 4], [0, 4]]])


def scene(ground=-1., cap=0., plug=False):
    points, meta, colours = [], [], []

    def quad(tag, rgb, a, b, c, d):
        for tri in ((a, b, c), (c, d, a)):
            meta.append((tag, 0, len(points)))
            colours.append(rgb)
            points.append(tri)

    quad(0, BED, (0, 0, 0), (4, 0, 0), (4, 4, 0), (0, 4, 0))
    quad(1, (90, 90, 90), (0, 0, ground), (4, 0, ground), (4, -4, ground), (0, -4, ground))
    if cap:
        quad(0, RETAINING, (0, 0, 0), (4, 0, 0), (4, 0, cap), (0, 0, cap))
    if plug:
        quad(2, (40, 50, 40), (4, 0, ground), (0, 0, ground), (0, 0, cap), (4, 0, cap))
    return Source(['site-base', 'ground', 'detail'], np.array(points, dtype=float),
                  np.array(meta), np.array(colours), np.zeros(len(points), dtype=int))


class PerimeterTests(unittest.TestCase):
    def test_underside_and_foreign_cover(self):
        b = perimeter(SITE, .125)
        open_result, rows = audit(SITE, scene(), b)
        self.assertEqual(open_result['modes']['below']['clear3mM'], 4)
        self.assertEqual(open_result['unobservedM'], 12)
        self.assertTrue(all(row['rimFace'].startswith('ground/') for row in rows))
        self.assertTrue(all(row['eye'][2] > 0 for row in rows))
        self.assertEqual(rows[0]['target'][1], -6.63)
        closed, _ = audit(SITE, scene(plug=True), b)
        self.assertEqual(closed['modes']['below']['candidateM'], 4)
        self.assertEqual(closed['modes']['below']['horizontalM'], 0)
        self.assertEqual(closed['segments'], [])

    def test_crest_and_complete_wall(self):
        b = perimeter(SITE, .25)
        open_result, rows = audit(SITE, scene(.9, .7), b)
        self.assertEqual(open_result['modes']['above']['sightM'], 4)
        self.assertTrue(all(row['wallFace'].startswith('site-base/') for row in rows))
        closed, _ = audit(SITE, scene(.9, .9), b)
        self.assertEqual(closed['segments'], [])

    def test_tapered_edge_and_double_sided_triangle(self):
        b = perimeter(SITE, .5)
        points = np.array([[[0, 0, 0], [4, 0, 0], [4, 0, 2]]], dtype=float)
        z, _ = wall_tops(b, points, np.array([0]))
        south = b.xy[:, 1] == 0
        np.testing.assert_allclose(z[south], b.xy[south, 0] / 2)
        for p in (points, points[:, ::-1]):
            ray = Rays(p)
            _, hit = ray.clearance(np.array([[3., -1.]]), np.array([[0., 1.]]),
                                   np.array([.5]), np.zeros(1), -1., 2.)
            self.assertEqual(hit[0], 1.)

    def test_hole_normals_and_independent_circular_runs(self):
        donut = dict(SITE, terrain=[[[x, y], [u, y], [u, v], [x, v]]
                                    for x, y, u, v in [(0, 0, 4, 1), (0, 3, 4, 4),
                                                       (0, 1, 1, 3), (3, 1, 4, 3)]])
        b = perimeter(donut, .3)
        self.assertAlmostEqual(b.lengths.sum(), 24.)
        self.assertFalse(sh.contains_xy(b.polygon, *(b.xy + b.outward * .01).T).any())
        mask = np.array([True, False, True, True, False, True])
        runs = list(spans(mask, np.array([0, 0, 0, 1, 1, 1])))
        self.assertEqual([v.tolist() for v in runs], [[2, 0], [5, 3]])

    def test_read_frames_reject_partial_and_ignore_seasons(self):
        b = perimeter(SITE, .5)
        frame = np.zeros(6, dtype=VERTEX)
        frame['xyz'][:3] = [[0, 0, 0], [4, 0, 0], [4, 4, 0]]
        groups = {'site-base': [[3, 0, 0, 0, 0, 1, 1, 1], [3, 1, 0, 0, 0, 1, 1, 1]]}
        with tempfile.TemporaryDirectory() as path:
            root = Path(path)
            frame.tofile(root/'site-base.raw')
            a = read_source(root, groups, b.polygon)
            self.assertEqual(a.points.shape, (1, 3, 3))
            self.assertEqual(a.ref(0), 'site-base/0/0')
            frame[:3].tofile(root/'site-base.raw')
            with self.assertRaisesRegex(ValueError, 'Incomplete'):
                read_source(root, groups, b.polygon)
