# SPDX-License-Identifier: MIT
"""One metric UV layout for Cycles and glTF, independent of mesh partitioning."""
import json
import numpy as np

NAMES = ['plaza','cladding','fascia','granite','floor','grit','trim']
STRENGTH = [.87,.60,.32,.48,.34,.18,.0]

def assign(file,v,tags,cache):
    method=np.full(len(v),-1,dtype=np.int8)
    uv=np.zeros((len(v),3,2),dtype='float32')
    if file not in ['building','floor']:return method,uv
    p=v[:,:,:3]
    code=np.rint(v[:,0,6]).astype('int16')
    x,y,z=p.transpose(2,0,1)
    horizontal=np.ptp(z,axis=1)<.001
    color=v[:,:,3:6]
    def put(sel,index,h,vv):
        method[sel]=index
        uv[sel,:,0]=h
        uv[sel,:,1]=vv
    if file=='floor':
        m=(code==0)&(np.max(np.abs(z-.063),axis=1)<.008)
        put(m,4,x[m]/2.4,y[m]/2.4)
        return method,uv
    pal=json.loads((cache/'palette.json').read_text('utf8'))
    tower=np.zeros(len(v),bool)
    steps=tower.copy()
    signs=tower.copy()
    labels=tags[file]
    for i,(start,name) in enumerate(labels):
        end=labels[i+1][0] if i+1<len(labels) else len(v)
        if '梯塔分色' in name or '双层弧檐' in name: tower[start:end]=True
        if '横向石阶' in name or '大台阶' in name: steps[start:end]=True
        if '灯箱与外开门' in name: signs[start:end]=True
    # Preserve sign atlas UVs and dedicated metal, paint, and glass codes.
    paths=np.isin(code,[165,166])
    pavement=(code==150)|paths
    light=np.array(pal['paving'][2])/227
    color[pavement]=light
    color[code==165]=[.87,.655,.643]
    color[code==166]=[1,.766,.329]
    for m in (pavement&(z[:,0]>-2),pavement&(z[:,0]<=-2)):
        if not m.any():continue
        X,Y=x[m],y[m]
        if z[m][0,0]>-2:X,Y=.3143*X+.9493*Y,.9493*X-.3143*Y
        put(m,0,X/3.072,Y/3.072)
    # Lay a separate field of squares parallel to the stair threshold.
    m=(code==150)&(z[:,0]>-1)&(y.mean(axis=1)>24.)
    a,b=x[m]-64.51,y[m]-31.755
    put(m,0,(a*.700815+b*.713343)/3.072,(a*.713343-b*.700815)/3.072)
    m=((code==143)&~paths)|((code==158)&steps&horizontal)
    put(m,3,x[m]/4,y[m]/4)
    m=(code==143)&horizontal&((abs(z[:,0]+4.94)<.035)|(abs(z[:,0]-5.03)<.05))
    put(m,4,x[m]/2.4,y[m]/2.4)
    m=(code==140)|(tower&np.isin(code,[156,158]))
    rose=m&((color[:,0,0]-color[:,0,1])>.12)
    color[rose]=np.array(pal['rose'][2])/216
    color[m&~rose]=np.array(pal['ivory'][3])/210
    def project(m,i,width,height):
        normal=np.abs(v[m,0,7:10])
        u=np.where((normal[:,0]>normal[:,1])[:,None],y[m],x[m])
        t=tower[m]
        if t.any():
            a,b=x[m][t]-64.51023,y[m][t]-31.75508
            u[t]=np.where((abs(v[m,0,7][t]*.713343-v[m,0,8][t]*.700815)>.70)[:,None],
                          a*.700815+b*.713343,a*.713343-b*.700815)
        put(m,i,np.where(horizontal[m,None],x[m],u)/width,np.where(horizontal[m,None],y[m],z[m])/height)
    project(m,1,1.12,1.68)
    m=np.isin(code,[161,162,151,152])
    project(m,5,1.36,1.36)
    m=code==163
    # Map the photographed drip strip by accumulated arc length; avoid seams
    # at the point where the dominant compass direction of the facade changes.
    run=np.flatnonzero(m)
    offset=0.
    for i,j in run.reshape(-1,2):
        offset1=offset+np.linalg.norm(p[i,1]-p[i,0])
        uv[i:j+1,:,0]=(np.array([[offset,offset1,offset1],[offset,offset1,offset]])/5.6)
        offset=offset1
    uv[m,:,1]=(z[m]-4.018)/.158
    method[m]=2
    color[m]=[.94,.91,.864]
    # A second, non-overlapping island carries the signboard photo.
    m=code==164
    a,b=x[m]-64.51023,y[m]-31.75508
    put(m,6,(3+426*(a*.700815+b*.713343-1.654)/.748)/2048,(3+1018*(z[m]-.121)/1.66)/1024)
    color[m]=[1.,1.,1.]
    color[signs&(code==160)]=[.12,.13,.14]
    color[signs&(code==155)]=[.16,.16,.155]
    color[(code==153)]*=np.array([.84,.89,.80])
    m=code==169
    put(m,6,color[m,:,0],1-color[m,:,1])
    # V11 extends the 1024 px sheet downwards for the entrance menus.
    if cache.name=='v11':
        uv[method==6,:,1]=.5+.5*uv[method==6,:,1]
    color[m]=[1.,1.,1.]
    # Avoid routing untextured study symbols to atlas shaders.
    return method,uv
