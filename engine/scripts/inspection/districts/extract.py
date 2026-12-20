# SPDX-License-Identifier: MIT
"""Extract requested Blender collections, never the review scene or cameras.
blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P ... --
    <four-zone workers> <r80.blend> <output> [site ...]
"""
from pathlib import Path
import sys
import bpy
from types import SimpleNamespace
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from r79_blender import DATUM,FRAME,export,digest

R80='1ac5ec5de02b17baa2f92f09dec3181d36be1390f411dbf580ff50645c175f76'

def requests(workers,r80):
    def local(zone,name):
        return workers/zone/'review'/(name+'.blend')
    yield 'south-ruyuan',local('south','ruyuan'),'R78 / 儒园北岸',[]
    yield 'south-poyangeast',local('south','poyangeast'),'R78 / 鄱阳湖东岸',[]
    yield 'center-dingying',local('center','dingying_local'),'丁颖旧居（',['ZX-006']
    yield 'center-dulei',local('center','dulei_local'),'杜雷旧居（',['ZX-010']
    yield 'center-info-building',local('center','infobldg_local'),'华南农业大学图书馆信息楼（',['ZX-002']
    for n in (31,37,40):
        yield f'qilin-south-{n}',local('qilin_south',f'qilin_south_{n}_miniscene'),f'现场 / 启林南 {n} 栋',[f'QN-{n-24:03d}']
    for label,kind,codes in [('northgate','TSNG',[]),('eastwall','TSEW',[]),('huijinggate','TSHJ',['TS-011'])]:
        yield 'taishan-'+label,local('taishan',label+'/standalone/taishan-'+label),kind+' ·',codes
    yield 'taishan-j4',local('center','j4_1219/j4_clocktower_halls_local'),'02 · 本轮可编辑修订',['TS-001']
    yield 'taishan-j4-slope',local('south','j4_1219/j4_slopes'),'J4_Slopes_Deliverable',[]
    yield 'taishan-j4-walk',local('qilin_south','j4_1219/taishan_j4_route_miniscene'),'03 · 本轮新建可编辑路线',[]
    yield 'center-zhuyuan',r80,'R80 / 竹园宾馆 · 南排与临街门厅',['ZX-027']
    yield 'center-lib-west',r80,'R78 / 总馆南入口',['ZX-001']
    yield 'south-sixth',r80,'R78 / 第六教学大楼',['NQ-008']
    yield 'south-xiangyuan',r80,'R78 / 原乙组膳堂',['NQ-009']
    for n in (33,34):
        yield f'qilin-south-{n}',r80,f'R78 / 启林南 {n} 栋',[f'QN-{n-24:03d}']
    for n in (3,4,7,8):
        yield f'ts-dorm-{n:02d}',r80,f'R78 / 泰山 {n} 栋',[f'TS-{n+12:03d}']
    yield 'ts-park-78',r80,'R78 / 泰山 7、8 栋',[]
    yield 'ts-zhiyuan',r80,'R78 / 芷园食堂',['TS-007']

def extract(workers,r80,out,select):
    out.mkdir(parents=True,exist_ok=True)
    batches={}
    for k,path,match,codes in requests(workers,r80):
        if not select or k in select:batches.setdefault(path,[]).append((k,match,codes))
    for path,items in batches.items():
        bpy.ops.wm.read_factory_settings(use_empty=True)
        signature=digest(path)
        if path==r80 and signature!=R80:raise ValueError('Reconcile new R80 revision first')
        with bpy.data.libraries.load(str(path),link=False) as (source,target):
            names=[]
            for key,match,_ in items:
                collection,=(n for n in source.collections if n.startswith(match))
                names.append(collection)
            target.collections=names
        scene=bpy.context.scene
        for col in target.collections:scene.collection.children.link(col)
        bpy.context.view_layer.update()
        graph=bpy.context.evaluated_depsgraph_get()
        for (site,_,codes),col in zip(items,target.collections):
            header=dict(schema=1,sha256=signature,scene=path.name,base='R80' if path==r80 else 'district',
                        coordinateFrame=FRAME,datum=DATUM,geometry='evaluated')
            if (out/(site+'.json')).exists():raise ValueError('Use a fresh packet folder')
            # Placeholders for a few plant instances contain only points.
            # Record them separately, never promote their origins to triangles.
            objects=[o for o in col.all_objects if o.type=='MESH' and not o.hide_render]
            empty=[o for o in objects if not len(o.evaluated_get(graph).data.polygons)]
            if empty:header['pointCarriers']=[o.name for o in empty]
            visible=SimpleNamespace(name=col.name,children_recursive=col.children_recursive,
                                    all_objects=[o for o in objects if o not in empty])
            export(site,site.split('-')[0],codes,None,visible,[],header,graph,out,mesh_only=True)
        if path!=r80 and signature!=digest(path):raise ValueError('Source changed during capture')

if __name__=='__main__':
    root,full,out,*keys=sys.argv[sys.argv.index('--')+1:]
    extract(Path(root),Path(full),Path(out),set(keys))
