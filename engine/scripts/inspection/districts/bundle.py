# SPDX-License-Identifier: MIT
"""Install authored spatial packets in a fresh local game without duplicating their predecessors."""
from collections import Counter
from pathlib import Path
import argparse,gzip,sys,json
import numpy as np
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'garden'))
from authored import Part,normals
from garden_mesh import Model
from build import stage,pack_layer
from common import compact,zipped,binary,sample
from surface import contact_pages
from registry import record
from seams import Ledger,sha,bank,fall

def rounded(v):
    return np.array(v,dtype=float).round(4).tolist()

class Packet:
    def __init__(self,paths,site):
        roots=[p for p in paths if (p/(site+'.json')).is_file()]
        if len(roots)!=1:raise ValueError('Provide one export of '+site)
        self.site=site
        self.file=path=roots[0]/site
        self.doc=a=json.loads(path.with_suffix('.json').read_bytes())
        if a['geometry']!='evaluated' or a['datum']!=6.13 or a['id']!=site:raise ValueError('Packet frame mismatch '+site)
        self.objects=a['objects']
        self.source={v['id']:v for v in self.objects}
        raw=path.with_suffix('.bin')
        size=a['counts']['triangles']
        from inspection.r79_blender import digest
        if raw.stat().st_size!=80*size or digest(raw)!=a['binarySha256']:raise ValueError('Stale Blender packet')
        self.xyz=np.memmap(raw,'<f4','r',shape=(2,size,3,3))
        self.mat=np.memmap(raw,'<u4','r',offset=76*size,shape=size)
        self.rgb=np.array([m['base'][:3] for m in a['materials']],dtype='f4')
        self.tread=(np.array([m.get('tread',m['base'][:3]) for m in a['materials']],dtype='f4')
                    if any('tread' in m for m in a['materials'])else None)
        self.parts={}
    def take(self,i):
        if i in self.parts:return self.parts[i]
        obj=self.objects[i]
        begin=obj['start']
        at=slice(begin,begin+obj['triangles'])
        p,n=self.xyz[:,at]
        if 'instanceOf' in obj:
            t=np.asarray(obj['relative'],dtype='f8')
            p=(p@t[:,:3].T+t[:,3]).astype('f4')
            n=n@np.linalg.inv(t[:,:3])
            n=(n/np.maximum(np.linalg.norm(n,axis=2,keepdims=True),1.e-12)).astype('f4')
            if np.linalg.det(t[:,:3])<0:p,n=p[:,::-1],n[:,::-1]
        label=obj['name'].split(' / ')[-1]
        slots=self.mat[at]
        rgb=self.rgb[slots]
        if self.tread is not None:
            rgb=np.where((n[:,:,1].mean(1)>.6)[:,None],self.tread[slots],rgb)
        self.parts[i]=Part(obj['id'],label,p,n,rgb)
        return self.parts[i]
    def items(self):
        return [self.take(i)for i,o in enumerate(self.objects)if o['triangles']]

class Site:
    def __init__(self,region,site,key,title,parcel=None):
        self.region=region
        self.packet=Packet(region.sources,site)
        area=self.packet.doc['zone']
        self.area='qilin_south' if area=='qilin' else area
        self.name=title
        self.key=key
        self.site=site
        self.parcel=parcel or self.packet.doc.get('parcel')
        self.models=Model(key)
        self.host='district.'+key
        self.anchors=[]
        self.surfaces={}
        self.grade=None
        self.mask=None
        self.trees={}
        self.withdraw=[]
        self.extra=[]
        self.notes=''
    def p(self,i):return self.packet.take(i)
    def entity(self,k,name,p,**fields):
        item=dict(id=self.host+'.'+k,name=name,p=rounded(p),**fields)
        self.region.entities.append(item)
        return item
    def anchor(self,key,name,p,target):
        o=self.entity(key,name,p,tags=['district.'+self.area],anchor=dict(travel=True,target=rounded(target)))
        self.anchors.append(o['id'])
        return o
    def seats(self,part,n,center,floor,forward=None,*,margin=.34,spacing=.64):
        # The seat and all locations share the authored board's local axes.
        for j,b in enumerate(part.p.reshape(n,-1,3)):
            x,_,z=(b.min(0)+b.max(0))/2
            yaw=np.arctan2(x-center[0],z-center[1]) if forward is None else forward
            axes=b[:,[0,2]]-np.array([x,z])
            _,vec=np.linalg.eigh(axes.T@axes)
            u,v=vec[:,-1]
            normal=np.array([-v,u])
            if normal@np.array([np.sin(yaw),np.cos(yaw)])<0:normal*=-1
            yaw=float(np.arctan2(*normal))
            w,d=np.ptp(axes@np.column_stack([[u,v],normal]),0)
            h=round(float(b[:,1].max()-floor),4)
            if not (.18<=d<=.8 and .24<=h<=.78 and .45<=w<=7):
                raise ValueError((part.name,w,d,h))
            # Keep the player's shoulders clear of columns at board ends.
            m=max(1,min(7,int((w-2*margin)/spacing)+1))
            seats=[dict(id='s'+str(i+1),at=[round((i-(m-1)/2)*spacing,4),h*.5,0],depth=round(float(d),4),
                        height=h,source=part.source)for i in range(m)]
            self.entity('seat.'+str(j+1),self.name+' · 坐凳 '+str(j+1),[x,floor+h*.5,z],yaw=yaw,
                body=dict(mode='fixed',shape='box',size=rounded([w,h,d]),friction=.68),seat=dict(slots=seats))
    def add(self,name,faces,support):
        if not len(faces):return
        self.surfaces[name]=len(faces)
        self.region.add(self.key+'-'+name,faces,support)
    def floor(self,name,indices):
        self.add(name,np.concatenate([self.p(i).surfaces() for i in indices]),True)
    def walls(self,indices):
        t=np.concatenate([self.p(i).p for i in indices])
        self.add('solid',t[np.abs(normals(t)[:,0,1])<.68],False)
    def assemble(self):
        if not self.models.parts:self.models.authored(self.packet.items()+self.extra)
        if not self.models.parts:raise ValueError(self.site)
        items=self.models.parts
        lo=np.min([v['min'] for v in items],0)
        hi=np.max([v['max'] for v in items],0)
        origin=np.array(rounded((lo+hi)*.5))
        for node in self.models.nodes:
            node['translation']=(np.array(node.get('translation',[0,0,0]))-origin).tolist()
        asset=self.models.save(self.region.out)
        self.region.models[self.key]=asset['path']
        self.region.h['models'][self.key]=asset['sha256']
        self.region.h['regions'][self.key]=np.r_[np.floor(lo[[0,2]]),np.ceil(hi[[0,2]])].astype(int).tolist()
        self.region.entities.append(dict(id=self.host,name=self.name,p=origin.tolist(),view=dict(kind='model',asset=self.key)))
        d=self.packet.doc
        info=record(self.region.out,site=self.site,name=self.name,area=self.area,codes=d['codes'],owner=self.host,
            anchors=self.anchors,origin=d['scene']+' / '+d['collection'],signature=d['sha256'],
            asset=asset,parts=items,parcel=self.parcel,parents=self.packet.source,note=self.notes,
            materials=[m['name']for m in d['materials']],bindings=getattr(self,'bindings',[]))
        cut,counts=self.region.ledger.replace(info,grade=self.grade,inspect=self.mask,trees=self.trees,withdraw=self.withdraw)
        if cut:
            if cut['render']:
                self.region.h.setdefault('placements',[]).append(cut)
            else:raise ValueError((self.site,'retirement without a render reference',counts))
        report=dict(asset=asset,host=self.host,site=self.site,objects=len(items),contacts=self.surfaces,
                    retired=counts,source=d['counts'],anchors=self.anchors,notes=self.notes)
        self.region.report.append(report)
        print(self.site,asset['faces'],asset['bytes'],'B',self.surfaces,dict(counts),flush=True)
        return info

