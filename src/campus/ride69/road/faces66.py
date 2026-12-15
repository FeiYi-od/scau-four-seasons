# SPDX-License-Identifier: GPL-3.0-only
"""Load user-provided fonts from the working scene's fonts directory."""

from pathlib import Path
import bpy


def load(key):
    folder = Path(__file__).resolve().parent / "fonts"
    title, file = {
        "campus": ("华农校名 · 简体", "campus.otf"),
        "sign": ("稻香园 · 手写", "sign.ttf"),
    }["campus" if key == "campus" else "sign"]
    if title in bpy.data.fonts:
        return bpy.data.fonts[title]
    path = folder / file
    if not path.is_file():
        raise FileNotFoundError(f"请在工作副本放入有使用权的中文字体 {path}")
    font = bpy.data.fonts.load(str(path))
    font.name = title
    font.pack()
    font.filepath = "//fonts/" + file
    return font
