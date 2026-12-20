# SPDX-License-Identifier: MIT
"""Smoke-test discovery paths and local destinations in the two in-repo skill trees."""
from pathlib import Path
import re
import unittest
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[2]


def local_target(document, target, root=ROOT):
    link = urlsplit(target)
    if link.scheme or link.netloc or not link.path:
        return
    dest = (document.parent / unquote(link.path)).resolve()
    if not dest.is_relative_to(root) or not dest.exists():
        raise ValueError("Cannot resolve local destination " + ascii(target))


class Skills(unittest.TestCase):
    def test_catalogue(self):
        agents = (ROOT / "AGENTS.md").read_text(encoding="utf-8")
        seen = set()
        for base in (ROOT, ROOT / "engine"):
            folder = base / ".agents/skills"
            entries = sorted(folder.glob("*/SKILL.md"))
            self.assertTrue(entries, str(folder))
            for doc in entries:
                name = doc.parent.name
                with self.subTest(name=name):
                    self.assertNotIn(name, seen)
                    seen.add(name)
                    self.assertIn(doc.relative_to(ROOT).as_posix(), agents)
                    raw = doc.read_text(encoding="utf-8")
                    head, marker, body = raw.removeprefix("---\n").partition("\n---\n")
                    self.assertTrue(raw.startswith("---\n") and marker and body.strip())
                    self.assertRegex(head, rf"""(?m)^name:\s*['"]?{re.escape(name)}['"]?\s*$""")
                    self.assertRegex(head, r"(?m)^description:[ \t]+\S")
                    ui = (doc.parent / "agents/openai.yaml").read_text(encoding="utf-8")
                    self.assertIn("$" + name, ui)
                    for target in re.findall(r"\]\(([^)\n]+)\)", body):
                        local_target(doc, target)

    def test_local_links_cannot_escape(self):
        for link in ("../../../outside", "missing-file.md", "%2E%2E/AGENTS.md"):
            with self.assertRaises(ValueError):
                local_target(ROOT / "AGENTS.md", link)
        local_target(ROOT / "AGENTS.md", "docs/MAINTAINERS.md#review")


if __name__ == "__main__":
    unittest.main()
