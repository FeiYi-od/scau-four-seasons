# SPDX-License-Identifier: MIT
"""Small, source-addressable venue geometry. Author axes: right, into the room, up, in metres."""
from collections import defaultdict
from functools import lru_cache
from hashlib import sha256
from pathlib import Path
from math import sin,cos,tau,pi,atan2,hypot
import io,sys,os,json
import numpy as np
from PIL import Image,ImageDraw,ImageFont
from shapely import Polygon, constrained_delaunay_triangles
from scipy.spatial.transform import Rotation

HERE=Path(__file__).resolve().parent
sys.path[:0]=[str(HERE.parent/'districts'),str(HERE.parent/'garden'),str(HERE.parent),str(HERE.parents[1]/'campus'),str(HERE.parents[1])]
from bundle import rounded, District, record, Model, sha
from common import compact,zipped
from surface import contact_pages

def digest(key):return sha256(key.encode()).hexdigest()[:20]
def color(c):
    if not isinstance(c,str):return np.asarray(c)
    return ink(c)
@lru_cache(None)
def ink(c):
    a=np.array(list(bytes.fromhex(c)),dtype=float)/255
    return np.where(a>.04045,((a+.055)/1.055)**2.4,a/12.92)
def unit(v):return v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-11)
def R(angle):
    x,y=cos(angle),sin(angle)
    return np.array([[x,-y,0],[y,x,0],[0,0,1.]])
# Global game X,Z,Y are horizontal east/south and positive height respectively.
BASIS=np.array([[1,0,0],[0,0,1],[0,-1,0]],float)
CUBE=np.array([[x,y,z]for z in (-.5,.5) for y in (-.5,.5) for x in (-.5,.5)])
QUAD=np.array([[0,1,2],[2,3,0]])
IND=np.array([[4,5,7,6],[0,2,3,1],[0,1,5,4],[1,3,7,5],[3,2,6,7],[2,0,4,6]])[:,QUAD].reshape(-1,3)
@lru_cache(None)
def circle(n):
    a=np.arange(n)*(tau/n)
    return np.column_stack([np.cos(a),np.sin(a)])
def tris(p):
    return np.array([np.asarray(t.exterior.coords)[:3] for t in constrained_delaunay_triangles(p).geoms])
@lru_cache(120)
def font(size):
    fonts=[os.getenv('WUSHAN_FONT'),'/System/Library/Fonts/STHeiti Medium.ttc',
           '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc','C:/Windows/Fonts/msyh.ttc']
    for file in fonts:
        if file and Path(file).is_file():return ImageFont.truetype(file,size)
    raise ValueError('Set WUSHAN_FONT to a CJK font')

