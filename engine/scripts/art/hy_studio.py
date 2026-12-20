#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""Plan and resume a bounded TokenHub batch from original Wushan art. No runtime network."""
import argparse, base64, dataclasses, hashlib, json, os, re, struct, sys, time
from pathlib import Path
from hy_transport import StudioError, Transport, safe_result, keychain

ROOT = Path(__file__).resolve().parents[2]
MESH, RIG, MOTION = "hy-3d-3.6", "hy-3d-rigging", "hy-3d-motion"
def digest(b): return hashlib.sha256(b).hexdigest()
def read(path): return json.loads(path.read_text("utf-8"))
def fail(message): raise StudioError(message)
def need(test, message):
    if not test: fail(message)
def write(path, obj, *, new=False):
    path.parent.mkdir(exist_ok=True, parents=True)
    target = path if new else path.with_suffix(".part-"+str(os.getpid()))
    with target.open("x",encoding="utf-8") as f:
        json.dump(obj, f, indent=2, ensure_ascii=False)
        f.write("\n");f.flush();os.fsync(f.fileno())
    if not new: target.replace(path)

@dataclasses.dataclass(frozen=True)
class Job:
    name: str
    body: dict
    points: int
    ext: str
    requires: object = None
    @property
    def uid(self):
        return digest(json.dumps(self.body,sort_keys=True).encode())
    @property
    def model(self): return self.body["model"]
    def path(self, dest): return dest/self.name/self.uid[:16]

def plan(name, root=ROOT):
    need(bool(re.fullmatch(r'(mesh|rig|motion)\.[a-z][a-z0-9_-]{0,47}',name)),'任务名无效')
    stage, slug = name.split('.')
    if stage=='motion':
        clip=read(root/'art'/'motions'/(slug+'.json'))
        p, t=clip["prompt"],clip["seconds"]
        need(clip['id']==slug and clip["schema"]==1 and 0<len(p)<=128 and type(t) is int and 1<=t<=12, "动作说明或时长不合规")
        return Job(name,dict(model=MOTION,prompt=p,duration=t,enable_mesh=False,enable_rewrite=False,enable_duration_est=False),10,"fbx")
    collection='wardrobe' if (root/'art'/'wardrobe'/slug/'asset.json').is_file() else 'cast'
    folder=root/'art'/collection/slug
    asset=read(folder/'asset.json')
    need(asset['id']==slug and asset['schema']==1 and asset['reference']['file']=='reference.png', "角色清单无效")
    spec = asset["mesh"]
    n = spec["targetFaces"]
    need(type(n) is int and 1000<=n<=2_000_000 and spec["texture"]=="4k", "超出本批规格")
    if stage=="rig":
        mesh = plan("mesh."+slug,root)
        t=asset["rig"]["motionType"]
        need(type(t) is int and 1<=t<=48 and asset["rig"]["posture"] in ("A","T"), "骨架参数无效")
        return Job(name,dict(model=RIG,source=mesh.uid,motion_type=t),10,"fbx",mesh)
    f=folder/'reference.png'
    need(not f.is_symlink() and f.resolve().parent==root.resolve()/'art'/collection/slug,"原画路径失效")
    b=f.read_bytes()
    need(b[:8]==b'\x89PNG\r\n\x1a\n' and 24<len(b)<=6_000_000 and digest(b)==asset["reference"]["sha256"],"原画指纹或大小异常")
    need(all(128<=x<=5000 for x in struct.unpack(">II",b[16:24])), "原画尺寸超限")
    args=dict(model=MESH,generate_type="Normal",image_base64=base64.b64encode(b).decode("ascii"),
              enable_pbr=spec["pbr"],tex_res="4k",tex_fmt="jpeg",bake_lighting=False,
              face_count=n,face_strict_mode=False,seam_less=False)
    return Job(name,args,45,"glb")

def load_job(job,dest):
    f = job.path(dest)/'receipt.json'
    need(not f.is_symlink() and not f.parent.is_symlink() and not f.parent.parent.is_symlink(),"任务目录无效")
    if not f.is_file(): return {}
    doc=read(f)
    need(isinstance(doc,dict),"回执无效")
    if doc.get('status')=='saved':
        name='original.'+job.ext
        need(doc.get('file')==name and not (f.parent/name).is_symlink(),"回执来源路径无效")
    if "id" in doc: need(isinstance(doc["id"],str) and re.fullmatch('[0-9a-zA-Z_-]{5,96}',doc["id"]),"回执任务号无效")
    need(doc["fingerprint"]==job.uid and doc["model"]==job.model and doc["name"]==job.name,"任务版本不匹配")
    return doc

