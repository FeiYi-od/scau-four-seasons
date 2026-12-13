# SPDX-License-Identifier: GPL-3.0-only
"""Rebuild only the south library name stone, in the linked object's local frame.
Reference: build/libdetail/reference-0.jpg. Letter forms retained from libdetail.
"""
import bpy, bmesh
import math
import numpy as np
from mathutils import Vector, noise
from mathutils.geometry import delaunay_2d_cdt

NAME = '图书馆 · 南入口｜馆名石'
# Traced break points of the shoulder, crown and narrow foot, local metres.
PROFILE = [(-1.34,-.08),(1.36,-.08),(1.35,.26),(1.28,.4),(1.27,.57),
           (1.31,.66),(1.26,.78),(1.25,1.19),(1.275,1.67),(1.245,1.89),
           (1.18,1.972),(.98,2.038),(.72,2.103),(.57,2.208),(.38,2.353),
           (.17,2.452),(.04,2.478),(-.15,2.456),(-.32,2.407),(-.66,2.432),
           (-.94,2.486),(-1.117,2.491),(-1.254,2.42),(-1.284,2.272),
           (-1.273,2.0),(-1.321,1.695),(-1.34,1.23),(-1.315,.88),(-1.34,.38)]

def n(x,y,z):
    return noise.noise(Vector((x+1.87,y-3.27,z+4.52)),noise_basis='PERLIN_NEW')

def stone_mat(ink=False):
    m=bpy.data.materials.new('南馆 · 石刻墨底' if ink else '南馆 · 风化花岗岩')
    m.use_nodes=True
    tree=m.node_tree
    def node(t,x,y):
        p=tree.nodes.new('ShaderNode'+t);p.location=(x,y);return p
    def setv(sock,v):
        if hasattr(v,'node'):tree.links.new(v,sock)
        else:sock.default_value=v
    def mix(a,b,f,y,mode='MIX',x=-680):
        p=node('MixRGB',x,y);p.blend_type=mode
        for i,v in enumerate((f,a,b)):setv(p.inputs[i],v)
        return p.outputs[0]
    coord=node('TexCoord',-1850,0).outputs['Object']
    def tex(scale,det,y):
        p=node('TexNoise',-1630,y)
        setv(p.inputs['Vector'],coord)
        for key,v in [('Scale',scale),('Detail',det),('Roughness',.62),('Distortion',.16)]:
            setv(p.inputs[key],v)
        return p.outputs[0]
    def ramp(f,keys,y):
        p=node('ValToRGB',-1230,y);setv(p.inputs[0],f)
        r=p.color_ramp;r.elements.remove(r.elements[1])
        for i,(pos,c) in enumerate(keys):
            e=r.elements.new(pos) if i else r.elements[0];e.position=pos;e.color=(*c,1)
        return p.outputs[0]
    bs=next(i for i in tree.nodes if i.type=='BSDF_PRINCIPLED')
    bs.location=(470,0)
    fine=tex(154,2,-340)
    if ink:
        colour=ramp(fine,[(.24,(.009,.008,.007)),(.73,(.04,.035,.03))],0)
        height=fine
    else:
        cloud=tex(1.67,5,780);coarse=tex(9.4,4,410);grain=tex(41,3,40)
        shade=ramp(cloud,[(.24,(.154,.143,.124)),(.42,(.255,.249,.223)),
                    (.55,(.339,.326,.298)),(.74,(.395,.376,.337))],870)
        mineral=ramp(coarse,[(.24,(.38,.31,.23)),(.48,(.78,.77,.73)),(.69,(1.,.99,.97))],565)
        flecks=ramp(fine,[(.26,(.13,.107,.08)),(.385,(.49,.475,.44)),
                     (.5,(.79,.78,.77)),(.67,(1.,1.,1.))],-100)
        clumps=ramp(grain,[(.32,(.19,)*3),(.58,(.82,)*3)],235)
        v=node('Attribute',-710,-320);v.attribute_name='裂隙'
        base=mix(shade,mineral,.56,640,'MULTIPLY')
        base=mix(base,flecks,clumps,380,'MULTIPLY',-380)
        colour=mix(base,(.035,.028,.019,1),v.outputs['Fac'],305,'MIX',-90)
        height=mix(grain,fine,.65,-570)
    bump=node('Bump',105,-270);setv(bump.inputs['Height'],height)
    setv(bump.inputs['Strength'],.32 if not ink else .23)
    setv(bump.inputs['Distance'],.0027 if not ink else .0011)
    setv(bs.inputs['Normal'],bump.outputs[0]);setv(bs.inputs['Base Color'],colour)
    setv(bs.inputs['Roughness'],.84 if not ink else .68)
    m.diffuse_color=(.026,.023,.019,1) if ink else (.27,.26,.234,1)
    return m

