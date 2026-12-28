# SPDX-License-Identifier: GPL-3.0-only
"""Verify the signed southern asphalt return without a private capture."""

import unittest

import numpy as np
import shapely as sh
import taishan_apron as road
from entrance_bake import contacts


class Site:
    def __init__(self):
        self.faces = {
            (road.PAGE, chunk, fragment, face): {
                "ink": np.array(ink),
                "p": np.array(points, dtype=np.float32) / 1000,
            }
            for chunk, fragment, face, ink, points in road.SOURCE
        }

    def face(self, key):
        return 0, tuple(key)


class TaishanApron(unittest.TestCase):
    def setUp(self):
        self.site = Site()
        self.tail = road._flat([806.76, 814, 821.48, 822.98], [608, 615.42, 622.84])
        self.mesh = [None] * 412 + self.tail

    def test_same_plate_same_page_and_one_dry_return(self):
        out = road.fit(self.site, self.mesh)
        self.assertEqual(len(out), 424)
        self.assertEqual(out[:-12], self.mesh[:-12])
        old, new = (sh.polygons(np.array(v)[:, :, ::2]) for v in [self.tail, out[-12:]])
        self.assertTrue(sh.equals(sh.union_all(old), sh.union_all(new[:4])))
        self.assertAlmostEqual(sh.area(sh.union_all(new)), sh.area(new).sum())
        self.assertAlmostEqual(sh.area(sh.union_all(new[4:])), 3.157, places=3)
        h = {"pages": [], "supports": []}
        packet = contacts(h, "relief-steps-205381523", out[-12:])
        self.assertEqual(
            h["pages"], [[25, 19, "relief-steps-205381523", 12, 806, 608, 823, 626]]
        )
        self.assertEqual(len(packet), 12 * 18)

    def test_reject_changes_to_the_kerb_either_asphalt_or_the_contact_tail(self):
        for key in self.site.faces:
            other = Site()
            other.faces[key]["p"][1, 1] += 0.002
            with self.assertRaisesRegex(ValueError, "changed Taishan road"):
                road.fit(other, self.mesh)
        self.mesh[-1][0][2] += 0.01
        with self.assertRaisesRegex(ValueError, "changed south edge"):
            road.fit(self.site, self.mesh)
