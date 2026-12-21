# SPDX-License-Identifier: MIT
"""Build a new Blender asset library from verified, separately supplied inputs.

Start Blender with --background --factory-startup --offline-mode --disable-autoexec.
Source files are never saved. The game does not load the resulting library.
"""
import argparse
import hashlib
import json
import math
import struct
import re
import sys
import shutil
import uuid
from pathlib import Path

import bpy
from mathutils import Matrix, Vector
import numpy as np

HERE=Path(__file__).resolve().parent
LIBRARY='五山校园构件.blend'
sys.path.insert(0,str(HERE))
from part_cache import BAKE_VERSION, eligible


def check(ok,msg):
    if not ok:
        raise ValueError(msg)


def digest(file):
    h=hashlib.sha256()
    with open(file,'rb') as f:
        for block in iter(lambda:f.read(1048576),b''):
            h.update(block)
    return h.hexdigest()


def load(path):
    return json.loads(path.read_bytes())


def put(path,value):
    with path.open('x',encoding='utf-8') as f:
        json.dump(value,f,ensure_ascii=False,allow_nan=False,indent=2)
        f.write('\n')


def matrix(m):
    return [list(r) for r in m]


def bounds(objects,basis=None):
    points={}
    lo=np.full(3,np.inf)
    hi=-lo
    for o in objects:
        mesh=o.data
        if mesh not in points:
            p=np.empty((len(mesh.vertices),3),dtype='f4')
            mesh.vertices.foreach_get('co',p.ravel())
            points[mesh]=p
        m=np.asarray(o.matrix_world)
        if basis is not None:
            m=np.asarray(basis)@m
        v=points[mesh]@m[:3,:3].T+m[:3,3]
        lo=np.minimum(lo,v.min(0))
        hi=np.maximum(hi,v.max(0))
    check(np.isfinite(lo).all() and np.isfinite(hi).all() and np.all(hi>lo),'Empty or degenerate component')
    return np.array([lo,hi])


def local_frame(row,objects):
    # The derived kit has an explicit socket. The original object matrices
    # remain in the receipt and are never used to relocate a campus parcel.
    basis=Matrix.Identity(4)
    if row.get('align')=='local':
        check(len(objects)==1 and 'pivot' not in row,'Use an explicit anchor for groups')
        m=objects[0].matrix_world
        check(abs(m[2][0])+abs(m[2][1])<.0001,'Expected an upright component')
        basis=Matrix.Rotation(-math.atan2(m[1][0],m[0][0]),4,'Z')
    if 'pivot' in row:
        centre=Vector(row['pivot'])
    else:
        box=bounds(objects,basis)
        centre=Vector((box[0]+box[1])*.5)
        centre.z=box[int(row['mount']=='ceiling'),2]
    return Matrix.Translation(-centre)@basis


def native(path,records):
    names=[name for r in records if 'object' in r for name in [r['object'],*r.get('include',[])]]
    names=list(dict.fromkeys(names))
    groups=[r['collection'] for r in records if 'collection' in r]
    with bpy.data.libraries.load(str(path),link=False) as (source,selected):
        check(set(names)<=set(source.objects),'Review missing objects '+str(set(names)-set(source.objects)))
        check(set(groups)<=set(source.collections),'Review missing collections '+str(set(groups)-set(source.collections)))
        selected.objects=names[:]
        selected.collections=groups[:]
    direct=dict(zip(names,selected.objects,strict=True))
    grouped=dict(zip(groups,selected.collections,strict=True))
    for r in records:
        if 'collection' in r:
            objects=list(grouped[r['collection']].all_objects)
        else:
            objects=[direct[name] for name in [r['object'],*r.get('include',[])]]
        check(objects and all(o is not None for o in objects),'Empty source '+r['key'])
        yield r,objects


