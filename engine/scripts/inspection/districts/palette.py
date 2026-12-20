# SPDX-License-Identifier: MIT
"""Read the colour of authored procedural materials in linear space.
For the game mesh we sample their broad colour, retaining the two normal
orientations on painted stairs. Weathering, AO and grain stay with the renderer.
"""
from collections import Counter
import numpy as np

def representative(materials, lookup):
    fallback=Counter()
    for info in materials:
        if not {'Color','Base Color'}.intersection(info.get('linked',[])):continue
        mat=lookup[info['name']]
        shader=next(n for n in mat.node_tree.nodes if n.type in ('BSDF_PRINCIPLED','BSDF_GLASS'))
        socket=shader.inputs['Color' if shader.type=='BSDF_GLASS' else 'Base Color']
        def sample(up,seed):
            cache={}
            def scalar(x):return float(np.mean(x))
            def read(field):
                if not field.is_linked:
                    value=field.default_value
                    return float(value) if isinstance(value,(int,float)) else np.array(value[:3],float)
                link=field.links[0]
                n=link.from_node
                out=link.from_socket
                key=(n.name,out.name)
                if key not in cache:cache[key]=resolve(n,out)
                return cache[key]
            def resolve(n,out):
                t=n.type
                def field(name):
                    return next(i for i in n.inputs if i.enabled and i.name==name)
                def value(name):return read(field(name))
                def v(i):return read(n.inputs[i])
                if t=='VALTORGB':return np.array(n.color_ramp.evaluate(scalar(v(0)))[:3])
                if t=='RGB':return np.array(out.default_value[:3])
                if t=='VALUE':return float(out.default_value)
                if t=='REROUTE':return v(0)
                if t=='AMBIENT_OCCLUSION':return .96 if out.name=='AO' else v(0)*.96
                if t=='NEW_GEOMETRY':
                    if 'Normal' in out.name:return np.array([1-up,0,up])
                    return np.array([seed,seed,seed])
                if t in ('SEPXYZ','SEPARATE_COLOR'):
                    return np.broadcast_to(v(0),3)[list(n.outputs).index(out)]
                if t=='MAP_RANGE':
                    a,b=scalar(value('From Min')),scalar(value('From Max'))
                    fac=(scalar(value('Value'))-a)/(b-a) if b!=a else 0.
                    if n.clamp:fac=np.clip(fac,0,1)
                    return (1-fac)*value('To Min')+fac*value('To Max')
                if t=='MATH':
                    a,b=scalar(v(0)),scalar(v(1))
                    mode=n.operation
                    if mode=='MULTIPLY':return a*b
                    if mode=='SUBTRACT':return a-b
                    if mode=='ADD':return a+b
                    if mode=='ABSOLUTE':return abs(a)
                    if mode=='MAXIMUM':return max(a,b)
                    if mode=='MINIMUM':return min(a,b)
                    if mode=='GREATER_THAN':return float(a>b)
                    if mode=='LESS_THAN':return float(a<b)
                    return seed
                if t=='TEX_BRICK':
                    if out.name=='Fac':return .08
                    return .46*(v(1)+v(2))+.08*v(3)
                if t in ('TEX_NOISE','TEX_VORONOI','TEX_WAVE','TEX_COORD','OBJECT_INFO'):
                    return seed
                if t in ('MIX','MIX_RGB'):
                    if t=='MIX':f,a,b=scalar(value('Factor')),value('A'),value('B')
                    else:f,a,b=scalar(v(0)),v(1),v(2)
                    mode=n.blend_type
                    f=np.clip(f,0,1)
                    if mode=='MULTIPLY':b=a*b
                    elif mode=='ADD':b=a+b
                    elif mode=='SCREEN':b=1-(1-a)*(1-b)
                    elif mode=='DARKEN':b=np.minimum(a,b)
                    elif mode=='LIGHTEN':b=np.maximum(a,b)
                    elif mode=='OVERLAY':b=np.where(np.array(a)<.5,2*a*b,1-2*(1-a)*(1-b))
                    return (1-f)*a+f*b
                fallback[t]+=1
                return seed
            return np.broadcast_to(read(socket),3)
        def mean(vertical):
            rgb=np.mean([sample(vertical,seed)for seed in (.354,.438,.5,.562,.646)],axis=0)
            if not np.isfinite(rgb).all():raise ValueError(mat.name)
            return np.clip(rgb,0.,1.).tolist()
        info['base'][:3]=mean(0)
        upper=mean(1)
        if not np.allclose(upper,info['base'][:3]):info['tread']=upper
    if fallback:print('Unresolved procedural inputs:',dict(fallback))
