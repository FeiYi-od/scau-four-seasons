# SPDX-License-Identifier: MIT
"""Inputs for the private Blender process. No recursive asset search."""
from hashlib import sha256
from pathlib import Path
import re
import shlex


NUMBER = re.compile(r'[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?')


class Sources:
    def __init__(self, root, scratch):
        self.root = Path(root)
        self.scratch = scratch
        self.images = {}
        self.warnings = []
        self.image_bytes = 0
        self.materials = {}

    def sidecar(self, folder, name, suffixes):
        raw = name.strip().replace('\\', '/')
        if len(raw) >= 2 and raw[0] in "'\"" and raw[-1] == raw[0]:
            raw = raw[1:-1]
        if (not raw or raw.startswith(('/', '~')) or ':' in raw or '..' in raw.split('/')
                or any(ord(c) < 32 for c in raw) or Path(raw).suffix.lower() not in suffixes):
            raise ValueError("unsafe-resource")
        path = folder
        for part in Path(raw).parts:
            path = path / part
            if path.is_symlink():
                raise ValueError("symlink-resource")
        if not path.resolve().is_relative_to(self.root) or (path.exists() and not path.is_file()):
            raise ValueError("unsafe-resource")
        return path

    def stage_image(self, data):
        if data.startswith(b'\x89PNG\r\n\x1a\n'):
            ext = '.png'
        elif data.startswith(b'\xff\xd8\xff'):
            ext = '.jpg'
        elif data[:4] == b'RIFF' and data[8:12] == b'WEBP':
            ext = '.webp'
        else:
            raise ValueError('unsupported-image')
        digest = sha256(data).hexdigest()
        if digest in self.images:
            return self.images[digest]
        self.image_bytes += len(data)
        if len(self.images) >= 64 or self.image_bytes > 128 * 1024**2:
            raise ValueError('image-budget')
        dest = self.scratch / ('texture-%03d' % len(self.images) + ext)
        dest.write_bytes(data)
        self.images[digest] = dest
        return dest

    def external(self, folder, name):
        path = self.sidecar(folder, name, ('.png', '.jpg', '.jpeg', '.webp'))
        if not path.exists():
            self.warnings.append('missing-image: ' + path.name)
            return None
        if path.stat().st_size > 64 * 1024**2:
            raise ValueError('image-budget')
        return self.stage_image(path.read_bytes())

    def fbx(self, path):
        import bpy
        from io_scene_fbx import import_fbx
        with path.open('rb') as stream:
            if stream.read(23) != b'Kaydara FBX Binary  \x00\x1a\x00':
                raise ValueError('binary-fbx-only')

        # The Python FBX reader dispatches ALL Video and Texture nodes to
        # this callback. Never pass original file names to Blender's search
        # or its absolute-path fallback. Embedded Video data precedes Texture.
        loaded = {}

        def texture(template, node, basedir, settings):
            def field(key):
                return import_fbx.elem_find_first_string(node, key)
            label = field(b'RelativeFilename') or field(b'FileName') or field(b'Filename')
            data = import_fbx.elem_find_first_bytes(node, b'Content')
            if label and label in loaded and not data:
                return loaded[label]
            if data:
                staged = self.stage_image(data)
            elif label:
                staged = self.external(self.root, label)
            else:
                raise ValueError('missing-fbx-image-reference')
            if staged is None:
                raise ValueError('missing-fbx-image')
            image = bpy.data.images.load(str(staged), check_existing=True)
            if label:
                loaded[label] = image
            return image

        class Report:
            def report(self, levels, message):
                if 'ERROR' in levels:
                    raise ValueError('invalid-fbx')

        original = import_fbx.blen_read_texture_image
        try:
            import_fbx.blen_read_texture_image = texture
            return import_fbx.load(Report(), bpy.context, filepath=str(path), use_anim=False,
                                   use_image_search=False, use_custom_props=False)
        finally:
            import_fbx.blen_read_texture_image = original

    @staticmethod
    def lines(path):
        with path.open(encoding='utf-8-sig') as stream:
            for line in stream:
                line = line.split('#', 1)[0].strip()
                if not line:
                    continue
                if '\x00' in line or line.endswith('\\'):
                    raise ValueError('invalid-wavefront-line')
                tokens = line.split(maxsplit=1)
                yield tokens[0], tokens[1] if len(tokens) > 1 else ''

    def image_line(self, folder, value):
        fields = shlex.split(value.replace('\\', '/'))
        # Only numeric map options can precede a material file. Rebuild
        # the line so no unparsed filename reaches the OBJ importer.
        options = []
        while fields and fields[0].startswith('-'):
            option = fields.pop(0)
            if option not in ('-o', '-s', '-t', '-bm', '-mm'):
                raise ValueError('unsupported-map-option')
            options.append(option)
            count = 0
            limit = 1 if option == '-bm' else 2 if option == '-mm' else 3
            while fields and count < limit and NUMBER.fullmatch(fields[0]):
                options.append(fields.pop(0))
                count += 1
            if count == 0:
                raise ValueError('missing-map-option')
        image = self.external(folder, ' '.join(fields))
        return ' '.join([*options, image.name]) if image else None

    def mtl(self, name):
        src = self.sidecar(self.root, name, ('.mtl',))
        if src in self.materials:
            return self.materials[src]
        if not src.exists():
            self.warnings.append('missing-mtl: ' + src.name)
            return None
        if src.stat().st_size > 4 * 1024**2 or len(self.materials) >= 64:
            raise ValueError('material-budget')
        dest = self.scratch / ('material-%03d.mtl' % len(self.materials))
        with dest.open('w', encoding='utf-8') as output:
            for key, value in self.lines(src):
                tag = key.lower()
                if tag in ('map_kd', 'map_ka', 'map_ks', 'map_ns', 'map_d', 'map_ke', 'map_bump',
                           'map_pr', 'map_pm', 'bump', 'norm', 'disp', 'refl'):
                    value = self.image_line(src.parent, value)
                    if not value:
                        continue
                elif tag not in ('newmtl', 'ka', 'kd', 'ks', 'ke', 'ns', 'ni', 'd', 'tr', 'tf', 'illum',
                                 'pr', 'pm', 'ps', 'pc', 'pcr', 'aniso', 'anisor'):
                    raise ValueError('unsupported-mtl-command: ' + key[:40])
                elif tag != 'newmtl' and (not value or not all(NUMBER.fullmatch(n) for n in value.split())):
                    # A Ka/Kd/Ks line can name an external spectral file in
                    # Wavefront. Only pass numeric colors to the importer.
                    raise ValueError('unsupported-mtl-value: ' + key[:40])
                output.write(key + ' ' + value + '\n')
        self.materials[src] = dest.name
        return dest.name

    def obj(self, path):
        import bpy
        dest = self.scratch / 'model.obj'
        with dest.open('w', encoding='utf-8') as output:
            for key, value in self.lines(path):
                if key == 'mtllib':
                    value = self.mtl(value)
                    if not value:
                        continue
                elif key not in ('v', 'vt', 'vn', 'vp', 'f', 'l', 'p', 'o', 'g', 's', 'usemtl'):
                    raise ValueError('unsupported-obj-command: ' + key[:40])
                output.write(key + ' ' + value + '\n')
        return bpy.ops.wm.obj_import(filepath=str(dest), validate_meshes=True)
