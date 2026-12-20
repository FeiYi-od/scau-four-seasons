# SPDX-License-Identifier: GPL-3.0-only
"""Extract the upstream Blender scene to a temporary, object-addressable mesh cache."""
import sys, subprocess
sys.dont_write_bytecode=True
from pathlib import Path
import bpy,numpy as np,json
repo,dst=map(Path,sys.argv[sys.argv.index('--')+1:])
rev='5aaecd112ef3d753dd4d32399678cfb34f0198be'
district='src/districts/taishan'
dst.mkdir(parents=True,exist_ok=False)
# Load the exact reviewed sources without touching the checkout or importing
# any local edits that happen to be present in its working directory.
t=dst/'source'
def git(*args):
    return subprocess.check_output(['git','-C',str(repo),*args])
for entry in git('ls-tree','-r','--name-only',rev,'--',district).decode().splitlines():
    path=Path(entry).relative_to(district)
    if path.parts[0].startswith('shop') and str(path).endswith(('.py','.json','.gz','.txt')):
        out=t/path
        out.parent.mkdir(exist_ok=True,parents=True)
        out.write_bytes(git('show',rev+':'+entry))
sys.path.insert(0,str(t))
import shop_interior,shop_verify
col=bpy.data.collections.new('TS13')
bpy.context.scene.collection.children.link(col)
site=shop_interior.build(col,t/'shop_super62')
bpy.context.view_layer.update()
report=shop_verify.check(site)
def plain(m):return [[round(a,8) for a in row] for row in m]
objects=[];meshes={};mats={};catalog=[]
for o in site.all_objects:
    if o.type!='MESH':continue
    m=o.data
    if m not in meshes:
        k=len(meshes);meshes[m]=k
        for a in m.materials:
            if a not in mats:
                mats[a]={'name':a.name,'color':list(a.diffuse_color),'id':len(mats)}
        m.calc_loop_triangles()
        v=np.empty(len(m.vertices)*3,'f4')
        m.vertices.foreach_get('co',v)
        f=np.empty(len(m.loop_triangles)*3,'i4')
        m.loop_triangles.foreach_get('vertices',f)
        j=np.empty(len(m.loop_triangles),'i4')
        m.loop_triangles.foreach_get('material_index',j)
        mat=np.array([mats[a]['id'] for a in m.materials],dtype='i4')[j]
        np.savez(dst/(str(k)+'.npz'),p=v.reshape(-1,3),tri=f.reshape(-1,3),mat=mat)
        catalog.append(dict(name=m.name,n=len(j),v=len(v)//3,stock=m.get('s62.3_mesh'),label=m.get('印字')))
    objects.append(dict(name=o.name,group=o.users_collection[0].name,parent=o.parent.name if o.parent else None,key=meshes[m],matrix=plain(o.matrix_world),count=o.get('数量')))
data=dict(meshes=catalog,objects=objects,mats=list(mats.values()),zones=json.loads(site['envelopes']),report=report)
(dst/'index.json').write_text(json.dumps(data,ensure_ascii=False,indent=2))
