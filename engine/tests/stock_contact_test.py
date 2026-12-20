# SPDX-License-Identifier: MIT
"""Original barrier indices remain stable across independently authored catalogs."""
import unittest

import numpy as np

from scripts.campus.stock_contact import digest, project_static, static_obstacles


class VehicleBarriers(unittest.TestCase):
    kinds = ['life', 'streets']

    def setUp(self):
        self.source = np.arange(78, dtype='<f4').reshape(6, 13)
        self.source[:, 8] = [0, 1, 0, 0, 1, 0]

    def catalog(self, ident, index, tag='life'):
        original = self.source[self.source[:, 8] == self.kinds.index(tag)]
        return dict(schema=1, contactFamily=tag,
                    summary=dict(contacts=dict(obstaclesSha256=digest(original.tobytes()))),
                    units=[dict(id=ident, name='同一地点', obstacles=[index])])

    def test_shared_family_keeps_source_indices_and_order(self):
        rows = [(self.catalog('cycle', 0), None), (self.catalog('bus', 2), None),
                (self.catalog('van', 0, 'streets'), None)]
        for catalogs in (rows, rows[::-1]):
            result = project_static(catalogs, self.source, self.kinds)
            np.testing.assert_array_equal(result, self.source[[2, 4, 5]])

    def test_two_owners_of_one_source_row(self):
        rows = [(self.catalog('cycle', 1), None), (self.catalog('bus', 1), None)]
        with self.assertRaisesRegex(ValueError, 'Duplicate barrier'):
            project_static(rows, self.source, self.kinds)

    def test_matching_location_cannot_rebind_a_different_source(self):
        a, b = self.catalog('cycle', 0), self.catalog('bus', 1)
        b['summary']['contacts'] = self.catalog('van', 0, 'streets')['summary']['contacts']
        with self.assertRaisesRegex(ValueError, 'Stale barrier'):
            project_static([(a, None), (b, None)], self.source, self.kinds)

    def test_stale_input_even_if_the_requested_row_did_not_move(self):
        a = self.catalog('cycle', 0)
        self.source[5, 1] += .1
        with self.assertRaisesRegex(ValueError, 'Stale barrier'):
            static_obstacles(a, self.source, self.kinds)

    def test_local_selection_is_checked_before_filtering(self):
        a = self.catalog('cycle', 0)
        a['units'].append(dict(id='bus', obstacles=[1]))
        selected = static_obstacles(a, self.source, self.kinds, ['bus'])
        np.testing.assert_array_equal(selected, np.delete(self.source, 2, axis=0))
        for invalid in (True, -1, .5, 4):
            with self.assertRaisesRegex(ValueError, 'Incorrect barrier'):
                static_obstacles(self.catalog('bad', invalid), self.source, self.kinds)
