# SPDX-License-Identifier: MIT
"""Read bounded windows of the signed deliverable and matching source data."""
from collections import defaultdict
from pathlib import Path
import gzip
import hashlib
import json
import subprocess

import numpy as np

from ..shells import DATUM,inputs,read,scene_frames,signed_scene,source_frames,unpack
from .repair import Face,contains,key


def replay(survey, upstream):
    signature = inputs(survey,Path('.'))
    trace = Path(__file__).with_name('trace.mjs')
    result = json.loads(subprocess.check_output(['node',str(trace),str(upstream),str(survey)],timeout=240))
    if result['proof']['rev']!=signature['upstream']:
        raise ValueError('Mixed upstream editions')
    result['proof'].update(signature)
    return result


def collect(frames, east, south, radius, layout=None):
    window = []
    for label,q,center,step,rgb,kinds in frames:
        x = q[:,:,0]*step[0]+center[0]
        selection = (x.max(1)>=east-radius)&(x.min(1)<=east+radius)
        if not selection.any():
            continue
        z = q[:,:,2]*step[2]+center[2]
        selection &= (z.max(1)>=south-radius)&(z.min(1)<=south+radius)
        for i in np.flatnonzero(selection).tolist():
            role = 'game'
            if layout is not None:
                role = 'legacy' if int(label)<layout['proof']['groupCount'] else 'other'
                block = int(label)-layout['proof']['groupCount']
                if 0<=block<len(layout['layout']):
                    desc = layout['layout'][block]
                    if desc['frame']!=int(label) or desc['firstRim']+desc['rim']!=len(q):
                        raise ValueError('Unexpected RL44 absolute frame '+label)
                    role = 'rim' if i>=desc['firstRim'] else 'tile'
            ink = int.from_bytes(rgb[i,0].tobytes(),'big')
            pts = tuple(map(tuple,(q[i]*step+center).tolist()))
            window.append(Face(label,i,pts,ink,int(kinds[i]),role,float(abs(step[1]))))
    return window


def upstream_window(survey,stage,window,layout):
    return collect(source_frames(survey/stage,'ground'),*window,layout)


def game_window(window):
    ref = read(Path('content/campus/atlas.json'))['geometry']
    return collect(scene_frames(signed_scene(Path('public/campus'),ref)),*window)


class Grid:
    """The base Rapier tile, excluding additional decks, paving and props."""
    def __init__(self):
        ref = read(Path('content/campus/atlas.json'))['contact']
        archive = (Path('public')/ref['path']).read_bytes()
        if len(archive)!=ref['bytes'] or hashlib.sha256(archive).hexdigest()!=ref['sha256']:
            raise ValueError('Unexpected contact edition')
        self.digest = ref['sha256']
        meta,raw = unpack(gzip.decompress(archive))
        self.step = meta['step']
        self.x,self.z = meta['x'],meta['z']
        shape = (meta['height']//self.step+1,meta['width']//self.step+1)
        n = shape[0]*shape[1]
        data = np.frombuffer(raw,'u1',count=n*2).reshape(2,n).T.copy().view('<i2').reshape(shape)
        self.grid = np.cumsum(data,axis=1)*.01
        size = (n+7)//8
        def mask(i):
            bits = np.frombuffer(raw,'u1',count=size,offset=n*2+size*i)
            return np.unpackbits(bits,bitorder='little',count=n).reshape(shape)
        self.closed = mask(0) | mask(1)

    def sample(self,x,z):
        dx,dz = (x-self.x)/self.step,(z-self.z)/self.step
        i,j = int(dx),int(dz)
        if min(dx,dz)<0 or i+1>=self.grid.shape[1] or j+1>=self.grid.shape[0]:
            return None
        if np.any(self.closed[j:j+2,i:i+2]):
            return None
        u,v = dx-i,dz-j
        (a,b),(c,d) = self.grid[j:j+2,i:i+2]
        return float(a+u*(b-a)+v*(c-a)+max(0,u+v-1)*(a-b-c+d))


def overlay_veto(source,vertices,grid):
    """Fail closed at a protected tile or a second covering terrain layer."""
    veto = set()
    for k in vertices:
        x,z = k[0]/1000,k[1]/1000
        if grid.sample(x,z) is None:
            veto.add(k)
            continue
        for f in source:
            if k in f.keys:
                continue
            # pack_relief.py:101–102 excludes the distant background
            # plane. It spans almost the entire campus below the terrain.
            if f.kind==9 and max(max(v)-min(v) for v in zip(*f.keys))>=150000:
                continue
            xz = [(a,b) for a,_,b in f.v]
            if contains(xz,(x,z),.0001):
                veto.add(k)
                break
    return veto


def address(face):
    return face.kind,face.ink,tuple(sorted(face.keys))


def matches(source, delivery):
    """Quantisation may change a 5 mm rim coordinate by 1 mm. Test the
    measured chunk step against all three vertices, preserving winding."""
    if (source.kind,source.ink)!=(delivery.kind,delivery.ink):
        return False
    for start in range(3):
        if all(abs(source.v[i][j]-delivery.v[(i+start)%3][j])<=delivery.step*.501+2e-5
               for i in range(3) for j in (0,2)):
            return True
    return False


def project(source, after, web, game, grid):
    """Verify the actual WSP before projecting any edit into a display copy.

    Replay mesh.py's local fit only in the trial. It is not a repack. The
    program aborts if any changed face is missing, ambiguous or disagrees
    with measured vertex heights in either delivery.
    """
    original = defaultdict(list)
    delivery = defaultdict(list)
    for f in web:
        original[address(f)].append(f)
    for f in game:
        for k in f.keys:
            delivery[k].append(f)
    links = {}
    updates = {}
    residual = []
    for f,new in zip(source,after,strict=True):
        if f is new:
            continue
        token = address(f)
        # The changed original coarse corner must survive exactly. Only
        # the other two clipped endpoints may use the WSP rounding bound.
        pivot = next(k for k in f.keys if f.y(k)!=new.y(k))
        candidates = [g for g in delivery[pivot] if matches(f,g)]
        if len(original[token])!=1 or len(candidates)!=1:
            raise ValueError('Non-unique downstream face '+f.ref)
        web_face,actual = original[token][0],candidates[0]
        if web_face.role!=f.role or f.role not in ('legacy','rim'):
            raise ValueError('Source role changed '+f.ref)
        heights = {}
        for k in f.keys:
            if abs(web_face.y(k)-f.y(k))>1e-7:
                raise ValueError('Web vertex changed '+f.ref)
            if new.y(k)==f.y(k):
                continue
            h = grid.sample(k[0]*.001,k[1]*.001)
            if h is None:
                raise ValueError('Cut/wet contact in display projection')
            def deliver(y):
                dy = h-y
                return y+(.87*dy-.004 if abs(dy)<.12 else 0.)
            error = abs(deliver(f.y(k))-actual.y(k))
            if error>actual.step*.501+5e-6:
                raise ValueError(f'Unexpected sample adjustment at {actual.ref} ({error:.6f} m)')
            residual.append(error)
            heights[k] = round(deliver(new.y(k))/actual.step)*actual.step
        if actual.ref in updates:
            raise ValueError('Reused WSP face '+actual.ref)
        updates[actual.ref] = actual.moved(heights)
        links[f.ref] = dict(web=web_face.ref,game=actual.ref)
    return [updates.get(f.ref,f) for f in game],links,max(residual,default=0.)
