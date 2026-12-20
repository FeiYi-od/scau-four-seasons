# SPDX-License-Identifier: MIT
"""Replace the exposed grey bed of the old pool with a continuous lawn."""
import gzip
import numpy as np

from rebase import unpack
from stage import geometry

# Corners at the north rim of the old pool, under the new footpath. They
# belong to the terrain itself: retiring them alone would leave holes.
PATCH = {('b7ee4a7a8d1382cf',13):[275,276,284,289,304,305],
         ('ebc33b3defd0f552',1):[102,103,104,105,130,141,143,144,146,147]}


def faces(page, chunk, ids, row):
    rows, body = unpack(gzip.decompress(page))
    n,x,y,z,step,tex = rows[chunk]
    off = sum(a[0]*(22 if a[5]<2 else 27) for a in rows[:chunk])
    rgb = np.frombuffer(body,'u1',4*n,off+18*n).reshape(4,n).T
    assert tex==0 and (rgb[ids]==[174,170,153,0]).all()
    raw = np.frombuffer(body,'u1',18*n,off).reshape(18,n).T.copy()
    q = raw.view('<i2').reshape(-1,3,3)
    q[:,1:] += q[:,:1]
    points = q*step+[x,y,z]
    patch = points[ids]
    assert np.max(abs(patch[:,:,1]+.74))<.001
    # Staggered cuts on the old turf sat up to 42 cm below the replacement,
    # exposing the distant pond through the seam. Share the actual -.74 m
    # grade at the seven common corners, preserving all other cuts.
    rim = set(map(tuple,q[ids][:,:,[0,2]].reshape(-1,2)))
    grade = round((-.74-y)/step)
    edits = []
    for v,old,new in row['lower']:
        i,j = divmod(v,3)
        if i in ids:
            continue
        if tuple(q[i,j,[0,2]]) in rim and tuple(rgb[i])==(153,183,97,4):
            assert new<grade<=old
            if old==grade:
                continue
            new = grade
        edits.append([v,old,new])
    row['lower'] = edits
    return patch


def repair(atlas, placement):
    meta,data = unpack(geometry(atlas))
    pages = {}
    i = 0
    for page in meta['pages']:
        pages[page[11]] = data[i:i+page[10]]
        i += page[10]
    result = []
    for row in placement['render']:
        key = row['page'],row['chunk']
        if key not in PATCH:
            continue
        ids = PATCH[key]
        result.append(faces(pages[key[0]],key[1],ids,row))
        row['drop'].extend([j,1] for j in ids)
        row['drop'].sort()
    assert sum(map(len,result))==16
    return np.concatenate(result).reshape(-1,3).astype('<f4')


def graft(arrays, patch):
    pos,normals,colors,triangles = arrays
    n = len(patch)
    return (np.vstack([pos,patch]),
            np.vstack([normals,np.tile(np.array([0,1,0],dtype='<f4'),(n,1))]),
            np.vstack([colors,np.tile(np.array([38,60,15,255],'u1'),(n,1))]),
            np.vstack([triangles,np.arange(len(pos),len(pos)+n,dtype='<u4').reshape(-1,3)]))
