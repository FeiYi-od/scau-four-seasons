# SPDX-License-Identifier: GPL-3.0-only
import gzip
import json
import struct
import unittest
from copy import deepcopy

from entry_tape import encode_entries, packet_bytes
from grid_delta import compare, unpack


def sample():
    old = [-32767, -3, 1, 2, 99, 32767, 42, -7, 0]
    ink = [0, 123, 255, 5]
    rows = [
        [7, ink, old, [-32767, 0, 32767], 0],
        [22, ink, old, old, 0],
        [70000, ink, old, [1, 2, -3], 1],
    ]
    entries = {
        "recipes": ["a", "b"],
        "blocks": [
            {"before": 1, "extension": [], "edits": []},
            {"before": 70001, "extension": [], "edits": rows},
        ],
    }
    spec = {
        "schema": 1, "frame": [0, 0, 20, 20, 2], "runs": 1, "nodes": 1,
        "navigation": "nav", "parents": [], "source": "p", "entries": entries,
        "bytes": 22, "groundEdges": {"bytes": 12},
    }
    return {"name": "relief", "geometry": "g", "contact": "c", "pages": [[0, 0, "steps", 1]], "relief": spec}


class EntryTape(unittest.TestCase):
    def test_shared_transport_vector(self):
        # Same bytes as engine/tests/entry-tape.test.ts. Check the block
        # index and face width separately from the signed coordinates.
        source = sample()
        header, binary = encode_entries(source)
        self.assertEqual(source, sample())
        self.assertEqual(header["entryTape"], {"schema": 1, "bytes": 70, "counts": [0, 2]})
        rows = source["relief"]["entries"]["blocks"][1]["edits"]
        self.assertEqual(header["relief"]["entries"]["blocks"][1]["edits"], rows[1:2])
        self.assertEqual(
            binary.hex(),
            "010007000000007bff050180fdff010002006300ff7f2a00f9ff000001800000ff7f00"
            "010070110100007bff050180fdff010002006300ff7f2a00f9ff000001000200fdff01",
        )
        with self.assertRaises(ValueError):
            encode_entries(header)

    def test_legacy_and_full_coordinate_only(self):
        source = sample()
        source["relief"]["entries"]["blocks"][1]["edits"] = [
            source["relief"]["entries"]["blocks"][1]["edits"][1]
        ]
        self.assertEqual(encode_entries(source), (source, b""))
        del source["relief"]["entries"]
        self.assertEqual(encode_entries(source), (source, b""))

    def test_grid_after_contacts_and_before_edges_and_tape(self):
        original = sample()
        header, tail = encode_entries(original)
        body = bytes(18) + struct.pack("<IHhh", 1, 1, 1, -30) + bytes(12)

        def raw(data, suffix):
            return gzip.decompress(packet_bytes(json.dumps(data).encode(), body + suffix))

        base = unpack(raw(original, b""))
        self.assertTrue(compare(base, unpack(raw(header, tail)))["sameSurvey"])
        for blob in (raw(header, tail[:-1]), raw(header, tail + b"0"), raw(original, tail)):
            with self.assertRaises(ValueError):
                unpack(blob)
        for key, value in (("bytes", 71), ("counts", [2]), ("counts", [-1, 3]), ("schema", 2)):
            bad = deepcopy(header)
            bad["entryTape"][key] = value
            with self.assertRaises(ValueError):
                unpack(raw(bad, tail))

    def test_noncanonical_sources(self):
        for column, value in ((0, 22), (0, -1), (1, [0, -1, 0, 3]), (2, [0] * 8),
                              (3, [0, -32768, 0]), (3, [1.5, 2, 3]), (4, 2)):
            source = sample()
            source["relief"]["entries"]["blocks"][1]["edits"][0][column] = value
            with self.assertRaises(ValueError):
                encode_entries(source)

    def test_header_and_layer_limits_still_apply(self):
        with self.assertRaises(ValueError):
            packet_bytes(bytes(8_000_001), b"")
        with self.assertRaises(ValueError):
            packet_bytes(b"{}", bytes(32 * 1024 * 1024))
