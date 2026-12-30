# SPDX-License-Identifier: MIT
"""Site contracts also run in the small Game Check sparse checkout."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parent))
from from_source import output_dir
from runtime import ROOT, atlas_files


class Website(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.base = Path(temporary.name).resolve()
        self.index = self.base / "explore.html"
        self.stops = [{"id": "garden.seat"}]
        self.images = ["./explore/" + c * 24 + ".webp" for c in "ab"]
        self.data = {"game": "play.html", "web": True, "menu": [{"points": self.stops}],
                     "photos": {"garden.seat": self.images}}

    def write(self, count=1):
        self.index.write_text(('<script type="application/json" id="data">'
                               + json.dumps(self.data) + '</script>') * count, encoding="utf-8")

    def test_site_copies_both_sizes_and_only_local_photography(self):
        self.write()
        self.assertEqual(atlas_files(self.base), {p[2:] for p in self.images})
        for invalid in ("../explore/file.webp", "./explore/../file.webp", "https://example.org/a.webp",
                        "./explore/file.webp", "./explore/" + "a" * 24 + ".js", None):
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                self.images[0] = invalid
                self.write()
                atlas_files(self.base)

    def test_atlas_stylesheet_matches_one_local_file_in_the_index(self):
        style = "./explore/" + "d" * 24 + ".css"
        self.data["style"] = style
        self.write()
        body = self.index.read_text(encoding="utf-8")
        link = f'<link rel="stylesheet" href="{style}">'
        self.index.write_text(link + body, encoding="utf-8")
        self.assertEqual(atlas_files(self.base), {p[2:] for p in [style, *self.images]})
        for html in (body, link * 2 + body, body.replace(style, "../x.css"),
                     link.replace(style, self.images[0]) + body,
                     (link + body).replace(style, "https://example.org/a.css")):
            with self.subTest(html=html), self.assertRaises(ValueError):
                self.index.write_text(html, encoding="utf-8")
                atlas_files(self.base)

    def test_ambiguous_atlas_cannot_publish(self):
        for count in (0, 2):
            with self.assertRaises(ValueError):
                self.write(count)
                atlas_files(self.base)
        for key, value in [("game", "../play.html"), ("web", False), ("photos", {}),
                           ("menu", [{"points": self.stops * 2}]), ("menu", [])]:
            with self.subTest(key=key), self.assertRaises(ValueError):
                before = self.data[key]
                self.data[key] = value
                self.write()
                self.data[key] = before
                atlas_files(self.base)

    def test_baseline_cannot_mix_in_packs(self):
        for extra in ([], ["--source", "--example"], ["--source", "--props"]):
            result = subprocess.run([sys.executable, "-I", str(Path(__file__).with_name("build.py")),
                                     "--base-only", "--out", str(self.base / "test"), *extra],
                                    text=True, capture_output=True)
            self.assertEqual(result.returncode, 2)
            self.assertIn("--base-only", result.stderr)
            self.assertFalse((self.base / "test").exists())

    def test_source_build_will_not_overwrite_work(self):
        self.write()
        for name in (self.base, self.index, *(ROOT / folder / "preview-test" for folder in
                                             ("engine", "game", ".git", "tools"))):
            with self.subTest(path=name), self.assertRaises(ValueError):
                output_dir(name)
        self.assertEqual(output_dir(self.base / "new"), self.base / "new")
        self.assertTrue(self.index.read_bytes())


if __name__ == "__main__":
    unittest.main()
