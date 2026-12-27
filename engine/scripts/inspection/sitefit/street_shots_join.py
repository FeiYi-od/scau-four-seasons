# SPDX-License-Identifier: MIT
"""Verify the signed Zijing paint change and two sides of the Huashan kerb.

The extra shots re-use two frozen cameras from street_shots.json. Original
rays, images and draw diagnostics stay in the primary report.
"""
import gzip
import json
import math
from hashlib import sha256
from pathlib import Path

import numpy as np
from fixed import Model, read, require

ENGINE = Path(__file__).resolve().parents[3]
BOOK = ENGINE / "src/view/grounds/roadMarkings.json"
SUPPLEMENT = Path(__file__).with_suffix(".json")
WHITE = "taishan-eastapproach.1a1392819d8ecaa7fd37"
PLAN = "b71cf2e0c39d59941cd98aa81a1dac4598973b3cfa2bde2e3b22d74662c16bab"


def model(pack, key, digest):
    doc = read(ENGINE / "content/packs" / f"campus.{pack}.json")
    [origin] = [e["p"] for e in doc["entities"] if e.get("view", {}).get("asset") == key]
    path = doc["models"][key]
    body = (ENGINE / "public" / path).read_bytes()
    return Model(dict(asset=key, path=path, origins=[origin], sha256=digest,
                      bytes=len(body), rawBytes=len(gzip.decompress(body))), ENGINE)


def screen(pose, point):
    """Continuous pixel centre, independent of the device's render size."""
    eye, target = map(np.asarray, pose[2:4])
    axis = target - eye
    axis = axis / np.linalg.norm(axis)
    right = np.cross(axis, [0, 1, 0])
    right /= np.linalg.norm(right)
    q = np.asarray(point) - eye
    focal = 420 / math.tan(math.radians(pose[4]/2))
    return np.array([671.5, 419.5]) + (q @ np.stack([right, np.cross(axis, right)]).T) * focal / (q @ axis)


def weights(face, point):
    return np.linalg.solve(np.vstack((face[:, ::2].T, np.ones(3))), [*point[::2], 1])


def inside(face, point):
    w = weights(face, point)
    return min(w) >= -1e-5 and np.linalg.norm(w @ face - point) < .0001


def ribbon(strip, origin, point):
    # Same diagonal as roadMarkings.ts. No faceIndex is stable on a fitting.
    rows = np.array(strip["rows"]) * 1e-6
    edge = np.stack((rows[:, [0, 1, 2]], rows[:, [0, 3, 4]]), axis=1) + origin
    vertices = edge.reshape(-1, 3)
    return any(inside(vertices[j:j+3], point) for j in range(len(vertices)-2))


def swatch(row, amber):
    r, g, b = row["rgb"]
    if amber:
        require(r > g > b and r-b > .25*r and g-b > .18*g, "missing amber pigment")
    else:
        require(max(r, g, b)-min(r, g, b) < .15*max(r, g, b), "white paint tinted")


def paint(before, after, samples, pose):
    require(sha256(BOOK.read_bytes()).hexdigest() == PLAN, "resurvey changed MARKINGS.md junction")
    book = read(BOOK)
    span = model("zijing", "zijingspan", book["assets"]["zijingspan"])
    east = model("eastapproach", "eastapproach", book["assets"]["eastapproach"])
    names = ("zijing_3_paint", "eastapproach_0_paint")
    [deck, approach] = [next(p for p in m.parts() if p.node["name"] == name)
                        for m, name in zip((span, east), names)]
    patch, join = [next(p for p in book["parts"] if p["node"] == name) for name in names]
    amber, white = patch["families"][0], join["families"][0]
    require(amber["span"] in deck.spans and white["span"] in approach.spans,
            "changed source paint spans")
    old = deck.positions()
    moved = old.copy()
    ids = set(deck.index[1118:1138].ravel())
    for i, x, y, z, u, h, v in patch["moves"]:
        if i in ids:
            require(np.max(abs(deck.local[i]*1e6 - [x, y, z])) <= .501, "stale dash vertex")
            moved[i] = span.origin + np.array([u, h, v]) * 1e-6
            ids.remove(i)
    require(not ids, "incomplete five-dash move")
    prior = before[2]
    first, second = prior["address"], before[3]["address"]
    for source in (first, second):
        require(book["assets"][source["asset"]] == source["sha256"], "changed paint asset")
    face = deck.index[1130]
    require(inside(old[face], prior["point"]) and np.max(abs(screen(pose, prior["point"]) - pose[6][23])) < .001,
            "white anchor not on #1130")
    transferred = weights(old[face], prior["point"]) @ moved[face]
    pixel = screen(pose, transferred)
    require(np.max(abs(pixel - pose[6][12])) <= .5, "wrong transferred pixel")

    def proof(row, owner, source, ordinal=None):
        expected = {**owner, "sourceId": source}
        if ordinal is None:
            del expected["face"]
        else:
            expected["face"] = ordinal
        original = prior if owner is first else before[3]
        require(row["address"] == expected and row["material"] == original["material"]
                and row["entity"] == original["entity"], "changed paint provenance")

    asphalt = next(p for p in span.parts() if p.node["name"] == "zijing_3_mineral")
    road = asphalt.positions()
    for i, floor in enumerate((15936, 15944, 16033, 16085, 16131)):
        # Five groups of four rays: dash, two amber strokes, clear centre.
        dash, north, south, gap = samples[i*4:i*4+4]
        number = 1118 + 4*i
        proof(dash, first, "Paint.White", number)
        require(inside(moved[deck.index[number]], dash["point"]), "misplaced white dash")
        swatch(dash, False)
        for j, stroke in enumerate((north, south)):
            proof(stroke, first, "Paint.Amber")
            require(ribbon(amber["strips"][j], span.origin, stroke["point"]), "wrong amber strip")
            swatch(stroke, True)
        require(gap["material"] == "path.asphalt" and gap["address"] == {**before[0]["address"], "face": floor}
                and inside(road[asphalt.index[floor]], gap["point"])
                and north["point"][2] < gap["point"][2] < south["point"][2] < dash["point"][2]
                and dash["light"] > gap["light"] + 20, "covered median or missing dash")
    for row, strip in zip(samples[20:23], white["strips"], strict=True):
        proof(row, second, WHITE)
        require(ribbon(strip, east.origin, row["point"]), "wrong approach dash")
        swatch(row, False)
    for row in (after[2], samples[23]):
        proof(row, first, "Paint.Amber")
        require(ribbon(amber["strips"][1], span.origin, row["point"]), "wrong paint under old ray")
        swatch(row, True)
    # Signed barycentric transfer, then intersect the integer-centred pixel
    # with the moved plane. Rounding is a screen operation, not a world offset.
    hit = samples[12]["point"]
    require(np.max(abs(screen(pose, hit) - pose[6][12])) < .001, "wrong white ray")
    return {"plan": PLAN, "projection": pixel.tolist(), "transfer": transferred.tolist(),
            "pixelMetres": samples[12]["distance"] * math.tan(math.radians(pose[4]/2)) / 420,
            "white": samples[12], "amber": after[2]}


