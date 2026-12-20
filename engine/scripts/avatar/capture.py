# SPDX-License-Identifier: MIT
"""Convert CMU ASF/AMC into periodic, length-independent motion measurements.

Use a private input directory. A regular build never needs Python or network
access. The source clips have their own terms, see docs/motion-capture.md.
"""
import argparse
from hashlib import sha256
from pathlib import Path
import re
from subprocess import check_output

import numpy as np
from scipy.spatial.transform import Rotation

ROOT = Path(__file__).resolve().parents[2]

# Zero-based contact landmarks at 120 Hz. Each interval is one full stride.
# The fast run starts at a right contact. Relaxed stand uses a still interval.
TAKES = {
    "rest": ("136_25", [65, 170], 0),
    "walk": ("16_21", [36, 152, 269], 0),
    "jog": ("16_35", [3, 99], 0),
    "run": ("16_45", [10, 96], .5),
    "back": ("141_31", [407, 470, 533], 0),
    "side": ("141_33", [243, 316, 390], 0),
    "low": ("136_09", [429, 590, 738, 891], 0),
    "lowBack": ("136_11", [349, 532, 717, 881], 0),
    "cross": ("141_32", [565, 640, 711], 0),
    "slowBack": ("136_25", [366, 574, 784, 977], 0),
}
DIGESTS = {
    "16.asf": "2323f876564610f84bfbec9b90b8ebffb57515673b7f4a45b0fb0849af465bdb",
    "16_21.amc": "351283886a5fcc555f187068955472b284f00c51df44d612a1a21da271f1ad92",
    "16_35.amc": "28e83b8ee8ff46e15cb7d41d5e77faaefe3e06cf165f05fb18dd348457bdf387",
    "16_45.amc": "072d63ac1df9e0a849b9ae1d4b1ad6607433849dad14f08f993c12bfc25ac2cf",
    "136.asf": "48eb3f19477086e28495d841c604157b354fc76be054fa662ff10843ac698427",
    "136_09.amc": "2d42440a0cd5abe84a5e4728073425ecfab53787928134536e6e8da84207e79c",
    "136_11.amc": "d38b291e78c0a4b7ad23eb0b7a157e3de06cab60eb1ab4c65d169238752d0828",
    "136_25.amc": "081917e7e8bf01cc3c9893cbfd82f15c9cb386321e10e7464d09c7cf76f2fe3f",
    "141.asf": "e32993b8079c0914ed4d865ad53f7b9646398808855233e6f650d4f4417df2bb",
    "141_31.amc": "a9ca1f5df8dfdb8eafc8e5ab0642aae3ecee25c649504a1f6424eb134312667e",
    "141_32.amc": "be1c81369554d7d232a9c7e730225c8fd7b4b73e40965cf82e4c4d6c9e3fdd87",
    "141_33.amc": "e008a287501a30a377e3f99fa748bc45494b9e420e3a9881d3e6e73f97de7071",
}
# Separate references for changes of direction. These non-periodic takes
# are only required when measuring turns and never enter the cyclic fit.
TURNS = {
    "16_17.amc": "a59f9c90eb2af8197c6390edddbcf761bbec1cf03b6907128212102fe2123a2c",
    "16_18.amc": "ada52b0763c59fb5f315f6dde672da0e56f8721df18859c21fa6b7e9fbba2540",
    "16_19.amc": "691d578a676bf9e091dac59001a6cb78daa7141ad5639f943c684dee7f4e64e6",
    "16_20.amc": "6c04d5c4e41cfbbc2cbd09af953de10922881037d48e83211dfa11cdb652896c",
    "16_27.amc": "2b4a3a04722e47ad4a95ec43cbf35df2fcd372ba8ba54429cc8908191bcec129",
    "16_28.amc": "340f35c866eacd9e47e00be521a52eb417db5e929d3039f7b0d82c48f7a5b703",
    "16_29.amc": "dff46c9787eb0ae8b079e15ce85533f240eec72935082b647d4b1f771b920939",
    "16_30.amc": "ac7f2a63171ccc55eb0cdaa8deef94aa87c7ee37d630757e36e2dcfa6d2dcc58",
    "16_41.amc": "9668934d40c782c803857d2501f1cbdd7987ce3ae5f62eac9a3bc784ca459511",
    "16_42.amc": "4ecd57577fe8b2f2f0dd0f0406feaf113be6b439895c9761a1a5caed8fd68cd5",
    "16_43.amc": "579c9a2f678c7ab85fc0372d084e5d55d80f8e71473584f4510c7f22490a675a",
    "16_44.amc": "a368cec25c3670d4b0e0f2f8e62dc7a5e82c8df3d000211192e1c25db23e8eed",
    "16_51.amc": "87d43d1090593dcd02490f2681e4ed57a0b0dee5bae9dee21d36980cc6982546",
    "16_52.amc": "3e4a2f48019847e782f0e7837e8f396801ebbdb37d0f1a1daf9a82128f7cf3e1",
    "16_53.amc": "deaa9b50dbd7da1392f91c3eebfb6e62808e0baec48f02ea8e6477386a6a462e",
    "16_54.amc": "2313f8ff93fda43d4d7d75ef904d49d38637fe16c902b7a0acd747f852567309",
}


