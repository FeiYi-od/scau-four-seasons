# SPDX-License-Identifier: MIT
"""Bake subpixel text from the shipped source triangles, never from a screenshot.
Only the ink is static. The screen keeps its material, light and texture filtering.
"""
import base64
import numpy as np
from PIL import Image,ImageDraw
from fixed import require
from collections import defaultdict

def course(a):
    name=a.resource.objects.get(a.source(),{}).get('name','')
    return a.resource.key=='eastlab' and name.startswith('423 · 课程内容 ') and len(a.index)>100

def card(group,folder):
    paint=group[0]
    require(paint.material['name']=='paint' and paint.repeated,'Not an instanced display')
    tri=paint.local[paint.index]
    u,v=tri[[4,5]][:,:,[2,1]].reshape(-1,2).min(0)
    w,h=tri[[4,5]][:,:,[2,1]].reshape(-1,2).max(0)-[u,v]
    require(.52<w<.54 and .29<h<.31 and
        not set(paint.index[[4,5]].flat)&set(paint.index[[0,1,2,3,*range(6,12)]].flat),'Panel is no longer separable')
    nx,ny=768,432
    ss=4
    image=Image.new('P',(nx*ss,ny*ss),0)
    brush=ImageDraw.Draw(image)
    palette=[]
    # Frame first, then inks, then the small self-lit accents. Keep the
    # triangulated text and diagrams disconnected even at a shared vertex.
    layers=[]
    for a in group:
        emissive=a.material['name']=='light'
        rgb=np.rint(a.attrib('COLOR_0')[a.index[:,0],:3]*255.).astype('u1')
        pts=a.local[a.index]
        positions=np.rint(((pts[:,:,[2,1]]-[u,v])/[w,h])*(nx*ss,ny*ss)-.5).astype(int)
        require(a.copies==paint.copies and np.allclose(a.matrix[1],paint.matrix[1]),'Detached screen')
        for i in range(len(a.index)):
            if not emissive and i<12 and i not in (4,5):continue
            ink=(*rgb[i].tolist(),255 if emissive else 0)
            if ink not in palette:palette.append(ink)
            xy=positions[i]
            if abs(np.linalg.det((xy[1:]-xy[0]).astype(float)))<1:continue
            layers.append((int(emissive),-round(float(np.mean(pts[i,:,0]-.00599*pts[i,:,2])),4),palette.index(ink),xy.ravel().tolist()))
    for _,__,index,q in sorted(layers,key=lambda r:r[:2]):brush.polygon(q,fill=index)
    # Downsample in linear space. Colour and emissive coverage are independent.
    table=np.asarray(palette,dtype='u1')
    planes=[]
    for channel in table.T:
        im=Image.fromarray(channel[np.asarray(image)]).resize((nx,ny),Image.Resampling.BOX)
        planes.append(np.asarray(im))
    p=np.stack(planes,axis=-1)
    # Lossless palette over the averaged texels. The most common codes
    # come first so uniform areas compress well in the regional sidecar.
    codes,labels=np.unique(p.reshape(-1,4).view('<u4'),return_inverse=True)
    pixels=labels.ravel()
    order=np.argsort(-np.bincount(pixels),kind='stable')
    pixels=np.argsort(order)[pixels]
    width=1 if len(codes)<=256 else 2
    require(len(codes)<65536,'Display palette overflow')
    if folder:
        out=np.clip(p[:,:,:3]/255.+np.array([.57,.68,.74])*p[:,:,3:]/255.,0.,1.)**.4545*255.
        Image.fromarray(out[::-1].astype('u1')).save(folder/(paint.node['name']+'.png'))
    return dict(node=paint.node['name'],size=[nx,ny],rect=[round(float(x),6)for x in (u,v,w,h)],
        inks=base64.b64encode(codes[order].astype('<u4').tobytes()).decode(),
        pixels=base64.b64encode(pixels.astype('u1'if width==1 else'<u2').tobytes()).decode(),
        meshes=[[a.material['name'],len(a.index),len(a.local),a.copies]for a in group])

def bake(m,folder):
    nodes=defaultdict(list)
    for a in m.parts():
        if course(a):nodes[a.node['name']].append(a)
    return [card(group,folder)for group in nodes.values()]
