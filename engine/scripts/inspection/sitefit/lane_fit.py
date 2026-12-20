# SPDX-License-Identifier: MIT
"""Road stations in the same XZ metres as the PR 28 meshes and road graph."""
import numpy as np

# Endpoints of the two signed survey segments in base/navigation.bin.gz.
WAY='613986273.0'
START=np.array([-1123.,-405.89])
END=np.array([-1084.90,-433.25])
AXIS=(END-START)/np.linalg.norm(END-START)
OUT=AXIS[::-1]*[-1.,1.]
S0=-6.35
CORNER=10.92
S1=30.50

def smooth(t):
    v=np.clip(t,0.,1.)
    return v*v*(3.-2.*v)

def coordinates(p):
    delta=p[:,[0,2]]-START
    return delta@AXIS,delta@OUT

def offset(s):
    # Keep both endpoints and their tangents. 3.79 m from the original
    # centre to the step corner, 2.125 m to the outside of its kerb.
    return 6.76*smooth((s-S0)/(CORNER-S0))*smooth((S1-s)/(S1-CORNER))

def bend(p):
    s,t=coordinates(p)
    return offset(s)*(abs(t)<2.26)

def bank(p,h,datum):
    s,t=coordinates(p)
    distance=abs(t-offset(s))
    # Cut a continuous bed. Before the stair, hold its -5 m threshold.
    # Let the far shoulder climb back to the unmodified basement perimeter.
    crest=np.interp(s,[-5.,0.,6.,10.,14.,19.,26.,32.,37.,41.],
                    [-4.52,-5.,-5.,-5.,-4.28,-3.28,-1.84,-.89,-.30,-.05])
    w=(1.-smooth((distance-2.83)/np.where(t>offset(s),2.45,3.35)))
    w*=smooth((s+4.45)/5.35)*(1.-smooth((s-29.)/10.55))
    return h+(crest+datum-h)*w

def line():
    points=[START+AXIS*s+OUT*offset(s) for s in np.linspace(S0,S1,31)]
    return np.round(points,4).tolist()

def align(fit,source,target,cost,check):
    # The inner and outer carriageways used to be routed around the raised
    # slab. Revert just the detour now that the slab has been withdrawn.
    # Preserve junctions which the contributors added after that survey.
    originals={w[0]:w[4] for w in source['roads']}
    active={w[0]:w[4] for w in target['roads']}
    edits={}
    for key in ('1062376768.0','613986269.0','1062376772.0'):
        prev=originals[key]
        if key=='1062376768.0':
            check(prev[2]==[-1017.15,-402.19] and active[key][5]==[-1007.26,-385.44],
                  'Reconcile Huashan junctions')
            path=prev[:3]+active[key][5:]
        elif key=='613986269.0':
            check(active[key][11:13]==[[-1008,-400],[-1008,-405]],'Reconcile opposite lane')
            path=active[key][:11]+active[key][13:]
        else:path=prev
        edits[key]=path
    prev=originals[WAY]
    check(len(prev)==4 and np.array_equal(prev[1:3],np.stack((START,END))),'Re-survey lake lane')
    edits[WAY]=[prev[0],*line(),*prev[2:]]
    east=any(r['id']=='qnsouth' for r in fit.get('aprons',[]))
    if east:
        from service_lane import KEY,PLAN,route
        check(active[KEY]==PLAN['before'],'Reconcile east development')
        edits[KEY]=route()
    fit['lanes']=[dict(id=k,before=active[k],after=path)for k,path in edits.items()]

    # Reprice only the small region where roads actually changed. Keep the
    # original restricted, blocked and caution bits. No terrain is made into
    # a road by these preferences, check all routes with the simulation.
    z,x=np.mgrid[-440:-369,-1137:-986]
    points=np.stack([x.ravel(),z.ravel()],axis=1)
    if east:
        z,x=np.mgrid[-479:-461,673:803]
        points=np.concatenate((points,np.stack([x.ravel(),z.ravel()],axis=1)))
    def rank(line):
        out=np.full(len(points),36)
        for a,b in zip(line,line[1:]):
            d=np.subtract(b,a)
            u=np.clip(((points-a)@d)/np.dot(d,d),0,1)
            distance=np.linalg.norm((points-a)-u[:,None]*d,axis=1)
            out=np.minimum(out,np.where(distance<.8,10,np.where(distance<2.125,12,36)))
        return out
    org=np.minimum.reduce([rank(active[k])for k in edits])
    new=np.minimum.reduce([rank(p)for p in edits.values()])
    # Crossing and overlapping contributors retain their original priority.
    # Work only on cells actually being demoted, not the whole route table.
    changed=np.flatnonzero(new!=org)
    demote=changed[new[changed]==36]
    shared=set()
    if len(demote):
        q=points[demote]
        for id,_,width,_,path in target['roads']:
            if id in edits:continue
            radius=.50*width+.25
            for a,b in zip(path,path[1:]):
                near=np.flatnonzero(np.all((q>=np.minimum(a,b)-radius)&(q<=np.maximum(a,b)+radius),axis=1))
                if not len(near):continue
                d=np.subtract(b,a)
                t=np.clip((q[near]-a)@d/max(1e-8,np.dot(d,d)),0,1)
                hit=np.linalg.norm((q[near]-a)-t[:,None]*d,axis=1)<=radius
                shared.update(demote[near[hit]].tolist())
    changes=[]
    for i in changed:
        if i in shared:continue
        x,z=map(int,points[i])
        k=x-target['x']+(z-target['z'])*target['cols']
        current=cost[k];value=current&63
        if not value:continue
        if new[i]==36:
            # Other roads and existing paths retain their measured priority.
            value=36 if value<=12 else value
        else:value=min(int(new[i]),value)
        value|=current&192
        if value!=current:changes.append([k,current,value])
    fit['costs']=sorted(changes)
