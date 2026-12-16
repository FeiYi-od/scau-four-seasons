# SPDX-License-Identifier: GPL-3.0-only
"""Replace only designated objects and complete, disconnected tread/plinth components."""
import hashlib
import numpy as np
import bpy

D=bpy.data


def trim(obj,cuts,info,shorten=()):
    """Regenerate the cut mesh with original triangle winding, material IDs, smoothing.
    The untouched data block stays inside the output file with a fake user."""
    old=obj.data
    nv,nt=len(old.vertices),len(old.polygons)
    if (nv,nt,len(old.loops))!=(info['verts'],info['triangles'],info['triangles']*3):
        raise ValueError('R74.4 topology mismatch: '+obj.name)
    p=np.empty((nv,3),'<f4')
    old.vertices.foreach_get('co',p.ravel())
    if hashlib.sha256(p.tobytes()).hexdigest()!=info['sha256']:
        raise ValueError('Ground was edited, recompute fit.json for '+obj.name)
    mask=np.ones(nv,bool)
    for lo,hi in cuts:
        if not (0<=lo<hi<=nv) or not mask[lo:hi].all():
            raise ValueError('Invalid cut: '+obj.name)
        mask[lo:hi]=False
    for vertex,dest in shorten:
        if not mask[vertex] or np.linalg.norm(p[vertex]-dest)>.66:
            raise ValueError('Invalid retaining-wall junction')
        p[vertex]=dest
    t=np.empty((nt,3),'i')
    old.loops.foreach_get('vertex_index',t.ravel())
    live=mask[t[:,0]]
    if not np.all(live==mask[t[:,1]]) or not np.all(live==mask[t[:,2]]):
        raise ValueError('Would tear a connected component: '+obj.name)
    m=np.empty(nt,'i')
    s=np.empty(nt,bool)
    old.polygons.foreach_get('material_index',m)
    old.polygons.foreach_get('use_smooth',s)
    idx=np.cumsum(mask,dtype='i')-1
    t=idx[t[live]]
    p=p[mask]
    n=len(t)
    mesh=D.meshes.new('R78 · '+old.name)
    mesh.vertices.add(len(p))
    mesh.vertices.foreach_set('co',p.ravel())
    mesh.loops.add(t.size)
    mesh.loops.foreach_set('vertex_index',t.ravel())
    mesh.polygons.add(n)
    mesh.polygons.foreach_set('loop_start',np.arange(0,t.size,3,dtype='i'))
    for mat in old.materials:
        mesh.materials.append(mat)
    mesh.polygons.foreach_set('material_index',m[live])
    mesh.polygons.foreach_set('use_smooth',s[live])
    mesh.update(calc_edges=True)
    old.use_fake_user=True
    obj['R78_original_mesh']=old.name
    obj.data=mesh
    return dict(source=old.name,removedVertices=nv-len(p),removedFaces=nt-n,keptFaces=n,adjustedVertices=len(shorten))


def replace(ids,names,patches):
    targets=set(names)
    for k in ids:
        old=[o.name for o in D.objects if o.type=='MESH' and o.name.endswith(' ｜ '+k)]
        if len(old)!=3 or not any(n.startswith('检修层 ｜') for n in old):
            raise ValueError(f'{k} expected one base and two roof objects, got {old}')
        targets.update(old)
    for name in sorted(targets):
        obj=D.objects[name]
        if obj.type!='MESH' or obj.hide_render:
            raise RuntimeError('Legacy visibility mismatch: '+name)
    ground={}
    for key,info in patches.items():
        cuts=[span for k in ids for span in info['ranges'].get(k,[])]
        if cuts:
            shorten=[r for k in ids for r in info.get('returns',{}).get(k,[])]
            ground[key]=trim(D.objects[info['name']],cuts,info,shorten)
    for name in sorted(targets):
        obj=D.objects[name]
        obj['R78_original_visibility']=[obj.hide_render,obj.hide_viewport]
        obj.hide_render=True
        obj.hide_viewport=True
    return dict(hidden=sorted(targets),ground=ground)


def component_cuts(records):
    """Preserve custom normals, UVs and face material assignments in individual R60 meshes.
    Only complete, detached pieces are eligible for removal. The original data stays in-file."""
    import bmesh
    todo={}
    for row in records.values():
        for item in row.get('removeParts',[]):
            target=todo.setdefault(item['name'],dict(verts=item['verts'],ranges=[]))
            if item['verts']!=target['verts']:
                raise ValueError('Conflicting vertex counts: '+item['name'])
            target['ranges'].extend(item['ranges'])
    log={}
    for name,item in todo.items():
        o=D.objects[name]
        data=o.data
        if o.type!='MESH' or o.hide_render or len(data.vertices)!=item['verts'] or data.shape_keys:
            raise RuntimeError('Unexpected original object: '+name)
        rm=np.zeros(len(data.vertices),dtype=bool)
        for lo,hi in item['ranges']:
            if not(0<=lo<hi<=len(rm)) or np.any(rm[lo:hi]):
                raise ValueError(f'{name}: bad component range {lo}:{hi}')
            rm[lo:hi]=True
        if rm.all() or not rm.any():
            raise RuntimeError('Expected partial replacement: '+name)
        edges=np.empty((len(data.edges),2),'i')
        data.edges.foreach_get('vertices',edges.ravel())
        if (rm[edges[:,0]]!=rm[edges[:,1]]).any():
            raise ValueError('Would split a retained component: '+name)
        mesh=data.copy()
        mesh.name='R78 · 局部保留 / '+data.name
        bm=bmesh.new()
        try:
            bm.from_mesh(mesh)
            bm.verts.ensure_lookup_table()
            bmesh.ops.delete(bm,geom=[bm.verts[int(i)] for i in np.flatnonzero(rm)],context='VERTS')
            bm.to_mesh(mesh)
        finally:
            bm.free()
        mesh.update()
        if len(mesh.vertices)!=len(data.vertices)-int(rm.sum()):
            raise ValueError('Unexpected component count: '+name)
        data.use_fake_user=True
        o['R78_original_mesh']=data.name
        o.data=mesh
        log[name]={'source':data.name,'removedVertices':int(rm.sum()),'removedFaces':len(data.polygons)-len(mesh.polygons),
                   'keptFaces':len(mesh.polygons),'ranges':item['ranges']}
    return log