def invalid_indices(path):
    # A quantised source may contain collapsed triangles. Blender rejects
    # repeated indices. Validate their exact count in the signed local GLB.
    raw=path.read_bytes()
    n=struct.unpack_from('<I',raw,12)[0]
    doc=json.loads(raw[20:20+n])
    bad=0
    for p in doc['meshes'][0]['primitives']:
        if 'indices' not in p:
            continue
        a=doc['accessors'][p['indices']]
        v=doc['bufferViews'][a['bufferView']]
        check('byteStride' not in v and a['type']=='SCALAR','Unsupported index layout')
        dtype={5121:'u1',5123:'<u2',5125:'<u4'}[a['componentType']]
        offset=28+n+v.get('byteOffset',0)+a.get('byteOffset',0)
        t=np.frombuffer(raw,dtype=dtype,count=a['count'],offset=offset).reshape(-1,3)
        bad+=int(np.count_nonzero((t[:,0]==t[:,1])|(t[:,0]==t[:,2])|(t[:,1]==t[:,2])))
    return bad


def from_game(folder,row):
    parts=[]
    for i,entry in enumerate(row['parts']):
        source=folder/row['key']/str(i)/'placed.glb'
        check(digest(source)==entry['placedSHA256'],'Stale export '+row['key'])
        before=set(bpy.data.objects)
        check('FINISHED' in bpy.ops.import_scene.gltf(filepath=str(source),import_pack_images=True),'Import failed')
        objects=[o for o in bpy.data.objects if o not in before and o.type=='MESH']
        check(objects,'No mesh imported')
        count=sum(len(o.data.polygons) for o in objects)
        lost=entry['signature']['triangles']-count
        if lost:
            check(lost==invalid_indices(source),f"Missing faces in {entry['name']} ({count} received, {lost} lost)")
            entry['omittedRepeatedIndices']=lost
        parts.extend(objects)
    return parts


def portable_original(source,target,pose,key):
    # One isolated mesh: retain the original quantised attributes, indices,
    # extras and PBR channels bit for bit. Only change the root frame.
    src=source.read_bytes()
    n=struct.unpack_from('<I',src,12)[0]
    doc=json.loads(src[20:20+n])
    check(len(doc['nodes'])==1 and doc['scenes'][0]['nodes']==[0],'Expected an isolated asset')
    node=doc['nodes'][0]
    glb_to_blender=np.array([[1,0,0,0],[0,0,-1,0],[0,1,0,0],[0,0,0,1]],dtype=float)
    matrix=np.asarray(node['matrix']).reshape(4,4).T
    transform=glb_to_blender.T@np.asarray(pose)@glb_to_blender
    node['matrix']=(transform@matrix).T.ravel().tolist()
    doc['extras']['component']=key
    header=json.dumps(doc,ensure_ascii=False,allow_nan=False,separators=(',',':')).encode()
    header+=b' '*(-len(header)%4)
    tail=src[20+n:]
    target.write_bytes(struct.pack('<4sIII4s',b'glTF',2,20+len(header)+len(tail),len(header),b'JSON')+header+tail)


