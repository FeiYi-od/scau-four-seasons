# SPDX-License-Identifier: GPL-3.0-only
"""blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P test_install.py"""
from pathlib import Path
import sys
import tempfile
import unittest

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from piaoxiang_north_gate import build as gate, config as C


def collection(name, parent):
    col = bpy.data.collections.new(name)
    parent.children.link(col)
    return col


def part(name, parent):
    obj = bpy.data.objects.new(name, None)
    parent.objects.link(obj)
    return obj


def cutout(name, image):
    mat = bpy.data.materials.new(name)
    nt = mat.node_tree
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = image
    shader = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    for item in ("Base Color", "Alpha"):
        nt.links.new(tex.outputs["Color"], shader.inputs[item])
    return mat, tex, shader


class GateIsolation(unittest.TestCase):
    def setUp(self):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        self.scene = bpy.context.scene.collection

    def test_names_are_not_ownership(self):
        outside = collection(C.COLLECTION_NAME, self.scene)
        grove = collection(C.FOLIAGE_COLLECTION_NAME, outside)
        tree = part("existing", grove)
        cameras = collection(C.CAMERA_COLLECTION_NAME, self.scene)
        cameras["owner_tag"] = C.OWNER_TAG
        for _ in range(2):
            root = collection(C.COLLECTION_NAME, self.scene)
            root["owner_tag"] = C.OWNER_TAG
            ours = gate.FOLIAGE._ensure_subcollection(root, C.FOLIAGE_COLLECTION_NAME)
            self.assertNotEqual(ours, grove)
            part("generated", ours)
            gate._mark_members(root)
            self.assertEqual([c for c in bpy.data.collections if C.is_gate_root(c)], [root])
            gate._remove_existing_owned_collections()
            self.assertNotIn("generated", bpy.data.objects)
            self.assertEqual(set(bpy.data.collections), {outside, grove, cameras})
            self.assertEqual(grove.objects.get("existing"), tree)

    def test_shared_links_and_later_edits(self):
        root = collection(C.COLLECTION_NAME, self.scene)
        root["owner_tag"] = C.OWNER_TAG
        group = collection("generated", root)
        shared = part("borrowed", group)
        part("old", group)
        belt = collection("also in scene", root)
        tree = part("linked tree", belt)
        gate._mark_members(root)
        self.scene.objects.link(shared)
        self.scene.children.link(belt)
        extra = part("added later", group)
        gate._remove_existing_owned_collections()
        self.assertNotIn("old", bpy.data.objects)
        self.assertEqual(tuple(shared.users_collection), (self.scene,))
        self.assertEqual(belt.objects.get("linked tree"), tree)
        self.assertEqual(group.objects.get("added later"), extra)
        self.assertFalse(any(C.is_gate_root(c) for c in bpy.data.collections))

    def test_legacy_root_only_tag(self):
        root = collection("renamed", self.scene)
        root["owner_tag"] = C.OWNER_TAG
        child = collection(C.EAST_GATE_COLLECTION_NAME, root)
        part("legacy", child)
        shared = part("shared legacy", child)
        self.scene.objects.link(shared)
        gate._remove_existing_owned_collections()
        self.assertFalse(list(bpy.data.collections))
        self.assertEqual(list(bpy.data.objects), [shared])

    def test_alpha_only_on_new_materials(self):
        image = bpy.data.images.new("shared", width=4, height=4, alpha=True)
        image.colorspace_settings.name = "Non-Color"
        _, other_tex, other = cutout("outside", image)
        prior = set(bpy.data.materials)
        _, tex, shader = cutout("fresh", image)
        self.assertEqual(gate._sanitize_rgba_alpha_materials(set(bpy.data.materials) - prior), ["fresh"])
        self.assertEqual(other.inputs["Alpha"].links[0].from_socket.name, "Color")
        self.assertEqual(other_tex.image.colorspace_settings.name, "Non-Color")
        self.assertEqual(shader.inputs["Alpha"].links[0].from_socket.name, "Alpha")
        self.assertEqual(tex.image.colorspace_settings.name, "sRGB")

    def test_existing_image_and_leaf_shader_are_read_only(self):
        with tempfile.TemporaryDirectory() as work:
            path = Path(work) / "rgba.png"
            image = bpy.data.images.new("pixels", width=4, height=4, alpha=True)
            image.save_render(str(path))
            prior = C.load_texture(path, "Non-Color")
            leaf, _, shader = cutout("leaf", prior)
            shader.inputs["Subsurface Weight"].default_value = 0.25
            self.assertNotEqual(prior, C.load_texture(path, "sRGB"))
            self.assertEqual(prior.colorspace_settings.name, "Non-Color")
            fresh = leaf.copy()
            mesh = bpy.data.meshes.new("leaf reference")
            mesh.materials.append(leaf)
            mesh.materials.append(fresh)
            audit = gate.FOLIAGE._audit_and_sanitize_foliage_materials([mesh], {fresh})
            self.assertEqual(len(audit["sss_adjusted"]), 1)
            self.assertEqual(shader.inputs["Subsurface Weight"].default_value, 0.25)


if __name__ == "__main__":
    if not bpy.app.background or bpy.data.filepath:
        raise RuntimeError("Use background Blender with a fresh factory scene")
    unittest.main(argv=[__file__], verbosity=2)
