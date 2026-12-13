# SPDX-License-Identifier: GPL-3.0-only
"""J06, two visitors pause below the western portico. Wushan_P / 24 fps.

Run animate(scene, 6, 52, 195). Stored as ordinary keyed relative shapes on
the two existing, single-user scans. No frame callbacks, evaluated scripts,
new objects or external data. All positions are in the visitors' local
metre systems, +Z up, -Y forward. The ground fit is specific to this shot.
"""
from math import sin, cos, pi, radians, atan2, sqrt
import numpy as np

_NAMES=('城中 · 路人.008','城中 · 路人.009')
_TAG='J06 · 回望与驻足'

def _ease(x):
    t=np.clip(x,0.,1.)
    return t*t*(3.-2.*t)

def _mix(a,b,t):
    return a+(b-a)*t[:,None]

def _rot(p,c,pitch=0.,bank=0.,yaw=0.):
    a,b=cos(pitch),sin(pitch)
    d,e=cos(bank),sin(bank)
    f,g=cos(yaw),sin(yaw)
    mat=np.array(((f*d,f*e*b-g*a,f*e*a+g*b),
                  (g*d,g*e*b+f*a,g*e*a-f*b),
                  (-e,d*b,d*a)))
    return (p-c)@mat.T+c

def _track(t,markers):
    for (a,va),(b,vb) in zip(markers,markers[1:]):
        if t<=b:return va+(vb-va)*_ease((t-a)/(b-a))
    return markers[-1][1]

# Measured centres of the bent, trailing leg on scan 009.
_H=np.array([-.091,-.048,.845])
_K=np.array([-.112,.020,.455])
_A=np.array([-.084,.258,.153])
_L1=np.linalg.norm(_K-_H)
_L2=np.linalg.norm(_A-_K)

def _flex(a,b):
    # Flexion measured about local X. Preserve the length of the two segments.
    return atan2(a[1]*b[2]-a[2]*b[1],np.dot(a[1:],b[1:]))

def _closing_step(p,body,move,t):
    # Front foot stays put. Moving foot leaves the toe, clears the paving,
    # then settles on a measured 10% descending grade. Ankle rotation is
    # applied to the complete shoe, independently of lower-leg rotation.
    f=float(np.clip((t-.09)/.70,0,1))
    run=_ease(f)
    arc=sin(pi*f)**2
    angle=-.502*_ease((f-.16)/.85)+.025*arc
    ankle=_A+np.array((-.007*run,-.224*run,.049*arc-.072745*run))
    hip=_H+move
    axis=ankle-hip
    length=np.linalg.norm(axis)
    axis/=length
    along=(_L1*_L1-_L2*_L2+length*length)/(2*length)
    bend=_K-_H
    bend=bend-np.dot(bend,axis)*axis
    bend/=max(np.linalg.norm(bend),1.e-9)
    knee=hip+along*axis+sqrt(max(.0002,_L1*_L1-along*along))*bend
    x,y,z=p.T
    upper=_rot(p,_H,_flex(_K-_H,knee-hip))+move
    lower=_rot(p,_A,_flex(_K-_A,knee-ankle))+(ankle-_A)
    foot=_rot(p,_A,angle)+(ankle-_A)
    leg=_mix(foot,lower,_ease((z-.176)/.145))
    leg=_mix(leg,upper,_ease((z-.368)/.194))
    # Blend into the existing pelvis; the hanging hand beside it stays with
    # the shoulder. The right ankle and forefoot keep their exact coordinates.
    w=_ease((.002-x)/.020)*(1.-_ease((z-.559)/.278))
    return _mix(body,leg,w)