def source(folder, download, digests=DIGESTS):
    for name, digest in digests.items():
        file = folder / name
        if not file.exists() and download:
            subject = name.split(".")[0].split("_")[0]
            url = f"https://mocap.cs.cmu.edu/subjects/{subject}/{name}"
            data = check_output(["curl", "--proto", "=https", "--fail", "--silent",
                                 "--show-error", "--max-time", "45", "--retry", "2", url])
            if sha256(data).hexdigest() != digest:
                raise ValueError(f"Changed source at {url}")
            folder.mkdir(exist_ok=True, parents=True)
            with file.open("xb") as stream:
                stream.write(data)
        if sha256(file.read_bytes()).hexdigest() != digest:
            raise ValueError(f"Unrecognized input {file}")


def rotation(xyz):
    return Rotation.from_euler("xyz", xyz, degrees=True).as_matrix()


def decode(folder, tag):
    text = (folder / (tag.split("_")[0] + ".asf")).read_text()
    scale = .0254 / float(re.search(r"length\s+([.\d]+)", text)[1])
    skeleton, hierarchy = text.split(":hierarchy")
    bones = {}
    for block in re.findall(r"\bbegin\b(.*?)\bend\b", skeleton, re.S):
        bone = {row[0]: row[1:] for line in block.splitlines() if (row := line.split())}
        bones[bone["name"][0]] = bone
    channels = {}
    for line in (folder / (tag + ".amc")).read_text().splitlines():
        if line and line[0].isalpha():
            key, *values = line.split()
            channels.setdefault(key, []).append([float(v) for v in values])
    root = np.array(channels["root"])
    xyz = {"root": root[:, :3] * scale}
    world = {"root": rotation(root[:, 3:])}
    for line in hierarchy.splitlines():
        fields = line.split()
        if len(fields) < 2:
            continue
        parent, *children = fields
        for child in children:
            bone = bones[child]
            axis = rotation(np.array(bone["axis"][:3], dtype=float))
            angles = np.zeros((len(root), 3))
            for i, dof in enumerate(bone.get("dof", [])):
                angles[:, "xyz".index(dof[1])] = np.array(channels[child])[:, i]
            world[child] = world[parent] @ axis @ rotation(angles) @ axis.T
            vector = np.array(bone["direction"], dtype=float) * float(bone["length"][0]) * scale
            xyz[child] = xyz[parent] + world[child] @ vector
    # Subject faces +Z at ASF rest. The shape of the subject's head bone
    # is not the direction of the face, so retain the marker frame itself.
    xyz["look"] = world["head"] @ np.array([0., 0., 1.])
    xyz["temple"] = world["head"] @ np.array([-1., 0., 0.])
    # The target has one lumbar link below the chest and one cervical
    # link. Bone endpoints determine tilt but not rotation about the link.
    for name in ("lowerback", "upperback", "lowerneck", "upperneck"):
        xyz[name + "Right"] = world[name] @ np.array([-1., 0., 0.])
    return xyz


