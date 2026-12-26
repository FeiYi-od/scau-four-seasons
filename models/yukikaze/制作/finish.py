# SPDX-License-Identifier: GPL-3.0-only
"""Procedural albedo for Yukikaze, with paint colours in display sRGB.
This module generates the two maps in memory; the GLB and Blend are self-contained.
"""
from pathlib import Path
import math,struct,zlib,tempfile
import bpy as b
import numpy as np
from parts import rgb
from math import pi

def stamp(name,array,rough,metal):
    a=np.asarray(np.clip(array,0,255),dtype='u1')
    h,w,_=a.shape
    def chunk(key,data):
        return struct.pack('>I',len(data))+key+data+struct.pack('>I',zlib.crc32(key+data))
    header=struct.pack('>IIBBBBB',w,h,8,2,0,0,0)
    idat=zlib.compress(b''.join(b'\0'+line.tobytes() for line in a[::-1]),4)
    stream=b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',header)+chunk(b'IDAT',idat)+chunk(b'IEND',b'')
    with tempfile.TemporaryDirectory() as td:
        path=Path(td)/(name+'.png');path.write_bytes(stream)
        im=b.data.images.load(str(path));im.pack()
    im.filepath_raw='//'+name+'.png'
    mat=b.data.materials.new(name);mat.use_nodes=True
    nt=mat.node_tree;bs=nt.nodes.get('Principled BSDF')
    mat.roughness=bs.inputs['Roughness'].default_value=rough
    mat.metallic=bs.inputs['Metallic'].default_value=metal
    t=nt.nodes.new('ShaderNodeTexImage');t.image=im;t.location=(-710,420);t.extension='EXTEND'
    nt.links.new(t.outputs['Color'],bs.inputs['Base Color'])
    mat.diffuse_color=rgb('6B7880' if 'Steel' in name else '8D6247')
    return mat

def noise(rng,w,h,dx,dy):
    nx=math.ceil(w/dx)+1;ny=math.ceil(h/dy)+1
    field=rng.uniform(-1,1,(ny,nx)).astype('f')
    def mix(A,l,d):
        u=np.arange(l,dtype='f')/d
        k=u.astype(int)
        t=u-k;t=(t*t*(3-2*t)).astype('f')
        return A[:,k]*(1-t)+A[:,k+1]*t
    return mix(mix(field,w,dx).T,h,dy).T

def field(size):
    w,h=size
    return ((np.arange(w,dtype='f')+.5)/w*120-60)[None,:],((np.arange(h,dtype='f')+.5)/h*12-4.5)[:,None]

