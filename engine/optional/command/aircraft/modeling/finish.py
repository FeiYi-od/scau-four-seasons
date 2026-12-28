# SPDX-License-Identifier: GPL-3.0-only
"""Repeatable fine-grain CARC, cast steel and local contact shading."""
import bpy, numpy as np, math, time
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from forge import rgb, colors, mat
src=Path(__file__).parent

def new_image(name, data, raw=False):
    h,w,_=data.shape
    a=bpy.data.images.new(name,w,h,alpha=False,float_buffer=False)
    if raw: a.colorspace_settings.name='Non-Color'
    a.file_format='PNG'
    pixels=np.ones((h,w,4),'f')
    pixels[:,:,:3]=data
    a.pixels.foreach_set(pixels.ravel())
    a.update();a.pack()
    return a

def maps():
    N=768
    rng=np.random.default_rng(405)
    def field(k):
        x=(np.arange(N)*k/N).astype('f')
        i=x.astype('i');f=x-i
        f=f*f*(3-2*f)
        z=rng.normal(0,1,(k,k)).astype('f')
        for _ in range(2): z=(1-f)*z.T[:,i]+f*z.T[:,(i+1)%k]
        return z
    fine=field(N)
    grain=field(430)
    cloud=field(9)*.027+field(21)*.031+field(40)*.022+field(145)*.019
    pits=np.clip(grain+.45*fine+field(72)*.44-1.7,0,1)
    d=(1+cloud+fine*.032+grain*.023-pits*.20)
    # Plate-scale paint wear. Thin rub marks are interrupted by grain.
    y,x=np.indices((N,N))
    for i in range(185):
        u,v=rng.integers(35,N-35,size=2);extent=int(rng.integers(5,33))
        along=np.arange(-extent,extent);slope=rng.uniform(-.85,.85)
        a=u+along;b=v+(along*slope).astype(int)
        if i%2:a,b=b,a
        d[a,b]+=rng.uniform(-.4,.16)*(1-abs(along)/extent)
    h=grain*.066+fine*.035-pits*.17+cloud*.2
    h1,h2=np.gradient(h)
    nm=np.stack([-h2,-h1,np.ones_like(h)],axis=2)
    normal=new_image('CARC_normal',.5+.5*nm/np.linalg.norm(nm,axis=2)[:,:,None],True)
    for key in ['haze','sky','slate','rubber','tire','canvas','dark','olive','steel','fabric','seat','frame','Viper_Gunship','Viper_Gray','Viper_Belly','Viper_Radome','Z20skin','Z20light','Z20dark','Zcarbon','Z20chine']:
        m=bpy.data.materials.get('AV_'+key)
        if not m: continue
        nodes=m.node_tree.nodes; links=m.node_tree.links
        p=nodes.get('Principled BSDF')
        tex=nodes.new('ShaderNodeTexImage');tex.location=(-550,340)
        base=np.array(list(bytes.fromhex(colors[key][0])),dtype='f')/255.
        # byte images expect their sRGB values
        fac=1.1 if key in ['track','rubber','pad','canvas'] else .42
        img=np.clip(base[None,None,:]*(1+(d-1)*fac)[:,:,None],0,1)
        if key not in ['haze','olive','Z20skin']: img=img[::2,::2]
        tex.image=new_image('Finish_'+key,img)
        links.new(tex.outputs['Color'],p.inputs['Base Color'])
        tex=nodes.new('ShaderNodeTexImage');tex.location=(-645,-80);tex.image=normal
        bump=nodes.new('ShaderNodeNormalMap');bump.location=(-295,-65)
        bump.inputs['Strength'].default_value=.73 if key in ['paint','light','shade'] else .95
        links.new(tex.outputs['Color'],bump.inputs['Color'])
        links.new(bump.outputs[0],p.inputs['Normal'])

def raw(m,attr,typ='f',stride=3,group='vertices'):
    v=getattr(m,group)
    x=np.empty(len(v)*stride,typ)
    v.foreach_get(attr,x)
    return x.reshape(-1,stride) if stride!=1 else x

def project(m,xyz):
    # Physical box projection instead of stretching along the long hull.
    norm=raw(m,'normal',group='polygons')
    axis=np.argmax(abs(norm),axis=1)
    loops=raw(m,'loop_total','i',1,'polygons')
    order=np.repeat(axis,loops)
    corners=xyz[raw(m,'vertex_index','i',1,'loops')]
    u=corners[np.arange(len(order)),(order+1)%3]
    v=corners[np.arange(len(order)),(order+2)%3]
    uv=m.uv_layers.new(name='PlateMap')
    uv.data.foreach_set('uv',(np.column_stack([u,v])/.97).astype('f').ravel())
    m.uv_layers.active=uv

def family(o):
    return o.parent.name if o.parent else o.name

def apply(scene,ao=True):
    groups={};seen=set()
    for o in scene.objects:
        if o.type!='MESH' or o.data in seen or not o.data.polygons: continue
        m=o.data;seen.add(m)
        xyz=raw(m,'co')
        if not m.uv_layers:project(m,xyz)
        groups.setdefault(family(o),[]).append(o)
    maps()
    if not ao: return
    rays=[]
    for j in range(24):
        z=(j+.5)/12-1;u=math.sqrt(1-z*z)
        rays.append(Vector((u*math.cos(2.399963*j),u*math.sin(2.399963*j),z)))
    for name,meshes in groups.items():
        verts=[];tris=[];offset=0
        for o in meshes:
            m=o.data;M=np.array(o.matrix_world)
            verts.append(raw(m,'co')@M[:3,:3].T+M[:3,3])
            tris.append(raw(m,'vertices','i',3,'loop_triangles')+offset)
            offset+=len(m.vertices)
        print('Cavity',name,offset,flush=True)
        tree=BVHTree.FromPolygons(np.vstack(verts).tolist(),np.vstack(tris).tolist(),all_triangles=True)
        for o in meshes:
            m=o.data;world=o.matrix_world;basis=world.to_3x3().inverted_safe().transposed()
            c=m.color_attributes.new(name='Ambient',type='BYTE_COLOR',domain='POINT')
            shade=np.ones((len(m.vertices),4),'f')
            for i,v in enumerate(m.vertices):
                n=(basis@v.normal).normalized()
                p=world@v.co+n*.003
                total=.0001;occ=0
                for r in rays:
                    w=r.dot(n)
                    if w<.01: continue
                    total+=w
                    hit=tree.ray_cast(p,r,.44)[3]
                    if hit is not None: occ+=w*(1-hit/.44)**2
                shade[i,:3]=(1-.49*occ/total)
            c.data.foreach_set('color',shade.ravel());m.color_attributes.active_color=c
        del tree