def baked_base(objects):
    # Bake a local, unlit base colour using Blender itself. Many plant, wood
    # and metal finishes use Noise / Ramp / Mix graphs which the glTF exporter
    # otherwise silently writes as white. Keep the editable graphs in Blender.
    scene=bpy.context.scene
    scene.render.engine='CYCLES'
    scene.cycles.device='CPU'
    scene.cycles.samples=1
    scene.cycles.use_denoising=False
    scene.render.bake.target='VERTEX_COLORS'
    scene.render.bake.use_clear=True
    scene.render.bake.use_selected_to_active=False
    meshes={}
    materials={}
    for o in objects:
        if o.data in meshes:
            continue
        src=o.data
        mesh=src.copy()
        meshes[src]=(o,mesh)
        for idx,m in enumerate(src.materials):
            check(m and m.node_tree,'No shader in '+src.name)
            if m not in materials:
                temp=m.copy()
                materials[m]=temp
                tree=temp.node_tree
                dest=next(x for x in tree.nodes if x.type=='OUTPUT_MATERIAL' and x.is_active_output)
                shader=dest.inputs['Surface'].links[0].from_node
                if shader.type=='MIX_SHADER':
                    inputs=[i.links[0].from_node for i in list(shader.inputs)[1:] if i.is_linked]
                    check({x.type for x in inputs}=={'BSDF_PRINCIPLED','BSDF_TRANSLUCENT'},'Unsupported mix '+m.name)
                    shader=next(x for x in inputs if x.type=='BSDF_PRINCIPLED')
                check(shader.type=='BSDF_PRINCIPLED','Unexpected surface '+m.name)
                colour=shader.inputs['Base Color']
                emit=tree.nodes.new('ShaderNodeEmission')
                if colour.is_linked:
                    tree.links.new(colour.links[0].from_socket,emit.inputs['Color'])
                else:
                    emit.inputs['Color'].default_value=colour.default_value
                tree.links.new(emit.outputs[0],dest.inputs['Surface'])
            mesh.materials[idx]=materials[m]
        attr=mesh.color_attributes.new(name='WushanBase',type='BYTE_COLOR',domain='CORNER')
        mesh.color_attributes.active_color=attr
    for o in objects:
        o.data=meshes[o.data][1]
        o.select_set(False)
        o.hide_render=True
    for o,mesh in meshes.values():
        o.hide_render=False
        o.select_set(True)
        bpy.context.view_layer.objects.active=o
    bpy.context.view_layer.update()
    check('FINISHED' in bpy.ops.object.bake(type='EMIT',target='VERTEX_COLORS'),'Shader bake failed')
    unlit={}
    for raw,baked in materials.items():
        surface=next(x for x in raw.node_tree.nodes if x.type=='BSDF_PRINCIPLED')
        m=bpy.data.materials.new(raw.name+' · GLB')
        if m.node_tree is None:
            m.use_nodes=True
        node=next(x for x in m.node_tree.nodes if x.type=='BSDF_PRINCIPLED')
        node.inputs['Base Color'].default_value=(1.,1.,1.,1.)
        for name in ('Metallic','Roughness'):
            node.inputs[name].default_value=surface.inputs[name].default_value
        unlit[baked]=m
    for _,mesh in meshes.values():
        colors=mesh.color_attributes['WushanBase'].data
        buffer=np.empty((len(colors),4),dtype='f4')
        colors.foreach_get('color',buffer.ravel())
        check(np.isfinite(buffer).all() and buffer[:,:3].max()>.0001 and buffer[:,3].min()>.98,'No colours in '+mesh.name)
        print('Baked',mesh.name, len(colors),buffer.mean(axis=0),flush=True)
        for j,m in enumerate(mesh.materials):
            mesh.materials[j]=unlit[m]
    for o in objects:
        o.hide_render=False
        o.select_set(True)
    bpy.context.view_layer.update()
    return {m:src for src,(_,m) in meshes.items()}


