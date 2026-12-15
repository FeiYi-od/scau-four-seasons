# SPDX-License-Identifier: GPL-3.0-only
"""五山来信 · 课堂与庭院建模工具，面向 Blender 5.2。

将 kit 的父目录加入 Blender 的 sys.path，然后在当前场景中执行

    import bpy
    from kit import forms, finish60, props, topiary
    col = forms.group(bpy.context.scene.collection, "课间")
    g = forms.G(col, "课桌与书本")
    g.box((0, 0, .73), (1.2, .6, .04), finish60.mat("oak"))
    props.pad(g, (0, 0, .75))
    g.commit(.001)
    topiary.plant(col, key=1).location = (1, 0, 0)

也可在 kit 的父目录执行以下命令，用空场景生成示例及预览。

    blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P kit/example.py -- --out samples --preview

forms 负责米制网格、实例、灯与机位，finish60 提供程序化材质，
props 提供室内与教学构件，topiary 生成灌木及复用绿篱。
本包不包含校园地理布局、旧分场装配、人物、外部字体、环境贴图或模拟系统。
导入包不会清除场景。命令行示例由独立的 Blender 后台进程生成。
"""
