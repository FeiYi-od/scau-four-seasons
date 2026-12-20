# SPDX-License-Identifier: GPL-3.0-only
"""Neutral vehicle articulation, mounting points and simple native Blender drivers.

Rig layout is in vehicle-local metres. The driver preview follows a single
constant-curvature arc from the parked pose. Games provide their own path
integration and operate the exported glTF nodes directly.
"""

from math import cos, pi, sin

from mathutils import Matrix

import chassis
import seats


RADIUS = 0.285
HALF_TRACK = 0.658
WHEELBASE = 3.385
REAR_Y = 1.750
LIMIT = 26.0
RATIO = 12.0
DISTANCE = "前进距离"
STEERING = "转角"
SHARED = {
    "rig_version": 2,
    "lap_belts": 17,
    "radio_channel": 1,
    "forward_blender": "-Y",
    "forward_gltf": "+Z",
    "wheelbase_m": WHEELBASE,
    "track_m": HALF_TRACK * 2,
    "wheel_radius_m": RADIUS,
    "rear_axle_forward_m": -REAR_Y,
    "max_steer_deg": LIMIT,
    "steering_ratio": RATIO,
    "passenger_capacity": 16,
    "front_passengers": 1,
    "collision_half_width_m": 0.84,
    "collision_half_length_m": 2.70,
    "collision_height_m": 2.07,
    "mirror_half_width_m": 1.019,
    "boarding_side": "-X",
    "steer_positive": "left",
}
HAND_PARTS = {
    "Cab.WheelRim",
    "Cab.WheelSpokes",
    "Cab.Wrap",
    "Cab.Horn",
    "Cab.HornButton",
    "Cab.HornMark",
}
# Right-side approach locations aligned with gaps in the lockers, not the
# centres of the benches. The tail pair steps onto the low rear platform.
ENTRIES_Y = (-2.215, -1.106, -0.379, 0.474, 1.216, 2.529)
MOUNTS = {
    "Camera.Driver": (0.42, -1.705, 1.536),
    "Camera.Chase": (0.0, 6.78, 3.13),
    "Camera.Target": (0.0, -0.81, 1.08),
}


def bind(root, obj, channel, axis, expression):
    """Allowlist-only expression, no texts, callbacks, imports or driver namespace."""
    curve = obj.driver_add(channel, axis)
    driver = curve.driver
    driver.type = "SCRIPTED"
    for name, key in (("d", DISTANCE), ("a", STEERING)):
        var = driver.variables.new()
        var.name = name
        var.type = "SINGLE_PROP"
        var.targets[0].id = root
        var.targets[0].data_path = f'["{key}"]'
    driver.expression = expression
    assert driver.is_simple_expression, expression


