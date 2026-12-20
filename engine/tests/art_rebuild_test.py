# SPDX-License-Identifier: MIT
"""Changes of paperwork must not silently replace a character in a saved game."""
import json
from pathlib import Path
import struct
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'scripts'/'art'))
from rebuild import match_fit


def sample(notes=True, bones=28, data=b'abcd', extra=False):
    meta = dict(bones=bones, surface='a'*64, weights='b'*64)
    if notes:
        meta.update(fit='campus-a1', provenance='AI-generated / Tencent HY 3D 3.6 and Rigging')
    if extra:
        meta['revision'] = 1
    header = json.dumps({'asset': {'extras': {'wushan': meta}}}).encode()
    header += b' '*(-len(header)%4)
    return (struct.pack('<4sIII4s', b'glTF', 2, len(header)+28+len(data), len(header), b'JSON')+header+
            struct.pack('<I4s', len(data), b'BIN\0')+data)


class RebuildTest(unittest.TestCase):
    def test_actual_archive_match(self):
        payload = sample()
        self.assertEqual(match_fit(payload, payload), (payload, 'exact'))

    def test_early_annotated_fit_preserves_original_digest(self):
        self.assertEqual(match_fit(sample(False), sample()), (sample(False), 'archived-header'))

    def test_reject_changed_data_or_any_other_metadata(self):
        for payload in [sample(data=b'abcf'), sample(bones=30), sample(extra=True), sample()[:-1]]:
            with self.subTest(size=len(payload)), self.assertRaises(ValueError):
                match_fit(sample(False), payload)

    def test_never_strip_existing_provenance_or_add_over_unrelated_changes(self):
        for value in [sample(False), sample(extra=True)]:
            with self.assertRaises(ValueError):
                match_fit(sample(), value)


if __name__ == '__main__':
    unittest.main()
