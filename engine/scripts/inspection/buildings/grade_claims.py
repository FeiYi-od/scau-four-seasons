# SPDX-License-Identifier: GPL-3.0-only
"""Disjoint source claims on an otherwise protected building fragment."""
from hashlib import sha256
import json

# Both original display addresses AND parents must remain live. A
# re-numbering, a new cut, a lower operation or a foreign site is a new
# review, even if its XZ bounds do not intersect this west entrance.
_APPROVED = {
    ("45b12c1284970227", 20): (
        "9a518075c0487e22750f605d4c8dcb7e59f0ff91d5b358ec71ec2158089e2db2",
        10817, 1523, [[79, 3], [1284, 239]], "huashan-hs030", "hs030", "693341414",
    ),
}


def compatible(row, claims):
    if not claims:
        return True
    key = row["page"], row["chunk"]
    sign = _APPROVED.get(key)
    if not sign or len(claims) != 1:
        return False
    site, render = claims[0]
    sha, first, size, drop, owner, asset, parcel = sign
    if (site["site"] != owner or site["asset"] != asset
            or site["retire"] != [f"campus.plot.{parcel}.roof"]
            or render != dict(page=key[0], chunk=key[1], fragment=first, faces=size, drop=drop, lower=[])):
        return False
    old = {k for start, n in drop for k in range(start, start + n)}
    references = [(k // 3, parent) for k, parent, *_ in row["corners"]]
    references.extend((k, parent) for k, parent, *_ in row["fans"])
    if any(k != parent or k not in range(size) or k in old for k, parent in references):
        return False
    encoded = json.dumps(row, sort_keys=True, separators=(",", ":")).encode()
    return sha256(encoded).hexdigest() == sha