def _pose(p,person,t):
    x,y,z=p.T
    def curve(*q):return _track(t,q)
    if person==0:
        # Shift onto the forward foot. Raise the gaze to the roofline, glance
        # left and then follow the adjacent wing with a softer turn.
        balance=curve((0,.66),(.94,-.67),(1.77,-.49),(3.36,.59),(4.19,.40),(5.8,-.64),(6.55,-.5))
        move=np.array([.040*balance,.051*balance,-.006*(1.-balance**2)])
        torso=curve((0,1.5),(1.39,6.9),(2.32,5.8),(3.38,12.8),(4.37,11.9),(5.66,6.0),(6.3,7.4))
        look=curve((0,-4),(1.02,8),(1.47,6.5),(2.37,6.1),(3.07,17),(3.49,15),
                   (4.12,16),(4.94,5.6),(5.75,11),(6.3,10))
        tilt=curve((0,-2),(.98,9),(1.92,14.5),(2.47,13),(3.29,5.2),(4.22,5.6),(5.48,11.8),(6.27,10.))
        inhale=sin(2*pi*t/3.66+.4)
        centre=(.026,-.039,1.502)
        neck=_ease((z-1.397)/.160)*(1.-_ease((abs(x-.026)-.084)/.114))
        pitch=curve((0,.054),(1.24,-.001),(2.47,-.019),(3.71,.028),(4.82,.011),(5.86,-.016),(6.31,-.009))+.005*inhale
        bank=-balance*.007
        leg=_ease((z-.17)/.745)
        # Bent forearm and phone move together, with the elbow as pivot.
        lift=curve((0,.0),(1.17,1.9),(2.26,1.3),(3.56,-2.3),(4.44,-1.1),(5.68,1.1),(6.4,1.25))
        arm=_ease((-y-.126)/.11)*_ease((z-1.01)/.112)*(1.-_ease((z-1.365)/.047))*_ease((.142-x)/.11)
        q=_mix(p,_rot(p,(-.214,-.121,1.127),-radians(lift)),arm)
    else:
        balance=curve((0,0),(.36,1.),(.74,.87),(1.38,.03),(2.81,-.43),(3.88,.47),(4.57,.35),(5.80,-.37),(6.27,-.31))
        step=_ease(t/.79)
        move=np.array((.040*balance,-.093*step-.035*balance,-.014*step+.008*balance))
        torso=curve((0,-1.6),(.71,4.2),(1.43,1.8),(2.30,1.4),(3.42,-6.8),(4.29,-5.5),(5.31,2.9),(6.4,2.25))
        look=curve((0,1),(.66,3),(1.75,8.5),(2.61,6.7),(3.13,-14.2),(3.58,-12.1),(4.12,-13.4),(4.76,3.2),(5.16,1.7),(6.3,5.3))
        tilt=curve((0,1.5),(.74,3.),(1.71,10.7),(2.29,9.8),(2.96,4.3),(3.45,5.1),(4.2,3.7),(5.45,12.4),(6.44,10.4))
        inhale=sin(2*pi*t/3.14-1.2)
        centre=(.0,-.066,1.395)
        neck=_ease((z-1.307)/.185)
        pitch=curve((0,0),(.49,.022),(1.45,-.032),(2.71,-.038),(3.79,-.009),(5.46,-.025),(6.5,-.015))+.005*inhale
        bank=-balance*.021
        leg=_ease((z-.14)/.738)
        swing=curve((0,0),(.47,2.4),(.91,-.74),(1.26,.44),(2,.12),(3.5,-.51),(5.12,.61),(6.2,.32))
        arm=_ease((abs(x)-.117)/.084)*_ease((z-.613)/.071)*(1.-_ease((z-1.018)/.316))
        q=_mix(p,_rot(p,(.0,-.025,1.314),radians(swing)),arm*np.sign(x))
    q=_mix(q,_rot(q,centre,-radians(tilt),.006*inhale,radians(look)),neck)
    w=_ease((z-.653)/.492)
    q=_mix(q,_rot(q,(.0,-.009,.898),pitch,bank,radians(torso)),w)
    q+=move*leg[:,None]
    q[:,2]+=w*(.00255*inhale)
    if person==1:q=_closing_step(p,q,move,t)
    return q

def _animate_one(ob,person,first,last):
    me=ob.data
    p=np.empty((len(me.vertices),3),np.float32)
    me.vertices.foreach_get('co',p.ravel())
    p=p.astype(float)
    ob.shape_key_add(name='原始姿势',from_mix=False)
    # One sample per rendered frame during the short supported step. Linear
    # crossfades between poses avoid easing to a stop at every baked sample.
    n=last-first
    fs=sorted(set(range(0,n+1,3)) | {n} | (set(range(min(n+1,24))) if person==1 else set()))
    for j,k in enumerate(fs):
        q=_pose(p,person,6*k/(n+1))
        key=ob.shape_key_add(name='驻足 %04d'%(first+k),from_mix=False)
        key.data.foreach_set('co',np.ascontiguousarray(q,dtype=np.float32).ravel())
        for time,factor in ((fs[max(0,j-1)],0.),(k,1.),(fs[min(j+1,len(fs)-1)],0.)):
            if factor==0 and k==time:continue
            key.value=factor
            key.keyframe_insert(data_path='value',frame=first+time)
        key.value=0.
    action=me.shape_keys.animation_data.action
    action.name=_TAG+' / '+ob.name
    for layer in action.layers:
        for strip in layer.strips:
            for bag in strip.channelbags:
                for fc in bag.fcurves:
                    for node in fc.keyframe_points:node.interpolation='LINEAR'
    me.shape_keys[_TAG]=[first,last]
    me.update()

def animate(scene,shot_id,first,last):
    """Key only J06's two existing visitors, inclusive local frame numbers."""
    if str(shot_id).upper() not in {'6','06','J06'}:return ()
    if first>=last:raise ValueError('J06 requires a positive frame interval')
    obs=tuple(scene.objects[name] for name in _NAMES)
    for ob,n in zip(obs,(14234,12768)):
        me=ob.data
        if ob.type!='MESH' or me.users!=1 or len(me.vertices)!=n:
            raise ValueError('Expected separate Wushan_P visitor meshes')
        if me.shape_keys and list(me.shape_keys.get(_TAG,()))!=[first,last]:
            raise ValueError('Refusing to overwrite existing visitor shape keys')
    for i,ob in enumerate(obs):
        if ob.data.shape_keys is None:_animate_one(ob,i,first,last)
    return obs
