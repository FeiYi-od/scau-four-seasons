# SPDX-License-Identifier: MIT
"""Synthetic tests for the signed, build-only retirement of obsolete support."""
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts/campus'))
import road_support as support
from navigation import local_cost
from road_bake import rebind


class RoadSupport(unittest.TestCase):
    def test_raw_height_is_preserved_and_cached_surface_is_checked(self):
        row = dict(x=support.X+2, z=support.Z+2, before=7331, after=5923)
        source = np.zeros((3, 3))
        source[1, 1] = 1.2
        with patch.object(support, 'records', return_value=[row]):
            current = support.restored(source)
            self.assertEqual(source[1, 1], 1.2)
            self.assertEqual(current[1, 1], -.21)
            np.testing.assert_array_equal(support.restored(source, current), current)
            with self.assertRaisesRegex(ValueError, 'Stale terrain'):
                support.restored(source, source)
            with self.assertRaisesRegex(ValueError, 'Unexpected source'):
                support.restored(current)

    def test_source_change_requires_review(self):
        with TemporaryDirectory() as folder, patch.object(support, 'SURVEY', Path(folder)):
            (Path(folder)/'inputs.json').write_text('{}')
            support.records.cache_clear()
            with self.assertRaisesRegex(ValueError, 'inputs.json'):
                support.records()

    def test_single_midpoint_cannot_open_far_end_of_long_lintel(self):
        ground = np.ones((9, 9))
        lower = ground.copy()
        lower[4, 4] = -1
        old = np.zeros(ground.shape, 'u1')
        new = old.copy()
        new[:, 4] = 12
        cost, area = local_cost(({}, old, ground), ({}, new, lower))
        self.assertEqual(area.sum(), 9)
        self.assertEqual(np.flatnonzero(cost[:, 4]).tolist(), [3, 4, 5])
        with self.assertRaisesRegex(ValueError, 'route graph'):
            local_cost(({}, old, ground), ({'rev': 2}, new, lower))

    def test_nearby_vehicle_must_be_approached_again(self):
        catalog = {'units': [dict(p=[20, 0, 0], approach=[-20, 0, 0], entry=[-21, 0, 0])]}
        with patch('road_bake.read', return_value=catalog), self.assertRaisesRegex(ValueError, 'nearby'):
            rebind(None, {}, {}, [-1, -1, 1, 1])
