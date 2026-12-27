# SPDX-License-Identifier: MIT
"""Lossless WSP fan transport. The JSON addresses keep the original edit order.

A compact row is [face, null, triangle count, optional repaint]. Its
source triangle and all triangle coordinates follow in that order, as
little-endian signed words. The tape follows any existing entry tape.
"""

import json
import struct

LIMIT = 8_000_000


def _stamp(blocks, data):
    # Bind the exact address order to the signed words. The layer SHA-256
    # and each existing source/paint receipt remain authoritative.
    h = 2166136261
    for x in json.dumps(blocks, separators=(",", ":")).encode("ascii"):
        h = ((h ^ x) * 16777619) & 0xFFFFFFFF
    for (x,) in struct.iter_unpack("<h", data):
        if x == -32768:
            raise ValueError("invalid fan coordinate")
        h = ((h ^ x) * 16777619) & 0xFFFFFFFF
    return h


def _rows(block):
    if (
        not isinstance(block, (list, tuple))
        or len(block) != 8
        or type(block[4]) is not int
        or block[4] <= 0
        or not isinstance(block[7], (list, tuple))
    ):
        raise ValueError("invalid fan block")
    used = set()
    for row in block[7]:
        if (
            not isinstance(row, (list, tuple))
            or len(row) not in (3, 4)
            or type(row[0]) is not int
            or not 0 <= row[0] < block[4]
            or row[0] in used
            or len(row) == 4
            and row[3] is not True
        ):
            raise ValueError("invalid fan address")
        used.add(row[0])
        yield row


def _valid(n):
    # A zero count retires a face. Active splits use paired children.
    return type(n) is int and (n == 0 or 0 < n <= 127 and n % 2 == 1)


def encode_fans(header):
    if "fanTape" in header:
        raise ValueError("fan tape already encoded")
    spec = header["relief"]
    blocks = spec.get("fans", [])
    if not blocks:
        return header, b""
    if (
        header["name"] != "relief"
        or not isinstance(blocks, list)
        or len(blocks) > 12000
    ):
        raise ValueError("invalid fan catalogue")
    compact, data = [], bytearray()
    for block in blocks:
        edits = []
        for face, old, patch, *paint in _rows(block):
            n = len(patch) // 9
            if (
                len(old) != 9
                or len(patch) != n * 9
                or not _valid(n)
                or any(type(x) is not int or abs(x) > 32767 for x in (*old, *patch))
            ):
                raise ValueError("invalid fan triangles")
            data.extend(struct.pack(f"<{9 + n * 9}h", *old, *patch))
            if len(data) > LIMIT:
                raise ValueError("fan tape over budget")
            edits.append([face, None, n, *paint])
        compact.append([*block[:7], edits])
    if not data:
        return header, b""
    tape = {"schema": 1, "bytes": len(data), "stamp": _stamp(compact, data)}
    return dict(header, relief=dict(spec, fans=compact), fanTape=tape), bytes(data)


def fan_spec(header, payload):
    """Read the expanded fan table without mutating the sealed byte stream."""
    spec = header["relief"]
    if "fanTape" not in header:
        return spec
    tape = header["fanTape"]
    blocks = spec.get("fans")
    if (
        header.get("name") != "relief"
        or not isinstance(blocks, list)
        or len(blocks) > 12000
        or not isinstance(tape, dict)
        or type(tape.get("schema")) is not int
        or tape["schema"] != 1
        or type(tape.get("bytes")) is not int
        or not 0 < tape["bytes"] <= LIMIT
        or tape["bytes"] % 18
        or type(tape.get("stamp")) is not int
    ):
        raise ValueError("invalid fan tape")
    pages = header.get("pages")
    entries = header.get("entryTape", {})
    if (
        not isinstance(pages, list)
        or len(pages) > 40000
        or not isinstance(entries, dict)
        or type(spec.get("bytes")) is not int
        or spec["bytes"] < 0
        or type(entries.get("bytes", 0)) is not int
        or entries.get("bytes", 0) < 0
        or any(type(row[3]) is not int or row[3] < 0 for row in pages)
    ):
        raise ValueError("invalid fan tape frame")
    start = spec["bytes"] + 18 * sum(row[3] for row in pages) + entries.get("bytes", 0)
    if start + tape["bytes"] != len(payload):
        raise ValueError("invalid fan tape boundary")
    view = memoryview(payload)[start:]
    if _stamp(blocks, view) != tape["stamp"]:
        raise ValueError("changed fan tape")
    at, full = 0, []
    for block in blocks:
        edits = []
        for face, marker, n, *paint in _rows(block):
            if marker is not None or not _valid(n) or at + (1 + n) * 18 > len(view):
                raise ValueError("invalid compact fan")
            values = struct.unpack_from(f"<{9 + n * 9}h", view, at)
            edits.append([face, list(values[:9]), list(values[9:]), *paint])
            at += (1 + n) * 18
        full.append([*block[:7], edits])
    if at != len(view):
        raise ValueError("unused fan vertices")
    return dict(spec, fans=full)
