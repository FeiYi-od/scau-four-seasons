# SPDX-License-Identifier: GPL-3.0-only
import unittest
from copy import deepcopy
from unittest.mock import patch

import arena_chords as road
from rim_geometry import Unbound

# Two authentic junctions in 2f8d169b3efd43a5/16's millimetre frame.
FACES = {
    2047: [[-759, 1647, -5269], [69, 1642, -5084], [-741, 1647, -5278]],
    2048: [[900, 1637, -4900], [81, 1642, -5091], [69, 1642, -5084]],
    2051: [[-766, 1647, -5269], [900, 1637, -4900], [-759, 1647, -5269]],
    2052: [[900, 1637, -4900], [-766, 1647, -5269], [-4100, 1657, -6000]],
    2136: [[-14119, 1618, -3000], [-14116, 1613, -3750], [-14138, 1609, -4497]],
    2137: [[-14116, 1613, -3750], [-14109, 1609, -4500], [-14138, 1609, -4497]],
    2143: [[-14106, 1618, -3000], [-14109, 1609, -4500], [-14119, 1618, -3000]],
}


@patch.object(road, "JOINS", [q for q in road.JOINS if q[0] in (2051, 2143)])
class Chords(unittest.TestCase):
    def test_reuse_actual_knuckle_and_adjacent_tip(self):
        cuts = road.split(FACES)
        self.assertEqual({key: len(batch) for key, batch in cuts.items()}, {2051: 1, 2052: 2, 2143: 2})
        self.assertEqual(cuts[2143][0][:2], tuple(reversed(FACES[2137][:2])))
        self.assertEqual(cuts[2143][1][:2], tuple(reversed(FACES[2136][:2])))
        self.assertEqual(cuts[2051][0][:2], tuple(reversed(FACES[2047][:2])))
        self.assertEqual(cuts[2052][0][:2], (FACES[2048][0], FACES[2048][-1]))

    def test_reject_unpaired_height_inverted_side_or_lost_neighbour(self):
        for face, corner, axis, delta in ((2137, 0, 1, 1), (2143, 0, 0, -100), (2052, 0, 2, -1)):
            altered = deepcopy(FACES)
            altered[face][corner][axis] += delta
            with self.assertRaises(Unbound):
                road.split(altered)
