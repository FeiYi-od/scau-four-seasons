#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""Fast negative tests for pack_districts.py --check comparison logic.

Runs against the committed districts.json/districts.gz without re-running the
Blender-side source collector (the workflow separately runs the full --check).
Covers: current bundle passes, within-tolerance header float passes, and
payload/report/header-beyond-tolerance/metadata mutations fail with the right
message. Run from any directory: python3 qa/test_districts_check.py
"""
from __future__ import annotations

import contextlib
import copy
import gzip
import importlib.util
import io
import json
import math
import struct
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WEB = ROOT / 'source/web'


def load():
    spec = importlib.util.spec_from_file_location('pack_districts_tested', WEB / 'pack_districts.py')
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def build(header, payload):
    text = json.dumps(header, separators=(',', ':')).encode('ascii')
    return struct.pack('<4sI', b'DS01', len(text)) + text + payload


def run(pd, prior, stamp, old_gz, buf, report):
    out = io.StringIO()
    try:
        with contextlib.redirect_stdout(out):
            pd.compare_bundle(prior, stamp, old_gz, buf, report)
    except SystemExit as exc:
        return str(exc), out.getvalue()
    return None, out.getvalue()


def main():
    pd = load()
    prior = json.loads((WEB / 'districts.json').read_text(encoding='utf-8'))
    old_gz = (WEB / 'districts.gz').read_bytes()
    raw = gzip.decompress(old_gz)
    header, payload = pd.unpack(raw)
    report = prior['sites']
    cases = 0

    # (d) committed bundle passes (and tolerates header float last-bit noise).
    msg, out = run(pd, prior, prior, old_gz, raw, report)
    assert msg is None, msg
    cases += 1

    # (a) one payload byte changed -> exact payload check must fail.
    bad_payload = build(header, payload[:-1] + bytes([payload[-1] ^ 1]))
    msg, _ = run(pd, prior, prior, old_gz, bad_payload, report)
    assert msg and 'packed payload changed' in msg, msg
    cases += 1

    # (b) one site report field changed -> printed site name + report failure.
    prior2 = copy.deepcopy(prior)
    prior2['sites']['chashan-north']['triangles'] += 1
    msg, out = run(pd, prior, prior, old_gz, raw, prior2['sites'])
    assert msg and 'report changed' in msg and 'Geometry changed: chashan-north' in out, (msg, out)
    cases += 1

    # (c) header float moved +1e-6 beyond tolerance -> header failure.
    head2 = copy.deepcopy(header)
    head2[0][2] += 1e-6
    msg, _ = run(pd, prior, prior, old_gz, build(head2, payload), report)
    assert msg and 'header geometry changed' in msg, msg
    cases += 1

    # Two ulps of platform-dependent rounding in a derived field are OK.
    head3 = copy.deepcopy(header)
    head3[0][2] += 2 * math.ulp(head3[0][2])
    msg, out = run(pd, prior, prior, old_gz, build(head3, payload), report)
    assert msg is None, (msg, out)
    assert 'within rounding tolerance' in out, out
    cases += 1

    for index, value in ((0, float(header[0][0])), (1, False), (2, str(header[0][2])),
                         (5, header[0][5] + 1e-13), (11, float('nan'))):
        malformed = copy.deepcopy(header)
        malformed[0][index] = value
        assert not pd.same_header(header, malformed), (index, value)
        cases += 1

    # Metadata change (non-geometry header of districts.json) must fail.
    stamp2 = dict(prior)
    stamp2['terrain'] = 'R74.3'
    msg, _ = run(pd, prior, stamp2, old_gz, raw, report)
    assert msg and 'metadata changed' in msg, msg
    cases += 1

    print(f'OK test_districts_check: {cases} cases')
    return 0


if __name__ == '__main__':
    sys.exit(main())
