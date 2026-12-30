# SPDX-License-Identifier: MIT
"""Batch compatible surfaces and preserve Blender node and primitive lineage."""
from collections import defaultdict
from copy import deepcopy
from io import BytesIO
import re

import numpy as np
from PIL import Image

from inspection.districts.registry import classify
from inspection.exteriors.mesh import Exterior
from .source import digest, pose, require


def procedural_colours(spec, materials):
    """Resolve author-reviewed linear colours for unbaked Blender nodes only."""
    card = spec.get("proceduralColours")
    if card is None:
        return {}
    require(card["blend"] == spec["blend"]["sha256"] and card["glb"] == spec["glb"]["sha256"],
            "Resample procedural colours after changing a source")
    palette = card["linearRGB"]
    require(isinstance(palette, dict) and palette, "Missing procedural palette")
    result = {}
    for i, material in enumerate(materials):
        key = material.get("name")
        if key not in palette:
            continue
        rgb = palette[key]
        require(isinstance(rgb, list) and len(rgb) == 3 and
                all(type(v) in (int, float) and 0 <= v <= 1 for v in rgb), "Invalid linear RGB")
        require(not {"baseColorFactor", "baseColorTexture"}.intersection(material["pbrMetallicRoughness"]),
                "Authored base colour already exists: "+key)
        result[i] = rgb
    require(len(result) == len(palette) and {materials[i]["name"] for i in result} == set(palette),
            "Ambiguous or missing material in procedural palette")
    return result


def role_for(name):
    for label, pattern in (
        ("stair", "steps?|stair|flight|tread|ramp"),
        ("entry", "door|portal|entrance|portico|lobby"),
        ("sign", "sign|plaque|notice|letter|emblem|glyph"),
        ("roof", "roof|parapet|eaves?|canopy|awning|coping"),
        ("appliance", "condition|_ac_|equipment"),
        ("window", "glass|window|glaz|louver"),
        ("plant", "planter|plant|leaf|shrub|hedge|soil|tree"),
        ("floor", "floor|plaza|paver|apron|deck|pavement|walk"),
        ("rail", "rail|fence|guard"),
        ("column", "pillar|column|colonnade"),
        ("wall", "wall|shell|facade|plinth|skirt|structure"),
    ):
        if re.search(pattern, name, re.I):
            return label
    return classify(name)


def encode_image(data, channel, height=False, limit=512):
    """Retain colour space, including linear roughness, normal and alpha data."""
    with Image.open(BytesIO(data)) as src:
        require(0 < src.width*src.height <= 4096**2, "Embedded texture exceeds the tile budget")
        alpha = "A" in src.getbands() or "transparency" in src.info
        im = src.convert("RGBA" if alpha else "RGB")
        if alpha and im.getchannel("A").getextrema() == (255, 255):
            im = im.convert("RGB")
        if all(a == b for a, b in im.getextrema()):
            im = im.crop((0, 0, 1, 1))
        im.thumbnail((limit, limit), Image.Resampling.LANCZOS)
    if height:
        rgb = np.asarray(im)
        require(channel == "normalTexture" and np.all(rgb[:, :, :3] == rgb[:, :, :1]),
                "Only an explicitly attributed height field can become a normal map")
        a = rgb[:, :, 0].astype(float)/255
        dx = np.roll(a, -1, 1)-np.roll(a, 1, 1)
        dy = np.roll(a, -1, 0)-np.roll(a, 1, 0)
        n = np.stack((-dx, dy, np.ones_like(a)), axis=2)
        n /= np.linalg.norm(n, axis=2)[:, :, None]
        im = Image.fromarray(np.rint((n+1)*127.5).astype("u1"))
    dest = BytesIO()
    if channel == "baseColorTexture" and im.mode == "RGB" and max(im.size) > 64:
        im.save(dest, "JPEG", quality=92, subsampling=0, optimize=True)
        return dest.getvalue(), "image/jpeg"
    im.save(dest, "PNG", optimize=True)
    return dest.getvalue(), "image/png"