def artifact_url(job, result):
    parts=result.get("data")
    need(isinstance(parts,list),"返回文件列表无效")
    for part in parts:
        need(isinstance(part,dict),"返回文件条目无效")
        if str(part.get("type","")).lower()==job.ext and isinstance(part.get("url"),str):
            return safe_result(part["url"])
    fail("未返回要求的 "+job.ext+" 文件")

def query(job,receipt,api):
    need(receipt.get("id"),"无已确认任务号，请对照控制台记录")
    result=api.call('query',dict(model=job.model,id=receipt['id']))
    need(str(result.get("id",receipt['id']))==receipt['id'],"查询结果的任务号不一致")
    return result

def source_for(job,dest,api):
    body=job.body.copy()
    if job.requires:
        parent=job.requires; row=load_job(parent,dest)
        need(row.get("status")=="saved" and row["bytes"]<=60_000_000,"须先取回小于 60MB 的原 GLB")
        path=parent.path(dest)/row['file']
        need(digest(path.read_bytes())==row["sha256"],"输入模型已变动")
        src = query(parent,row,api)
        body.pop("source")
        body["file_3d"]={"url":artifact_url(parent,src),"type":"glb"}
    return body

def submit(job,dest,api):
    receipt=load_job(job,dest)
    if receipt:
        need(receipt.get('id'),"此版本可能已提交，请对照控制台记录，禁止重复扣费")
        return receipt
    path=job.path(dest)/'receipt.json'
    body=source_for(job,dest,api)
    receipt=dict(name=job.name,model=job.model,fingerprint=job.uid,estimate=job.points,status="pending",time=int(time.time()))
    write(path,receipt,new=True) # claim once, even when two artists submit concurrently
    try:
        result=api.call("submit",body)
        value=result.get('id','')
        need(type(value) in (str,int),'未返回有效任务号')
        rid=str(value)
        need(bool(re.fullmatch('[0-9a-zA-Z_-]{5,96}',rid)), "未返回有效任务号")
    except StudioError as error:
        receipt.update(status="unconfirmed",error=str(error))
        write(path,receipt)
        raise
    status=result.get("status","queued")
    receipt.update(id=rid,status=status if status in ("queued","in_progress","completed","failed") else "unknown")
    write(path,receipt)
    return receipt

def check_bytes(data,ext):
    # Structural checks happen before saving, followed by a full offline
    # import. Do not write a truncated download as a completed original.
    if ext=='glb':
        msg='返回的 GLB 不完整'
        need(len(data)>=32 and data[:4]==b'glTF' and struct.unpack_from('<II',data,4)==(2,len(data)),msg)
        n,kind=struct.unpack_from('<II',data,12)
        offset=20+n
        need(kind==0x4E4F534A and 0<n<=8*1024**2 and n%4==0 and offset+8<=len(data),msg)
        b,kind=struct.unpack_from('<II',data,offset)
        need(kind==0x004E4942 and b>0 and b%4==0 and offset+8+b==len(data),msg)
        try:
            doc=json.loads(data[20:offset])
            need(doc["asset"]["version"]=="2.0" and isinstance(doc["meshes"],list) and doc["meshes"],msg)
            buffers=doc['buffers']
            need(isinstance(buffers,list) and len(buffers)==1 and 'uri' not in buffers[0],msg)
            size=buffers[0]['byteLength']
            need(type(size) is int and size>0 and 0<=b-size<=3,msg)
        except (ValueError, TypeError, KeyError, IndexError, RecursionError):
            fail(msg)
    elif ext=='fbx':
        binary=data.startswith(b'Kaydara FBX Binary  \x00\x1a\x00') and len(data)>=160 and (
            6000<=struct.unpack_from('<I',data,23)[0]<=9000 and
            data.endswith(bytes.fromhex('f85a8c6adef5d97eece90ce3758f290b')))
        ascii_file=data.startswith((b'; FBX',b'FBXHeaderExtension:')) and data.rstrip().endswith(b'}') and all(
            key in data for key in (b'FBXHeaderExtension:',b'Objects:',b'Connections:'))
        need(binary or ascii_file,'返回的 FBX 不完整')
    else:
        fail('未支持的文件格式')

