# SPDX-License-Identifier: GPL-3.0-only
"""Lossless transport for signed Y-only WSP edits, after all contact and edge bytes."""

import gzip
import struct

# Block ordinal, face, RGBA, three original XYZs, three new Ys, recipe.
ROW = struct.Struct("<HI4B9h3hB")


def encode_entries(header):
    """Keep coordinate edits inline. Never change the bake or its signed receipts."""
    if "entryTape" in header:
        raise ValueError("entry tape already encoded")
    spec = header["relief"]
    entries = spec.get("entries", {})
    recipes = entries.get("recipes")
    if recipes is None:
        return header, b""
    blocks = entries["blocks"]
    if header["name"] != "relief" or not 1 <= len(recipes) <= 256 or len(blocks) > 512:
        raise ValueError("invalid entry catalogue")
    rows, counts, data = [], [], bytearray()
    total = 0
    for i, block in enumerate(blocks):
        previous, inline = -1, []
        edits = block["edits"]
        total += len(edits) + len(block["extension"])
        if len(edits) > block["before"] or total > 64000:
            raise ValueError("entry block over budget")
        for face, ink, old, new, recipe in edits:
            if not (
                previous < face < block["before"]
                and 0 <= recipe < len(recipes)
                and len(ink) == 4 and len(old) == 9 and len(new) in (3, 9)
                and all(type(v) is int for v in (face, *ink, *old, *new, recipe))
                and all(0 <= v <= 255 for v in ink)
                and all(-32767 <= v <= 32767 for v in (*old, *new))
            ):
                raise ValueError("invalid signed entrance edit")
            previous = face
            if len(new) == 3:
                data.extend(ROW.pack(i, face, *ink, *old, *new, recipe))
            else:
                inline.append([face, ink, old, new, recipe])
        counts.append(len(edits) - len(inline))
        rows.append(dict(block, edits=inline))
    if not data:
        return header, b""
    tape = {"schema": 1, "bytes": len(data), "counts": counts}
    compact = dict(spec, entries=dict(entries, blocks=rows))
    return dict(header, relief=compact, entryTape=tape), bytes(data)


def packet_bytes(head, payload):
    """Enforce the client's limits also after the final rims have been added."""
    if len(head) > 8_000_000 or 4 + len(head) + len(payload) > 32 * 1024 * 1024:
        raise ValueError("relief packet over budget")
    return gzip.compress(struct.pack("<I", len(head)) + head + payload, compresslevel=9, mtime=0)
