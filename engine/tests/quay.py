# SPDX-License-Identifier: MIT
"""Run from the checkout root with the campus baking Python environment."""
from pathlib import Path
import sys
import unittest

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'scripts/campus'))
from quay import select


class StoneEdges(unittest.TestCase):
    def test_support_follows_the_authored_face_without_filling_the_lake(self):
        lake = [{'p': [500, -8, 7], 'water': {'faces': [
            [[0, 0, 0], [0, 0, 12], [12, 0, 0]],
            [[0, 0, 12], [12, 0, 12], [12, 0, 0]]]}}]
        a = np.array([[0, .492, 4], [0, .49, 6], [.85, .49, 4.]])+lake[0]['p']
        candidates = np.stack([a, a[::-1], a + [5, 0, 4], a[[0, 0, 2]], a.copy()])
        candidates[4, 2, 0] += 1.75  # centroid still near the edge
        p, selected, which, up = select(candidates, lake)
        self.assertEqual(selected.tolist(), [0])
        self.assertEqual(int(which[0]), 0)
        self.assertEqual(up, 3)
        self.assertLessEqual(float(np.max(np.abs(a-p[0]))), .005)


if __name__ == '__main__':
    unittest.main()
