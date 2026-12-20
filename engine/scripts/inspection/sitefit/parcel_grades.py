# SPDX-License-Identifier: MIT
"""Compile a shared grade into placed roads without bending building meshes.
Only the road and lamp primitives of the signed Huashan contribution are eligible.
A lamp moves as one rigid assembly, including its independent collision volume.
"""
from roster import check,unpack
from pathlib import Path
from hashlib import sha256
import gzip,json,struct
import numpy as np

def encode(x):
    return json.dumps(x,ensure_ascii=False,allow_nan=False,separators=(',',':')).encode()

def digest(data):return sha256(data).hexdigest()

def smooth(v):
    t=np.clip(v,0.,1.)
    return t*t*(3.-2.*t)

class Grade:
    def __init__(self,surface,road,fit):
        h,data=unpack(surface)
        self.x,self.z,self.cell=h['x'],h['z'],h['step']
        self.cols=h['width']//self.cell+1
        rows=h['height']//self.cell+1
        n=self.cols*rows
        a=np.frombuffer(data,'u1',count=n*2).reshape(2,n).astype('i2')
        before=np.cumsum((a[0]+a[1]*256).reshape(rows,-1),axis=1,dtype='i2').ravel()
        bed=unpack(road)[0]['roadbed']
        for i,_,to in bed['grid']:before[i]=to
        self.base=before
        self.delta=np.zeros(n,dtype='i2')
        for i,old,new in fit['grid']:
            check(before[i]==old,('Re-survey road contact',i,old,int(before[i])))
            self.delta[i]=new-old
        self.fine=(self.cols-1)*4+1
        self.extra=np.zeros(((rows-1)*4+1)*self.fine,dtype='i2')
        for i,d in bed['refine']:self.extra[i]=d
        self.xy=fit['paint']['axes'][0]
        self.lamps=[]
    def sample(self,p,table,steps=1):
        w=self.cols if steps==1 else self.fine
        u=(p[:,0]-self.x)*steps/self.cell
        v=(p[:,2]-self.z)*steps/self.cell
        i=np.floor(u).astype(int);j=np.floor(v).astype(int);k=i+j*w
        check((i>=0).all()and(i<w-1).all()and(j>=0).all()and(k+w+1<len(table)).all(),'Road outside the heightfield')
        u=u-i;v=v-j
        a,b,c,d=(table[q].astype(float)for q in (k,k+1,k+w,k+w+1))
        return (a+(b-a)*u+(c-a)*v+np.maximum(0.,u+v-1.)*(a-b-c+d))*.01
    def grade(self,p):
        return self.sample(p,self.base)+self.sample(p,self.extra,4)
    def shift(self,p):
        return self.sample(p,self.delta)
    def settle(self,p):
        x,z,c,s=self.xy
        u=c*(p[:,0]-x)-s*(p[:,2]-z)
        v=-s*(p[:,0]-x)-c*(p[:,2]-z)
        dy=self.shift(p)
        w=smooth(abs(dy)/.162)
        # The native running surface is 66 mm above the survey. Fade down
        # to the walkable grade where it meets a measured entrance. Curb
        # relief and the buried skirts share the same displacement.
        delta=dy-.059*w
        # Two segments run past the actual V11 forecourt. Keep the
        # measured plaza as the top surface up to its perimeter. The
        # road edge reappears beyond that line, without cutting its UVs.
        near=smooth((u+14.5)/1.5)*(1.-smooth((u-64.98)/.64))
        apron=near*smooth((v+14.53)/.52)*(1.-smooth((v+5.)/1.))
        y=self.grade(p)+.066
        tie=-2.873-.014-.15*smooth((v+14.15)/.43)
        # The return along the five metre flight has an independent grade.
        stairs=smooth((u-61.85)/3.)*smooth((v+13.6)/3.5)
        tie+=stairs*np.clip((v+13.6)*.29,0,1.68)
        return delta+apron*(np.minimum(tie,y+delta)-(y+delta))
    def road(self,p,n):
        dy=self.settle(p)
        active=np.flatnonzero(abs(dy)>.00012)
        if not len(active):return 0
        q=p[active].astype(float)
        # Inverse-transpose of the vertical deformation. Respect each of
        # the authored normals along kerbs rather than averaging a hard edge.
        def derivative(k):
            r=np.eye(3)[k]*.061
            return (self.settle(q+r)-self.settle(q-r))/.122
        v=n[active].astype(float)
        v[:,0]-=derivative(0)*v[:,1]
        v[:,2]-=derivative(2)*v[:,1]
        n[active]=np.rint(v/np.maximum(1.e-9,np.linalg.norm(v,axis=1)[:,None])*127.).astype('i1')
        p[active,1]+=dy[active]
        return len(active)
    def lights(self,p):
        if not np.any(np.abs(self.shift(p))>.00001):return 0
        check(len(p)%360==0,'Changed lamp topology')
        hits=0
        for unit in p.reshape(-1,360,3):
            foot=unit[unit[:,1]<unit[:,1].min()+.001].mean(0,dtype=float)
            dy=int(np.rint(self.shift(foot[None,:])[0]*100))
            if not dy:continue
            check(np.ptp(unit,axis=0)[1]>5.8 and max(np.ptp(unit[:,[0,2]],axis=0))<3.,'Split lamp')
            unit[:,1]+=dy*.01
            self.lamps.append((foot,dy))
            hits+=360
        return hits
    def posts(self,head,tail):
        out=bytearray(tail)
        offset=0;hits=[0]*len(self.lamps)
        for tx,tz,kind,count,*_ in head['pages']:
            end=offset+count*18
            if kind=='hsreal-lamp':
                arr=np.frombuffer(tail[offset:end],'u1').reshape(18,count).T.copy().view('<i2').reshape(-1,3,3)
                center=arr.mean(1)[:,[0,2]]*.01+[tx*32,tz*32]
                for i,(foot,dy) in enumerate(self.lamps):
                    pick=np.linalg.norm(center-foot[[0,2]],axis=1)<.40
                    if not pick.any():continue
                    hits[i]+=int(pick.sum())
                    arr[pick,:,1]+=dy
                out[offset:end]=arr.view('u1').reshape(-1,18).T.tobytes()
            offset=end
        check(all(v==12 for v in hits),('Unmatched lamp collision',hits))
        return bytes(out)

