# SPDX-License-Identifier: MIT
"""Synthetic fixtures for the read-only source and assembled terrain checks."""
import io
import gzip
import struct
import json
import unittest
from collections import Counter

import numpy as np
from joins import inspect
from shells import scan_frame,scene_frames


def frame(faces,inks=None,step=.001,kind=4):
    q = np.array(faces,'<i2')
    colors = np.array(inks if inks is not None else [[1,2,3]]*len(q),'u1')
    return '0',q,np.zeros(3),np.array([step]*3),np.repeat(colors[:,None],3,axis=1),np.full(len(q),kind,'u1')


def packet(header,payload):
    data = json.dumps(header).encode()
    return struct.pack('<I',len(data))+data+payload


A = [[0,0,0],[1000,0,0],[0,0,1000]]
B = [[0,0,1000],[1000,0,0],[1000,0,1000]]


class MeshChecks(unittest.TestCase):
    def joins(self,faces,inks=None):
        from contextlib import redirect_stdout
        results = []
        with redirect_stdout(io.StringIO()):
            summary = inspect([frame(faces,inks)],'game',results.append)
        return summary['lawn'],results

    def test_material_boundary_and_opposite_sides(self):
        self.assertEqual(self.joins([A,B])[0]['paired'],1)
        self.assertEqual(self.joins([A,A])[0]['paired'],0)
        self.assertEqual(self.joins([A,A,B])[0]['paired'],0)
        self.assertEqual(self.joins([A,B],[[3,2,1],[1,2,3]])[0]['paired'],0)
        self.assertEqual(self.joins([A,B[::-1]])[0]['paired'],1)

    def test_strict_threshold_even_when_subtracting_negative_heights(self):
        for mm in [0,29,30,31,120,121,500,501]:
            a = np.array(A)-[0,5000,0]
            b = np.array(B)-[0,5000-mm,0]
            row,results = self.joins([a,b])
            for limit in [30,120,500]:
                self.assertEqual(row[f'over{limit//10}cm'],int(mm>limit))
            self.assertEqual(len(results),int(mm>30))

    def test_exact_repeat_includes_cycles_but_excludes_flipped_faces_and_glass(self):
        same = [1,2,3]
        f = frame([A,A[1:]+A[:1],A[::-1],B,A,[[0]*3]*3],[same,same,[30]*3,same,[200]*3,same])
        rows,stats = [],Counter()
        scan_frame(f,rows.append,stats)
        self.assertEqual((stats['collapsed'],stats['sameInkCopies'],stats['conflicts']),(1,1,1))
        self.assertEqual(len(rows),1)
        self.assertAlmostEqual(rows[0][6],.5)
        scan_frame(frame([A,A],[[1]*3,[200]*3],kind=70),rows.append,stats)
        self.assertEqual(len(rows),1)

    def test_separate_packed_frame_preserves_signed_offsets(self):
        # Very long edges wrap int16 in the packed delta, as in WebGL.
        q = np.array([[[31000,0,1],[-32000,126,-3],[200,-1,23]],B],'<i2')
        d = q.copy()
        d[:,1:] -= d[:,:1]
        coords = d.view('u1').reshape(2,18).T.tobytes()
        paint = bytes([4,5,6,7,8,9,9,4])
        block = gzip.compress(packet([[2,1,2,3,.001,0]],coords+paint))
        data = packet({'pages':[[0,-2,1]+[0]*7+[len(block),'f']]},block)
        label,xyz,c,_,rgb,ink = next(scene_frames(data))
        self.assertEqual(label,'0/-2/1/0')
        self.assertTrue(np.array_equal(xyz,q))
        self.assertEqual(c.tolist(),[1,2,3])
        self.assertEqual(ink.tolist(),[9,4])
        self.assertEqual(rgb[1,1].tolist(),[5,7,9])


if __name__=='__main__':
    unittest.main()
