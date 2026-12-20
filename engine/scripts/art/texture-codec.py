# SPDX-License-Identifier: MIT
"""Offline texture resampling. Feed one embedded image via stdin."""
from io import BytesIO
import sys
from PIL import Image

width, height, role, size = sys.argv[1:]
with Image.open(BytesIO(sys.stdin.buffer.read(int(size)))) as src:
    if getattr(src, "n_frames", 1) != 1:
        raise ValueError("Animated textures are unsupported")
    color = role in ("primary", "color")
    alpha = "A" in src.getbands() or "transparency" in src.info
    # Filter each data channel linearly. Three normalizes the decoded normal.
    image = src.convert("RGBA" if alpha else "RGB").resize(
        (int(width), int(height)), Image.Resampling.LANCZOS if color else Image.Resampling.BOX)
    if color and src.format == "JPEG" and not alpha:
        image.save(sys.stdout.buffer, format="JPEG", quality=94, subsampling=2, optimize=True)
    else:
        image.save(sys.stdout.buffer, format="WEBP", quality=94, method=5, alpha_quality=100, exact=True)
