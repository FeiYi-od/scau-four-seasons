# SPDX-License-Identifier: GPL-3.0-only
"""R28c retakes. One frozen plan per device, frame numbering as in the original negative."""
from pathlib import Path
import sys, os, json, time, hashlib, fcntl
from types import SimpleNamespace as Options
import bpy
HERE=Path(__file__).resolve().parent
sys.path[:0]=[str(HERE),str(HERE.parents[1]/'gpu'),str(HERE.parents[1]/'sharp'),str(HERE.parents[1]/'light36')]
sys.dont_write_bytecode=True
import clarity_render as base
base.bpy=bpy
def digest(p): return hashlib.sha256(p.read_bytes()).hexdigest()
def poses(shot,n,start,end):
    # Give editorial the middle cut as early as possible, then the two handles.
    if start==1 and n==end:
        mid={27:43,11:54,34:49,16:73,13:79,22:67}.get(shot)
        if mid:
            return [*range(mid,mid+24),*range(mid-12,mid),*range(mid+24,mid+36),
                    *range(1,mid-12),*range(mid+36,n+1)]
    return list(range(start,end+1))
def draw(item,gpu,device,limit,local):
    import struct,zlib
    shot=item['id']
    n=base.TIMING[shot][1];first=item.get('first',1);last=item.get('last',n)
    assert 1<=first<=last<=n
    order=poses(shot,n,first,last)
    assert sorted(order)==list(range(first,last+1))
    name=item['name']
    width=item.get('width',1920)
    h=width*9//16
    f=root/name;f.mkdir(exist_ok=True)
    meta=dict(item=item,first=first,last=last,count=len(order),model=base.SHA,
              script=digest(Path(__file__)),original=digest(Path(base.__file__)),scene0=base.TIMING[shot][0])
    if item.get('sun'):
        import sunlook
        meta['light_script']=digest(Path(sunlook.__file__))
    conf=f/'setup.json'
    if conf.exists():assert json.loads(conf.read_bytes())==meta
    else:base.write_json(conf,meta)
    if (f/'complete.json').exists():return gpu
    args=Options(width=width,spp=item['spp'],backend=device)
    context=sunlook.setup(base,shot,args,item['sun']) if item.get('sun') else base.setup(shot,args)
    with context as ctx:
        sc,cam=ctx[:2]
        cy=sc.cycles;r=sc.render
        if local:cy.denoising_use_gpu=bpy.context.preferences.addons['cycles'].preferences.has_oidn_gpu_devices()
        cy.use_adaptive_sampling=False
        cy.filter_width=item.get('filter',1.42)
        r.motion_blur_shutter=item.get('shutter',.35)
        if item.get('sun'):
            cy.max_bounces=5;cy.diffuse_bounces=2;cy.volume_bounces=1;cy.glossy_bounces=3;cy.transparent_max_bounces=9
        r.image_settings.compression=15
        cw,ch=width,h
        if 'crop' in item:
            x,y,cw,ch=item['crop']
            r.use_border=True;r.use_crop_to_border=True
            # Bounds a quarter pixel inside the target floor bucket.
            r.border_min_x=(x+.12)/width;r.border_max_x=(x+cw+.12)/width
            r.border_min_y=(h-y-ch+.12)/h;r.border_max_y=(h-y+.12)/h
        rows=[]
        for k in order:
            if time.time()>limit: print('BUDGET',name,k,flush=True);raise TimeoutError('Protected transfer window')
            p=f/f'{k:04d}.png'; stamp=p.with_suffix('.json')
            if stamp.exists():
                row=json.loads(stamp.read_bytes()); assert digest(p)==row['sha256']
                rows.append(row);continue
            frame=meta['scene0']+k-1
            t=time.monotonic()
            tmp=f/('.temp-'+p.name)
            print('START36',name,k,frame,flush=True)
            sc.frame_set(frame)
            assert sc.camera==cam and sc.frame_current==frame
            if item.get('sun'):
                sunlook.validate(sc,cam,ctx[2])
                r.filepath=str(tmp)
                assert 'FINISHED' in bpy.ops.render.render(write_still=True,scene=sc.name)
            else:
                gpu=base.expose(sc,cam,frame,tmp,gpu,args)
            if not item.get('crop'):sha=base.png_hash(tmp,width)
            else:
                data=tmp.read_bytes()
                assert struct.unpack('>II',data[16:24])==(cw,ch),str(struct.unpack('>II',data[16:24]))
                sha=digest(tmp)
            if p.exists():
                if digest(p)!=sha:raise ValueError('Unregistered earlier frame. Keep both and inspect')
                tmp.unlink()
            else:tmp.replace(p)
            row=dict(file=p.name,sha256=sha,frame=frame,seconds=round(time.monotonic()-t,3),gpu=gpu,width=cw,height=ch)
            base.write_json(stamp,row);rows.append(row)
            print('FINISHED36',name,k,row['seconds'],flush=True)
        assert len(set(a['sha256'] for a in rows))==len(order)
        base.write_json(f/'complete.json',dict(**meta,frames=sorted(rows,key=lambda a:a['file'])))
        print('WRAP36',name,len(rows),flush=True)
    return gpu
if __name__=='__main__':
    plan_path,folder,backend,until=sys.argv[sys.argv.index('--')+1:]
    root=Path(folder).resolve();root.mkdir(parents=True,exist_ok=True)
    local=backend=='METAL'
    with (root/'.shoot.lock').open('a') as lock:
        fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
        base.verify_source()
        if local:
            import metal
            metal.bpy=bpy;gpu=metal.select_gpu()
        else:gpu=base.select_gpu(backend)
        for task in json.loads(Path(plan_path).read_bytes()):
            gpu=draw(task,gpu,backend,int(until),local)
        print('COMPLETE36',flush=True)
