# SPDX-License-Identifier: MIT
"""An encoder upgrade must not invalidate identical neighbourhoods."""
import gzip
import hashlib
import json
import struct
import sys
import tempfile
import unittest
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'scripts/inspection/sitefit'))
from flight_tiles import codec, unchanged


class FlightReuse(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name)/'region.gz'
        self.colour = codec(Image.new('RGB',(96,96),'green'),'WEBP')
        self.height = Image.new('L',(24,24),89)
        png = codec(self.height,'PNG',compress_level=0)
        self.new = codec(self.height,'PNG',compress_level=8)
        self.assertNotEqual(png,self.new)
        box = [-20,0,-8,12]
        self.head = dict(schema=1,box=box,width=96,height=96,geometry='a',step=4,
                         mime='image/webp',albedo=len(self.colour),heightBytes=len(self.new))
        head = json.dumps(dict(self.head,heightBytes=len(png))).encode()
        self.raw = gzip.compress(struct.pack('<I',len(head))+head+self.colour+png)
        self.path.write_bytes(self.raw)
        self.card = dict(box=box,bytes=len(self.raw),sha256=hashlib.sha256(self.raw).hexdigest())

    def test_reuse_original_bytes_even_when_png_packing_changes(self):
        self.assertEqual(unchanged(self.path,self.card,self.head,self.colour,self.new),self.raw)

    def test_changed_pixel_frame_or_geometry_always_rebakes(self):
        for diff in [dict(geometry='b'),dict(box=[-19,0,-7,12]),dict(step=2)]:
            self.assertIsNone(unchanged(self.path,self.card,dict(self.head,**diff),self.colour,self.new))
        self.assertIsNone(unchanged(self.path,self.card,self.head,self.colour[::-1],self.new))
        self.height.putpixel((0,23),90)
        self.assertIsNone(unchanged(self.path,self.card,self.head,self.colour,codec(self.height,'PNG')))

    def test_changed_installed_file_blocks_reuse(self):
        self.path.write_bytes(self.raw[::-1])
        with self.assertRaisesRegex(ValueError,'Changed installed sector'):
            unchanged(self.path,self.card,self.head,self.colour,self.new)


if __name__=='__main__':
    unittest.main()
