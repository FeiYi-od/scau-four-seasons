# SPDX-License-Identifier: MIT
"""Bake the result into the existing vertex colours. Adds no light pass, material or runtime texture."""
from pathlib import Path
import os,subprocess,tempfile
import numpy as np

def bake(site,groups,root,origin,prototype_basis):
    import shutil
    blender=os.environ.get('BLENDER') or os.environ.get('BF') or shutil.which('blender')
    if not blender:
        path=Path('/Applications/Blender.app/Contents/MacOS/Blender')
        if not path.is_file():raise ValueError('Set BLENDER to the Blender executable or use --draft')
        blender=str(path)
    solids=[]
    targets=[]
    values=[]
    for k,(p,n,c,spans,uv)in groups.items():
        if k in ('light','paper','pane','skylight'):continue
        solids.append(p)
        if k in ('stone','paint','wood','metal'):
            # A 6 m wall sampled only at its corners should not inherit their entire occlusion.
            # Preserve contrast on letters, exposed white fins and the street-facing metalwork.
            influence=np.full((len(p),1,1),.49)
            for first,count,part in spans:
                role=site.roles[part]
                info=site.parents[part]['collection']
                street=any(key in info for key in ('街面','生科与食品之间','外檐','门头','外廊'))
                amount=.13 if street or role in ('sign','window','entry','lighting') else (
                    .97 if role=='floor' else .59 if role=='wall' else .52)
                influence[first:first+count]=amount
            targets.append((c,influence))
            values.append(np.concatenate((p,n),axis=-1).reshape(-1,6))
    if not values:return
    for kind,locations in site.linked.items():
        obj=site.templates[kind][0]
        solid=[t for m,parts in obj.groups.items()if m not in ('light','pane','paper')
               for rows in parts.values()for t,_,_,_ in rows]
        if not solid:continue
        points=np.concatenate(solid)@prototype_basis
        for s in locations:solids.append(s.pt(points))
    base=np.round(np.mean(values[0][:,:3],axis=0),2)
    all_pts=np.concatenate(values)
    all_pts[:,:3]-=base
    unique,rev=np.unique(np.round(all_pts,4),axis=0,return_inverse=True)
    with tempfile.TemporaryDirectory(prefix='community-ao-',dir=root)as temp:
        work=Path(temp)
        np.savez(work/'visibility.npz',triangles=(np.concatenate(solids)-base).astype('f'),samples=unique.astype('f'))
        subprocess.run([blender,'-b','--factory-startup','-t','3','--disable-autoexec','--python-exit-code','1',
                        '--python',str(origin/'bake_contacts.py'),'--',str(work)],check=True,stdout=subprocess.DEVNULL)
        shadow=np.load(work/'ambient.npy')[rev.reshape(-1)]
    if not np.isfinite(shadow).all()or shadow.min()<.16 or shadow.max()>1.0001:raise ValueError('Bad contact range')
    pos=0
    for c,strength in targets:
        part=shadow[pos:pos+c.size//3].reshape(*c.shape[:2],1)
        c*=1-strength*(1-part)
        pos+=c.size//3
    print(site.key,'baked contact',len(unique),'probes',round(float(shadow.mean()),3),'mean',flush=True)
