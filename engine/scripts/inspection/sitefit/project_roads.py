# SPDX-License-Identifier: MIT
"""Fit a native road's apron, edge, embankment and stripes to the measured bed.

Only an explicit authored corridor can own a corner. Sample the actual game
field at export. Store quantised strips under their original WSP addresses,
never a second floating layer of asphalt or a permanent runtime mesh.
"""
from pathlib import Path
from collections import Counter
from section import read,Section
import numpy as np
import json,argparse,math

def check(ok,message):
    if not ok: raise ValueError(message)

def ease(t):
    s=max(0.,min(1.,float(t)))
    return s*s*(3.-2.*s)

def round3(p):return tuple(round(float(x),4)for x in p)

class Survey:
    """Sample the same diagonal and water mask as the road compiler."""
    def __init__(self,e):
        self.e=e
        self.x0,self.z0,self.x1,self.z1=e.meta['rect']
        self.step=e.meta['step']

    def sample(self,x,z):
        u=(x-self.x0)/self.step-.5;v=(z-self.z0)/self.step-.5
        i=int(u);j=int(v)
        check(0<=u<self.e.meta['w']-1 and 0<=v<self.e.meta['h']-1,'Extend the road capture')
        u-=i;v-=j
        q=self.e.grid[j:j+2,i:i+2,:]
        check(not q[:,:,2].any(),'A water crossing must have a deck')
        a,b,c,d=map(float,q[:,:,1].reshape(4))
        return a+u*(b-a)+v*(c-a)+max(0.,u+v-1.)*(a+d-b-c)

