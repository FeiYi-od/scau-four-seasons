# SPDX-License-Identifier: MIT
"""Local launcher regression tests. No network, Blender or real asset downloads."""
from pathlib import Path
import importlib.util
import subprocess
import sys
import tempfile
import unittest

LAUNCHER = Path(__file__).resolve().parents[2] / 'wushan.py'
spec = importlib.util.spec_from_file_location('wushan', LAUNCHER)
ws = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ws)


class CheckoutBuild(unittest.TestCase):
    def setUp(self):
        work = tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.code = Path(work.name)
        self.out = self.code/'out'
        self.web = self.code/'web'
        (self.code/'src/campus').mkdir(parents=True)
        (self.code/'src/campus/build_models.py').touch()
        (self.web/'source/web/assets').mkdir(parents=True)
        (self.web/'source/web/assets/sample.bin').write_bytes(b'test')
        (self.web/'pack.py').write_text(
            'from pathlib import Path\n'
            f'for name in {ws.EXPECTED["web"]!r}:\n'
            '    path = Path("..")/name\n'
            '    path.parent.mkdir(parents=True, exist_ok=True)\n'
            '    path.write_bytes(b"built")\n', encoding='utf-8')

    def launch(self, *opts, error=None):
        result = subprocess.run(
            [sys.executable, '-I', '-X', 'utf8', str(LAUNCHER), 'web',
             '--checkout', str(self.code), '--out', str(self.out), *opts],
            capture_output=True, encoding='utf-8')
        if error is None:
            self.assertEqual(result.returncode, 0, result.stderr)
        else:
            self.assertNotEqual(result.returncode, 0)
            self.assertIn(error, result.stderr)

    def test_cache_tracks_inputs_and_mode_but_ignores_generated_files(self):
        self.launch()
        for folder in ('publish', 'delivery', 'source/web/dist', 'dist'):
            path = self.web/folder
            path.mkdir()
            (path/'test').touch()
        self.launch()
        self.launch('--web-zip', 'previous.zip', error='构建方式')
        (self.web/'source/web/assets/sample.bin').write_bytes(b'changed')
        self.launch(error='网页源码')
        self.assertEqual((self.out/'web/publish/index.html').read_bytes(), b'built')

    def test_missing_source_archive_invalidates_completion(self):
        self.launch()
        (self.out/'web/publish/wushan-source.zip').unlink()
        self.launch(error='wushan-source.zip')

    def test_nested_output_rejected_before_copy(self):
        self.out = self.web/'build'
        self.launch(error='--out')
        self.assertFalse(self.out.exists())

    def test_incomplete_checkout_must_not_download_fallback(self):
        (self.web/'pack.py').unlink()
        self.launch(error='源码不完整')


if __name__ == '__main__':
    unittest.main()
