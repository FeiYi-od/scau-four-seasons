# SPDX-License-Identifier: MIT
"""Reevaluate the exact authored objects with decorative bevels off.
Only the temporary in-memory Blender scene is edited.
"""
from pathlib import Path
import json,sys
from types import SimpleNamespace
from collections import defaultdict
import bpy
sys.path.insert(0,str(Path(__file__).resolve().parent))
from extract import requests,export,digest
from r79_blender import save
from palette import representative

def reduce(workers,r79,r80,refs,out,selection):
    loc={k:f for k,f,_,_ in requests(workers,r80)}
    batches=defaultdict(list)
    for packet in refs:
        for file in sorted(packet.glob('*.json')):
            if file.stem not in selection:continue
            doc=json.loads(file.read_bytes())
            batches[loc.get(doc['id'],r79)].append(doc)
    out.mkdir(parents=True,exist_ok=True)
    for path,items in batches.items():
        bpy.ops.wm.read_factory_settings(use_empty=True)
        sha=digest(path)
        if any(item['sha256']!=sha for item in items):raise ValueError('Source has been replaced '+path.name)
        with bpy.data.libraries.load(str(path),link=False)as(src,target):
            target.collections=[d['collection']for d in items]
        for col in target.collections:
            bpy.context.scene.collection.children.link(col)
            for obj in col.all_objects:
                for mod in list(obj.modifiers):
                    if mod.type=='BEVEL':obj.modifiers.remove(mod)
        bpy.context.view_layer.update()
        graph=bpy.context.evaluated_depsgraph_get()
        for d,col in zip(items,target.collections):
            name=d['id']
            dest=out/(name+'.json')
            if dest.exists():raise ValueError('Existing '+name)
            originals={o['name']:o for o in d['objects']}
            objects=[o for o in col.all_objects if o.name in originals]
            if len(objects)!=len(originals):raise ValueError('Lost object in '+name)
            selected=SimpleNamespace(name=col.name,children_recursive=col.children_recursive,all_objects=objects)
            h={k:d[k]for k in ['schema','sha256','scene','base','coordinateFrame','datum','geometry']}
            h.update(profile='without-bevel',fullEvaluated=d['binarySha256'])
            light=export(name,d['zone'],d['codes'],None,selected,d['retired'],h,graph,out)
            # Only resample materials with no authored viewport swatch.
            representative([m for m in light['materials'] if all(abs(c-.8)<1.e-6 for c in m['base'][:3])],bpy.data.materials)
            light.update(parcel=d['parcel'],pivot=d['pivot'],pivotSource=d['pivotSource'])
            if [o['id'] for o in light['objects']]!=[o['id'] for o in d['objects']]:raise ValueError('Object lineage '+name)
            save(dest,light)
        if path not in [r79,r80] and digest(path)!=sha:raise ValueError('Changed '+path.name)
if __name__=='__main__':
    workers,r79,r80,old,new,out,*selection=sys.argv[sys.argv.index('--')+1:]
    reduce(Path(workers),Path(r79),Path(r80),[Path(old),Path(new)],Path(out),set(selection))
