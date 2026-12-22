# SPDX-License-Identifier: MIT
"""Independent of Blender. Only exact authoring matches survive a new map."""
from copy import deepcopy
from pathlib import Path
import sys
import unittest

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts/inspection/library'))
from part_cache import BAKE_VERSION, eligible, matches


def receipt(row):
    return dict(deepcopy(row),finish='assembly',originalNames=['one'],nativeMatrices=[],
                fromLocalToSource=[],bounds=[[0,0,0],[1,1,1]])


class Cache(unittest.TestCase):
    def test_reject_moved_changed_or_reordered_draws(self):
        before=dict(key='unit',parts=[dict(matrix=[0,1],placedSHA256='a',modelSHA256='m'),
                                      dict(matrix=[0,2],placedSHA256='b',modelSHA256='n')])
        desc=receipt(before)
        desc['parts'][0]['omittedRepeatedIndices']=12
        self.assertTrue(matches(before,desc))
        self.assertFalse(matches(dict(before,parts=before['parts'][::-1]),desc))
        for k,v in [('matrix',[0,3]),('modelSHA256','other'),('placedSHA256','changed')]:
            after=deepcopy(before)
            after['parts'][0][k]=v
            self.assertFalse(matches(after,desc))
        self.assertIn('omittedRepeatedIndices',desc['parts'][0])

    def test_missing_child_or_pivot_cannot_silently_match(self):
        row=dict(key='tree',include=['canopy'],pivot=[1,2,3],sourceRecord=dict(sha256='base'))
        cached=receipt(row)
        for key in ('include','pivot'):
            after=dict(row)
            del after[key]
            self.assertFalse(matches(after,cached))
        self.assertFalse(matches(dict(row,sourceRecord=dict(sha256='update')),cached))
        self.assertFalse(matches(row,dict(cached,unrecognised=1)))

    def test_reuse_subset_without_resurrecting_retired_keys(self):
        previous=[dict(key=k,receipt=k) for k in ['chair','tree','removed']]
        book=dict(items=previous,previews=True,world='old',bakeVersion=BAKE_VERSION)
        plan=[dict(key='chair'),dict(key='tree',pivot=[]),dict(key='new')]
        read=lambda k:receipt(dict(key=k))
        used,changed=eligible(book,plan,read)
        self.assertEqual(list(used),['chair'])
        self.assertEqual(changed,['tree'])
        for alt in (dict(book,previews=False),dict(book,bakeVersion=BAKE_VERSION+1)):
            with self.assertRaises(ValueError):
                eligible(alt,plan,read)


if __name__=='__main__':
    unittest.main()