def sides():
    w,h=5760,576
    rng=np.random.default_rng(256)
    x,z=field((w,h));zbar=z-.003*np.sin(x*3)
    sheer=np.where(x<-15.3,5.1+1.65*(np.maximum(0,-x-30)/29.25)**2,2.8+.37*(np.maximum(0,x-46)/13.25)**2)
    # A narrow dark boot stripe and sun-faded, slightly uneven topcoat.
    boot=(zbar<.162)&(zbar>-.17)
    color=np.where((zbar>0)[:,:,None],np.array([107.,121.,130.],'f'),np.array([143.,56.,43.],'f'))
    color=np.where(boot[:,:,None],np.array([41.,47.,49.],'f'),color)
    broad=noise(rng,w,h,102,38)
    drain=noise(rng,w,h,3,51)
    fine=noise(rng,w,h,1,1)
    tone=broad*3.2+drain*2.8+fine*2.3+noise(rng,w,h,21,18)*2.3
    # Stepped, alternating plates with a slight occlusion and lit edge.
    row=np.floor((z+.26)/1.155)
    u=(x+row*2.34+1.23)%5.681
    v=(z+.26)%1.155
    tone+=3.48*np.sin(row*416.7+np.floor((x+row*2.34+1.23)/5.681)*211.1)
    tone+=np.where((u<.027)|(v<.021),-10,np.where((u<.054)|(v<.043),6,0))
    tone-=((v<.092)&(v>.071)&((x%.171)<.025))*8.
    tone+=np.clip((z-.7)*2.64,-13,8)
    tone-=np.exp(-((z-.06+drain*.054)/.27)**2)*(11+fine*4)
    tone+=np.exp(-((z-.226+drain*.026)/.047)**2)*(9+4*fine)
    tone-=np.exp(-abs(sheer-z)/.16)*17
    streak=np.zeros((h,w),'f')
    for q in np.arange(-48,55.9,1.884):
        for height in ([2.17,3.91] if q< -15.43 else [1.988]):
            u0=int((q+60)*48);idx=slice(u0-15,u0+16)
            a=x[:,idx]-q
            d=height+max(0,(-q-38)*.042)-z
            local=(np.exp(-(a/.157)**2)*np.exp(-np.maximum(0,d)*1.9)*(d>0))
            fine_lines=np.exp(-((abs(a)-.12)/.036)**2)*np.exp(-np.maximum(0,d)*1.35)*(d>.06)
            streak[:,idx]+=(.6*local+.48*fine_lines)*rng.uniform(.39,1.1)
    tone-=streak*14
    color=color+tone[:,:,None]+streak[:,:,None]*np.array([9,-3,-11],'f')
    # Painted freeboard ticks near the ends. Decorative only.
    for x0 in (-52.5,55.32):
        for j in range(13):
            u0=int((60+x0)*48);v0=int((4.5+j*.17-.87)*48)
            color[v0:v0+2,u0:u0+(10 if j%2==0 else 6)]=[221,216,189]
    return stamp('Yuki_Steel',color,.59,.135)

def deck():
    w,h=4096,416
    rng=np.random.default_rng(1247)
    x,z=field((w,h));y=z-1.5
    deck=noise(rng,w,h,61,19)*3.3+noise(rng,w,h,3,9)*2.1+noise(rng,w,h,1,1)*2.8
    deck+=np.floor(((x+44.1)/1.45))%3*2.6
    deck-=np.where(((x+44.1)%1.45)<.064,11,0)
    # Project nearby fittings onto the deck. Do not bake moving barrels or doors.
    occlusion=np.zeros((h,w),'f')
    for obj in b.context.scene.objects:
        if obj.type!='MESH' or obj.name.startswith(('Door_','Rig_','Seat_','Shell_Slide','Shell_Port','Shell_Starboard','Shell_01_Hull')):continue
        pts=np.empty(len(obj.data.vertices)*3,dtype='f');obj.data.vertices.foreach_get('co',pts)
        xx,yy,zz=(pts.reshape(-1,3)@np.asarray(obj.matrix_world.to_3x3()).T+np.asarray(obj.matrix_world.translation)).T
        elev=zz-np.where(xx<-15.3,5.1+1.65*(np.maximum(0,-xx-30)/29.25)**2,2.8+.37*(np.maximum(0,xx-46)/13.25)**2)
        ok=(elev>.03)&(elev<2.1)&(abs(yy)<5.92)&(abs(xx)<59.95)
        np.maximum.at(occlusion,(((yy[ok]+6)*h/12).astype('i'),((xx[ok]+60)*w/120).astype('i')),np.exp(-elev[ok]*.8))
    for d in (1,2,4):
        occlusion=np.maximum.reduce([occlusion,*[np.roll(occlusion,l,dim)*.78 for l in (-d,d) for dim in (0,1)]])
    def blur(o,d):
        for k in range(2):
            for dim in (0,1):o=sum(np.roll(o,i,dim) for i in range(-d,d+1))/(2*d+1)
        return o
    deck-=blur(occlusion,4)*31+blur(occlusion,18)*26
    for k,r in [(-33.82,1.78),(40.68,1.78),(-28.673,1.16),(-1.116,1.59),(15.87,1.59)]:
        deck-=np.exp(-np.maximum(0,np.hypot(x-k,y)-r)*6)*29
    for x0,L,width in [(-21.3,4.04,2.66),(-10.18,3.85,2.21),(8,4.26,2.07),(31.62,5.38,2.84),(21.93,2.7,1.77)]:
        deck-=np.exp(-np.hypot(np.maximum(0,abs(x-x0)-L),np.maximum(0,abs(y)-width))*5)*28
    color=np.array([134,91,61],dtype='f')+deck[:,:,None]
    return stamp('Yuki_Deck',color,.71,.045)