class District:
    def __init__(self,args):
        self.out=args.out
        self.sources=args.sources
        self.name=args.layer
        self.ledger=Ledger(args.base,args.cache)
        self.door_source=getattr(args,'door_source',None)
        stage(args.base,self.out)
        self.sources=list(args.sources)
        self.models={}
        self.entities=[]
        self.report=[]
        self.pages=[]
        self.paths=[]
        atlas=self.ledger.atlas
        self.h=dict(schema=1,name=self.name,geometry=atlas['geometry']['sha256'],contact=atlas['contact']['sha256'],
                    models={},regions={},pages=[],supports=[])
    def add(self,key,faces,support):
        tag=self.name+'-'+key
        used=False
        for ref,data in contact_pages('floor'if support else 'wall',faces):
            ref[2]=tag
            self.h['pages'].append(ref);self.pages.append(data)
            used=True
        if used and support:self.h['supports'].append(tag)
    def finish(self):
        if 'placements'in self.h:self.h['parentLayer']=self.ledger.parent
        data=binary(self.h,b''.join(self.pages))
        blob=zipped(data,7)
        asset='campus/'+self.name+'.bin.gz'
        atlas=self.ledger.atlas
        file=self.out/'public'/asset
        if file.exists() or any(s['path']==asset for s in atlas['layers']):raise ValueError('Already installed '+asset)
        file.write_bytes(blob)
        atlas['layers'].append(dict(path=asset,bytes=len(blob),sha256=sha(blob)))
        (self.out/'content/campus/atlas.json').write_bytes(compact(atlas)+b'\n')
        pack=dict(schema=1,id='campus.'+self.name,title='五山 · 分区原模',map='campus',requires=['campus.world'],
                  models=self.models,entities=self.entities)
        if self.paths:pack['paths']=self.paths
        (self.out/f'content/packs/campus.{self.name}.json').write_bytes(compact(pack)+b'\n')
        (self.out/(self.name+'-inventory.json')).write_bytes(compact(dict(sites=self.report,bytes=len(blob),raw=len(data))))
        print('layer',self.name,len(self.h['pages']),len(data),len(blob),len(self.models),flush=True)

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--base',required=True,type=Path)
    parser.add_argument('--out',required=True,type=Path)
    parser.add_argument('--cache',required=True,type=Path)
    parser.add_argument('--sources',required=True,nargs='+',type=Path)
    parser.add_argument('--layer',default='districts')
    parser.add_argument('--door-source',type=Path,help='R74.4 terrain74/model for exact retirement of superseded entrances')
    parser.add_argument('--sets',nargs='+',required=True)
    args=parser.parse_args()
    region=District(args)
    for name in args.sets:
        if name=='parks':
            from parks import lakeside
            lakeside(region,Site)
        elif name in ('central','archives','gym','hotel','lakeside','info','historic'):
            import central
            getattr(central,name)(region,Site)
        elif name=='qilin':
            from qilin import qilin
            qilin(region,Site)
        elif name in ('q31','q32','q35','q36','q37','q40'):
            from qilin import install
            install(region,Site,int(name[1:]))
        elif name=='northbank':
            from northbank import northbank
            northbank(region,Site)
        elif name=='pools':
            from pools import pools
            pools(region,Site)
        elif name in ('taishan','stand','maker','northgate','eastwall','huijing'):
            import taishan
            getattr(taishan,name)(region,Site)
        else:raise ValueError(name)
    region.finish()

if __name__=='__main__':main()
