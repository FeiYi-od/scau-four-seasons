# SPDX-License-Identifier: MIT
"""Common longitudinal section in metres, measured from the lake span centre."""

# 613986242. Keep the shore sections level well out into the lake. The
# photograph constrains proportions, not absolute heights or the lake datum.
HALF_WIDTH = 1.35  # 2.304 m clear after two 198 mm cap returns
SPAN = 6.0  # half clear opening
TOE = 7.5  # last rising stone on either side
JOIN = 5.2
BASE = .015
CROWN = 1.68
SOFFIT = .79
RISE = 1.74
# The two pavement edges have different surveyed levels. On each side
# continue the edge out over the lake. Only the centre climbs to the crown.
NORTH, SOUTH = -5.169, -4.803
PEAK = -3.04  # about 2.40 m clearance above the existing -6.33 m water
LENGTH = (7.966**2 + 29.991**2)**.5


def top(t):
    x = abs(t)
    if x >= TOE:
        return BASE
    if x < JOIN:
        return CROWN - (CROWN-BASE)*x*x/(TOE*JOIN)
    return BASE + (CROWN-BASE)*(TOE-x)**2/(TOE*(TOE-JOIN))


def level(t):
    bank = NORTH if t < 0 else SOUTH
    return bank + (PEAK-bank) * (top(t)-BASE)/(CROWN-BASE)


def place(x, y, z):
    t = ((x+1223.424)*7.966 - (y-353.7905)*29.991) / LENGTH
    # Move the complete cross section, including the bed joints and chains.
    return x, y, z + (level(t)-top(t))