def measures(p, span, sign):
    # Use the clip's mean pelvis heading, not its direction of travel.
    # In this frame a backwards or sideways step stays backwards or sideways.
    shoulder = p["rclavicle"] - p["lclavicle"]
    pelvis = p["rhipjoint"] - p["lhipjoint"]
    up = np.array([0., 1., 0.])

    def unit(v):
        return v / np.linalg.norm(v, axis=-1, keepdims=True)

    def horizontal(v):
        return unit(v * np.array([1, 0, 1]))

    def dot(v, axis):
        return np.sum(v * axis, axis=1)

    east = horizontal(np.mean(pelvis[span], axis=0))
    south = np.cross(east, up)
    right = horizontal(shoulder)
    behind = np.cross(right, up)

    def yaw(v):
        return -sign * np.arctan2(-dot(v, south), dot(v, east))

    def pitch(direction):
        return np.arctan2(dot(direction, behind), -direction[:, 1])

    def outward(direction):
        return np.arcsin(sign * dot(unit(direction), right))

    def segment(direction, lateral):
        x = horizontal(lateral)
        z = np.cross(x, up)
        # Invert YXZ for a vertical link. Body yaw is measured against
        # the clip's mean pelvis. Remove yaw before extracting tilt.
        roll = sign * np.arcsin(np.clip(dot(unit(direction), x), -1, 1))
        tip = np.arctan2(dot(direction, z), direction[:, 1])
        return yaw(x), roll, tip

    lumbar = segment(p["upperback"] - p["root"], p["lowerbackRight"] + p["upperbackRight"])
    neck = segment(p["upperneck"] - p["thorax"], p["lowerneckRight"] + p["upperneckRight"])
    pelvic_roll = -sign * np.arcsin(unit(pelvis)[:, 1])
    side = "l" if sign < 0 else "r"
    upper = p[side + "humerus"] - p[side + "clavicle"]
    forearm = p[side + "wrist"] - p[side + "humerus"]
    hand = p[side + "hand"] - p[side + "wrist"]
    turn = -sign * np.arctan2(-dot(p["look"], east), -dot(p["look"], south))
    roll = -sign * np.arctan2(dot(p["temple"], up), np.cross(p["temple"], p["look"])[:, 1])
    wrist = pitch(hand) - pitch(forearm)
    return np.stack((pitch(upper), pitch(forearm), outward(upper), outward(forearm),
                     -pitch(p["root"] - p["thorax"]), yaw(shoulder),
                     -sign * np.arcsin(unit(shoulder)[:, 1]), yaw(pelvis),
                     turn, np.arcsin(p["look"][:, 1]), roll,
                     np.arctan2(np.sin(wrist), np.cos(wrist)), outward(hand) - outward(forearm),
                     pelvic_roll, *lumbar, *neck), axis=1)


def fit(folder, tag, keys, offset):
    p = decode(folder, tag)
    span = slice(keys[0], keys[-1])
    phase = np.interp(np.arange(len(p["root"])), keys, np.arange(len(keys))) + offset
    # Mirror the right limb and advance by half a stride. A periodic fit
    # removes the clip seam and lets the simulation own both contact times.
    t = np.concatenate([phase[span], phase[span] + .5]) * 2 * np.pi
    samples = np.concatenate([measures(p, span, s)[span] for s in [-1, 1]])
    design = np.stack([np.ones_like(t), np.cos(t), np.sin(t), np.cos(2*t),
                       np.sin(2*t), np.cos(3*t), np.sin(3*t)], axis=1)
    coefficients = np.linalg.lstsq(design, samples, rcond=None)[0]
    return np.rint(coefficients.T * 1000).astype(int)


