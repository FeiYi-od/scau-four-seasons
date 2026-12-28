# SPDX-License-Identifier: GPL-3.0-only
"""These byte vectors are also exercised in engine/tests/ground-edges.test.ts."""

import unittest

from ground_edges import pack_edges


class GroundPacket(unittest.TestCase):
    def test_lawn_and_kerb_preserve_both_u32_stamps(self):
        spec = {"bytes": 10, "groundEdges": [
            ["1d4a7d3af2954942", 6, 1438, 1, 1, 158962177, [3, -203], []],
            ["48a86ba74b82e287", 9, 12728, 1, 1, 2605756267, [], [1, -5, -9]],
        ]}
        self.assertEqual(pack_edges(spec).hex(),
                         "019279096baf509b1d4a7d3af295494201069e0b01000100"
                         "48a86ba74b82e2870109b86301000001089503010911")
        self.assertEqual(spec, {"bytes": 56, "groundEdges": {"schema": 1, "blocks": 2, "bytes": 46}})

    def test_address_gaps_and_maximum_signed_offsets(self):
        key = "1d4a7d3af2954942"
        rows = [
            [key, 2, 100, 2, 4, 10, [1, -1, 10, 1], [10, -480, 480]],
            [key, 4, 109, 5, 5, 11, [15, 1], []],
        ]
        spec = {"bytes": 10, "groundEdges": rows}
        self.assertEqual(pack_edges(spec).hex(),
                         "0a0000000b0000001d4a7d3af295494202026402020201010705000100011b2a0abf07c007")
        with self.assertRaisesRegex(ValueError, "integer outside packet"):
            pack_edges({"bytes": 10, "groundEdges": list(reversed(rows))})

    def test_no_edge_revisions_leave_the_existing_survey_intact(self):
        spec = {"bytes": 10, "groundEdges": []}
        self.assertEqual(pack_edges(spec), b"")
        self.assertEqual(spec, {"bytes": 10, "groundEdges": []})
