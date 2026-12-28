# SPDX-License-Identifier: GPL-3.0-only
"""From engine/: python -IB scripts/inspection/buildings/legacy_equipment_test.py"""
from hashlib import sha256
import json
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

import numpy as np

SCRIPTS = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(SCRIPTS), str(SCRIPTS / 'campus')]
from inspection.buildings import legacy_equipment as eq
from inspection.exteriors.plots import Survey


class EquipmentTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.s = Survey(SCRIPTS.parent)
        data = SCRIPTS.parent / 'content/campus'
        inputs = json.loads((data / 'upstream.json').read_bytes())
        assert inputs['rev'] == eq._REVISION
        assert inputs['sources']['web/source/web/assets/walls.bin.gz'] == eq._WALLS
        cls.plots = {code: p for p in json.loads((data / 'plots.json').read_bytes())
                     for code in p['inventory']}

    def test_replay_reviewed_faces(self):
        counts = {'HS-029': 16, 'HS-030': 16, 'HS-031': 16, 'HS-032': 32,
                  'HS-037': 32, 'HS-042': 48, 'HS-053': 0, 'LS-017': 0,
                  'LS-027': 32, 'QB-020': 0, 'SS-003': 64, 'YS-002': 48, 'YS-008': 48,
                  'HS-058': 64, 'TS-007': 0, 'QN-006': 32, 'QB-004': 48, 'QB-005': 48,
                  'QB-006': 32, 'QB-007': 32, 'QB-008': 16}
        groups = {}
        for code, n in counts.items():
            with self.subTest(code=code):
                plot = self.plots[code]
                ids = eq.equipment(self.s, dict(id=code, parcel=plot['key']))
                self.assertEqual(ids.dtype, np.int64)
                self.assertEqual(len(ids), n)
                self.assertTrue(np.all(np.diff(ids) > 0))
                self.assertFalse(np.isin(ids, self.s.owners.claims(plot['id'], 'mesh')).any())
                groups[code] = ids
        np.testing.assert_array_equal(groups['HS-029'], np.arange(3193550, 3193566))
        # The old wall group 641 interleaves two dormitories, even at the
        # level of the original contiguous paint runs.
        self.assertFalse(np.isin(groups['QB-006'], groups['QB-007']).any())
        ids = np.sort(np.concatenate(list(groups.values())))
        self.assertEqual(len(np.unique(ids)), 624)
        self.assertEqual(sha256(ids.astype('<u4').tobytes()).hexdigest(),
                         'bb41a022f72224db9e0be16060c72cd214ce65be45c181efe5b2ddc6659787d6')
        lod = np.asarray([p[0] for p in self.s.wsp['pages']])
        ends = np.cumsum([p[3] for p in self.s.wsp['pages']])
        np.testing.assert_array_equal(np.bincount(lod[np.searchsorted(ends, ids, side='right')]),
                                      [0, 242, 382])

    def test_parent_and_unreviewed_plot(self):
        with self.assertRaises(ValueError):
            eq.equipment(self.s, {'id': 'HS-030', 'parcel': '875393863'})
        with self.assertRaises(ValueError):
            eq.equipment(self.s, {'id': 'future', 'parcel': '875393863'})
        self.assertEqual(eq.equipment(self.s, {'id': 'future', 'parcel': 'other'}).size, 0)
        with self.assertRaises(ValueError):
            eq._find(self.s, '875393863', (532638,))

    def test_source_contact_and_address_guards(self):
        original = eq._rows
        spec = dict(id='HS-029', parcel='875393863')

        def changed(survey, include, paints):
            for row, p in original(survey, include, paints):
                if row[0] != 3193550:
                    yield row, p
                    continue
                if test == 'missing':
                    continue
                if test == 'duplicate':
                    yield row, p
                if test == 'address':
                    row = (*row[:4], row[4]+1, row[5])
                if test == 'ink':
                    row = (*row[:-1], eq._BLADE)
                if test == 'corner':
                    p = p.copy()
                    p[2, 2] += .025
                if test == 'near height':
                    # Within the initial 2 mm search. The bound fingerprint
                    # still detects a 0.125 mm change on the actual source.
                    p = p+[0, .000125, 0]
                yield row, p

        with patch.object(eq, '_rows', changed):
            for test in ('missing', 'duplicate', 'address', 'ink', 'corner', 'near height'):
                with self.subTest(reason=test), self.assertRaises(ValueError):
                    eq.equipment(self.s, spec)

    def test_original_wall_spans_signed(self):
        code = 'HS-029'
        old = eq._REVIEW[code]
        cases = [(*old[:-2], 17, old[-1]), (*old[:2], ((40, 68947, 16),), *old[3:]),
                 (*old[:-1], '0'*64)]
        for case in cases:
            with patch.dict(eq._REVIEW, {code: case}), self.assertRaises(ValueError):
                eq.equipment(self.s, dict(id=code, parcel=old[0]))


if __name__ == '__main__':
    unittest.main()