def make_asset(out,row,objects,categories,folder=None):
    key=row['key']
    scene=bpy.context.scene
    names=[o.name for o in objects]
    check(all(o.type=='MESH' and not o.library and not o.animation_data and
              not o.constraints and not o.modifiers and not o.data.shape_keys for o in objects),
          'Provide an evaluated static copy for '+key)
    collection=bpy.data.collections.new(row['label'])
    scene.collection.children.link(collection)
    # Use object copies. Source meshes shared by a tree remain shared.
    copies=[]
    for o in objects:
        c=o.copy()
        o.hide_render=True
        collection.objects.link(c)
        if not o.users_scene:
            scene.collection.objects.link(o)
        copies.append(c)
    bpy.context.view_layer.update()
    frames=[o.matrix_world.copy() for o in objects]
    pose=local_frame(row,objects)
    original=bounds(objects,pose)
    for i,(o,m) in enumerate(zip(copies,frames)):
        o.parent=None
        o.matrix_world=pose@m
        o.name=key+'.'+str(i)
        o.hide_render=o.hide_viewport=False
    bpy.context.view_layer.update()
    box=bounds(copies)
    check(np.max(np.abs(original-box))<.001,'Scale or rotation changed '+key)
    for old in list(bpy.context.selected_objects):
        old.select_set(False)
    for o in copies:
        o.hide_set(False)
        o.select_set(True)
    bpy.context.view_layer.objects.active=copies[0]
    check(set(bpy.context.selected_objects)==set(copies),'Unexpected neighbours in '+key)
    name=key+'.glb'
    target=out/name
    if len(row.get('parts',[]))==1:
        portable_original(folder/key/'0'/'placed.glb',target,pose,key)
        row['finish']='original'
    else:
        if 'source' in row:
            original_meshes=baked_base(copies)
            row['finish']='cycles-corner'
        else:
            row['finish']='assembly'
        result=bpy.ops.export_scene.gltf(filepath=str(target),export_format='GLB',use_selection=True,
                export_yup=True,export_animations=False,export_cameras=False,export_lights=False,
                export_extras=False,export_materials='EXPORT',export_apply=False,
                export_vertex_color='ACTIVE' if 'source' in row else 'MATERIAL')
        check('FINISHED' in result and target.is_file(),'Failed GLB export '+key)
        if 'source' in row:
            for o in copies:
                o.data=original_meshes[o.data]
    scene.collection.children.unlink(collection)
    collection.asset_mark()
    collection.use_fake_user=True
    collection['wushan_key']=key
    info=collection.asset_data
    origin=row['sourceRecord']['title'] if 'source' in row else row['asset']
    info.author=''
    info.description=origin+' · '+row['label']+' · '+{'floor':'落地','ceiling':'吊装','root':'树根'}[row['mount']]
    info.catalog_id=categories[row['category']]
    info.use_preferred_import_method=True
    info.preferred_import_method='APPEND'
    for tag in ['五山',row['category'],key,origin]:
        info.tags.new(tag)
    for o in objects:
        for old in list(o.users_collection):
            old.objects.unlink(o)
    details=dict(row,originalNames=names,nativeMatrices=list(map(matrix,frames)),
                 fromLocalToSource=matrix(pose.inverted()),bounds=box.tolist())
    put(out/(key+'.json'),details)
    return dict(key=key,label=row['label'],category=row['category'],origin=origin,source=row.get('source'),
        asset=row.get('asset'),mount=row['mount'],bounds=box.tolist(),size=(box[1]-box[0]).round(4).tolist(),
        meshes=len({o.data for o in copies}),instances=len(copies),file=name,sha256=digest(target),bytes=target.stat().st_size,
        finish=row['finish'],receipt=key+'.json',receiptSHA256=digest(out/(key+'.json')))


def reuse(plan,folder,previous):
    book=verify(previous)
    used,changed=eligible(book,plan['items'],lambda name:load(previous/name))
    for r in plan['items']:
        if r['key'] not in used:continue
        for i,p in enumerate(r.get('parts',[])):
            check(digest(folder/r['key']/str(i)/'placed.glb')==p['placedSHA256'],'Stale export '+r['key'])
    names={c['wushan_key']:c.name for c in bpy.data.collections if c.asset_data and 'wushan_key' in c}
    report=dict(world=book['world'],librarySHA256=book['librarySHA256'],retained=sorted(used),
                changed=sorted(changed),retired=sorted(names.keys()-{r['key'] for r in plan['items']}))
    return book,used,names,report


def copy_parts(root,out,rows):
    for row in rows:
        for kind in ('file','receipt','preview'):
            path=row[kind]
            dest=out/path
            dest.parent.mkdir(parents=True,exist_ok=True)
            shutil.copyfile(root/path,dest)
            check(digest(dest)==row['sha256' if kind=='file' else kind+'SHA256'],'Source changed '+path)