def install(root, rolling, points, pivot):
    for key, value in SHARED.items():
        root[key] = value
    for key, bound, soft, note in (
        (DISTANCE, 10000.0, 20.0, "后轴中心从停车位置累计的米数，负值倒车"),
        (STEERING, LIMIT, LIMIT, "前轴中央等效转向角，单位为度，正值向左"),
    ):
        root[key] = 0.0
        root.id_properties_ui(key).update(
            min=-bound, max=bound, soft_min=-soft, soft_max=soft,
            description=note, precision=3, default=0.0,
        )
    angle = f"(min(max(a,{-LIMIT}),{LIMIT})*pi/180)"
    tangent = f"tan({angle})"
    k = f"({tangent}/{WHEELBASE})"
    yaw = f"(d*{k})"
    # Rear axle follows the arc; body origin is 1.75 m ahead of it.
    # Use the half-angle identity to avoid cancellation for shallow turns.
    x_path = f"2*pow(sin({yaw}/2),2)/{k}+{REAR_Y}*sin({yaw}) if a!=0 else 0"
    y_path = f"{REAR_Y}*(1-cos({yaw}))-sin({yaw})/{k} if a!=0 else -d"
    bind(root, root, "location", 0, x_path)
    bind(root, root, "location", 1, y_path)
    bind(root, root, "rotation_euler", 2, yaw)

    hubs = {}
    for side, pos in chassis.CENTRES.items():
        x = pos[0]
        factor = f"(1-({x})*{k})"
        if side.startswith("F"):
            parent = pivot("Steer." + side, rolling, pos, root)
            parent["local_axis"] = "Z"
            parent["gltf_axis"] = "Y"
            parent["wheel"] = "Hub." + side
            bind(root, parent, "rotation_euler", 2, f"atan({tangent}/{factor})")
            travel = f"sqrt(pow({factor},2)+pow({tangent},2))"
            offset = (0.0, 0.0, 0.0)
        else:
            parent, offset, travel = root, pos, factor
        hub = pivot("Hub." + side, rolling, offset, parent)
        hub["wheel_radius_m"] = RADIUS
        hub["local_axis"] = "X"
        hub["gltf_axis"] = "X"
        hub["positive"] = "forward"
        bind(root, hub, "rotation_euler", 0, f"d*{travel}/{RADIUS}")
        hubs[side] = hub

    hand = pivot("SteeringWheel", rolling, seats.WHEEL_ORIGIN, root)
    # In ZXY mode Blender applies the local spin BEFORE the fixed X tilt.
    hand.rotation_mode = "ZXY"
    hand.rotation_euler.x = -seats.TILT
    hand["local_axis"] = "Z"
    hand["gltf_axis"] = "Y"
    hand["steering_ratio"] = RATIO
    hand["tilt_x_rad"] = -seats.TILT
    bind(root, hand, "rotation_euler", 2, f"{RATIO}*{angle}")

    # Optional targets for a future driver skeleton. Axis conventions stay
    # local to the steering wheel for both hands, and to the body for feet.
    for side, sign in (("L", 1), ("R", -1)):
        pivot("Grip." + side, points, (0.187 * sign, 0.0, 0.0), hand)
    for name, x in (("Accelerator", 0.20), ("Brake", 0.34)):
        pedal = (x, -2.136 + 0.009 * cos(0.83), 0.417 + 0.009 * sin(0.83))
        pivot("Pedal." + name, points, pedal, root)

    count = 0
    for i, y in enumerate(seats.ROWS):
        row = i + 1
        rear = i == len(seats.ROWS) - 1
        entry = pivot(f"Entry.{row:02}", points, (-1.09, ENTRIES_Y[i], 0.0), root)
        entry.rotation_euler.z = pi / 2
        entry["step_height_m"] = 0.322 if rear else 0.345
        entry["row"] = row
        for x in seats.PLACES[i]:
            driver = i == 0 and x > 0
            if not driver:
                count += 1
            name = "Driver" if driver else f"Seat.{count:02}"
            z = 0.826235 if i in (0, 4, 5) else 0.811
            seat = pivot(name, points, (x, y, z), root)
            seat.rotation_euler.z = pi if rear else 0.0
            seat["entry"] = entry.name
            seat["row"] = row
            seat["rear_facing"] = rear
            seat["role"] = "driver" if driver else "passenger"
            seat["anchor"] = "cushion_top"
    assert count == SHARED["passenger_capacity"]
    for name, pos in MOUNTS.items():
        mount = pivot(name, points, pos, root)
        mount["role"] = name.split(".")[1].lower()
        if name == "Camera.Chase":
            mount["look_at"] = "Camera.Target"
    return hubs, hand


def to_local(mesh):
    """Move only wheel-rim assembly vertices into the tilted control frame."""
    neutral = Matrix.Translation(seats.WHEEL_ORIGIN) @ Matrix.Rotation(-seats.TILT, 4, "X")
    mesh.transform(neutral.inverted())
    mesh.update()


def gltf_axes(root, hand, hubs):
    """Call only after saving the .blend to keep coordinate labels unambiguous."""
    root["forward"] = "+Z"
    hand["local_axis"] = "Y"
    for key in ("FL", "FR"):
        hubs[key].parent["local_axis"] = "Y"
