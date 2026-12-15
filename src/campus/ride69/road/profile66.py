# SPDX-License-Identifier: MIT
"""World-space kinematics for a shallow segmented rubber strip in Qilin South.
All dimensions describe the creative setup. No claim that a strip exists at this chainage.
"""

from math import sin, cos, pi, sqrt, atan2, exp, floor
from functools import lru_cache
import numpy as np

START = 578.6
CHAIN = 584.12
HALF = 0.217
H = 0.041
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
    return 0.5 + 0.5 * cos(pi * min(1.0, abs(t) / HALF))


def road(x):
    return H * wave(x)


def lift(x):
    if abs(x) >= HALF + RADIUS:
        return 0.0
    # Height of the rolling circle's lowest point, not just the height immediately under its centre.
    return max(
        0.0,
        max(
            road(t) + sqrt(max(0.0, RADIUS**2 - (x - t) ** 2)) - RADIUS
            for t in np.linspace(max(-HALF, x - RADIUS), min(HALF, x + RADIUS), 83)
        ),
    )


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
def bake(n=162):
    h = Spring(3.4, 0.46)
    angle = Spring(3.1, 0.51)
    eye = Spring(2.65, 0.68)
    pitch = Spring(2.58, 0.56)
    ret = []
    sub = 16
    dt = 1.0 / (sub * FPS)
    for j in range(n * sub):
        t = j * dt
        s = distance(t) + START - CHAIN
        front = lift(s + L / 2)
        rear = lift(s - L / 2)
        body = 0.5 * (front + rear)
        slope = atan2(front - rear, L)
        seat = body - 0.265 * sin(slope)
        # The rider follows the rear saddle. Hips and knees take up travel, the upper body follows more slowly.
        h1 = h.step(seat, dt)
        a1 = angle.step(slope, dt)
        e1 = eye.step(h1, dt)
        pitch1 = pitch.step(a1, dt)
        if j % sub == 0:
            ret.append(
                dict(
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
    assert max(abs(q["spine"]) for q in rows) < 0.036
    assert 0.037 < rows[f]["front"] < 0.042 and 0.037 < rows[r]["rear"] < 0.042
    for a in rows:
        t = a["t"]
        assert abs((distance(t + 1.0e-5) - distance(t - 1.0e-5)) / (2e-5) - speed(t)) < 0.000001
    return {
        "front_peak": f + 1,
        "rear_peak": r + 1,
        "step_s": (r - f) / FPS,
        "top_m": H,
        "width_m": HALF * 2,
        "v0_mps": rows[0]["velocity"],
        "cross_mps": rows[f]["velocity"],
        "max_abs_pitch_deg": max(abs(k["pitch"]) * 180 / pi for k in rows),
    }


if __name__ == "__main__":
    print(check())
