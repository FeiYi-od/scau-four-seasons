# SPDX-License-Identifier: MIT
"""Derive a walkable strip from a WSP gallery and its finished front edge.

The pavement below it is a separate level. Preserve it at the downhill end.
Only cut back the uphill approach where it used to cross the finished floor.
"""
import hashlib,json,math
import numpy as np
import shapely as sh
from project_roads import check
from trim import Trim

class Gallery:
    def __init__(self,e,plan):
        self.plan=plan
        page=plan['page']
        wanted=plan['floor']+plan['lip']
        check(len(wanted)==4 and len({tuple(q) for q in wanted})==4,'Gallery source faces')
        lookup={}
        for k,t in enumerate(e.si):
            key,chunk,lod,*_=e.scene[t]
            if key==page and lod==0:
                lookup.setdefault((chunk,int(e.tris['face'][k])),[]).append(k)
        records=[]
        for chunk,face in wanted:
            keys=lookup.get((chunk,face),[])
            check(len(keys)==1,'Changed or subdivided gallery face')
            k=keys[0]
            mm=np.rint(e.view.p[k].astype(float)*1000).astype(int).ravel().tolist()
            records.append(dict(chunk=chunk,face=face,ink=bytes(e.tris['ink'][k]).hex(),mm=mm))
        digest=hashlib.sha256(json.dumps(records,sort_keys=True,separators=(',',':')).encode()).hexdigest()
        check(digest==plan['source'],'Gallery position or finish changed. Re-export the source plan.')
        p=np.array([r['mm'] for r in records]).reshape(4,3,3)/1000
        check(np.ptp(p[:,:,1])<.01,'A sloped or stepped walkway needs different support')
        self.top=float(np.mean(p[:,:,1]))
        self.ends=[]
        for pts in [p[:2],p[2:]]:
            corners=np.unique(pts.reshape(-1,3),axis=0)
            check(len(corners)==4,'Gallery edge not shared')
            for edge in (corners[:2],corners[2:]):
                check(np.ptp(edge[:,0])<.01,'Use a local axis for a rotated gallery')
            self.ends.append((corners[:2],corners[2:]))
        deck,lip=self.ends
        for i in [0,1]:
            joint=max(lip[i][:,2])-min(deck[i][:,2])
            check(0<=joint<.02 and np.ptp(deck[i][:,2])>1.2,'Review gallery trim or opening')
        self.west,self.east=[float(np.mean(v[:,0]))for v in deck]
        self.front=float(np.min(lip[0][:,2]))
        self.back=float(np.max(deck[0][:,2]))

    def support(self):
        # Tile by station so a 100 m long face has local support in every
        # streamed cell. The rounded cm datum is within 6 mm of both finishes.
        left,right=self.ends
        ends=np.array([[np.mean(d[:,0]),self.top,min(t[:,2]),max(d[:,2])]for d,t in zip(left,right)])
        steps=math.ceil((self.east-self.west)/3.)
        layout=np.round(np.linspace(*ends,steps+1),2)
        for (x,y,z,w),(u,h,v,r) in zip(layout,layout[1:]):
            a,b,c,d=[x,y,z],[x,y,w],[u,h,r],[u,h,v]
            yield 'floor',np.array([a,b,c])
            yield 'floor',np.array([a,c,d])

    def cutback(self,ground):
        frame=ground.h
        check(frame['cell']==2,'Reproject western grade')
        # Lower only the finite overlap with the buried high side. Never
        # flatten across the low side of the portico or fill the underpass.
        grid=[]
        cap=round(100*(self.top-.036))
        for z in range(2*math.floor(self.front/2),2*math.ceil(self.back/2)+1,2):
            for x in range(2*math.floor(self.west/2),2*math.ceil(self.east/2)+1,2):
                i=(int(x-frame['x'])+int(z-frame['z'])*frame['cols'])//2
                old=int(ground.s[i])
                if old<=cap:continue
                check(x-self.west<12 and old-cap<=21,'High ground beyond the approach')
                grid.append([i,old,cap])
                ground.s[i]=cap
        check(grid and len(grid)<=21,'Missing original western grade')
        return grid

    def approach(self,ground):
        # The grid is triangulated from NE to SW in the runtime. A single
        # parent road face can span several graded cells, so projecting just
        # its corners would leave a phantom step across the entrance.
        west=2*math.floor(self.west/2)
        edge=2*math.floor(self.front/2)
        x0=west-2;x1=west+12
        z0=edge-4;z1=2*math.ceil(self.back/2)+2
        check(ground.raw(west,edge)<self.top-.012,'Capture after installing the gallery')
        return Approach(ground,x0,z0,x1,z1)

class Approach:
    def __init__(self,ground,x0,z0,x1,z1):
        self.ground=ground
        self.bounds=(x0,z0,x1,z1)
        self.region=sh.box(x0,z0,x1,z1)
        self.cells=[]
        for x in range(x0,x1,2):
            for z in range(z0,z1,2):
                a,b,c,d=(x,z),(x+2,z),(x,z+2),(x+2,z+2)
                self.cells.extend([sh.Polygon([a,b,c]),sh.Polygon([b,c,d])])
        self.index=sh.STRtree(self.cells)

    def cut(self,poly,pieces):
        for slot,region in pieces:
            section=poly.intersection(region)
            if section.is_empty:continue
            yield slot,section.difference(self.region)
            for i in sorted(self.index.query(section,predicate='intersects')):
                yield slot,section.intersection(self.cells[i])

    def project(self,tri,origin,step,pitch):
        x0,z0,x1,z1=self.bounds
        for corner in tri.reshape(-1,3):
            x,y,z=corner*step+origin
            weight=min(x-x0,x1-x,z-z0,z1-z,1.)
            if weight<=0:continue
            raw=self.ground.raw(x,z)
            check(abs(y-raw)<.32,'Unexpected storey in approach')
            y=round((y+weight*(raw-.003-y))/pitch)*pitch
            corner[1]=int(round((y-origin[1])/step))

class Portico(Trim):
    def connect(self,e,ground,plan):
        g=Gallery(e,plan)
        self.grid=g.cutback(ground)
        self.contacts.extend(g.support())
        self.desc['gallery']=plan

    def plan(self,roadbed):
        key,data,counts,contacts=super().plan(roadbed)
        data['grid']=self.grid
        return key,data,counts,contacts
