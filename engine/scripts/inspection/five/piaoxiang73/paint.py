# SPDX-License-Identifier: GPL-3.0-only
"""Rebuild selected author textures. Keep only their browser colour layers."""
from pathlib import Path
import sys
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[5] / 'src/districts/taishan/piaoxiang_north_gate'))
import textures


class Colours(textures._TextureGenerator):
    def save_sign(self, key, img, *args, **kwargs):
        size = 512 if key.startswith(('tex_sgn01', 'tex_sgn02', 'tex_sgn03', 'tex_sgn19',
                                      'tex_weathered_concrete', 'tex_green_bamboo')) else 256
        img = img.copy()
        img.thumbnail((size, size), Image.Resampling.LANCZOS)
        path = self.out_dir / (key+'.png')
        img.save(path)
        return path

    save_pbr = save_sign


def paint(work, fonts):
    textures._ensure_imaging()
    family = textures.resolve_fonts(str(fonts/'Noto Sans CJK Regular.woff2'), str(fonts/'Inter.woff2'))
    job = Colours(work, family)
    for n in range(1, 21):
        if n != 14:  # This sign belongs to E08 south of the bend.
            getattr(job, f'gen_sgn{n:02d}')()
    job.gen_west_swipe_notice()
    job.gen_tan_barrier_parkingsystem()
    job.gen_black_chainlink_alpha()
    job.gen_bike_icon_decal()
    job.gen_arrow_decal()
    job.gen_cast_iron_grate()
    job.gen_weathered_concrete_plaza()
    job.gen_red_interlock_brick()
    job.gen_green_bamboo_hoarding()


if __name__ == '__main__':
    paint(Path(sys.argv[1]), Path(sys.argv[2]))