def fissure(x,z):
    # Broken seams on crown and shoulder, without drawing across the lettering.
    d=np.full_like(x,10.)
    for path in [[(-.73,2.55),(-.76,2.19),(-.71,2.082),(-.738,1.952),(-.708,1.807)],
                 [(-.39,2.495),(-.361,2.31),(-.233,2.187),(.066,2.045),(.304,1.986)],
                 [(-.976,1.878),(-.637,2.04),(-.448,2.123),(-.23,2.188),(.233,2.397)],
                 [(.366,2.417),(.412,2.264),(.448,2.12),(.424,1.908)],
                 [(1.28,.786),(1.144,.681),(1.05,.624),(.905,.628)],
                 [(1.303,.206),(1.103,.312),(.992,.291),(.797,.339)]]:
        for (a,b),(c,e) in zip(path,path[1:]):
            u,v=c-a,e-b
            t=np.clip(((x-a)*u+(z-b)*v)/(u*u+v*v),0.,1.)
            d=np.minimum(d,(x-a-t*u)**2+(z-b-t*v)**2)
    return np.sqrt(d)

def apply():
    ob=bpy.data.objects[NAME]
    if ob.get('R22_石刻'):return ob
    old=ob.data
    rng=np.random.default_rng(2265)
    loop=[]
    for a,b in zip(PROFILE,PROFILE[1:]+PROFILE[:1]):
        for x,z in np.linspace(a,b,math.ceil(math.dist(a,b)/.017),endpoint=False):
            loop.append((x,z))
    # Separate the cap triangles of the original inscription from its raised sides.
    pts=[];glyph=[];idx={}
    for p in old.polygons:
        if p.material_index!=1 or p.normal.y>-.999:continue
        tri=[]
        for i in p.vertices:
            if i not in idx:
                x,_,z=old.vertices[i].co
                idx[i]=len(pts)
                pts.append(((x-13.47)*1.28-.098,(z-1.28)*1.43+1.367))
            tri.append(idx[i])
        glyph.append(tri)
    if not glyph:raise ValueError('Missing library inscription cap')
    boundary=list(range(len(pts),len(pts)+len(loop)))
    pts.extend((x*.932,(z-1.2)*.94+1.2) for x,z in loop)
    grid=np.mgrid[-1.29:1.29:.016,0:2.49:.016].reshape(2,-1).T
    grid+=rng.uniform(-.006,.006,grid.shape)
    pts.extend(grid.tolist())
    v,_,faces,sources,_,tags=delaunay_2d_cdt(list(map(Vector,pts)),[],[boundary]+glyph,1,.00005)
    mapping={j:i for i,js in enumerate(sources) for j in js}
    lip=[mapping[j] for j in boundary]
    xyz=[];polys=[];mats=[];smooth=[]
    def face(f,material=0,s=True):
        polys.append(f);mats.append(material);smooth.append(s)
    def worn(x,z):
        return .031*n(x*2.8,0,z*2.8)+.009*n(x*10,4,z*10)+.003*n(x*23,5,z*23)
    for x,z in v:
        edge=max(0,abs(x)-1.,z-2.027)/.4
        xyz.append((x,-.477+worn(x,z)*(1+1.8*edge)+.015*edge**2,z))
    # CDT origin IDs can flood through almost degenerate input strokes.
    # Classify centroids against the actual filled font cap independently.
    from mathutils.bvhtree import BVHTree
    letters=BVHTree.FromPolygons([(x,z,0.) for x,z in pts[:boundary[0]]],glyph,all_triangles=True)
    below={};edges={}
    for f,labels in zip(faces,tags):
        if 0 not in labels:continue
        centre=(v[f[0]]+v[f[1]]+v[f[2]])/3.
        if letters.find_nearest((centre.x,centre.y,0.),.000015)[0] is None:
            face(f);continue
        for i in f:
            if i not in below:
                x,y,z=xyz[i];below[i]=len(xyz)
                xyz.append((x,y+.009+.002*n(x*37,1,z*37),z))
        face([below[i] for i in f],1)
        for i,j in zip(f,f[1:]+f[:1]):
            if (j,i) in edges:del edges[j,i]
            else:edges[i,j]=1
    for i,j in edges:face([i,j,below[j],below[i]],0,False)
    # Weathered roll-over into a much rougher broken edge, asymmetric in depth.
    for scale,y in [(.955,-.449),(.977,-.405),(.99,-.348),(1.,-.263),(1.006,-.17),
                    (1.01,-.064),(1.012,.038),(1.005,.15),(.99,.26),(.975,.356),(.942,.433),(.88,.474)]:
        ring=[]
        for j,(x,z) in enumerate(loop):
            k=min(1.,(y+.49)*6.)
            r=scale+k*(.041*n(3*x,3*y,3*z)+.014*n(12*x,12*y,12*z)+.006*n(32*x,32*y,32*z))
            r+=.014*n(5*x,1,5*z)
            # Blend the irregular front surface into the rougher side.
            taper=max(0,1.-(y+.45)/.21)
            rim_y=xyz[mapping[boundary[j]]][1]+.477
            roll=(1.-taper)*(.05*n(x*4,y*3,z*4)+.014*n(x*15,y*3,z*15))+taper*rim_y
            ring.append(len(xyz))
            xyz.append((x*r,y+roll,1.2+(z-1.2)*r))
        for j in range(len(loop)):face([lip[j],lip[j-1],ring[j-1],ring[j]])
        lip=ring
    face(lip[::-1],0,False)
    coords=np.array(xyz);x,y,z=coords.T
    d=fissure(x+.007*np.sin(57*z)+.005*np.sin(87*z),z+.006*np.sin(45*x))
    amount=np.clip((-.23-y)*5.,0.,1.)*(.45*np.exp(-d*125)+.16*np.exp(-d*22))
    y+=amount*.019
    # Deform front and shoulder together to avoid an artificial inner straight rim.
    for j,(xx,yy,zz) in enumerate(xyz):
        q=min(1,max(0,abs(xx)-.92,zz-1.865)*3)
        w=(.016*n(4*xx,yy,4*zz)+.009*n(14*xx,yy,14*zz))*q
        x[j]+=xx*w;z[j]+=(zz-1.2)*w
    coords+=np.array([13.47,-39.64,.065])
    mesh=bpy.data.meshes.new(NAME+' · R22')
    mesh.from_pydata(coords.tolist(),[],polys)
    mesh.materials.append(stone_mat());mesh.materials.append(stone_mat(True))
    mesh.polygons.foreach_set('material_index',np.asarray(mats,dtype=np.int32))
    mesh.polygons.foreach_set('use_smooth',np.asarray(smooth,dtype=bool))
    mesh.attributes.new('裂隙','FLOAT','POINT').data.foreach_set('value',amount.astype(np.float32))
    # Remove unused CDT points beyond the contour or above recessed faces.
    bm=bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.delete(bm,geom=[v for v in bm.verts if not v.link_edges],context='VERTS')
    seams=[e for e in bm.edges if e.is_boundary]
    if seams:
        bmesh.ops.holes_fill(bm,edges=seams,sides=6)
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    ob.data=mesh;ob['R22_石刻']='馆方照片估形，保留原行楷字形，凹刻约九毫米'
    if old.users==0:bpy.data.meshes.remove(old)
    return ob