def build(args):
    sources={}
    for token in args.source:
        key,_,path=token.partition('=')
        check(key and path and key not in sources,'Supply each original once as key=path')
        sources[key]=Path(path).resolve()
    folder=args.selection.resolve()
    plan=load(folder/'selection.json')
    check(plan['schema']==1,'Unsupported plan')
    keys=set()
    jobs={}
    cached={}
    old={}
    report={}
    if args.reuse:
        previous=args.reuse.resolve()
        old,cached,names,report=reuse(plan,folder,previous)
        print('Verified reuse',len(cached),'changed',report['changed'],'retired',report['retired'])
    skip=[]
    for r in plan['items']:
        k=r['key']
        check(re.fullmatch('[a-z][a-z0-9-]{0,63}',k) and k not in keys,'Bad component key')
        keys.add(k)
        if 'source' not in r:
            continue
        code=r['source']
        if code not in sources:
            if k in cached:continue
            check(k not in report.get('changed',[]),'Changed component '+k+' needs --source '+code+'=...')
            skip.append(k)
            continue
        jobs.setdefault(code,[]).append(r)
    check(set(sources)==set(jobs),'Unknown source or not selected')
    for key,rows in jobs.items():
        checksum=digest(sources[key])
        check(all(r['sourceRecord']['sha256']==checksum for r in rows),
              f'Review changed original {key} ({checksum}) before updating the recipe')
    rows=[r for r in plan['items'] if r['key'] not in skip]
    check(rows,'No supplied components')
    out=args.out.resolve()
    out.mkdir(parents=True)
    if cached:
        copy_parts(previous,out,cached.values())
        if len(cached)==len(rows)==len(old['items']):
            for path in [LIBRARY,'blender_assets.cats.txt']:
                shutil.copyfile(previous/path,out/path)
            old.update(world=plan['version'],skipped=skip,reuse=report,bakeVersion=BAKE_VERSION)
            put(out/'parts.json',old)
            verify(out)
            print('Ready with existing previews. No rebake required.')
            return
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc=bpy.context.scene
    sc.unit_settings.system='METRIC'
    sc.unit_settings.scale_length=1
    sc.name='五山 · 构件索引'
    sc.render.filepath='//render/'
    cats={k:str(uuid.uuid5(uuid.NAMESPACE_URL,'wushan/component/'+k)) for k in sorted({v['category'] for v in rows})}
    listing=[]
    for r in rows:
        if 'parts' in r and r['key'] not in cached:
            listing.append(make_asset(out,r,from_game(folder,r),cats,folder))
    for code,batch in jobs.items():
        changed=[r for r in batch if r['key'] not in cached]
        if not changed:continue
        for r,objects in native(sources[code],changed):
            listing.append(make_asset(out,r,objects,cats))
    if cached:
        with bpy.data.libraries.load(str(previous/LIBRARY),link=False,assets_only=True) as (src,dest):
            dest.collections=[names[k] for k in cached]
        for key,c in zip(cached,dest.collections,strict=True):
            check(c and c.asset_data and c.get('wushan_key')==key and
                  c.asset_data.catalog_id==cats[cached[key]['category']],'Invalid cached asset '+key)
            listing.append(cached[key])
    # Preserve one unscaled, linked instance per component in a review scene.
    # The collections themselves keep clean local transforms for drag/drop.
    assets={c['wushan_key']:c for c in bpy.data.collections if c.asset_data and 'wushan_key' in c}
    lower=0
    for category in cats:
        line=0
        deep=0
        for row in listing:
            if row['category']!=category:
                continue
            package=assets[row['key']]
            instance=bpy.data.objects.new(row['label'],None)
            instance.instance_type='COLLECTION'
            instance.instance_collection=package
            lo,hi=np.array(row['bounds'])
            instance.location=(line-lo[0],lower-hi[1],-lo[2])
            instance.empty_display_size=.07
            sc.collection.objects.link(instance)
            line+=hi[0]-lo[0]+.65
            deep=max(deep,hi[1]-lo[1])
        lower-=deep+2
    # Remove unused GLB root nodes and collections loaded for inspection.
    bpy.data.orphans_purge(do_recursive=True)
    for image in bpy.data.images:
        if image.source=='FILE' and image.users:
            check(image.packed_file is not None,'Missing embedded image '+image.name)
            image.filepath_raw='//textures/'+Path(image.filepath).name
            for packed in image.packed_files:
                packed.filepath=image.filepath_raw
    # Write only this scene's dependency graph. Appended source libraries
    # can leave unused IDs in the authoring session.
    bpy.data.libraries.write(str(out/LIBRARY),{sc,*assets.values()},fake_user=True,compress=True)
    bpy.ops.wm.open_mainfile(filepath=str(out/LIBRARY),load_ui=False,use_scripts=False)
    check(not bpy.data.libraries and not bpy.data.texts,'Linked dependency or unexpected script in output')
    check(len(bpy.context.scene.objects)==len(listing),'Unexpected objects in the review scene')
    put(out/'parts.json',dict(schema=1,world=plan['version'],units='m',sizeOrder='Blender XYZ (Z up)',
                              library=LIBRARY,librarySHA256=digest(out/LIBRARY),skipped=skip,items=listing,
                              bakeVersion=BAKE_VERSION,reuse=report))
    (out/'blender_assets.cats.txt').write_text('VERSION 1\n\n'+''.join(f'{v}:五山/{k}:{k}\n' for k,v in cats.items()),encoding='utf-8')
    print('Prepared',len(listing),'assets. Missing originals for',skip)


