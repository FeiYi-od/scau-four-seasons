# SPDX-License-Identifier: MIT
"""Extract multi-storey walking corridors from authored site-nav, in metres.
No implicit links between floors with the same plan coordinates. A graph edge
must have a walkable rise and headroom from each side of the landing."""
from common import *
import shapely as sh
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
from scipy.spatial import cKDTree
from surface import site_polygons

STEP=.20
RAD=.345
HERE=Path('local/survey')

def step_flank(code,w):
    """Price sustained travel beside a riser within a footstep of the
    capsule. Adjacent floors, supports and stair crossings remain legal.
    Heights occupy the low 14 bits, in centimetres."""
    col=(code//16384)%w
    def exposed(shift):
        q=code+16384*shift
        b=np.minimum(len(code)-1,np.searchsorted(code,q))
        dh=np.minimum(np.abs(code[b]-q),np.abs(code[b-1]-q))
        valid=(dh>=9)&(dh<=24)
        if abs(shift)<w:valid&=(col+shift>=0)&(col+shift<w)
        return valid
    def beside(d):
        close=exposed(d)|exposed(-d)
        margin=exposed(2*d)|exposed(-2*d)
        return np.where(close,.34,np.where(margin,.065,0.))
    return beside(w),beside(1)

class Floor:
    def __init__(self,s,area,nav,c):
        self.site=s
        self.id=s['id']
        self.nodes=np.array([world(s,a['at']) for a in s['spawns']])
        self.grid=c['grid']
        self.nav=nav
        tri=c['floors']
        centre=tri.mean(1)
        # Count the source triangles in contributor order, before any sorting.
        def count(r):
            holes=sum(len(h) for y,ext,h in r['floors'])
            return len(r['ramps'])*2+sum(len(ext)+sum(map(len,h))-2 for y,ext,h in r['floors'])+2*holes
        # The three local regions do not intersect. A few contours contain
        # duplicate Collinear vertices that the triangulator correctly elides.
        verts=np.array([world(s,[x,y,0]) for f,p,holes in s['floors'] for x,y in p])
        self.footprint=sh.MultiPoint(verts[:,[0,2]]).convex_hull
        keep=sh.contains_xy(self.footprint.buffer(.35),centre[:,0],centre[:,2])
        self.tri=tri[keep].astype(float)
        self.x0,self.z0=np.floor(self.footprint.bounds[:2]).astype(int)-10
        x1,z1=np.ceil(self.footprint.bounds[2:]).astype(int)+10
        self.w=round((x1-self.x0)/STEP)+1
        self.h=round((z1-self.z0)/STEP)+1
        self.area=area

    def samples(self):
        # Outside the site cut, use the same terrain as the physics body.
        j,i=np.indices((self.h,self.w));x,z=self.x0+i*STEP,self.z0+j*STEP
        surface=~sh.contains_xy(self.area,x,z)
        grid=(j*self.w+i)[surface]
        elev=sample(x[surface],z[surface],self.grid)
        xy=[grid];rise=[elev]
        for a,b,c in self.tri:
            u,v=b-a,c-a
            det=u[0]*v[2]-u[2]*v[0]
            if abs(det)<1e-6:continue
            pts=np.array([a,b,c])
            lo,hi=pts.min(0),pts.max(0)
            xs=np.arange(math.ceil((lo[0]-self.x0)/STEP-.0002),math.floor((hi[0]-self.x0)/STEP+.0002)+1)
            zs=np.arange(math.ceil((lo[2]-self.z0)/STEP-.0002),math.floor((hi[2]-self.z0)/STEP+.0002)+1)
            if not len(xs) or not len(zs): continue
            i,j=np.meshgrid(xs,zs)
            x=i*STEP+self.x0-a[0]
            z=j*STEP+self.z0-a[2]
            q=(x*v[2]-z*v[0])/det;r=(z*u[0]-x*u[2])/det
            m=(q>=-.0001)&(r>=-.0001)&(q+r<=1.0001)
            xy.append((j[m]*self.w+i[m]))
            rise.append(a[1]+q[m]*u[1]+r[m]*v[1])
        codes=np.unique(np.concatenate(xy)*16384+np.rint(np.concatenate(rise)*100).astype('i8')+8192)
        h=(codes%16384-8192)*.01;idx=codes//16384
        # Do not promote a ceiling to an exit or walk underneath thin treads.
        mask=np.ones_like(h,dtype=bool)
        same=idx[1:]==idx[:-1]
        mask[:-1]&=~(same&(h[1:]-h[:-1]<1.78))
        idx,h=idx[mask],h[mask]
        codes=codes[mask]
        x=self.x0+(idx%self.w)*STEP;z=self.z0+(idx//self.w)*STEP
        eligible=np.ones_like(h,dtype=bool)
        cost=np.ones_like(h)
        pts=sh.points(x,z)
        tree=sh.STRtree(pts)
        walls=floats('walls',7).astype(float)
        good=(walls[:,0]>self.x0-3)&(walls[:,0]<self.x0+self.w*STEP+3)&(-walls[:,1]>self.z0-3)&(-walls[:,1]<self.z0+self.h*STEP+3)
        walls=walls[good]
        base=walls.copy()
        base[:,1]*=-1;base[:,4]*=-1;base[:,2]-=DATUM;base[:,5]-=DATUM
        # Include original outdoor contact walls and trunks around the entrance.
        blocks=np.load(SURVEY/'contact.npz')
        wall=blocks['barriers']
        mid=wall.mean(1)
        valid=(mid[:,0]>self.x0-4)&(mid[:,0]<self.x0+self.w*STEP+4)&(mid[:,2]>self.z0-4)&(mid[:,2]<self.z0+self.h*STEP+4)
        v=wall[valid]
        outer=np.column_stack([v[:,0,0],v[:,0,2],v[:,:,1].min(1),v[:,2,0],v[:,2,2],v[:,:,1].max(1),np.full(len(v),.015)])
        x0,y,z0,r,height,t=blocks['trees'].T
        trunks=np.column_stack([x0,z0,y-.18,x0,z0,y+height*.69,np.clip(r*.045,.067,.32)])
        walls=np.concatenate([base,outer,trunks])
        for i in range(0,len(walls),220):
            a,b,lo,u,v,hi,r=walls[i:i+220].T
            dx,dz=u-a,v-b
            pad=r+.715
            shapes=sh.box(np.minimum(a,u)-pad,np.minimum(b,v)-pad,np.maximum(a,u)+pad,np.maximum(b,v)+pad)
            j,k=tree.query(shapes)
            on=(h[k]+.19<hi[j])&(h[k]+1.762>lo[j])
            j,k=j[on],k[on]
            f=np.clip(((x[k]-a[j])*dx[j]+(z[k]-b[j])*dz[j])/np.maximum(.000001,dx[j]**2+dz[j]**2),0,1)
            d=np.hypot(x[k]-a[j]-f*dx[j],z[k]-b[j]-f*dz[j])-r[j]
            eligible[k[d<RAD]]=False
            np.maximum.at(cost,k,1+np.maximum(0,.673-d)*5)
        self.code=codes[eligible];self.cost=cost[eligible]
        self.xyz=np.stack([x[eligible],h[eligible],z[eligible]],axis=1)
        self.search=cKDTree(self.xyz)
        print(self.id,'triangles',len(self.tri),'points',len(codes),'standing',len(self.xyz),flush=True)

    def graph(self):
        code=self.code
        flank=step_flank(code,self.w)
        allrows=[];allcols=[];allweights=[]
        col=(code//16384)%self.w
        for delta in (1,self.w,self.w+1,self.w-1):
            target=code+16384*delta
            b=np.minimum(len(code)-1,np.searchsorted(code,target))
            ix=np.where(np.abs(code[b]-target)<np.abs(code[b-1]-target),b,b-1)
            diff=np.abs(code[ix]-target)*.01
            axis=delta in (1,self.w)
            limit=.211 if axis else .259
            valid=diff<limit
            if delta==1 or delta==self.w+1:valid&=col<self.w-1
            if delta==self.w-1:valid&=col>0
            rows=np.where(valid)[0];cols=ix[rows]
            weights=(self.cost[rows]+self.cost[cols])*.5*np.hypot(diff[rows],STEP if axis else STEP*2**.5)
            # Charge only along a level run parallel to the edge.
            # The shortest path remains available in a narrow landing.
            if axis:
                along=flank[0 if delta==1 else 1]
                weights*=1+np.where(diff[rows]<=.02,np.minimum(along[rows],along[cols]),0.)
            allrows.append(rows);allcols.append(cols);allweights.append(weights)
        g=coo_matrix((np.concatenate(allweights),(np.concatenate(allrows),np.concatenate(allcols))),shape=(len(code),len(code))).tocsr()
        self.graph3=g+g.T
        root=self.search.query(self.nodes[0])[1]
        self.dist,self.prev=dijkstra(self.graph3,indices=root,return_predecessors=True)
        good=np.isfinite(self.dist)
        self.live=np.nonzero(good)[0]
        self.near=cKDTree(self.xyz[good])
        print(self.id,'accessible from main entry',len(self.live),'/',len(self.xyz),flush=True)

    def shorten(self,points):
        if len(points)<2:return points.tolist()
        route=[points[0]]
        # A shortcut must stay within one free cell and follow the stair grade.
        # Check deviation from the actual computed walkway, including corners.
        start=0
        while start+1<len(points):
            end=start+1
            for j in range(start+2,min(len(points),start+47)):
                q=points[start:j+1];span=q[-1]-q[0]
                along=((q-q[0])@span/(span@span))
                if (np.abs(q[:,1]-q[0,1]-along*span[1])>.074).any():break
                if (np.linalg.norm(q-q[0]-along[:,None]*span,axis=1)>.152).any():break
                end=j
            start=end;route.append(points[end])
        return np.round(route,3).tolist()
    def route(self,target):
        distance,j=self.near.query(target)
        node=self.live[j]
        order=[]
        while node>=0:
            order.append(node);node=self.prev[node]
        raw=self.xyz[order[::-1]]
        return self.shorten(raw),distance
    def write(self):
        ports={}
        for spawn,target in zip(self.site['spawns'],self.nodes):
            route,gap=self.route(target)
            print(self.id,spawn['id'],'gap',round(float(gap),2),'steps',len(route),route[-1],flush=True)
            if gap>.62:continue
            ports['campus.'+self.id+'.'+spawn['id']]=route
        # Select a street node reachable from the entry, on level ground,
        # leaving enough room to park a scooter before the foot-only area.
        xyz=self.xyz[self.live]
        x,y,z=xyz.T
        j=np.rint(z-Z).astype(int);i=np.rint(x-X).astype(int)
        cost=self.nav['cost'][j,i]
        mask=(cost>0)&(cost<63)&(np.abs(self.nav['height'][j,i]-y)<.095)
        mask&=(np.abs(x-np.rint(x))<.04)&(np.abs(z-np.rint(z))<.04)
        roads=mask&((x-self.nodes[0,0])**2+(z-self.nodes[0,2])**2<360)
        if not roads.any():roads=mask
        ids=np.where(roads)[0]
        entry=xyz[ids[np.argmin(self.dist[self.live[ids]]+cost[ids]*.042)]]
        approach,gap=self.route(entry)
        print(self.id,'street',approach[-1],'steps',len(approach),flush=True)
        return dict(id=self.id,branches=ports,approach=approach[::-1])

def main():
    data=np.load(SURVEY/'contact.npz')
    nav=np.load(SURVEY/'nav.npz');area=site_polygons()
    routes=[]
    for s in load('walk')['sites']:
        if s.get('existing'):continue
        floor=Floor(s,area,nav,data)
        floor.samples();floor.graph()
        routes.append(floor.write())
    (SOURCE/'corridors.json').write_text(json.dumps(routes,ensure_ascii=False,indent=1)+'\n',encoding='utf-8')
if __name__=='__main__':main()
