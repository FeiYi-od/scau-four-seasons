# SPDX-License-Identifier: MIT
"""Native seat slots from the actual exposed tops of the stepped stands."""
import numpy as np

def tiers(item,index,title,height,*,coated=False):
    part=item.p(index)
    groups=part.surfaces().reshape(-1,6,3)
    # The coloured cast-in-place surface and the concrete substrate occupy
    # one seat. Use just the upper member of every authored pair.
    if coated:
        if not np.allclose(groups[1::2].mean(1)[:,1]-groups[::2].mean(1)[:,1],.055,atol=.015):
            raise ValueError('Stand top pairing changed')
        groups=groups[1::2]
    foot=[]
    for j,t in enumerate(groups):
        origin=(t.min(0)+t.max(0))*.5
        a=t[:,[0,2]].astype(float)-origin[[0,2]]
        # Pick the long edge; do not bias a short row by its triangle diagonal.
        edges=np.array([t[1]-t[0],t[2]-t[1],t[2]-t[0]])[:,[0,2]]
        v=edges[np.argsort(np.linalg.norm(edges,axis=1))[1]]
        if v[1]<0:v=-v
        v=v/np.linalg.norm(v)
        width,depth=np.ptp(a@np.column_stack([v,[v[1],-v[0]]]),axis=0)
        if not (.46<depth<1.25 and .98<width<42)or abs(v[1])<.93:
            foot.extend(t.reshape(2,3,3))
            continue
        yaw=float(np.arctan2(-v[1],v[0]))
        m=max(1,int((width-.43)/.7))
        h=round(height,3)
        root=origin-[0,h*.5,0]
        slots=[dict(id='s'+str(i+1),at=[round((i-(m-1)/2)*.7,4),h*.5,round(.246-float(depth)*.5,4)],
             depth=.485,height=h,source=part.source)for i in range(m)]
        item.entity(f'row.{index}.{j+1}',title+' · '+str(j+1),root,yaw=yaw,
            body=dict(mode='fixed',shape='box',size=[round(float(width),4),h,round(float(depth),4)],friction=.68),
            seat=dict(slots=slots))

    if foot:item.add('edge'+str(index),np.array(foot),True)

def lobby_benches(item):
    from structure import amend
    # Seats in the drawing touch the display wall. Preserve the six seats,
    # their legs and the building axes, leaving actual space for shoulders.
    # Compact the furniture at the reception island in its own frame so
    # the last bay on either side also has a continuous access aisle.
    axis=np.array([.0122,0,1.])
    axis/=np.linalg.norm(axis)
    centre=np.array([1059.35,0,667.834])
    for i in (92,93,98,99):
        p=item.p(i).p.copy()
        d=(p-centre)@axis
        selected=(p[:,:,0].mean(1)>1060.8)&(np.abs(d).max(1)<2.60) if i==93 else np.ones(len(p),bool)
        delta=d*.32 if i!=92 else np.sign(d)*.66
        p[selected]-=delta[selected,...,None]*axis
        amend(item,i,p)
    p=item.p(97).p.copy()
    p-=np.sign((p-centre)@axis)[...,None]*.212*axis
    amend(item,97,p)
    part=item.p(97)
    for i,b in enumerate(part.surfaces().reshape(-1,6,3)[:6]):
        x,y,z=(b.min(0)+b.max(0))/2
        if not 1.08<np.ptp(b[:,0])<1.3:raise ValueError('Changed lobby seating')
        item.entity('bench.'+str(i+1),'创客空间 · 门厅候坐凳 '+str(i+1),[x,y-.23,z],
            yaw=.011 if z>668 else .011-np.pi,
            body=dict(mode='fixed',shape='box',size=[1.16,.46,.42]),seat=dict(slots=[
                dict(id='seat',at=[0,.23,0],height=.46,depth=.42,source=part.source)]))