def verify(folder):
    book=load(folder/'parts.json')
    check(book['schema']==1 and book['library']==LIBRARY and digest(folder/LIBRARY)==book['librarySHA256'],'Changed library')
    if book.get('previews'):
        check(digest(folder/'blender_assets.cats.txt')==book['catalogSHA256'],'Changed catalog')
    bpy.ops.wm.open_mainfile(filepath=str(folder/LIBRARY),load_ui=False,use_scripts=False)
    check(not bpy.data.libraries and not bpy.data.texts,'Output depends on other libraries or scripts')
    pool={c['wushan_key']:c for c in bpy.data.collections if c.asset_data and 'wushan_key' in c}
    check(len(book['items'])==len(pool)==len({r['key'] for r in book['items']}),'Missing collection asset')
    check(all(im.packed_file for im in bpy.data.images if im.source=='FILE' and im.users),'Unpacked image')
    check(len(bpy.context.scene.objects)==len(pool) and
          all(obj.instance_collection in pool.values() for obj in bpy.context.scene.objects),'Review scene lost instances')
    for row in book['items']:
        key=row['key']
        check(re.fullmatch('[a-z][a-z0-9-]{0,63}',key),'Invalid component key')
        for k in ('file','receipt'):
            name=row[k]
            check(name==key+('.glb' if k=='file' else '.json') and
                  digest(folder/name)==row['sha256' if k=='file' else 'receiptSHA256'],'Changed file '+name)
        c=pool[key]
        check(c.asset_data.catalog_id and len(c.objects)==row['instances'] and
              len({o.data for o in c.objects})==row['meshes'],'Wrong package '+key)
        if book.get('previews'):
            check(c.preview_ensure().image_size[0]>0 and row['preview']=='preview/'+key+'.webp' and
                  digest(folder/row['preview'])==row['previewSHA256'],'Invalid preview '+key)
        check(np.max(np.abs(bounds(c.objects)-row['bounds']))<.001,'Moved pivot '+key)
    print('Verified',len(pool),'independent assets')
    return book