class Building(Exterior):
    def __init__(self, spec, source):
        org, rot = pose(spec)
        super().__init__(spec["asset"], spec["site"], org, rot.T, spec["credit"])
        self.spec = spec
        self.source = source
        self.colours = procedural_colours(spec, source.gl["materials"])
        self.images = {}
        self.queue = defaultdict(list)
        self.ref = spec["glb"]["path"]
        self.gl["asset"]["generator"] = "Wushan | Building assembly"
        self.gl["asset"]["extras"] = {"site": spec["id"], "source": spec["glb"]["sha256"]}

    def texture(self, slot, kind):
        data = self.source.gl
        tex = data["textures"][slot["index"]]
        sampler = {}
        if "sampler" in tex:
            samp = data["samplers"][tex["sampler"]]
            require(all(samp.get(k, 10497) in (10497, 33071, 33648) for k in ("wrapS", "wrapT"))
                    and samp.get("magFilter", 9729) in (9728, 9729)
                    and samp.get("minFilter", 9987) in (9728, 9729, 9984, 9985, 9986, 9987),
                    "Invalid texture sampler")
            samplers = self.gl.setdefault("samplers", [])
            if samp not in samplers:
                samplers.append(samp)
            sampler["sampler"] = samplers.index(samp)
        i = tex["source"]
        ref = self.spec.get("heightMaps", {}).get(str(i))
        key = (i, kind, tex.get("sampler"))
        if key not in self.images:
            raw = self.source.image(i)
            require(not ref or digest(raw) == ref, "Height map changed")
            limit = self.spec.get("tileLimit", {}).get(str(i), 512)
            buf, mime = encode_image(raw, kind, ref, limit)
            images = self.gl.setdefault("images", [])
            textures = self.gl.setdefault("textures", [])
            img = dict(mimeType=mime, bufferView=self.view(buf))
            self.images[key] = len(textures)
            textures.append(dict(source=len(images), **sampler))
            images.append(img)
        slot["index"] = self.images[key]

    def paint(self, index, name):
        src = self.source.gl
        material = deepcopy(src["materials"][index])
        material["name"] = name
        for parent in (material, material["pbrMetallicRoughness"]):
            for kind, slot in parent.items():
                if kind.endswith("Texture"):
                    self.texture(slot, kind)
        for key in ("extensionsUsed", "extensionsRequired"):
            if src.get(key):
                self.gl[key] = src[key]
        return material

    def glass(self, material, role):
        # The runtime uses the campus sky, not a Blender environment map.
        # Never remove a texture-bearing extension without explicit review.
        allowed = {"KHR_materials_clearcoat", "KHR_materials_ior", "KHR_materials_specular"}
        extra = material.pop("extensions", {})
        if "KHR_materials_transmission" in extra:
            op = extra.pop("KHR_materials_transmission")
            require(role == "clear" and set(op) == {"transmissionFactor"}
                    and 0 < op["transmissionFactor"] <= 1, "Review glazing transmission")
            if material.get("alphaMode", "OPAQUE") == "OPAQUE":
                pbr = material["pbrMetallicRoughness"]
                rgba = pbr.setdefault("baseColorFactor", [1., 1., 1., 1.])
                rgba[3] = 1. - op["transmissionFactor"]
                material["alphaMode"] = "BLEND"
        require(set(extra) <= allowed and not any("Texture" in k for row in extra.values() for k in row),
                "Review optical material "+material["name"])
        pbr = material["pbrMetallicRoughness"]
        if role == "display":
            # A protective sheet in front of its own notice, never a room.
            role = "clear"
            material["alphaMode"] = "BLEND"
            pbr["baseColorFactor"] = [1., 1., 1., .16]
        require(role in ("pane", "smoked", "clear") and
                material.get("alphaMode", "OPAQUE") == ("BLEND" if role == "clear" else "OPAQUE"),
                "The declared pane does not match the source opacity")
        material.setdefault("extras", {})["wushanGlass"] = role

    def collect(self, part):
        glass = self.spec.get("glass", {}).get(part.key)
        require(not (glass and part.finish), "Conflicting surface roles")
        tags = (part.material, part.uv is not None, part.colors is not None, part.finish, glass)
        self.queue[tags].append(part)

    def emit_group(self, ordinal, tags, parts):
        index, has_uv, has_color, finish, glass = tags
        name = f"{self.asset}.part-{ordinal}"
        if finish and (finish.startswith(("path.", "floor.")) or finish == "edge"):
            base = self.source.gl["materials"][index]["pbrMetallicRoughness"]
            factor = base.get("baseColorFactor", [.43, .4, .34, 1])[:3]
            material = dict(name=name, doubleSided=True, pbrMetallicRoughness=dict(
                baseColorFactor=[*factor, 1], metallicFactor=0, roughnessFactor=.92))
            if finish != "edge":
                material["extras"] = dict(wushanFinish=finish)
        else:
            material = self.paint(index, name)
            if not has_color and index in self.colours:
                # vertex colours already carry their own albedo. Apply this
                # before glass() so the pane keeps its designed opacity.
                material["pbrMetallicRoughness"]["baseColorFactor"] = [*self.colours[index], 1]
            if glass:
                self.glass(material, glass)
        label = self.source.gl["materials"][index].get("name", str(index))
        positions, normals, uv, colors, indices, spans = [], [], [], [], [], []
        first = offset = 0
        for item in parts:
            # Evaluate in double precision, store the displacement from the
            # parcel origin. GPU coordinates stay short even at the campus edge.
            used, lookup = np.unique(item.faces.ravel(), return_inverse=True)
            p = item.position[used]@self.axes
            xyz = p+self.origin
            n = item.normal[used]@self.axes
            positions.append(p)
            normals.append(n)
            if has_uv:
                uv.append(item.uv[used])
            if has_color:
                colors.append(item.colors[used])
            indices.append(lookup.reshape(-1, 3)+offset)
            key = self.site+"."+item.key
            require(key not in self.parents, "Duplicate building part "+key)
            count = len(item.faces)
            spans.append([first, count, key])
            self.parts.append(dict(id=key, name=item.name, node=name, asset=self.asset,
                                   firstFace=first, faces=count, min=xyz.min(0).round(5).tolist(),
                                   max=xyz.max(0).round(5).tolist()))
            if label not in self.palette:
                self.palette.append(label)
            self.parents[key] = dict(source=self.ref, mesh=item.name,
                                     collection=self.spec["id"], materials=[self.palette.index(label)])
            self.roles[key] = role_for(item.name+" "+label)
            first += count
            offset += len(used)
        p = np.concatenate(positions).astype("<f4")
        normals = np.rint(np.concatenate(normals).clip(-1, 1)*127).astype("i1")
        fields = dict(POSITION=self.field(p, "VEC3", min=p.min(0).tolist(), max=p.max(0).tolist()),
                      NORMAL=self.field(normals, "VEC3", normalized=True))
        if has_uv:
            fields["TEXCOORD_0"] = self.field(np.concatenate(uv).astype("<f4"), "VEC2")
        if has_color:
            c = np.concatenate(colors)
            fields["COLOR_0"] = self.field(c.astype("<f4"), f"VEC{c.shape[1]}")
        extras = dict(sourceSpans=spans, siteZone="shell")
        if finish:
            extras["siteZone"] = "ground"
        self.batch(name, fields, np.concatenate(indices), len(self.gl["materials"]), [0, 0, 0], extras)
        self.gl["materials"].append(material)

    def save(self, folder):
        for i, (info, parts) in enumerate(self.queue.items()):
            self.emit_group(i, info, parts)
        # Integer normals are decoded by the GPU. No preprocessing in a
        # worker and no non-standard decoder is needed for GLTFLoader.
        for key in ("extensionsUsed", "extensionsRequired"):
            self.gl[key] = sorted(set(self.gl.get(key, [])) | {"KHR_mesh_quantization"})
        require(not self.batches and len(self.gl["nodes"]) == len(self.queue) > 0, "Mixed batch writers")
        from inspection.gzip_stamp import pinned
        file = super().save(folder)
        path = folder/"public"/file["path"]
        data = pinned(path.read_bytes())
        path.write_bytes(data)
        file["sha256"] = digest(data)
        return file
