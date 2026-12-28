# SPDX-License-Identifier: GPL-3.0-only
"""YS-008 only. Run after node transforms, before placement, filtering or quantization.

The caller checks SOURCE_SHA256 before dispatching by zero-based glTF node and
primitive. Each edit also checks ordered float32 XYZ corners. Both render and
contact use the same returned triangles. Normals must be rebuilt from winding.
"""
import hashlib
import numpy as np

SOURCE_SHA256 = '5f404e266244b1fcc0b54e8e38e455f1f6108fde1b3387f4ee480df62de71dbe'
_SIGNED = {
    (4, 3): 'ee68e5b5819cea2c564b436ca0d94d849e9d4004b884cba98982d08972ef2eb1',
    (7, 0): 'c54a519df549b190cd237d60d8a25ceae6adbed081e3409f6212d203494f7e40',
    (7, 1): 'ea348187450e71ab4bce843223dcfeb18deaec60b520c68001c796da755ab310',
    (7, 2): '279c17f4b59c53fd8a0b2520d4e79832fe60419f70d69d1b831b537adeecc4ce',
    (7, 4): 'e0c12563167b360c2d16212f391b89f500f74833c351066da042aa6aad9b6207',
    (7, 5): '4ae98245e85886fbbc248afe27367330c4d1329d3d87e69b631a4373caf92396',
    (12, 0): '95a211d2f8a872d187df07b0020a17c48faecbdb0f13e45f54220dd283cd4c4a',
    (12, 1): '443942495a7cb75eadfa30974d509fe604f007a94b2f6be15f78d8bb035ed8ef',
}


def _slab(t, floor):
    # Reuse original upper corners 3*face + corner, with the same diagonals as
    # the valid lower side: (7,0) 30:43, (7,3) 14:27, 0:10 and 10:14.
    # Already matching faces stay byte-identical. Flipping the few inverted
    # normals alone would still fill the concave notches twice.
    vertices = t.reshape(-1, 3).copy()
    t[[0, 1, 3, 6, 9, 10, 11, 12]] = vertices[
        [[3, 31, 28], [14, 28, 5], [3, 28, 10], [28, 14, 10],
         [2, 31, 3], [28, 31, 1], [31, 0, 30], [0, 31, 2]]]
    if floor:
        t[[13, 14, 15, 22]] = vertices[
            [[46, 47, 43], [40, 43, 39], [39, 43, 47], [46, 43, 41]]]
        t[35:39] = vertices[
            [[109, 115, 105], [115, 109, 112], [112, 109, 107], [107, 109, 106]]]


def _feet(t):
    # Both feet sit fully inside the same corrected 1F triangle. Cut only the
    # two 3.20 x 0.58 m footprints so each tread side meets exactly one floor
    # edge. The original lower slab and the through-corridor remain intact.
    v = [*t[3]]
    for x, w in ((23.47, 26.67), (-26.67, -23.47)):
        v.extend((u, .656, z) for u, z in (
            (x, -.78), (x, -.49), (x, -.20), (w, -.20), (w, -.49), (w, -.78)))
    return np.asarray(v, dtype='<f4').astype(t.dtype)[
        [[1, 3, 8], [14, 3, 1], [1, 2, 9], [10, 9, 2], [0, 1, 8],
         [3, 14, 4], [1, 9, 14], [11, 10, 2], [0, 8, 7], [13, 4, 14],
         [12, 11, 2], [0, 7, 6], [4, 13, 5], [12, 2, 0], [0, 6, 5],
         [5, 13, 12], [12, 0, 5]]]


def _flights(t, keep):
    # The 12th piece is a landing at the previous tread height. Snap the
    # sub-micron Blender box rounding at each joint to the preceding piece,
    # trim both hidden end caps and retain the real top and underside risers.
    for start in (0, 372):
        run = t[start:start + 300].reshape(25, 12, 3, 3)
        for i, box in enumerate(run):
            if i == 12:
                box[box[:, :, 1] > 2.8, 1] = run[11, 10, 0, 1]
            if i < 2:
                # Seat both feet in the original slab. No horizontal double skin.
                keep[start + 12*i + 8:start + 12*i + 10] = False
            if i:
                prev = run[i - 1]
                box[box[:, :, 2] == box[:, :, 2].max(), 2] = prev[2, 0, 2]
                front = box[6:8]
                front[front[:, :, 1] == front[:, :, 1].min(), 1] = prev[10, 0, 1]
                back = prev[2:4]
                back[back[:, :, 1] == back[:, :, 1].max(), 1] = box[8, 0, 1]
                if i == 1:
                    keep[start + 2:start + 4] = False
                if i == 12:
                    keep[start + 150:start + 152] = False
        # 0.64 m of daylight between each top step and the 2F slab.
        end = run[-1]
        end[end[:, :, 2] < -8.95, 2] = np.float32(-9.6)
        cap = end[2:4]
        cap[cap[:, :, 1] > 5, 1] = np.float32(4.726)