def package(source,previews,output):
    """Add custom asset-browser thumbnails without modifying either input."""
    book=verify(source)
    photos=load(previews/'previews.json')
    check(photos['schema']==1 and photos['world']==book['world'],'Stale preview book')
    images={r['key']:r for r in photos['items']}
    check(len(images)==len(book['items'])==len(photos['items']),'Wrong preview list')
    assets={c['wushan_key']:c for c in bpy.data.collections if c.asset_data and 'wushan_key' in c}
    output.mkdir(parents=True)
    thumbnails=output/'preview'
    thumbnails.mkdir()
    for row in book['items']:
        key=row['key']
        image=images[key]
        png=previews/(key+'.png')
        photo=previews/(key+'.webp')
        check(row['sha256']==image['sha256'] and row['receiptSHA256']==image['receiptSHA256'] and
              digest(png)==image['png'] and digest(photo)==image['webp'],'Stale preview for '+key)
        with bpy.context.temp_override(id=assets[key]):
            result=bpy.ops.ed.lib_id_load_custom_preview(filepath=str(png))
        check('FINISHED' in result and assets[key].preview_ensure().image_size[0]>0,'Bad preview '+key)
        for name in (row['file'],row['receipt']):
            shutil.copyfile(source/name,output/name)
        shutil.copyfile(photo,thumbnails/photo.name)
        row.update(preview='preview/'+photo.name,previewSHA256=image['webp'],
                   materials=image['materials'],triangles=image['triangles'])
    shutil.copyfile(source/'blender_assets.cats.txt',output/'blender_assets.cats.txt')
    scene=bpy.context.scene
    scene.render.filepath='//render/'
    # Give the review scene a metric, oblique view. Do not require the
    # author's startup file, HDRIs, add-ons or links to working directories.
    positions=[o.location for o in scene.objects]
    low=np.min(positions,0)
    high=np.max(positions,0)
    high[2]=max(m['size'][2] for m in book['items'])
    centre=Vector((low+high)*.5)
    for screen in bpy.data.screens:
        for area in screen.areas:
            for space in area.spaces:
                if space.type=='FILE_BROWSER' and space.params:
                    # Clear the entire fixed-size field before using a
                    # portable path. Shorter writes can leave a home path.
                    space.params.directory=b' '*len(space.params.directory)
                    space.params.directory=b'//'
            if area.type!='VIEW_3D':
                continue
            space=area.spaces.active
            space.overlay.show_extras=False
            space.shading.color_type='MATERIAL'
            space.shading.show_cavity=True
            space.region_3d.view_location=centre
            space.region_3d.view_distance=max(3.,float(np.linalg.norm(high-low)*.81))
            space.region_3d.view_rotation=Vector((-.55,1.,-.76)).to_track_quat('-Z','Y')
            space.region_3d.view_perspective='ORTHO'
    path=output/LIBRARY
    check('FINISHED' in bpy.ops.wm.save_as_mainfile(filepath=str(path),compress=False,
          relative_remap=False,check_existing=True,copy=True),'Could not package library')
    data=path.read_bytes()
    for prefix in (b'/Users/',b'/home/',b'/private/',b'C:\\Users\\',b'/Applications/',b'/tmp/',
                   str(output).encode(),str(source).encode(),str(previews).encode()):
        check(prefix not in data,'An absolute workstation path remains in the file')
    book['librarySHA256']=digest(path)
    book['catalogSHA256']=digest(output/'blender_assets.cats.txt')
    book['previews']=True
    put(output/'parts.json',book)
    verify(output)



if __name__=='__main__':
    parser=argparse.ArgumentParser()
    group=parser.add_mutually_exclusive_group(required=True)
    group.add_argument('--selection',type=Path)
    group.add_argument('--package',type=Path)
    parser.add_argument('--previews',type=Path)
    parser.add_argument('--out',type=Path,required=True)
    parser.add_argument('--source',action='append',default=[])
    parser.add_argument('--reuse',type=Path,help='Prior approved package for the same selection workflow')
    group.add_argument('--verify',action='store_true')
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    check(not args.reuse or args.selection,'Use --reuse with --selection')
    if args.package:
        check(args.previews is not None,'Supply --previews')
        package(args.package.resolve(),args.previews.resolve(),args.out.resolve())
    elif args.verify:
        verify(args.out.resolve())
    else:
        check(args.selection is not None,'Supply --selection')
        build(args)
