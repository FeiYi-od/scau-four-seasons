# SPDX-License-Identifier: GPL-3.0-only
"""Vehicle-local controls for the lap belts and the corded radio handset."""

from math import atan2, radians

from mathutils import Matrix, Vector
import seats


STOWED = 1.0 / 16384  # Exact power of two avoids rounding small local offsets.
LATCH = "系好安全带"
LIFT = "拿起手咪"
TALK = "按下通话键"
HEAR = "对讲接收"
RAISED = (0.212, -2.072, 1.408)
TILT = -radians(60)
TWIST = atan2(0.6, 0.8)


def option(owner, name, description, slider=False):
    owner[name] = 0.0 if slider else False
    ui = owner.id_properties_ui(name)
    if slider:
        ui.update(min=0.0, max=1.0, precision=2)
    ui.update(description=description)


def driven(obj, channel, index, owner, keys, expression):
    driver = obj.driver_add(channel, index).driver
    for key, letter in zip(keys, "ab"):
        var = driver.variables.new()
        var.name = letter
        var.type = "SINGLE_PROP"
        var.targets[0].id = owner
        var.targets[0].data_path = f'["{key}"]'
    driver.expression = expression
    assert driver.is_simple_expression


def show(obj, owner, keys, condition):
    for axis in range(3):
        driven(obj, "scale", axis, owner, keys, f"1.0 if {condition} else 0.0")


def yup(point):
    x, y, z = point
    return [float(x), float(z), float(-y)]


def install(root, collection, pivot):
    """Return part name to (parent pivot, rest space transform) for mesh binding."""
    mounts = {}
    anchors = {o.name: o for o in root.children}
    for i in range(root["passenger_capacity"] + 1):
        seat = anchors["Driver" if i == 0 else f"Seat.{i:02}"]
        option(seat, LATCH, "仅控制织带形态，座位占用和发车条件由交互程序管理")
        for state, condition in (("Open", "a<0.5"), ("Closed", "a>=0.5")):
            belt = pivot(f"Belt.{i:02}.{state}", collection, seat.location, root)
            belt["seat"] = seat.name
            belt["buckled"] = state == "Closed"
            show(belt, seat, (LATCH,), condition)
            mounts[f"Restraint.{i:02}.{state}"] = (belt, Matrix.Translation(-seat.location))

    option(root, LIFT, "0 为手咪放回台面，1 为举起到驾驶位", True)
    option(root, TALK, "按下侧键并点亮红色发射灯")
    option(root, HEAR, "接收时点亮绿灯，发射优先")
    origin = Vector(seats.MIC_ORIGIN)
    hand = pivot("Radio.Handset", collection, origin, root)
    hand.rotation_mode = "ZXY"
    hand["raised_gltf"] = yup(RAISED)
    hand["tilt_rad"] = TILT
    hand["twist_rad"] = TWIST
    for axis, (base, end) in enumerate(zip(origin, RAISED)):
        # First lift clear of the dash, then bring it towards the driver.
        extra = "+0.34*a*(1-a)" if axis == 2 else ""
        driven(hand, "location", axis, root, (LIFT,), f"{base}+({end - base})*a{extra}")
    driven(hand, "rotation_euler", 0, root, (LIFT,), f"{TILT}*a")
    driven(hand, "rotation_euler", 2, root, (LIFT,), f"{TWIST}*a")
    mounts["Cab.Mic"] = (hand, Matrix.Translation(-origin))
    for name, loc in (("PTT", seats.MIC_PTT), ("TX", seats.MIC_TX), ("RX", seats.MIC_RX)):
        delta = Vector(loc) - origin
        part = pivot("Radio." + name, collection, delta, hand)
        mounts["Cab.Mic" + name] = (part, Matrix.Translation(-Vector(loc)))
        if name == "PTT":
            part["press_gltf"] = yup(seats.MIC_PRESS)
            for axis, (base, offset) in enumerate(zip(delta, seats.MIC_PRESS)):
                driven(part, "location", axis, root, (TALK,), f"{base}+({offset})*a")
        else:
            show(part, root, (TALK, HEAR), "a>0.5" if name == "TX" else "b>0.5 and a<0.5")

    # The plug follows the handset. Only the straight section of cable stretches.
    plug = pivot("Radio.Plug", collection, Vector(seats.MIC_PLUG) - origin, hand)
    reel = pivot("Radio.Reel", collection, seats.MIC_REEL, root)
    cord = pivot("Radio.Cable", collection, seats.MIC_REEL, root)
    vec = Vector(seats.MIC_PLUG) - Vector(seats.MIC_REEL)
    cord["rest_m"] = vec.length
    cord["gltf_axis"] = "Y"
    constraint = cord.constraints.new("DAMPED_TRACK")
    constraint.target = plug
    constraint.track_axis = "TRACK_Z"
    driver = cord.driver_add("scale", 2).driver
    measure = driver.variables.new()
    measure.name = "span"
    measure.type = "LOC_DIFF"
    for target, ref in zip(measure.targets, (plug, reel)):
        target.id = ref
    driver.expression = f"span/{vec.length}"
    assert driver.is_simple_expression
    turn = Vector((0, 0, 1)).rotation_difference(vec).to_matrix().to_4x4()
    mounts["Cab.CordFlex"] = (cord, turn.transposed() @ Matrix.Translation(-Vector(seats.MIC_REEL)))
    return mounts


def attach(mounts, ob, part):
    key = part
    if key.startswith("Cab.Mic") and key not in mounts:
        key = "Cab.Mic"
    if key not in mounts:
        return False
    ob.parent, transform = mounts[key]
    ob.data.transform(transform)
    ob.data.update()
    return True

def prepare_export(mounts):
    """Keep rest transforms invertible while Blender derives glTF local matrices.

    If a parent is at exact zero scale, the exporter also writes zero scale
    on its children. A stowed 40 cm strap is under 0.04 mm in this pose.
    The .blend retains its original zero-scale drivers.
    """
    for group, _ in mounts.values():
        if group.scale.length_squared == 0:
            for curve in group.animation_data.drivers:
                if curve.data_path == "scale":
                    curve.mute = True
            group.scale = (STOWED,) * 3
