# SPDX-License-Identifier: MIT
"""Fingerprint one XZ-wrapped GLB for the offline art directory. No extraction to disk."""
import hashlib
import json
import lzma
import struct
import sys


def receipt(data):
    # Same single-stream and size limits as inspection/buildings/source.py.
    stream = lzma.LZMADecompressor(format=lzma.FORMAT_XZ, memlimit=80 * 1024**2)
    limit = 64 * 1024**2
    raw = stream.decompress(data, max_length=limit)
    if not stream.eof or stream.unused_data or not 12 < len(raw) < limit:
        raise ValueError("Expected one bounded GLB")
    if struct.unpack_from("<4sII", raw) != (b"glTF", 2, len(raw)):
        raise ValueError("Unexpected GLB header")
    return {"bytes": len(raw), "sha256": hashlib.sha256(raw).hexdigest()}


if __name__ == "__main__":
    print(json.dumps(receipt(sys.stdin.buffer.read())))
