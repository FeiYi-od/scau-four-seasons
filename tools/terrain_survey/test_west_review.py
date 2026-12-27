# SPDX-License-Identifier: GPL-3.0-only
"""The final grade may cover a bad native sample. Check on both sides."""

import unittest
from pathlib import Path
from unittest.mock import patch

import numpy as np

from game_relief import digest
from street_grade import COURT, substrate, west_frame


class WestReview(unittest.TestCase):
    def test_native_and_draped_arrays_are_proved_before_undo(self):
        for dtype, key in [("<i2", "grid"), ("<f4", "trees")]:
            native = np.arange(12, dtype=dtype).reshape(2, 6)
            final = native.copy()
            final[1, 2] += 1
            changes = {"before": digest(native.tobytes()), "after": digest(final.tobytes()), "undo": [[8, 8]]}
            replay = dict(active=True, **{key: changes})
            np.testing.assert_array_equal(substrate(final, replay, key), native)
            self.assertEqual(final[1, 2], 9)
            for index in (0, 8):
                tampered = final.copy()
                tampered.flat[index] += 1
                with self.assertRaisesRegex(ValueError, "draped"):
                    substrate(tampered, replay, key)
            changes["undo"] = []
            with self.assertRaisesRegex(ValueError, "survey"):
                substrate(final, replay, key)
            replay["active"] = False
            np.testing.assert_array_equal(substrate(native, replay, key), native)
            with self.assertRaisesRegex(ValueError, "survey"):
                substrate(final, replay, key)

    def test_unknown_host_cannot_hide_a_broken_court_signature(self):
        layer = {"path": "campus/sitefit.bin.gz", "sha256": "previous"}
        meta = {"layers": [layer], "geometry": "invalid", "contact": "invalid"}
        with patch("survey.read", return_value=meta):
            self.assertEqual(west_frame(Path("base"), Path("candidate")), (None, None))
            layer["sha256"] = COURT
            with self.assertRaisesRegex(ValueError, "wrong survey"):
                west_frame(Path("base"), Path("candidate"))
