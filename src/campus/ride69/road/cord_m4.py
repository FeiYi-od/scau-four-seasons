# SPDX-License-Identifier: GPL-3.0-only
"""Optional M4 calls. Preserve all poses. Only the lead is replaced."""

from mathutils import Vector as V
from ridecord67 import BASKET, U, _state, _bake, ride_tether as _ride

# Measured underside of the same left rim, clear of the pickup fingers.
HELMET = V((-0.008, 0.105, -0.04909))


def ride_tether(w, frame, T):
    return _ride(w, frame, T, endpoint=HELMET)


STOWED = ("halt", "hero", "helmet", "gate")


def dispatch(w, frame, shot):
    if shot in STOWED:
        hat = w.rt.matrix_world.inverted_safe() @ w.hat.matrix_world
        return lift_tether(w, frame, hat, 0.0)
    import body66

    return ride_tether(w, frame, body66.hat_pose(w))


def _ease(a, b, t):
    u = max(0.0, min(1.0, (t - a) / (b - a)))
    return u * u * (3.0 - 2.0 * u)


def _rope(points):
    # Radius-limited corner fillets followed by an equal-length sampling.
    samples = [points[0]]
    for a, p, q in zip(points, points[1:], points[2:]):
        step = min(0.012, (p - a).length * 0.36, (p - q).length * 0.36)
        u = p + (a - p).normalized() * step
        v = p + (q - p).normalized() * step
        for i in range(7):
            t = i / 6.0
            samples.append(u * (1 - t) ** 2 + 2 * (1 - t) * t * p + t * t * v)
    samples.append(points[-1])
    cumulative = [0.0]
    for a, c in zip(samples, samples[1:]):
        cumulative.append(cumulative[-1] + (c - a).length)
    path = [samples[0]]
    i = 1
    for j in range(1, len(U) - 1):
        t = j / (len(U) - 1)
        u = cumulative[-1] * (0.11 * t + 0.89 * t * t * (3 - 2 * t))
        while u > cumulative[i]:
            i += 1
        s = cumulative[i - 1]
        e = cumulative[i]
        path.append(samples[i - 1].lerp(samples[i], (u - s) / max(1.0e-9, e - s)))
    return path + [samples[-1]]


def lift_tether(w, frame, T, wear):
    state = _state(w)
    B = w.rt.matrix_world.inverted_safe() @ w.idx["basket"].matrix_world
    c = T @ HELMET
    # The stationary bicycle has a fixed steering angle. Work in basket space.
    I = B.inverted_safe()
    d = I @ c

    def mm(x, y, z):
        return V((x * 0.001, y * 0.001, z * 0.001))

    lift = d.z
    loose = 1.0 - _ease(0.269, 0.376, lift)
    rise = _ease(0.05, 0.25, lift)
    stow = [BASKET, mm(-149, 59, 75), mm(-170, 59, 129), mm(-172, 60, 147), mm(-162, 61, 154)]
    inner = mm(-143, 60, 153)
    slip = mm(-132, 57, 110) + V((0.0, 0.0, 0.04 * rise))
    low = mm(-110, 50, 18) + V((0.0, 0.0, max(0.0, lift - 0.053) * 0.484))
    # The folded length pays out without detaching either end.
    move = _ease(0.27, 0.42, lift)
    tail = d + I.to_3x3() @ T.to_3x3() @ mm(0, 0, -5)
    stow += [
        inner,
        slip.lerp(inner.lerp(d, 0.39), move),
        low.lerp(inner.lerp(d, 0.73), move),
        tail,
        d,
    ]
    high = [BASKET, mm(-149, 59, 75), mm(-175, 61, 155)]
    u = _ease(0.44, 0.705, lift)
    # The front cable at this height passes near (-115, 98, 487) mm.
    # Stay to its left until the hands have drawn the helmet above the bar.
    guard = mm(-107.2, 104, 487)
    t = max(0.06, min(0.99, (0.487 - 0.155) / max(0.05, lift - 0.155)))
    free = high[-1].lerp(d, t) + mm(0, 5, 0) * _ease(0.22, 0.53, lift)
    pull = _ease(0.75, 0.98, lift)
    high += [free.lerp(guard, u), d + mm(44, -29, -33) * pull, d]
    old = _rope(stow)
    new = _rope(high)
    pts = [B @ p.lerp(q, 1.0 - loose) for p, q in zip(old, new)]
    return _bake(w, frame, pts, state)
