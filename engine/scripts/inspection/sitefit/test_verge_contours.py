# SPDX-License-Identifier: MIT
"""Source contours must survive different tessellator iteration orders."""

import unittest

import numpy as np
import shapely as sh

from east_verges import face_order
from path_roots import pavement_stencil, restore, rings, source_key


class Verges(unittest.TestCase):
    def test_preserve_oriented_faces(self):
        signed = [[0,1,2],[2,3,0]]
        cells = np.asarray([[3,0,2],[1,2,0]])
        self.assertEqual(face_order(cells,signed).tolist(), signed)
        self.assertEqual(face_order(cells).tolist(), face_order(cells[::-1]).tolist())
        for invalid in ([[0,2,1],[2,3,0]], [[0,1,3],[3,1,2]], [[0,1,2],[0,1,2]]):
            with self.assertRaisesRegex(ValueError, 'topology'):
                face_order(cells,invalid)

    def test_ring_holes_and_islands(self):
        shape = sh.MultiPolygon([
            sh.Polygon([(1,1),(1,6),(6,6),(6,1)], [[(2,2),(2,5),(5,5),(5,2)]]),
            sh.box(3,3,4,4),
            sh.box(-2.923,-5.1,-1,-3),
        ])
        self.assertTrue(shape.equals(restore(rings(shape))))

    def test_new_input_and_edited_contours(self):
        p = np.array([[[1.,0,3],[2,0,3],[1,0,4]], [[1,0,4],[2,0,3],[2,0,4]]])
        book = {}
        _, expected = pavement_stencil(p,record=book)
        xz = p[:,:,::2]
        self.assertEqual(list(book),[source_key(xz)])
        self.assertEqual(source_key(xz),source_key(xz[::-1,::-1]))
        self.assertEqual(pavement_stencil(p[::-1,::-1],contours=book)[1], expected)
        # Move the original path: it must not inherit the old planting limits.
        self.assertNotEqual(pavement_stencil(p+1,contours=book)[1], expected)
        for polygon in next(iter(book.values())):
            for ring in polygon:
                for point in ring:
                    point[0] += 100
        with self.assertRaisesRegex(ValueError, 'Recheck'):
            pavement_stencil(p,contours=book)
