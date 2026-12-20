# SPDX-License-Identifier: MIT
from pathlib import Path
from hashlib import sha256
import gzip
from tempfile import TemporaryDirectory
import unittest

from assemble import checked_grade, files, reconcile
from bundle import ATLAS,compact,loader


class MapMergeTests(unittest.TestCase):
    def test_game_and_map_deltas(self):
        origin = {'world':'a','player':'b'}
        current = {'world':('a','A'),'player':('c','C'),'kit':('k','K')}
        incoming = {'world':('n','N'),'player':('b','B'),'house':('h','H')}
        copied, kept = reconcile(origin,incoming,current)
        self.assertEqual(copied,{'world':'N','house':'H'})
        self.assertEqual(kept,['kit','player'])
        # An already accepted map file can be used in a new independent trial.
        current['world'] = incoming['world']
        self.assertEqual(reconcile(origin,incoming,current),(copied,kept))

    def test_refuse_implicit_removal_and_conflicts(self):
        a, b = {'map':('b','B')}, {'map':('c','C')}
        for base, donor, here in [({'map':'a'},a,b),({},a,b),({'map':'a'},a,{}),({'map':'a'},{},b)]:
            with self.subTest(base=base, donor=donor), self.assertRaises(ValueError):
                reconcile(base,donor,here)

    def test_soil_changes_no_materials_or_faces(self):
        def page(row, suffix):
            obj = compact(dict(roadbed=dict(grid=[row],roots=[],refine=[],edges=['source'])))
            return gzip.compress(len(obj).to_bytes(4,'little')+obj+suffix,mtime=0)
        with TemporaryDirectory() as tmp:
            d = Path(tmp)
            grade = d/'grade'
            grade.mkdir()
            prev = page([0,1], b'face')
            def ref(blob):
                return dict(path='campus/roadbed.bin.gz',sha256=sha256(blob).hexdigest(),bytes=len(blob))
            old = ref(prev)
            (d/'public/campus').mkdir(parents=True)
            (d/'public'/old['path']).write_bytes(prev)
            (d/ATLAS).parent.mkdir(parents=True)
            (d/ATLAS).write_bytes(compact(dict(source='a',geometry=dict(sha256='b'),
                contact=dict(sha256='c'),layers=[old])))
            (d/'evidence.json').write_bytes(compact(dict(version='v',atlas='b',contact='c',layers=[old])))
            def attempt(data):
                (grade/'ref.json').write_bytes(compact(ref(data)))
                (grade/'roadbed.bin.gz').write_bytes(data)
                summary = dict(parent=old['sha256'],ref=ref(data),samples=0,refinements=0,roots=0)
                (grade/'proof.json').write_bytes(compact(dict(compiledFrom='v',source='a',
                    geometry='b',contact='c',summary=summary)))
                return checked_grade(d,grade)
            self.assertEqual(attempt(prev)[1],prev)
            with self.assertRaisesRegex(ValueError,'contacts'):
                attempt(page([0,1],b'wrong'))
            with self.assertRaisesRegex(ValueError,'samples'):
                attempt(page([0,2],b'face'))

    def test_partial_hook_is_not_patched(self):
        with TemporaryDirectory() as tmp:
            d = Path(tmp)
            (d/'scripts').mkdir()
            (d/'src/view').mkdir(parents=True)
            (d/'scripts/build.mjs').write_text('media(fine.path,fine)')
            (d/'src/view/scene.ts').write_text('')
            with self.assertRaisesRegex(ValueError,'Partial'):
                loader(d)
            self.assertEqual((d/'src/view/scene.ts').read_text(),'')

    def test_no_links_to_donor_working_tree(self):
        with TemporaryDirectory() as tmp:
            d = Path(tmp)
            for folder in ('content','public'):
                (d/folder).mkdir()
            (d/'content/bad').symlink_to(d/'public',target_is_directory=True)
            with self.assertRaisesRegex(ValueError,'link'):
                files(d,'sha1')


if __name__ == '__main__':
    unittest.main()