def collect(job,dest,api):
    folder=job.path(dest)
    path=folder/'receipt.json'
    receipt=load_job(job,dest)
    if receipt.get('status')=='saved':
        need(digest((folder/receipt['file']).read_bytes())==receipt['sha256'],"本地文件校验失败")
        return receipt
    result=query(job,receipt,api)
    status=result.get("status")
    need(status in ("queued","in_progress","completed","failed"), "未知状态，请查看控制台")
    receipt.update(status=status)
    if result.get('result_credit_consumed') is not None:
        credits=str(result['result_credit_consumed'])
        need(bool(re.fullmatch(r"[0-9]{1,8}(?:[.]0+)?",credits)),"返回积分无效")
        receipt.update(credits=int(credits.split('.')[0]))
    write(path,receipt)
    if status=="completed":
        url=artifact_url(job,result)
        data=api.fetch(url)
        check_bytes(data,job.ext)
        filename="original."+job.ext
        file=folder/filename
        need(not file.is_symlink(),"原件路径不能是链接")
        if file.exists():
            need(digest(file.read_bytes())==digest(data), "已有同名不同内容的原件，拒绝覆盖")
        else:
            with file.open('xb') as out:
                out.write(data)
        receipt.update(file=filename,bytes=len(data),sha256=digest(data),status="saved")
        write(path,receipt)
    return receipt

def report(job,row):
    status=row.get("status","ready")
    if status not in ("queued","in_progress","completed","failed","unknown","pending","saved","unconfirmed","ready"):
        status="unknown"
    credits=row.get('credits')
    label=credits if type(credits) is int else str(job.points)+' expected'
    size=row.get("bytes");sha=row.get("sha256")
    artifact=str(size)+" bytes "+sha[:14] if type(size) is int and isinstance(sha,str) and re.fullmatch('[0-9a-f]{64}',sha) else ""
    print(job.name,status,label,"credits",artifact,flush=True)

def run(argv=None,client=Transport,dest=ROOT/'local'/'studio'/'hy'):
    os.umask(0o077)
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('action',choices=['plan','submit','collect','status'])
    ap.add_argument('ids',nargs='*',help='mesh.lin, rig.lin, motion.welcome, …')
    ap.add_argument('--max-credits',type=int,default=0,help="limit new submissions for this invocation")
    ap.add_argument('--wait',type=int,default=0,help="seconds to poll submitted jobs")
    args=ap.parse_args(argv)
    if args.action=="status":
        print("credential available" if keychain(False) else "no local credential")
    jobs=[plan(name) for name in dict.fromkeys(args.ids)]
    new=[j for j in jobs if not load_job(j,dest)]
    est=sum(j.points for j in new)
    if args.action in ("plan","status"):
        for job in jobs: report(job,load_job(job,dest))
        print("new",est,"credits, before free allowances CNY %.2f"%(est*.12))
        return
    need(jobs and args.wait>=0,"请指定任务和有效等待时长")
    if args.action=='submit':
        need(est<=args.max_credits,"待提交任务超过本批积分预算")
        for model,limit in [(MESH,3),(RIG,1),(MOTION,1)]:
            need(sum(j.model==model for j in new)<=limit, '请分批提交 '+model)
    api=client()
    if args.action=='submit':
        for job in jobs: report(job,submit(job,dest,api))
        if not args.wait: return
    end=time.monotonic()+args.wait
    active=list(jobs)
    changed={}
    while active:
        for job in list(active):
            row=collect(job,dest,api)
            if changed.get(job.name)!=row['status']:
                report(job,row);changed[job.name]=row['status']
            if row['status']=='failed': fail(job.name+" 任务失败，请核对腾讯云任务记录")
            if row['status']=='saved': active.remove(job)
        if not active or time.monotonic()>=end: break
        time.sleep(min(8,max(0,end-time.monotonic())))
    if active and args.wait: fail("等待超时，可用 collect 续查相同任务")

if __name__=='__main__':
    try: run()
    except (StudioError, OSError, ValueError, KeyError) as error:
        print(str(error) if isinstance(error,StudioError) else '本地文件或清单不完整，请核对后重试',file=sys.stderr)
        sys.exit(2)