def _returns(t, spans):
    # Split the existing south-facing edge; retain only exposed intervals.
    face = t[:2]
    result = []
    for lo, hi, top in spans:
        trim = face.copy()
        trim[:, :, 0] = np.where(face[:, :, 0] < 0, lo, hi)
        if top is not None:
            trim[face[:, :, 1] > 5, 1] = top
        result.append(trim)
    return np.stack(result).astype('<f4').astype(t.dtype).reshape(-1, 3, 3)


def repair_with_source(node: int, primitive: int, triangles: np.ndarray):
    """Return (XYZ, int32 source face per output row). Preserve caller inputs.

    For retriangulated upper patches the row indicates the replaced source
    slot. Recompute geometric normals. For UVs use repair_uv, not a bare gather.
    """
    key = (node, primitive)
    src = np.arange(len(triangles), dtype=np.int32)
    if key not in _SIGNED:
        return triangles, src
    if triangles.ndim != 3 or triangles.shape[1:] != (3, 3) or triangles.dtype.kind != 'f':
        raise ValueError('YS-008 needs raw glTF XYZ faces')
    digest = hashlib.sha256(np.asarray(triangles, dtype='<f4').tobytes()).hexdigest()
    if digest != _SIGNED[key]:
        raise ValueError(f'YS-008 changed source at {key}: {digest}')
    t = triangles.copy(order='C')
    keep = np.ones(len(t), dtype=bool)
    if node == 4:
        _flights(t, keep)
    elif node == 12:
        # Only the porch and supporting plinth. Leave all collars, piers,
        # joints and granite approach steps as authored.
        box = t[:12]
        box[box[:, :, 2] < 0, 2] = 0
        box[(box[:, :, 1] > .59) & (box[:, :, 1] < .60), 1] = np.float32(.596)
        box[box[:, :, 1] > .65, 1] = np.float32(.656)
        keep[2:4] = False
        keep[8:10] = primitive == 0
        keep[10:12] = primitive == 1
    elif primitive in (0, 4):
        # Non-overlapping returns at the z=0 porch and roof junction.
        strips = _returns(t, [(-64.411, -30.84, None), (30.84, 64.411, None)])
        return np.concatenate((strips, t[2:])), np.concatenate((src[:2], src))
    elif primitive == 1:
        _slab(t, True)
        # West wing has a 3 mm real overhang. Preserve it and the 20 mm
        # ceiling drop at centre, including the open sides of both stairs.
        west = t[23:35]
        west[west[:, :, 1] < 5, 1] = np.float32(4.726)
        west[west[:, :, 0] > -31, 0] = np.float32(-30.24)
        t[25:27, :, 0] = np.minimum(t[25:27, :, 0], np.float32(-64.407))
        keep[[41, 42, 55, 56, 63, 64]] = False
        for edge in (39, 43):
            t[edge:edge+2, :, 2] = np.minimum(t[edge:edge+2, :, 2], t[53, 0, 2])
        feet = _feet(t)
        t[3] = feet[0]
        return (np.concatenate((t[keep], feet[1:])),
                np.concatenate((src[keep], np.repeat(src[3:4], len(feet)-1))))
    elif primitive == 2:
        # Mate the 2F rear slab to both flights and the two side bays.
        strips = _returns(t, [(-30.24, -26.67, None), (-23.47, -21.9, None),
                              (-21.9, 21.9, np.float32(4.746)),
                              (21.9, 23.47, None), (26.67, 30.24, None)])
        keep[:2] = False
        keep[32:34] = False
        return np.concatenate((strips, t[keep])), np.concatenate((np.tile(src[:2], 5), src[keep]))
    elif primitive == 5:
        _slab(t, False)
        cap = t[13:25]
        cap[cap[:, :, 2] < 0, 2] = 0
        cap[cap[:, :, 1] < 9.1, 1] = np.float32(9.056)
        keep[15:17] = False
    return t[keep], src[keep]


def repair(node: int, primitive: int, triangles: np.ndarray) -> np.ndarray:
    """No-op for every other primitive of this asset."""
    if (node, primitive) not in _SIGNED:
        return triangles
    return repair_with_source(node, primitive, triangles)[0]


def repair_uv(original, uv, repaired, source):
    """Apply the source glTF TEXCOORD_0 chart only to changed corners.

    Inputs have shapes (N,3,3), (N,3,2), (M,3,3), (M,). Call before placing
    the building. This asset contains no COLOR_0 and no image textures.
    """
    base = original[source]
    out = uv[source].copy()
    changed = np.any(base != repaired, axis=(1, 2))
    if changed.any():
        a = base[changed].astype(np.float64)
        b = repaired[changed].astype(np.float64)
        n = np.cross(a[:, 1]-a[:, 0], a[:, 2]-a[:, 0])
        axis = np.argmax(np.abs(n), axis=1)[:, None]

        def chart(v):
            x, y, z = np.moveaxis(v, -1, 0)
            return np.stack((np.where(axis == 0, -z, x)*.5,
                             1 + np.where(axis == 1, z, -y)*.5), axis=-1)

        if not np.allclose(chart(a), out[changed], rtol=0., atol=4e-6):
            raise ValueError('YS-008 changed TEXCOORD_0')
        out[changed] = np.where(np.any(a != b, axis=-1, keepdims=True),
                                chart(b), out[changed])
    return out
