# SPDX-License-Identifier: MIT
"""R78 Ruyuan. Cut only the terraced garden, preserving the west service road."""

import numpy as np


def _fall(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def west_edge(x, z):
    # The two-metre road samples include the shoulder under the granite
    # planter wall. Only the south steps interrupt that strip. Their west
    # toe is (-402.293,342.870), between the 342 and 344 survey rows.
    stations = [340, 342, 344, 345.9]
    west = np.interp(z, stations, [-402, -403.5, -403.5, -403.5])
    east = np.interp(z, stations, [-400, -401.7, -399.4, -399.3])
    return np.clip((x - west) / (east - west), 0, 1)


def grade_terrace(x, z, y, *, legacy=False):
    # North entrance at Poyang Road, six stepped landings and a long,
    # lower timber boardwalk. Only cut protrusions, leave the lake bed.
    dx = x + 389 - 0.22 * (342 - z)
    level = np.interp(
        z,
        [307.5, 310, 315, 320, 325, 330, 335, 343, 346],
        [-6.45, -6.8, -7.14, -7.61, -7.95, -8.38, -8.69, -9.15, -9.4],
    )
    f = _fall((z - 303) / 5) * _fall((349 - z) / 6) * _fall((19 - np.abs(dx)) / 5)
    if not legacy:
        f *= west_edge(x, z)
    y = y + np.minimum(0, level - y) * f
    f = (
        _fall((z - 372) / 7)
        * _fall((435 - z) / 6)
        * _fall((x + 404) / 5)
        * _fall((-373 - x) / 4)
    )
    return y + np.minimum(0, -11.46 - y) * f
