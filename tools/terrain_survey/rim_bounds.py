# SPDX-License-Identifier: GPL-3.0-only
"""Outward-rounded world boxes for returns which leave their source WSP page."""


def rim_bounds(edits, visible, capture):
    # Use the same frames as the opening compiler. Page cells and centroids
    # need not contain the additions, and are unrelated to fragment origins.
    pages = {p[11]: p for p in capture.get("pages", [])}
    if not pages or len(pages) != len(capture["pages"]):
        raise ValueError("capture the WSP page directory with --seam-plan")
    frames = {}
    for row, frame in zip(visible, capture["frames"], strict=True):
        key = tuple(row[:2])
        if key in frames:
            raise ValueError("duplicate seam frame")
        frames[key] = row, frame
    boxes = {}
    for page, chunk, first, count, before, unit, commands in edits:
        source = pages.get(page)
        match = frames.pop((page, chunk), None)
        if not source or not match:
            raise ValueError("unbound or repeated ground rim")
        row, frame = match
        if (row[2:5] != [source[0], first, count] or frame[0] != count or frame[5:] != [before, False]
                or unit not in (500, 1000, 2000, 4000) or frame[4] != unit / 1_000_000):
            raise ValueError("changed ground rim frame")
        origin = [round(a * 1_000_000) for a in frame[1:4]]
        if any(o / 1_000_000 != a or not source[j + 4] <= a <= source[j + 7]
               for j, (o, a) in enumerate(zip(origin, frame[1:4]))):
            raise ValueError("invalid ground rim origin")
        lo, hi = boxes.setdefault(page, ([float("inf")] * 3, [-float("inf")] * 3))
        for _, _, _, vertices in commands:
            if not vertices or len(vertices) % 9:
                raise ValueError("invalid ground rim triangle")
            for i, value in enumerate(vertices):
                j = i % 3
                v = origin[j] + value * unit
                lo[j] = min(lo[j], v)
                hi[j] = max(hi[j], v)
    result = []
    for page, (lo, hi) in sorted(boxes.items()):
        source = pages[page]
        if any(lo[j] < source[4+j] * 1_000_000 or hi[j] > source[7+j] * 1_000_000 for j in range(3)):
            # Signed half-millimetres must round away from the box. No
            # epsilon or extra streaming radius, including at negative XZ.
            result.append([page, *(v // 1000 for v in lo), *(-(-v // 1000) for v in hi)])
    return result
