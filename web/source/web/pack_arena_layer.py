# SPDX-License-Identifier: MIT
"""Pack the gym interior model into the campus engine's DS01 geometry layer.

    python3 web/source/web/pack_arena_layer.py           # write arena-layer.gz/.json and arena-lights.json
    python3 web/source/web/pack_arena_layer.py --check   # rebuild and compare, no writes

Sources are src/campus/arena/indoor/ (model.build(web=True) and engine_layer.py).
The output is deterministic: fixed iteration order and gzip mtime=0.
"""
from __future__ import annotations

import argparse
import gzip
import importlib.util
import json
from math import isfinite, ulp
from pathlib import Path
import struct
import sys

HERE = Path(__file__).resolve().parent
INDOOR = HERE.parents[2] / "src/campus/arena/indoor"


def _load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def load_parts():
    if str(INDOOR) not in sys.path:
        sys.path.insert(0, str(INDOOR))
    engine = _load("arena_engine_layer", INDOOR / "engine_layer.py")
    model = _load("arena_indoor_model", INDOOR / "model.py")
    return engine, model


def gzip_deterministic(data, level=9):
    # Python <3.14 lets zlib write OS=3 in the gzip header when mtime=0, while
    # 3.14+ writes OS=255. Pin the OS byte so committed packs regenerate
    # byte-for-byte on CI (3.13) and local (3.14+).
    packed = bytearray(gzip.compress(data, compresslevel=level, mtime=0))
    packed[9] = 0xFF
    return bytes(packed)


def build_layer():
    engine, model = load_parts()
    built = model.build(web=True)
    cells, signs = engine.build(built)
    buf = engine.encode(cells)
    packed = gzip_deterministic(buf)
    sidecar = engine.report(cells, signs, len(packed))
    return buf, packed, sidecar, engine.lights(built)


def unpack(buf):
    if len(buf) < 8 or buf[:4] != b"DS01":
        raise ValueError("Not a DS01 layer bundle")
    size = struct.unpack("<I", buf[4:8])[0]
    return json.loads(buf[8:8 + size]), buf[8 + size:]


def same_header(a, b):
    # Derived header floats (centre/scale/radius) may differ by 1-2 ulp between
    # libm versions. The packed payload and the sidecar report compare exactly.
    if len(a) != len(b):
        return False
    for row, col in zip(a, b):
        if len(row) != 12 or len(col) != 12:
            return False
        for index, (x, y) in enumerate(zip(row, col)):
            if index in (0, 1):
                if type(x) is not int or type(y) is not int or x != y:
                    return False
            elif (type(x) not in (int, float) or type(y) not in (int, float)
                  or not isfinite(x) or not isfinite(y)
                  or abs(x - y) > 4 * max(ulp(x), ulp(y))):
                return False
    return True


def compare_bundle(prior, old_gz, new_buf, sidecar):
    old_header, old_payload = unpack(gzip.decompress(old_gz))
    new_header, new_payload = unpack(new_buf)
    if old_header != new_header and not same_header(old_header, new_header):
        raise SystemExit("Layer header geometry changed beyond float rounding. Review before publishing.")
    if old_payload != new_payload:
        raise SystemExit("Layer packed payload changed. Review before publishing.")
    if prior != sidecar:
        differing = sorted(k for k in set(prior) | set(sidecar) if prior.get(k) != sidecar.get(k))
        if differing == ["gzipBytes"] and old_header != new_header:
            print("Header floats differ within rounding tolerance; gzip size moved but payload and report match.")
        else:
            print("Sidecar differs in:", ", ".join(differing))
            raise SystemExit("Layer sidecar report changed. Review before publishing.")
    if old_header != new_header:
        print("Header floats differ within rounding tolerance; payload and report unchanged.")


def main():
    parser = argparse.ArgumentParser(description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--out", type=Path, default=HERE)
    parser.add_argument("--check", action="store_true",
                        help="Compare rebuilt geometry with the committed layer, no writes")
    args = parser.parse_args()
    buf, packed, sidecar, bulbs = build_layer()
    archive = args.out / "arena-layer.gz"
    index = args.out / "arena-layer.json"
    lamps = args.out / "arena-lights.json"
    if args.check:
        compare_bundle(json.loads(index.read_text(encoding="utf-8")),
                       archive.read_bytes(), buf, sidecar)
        if json.loads(lamps.read_text(encoding="utf-8")) != bulbs:
            raise SystemExit("Gym light list changed. Review before publishing.")
    else:
        args.out.mkdir(exist_ok=True, parents=True)
        archive.write_bytes(packed)
        index.write_text(json.dumps(sidecar, ensure_ascii=False, indent=2) + "\n",
                         encoding="utf-8")
        lamps.write_text(json.dumps(bulbs, separators=(",", ":")) + "\n",
                         encoding="utf-8")
    print("OK", len(sidecar["cells"]), "cells,",
          sidecar["triangles"], "triangles,",
          sidecar["vertices"], "vertices,",
          sidecar["gzipBytes"], "compressed bytes,",
          "max error", sidecar["maxErrorMm"], "mm,",
          len(bulbs), "lights")


if __name__ == "__main__":
    sys.dont_write_bytecode = True
    main()
