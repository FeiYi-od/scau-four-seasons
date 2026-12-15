# SPDX-License-Identifier: MIT
"""R67 · 扬子江路西行。高与纵深是可调估算，桩号为 OSM 候选。"""

from math import sin, cos, pi, sqrt, atan2, exp, floor
from functools import lru_cache

CHAIN = 2823.8206
START = CHAIN - 5.52
# HALF retained for the paint envelope and the seams in verge67.
HALF = 0.90
PAINT_HALF = HALF
RISE_HALF = 0.880  # slope + crown. Independent of the paint edges.
CROWN_HALF = 0.534
CROWN_DROP = 0.14  # very shallow crown, avoids an artificial flat mesa
H = 0.060
RADIUS = 0.19
L = 1.04
FPS = 24.0


def sat(t):
    return max(0.0, min(1.0, t))


def smooth(t):
    u = sat(t)
    return u**3 * (10 + u * (-15 + 6 * u))


def ease(a, b, t):
    return smooth((t - a) / (b - a))


def wave(t):
    x = abs(t)
    if x >= RISE_HALF:
        return 0.0
    u = sat((x - CROWN_HALF) / (RISE_HALF - CROWN_HALF))
    return (0.5 + 0.5 * cos(pi * u)) * (1.0 - CROWN_DROP * (x / RISE_HALF) ** 2)


def road(x):
    return H * wave(x)


def lift(x):
    if abs(x) >= RISE_HALF + RADIUS:
        return 0.0

    # Height of the rolling circle's lowest point, not just the height immediately under its centre.
    def z(t):
        return road(t) + sqrt(max(0.0, RADIUS**2 - (x - t) ** 2)) - RADIUS

    a = max(-RISE_HALF, x - RADIUS)
    b = min(RISE_HALF, x + RADIUS)
    for _ in range(20):
        m = (2.0 * a + b) / 3.0
        n = (a + 2.0 * b) / 3.0
        if z(m) < z(n):
            a = m
        else:
            b = n
    return max(0.0, z(0.5 * (a + b)))


def ramp(a, b, t):
    u = sat((t - a) / (b - a))
    return max(0.0, t - b) + (b - a) * (2.5 * u**4 - 3.0 * u**5 + u**6)


def distance(t):
    return 3.255 * t - 1.155 * ramp(0.265, 1.523, t) + 1.05 * ramp(2.84, 4.31, t)


def speed(t):
    return 3.255 - 1.155 * ease(0.265, 1.523, t) + 1.05 * ease(2.84, 4.31, t)


def handles(t):
    return (
        0.175 * (1.0 - ease(0.01, 0.3, t)) + 0.165 * ease(2.78, 3.39, t),
        ease(0.23, 0.52, t) * (1.0 - ease(2.48, 2.77, t)),
        0.29 * ease(0.5, 0.82, t) * (1.0 - ease(1.03, 1.43, t)),
    )


def steering(t):
    return (0.58 * cos(1.84 * t + 0.51) - 0.65 * sin(2.47 * t)) * (
        1 - 0.70 * ease(1.0, 1.59, t) * (1.0 - ease(2.86, 3.33, t))
    )


class Spring:
    def __init__(self, f, z):
        self.w = 2 * pi * f
        self.c = z * 2 * self.w
        self.value = self.v = 0.0

    def step(self, target, dt):
        a = self.w**2 * (target - self.value) - self.c * self.v
        self.v += a * dt
        self.value += self.v * dt
        return self.value


@lru_cache(None)
def bake(n=162, keys=1):
    assert keys in (1, 2, 4, 8, 16)
    h = Spring(3.4, 0.46)
    angle = Spring(3.1, 0.51)
    eye = Spring(2.65, 0.68)
    pitch = Spring(2.58, 0.56)
    prev = [0.0, 0.0]
    extra = [0.0, 0.0]
    ret = []
    sub = 16
    dt = 1.0 / (sub * FPS)
    for j in range(n * sub):
        t = j * dt
        s = distance(t) + START - CHAIN
        front = lift(s + L / 2)
        rear = lift(s - L / 2)
        for i, z in enumerate((front, rear)):
            dx = speed(t) * dt
            extra[i] += sqrt(dx * dx + (z - prev[i]) ** 2) - dx
            prev[i] = z
        body = 0.5 * (front + rear)
        slope = atan2(front - rear, L)
        seat = body - 0.265 * sin(slope)
        # The rider follows the rear saddle. Hips and knees take up travel, the upper body follows more slowly.
        h1 = h.step(seat, dt)
        a1 = angle.step(slope, dt)
        e1 = eye.step(h1, dt)
        pitch1 = pitch.step(a1, dt)
        if j % (sub // keys) == 0:
            ret.append(
                dict(
                    arcF=extra[0],
                    arcR=extra[1],
                    t=t,
                    s=distance(t),
                    front=front,
                    rear=rear,
                    body=body,
                    seat=seat,
                    pitch=slope,
                    spine=0.67 * slope - 0.43 * a1 - 0.16 * pitch1,
                    headTravel=(e1 - seat) * 0.58,
                    headPitch=pitch1 - 0.23 * a1,
                    pitchGoal=0.29 * pitch1 + 0.13 * a1,
                    velocity=speed(t),
                )
            )
    return ret


def check():
    rows = bake()
    peak = lambda k: max(range(len(rows)), key=lambda i: rows[i][k])
    f = peak("front")
    r = peak("rear")
    assert r > f and abs((r - f) / FPS - L / 2.1) <= 1.0 / FPS
    assert abs(rows[-1]["pitchGoal"]) < 0.00001
    assert max(abs(q["spine"]) for q in rows) < 0.068
    assert min(rows[f]["front"], rows[r]["rear"]) > 0.96 * H
    for a in rows:
        t = a["t"]
        assert abs((distance(t + 1.0e-5) - distance(t - 1.0e-5)) / (2e-5) - speed(t)) < 0.000001
    return {
        "front_peak": f + 1,
        "rear_peak": r + 1,
        "step_s": (r - f) / FPS,
        "top_m": H,
        "width_m": RISE_HALF * 2,
        "paint_m": 2 * PAINT_HALF,
        "shoulder_m": RISE_HALF - CROWN_HALF,
        "crown_m": CROWN_HALF * 2,
        "section": "R67 v2 short shoulders, broad crown. Geometry estimated using paint and seam cues; not surveyed",
        "v0_mps": rows[0]["velocity"],
        "cross_mps": rows[f]["velocity"],
        "max_abs_pitch_deg": max(abs(k["pitch"]) * 180 / pi for k in rows),
    }


if __name__ == "__main__":
    print(check())
