# SPDX-License-Identifier: GPL-3.0-only
"""泰山 · 北大门管控口。仅装配时加载 Blender 依赖。"""

__all__ = ["install_geometry"]


def install_geometry(parent=None, **kwargs):
    from .build import install_geometry as install

    return install(parent, **kwargs)
