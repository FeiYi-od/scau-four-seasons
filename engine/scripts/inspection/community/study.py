# SPDX-License-Identifier: MIT
"""Make transportable local-space survey exhibits. This build path has no campus writer."""
import argparse,gzip,io
from types import SimpleNamespace
from mesh import *

def evidence():
    doc=json.loads((HERE/'references.json').read_text())
    entries={}
    for row in doc['entries']:
        key=row['id']
        if key in entries or not key.isalnum():raise ValueError(key)
        if row['mode'] in ('study','history','reference') and any(k in row for k in ('parcel','anchor','host')):
            raise ValueError('Do not encode a parcel for an unregistered study '+key)
        if not row.get('unknown') or not row.get('observed') or not row.get('refs'):raise ValueError('Empty evidence '+key)
        for link in row['refs']:
            if not link['url'].startswith('https://'):raise ValueError(link)
            if 'from' in link and not 0<=link['from']<link['until']:raise ValueError(link)
        entries[key]=row
    return entries

class Survey(Venue):
    def __init__(self,ctx,key,part,title,era,about,source):
        obj=ctx.info[key]
        if obj['mode'] not in ('study','history'):raise ValueError('Not a cutaway')
        self.id=key+'-'+part;self.entry=obj
        self.era=era;self.about=about
        super().__init__(SimpleNamespace(draft=ctx.draft,out=ctx.out,entities=[]),
            self.id,title,'local-space',None,[],about,source,site=self.id)
        self.host='study.'+self.id
        self.s=self.frame(room=title)
        self.shots=[];self.ports=[]
    def camera(self,tag,eye,target,fov=43):
        self.shots.append(dict(name=tag,eye=self.s.pt(eye).round(4).tolist(),
            aim=self.s.pt(target).round(4).tolist(),fov=fov))
    def port(self,name,x,y,z,width):
        self.ports.append(dict(label=name,at=self.s.pt([x,y,z]).round(4).tolist(),clearWidth=width))
    def finish(self):
        if not self.shots:raise ValueError('Camera '+self.key)
        self.export(self.model)
        m=self.model
        root=self.region.out
        glb=m.save(root)
        data=(root/'public'/glb['path']).read_bytes()
        path=root/'models'
        path.mkdir(exist_ok=True)
        (path/(self.id+'.glb')).write_bytes(gzip.decompress(data))
        hits={k:np.concatenate(rows).astype('<f4')for k,rows in self.hits.items()if rows}
        for k,t in hits.items():
            if not np.isfinite(t).all()or t.shape[1:]!=(3,3):raise ValueError(k)
        vertices={k:int(len(t)) for k,t in hits.items()}
        if hits:np.savez_compressed(path/(self.id+'.contact.npz'),**hits)
        details=[dict(p,role=self.roles[p['id']],source=self.parents[p['id']])for p in m.parts]
        bounds=np.array([np.min([row['min']for row in details],axis=0),np.max([row['max']for row in details],axis=0)])
        if not np.isfinite(bounds).all()or np.abs(bounds).max()>100:raise ValueError('Unexpected world coordinates')
        if sum(a['faces'] for a in details)!=m.faces:raise ValueError(self.id)
        names=[self.source,'study.py','mesh.py','graphics.py','joinery.py','cabinet.py','references.json']
        if self.id=='scocean-door':names.append('marine.py')
        if self.id=='scelectronics-door' or self.source=='rooms.py':names.extend(['rooms.py','life.py'])
        if self.source in ('rooms.py','marine.py'):names.append('shopfront.py')
        links=[dict(label=name,sha256=sha((HERE/name).read_bytes()))for name in dict.fromkeys(names)]
        for font_var in ('WUSHAN_FONT','WUSHAN_BOLD'):
            if os.environ.get(font_var):
                font_file=Path(os.environ[font_var])
                links.append(dict(label=font_file.name,sha256=sha(font_file.read_bytes())))
        common=dict(id=self.id,key=self.entry['id'],title=self.title,period=self.era,about=self.about,
                    bounds=bounds.tolist(),sources=links,objects=len(details),seats=self.seats,contacts=vertices,
                    shots=self.shots,ports=self.ports,nodes=len(m.nodes),triangles=m.faces,bytes=len(data),sha256=glb['sha256'])
        packet=dict(schema=1,space='local',axes='XYZ · metres · Y up · front +Z',placement=None,
                    model=common,source=self.entry,materials=self.refs,parts=details,entities=self.region.entities)
        (path/(self.id+'.json')).write_text(json.dumps(packet,ensure_ascii=False,indent=2)+'\n')
        print(self.id,len(details),'parts',m.faces,'faces',self.seats,'slots',len(data),'B',flush=True)
        return common

def build():
    p=argparse.ArgumentParser()
    p.add_argument('--out',required=True,type=Path)
    p.add_argument('--draft',action='store_true')
    p.add_argument('names',nargs='*')
    args=p.parse_args()
    args.info=evidence()
    from shopfront import entries
    import rooms
    options={**entries(),**rooms.entries()}
    if len(options)!=len(entries())+len(rooms.entries()):raise ValueError('duplicate build key')
    if not set(args.names)<=set(options) or len(args.names)!=len(set(args.names)):raise ValueError(sorted(options.keys()))
    args.out.mkdir(parents=True,exist_ok=False)
    result=[]
    for key in args.names or options:
        part=options[key](args)
        if part.id!=key:raise ValueError((key,part.id))
        result.append(part.finish())
    fields=dict(schema=1,space='local',draft=args.draft,models=result,
                entries=[args.info[key] for key in dict.fromkeys(m['key'] for m in result)])
    (args.out/'index.json').write_text(json.dumps(fields,ensure_ascii=False,indent=2)+'\n')
if __name__=='__main__':
    # Models import Survey from study. The CLI and callers share the same module.
    sys.modules.setdefault('study',sys.modules[__name__])
    build()