def uv(ob,idx):
    m=ob.data
    layer=m.uv_layers.new(name='Ship')
    a=np.empty(len(m.vertices)*3,'f');m.vertices.foreach_get('co',a)
    p=a.reshape(-1,3)[:,[0,idx]]
    p=(p+np.array([60,4.5 if idx==2 else 6],'f'))/np.array([120,12],'f')
    ids=np.empty(len(m.loops),'i4');m.loops.foreach_get('vertex_index',ids)
    layer.data.foreach_set('uv',p[ids].ravel())

def apply(scene):
    # Colour grouping for painted steel, oiled timber, dull alloys and rubber.
    palette={
    'Sasebo grey':('65727A',.12,.62),'Whaleback':('515F69',.16,.64),'Hull shadow':('4C5A63',.12,.68),
    'Metal coping':('939C9C',.4,.43),'Locker':('778688',.10,.57),'Non skid':('485450',.09,.73),
    'Life ring':('BB4731',.02,.61),'Yuki_Br_gray':('65727A',.12,.62),'Yuki_Br_light':('829094',.18,.52),
    'Yuki_Br_paint':('4A595F',.12,.62),'Yuki_Br_railwood':('AD7142',.04,.45),'Yuki_Br_seam':('834A2D',.1,.48),
    'Yuki_Br_brass':('B0844E',.66,.36),'Yuki_Br_steel':('414F55',.16,.66),'Yuki_Br_lens':('19363C',.4,.16),
    'Rig_YK_Hull':('637079',.14,.6),'Rig_YK_Top':('546470',.14,.64),'Rig_YK_Lip':('8D9C9F',.24,.47),
    'Rig_YK_Canvas':('C9BFA6',.01,.89),'Rig_YK_Blued':('203239',.57,.29),'Rig_YK_Deep':('32434C',.21,.52)}
    # Alloy, nickel, upholstery and enamel finishes follow the project art library.
    palette.update({'Rig_YK_Iron':('576066',.712,.25),'Rig_YK_Chrome':('BDC5CD',.785,.195),
    'Rig_YK_Steel':('939AA2',.803,.244),'Rig_YK_Ivory':('E3D7C0',.008,.603),
    'Yuki_Br_nickel':('B4A990',.66,.286),'Yuki_Br_ivory':('E3D7C0',.008,.603),
    'Yuki_Br_edge':('A4A7A9',.62,.337),'Yuki_Br_rubber':('1D1F23',0,.571),
    'Yuki_Br_canvas':('494744',0,.788),'Yuki_Br_black':('12161B',0,.771)})
    for name,(hexcode,metal,rough) in palette.items():
        mat=b.data.materials.get(name)
        if not mat:continue
        s=mat.node_tree.nodes.get('Principled BSDF')
        mat.diffuse_color=s.inputs['Base Color'].default_value=rgb(hexcode)
        mat.metallic=s.inputs['Metallic'].default_value=metal
        mat.roughness=s.inputs['Roughness'].default_value=rough
    hull=sides()
    for name in ('Shell_Port','Shell_Starboard'):
        o=scene.objects[name];uv(o,2)
        for p in o.data.polygons:p.material_index=0
        o.data.materials.clear();o.data.materials.append(hull)
    o=scene.objects['Shell_01_Hull'];uv(o,1)
    d=deck()
    for i,m in enumerate(o.data.materials):
        if m.name in ('Linoleum','Deck stain A','Deck stain B'):o.data.materials[i]=d
    scene['ArtReference']='Wushan engine · 6acf2f6 · daylight vehicle study'