class Shoulder(Survey):
    def __init__(self,source,card):
        self.e=e=Section(source)
        self.street=read(card)
        meta=read(source/'fragment-frames.json')
        self.frames=meta['frames']
        check(meta['geometry']==e.meta['geometry'] and meta['native'],'Capture once with --source-road')
        check(len(self.frames)==len(e.scene) and e.meta['step']<=.125,'Use measured fragment frames and a fine grid')
        self.plan=r=self.street['continuation']
        self.layers={q['path']:q['sha256'] for q in e.meta['layers'] if q['path'] in r['layers']}
        check(len(self.layers)==len(r['layers']),'Missing road support')
        super().__init__(e)
        a=np.array(self.street['line'])
        check(np.all(np.diff(a[:,0])<0),'This apron requires monotone stations')
        self.controls=a[::-1]
        self.widths=np.array(r['section']).T
        self.seams={}
        self.extra=0

    def weight(self,x,z):
        a,b,c,d=self.plan['window']
        if x<=a or x>=d:return 0.
        line=np.interp(x,self.controls[:,0],self.controls[:,1])
        r,w=[np.interp(x,self.widths[0],curve) for curve in self.widths[1:]]
        return ease((x-a)/(b-a))*ease((d-x)/(d-c))*ease((w-abs(z-line))/(w-r))

    def grade(self,p,paint):
        x,y,z=round3(p)
        t=self.weight(x,z)
        if not t:return np.array([x,y,z])
        h=self.sample(x,z)+self.plan['offset']+(self.plan['marks'] if paint else 0.)
        check(abs(h-y)<.37,('Multi-level conflict',x,y,z,h))
        return np.array([x,y+t*(h-y),z])

    def divide(self,p,q):
        # Both owners of a border use the same ordered, absolute stations.
        if p[0]>q[0]:return self.divide(q,p)[::-1]
        nodes=[]
        for x in self.plan['stations']:
            if p[0]+.002<x<q[0]-.002:
                pt=p+(q-p)*((x-p[0])/(q[0]-p[0]))
                if self.weight(x,pt[2])>0:nodes.append(pt)
        if len(nodes)%2:
            a,b=max(zip([p]+nodes,nodes+[q]),key=lambda r:r[1][0]-r[0][0])
            nodes.append((a+b)*.5);nodes.sort(key=lambda v:v[0])
        return nodes

    def panel(self,src,paint,origin,step):
        def snapped(point):
            point=self.grade(point,paint)
            q=np.rint((point-origin)/step).astype(int)
            check(max(abs(q))<=32767,'Road outside local frame')
            return q
        boundary=[];world_x=[]
        for i,a in enumerate(src):
            b=src[(i+1)%3]
            cuts=self.divide(a,b)
            edge=[snapped(v) for v in [a,*cuts,b]]
            world_x.extend([v[0] for v in [a,*cuts]])
            boundary.extend(edge[:-1])
            # Quantisation may differ between independent fragments. Keep
            # the measured edge positions within two millimetres.
            key=(round3(a),round3(b))
            rev=self.seams.get(key[::-1])
            world=np.array(edge)*step+origin
            if rev is not None:
                check(len(rev)==len(world) and np.max(abs(world-rev[::-1]))<=.0021,('Cracked border',key))
            self.seams[key]=world
        if len(boundary)==3:return np.array([boundary])
        # Every longitudinal band must really end at the common section.
        # A centroid fan alone spans over the kink of the grade. On a 6 m
        # source triangle that can bury a narrow marking several cm deep.
        rings=[list(range(len(boundary)))]
        for x in self.plan['stations']:
            for ring in tuple(rings):
                cuts=[j for j,k in enumerate(ring) if abs(world_x[k]-x)<1.e-5]
                if len(cuts)!=2:continue
                a,b=cuts
                if 1<b-a<len(ring)-1:
                    rings.remove(ring)
                    rings.extend([ring[a:b+1],ring[b:]+ring[:a+1]])
        def area(a,b,c):
            p,q=boundary[b]-boundary[a],boundary[c]-boundary[a]
            return int(p[0]*q[2]-q[0]*p[2])
        out=[]
        for ring in rings:
            while len(ring)>3:
                total=sum(area(ring[0],ring[i-1],ring[i])for i in range(2,len(ring)))
                ears=[]
                for i in range(len(ring)):
                    a,b,c=ring[i-2],ring[i-1],ring[i]
                    signed=area(a,b,c)
                    if 0<signed*total<total*total:
                        ears.append((abs(world_x[c]-world_x[a]),-abs(signed),b,a,c))
                check(ears,('Degenerate street band',ring))
                _,_,b,a,c=min(ears)
                out.append([a,b,c])
                ring.remove(b)
            out.append(ring)
        return np.array(boundary)[out]

    def bake(self):
        e=self.e
        counts=Counter(zip(e.si,e.tris['face']))
        selected={}
        a,_,_,d=self.plan['window']
        possible=(e.view.hi[:,0]>a)&(e.view.lo[:,0]<d)
        kinds=set(self.plan['base']+self.plan['paint'])
        report=Counter()
        for j in np.flatnonzero(possible):
            ink=e.tris['ink'][j]
            colour=bytes(ink).hex()
            if colour not in kinds:continue
            p=e.view.p[j].astype(float)
            if not any(self.weight(x,z) for x,y,z in p):continue
            tag=int(e.si[j]);number=int(e.tris['face'][j])
            page,chunk,band,first,size,_=e.scene[tag]
            check(counts[tag,number]==1,('Planted corner',page,chunk,number))
            frame=self.frames[tag];step=frame[-1];origin=np.array(frame[1:4])
            before=np.rint((p-origin)/step).astype(int)
            q=before*step+origin
            out=self.panel(q,colour in self.plan['paint'],origin,step)
            if len(out)==1 and np.array_equal(before,out[0]):continue
            def area(points):
                u,v=points[:,1]-points[:,0],points[:,2]-points[:,0]
                return u[:,0]*v[:,2]-u[:,2]*v[:,0]
            winding=area(out);signed=area(before[None,:])[0]
            check(np.all(winding*signed>0)and abs(winding.sum()-signed)<=max(abs(signed)*.025,6400.),
                  ('Folded road panel',page,chunk,number,signed,winding))
            check(len(out)%2==1 and len(out)<=97,'Invalid split')
            record=selected.setdefault(tag,dict(page=page,chunk=chunk,frame=frame,covers=[],marks=[],panels=[]))
            record['panels'].append([number,*before.ravel().tolist(),*ink.tolist(),*out.ravel().tolist()])
            report[colour]+=1;self.extra+=len(out)-1
        check(set(report)==kinds,'Unsupported or missing street finishes')
        print('Projected faces',dict(report),'extra',self.extra,'segments',len(selected))
        check(self.extra<1800,'Subdivision budget')
        return dict(id=self.street['id'],way=self.street['way'],geometry=e.meta['geometry'],
                    layers=self.layers,chunks=list(selected.values()))

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source',type=Path)
    parser.add_argument('card',type=Path)
    parser.add_argument('output',type=Path)
    args=parser.parse_args()
    patch=Shoulder(args.source,args.card).bake()
    publish(patch,args.output)

def publish(patch,output):
    pack=read(output) if output.exists()else dict(schema=1,parcels=[])
    check(pack['schema']==1,'Unknown parcel format')
    keep=[p for p in pack['parcels'] if p['id']!=patch['id']]
    assigned={(r['page'],r['chunk']) for p in keep for r in p['chunks']}
    check(not any((r['page'],r['chunk'])in assigned for r in patch['chunks']),'Shared chunk, resolve ownership before publishing')
    pack['parcels']=sorted(keep+[patch],key=lambda r:r['id'])
    output.write_text(json.dumps(pack,separators=(',',':'))+'\n')
if __name__=='__main__':main()
