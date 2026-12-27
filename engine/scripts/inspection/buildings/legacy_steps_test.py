# SPDX-License-Identifier: GPL-3.0-only
"""From engine/: python -IB scripts/inspection/buildings/legacy_steps_test.py"""
from copy import copy
from hashlib import sha256
from pathlib import Path
import sys
import unittest

import numpy as np

SCRIPTS = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(SCRIPTS), str(SCRIPTS / 'campus')]
from inspection.buildings.legacy_steps import entrance_accessories
from inspection.exteriors.plots import Survey


class LegacySteps(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.s = Survey(SCRIPTS.parent)

    def test_priority_source_faces_and_unchanged_perimeter(self):
        # Digest the complete little-endian global ID lists, not counts.
        expected = {
            '875393863': (160, 48, 16, '4a94a331b76e501fff18cd21e65ccea16ee3497e3945c431659b9608dc8dede3',
                          '56e4478ebfa859c330a2905dc948ed40ebf12984c340339eb507c5724630e572'),
            '693341414': (380, 125, 42, '437b96d5a2f891d30e3bfbe13eff2736bb8da1fea0e6871eec33874e13cd1737',
                          'fb84e9385e8170e8fb8d21bb926ca588442fb9ad11290f3613f6dfc705760b16'),
            '613986268': (172, 48, 18, '98f54336af06299684b25b16ba3754b48d2151f3806fa838b7c5fefa709432de',
                          '29ad877c85e21b98494970b9f972c12bbc6c3b5da9941511a49404203752cfcf'),
        }
        # The separate lower.npz perimeter uses the same swatch as return
        # walls. Addresses below are page-local (fragment + face).
        keep = {'ac982aa1b5e06eea': 673 + 15, '67f84cfc72055920': 156 + 6,
                '9f495c196e0a05d4': 206 + 15, '716ca690b55325d6': 86 + 12}
        first = 0
        boundary = []
        for row in self.s.wsp['pages']:
            if row[11] in keep:
                boundary.append(first + keep[row[11]])
            first += row[3]
        self.assertEqual(len(boundary), 4)
        for key, (n, m, overlap, w, c) in expected.items():
            with self.subTest(parcel=key):
                faces, walls = entrance_accessories(self.s, key)
                for ids, count, digest in [(faces, n, w), (walls, m, c)]:
                    self.assertTrue(np.issubdtype(ids.dtype, np.integer))
                    self.assertEqual(ids.shape, (count,))
                    self.assertTrue(np.all(np.diff(ids) > 0))
                    self.assertEqual(sha256(ids.astype('<i8').tobytes()).hexdigest(), digest)
                host = 'campus.plot.' + key
                self.assertEqual(len(np.intersect1d(faces, self.s.owners.claims(host, 'mesh'))), overlap)
                self.assertFalse(np.intersect1d(walls, self.s.owners.claims(host, 'contact')).size)
                self.assertFalse(np.intersect1d(faces, boundary).size)

    def test_existing_installation_and_independent_flights(self):
        # An older verified replacement selected both porches independently.
        faces, walls, _ = self.s.detail('383469182')
        for got, saved in zip(entrance_accessories(self.s, '383469182'), [faces, walls]):
            np.testing.assert_array_equal(got, np.unique(saved))
        for key, n, m in [('614119192', 5392, 781), ('914297532', 6896, 1027),
                          ('400487949', 1548, 240), ('205495147', 0, 0)]:
            self.assertEqual(tuple(map(len, entrance_accessories(self.s, key))), (n, m))

    def test_ambiguous_and_retired_entries_never_expand_the_search(self):
        survey = copy(self.s)
        entry = next(e for e in survey.entries if e['row'] == 507)
        for changed in (dict(entry, width=entry['width'] + .03), dict(entry, index=2)):
            survey.entries = [changed]
            with self.assertRaises(ValueError):
                entrance_accessories(survey, entry['key'])
        survey.entries = [entry, entry]
        with self.assertRaisesRegex(ValueError, 'Overlapping'):
            entrance_accessories(survey, entry['key'])
        survey.entries = [dict(entry, status='retired')]
        self.assertEqual(tuple(map(len, entrance_accessories(survey, entry['key']))), (0, 0))


if __name__ == '__main__':
    unittest.main()
