# SPDX-License-Identifier: MIT
"""python3 -B tests/test_huashan_rebase.py, no generator dependency."""
from copy import deepcopy
import gzip
import json
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts/inspection/huashan'))
import rebase


class Roadbed(unittest.TestCase):
    def setUp(self):
        self.merged = json.loads(rebase.ATLAS.read_bytes())
        self.dest = deepcopy(self.merged)
        self.dest['layers'] = [r for r in self.dest['layers'] if r['path']!=rebase.LAYER]
        self.bed = next(r for r in self.dest['layers'] if r['path']==rebase.BED)
        current = rebase.unpack(gzip.decompress(rebase.load(self.bed)))[0]['roadbed']
        base = (rebase.BASE/'roadbed.bin.gz').read_bytes()
        original = rebase.unpack(gzip.decompress(base))[0]['roadbed']
        changed = {i for i,*_ in set(map(tuple,original['grid'])) ^ set(map(tuple,current['grid']))}
        self.changed = min(changed)
        self.safe = next(i for i in range(10000) if i not in changed)
        self.bed.update(rebase.ref(rebase.BED,base))
        self.dest['navigation'].update(rebase.ref(rebase.NAV,(rebase.BASE/'navigation.bin.gz').read_bytes()))
        for row in self.dest['layers']:
            if row['path'] in rebase.ORIGINAL:
                row['sha256'] = rebase.ORIGINAL[row['path']]
        self.pin = self.bed['sha256']

    def test_only_recognized_roof_predecessor_is_replaced(self):
        previous = deepcopy(self.merged)
        old = next(r for r in previous['layers'] if r['path']==rebase.LAYER)
        old.update(sha256=rebase.PREVIOUS,bytes=615276)
        rebase.merge(previous,self.merged)
        self.assertEqual(previous,self.merged)
        old['sha256'] = '0'*64
        with self.assertRaisesRegex(ValueError,'Independent Huashan'):
            rebase.merge(previous,self.merged)

    def adapt(self, k, pin):
        name = 'campus/example.bin.gz'
        row = dict(site='example',survey=dict(grid=[[k,3,2]],road=pin),grid=[])
        raw = rebase.zipped(dict(placements=[row]),b'unchanged contact payload')
        added = rebase.ref(name,raw)
        self.dest['layers'].insert(1,added)
        load = rebase.load
        def read(r):
            return raw if r['path']==name else load(r)
        with patch.object(rebase,'load',read):
            rebase.merge(self.dest,self.merged)
            output = {}
            rebase.rebind(self.dest,output)
        self.assertIs(self.dest['layers'][1],added)
        result = output[rebase.PUBLIC/name]
        self.assertEqual(added,rebase.ref(name,result))
        self.assertEqual(gzip.decompress(result),gzip.decompress(raw).replace(
            self.pin.encode(), self.bed['sha256'].encode()))
        with patch.object(rebase,'load',lambda r:result if r['path']==name else load(r)):
            rebase.merge(self.dest,self.merged)
            output = {}
            rebase.rebind(self.dest,output)
            self.assertFalse(output)

    def test_merge_keeps_additional_survey_and_is_idempotent(self):
        self.adapt(self.safe,self.pin)

    def test_reject_changed_grade(self):
        with self.assertRaisesRegex(ValueError,'Overlapping survey'):
            self.adapt(self.changed,self.pin)

    def test_reject_unrecognized_road_source(self):
        with self.assertRaisesRegex(ValueError,'Unknown prior roadbed'):
            self.adapt(self.safe,'0'*64)


if __name__=='__main__':
    unittest.main()