def model(data,g):
    b=bytearray(gzip.decompress(data))
    magic,version,total,ln,tag=struct.unpack_from('<4sIII4s',b)
    check(magic==b'glTF' and version==2 and total==len(b) and tag==b'JSON','Invalid model')
    root=json.loads(b[20:20+ln])
    def field(i,kind,shape,dtype,stride):
        a=root['accessors'][i];view=root['bufferViews'][a['bufferView']]
        check(a['componentType']==kind and a['type']==shape and view.get('byteStride',stride)==stride,'Re-exported layout')
        off=28+ln+view.get('byteOffset',0)+a.get('byteOffset',0)
        return np.ndarray((a['count'],3),dtype=dtype,buffer=b,offset=off,strides=(stride,np.dtype(dtype).itemsize))
    changed={}
    for node in root['nodes']:
        name=node['name']
        road='-road_mesh-' in name;lamp='-lamp-' in name
        if not road and not lamp:continue
        check(set(node).issubset({'mesh','name','extras'}),'Unsupported transform')
        for part in root['meshes'][node['mesh']]['primitives']:
            ref=part['attributes']
            p=field(ref['POSITION'],5126,'VEC3','<f4',12)
            n=field(ref['NORMAL'],5120,'VEC3','i1',4)
            count=g.road(p,n) if road else g.lights(p)
            if not count:continue
            a=root['accessors'][ref['POSITION']]
            a.update(min=p.min(0).tolist(),max=p.max(0).tolist())
            changed[name]=count
    if not changed:return data,changed,None
    bounds=[np.array([a[k]for a in root['accessors'] if a['type']=='VEC3'and a['componentType']==5126])for k in ['min','max']]
    blob=encode(root);blob+=b' '*(-len(blob)%4)
    tail=b[20+ln:]
    header=struct.pack('<4sIII4s',magic,version,20+len(blob)+len(tail),len(blob),tag)
    packed=gzip.compress(header+blob+tail,compresslevel=9,mtime=0)
    return packed,changed,[bounds[0].min(0).tolist(),bounds[1].max(0).tolist()]
