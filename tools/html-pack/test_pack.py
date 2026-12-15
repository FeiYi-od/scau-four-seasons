# SPDX-License-Identifier: MIT
# Copyright (c) 2026 KevinYoung-Kw
import json
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import unittest

from pack import HERE, MARKER, pack


def manifest(page):
    return json.loads(re.search(r'id="wushan-data">(.*?)</script>', page.read_text(encoding="utf-8"))[1])


# Run the actual embedded JS against local files, without a browser or network.
RUN = r"""
const assert = require('node:assert/strict');
const fs = require('node:fs');
globalThis.crypto ??= require('node:crypto').webcrypto;
async function test(file, offline) {
  const html = fs.readFileSync(file, 'utf8');
  const [, textContent, loader] = html.match(/id="wushan-data">(.+?)<\/script>\s*<script>([\s\S]+?)<\/script>/);
  globalThis.document = {getElementById: () => ({textContent, remove() {}})};
  let calls = 0, corrupt = false;
  globalThis.fetch = async path => {
    calls++;
    return new Response(corrupt ? 'bad' : fs.readFileSync('static/' + path));
  };
  require('node:vm').runInThisContext(loader);
  const a = WushanAssets;
  const [l,r] = await Promise.all([a.bytes('a.bin'), a.bytes('b.bin')]);
  assert.equal(calls, offline ? 0 : 1);
  assert.equal(l.length, 2048);
  assert.equal(l[255], 255);
  l[255] = 0;
  assert.equal(r[255], 255);
  assert.equal((await a.json('关卡.json')).x, 1);
  assert.equal(await (await a.blob('关卡.json', 'application/json')).text(), '{"x":1}');
  await assert.rejects(a.bytes('constructor'), /未打包/);
  if (!offline) {
    corrupt = true;
    await assert.rejects(a.bytes('b.bin'), /SHA-256/);
    corrupt = false;
    assert.equal((await a.bytes('b.bin'))[255], 255);
  }
}
test('offline.html', true).then(() => test('static/index.html', false))
  .catch(e => {console.error(e);process.exitCode = 1;});
"""


class PackTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory(dir=HERE)
        self.addCleanup(temp.cleanup)
        self.project = Path(temp.name)
        self.out = self.project / "dist"
        self.assets = self.project / "assets"
        self.assets.mkdir()
        (self.project / "index.html").write_text(MARKER, encoding="utf-8")
        (self.assets / "关卡.json").write_bytes(b'{"x":1}')
        for name in ("a.bin", "b.bin"):
            (self.assets / name).write_bytes(bytes(range(256)) * 8)

    def test_manifest(self):
        self.assertEqual(pack(self.project, self.out), (3, 2))
        data, inline = manifest(self.out / "offline.html")
        self.assertEqual(manifest(self.out / "static/index.html"), [data, None])
        self.assertEqual(len(inline), 2)
        self.assertTrue(data["a.bin"]["gzip"])
        self.assertEqual(len(list((self.out / "static/data").glob("*.bin"))), 2)
        self.assertRaises(ValueError, pack, self.project, self.out)
        self.assertRaises(ValueError, pack, self.project, self.assets / "out")

    def test_modes(self):
        pack(self.project, self.out, "offline", False)
        self.assertFalse(manifest(self.out / "offline.html")[0]["a.bin"]["gzip"])
        self.assertFalse((self.out / "static").exists())
        pack(HERE / "demo", self.project / "demo", "static")
        self.assertFalse((self.project / "demo/offline.html").exists())
        self.assertIn("walk.json", manifest(self.project / "demo/static/index.html")[0])

    def test_reject_links(self):
        try:
            (self.assets / "linked").symlink_to(self.project / "index.html")
        except OSError:
            self.skipTest("无法创建测试链接")
        self.assertRaises(ValueError, pack, self.project, self.out)
        self.assertFalse(self.out.exists())

    @unittest.skipUnless(shutil.which("node"), "可选的 JS 运行测试需要 Node.js 20+")
    def test_loader(self):
        pack(self.project, self.out)
        subprocess.run(["node", "-e", RUN], cwd=self.out, check=True)


if __name__ == "__main__":
    unittest.main()
