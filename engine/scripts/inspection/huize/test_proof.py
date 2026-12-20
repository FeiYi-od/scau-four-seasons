# SPDX-License-Identifier: MIT
import json
from pathlib import Path
import tempfile
import unittest

import numpy as np

from provenance import ANCHOR, BASES, sha, spans, verify_anchor


class ProofTests(unittest.TestCase):
    def test_sparse(self):
        self.assertEqual(spans(np.array([4,1,3,9,8,7])), [[1,1],[3,2],[7,3]])
        self.assertEqual(spans([]), [])
        with self.assertRaises(ValueError):
            spans(np.array([2,2]))

    def test_anchor(self):
        m = np.eye(4)
        m[:3,3] = ANCHOR
        anchor = dict(site='LS-029', ok=True, issues=[], transform=dict(worldFromLocalM=m.tolist()),
                      summary=dict(matched=147, sameMaterials=147, maxCornerErrorM=.000031))
        paths = {}
        with tempfile.TemporaryDirectory() as tmp:
            for role, signature in BASES.items():
                folder = Path(tmp)/role
                folder.mkdir()
                manifest = folder/'manifest.json'
                manifest.write_text(json.dumps(dict(site='LS-029', source=dict(sha256=signature),
                    units=dict(metersPerUnit=1), editable=[dict(id=i) for i in range(147)])))
                paths[role] = folder
                anchor[role] = dict(manifestSha256=sha(manifest))
            verify_anchor(anchor, paths)
            for axis, wrong in ((2,0),(1,209.38),(0,-820.978)):
                anchor['transform']['worldFromLocalM'][axis][3] = wrong
                with self.assertRaises(ValueError):
                    verify_anchor(anchor, paths)
                anchor['transform']['worldFromLocalM'] = m.tolist()
            with self.assertRaises(ValueError):
                verify_anchor(anchor, dict(local=paths['world'], world=paths['local']))
            with (paths['local']/'manifest.json').open('a') as f:
                f.write(' ')
            with self.assertRaises(ValueError):
                verify_anchor(anchor, paths)


if __name__ == '__main__':
    unittest.main()
