# SPDX-License-Identifier: MIT
import hashlib
import io
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from download import BASE, assemble


def meta(name, data):
    return dict(name=name, size=len(data), sha256=hashlib.sha256(data).hexdigest())


class AssemblyTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.out = Path(temp.name)
        self.parts = self.out / "parts"
        self.parts.mkdir()
        self.spec = dict(meta("test.blend", b"AB"), parts=[meta("a", b"A"), meta("b", b"B")])
        (self.parts / "a").write_bytes(b"A")
        (self.parts / "b").write_bytes(b"B")

    def test_inventory(self):
        self.assertEqual(sum(item["size"] for item in BASE["parts"]), BASE["size"])
        for number, item in enumerate(BASE["parts"], 1):
            self.assertEqual(item["name"], f"{BASE['name']}.{number:03d}")

    def test_offline(self):
        path = assemble(self.spec, self.out, self.parts)
        self.assertEqual(path.read_bytes(), b"AB")
        self.assertEqual(path, assemble(self.spec, self.out, self.parts))

    def test_bad_part(self):
        (self.parts / "a").write_bytes(b"X")
        with self.assertRaises(ValueError):
            assemble(self.spec, self.out, self.parts)
        self.assertFalse((self.out / "test.blend").exists())

    def test_existing(self):
        path = self.out / "test.blend"
        path.write_bytes(b"original")
        with self.assertRaises(FileExistsError):
            assemble(self.spec, self.out, self.parts)
        self.assertEqual(path.read_bytes(), b"original")

    def test_resume(self):
        cache = self.out / ".wushan-parts"
        cache.mkdir()
        (cache / "a").write_bytes(b"A")
        with patch("download.urllib.request.urlopen", return_value=io.BytesIO(b"B")) as fetch:
            self.assertEqual(assemble(self.spec, self.out).read_bytes(), b"AB")
        fetch.assert_called_once()
        self.assertTrue(fetch.call_args.args[0].endswith("/b"))


if __name__ == "__main__":
    unittest.main()
