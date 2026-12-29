# SPDX-License-Identifier: GPL-3.0-only
"""Disjoint source claims on an otherwise protected building fragment."""
from hashlib import sha256
import json

# Both original display addresses AND parents must remain live. A
# re-numbering, a new cut, a lower operation or a foreign site is a new
# review, even if its XZ bounds do not intersect the approved control faces.
_APPROVED = {
    ("13c42796240206e5", 6): (
        "dbc84fa424452c6f6c5a9850edaa9d09526f157051f76491c7a26ecf259a4c0d",
        257, 1633, [[321, 1], [584, 1], [1551, 82]],
        "yanshan-ys002", "ys002", "400487949",
    ),
    # HS-042 street seam. Its seven corners retain parents 104..121,
    # well clear of the replacement school's original faces 589..721.
    ("16fbef7d65fbf877", 0): (
        "4ace1956a3af376cf7496bb8ccfd841323d0a5b3bf45fa34889c6b545cdf4621",
        0, 722, [[589, 133]],
        "huashan-hs042", "hs042", "362332924",
    ),
    ("1fa6dc21c4c90c4f", 7): (
        "5bac4e6d3f22a30f4842800cc4e6ed7497ab37ac91c3f3c7f8bc829b64a19776",
        2667, 1389, [[282, 88], [1084, 305]],
        "yanshan-ys008", "ys008", "613936879",
    ),
    ("4333f524538c20ca", 2): (
        "f89099d36745bab2732493f27ea8ee2eb4535fe4fac80dd4e1a9229652dd09f1",
        33, 57, [[37, 20]],
        "yanshan-ys002", "ys002", "400487949",
    ),
    ("45b12c1284970227", 20): (
        "9a518075c0487e22750f605d4c8dcb7e59f0ff91d5b358ec71ec2158089e2db2",
        10817, 1523, [[79, 3], [1284, 239]],
        "huashan-hs030", "hs030", "693341414",
    ),
    ("468c68157665a5e9", 1): (
        "6b03c5db3458ad6fd1ad0cd9b66e8260b8ca715860bed09cbb5e980ad9efbd1f",
        136, 1471, [[239, 8], [360, 1], [988, 483]],
        "huashan-hs031", "hs031", "614119192",
    ),
    ("468c68157665a5e9", 19): (
        "beba68336de18df58732f26874d17bed91422385d6c59c05b87b4269e86c93d8",
        9671, 4166, [[581, 5], [3248, 56], [3360, 54], [3420, 746]],
        "huashan-hs031", "hs031", "614119192",
    ),
    ("6b238447cac1d1ff", 11): (
        "28664bb7f4ff7c389120e719c04754d1d8d80fa4b476ae888d2d341ffbce2f3b",
        6231, 1244, [[273, 19], [1006, 238]],
        "yanshan-ys008", "ys008", "613936879",
    ),
    ("6c6a39798a729aaa", 8): (
        "e8e0fe9819ca3a154a86d7d1d0e9a1f6f2fe7975c1bbf82f1b1c611d197de7bf",
        1212, 1685, [[1663, 22]],
        "songshan-ss003", "ss003", "1005782929",
    ),
    ("6c6a39798a729aaa", 15): (
        "aa667b9e695304322b2c82e182a4f0d51825a50e279934aaf88c9beb230be716",
        5324, 1391, [[1364, 27]],
        "songshan-ss003", "ss003", "1005782929",
    ),
    ("6c6a39798a729aaa", 17): (
        "7e85e9de0f7304edef40b1c90802aca4247116da1983489c031ddffd3bb6e27f",
        6965, 1961, [[1844, 117]],
        "songshan-ss003", "ss003", "1005782929",
    ),
    ("6fac7ef8eb6ff2c6", 21): (
        "34c306ae6453e2532ea254d73ac775cc09206f3bf09544b916ccce5c2bb7f667",
        10005, 1867, [[296, 1], [344, 1], [466, 1], [1637, 230]],
        "yanshan-ys002", "ys002", "400487949",
    ),
    ("89c2b31d814371c9", 11): (
        "97d8a7587d394e0d5f8c869328ece44efad6fa7c6a877f2922905402324c1798",
        1820, 555, [[4, 158], [244, 173], [425, 130]],
        "huashan-hs031", "hs031", "614119192",
    ),
    ("9c6cfb3af80027ca", 0): (
        "e623610df8b6da74acdee2f9b5f702853e8851f4ee6f26a992125c7671dbc208",
        0, 1271, [[146, 27], [997, 274]],
        "qilin-north-qb020", "qb020", "1091015028",
    ),
    ("9c6cfb3af80027ca", 10): (
        "ce899c9273a37ebb15d6fd3e6c8de37248af63f46bdd412744c6d0f01f0cc2b3",
        4273, 2348, [[105, 4], [488, 9], [1766, 582]],
        "qilin-north-qb020", "qb020", "1091015028",
    ),
    ("c06492f6aea42189", 22): (
        "79198036a1f933d1652a5b6899b4e8f7984c70eccc6965f347aeb278ff36d03b",
        767, 112, [[8, 10], [66, 46]],
        "yanshan-ys002", "ys002", "400487949",
    ),
    ("c20756150581e749", 3): (
        "f5de0f345487412fbe1e12a5364b38dde6532f3ce5368e658e05f132705e2115",
        2662, 1696, [[447, 2], [1586, 110]],
        "yanshan-ys002", "ys002", "400487949",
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
    # One 2 mm vertical return comes from a split of source 277. Its
    # corner must follow both lawn copies. No other child is writable.
    split = {(1730, 277)} if key == ("c20756150581e749", 3) else set()
    if {(k, p) for k, p in references if k != p} != split:
        return False
    if any(parent not in range(size) or parent in old for k, parent in references):
        return False
    encoded = json.dumps(row, sort_keys=True, separators=(",", ":")).encode()
    return sha256(encoded).hexdigest() == sha
