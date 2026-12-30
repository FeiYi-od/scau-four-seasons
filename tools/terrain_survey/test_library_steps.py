# SPDX-License-Identifier: GPL-3.0-only
"""R60 library, measured southern entrance faces from 24b8db454592da46."""
import unittest

import numpy as np

from library_steps import local, restore


class LibraryDetail(unittest.TestCase):
    def test_first_tread_and_apron_keep_their_own_datums(self):
        # Fragment 10848, faces 185/186 and 15/16.
        tread = np.array([
            [[-494.892, 4.352, 15.562], [-492.964, 4.343, 15.16], [-493.068, 4.3255, 14.668]],
            [[-494.892, 4.352, 15.562], [-493.068, 4.3255, 14.668], [-494.994, 4.3545, 15.068]],
        ])
        apron = np.array([
            [[-494.224, 4.2685, 16.172], [-492.772, 4.2525, 15.87], [-492.92, 4.261, 15.154]],
            [[-494.224, 4.2685, 16.172], [-492.92, 4.261, 15.154], [-494.372, 4.2715, 15.454]],
        ])
        np.testing.assert_allclose(local(tread[0, 0, ::2]), [3.9784, -34.0655], atol=.0001)
        for raw, stair, y in ((tread, True, 4.225), (apron, False, 4.146)):
            fixed = restore(raw, stair, 0, "top")
            self.assertGreater(raw[:, :, 1].max() - y, .12)
            np.testing.assert_array_equal(fixed[:, :, ::2], raw[:, :, ::2])
            np.testing.assert_array_equal(fixed[:, :, 1], y)
            np.testing.assert_array_equal(restore(fixed, stair, 0, "top"), fixed)
        with self.assertRaisesRegex(ValueError, "height"):
            restore(tread, False, 0, "top")

    def test_rim_straddling_chunks_preserves_the_bevel(self):
        # Chunk 0/398 and 13/969 form one vertical backing.
        p = np.array([
            [[-495.012, 4.325, 15.067], [-496.938, 4.2, 15.467], [-496.938, 4.224, 15.467]],
            [[-495.012, 4.325, 15.067], [-496.938, 4.224, 15.467], [-495.012, 4.3485, 15.067]],
        ])
        q = restore(p, True, 0, "back")
        np.testing.assert_array_equal(q[:, :, ::2], p[:, :, ::2])
        np.testing.assert_array_equal(q[:, :, 1], [[4.1955, 4.1955, 4.2205], [4.1955, 4.2205, 4.2205]])
        p[1, 2, 1] -= .01
        with self.assertRaisesRegex(ValueError, "bevel"):
            restore(p, True, 0, "back")

    def test_quantised_mortar_edge_keeps_its_original_plan(self):
        # Chunk 15/734 and 1116 disagree by 1 mm in X on one corner.
        p = np.array([
            [[-494.722, 4.0255, 28.549], [-494.573, 4.01, 29.266], [-494.573, 4.1165, 29.266]],
            [[-494.722, 4.0255, 28.549], [-494.572, 4.1165, 29.266], [-494.722, 4.1315, 28.549]],
        ])
        q = restore(p, False, 17, "left")
        np.testing.assert_array_equal(q[:, :, ::2], p[:, :, ::2])
        np.testing.assert_array_equal(q[:, :, 1], [[4.036, 4.036, 4.142], [4.036, 4.142, 4.142]])
        p[1, 1, 0] += .01
        with self.assertRaisesRegex(ValueError, "bevel"):
            restore(p, False, 17, "left")


if __name__ == "__main__":
    unittest.main()
