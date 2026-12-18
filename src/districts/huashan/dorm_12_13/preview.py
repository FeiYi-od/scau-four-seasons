# SPDX-License-Identifier: GPL-3.0-only
"""从独立模型导出两个固定机位的预览，不改写工程。"""

from pathlib import Path

import bpy

scene = bpy.context.scene
target = Path(bpy.data.filepath).parent
scene.render.image_settings.file_format = "JPEG"
scene.render.image_settings.quality = 88
# 即使关闭画面水印，Blender 也会在 JPEG 注释里写入工程路径。
scene.render.use_stamp = False
scene.render.use_stamp_filename = False
scene.render.use_stamp_hostname = False
for code in ("383", "388"):
    scene.camera = scene.objects["C_" + code]
    scene.render.filepath = str(target / (code + ".jpg"))
    bpy.ops.render.render(write_still=True)