def legs(folder):
    """Measure the knee and shoe in the same paired stride as the torso."""
    rows = ["// Generated by scripts/avatar/capture.py --legs. See docs/motion-capture.md.",
            "// CMU Graphics Lab Motion Capture Database, https://mocap.cs.cmu.edu/",
            "// Knee flexion, foot pitch (mrad), fore-aft reach (thousandths of leg length).",
            "// DC, then cosine/sine pairs for five harmonics at left contact.",
            "export const legs={"]
    for name in ("walk", "jog", "run", "slowBack", "back", "cross"):
        tag, keys, offset = TAKES[name]
        p = decode(folder, tag)
        span = slice(keys[0], keys[-1])
        phase = np.interp(np.arange(keys[0], keys[-1]), keys, np.arange(len(keys))) + offset
        paired = np.concatenate((phase, phase + .5)) % 1
        axis = np.mean((p["rhipjoint"] - p["lhipjoint"])[span], axis=0)
        forward = np.cross([0., 1., 0.], axis)
        forward /= np.linalg.norm(forward)

        def joint(key):
            return np.concatenate([p[side + key][span] for side in "lr"])

        hip, knee, ankle, foot = map(joint, ("hipjoint", "femur", "tibia", "foot"))
        thigh, shin, shoe = knee - hip, ankle - knee, foot - ankle
        upper, lower = np.linalg.norm(thigh, axis=1), np.linalg.norm(shin, axis=1)
        bend = np.arccos(np.clip(np.sum(thigh * shin, axis=1) / (upper * lower), -1, 1))
        # An ASF foot points into the foot, not parallel to a shoe sole.
        # Remove this bias using the lowest ankle in early to mid support.
        pitch = np.arctan2(shoe[:, 1], shoe @ forward)
        plant = (paired > .06) & (paired < .31)
        pitch -= np.median(pitch[plant & (ankle[:, 1] <= np.quantile(ankle[plant, 1], .55))])
        reach = ((ankle - hip) @ forward) / (upper + lower)
        t = paired * 2 * np.pi
        design = np.stack([np.ones_like(t)] + [f(n*t) for n in range(1, 6) for f in (np.cos, np.sin)], axis=1)
        values = np.stack((bend, pitch, reach), axis=1)
        coeff = np.rint(np.linalg.lstsq(design, values, rcond=None)[0].T * 1000).astype(int)
        rows.append(f"  {name}:[ // {tag}")
        rows.extend("    [" + ",".join(map(str, channel)) + "]," for channel in coeff)
        rows.append("  ],")
    return "\n".join(rows + ["} as const", ""])


def report(folder):
    """Report joint bounds and first-harmonic yaw. No clips are written out."""
    def bend(a, b, c):
        u, v = b - a, c - b
        dot = np.sum(u * v, axis=1) / (np.linalg.norm(u, axis=1) * np.linalg.norm(v, axis=1))
        return np.degrees(np.arccos(np.clip(dot, -1, 1)))

    print("take    m/s  ankle reach cm    lift cm  knee touch/peak deg  elbow deg")
    for name in ("walk", "jog", "run", "slowBack", "back", "cross", "side"):
        tag, keys, offset = TAKES[name]
        p = decode(folder, tag)
        span = slice(keys[0], keys[-1])
        phase = np.interp(np.arange(keys[0], keys[-1]), keys, np.arange(len(keys))) + offset
        planted = (np.concatenate((phase, phase + .5)) + .5) % 1 - .5
        axis = np.mean((p["rhipjoint"] - p["lhipjoint"])[span], axis=0)
        forward = np.cross([0., 1., 0.], axis)
        forward /= np.linalg.norm(forward)
        velocity = (p["root"][keys[-1]] - p["root"][keys[0]]) * 120 / len(phase)

        def joint(key):
            return np.concatenate([p[side + key][span] for side in "lr"])

        hip, ankle = joint("hipjoint"), joint("tibia")
        reach = (ankle - hip) @ forward * 100
        lift = max(np.ptp(side[:, 1]) for side in np.split(ankle, 2)) * 100
        knee = bend(hip, joint("femur"), ankle)
        elbow = bend(joint("clavicle"), joint("humerus"), joint("wrist"))
        contact = knee[np.abs(planted) <= .026].mean()
        print(f"{tag} {np.linalg.norm(velocity[[0, 2]]):5.2f}  {reach.min():6.1f}..{reach.max():4.1f}"
              f"    {lift:6.1f}    {contact:6.1f} / {knee.max():5.1f}     {elbow.min():5.1f}..{elbow.max():5.1f}")

    print("\nFirst-harmonic yaw by segment, degrees of amplitude @ phase angle")
    print("take        hip     lumbar      chest       neck       head")
    for name in ("walk", "jog", "run", "slowBack", "back", "cross", "side"):
        tag, keys, offset = TAKES[name]
        curves = fit(folder, tag, keys, offset)

        def polar(channel):
            c, s = curves[channel, 1:3]
            return f"{np.degrees(np.hypot(c, s) * .001):4.1f}@{np.degrees(np.arctan2(s, c)):4.0f}"

        print(f"{tag} ", "  ".join(polar(k) for k in (7, 14, 5, 17, 8)))

    # Consecutive trailing-ankle arrivals beside the leading ankle, first
    # out and then back. Keep both arms on their original sides here.
    p = decode(folder, "141_33")
    print("\n141_33   frames  lead  lead shoulder deg  lead wrist mm")
    for keys in ([224, 299, 372], [599, 672, 742, 813]):
        for i, j in zip(keys, keys[1:]):
            axis = (p["rhipjoint"] - p["lhipjoint"])[i:j].mean(axis=0)
            axis[1] = 0
            direction = np.sign((p["root"][j] - p["root"][i]) @ axis)
            shoulders = direction * (p["rclavicle"] - p["lclavicle"])[i:j]
            slope = np.arcsin(shoulders[:, 1] / np.linalg.norm(shoulders, axis=1))
            height = direction * (p["rwrist"] - p["lwrist"])[i:j, 1]
            print(f"       {i:3d}..{j:3d}    {'R' if direction > 0 else 'L'}"
                  f"        {np.degrees(slope.mean()):5.2f}              {height.mean()*1000:3.0f}")


