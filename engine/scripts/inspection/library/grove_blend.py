# SPDX-License-Identifier: MIT
"""Add two ready-to-place collections to an existing Wushan kit directory."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import sys
import uuid

import bpy
from mathutils import Vector


def require(value, reason):
    if not value:raise ValueError(reason)


def stamp(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()


def assets(scene,kit,source):
    catalog=str(uuid.uuid5(uuid.NAMESPACE_URL,'wushan/component/绿化'))
    require(catalog+':五山/绿化:绿化' in (kit/'blender_assets.cats.txt').read_text(),'Missing planting category')
    book=json.loads((kit/'parts.json').read_bytes())
    records=[i for i in book['items'] if i['key'] in ('xy-tree','xy-tree-hero')]
    require(len(records)==2,'Supply both approved tree recipes')
    names=set()
    for i,record in enumerate(records):
        key=record['key']
        tag=key+'-grove'
        spec=json.loads((source/(tag+'.json')).read_bytes())
        model=source/(tag+'.glb')
        preview=source/(tag+'.webp')
        require(spec['version']==1 and spec['world']==book['world'] and spec['key']==key and
                spec['source']==record['sha256']==stamp(kit/(key+'.glb')) and
                spec['recipe']==record['receiptSHA256']==stamp(kit/(key+'.json')) and
                spec['sha256']==stamp(model) and spec['previewSHA256']==stamp(preview),'Changed input '+key)
        # Import only the baked, self-contained static branch format.
        raw=model.read_bytes()
        glb=json.loads(raw[20:20+int.from_bytes(raw[12:16],'little')])
        require(not glb.get('extensionsUsed') and len(glb['nodes'])==1 and len(glb['meshes'])==1 and
                all('uri' not in b for b in glb['buffers']+glb['images']),'Isolate external inputs')
        seen=set(bpy.data.objects)
        require('FINISHED' in bpy.ops.import_scene.gltf(filepath=str(model),import_pack_images=True),'Invalid import')
        obj,=[o for o in bpy.data.objects if o not in seen]
        require(obj.type=='MESH' and len(obj.data.polygons)==spec['lightTriangles'] and
                len(obj.material_slots)==2 and obj.location.length<1.e-5,'Inspect trunk and root')
        title=record['label']+' · 成排种植'
        obj.name=tag
        unit=bpy.data.collections.new(title)
        unit.objects.link(obj)
        for c in list(obj.users_collection):
            if c!=unit:c.objects.unlink(obj)
        unit.asset_mark()
        unit.use_fake_user=True
        unit['wushan_key']=tag
        unit['wushan_source']=key
        unit['wushan_digest']=record['sha256']
        info=unit.asset_data
        info.author=''
        info.catalog_id=catalog
        info.description='西园 · 原树根基点 · 适合群植 · '+str(spec['lightTriangles'])+' 个三角面'
        info.use_preferred_import_method=True
        info.preferred_import_method='APPEND'
        for word in ('五山','绿化','轻量',tag):info.tags.new(word)
        with bpy.context.temp_override(id=unit):
            require('FINISHED' in bpy.ops.ed.lib_id_load_custom_preview(filepath=str(preview)),'Preview '+key)
        ref=bpy.data.objects.new(title,None)
        ref.instance_type='COLLECTION'
        ref.instance_collection=unit
        ref.location=((i-.5)*13.,0,0)
        ref.empty_display_size=.08
        scene.collection.objects.link(ref)
        names.add(tag)
    return names


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('kit',type=Path)
    p.add_argument('source',type=Path)
    p.add_argument('newfile',type=Path)
    a=p.parse_args(sys.argv[sys.argv.index('--')+1:])
    out=a.newfile.resolve()
    require(out.suffix=='.blend' and not out.exists(),'Supply a new .blend path')
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene=bpy.context.scene
    scene.name='西园 · 成排种植'
    scene.render.filepath='//render/'
    scene.unit_settings.system='METRIC'
    scene.unit_settings.scale_length=1
    names=assets(scene,a.kit.resolve(),a.source.resolve())
    bpy.data.orphans_purge(do_recursive=True)
    for image in bpy.data.images:
        if image.source=='FILE' and image.users:
            require(image.packed_file,'Missing embedded foliage')
            image.filepath_raw='//textures/'+image.name+'.png'
            for part in image.packed_files:part.filepath=image.filepath_raw
    for screen in bpy.data.screens:
        for area in screen.areas:
            for space in area.spaces:
                if space.type=='FILE_BROWSER' and space.params:
                    space.params.directory=b' '*len(space.params.directory)
                    space.params.directory=b'//'
                if space.type=='VIEW_3D':
                    space.overlay.show_extras=False
                    space.shading.type='MATERIAL'
                    space.region_3d.view_location=(0.,0.,11.)
                    space.region_3d.view_distance=30.
                    space.region_3d.view_rotation=Vector((-.15,1.,-.12)).to_track_quat('-Z','Y')
                    space.region_3d.view_perspective='ORTHO'
    require('FINISHED' in bpy.ops.wm.save_as_mainfile(filepath=str(out),compress=False,relative_remap=False,
            check_existing=True,copy=True),'Library save failed')
    require(not re.search(rb'/Users/|/home/|/private/|/tmp/|/Applications/|C:\\Users',out.read_bytes()),'Absolute path in library')
    bpy.ops.wm.open_mainfile(filepath=str(out),load_ui=False,use_scripts=False)
    units=[c for c in bpy.data.collections if c.asset_data]
    require(len(units)==2 and {c['wushan_key'] for c in units}==names and
            len(bpy.context.scene.objects)==2 and not bpy.data.libraries and not bpy.data.texts and
            all(c.preview_ensure().image_size[0]>0 for c in units),'Library verification failed')
    images=[im for im in bpy.data.images if im.source=='FILE' and im.users]
    require(len(images)==2 and all(im.packed_file for im in images),'Texture lost during reload')
    print('Verified',len(units),'independent collections and',len(images),'embedded branch atlases')


if __name__=='__main__':main()
