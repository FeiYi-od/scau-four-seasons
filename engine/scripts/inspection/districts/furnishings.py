# SPDX-License-Identifier: MIT
"""Export linked Blender objects once. Keep their address and local pose.
A distant proxy contains only complete source triangles. It shares every
vertex attribute and the runtime can resolve a pick on either band.
"""
from collections import defaultdict
import numpy as np
import re
from scipy.spatial.transform import Rotation
from finishes import colors
from garden_mesh import surface

def groups(packet):
    shell=[]
    linked=defaultdict(list)
    for i,obj in enumerate(packet.objects):
        if not obj['triangles']:continue
        if not obj.get('collection'):
            shell.append(i)
        else:linked[obj.get('instanceOf',i)].append(i)
    return shell,linked

def ranges(part,entry):
    group=entry['collection'].split(' / ')[-1][:2]
    # A closed door is part of the silhouette. Even the distant rendering
    # must include its leaf, while items behind the glazing recede first.
    near,reach,count={
        '01':(13.,154.,84),'02':(6.4,19.,105),'03':(7.4,24.,94),
        '04':(11.,89.,74),'05':(8.,42.,64),'06':(7.,28.,0)
    }[group]
    if '帘' in part.name and '窗后' in part.name:reach=40.
    tri=part.p
    area=np.linalg.norm(np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0]),axis=-1)
    if len(area)>count and count>0:
        keep=np.argsort(-area,kind='stable')[:count]
        # Avoid shearing individual quads into half a triangle.
        keep=np.unique(np.r_[keep,np.bitwise_xor(keep,1)])
        keep=keep[keep<len(tri)]
        if len(keep)>=len(area):keep=[]
    else:keep=[]
    return dict(near=near,reach=reach,faces=list(map(int,keep)))

def instances(item,linked):
    objects=item.packet.objects
    # A numbered bay is not a room number. Keep its facade orientation and
    # row in the author address. Storey 2 is the first fitted residence row.
    def locate(obj,part):
        label=' '.join([obj.get('parent',''),obj['name']])
        match=re.search(r'([南北东西])\s*(\d+)\s*排\s*(\d+)\s*跨',label)
        if match:
            side,row,bay=match.groups()
            part['floors']=[int(row)+1]
            part['room']=side+'侧第'+bay+'跨'
        else:
            corner=re.search(r'([东西]角)\s*(\d+)\s*层',label)
            if corner:
                part['floors']=[int(corner[2])+1]
                part['room']=corner[1]

    model=item.models
    for source,ordered in sorted(linked.items()):
        master=item.p(source)
        row=objects[source]
        if ordered[0]!=source:raise ValueError('Unexpected master ownership')
        name=model.id+'.linked.'+str(source)
        count=len(master.p)
        model.batch(name,surface(master),master.p,master.normal,colors(master),
            [[0,count,row['id']]],zone='furnishing')
        node=model.nodes[-1]
        origin=np.asarray(node['translation'])
        matrices=[]
        ids=[]
        for j,i in enumerate(ordered):
            obj=objects[i]
            if (obj['start'],obj['triangles'],obj['materials'])!=(row['start'],row['triangles'],row['materials']):
                raise ValueError('Changed instancing contract '+obj['id'])
            ids.append(obj['id'])
            matrices.append(obj.get('relative',np.eye(4)[:3]))
            lo,hi=np.asarray(obj['bounds'])
            model.parts.append(dict(id=obj['id'],name=obj['name'].split(' / ')[-1],asset=model.id,node=name,instance=j,
                faces=count,min=lo.round(5).tolist(),max=hi.round(5).tolist()))
            locate(obj,model.parts[-1])
        m=np.asarray(matrices,dtype='f8')
        r=m[:,:,:3]
        if (np.linalg.det(r)<.99999).any() or not np.allclose(r.transpose(0,2,1)@r,np.eye(3),atol=1.e-5):
            raise ValueError('Only rigid linked objects are supported '+row['name'])
        delta=r@origin+m[:,:,3]-origin
        rotation=Rotation.from_matrix(r).as_quat()
        node['extensions']={'EXT_mesh_gpu_instancing':dict(attributes={
            'TRANSLATION':model.add(delta.astype('<f4'),'VEC3'),
            'ROTATION':model.add(rotation.astype('<f4'),'VEC4')})}
        node['extras']=dict(sourceIds=ids,siteZone='furnishing',siteBands=ranges(master,row))
        model.faces+=count*(len(ordered)-1)
    registered={p['id']for p in model.parts}
    missing=[o['id']for o in objects if o['triangles']and o['id']not in registered]
    if missing:raise ValueError('Missing source IDs: '+str(missing[:5]))