def turns(folder):
    """Measure the central two thirds of a second around a 45-degree turn."""
    from scipy.ndimage import gaussian_filter1d

    print("take     m/s   lean in degrees, p05 / p50 / p95")
    for name in TURNS:
        tag = name.split(".")[0]
        p = decode(folder, tag)
        velocity = np.gradient(gaussian_filter1d(p["root"], 11, axis=0), axis=0) * 120
        heading = np.unwrap(np.arctan2(-velocity[:, 0], -velocity[:, 2]))
        change = gaussian_filter1d(heading - heading[:20].mean(), 3)
        side = np.sign(change[-1])
        mid = np.flatnonzero(side * change >= np.pi/4)[0]
        span = slice(max(0, mid-40), mid+40)
        right = p["rhipjoint"] - p["lhipjoint"]
        right[:, 1] = 0
        right /= np.linalg.norm(right, axis=1, keepdims=True)
        axis = p["thorax"] - p["root"]
        lean = -side * np.degrees(np.arctan2(np.sum(axis * right, axis=1), axis[:, 1]))
        low, median, high = np.percentile(lean[span], [5, 50, 95])
        speed = np.linalg.norm(velocity[mid, [0, 2]])
        print(f"{tag}   {speed:4.2f}    {low:5.1f} / {median:5.1f} / {high:5.1f}")


def main():
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("--source", type=Path, default=ROOT/"local/cmu")
    args.add_argument("--output", type=Path, help="write alternate coefficients to this path")
    args.add_argument("--download", action="store_true")
    reports = args.add_mutually_exclusive_group()
    reports.add_argument("--report", action="store_true", help="print joint bounds without updating curves")
    reports.add_argument("--turns", action="store_true", help="measure cornering without updating curves")
    reports.add_argument("--legs", action="store_true", help="write leg curves instead of upper body curves")
    opts = args.parse_args()
    if opts.turns:
        source(opts.source, opts.download, {"16.asf": DIGESTS["16.asf"], **TURNS})
        turns(opts.source)
        return
    source(opts.source, opts.download)
    if opts.report:
        report(opts.source)
        return
    if opts.legs:
        output = opts.output or ROOT/"src/view/avatar/legCapture.ts"
        output.write_text(legs(opts.source), encoding="utf-8")
        return
    rows = ["// Generated by scripts/avatar/capture.py. See docs/motion-capture.md.",
            "// CMU Graphics Lab Motion Capture Database, https://mocap.cs.cmu.edu/",
            "// Upper/forearm pitch, lateral angles, spine pitch, chest yaw/roll, pelvis yaw.",
            "// Head yaw/pitch/roll and wrist pitch/deviation relative to the forearm.",
            "// Pelvic roll, lumbar and cervical yaw/roll/pitch.",
            "// Milliradians. DC followed by the cosine and sine of each harmonic.",
            "export const clips=["]
    for name, (tag, keys, offset) in TAKES.items():
        a = fit(opts.source, tag, keys, offset)
        # Preserve the timing of the head, wrist and spine. Performer-specific
        # posture and the recording's gaze target must not bias the controls.
        a[8:, 0] = 0
        if name == "rest":
            a[:, 1:] = 0
        rows.append(f"  [ // {name} · {tag}")
        rows.extend("    " + ",".join(map(str, curve)) + "," for curve in a)
        rows.append("  ],")
    rows += ["]", ""]
    output = opts.output or ROOT/"src/view/avatar/capture.ts"
    output.write_text("\n".join(rows), encoding="utf-8")


if __name__ == "__main__":
    main()