def normal(face):
    n = np.cross(face[1] - face[0], face[2] - face[0])
    return n / np.linalg.norm(n)


def covers(face, points, pose):
    """Each probe's entire footprint must fall on the nominated triangle."""
    uv = np.stack([screen(pose, p) for p in face])
    return min(np.linalg.solve(np.vstack((uv.T, np.ones(3))), [*p, 1]).min() for p in points) >= 0


def lake(before, after, samples, pose, images):
    # Resolve the two signed meshes independently. Check the *displayed* hits
    # against the GLB as a guard against future grading of these six faces.
    parts = []
    for row in before:
        addr = row["address"]
        src = model("hsroads", addr["asset"], addr["sha256"])
        part = next(p for p in src.parts() if p.node["name"] == addr["node"])
        parts.append(part.positions()[part.index])
    for row, k, face in zip(samples, (0, 0, 1, 1, 1, 1, 1, 0, 0, 1, 1, 0),
                            (9524, 9523, 187, 186, 186, 186, 185, 9513, 9512, 192, 190, 9525), strict=True):
        require(row["material"] == "path.asphalt" and row["address"] == {**before[k]["address"], "face": face}
                and inside(parts[k][face], row["point"]), "changed lake profile")
    left, right = parts[0][9523], parts[1][187]
    flat, slope = parts[1][186], parts[1][185]
    require(np.array_equal(left[[0, 2]], right[[1, 2]]) and normal(left) @ normal(right) > .9999,
            "changed coplanar lake joint")
    require(np.array_equal(flat[[0, 2]], slope[[1, 2]]) and normal(flat)[1] > .999
            and normal(slope)[1] < .98, "missing signed kerb slope")
    # Measure the actual light fall across the crease, one quarter of the
    # way back from the end, outside both old sample windows. Only subtract
    # that achromatic step. A tint change or lost texture must still fail.
    crease = np.rint(screen(pose, .25*flat[0]+.75*flat[2])).astype(int)
    offsets = [crease + [u, 0] for u in (-12, 12)]
    edge = [pose[6][1], pose[6][2]]

    def measure(img, pair, faces):
        height, width = img.shape[:2]
        r = round(4*height/840)

        def patch(p, face):
            x, y = np.rint((np.asarray(p)+.5-[672, 420])*height/840+[width/2-.5, height/2-.5]).astype(int)
            corners = np.array([[x+i, y+j] for i in (-r, r) for j in (-r, r)])
            uv = (corners + .5 - [width/2, height/2])*840/height + [671.5, 419.5]
            require(covers(face, uv, pose), "lake sampling across another triangle")
            return np.median(img[y-r:y+r+1, x-r:x+r+1], axis=(0, 1))

        return patch(pair[0], faces[0]) - patch(pair[1], faces[1])

    result = {"crease": crease.tolist(), "normalY": [normal(p)[1] for p in (left, right, flat, slope)]}
    for key, rows, img in zip(("before", "after"), (before, after), images):
        step = float(measure(img, offsets, [flat, slope]) @ [.2126, .7152, .0722])
        delta = np.subtract(rows[0]["rgb"], rows[1]["rgb"]) - step
        result[key] = {"step": step, "adjusted": float(np.sqrt(np.mean(delta**2))),
                       "edge": float(np.sqrt(np.mean(measure(img, edge, [left, right])**2)))}
    return result