class Atlas:
    """Bake lettering, programme diagrams and colour fields once. No campus photo is redistributed."""
    def __init__(self):
        self.rects={}
        self.images=[]
    def put(self,kind,title,sub,back,fore,ratio):
        key=(kind,title,sub,back,fore,round(ratio,1))
        if key in self.rects:return self.rects[key]
        w=max(68,min(840,round(118*ratio),max(240,65*max(len(title),len(sub)//2))))
        if kind.startswith('ill/'):w=392 if ratio<1.2 else 768
        if kind=='disc':w=360
        h=max(42,min(768,round(w/ratio)))
        im=Image.new('RGB',(w,h),'#'+back)
        d=ImageDraw.Draw(im)
        def label(t,x,y,width,height,fill):
            if not t:return
            # Measure using a fixed CJK face, and center by its actual ink bounds.
            b=font(50).getbbox(t)
            f=font(max(8,min(160,int(min(width/(b[2]-b[0]+1),height/(b[3]-b[1]+1))*50))))
            l,t0,r,b=f.getbbox(t)
            d.text((x-(l+r)*.5,y-(t0+b)*.5),t,font=f,fill='#'+fill)
        if kind.startswith('ill/') or kind=='disc':
            from graphics import print_panel
            print_panel(im,label,title,sub,back,fore,kind)
        else:
            if kind=='vertical':
                for j,k in enumerate(title):label(k,w*.5,h*(j+.5)/len(title),w*.92,h*.88/len(title),fore)
            else:
                if sub:label(sub,w*.5,h*.806,w*.88,h*.226,fore)
                label(title,w*.5,h*(.39 if sub else .50),w*.934,h*(.506 if sub else .738),fore)
        idx=len(self.images)
        self.images.append(im)
        self.rects[key]=idx
        return idx
    def bake(self):
        if not self.images:return
        for wid in (512,1024,2048,4096):
            if any(f.width>wid-12 for f in self.images):continue
            x=y=pad=5;h=0
            slots={}
            for i,img in sorted(enumerate(self.images),key=lambda t:-t[1].height):
                if x+img.width+pad>wid:x=pad;y+=h+pad*2;h=0
                slots[i]=(x,y)
                x+=img.width+2*pad
                h=max(h,img.height)
            if y+h+pad<=wid:break
        height=2**int(np.ceil(np.log2(y+h+pad)))
        if height>4096:raise ValueError('Split the sign atlas')
        out=Image.new('RGB',(wid,height),'#88867d')
        uv={}
        for i,(x,y)in slots.items():
            im=self.images[i];w,h=im.size
            out.paste(im,(x,y))
            for k in range(1,pad):
                out.paste(im.crop((0,0,w,1)),(x,y-k));out.paste(im.crop((0,h-1,w,h)),(x,y+h+k-1))
                out.paste(im.crop((0,0,1,h)),(x-k,y));out.paste(im.crop((w-1,0,w,h)),(x+w+k-1,y))
            uv[i]=np.array([[x+.8,y+h-.8],[x+w-.8,y+h-.8],[x+w-.8,y+.8],[x+.8,y+.8]])/[wid,height]
        mem=io.BytesIO();out.save(mem,'JPEG',quality=94,subsampling=0,optimize=True)
        return mem.getvalue(),uv

class Kit(Model):
    def material(self,key):
        k=super().material(key)
        m=self.materials[k];m['name']='Wushan / '+key
        if key=='light':m['emissiveFactor']=[.84,.66,.41]
        if key=='paper':
            m['pbrMetallicRoughness']['roughnessFactor']=.88
        if key=='pane':m['pbrMetallicRoughness']['baseColorFactor']=[.98,1,1,.19]
        if key=='wood':m['pbrMetallicRoughness']['roughnessFactor']=.54
        if key=='marine-light':
            m['emissiveFactor']=[.141,.139,.808]
        if key=='water-glass':
            m.update(alphaMode='BLEND',doubleSided=True)
            m['pbrMetallicRoughness'].update(baseColorFactor=[.77,.93,1,.093],roughnessFactor=.19)
        if key=='skylight':
            m.update(alphaMode='BLEND',doubleSided=True)
            m['pbrMetallicRoughness'].update(baseColorFactor=[.88,.96,1,.53],roughnessFactor=.32)
        if key in ('metal','pane'):m['doubleSided']=False
        return k

class Scope:
    def __init__(self,site,origin,rot,room='室外',floor=1,name='构造',role='detail',parent=''):
        self.site=site
        self.o=np.array(origin,float);self.r=np.asarray(rot)
        self.room=room;self.floor=floor;self.name=name;self.role=role;self.parent=parent
    def at(self,x=0,y=0,z=0,rot=0,room=None,floor=None,name=None,role=None,parent=None):
        return Scope(self.site,self.pt([x,y,z]),self.r@R(rot),room or self.room,self.floor if floor is None else floor,
                     name or self.name,role or self.role,self.parent if parent is None else parent)
    def part(self,name,role='detail'):
        return self.at(name=name,role=role)
    def pt(self,p):return np.asarray(p)@self.r.T+self.o
    def put(self,t,c,m='paint',hit=None,norm=None,label=None):
        world=self.pt(t)
        if c is not None:self.site.store(self,world,c,m,norm@self.r.T if norm is not None else None,label)
        if hit=='slab':
            self.site.add('floor',world[:2])
            self.site.add('shell',world[2:])
        elif hit:self.site.add(hit,world)
    def box(self,x,y,z,w,d,h,c,m='paint',hit=None,rot=0,grid=None):
        if min(w,d,h)<=0:raise ValueError((self.name,w,d,h))
        p=CUBE*[w,d,h]
        if rot:p=p@R(rot).T
        t=(p+[x,y,z])[IND]
        if not grid:
            self.put(t,c,m,hit)
            return
        self.put(t,None,m,hit)
        # Keep the original low triangle support and source address. Only visible faces get probes.
        for side,quad in enumerate(t.reshape(6,2,3,3)):
            if side not in grid:
                self.put(quad,c,m)
                continue
            pitch=grid[side]
            a,b,_,d0=quad.reshape(-1,3)[[0,1,2,4]]
            u=b-a;v=d0-a
            nu=max(1,round(np.linalg.norm(u)/pitch))
            nv=max(1,round(np.linalg.norm(v)/pitch))
            xy=np.mgrid[0:nu+1,0:nv+1].transpose(1,2,0)/[nu,nv]
            q=a+xy@np.array([u,v])
            patches=np.stack([q[:-1,:-1],q[1:,:-1],q[1:,1:],q[:-1,1:]],axis=2)
            self.put(patches.reshape(-1,4,3)[:,QUAD].reshape(-1,3,3),c,m)
    def rect(self,x0,x1,y0,y1,z0,z1,c,m='paint',hit=None):
        self.box((x0+x1)*.5,(y0+y1)*.5,(z0+z1)*.5,x1-x0,y1-y0,z1-z0,c,m,hit)
    def wall(self,x,y,z,w,d,h,c,m='paint',rot=0):
        self.box(x,y,z,w,d,h,c,m,'shell',rot)
    def slab(self,x,y,z,w,d,t,c,m='stone',pitch=None):
        self.box(x,y,z-t*.5,w,d,t,c,m,'slab',grid={0:pitch}if pitch else None)
    def poly(self,points,z,t,c,m='paint',solid=False):
        p=points if isinstance(points,Polygon)else Polygon(points)
        if not p.is_valid:raise ValueError('Invalid slab '+self.name)
        t0=tris(p)
        order=(t0[:,1,0]-t0[:,0,0])*(t0[:,2,1]-t0[:,0,1])-(t0[:,1,1]-t0[:,0,1])*(t0[:,2,0]-t0[:,0,0])
        t0[order<0]=t0[order<0,::-1]
        top=np.dstack([t0,np.full(t0.shape[:2],z)])
        self.put(top,c,m,'floor'if solid else None)
        if not t:return
        self.put(top[:,::-1]-[0,0,t],c,m,'shell'if solid else None)
        for edge in [p.exterior,*p.interiors]:
            for a,b in zip(edge.coords,edge.coords[1:]):
                self.quad([[*a,z-t],[*b,z-t],[*b,z],[*a,z]],c,m,'shell'if solid else None)
    def quad(self,pts,c,m='paint',hit=None):
        self.put(np.array(pts)[QUAD],c,m,hit)
    def bar(self,a,b,w,d,c,m='metal',hit=None):
        a=np.asarray(a);b=np.asarray(b);u=unit(b-a)
        v=unit(np.cross([0,0,1]if abs(u[2])<.99 else [0,1,0],u))
        mat=np.array([v*w,np.cross(u,v)*d,b-a])
        self.put((CUBE@mat+(b+a)*.5)[IND],c,m,hit)
    def pipe(self,a,b,r,c,m='metal',n=10,top=None,hit=None,caps=True):
        a=np.array(a);b=np.array(b);u=unit(b-a)
        v=unit(np.cross([0,0,1] if abs(u[2])<.99 else [0,1,0],u))
        ring=circle(n)@np.array([v,np.cross(u,v)])
        lo=ring*r+a;hi=ring*(top if top!=None else r)+b
        pair=np.stack([lo,np.roll(lo,-1,axis=0),np.roll(hi,-1,axis=0),hi],axis=1)
        normals=np.stack([ring,np.roll(ring,-1,axis=0),np.roll(ring,-1,axis=0),ring],axis=1)
        self.put(pair[:,QUAD].reshape(-1,3,3),c,m,hit,normals[:,QUAD].reshape(-1,3,3))
        if caps:
            for at,vs in [(a,lo[::-1]),(b,hi)]:
                self.put(np.stack([np.tile(at,(n,1)),vs,np.roll(vs,-1,axis=0)],axis=1),c,m,hit)
    def pole(self,x,y,z,r,h,c,m='metal',n=12,top=None,hit=None,caps=True):
        self.pipe([x,y,z],[x,y,z+h],r,c,m,n,top,hit,caps)
    def beam(self,x,y,w,h,z,c,m='metal',depth=.05):
        self.box(x,y,z,w,depth,h,c,m)
    def plaque(self,x,y,z,w,h,title,back='234d46',fore='fff9df',sub='',kind='type',rot=0):
        q=self.at(x,y,z,rot)
        k=self.site.atlas.put(kind,title,sub,back,fore,w/h)
        a=np.array([[-.5,0,-.5],[.5,0,-.5],[.5,0,.5],[-.5,0,.5]])*[w,1,h]
        q.put(a[QUAD],'ffffff','paper',label=k)
    def disc(self,x,y,z,r,title,back,fore,edges=44):
        k=self.site.atlas.put('disc',title,'',back,fore,1.)
        ring=circle(edges)
        disk=np.stack([np.zeros_like(ring),ring,np.roll(ring,-1,axis=0)],axis=1)
        t=np.insert(disk*r,1,0,axis=2)
        self.put(t+[x,y,z],'ffffff','paper',label=(k,.5+.5*disk))
    def anchor(self,suffix,name,at,look):
        return self.site.anchor(suffix,name,self.pt(at),self.pt(look))

class Draw:
    def __init__(self):
        self.atlas=Atlas()
        self.groups=defaultdict(lambda:defaultdict(list))
        self.hits=defaultdict(list)
        self.linked=defaultdict(list)
        self.templates={}
    def frame(self,x=0,y=0,z=0,rot=0,room='场地',floor=1):
        return Scope(self,(x,y,z),BASIS@R(rot),room,floor)
    def store(self,s,t,c,m,n=None,label=None):
        key=(s.room,s.floor,s.name,s.role,s.parent)
        self.groups[m][key].append((np.asarray(t),color(c),n,label))
    def add(self,key,t):
        if len(t):self.hits[key].append(np.asarray(t))
    def place(self,s,kind,make,reach=65):
        if kind not in self.templates:
            proto=Draw()
            make(proto.frame())
            self.templates[kind]=(proto,reach)
        proto,_=self.templates[kind]
        for k,rows in proto.hits.items():
            self.add(k,s.pt(np.concatenate(rows)@BASIS))
        self.linked[kind].append(s)
    def collect(self,rows,uv=None,shade=True):
        t=np.concatenate([p for p,_,_,_ in rows])
        f=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0])
        keep=np.linalg.norm(f,axis=1)>1.e-8
        n=unit(f)[:,None,:].repeat(3,axis=1)
        c=np.empty_like(t)
        q=np.empty((len(t),3,2)) if uv is not None else None
        pos=0
        for p,v,a,k in rows:
            sl=slice(pos,pos+len(p))
            c[sl]=v
            if a is not None:n[sl]=a
            if q is not None:
                if isinstance(k,tuple):
                    idx,coords=k
                    q[sl]=uv[idx][0]+(uv[idx][2]-uv[idx][0])*coords
                else:q[sl]=uv[k][QUAD]
            pos+=len(p)
        if not np.all(keep):
            n,c,t=n[keep],c[keep],t[keep]
            if q is not None:q=q[keep]
        if shade and len(t):
            # Shallow occlusion at the base. Heights stay exact for physics.
            y=t[:,:,1]
            delta=np.maximum(y-y.min(),0)
            c*=np.minimum(1,.83+.17*delta/.32)[:,:,None]
        return t,n,c,q
    def export(self,model):
        if self.atlas.images:bitmap,table=self.atlas.bake()
        groups={}
        for material,parts in self.groups.items():
            node=model.id+'.cc.'+material
            spans=[];first=0;points=[];normals=[];colors=[];uvs=[]
            for k,rows in parts.items():
                t,n,c,uv=self.collect(rows,table if material=='paper'else None,material not in ('paper','pane','light'))
                if not len(t):continue
                i=self.register(k,material,t,node,first)
                points.append(t);normals.append(n);colors.append(c)
                spans.append([first,len(t),i]);first+=len(t)
                if uv is not None:uvs.append(uv)
            if not first:continue
            p=np.concatenate(points);n=np.concatenate(normals);c=np.concatenate(colors)
            groups[material]=(p,n,c,spans,uvs)
        if not getattr(self.region,'draft',False):
            from contacts import bake
            bake(self,groups,self.region.out,HERE,BASIS)
        for material,(p,n,c,spans,uvs) in groups.items():
            node=model.id+'.cc.'+material
            if uvs:
                pivot=(p.min((0,1))+p.max((0,1)))/2
                coords=(p-pivot).reshape(-1,3).astype('<f4')
                attr=dict(POSITION=model.add(coords,'VEC3'),NORMAL=model.add(np.clip(n.reshape(-1,3)*127,-127,127).astype('i1'),'VEC3',True),
                          TEXCOORD_0=model.add(np.concatenate(uvs).reshape(-1,2).astype('<f4'),'VEC2'))
                mat=model.material('paper');model.bitmap(mat,bitmap,True)
                idx=model.add(np.arange(len(coords),dtype='<u2' if len(coords)<65535 else '<u4'),'SCALAR')
                extras=dict(siteZone='sign',sourceSpans=spans)
                model.nodes.append(dict(name=node,mesh=len(model.meshes),translation=pivot.tolist(),extras=extras))
                model.meshes.append(dict(primitives=[dict(attributes=attr,indices=idx,material=mat)]))
                model.faces+=len(p)
            else:
                model.batch(node,material,p,n,c,spans)
        for kind,scopes in self.linked.items():
            proto,reach=self.templates[kind]
            for mat,groups in proto.groups.items():
                if mat in ('paper','pane'):raise ValueError('Use static labels & transparent batches')
                p,n,c,_=proto.collect([r for rows in groups.values()for r in rows],shade=mat!='light')
                node=model.id+'.i.'+kind+'.'+mat
                ids=[];disps=[];rots=[]
                for j,s in enumerate(scopes):
                    v=s.r@BASIS.T
                    disps.append(s.o);rots.append(v)
                    key=(s.room,s.floor,s.name,s.role,s.parent)
                    # Repeatable parts use their authored locations, not their order in the list.
                    stamp=','.join(str(int(t))for t in np.rint(np.r_[s.o,v.flatten()]*10000))
                    i=self.register(key,mat,p@v.T+s.o,node,0,j,kind+'@'+stamp)
                    ids.append(i)
                model.batch(node,mat,p,n,c,[[0,len(p),ids[0]]],zone='furnishing')
                entry=model.nodes[-1]
                r=np.asarray(rots)
                origin=np.array(entry['translation'])
                pivot=np.mean(disps,axis=0)
                entry['translation']=pivot.tolist()
                shift=np.asarray(disps)+r@origin-pivot
                entry['extensions']={'EXT_mesh_gpu_instancing':dict(attributes={
                    'TRANSLATION':model.add(shift.astype('<f4'),'VEC3'),
                    'ROTATION':model.add(Rotation.from_matrix(r).as_quat().astype('<f4'),'VEC4')})}
                entry['extras']=dict(sourceIds=ids,siteZone='furnishing')
                if reach and len(scopes)>=4:
                    entry['extras']['siteBands']=dict(near=min(16.,reach*.44),reach=float(reach),faces=[])
                model.faces+=len(p)*(len(scopes)-1)

class Venue(Draw):
    def __init__(self,region,key,title,area,parcel,codes,note,source,site=None):
        super().__init__()
        self.region=region
        self.key=key;self.title=title;self.area=area
        self.parcel=parcel;self.codes=codes;self.note=note
        self.site=site or ('qilin-'+key if area=='qilin_south' else 'taishan-'+key)
        self.host='district.'+key
        self.anchors=[];self.seats=0
        self.parents={};self.roles={};self.trees={}
        self.model=Kit(key)
        self.source=source
        self.refs=[];self.grade=None;self.inspect=None
        self.registered=set()
        self.pictures=[];self.routes={}
    def register(self,k,mat,p,node,start,j=None,token=''):
        room,floor,label,role,parent=k
        uid=self.site+'.'+digest('|'.join([self.key,room,str(floor),label,mat,token]))
        if uid in self.registered:raise ValueError('Duplicate registered part '+str(k)+' '+token)
        self.registered.add(uid)
        row=dict(id=uid,name=label,room=room,floors=[floor],asset=self.key,node=node,faces=len(p),
                 min=p.min((0,1)).round(5).tolist(),max=p.max((0,1)).round(5).tolist())
        if j is None:row['firstFace']=start
        else:row['instance']=j
        self.model.parts.append(row)
        if mat not in self.refs:self.refs.append(mat)
        self.parents[uid]=dict(parent=parent or self.host,collection=self.title+' / '+room,
                               mesh=token.split('@')[0]or label,materials=[self.refs.index(mat)])
        self.roles[uid]=role
        return uid
    def entity(self,suffix,name,p,**fields):
        ent=dict(id=self.host+'.'+suffix,name=name,p=rounded(p),**fields)
        self.region.entities.append(ent)
        return ent
    def anchor(self,suffix,name,p,look):
        a=self.entity(suffix,name,p,tags=['district.'+self.area],anchor=dict(travel=True,target=rounded(look)))
        self.anchors.append(a['id'])
        return a['id']
    def bench(self,s,suffix,width,depth,height,count=1):
        # Local -Y faces the seated guest's feet.
        fwd=-s.r[:,1]
        self.seats+=count
        slots=[dict(id='s'+str(i+1),at=rounded([width/count*(i-(count-1)/2),height/2,0]),height=height,depth=depth)
               for i in range(count)]
        self.entity('seat.'+suffix,s.room+' · '+s.name,s.pt([0,0,height/2]),yaw=round(float(atan2(-fwd[0],-fwd[2])),7),
                    body=dict(mode='fixed',shape='box',size=[width,height,depth],friction=.67),seat=dict(slots=slots))
    def install(self,cut=True):
        m=self.model;reg=self.region
        self.export(m)
        h=reg.h
        for kind,faces in self.hits.items():
            if not faces:continue
            key=self.key+'-'+kind
            reg.add(key,np.concatenate(faces),kind in ('floor','step','roof'))
        lo=np.min([a['min']for a in m.parts],0)
        hi=np.max([a['max']for a in m.parts],0)
        origin=np.round((lo+hi)*.5,4)
        for node in m.nodes:node['translation']=(np.array(node['translation'])-origin).tolist()
        asset=m.save(reg.out)
        h['models'][self.key]=asset['sha256']
        h['regions'][self.key]=np.r_[np.floor(lo[[0,2]]),np.ceil(hi[[0,2]])].astype(int).tolist()
        reg.entities.append(dict(id=self.host,name=self.title,p=origin.tolist(),view=dict(kind='model',asset=self.key)))
        reg.models[self.key]=asset['path']
        origin_file=HERE/self.source
        summary=record(reg.out,site=self.site,area=self.area,name=self.title,codes=self.codes,owner=self.host,
            anchors=self.anchors,origin='scripts/inspection/community/'+self.source,signature=sha(origin_file.read_bytes()),
            asset=asset,parts=m.parts,parcel=self.parcel,note=self.note,parents=self.parents,materials=self.refs,roles=self.roles)
        counts={}
        if cut:
            mask,counts=reg.ledger.replace(dict(summary,parcel=None) if cut=='partial' else summary,inspect=self.inspect,grade=self.grade,trees=self.trees)
            if not mask or not mask['render']:raise ValueError('No original source retired for '+self.site)
            h.setdefault('placements',[]).append(mask)
        item=dict(site=self.site,model=asset,anchors=self.anchors,seats=self.seats,objects=len(m.parts),
                  hits={k:sum(map(len,v))for k,v in self.hits.items()},retired=dict(counts))
        print(self.key,asset['bytes'],asset['faces'],len(m.parts),len(m.nodes),self.seats,dict(counts),flush=True)
        reg.report.append(item)
        return summary
