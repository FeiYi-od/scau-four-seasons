# SPDX-License-Identifier: MIT
"""Source-space finishes. No external bitmaps, downloads or new colliders."""
from io import BytesIO
from PIL import Image
from scipy.ndimage import gaussian_filter
import numpy as np
from ridge import X0,X1,Z0,Z1,oneway,mask,GATE,U,V
from common import binary

def jpeg(v,quality):
    compressed=BytesIO()
    Image.fromarray(np.clip(v,0,255).astype('u1')).save(compressed,format='JPEG',quality=quality,optimize=True,subsampling=0)
    return compressed.getvalue()

def field(rng,w,h,scale):
    a=rng.standard_normal((h,w),dtype=np.float32)
    if scale:
        a=gaussian_filter(a,scale,mode='wrap')
        a/=max(.0001,a.std())
    return a

def mix(a,b,t):
    return a+(b-a)*t[...,None]

def seam(s,width,feather=.034):
    return mask((width+feather*.5-np.abs(s))/feather)

def repeat(s,period):
    return np.abs(s+period*.5-((s+period*.5)//period)*period-period*.5)

def chart(labels,geometry,contact):
    # Sample the original pre-JPEG mask at square 37.5 mm cell centres.
    # Keep the paving, kerb and drive codes distinct even though all three
    # currently use the hard mineral sound. No colour-to-material inference.
    step=.0375
    rows,cols=round((Z1-Z0)/step),round((X1-X0)/step)
    if rows%16 or cols%16:raise ValueError('Unaligned garden finish chart')
    ix=((np.arange(cols)+.5)*labels.shape[1]/cols).astype(int)
    iz=((np.arange(rows)+.5)*labels.shape[0]/rows).astype(int)
    pixels=labels[np.ix_(iz,ix)]
    # Same 16x16 de-duplicated blocks and little-endian two-bit samples as
    # the base atlas in scripts/campus/finishes.ts.
    tiles=pixels.reshape(rows//16,16,cols//16,16).transpose(0,2,1,3).reshape(-1,64,4)
    ink=tiles[:,:,0]|(tiles[:,:,1]<<2)|(tiles[:,:,2]<<4)|(tiles[:,:,3]<<6)
    blocks,index=np.unique(ink,axis=0,return_inverse=True)
    spec=dict(hosts=['surface.garden-ridge.*'],x=X0,z=Z0,cols=cols,rows=rows,step=step,
              palette=['grass','stone','stone','stone'],blocks=len(blocks))
    return binary(dict(schema=1,geometry=geometry,contact=contact,charts=[spec]),
                  index.astype('<u4').tobytes()+blocks.tobytes())

def ground(r,tree_roots):
    # Roughly 4 cm/pixel in the hand-off zone. All sharp edges are drawn
    # in road coordinates, independent of the height mesh's triangulation.
    w,h=2688,1344
    rng=np.random.default_rng(853584769)
    result=np.empty((h,w,3),'u1')
    labels=np.empty((h,w),'u1')
    fine=field(rng,w,h,0)
    cloud=field(rng,w,h,13)
    tuft=field(rng,w,h,1.25)
    grey=np.array([1,.99,.96],dtype='f4')
    roads=r.ways
    for first in range(0,h,96):
        j=slice(first,first+96)
        x,z=np.meshgrid((np.arange(w,dtype='f4')+.5)*(X1-X0)/w+X0,
                        (np.arange(first,first+96,dtype='f4')+.5)*(Z1-Z0)/h+Z0)
        q,u,t=fine[j],cloud[j],tuft[j]
        dx,dz=x-GATE[0],z-GATE[1]
        lx,ly=dx*U[0]+dz*U[1],dx*V[0]+dz*V[1]
        line=r.street['line'];shoulder=r.street['shoulder']
        main,ms=oneway(x,z,line)
        ms-=np.linalg.norm(np.subtract(line[0],line[1]))
        gate,gs=oneway(x,z,roads[854396418]+roads[854396419][1:2])
        front,fs=oneway(x,z,roads[856024876])
        rear,rs=oneway(x,z,[[99.05,447.3],[99.07,445.85],roads[856024877][-1]])
        back,bs=oneway(x,z,roads[853584769])
        foot=np.minimum(np.minimum(front-1.285,rear-1.115),back-1.15)
        way=np.where(back<np.minimum(front,rear),bs,np.where(front<rear,fs,rs))
        inside=main-shoulder['asphalt']
        border=np.minimum(inside,gate-2.49)
        kerb=np.minimum(main-shoulder['kerb'],gate-3.48)
        # Sun-bleached clumps, dark root collars and slightly worn margins.
        gr=1+.063*u+.059*t+.089*q
        for a,b in tree_roots:
            if z.min()-2.5<b<z.max()+2.5:
                gr*=1.-.41*np.exp(-((x-a)**2+(z-b)**2)*1.9)
        sod=np.stack([91*gr+3.3*t+2.7*u,120*gr+1.5*t,59*gr-2.2*u],axis=-1)
        edge=np.minimum(foot,kerb)
        sod=mix(sod,(116+8*q+9*u)[...,None]*[1.07,.90,.61],.50*mask((.29+t*.037-edge)/.3))
        # Cross-cut granite flags on both walks and the raised shoulders.
        line=repeat(way,.537)
        slab=176+6*q+2.7*t+4.3*u+4.8*np.sin(np.floor(way/.537)*7.28)
        slab-=36*seam(line,.013)+31*seam(foot+.16,.012)+14*seam(foot+.006,.036)
        slab-=10*seam(foot+.076,.074)+13*seam(foot+.647,.009)
        walk=slab[...,None]*[1.04,1.015,.959]
        paving=mask((.036-foot+t*.008)/.072)
        c=mix(sod,walk,paving)
        curb=166+4.5*q+2.6*u-32*seam(repeat(np.where(gate-2.49<inside,gs,ms),.83),.016)
        curb-=23*seam(border-.155,.012)+20*seam(kerb+.076,.013)
        sidewalk=mix(curb[...,None]*grey,walk,mask((.2-foot)/.3))
        shoulder=mask((.026-kerb)/.052)
        c=mix(c,sidewalk,shoulder)
        # Concrete drive meets a finer and darker forest track just inside
        # the gate. Fade into the surveyed street at the north edge.
        concrete=157+5*q+3*u+2.3*t
        concrete-=22*seam(repeat(gs+.40,3.6),.017)+9*seam(gate,.011)
        concrete-=5.5*np.exp(-((gate-1.02)*2.7)**2)
        macadam=79+6*q+1.7*t+1.4*u-3*np.cos(gate*4)
        fore=mask((inside-.07)/1.7)*mask((3.43-ly)/3.0)*mask((3.-gate)/.62)
        road=mix(macadam[...,None]*[.971,1.,1.022],concrete[...,None]*[1.04,1.016,.95],fore)
        road*=1-(.16*seam(border+.061,.059)+.10*seam(border+.148,.008))[...,None]
        drive=mask((.027-border+q*.005)/.054)
        c=mix(c,road,drive)
        # Joint across the gate axis, finished in lighter stone.
        cross=seam(ly+.18,.146)*mask((2.55-np.abs(lx))/.09)
        sill=174+3*q-27*seam(repeat(lx,1.005),.014)-16*seam(np.abs(ly+.18)-.118,.016)
        c=mix(c,sill[...,None]*grey,cross)
        labels[j]=np.select([cross>=.5,drive>=.5,shoulder>=.5,paving>=.5],[1,3,2,1],0)
        # Contact shadows are confined to the wall and plant beds. No
        # static baked sun direction, so day-night changes stay consistent.
        wall=np.maximum(np.abs(ly)-.23,np.maximum(2.54-np.abs(lx),np.abs(lx)-7.9))
        board=np.maximum(np.abs(lx-3.63)-.13,np.abs(ly-10.13)-4)
        rock=np.hypot((x-101.59)*.87,(z-462.25)*1.4)-.85
        ao=np.minimum(np.minimum(wall,board),rock)
        shade=1.-.37*np.exp(-np.maximum(ao,0)*6)
        result[j]=np.clip(c*shade[...,None],0,255).astype('u1')
    return jpeg(result,76),labels

def mineral():
    rng=np.random.default_rng(705)
    q=field(rng,256,256,0)
    t=field(rng,256,256,2.8)
    f=field(rng,256,256,10)
    return jpeg(np.repeat(np.clip(230+11*q+5.3*t+3.4*f,143,255)[...,None],3,axis=2),83)

def colors(o):
    c=np.repeat(o.rgb[:,None,:],3,axis=1)
    if o.name=='景石 · 林风石':
        # Use veins embedded in the rock's own coordinates. Keep its warm
        # ochre and its source lettering instead of a uniform orange fill.
        x,y,z=(o.p-np.array([101.59,1.38,462.15])).transpose(2,0,1)
        l=.93*y-.24*x+.11*np.sin(x*3.1+z*2.8)+.04*np.sin(y*9.-z*3.4)
        vein=np.exp(-np.square(np.sin(9.36*l)/.17))
        sand=.85+.115*np.sin(l*12.13)+.045*np.cos(l*28.71)+.04*np.sin(43*x+37*y-21*z)
        c=c*sand[...,None]*[1.17,1.42,6.35]+vein[...,None]*[.15,.12,.069]
        c*=np.clip(.97+.23*y,.62,1.20)[...,None]
    elif o.name.startswith(('美人靠','亭柱')):
        c*=np.array([1.5,1.71,1.55])
    elif o.name.startswith(('台基','石阶','台阶','栏板','景石','北阶','左墙','题名墙')):
        c*=1.17
    return np.clip(c,0,1)
