# SPDX-License-Identifier: GPL-3.0-only
import json
import struct
import unittest
from copy import deepcopy

from entry_tape import encode_entries
from fan_tape import encode_fans, fan_spec
from grid_delta import compare, unpack

# Shared with ground-fan-tape.test.ts. The rows are deliberately unsorted.
XYZ = "0180fdff010002006300ff7f2a00f9ff0000"
RAMP = "000001000200030004000500060007000800"
TAPE = bytes.fromhex(XYZ + RAMP + XYZ + RAMP + RAMP)
BODY = b"c" * 18 + struct.pack("<IHhh", 1, 1, 4, -1) + b"q" * 12


def sample():
    a = [-32767, -3, 1, 2, 99, 32767, 42, -7, 0]
    b = list(range(9))
    block = [
        "0123456789abcdef",
        2,
        17,
        4,
        4,
        4,
        [0],
        [[3, a, b + a + b, True], [1, b, []]],
    ]
    return {
        "name": "relief",
        "pages": [[0, 0, "steps", 1]],
        "relief": {"bytes": 22, "fans": [block]},
    }


def packet(header, body):
    raw = json.dumps(header).encode()
    return struct.pack("<I", len(raw)) + raw + body


class VertexTape(unittest.TestCase):
    def test_source_and_patch_vector(self):
        source = sample()
        header, binary = encode_fans(source)
        self.assertEqual(source, sample())
        self.assertEqual(binary, TAPE)
        self.assertEqual(
            header["fanTape"], {"schema": 1, "bytes": 90, "stamp": 215507744}
        )
        self.assertEqual(
            header["relief"]["fans"][0][7], [[3, None, 3, True], [1, None, 0]]
        )
        keep = deepcopy(header)
        decoded = fan_spec(header, BODY + binary)
        self.assertEqual(decoded, source["relief"])
        self.assertEqual(header, keep)
        self.assertEqual(fan_spec(source, BODY), decoded)
        with self.assertRaises(ValueError):
            encode_fans(header)
        source["relief"]["fans"][0][7] = []
        self.assertEqual(encode_fans(source), (source, b""))

    def test_both_tapes_survive_the_grid_comparison(self):
        source = sample()
        spec = source["relief"]
        a = spec["fans"][0][7][0][1]
        entry = [7, [0, 123, 255, 5], a, [1, -2, 3], 0]
        spec.update(
            schema=1,
            frame=[0, 0, 20, 20, 2],
            runs=1,
            nodes=1,
            navigation="n",
            parents=[],
            source="s",
            groundEdges={"bytes": 12},
            entries={
                "recipes": ["r"],
                "blocks": [{"before": 10, "edits": [entry], "extension": []}],
            },
        )
        source.update(geometry="g", contact="c")
        first, one = encode_entries(source)
        both, two = encode_fans(first)
        self.assertEqual(len(one), 35)
        self.assertEqual(fan_spec(both, BODY + one + two), first["relief"])
        before = unpack(packet(source, BODY))
        for head, data in [(first, BODY + one), (both, BODY + one + two)]:
            self.assertTrue(compare(before, unpack(packet(head, data)))["sameSurvey"])
        with self.assertRaises(ValueError):
            unpack(packet(both, BODY + two + one))

    def test_reject_shifted_or_changed_geometry(self):
        h, b = encode_fans(sample())
        for data in [
            BODY + b[1:],
            BODY + b + b"x",
            BODY + b[:-1] + b"z",
            BODY + b"\x00\x80" + b[2:],
        ]:
            with self.assertRaises(ValueError):
                fan_spec(h, data)
        other = deepcopy(h)
        other["relief"]["fans"][0][7].reverse()
        with self.assertRaises(ValueError):
            fan_spec(other, BODY + b)
        for key, value in [("stamp", 0), ("schema", 2), ("bytes", 72), ("bytes", 90.0)]:
            other = deepcopy(h)
            other["fanTape"][key] = value
            with self.assertRaises(ValueError):
                fan_spec(other, BODY + b)

    def test_reject_duplicate_parent_overflow_and_invalid_pairs(self):
        for column, value in [
            (0, 1),
            (0, 4),
            (1, [-32768] * 9),
            (1, [1.5] * 9),
            (2, [0] * 18),
            (2, [2] * 1161),
            (3, False),
        ]:
            source = sample()
            source["relief"]["fans"][0][7][0][column] = value
            with self.assertRaises(ValueError):
                encode_fans(source)
