# SPDX-License-Identifier: GPL-3.0-only
"""Audit the existing R57 collection instances in two files, independently of the builder."""
import argparse
import hashlib
import json
from pathlib import Path
import sys

import bpy
import numpy as np

sys.dont_write_bytecode=True
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE))
from commute import SPEC, count, inventory

D=bpy.data


def fmt(v):
    return [round(float(x),6)for x in v]


def master(col):
    # Inspect stored geometry, including the helmet and label pieces. Avoid
    # evaluated meshes: their visibility and subdivision vary with the scene.
    h=hashlib.sha256()
    counts=[0,0,0]
    for o in sorted(col.all_objects,key=lambda x:x.name):
        info=[o.name,o.type,o.hide_render,fmt(np.array(o.matrix_local).ravel())]
        if o.type=='MESH':
            m=o.data
            info.extend([m.name,[s.material.name if s.material else None for s in o.material_slots]])
            for j,(seq,prop,n,t)in enumerate(((m.vertices,'co',3,'<f4'),
                                               (m.loops,'vertex_index',1,'<i4'),
                                               (m.polygons,'material_index',1,'<i4'))):
                buf=np.empty(len(seq)*n,dtype=t)
                seq.foreach_get(prop,buf)
                counts[j]+=len(seq)
                h.update(buf.tobytes())
        h.update(json.dumps(info).encode())
    return {'objects':len(col.all_objects),'vertices':counts[0],'faces':counts[2],'mesh_signature':h.hexdigest()}


def snapshot():
    table=inventory()
    names=sorted({i[0]for i in table.values()})
    poses={}
    for n in sorted(table):
        o=D.objects[n]
        poses[n]=[fmt(o.location+o.delta_location),fmt(o.rotation_euler)]
    return {'fleet':json.loads(json.dumps(table)),'counts':count(table),
            'masters':{n:master(D.collections[n])for n in names},'poses':poses}


def compare(old,new):
    for k in ('fleet','counts','masters'):
        if old[k]!=new[k]:
            diff=sorted(n for n in set(old[k])|set(new[k])if old[k].get(n)!=new[k].get(n))
            raise ValueError(k+' changed: '+str(diff[:6]))
    moves={m['name']:m for m in SPEC}
    changes={}
    for name,p in new['poses'].items():
        oldp=old['poses'][name]
        if oldp==p:
            continue
        if name not in moves:
            raise ValueError('Unexpected move: '+name)
        s=moves[name]
        if (np.max(np.abs(np.array(oldp)-np.array([s['old_xyz'],s['old_rot']])))>.00015 or
            np.max(np.abs(np.array(p)-np.array([s['pos'],s['rot']])))>.00015):
            raise ValueError('Pose mismatch: '+name)
        changes[name]={'from':oldp,'to':p,'site':s['site'],'master':s['origin']}
    if changes.keys()!=moves.keys():
        raise ValueError('Missing placements')
    return {'before':old['counts'],'after':new['counts'],'identities':len(new['fleet']),
            'unchanged_poses':len(new['fleet'])-len(changes),'moved':changes,
            'hidden':[k for k,v in new['fleet'].items()if v[2]],'masters':new['masters']}


if __name__=='__main__':
    ap=argparse.ArgumentParser()
    ap.add_argument('out',type=Path)
    ap.add_argument('--original',type=Path)
    args=ap.parse_args(sys.argv[sys.argv.index('--')+1:])
    data=snapshot()
    if args.original:
        data=compare(json.loads(args.original.read_text(encoding='utf8')),data)
    with args.out.open('x',encoding='utf8') as f:
        json.dump(data,f,ensure_ascii=False,indent=1)
        f.write('\n')
    print('Fleet verified',len(data['masters']),data.get('counts',data.get('after')),data.get('unchanged_poses'))
